/**
 * Cloudflare Workers Edge Supplier ERP, Multi-Branch Accounting & POS Cashier Routes
 * 100% Native Supabase REST + Web Crypto (Zero Node fs / Zero local JSON files)
 */

import type { ExtraEdgeHelpers as ExtraRoutesHelpers } from './cloudflare-extra-routes';

const r3 = (n: unknown) => Math.round((Number(n) || 0) * 1000) / 1000;
const r2 = (n: unknown) => Math.round((Number(n) || 0) * 100) / 100;
const LEGACY_STAFF_SALT = 'alshams_sup_staff_2026';
const STAFF_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-f]/gi, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return toHex(digest);
}

async function hashStaffPasswordEdge(raw: string): Promise<string> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = toHex(saltBytes);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(raw || '')),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2:${salt}:${toHex(bits)}`;
}

async function verifyStaffPasswordEdge(
  raw: string,
  storedHash?: string | null
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedHash || typeof storedHash !== 'string') return { valid: false, needsRehash: false };
  const plain = String(raw || '');
  if (storedHash.startsWith('pbkdf2:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, saltHex, expectedHex] = parts;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(plain), 'PBKDF2', false, [
      'deriveBits',
    ]);
    const saltBuf = fromHex(saltHex);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: saltBuf.buffer as ArrayBuffer, iterations: 100000, hash: 'SHA-256' },
      key,
      256
    );
    return { valid: timingSafeEqualStr(toHex(bits), expectedHex), needsRehash: false };
  }
  // Legacy SHA-256 fallback (transparent upgrade on login)
  const legacyCandidate = await sha256Hex(`${LEGACY_STAFF_SALT}:${plain}`);
  const ok = timingSafeEqualStr(legacyCandidate, storedHash);
  return { valid: ok, needsRehash: ok };
}

function getSigningSecret(env: any): string {
  return String(env?.SUPABASE_SERVICE_ROLE_KEY || env?.TELEGRAM_ADMIN_BOT_TOKEN || 'alshams_edge_erp_key').slice(
    0,
    64
  );
}

async function hmacSignHex(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return toHex(sig);
}

function base64UrlEncode(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function signStaffTokenEdge(
  env: any,
  payload: { staffId: string; supplierId: string; branchId?: string | null; role: string; fullName: string }
): Promise<string> {
  const body = base64UrlEncode(JSON.stringify({ ...payload, exp: Date.now() + STAFF_TOKEN_TTL_MS }));
  const sig = await hmacSignHex(getSigningSecret(env), body);
  return `${body}.${sig}`;
}

async function verifyStaffTokenEdge(env: any, token: string): Promise<any | null> {
  try {
    const parts = String(token || '').split('.');
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expected = await hmacSignHex(getSigningSecret(env), body);
    if (!timingSafeEqualStr(sig, expected)) return null;
    const parsed = JSON.parse(base64UrlDecode(body));
    if (!parsed?.exp || Date.now() > Number(parsed.exp)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function restArray(h: ExtraRoutesHelpers, q: string): Promise<any[]> {
  const res = await h.supabaseRestFetch(h.env, q);
  if (!res || !res.ok) return [];
  const data = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

async function upsertRestRow(h: ExtraRoutesHelpers, table: string, row: Record<string, any>, onConflict = 'id') {
  const res = await h.supabaseRestFetch(h.env, `${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row),
  });
  if (!res || !res.ok) return null;
  const arr = await res.json().catch(() => []);
  return Array.isArray(arr) && arr[0] ? arr[0] : row;
}

function mapBranch(b: any) {
  return {
    id: b.id,
    supplierId: b.supplier_id,
    name: b.name,
    code: b.code || 'BR-01',
    branchType: b.branch_type || 'shop',
    governorate: b.governorate || '',
    address: b.address || '',
    phone: b.phone || '',
    posEnabled: b.pos_enabled !== false,
    isActive: b.is_active !== false,
    status: b.status || 'active',
    createdAt: b.created_at,
    updatedAt: b.updated_at,
  };
}

function mapCategory(c: any) {
  return {
    id: c.id,
    supplierId: c.supplier_id,
    parentId: c.parent_id || null,
    name: c.name,
    createdAt: c.created_at,
  };
}

function mapInventory(i: any) {
  return {
    id: i.id,
    supplierId: i.supplier_id,
    branchId: i.branch_id,
    itemId: i.item_id,
    skuCode: i.sku_code,
    itemName: i.item_name,
    categoryId: i.category_id || '',
    subCategoryId: i.sub_category_id || '',
    purchaseUnit: i.purchase_unit || 'طرد',
    saleUnit: i.sale_unit || 'كيلو',
    conversionFactor: r3(i.conversion_factor || 1),
    quantity: r3(i.quantity || 0),
    minAlert: r3(i.min_alert || 5),
    avgCost: r2(i.avg_cost || 0),
    retailPrice: r2(i.retail_price || 0),
    wholesalePrice: r2(i.wholesale_price || 0),
    updatedAt: i.updated_at,
  };
}

function mapMovement(m: any) {
  return {
    id: m.id,
    supplierId: m.supplier_id,
    branchId: m.branch_id,
    toBranchId: m.to_branch_id || null,
    itemId: m.item_id,
    skuCode: m.sku_code || '',
    itemName: m.item_name,
    movementType: m.movement_type,
    qtyDelta: r3(m.qty_delta || 0),
    balanceAfter: r3(m.balance_after || 0),
    unitLabel: m.unit_label || 'كيلو',
    unitCost: r2(m.unit_cost || 0),
    referenceNo: m.reference_no || '',
    actorStaffId: m.actor_staff_id || '',
    actorName: m.actor_name || '',
    notes: m.notes || '',
    createdAt: m.created_at,
  };
}

function mapShift(s: any) {
  return {
    id: s.id,
    supplierId: s.supplier_id,
    branchId: s.branch_id,
    staffId: s.staff_id || '',
    staffName: s.staff_name || '',
    openedAt: s.opened_at,
    closedAt: s.closed_at || null,
    closedByName: s.closed_by_name || '',
    openingCash: r2(s.opening_cash || 0),
    cashTotal: r2(s.cash_total || 0),
    instapayTotal: r2(s.instapay_total || 0),
    walletTotal: r2(s.wallet_total || 0),
    deferredTotal: r2(s.deferred_total || 0),
    ordersCount: Number(s.orders_count || 0),
    status: s.status || 'open',
    settledToBranchAt: s.settled_to_branch_at || null,
  };
}

function mapBranchTreasury(t: any) {
  return {
    id: t.id,
    supplierId: t.supplier_id,
    branchId: t.branch_id,
    cashBalance: r2(t.cash_balance || 0),
    instapayBalance: r2(t.instapay_balance || 0),
    walletBalance: r2(t.wallet_balance || 0),
    updatedAt: t.updated_at,
  };
}

function mapTreasuryTransfer(t: any) {
  return {
    id: t.id,
    supplierId: t.supplier_id,
    branchId: t.branch_id,
    branchName: t.branch_name || '',
    shiftId: t.shift_id || null,
    sentByName: t.sent_by_name || '',
    cashAmount: r2(t.cash_amount || 0),
    instapayAmount: r2(t.instapay_amount || 0),
    walletAmount: r2(t.wallet_amount || 0),
    totalAmount: r2(t.total_amount || 0),
    status: t.status || 'pending_owner_confirmation',
    confirmedBy: t.confirmed_by || '',
    confirmedAt: t.confirmed_at || null,
    notes: t.notes || '',
    createdAt: t.created_at,
  };
}

function mapPosOrder(o: any) {
  return {
    id: o.id,
    orderNumber: o.order_number,
    supplierId: o.supplier_id,
    branchId: o.branch_id,
    shiftId: o.shift_id || null,
    staffId: o.staff_id || '',
    staffName: o.staff_name || '',
    customerId: o.customer_id || '',
    customerName: o.customer_name || 'عميل نقدي',
    customerPhone: o.customer_phone || '',
    salesChannel: o.sales_channel || 'branch_walkin',
    deliveryGovernorate: o.delivery_governorate || '',
    deliveryAddress: o.delivery_address || '',
    shippingFee: r2(o.shipping_fee || 0),
    items: Array.isArray(o.items) ? o.items : [],
    subtotal: r2(o.subtotal || 0),
    discount: r2(o.discount || 0),
    finalTotal: r2(o.final_total || 0),
    paidAmount: r2(o.paid_amount || 0),
    remainingAmount: r2(o.remaining_amount || 0),
    paymentMethod: o.payment_method || 'cash',
    paymentStatus: o.payment_status || 'paid',
    notes: o.notes || '',
    createdAt: o.created_at,
  };
}

