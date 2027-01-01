import { authedFetch } from './apiClient';

export const PRIMARY_OWNER_EMAIL = 'hmb.top.tube@gmail.com';
export const ADMIN_TEAM_STORAGE_KEY = 'alshams_admin_team_roles_v1';
export const ADMIN_MY_ROLE_STORAGE_KEY = 'alshams_my_admin_role_v1';
export const ADMIN_ROLES_UPDATED_EVENT = 'alshams_admin_roles_updated';

export type DelegatedAdminRole = 'super_admin' | 'assistant_admin' | 'moderator';
export type AdminTierRole = 'primary_owner' | DelegatedAdminRole | 'none';
export type DelegatedAdminStatus = 'active' | 'suspended';

export interface DelegatedAdminMember {
  email: string;
  role: DelegatedAdminRole;
  status: DelegatedAdminStatus;
  title?: string;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MyAdminRoleResponse {
  email: string;
  role: AdminTierRole;
  status: 'active' | 'suspended' | 'none';
  isAdmin: boolean;
  isPrimaryOwner: boolean;
  title?: string;
}

export const ADMIN_ROLE_META: Record<
  Exclude<AdminTierRole, 'none'>,
  {
    rank: number;
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
  }
> = {
  primary_owner: {
    rank: 1,
    label: 'المالك الأساسي للمنظومة (#1)',
    shortLabel: 'المالك الأساسي',
    description: 'القيادة العليا للمنظومة بالكامل — محصّن ومستقل، ويملك وحده ترقية أو إيقاف أو إنزال أي أدمن.',
    badgeClass: 'bg-amber-500/20 text-amber-900 dark:text-amber-300 border-amber-500/50',
  },
  super_admin: {
    rank: 2,
    label: 'سوبر أدمن (الدرجة الثانية)',
    shortLabel: 'سوبر أدمن #2',
    description: 'كامل صلاحيات السوبر أدمن (المتاجر، الورش، الاعتمادات، السوق، الباقات، السمات) تحت قيادة المالك الأساسي.',
    badgeClass: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/40',
  },
  assistant_admin: {
    rank: 3,
    label: 'مساعد أدمن (الدرجة الثالثة)',
    shortLabel: 'مساعد أدمن',
    description: 'إدارة الورش والمتاجر واعتماد المنتجات وطلبات الانضمام والتقارير تحت إشراف المالك.',
    badgeClass: 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-500/40',
  },
  moderator: {
    rank: 4,
    label: 'مشرف متابعة (الدرجة الرابعة)',
    shortLabel: 'مشرف',
    description: 'مراجعة المنتجات المعلقة والطعون ومتابعة جودة الورش ومجتمع العيلة.',
    badgeClass: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/40',
  },
};

export const DEFAULT_DELEGATED_ADMINS: DelegatedAdminMember[] = [
  {
    email: 'cruch.ropes@gmail.com',
    role: 'super_admin',
    status: 'active',
    title: 'سوبر أدمن #2',
    notes: 'صلاحيات السوبر أدمن كاملة تحت قيادة المالك الأساسي',
    createdBy: PRIMARY_OWNER_EMAIL,
    createdAt: '2027-01-01T00:00:00.000Z',
    updatedAt: '2027-01-01T00:00:00.000Z',
  },
];

export function normalizeAdminEmail(email?: string | null): string {
  return String(email || '').trim().toLowerCase();
}

export function isPrimaryOwnerEmail(email?: string | null): boolean {
  return normalizeAdminEmail(email) === PRIMARY_OWNER_EMAIL;
}

function sanitizeDelegatedMembers(raw: unknown): DelegatedAdminMember[] {
  if (!Array.isArray(raw)) return [...DEFAULT_DELEGATED_ADMINS];
  const seen = new Set<string>();
  const out: DelegatedAdminMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const email = normalizeAdminEmail((item as any).email);
    if (!email || !email.includes('@') || email === PRIMARY_OWNER_EMAIL || seen.has(email)) {
      continue;
    }
    seen.add(email);
    const rawRole = String((item as any).role || 'super_admin');
    const role: DelegatedAdminRole =
      rawRole === 'assistant_admin' || rawRole === 'moderator' ? rawRole : 'super_admin';
    const status: DelegatedAdminStatus =
      String((item as any).status || 'active') === 'suspended' ? 'suspended' : 'active';
    out.push({
      email,
      role,
      status,
      title: typeof (item as any).title === 'string' ? (item as any).title.trim().slice(0, 80) : '',
      notes: typeof (item as any).notes === 'string' ? (item as any).notes.trim().slice(0, 240) : '',
      createdBy: typeof (item as any).createdBy === 'string' ? (item as any).createdBy : PRIMARY_OWNER_EMAIL,
      createdAt: typeof (item as any).createdAt === 'string' ? (item as any).createdAt : new Date().toISOString(),
      updatedAt: typeof (item as any).updatedAt === 'string' ? (item as any).updatedAt : new Date().toISOString(),
    });
  }
  return out;
}

let inMemoryTeam: DelegatedAdminMember[] | null = null;
let inMemoryMyRole: MyAdminRoleResponse | null = null;

