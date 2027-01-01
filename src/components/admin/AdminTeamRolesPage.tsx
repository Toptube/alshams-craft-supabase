import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  ADMIN_ROLE_META,
  DelegatedAdminMember,
  DelegatedAdminRole,
  PRIMARY_OWNER_EMAIL,
  fetchAdminTeamRoles,
  getCachedAdminTeamMembers,
  normalizeAdminEmail,
  saveAdminTeamRoles,
} from '../../lib/adminRoles';
import { EnrichedWorkshopProfile } from './adminTypes';
import { playErrorSound, playSuccessSound } from '../../lib/sounds';

interface AdminTeamRolesPageProps {
  workshops: EnrichedWorkshopProfile[];
  onBack: () => void;
  onNotifySuccess: (msg: string) => void;
  onNotifyError: (msg: string) => void;
}

const DELEGATED_ROLE_OPTIONS: DelegatedAdminRole[] = [
  'super_admin',
  'assistant_admin',
  'moderator',
];

export const AdminTeamRolesPage: React.FC<AdminTeamRolesPageProps> = ({
  workshops,
  onBack,
  onNotifySuccess,
  onNotifyError,
}) => {
  const [members, setMembers] = useState<DelegatedAdminMember[]>(() =>
    getCachedAdminTeamMembers()
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Add / promote form
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<DelegatedAdminRole>('super_admin');
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [confirmRemoveEmail, setConfirmRemoveEmail] = useState<string | null>(null);

  const loadRoster = async () => {
    setLoading(true);
    const res = await fetchAdminTeamRoles();
    if (res.success && res.members) {
      setMembers(res.members);
    } else if (res.error) {
      onNotifyError(res.error);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadRoster();
  }, []);

  const selectableAccounts = useMemo(() => {
    const existing = new Set(members.map((m) => m.email));
    existing.add(PRIMARY_OWNER_EMAIL);
    const out: { email: string; label: string }[] = [];
    const seen = new Set<string>();
    for (const w of workshops) {
      const email = normalizeAdminEmail(w.email);
      if (!email || !email.includes('@') || existing.has(email) || seen.has(email)) continue;
      seen.add(email);
      out.push({
        email,
        label: `${w.brandName || w.artistName || email} (${email})`,
      });
    }
    return out;
  }, [workshops, members]);

  const persistMembers = async (next: DelegatedAdminMember[], successMessage: string) => {
    setSaving(true);
    const res = await saveAdminTeamRoles(next);
    setSaving(false);
    if (res.success && res.members) {
      setMembers(res.members);
      playSuccessSound();
      onNotifySuccess(successMessage);
    } else {
      playErrorSound();
      onNotifyError(res.error || 'تعذر حفظ تعديلات الصلاحيات');
    }
  };

  const handlePromoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = normalizeAdminEmail(newEmail);
    if (!email || !email.includes('@')) {
      playErrorSound();
      onNotifyError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }
    if (email === PRIMARY_OWNER_EMAIL) {
      playErrorSound();
      onNotifyError('هذا الحساب هو المالك الأساسي رقم 1 بالفعل ولا يحتاج ترقية.');
      return;
    }
    const nowIso = new Date().toISOString();
    const existingIdx = members.findIndex((m) => m.email === email);
    const record: DelegatedAdminMember = {
      email,
      role: newRole,
      status: 'active',
      title: newTitle.trim() || ADMIN_ROLE_META[newRole].shortLabel,
      notes: newNotes.trim(),
      createdBy: PRIMARY_OWNER_EMAIL,
      createdAt: existingIdx >= 0 ? members[existingIdx].createdAt || nowIso : nowIso,
      updatedAt: nowIso,
    };
    const next =
      existingIdx >= 0
        ? members.map((m, i) => (i === existingIdx ? record : m))
        : [record, ...members];

    await persistMembers(
      next,
      `تمت ترقية ${email} إلى ${ADMIN_ROLE_META[newRole].label} بنجاح.`
    );
    setNewEmail('');
    setNewTitle('');
    setNewNotes('');
  };

  const handleChangeRole = async (email: string, nextRole: DelegatedAdminRole) => {
    const nowIso = new Date().toISOString();
    const next = members.map((m) =>
      m.email === email
        ? {
            ...m,
            role: nextRole,
            title:
              !m.title ||
              Object.values(ADMIN_ROLE_META).some((meta) => meta.shortLabel === m.title)
                ? ADMIN_ROLE_META[nextRole].shortLabel
                : m.title,
            updatedAt: nowIso,
          }
        : m
    );
    await persistMembers(next, `تم تعديل درجة ${email} إلى ${ADMIN_ROLE_META[nextRole].label}.`);
  };

  const handleToggleStatus = async (email: string) => {
    const target = members.find((m) => m.email === email);
    if (!target) return;
    const nextStatus: 'active' | 'suspended' =
      target.status === 'active' ? 'suspended' : 'active';
    const next: DelegatedAdminMember[] = members.map((m) =>
      m.email === email ? { ...m, status: nextStatus, updatedAt: new Date().toISOString() } : m
    );
    await persistMembers(
      next,
      nextStatus === 'suspended'
        ? `تم إيقاف صلاحيات ${email} فوراً.`
        : `تمت إعادة تفعيل صلاحيات ${email} بنجاح.`
    );
  };

  const handleDemoteRemove = async (email: string) => {
    const next = members.filter((m) => m.email !== email);
    setConfirmRemoveEmail(null);
    await persistMembers(next, `تم سحب الترقية وإنزال ${email} إلى حساب عادي بنجاح.`);
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="h-9 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs font-black flex items-center gap-1.5 cursor-pointer transition shrink-0"
          >
            <ArrowRight className="w-4 h-4 text-[#EA580C]" />
            <span>رجوع</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-xl font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2 truncate">
              <Crown className="w-5 h-5 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
              <span>قيادة المنظومة وفريق الإدارة</span>
            </h1>
            <p className="text-[11px] sm:text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
              لوحة حصرية للمالك الأساسي لترقية الحسابات وإيقاف أو سحب الصلاحيات في أي وقت.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadRoster()}
          disabled={loading || saving}
          className="h-9 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs font-black flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#EA580C] ${loading ? 'animate-spin' : ''}`} />
          <span>تحديث</span>
        </button>
      </div>

      {/* Tier 1: Immutable Primary Owner Card */}
      <section className="rounded-2xl bg-gradient-to-l from-[#0C1427] via-[#132040] to-[#1E293B] text-[#F7F3EA] border border-[#FBBF24]/50 p-4 sm:p-5 shadow-md space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FBBF24]/20 border border-[#FBBF24]/60 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6 text-[#FBBF24]" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm sm:text-base font-black text-white">
                  المالك الأساسي للمنظومة (#1)
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#FBBF24]/20 border border-[#FBBF24]/60 text-[#FBBF24] text-[10px] font-black inline-flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>محصّن ومستقل</span>
                </span>
              </div>
              <p className="text-xs font-mono text-amber-200/90 mt-0.5 truncate" dir="ltr">
                {PRIMARY_OWNER_EMAIL}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate-300 leading-relaxed sm:max-w-xs sm:text-left">
            لا يمكن لأي سوبر أدمن آخر إيقافه أو طرده أو تعديل رتب الفريق.
          </span>
        </div>
      </section>

      {/* Promote / Add New Admin Member Form */}
      <section className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24]" />
          <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA]">
            ترقية حساب جديد ومنحه صلاحيات إدارية
          </h2>
        </div>

        <form onSubmit={handlePromoteSubmit} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                البريد الإلكتروني للحساب (Gmail)
              </label>
              <input
                type="email"
                required
                dir="ltr"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="example@gmail.com"
                className="w-full h-10 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs sm:text-sm font-bold text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-[#EA580C]"
              />
            </div>

            {selectableAccounts.length > 0 && (
              <div className="space-y-1">
                <label className="block text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  أو اختر من الحسابات المسجلة
                </label>
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setNewEmail(e.target.value);
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-[#EA580C] cursor-pointer"
                >
                  <option value="">— اختيار سريع من الورش والموردين —</option>
                  {selectableAccounts.map((acc) => (
                    <option key={acc.email} value={acc.email}>
                      {acc.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                درجة الصلاحية
              </label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as DelegatedAdminRole)}
                className="w-full h-10 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-black text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-[#EA580C] cursor-pointer"
              >
                {DELEGATED_ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {ADMIN_ROLE_META[r].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                اللقب الإداري (اختياري)
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={ADMIN_ROLE_META[newRole].shortLabel}
                className="w-full h-10 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-[#EA580C]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                ملاحظة (اختياري)
              </label>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="مثال: متابعة المتاجر والطلبات"
                className="w-full h-10 px-3 rounded-xl bg-[#EFE9DC] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-xs font-bold text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
            <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
              {ADMIN_ROLE_META[newRole].description}
            </p>
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition disabled:opacity-55 shrink-0"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>ترقية وتفعيل الصلاحيات</span>
            </button>
          </div>
        </form>
      </section>

      {/* Active & Suspended Delegated Admins List */}
      <section className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm sm:text-base font-black text-[#0C1427] dark:text-[#F7F3EA] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24]" />
            <span>فريق الإدارة المرقّى تحت قيادتك ({members.length})</span>
          </h2>
        </div>

        {loading && members.length === 0 ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin text-[#EA580C]" />
            <span>جاري تحميل فريق الإدارة...</span>
          </div>
        ) : members.length === 0 ? (
          <div className="rounded-xl bg-[#EFE9DC]/60 dark:bg-[#132040]/60 border border-dashed border-[#D4CCBC] dark:border-[#22355E] p-6 text-center text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
            لا يوجد أعضاء مرقّون حالياً. يمكنك ترقية أي حساب من النموذج بالأعلى.
          </div>
        ) : (
          <div className="space-y-3">
            {members.map((member) => {
              const roleMeta = ADMIN_ROLE_META[member.role] || ADMIN_ROLE_META.super_admin;
              const isSuspended = member.status === 'suspended';
              return (
                <div
                  key={member.email}
                  className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 transition ${
                    isSuspended
                      ? 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-300/70 dark:border-rose-800/60'
                      : 'bg-[#EFE9DC]/70 dark:bg-[#132040]/75 border-[#D4CCBC] dark:border-[#22355E]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Shield className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
                        <span
                          className="text-xs sm:text-sm font-black font-mono text-[#0C1427] dark:text-[#F7F3EA] break-all"
                          dir="ltr"
                        >
                          {member.email}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-black ${roleMeta.badgeClass}`}
                        >
                          {roleMeta.shortLabel}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-black inline-flex items-center gap-1 ${
                            isSuspended
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                          }`}
                        >
                          {isSuspended ? (
                            <>
                              <PauseCircle className="w-3 h-3" />
                              <span>الصلاحيات موقوفة</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              <span>نشط</span>
                            </>
                          )}
                        </span>
                      </div>

                      {member.notes && (
                        <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                          {member.notes}
                        </p>
                      )}
                    </div>

                    {/* Role & Power Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={member.role}
                        disabled={saving}
                        aria-label={`درجة صلاحية ${member.email}`}
                        onChange={(e) =>
                          void handleChangeRole(member.email, e.target.value as DelegatedAdminRole)
                        }
                        className="h-9 px-2.5 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] outline-none focus:border-[#EA580C] cursor-pointer disabled:opacity-50"
                      >
                        {DELEGATED_ROLE_OPTIONS.map((r) => (
                          <option key={r} value={r}>
                            {ADMIN_ROLE_META[r].label}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleToggleStatus(member.email)}
                        className={`h-9 px-3 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
                          isSuspended
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-amber-600 hover:bg-amber-700 text-white'
                        }`}
                      >
                        {isSuspended ? (
                          <>
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>إعادة التفعيل</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle className="w-3.5 h-3.5" />
                            <span>إيقاف الصلاحيات</span>
                          </>
                        )}
                      </button>

                      {confirmRemoveEmail === member.email ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDemoteRemove(member.email)}
                            className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black cursor-pointer transition"
                          >
                            تأكيد سحب الترقية
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveEmail(null)}
                            className="h-9 px-2.5 rounded-xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] text-[11px] font-bold cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => setConfirmRemoveEmail(member.email)}
                          className="h-9 px-3 rounded-xl bg-rose-600/15 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-500/35 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>سحب الترقية</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
