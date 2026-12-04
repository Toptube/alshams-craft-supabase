import React, { useEffect, useState } from 'react';
import { CustomerAuthUser } from '../../types';
import { saveStoredCustomerSession } from '../../services/marketplaceCartService';
import { playSuccessSound } from '../../lib/sounds';
import {
  ReferralResolvePreview,
  capturePendingReferralCodeFromUrl,
  claimReferralCodeLocal,
  normalizeReferralCode,
  resolveReferralCodeLocal,
  resolveReferralCodeServer,
} from '../../services/referralSystemService';
import {
  User,
  Phone,
  MapPin,
  Tag,
  Award,
  X,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Gift,
} from 'lucide-react';

interface CustomerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContinueAsGuest: () => void;
  onSuccessLogin: (user: CustomerAuthUser) => void;
}

export const CustomerAuthModal: React.FC<CustomerAuthModalProps> = ({
  isOpen,
  onClose,
  onContinueAsGuest,
  onSuccessLogin,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [governorate, setGovernorate] = useState('القاهرة');
  const [detailedAddress, setDetailedAddress] = useState('');
  const [alternateAddress, setAlternateAddress] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | ''>('');
  const [ageGroup, setAgeGroup] = useState<'18-24' | '25-34' | '35-44' | '45-54' | '55+' | ''>('');
  const [referralCode, setReferralCode] = useState<string>(() => capturePendingReferralCodeFromUrl() || '');
  const [referralPreview, setReferralPreview] = useState<ReferralResolvePreview>(() =>
    resolveReferralCodeLocal(capturePendingReferralCodeFromUrl() || '')
  );
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const norm = normalizeReferralCode(referralCode);
    setReferralPreview(resolveReferralCodeLocal(norm));
    if (!norm || norm.length < 4) return;
    let active = true;
    const t = window.setTimeout(() => {
      resolveReferralCodeServer(norm).then((p) => {
        if (active) setReferralPreview(p);
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(t);
    };
  }, [referralCode, isOpen]);

  if (!isOpen) return null;

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setErrorMessage('يرجى كتابة اسم حضرتك الكريم.');
      return;
    }
    if (!phone.trim() || phone.trim().length < 10) {
      setErrorMessage('يرجى إدخال رقم هاتف صحيح للتواصل ومتابعة الشحن.');
      return;
    }
    if (!detailedAddress.trim()) {
      setErrorMessage('يرجى كتابة عنوان التوصيل بالتفصيل (المنطقة، الشارع، رقم العمارة).');
      return;
    }

    const newCustomerId = 'cust_' + Date.now();
    const claimRes = claimReferralCodeLocal({
      inviteeAccountId: phone.trim() || newCustomerId,
      inviteeName: name.trim(),
      inviteeTrack: 'artisan',
      inviteeWalletType: 'shopping_wallet',
      referralCode: normalizeReferralCode(referralCode) || undefined,
    });

    const grantedPoints = claimRes.ok && claimRes.welcomePointsGranted > 0
      ? claimRes.welcomePointsGranted
      : referralPreview.welcomePoints || 10;

    const newUser: CustomerAuthUser = {
      id: newCustomerId,
      name: name.trim(),
      phone: phone.trim(),
      alternatePhone: alternatePhone.trim() || undefined,
      governorate,
      detailedAddress: detailedAddress.trim(),
      alternateAddress: alternateAddress.trim() || undefined,
      loyaltyPoints: grantedPoints,
      firstOrderDiscountUsed: false,
      gender: gender || undefined,
      ageGroup: ageGroup || undefined,
    };

    saveStoredCustomerSession(newUser);
    playSuccessSound();
    onSuccessLogin(newUser);
  };

  const governorates = [
    'القاهرة',
    'الجيزة',
    'الإسكندرية',
    'القليوبية',
    'المنوفية',
    'الغربية',
    'الدقهلية',
    'الشرقية',
    'كفر الشيخ',
    'البحيرة',
    'دمياط',
    'بورسعيد',
    'الإسماعيلية',
    'السويس',
    'الفيوم',
    'بني سويف',
    'المنيا',
    'أسيوط',
    'سوهاج',
    'قنا',
    'الأقصر',
    'أسوان',
    'البحر الأحمر',
    'جنوب سيناء',
    'شمال سيناء',
    'مطروح',
    'الوادي الجديد',
  ];

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-5 bg-[#060B18]/75 backdrop-blur-md animate-in fade-in" dir="rtl">
      <div className="bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-[#D4CCBC] dark:border-[#EA580C]/45 rounded-3xl max-w-lg w-full max-h-[92vh] overflow-y-auto text-right shadow-2xl p-5 sm:p-6 space-y-4 text-[#0C1427] dark:text-[#F7F3EA] relative">
        {/* Close Button (✕) */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 left-4 w-9 h-9 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center transition cursor-pointer"
          title="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 border-b border-[#D4CCBC] dark:border-[#22355E] pb-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#C2410C] via-[#EA580C] to-[#D97706] text-white flex items-center justify-center text-lg font-black shadow-md">
            ✨
          </div>
          <div>
            <h3 className="font-black text-base text-[#0C1427] dark:text-amber-300">
              تسجيل حساب عميل - عائلة الشمساوية
            </h3>
            <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
              احصل على كود خصم 5% فوري + {referralPreview.welcomePoints} نقطة ترحيبية مموّلة من المنصة 🎁
            </p>
          </div>
        </div>

        {/* Discount & Loyalty Banner */}
        <div className="p-3.5 rounded-2xl bg-gradient-to-l from-[#E9E2D4] to-[#F5DFC6]/70 dark:from-[#132040] dark:to-[#1A2B54] border border-[#D4CCBC] dark:border-[#EA580C]/35 flex items-center gap-3">
          <Tag className="w-6 h-6 text-[#EA580C] dark:text-amber-400 shrink-0" />
          <div className="text-xs leading-relaxed text-[#0C1427] dark:text-[#F7F3EA]">
            <span className="font-black text-[#C2410C] dark:text-amber-300 block">كود ترحيبي فوري: [ SHAMS5 ]</span>
            <span>خصم 5% سارٍ على أول طلبية لك، ونقاط مكافآت تُضاف تلقائياً مع كل عملية شراء ناجحة!</span>
          </div>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-xs font-bold">
            {errorMessage}
          </div>
        )}

        {/* Form Fields */}
        <form onSubmit={handleRegister} className="space-y-3 text-xs">
          <div>
            <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
              الاسم الكريم بالكامل *
            </label>
            <div className="relative">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: سارة محمود"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C]"
                required
              />
              <User className="w-4 h-4 text-[#EA580C]/80 dark:text-amber-400 absolute left-3 top-3 pointer-events-none" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                رقم الهاتف الأساسي * (إجباري للشحن)
              </label>
              <div className="relative">
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold font-mono outline-none focus:border-[#EA580C]"
                  required
                />
                <Phone className="w-4 h-4 text-[#EA580C]/80 dark:text-amber-400 absolute left-3 top-3 pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                رقم هاتف بديل (اختياري)
              </label>
              <input
                type="tel"
                value={alternatePhone}
                onChange={(e) => setAlternatePhone(e.target.value)}
                placeholder="011XXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold font-mono outline-none focus:border-[#EA580C]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
              المحافظة * (لحساب تكلفة الشحن)
            </label>
            <select
              value={governorate}
              onChange={(e) => setGovernorate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C]"
            >
              {governorates.map((gov) => (
                <option key={gov} value={gov} className="bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA]">
                  {gov}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
              عنوان التوصيل بالتفصيل * (الشارع، العمارة، الشقة)
            </label>
            <textarea
              value={detailedAddress}
              onChange={(e) => setDetailedAddress(e.target.value)}
              placeholder="مثال: المعادي الجديدة، شارع النصر، عمارة 14، الدور الثالث شقة 6"
              rows={2}
              className="w-full px-3.5 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C] resize-none"
              required
            />
          </div>

          <div>
            <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
              عنوان بديل اختياري (مكتب، منزل العائلة)
            </label>
            <input
              type="text"
              value={alternateAddress}
              onChange={(e) => setAlternateAddress(e.target.value)}
              placeholder="اختياري لتسليم الشحنة في حال عدم تواجدك"
              className="w-full px-3.5 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                النوع (اختياري)
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'female' as const, label: 'أنثى' },
                  { id: 'male' as const, label: 'ذكر' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGender((prev) => (prev === opt.id ? '' : opt.id))}
                    className={`py-2 rounded-xl border text-xs font-black cursor-pointer transition ${
                      gender === opt.id
                        ? 'bg-[#EA580C] text-white border-[#C2410C]'
                        : 'bg-[#E9E2D4] dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[#0C1427] dark:text-[#F7F3EA] font-bold mb-1">
                الفئة العمرية (اختياري)
              </label>
              <select
                value={ageGroup}
                onChange={(e) => setAgeGroup(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-bold outline-none focus:border-[#EA580C]"
              >
                <option value="">غير محدد</option>
                <option value="18-24">18 – 24 سنة</option>
                <option value="25-34">25 – 34 سنة</option>
                <option value="35-44">35 – 44 سنة</option>
                <option value="45-54">45 – 54 سنة</option>
                <option value="55+">55 سنة فأكثر</option>
              </select>
            </div>
          </div>

          {/* Optional Tri-Track Referral Code */}
          <div className="p-3 rounded-2xl bg-[#FFFDF8] dark:bg-[#132040]/80 border border-[#EA580C]/35 space-y-1.5">
            <label className="flex items-center justify-between text-[#0C1427] dark:text-[#F7F3EA] font-black">
              <span className="inline-flex items-center gap-1.5">
                <Gift className="w-3.5 h-3.5 text-[#EA580C]" />
                <span>كود دعوة (اختياري — فنان / مورّد / مدرب)</span>
              </span>
              <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                +{referralPreview.welcomePoints} نقطة ترحيبية
              </span>
            </label>
            <input
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="مثال: ART-XXXXXX أو SUP-XXXXXX أو TRN-XXXXXX"
              className="w-full px-3 py-2 rounded-xl bg-[#FAF7F0] dark:bg-[#0A1124] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] font-mono font-bold text-xs outline-none focus:border-[#EA580C]"
              dir="ltr"
            />
            <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1] leading-snug">
              {referralPreview.messageAr}
            </p>
          </div>

          <div className="pt-2 space-y-2">
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#C2410C] via-[#EA580C] to-[#D97706] hover:from-[#9A3412] hover:to-[#EA580C] text-white font-black text-xs shadow-lg transition cursor-pointer flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>تسجيل الحساب وتفعيل الخصم 5% فوراً ✨</span>
            </button>

            <button
              type="button"
              onClick={onContinueAsGuest}
              className="w-full py-2.5 rounded-2xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#CBD5E1] font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span>المتابعة كزائر بدون تسجيل (Guest)</span>
              <span className="text-[10px] text-[#475569] dark:text-[#94A3B8]">(مع التنازل عن كود الخصم ونقاط الولاء)</span>
            </button>
          </div>
        </form>

        <div className="pt-2 border-t border-[#D4CCBC] dark:border-[#22355E] text-center">
          <p className="text-[11px] font-bold text-[#334155] dark:text-[#CBD5E1] flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>بياناتك محفوظة بأعلى معايير الأمان وتستخدم لغرض شحن طلبيتك فقط.</span>
          </p>
        </div>
      </div>
    </div>
  );
};
