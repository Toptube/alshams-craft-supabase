export type Gender = 'male' | 'female';

import type { ArtisanSkillLevel } from './artisanGrowth';
import { isEmailActiveAdmin, isPrimaryOwnerEmail } from '../lib/adminRoles';

export type CraftCategory =
  | 'رانر'
  | 'ستائر'
  | 'سجاد'
  | 'كوشن'
  | 'جدارية'
  | 'بوف'
  | 'كرسي'
  | 'أرجوحة'
  | 'نجف وإضاءة'
  | 'شنطة أو كلاتش';

export type Shape3DType =
  | 'flat'
  | 'circle'
  | 'cylinder'
  | 'square'
  | 'rectangle';

export type EmployeePaymentType = 'monthly' | 'daily' | 'piece_rate' | 'fixed_salary';
export type EmployeeTier = 'مبتدئ' | 'متوسط' | 'خبير' | string;
export type PaymentMethod = 'cash' | 'instapay' | 'wallet' | 'bank' | string;
export type TreasuryType = 'cash' | 'instapay' | 'wallet' | 'bank' | 'main' | string;
export type InvoiceStatus =
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'delivered'
  | 'in_progress'
  | 'packed'
  | 'shipping'
  | 'ready'
  | 'pending'
  | 'new'
  | string;
export type WorkOrderStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

export interface CountryConfig {
  code: string;
  name: string;
  flag: string;
  callingCode: string;
  currency: string;
  currencySymbol: string;
  phoneLength: number;
}

export type ThemeMode = 'light' | 'night_focus' | 'dark';

