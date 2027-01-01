import Dexie, { type Table } from 'dexie';
import { markProductDirty } from './productSyncQueue';
import { enqueueOfflineMutation, flushOfflineMutations } from './offlineMutationQueue';
import {
  getCurrentWorkshopId,
  getCachedCurrentWorkshopId,
  registerDexieWorkshopKeyMigrator,
} from './workshopIdResolver';
import {
  UserProfile,
  SavedProductRecord,
  RawMaterialItem,
  InventoryTransaction,
  SupplierProfile,
  SupplierPurchaseInvoice,
  CustomerProfile,
  CustomerOrder,
  EmployeeProfile,
  EmployeePayoutRecord,
  SafeTransaction,
  AdminCostRecord,
  SystemActivityLog,
  SafeType,
  AuthUserRecord,
  NotificationItem,
  OperationDraft,
  CurrencyExchangeRate,
  FixedAsset,
  PaymentReminder,
  WorkOrderRecord,
  isUserAdmin,
} from '../types';
import {
  getStoredUserSubscription,
  isModuleUnlockedBySubscription,
} from '../types/subscriptions';

export interface AIKnowledgeItem {
  id: string;
  tenantId: string;
  category: string;
  overrideField: string;
  initialValue: number;
  overriddenValue: number;
  reason?: string;
  timestamp: number;
}