function loadTeamFromStorage(): DelegatedAdminMember[] {
  if (inMemoryTeam) return inMemoryTeam;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(ADMIN_TEAM_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          inMemoryTeam = sanitizeDelegatedMembers(parsed);
          return inMemoryTeam;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  inMemoryTeam = [...DEFAULT_DELEGATED_ADMINS];
  return inMemoryTeam;
}

function loadMyRoleFromStorage(): MyAdminRoleResponse | null {
  if (inMemoryMyRole) return inMemoryMyRole;
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(ADMIN_MY_ROLE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.email === 'string') {
          inMemoryMyRole = parsed;
          return inMemoryMyRole;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

export function getCachedAdminTeamMembers(): DelegatedAdminMember[] {
  return loadTeamFromStorage();
}

export function applyAdminTeamMembers(members: DelegatedAdminMember[]): DelegatedAdminMember[] {
  const clean = sanitizeDelegatedMembers(members);
  inMemoryTeam = clean;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ADMIN_TEAM_STORAGE_KEY, JSON.stringify(clean));
    } catch {}
    window.dispatchEvent(new CustomEvent(ADMIN_ROLES_UPDATED_EVENT, { detail: { members: clean } }));
  }
  return clean;
}

export function applyMyAdminRoleResult(info: MyAdminRoleResponse): void {
  const normalized: MyAdminRoleResponse = {
    email: normalizeAdminEmail(info.email),
    role: info.role || 'none',
    status: info.status || 'none',
    isAdmin: Boolean(info.isAdmin),
    isPrimaryOwner: Boolean(info.isPrimaryOwner),
    title: info.title,
  };
  inMemoryMyRole = normalized;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ADMIN_MY_ROLE_STORAGE_KEY, JSON.stringify(normalized));
    } catch {}
    // Keep team cache aligned for this user's own email so synchronous checks stay instant
    if (normalized.email && normalized.email !== PRIMARY_OWNER_EMAIL) {
      const current = loadTeamFromStorage().filter((m) => m.email !== normalized.email);
      if (normalized.isAdmin && normalized.role !== 'none' && normalized.role !== 'primary_owner') {
        current.push({
          email: normalized.email,
          role: normalized.role,
          status: 'active',
          title: normalized.title || ADMIN_ROLE_META[normalized.role].shortLabel,
        });
      }
      inMemoryTeam = current;
      try {
        localStorage.setItem(ADMIN_TEAM_STORAGE_KEY, JSON.stringify(current));
      } catch {}
    }
    window.dispatchEvent(new CustomEvent(ADMIN_ROLES_UPDATED_EVENT, { detail: { myRole: normalized } }));
  }
}

export function getAdminRoleForEmail(email?: string | null): {
  role: AdminTierRole;
  status: 'active' | 'suspended' | 'none';
  isAdmin: boolean;
  isPrimaryOwner: boolean;
  title?: string;
} {
  const norm = normalizeAdminEmail(email);
  if (!norm) {
    return { role: 'none', status: 'none', isAdmin: false, isPrimaryOwner: false };
  }
  if (norm === PRIMARY_OWNER_EMAIL) {
    return {
      role: 'primary_owner',
      status: 'active',
      isAdmin: true,
      isPrimaryOwner: true,
      title: ADMIN_ROLE_META.primary_owner.shortLabel,
    };
  }
  const myRole = loadMyRoleFromStorage();
  if (myRole && myRole.email === norm) {
    return {
      role: myRole.role,
      status: myRole.status,
      isAdmin: myRole.isAdmin && myRole.status === 'active',
      isPrimaryOwner: false,
      title: myRole.title,
    };
  }
  const team = loadTeamFromStorage();
  const match = team.find((m) => m.email === norm);
  if (match) {
    return {
      role: match.role,
      status: match.status,
      isAdmin: match.status === 'active',
      isPrimaryOwner: false,
      title: match.title || ADMIN_ROLE_META[match.role].shortLabel,
    };
  }
  return { role: 'none', status: 'none', isAdmin: false, isPrimaryOwner: false };
}

export function isEmailActiveAdmin(email?: string | null): boolean {
  return getAdminRoleForEmail(email).isAdmin;
}

export async function syncMyAdminRoleFromServer(): Promise<MyAdminRoleResponse | null> {
  try {
    const res = await authedFetch('/api/admin/my-role');
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (data && typeof data.email === 'string') {
      applyMyAdminRoleResult(data);
      return data as MyAdminRoleResponse;
    }
  } catch {
    // offline or unauthenticated
  }
  return null;
}

export async function fetchAdminTeamRoles(): Promise<{
  success: boolean;
  primaryOwner?: string;
  members?: DelegatedAdminMember[];
  error?: string;
}> {
  try {
    const res = await authedFetch('/api/admin/team-roles');
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && Array.isArray(json?.members)) {
      const clean = applyAdminTeamMembers(json.members);
      return {
        success: true,
        primaryOwner: json.primaryOwner || PRIMARY_OWNER_EMAIL,
        members: clean,
      };
    }
    return { success: false, error: json?.error || 'تعذر تحميل قائمة فريق الإدارة' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر الاتصال بالخادم' };
  }
}

export async function saveAdminTeamRoles(
  members: DelegatedAdminMember[]
): Promise<{
  success: boolean;
  members?: DelegatedAdminMember[];
  error?: string;
}> {
  try {
    const res = await authedFetch('/api/admin/team-roles', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ members }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && Array.isArray(json?.members)) {
      const clean = applyAdminTeamMembers(json.members);
      return { success: true, members: clean };
    }
    return { success: false, error: json?.error || 'تعذر حفظ صلاحيات فريق الإدارة' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء الحفظ' };
  }
}