// 1. Workshop & User Profile
export interface WorkshopProfile {
  id: string; // workshopId == uid
  workshopId?: string;
  tenantId?: string;
  ownerUid: string;
  email: string;
  brandName: string;
  artistName: string;
  gender: Gender;
  phoneNumber: string;
  address?: string;
  country: string;
  callingCode?: string;
  currency: string;
  currencySymbol: string;
  selectedCrafts: string[]; // Craft IDs enabled by artisan e.g. ['macrame', 'crochet']
  defaultVatPercent: number; // default 14%
  defaultWholesaleDiscountPercent?: number; // نسبة الخصم من هامش الربح لحساب سعر الجملة (افتراضي 25%)
  commercialRegister?: string; // Optional
  taxCardNumber?: string; // Optional
  showTaxInfoOnInvoice: boolean;
  logoBase64?: string; // Artisan workshop logo (<=256px, <=150KB)
  logoUrl?: string;
  accountPasswordHash?: string;
  socials?: {
    facebook?: string;
    instagram?: string;
    tiktok?: string;
    youtube?: string;
    store?: string;
    website?: string;
  };
  familyNickname?: string;
  welcomeShown?: boolean;
  skillLevel?: ArtisanSkillLevel;
  assessmentScore?: number;
  role?: 'admin' | 'superadmin' | 'artisan' | 'manager' | string;
  enableDailySalesReminder?: boolean; // تفعيل تنبيه مراجعة مبيعات اليوم قبل الإغلاق (افتراضي: true)
  dailySalesReminderMode?: 'closing_offset' | 'fixed_time'; // قبل الإغلاق بساعة أو وقت محدد
  dailySalesReminderTime?: string; // وقت التنبيه الثابت (مثلاً 20:00)
  workshopClosingHour?: string; // موعد إغلاق الورشة المعتاد (مثلاً 21:00)
  isFrozen?: boolean;
  frozenReason?: string;
  frozenAt?: number;
  // Suspension & Ban & Appeals Enforcement
  status?: 'active' | 'suspended' | 'banned';
  suspension_reason?: string;
  suspensionReason?: string;
  suspension_duration?: string;
  suspensionDuration?: string;
  suspended_until?: string | number | null;
  suspendedUntil?: string | number | null;
  appeal_status?: 'none' | 'pending' | 'under_review' | 'rejected' | 'accepted';
  appealStatus?: 'none' | 'pending' | 'under_review' | 'rejected' | 'accepted';
  appeal_message?: string;
  appealMessage?: string;
  rejection_reason?: string;
  rejectionReason?: string;
  appeal_submitted_at?: string | number | null;
  appealSubmittedAt?: string | number | null;
  // Gamification & Recognition (التقييم والقلائد التكريمية)
  rating_stars?: number; // 1 to 5
  ratingStars?: number;
  medal?: 'bronze' | 'silver' | 'gold' | 'diamond' | null;
  medal_awarded_at?: string | number | null;
  medalAwardedAt?: string | number | null;
  medal_note?: string;
  medalNote?: string;
  // Store Slug (رابط المتجر النظيف المخصص)
  storeSlug?: string;
  store_slug?: string;
  // Granular Super Admin Visibility Controls
  hideStorefront?: boolean;
  hide_storefront?: boolean;
  hideFromMarket?: boolean;
  hide_from_market?: boolean;
  // Multi-role Platform Support (Artisan Workshop vs Material Supplier)
  accountRole?: 'artisan' | 'supplier';
  supplierId?: string;
  governorate?: string;
  businessTypes?: ('online' | 'shop' | 'factory')[];
  pricingModes?: ('retail' | 'wholesale' | 'both')[];
  supplySections?: string[];
  suppliedMaterials?: string[];
  storeConfig?: Record<string, any>;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export interface AdminAnnouncement {
  id: string;
  sender_id?: string;
  sender_name?: string;
  recipient_type: 'all' | 'specific';
  recipient_workshop_id?: string | null;
  recipient_workshop_name?: string | null;
  title: string;
  content: string;
  created_at: string;
}

export interface WorkshopMessageReceipt {
  id: string;
  message_id: string;
  workshop_id: string;
  read_at?: string | null;
  acknowledged_at?: string | null;
  reply_text?: string | null;
  replied_at?: string | null;
  announcement?: AdminAnnouncement;
  workshop_name?: string;
  artist_name?: string;
  phone_number?: string;
}

export function getDefaultFamilyNickname(artistName?: string, gender?: Gender): string {
  const firstName = (artistName || '').trim().split(/\s+/)[0] || (gender === 'female' ? 'فنانة' : 'فنان');
  return gender === 'female' ? `${firstName} الشمساوية` : `${firstName} الشمساوي`;
}

export function isPrimaryOwner(profile: WorkshopProfile | null | undefined): boolean {
  if (!profile?.email) return false;
  return isPrimaryOwnerEmail(profile.email);
}

export function isUserAdmin(profile: WorkshopProfile | null | undefined): boolean {
  if (!profile) return false;
  if (profile.email) {
    if (isPrimaryOwnerEmail(profile.email)) return true;
    if (isEmailActiveAdmin(profile.email)) return true;
    // If server explicitly marked this email as suspended/none in local role cache, block stale profile.role
    if (profile.role === 'admin' || profile.role === 'superadmin') {
      return isEmailActiveAdmin(profile.email);
    }
    return false;
  }
  if (profile.role === 'admin' || profile.role === 'superadmin') return true;
  return false;
}

export type UserProfile = WorkshopProfile;

// 2. Treasuries (الخزن)
export interface TreasuryItem {
  id: string;
  workshopId: string;
  name: string;
  type: TreasuryType;
  balance: number;
  isMain: boolean;
  accountNumber?: string;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export interface TreasuryTransaction {
  id: string;
  workshopId?: string;
  tenantId?: string;
  treasuryId?: string;
  treasuryName?: string;
  safeType?: string;
  channel?: string;
  recipient?: string;
  type:
    | 'deposit'
    | 'withdrawal'
    | 'transfer_in'
    | 'transfer_out'
    | 'invoice_payment'
    | 'expense'
    | 'salary_payout'
    | 'supplier_payment'
    | 'advance_payout'
    | 'customer_refund'
    | 'expense_payroll'
    | 'expense_admin'
    | string;
  amount: number;
  balanceAfter: number;
  relatedTreasuryId?: string;
  relatedTreasuryName?: string;
  referenceType?: 'invoice' | 'supplier_invoice' | 'expense' | 'payroll' | 'transfer' | 'advance' | string;
  referenceId?: string;
  description?: string;
  notes: string;
  date: string;
  createdAt: number;
  createdBy: string;
}

export interface PaymentReminder {
  id: string;
  tenantId: string;
  workshopId?: string;
  title: string;
  targetType: 'custody' | 'commitment' | 'supplier' | 'other';
  targetId?: string;
  targetName?: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  reminderDaysBefore: number; // e.g. 0, 1, 2, 7
  status: 'pending' | 'settled' | 'cancelled';
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

// 3. Revenues & Expenses
export interface ExpenseItem {
  id: string;
  workshopId?: string;
  tenantId?: string;
  safeType?: string;
  month?: string;
  paymentDate?: string;
  category: 'admin_costs' | 'transport' | 'marketing' | 'maintenance' | 'other' | string;
  categoryNameAr?: string;
  title: string;
  amount: number;
  currency?: string;
  exchangeRate?: number;
  baseCurrencyAmount?: number;
  originalAmount?: number;
  treasuryId?: string;
  treasuryName?: string;
  adminDetails?: {
    rent: number;
    water: number;
    electricity: number;
    officeFees: number;
  };
  periodId?: string;
  notes?: string;
  date?: string;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface RevenueItem {
  id: string;
  workshopId: string;
  category: 'sales' | 'consultation' | 'training' | 'other';
  title: string;
  amount: number;
  treasuryId: string;
  treasuryName: string;
  invoiceId?: string;
  periodId?: string;
  notes: string;
  date: string;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

// 4. Customers & Customer Invoices
export interface CustomerRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  name?: string;
  fullName?: string;
  phone?: string;
  phoneNumber?: string;
  country?: string;
  governorate?: string;
  city?: string;
  address?: string;
  totalInvoiced?: number;
  totalPaid?: number;
  totalReturned?: number;
  totalPurchases?: number;
  outstandingBalance?: number;
  currentBalance?: number; // positive = عليه مطلوب منه, negative = له رصيد عندنا
  notes?: string;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface InvoiceLineItem {
  id?: string;
  productId?: string;
  productName: string;
  category?: string;
  craftId?: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
  totalPrice: number;
  unitCostCalculated?: number;
  imageUrl?: string;
  color?: string;
  size?: string;
  notes?: string;
}

export interface InvoicePaymentRecord {
  id: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethod;
  treasuryId: string;
  treasuryName: string;
  notes?: string;
  createdAt: number;
}

export interface InvoiceReturnRecord {
  id: string;
  date: string;
  items: Array<{
    lineItemId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  totalAmount: number;
  refundMethod: 'credit_balance' | 'treasury_refund';
  treasuryId?: string;
  treasuryName?: string;
  notes?: string;
  createdAt: number;
}

export type OrderSourceType = 'direct_store' | 'marketplace' | 'manual';

export interface InvoiceRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  invoiceNumber?: string; // INV-0001
  orderNumber?: string;
  orderSource?: OrderSourceType;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  productName?: string;
  items?: InvoiceLineItem[];
  subtotal?: number;
  discount?: number;
  shipping?: number;
  vatEnabled?: boolean;
  vatPercent?: number; // 14%
  vatAmount?: number;
  returnsTotal?: number;
  totalAmount?: number;
  finalTotal?: number;
  paidAmount?: number;
  amountPaid?: number;
  remainingAmount?: number;
  status?: InvoiceStatus;
  deliveryDate?: string;
  depositPhases?: any;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  assignedEmployeeWage?: number;
  safeType?: string;
  price?: number;
  totalItemsPrice?: number;
  shippingCost?: number;
  paymentStatus?: string;
  paymentMethod?: PaymentMethod | string;
  payments?: InvoicePaymentRecord[];
  returns?: InvoiceReturnRecord[];
  periodId?: string;
  isLocked?: boolean;
  notes?: string;
  currency?: string;
  exchangeRate?: number;
  baseCurrencyAmount?: number;
  originalAmount?: number;
  advancePaymentAmount?: number;
  requiredDepositAmount?: number;
  depositVerificationCode?: string;
  advancePaymentMethod?: string;
  advancePaymentTransactionId?: string;
  advancePaymentReceiptUrl?: string;
  advancePaymentConfirmed?: boolean;
  governorate?: string;
  alternatePhone?: string;
  detailedAddress?: string;
  alternateAddress?: string;
  notesOrCustomDimensions?: string;
  selectedColor?: string;
  selectedSize?: string;
  isGuest?: boolean;
  loyaltyPointsEarned?: number;
  couponApplied?: string;
  isClientDataHiddenFromArtisan?: boolean;
  targetDeliveryDate?: string;
  productionDaysRemaining?: number;
  marketplaceStatus?: 'pending_approval' | 'in_production' | 'quality_check' | 'shipped' | 'delivered' | 'cancelled';
  date?: string;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

// 5. Suppliers & Supplier Invoices
export interface SupplierRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  name?: string;
  companyName?: string;
  supplierName?: string;
  phone?: string;
  phoneNumber?: string;
  contactNumber?: string;
  materialSpecialty?: string;
  materialType?: string;
  address?: string;
  totalInvoiced?: number;
  totalPaid?: number;
  totalPurchases?: number;
  outstandingBalance?: number;
  currentBalance?: number; // positive = له مطلوب منك, negative = عليه دفعت له زيادة
  notes?: string;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface SupplierInvoiceItem {
  id?: string;
  materialId?: string;
  materialName: string;
  quantity: number;
  unit: string;
  unitCost: number;
  totalCost: number;
}

export interface SupplierInvoiceRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  safeType?: string;
  invoiceNumber: string; // SUP-0001
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  items: SupplierInvoiceItem[];
  subtotal?: number;
  shipping?: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status?: InvoiceStatus;
  paymentMethod?: PaymentMethod | string;
  payments?: InvoicePaymentRecord[];
  periodId?: string;
  isLocked?: boolean;
  notes?: string;
  date: string;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

// 6. Warehouses & Stock Movements
export interface WarehouseRecord {
  id: 'materials' | 'products';
  workshopId: string;
  name: string;
  type: 'raw_materials' | 'finished_products';
  totalValue: number;
  itemCount: number;
}

export interface UnitRecord {
  id: string;
  workshopId?: string;
  name: string; // الوحدة الكبرى (كيلو، لتر، متر، قطعة، دستة، زوج، لفة، علبة، كيس)
  subUnit: string; // الوحدة الصغرى (جرام، مل، سم، مم، قطعة...)
  conversionFactor: number; // معامل التحويل: كم وحدة صغرى في الوحدة الكبرى
  isDefault?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface RawMaterialItem {
  id: string;
  workshopId?: string;
  tenantId?: string;
  supplierId?: string;
  materialName: string;
  category: string;
  materialCategory?: 'خامة أساسية' | 'خامة إضافية' | 'basic' | 'extra';
  unit: string;
  subUnit?: string;
  conversionFactor?: number;
  marketName?: string; // الاسم بالسوق (شلة / بكرة...)
  marketUnitRatio?: number; // الواحدة منها تساوي كم من الوحدة الكبرى
  currentStock: number;
  costPerUnit: number; // سعر الشراء / Weighted Average Cost
  costPerGram: number;
  supplierName?: string;
  warehouseLocation?: string;
  lastPurchaseDate?: string;
  minAlertThreshold: number; // حد الطلب الأدنى
  reorderLevel?: number;
  warehouseTracked?: boolean;
  isActive: boolean;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface FinishedProductItem {
  id: string;
  workshopId: string;
  productName: string;
  craftId: string;
  category: string;
  currentStock: number;
  costPerUnit: number; // COGS
  sellingPrice: number;
  productImageUrl?: string;
  minAlertThreshold: number;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

export type StockMovementType =
  | 'purchase'
  | 'purchase_in'
  | 'work_order_pull'
  | 'work_order_return'
  | 'production'
  | 'production_out'
  | 'sale'
  | 'customer_return'
  | 'waste'
  | 'audit_adjustment'
  | string;

export interface StockMovementRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  warehouseId?: 'materials' | 'products';
  itemId: string;
  itemName?: string;
  materialName?: string;
  type: StockMovementType;
  typeNameAr?: string;
  quantity: number;
  direction?: 'in' | 'out';
  balanceAfter?: number;
  unitCost: number;
  totalCost?: number;
  totalValuation?: number;
  referenceType?: 'work_order' | 'invoice' | 'supplier_invoice' | 'audit' | string;
  referenceId?: string;
  notes: string;
  date: string;
  createdAt?: number;
  createdBy?: string;
}

// 7. Work Orders (أوامر التشغيل)
export interface WorkOrderRecord {
  id: string;
  workshopId: string;
  orderNumber: string; // WO-0001
  productName: string;
  craftId: string;
  category: string;
  targetQuantity: number;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  assignedEmployeeWage?: number;
  status: WorkOrderStatus;
  pulledMaterials: Array<{
    materialId: string;
    materialName: string;
    quantity: number;
    unitCost: number;
    unit: string;
  }>;
  returnedMaterials: Array<{
    materialId: string;
    materialName: string;
    quantity: number;
    unitCost: number;
    unit: string;
  }>;
  finishedProductsProduced: number;
  scrapItems: Array<{
    materialId: string;
    materialName: string;
    wasteQty: number;
    wasteCost: number;
    unit: string;
  }>;
  totalConsumedMaterialsCost: number;
  totalLaborCost: number;
  totalProductionCost: number;
  unitCostCalculated: number;
  closingNotes?: string;
  notes?: string;
  startDate: string;
  completedDate?: string;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

// 8. Human Resources (HR & Payroll)
export interface EmployeeProfile {
  id: string;
  workshopId?: string;
  tenantId?: string;
  fullName: string;
  phone?: string;
  phoneNumber?: string;
  role?: string;
  specialty?: string;
  tier?: string;
  hireDate?: string;
  paymentType: EmployeePaymentType;
  pieceRatePercentage?: number;
  baseWage?: number;
  baseSalary?: number;
  currentAdvanceBalance?: number;
  totalEarned?: number;
  totalPaid?: number;
  currentBalance?: number;
  isActive: boolean;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

export interface EmployeeAdvanceRecord {
  id: string;
  workshopId: string;
  employeeId: string;
  employeeName: string;
  amount: number;
  treasuryId: string;
  treasuryName: string;
  repaymentInstallmentsCount: number;
  monthlyDeduction: number;
  remainingBalance: number;
  notes: string;
  date: string;
  createdAt: number;
  createdBy: string;
}

export interface PayrollRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  employeeId: string;
  employeeName: string;
  monthYear?: string; // 'YYYY-MM'
  baseWage?: number;
  overtime?: number;
  bonuses?: number;
  deductions?: number;
  advanceRepayment?: number;
  netSalary?: number;
  paidAmount?: number;
  remainingAmount?: number;
  status?: 'unpaid' | 'partially_paid' | 'paid';
  payouts?: Array<{
    id: string;
    date: string;
    amount: number;
    method: PaymentMethod;
    treasuryId: string;
    treasuryName: string;
    notes?: string;
  }>;
  periodId?: string;
  isLocked?: boolean;
  amount?: number;
  type?: string;
  date?: string;
  safeType?: string;
  paymentMethod?: PaymentMethod;
  notes?: string;
  registeredAsOperatingExpense?: boolean;
  createdAt?: number;
  updatedAt?: number;
  createdBy?: string;
}

// 9. Periods & Closing (الفترات المحاسبية وقفل الشهر)
export interface AccountingPeriodRecord {
  id: string; // 'YYYY-MM'
  workshopId: string;
  periodName: string;
  isClosed: boolean;
  closedAt?: number;
  closedBy?: string;
  reopenedAt?: number;
  reopenedReason?: string;
  summary: {
    salesTotal: number;
    cogsTotal: number;
    grossProfit: number;
    expensesTotal: number;
    wagesTotal: number;
    netProfit: number;
    isProfit: boolean;
    invoicesCount: number;
    workOrdersCount: number;
  };
  createdAt: number;
  updatedAt: number;
  createdBy: string;
}

// 10. Audit / Activity Logs
export interface ActivityLogItem {
  id: string;
  workshopId?: string;
  tenantId?: string;
  actionType: string;
  entityType: string;
  entityId: string;
  entityName: string;
  userEmail: string;
  reason?: string;
  timestamp: number;
  details?: string;
  authorizedByPassword?: boolean;
}

// 11. Notifications
export interface NotificationItem {
  id: string;
  workshopId?: string;
  tenantId?: string;
  type:
    | 'stock_depletion'
    | 'upcoming_delivery'
    | 'upcoming_deposit'
    | 'overdue_deposit'
    | 'milestone_usage'
    | 'milestone_sales'
    | 'daily_sales_reminder'
    | 'system'
    | string;
  title: string;
  message: string;
  isRead: boolean;
  relatedItemId?: string;
  relatedOrderId?: string;
  createdAt: number;
}

export interface OperationDraft {
  id: string; // e.g. draft_calc_<tenantId> or draft_order_<id>
  tenantId: string;
  type: 'calculator' | 'order' | 'work_order' | string;
  title?: string;
  data: any;
  syncedToCloud: boolean;
  updatedAt: number;
}

// 12. Macramé & Calculator Core Types
export interface CordTypeOption {
  id: string;
  name: string;
  defaultPricePerKg: number;
  densityFactor: number;
  defaultThicknessMm: number;
}

export interface ExtraMaterialRow {
  id: string;
  materialDbId?: string;
  name: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  totalCost: number;
}

export type UnifiedPricingMode = 'insulated' | 'margin' | 'markup';

export interface CalculationInput {
  category: CraftCategory;
  productName: string;
  shape3D: Shape3DType;
  widthCm: number;
  diameterCm: number;
  baseDiameterCm: number;
  sideHeightCm: number;
  totalLengthCm: number;
  fringeLengthCm: number;
  cordTypeId: string;
  cordThicknessMm: number;
  pricePerKg: number;
  curtainRodCost: number;
  cushionCoverCost: number;
  fiberCost: number;
  bagAccessoriesCost: number;
  extraMaterials: ExtraMaterialRow[];
  laborWage: number;
  assignedEmployeeId?: string;
  packagingCost: number;
  transitFees: number;
  adminExpensesShare: number;
  toolDepreciationRatePercent?: number;
  toolDepreciationCost?: number;
  profitMarginPercent: number;
  // Unified Corrected Financial & Operations Rules (المعادلات المصححة)
  pricingMode?: UnifiedPricingMode; // 'margin' (ر من سعر البيع), 'markup' (ز_ي على التكلفة), or legacy 'insulated'
  platformCommissionPercent?: number; // عمولة المنصة ج%
  advertisedDiscountPercent?: number; // خصم معلن% لحساب سعر القائمة
  vatPercent?: number; // ضريبة القيمة المضافة ض% (لا تدخل ضمن التكلفة)
  // Labor breakdown & difficulty (زمن الإعداد + الإنتاج + التشطيب × معامل الصعوبة)
  setupHours?: number;
  productionHours?: number;
  finishingHours?: number;
  hourlyRateOverride?: number;
  difficultyMultiplier?: number; // ل_ص
  difficultyReason?: string;
  customDesignFee?: number; // رسوم التصميم للطلبات الخاصة (بند مستقل)
  // Operations, Energy & Mold Amortization (الطاقة الكهربائية وإهلاك القوالب والماكينات)
  machinePowerKw?: number;
  machineRunHours?: number;
  kwhPrice?: number;
  fuelGasCost?: number;
  toolHourlyDepreciation?: number;
  moldTotalCost?: number;
  moldExpectedUses?: number;
  // Batch & Defects (تكلفة الدفعة والقطع السليمة والتالفة)
  batchQuantity?: number; // n
  goodPiecesCount?: number; // n_good
  batchSetupCost?: number; // C_setup
  // Multi-Craft Specialized Inputs (الحبال والنسيج وكافة الأقسام الـ 14)
  craftId?: string;
  craftType?: string;
  mainSectionId?: string;
  workshopParams?: Record<string, number | string | boolean>;
  calibrationOverrides?: Record<string, number>;
  fusionSecondaryCraftId?: string;
  fusionSecondarySectionId?: string;
  fusionSecondaryParams?: Record<string, number | string | boolean>;
  manualOverrideStrands?: number;
  manualOverrideStrandLength?: number;
  manualOverrideTotalWeightKg?: number;
  personalNotes: string;
  productImageUrl?: string;
  // 1. Crochet specific inputs
  hasSolidBase?: boolean;
  crochetDepthCm?: number;
  crochetBaseType?: 'yarn' | 'wooden' | 'leather';
  crochetBaseHolesCount?: number;
  crochetBaseIncreasesRate?: number;
  crochetBaseWeightGrams?: number;
  crochetWallHeightCm?: number;
  crochetYarnWeightGrams?: number;
  crochetWoodenBaseCost?: number;
  crochetStitchDistributions?: Array<{
    stitchType: 'sc' | 'slst' | 'hdc' | 'dc' | 'tr' | 'puff';
    percentage: number;
  }>;
  // 2. Zigzag specific inputs
  zigzagPieceType?: 'flat' | '3d' | 'clutch';
  zigzagBaseShape?: 'circle' | 'oval' | 'rectangle';
  zigzagBaseType?: 'circle' | 'oval' | 'rectangle';
  zigzagRopeType?: 'cotton_padded' | 'polyester';
  zigzagRopeDiameterMm?: number;
  zigzagHandlesCount?: number;
  zigzagHandleLengthCm?: number;
  zigzagThreadBobbins?: number;
  zigzagHasLining?: boolean;
  zigzagHasZipper?: boolean;
  zigzagHasHandles?: boolean;
  zigzagLiningCost?: number;
  zigzagZipperCost?: number;
  zigzagAccessoriesCost?: number;
  // 3. Kilim specific inputs
  kilimEpiDensity?: number;
  kilimLoomWasteCm?: number;
  kilimShrinkageFactor?: number;
  kilimWeftWoolKgPerSqM?: number;
  // 4. Punch Needle specific inputs
  punchFabricType?: 'cotton_canvas' | 'duck_fabric' | 'linen' | 'monks_cloth';
  punchFabricCost?: number;
  punchMonksClothMarginCm?: number;
  punchLoopHeightMm?: number;
  punchLatexGramsPerSqM?: number;
  punchMonksClothCost?: number;
  // 5. Tufting Gun specific inputs
  tuftingPileType?: 'cut' | 'loop' | 'mixed';
  tuftingPileHeightMm?: number;
  tuftingPrimaryClothMarginM?: number;
  tuftingLatexGlueKgPerSqM?: number;
  tuftingPrimaryClothCost?: number;
  tuftingBackingClothCost?: number;
  tuftingLatexCost?: number;
}

export interface CalculationOutput {
  baseStrandsCount: number;
  workingCordsCount: number;
  singleStrandLengthCm: number;
  totalYarnLengthMeters: number;
  totalWeightKg: number;
  totalWeightGrams: number;
  yarnCost: number;
  extraMaterialsTotalCost: number;
  totalDirectMaterialsCost: number;
  insulatedProfitAmount: number;
  laborWage: number;
  packagingCost: number;
  transitFees: number;
  adminExpensesShare: number;
  toolDepreciationRatePercent?: number;
  toolDepreciationCost?: number;
  finalSellingPrice: number;
  isOverridden: {
    strands: boolean;
    strandLength: boolean;
    weight: boolean;
  };
  // Unified Corrected Financial Breakdown (شفافية المعادلات المصححة)
  unifiedBreakdown?: {
    pricingMode: UnifiedPricingMode;
    energyCost: number; // C_energy
    moldCostPerPiece: number; // C_mold = C_mold_total / n_uses
    customDesignFee: number;
    totalOperationalOverhead: number; // C_o + C_energy + C_dep + C_mold + transit
    totalUnitCost: number; // TC = C_m + C_l + C_o + C_p
    batchQuantity: number;
    goodPiecesCount: number;
    batchTotalCost: number; // C_batch
    goodPieceCost: number; // C_good = C_batch / n_good
    marginPercent: number; // ر (من سعر البيع)
    markupPercent: number; // ز_ي (من التكلفة)
    platformCommissionPercent: number;
    platformCommissionAmount: number;
    priceBeforeDiscountAndVat: number; // P
    listPriceBeforeDiscount: number; // P_list = P / (1 - d)
    vatAmount: number;
    finalPriceWithVat: number; // P_final = P * (1 + v)
  };
  // Specific Craft Technical Outputs
  craftMetrics?: {
    craftId: string;
    craftNameAr: string;
    mainSectionId?: string;
    // Common Geometry Outputs
    pieceType?: string;
    baseShape?: string;
    baseAreaCm2?: number;
    wallAreaCm2?: number;
    totalSurfaceAreaCm2?: number;
    perimeterCm?: number;
    volumeCm3?: number;
    // Unified Net vs Waste vs Gross Audit
    netQtyLabel?: string;
    grossQtyLabel?: string;
    wasteMode?: 'on_net' | 'nesting_efficiency' | 'yield_factor';
    wasteFactorPercent?: number;
    wasteAmount?: number;
    equationSummaryAr?: string;
    safetyWarning?: string;
    detailedLines?: Array<{
      label: string;
      value: string;
      highlight?: boolean;
    }>;
    // Crochet
    baseWeightGrams?: number;
    wallWeightGrams?: number;
    totalYarnGrams?: number;
    woodenBaseCost?: number;
    weightedStitchFactor?: number;
    depthCm?: number;
    hasSolidBase?: boolean;
    // Zigzag
    totalRopeMeters?: number;
    baseRopeMeters?: number;
    wallRopeMeters?: number;
    handlesRopeMeters?: number;
    ropeWeightKg?: number;
    ropeType?: string;
    sewingThreadMeters?: number;
    sewingThreadBobbins?: number;
    liningCost?: number;
    zipperCost?: number;
    accessoriesCost?: number;
    // Kilim
    warpThreadsCount?: number;
    totalWarpLengthMeters?: number;
    warpWeightKg?: number;
    weftWoolWeightKg?: number;
    totalWoolWeightKg?: number;
    // Punch Needle
    fabricAreaSqM?: number;
    fabricCost?: number;
    fabricTypeName?: string;
    monksClothAreaSqM?: number;
    monksClothCost?: number;
    punchYarnLengthMeters?: number;
    punchYarnWeightKg?: number;
    latexGlueKg?: number;
    latexCost?: number;
    // Tufting
    primaryClothAreaSqM?: number;
    backingClothAreaSqM?: number;
    clothTotalCost?: number;
    tuftingYarnWeightKg?: number;
    tuftingLatexKg?: number;
    tuftingLatexCost?: number;
  };
}

export interface SavedProductRecord {
  id: string;
  workshopId?: string;
  tenantId?: string;
  productName: string;
  productSerialNumber?: number; // رقم منتج متسلسل تلقائي
  productCode?: string; // رمز المنتج
  mainSectionId?: string; // القسم الرئيسي
  mainSectionName?: string;
  craftId?: string; // الحرفة
  craftName?: string;
  productType?: string; // نوع المنتج (رانر، ستائر، كوشن...)
  category: CraftCategory | string;
  costPrice?: number; // التكلفة المباشرة + الأجور والتكاليف
  retailPrice?: number; // السعر القطاعي
  wholesalePrice?: number; // سعر الجملة بعد خصم نسبة من هامش الربح
  wholesaleMarginDiscountPercent?: number; // نسبة الخصم المعتمدة من هامش الربح
  input: CalculationInput;
  output: CalculationOutput;
  currentStock?: number; // رصيد المخزون الفعلي
  imageUrl?: string;
  isCatalogVisible?: boolean; // هل تم تصدير المشغولة من الأرشيف إلى الكتالوج
  inStore?: boolean; // هل تم تصدير المشغولة إلى متجري
  isPublishedInStore?: boolean; // مفتاح "نشر في المتجر"
  inMarket?: boolean; // هل تم تصدير المشغولة إلى سوق الشمساوية المركزي
  marketStatus?: 'none' | 'pending_approval' | 'approved' | 'rejected';
  storePrice?: number; // السعر التسويقي في المتجر
  storeDescription?: string; // وصف العرض في المتجر
  isMarketplaceApproved?: boolean;
  rejectReason?: string;
  rating?: number;
  reviewsCount?: number;
  availableColors?: string[];
  availableSizes?: string[];
  galleryUrls?: string[];
  videoUrl?: string; // رابط فيديو خفيف للمنتج (يوتيوب/تيك توك/ريلز) يُعرض كصورة مصغرة ويشتغل عند الضغط فقط
  directCatalogEntry?: boolean; // تم إضافته مباشرة من الكتالوج أو المتجر بدون حاسبة التكاليف (يظهر أصفر حتى يتم تسعيره)
  isCosted?: boolean; // تم حساب تكلفته فعلياً داخل حاسبة التكاليف
  sizeVariants?: Array<{
    id: string;
    label: string;
    labelEn?: string;
    translations?: Partial<Record<string, string>>;
    price: number;
    egpPrice?: number;
  }>;
  sourceCurrency?: string;
  productDiscount?: {
    enabled: boolean;
    type: 'percent' | 'fixed' | 'free_shipping' | 'before_after' | 'bogo' | 'special_offer';
    value: number;
    applyMode?: 'automatic' | 'coupon';
    linkedCouponCode?: string;
    originalPrice?: number;
    offerPrice?: number;
    buyQty?: number;
    freeQty?: number;
    isLimitedTime: boolean;
    startsAt?: string;
    endsAt?: string;
    badgeText?: string;
    isBestSeller?: boolean;
    isSpecialOffer?: boolean;
  };
  isCustomOrderAvailable?: boolean;
  decorCategory?: string;
  sortOrder?: number;
  translations?: Partial<
    Record<
      string,
      {
        name?: string;
        description?: string;
        category?: string;
        sizes?: Record<string, string>;
        colors?: Record<string, string>;
      }
    >
  >;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface MarketplaceCartItem {
  id: string; // unique item in cart
  productId: string;
  productName: string;
  price: number;
  quantity: number;
  imageUrl?: string;
  craftName?: string;
  workshopId?: string;
  artistName?: string;
  selectedColor?: string;
  selectedSize?: string;
  customNotes?: string;
  isFreeShipping?: boolean;
}

export interface CustomerAuthUser {
  id: string;
  name: string;
  phone: string;
  alternatePhone?: string;
  email?: string;
  governorate: string;
  detailedAddress: string;
  alternateAddress?: string;
  loyaltyPoints: number;
  firstOrderDiscountUsed?: boolean;
  gender?: 'male' | 'female';
  ageGroup?: '18-24' | '25-34' | '35-44' | '45-54' | '55+';
}

export type InventoryStockItem = RawMaterialItem;

// Compatibility aliases for legacy Dexie and sub-views
export type ExpenseRecord = ExpenseItem;
export type AdminCostRecord = ExpenseItem;
export type CustomerProfile = CustomerRecord;
export type CustomerOrder = InvoiceRecord;
export type OrderLineItem = InvoiceLineItem;
export type SupplierProfile = SupplierRecord;
export type SupplierPurchaseInvoice = SupplierInvoiceRecord;
export type SafeType = TreasuryType;
export type SafeTransaction = TreasuryTransaction;
export type InventoryTransaction = StockMovementRecord;
export type EmployeePayoutRecord = PayrollRecord;
export type SystemActivityLog = ActivityLogItem;
export type AuthUserRecord = {
  id: string;
  email: string;
  name?: string;
  passwordHash?: string;
  brandName?: string;
  artistName?: string;
  workshopId?: string;
  tenantId?: string;
  role?: string;
  createdAt?: number;
};

export interface ChatMessage {
  id: string;
  sender: 'user' | 'falcon' | string;
  text: string;
  timestamp: number;
  actionChip?: string;
  sources?: Array<{ title: string; url: string }>;
  searchEntryPoint?: string;
  searchUsed?: boolean;
  metadata?: any;
}

export interface AIVisionAnalysis {
  modelDetectedName?: string;
  complexityLevel?: string;
  yarnType?: string;
  totalWeightGrams?: number;
  estWorkHours?: number;
  competitionPricing?: {
    minMarketPrice?: number;
    recommendedFairPrice?: number;
    maxMarketPrice?: number;
    avgMarketPrice?: number;
    [key: string]: any;
  };
  stitchPatterns: string[];
  productionGuide: string[];
  svgSchematic?: string;
  [key: string]: any;
}

// 12. Multi-Currency & Daily Exchange Rates
export interface CurrencyExchangeRate {
  id: string;
  tenantId: string;
  currency: string; // e.g. 'USD', 'EUR', 'SAR', 'AED', 'KWD', 'GBP', 'TRY'
  symbol: string;
  nameAr: string;
  nameEn: string;
  flag: string;
  rateAgainstBase: number; // e.g. 1 USD = 50.5 Base Currency units
  rateToBase?: number; // alias for rateAgainstBase
  isBaseCurrency?: boolean;
  date: string; // YYYY-MM-DD
  updatedAt: number;
}

// 13. Fixed Assets & Depreciation
export type FixedAssetCategory =
  | 'machinery'
  | 'equipment'
  | 'furniture'
  | 'electronics'
  | 'vehicles'
  | 'tools'
  | 'other';

export interface FixedAsset {
  id: string;
  tenantId: string;
  assetCode: string; // e.g. 'AST-001'
  assetName: string; // e.g. 'ماكينة خياطة صناعية'
  name?: string; // alias for assetName
  category: FixedAssetCategory | string;
  purchaseDate: string; // YYYY-MM-DD
  purchaseCost: number; // in base currency
  currency?: string;
  exchangeRate?: number;
  scrapValue: number; // قيمة التخريد المتوقعة
  usefulLifeYears: number; // العمر الافتراضي الإنتاجي بالسنوات
  annualDepreciation: number; // قيمة الإهلاك السنوي
  accumulatedDepreciation: number; // مجمع الإهلاك حتى تاريخ اليوم
  currentBookValue: number; // صافي القيمة الدفترية = التكلفة - مجمع الإهلاك
  depreciationMethod: 'straight_line' | 'declining_balance';
  location?: string;
  responsiblePerson?: string;
  status: 'active' | 'maintenance' | 'scrapped' | 'sold';
  notes?: string;
  // أجندة رعاية وصيانة معداتنا
  lastMaintenanceDate?: string; // YYYY-MM-DD
  maintenanceInterval?: 'monthly' | 'quarterly'; // شهري أو ربع سنوي
  nextMaintenanceDate?: string; // YYYY-MM-DD
  maintenanceNotes?: string;
  createdAt: number;
  updatedAt: number;
}

export interface RecurringExpenseItem {
  id: string;
  workshopId: string;
  tenantId?: string;
  title: string;
  category: 'rent' | 'electricity' | 'water' | 'internet_office' | 'maintenance' | 'other';
  categoryLabelAr?: string;
  amount: number;
  frequency: 'monthly' | 'quarterly' | 'annual';
  dueDayOfMonth: number; // 1 to 31
  preferredPaymentChannel?: 'cash' | 'instapay' | 'wallet';
  notes?: string;
  isActive: boolean;
  lastPaidDate?: string; // YYYY-MM-DD
  lastPaidMonth?: string; // YYYY-MM
  createdAt: number;
  updatedAt: number;
}