function mapVendor(v: any) {
  return {
    id: v.id,
    supplierId: v.supplier_id,
    name: v.name,
    phone: v.phone || '',
    vendorType: v.vendor_type || 'مصنع خامات',
    address: v.address || '',
    balanceOwed: r2(v.balance_owed || 0),
    notes: v.notes || '',
    createdAt: v.created_at,
  };
}

function mapPurchase(p: any) {
  return {
    id: p.id,
    supplierId: p.supplier_id,
    branchId: p.branch_id,
    vendorId: p.vendor_id || null,
    vendorName: p.vendor_name || '',
    invoiceNo: p.invoice_no,
    items: Array.isArray(p.items) ? p.items : [],
    totalAmount: r2(p.total_amount || 0),
    paidAmount: r2(p.paid_amount || 0),
    remainingAmount: r2(p.remaining_amount || 0),
    treasuryChannel: p.treasury_channel || 'cash',
    actorName: p.actor_name || '',
    notes: p.notes || '',
    createdAt: p.created_at,
  };
}

function mapStaff(u: any) {
  return {
    id: u.id,
    supplierId: u.supplier_id,
    branchId: u.branch_id || null,
    fullName: u.full_name,
    username: u.username,
    role: u.role || 'cashier',
    jobTitle: u.job_title || '',
    phone: u.phone || '',
    baseSalary: r2(u.base_salary || 0),
    isActive: u.is_active !== false,
    deviceLockToken: u.device_lock_token || '',
    deviceIp: u.device_ip || '',
    lastLoginAt: u.last_login_at || null,
    createdAt: u.created_at,
  };
}

function mapHrLog(l: any) {
  return {
    id: l.id,
    supplierId: l.supplier_id,
    staffId: l.staff_id,
    branchId: l.branch_id || null,
    logType: l.log_type,
    amount: r2(l.amount || 0),
    notes: l.notes || '',
    actorName: l.actor_name || '',
    eventTime: l.event_time || l.created_at,
    createdAt: l.created_at,
  };
}

interface ErpActor {
  supplier: any;
  isOwner: boolean;
  actorName: string;
  staffId: string;
  staffRole: string;
  staffBranchId: string | null;
}

async function resolveErpActor(request: Request, h: ExtraRoutesHelpers): Promise<ErpActor | null> {
  // 1) Locked terminal staff token
  const staffToken = String(request.headers.get('x-staff-token') || '').trim();
  if (staffToken) {
    const parsed = await verifyStaffTokenEdge(h.env, staffToken);
    if (parsed?.supplierId && parsed?.staffId) {
      const sup = await h.querySingleSupabaseRow(h.env, 'platform_suppliers', 'id', String(parsed.supplierId), false);
      const staff = await h.querySingleSupabaseRow(h.env, 'supplier_staff_users', 'id', String(parsed.staffId), false);
      if (sup && staff && staff.is_active !== false) {
        return {
          supplier: sup,
          isOwner: false,
          actorName: String(staff.full_name || parsed.fullName || 'موظف'),
          staffId: String(staff.id),
          staffRole: String(staff.role || 'cashier'),
          staffBranchId: staff.branch_id ? String(staff.branch_id) : null,
        };
      }
    }
  }

  // 2) Authenticated Supabase supplier owner (or Super Admin)
  const caller = await h.verifySupabaseUser(request, h.env);
  if (!caller) return null;

  let sup =
    (await h.querySingleSupabaseRow(h.env, 'platform_suppliers', 'owner_uid', caller.id, false)) ||
    (caller.email ? await h.querySingleSupabaseRow(h.env, 'platform_suppliers', 'email', caller.email, true) : null);

  if (!sup && h.isSuperAdminEmail(caller.email)) {
    const all = await restArray(h, 'platform_suppliers?select=*&order=created_at.desc&limit=1');
    sup = all[0] || null;
  }
  if (!sup) return null;

  return {
    supplier: sup,
    isOwner: true,
    actorName: String(sup.owner_name || sup.brand_name || caller.email || 'المالك'),
    staffId: '',
    staffRole: 'owner',
    staffBranchId: null,
  };
}

async function ensureDefaultBranch(h: ExtraRoutesHelpers, supplier: any): Promise<any[]> {
  const sid = String(supplier.id);
  let branches = await restArray(
    h,
    `supplier_branches?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.asc&limit=100`
  );
  if (branches.length === 0) {
    const nowIso = new Date().toISOString();
    const def = {
      id: crypto.randomUUID(),
      supplier_id: sid,
      name: `${supplier.brand_name || 'المقر الرئيسي'} — الفرع الرئيسي`,
      code: 'BR-01',
      branch_type: 'shop',
      governorate: supplier.governorate || 'القاهرة',
      address: '',
      phone: supplier.phone || '',
      pos_enabled: true,
      is_active: true,
      status: 'active',
      created_at: nowIso,
      updated_at: nowIso,
    };
    const saved = await upsertRestRow(h, 'supplier_branches', def);
    branches = [saved || def];
    await upsertRestRow(
      h,
      'supplier_branch_treasuries',
      {
        id: crypto.randomUUID(),
        supplier_id: sid,
        branch_id: (saved || def).id,
        cash_balance: 0,
        instapay_balance: 0,
        wallet_balance: 0,
        updated_at: nowIso,
      },
      'supplier_id,branch_id'
    );
  }
  return branches;
}

async function ensureBranchTreasury(h: ExtraRoutesHelpers, supplierId: string, branchId: string): Promise<any> {
  const rows = await restArray(
    h,
    `supplier_branch_treasuries?select=*&supplier_id=eq.${encodeURIComponent(supplierId)}&branch_id=eq.${encodeURIComponent(branchId)}&limit=1`
  );
  if (rows[0]) return rows[0];
  const created = {
    id: crypto.randomUUID(),
    supplier_id: supplierId,
    branch_id: branchId,
    cash_balance: 0,
    instapay_balance: 0,
    wallet_balance: 0,
    updated_at: new Date().toISOString(),
  };
  return (await upsertRestRow(h, 'supplier_branch_treasuries', created, 'supplier_id,branch_id')) || created;
}