export async function hashPassword(password: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(password + '_alshams_craft_secret_salt_2026');
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class AlShamsDatabase extends Dexie {
  profiles!: Table<UserProfile, string>;
  authUsers!: Table<AuthUserRecord, string>;
  notifications!: Table<NotificationItem, string>;
  products!: Table<SavedProductRecord, string>;
  rawMaterials!: Table<RawMaterialItem, string>;
  inventoryTransactions!: Table<InventoryTransaction, string>;
  suppliers!: Table<SupplierProfile, string>;
  supplierInvoices!: Table<SupplierPurchaseInvoice, string>;
  customers!: Table<CustomerProfile, string>;
  orders!: Table<CustomerOrder, string>;
  employees!: Table<EmployeeProfile, string>;
  employeePayouts!: Table<EmployeePayoutRecord, string>;
  safeTransactions!: Table<SafeTransaction, string>;
  adminExpenses!: Table<AdminCostRecord, string>;
  activityLogs!: Table<SystemActivityLog, string>;
  aiKnowledgeBase!: Table<AIKnowledgeItem, string>;
  operationDrafts!: Table<OperationDraft, string>;
  exchangeRates!: Table<CurrencyExchangeRate, string>;
  fixedAssets!: Table<FixedAsset, string>;
  paymentReminders!: Table<PaymentReminder, string>;
  workOrders!: Table<WorkOrderRecord, string>;

  constructor() {
    super('AlShamsCraftERP_DB_V2');
    this.version(2).stores({
      profiles: 'id, tenantId, email',
      authUsers: 'id, email, tenantId, createdAt',
      notifications: 'id, tenantId, type, isRead, createdAt',
      products: 'id, tenantId, category, productName, isActive, createdAt',
      rawMaterials: 'id, tenantId, category, materialName, isActive',
      inventoryTransactions: 'id, tenantId, itemId, type, date',
      suppliers: 'id, tenantId, name, phoneNumber',
      supplierInvoices: 'id, tenantId, supplierId, date',
      customers: 'id, tenantId, fullName, phoneNumber',
      orders: 'id, tenantId, customerId, status, date',
      employees: 'id, tenantId, fullName, tier, isActive',
      employeePayouts: 'id, tenantId, employeeId, date',
      safeTransactions: 'id, tenantId, safeType, type, date',
      adminExpenses: 'id, tenantId, category, month',
      activityLogs: 'id, tenantId, actionType, timestamp',
      aiKnowledgeBase: 'id, tenantId, category, overrideField, timestamp',
    });

    this.version(3).stores({
      operationDrafts: 'id, tenantId, type, syncedToCloud, updatedAt',
    });

    this.version(4).stores({
      exchangeRates: 'id, tenantId, currency, date',
      fixedAssets: 'id, tenantId, assetCode, category, status, createdAt',
    });

    this.version(5).stores({
      paymentReminders: 'id, tenantId, targetType, targetId, status, dueDate',
    });

    this.version(6).stores({
      workOrders: 'id, tenantId, workshopId, status, orderNumber, createdAt',
    });
  }
}

export const db = new AlShamsDatabase();

// Re-key any legacy Dexie rows saved under `profiles.id` (`oldId`) to canonical `workshops.id` (`newId`) once.
registerDexieWorkshopKeyMigrator(async (oldId: string, newId: string) => {
  if (!oldId || !newId || oldId === newId) return;
  const tablesWithTenant: Array<Table<any, string>> = [
    db.products,
    db.rawMaterials,
    db.inventoryTransactions,
    db.suppliers,
    db.supplierInvoices,
    db.customers,
    db.orders,
    db.employees,
    db.employeePayouts,
    db.safeTransactions,
    db.adminExpenses,
    db.workOrders,
    db.notifications,
    db.operationDrafts,
    db.profiles,
  ];
  for (const tbl of tablesWithTenant) {
    try {
      const legacyRows = await tbl.where('tenantId').equals(oldId).toArray();
      if (legacyRows.length === 0) continue;
      for (const row of legacyRows) {
        const updated: any = { ...row, tenantId: newId };
        if ('workshopId' in row || tbl === db.products || tbl === db.rawMaterials || tbl === db.workOrders) {
          updated.workshopId = newId;
        }
        await tbl.put(updated);
      }
    } catch {
      // ignore table-level migration errors
    }
  }
});

// Multi-Tenant Isolation Data Access Layer
export const tenantStorage = {
  // Profiles
  async getProfile(rawTenantId: string): Promise<UserProfile | undefined> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.profiles.where('tenantId').equals(tenantId).first();
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    await db.profiles.put(profile);
  },

  async getAllProfiles(): Promise<UserProfile[]> {
    return db.profiles.toArray();
  },

  async deleteProfile(id: string): Promise<void> {
    await db.profiles.delete(id);
  },

  // Products Archive (Mutate / Overwrite when existing ID is given)
  async getProducts(rawTenantId: string, categoryFilter?: string, searchQuery?: string): Promise<SavedProductRecord[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    let collection = db.products.where('tenantId').equals(tenantId);
    let items = await collection.reverse().sortBy('createdAt');

    items = items.filter((p) => p.isActive !== false);

    if (categoryFilter && categoryFilter !== 'all') {
      items = items.filter((p) => p.category === categoryFilter);
    }

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      items = items.filter((p) => p.productName.toLowerCase().includes(q));
    }

    return items;
  },

  async getProductById(rawTenantId: string, id: string): Promise<SavedProductRecord | undefined> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const item = await db.products.get(id);
    if (item && (item.tenantId === tenantId || item.workshopId === tenantId)) {
      return item;
    }
    return undefined;
  },

  async mutateProduct(record: SavedProductRecord): Promise<void> {
    const rawTid = record.tenantId || record.workshopId || '';
    const canonicalTid = rawTid ? await getCurrentWorkshopId(rawTid) : '';
    if (canonicalTid) {
      record.tenantId = canonicalTid;
      record.workshopId = canonicalTid;
    }
    record.updatedAt = Date.now();
    record.isActive = record.isActive !== false;
    await db.products.put(record);
    if (record.tenantId) markProductDirty(record.tenantId, record.id);
  },

  /** منتج وارد من المزامنة السحابية — يحفظ محلياً دون إعادته لطابور الرفع */
  async applyRemoteProduct(record: SavedProductRecord): Promise<void> {
    const rawTid = record.tenantId || record.workshopId || '';
    const canonicalTid = rawTid ? await getCurrentWorkshopId(rawTid) : '';
    if (canonicalTid) {
      record.tenantId = canonicalTid;
      record.workshopId = canonicalTid;
    }
    await db.products.put(record);
  },

  async getNextProductSerialNumber(rawTenantId: string): Promise<number> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const allProds = await db.products.toArray();
    const tenantProds = allProds.filter((p) => p.tenantId === tenantId);
    const maxSerial = tenantProds.reduce((max, p) => Math.max(max, p.productSerialNumber || 0), 0);
    return maxSerial + 1;
  },

  async deactivateProduct(rawTenantId: string, id: string, reason: string, userEmail: string): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const item = await db.products.get(id);
    if (item && (item.tenantId === tenantId || item.workshopId === tenantId)) {
      item.tenantId = tenantId;
      item.workshopId = tenantId;
      item.isActive = false;
      item.updatedAt = Date.now();
      await db.products.put(item);
      markProductDirty(tenantId, id);

      // Log in System Activity Report
      await this.logActivity({
        id: 'act_' + Date.now(),
        tenantId,
        actionType: 'item_deactivated',
        entityType: 'order',
        entityId: id,
        entityName: item.productName,
        userEmail,
        reason: reason || 'تعطيل المنتج من قائمة العرض',
        authorizedByPassword: true,
        timestamp: Date.now(),
      });
    }
  },

  async deleteProduct(rawTenantId: string, id: string): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    await this.deactivateProduct(tenantId, id, 'إلغاء أرشفة المنتج', 'artisan@alshams.craft');
  },

  async hardDeleteProduct(rawTenantId: string, id: string): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const item = await db.products.get(id);
    if (!item || item.tenantId === tenantId || item.workshopId === tenantId || !item.tenantId) {
      await db.products.delete(id);
    }
  },

  async getInventory(rawTenantId: string): Promise<RawMaterialItem[]> {
    return this.getRawMaterials(rawTenantId);
  },

  async addInventoryItem(item: RawMaterialItem): Promise<void> {
    await this.saveRawMaterial(item);
  },

  async recordMaterialPurchase(
    tenantId: string,
    itemId: string,
    quantity: number,
    unitCost: number,
    supplierName: string,
    notes: string
  ): Promise<void> {
    const item = await db.rawMaterials.get(itemId);
    if (!item || item.tenantId !== tenantId) {
      throw new Error('الخامة غير موجودة في مخزن الورشة');
    }

    item.currentStock = Number((item.currentStock + quantity).toFixed(3));
    item.costPerUnit = unitCost;
    item.costPerGram = item.unit === 'كيلو' ? unitCost / 1000 : unitCost;
    item.supplierName = supplierName || item.supplierName;
    item.lastPurchaseDate = new Date().toISOString().split('T')[0];
    (item as any).warehouseTracked = true;
    await db.rawMaterials.put(item);

    await db.inventoryTransactions.add({
      id: 'tx_' + Math.random().toString(36).substring(2, 9),
      tenantId,
      itemId,
      materialName: item.materialName,
      type: 'purchase_in',
      quantity,
      unitCost,
      totalCost: Math.round(quantity * unitCost),
      notes: notes || `شراء أصول خامات من المورد ${supplierName}`,
      date: new Date().toISOString().split('T')[0],
    });

    // Proactively refresh notifications
    await this.generateProactiveNotifications(tenantId);
  },

  async recordMaterialConsumption(
    tenantId: string,
    itemId: string,
    quantity: number,
    notes: string = 'صرف خامات للتشغيل والإنتاج'
  ): Promise<void> {
    const item = await db.rawMaterials.get(itemId);
    if (!item || item.tenantId !== tenantId) {
      throw new Error('الخامة غير موجودة في مخزن الورشة');
    }
    if (quantity <= 0) {
      throw new Error('يجب إدخال كمية صرف موجبة أكبر من الصفر');
    }

    item.currentStock = Math.max(0, Number((item.currentStock - quantity).toFixed(3)));
    (item as any).warehouseTracked = true;
    await db.rawMaterials.put(item);

    await db.inventoryTransactions.add({
      id: 'tx_' + Math.random().toString(36).substring(2, 9),
      tenantId,
      itemId,
      materialName: item.materialName,
      type: 'production_out',
      quantity,
      unitCost: item.costPerUnit,
      totalCost: Math.round(quantity * item.costPerUnit),
      notes: notes || 'صرف خامات للتشغيل في الورشة',
      date: new Date().toISOString().split('T')[0],
    });

    // Check low stock and alert bell immediately!
    await this.generateProactiveNotifications(tenantId);
  },

  async adjustMaterialStock(
    tenantId: string,
    itemId: string,
    newActualStock: number,
    reason: string = 'تسوية جردية فعلية'
  ): Promise<void> {
    const item = await db.rawMaterials.get(itemId);
    if (!item || item.tenantId !== tenantId) {
      throw new Error('الخامة غير موجودة في مخزن الورشة');
    }
    const diff = Number((newActualStock - item.currentStock).toFixed(3));
    item.currentStock = Number(newActualStock.toFixed(3));
    (item as any).warehouseTracked = newActualStock > 0 || (item as any).warehouseTracked === true;
    await db.rawMaterials.put(item);

    await db.inventoryTransactions.add({
      id: 'tx_' + Math.random().toString(36).substring(2, 9),
      tenantId,
      itemId,
      materialName: item.materialName,
      type: 'audit_adjustment',
      quantity: Math.abs(diff),
      unitCost: item.costPerUnit,
      totalCost: Math.round(Math.abs(diff) * item.costPerUnit),
      notes: `${reason} (تعديل الرصيد من ${Number((item.currentStock - diff).toFixed(3))} إلى ${newActualStock})`,
      date: new Date().toISOString().split('T')[0],
    });

    // Trigger proactive notification check immediately
    await this.generateProactiveNotifications(tenantId);
  },

  async updateMaterialReorderThreshold(
    tenantId: string,
    itemId: string,
    newThreshold: number
  ): Promise<void> {
    const item = await db.rawMaterials.get(itemId);
    if (!item || item.tenantId !== tenantId) {
      throw new Error('الخامة غير موجودة في مخزن الورشة');
    }
    item.minAlertThreshold = Number(newThreshold) || 0;
    item.reorderLevel = item.minAlertThreshold;
    await db.rawMaterials.put(item);

    // Refresh notifications immediately against the new threshold
    await this.generateProactiveNotifications(tenantId);
  },

  async getInventoryTransactions(rawTenantId: string): Promise<InventoryTransaction[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.inventoryTransactions.where('tenantId').equals(tenantId).reverse().sortBy('date');
  },

  async deleteAdminCost(rawTenantId: string, id: string): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const item = await db.adminExpenses.get(id);
    if (item && item.tenantId === tenantId) {
      await db.adminExpenses.delete(id);
    }
  },

  async saveOrder(order: CustomerOrder): Promise<void> {
    await this.recordSalesOrder(order);
  },

  // RAW MATERIALS & STOCK CARDS (كروت الصنف والأصول)
  async getRawMaterials(rawTenantId: string, includeInactive = false): Promise<RawMaterialItem[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    let items = await db.rawMaterials.where('tenantId').equals(tenantId).toArray();
    if (!includeInactive) {
      items = items.filter((i) => i.isActive !== false);
    }
    return items;
  },

  async saveRawMaterial(material: RawMaterialItem, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const safeCostPerUnit = Number(material.costPerUnit) || 0;
    const safeStock = Number(material.currentStock) || 0;
    // Never fabricate a fake default threshold of 5 for unstocked catalog items!
    const rawThreshold = material.minAlertThreshold ?? material.reorderLevel;
    const safeThreshold =
      rawThreshold !== undefined && rawThreshold !== null && Number.isFinite(Number(rawThreshold))
        ? Math.max(0, Number(rawThreshold))
        : 0;
    const safeName = String(material.materialName || 'خامة').trim() || 'خامة';
    const rawTid = material.tenantId || material.workshopId || 'default';
    const tenantId = rawTid === 'default' ? 'default' : await getCurrentWorkshopId(rawTid);
    const trackedFlag =
      (material as any).warehouseTracked === true || safeStock > 0;

    const cleanMaterial: RawMaterialItem = {
      ...material,
      tenantId,
      workshopId: tenantId,
      materialName: safeName,
      unit: material.unit || 'كيلو',
      currentStock: Number.isFinite(safeStock) ? safeStock : 0,
      costPerUnit: Number.isFinite(safeCostPerUnit) ? safeCostPerUnit : 0,
      costPerGram: (material.unit || 'كيلو') === 'كيلو' ? safeCostPerUnit / 1000 : safeCostPerUnit,
      isActive: material.isActive !== false,
      minAlertThreshold: trackedFlag ? safeThreshold : 0,
      reorderLevel: trackedFlag ? safeThreshold : 0,
      ...(trackedFlag ? { warehouseTracked: true } : {}),
    } as any;

    await db.rawMaterials.put(cleanMaterial);
    try {
      await this.generateProactiveNotifications(tenantId);
    } catch (notifErr) {
      console.warn('Proactive notification warning:', notifErr);
    }

    if (!options?.skipCloudQueue) {
      const wid = cleanMaterial.workshopId || cleanMaterial.tenantId || '';
      if (wid && wid !== 'default' && wid !== 'workshop_demo') {
        enqueueOfflineMutation({
          workshopId: wid,
          type: 'material_upsert',
          payload: {
            id: cleanMaterial.id,
            workshop_id: wid,
            name: cleanMaterial.materialName,
            purchase_price: cleanMaterial.costPerUnit,
            current_stock: cleanMaterial.currentStock,
            min_limit: cleanMaterial.minAlertThreshold,
            ...((cleanMaterial as any).unitId ? { unit_id: (cleanMaterial as any).unitId, kind: cleanMaterial.category === 'خامة إضافية' ? 'extra' : 'primary' } : {}),
          },
        });
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          flushOfflineMutations().catch(() => {});
        }
      }
    }
  },

  async deactivateRawMaterial(tenantId: string, id: string, reason: string, userEmail: string): Promise<void> {
    const item = await db.rawMaterials.get(id);
    if (item && item.tenantId === tenantId) {
      item.isActive = false;
      await db.rawMaterials.put(item);

      await this.logActivity({
        id: 'act_' + Date.now(),
        tenantId,
        actionType: 'item_deactivated',
        entityType: 'material',
        entityId: id,
        entityName: item.materialName,
        userEmail,
        reason: reason || 'تعطيل خامة من القوائم النشطة',
        authorizedByPassword: true,
        timestamp: Date.now(),
      });
    }
  },

  // SUPPLIERS & INVOICES
  async getSuppliers(rawTenantId: string): Promise<SupplierProfile[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.suppliers.where('tenantId').equals(tenantId).toArray();
  },

  async saveSupplier(supplier: SupplierProfile, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const rawWid = supplier.workshopId || supplier.tenantId || '';
    const wid = rawWid ? await getCurrentWorkshopId(rawWid) : '';
    const normalizedSupplier = wid ? { ...supplier, tenantId: wid, workshopId: wid } : supplier;
    await db.suppliers.put(normalizedSupplier);
    if (!options?.skipCloudQueue) {
      if (wid && wid !== 'default' && wid !== 'workshop_demo') {
        enqueueOfflineMutation({
          workshopId: wid,
          type: 'supplier_upsert',
          payload: {
            id: supplier.id,
            workshop_id: wid,
            name: (supplier as any).name || supplier.companyName || 'مورد',
            company_name: supplier.companyName || (supplier as any).name || '',
            phone: supplier.phoneNumber || (supplier as any).phone || null,
            phone_number: supplier.phoneNumber || (supplier as any).phone || null,
            address: (supplier as any).address || null,
            material_specialty: supplier.materialSpecialty || null,
            outstanding_balance: Number(supplier.outstandingBalance || 0),
            notes: supplier.notes || null,
          },
        });
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          flushOfflineMutations().catch(() => {});
        }
      }
    }
  },

  async recordSupplierPurchaseInvoice(
    invoice: SupplierPurchaseInvoice,
    options?: { skipCloudQueue?: boolean }
  ): Promise<void> {
    await db.supplierInvoices.put(invoice);

    const targetTenantId = invoice.tenantId || invoice.workshopId || 'default';
    if (!options?.skipCloudQueue && targetTenantId !== 'default' && targetTenantId !== 'workshop_demo') {
      enqueueOfflineMutation({
        workshopId: targetTenantId,
        type: 'supplier_invoice_upsert',
        payload: {
          id: invoice.id,
          workshop_id: targetTenantId,
          invoice_number: invoice.invoiceNumber || `PUR-${invoice.id.slice(-4)}`,
          supplier_id: invoice.supplierId || null,
          supplier_name: invoice.supplierName || '',
          total_amount: Number(invoice.totalAmount || 0),
          paid_amount: Number(invoice.paidAmount || 0),
          remaining_amount: Number(invoice.remainingAmount || 0),
          status: invoice.status || 'unpaid',
          items: invoice.items || [],
          date: invoice.date || new Date().toISOString().split('T')[0],
          notes: invoice.notes || '',
          created_at: new Date(invoice.createdAt || Date.now()).toISOString(),
        },
      });
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        flushOfflineMutations().catch(() => {});
      }
    }

    // Update material stocks & unit prices dynamically
    for (const line of invoice.items) {
      if (!line.materialId) continue;
      let material = await db.rawMaterials.get(line.materialId);
      if (material && (material.tenantId === targetTenantId || material.workshopId === targetTenantId)) {
        material.currentStock = Number((material.currentStock + line.quantity).toFixed(3));
        material.costPerUnit = line.unitCost;
        material.costPerGram = material.unit === 'كيلو' ? line.unitCost / 1000 : line.unitCost;
        material.lastPurchaseDate = invoice.date;
        material.supplierId = invoice.supplierId;
        material.supplierName = invoice.supplierName;
        await this.saveRawMaterial(material);

        // Inventory log
        await db.inventoryTransactions.add({
          id: 'tx_' + Math.random().toString(36).substring(2, 9),
          tenantId: targetTenantId,
          itemId: material.id,
          materialName: material.materialName,
          type: 'purchase_in',
          quantity: line.quantity,
          unitCost: line.unitCost,
          totalCost: line.totalCost,
          notes: `فاتورة مشتريات رقم #${invoice.invoiceNumber || invoice.id.slice(-4)} من ${invoice.supplierName}`,
          date: invoice.date || new Date().toISOString().split('T')[0],
        });
      }
    }

    // Update supplier balance
    const supplier = await db.suppliers.get(invoice.supplierId);
    if (supplier && (supplier.tenantId === (invoice as any).tenantId || supplier.workshopId === invoice.workshopId)) {
      supplier.totalPurchases = (supplier.totalPurchases || 0) + invoice.totalAmount;
      supplier.totalPaid = (supplier.totalPaid || 0) + invoice.paidAmount;
      supplier.outstandingBalance = Math.max(0, supplier.totalPurchases - supplier.totalPaid);
      await this.saveSupplier(supplier, options);
    }

    // Deduct paid amount from selected Safe
    if (invoice.paidAmount > 0) {
      await this.recordSafeTransaction({
        id: 'stx_' + Date.now(),
        workshopId: invoice.workshopId,
        tenantId: (invoice as any).tenantId || invoice.workshopId,
        safeType: (invoice as any).safeType || 'main',
        treasuryId: (invoice as any).safeType || 'main',
        treasuryName: (invoice as any).safeType === 'sub' ? 'الخزنة الفرعية' : 'الخزنة الرئيسية',
        type: 'expense',
        amount: -invoice.paidAmount,
        balanceAfter: 0,
        notes: `سداد فاتورة مشتريات خامات للمورد: ${invoice.supplierName}`,
        date: invoice.date,
        createdAt: Date.now(),
        createdBy: 'system',
      });
    }
  },

  async getSupplierInvoices(rawTenantId: string, supplierId?: string): Promise<SupplierPurchaseInvoice[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    let collection = db.supplierInvoices.where('tenantId').equals(tenantId);
    let items = await collection.reverse().sortBy('date');
    if (supplierId) {
      items = items.filter((inv) => inv.supplierId === supplierId);
    }
    return items;
  },

  // CUSTOMERS & SALES ORDERS
  async getCustomers(rawTenantId: string): Promise<CustomerProfile[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.customers.where('tenantId').equals(tenantId).toArray();
  },

  async saveCustomer(customer: CustomerProfile, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const rawWid = customer.workshopId || customer.tenantId || '';
    const wid = rawWid ? await getCurrentWorkshopId(rawWid) : '';
    const normalizedCustomer = wid ? { ...customer, tenantId: wid, workshopId: wid } : customer;
    await db.customers.put(normalizedCustomer);
    if (!options?.skipCloudQueue) {
      if (wid && wid !== 'default' && wid !== 'workshop_demo') {
        enqueueOfflineMutation({
          workshopId: wid,
          type: 'customer_upsert',
          payload: {
            id: customer.id,
            workshop_id: wid,
            name: customer.fullName || (customer as any).name || 'عميل',
            full_name: customer.fullName || (customer as any).name || 'عميل',
            phone: customer.phoneNumber || (customer as any).phone || null,
            phone_number: customer.phoneNumber || (customer as any).phone || null,
            city: customer.city || null,
            address: (customer as any).address || customer.city || null,
            total_purchases: Number(customer.totalPurchases || 0),
            outstanding_balance: Number(customer.outstandingBalance || 0),
            notes: customer.notes || null,
          },
        });
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          flushOfflineMutations().catch(() => {});
        }
      }
    }
  },

  async getOrders(rawTenantId: string): Promise<CustomerOrder[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.orders.where('tenantId').equals(tenantId).reverse().sortBy('date');
  },

  async recordSalesOrder(order: CustomerOrder, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const rawWid = order.workshopId || order.tenantId || '';
    const wid = rawWid ? await getCurrentWorkshopId(rawWid) : '';
    const normalizedOrder = wid ? { ...order, tenantId: wid, workshopId: wid } : order;
    await db.orders.put(normalizedOrder);

    if (!options?.skipCloudQueue && wid && wid !== 'default' && wid !== 'workshop_demo' && wid !== 'central') {
      enqueueOfflineMutation({
        workshopId: wid,
        type: 'workshop_order_upsert',
        payload: {
          id: order.id,
          workshop_id: wid,
          order_number: (order as any).invoiceNumber || (order as any).orderNumber || `ORD-${order.id.slice(-4)}`,
          customer_id: order.customerId || null,
          customer_name: order.customerName || 'عميل',
          customer_phone: order.customerPhone || '',
          product_name: order.productName || order.items?.[0]?.productName || '',
          items: order.items || [],
          subtotal: Number(order.subtotal || 0),
          discount: Number(order.discount || 0),
          shipping: Number(order.shipping || 0),
          total_amount: Number(order.totalAmount || order.finalTotal || 0),
          final_total: Number(order.finalTotal || order.totalAmount || 0),
          paid_amount: Number(order.paidAmount || order.amountPaid || 0),
          amount_paid: Number(order.amountPaid || order.paidAmount || 0),
          remaining_amount: Number(order.remainingAmount || 0),
          status: order.status || 'pending',
          delivery_date: order.deliveryDate || null,
          notes: order.notes || '',
          updated_at: new Date().toISOString(),
        },
      });
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        flushOfflineMutations().catch(() => {});
      }
    }

    // Update customer stats
    if (order.customerId) {
      const customer = await db.customers.get(order.customerId);
      if (customer && (customer.tenantId === order.tenantId || customer.workshopId === order.workshopId)) {
        const orders = await db.orders.where('customerId').equals(order.customerId).toArray();
        const totalPurchases = orders.reduce((sum, o) => sum + (o.finalTotal || o.totalAmount || 0), 0);
        const totalPaid = orders.reduce((sum, o) => sum + (o.amountPaid || o.paidAmount || 0), 0);
        customer.totalPurchases = totalPurchases;
        customer.outstandingBalance = Math.max(0, totalPurchases - totalPaid);
        await this.saveCustomer(customer, options);
      }
    }

    // Deposit received amount into chosen safe
    const paid = order.amountPaid || order.paidAmount || 0;
    if (paid > 0) {
      await this.recordSafeTransaction({
        id: 'stx_' + Date.now(),
        workshopId: order.workshopId || order.tenantId,
        tenantId: order.tenantId || order.workshopId || 'default',
        safeType: order.safeType || 'main',
        treasuryId: order.safeType || 'main',
        treasuryName: order.safeType === 'sub' ? 'الخزنة الفرعية' : 'الخزنة الرئيسية',
        type: 'deposit',
        amount: paid,
        balanceAfter: 0,
        notes: `تحصيل مبيعات طلبية #${order.id.slice(-4)} للعميل: ${order.customerName}`,
        date: order.date || new Date().toISOString().split('T')[0],
        createdAt: Date.now(),
        createdBy: 'system',
      });
    }

    // Deduct sold products quantity from inventory warehouse
    if (order.items && Array.isArray(order.items)) {
      for (const line of order.items) {
        const pId = line.productId || (line as any).id;
        if (pId) {
          try {
            const p = await db.products.get(pId);
            if (p) {
              const qty = Number(line.quantity) || 1;
              p.currentStock = Math.max(0, (Number(p.currentStock) || 0) - qty);
              p.updatedAt = Date.now();
              await db.products.put(p);
              if (p.tenantId) markProductDirty(p.tenantId, p.id);
            }
          } catch {}
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('alshams_products_changed', { detail: { tenantId: order.tenantId } }));
      }
    }

    // If employee was assigned with piece-rate wage, credit their balance
    if (order.assignedEmployeeId && order.assignedEmployeeWage && order.assignedEmployeeWage > 0) {
      const employee = await db.employees.get(order.assignedEmployeeId);
      if (employee && (employee.tenantId === order.tenantId || employee.workshopId === order.workshopId)) {
        employee.totalEarned = (employee.totalEarned || 0) + order.assignedEmployeeWage;
        employee.currentBalance = (employee.totalEarned || 0) - (employee.totalPaid || 0);
        await this.saveEmployee(employee, options);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('alshams_employees_changed', { detail: { tenantId: order.tenantId } }));
        }
      }
    }
  },

  // HR WORKFORCE & PAYROLL
  async getEmployees(rawTenantId: string): Promise<EmployeeProfile[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.employees.where('tenantId').equals(tenantId).toArray();
  },

  async getEmployee(id: string): Promise<EmployeeProfile | undefined> {
    return db.employees.get(id);
  },

  async saveEmployee(employee: EmployeeProfile, options?: { skipCloudQueue?: boolean }): Promise<void> {
    employee.isActive = employee.isActive !== false;
    const rawWid = employee.workshopId || employee.tenantId || '';
    const wid = rawWid ? await getCurrentWorkshopId(rawWid) : '';
    const normalizedEmp = wid ? { ...employee, tenantId: wid, workshopId: wid } : employee;
    await db.employees.put(normalizedEmp);
    if (!options?.skipCloudQueue) {
      if (wid && wid !== 'default' && wid !== 'workshop_demo') {
        enqueueOfflineMutation({
          workshopId: wid,
          type: 'employee_upsert',
          payload: {
            id: employee.id,
            workshop_id: wid,
            full_name: employee.fullName || 'عامل',
            role: employee.role || 'artisan',
            phone: (employee as any).phone || employee.phoneNumber || null,
            phone_number: employee.phoneNumber || (employee as any).phone || null,
            base_wage: Number((employee as any).baseWage || 0),
            wage_type: (employee as any).wageType || 'piece_rate',
            current_balance: Number(employee.currentBalance || 0),
            total_earned: Number(employee.totalEarned || 0),
            total_paid: Number(employee.totalPaid || 0),
            is_active: employee.isActive !== false,
            notes: (employee as any).notes || null,
            updated_at: new Date().toISOString(),
          },
        });
        if (typeof navigator !== 'undefined' && navigator.onLine) {
          flushOfflineMutations().catch(() => {});
        }
      }
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_employees_changed', { detail: { tenantId: employee.tenantId } }));
    }
  },

  async deleteEmployee(tenantId: string, id: string): Promise<void> {
    await db.employees.delete(id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_employees_changed', { detail: { tenantId } }));
    }
  },

  async recordEmployeePayout(payout: EmployeePayoutRecord): Promise<void> {
    payout.registeredAsOperatingExpense = true;
    await db.employeePayouts.put(payout);

    // Update employee balance
    const employee = await db.employees.get(payout.employeeId);
    if (employee && (employee.tenantId === payout.tenantId || employee.workshopId === payout.workshopId)) {
      employee.totalPaid = (employee.totalPaid || 0) + (payout.amount || 0);
      employee.currentBalance = Math.max(0, (employee.totalEarned || 0) - employee.totalPaid);
      await db.employees.put(employee);
    }

    const safeNameMap: Record<string, string> = {
      main: 'الخزينة الرئيسية',
      sub: 'الخزينة الفرعية',
      wallet: 'المحفظة الإلكترونية',
      bank: 'الحساب البنكي',
      instapay: 'إنستاباي',
    };
    const tName = safeNameMap[payout.safeType || 'main'] || 'الخزينة الرئيسية';
    const payoutAmount = Number(payout.amount || payout.paidAmount || 0);

    // Record as operating expense in designated Safe
    await this.recordSafeTransaction({
      id: 'stx_' + Date.now(),
      workshopId: payout.workshopId || payout.tenantId,
      tenantId: payout.tenantId || payout.workshopId || 'default',
      safeType: payout.safeType || 'main',
      treasuryId: payout.safeType || 'main',
      treasuryName: tName,
      type: 'expense',
      amount: -payoutAmount,
      balanceAfter: 0,
      notes: `أجور ومصنعيات عمالة - صرف ${
        payout.type === 'advance'
          ? 'سلفة'
          : payout.type === 'salary'
          ? 'راتب شهري'
          : payout.type === 'bonus'
          ? 'مكافأة تميز'
          : 'أجر ومصنعية إنتاج'
      } للموظف: ${payout.employeeName}${payout.notes ? ` (${payout.notes})` : ''}`,
      date: payout.date || new Date().toISOString().split('T')[0],
      createdAt: Date.now(),
      createdBy: 'system',
    });

    // Record in adminExpenses under 'أجور ومصنعيات عمالة' to reflect in P&L and charts
    try {
      await db.adminExpenses.put({
        id: 'exp_' + payout.id,
        tenantId: payout.tenantId || payout.workshopId || 'default',
        workshopId: payout.workshopId || payout.tenantId,
        category: 'أجور ومصنعيات عمالة',
        categoryNameAr: 'أجور ومصنعيات عمالة',
        title: `أجور ومصنعيات عمالة - ${payout.employeeName}`,
        amount: payoutAmount,
        baseCurrencyAmount: payoutAmount,
        notes: `أجور ومصنعيات عمالة للموظف: ${payout.employeeName}`,
        date: payout.date || new Date().toISOString().split('T')[0],
        paymentDate: payout.date || new Date().toISOString().split('T')[0],
        month: (payout.date || new Date().toISOString()).slice(0, 7),
        safeType: payout.safeType || 'main',
        treasuryId: payout.safeType || 'main',
        treasuryName: tName,
        createdAt: Date.now(),
      });
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('alshams_employees_changed', { detail: { tenantId: payout.tenantId } })
      );
      window.dispatchEvent(
        new CustomEvent('alshams_treasury_updated', { detail: { tenantId: payout.tenantId } })
      );
      window.dispatchEvent(
        new CustomEvent('alshams_financials_updated', { detail: { tenantId: payout.tenantId } })
      );
    }
  },

  async getEmployeePayouts(rawTenantId: string, employeeId?: string): Promise<EmployeePayoutRecord[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    let items = await db.employeePayouts.where('tenantId').equals(tenantId).reverse().sortBy('date');
    if (employeeId) {
      items = items.filter((p) => p.employeeId === employeeId);
    }
    return items;
  },

  // SAFES & CASH BALANCES
  async getSafeBalances(rawTenantId: string): Promise<{ mainSafe: number; subSafe: number }> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const txs = await db.safeTransactions.where('tenantId').equals(tenantId).toArray();
    let mainSafe = 0;
    let subSafe = 0;

    for (const t of txs) {
      if (t.safeType === 'main') {
        mainSafe += Number(t.amount || 0);
      } else if (t.safeType === 'sub') {
        subSafe += Number(t.amount || 0);
      }
    }
    return { mainSafe, subSafe };
  },

  async recordSafeTransaction(tx: SafeTransaction, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const rawTid = tx.tenantId || tx.workshopId || 'default';
    const tenantId = rawTid === 'default' ? 'default' : await getCurrentWorkshopId(rawTid);
    tx.tenantId = tenantId;
    tx.workshopId = tenantId;
    const balances = await this.getSafeBalances(tenantId);
    const current = tx.safeType === 'main' ? balances.mainSafe : balances.subSafe;
    tx.balanceAfter = current + tx.amount;
    await db.safeTransactions.put(tx);

    if (!options?.skipCloudQueue && tenantId && tenantId !== 'default' && tenantId !== 'workshop_demo') {
      enqueueOfflineMutation({
        workshopId: tenantId,
        type: 'safe_transaction_upsert',
        payload: {
          id: tx.id,
          workshop_id: tenantId,
          safe_type: tx.safeType || 'main',
          type: tx.type || (tx.amount >= 0 ? 'deposit' : 'withdraw'),
          amount: Number(tx.amount || 0),
          balance_after: Number(tx.balanceAfter || 0),
          description: tx.description || '',
          category_name: (tx as any).categoryName || (tx as any).category || '',
          reference_id: tx.referenceId || null,
          date: tx.date || new Date().toISOString().slice(0, 10),
          created_at: tx.createdAt || new Date().toISOString(),
        },
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_financials_updated', { detail: { tenantId } }));
      window.dispatchEvent(new CustomEvent('alshams_treasury_updated', { detail: { tenantId } }));
    }
  },

  async getSafeTransactions(rawTenantId: string, safeType?: SafeType): Promise<SafeTransaction[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    let txs = await db.safeTransactions.where('tenantId').equals(tenantId).reverse().sortBy('createdAt');
    if (safeType) {
      txs = txs.filter((t) => t.safeType === safeType);
    }
    return txs;
  },

  // CONSOLIDATED ADMIN COSTS
  async getAdminCosts(rawTenantId: string, monthFilter?: string): Promise<AdminCostRecord[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    let items = await db.adminExpenses.where('tenantId').equals(tenantId).toArray();
    if (monthFilter) {
      items = items.filter((x) => x.month === monthFilter);
    }
    return items.sort((a, b) => (b.paymentDate || b.date || '').localeCompare(a.paymentDate || a.date || ''));
  },

  async addAdminCost(cost: AdminCostRecord, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const rawWid = cost.workshopId || cost.tenantId || '';
    const wid = rawWid ? await getCurrentWorkshopId(rawWid) : '';
    const normalizedCost = wid ? { ...cost, tenantId: wid, workshopId: wid } : cost;
    await db.adminExpenses.put(normalizedCost);

    if (!options?.skipCloudQueue && wid && wid !== 'default' && wid !== 'workshop_demo') {
      enqueueOfflineMutation({
        workshopId: wid,
        type: 'expense_upsert',
        payload: {
          id: cost.id,
          workshop_id: wid,
          title: cost.title || 'مصروف',
          category: cost.category || 'تشغيلية',
          amount: Number(cost.baseCurrencyAmount || cost.amount || 0),
          treasury_id: cost.safeType || 'main',
          payment_method: (cost as any).paymentMethod || 'cash',
          date: cost.paymentDate || cost.date || new Date().toISOString().split('T')[0],
          notes: cost.notes || '',
          updated_at: new Date().toISOString(),
        },
      });
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        flushOfflineMutations().catch(() => {});
      }
    }

    // Deduct from safe
    await this.recordSafeTransaction({
      id: 'stx_' + Date.now(),
      workshopId: cost.workshopId || cost.tenantId,
      tenantId: cost.tenantId || cost.workshopId || 'default',
      safeType: cost.safeType || 'main',
      treasuryId: cost.safeType || 'main',
      treasuryName: cost.safeType === 'sub' ? 'الخزنة الفرعية' : 'الخزنة الرئيسية',
      type: 'expense',
      amount: -(cost.baseCurrencyAmount || cost.amount),
      balanceAfter: 0,
      notes: `مصروف إداري: ${cost.title}${cost.currency && cost.currency !== 'EGP' ? ` (${cost.amount} ${cost.currency})` : ''}`,
      date: cost.paymentDate || cost.date || new Date().toISOString().split('T')[0],
      createdAt: Date.now(),
      createdBy: 'system',
    });
  },

  // Currency Exchange Rates
  async getExchangeRates(tenantId: string): Promise<CurrencyExchangeRate[]> {
    return db.exchangeRates.where('tenantId').equals(tenantId).toArray();
  },
  async saveExchangeRate(rate: CurrencyExchangeRate): Promise<void> {
    await db.exchangeRates.put(rate);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_currency_rates_changed', { detail: { tenantId: rate.tenantId } }));
    }
  },
  async saveMultipleExchangeRates(rates: CurrencyExchangeRate[]): Promise<void> {
    await db.exchangeRates.bulkPut(rates);
    if (typeof window !== 'undefined' && rates.length > 0) {
      window.dispatchEvent(new CustomEvent('alshams_currency_rates_changed', { detail: { tenantId: rates[0].tenantId } }));
    }
  },

  // Fixed Assets
  async getFixedAssets(tenantId: string): Promise<FixedAsset[]> {
    return db.fixedAssets.where('tenantId').equals(tenantId).toArray();
  },
  async ensureDefaultFixedAssets(tenantId: string): Promise<FixedAsset[]> {
    const existing = await db.fixedAssets.where('tenantId').equals(tenantId).toArray();
    if (existing && existing.length > 0) {
      return existing;
    }
    const now = Date.now();
    const defaults: FixedAsset[] = [
      {
        id: `ast_${tenantId}_1`,
        tenantId,
        assetCode: 'AST-001',
        assetName: 'ماكينة خياطة صناعية جاك F4 للزجزاج والحبال',
        name: 'ماكينة خياطة صناعية جاك F4 للزجزاج والحبال',
        category: 'machinery',
        purchaseDate: '2025-01-15',
        purchaseCost: 14500,
        scrapValue: 2500,
        usefulLifeYears: 5,
        annualDepreciation: 2400,
        accumulatedDepreciation: 2600,
        currentBookValue: 11900,
        depreciationMethod: 'straight_line',
        location: 'عنبر خياطة الزجزاج وتثبيت المشغولات',
        responsiblePerson: 'أسطى خياطة الزجزاج',
        status: 'active',
        notes: 'سيرفو موفر للطاقة، مخصصة لتثبيت حبال الزجزاج، خياطة البطانات، وتثبيت السوست',
        maintenanceInterval: 'monthly',
        lastMaintenanceDate: '2026-02-01',
        nextMaintenanceDate: '2026-03-01',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `ast_${tenantId}_2`,
        tenantId,
        assetCode: 'AST-002',
        assetName: 'مسدس التافت الكهربائي الاحترافي (Cut & Loop)',
        name: 'مسدس التافت الكهربائي الاحترافي (Cut & Loop)',
        category: 'machinery',
        purchaseDate: '2025-03-10',
        purchaseCost: 7800,
        scrapValue: 1200,
        usefulLifeYears: 3,
        annualDepreciation: 2200,
        accumulatedDepreciation: 2000,
        currentBookValue: 5800,
        depreciationMethod: 'straight_line',
        location: 'عنبر صناعة السجاد والتافتنج',
        responsiblePerson: 'فنان التافتنج',
        status: 'active',
        notes: 'مزدوج الوبرة مقصوصة ومقفولة، سرعات متغيرة حتى 45 غرزة في الثانية',
        maintenanceInterval: 'monthly',
        lastMaintenanceDate: '2026-02-10',
        nextMaintenanceDate: '2026-03-10',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `ast_${tenantId}_3`,
        tenantId,
        assetCode: 'AST-003',
        assetName: 'نول كليم وسجاد يدوي خشب زان 1.5 متر',
        name: 'نول كليم وسجاد يدوي خشب زان 1.5 متر',
        category: 'equipment',
        purchaseDate: '2024-11-01',
        purchaseCost: 4500,
        scrapValue: 800,
        usefulLifeYears: 8,
        annualDepreciation: 462.5,
        accumulatedDepreciation: 580,
        currentBookValue: 3920,
        depreciationMethod: 'straight_line',
        location: 'قسم النسيج اليدوي والكليم',
        responsiblePerson: 'نساج الكليم الفني',
        status: 'active',
        notes: 'شاسيه خشب زان مجفف، مزود بمردود ومشط حديد ثقيل ومكوك',
        maintenanceInterval: 'quarterly',
        lastMaintenanceDate: '2026-01-05',
        nextMaintenanceDate: '2026-04-05',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `ast_${tenantId}_4`,
        tenantId,
        assetCode: 'AST-004',
        assetName: 'ماكينة نحت وتشذيب السجاد الكهربائية (Shearing Carver)',
        name: 'ماكينة نحت وتشذيب السجاد الكهربائية (Shearing Carver)',
        category: 'machinery',
        purchaseDate: '2025-04-20',
        purchaseCost: 3200,
        scrapValue: 500,
        usefulLifeYears: 3,
        annualDepreciation: 900,
        accumulatedDepreciation: 700,
        currentBookValue: 2500,
        depreciationMethod: 'straight_line',
        location: 'طاولة التشطيب ونحت الوبرة',
        responsiblePerson: 'مسؤول الفينيش والتنظيف',
        status: 'active',
        notes: 'مقص كهربائي بسرعة 6000 دورة/دقيقة لنحت تفاصيل السجاد والمجسمات ثلاثية الأبعاد',
        maintenanceInterval: 'monthly',
        lastMaintenanceDate: '2026-02-15',
        nextMaintenanceDate: '2026-03-15',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: `ast_${tenantId}_5`,
        tenantId,
        assetCode: 'AST-005',
        assetName: 'طقم مقصات ترزية ألمانية وملاقط ومكواة بخار للمكرمية والكروشيه',
        name: 'طقم مقصات ترزية ألمانية وملاقط ومكواة بخار للمكرمية والكروشيه',
        category: 'tools',
        purchaseDate: '2025-02-01',
        purchaseCost: 2400,
        scrapValue: 300,
        usefulLifeYears: 2,
        annualDepreciation: 1050,
        accumulatedDepreciation: 1050,
        currentBookValue: 1350,
        depreciationMethod: 'straight_line',
        location: 'طاولة قص وتجهيز الحبال والأقمشة',
        responsiblePerson: 'مشرف تجهيز الخامات',
        status: 'active',
        notes: 'مقصات ستانلس ثقيلة ومكواة عمودية لفك تعرجات الشراشيب والتمليس',
        maintenanceInterval: 'monthly',
        lastMaintenanceDate: '2026-02-01',
        nextMaintenanceDate: '2026-03-01',
        createdAt: now,
        updatedAt: now,
      },
    ];
    await db.fixedAssets.bulkPut(defaults);
    return defaults;
  },
  async saveFixedAsset(asset: FixedAsset): Promise<void> {
    await db.fixedAssets.put(asset);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_fixed_assets_changed', { detail: { tenantId: asset.tenantId } }));
    }
  },
  async deleteFixedAsset(tenantId: string, id: string): Promise<void> {
    await db.fixedAssets.delete(id);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_fixed_assets_changed', { detail: { tenantId } }));
    }
  },

  // PAYMENT REMINDERS FOR CUSTODIES & PENDING FINANCIAL COMMITMENTS
  async getPaymentReminders(tenantId: string): Promise<PaymentReminder[]> {
    return db.paymentReminders.where('tenantId').equals(tenantId).reverse().sortBy('createdAt');
  },

  async savePaymentReminder(reminder: PaymentReminder): Promise<void> {
    reminder.updatedAt = Date.now();
    await db.paymentReminders.put(reminder);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_payment_reminders_changed', { detail: { tenantId: reminder.tenantId } }));
    }
    await this.generateProactiveNotifications(reminder.tenantId);
  },

  async deletePaymentReminder(tenantId: string, id: string): Promise<void> {
    await db.paymentReminders.delete(id);
    // Clean up any associated notification
    await db.notifications.delete(`notif_rem_${id}`);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_payment_reminders_changed', { detail: { tenantId } }));
    }
    this.broadcastNotificationsUpdated();
  },

  // SYSTEM ACTIVITY AUDIT LOGS (تقرير حركة المنظومة)
  async logActivity(log: SystemActivityLog): Promise<void> {
    await db.activityLogs.put(log);
  },

  async getActivityLogs(tenantId: string): Promise<SystemActivityLog[]> {
    return db.activityLogs.where('tenantId').equals(tenantId).reverse().sortBy('timestamp');
  },

  // GENUINE AUTHENTICATION GATEWAY & VERIFICATION
  async seedDemoAuthIfEmpty(): Promise<void> {
    const count = await db.authUsers.count();
    if (count > 0) return;

    const demoPasswordHash = await hashPassword('123456');
    await db.authUsers.put({
      id: 'auth_demo_1',
      email: 'artisan@alshams.craft',
      passwordHash: demoPasswordHash,
      tenantId: 'tenant_demo_artisan_sara',
      brandName: 'شمس آرت للمكرمية اليدوية',
      artistName: 'سارة عبد الرحمن',
      createdAt: Date.now(),
    });

    await db.authUsers.put({
      id: 'auth_demo_2',
      email: 'sara@alshams.craft',
      passwordHash: demoPasswordHash,
      tenantId: 'tenant_demo_artisan_sara',
      brandName: 'شمس آرت للمكرمية اليدوية',
      artistName: 'سارة عبد الرحمن',
      createdAt: Date.now(),
    });
  },

  async registerAuthUser(params: {
    email: string;
    password: string;
    brandName: string;
    artistName: string;
    gender: 'male' | 'female';
    country: string;
    callingCode: string;
    currency: string;
    currencySymbol: string;
    phoneNumber: string;
    logoUrl?: string;
  }): Promise<UserProfile> {
    const cleanEmail = params.email.toLowerCase().trim();
    const existing = await db.authUsers.where('email').equals(cleanEmail).first();
    if (existing) {
      throw new Error('البريد الإلكتروني مسجل بالفعل بالمنظومة، يرجى التوجه لتسجيل الدخول.');
    }

    const passwordHash = await hashPassword(params.password);
    const safeTenant = cleanEmail.replace(/[^a-zA-Z0-9]/g, '_');
    const tenantId = `tenant_${safeTenant}`;

    const authRecord: AuthUserRecord = {
      id: `auth_${Date.now()}`,
      email: cleanEmail,
      passwordHash,
      tenantId,
      brandName: params.brandName.trim(),
      artistName: params.artistName.trim(),
      createdAt: Date.now(),
    };
    await db.authUsers.put(authRecord);

    const profile: UserProfile = {
      id: `usr_${Date.now()}`,
      ownerUid: tenantId,
      workshopId: tenantId,
      tenantId,
      email: cleanEmail,
      brandName: params.brandName.trim(),
      artistName: params.artistName.trim(),
      gender: params.gender,
      country: params.country,
      currency: params.currency,
      currencySymbol: params.currencySymbol,
      phoneNumber: params.phoneNumber.trim(),
      selectedCrafts: ['macrame'],
      defaultVatPercent: 14,
      showTaxInfoOnInvoice: false,
      accountPasswordHash: passwordHash,
      socials: {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
      createdBy: cleanEmail,
    };
    await db.profiles.put(profile);
    // Do NOT dump fake stock/suppliers/employees into brand-new real workshops
    if (tenantId === 'workshop_demo') {
      await this.seedDemoDataIfEmpty(tenantId);
    }
    return profile;
  },

  async loginAuthUser(emailInput: string, passwordInput: string): Promise<UserProfile> {
    await this.seedDemoAuthIfEmpty();
    const cleanEmail = emailInput.toLowerCase().trim();
    const authRecord = await db.authUsers.where('email').equals(cleanEmail).first();

    if (!authRecord) {
      throw new Error('البريد الإلكتروني غير مسجل بالمنظومة! يرجى إنشاء حساب جديد أولاً.');
    }

    const inputHash = await hashPassword(passwordInput);
    if (inputHash !== authRecord.passwordHash) {
      throw new Error('كلمة المرور غير صحيحة، يرجى التأكد من كلمة المرور وإعادة المحاولة.');
    }

    const recTenantId = authRecord.tenantId || authRecord.workshopId || authRecord.id;
    let profile = await this.getProfile(recTenantId);
    if (!profile) {
      profile = {
        id: `usr_${Date.now()}`,
        ownerUid: recTenantId,
        workshopId: recTenantId,
        tenantId: recTenantId,
        email: cleanEmail,
        brandName: authRecord.brandName || 'ورشة الحرف',
        artistName: authRecord.artistName || 'فنان المشغولات',
        gender: 'female',
        country: 'جمهورية مصر العربية',
        currency: 'EGP',
        currencySymbol: 'جنيه',
        phoneNumber: '01000000000',
        selectedCrafts: ['macrame'],
        defaultVatPercent: 14,
        showTaxInfoOnInvoice: false,
        accountPasswordHash: authRecord.passwordHash,
        socials: {},
        createdAt: authRecord.createdAt || Date.now(),
        updatedAt: Date.now(),
        createdBy: cleanEmail,
      };
      await db.profiles.put(profile);
    }
    return profile;
  },

  // STRICT PASSWORD VERIFICATION
  async verifyPassword(tenantId: string, passwordInput: string): Promise<boolean> {
    const inputHash = await hashPassword(passwordInput);
    const authRecord = await db.authUsers.where('tenantId').equals(tenantId).first();
    if (authRecord) {
      return inputHash === authRecord.passwordHash;
    }

    const profile = await this.getProfile(tenantId);
    if (profile && profile.accountPasswordHash) {
      return inputHash === profile.accountPasswordHash || passwordInput === profile.accountPasswordHash;
    }
    return false;
  },

  // SECURE FACTORY RESET - PURGES ALL TABLES TO ABSOLUTE ZERO
  async wipeDatabaseWithAuth(tenantId: string, passwordInput: string, reason: string, userEmail: string): Promise<void> {
    const isValid = await this.verifyPassword(tenantId, passwordInput);
    if (!isValid) {
      throw new Error('كلمة المرور غير صحيحة! تم منع تصفير قاعدة البيانات لحماية أصول الورشة.');
    }

    if (!reason || reason.trim().length < 5) {
      throw new Error('يرجى كتابة سبب معتمد وموثق لطلب تصفير البيانات.');
    }

    // 1. Log the reset action before clearing
    await this.logActivity({
      id: 'act_' + Date.now(),
      tenantId,
      actionType: 'db_reset_attempt',
      entityType: 'database',
      entityId: 'all_tables',
      entityName: 'تصفير شامل لقاعدة البيانات',
      userEmail,
      reason,
      authorizedByPassword: true,
      timestamp: Date.now(),
      details: 'تم تفريغ كافة الجداول الحرفية (أصول، مبيعات، عملاء، موردين، عمالة) والعودة لنقطة الصفر المطلق',
    });

    // 2. PURGE ALL REVENUES, EXPENSES, CUSTOMERS, SUPPLIERS, MATERIAL INVENTORIES, EMPLOYEES & NOTIFICATIONS
    await db.orders.where('tenantId').equals(tenantId).delete();
    await db.rawMaterials.where('tenantId').equals(tenantId).delete();
    await db.inventoryTransactions.where('tenantId').equals(tenantId).delete();
    await db.suppliers.where('tenantId').equals(tenantId).delete();
    await db.supplierInvoices.where('tenantId').equals(tenantId).delete();
    await db.customers.where('tenantId').equals(tenantId).delete();
    await db.employees.where('tenantId').equals(tenantId).delete();
    await db.employeePayouts.where('tenantId').equals(tenantId).delete();
    await db.safeTransactions.where('tenantId').equals(tenantId).delete();
    await db.adminExpenses.where('tenantId').equals(tenantId).delete();
    await db.products.where('tenantId').equals(tenantId).delete();
    await db.notifications.where('tenantId').equals(tenantId).delete();
    await db.aiKnowledgeBase.where('tenantId').equals(tenantId).delete();
    await db.operationDrafts.where('tenantId').equals(tenantId).delete();
  },

  // BROADCAST NOTIFICATION EVENT TO REACT APP INSTANTLY
  broadcastNotificationsUpdated() {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alshams_notifications_changed'));
    }
  },

  // NOTIFICATIONS ENGINE
  async getNotifications(rawTenantId: string): Promise<NotificationItem[]> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    return db.notifications.where('tenantId').equals(tenantId).reverse().sortBy('createdAt');
  },

  async markNotificationAsRead(id: string): Promise<void> {
    const item = await db.notifications.get(id);
    if (item) {
      item.isRead = true;
      await db.notifications.put(item);
      this.broadcastNotificationsUpdated();
    }
  },

  async markAllNotificationsAsRead(rawTenantId: string): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const items = await db.notifications.where('tenantId').equals(tenantId).toArray();
    for (const item of items) {
      item.isRead = true;
      await db.notifications.put(item);
    }
    this.broadcastNotificationsUpdated();
  },

  getDismissedNotificationSignatures(rawTenantId: string): Record<string, string> {
    const tenantId = getCachedCurrentWorkshopId(rawTenantId) || rawTenantId;
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(`alshams_dismissed_notifs_${tenantId}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  setDismissedNotificationSignature(rawTenantId: string, notifId: string, signature: string) {
    const tenantId = getCachedCurrentWorkshopId(rawTenantId) || rawTenantId;
    try {
      if (typeof localStorage === 'undefined') return;
      const map = this.getDismissedNotificationSignatures(tenantId);
      map[notifId] = signature;
      localStorage.setItem(`alshams_dismissed_notifs_${tenantId}`, JSON.stringify(map));
    } catch {}
  },

  async deleteNotification(id: string): Promise<void> {
    const item = await db.notifications.get(id);
    if (item) {
      const tenantId = item.tenantId || 'default';
      this.setDismissedNotificationSignature(tenantId, item.id, `${item.title || ''}::${item.message || ''}`);
      await db.notifications.delete(id);
      this.broadcastNotificationsUpdated();
    }
  },

  async putNotification(notification: NotificationItem): Promise<void> {
    await db.notifications.put(notification);
    this.broadcastNotificationsUpdated();
  },

  async clearAllNotifications(rawTenantId: string): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    if (!tenantId) return;
    await db.notifications.where('tenantId').equals(tenantId).delete();
    this.broadcastNotificationsUpdated();
  },

  async updateOrderStatus(rawTenantId: string, orderId: string, newStatus: any): Promise<void> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    const order = await db.orders.get(orderId);
    if (order && order.tenantId === tenantId) {
      order.status = newStatus;
      await db.orders.put(order);

      // Log status change
      await this.logActivity({
        id: 'act_' + Date.now(),
        tenantId,
        actionType: 'price_recalibration',
        entityType: 'order',
        entityId: orderId,
        entityName: `تحديث حالة الطلبية #${orderId.slice(-4)} إلى ${newStatus}`,
        userEmail: 'system',
        reason: 'تحديث حالة التنفيذ من جرس الإشعارات',
        authorizedByPassword: true,
        timestamp: Date.now(),
      });
      this.broadcastNotificationsUpdated();
    }
  },

  async generateProactiveNotifications(rawTenantId: string, profile?: UserProfile): Promise<void> {
    try {
      const tenantId = await getCurrentWorkshopId(profile || rawTenantId);
      const now = Date.now();
      const currentProf = profile || (await this.getProfile(tenantId));
      const isAdmin = isUserAdmin(currentProf);
      const subRole: 'artisan' | 'supplier' =
        (currentProf as any)?.accountRole === 'supplier' ? 'supplier' : 'artisan';
      const userSub = getStoredUserSubscription(
        currentProf?.ownerUid || currentProf?.id || tenantId
      );

      // تحديد الإشعارات المسموح بها بدقة حسب باقات اشتراك المستخدم الحالية فقط
      const canInventoryAlerts = isModuleUnlockedBySubscription(
        subRole === 'supplier' ? 'supplier_warehouse_erp' : 'inventory_materials',
        userSub,
        subRole,
        isAdmin
      );
      const canSalesOrderAlerts = isModuleUnlockedBySubscription(
        subRole === 'supplier' ? 'supplier_orders' : 'sales',
        userSub,
        subRole,
        isAdmin
      );
      const canFinanceAlerts = isModuleUnlockedBySubscription(
        subRole === 'supplier' ? 'supplier_finance' : 'treasuries',
        userSub,
        subRole,
        isAdmin
      );

      let notificationsMutated = false;

      // تطهير لمرة واحدة لأي إشعارات قديمة عالقة (مثل تذكيرات إغلاق الورشة القديمة قبل ربط الاشتراكات)
      const purgeFlagKey = `alshams_notif_sub_purge_v2_${tenantId}`;
      try {
        if (typeof localStorage !== 'undefined' && !localStorage.getItem(purgeFlagKey)) {
          const allOld = await db.notifications.where('tenantId').equals(tenantId).toArray();
          for (const oldN of allOld) {
            if (
              oldN.type === 'daily_sales_reminder' ||
              oldN.type === 'milestone_sales' ||
              oldN.type === 'stock_depletion' ||
              oldN.type === 'upcoming_delivery' ||
              oldN.type === 'upcoming_deposit' ||
              oldN.type === 'overdue_deposit'
            ) {
              await db.notifications.delete(oldN.id);
              notificationsMutated = true;
            }
          }
          localStorage.setItem(purgeFlagKey, String(now));
        }
      } catch {}

      const existingNotifs = await db.notifications.where('tenantId').equals(tenantId).toArray();

      // حذف فوري لأي إشعار يخص باقة غير مشترك بها المستخدم حالياً
      const filteredExisting: NotificationItem[] = [];
      for (const notif of existingNotifs) {
        const shouldPurge =
          (notif.type === 'stock_depletion' && !canInventoryAlerts) ||
          ((notif.type === 'upcoming_delivery' || notif.type === 'milestone_sales') && !canSalesOrderAlerts) ||
          ((notif.type === 'upcoming_deposit' || notif.type === 'overdue_deposit') && !canFinanceAlerts) ||
          (notif.type === 'daily_sales_reminder' &&
            (!canSalesOrderAlerts || !canFinanceAlerts || currentProf?.enableDailySalesReminder !== true));

        if (shouldPurge) {
          await db.notifications.delete(notif.id);
          notificationsMutated = true;
        } else {
          filteredExisting.push(notif);
        }
      }

      const existingTitles = new Set(filteredExisting.map((n) => n.title));
      const dismissedMap = this.getDismissedNotificationSignatures(tenantId);

      // 1. Automatic Stock Depletion Alerts (فقط إذا كانت باقة المخازن مفعلة)
      if (canInventoryAlerts) {
        const materials = await this.getRawMaterials(tenantId);
        const activeMatMap = new Map(materials.map((m) => [m.id, m]));
        let localStockMap: Record<
          string,
          { currentStock?: number; minAlertThreshold?: number; warehouseTracked?: boolean }
        > = {};
        try {
          if (typeof window !== 'undefined') {
            const rawStock = localStorage.getItem('alshams_mat_stock_' + tenantId);
            if (rawStock) localStockMap = JSON.parse(rawStock);
          }
        } catch {}

        for (const notif of filteredExisting) {
          if (notif.type !== 'stock_depletion') continue;
          const relId = notif.relatedItemId || notif.id.replace(/^notif_stock_/, '');
          const mat = activeMatMap.get(relId);
          const stEntry = localStockMap[relId];
          const isTracked = Boolean(
            stEntry?.warehouseTracked === true || (mat as any)?.warehouseTracked === true
          );
          const th = stEntry
            ? Number(stEntry.minAlertThreshold) || 0
            : Number(mat?.minAlertThreshold ?? mat?.reorderLevel ?? 0);
          const cur = stEntry ? Number(stEntry.currentStock) || 0 : Number(mat?.currentStock) || 0;

          if (!mat || mat.isActive === false || !isTracked || th <= 0 || cur > th) {
            await db.notifications.delete(notif.id);
            notificationsMutated = true;
          }
        }

        for (const mat of materials) {
          if (mat.isActive === false) continue;
          const stEntry = localStockMap[mat.id];
          const isWarehouseTracked = Boolean(
            stEntry?.warehouseTracked === true || (mat as any)?.warehouseTracked === true
          );
          if (!isWarehouseTracked) continue;

          const threshold = stEntry
            ? Number(stEntry.minAlertThreshold) || 0
            : Number(mat.minAlertThreshold ?? mat.reorderLevel ?? 0);
          if (threshold <= 0) continue;

          const currentStock = stEntry ? Number(stEntry.currentStock) || 0 : Number(mat.currentStock) || 0;
          const isDepleted = currentStock <= threshold;
          const alertId = 'notif_stock_' + mat.id;
          const existingStockAlert = filteredExisting.find(
            (n) => n.type === 'stock_depletion' && (n.relatedItemId === mat.id || n.id === alertId)
          );

          if (isDepleted) {
            const shortage = Number((threshold - currentStock).toFixed(2));
            const title = `⚠️ تنبيه حد الطلب الأدنى: خامة "${mat.materialName}"`;
            const message =
              currentStock <= 0
                ? `نفدت خامة "${mat.materialName}" بالكامل من المخزن (الرصيد: 0 ${mat.unit})! حد الطلب الأدنى المحدد هو (${threshold} ${mat.unit}). يرجى إصدار أمر شراء وتوريد عاجل لمنع توقف الإنتاج.`
                : `انخفض رصيد الخامة "${mat.materialName}" إلى (${currentStock} ${mat.unit}) وهو أقل من أو يساوي حد الطلب الأدنى المحدد (${threshold} ${mat.unit}) بنقص (${shortage} ${mat.unit}). يرجى المبادرة بإصدار أمر توريد عاجل.`;

            const sig = `${title}::${message}`;
            if (dismissedMap[alertId] === sig) {
              continue;
            }

            if (!existingStockAlert) {
              await db.notifications.put({
                id: alertId,
                tenantId,
                type: 'stock_depletion',
                title,
                message,
                isRead: false,
                relatedItemId: mat.id,
                createdAt: now,
              });
              notificationsMutated = true;
            } else {
              const contentChanged = existingStockAlert.message !== message;
              await db.notifications.put({
                ...existingStockAlert,
                title,
                message,
                isRead: contentChanged ? false : existingStockAlert.isRead,
                createdAt: contentChanged ? now : existingStockAlert.createdAt,
              });
              if (contentChanged) notificationsMutated = true;
            }
          } else if (existingStockAlert) {
            await db.notifications.delete(existingStockAlert.id);
            notificationsMutated = true;
          }
        }
      }

      // 2 & 3 & 4. Upcoming Deliveries, Deposit Reminders, and Milestones (فقط إذا كانت باقة المبيعات/المالية مفعلة)
      if (canSalesOrderAlerts || canFinanceAlerts) {
        const orders = await this.getOrders(tenantId);
        for (const ord of orders) {
          if (canSalesOrderAlerts && ord.deliveryDate && ord.status !== 'delivered') {
            const targetTime = new Date(ord.deliveryDate).getTime();
            const diffDays = Math.ceil((targetTime - now) / 86400000);

            if (diffDays >= 0 && diffDays <= 2) {
              const title = `⏰ موعد تسليم قريب: طلبية ${ord.customerName}`;
              if (!existingTitles.has(title)) {
                await db.notifications.put({
                  id: 'notif_deliv_' + ord.id,
                  tenantId,
                  type: 'upcoming_delivery',
                  title,
                  message: `متبقي ${diffDays === 0 ? 'اليوم فقط' : diffDays + ' يوم'} على موعد تسليم طلبية "${ord.productName || 'المنتج'}" للعميل ${ord.customerName}.`,
                  isRead: false,
                  relatedOrderId: ord.id,
                  createdAt: now,
                });
                notificationsMutated = true;
              }
            } else if (diffDays < 0) {
              const title = `🚨 تأخير موعد تسليم: طلبية ${ord.customerName}`;
              if (!existingTitles.has(title)) {
                await db.notifications.put({
                  id: 'notif_overdue_' + ord.id,
                  tenantId,
                  type: 'upcoming_delivery',
                  title,
                  message: `تجاوزت الطلبية موعد التسليم المحدد (${ord.deliveryDate}). يرجى متابعة الشحن والتسليم.`,
                  isRead: false,
                  relatedOrderId: ord.id,
                  createdAt: now,
                });
                notificationsMutated = true;
              }
            }
          }

          if (canFinanceAlerts && ord.depositPhases) {
            const phases = [
              { num: 1, amount: ord.depositPhases.phase1Amount, date: ord.depositPhases.phase1Date, paid: ord.depositPhases.phase1Paid },
              { num: 2, amount: ord.depositPhases.phase2Amount, date: ord.depositPhases.phase2Date, paid: ord.depositPhases.phase2Paid },
              { num: 3, amount: ord.depositPhases.phase3Amount, date: ord.depositPhases.phase3Date, paid: ord.depositPhases.phase3Paid },
            ];

            for (const ph of phases) {
              if (ph.amount > 0 && !ph.paid && ph.date) {
                const targetTime = new Date(ph.date).getTime();
                const diffDays = Math.ceil((targetTime - now) / 86400000);

                if (diffDays <= 2) {
                  const title = `💰 استحقاق دفعة (${ph.num}): عميل ${ord.customerName}`;
                  if (!existingTitles.has(title)) {
                    await db.notifications.put({
                      id: 'notif_phase_' + ord.id + '_' + ph.num,
                      tenantId,
                      type: 'upcoming_deposit',
                      title,
                      message: `موعد تحصيل الدفعة رقم (${ph.num}) بقيمة ${ph.amount} جنيه للعميل ${ord.customerName} مستحقة بتاريخ ${ph.date}.`,
                      isRead: false,
                      relatedOrderId: ord.id,
                      createdAt: now,
                    });
                    notificationsMutated = true;
                  }
                }
              }
            }
          }
        }

        if (canSalesOrderAlerts) {
          const totalPaidOrders = orders.filter((o) => (o.amountPaid || o.paidAmount || 0) > 0);
          if (totalPaidOrders.length >= 3) {
            const title = `🏆 إنجاز ورشة: نشاط مبيعات متميز اليوم!`;
            if (!existingTitles.has(title)) {
              await db.notifications.put({
                id: 'notif_milestone_' + Math.floor(now / 86400000),
                tenantId,
                type: 'milestone_sales',
                title,
                message: `تهانينا! حققت الورشة أعلى وتيرة تسجيل طلبيات ومبيعات اليوم. استمر في التميز والإبداع!`,
                isRead: false,
                createdAt: now,
              });
              notificationsMutated = true;
            }
          }
        }
      }

      // 5. Daily Sales Review Reminder — فقط للمشتركين في باقة المبيعات + الخزينة، وعند التفعيل الاختياري الصريح من الإعدادات
      const reminderEnabled =
        canSalesOrderAlerts &&
        canFinanceAlerts &&
        currentProf?.enableDailySalesReminder === true;
      const todayStr = new Date().toISOString().split('T')[0];
      const dailyNotifId = `notif_daily_sales_${tenantId}_${todayStr}`;
      const existingDailyNotif = filteredExisting.find(
        (n) => n.id === dailyNotifId || (n.type === 'daily_sales_reminder' && n.id.includes(todayStr))
      );

      if (reminderEnabled) {
        const mode = currentProf?.dailySalesReminderMode || 'closing_offset';
        const closingHour = currentProf?.workshopClosingHour || '21:00';
        const fixedTime = currentProf?.dailySalesReminderTime || '20:00';

        let title = '📊 تذكير يومي: مراجعة مبيعات اليوم قبل الإغلاق';
        let message =
          'تذكير ودّي: يُرجى مراجعة وتدقيق مبيعات وحركات اليوم وتسجيل الدفعات النقدية قبل الإغلاق لضمان دقة الأرصدة.';

        if (mode === 'closing_offset') {
          title = `📊 تذكير قبل إغلاق الورشة (المحدد ${closingHour})`;
          message = `تذكير قبل ساعة من موعد الإغلاق (${closingHour}): يُرجى تدقيق مبيعات اليوم، مراجعة فواتير العملاء، ومطابقة حركة الخزينة.`;
        } else {
          title = `📊 تذكير مجدول (${fixedTime}): مراجعة مبيعات اليوم`;
          message = `تذكير يومي مجدول في تمام الساعة ${fixedTime}: يُرجى مراجعة مبيعات اليوم وتسجيل المقبوضات وتحديث حركة المخزون.`;
        }

        if (!existingDailyNotif) {
          const dailySig = `${title}::${todayStr}`;
          if (dismissedMap[dailyNotifId] !== dailySig) {
            await db.notifications.put({
              id: dailyNotifId,
              tenantId,
              type: 'daily_sales_reminder',
              title,
              message,
              isRead: false,
              createdAt: now,
            });
            notificationsMutated = true;
          }
        } else if (existingDailyNotif.title !== title || existingDailyNotif.message !== message) {
          await db.notifications.put({
            ...existingDailyNotif,
            title,
            message,
          });
          notificationsMutated = true;
        }
      } else if (existingDailyNotif) {
        await db.notifications.delete(existingDailyNotif.id);
        notificationsMutated = true;
      }

      // 6. Custody & Pending Financial Commitment Payment Reminders (فقط للمشتركين في باقة المالية والخزينة)
      if (canFinanceAlerts) {
        const reminders = await this.getPaymentReminders(tenantId);
        for (const rem of reminders) {
          if (rem.status === 'pending' && rem.dueDate) {
            const targetTime = new Date(rem.dueDate).getTime();
            const diffDays = Math.ceil((targetTime - now) / 86400000);
            const alertThresholdDays = Number(rem.reminderDaysBefore ?? 2);
            const alertId = `notif_rem_${rem.id}`;
            const existingRemNotif = filteredExisting.find((n) => n.id === alertId);

            if (diffDays < 0) {
              const daysOverdue = Math.abs(diffDays);
              const title = `🚨 تأخر استحقاق التزام مالي: ${rem.title}`;
              const message = `تأخر سداد/تسوية ${rem.targetType === 'custody' ? 'العهدة' : 'الالتزام'} "${rem.title}" بمبلغ (${Number(rem.amount || 0).toLocaleString()} ج.م) المستحق بتاريخ ${rem.dueDate} بمقدار ${daysOverdue} يوم. يرجى المتابعة وسداد المبلغ فوراً.`;
              if (dismissedMap[alertId] !== `${title}::${message}`) {
                await db.notifications.put({
                  id: alertId,
                  tenantId,
                  type: 'overdue_deposit',
                  title,
                  message,
                  isRead: false,
                  relatedItemId: rem.id,
                  createdAt: now,
                });
                notificationsMutated = true;
              }
            } else if (diffDays <= alertThresholdDays) {
              const title = diffDays === 0
                ? `⚠️ استحقاق اليوم: ${rem.title}`
                : `⏰ اقتراب موعد سداد التزام: ${rem.title}`;
              const message = diffDays === 0
                ? `موعد سداد أو تسوية "${rem.title}" بمبلغ (${Number(rem.amount || 0).toLocaleString()} ج.م) مستحق اليوم! يرجى إتمام الإجراء وإثباته في الخزينة.`
                : `متبقي ${diffDays} يوم على موعد استحقاق "${rem.title}" بمبلغ (${Number(rem.amount || 0).toLocaleString()} ج.م) المحدد بتاريخ ${rem.dueDate}.`;

              if (!existingRemNotif) {
                if (dismissedMap[alertId] !== `${title}::${message}`) {
                  await db.notifications.put({
                    id: alertId,
                    tenantId,
                    type: 'upcoming_deposit',
                    title,
                    message,
                    isRead: false,
                    relatedItemId: rem.id,
                    createdAt: now,
                  });
                  notificationsMutated = true;
                }
              } else {
                await db.notifications.put({
                  ...existingRemNotif,
                  title,
                  message,
                });
              }
            } else if (existingRemNotif) {
              await db.notifications.delete(alertId);
              notificationsMutated = true;
            }
          } else if (rem.status === 'settled' || rem.status === 'cancelled') {
            const alertId = `notif_rem_${rem.id}`;
            await db.notifications.delete(alertId);
          }
        }
      }

      if (notificationsMutated) {
        this.broadcastNotificationsUpdated();
      }
    } catch (err) {
      console.error('Notification generator error:', err);
    }
  },

  // OPERATION & CALCULATOR DRAFTS (حفظ مسودات العمليات والأوامر للحماية من انقطاع الاتصال)
  async saveOperationDraft(draft: OperationDraft): Promise<void> {
    draft.updatedAt = Date.now();
    await db.operationDrafts.put(draft);
  },

  async getOperationDraft(tenantId: string, type: string, draftId?: string): Promise<OperationDraft | undefined> {
    if (draftId) {
      const item = await db.operationDrafts.get(draftId);
      if (item && item.tenantId === tenantId) return item;
    }
    return db.operationDrafts
      .where('tenantId')
      .equals(tenantId)
      .filter((d) => d.type === type)
      .reverse()
      .sortBy('updatedAt')
      .then((items) => items[0]);
  },

  async markDraftSynced(id: string, synced: boolean = true): Promise<void> {
    const draft = await db.operationDrafts.get(id);
    if (draft) {
      draft.syncedToCloud = synced;
      draft.updatedAt = Date.now();
      await db.operationDrafts.put(draft);
    }
  },

  async deleteOperationDraft(id: string): Promise<void> {
    await db.operationDrafts.delete(id);
  },

  async getRecentOperationDrafts(tenantId: string, limit = 10): Promise<OperationDraft[]> {
    return db.operationDrafts
      .where('tenantId')
      .equals(tenantId)
      .reverse()
      .sortBy('updatedAt')
      .then((items) => items.slice(0, limit));
  },

  // LOCAL AI OVERRIDES
  async logArtisanOverride(knowledge: AIKnowledgeItem): Promise<void> {
    await db.aiKnowledgeBase.put(knowledge);
  },

  async getArtisanOverrides(tenantId: string): Promise<AIKnowledgeItem[]> {
    return db.aiKnowledgeBase.where('tenantId').equals(tenantId).reverse().sortBy('timestamp');
  },

  // AUTO-CLEANUP: Zero out legacy auto-seeded fake stock (e.g. mat_yarn_* 15kg) when workshop has zero real warehouse transactions
  async purgeAutoSeededFakeMaterialStock(rawTenantId: string): Promise<number> {
    const tenantId = await getCurrentWorkshopId(rawTenantId);
    if (!tenantId || tenantId === 'workshop_demo') return 0;
    const sessionKey = `alshams_purged_fake_stock_v1_${tenantId}`;
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionKey) === '1') {
        return 0;
      }
    } catch {}

    try {
      const [mats, txs, invoices] = await Promise.all([
        db.rawMaterials.where('tenantId').equals(tenantId).toArray(),
        db.inventoryTransactions.where('tenantId').equals(tenantId).count(),
        db.supplierInvoices.where('tenantId').equals(tenantId).count(),
      ]);

      // Read explicitly user-adjusted stock map so we NEVER touch real user entries
      let userStockMap: Record<string, any> = {};
      try {
        const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('alshams_mat_stock_' + tenantId) : null;
        if (raw) userStockMap = JSON.parse(raw) || {};
      } catch {}

      const hasRealMovements = txs > 0 || invoices > 0;
      let cleanedCount = 0;

      for (const m of mats) {
        const isAutoSeededId =
          typeof m.id === 'string' &&
          (m.id.startsWith('mat_yarn_') ||
            /^mat_(1|2|3|4|5|crochet_\d+|zigzag_\d+|supp_\d+|tuft_\d+|kilim_\d+)$/.test(m.id));
        const userExplicitlySet = Boolean(userStockMap[m.id]);

        if (isAutoSeededId && !userExplicitlySet && !hasRealMovements && (Number(m.currentStock) > 0 || Number(m.minAlertThreshold) > 0)) {
          await db.rawMaterials.update(m.id, {
            currentStock: 0,
            minAlertThreshold: 0,
            warehouseTracked: false,
            updatedAt: Date.now(),
          });
          cleanedCount++;
        }
      }

      try {
        if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(sessionKey, '1');
      } catch {}
      return cleanedCount;
    } catch {
      return 0;
    }
  },

  // DEMO SEED (only for explicit workshop_demo, and ALWAYS with 0 fake stock on materials)
  async seedDemoDataIfEmpty(tenantId: string): Promise<void> {
    if (tenantId !== 'workshop_demo') return;
    const existing = await db.rawMaterials.where('tenantId').equals(tenantId).count();
    if (existing > 0) return;

    // Seed raw materials
    const sampleMaterials: RawMaterialItem[] = [
      {
        id: 'mat_1',
        tenantId,
        materialName: 'خيط قطن مجدول 4 مم طبيعي',
        category: 'خيوط',
        unit: 'كيلو',
        currentStock: 25.0,
        costPerUnit: 180,
        costPerGram: 0.18,
        supplierName: 'مغزل المحلة الكبرى',
        warehouseLocation: 'المخزن الرئيسي - رف أ1',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      {
        id: 'mat_2',
        tenantId,
        materialName: 'خيط قطن محلول 4 مم سوفت',
        category: 'خيوط',
        unit: 'كيلو',
        currentStock: 15.0,
        costPerUnit: 160,
        costPerGram: 0.16,
        supplierName: 'مؤسسة النساجون اليدويون',
        warehouseLocation: 'المخزن الرئيسي - رف أ2',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 4,
        isActive: true,
      },
      {
        id: 'mat_3',
        tenantId,
        materialName: 'عصا زان معالجة 70 سم',
        category: 'أخشاب وشاسيهات',
        unit: 'قطعة',
        currentStock: 30,
        costPerUnit: 45,
        costPerGram: 45,
        supplierName: 'نجارة الفنون الطبيعية',
        warehouseLocation: 'المخزن - قسم الأخشاب',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 8,
        isActive: true,
      },
      {
        id: 'mat_4',
        tenantId,
        materialName: 'خرز خشبي طبيعي معالج 20 مم',
        category: 'إكسسوارات ومعادن',
        unit: 'قطعة',
        currentStock: 200,
        costPerUnit: 2.5,
        costPerGram: 2.5,
        supplierName: 'معادن وأخشاب خان الخليلي',
        warehouseLocation: 'صندوق الإكسسوارات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 30,
        isActive: true,
      },
      {
        id: 'mat_5',
        tenantId,
        materialName: 'حلقات معدنية ذهبية 5 سم',
        category: 'إكسسوارات ومعادن',
        unit: 'قطعة',
        currentStock: 80,
        costPerUnit: 8,
        costPerGram: 8,
        supplierName: 'معادن خان الخليلي',
        warehouseLocation: 'صندوق الإكسسوارات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 15,
        isActive: true,
      },
      {
        id: 'mat_crochet_1',
        tenantId,
        materialName: 'خيط كليم تركي / مصري',
        category: 'خيوط كروشيه',
        unit: 'كيلو',
        currentStock: 20.0,
        costPerUnit: 140,
        costPerGram: 0.14,
        supplierName: 'سوق الخيوط التخصصي',
        warehouseLocation: 'المخزن - رف الكروشيه 1',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      {
        id: 'mat_crochet_2',
        tenantId,
        materialName: 'خيط سلسلة حرير لامع',
        category: 'خيوط كروشيه',
        unit: 'كيلو',
        currentStock: 12.0,
        costPerUnit: 240,
        costPerGram: 0.24,
        supplierName: 'سوق الخيوط التخصصي',
        warehouseLocation: 'المخزن - رف الكروشيه 1',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 3,
        isActive: true,
      },
      {
        id: 'mat_crochet_3',
        tenantId,
        materialName: 'خيط مكرمية قطن 2-4 مم',
        category: 'خيوط كروشيه',
        unit: 'كيلو',
        currentStock: 18.0,
        costPerUnit: 175,
        costPerGram: 0.175,
        supplierName: 'مغزل المحلة الكبرى',
        warehouseLocation: 'المخزن - رف الكروشيه 2',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 4,
        isActive: true,
      },
      {
        id: 'mat_crochet_4',
        tenantId,
        materialName: 'خيط قيطان مجدول ناعم',
        category: 'خيوط كروشيه',
        unit: 'كيلو',
        currentStock: 10.0,
        costPerUnit: 185,
        costPerGram: 0.185,
        supplierName: 'سوق الخيوط التخصصي',
        warehouseLocation: 'المخزن - رف الكروشيه 2',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 3,
        isActive: true,
      },
      {
        id: 'mat_crochet_5',
        tenantId,
        materialName: 'صوف أكليريك / موهير شتوي',
        category: 'خيوط كروشيه',
        unit: 'شلة',
        currentStock: 35,
        costPerUnit: 45,
        costPerGram: 0.45,
        supplierName: 'وكالة الأصواف الفاخرة',
        warehouseLocation: 'المخزن - قسم الأصواف',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 8,
        isActive: true,
      },
      {
        id: 'mat_crochet_6',
        tenantId,
        materialName: 'قطن جولد / ديفا تركي ناعم',
        category: 'خيوط كروشيه',
        unit: 'شلة',
        currentStock: 40,
        costPerUnit: 55,
        costPerGram: 0.55,
        supplierName: 'مؤسسة الغزل والنسيج',
        warehouseLocation: 'المخزن - قسم القطنيات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 10,
        isActive: true,
      },
      {
        id: 'mat_crochet_7',
        tenantId,
        materialName: 'خيوط رافيا طبيعي / قش للشنط',
        category: 'خيوط كروشيه',
        unit: 'بكرة',
        currentStock: 25,
        costPerUnit: 70,
        costPerGram: 0.7,
        supplierName: 'مستلزمات الشنط اليدوية',
        warehouseLocation: 'المخزن - قسم القش والرافيا',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      // خامات حبال الزجزاج وخياطة الماكينة الدارجة في السوق المصري
      {
        id: 'mat_zigzag_1',
        tenantId,
        materialName: 'حبل قطن زجزاج محشي 5-8 مم',
        category: 'حبال زجزاج',
        unit: 'كيلو',
        currentStock: 30,
        costPerUnit: 165,
        costPerGram: 0.165,
        supplierName: 'مغزل الأقطان المصرية',
        warehouseLocation: 'المخزن - قسم الحبال',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      {
        id: 'mat_zigzag_2',
        tenantId,
        materialName: 'حبل زجزاج بوليستر متين',
        category: 'حبال زجزاج',
        unit: 'كيلو',
        currentStock: 20,
        costPerUnit: 140,
        costPerGram: 0.14,
        supplierName: 'شركة الخيوط الصناعية',
        warehouseLocation: 'المخزن - قسم الحبال',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 4,
        isActive: true,
      },
      {
        id: 'mat_zigzag_3',
        tenantId,
        materialName: 'خيط مكوك نايلون/بوليستر متين 1000م',
        category: 'مستلزمات حياكة',
        unit: 'بكرة',
        currentStock: 50,
        costPerUnit: 25,
        costPerGram: 25,
        supplierName: 'مستلزمات ماكينات الحياكة',
        warehouseLocation: 'دولاب المكوك والخيوط',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 10,
        isActive: true,
      },
      // الخامات التكميلية (أقمشة بطانة، سوست، أيدي جلد، إكسسوار ميتاليك)
      {
        id: 'mat_supp_1',
        tenantId,
        materialName: 'قماش بطانة سالسا / ستان حريري',
        category: 'أقمشة وبطانات',
        unit: 'متر',
        currentStock: 40,
        costPerUnit: 45,
        costPerGram: 45,
        supplierName: 'وكالة الأقمشة بالأزهر',
        warehouseLocation: 'رف الأقمشة والبطانات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 8,
        isActive: true,
      },
      {
        id: 'mat_supp_2',
        tenantId,
        materialName: 'قماش دك قطن مصري متين',
        category: 'أقمشة وبطانات',
        unit: 'متر',
        currentStock: 35,
        costPerUnit: 110,
        costPerGram: 110,
        supplierName: 'مغزل المحلة للأقطان',
        warehouseLocation: 'رف الأقمشة والبطانات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 6,
        isActive: true,
      },
      {
        id: 'mat_supp_3',
        tenantId,
        materialName: 'قماش كانفاه مخرم عالي الجودة للبانش نيدل',
        category: 'أقمشة وبطانات',
        unit: 'متر',
        currentStock: 25,
        costPerUnit: 130,
        costPerGram: 130,
        supplierName: 'مستلزمات التطريز اليدوي',
        warehouseLocation: 'رف الأقمشة والبطانات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      {
        id: 'mat_supp_4',
        tenantId,
        materialName: 'سوست بالمتر وجرارات عضم متينة',
        category: 'إكسسوارات ومعادن',
        unit: 'متر',
        currentStock: 60,
        costPerUnit: 15,
        costPerGram: 15,
        supplierName: 'محلات السوست والجرارات - العتبة',
        warehouseLocation: 'صندوق السوست والإكسسوار',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 10,
        isActive: true,
      },
      {
        id: 'mat_supp_5',
        tenantId,
        materialName: 'أيدي جلد طبيعي وصناعي للشنط',
        category: 'إكسسوارات ومعادن',
        unit: 'قطعة',
        currentStock: 30,
        costPerUnit: 45,
        costPerGram: 45,
        supplierName: 'ورش الجلود الطبيعية بمصر القديمة',
        warehouseLocation: 'صندوق الأيدي الجلدية',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 6,
        isActive: true,
      },
      {
        id: 'mat_supp_6',
        tenantId,
        materialName: 'حلقات إكسسوار ميتاليك ذهبي وفضي',
        category: 'إكسسوارات ومعادن',
        unit: 'قطعة',
        currentStock: 75,
        costPerUnit: 12,
        costPerGram: 12,
        supplierName: 'معادن خان الخليلي',
        warehouseLocation: 'صندوق الإكسسوارات',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 15,
        isActive: true,
      },
      // خامات التافتنج والكليم
      {
        id: 'mat_tuft_1',
        tenantId,
        materialName: 'قماش تافت مسطر أصلي',
        category: 'أقمشة وبطانات',
        unit: 'متر',
        currentStock: 30,
        costPerUnit: 115,
        costPerGram: 115,
        supplierName: 'مستلزمات التافتنج التخصصية',
        warehouseLocation: 'رول أقمشة التافت',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      {
        id: 'mat_tuft_2',
        tenantId,
        materialName: 'قماش ظهر مانع للانزلاق للسجاد',
        category: 'أقمشة وبطانات',
        unit: 'متر',
        currentStock: 25,
        costPerUnit: 80,
        costPerGram: 80,
        supplierName: 'مستلزمات التافتنج التخصصية',
        warehouseLocation: 'رول أقمشة التافت',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 4,
        isActive: true,
      },
      {
        id: 'mat_tuft_3',
        tenantId,
        materialName: 'غراء لاتكس سائل أصلي للسجاد',
        category: 'مواد تثبيت وغراء',
        unit: 'كيلو',
        currentStock: 20,
        costPerUnit: 120,
        costPerGram: 0.12,
        supplierName: 'كيماويات اللاتكس الطبيعي',
        warehouseLocation: 'ركن الكيماويات والغراء',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 4,
        isActive: true,
      },
      {
        id: 'mat_kilim_1',
        tenantId,
        materialName: 'خيط سداء قطن مبروم 100%',
        category: 'خيوط كليم',
        unit: 'كيلو',
        currentStock: 22,
        costPerUnit: 180,
        costPerGram: 0.18,
        supplierName: 'مغزل فوه للكليم',
        warehouseLocation: 'المخزن - رف خيوط الكليم',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 5,
        isActive: true,
      },
      {
        id: 'mat_kilim_2',
        tenantId,
        materialName: 'صوف غزل مصبوغ نقي للكليم',
        category: 'خيوط كليم',
        unit: 'كيلو',
        currentStock: 35,
        costPerUnit: 220,
        costPerGram: 0.22,
        supplierName: 'مصابغ الصوف الطبيعي - فوه',
        warehouseLocation: 'المخزن - رف خيوط الكليم',
        lastPurchaseDate: new Date().toISOString().split('T')[0],
        minAlertThreshold: 6,
        isActive: true,
      },
    ];

    for (const m of sampleMaterials) {
      await db.rawMaterials.put({
        ...m,
        currentStock: 0,
        minAlertThreshold: 0,
      });
    }

    // Seed supplier
    await db.suppliers.put({
      id: 'sup_1',
      workshopId: tenantId,
      tenantId,
      name: 'الحاج إبراهيم الشناوي',
      companyName: 'مغزل المحلة للأقطان التصديرية',
      phone: '01012345678',
      phoneNumber: '01012345678',
      materialSpecialty: 'خيوط قطن فاخر',
      address: 'المحلة الكبرى - شارع الإنتاج',
      totalInvoiced: 4500,
      totalPaid: 3500,
      currentBalance: 1000,
      totalPurchases: 4500,
      outstandingBalance: 1000,
      notes: 'مورد معتمد لخيوط القطن الفاخر درجة أولى',
      createdAt: Date.now() - 86400000 * 30,
      updatedAt: Date.now() - 86400000 * 30,
      createdBy: 'system',
    });

    // Seed HR employees
    await db.employees.put({
      id: 'emp_1',
      workshopId: tenantId,
      tenantId,
      fullName: 'مريم الدسوقي',
      role: 'حياكة مكرميات وجداريات فندقية',
      tier: 'خبير',
      phone: '01123456789',
      phoneNumber: '01123456789',
      hireDate: '2024-01-01',
      paymentType: 'piece_rate',
      baseWage: 50,
      currentAdvanceBalance: 0,
      isActive: true,
      totalEarned: 2400,
      totalPaid: 1800,
      currentBalance: 600,
      createdAt: Date.now() - 86400000 * 60,
      updatedAt: Date.now() - 86400000 * 60,
      createdBy: 'system',
    });

    await db.employees.put({
      id: 'emp_2',
      workshopId: tenantId,
      tenantId,
      fullName: 'ياسمين كمال',
      role: 'قص وتجهيز الخيوط والشراشيب',
      tier: 'متوسط',
      phone: '01234567890',
      phoneNumber: '01234567890',
      hireDate: '2024-02-01',
      paymentType: 'monthly',
      baseWage: 3500,
      currentAdvanceBalance: 0,
      isActive: true,
      totalEarned: 3500,
      totalPaid: 3500,
      currentBalance: 0,
      createdAt: Date.now() - 86400000 * 45,
      updatedAt: Date.now() - 86400000 * 45,
      createdBy: 'system',
    });

    // Seed customer
    await db.customers.put({
      id: 'cust_1',
      workshopId: tenantId,
      tenantId,
      name: 'مها الألفي (جاليري لمسات)',
      fullName: 'مها الألفي (جاليري لمسات)',
      phone: '01098765432',
      phoneNumber: '01098765432',
      city: 'القاهرة - المعادي',
      totalInvoiced: 3200,
      totalPaid: 2800,
      totalReturned: 0,
      currentBalance: 400,
      totalPurchases: 3200,
      outstandingBalance: 400,
      notes: 'عميلة دائمة - ديكورات معمارية وفلل',
      createdAt: Date.now() - 86400000 * 20,
      updatedAt: Date.now() - 86400000 * 20,
      createdBy: 'system',
    });
  },

  // Work Orders (أوامر التشغيل وتتبع الهالك محلياً وسحابياً)
  async getWorkOrders(rawTenantId: string): Promise<WorkOrderRecord[]> {
    try {
      const tenantId = await getCurrentWorkshopId(rawTenantId);
      const items = await db.workOrders
        .where('tenantId')
        .equals(tenantId)
        .reverse()
        .sortBy('createdAt');
      return items;
    } catch {
      return [];
    }
  },

  async saveWorkOrder(order: WorkOrderRecord, options?: { skipCloudQueue?: boolean }): Promise<void> {
    const rawTid = (order as any).tenantId || order.workshopId;
    const tenantId = rawTid ? await getCurrentWorkshopId(rawTid) : '';
    await db.workOrders.put({
      ...order,
      tenantId,
      workshopId: tenantId,
      updatedAt: Date.now(),
    } as any);

    if (!options?.skipCloudQueue && tenantId && tenantId !== 'default' && tenantId !== 'workshop_demo') {
      enqueueOfflineMutation({
        workshopId: tenantId,
        type: 'work_order_upsert',
        payload: {
          id: order.id,
          workshop_id: tenantId,
          order_number: order.orderNumber || `WO-${order.id.slice(-4)}`,
          product_name: order.productName || '',
          craft_id: order.craftId || null,
          category: order.category || null,
          target_quantity: Number(order.targetQuantity || 1),
          status: order.status || 'pending',
          assigned_employee_id: order.assignedEmployeeId || null,
          assigned_employee_name: order.assignedEmployeeName || null,
          assigned_employee_wage: Number(order.assignedEmployeeWage || 0),
          pulled_materials: order.pulledMaterials || [],
          returned_materials: order.returnedMaterials || [],
          scrap_items: order.scrapItems || [],
          finished_products_produced: Number(order.finishedProductsProduced || 0),
          total_consumed_materials_cost: Number(order.totalConsumedMaterialsCost || 0),
          total_labor_cost: Number(order.totalLaborCost || 0),
          total_production_cost: Number(order.totalProductionCost || 0),
          unit_cost_calculated: Number(order.unitCostCalculated || 0),
          start_date: order.startDate || null,
          notes: order.notes || '',
          updated_at: new Date().toISOString(),
        },
      });
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        flushOfflineMutations().catch(() => {});
      }
    }
  },

  async deleteWorkOrder(id: string): Promise<void> {
    await db.workOrders.delete(id);
  },

  async getNextWorkOrderNumber(rawTenantId: string): Promise<string> {
    try {
      const tenantId = await getCurrentWorkshopId(rawTenantId);
      const count = await db.workOrders.where('tenantId').equals(tenantId).count();
      return `WO-${String(count + 1).padStart(4, '0')}`;
    } catch {
      return `WO-${Date.now().toString().slice(-4)}`;
    }
  },
};