export async function handleSupplierErpEdgeRoutes(
  request: Request,
  url: URL,
  path: string,
  method: string,
  h: ExtraRoutesHelpers
): Promise<Response | null> {
  // ==========================================================================
  // A. ADMIN SUPPLIER BRANCHES & EXPANSION APPROVAL
  // ==========================================================================
  const adminSupBranchesMatch = path.match(/^\/api\/admin\/suppliers\/([^/]+)\/(branches|branch-approval)$/);
  if (adminSupBranchesMatch) {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const supId = decodeURIComponent(adminSupBranchesMatch[1]).trim();
    const action = adminSupBranchesMatch[2];

    if (action === 'branches' && method === 'GET') {
      const [branches, branchTreasuries, inv] = await Promise.all([
        restArray(h, `supplier_branches?select=*&supplier_id=eq.${encodeURIComponent(supId)}&order=created_at.asc&limit=100`),
        restArray(h, `supplier_branch_treasuries?select=*&supplier_id=eq.${encodeURIComponent(supId)}&limit=100`),
        restArray(h, `supplier_branch_inventory?select=id&supplier_id=eq.${encodeURIComponent(supId)}&limit=2000`),
      ]);
      return h.jsonResponse({
        success: true,
        branches: branches.map(mapBranch),
        branchTreasuries: branchTreasuries.map(mapBranchTreasury),
        totalItemsCount: inv.length,
      });
    }

    if (action === 'branch-approval' && method === 'PATCH') {
      const body: any = await request.json().catch(() => ({}));
      const approve = Boolean(body?.approve);
      const approvedMax = Math.max(1, Number(body?.approvedMaxBranches || 1));
      await h.supabaseRestFetch(h.env, `platform_suppliers?id=eq.${encodeURIComponent(supId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          max_branches_approved: approve ? approvedMax : undefined,
          branch_expansion_status: approve ? 'approved' : 'rejected',
          updated_at: new Date().toISOString(),
        }),
      });
      return h.jsonResponse({ success: true, approved: approve, approvedMaxBranches: approvedMax });
    }
  }

  if (!path.startsWith('/api/supplier/erp/')) return null;

  // ==========================================================================
  // B. PUBLIC TERMINAL ROUTES (Staff Login & Owner PIN Unlock)
  // ==========================================================================
  if (path === '/api/supplier/erp/staff-login' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const supplierId = String(body?.supplierId || '').trim();
    const username = String(body?.username || '').trim().toLowerCase();
    const password = String(body?.password || '');
    if (!supplierId || !username || !password) {
      return h.jsonResponse({ success: false, error: 'اسم المستخدم وكلمة المرور مطلوبان' }, 400);
    }
    const staffRows = await restArray(
      h,
      `supplier_staff_users?select=*&supplier_id=eq.${encodeURIComponent(supplierId)}&limit=200`
    );
    const staff = staffRows.find(
      (s) => String(s.username || '').trim().toLowerCase() === username && s.is_active !== false
    );
    if (!staff) return h.jsonResponse({ success: false, error: 'بيانات الدخول غير صحيحة' }, 401);

    const check = await verifyStaffPasswordEdge(password, staff.password_hash);
    if (!check.valid) return h.jsonResponse({ success: false, error: 'كلمة المرور غير صحيحة' }, 401);

    const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';
    const nowIso = new Date().toISOString();
    const nextPatch: Record<string, any> = {
      last_login_at: nowIso,
      device_ip: String(clientIp).slice(0, 64),
      updated_at: nowIso,
    };
    if (check.needsRehash) {
      nextPatch.password_hash = await hashStaffPasswordEdge(password);
    }
    await h.supabaseRestFetch(h.env, `supplier_staff_users?id=eq.${encodeURIComponent(staff.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(nextPatch),
    }).catch(() => {});

    await upsertRestRow(h, 'supplier_hr_logs', {
      id: crypto.randomUUID(),
      supplier_id: supplierId,
      staff_id: staff.id,
      branch_id: staff.branch_id || null,
      log_type: 'attendance_in',
      amount: 0,
      notes: `تسجيل دخول نقطة البيع (${clientIp || 'edge'})`,
      actor_name: staff.full_name,
      event_time: nowIso,
      created_at: nowIso,
    }).catch(() => {});

    const staffToken = await signStaffTokenEdge(h.env, {
      staffId: staff.id,
      supplierId,
      branchId: staff.branch_id || null,
      role: staff.role || 'cashier',
      fullName: staff.full_name,
    });

    return h.jsonResponse({
      success: true,
      staffToken,
      staff: mapStaff(staff),
      clientIp: String(clientIp),
    });
  }

  if (path === '/api/supplier/erp/device-unlock' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const supplierId = String(body?.supplierId || '').trim();
    const ownerPin = String(body?.ownerPin || '').trim();
    if (!supplierId || !ownerPin) {
      return h.jsonResponse({ success: false, error: 'رمز فك القفل مطلوب' }, 400);
    }
    const sup = await h.querySingleSupabaseRow(h.env, 'platform_suppliers', 'id', supplierId, false);
    if (!sup) return h.jsonResponse({ success: false, error: 'حساب المورد غير موجود' }, 404);
    const expectedPin = String(sup.owner_unlock_pin || '1234').trim();
    if (!timingSafeEqualStr(ownerPin, expectedPin)) {
      return h.jsonResponse({ success: false, error: 'الرمز السري للمالك غير صحيح' }, 403);
    }
    return h.jsonResponse({ success: true });
  }

  // ==========================================================================
  // C. AUTHENTICATED SUPPLIER / STAFF ERP ROUTES
  // ==========================================================================
  const actor = await resolveErpActor(request, h);
  if (!actor) {
    return h.jsonResponse({ success: false, error: 'يجب تسجيل الدخول بحساب مورد أو موظف معتمد' }, 401);
  }
  const sup = actor.supplier;
  const sid = String(sup.id);

  // 1. OVERVIEW
  if (path === '/api/supplier/erp/overview' && method === 'GET') {
    const branchesRaw = await ensureDefaultBranch(h, sup);
    const [branchTreasuries, transfers, shifts, inv, customers, vendors, mainTreasuries, posOrders] =
      await Promise.all([
        restArray(h, `supplier_branch_treasuries?select=*&supplier_id=eq.${encodeURIComponent(sid)}&limit=100`),
        restArray(h, `supplier_treasury_transfers?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=100`),
        restArray(h, `supplier_pos_shifts?select=*&supplier_id=eq.${encodeURIComponent(sid)}&status=eq.open&limit=50`),
        restArray(h, `supplier_branch_inventory?select=quantity,avg_cost&supplier_id=eq.${encodeURIComponent(sid)}&limit=2000`),
        restArray(h, `supplier_customers?select=balance_due,outstanding_balance&supplier_id=eq.${encodeURIComponent(sid)}&limit=500`),
        restArray(h, `supplier_vendors?select=balance_owed&supplier_id=eq.${encodeURIComponent(sid)}&limit=300`),
        restArray(h, `supplier_treasuries?select=balance&supplier_id=eq.${encodeURIComponent(sid)}&limit=50`),
        restArray(h, `supplier_pos_orders?select=final_total,created_at&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=300`),
      ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const todayOrders = posOrders.filter((o) => String(o.created_at || '').startsWith(todayStr));
    const ownerMainTreasuryTotal = r2(mainTreasuries.reduce((s, t) => s + Number(t.balance || 0), 0));
    const branchesPendingTreasuryTotal = r2(
      branchTreasuries.reduce(
        (s, t) => s + Number(t.cash_balance || 0) + Number(t.instapay_balance || 0) + Number(t.wallet_balance || 0),
        0
      )
    );
    const receivablesFromCustomers = r2(
      customers.reduce((s, c) => s + Number(c.balance_due ?? c.outstanding_balance ?? 0), 0)
    );
    const payablesToVendors = r2(vendors.reduce((s, v) => s + Number(v.balance_owed || 0), 0));
    const totalStockValuation = r2(
      inv.reduce((s, i) => s + Number(i.quantity || 0) * Number(i.avg_cost || 0), 0)
    );
    const todayPosSales = r2(todayOrders.reduce((s, o) => s + Number(o.final_total || 0), 0));

    return h.jsonResponse({
      success: true,
      overview: {
        supplierId: sid,
        brandName: sup.brand_name || 'متجر المورد',
        currencySymbol: sup.currency_symbol || 'ج.م',
        hasCentralWarehouse: Boolean(sup.has_central_warehouse),
        maxBranchesApproved: Number(sup.max_branches_approved || 1),
        branchExpansionRequested: Number(sup.branch_expansion_requested || 0),
        branchExpansionReason: sup.branch_expansion_reason || '',
        branchExpansionStatus: sup.branch_expansion_status || 'none',
        ownerUnlockPinSet: Boolean(sup.owner_unlock_pin),
        branches: branchesRaw.map(mapBranch),
        branchTreasuries: branchTreasuries.map(mapBranchTreasury),
        pendingTransfers: transfers.filter((t) => t.status === 'pending_owner_confirmation').map(mapTreasuryTransfer),
        confirmedTransfersCount: transfers.filter((t) => t.status === 'confirmed').length,
        openShifts: shifts.map(mapShift),
        kpis: {
          ownerMainTreasuryTotal,
          branchesPendingTreasuryTotal,
          totalCashOnHand: r2(ownerMainTreasuryTotal + branchesPendingTreasuryTotal),
          receivablesFromCustomers,
          payablesToVendors,
          totalStockValuation,
          todayPosSales,
          todayPosOrdersCount: todayOrders.length,
        },
      },
    });
  }

  // 2. TREE (Branches & Central Warehouse & Owner PIN)
  if (path === '/api/supplier/erp/tree' && method === 'POST') {
    if (!actor.isOwner) return h.jsonResponse({ success: false, error: 'تعديل شجرة الفروع للمالك فقط' }, 403);
    const body: any = await request.json().catch(() => ({}));
    const nowIso = new Date().toISOString();
    const supPatch: Record<string, any> = { updated_at: nowIso };
    if (typeof body.hasCentralWarehouse === 'boolean') {
      supPatch.has_central_warehouse = body.hasCentralWarehouse;
    }
    if (typeof body.ownerUnlockPin === 'string' && body.ownerUnlockPin.trim().length >= 4) {
      supPatch.owner_unlock_pin = body.ownerUnlockPin.trim().slice(0, 12);
    }
    if (Object.keys(supPatch).length > 1) {
      await h.supabaseRestFetch(h.env, `platform_suppliers?id=eq.${encodeURIComponent(sid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(supPatch),
      });
    }

    let branches = await ensureDefaultBranch(h, sup);
    if (body.hasCentralWarehouse === true && !branches.some((b) => b.branch_type === 'central_warehouse')) {
      const cw = {
        id: crypto.randomUUID(),
        supplier_id: sid,
        name: 'المخزن المركزي الرئيسي',
        code: 'WH-MAIN',
        branch_type: 'central_warehouse',
        governorate: sup.governorate || '',
        address: '',
        phone: sup.phone || '',
        pos_enabled: false,
        is_active: true,
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso,
      };
      await upsertRestRow(h, 'supplier_branches', cw);
      await ensureBranchTreasury(h, sid, cw.id);
    }

    if (body.newBranch && body.newBranch.name) {
      const shopCount = branches.filter((b) => b.branch_type !== 'central_warehouse').length;
      const maxAllowed = Number(sup.max_branches_approved || 1);
      if (shopCount >= maxAllowed) {
        return h.jsonResponse(
          {
            success: false,
            requiresAdminApproval: true,
            error: `الحد المسموح حالياً ${maxAllowed} فرع. أرسل طلب توسعة للإدارة أولاً.`,
          },
          403
        );
      }
      const nb = {
        id: crypto.randomUUID(),
        supplier_id: sid,
        name: String(body.newBranch.name).trim().slice(0, 120),
        code: `BR-${String(shopCount + 1).padStart(2, '0')}`,
        branch_type: 'shop',
        governorate: String(body.newBranch.governorate || '').trim(),
        address: String(body.newBranch.address || '').trim(),
        phone: String(body.newBranch.phone || '').trim(),
        pos_enabled: true,
        is_active: true,
        status: 'active',
        created_at: nowIso,
        updated_at: nowIso,
      };
      await upsertRestRow(h, 'supplier_branches', nb);
      await ensureBranchTreasury(h, sid, nb.id);
    }

    if (body.updateBranch && body.updateBranch.id) {
      const ub = body.updateBranch;
      const patch: Record<string, any> = { updated_at: nowIso };
      if (ub.name !== undefined) patch.name = String(ub.name).trim();
      if (ub.governorate !== undefined) patch.governorate = String(ub.governorate).trim();
      if (ub.address !== undefined) patch.address = String(ub.address).trim();
      if (ub.phone !== undefined) patch.phone = String(ub.phone).trim();
      if (typeof ub.isActive === 'boolean') patch.is_active = ub.isActive;
      await h.supabaseRestFetch(
        h.env,
        `supplier_branches?id=eq.${encodeURIComponent(String(ub.id))}&supplier_id=eq.${encodeURIComponent(sid)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(patch),
        }
      );
    }

    branches = await restArray(
      h,
      `supplier_branches?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.asc&limit=100`
    );
    return h.jsonResponse({ success: true, branches: branches.map(mapBranch) });
  }

  if (path === '/api/supplier/erp/request-branches' && method === 'POST') {
    if (!actor.isOwner) return h.jsonResponse({ success: false, error: 'للمالك فقط' }, 403);
    const body: any = await request.json().catch(() => ({}));
    const requestedCount = Math.max(2, Number(body?.requestedCount || 2));
    const reason = String(body?.reason || '').trim().slice(0, 500);
    await h.supabaseRestFetch(h.env, `platform_suppliers?id=eq.${encodeURIComponent(sid)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        branch_expansion_requested: requestedCount,
        branch_expansion_reason: reason,
        branch_expansion_status: 'pending',
        updated_at: new Date().toISOString(),
      }),
    });
    return h.jsonResponse({ success: true, requestedCount, status: 'pending' });
  }

  // 3. CATEGORIES
  if (path === '/api/supplier/erp/categories' && method === 'GET') {
    const rows = await restArray(
      h,
      `supplier_categories?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.asc&limit=500`
    );
    return h.jsonResponse({ success: true, categories: rows.map(mapCategory) });
  }

  if (path === '/api/supplier/erp/categories' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const name = String(body?.name || '').trim().slice(0, 120);
    if (!name) return h.jsonResponse({ success: false, error: 'اسم التصنيف مطلوب' }, 400);
    const row = {
      id: crypto.randomUUID(),
      supplier_id: sid,
      parent_id: body?.parentId || null,
      name,
      created_at: new Date().toISOString(),
    };
    const saved = await upsertRestRow(h, 'supplier_categories', row);
    return h.jsonResponse({ success: true, category: mapCategory(saved || row) });
  }

  if (path.startsWith('/api/supplier/erp/categories/') && method === 'DELETE') {
    const id = decodeURIComponent(path.slice('/api/supplier/erp/categories/'.length)).trim();
    await h.supabaseRestFetch(
      h.env,
      `supplier_categories?id=eq.${encodeURIComponent(id)}&supplier_id=eq.${encodeURIComponent(sid)}`,
      { method: 'DELETE' }
    );
    return h.jsonResponse({ success: true });
  }

  // 4. INVENTORY & ITEM CARD & STOCK TRANSFERS
  if (path === '/api/supplier/erp/inventory' && method === 'GET') {
    const branchId = url.searchParams.get('branchId') || actor.staffBranchId || '';
    const q = branchId
      ? `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(branchId)}&order=item_name.asc&limit=2000`
      : `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=item_name.asc&limit=2000`;
    const rows = await restArray(h, q);
    return h.jsonResponse({ success: true, items: rows.map(mapInventory) });
  }

  if (path === '/api/supplier/erp/inventory' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const branchId = String(body?.branchId || actor.staffBranchId || '').trim();
    const itemName = String(body?.itemName || '').trim().slice(0, 160);
    if (!branchId || !itemName) {
      return h.jsonResponse({ success: false, error: 'الفرع واسم الصنف مطلوبان' }, 400);
    }
    const nowIso = new Date().toISOString();
    const conversionFactor = Math.max(0.001, r3(body?.conversionFactor || 1));
    const qty =
      body?.quantity !== undefined
        ? r3(body.quantity)
        : r3((Number(body?.purchasePackages) || 0) * conversionFactor);
    const id = body?.id ? String(body.id) : crypto.randomUUID();
    const itemId = String(body?.itemId || id);
    const skuCode =
      String(body?.skuCode || '').trim() || `MAT-${Math.floor(100000 + Math.random() * 900000)}`;
    const row = {
      id,
      supplier_id: sid,
      branch_id: branchId,
      item_id: itemId,
      sku_code: skuCode,
      item_name: itemName,
      category_id: String(body?.categoryId || ''),
      sub_category_id: String(body?.subCategoryId || ''),
      purchase_unit: String(body?.purchaseUnit || 'طرد'),
      sale_unit: String(body?.saleUnit || 'كيلو'),
      conversion_factor: conversionFactor,
      quantity: qty,
      min_alert: r3(body?.minAlert ?? 5),
      avg_cost: r2(body?.avgCost || 0),
      retail_price: r2(body?.retailPrice || 0),
      wholesale_price: r2(body?.wholesalePrice || 0),
      updated_at: nowIso,
    };
    const saved = await upsertRestRow(h, 'supplier_branch_inventory', row);
    await upsertRestRow(h, 'supplier_stock_movements', {
      id: crypto.randomUUID(),
      supplier_id: sid,
      branch_id: branchId,
      item_id: itemId,
      sku_code: skuCode,
      item_name: itemName,
      movement_type: 'adjustment',
      qty_delta: qty,
      balance_after: qty,
      unit_label: row.sale_unit,
      unit_cost: row.avg_cost,
      reference_no: `ADJ-${Date.now().toString(36).toUpperCase()}`,
      actor_staff_id: actor.staffId,
      actor_name: actor.actorName,
      notes: 'تحديث رصيد الصنف من المخزن',
      created_at: nowIso,
    }).catch(() => {});
    return h.jsonResponse({ success: true, item: mapInventory(saved || row) });
  }

  if (path === '/api/supplier/erp/transfer' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const fromBranchId = String(body?.fromBranchId || '').trim();
    const toBranchId = String(body?.toBranchId || '').trim();
    const itemId = String(body?.itemId || '').trim();
    const qty = r3(body?.quantity || 0);
    const requireConfirmation = body?.requireConfirmation !== false;
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId || !itemId || qty <= 0) {
      return h.jsonResponse({ success: false, error: 'بيانات التحويل المخزني غير مكتملة' }, 400);
    }

    const srcRows = await restArray(
      h,
      `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(fromBranchId)}&item_id=eq.${encodeURIComponent(itemId)}&limit=1`
    );
    const src = srcRows[0];
    if (!src || r3(src.quantity) < qty) {
      return h.jsonResponse({ success: false, error: 'الرصيد المتاح في الفرع المصدر غير كافٍ للتحويل' }, 400);
    }

    const nowIso = new Date().toISOString();
    const refNo = `TR-${Date.now().toString(36).toUpperCase()}`;
    const nextSrcQty = r3(Number(src.quantity) - qty);
    await h.supabaseRestFetch(h.env, `supplier_branch_inventory?id=eq.${encodeURIComponent(src.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ quantity: nextSrcQty, updated_at: nowIso }),
    });

    await upsertRestRow(h, 'supplier_stock_movements', {
      id: crypto.randomUUID(),
      supplier_id: sid,
      branch_id: fromBranchId,
      to_branch_id: toBranchId,
      item_id: itemId,
      sku_code: src.sku_code || '',
      item_name: src.item_name,
      movement_type: requireConfirmation ? 'transfer_pending' : 'transfer_out',
      qty_delta: -qty,
      balance_after: nextSrcQty,
      unit_label: src.sale_unit || 'كيلو',
      unit_cost: r2(src.avg_cost || 0),
      reference_no: refNo,
      actor_staff_id: actor.staffId,
      actor_name: actor.actorName,
      notes: String(body?.notes || '').slice(0, 300),
      created_at: nowIso,
    });

    if (!requireConfirmation) {
      const dstRows = await restArray(
        h,
        `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(toBranchId)}&item_id=eq.${encodeURIComponent(itemId)}&limit=1`
      );
      const dst = dstRows[0];
      const nextDstQty = r3((dst ? Number(dst.quantity) : 0) + qty);
      await upsertRestRow(h, 'supplier_branch_inventory', {
        id: dst?.id || crypto.randomUUID(),
        supplier_id: sid,
        branch_id: toBranchId,
        item_id: itemId,
        sku_code: src.sku_code,
        item_name: src.item_name,
        category_id: src.category_id || '',
        sub_category_id: src.sub_category_id || '',
        purchase_unit: src.purchase_unit || 'طرد',
        sale_unit: src.sale_unit || 'كيلو',
        conversion_factor: r3(src.conversion_factor || 1),
        quantity: nextDstQty,
        min_alert: r3(src.min_alert || 5),
        avg_cost: r2(src.avg_cost || 0),
        retail_price: r2(src.retail_price || 0),
        wholesale_price: r2(src.wholesale_price || 0),
        updated_at: nowIso,
      });
      await upsertRestRow(h, 'supplier_stock_movements', {
        id: crypto.randomUUID(),
        supplier_id: sid,
        branch_id: toBranchId,
        to_branch_id: fromBranchId,
        item_id: itemId,
        sku_code: src.sku_code || '',
        item_name: src.item_name,
        movement_type: 'transfer_in',
        qty_delta: qty,
        balance_after: nextDstQty,
        unit_label: src.sale_unit || 'كيلو',
        unit_cost: r2(src.avg_cost || 0),
        reference_no: refNo,
        actor_staff_id: actor.staffId,
        actor_name: actor.actorName,
        notes: String(body?.notes || '').slice(0, 300),
        created_at: nowIso,
      });
    }

    return h.jsonResponse({ success: true, pendingConfirmation: requireConfirmation, referenceNo: refNo });
  }

  if (path === '/api/supplier/erp/transfers/pending' && method === 'GET') {
    const rows = await restArray(
      h,
      `supplier_stock_movements?select=*&supplier_id=eq.${encodeURIComponent(sid)}&movement_type=eq.transfer_pending&order=created_at.desc&limit=100`
    );
    return h.jsonResponse({ success: true, transfers: rows.map(mapMovement) });
  }

  const transferConfirmMatch = path.match(/^\/api\/supplier\/erp\/transfer\/([^/]+)\/confirm$/);
  if (transferConfirmMatch && method === 'POST') {
    const movId = decodeURIComponent(transferConfirmMatch[1]).trim();
    const body: any = await request.json().catch(() => ({}));
    const approve = Boolean(body?.approve);
    const movs = await restArray(
      h,
      `supplier_stock_movements?select=*&id=eq.${encodeURIComponent(movId)}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
    );
    const mov = movs[0];
    if (!mov || mov.movement_type !== 'transfer_pending') {
      return h.jsonResponse({ success: false, error: 'التحويل غير موجود أو تم تأكيده مسبقاً' }, 404);
    }
    const qty = Math.abs(r3(mov.qty_delta));
    const nowIso = new Date().toISOString();

    await h.supabaseRestFetch(h.env, `supplier_stock_movements?id=eq.${encodeURIComponent(movId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ movement_type: approve ? 'transfer_out' : 'transfer_rejected' }),
    });

    const targetBranchId = approve ? mov.to_branch_id : mov.branch_id;
    const srcSample = (
      await restArray(
        h,
        `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&item_id=eq.${encodeURIComponent(mov.item_id)}&limit=1`
      )
    )[0];
    const dstRows = await restArray(
      h,
      `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(targetBranchId)}&item_id=eq.${encodeURIComponent(mov.item_id)}&limit=1`
    );
    const dst = dstRows[0];
    const nextQty = r3((dst ? Number(dst.quantity) : 0) + qty);
    await upsertRestRow(h, 'supplier_branch_inventory', {
      id: dst?.id || crypto.randomUUID(),
      supplier_id: sid,
      branch_id: targetBranchId,
      item_id: mov.item_id,
      sku_code: dst?.sku_code || mov.sku_code || srcSample?.sku_code || 'MAT-001',
      item_name: dst?.item_name || mov.item_name,
      category_id: dst?.category_id || srcSample?.category_id || '',
      sub_category_id: dst?.sub_category_id || srcSample?.sub_category_id || '',
      purchase_unit: dst?.purchase_unit || srcSample?.purchase_unit || 'طرد',
      sale_unit: dst?.sale_unit || mov.unit_label || 'كيلو',
      conversion_factor: r3(dst?.conversion_factor || srcSample?.conversion_factor || 1),
      quantity: nextQty,
      min_alert: r3(dst?.min_alert || 5),
      avg_cost: r2(dst?.avg_cost || mov.unit_cost || 0),
      retail_price: r2(dst?.retail_price || srcSample?.retail_price || 0),
      wholesale_price: r2(dst?.wholesale_price || srcSample?.wholesale_price || 0),
      updated_at: nowIso,
    });
    if (approve) {
      await upsertRestRow(h, 'supplier_stock_movements', {
        id: crypto.randomUUID(),
        supplier_id: sid,
        branch_id: mov.to_branch_id,
        to_branch_id: mov.branch_id,
        item_id: mov.item_id,
        sku_code: mov.sku_code || '',
        item_name: mov.item_name,
        movement_type: 'transfer_in',
        qty_delta: qty,
        balance_after: nextQty,
        unit_label: mov.unit_label || 'كيلو',
        unit_cost: r2(mov.unit_cost || 0),
        reference_no: mov.reference_no || '',
        actor_staff_id: actor.staffId,
        actor_name: actor.actorName,
        notes: 'تأكيد استلام تحويل مخزني',
        created_at: nowIso,
      });
    }
    return h.jsonResponse({ success: true, approved: approve });
  }

  if (path.startsWith('/api/supplier/erp/item-card/') && method === 'GET') {
    const itemId = decodeURIComponent(path.slice('/api/supplier/erp/item-card/'.length)).trim();
    const branchId = url.searchParams.get('branchId') || '';
    const q = branchId
      ? `supplier_stock_movements?select=*&supplier_id=eq.${encodeURIComponent(sid)}&item_id=eq.${encodeURIComponent(itemId)}&branch_id=eq.${encodeURIComponent(branchId)}&order=created_at.desc&limit=200`
      : `supplier_stock_movements?select=*&supplier_id=eq.${encodeURIComponent(sid)}&item_id=eq.${encodeURIComponent(itemId)}&order=created_at.desc&limit=200`;
    const rows = await restArray(h, q);
    return h.jsonResponse({ success: true, movements: rows.map(mapMovement) });
  }

  // 5. VENDORS & PURCHASES
  if (path === '/api/supplier/erp/vendors' && method === 'GET') {
    const rows = await restArray(
      h,
      `supplier_vendors?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=300`
    );
    return h.jsonResponse({ success: true, vendors: rows.map(mapVendor) });
  }

  if (path === '/api/supplier/erp/vendors' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const name = String(body?.name || '').trim().slice(0, 140);
    if (!name) return h.jsonResponse({ success: false, error: 'اسم المورد/المصنع مطلوب' }, 400);
    const row = {
      id: body?.id ? String(body.id) : crypto.randomUUID(),
      supplier_id: sid,
      name,
      phone: String(body?.phone || '').trim(),
      vendor_type: String(body?.vendorType || 'مصنع خامات').trim(),
      address: String(body?.address || '').trim(),
      balance_owed: r2(body?.balanceOwed || 0),
      notes: String(body?.notes || '').trim(),
      created_at: new Date().toISOString(),
    };
    const saved = await upsertRestRow(h, 'supplier_vendors', row);
    return h.jsonResponse({ success: true, vendor: mapVendor(saved || row) });
  }

  if (path === '/api/supplier/erp/purchases' && method === 'GET') {
    const rows = await restArray(
      h,
      `supplier_purchases?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=200`
    );
    return h.jsonResponse({ success: true, purchases: rows.map(mapPurchase) });
  }

  if (path === '/api/supplier/erp/purchases' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const branchId = String(body?.branchId || '').trim();
    const items: any[] = Array.isArray(body?.items) ? body.items : [];
    if (!branchId || items.length === 0) {
      return h.jsonResponse({ success: false, error: 'الفرع والأصناف مطلوبة لتسجيل فاتورة المشتريات' }, 400);
    }
    const nowIso = new Date().toISOString();
    const totalAmount = r2(
      items.reduce((s, l) => s + (Number(l.purchaseQty) || 0) * (Number(l.packageCost) || 0), 0)
    );
    const paidAmount = Math.min(totalAmount, Math.max(0, r2(body?.paidAmount || 0)));
    const remainingAmount = r2(totalAmount - paidAmount);
    const invoiceNo = String(body?.invoiceNo || '').trim() || `PUR-${Date.now().toString(36).toUpperCase()}`;

    const purchaseRow = {
      id: crypto.randomUUID(),
      supplier_id: sid,
      branch_id: branchId,
      vendor_id: body?.vendorId || null,
      vendor_name: String(body?.vendorName || '').trim(),
      invoice_no: invoiceNo,
      items,
      total_amount: totalAmount,
      paid_amount: paidAmount,
      remaining_amount: remainingAmount,
      treasury_channel: String(body?.treasuryChannel || 'cash'),
      actor_name: actor.actorName,
      notes: String(body?.notes || '').trim(),
      created_at: nowIso,
    };
    const savedPurchase = await upsertRestRow(h, 'supplier_purchases', purchaseRow);

    // Update branch inventory with weighted average cost + movement ledger
    for (const line of items) {
      const conv = Math.max(0.001, r3(line.conversionFactor || 1));
      const addedSaleQty = r3((Number(line.purchaseQty) || 0) * conv);
      const unitCost = r2((Number(line.packageCost) || 0) / conv);
      const itemId = String(line.itemId || crypto.randomUUID());
      const existingArr = await restArray(
        h,
        `supplier_branch_inventory?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(branchId)}&item_id=eq.${encodeURIComponent(itemId)}&limit=1`
      );
      const ex = existingArr[0];
      const oldQty = ex ? r3(ex.quantity) : 0;
      const newQty = r3(oldQty + addedSaleQty);
      const nextAvgCost =
        newQty > 0 ? r2((oldQty * Number(ex?.avg_cost || 0) + addedSaleQty * unitCost) / newQty) : unitCost;

      await upsertRestRow(h, 'supplier_branch_inventory', {
        id: ex?.id || crypto.randomUUID(),
        supplier_id: sid,
        branch_id: branchId,
        item_id: itemId,
        sku_code: ex?.sku_code || line.skuCode || `MAT-${Math.floor(100000 + Math.random() * 900000)}`,
        item_name: String(line.itemName || ex?.item_name || 'خامة'),
        category_id: line.categoryId || ex?.category_id || '',
        sub_category_id: line.subCategoryId || ex?.sub_category_id || '',
        purchase_unit: line.purchaseUnit || ex?.purchase_unit || 'طرد',
        sale_unit: line.saleUnit || ex?.sale_unit || 'كيلو',
        conversion_factor: conv,
        quantity: newQty,
        min_alert: r3(ex?.min_alert ?? 5),
        avg_cost: nextAvgCost,
        retail_price: r2(line.retailPrice ?? ex?.retail_price ?? nextAvgCost * 1.25),
        wholesale_price: r2(line.wholesalePrice ?? ex?.wholesale_price ?? nextAvgCost * 1.15),
        updated_at: nowIso,
      });

      await upsertRestRow(h, 'supplier_stock_movements', {
        id: crypto.randomUUID(),
        supplier_id: sid,
        branch_id: branchId,
        item_id: itemId,
        sku_code: ex?.sku_code || line.skuCode || '',
        item_name: String(line.itemName || 'خامة'),
        movement_type: 'purchase_in',
        qty_delta: addedSaleQty,
        balance_after: newQty,
        unit_label: line.saleUnit || 'كيلو',
        unit_cost: unitCost,
        reference_no: invoiceNo,
        actor_staff_id: actor.staffId,
        actor_name: actor.actorName,
        notes: `فاتورة مشتريات ${invoiceNo}`,
        created_at: nowIso,
      }).catch(() => {});
    }

    if (body?.vendorId && remainingAmount > 0) {
      const vRows = await restArray(
        h,
        `supplier_vendors?select=*&id=eq.${encodeURIComponent(String(body.vendorId))}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
      );
      if (vRows[0]) {
        await h.supabaseRestFetch(h.env, `supplier_vendors?id=eq.${encodeURIComponent(vRows[0].id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ balance_owed: r2(Number(vRows[0].balance_owed || 0) + remainingAmount) }),
        });
      }
    }

    return h.jsonResponse({ success: true, purchase: mapPurchase(savedPurchase || purchaseRow) });
  }

  // 6. POS SHIFTS (Open / Close / List)
  if (path === '/api/supplier/erp/shifts' && method === 'GET') {
    const branchId = url.searchParams.get('branchId') || actor.staffBranchId || '';
    const q = branchId
      ? `supplier_pos_shifts?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(branchId)}&order=opened_at.desc&limit=50`
      : `supplier_pos_shifts?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=opened_at.desc&limit=50`;
    const rows = await restArray(h, q);
    return h.jsonResponse({ success: true, shifts: rows.map(mapShift) });
  }

  if (path === '/api/supplier/erp/shifts/open' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const branchId = String(body?.branchId || actor.staffBranchId || '').trim();
    if (!branchId) return h.jsonResponse({ success: false, error: 'الفرع مطلوب لفتح الوردية' }, 400);
    const existingOpen = await restArray(
      h,
      `supplier_pos_shifts?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(branchId)}&status=eq.open&limit=1`
    );
    if (existingOpen[0]) {
      return h.jsonResponse({ success: true, shift: mapShift(existingOpen[0]) });
    }
    const nowIso = new Date().toISOString();
    const row = {
      id: crypto.randomUUID(),
      supplier_id: sid,
      branch_id: branchId,
      staff_id: actor.staffId,
      staff_name: actor.actorName,
      opened_at: nowIso,
      opening_cash: r2(body?.openingCash || 0),
      cash_total: 0,
      instapay_total: 0,
      wallet_total: 0,
      deferred_total: 0,
      orders_count: 0,
      status: 'open',
    };
    const saved = await upsertRestRow(h, 'supplier_pos_shifts', row);
    return h.jsonResponse({ success: true, shift: mapShift(saved || row) });
  }

  const shiftCloseMatch = path.match(/^\/api\/supplier\/erp\/shifts\/([^/]+)\/close$/);
  if (shiftCloseMatch && method === 'POST') {
    const shiftId = decodeURIComponent(shiftCloseMatch[1]).trim();
    const rows = await restArray(
      h,
      `supplier_pos_shifts?select=*&id=eq.${encodeURIComponent(shiftId)}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
    );
    const shift = rows[0];
    if (!shift) return h.jsonResponse({ success: false, error: 'الوردية غير موجودة' }, 404);
    const nowIso = new Date().toISOString();
    const closed = {
      ...shift,
      status: 'closed',
      closed_at: nowIso,
      closed_by_name: actor.actorName,
      settled_to_branch_at: nowIso,
    };
    await h.supabaseRestFetch(h.env, `supplier_pos_shifts?id=eq.${encodeURIComponent(shiftId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        status: 'closed',
        closed_at: nowIso,
        closed_by_name: actor.actorName,
        settled_to_branch_at: nowIso,
      }),
    });
    return h.jsonResponse({ success: true, shift: mapShift(closed) });
  }

  // 7. POS ORDERS (الكاشير — خصم فوري من مخزن الفرع + تحديث الوردية + خزنة الفرع + كشف العميل)
  if (path === '/api/supplier/erp/pos-orders' && method === 'GET') {
    const branchId = url.searchParams.get('branchId') || actor.staffBranchId || '';
    const q = branchId
      ? `supplier_pos_orders?select=*&supplier_id=eq.${encodeURIComponent(sid)}&branch_id=eq.${encodeURIComponent(branchId)}&order=created_at.desc&limit=100`
      : `supplier_pos_orders?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=100`;
    const rows = await restArray(h, q);
    return h.jsonResponse({ success: true, orders: rows.map(mapPosOrder) });
  }

  if (path === '/api/supplier/erp/pos-orders' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const branchId = String(body?.branchId || actor.staffBranchId || '').trim();
    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [];
    if (!branchId || rawItems.length === 0) {
      return h.jsonResponse({ success: false, error: 'السلة فارغة أو لم يتم تحديد الفرع' }, 400);
    }

    const nowIso = new Date().toISOString();
    const items = rawItems.map((it) => {
      const qty = r3(it.quantity || 0);
      const unitPrice = r2(it.unitPrice || 0);
      return {
        inventoryId: String(it.inventoryId || ''),
        itemId: String(it.itemId || ''),
        skuCode: String(it.skuCode || ''),
        itemName: String(it.itemName || 'صنف'),
        saleUnit: String(it.saleUnit || 'قطعة'),
        quantity: qty,
        unitPrice,
        unitCost: r2(it.unitCost || 0),
        lineTotal: r2(qty * unitPrice),
      };
    });

    const subtotal = r2(items.reduce((s, i) => s + i.lineTotal, 0));
    const discount = Math.max(0, r2(body?.discount || 0));
    const shippingFee = Math.max(0, r2(body?.shippingFee || 0));
    const finalTotal = Math.max(0, r2(subtotal - discount + shippingFee));
    const paymentMethod = ['cash', 'instapay', 'wallet', 'credit'].includes(String(body?.paymentMethod))
      ? String(body.paymentMethod)
      : 'cash';
    const paidAmount =
      paymentMethod === 'credit' ? 0 : Math.min(finalTotal, Math.max(0, r2(body?.paidAmount ?? finalTotal)));
    const remainingAmount = r2(finalTotal - paidAmount);
    const paymentStatus = remainingAmount <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'credit';
    const orderNumber = `POS-${Date.now().toString(36).toUpperCase().slice(-6)}`;

    const orderRow = {
      id: crypto.randomUUID(),
      order_number: orderNumber,
      supplier_id: sid,
      branch_id: branchId,
      shift_id: body?.shiftId || null,
      staff_id: actor.staffId,
      staff_name: actor.actorName,
      customer_id: String(body?.customerId || ''),
      customer_name: String(body?.customerName || 'عميل نقدي').trim(),
      customer_phone: String(body?.customerPhone || '').trim(),
      sales_channel: body?.salesChannel === 'online' ? 'online' : 'branch_walkin',
      delivery_governorate: String(body?.deliveryGovernorate || '').trim(),
      delivery_address: String(body?.deliveryAddress || '').trim(),
      shipping_fee: shippingFee,
      items,
      subtotal,
      discount,
      final_total: finalTotal,
      paid_amount: paidAmount,
      remaining_amount: remainingAmount,
      payment_method: paymentMethod,
      payment_status: paymentStatus,
      notes: String(body?.notes || '').trim(),
      created_at: nowIso,
    };

    const savedOrder = await upsertRestRow(h, 'supplier_pos_orders', orderRow);

    // Deduct branch inventory & log movement ledger
    for (const line of items) {
      if (!line.inventoryId) continue;
      const invArr = await restArray(
        h,
        `supplier_branch_inventory?select=*&id=eq.${encodeURIComponent(line.inventoryId)}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
      );
      const cur = invArr[0];
      if (cur) {
        const nextQty = r3(Math.max(0, Number(cur.quantity || 0) - line.quantity));
        await h.supabaseRestFetch(h.env, `supplier_branch_inventory?id=eq.${encodeURIComponent(cur.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ quantity: nextQty, updated_at: nowIso }),
        });
        await upsertRestRow(h, 'supplier_stock_movements', {
          id: crypto.randomUUID(),
          supplier_id: sid,
          branch_id: branchId,
          item_id: cur.item_id,
          sku_code: cur.sku_code || '',
          item_name: cur.item_name,
          movement_type: 'pos_sale',
          qty_delta: -line.quantity,
          balance_after: nextQty,
          unit_label: cur.sale_unit || 'قطعة',
          unit_cost: r2(cur.avg_cost || 0),
          reference_no: orderNumber,
          actor_staff_id: actor.staffId,
          actor_name: actor.actorName,
          notes: `فاتورة كاشير ${orderNumber}`,
          created_at: nowIso,
        }).catch(() => {});
      }
    }

    // Update branch treasury balance
    if (paidAmount > 0 && paymentMethod !== 'credit') {
      const bt = await ensureBranchTreasury(h, sid, branchId);
      const patch: Record<string, any> = { updated_at: nowIso };
      if (paymentMethod === 'cash') patch.cash_balance = r2(Number(bt.cash_balance || 0) + paidAmount);
      else if (paymentMethod === 'instapay') patch.instapay_balance = r2(Number(bt.instapay_balance || 0) + paidAmount);
      else if (paymentMethod === 'wallet') patch.wallet_balance = r2(Number(bt.wallet_balance || 0) + paidAmount);
      await h.supabaseRestFetch(h.env, `supplier_branch_treasuries?id=eq.${encodeURIComponent(bt.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
    }

    // Update active shift totals
    let updatedShift: any = null;
    if (body?.shiftId) {
      const shArr = await restArray(
        h,
        `supplier_pos_shifts?select=*&id=eq.${encodeURIComponent(String(body.shiftId))}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
      );
      const sh = shArr[0];
      if (sh) {
        const shPatch = {
          cash_total: r2(Number(sh.cash_total || 0) + (paymentMethod === 'cash' ? paidAmount : 0)),
          instapay_total: r2(Number(sh.instapay_total || 0) + (paymentMethod === 'instapay' ? paidAmount : 0)),
          wallet_total: r2(Number(sh.wallet_total || 0) + (paymentMethod === 'wallet' ? paidAmount : 0)),
          deferred_total: r2(Number(sh.deferred_total || 0) + remainingAmount),
          orders_count: Number(sh.orders_count || 0) + 1,
        };
        await h.supabaseRestFetch(h.env, `supplier_pos_shifts?id=eq.${encodeURIComponent(sh.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify(shPatch),
        });
        updatedShift = { ...sh, ...shPatch };
      }
    }

    // Update customer balance if deferred/credit & customer linked
    if (body?.customerId && remainingAmount > 0) {
      const cArr = await restArray(
        h,
        `supplier_customers?select=*&id=eq.${encodeURIComponent(String(body.customerId))}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
      );
      if (cArr[0]) {
        await h.supabaseRestFetch(h.env, `supplier_customers?id=eq.${encodeURIComponent(cArr[0].id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({
            balance_due: r2(Number(cArr[0].balance_due || 0) + remainingAmount),
            total_purchases: r2(Number(cArr[0].total_purchases || 0) + finalTotal),
            updated_at: nowIso,
          }),
        }).catch(() => {});
      }
    }

    return h.jsonResponse({
      success: true,
      order: mapPosOrder(savedOrder || orderRow),
      shift: updatedShift ? mapShift(updatedShift) : undefined,
    });
  }

  // 8. TREASURY TRANSFERS (Branch -> Owner Main Treasury)
  if (path === '/api/supplier/erp/treasury-transfers' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const branchId = String(body?.branchId || actor.staffBranchId || '').trim();
    const cashAmount = Math.max(0, r2(body?.cashAmount || 0));
    const instapayAmount = Math.max(0, r2(body?.instapayAmount || 0));
    const walletAmount = Math.max(0, r2(body?.walletAmount || 0));
    const totalAmount = r2(cashAmount + instapayAmount + walletAmount);
    if (!branchId || totalAmount <= 0) {
      return h.jsonResponse({ success: false, error: 'أدخل مبلغ التوريد للخزينة الرئيسية' }, 400);
    }
    const brRows = await restArray(
      h,
      `supplier_branches?select=name&id=eq.${encodeURIComponent(branchId)}&limit=1`
    );
    const nowIso = new Date().toISOString();
    const row = {
      id: crypto.randomUUID(),
      supplier_id: sid,
      branch_id: branchId,
      branch_name: brRows[0]?.name || 'الفرع',
      sent_by_name: actor.actorName,
      cash_amount: cashAmount,
      instapay_amount: instapayAmount,
      wallet_amount: walletAmount,
      total_amount: totalAmount,
      status: 'pending_owner_confirmation',
      notes: String(body?.notes || '').trim(),
      created_at: nowIso,
    };
    const saved = await upsertRestRow(h, 'supplier_treasury_transfers', row);
    return h.jsonResponse({ success: true, transfer: mapTreasuryTransfer(saved || row) });
  }

  const treasuryConfirmMatch = path.match(/^\/api\/supplier\/erp\/treasury-transfers\/([^/]+)\/confirm$/);
  if (treasuryConfirmMatch && method === 'PATCH') {
    if (!actor.isOwner) return h.jsonResponse({ success: false, error: 'اعتماد التوريدات للمالك فقط' }, 403);
    const tid = decodeURIComponent(treasuryConfirmMatch[1]).trim();
    const body: any = await request.json().catch(() => ({}));
    const approve = Boolean(body?.approve);
    const rows = await restArray(
      h,
      `supplier_treasury_transfers?select=*&id=eq.${encodeURIComponent(tid)}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
    );
    const tr = rows[0];
    if (!tr) return h.jsonResponse({ success: false, error: 'طلب التوريد غير موجود' }, 404);
    const nowIso = new Date().toISOString();
    const nextStatus = approve ? 'confirmed' : 'rejected';
    await h.supabaseRestFetch(h.env, `supplier_treasury_transfers?id=eq.${encodeURIComponent(tid)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ status: nextStatus, confirmed_by: actor.actorName, confirmed_at: nowIso }),
    });

    if (approve) {
      const bt = await ensureBranchTreasury(h, sid, tr.branch_id);
      await h.supabaseRestFetch(h.env, `supplier_branch_treasuries?id=eq.${encodeURIComponent(bt.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          cash_balance: r2(Math.max(0, Number(bt.cash_balance || 0) - Number(tr.cash_amount || 0))),
          instapay_balance: r2(Math.max(0, Number(bt.instapay_balance || 0) - Number(tr.instapay_amount || 0))),
          wallet_balance: r2(Math.max(0, Number(bt.wallet_balance || 0) - Number(tr.wallet_amount || 0))),
          updated_at: nowIso,
        }),
      });
      await upsertRestRow(h, 'supplier_treasury_transactions', {
        id: crypto.randomUUID(),
        supplier_id: sid,
        type: 'deposit',
        amount: r2(tr.total_amount || 0),
        channel: 'cash',
        description: `توريد نقدي معتمد من فرع ${tr.branch_name || ''}`,
        created_at: nowIso,
      }).catch(() => {});
    }

    return h.jsonResponse({
      success: true,
      transfer: mapTreasuryTransfer({ ...tr, status: nextStatus, confirmed_by: actor.actorName, confirmed_at: nowIso }),
    });
  }

  // 9. STAFF & HR LOGS & DEVICE BIND
  if (path === '/api/supplier/erp/staff' && method === 'GET') {
    const [staff, hrLogs] = await Promise.all([
      restArray(h, `supplier_staff_users?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=200`),
      restArray(h, `supplier_hr_logs?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=event_time.desc&limit=300`),
    ]);
    return h.jsonResponse({
      success: true,
      staff: staff.map(mapStaff),
      hrLogs: hrLogs.map(mapHrLog),
    });
  }

  if (path === '/api/supplier/erp/staff' && method === 'POST') {
    if (!actor.isOwner && actor.staffRole !== 'hr_manager' && actor.staffRole !== 'branch_manager') {
      return h.jsonResponse({ success: false, error: 'صلاحيات غير كافية لإدارة الموظفين' }, 403);
    }
    const body: any = await request.json().catch(() => ({}));
    const fullName = String(body?.fullName || '').trim().slice(0, 120);
    const username = String(body?.username || '').trim().toLowerCase().slice(0, 64);
    if (!fullName || !username) {
      return h.jsonResponse({ success: false, error: 'الاسم واسم المستخدم مطلوبان' }, 400);
    }
    const nowIso = new Date().toISOString();
    let existing: any = null;
    if (body?.id) {
      const exArr = await restArray(
        h,
        `supplier_staff_users?select=*&id=eq.${encodeURIComponent(String(body.id))}&supplier_id=eq.${encodeURIComponent(sid)}&limit=1`
      );
      existing = exArr[0] || null;
    }
    const passwordHash =
      body?.password && String(body.password).trim().length >= 4
        ? await hashStaffPasswordEdge(String(body.password).trim())
        : existing?.password_hash || (await hashStaffPasswordEdge('123456'));

    const row = {
      id: existing?.id || crypto.randomUUID(),
      supplier_id: sid,
      branch_id: body?.branchId || null,
      full_name: fullName,
      username,
      password_hash: passwordHash,
      role: String(body?.role || 'cashier'),
      job_title: String(body?.jobTitle || '').trim(),
      phone: String(body?.phone || '').trim(),
      base_salary: r2(body?.baseSalary || 0),
      is_active: body?.isActive !== false,
      updated_at: nowIso,
      created_at: existing?.created_at || nowIso,
    };
    const saved = await upsertRestRow(h, 'supplier_staff_users', row);
    return h.jsonResponse({ success: true, staff: mapStaff(saved || row) });
  }

  if (path === '/api/supplier/erp/hr-logs' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const staffId = String(body?.staffId || '').trim();
    if (!staffId) return h.jsonResponse({ success: false, error: 'معرّف الموظف مطلوب' }, 400);
    const nowIso = new Date().toISOString();
    const row = {
      id: crypto.randomUUID(),
      supplier_id: sid,
      staff_id: staffId,
      branch_id: body?.branchId || null,
      log_type: String(body?.logType || 'attendance_in'),
      amount: r2(body?.amount || 0),
      notes: String(body?.notes || '').trim(),
      actor_name: actor.actorName,
      event_time: nowIso,
      created_at: nowIso,
    };
    const saved = await upsertRestRow(h, 'supplier_hr_logs', row);
    return h.jsonResponse({ success: true, hrLog: mapHrLog(saved || row) });
  }

  if (path === '/api/supplier/erp/device-bind' && method === 'POST') {
    const boundIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';
    return h.jsonResponse({
      success: true,
      deviceToken: crypto.randomUUID(),
      boundIp: String(boundIp),
      lockedAt: new Date().toISOString(),
    });
  }

  return null;
}
