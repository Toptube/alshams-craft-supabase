import React, { useState, useEffect } from 'react';
import { UserProfile, Gender, ThemeMode, getDefaultFamilyNickname } from '../../types';
import { COUNTRIES_CONFIG, getGenderArtistTitle } from '../../utils/macrameMath';
import { tenantStorage } from '../../db/dexieDB';
import { compressImageFile } from '../../utils/imageCompressor';
import { maybeUploadDataUrlToStorage } from '../../services/mediaStorageService';
import { updateWorkshopProfileInSupabase } from '../../db/supabaseService';
import { updateSupplierProfileInBackend } from '../../db/supplierService';
import {
  fetchMemberPersonalProfile,
  saveMemberPersonalProfile,
} from '../../db/memberProfileService';
import { ArtisanSkillAssessment } from '../auth/ArtisanSkillAssessment';
import type { ArtisanSkillLevel } from '../../types/artisanGrowth';
import {
  SUPPLIER_SUPPLY_SECTIONS,
  SupplierBusinessType,
  SupplierPricingMode,
} from '../../types/supplier';
import { MAIN_SECTIONS, SUB_CRAFTS_REGISTRY, MainSectionId } from '../../registry/craftsRegistry';
import { NumberInput } from '../ui/NumberInput';
import { ShamsSwitch } from '../ui/ShamsSwitch';
import {
  SUPPORTED_LANGUAGES,
  LanguageCode,
  getStoredLanguage,
  setStoredLanguage,
  getStoredQuickLanguages,
  setStoredQuickLanguages,
} from '../../lib/i18n';
import {
  SUPPORTED_CURRENCIES,
  getStoredCustomerDisplayCurrency,
  saveStoredCustomerDisplayCurrency,
} from '../../lib/currency';
import { setStoredPublicLocale, isValidPublicLocale } from '../../lib/publicLocale';
import { useExperienceMode } from '../../types/experienceMode';
import {
  X,
  Building2,
  User,
  Upload,
  Globe,
  Share2,
  Check,
  AlertCircle,
  Facebook,
  Instagram,
  Youtube,
  ShoppingBag,
  ExternalLink,
  ShieldAlert,
  KeyRound,
  Trash2,
  AlertTriangle,
  Download,
  Database,
  Heart,
  Sparkles,
  Volume2,
  VolumeX,
  Bell,
  Clock,
  ShieldOff,
  CheckCircle2,
  Send,
  Lock,
  Eye,
  EyeOff,
  Copy,
  ShieldCheck,
  Zap,
  MapPin,
  Mail,
  Layers,
  Sun,
  Moon,
  Plus,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ArrowRight,
  Settings,
  CloudUpload,
  Truck,
  ZoomIn,
  ZoomOut,
  Wifi,
} from 'lucide-react';
import { PermissionsOnboardingModal } from '../permissions/PermissionsOnboardingModal';
import { createClient } from '@supabase/supabase-js';
import { supabase, supabaseConfig } from '../../lib/supabase';
import { getArabicSupabaseError } from '../../db/supabaseService';
import {
  isSoundEnabled,
  toggleSound,
  playSuccessSound,
  playErrorSound,
  playButtonClickSound,
  playTapSound,
} from '../../lib/sounds';
import { generateCleanStoreSlug, getWorkshopStoreUrl } from '../../utils/slugify';
import { QRCodeCanvas } from 'qrcode.react';
import { AlShamsBrandLogo, AlShamsBrandIcon } from '../brand/BrandAssets';
import { archiveReplacedImage } from '../../services/imageRollbackService';
import { ImageRollbackBar } from '../common/ImageRollbackBar';
import { isAndroidNativeApp, openKeepAliveGuideModal } from '../../lib/shamsNativeBridge';
import { hasConsent as hasTelemetryConsent, setConsent as setTelemetryConsent } from '../../services/telemetry';
import { useDataSaverMode } from '../../lib/dataSaverPrefs';

const SUPPLIER_BUSINESS_TYPE_OPTIONS: { id: SupplierBusinessType; label: string }[] = [
  { id: 'online', label: 'متجر أونلاين' },
  { id: 'shop', label: 'محل / معرض' },
  { id: 'factory', label: 'مصنع / مستورد' },
];

const SUPPLIER_PRICING_MODE_OPTIONS: { id: SupplierPricingMode; label: string }[] = [
  { id: 'retail', label: 'قطاعي' },
  { id: 'wholesale', label: 'جملة' },
  { id: 'both', label: 'جملة وقطاعي' },
];

export type SettingsHubTab =
  | 'overview'
  | 'profile'
  | 'permissions'
  | 'language'
  | 'reminders'
  | 'export_data'
  | 'error_reports'
  | 'factory_reset';

interface ProfileSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
  onFactoryResetDone?: () => void;
  isPerformanceMode?: boolean;
  onTogglePerformanceMode?: (enabled?: boolean) => void;
  themeMode?: ThemeMode;
  onSelectThemeMode?: (mode: ThemeMode) => void;
  initialTab?: SettingsHubTab;
  onOpenSyncCenter?: () => void;
  onOpenPersonalProfile?: () => void;
}

export const ProfileSettingsModal: React.FC<ProfileSettingsModalProps> = ({
  isOpen,
  onClose,
  profile,
  onProfileUpdated,
  onFactoryResetDone,
  isPerformanceMode,
  onTogglePerformanceMode,
  themeMode = 'light',
  onSelectThemeMode,
  initialTab = 'overview',
  onOpenSyncCenter,
  onOpenPersonalProfile,
}) => {
  const [localPerfMode, setLocalPerfMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('alshams_performance_mode') === 'true';
    } catch {
      return false;
    }
  });

  const activePerfMode = isPerformanceMode !== undefined ? isPerformanceMode : localPerfMode;

  const handlePerfToggle = () => {
    playTapSound();
    if (onTogglePerformanceMode) {
      onTogglePerformanceMode();
    } else {
      setLocalPerfMode((prev) => {
        const next = !prev;
        try {
          localStorage.setItem('alshams_performance_mode', String(next));
        } catch {}
        window.dispatchEvent(new CustomEvent('alshams_toggle_performance_mode', { detail: { enabled: next } }));
        return next;
      });
    }
  };
  const isSupplier = (profile as any)?.accountRole === 'supplier';
  const {
    mode: experienceMode,
    setMode: setExperienceMode,
    allowSwitch: allowExperienceModeSwitch,
  } = useExperienceMode(isSupplier ? 'supplier' : 'artisan', profile);
  const [activeTab, setActiveTab] = useState<SettingsHubTab>(initialTab);
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);
  const [errorReportsEnabled, setErrorReportsEnabled] = useState<boolean>(() => hasTelemetryConsent());
  const {
    dataSaverEnabled,
    network: dataSaverNetwork,
    setDataSaver,
  } = useDataSaverMode();

  const handleToggleErrorReports = () => {
    const next = !errorReportsEnabled;
    setTelemetryConsent(next);
    setErrorReportsEnabled(hasTelemetryConsent());
    playTapSound();
  };

  // Language & display currency settings state
  const [selectedAppLang, setSelectedAppLang] = useState<LanguageCode>(getStoredLanguage());
  const [quickSwitchLangs, setQuickSwitchLangs] = useState<LanguageCode[]>(getStoredQuickLanguages());
  const [preferredCurrency, setPreferredCurrency] = useState<string>(getStoredCustomerDisplayCurrency());

  useEffect(() => {
    if (isOpen) {
      setSelectedAppLang(getStoredLanguage());
      setQuickSwitchLangs(getStoredQuickLanguages());
      setPreferredCurrency(getStoredCustomerDisplayCurrency());
      setErrorReportsEnabled(hasTelemetryConsent());
    }
  }, [isOpen]);

  // Profile fields
  const [brandName, setBrandName] = useState(profile.brandName || '');
  const [artistName, setArtistName] = useState(profile.artistName || '');
  const [familyNickname, setFamilyNickname] = useState(
    profile.familyNickname || getDefaultFamilyNickname(profile.artistName, profile.gender)
  );
  const [gender, setGender] = useState<Gender>(profile.gender || 'female');
  const [skillLevel, setSkillLevel] = useState<ArtisanSkillLevel>(
    profile.skillLevel || 'intermediate'
  );
  const [assessmentScore, setAssessmentScore] = useState<number | undefined>(
    profile.assessmentScore
  );
  const [countryName, setCountryName] = useState(profile.country || 'جمهورية مصر العربية');
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber || '');
  const [address, setAddress] = useState(
    profile.governorate || profile.address || (profile as any).settings?.address || ''
  );
  const [selectedCrafts, setSelectedCrafts] = useState<string[]>(
    Array.isArray(profile.selectedCrafts) && profile.selectedCrafts.length > 0
      ? profile.selectedCrafts
      : ['macrame']
  );
  const [craftsFilterSection, setCraftsFilterSection] = useState<MainSectionId | 'all'>('all');

  // Supplier-only state
  const [businessTypes, setBusinessTypes] = useState<SupplierBusinessType[]>(
    Array.isArray(profile.businessTypes) && profile.businessTypes.length > 0
      ? profile.businessTypes
      : ['online']
  );
  const [pricingModes, setPricingModes] = useState<SupplierPricingMode[]>(
    Array.isArray(profile.pricingModes) && profile.pricingModes.length > 0
      ? profile.pricingModes
      : ['retail']
  );
  const [supplySections, setSupplySections] = useState<MainSectionId[]>(
    Array.isArray(profile.supplySections) && profile.supplySections.length > 0
      ? (profile.supplySections as MainSectionId[])
      : ['ropes_textiles']
  );
  const [suppliedMaterials, setSuppliedMaterials] = useState<string[]>(
    Array.isArray(profile.suppliedMaterials) ? profile.suppliedMaterials : []
  );
  const [expandedSupSection, setExpandedSupSection] = useState<MainSectionId | ''>('ropes_textiles');
  const [customMaterialDrafts, setCustomMaterialDrafts] = useState<Record<string, string>>({});

  const [logoUrl, setLogoUrl] = useState(profile.logoUrl || '');
  const [defaultWholesaleDiscountPercent, setDefaultWholesaleDiscountPercent] = useState<number>(
    profile.defaultWholesaleDiscountPercent ?? 25
  );
  const [enableDailySalesReminder, setEnableDailySalesReminder] = useState<boolean>(
    profile.enableDailySalesReminder ?? false
  );
  const [dailySalesReminderMode, setDailySalesReminderMode] = useState<'closing_offset' | 'fixed_time'>(
    profile.dailySalesReminderMode || 'closing_offset'
  );
  const [dailySalesReminderTime, setDailySalesReminderTime] = useState<string>(
    profile.dailySalesReminderTime || '20:00'
  );
  const [workshopClosingHour, setWorkshopClosingHour] = useState<string>(
    profile.workshopClosingHour || '21:00'
  );
  const [storeSlug, setStoreSlug] = useState<string>(profile.storeSlug || profile.store_slug || '');
  const [copiedStoreLink, setCopiedStoreLink] = useState<boolean>(false);
  const [testReminderSent, setTestReminderSent] = useState<boolean>(false);

  // Data Export state
  const [exportingTarget, setExportingTarget] = useState<'local' | 'cloud' | null>(null);
  const [exportSuccessTarget, setExportSuccessTarget] = useState<'local' | 'cloud' | null>(null);
  const [exportError, setExportError] = useState('');
  const [showCelebrationModal, setShowCelebrationModal] = useState<boolean>(false);

  // Socials
  const [activeSocials, setActiveSocials] = useState({
    facebook: Boolean(profile.socials?.facebook || profile.storeConfig?.facebookUrl),
    instagram: Boolean(profile.socials?.instagram || profile.storeConfig?.instagramUrl),
    tiktok: Boolean(profile.socials?.tiktok),
    youtube: Boolean(profile.socials?.youtube),
    store: Boolean(profile.socials?.store),
    website: Boolean(profile.socials?.website),
  });

  const [socialUrls, setSocialUrls] = useState({
    facebook: profile.socials?.facebook || profile.storeConfig?.facebookUrl || '',
    instagram: profile.socials?.instagram || profile.storeConfig?.instagramUrl || '',
    tiktok: profile.socials?.tiktok || '',
    youtube: profile.socials?.youtube || '',
    store: profile.socials?.store || '',
    website: profile.socials?.website || '',
  });

  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [successNotice, setSuccessNotice] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setValidationError('');
    setSuccessNotice(false);
    setBrandName(profile.brandName || '');
    setArtistName(profile.artistName || '');
    setFamilyNickname(
      profile.familyNickname || getDefaultFamilyNickname(profile.artistName, profile.gender)
    );
    setGender(profile.gender || 'female');
    setSkillLevel(profile.skillLevel || 'intermediate');
    setAssessmentScore(profile.assessmentScore);
    if (!isSupplier) {
      const lookupKey = profile.workshopId || profile.id || profile.email || '';
      if (lookupKey) {
        fetchMemberPersonalProfile(lookupKey, 'owner')
          .then((res) => {
            if (res.success && res.profile) {
              if (res.profile.skillLevel) setSkillLevel(res.profile.skillLevel);
              if (typeof res.profile.assessmentScore === 'number') {
                setAssessmentScore(res.profile.assessmentScore);
              }
              if (res.profile.gender === 'male' || res.profile.gender === 'female') {
                setGender(res.profile.gender);
              }
            }
          })
          .catch(() => {});
      }
    }
    const matchedCountry = COUNTRIES_CONFIG.find(
      (c) => c.name === profile.country || c.code === profile.country || c.name.includes(profile.country || '')
    );
    setCountryName(matchedCountry?.name || profile.country || 'جمهورية مصر العربية');
    setPhoneNumber(profile.phoneNumber || '');
    setAddress(profile.governorate || profile.address || (profile as any).settings?.address || '');
    setSelectedCrafts(
      Array.isArray(profile.selectedCrafts) && profile.selectedCrafts.length > 0
        ? profile.selectedCrafts
        : ['macrame']
    );
    setBusinessTypes(
      Array.isArray(profile.businessTypes) && profile.businessTypes.length > 0
        ? profile.businessTypes
        : ['online']
    );
    setPricingModes(
      Array.isArray(profile.pricingModes) && profile.pricingModes.length > 0
        ? profile.pricingModes
        : ['retail']
    );
    const secs: MainSectionId[] =
      Array.isArray(profile.supplySections) && profile.supplySections.length > 0
        ? (profile.supplySections as MainSectionId[])
        : ['ropes_textiles'];
    setSupplySections(secs);
    setSuppliedMaterials(
      Array.isArray(profile.suppliedMaterials) ? profile.suppliedMaterials : []
    );
    setExpandedSupSection(secs[0] || 'ropes_textiles');
    const resolvedLogo =
      profile.logoUrl || (profile as any).logo_url || profile.logoBase64 || '';
    setLogoUrl(resolvedLogo === '/alshams_falcon_emblem.png' ? '' : resolvedLogo);
    setStoreSlug(profile.storeSlug || profile.store_slug || '');
    setDefaultWholesaleDiscountPercent(profile.defaultWholesaleDiscountPercent ?? 25);
    setEnableDailySalesReminder(profile.enableDailySalesReminder ?? false);
    setDailySalesReminderMode(profile.dailySalesReminderMode || 'closing_offset');
    setDailySalesReminderTime(profile.dailySalesReminderTime || '20:00');
    setWorkshopClosingHour(profile.workshopClosingHour || '21:00');
    setActiveSocials({
      facebook: Boolean(profile.socials?.facebook || profile.storeConfig?.facebookUrl),
      instagram: Boolean(profile.socials?.instagram || profile.storeConfig?.instagramUrl),
      tiktok: Boolean(profile.socials?.tiktok),
      youtube: Boolean(profile.socials?.youtube),
      store: Boolean(profile.socials?.store),
      website: Boolean(profile.socials?.website),
    });
    setSocialUrls({
      facebook: profile.socials?.facebook || profile.storeConfig?.facebookUrl || '',
      instagram: profile.socials?.instagram || profile.storeConfig?.instagramUrl || '',
      tiktok: profile.socials?.tiktok || '',
      youtube: profile.socials?.youtube || '',
      store: profile.socials?.store || '',
      website: profile.socials?.website || '',
    });
    if ((profile as any)?.accountRole === 'supplier' && (activeTab === 'reminders' || activeTab === 'factory_reset')) {
      setActiveTab('profile');
    }
  }, [isOpen, profile]);

  // Sound preference state
  const [soundActive, setSoundActive] = useState<boolean>(() => isSoundEnabled());

  const handleToggleSound = () => {
    const next = toggleSound();
    setSoundActive(next);
  };

  // Global text scale (zoom 50%–200%, step 10%)
  const [textScalePct, setTextScalePct] = useState<number>(() => {
    if (typeof window === 'undefined') return 100;
    try {
      const raw = localStorage.getItem('alshams_text_scale');
      if (raw !== null) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed)) {
          return Math.min(200, Math.max(50, Math.round(parsed / 10) * 10));
        }
      }
    } catch {}
    return 100;
  });

  const applyTextScale = (nextPct: number) => {
    const clamped = Math.min(200, Math.max(50, Math.round(nextPct / 10) * 10));
    setTextScalePct(clamped);
    try {
      localStorage.setItem('alshams_text_scale', String(clamped));
    } catch {}
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--alshams-text-scale', String(clamped / 100));
    }
    playTapSound();
  };

  // Factory reset state
  const [resetPassword, setResetPassword] = useState('');
  const [resetReason, setResetReason] = useState('بدء دورة مالية جديدة وتصفير المخزون');
  const [resetError, setResetError] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  // Auth user & password change state (Requirement 4)
  const [authUser, setAuthUser] = useState<any>(null);
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passChangeLoading, setPassChangeLoading] = useState(false);
  const [passChangeError, setPassChangeError] = useState('');
  const [passChangeSuccess, setPassChangeSuccess] = useState('');
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    if (isOpen) {
      supabase.auth.getUser().then(({ data: { user } }) => {
        setAuthUser(user);
      }).catch(() => {});
    }
  }, [isOpen]);

  const providers: string[] = authUser?.app_metadata?.providers || (authUser?.app_metadata?.provider ? [authUser.app_metadata.provider] : ['email']);
  const hasEmailProvider = providers.includes('email');
  const isGoogleUser = providers.includes('google');
  const isFacebookUser = providers.includes('facebook');
  const isOwner = profile.role === 'owner' || profile.role === 'admin' || !profile.role;

  const handleCopyOrigin = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.origin);
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 2000);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassChangeError('');
    setPassChangeSuccess('');

    if (!currentPass) {
      setPassChangeError('يرجى إدخال كلمة المرور الحالية.');
      return;
    }
    if (!newPass || newPass.length < 8) {
      setPassChangeError('كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف أو أرقام.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassChangeError('كلمتا المرور غير متطابقتين.');
      return;
    }
    if (newPass === currentPass) {
      setPassChangeError('كلمة المرور الجديدة مطابقة للقديمة، يرجى اختيار كلمة مرور مختلفة.');
      return;
    }

    const userEmail = authUser?.email || profile.email;
    if (!userEmail) {
      setPassChangeError('تعذر تحديد البريد الإلكتروني للحساب.');
      return;
    }

    setPassChangeLoading(true);

    try {
      // 1) Verify current password with temporary client (isolated storage to prevent GoTrue collision warning)
      const tempClient = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: 'alshams_temp_pwd_verifier_' + Date.now(),
          storage: {
            getItem: () => null,
            setItem: () => {},
            removeItem: () => {},
          },
        },
      });

      const { error: signInErr } = await tempClient.auth.signInWithPassword({
        email: userEmail,
        password: currentPass,
      });

      if (signInErr) {
        console.warn('[ProfileSettingsModal] current password check failed:', signInErr);
        setPassChangeError('كلمة المرور الحالية غير صحيحة.');
        setPassChangeLoading(false);
        return;
      }

      // 2) If verified, update password on main client
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPass,
      });

      if (updateErr) {
        console.error('[ProfileSettingsModal] updateUser error:', updateErr);
        const lowerMsg = (updateErr.message || '').toLowerCase();
        if (lowerMsg.includes('same_password') || lowerMsg.includes('different from the old password')) {
          setPassChangeError('كلمة المرور الجديدة مطابقة للقديمة، يرجى اختيار كلمة مرور مختلفة.');
        } else if (lowerMsg.includes('weak') || lowerMsg.includes('least 8')) {
          setPassChangeError('كلمة المرور الجديدة ضعيفة، يرجى اختيار كلمة مرور أقوى تحتوي على حروف وأرقام.');
        } else {
          const errRes = getArabicSupabaseError(updateErr);
          setPassChangeError(errRes.arabicMessage);
        }
        return;
      }

      setPassChangeSuccess('تم تغيير كلمة المرور بنجاح.');
      setCurrentPass('');
      setNewPass('');
      setConfirmPass('');
      playSuccessSound();
    } catch (err: any) {
      console.error('[ProfileSettingsModal] password change exception:', err);
      const errRes = getArabicSupabaseError(err);
      setPassChangeError(errRes.arabicMessage);
    } finally {
      setPassChangeLoading(false);
    }
  };

  const currentCountryConfig =
    COUNTRIES_CONFIG.find((c) => c.name === countryName) || COUNTRIES_CONFIG[0];

  const handleCountryChange = (newCountryName: string) => {
    setCountryName(newCountryName);
    const cfg = COUNTRIES_CONFIG.find((c) => c.name === newCountryName);
    if (cfg && (!phoneNumber || phoneNumber.startsWith('+'))) {
      setPhoneNumber(cfg.callingCode);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 512,
        maxHeight: 512,
        targetMaxKb: 75,
        initialQuality: 0.8,
        preserveTransparency: true,
      });
      const hosted =
        (await maybeUploadDataUrlToStorage(
          compressed,
          'logos',
          String(profile.workshopId || profile.id || 'logo')
        )) || compressed;
      const rollbackSlot = `profile_logo_${profile.workshopId || profile.id || 'default'}`;
      archiveReplacedImage(rollbackSlot, 'شعار البراند وصورتي الشخصية', logoUrl, hosted);
      setLogoUrl(hosted);
    } catch {
      setValidationError('تعذر ضغط صورة الشعار — جرّب صورة أخرى أصغر أو بصيغة JPG/PNG.');
    } finally {
      e.target.value = '';
    }
  };

  const toggleSupplierBusinessType = (t: SupplierBusinessType) => {
    setBusinessTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((x) => x !== t) : prev) : [...prev, t]
    );
  };

  const toggleSupplierPricingMode = (m: SupplierPricingMode) => {
    setPricingModes((prev) =>
      prev.includes(m) ? (prev.length > 1 ? prev.filter((x) => x !== m) : prev) : [...prev, m]
    );
  };

  const toggleSupplierSection = (secId: MainSectionId) => {
    setSupplySections((prev) => {
      if (prev.includes(secId)) {
        if (prev.length <= 1) {
          setValidationError('يجب الإبقاء على قسم توريد واحد على الأقل.');
          return prev;
        }
        return prev.filter((s) => s !== secId);
      }
      return [...prev, secId];
    });
    setExpandedSupSection(secId);
  };

  const toggleSupplierMaterial = (secId: MainSectionId, mat: string) => {
    setSupplySections((prev) => (prev.includes(secId) ? prev : [...prev, secId]));
    setSuppliedMaterials((prev) =>
      prev.includes(mat) ? prev.filter((m) => m !== mat) : [...prev, mat]
    );
  };

  const handleAddCustomSupplierMaterial = (secId: MainSectionId) => {
    const val = (customMaterialDrafts[secId] || '').trim();
    if (!val) return;
    setSupplySections((prev) => (prev.includes(secId) ? prev : [...prev, secId]));
    setSuppliedMaterials((prev) => (prev.includes(val) ? prev : [...prev, val]));
    setCustomMaterialDrafts((prev) => ({ ...prev, [secId]: '' }));
  };

  const handleSaveProfile = async () => {
    setValidationError('');
    if (!brandName.trim()) {
      setValidationError(isSupplier ? 'اسم متجر المورد مطلوب' : 'اسم البراند مطلوب');
      return;
    }
    if (!artistName.trim()) {
      setValidationError(isSupplier ? 'اسم المالك / المسؤول مطلوب' : 'اسم الفنان / الفنانة مطلوب');
      return;
    }

    const digitsOnly = phoneNumber.replace(/\D/g, '');
    if (digitsOnly.length < currentCountryConfig.phoneLength - 2) {
      setValidationError(
        `يرجى كتابة رقم هاتف صالح لدولة ${currentCountryConfig.name} (${currentCountryConfig.phoneLength} أرقام)`
      );
      return;
    }

    setSaving(true);
    try {
      if (isSupplier) {
        const res = await updateSupplierProfileInBackend({
          brandName: brandName.trim(),
          ownerName: artistName.trim(),
          gender,
          phone: phoneNumber.trim(),
          country: currentCountryConfig.name,
          currency: currentCountryConfig.currency,
          currencySymbol: currentCountryConfig.currencySymbol,
          governorate: address.trim(),
          storeSlug: storeSlug.trim() || undefined,
          logoUrl: logoUrl || '/alshams_falcon_emblem.png',
          businessTypes,
          pricingModes,
          supplySections,
          suppliedMaterials,
          socials: {
            facebook: activeSocials.facebook ? socialUrls.facebook.trim() : '',
            instagram: activeSocials.instagram ? socialUrls.instagram.trim() : '',
          },
        });

        if (!res.success || !res.userProfile) {
          playErrorSound();
          setValidationError(res.error || 'تعذر حفظ بيانات المورد');
          return;
        }

        const syncedPhoto = logoUrl || res.userProfile.logoUrl || '';
        saveMemberPersonalProfile({
          personalAvatar: logoUrl || null,
          phone: phoneNumber.trim(),
          governorate: address.trim(),
          gender,
        }).catch(() => {});
        window.dispatchEvent(
          new CustomEvent('alshams_profile_synced', {
            detail: {
              logoUrl: syncedPhoto,
              brandName: res.userProfile.brandName,
              phoneNumber: res.userProfile.phoneNumber,
              governorate: res.userProfile.governorate,
              gender,
            },
          })
        );
        playSuccessSound();
        onProfileUpdated(res.userProfile);
        setSuccessNotice(true);
        setTimeout(() => {
          setSuccessNotice(false);
          onClose();
        }, 900);
        return;
      }

      const workshopId = profile.id || profile.workshopId || profile.tenantId || '';

      const settingsPayload = {
        defaultWholesaleDiscountPercent: Number(defaultWholesaleDiscountPercent) || 25,
        enableDailySalesReminder,
        dailySalesReminderMode,
        dailySalesReminderTime,
        workshopClosingHour,
        address: address.trim(),
        skillLevel,
        experienceMode,
        ...(typeof assessmentScore === 'number' ? { assessmentScore } : {}),
        socials: {
          facebook: activeSocials.facebook ? socialUrls.facebook.trim() : undefined,
          instagram: activeSocials.instagram ? socialUrls.instagram.trim() : undefined,
          tiktok: activeSocials.tiktok ? socialUrls.tiktok.trim() : undefined,
          youtube: activeSocials.youtube ? socialUrls.youtube.trim() : undefined,
          store: activeSocials.store ? socialUrls.store.trim() : undefined,
          website: activeSocials.website ? socialUrls.website.trim() : undefined,
        },
      };

      const safeSelectedCrafts = selectedCrafts.length > 0 ? selectedCrafts : ['macrame'];
      const resolvedFamilyName =
        familyNickname.trim() || getDefaultFamilyNickname(artistName.trim(), gender);

      // Only update allowed fields on workshops table
      const { updated, error } = await updateWorkshopProfileInSupabase(workshopId, {
        brandName: brandName.trim(),
        artistName: artistName.trim(),
        gender,
        familyName: resolvedFamilyName,
        country: currentCountryConfig.name,
        currency: currentCountryConfig.currency,
        phone: phoneNumber.trim(),
        selectedCrafts: safeSelectedCrafts,
        settings: settingsPayload,
        logoData: logoUrl || '',
        welcomeShown: profile.welcomeShown,
        storeSlug: storeSlug.trim() || undefined,
        store_slug: storeSlug.trim() || undefined,
      });

      if (error) {
        playErrorSound();
        setValidationError(error.arabicMessage);
        return;
      }

      if (updated) {
        updated.gender = gender;
        updated.familyNickname = resolvedFamilyName;
        updated.skillLevel = skillLevel;
        updated.assessmentScore = assessmentScore;
        updated.enableDailySalesReminder = enableDailySalesReminder;
        updated.dailySalesReminderMode = dailySalesReminderMode;
        updated.dailySalesReminderTime = dailySalesReminderTime;
        updated.workshopClosingHour = workshopClosingHour;
        updated.address = address.trim();
        updated.selectedCrafts = safeSelectedCrafts;
        updated.storeSlug = storeSlug.trim() || undefined;
        updated.store_slug = storeSlug.trim() || undefined;
        await tenantStorage.saveProfile(updated);
        await tenantStorage.generateProactiveNotifications(updated.id || workshopId, updated);
        // Unify Brand Logo, Gender & Skill Level <-> Personal Profile immediately
        await saveMemberPersonalProfile({
          personalAvatar: logoUrl || null,
          phone: phoneNumber.trim(),
          governorate: address.trim(),
          familyNickname: resolvedFamilyName,
          gender,
          skillLevel,
          assessmentScore,
        }).catch(() => {});
        window.dispatchEvent(
          new CustomEvent('alshams_profile_synced', {
            detail: {
              logoUrl: logoUrl || '',
              brandName: updated.brandName,
              phoneNumber: updated.phoneNumber,
              governorate: address.trim(),
              gender,
              familyNickname: resolvedFamilyName,
              skillLevel,
              assessmentScore,
            },
          })
        );
        playSuccessSound();
        onProfileUpdated(updated);
        setSuccessNotice(true);
        setTimeout(() => {
          setSuccessNotice(false);
          onClose();
        }, 900);
      } else {
        playErrorSound();
        setValidationError('تعذر حفظ البيانات في قاعدة البيانات. يرجى المحاولة مرة أخرى.');
      }
    } catch (err: any) {
      playErrorSound();
      setValidationError(err?.message || 'حدث خطأ أثناء حفظ الملف');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTestReminder = async () => {
    try {
      const tid = profile.tenantId || profile.workshopId || profile.id || 'default';
      const now = Date.now();
      const tempProfile: UserProfile = {
        ...profile,
        enableDailySalesReminder: true,
        dailySalesReminderMode,
        dailySalesReminderTime,
        workshopClosingHour,
      };
      await tenantStorage.saveProfile(tempProfile);

      const title =
        dailySalesReminderMode === 'closing_offset'
          ? `📊 [تجريبي] تذكير قبل إغلاق الورشة (${workshopClosingHour})`
          : `📊 [تجريبي] تذكير مجدول (${dailySalesReminderTime})`;

      const message =
        dailySalesReminderMode === 'closing_offset'
          ? `إشعار تجريبي: متبقي ساعة على موعد إغلاق الورشة المعتاد (${workshopClosingHour}). راجع مبيعات اليوم ومطابقة حركة الخزينة.`
          : `إشعار تجريبي: حان موعد التذكير اليومي المحدد في ${dailySalesReminderTime} لمراجعة وتدقيق مبيعات الورشة وفواتير العملاء.`;

      await tenantStorage.putNotification({
        id: `notif_daily_sales_test_${now}`,
        tenantId: tid,
        type: 'daily_sales_reminder',
        title,
        message,
        isRead: false,
        createdAt: now,
      });

      setTestReminderSent(true);
      playSuccessSound();
      setTimeout(() => setTestReminderSent(false), 4000);
    } catch (e) {
      console.error('Error sending test reminder:', e);
    }
  };

  const handleExportData = async (storageTarget: 'local' | 'cloud') => {
    playButtonClickSound();
    setExportError('');
    setExportingTarget(storageTarget);
    try {
      const tid = profile.tenantId || profile.workshopId || profile.id;
      const [
        treasuryTransactions,
        customers,
        suppliers,
        supplierInvoices,
        materials,
        inventoryTransactions,
        invoices,
        employees,
        payouts,
        products,
      ] = await Promise.all([
        tenantStorage.getSafeTransactions(tid).catch(() => []),
        tenantStorage.getCustomers(tid).catch(() => []),
        tenantStorage.getSuppliers(tid).catch(() => []),
        tenantStorage.getSupplierInvoices(tid).catch(() => []),
        tenantStorage.getRawMaterials(tid).catch(() => []),
        tenantStorage.getInventoryTransactions(tid).catch(() => []),
        tenantStorage.getOrders(tid).catch(() => []),
        tenantStorage.getEmployees(tid).catch(() => []),
        tenantStorage.getEmployeePayouts(tid).catch(() => []),
        tenantStorage.getProducts(tid).catch(() => []),
      ]);

      const backupData = {
        exportTarget: storageTarget,
        storageType: storageTarget === 'local' ? 'محلياً' : 'سحابياً',
        exportedAt: new Date().toISOString(),
        workshopId: tid,
        brandName: profile.brandName,
        profile,
        treasuryTransactions,
        customers,
        suppliers,
        supplierInvoices,
        rawMaterials: materials,
        inventoryTransactions,
        orders: invoices,
        employees,
        payouts,
        products,
      };

      const dataBlob = new Blob([JSON.stringify(backupData, null, 2)], {
        type: 'application/octet-stream',
      });
      const downloadUrl = URL.createObjectURL(dataBlob);
      const downloadAnchor = document.createElement('a');
      downloadAnchor.href = downloadUrl;
      const targetLabel = storageTarget === 'local' ? 'local' : 'cloud';
      downloadAnchor.download = `alshams_craft_backup_${targetLabel}_${(profile.brandName || 'workshop').replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.bak`;
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      URL.revokeObjectURL(downloadUrl);

      playSuccessSound();
      setExportSuccessTarget(storageTarget);
      setShowCelebrationModal(true);
      setTimeout(() => setExportSuccessTarget(null), 3500);
    } catch (err: any) {
      console.error('Backup export failed:', err);
      playErrorSound();
      setExportError(err.message || 'فشل تصدير البيانات، يرجى إعادة المحاولة.');
    } finally {
      setExportingTarget(null);
    }
  };

  const handleExecuteFactoryReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetLoading(true);

    try {
      if (!resetPassword) {
        throw new Error('يرجى كتابة كلمة مرور حسابك النشط لتأكيد الهوية.');
      }
      if (!resetReason.trim() || resetReason.trim().length < 5) {
        throw new Error('يرجى كتابة سبب معتمد وموثق للتصفير.');
      }

      await tenantStorage.wipeDatabaseWithAuth(
        profile.tenantId || profile.workshopId || profile.id,
        resetPassword,
        resetReason,
        profile.email
      );

      setResetSuccess(true);
      setTimeout(() => {
        if (onFactoryResetDone) onFactoryResetDone();
        onClose();
      }, 1500);
    } catch (err: any) {
      setResetError(err.message || 'فشلت عملية التصفير');
    } finally {
      setResetLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#060B18]/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#F2ECE1] dark:bg-[#060B18] w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl shadow-2xl border border-[#D4CCBC] dark:border-[#22355E] text-[#0C1427] dark:text-[#F7F3EA] p-5 sm:p-7 relative text-right">
        {/* Header — Unified Facebook-Style «الإعدادات والأذونات» Hub */}
        <div className="flex items-center justify-between pb-4 border-b border-[#D4CCBC] dark:border-[#22355E]">
          <button
            onClick={onClose}
            aria-label="إغلاق الإعدادات والأذونات"
            className="p-2 rounded-xl bg-[#F7F3EA] dark:bg-[#132040] text-[#0C1427] dark:text-[#F7F3EA] hover:bg-[#DFD7C6] dark:hover:bg-[#1A2B54] border border-[#D4CCBC] dark:border-[#22355E] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="flex items-center justify-end gap-1.5">
                <h2 className="text-base sm:text-lg font-black text-[#0C1427] dark:text-[#F7F3EA]">
                  الإعدادات والأذونات
                </h2>
                <Settings className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24]" />
              </div>
              <p className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1]">
                كل إعدادات صفحتك الشخصية والأذونات والجوهرة والخصوصية في مكان واحد
              </p>
            </div>
            <AlShamsBrandLogo maxWidth={120} maxHeight={46} />
          </div>
        </div>

        {/* Back to Unified Hub Bar when inside any sub-section */}
        {activeTab !== 'overview' && (
          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                playButtonClickSound();
                setActiveTab('overview');
              }}
              className="px-3 py-1.5 rounded-xl bg-[#0C1427] text-[#FBBF24] hover:bg-[#EA580C] hover:text-white text-xs font-black flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>كل الإعدادات والأذونات</span>
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => {
                  playButtonClickSound();
                  setActiveTab('profile');
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'profile'
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E]'
                }`}
              >
                الحساب
              </button>
              <button
                type="button"
                onClick={() => {
                  playButtonClickSound();
                  setActiveTab('permissions');
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'permissions'
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E]'
                }`}
              >
                الأذونات والجوهرة
              </button>
              <button
                type="button"
                onClick={() => {
                  playButtonClickSound();
                  setActiveTab('language');
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black transition cursor-pointer whitespace-nowrap ${
                  activeTab === 'language'
                    ? 'bg-[#EA580C] text-white'
                    : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#F7F3EA] border border-[#D4CCBC] dark:border-[#22355E]'
                }`}
              >
                اللغة والمظهر
              </button>
            </div>
          </div>
        )}

        {/* Alerts */}
        {validationError && (
          <div className="mt-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {successNotice && (
          <div className="mt-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-bold">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>تم حفظ التعديلات وتحديث هوية البراند بنجاح!</span>
          </div>
        )}

        {/* OVERVIEW: FACEBOOK-STYLE UNIFIED SETTINGS & PERMISSIONS HUB */}
        {activeTab === 'overview' && (
          <div className="mt-4 space-y-5" dir="rtl">
            {/* Group 1: إعدادات الصفحة الشخصية والحساب */}
            <div className="space-y-2">
              <h3 className="text-xs font-black text-[#475569] dark:text-[#94A3B8] px-1">
                إعدادات الصفحة الشخصية والحساب
              </h3>
              <div className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] divide-y divide-[#D4CCBC]/70 dark:divide-[#22355E] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    playButtonClickSound();
                    setActiveTab('profile');
                  }}
                  className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/30 flex items-center justify-center shrink-0">
                      <User className="w-5 h-5 text-[#EA580C]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        {isSupplier ? 'بيانات المورد وأقسام التوريد والأمان' : 'بيانات الحساب والبراند والورش وكلمة المرور'}
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                        الاسم، الشعار الموحد، روابط التواصل، الحِرف المختارة، وتغيير كلمة المرور
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                </button>

                {onOpenPersonalProfile && (
                  <button
                    type="button"
                    onClick={() => {
                      playButtonClickSound();
                      onClose();
                      onOpenPersonalProfile();
                    }}
                    className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                        <Eye className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                          إعدادات صفحتي الشخصية وأذونات الظهور
                        </div>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                          التحكم في بيانات صفحتك العامة ومن يرى تفاصيلك
                        </p>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playButtonClickSound();
                    setActiveTab('export_data');
                  }}
                  className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <Download className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        تصدير البيانات والنسخ الاحتياطي
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                        تنزيل نسخة كاملة من بيانات الورشة والمنتجات والعملاء
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                </button>
              </div>
            </div>

            {/* Group 2: إعدادات الأذونات والجوهرة */}
            <div className="space-y-2">
              <h3 className="text-xs font-black text-[#475569] dark:text-[#94A3B8] px-1">
                إعدادات الأذونات والنظام
              </h3>
              <div className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border-2 border-[#EA580C]/45 dark:border-[#FBBF24]/35 divide-y divide-[#D4CCBC]/70 dark:divide-[#22355E] overflow-hidden shadow-xs">
                <button
                  type="button"
                  onClick={() => {
                    playButtonClickSound();
                    setActiveTab('permissions');
                  }}
                  className="w-full px-4 py-4 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#EA580C] text-white flex items-center justify-center shrink-0 shadow-sm">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        أذونات الجهاز، التخزين الداخلي، والجوهرة العائمة
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-snug mt-0.5">
                        الإشعارات · الميكروفون · الكاميرا · الموقع · التخزين الداخلي · الظهور فوق التطبيقات · البطارية · الصوت والجوهرة
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#EA580C] dark:text-[#FBBF24] shrink-0" />
                </button>
              </div>
            </div>

            {/* Group 3: الإعدادات الخاصة والتفضيلات */}
            <div className="space-y-2">
              <h3 className="text-xs font-black text-[#475569] dark:text-[#94A3B8] px-1">
                الإعدادات الخاصة والمزامنة والمظهر
              </h3>
              <div className="rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] divide-y divide-[#D4CCBC]/70 dark:divide-[#22355E] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    playButtonClickSound();
                    setActiveTab('language');
                  }}
                  className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center shrink-0">
                      <Globe className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        اللغة والعملة وحجم الخط والمظهر
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                        الوضع الليلي/النهاري، وضع الأداء، العملة، ولغات التطبيق
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                </button>

                {!isSupplier && (
                  <button
                    type="button"
                    onClick={() => {
                      playButtonClickSound();
                      setActiveTab('reminders');
                    }}
                    className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                        <Bell className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                          التنبيهات اليومية وتذكيرات الورشة
                        </div>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                          مواعيد التسليم، صيانة المعدات، وتنبيهات المخزون
                        </p>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                  </button>
                )}

                <div className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-right">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <Wifi className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA] flex flex-wrap items-center gap-1.5">
                        <span>الوضع الاقتصادي للباقة (توفير الإنترنت)</span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          {dataSaverNetwork.labelAr}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] leading-snug mt-0.5">
                        يمنع تحميل صور الكتالوجات الثقيلة تلقائياً على بيانات الهاتف ويحمّلها كاملة على الواي فاي فقط
                      </p>
                    </div>
                  </div>
                  <ShamsSwitch
                    checked={dataSaverEnabled}
                    onChange={(next) => {
                      playTapSound();
                      setDataSaver(next);
                    }}
                    ariaLabel="تفعيل الوضع الاقتصادي للباقة"
                  />
                </div>

                {onOpenSyncCenter && (
                  <button
                    type="button"
                    onClick={() => {
                      playButtonClickSound();
                      onClose();
                      onOpenSyncCenter();
                    }}
                    className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0">
                        <CloudUpload className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                          المزامنة السحابية والخصوصية وتنبيهات السحابة
                        </div>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                          مزامنة الصور والبيانات، تنبيهات تيليجرام وواتساب، وإعدادات الخصوصية
                        </p>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playButtonClickSound();
                    setActiveTab('error_reports');
                  }}
                  className="w-full px-4 py-3.5 hover:bg-[#EAE2D3] dark:hover:bg-[#132040] flex items-center justify-between gap-3 text-right transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-500/15 border border-slate-500/30 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        تقارير الأعطال والخصوصية
                      </div>
                      <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                        التحكم في إرسال تقارير الأعطال التقنية (مغلقة افتراضياً)
                      </p>
                    </div>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#64748B] shrink-0" />
                </button>

                {!isSupplier && (
                  <button
                    type="button"
                    onClick={() => {
                      playButtonClickSound();
                      setActiveTab('factory_reset');
                    }}
                    className="w-full px-4 py-3.5 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 flex items-center justify-between gap-3 text-right transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-5 h-5 text-rose-700 dark:text-rose-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-rose-800 dark:text-rose-300">
                          تصفير قاعدة البيانات
                        </div>
                        <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] truncate">
                          إعادة ضبط بيانات الورشة المحلية
                        </p>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-rose-500 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB: EMBEDDED UNIFIED PERMISSIONS & JEWEL PANEL */}
        {activeTab === 'permissions' && (
          <div className="mt-4">
            <PermissionsOnboardingModal
              isOpen={true}
              onClose={() => setActiveTab('overview')}
              profile={profile}
              embedded={true}
            />
          </div>
        )}

        {/* TAB 1: ARTISAN PROFILE */}
        {activeTab === 'profile' && (
          <div className="mt-4 space-y-5">
            {/* Logo Upload Section - STRICT SYSTEM ASSETS ISOLATION */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="لوجو البراند"
                    className="w-16 h-16 rounded-2xl object-contain bg-stone-100 dark:bg-stone-800 p-1 border-2 border-amber-500 shadow-md"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center border-2 border-dashed border-amber-400 p-2">
                    <AlShamsBrandIcon size={44} />
                  </div>
                )}
                  <div>
                    <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
                      شعار البراند الموحد (نفس صورة صفحتك الشخصية)
                    </p>
                    <p className="text-[11px] text-stone-500">
                      تغييره هنا يحدّث صورتك الشخصية وشعار متجرك وفواتيرك معاً تلقائياً
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="px-4 py-2 rounded-xl bg-white dark:bg-stone-800 border border-amber-500/50 text-amber-700 dark:text-amber-300 text-xs font-bold shadow-xs hover:bg-amber-50 cursor-pointer flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    <span>تغيير الشعار / الصورة</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {logoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        const rollbackSlot = `profile_logo_${profile.workshopId || profile.id || 'default'}`;
                        archiveReplacedImage(rollbackSlot, 'شعار البراند وصورتي الشخصية', logoUrl, '');
                        setLogoUrl('');
                      }}
                      className="px-3 py-2 rounded-xl text-xs font-bold text-rose-600 border border-rose-300 hover:bg-rose-50 cursor-pointer"
                    >
                      إزالة
                    </button>
                  )}
                </div>
              </div>

            <ImageRollbackBar
              slotKey={`profile_logo_${profile.workshopId || profile.id || 'default'}`}
              compact
              onRestored={(prevUrl) => setLogoUrl(prevUrl)}
            />

            {/* اختيار وضع عرض المنظومة الأساسي: الوضع الحرفي مقابل الوضع المحاسبي */}
            <div className="p-4 rounded-2xl bg-[#F7F3EA] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs sm:text-sm font-black text-[#0F172A] dark:text-white">
                    وضع عرض المنظومة الأساسي (لغة الشاشات والتقارير)
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-[#CBD5E1] mt-0.5 leading-relaxed">
                    اختر الطريقة الأنسب لإدارة {isSupplier ? 'متجرك وتوريداتك' : 'ورشتك ومشغولاتك'} — يتطبق فوراً على كل الصفحات وعلى أسلوب كلام «شموسة».
                  </p>
                </div>
                {!allowExperienceModeSwitch && (
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                    الوضع محدد من إدارة المنظومة
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!allowExperienceModeSwitch}
                  onClick={() => {
                    playTapSound();
                    setExperienceMode('craft');
                  }}
                  className={`p-3.5 rounded-xl border-2 text-right transition-all cursor-pointer disabled:opacity-60 ${
                    experienceMode === 'craft'
                      ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-600 text-[#0F172A] dark:text-white'
                      : 'bg-white dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1] hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black">
                      الوضع الحرفي (بسيط وسريع)
                    </span>
                    {experienceMode === 'craft' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-300 mt-1.5 leading-relaxed">
                    {isSupplier
                      ? 'لغة تجارية سهلة (فلوس داخلة وخارجة، خزنتك ومصاريفك، خلاصة سريعة بدون قيود محاسبية معقدة).'
                      : 'لغة ورشة واضحة (فلوس داخلة وخارجة، قفل الشغل وإرجاع البواقي بضغطة، تقارير ورسوم مختصرة بدون دائن ومدين).'}
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!allowExperienceModeSwitch}
                  onClick={() => {
                    playTapSound();
                    setExperienceMode('accounting');
                  }}
                  className={`p-3.5 rounded-xl border-2 text-right transition-all cursor-pointer disabled:opacity-60 ${
                    experienceMode === 'accounting'
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/35 border-indigo-600 text-[#0F172A] dark:text-white'
                      : 'bg-white dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E] text-[#475569] dark:text-[#CBD5E1] hover:border-indigo-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black">
                      الوضع المحاسبي (متقدم وتفصيلي)
                    </span>
                    {experienceMode === 'accounting' && (
                      <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-300 mt-1.5 leading-relaxed">
                    {isSupplier
                      ? 'إظهار دفتر الأستاذ، المدين والدائن، مركز قيادة الفروع، كارت الصنف والأذونات والرسوم البيانية الكاملة.'
                      : 'إظهار الأذونات المحاسبية الحقيقية (صرف وتوريد)، المدين والدائن، ميزان المراجعة، سجل التدقيق والرسوم الكاملة.'}
                  </p>
                </button>
              </div>
            </div>

            {/* مفتاح وضع الأداء الفائق وتوفير الطاقة (High-Performance Lite Mode) */}
            <div className="p-4 rounded-2xl bg-[#0C1427] text-white border-2 border-amber-500/40 shadow-xl flex items-center justify-between gap-4">
              <div className="space-y-1 text-right">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                    <Zap className="w-4 h-4 text-amber-400" />
                  </div>
                  <span className="text-xs sm:text-sm font-black text-amber-300">
                    وضع الأداء الفائق وتوفير الطاقة ⚡
                  </span>
                  {activePerfMode && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black shadow-xs">
                      مفعل
                    </span>
                  )}
                </div>
                <p className="text-xs text-amber-100/70 leading-relaxed pr-9">
                  تعطيل حركات وتأثيرات Framer Motion الثقيلة والانتقالات المعقدة برمجياً لتسريع استجابة الواجهات بنسبة 100% على الهواتف الاقتصادية وتقليل استهلاك المعالج والبطارية.
                </p>
              </div>

              <button
                type="button"
                onClick={handlePerfToggle}
                className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer p-0.5 shrink-0 ${
                  activePerfMode ? 'bg-amber-500 shadow-md ring-2 ring-amber-400/30' : 'bg-slate-800 border border-amber-500/30'
                }`}
                title="مفتاح تبديل وضع الأداء السريع"
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    activePerfMode ? '-translate-x-6' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Inputs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                  {isSupplier ? 'اسم متجر المورد / الشركة *' : 'اسم البراند / المشغل *'}
                </label>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder={isSupplier ? 'مثال: الشروق للخيوط والخامات' : 'اسم البراند التجاري'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500 focus:placeholder-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                  {isSupplier ? 'اسم المالك / المسؤول *' : 'اسم الفنان / الفنانة *'}
                </label>
                <input
                  type="text"
                  required
                  value={artistName}
                  onChange={(e) => setArtistName(e.target.value)}
                  placeholder="الاسم الكريم"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500 focus:placeholder-transparent"
                />
              </div>

              {/* النوع / صفة المخاطبة (فنان / فنانة) */}
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1.5 text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{isSupplier ? 'النوع / صفة المخاطبة (مورد / موردة)' : 'النوع / صفة المخاطبة (فنان / فنانة)'}</span>
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      const prevDefault = getDefaultFamilyNickname(artistName, gender);
                      setGender('female');
                      if (!familyNickname.trim() || familyNickname.trim() === prevDefault) {
                        setFamilyNickname(getDefaultFamilyNickname(artistName, 'female'));
                      }
                      playTapSound();
                    }}
                    className={`py-2.5 px-3 text-center text-xs font-black rounded-xl border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      gender === 'female'
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs'
                        : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:border-amber-400'
                    }`}
                  >
                    {gender === 'female' && <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                    <span>{isSupplier ? 'موردة (أستاذة)' : 'فنانة (مبدعة)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const prevDefault = getDefaultFamilyNickname(artistName, gender);
                      setGender('male');
                      if (!familyNickname.trim() || familyNickname.trim() === prevDefault) {
                        setFamilyNickname(getDefaultFamilyNickname(artistName, 'male'));
                      }
                      playTapSound();
                    }}
                    className={`py-2.5 px-3 text-center text-xs font-black rounded-xl border-2 transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      gender === 'male'
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500 text-amber-900 dark:text-amber-200 shadow-xs'
                        : 'bg-stone-50 dark:bg-stone-800/70 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:border-amber-400'
                    }`}
                  >
                    {gender === 'male' && <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                    <span>{isSupplier ? 'مورد (أستاذ)' : 'فنان (مبدع)'}</span>
                  </button>
                </div>
              </div>

              {!isSupplier && (
                <div className="sm:col-span-2">
                  <ArtisanSkillAssessment
                    value={skillLevel}
                    gender={gender}
                    onChange={(lvl, score) => {
                      setSkillLevel(lvl);
                      if (typeof score === 'number') setAssessmentScore(score);
                    }}
                    compact
                  />
                </div>
              )}

              {!isSupplier && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-500 fill-rose-500" />
                    <span>اسمك في العيلة (اختياري)</span>
                  </label>
                  <input
                    type="text"
                    value={familyNickname}
                    onChange={(e) => setFamilyNickname(e.target.value)}
                    placeholder={getDefaultFamilyNickname(artistName, gender)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <span className="text-[10px] text-stone-400 mt-1 block">
                    الاسم أو اللقب المحبب لك داخل عيلة الشمساوية (الافتراضي: {gender === 'female' ? 'الاسم الأول + الشمساوية' : 'الاسم الأول + الشمساوي'}).
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                  الدولة والعملة المعتمدة
                </label>
                <select
                  value={countryName}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none"
                >
                  {COUNTRIES_CONFIG.map((c) => (
                    <option key={c.code} value={c.name}>
                      {c.flag} {c.name} ({c.currencySymbol})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                  رقم الهاتف المعتمد *
                </label>
                <input
                  type="tel"
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="رقم الهاتف"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 font-mono text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500 text-left focus:placeholder-transparent"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>البريد الإلكتروني (الجيميل)</span>
                </label>
                <input
                  type="email"
                  readOnly
                  value={authUser?.email || profile.email || ''}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800/80 font-mono text-xs font-bold text-stone-600 dark:text-stone-300 outline-none text-left cursor-not-allowed"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{isSupplier ? 'المحافظة / مقر المورد' : 'عنوان الورشة'}</span>
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={isSupplier ? 'القاهرة / الإسكندرية / طنطا...' : 'المحافظة / المدينة / عنوان الورشة'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              {/* SUPPLIER SECTIONS & PRICING VS ARTISAN WORKSHOPS */}
              {isSupplier ? (
                <div className="sm:col-span-2 p-4 rounded-2xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-4">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-[#0C1427] text-[#FBBF24] flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                        نشاط التوريد وأقسام الخامات ({supplySections.length}/4 · {suppliedMaterials.length} خامة)
                      </h4>
                      <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1]">
                        حدّد نوع النشاط التجاري وآلية التسعير والخامات التي توفرها للفنانين
                      </p>
                    </div>
                  </div>

                  {/* Business Types */}
                  <div>
                    <label className="block text-[11px] font-black mb-1.5 text-[#0C1427] dark:text-[#F7F3EA]">
                      طبيعة نشاط المورد
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {SUPPLIER_BUSINESS_TYPE_OPTIONS.map((opt) => {
                        const active = businessTypes.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleSupplierBusinessType(opt.id)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                              active
                                ? 'bg-[#EA580C] text-white border-[#EA580C]'
                                : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-stone-300 border-[#D4CCBC] dark:border-[#22355E]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pricing Modes */}
                  <div>
                    <label className="block text-[11px] font-black mb-1.5 text-[#0C1427] dark:text-[#F7F3EA]">
                      آلية التسعير والبيع
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {SUPPLIER_PRICING_MODE_OPTIONS.map((opt) => {
                        const active = pricingModes.includes(opt.id);
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => toggleSupplierPricingMode(opt.id)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                              active
                                ? 'bg-[#0C1427] dark:bg-amber-600 text-white border-transparent'
                                : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-stone-300 border-[#D4CCBC] dark:border-[#22355E]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4 Supply Sections & Materials */}
                  <div className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                    {SUPPLIER_SUPPLY_SECTIONS.map((sec) => {
                      const isSecActive = supplySections.includes(sec.id);
                      const isExpanded = expandedSupSection === sec.id;
                      const customForSection = suppliedMaterials.filter(
                        (m) => !SUPPLIER_SUPPLY_SECTIONS.some((s) => s.presetMaterials.includes(m))
                      );
                      return (
                        <div
                          key={sec.id}
                          className={`rounded-xl border transition ${
                            isSecActive
                              ? 'border-[#EA580C]/60 bg-[#F7F3EA] dark:bg-[#0D162E]'
                              : 'border-[#D4CCBC] dark:border-[#22355E] bg-[#F7F3EA]/60 dark:bg-[#0D162E]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 p-2.5">
                            <button
                              type="button"
                              onClick={() => toggleSupplierSection(sec.id)}
                              className="flex items-center gap-2 text-right flex-1 cursor-pointer"
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  isSecActive
                                    ? 'bg-[#EA580C] border-[#EA580C] text-white'
                                    : 'border-stone-400 bg-transparent'
                                }`}
                              >
                                {isSecActive && <Check className="w-3 h-3" />}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[11px] font-black text-[#0C1427] dark:text-[#F7F3EA] truncate">
                                  {sec.titleAr}
                                </div>
                                <div className="text-[10px] text-[#475569] dark:text-[#94A3B8] truncate">
                                  {sec.subtitleAr}
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedSupSection(isExpanded ? '' : sec.id)}
                              className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 text-stone-500 cursor-pointer"
                            >
                              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          </div>

                          {isExpanded && (
                            <div className="px-2.5 pb-2.5 pt-1 border-t border-[#D4CCBC]/70 dark:border-[#22355E] space-y-2">
                              <div className="grid grid-cols-1 gap-1">
                                {sec.presetMaterials.map((mat) => {
                                  const checked = suppliedMaterials.includes(mat);
                                  return (
                                    <label
                                      key={mat}
                                      className="flex items-center gap-1.5 text-[10px] font-bold text-[#0C1427] dark:text-[#CBD5E1] cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() => toggleSupplierMaterial(sec.id, mat)}
                                        className="w-3.5 h-3.5 accent-[#EA580C] rounded cursor-pointer shrink-0"
                                      />
                                      <span className="truncate">{mat}</span>
                                    </label>
                                  );
                                })}
                              </div>

                              <div className="flex items-center gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={customMaterialDrafts[sec.id] || ''}
                                  onChange={(e) =>
                                    setCustomMaterialDrafts((prev) => ({
                                      ...prev,
                                      [sec.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddCustomSupplierMaterial(sec.id);
                                    }
                                  }}
                                  placeholder="أضف خامة أخرى توفرها..."
                                  className="flex-1 px-2 py-1 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#060B18] text-[10px] font-bold outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddCustomSupplierMaterial(sec.id)}
                                  className="px-2 py-1 rounded-lg bg-[#EA580C] text-white text-[10px] font-black flex items-center gap-0.5 cursor-pointer shrink-0"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>إضافة</span>
                                </button>
                              </div>

                              {customForSection.length > 0 && isSecActive && (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  {customForSection.map((cm) => (
                                    <button
                                      key={cm}
                                      type="button"
                                      onClick={() =>
                                        setSuppliedMaterials((prev) => prev.filter((x) => x !== cm))
                                      }
                                      className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-[10px] font-bold text-[#9A3412] dark:text-amber-200 cursor-pointer"
                                    >
                                      {cm} ✕
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="sm:col-span-2 p-4 rounded-2xl bg-[#E9E2D4] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-[#0C1427] text-[#FBBF24] flex items-center justify-center shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-black text-[#0C1427] dark:text-[#F7F3EA]">
                          الورش والحِرف المختارة في ورشتك ({selectedCrafts.length})
                        </h4>
                        <p className="text-[11px] text-[#334155] dark:text-[#CBD5E1]">
                          حدد الحِرف التي تعمل بها ورشتك لتظهر في الحاسبة والكتالوج
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Section filter buttons */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    <button
                      type="button"
                      onClick={() => setCraftsFilterSection('all')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                        craftsFilterSection === 'all'
                          ? 'bg-[#0C1427] text-[#F7F3EA] dark:bg-[#EA580C] dark:text-white'
                          : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#CBD5E1] border border-[#D4CCBC] dark:border-[#22355E]'
                      }`}
                    >
                      الكل ({SUB_CRAFTS_REGISTRY.length})
                    </button>
                    {MAIN_SECTIONS.map((sec) => (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => setCraftsFilterSection(sec.id)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition ${
                          craftsFilterSection === sec.id
                            ? 'bg-[#0C1427] text-[#F7F3EA] dark:bg-[#EA580C] dark:text-white'
                            : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#CBD5E1] border border-[#D4CCBC] dark:border-[#22355E]'
                        }`}
                      >
                        {sec.nameAr}
                      </button>
                    ))}
                  </div>

                  {/* Crafts Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-0.5">
                    {(craftsFilterSection === 'all'
                      ? SUB_CRAFTS_REGISTRY
                      : SUB_CRAFTS_REGISTRY.filter((c) => c.mainSectionId === craftsFilterSection)
                    ).map((craft) => {
                      const checked = selectedCrafts.includes(craft.id);
                      return (
                        <button
                          key={craft.id}
                          type="button"
                          onClick={() => {
                            setValidationError('');
                            if (checked) {
                              if (selectedCrafts.length <= 1) {
                                setValidationError('يجب الإبقاء على ورشة أو حرفة واحدة على الأقل.');
                                return;
                              }
                              setSelectedCrafts(selectedCrafts.filter((id) => id !== craft.id));
                            } else {
                              setSelectedCrafts([...selectedCrafts, craft.id]);
                            }
                          }}
                          className={`p-2.5 rounded-xl border text-right flex items-center justify-between gap-2 cursor-pointer transition ${
                            checked
                              ? 'bg-[#0C1427] text-[#F7F3EA] border-[#EA580C] dark:bg-[#1A2B54] dark:border-[#FBBF24]'
                              : 'bg-[#F7F3EA] dark:bg-[#0D162E] text-[#0C1427] dark:text-[#CBD5E1] border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C]'
                          }`}
                        >
                          <span className="text-xs font-bold truncate">{craft.nameAr}</span>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-[#EA580C] text-white'
                                : 'border border-[#94A3B8] dark:border-[#2D4475]'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Appearance Switcher inside Gear Settings */}
              {onSelectThemeMode && (
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-[#0C1427] dark:bg-[#0D162E] text-[#F7F3EA] border border-[#EA580C]/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-black text-[#FBBF24] block">مظهر الواجهة والألوان</span>
                    <span className="text-[11px] text-[#CBD5E1]">اختر الوضع المريح لعينك أثناء العمل</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => onSelectThemeMode('light')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition ${
                        themeMode === 'light'
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-[#132040] text-[#F7F3EA] hover:bg-[#1A2B54]'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>نهاري</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectThemeMode('night_focus')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition ${
                        themeMode === 'night_focus'
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-[#132040] text-[#F7F3EA] hover:bg-[#1A2B54]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>سهر هادئ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectThemeMode('dark')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition ${
                        themeMode === 'dark'
                          ? 'bg-[#EA580C] text-white'
                          : 'bg-[#132040] text-[#F7F3EA] hover:bg-[#1A2B54]'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>داكن</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Font Size / Global Zoom Setting (50%–200%, step 10%) */}
              <div className="sm:col-span-2 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-stone-800 dark:text-stone-200">
                    حجم الخط
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                    كبّر أو صغّر حجم الخطوط والواجهة بالكامل من 50% حتى 200%
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                  <div
                    dir="ltr"
                    className="inline-flex items-center gap-1.5 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 rounded-xl p-1"
                  >
                    <button
                      type="button"
                      onClick={() => applyTextScale(textScalePct - 10)}
                      disabled={textScalePct <= 50}
                      aria-label="تصغير حجم الخط"
                      title="تصغير حجم الخط (-10%)"
                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-stone-100 dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-stone-700 dark:text-stone-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                    >
                      <ZoomOut size={16} />
                    </button>
                    <span
                      className="min-w-[3.25rem] text-center text-xs font-black font-mono tabular-nums text-stone-900 dark:text-amber-300 select-none"
                      aria-live="polite"
                    >
                      {textScalePct}%
                    </span>
                    <button
                      type="button"
                      onClick={() => applyTextScale(textScalePct + 10)}
                      disabled={textScalePct >= 200}
                      aria-label="تكبير حجم الخط"
                      title="تكبير حجم الخط (+10%)"
                      className="w-8 h-8 rounded-lg flex items-center justify-center bg-stone-100 dark:bg-stone-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-stone-700 dark:text-stone-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
                    >
                      <ZoomIn size={16} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyTextScale(100)}
                    disabled={textScalePct === 100}
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 dark:hover:bg-stone-600 text-stone-800 dark:text-stone-100 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition shrink-0"
                  >
                    إرجاع للطبيعي
                  </button>
                </div>
              </div>

              {/* Wholesale margin discount percent (Artisans only) */}
              {!isSupplier && (
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60">
                  <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                    نسبة الخصم من هامش الربح لحساب سعر الجملة (%) (افتراضي 25%)
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 mt-1.5">
                    <div className="w-full sm:w-36">
                      <NumberInput
                        value={defaultWholesaleDiscountPercent}
                        onChange={(v) => setDefaultWholesaleDiscountPercent(v)}
                        placeholder="25"
                        className="w-full px-3.5 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-bold font-mono outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                    <span className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                      * تُخصم هذه النسبة من هامش الربح الصافي فقط عند حساب سعر الجملة مع حماية وضمان تغطية كافة تكاليف الخامات وأجور اليد العاملة.
                    </span>
                  </div>
                </div>
              )}

              {/* رابط المتجر الموحد والنظيف (Clean Store Slug) */}
              <div className="sm:col-span-2 p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">🏪</span>
                    <div>
                      <h4 className="text-xs font-black text-amber-950 dark:text-amber-200">
                        {isSupplier ? 'رابط متجر المورد الموحد (Clean Store Slug)' : 'رابط متجر الفنان الموحد (Clean Store Slug)'}
                      </h4>
                      <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                        {isSupplier ? 'رابط مخصص لكتالوج متجرك لمشاركته مع الورش والفنانين' : 'رابط نظيف ومخصص لمتجرك الفردي يمكنك نشره ومشاركته مع عملائك'}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1 text-stone-700 dark:text-stone-300">
                    معرف المتجر المخصص (Slug)
                  </label>
                  <div className="flex items-center gap-2" dir="ltr">
                    <span className="text-xs font-mono font-bold text-stone-500 shrink-0">
                      {isSupplier ? '/supplier/' : '/store/'}
                    </span>
                    <input
                      type="text"
                      value={storeSlug}
                      onChange={(e) =>
                        setStoreSlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/\s+/g, '-')
                            .replace(/[^\w\u0621-\u064A-]/g, '')
                        )
                      }
                      placeholder={generateCleanStoreSlug(brandName || artistName || 'my-store')}
                      className="flex-1 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-stone-850 text-xs font-mono font-bold outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <span className="text-[10px] text-stone-500 mt-1 block" dir="rtl">
                    إذا تركت الحقل فارغاً، سيتم توليده تلقائياً من اسم البراند (مثال: {generateCleanStoreSlug(brandName || artistName || 'my-store')}).
                  </span>
                </div>

                {(() => {
                  const routePrefix = isSupplier ? '/supplier/' : '/store/';
                  const loginPrefix = isSupplier ? '/supplier/' : '/w/';
                  const resolvedSlug = storeSlug || generateCleanStoreSlug(brandName || artistName || profile.id || 'my-store');
                  const relPath = `${routePrefix}${encodeURIComponent(resolvedSlug)}`;
                  const loginRelPath = `${loginPrefix}${encodeURIComponent(resolvedSlug)}/login`;
                  const baseOrigin =
                    ((typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PUBLIC_APP_URL) ||
                      (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
                  const fullUrl = `${baseOrigin}${relPath}`;
                  const personalLoginUrl = `${baseOrigin}${loginRelPath}`;
                  return (
                    <>
                      <div className="pt-2 border-t border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-bold text-stone-500 dark:text-stone-400">
                            الرابط الفرعي العام لمتجرك:
                          </div>
                          <div className="text-[11px] font-mono font-bold text-amber-900 dark:text-amber-200 break-all select-all" dir="ltr">
                            {fullUrl}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(fullUrl);
                              setCopiedStoreLink(true);
                              setTimeout(() => setCopiedStoreLink(false), 2000);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                          >
                            {copiedStoreLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedStoreLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                          </button>
                          <a
                            href={relPath}
                            className="px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 text-xs font-bold flex items-center gap-1.5 transition"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>معاينة المتجر</span>
                          </a>
                        </div>
                      </div>

                      {/* Personal Direct Login Sub-URL */}
                      <div className="pt-2 border-t border-amber-200/70 dark:border-amber-800/40 flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="text-[10px] font-bold text-stone-500 dark:text-stone-400">
                            رابط تسجيل الدخول المباشر لحسابك:
                          </div>
                          <div className="text-[11px] font-mono font-bold text-stone-700 dark:text-stone-300 break-all select-all" dir="ltr">
                            {personalLoginUrl}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(personalLoginUrl);
                            setCopiedStoreLink(true);
                            setTimeout(() => setCopiedStoreLink(false), 2000);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-amber-500/20 dark:hover:bg-amber-500/30 text-white dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ رابط الدخول</span>
                        </button>
                      </div>

                      {/* Personal Store QR Code Card */}
                      <div className="p-3 rounded-xl bg-white dark:bg-stone-900 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row items-center gap-3">
                        <div className="p-1.5 bg-white rounded-lg border border-stone-200 shrink-0 shadow-xs">
                          <QRCodeCanvas value={fullUrl} size={80} level="M" includeMargin={false} />
                        </div>
                        <div className="flex-1 text-right">
                          <span className="text-xs font-black text-amber-900 dark:text-amber-200 block">
                            {isSupplier ? 'كود QR الخاص بمتجر المورد' : 'كود QR الخاص بمتجرك الفردي'}
                          </span>
                          <span className="text-[10px] text-stone-500 block leading-tight mt-0.5">
                            {isSupplier
                              ? 'يمكنك طباعة هذا الكود ومشاركته مع الفنانين لفتح كتالوج الخامات مباشرة.'
                              : 'يمكنك طباعة هذا الكود أو إرساله لعملائك لفتح متجرك مباشرة والشراء دون وسيط.'}
                          </span>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>

              {/* Sound preference (Web Audio API) */}
              <div className="sm:col-span-2 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`p-2.5 rounded-xl transition ${
                      soundActive
                        ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400'
                        : 'bg-stone-200 dark:bg-stone-700 text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {soundActive ? <Volume2 size={20} /> : <VolumeX size={20} />}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-stone-800 dark:text-stone-200">
                      أصوات النظام التفاعلية
                    </div>
                    <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                      نغمات هادئة فورية (ترحيب، تنبيه، نجاح، خطأ) بدون أي ملفات خارجية
                    </div>
                  </div>
                </div>
                <ShamsSwitch
                  checked={soundActive}
                  onChange={() => handleToggleSound()}
                  label={soundActive ? 'مفعلة' : 'مكتومة'}
                  ariaLabel="تفعيل أو كتم أصوات النظام التفاعلية"
                />
              </div>

              {/* Daily Sales Reminder Preference (Artisans only) */}
              {!isSupplier && (
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2.5 rounded-xl transition ${
                        enableDailySalesReminder
                          ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-400'
                          : 'bg-stone-200 dark:bg-stone-700 text-stone-500 dark:text-stone-400'
                      }`}
                    >
                      <Bell size={20} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-stone-800 dark:text-stone-200">
                        تنبيه مراجعة مبيعات اليوم
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        إشعار تذكيري يومي في شريط التنبيهات لتذكيرك بمراجعة مبيعات اليوم وتدقيق الحسابات قبل إغلاق النظام
                      </div>
                    </div>
                  </div>
                  <ShamsSwitch
                    checked={enableDailySalesReminder}
                    onChange={(next) => setEnableDailySalesReminder(next)}
                    label={enableDailySalesReminder ? 'مفعّل' : 'معطّل'}
                    ariaLabel="تفعيل أو تعطيل تنبيه مراجعة مبيعات اليوم"
                  />
                </div>
              )}

              {/* Android Native Only: Re-open «خلّي الشمساوية شغالة» Manufacturer Keep-Alive Guide */}
              {isAndroidNativeApp() && (
                <div className="sm:col-span-2 p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/60 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300">
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-stone-800 dark:text-stone-200">
                        خلّي الشمساوية شغالة (حماية الجوهرة والإشعارات)
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                        خطوات إعدادات جهازك لمنع الأندرويد من قفل الجوهرة العايمة والإشعارات في الخلفية
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      openKeepAliveGuideModal();
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer bg-[#EA580C] hover:bg-[#C2410C] text-white shrink-0"
                  >
                    <ShieldCheck size={15} />
                    <span>عرض الخطوات</span>
                  </button>
                </div>
              )}
            </div>

            {/* Social channels */}
            <div className="pt-2">
              <span className="block text-xs font-bold mb-2 text-stone-700 dark:text-stone-300">
                منصات التواصل والمتاجر (حدد ليظهر حقل الرابط)
              </span>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                {[
                  { key: 'facebook', label: 'فيسبوك' },
                  { key: 'instagram', label: 'إنستجرام' },
                  { key: 'tiktok', label: 'تيك توك' },
                  { key: 'youtube', label: 'يوتيوب' },
                  { key: 'store', label: 'المتجر الإلكتروني' },
                  { key: 'website', label: 'الموقع الرسمي' },
                ].map((s) => (
                  <label
                    key={s.key}
                    className={`px-3 py-1.5 rounded-xl border cursor-pointer select-none transition ${
                      (activeSocials as any)[s.key]
                        ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 text-amber-900 dark:text-amber-200'
                        : 'bg-stone-50 dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="hidden"
                      checked={(activeSocials as any)[s.key]}
                      onChange={(e) =>
                        setActiveSocials((prev) => ({ ...prev, [s.key]: e.target.checked }))
                      }
                    />
                    <span>{s.label}</span>
                  </label>
                ))}
              </div>

              {/* Dynamic URL Inputs */}
              <div className="mt-3 space-y-2">
                {activeSocials.instagram && (
                  <input
                    type="url"
                    value={socialUrls.instagram}
                    onChange={(e) => setSocialUrls((p) => ({ ...p, instagram: e.target.value }))}
                    placeholder="https://instagram.com/your_macrame_art"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500 focus:placeholder-transparent"
                    dir="ltr"
                  />
                )}
                {activeSocials.facebook && (
                  <input
                    type="url"
                    value={socialUrls.facebook}
                    onChange={(e) => setSocialUrls((p) => ({ ...p, facebook: e.target.value }))}
                    placeholder="https://facebook.com/your_page"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500 focus:placeholder-transparent"
                    dir="ltr"
                  />
                )}
                {activeSocials.store && (
                  <input
                    type="url"
                    value={socialUrls.store}
                    onChange={(e) => setSocialUrls((p) => ({ ...p, store: e.target.value }))}
                    placeholder="https://salla.sa/your_brand أو متجر خاص"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500 focus:placeholder-transparent"
                    dir="ltr"
                  />
                )}
              </div>
            </div>

            {/* Section: Change Password (Requirement 4) */}
            <div className="p-4 sm:p-5 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 space-y-4">
              <div className="flex items-center gap-2.5 border-b border-stone-200/60 dark:border-stone-700/60 pb-3">
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-stone-900 dark:text-stone-100">
                    تغيير كلمة المرور
                  </h4>
                  <p className="text-[11px] text-stone-500">
                    تحديث كلمة مرور الدخول لحساب ورشتك
                  </p>
                </div>
              </div>

              {!hasEmailProvider ? (
                <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>
                    حسابك مسجّل عبر {isGoogleUser ? 'جوجل' : isFacebookUser ? 'فيسبوك' : 'مزود خارجي'}، لا يحتاج كلمة مرور هنا.
                  </span>
                </div>
              ) : (
                <form onSubmit={handleChangePassword} className="space-y-3.5">
                  {passChangeError && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{passChangeError}</span>
                    </div>
                  )}

                  {passChangeSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                      <span>{passChangeSuccess}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Current Password */}
                    <div>
                      <label className="block text-[11px] font-bold mb-1 text-stone-700 dark:text-stone-300">
                        كلمة المرور الحالية *
                      </label>
                      <div className="relative">
                        <input
                          type={showCurrentPass ? 'text' : 'password'}
                          required
                          value={currentPass}
                          onChange={(e) => setCurrentPass(e.target.value)}
                          placeholder="كلمة المرور الحالية"
                          className="w-full px-3 py-2 pr-8 pl-8 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500"
                        />
                        <Lock className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-2.5 pointer-events-none" />
                        <button
                          type="button"
                          onClick={() => setShowCurrentPass((p) => !p)}
                          className="absolute left-2.5 top-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer p-0.5"
                        >
                          {showCurrentPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* New Password */}
                    <div>
                      <label className="block text-[11px] font-bold mb-1 text-stone-700 dark:text-stone-300">
                        كلمة المرور الجديدة *
                      </label>
                      <div className="relative">
                        <input
                          type={showNewPass ? 'text' : 'password'}
                          required
                          value={newPass}
                          onChange={(e) => setNewPass(e.target.value)}
                          placeholder="8 أحرف على الأقل"
                          className="w-full px-3 py-2 pr-8 pl-8 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500"
                        />
                        <KeyRound className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-2.5 pointer-events-none" />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((p) => !p)}
                          className="absolute left-2.5 top-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer p-0.5"
                        >
                          {showNewPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    {/* Confirm New Password */}
                    <div>
                      <label className="block text-[11px] font-bold mb-1 text-stone-700 dark:text-stone-300">
                        تأكيد كلمة المرور *
                      </label>
                      <div className="relative">
                        <input
                          type={showConfirmPass ? 'text' : 'password'}
                          required
                          value={confirmPass}
                          onChange={(e) => setConfirmPass(e.target.value)}
                          placeholder="أعد إدخال الجديدة"
                          className="w-full px-3 py-2 pr-8 pl-8 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono outline-none focus:ring-1 focus:ring-amber-500"
                        />
                        <ShieldCheck className="w-3.5 h-3.5 text-stone-400 absolute right-2.5 top-2.5 pointer-events-none" />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPass((p) => !p)}
                          className="absolute left-2.5 top-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer p-0.5"
                        >
                          {showConfirmPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="submit"
                      disabled={passChangeLoading}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-xs transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
                    >
                      {passChangeLoading ? (
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>تحديث كلمة المرور</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Save Button */}
            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveProfile}
                className="px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-md shadow-amber-600/20 transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>{isSupplier ? 'حفظ بيانات المورد والمتجر' : 'حفظ بيانات الفنان والبراند'}</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB: LANGUAGE & MULTI-LINGUAL SETTINGS */}
        {activeTab === 'language' && (
          <div className="mt-4 space-y-5">
            {/* Header Box */}
            <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-xs">
                  <Globe className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-stone-900 dark:text-stone-100">
                    تعدد اللغات والتبديل السريع
                  </h3>
                  <p className="text-xs text-stone-500">
                    اختر لغة الواجهة الأساسية واللغات المفضلة المعروضة في شريط الأدوات العلوي
                  </p>
                </div>
              </div>
            </div>

            {/* Section 1: Main Application Language */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-stone-900 dark:text-stone-100">
                  لغة التطبيق النشطة حالياً:
                </span>
                <span className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  {SUPPORTED_LANGUAGES.find((l) => l.code === selectedAppLang)?.nativeName} ({selectedAppLang.toUpperCase()})
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-stone-400 dark:text-stone-500">
                  اللغات الأساسية المعتمدة:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {SUPPORTED_LANGUAGES.filter((l) => l.isPrimary).map((lang) => {
                    const isSelected = selectedAppLang === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setSelectedAppLang(lang.code)}
                        className={`p-3 rounded-2xl border text-right transition cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-100 font-black shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">{lang.flag}</span>
                          <div>
                            <span className="text-xs font-black block">{lang.nativeName}</span>
                            <span className="text-[10px] text-stone-400 block">{lang.name}</span>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-amber-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-stone-200/60 dark:border-stone-700/60">
                <div className="text-[11px] font-black text-stone-400 dark:text-stone-500">
                  خيارات لغات أخرى:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {SUPPORTED_LANGUAGES.filter((l) => !l.isPrimary).map((lang) => {
                    const isSelected = selectedAppLang === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => setSelectedAppLang(lang.code)}
                        className={`p-2.5 rounded-2xl border text-right transition cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-100 font-black shadow-xs'
                            : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{lang.flag}</span>
                          <div>
                            <span className="text-xs font-bold block">{lang.nativeName}</span>
                            <span className="text-[10px] text-stone-400 block">{lang.name}</span>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-amber-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 2: Quick Switch Selection */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-800 space-y-3">
              <div>
                <span className="text-xs font-black text-stone-900 dark:text-stone-100 block">
                  لغات التبديل السريع في القائمة العلوية (2 أو 3 لغات):
                </span>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  هذه اللغات ستظهر كأزرار تبديل فوري بنقرة واحدة بجوار زر البحث الموحد في أعلى الشاشة.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SUPPORTED_LANGUAGES.map((lang) => {
                  const isChecked = quickSwitchLangs.includes(lang.code);
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        if (isChecked) {
                          if (quickSwitchLangs.length <= 2) return;
                          setQuickSwitchLangs(quickSwitchLangs.filter((c) => c !== lang.code));
                        } else {
                          if (quickSwitchLangs.length >= 3) {
                            setQuickSwitchLangs([...quickSwitchLangs.slice(1), lang.code]);
                          } else {
                            setQuickSwitchLangs([...quickSwitchLangs, lang.code]);
                          }
                        }
                      }}
                      className={`p-2 rounded-xl border text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                        isChecked
                          ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                          : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <span>{lang.flag}</span>
                        <span>{lang.nativeName}</span>
                      </span>
                      {isChecked && <Check className="w-3.5 h-3.5 text-amber-600" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Preferred Browsing Currency (Consolidated in Profile Settings) */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-850 border border-stone-200 dark:border-stone-800 space-y-3">
              <div>
                <span className="text-xs font-black text-stone-900 dark:text-stone-100 block">
                  عملة عرض الأسعار المفضلة عند التصفح والشراء:
                </span>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  في الطبيعي تظهر الأسعار بعملة بلدك تلقائياً، ويمكنك اختيار أي عملة مفضلة لتصفح المتاجر والسوق بها.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SUPPORTED_CURRENCIES.map((curr) => {
                  const isSelected = preferredCurrency === curr.code;
                  return (
                    <button
                      key={curr.code}
                      type="button"
                      onClick={() => setPreferredCurrency(curr.code)}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-black'
                          : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span>{curr.flag}</span>
                        <span className="truncate">{curr.nameAr}</span>
                      </span>
                      <span className="font-mono text-[10px] opacity-80 shrink-0">{curr.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Save Language & Currency Button */}
            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setStoredLanguage(selectedAppLang);
                  setStoredQuickLanguages(quickSwitchLangs);
                  if (isValidPublicLocale(selectedAppLang)) {
                    setStoredPublicLocale(selectedAppLang);
                  }
                  saveStoredCustomerDisplayCurrency(preferredCurrency);
                  playSuccessSound();
                  setSuccessNotice(true);
                  setTimeout(() => setSuccessNotice(false), 3000);
                }}
                className="px-6 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-md transition cursor-pointer flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>حفظ وتطبيق إعدادات اللغة والعملة</span>
              </button>
            </div>
          </div>
        )}
        {activeTab === 'reminders' && (
          <div className="mt-4 space-y-5">
            {/* Main Toggle Banner */}
            <div
              className={`p-5 rounded-2xl border transition-all ${
                enableDailySalesReminder
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                  : 'bg-stone-50 dark:bg-stone-800/60 border-stone-200 dark:border-stone-700'
              }`}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                      enableDailySalesReminder
                        ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                        : 'bg-stone-200 dark:bg-stone-700 text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-stone-900 dark:text-stone-100">
                        تنبيه مراجعة مبيعات اليوم اليومي
                      </h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                          enableDailySalesReminder
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-300'
                        }`}
                      >
                        {enableDailySalesReminder ? 'مفعّل بالنظام 🟢' : 'معطّل نهائياً 🔴'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      إشعار ذكي يظهر في شريط التنبيهات (NotificationDrawer) لتذكيرك بمراجعة فواتير اليوم ومطابقة الخزينة قبل إغلاق النظام
                    </p>
                  </div>
                </div>

                {/* مفتاح التفعيل أو التعطيل الفوري */}
                <ShamsSwitch
                  checked={enableDailySalesReminder}
                  onChange={(next) => setEnableDailySalesReminder(next)}
                  label={enableDailySalesReminder ? 'التنبيه اليومي مفعّل' : 'التنبيه اليومي معطّل'}
                  ariaLabel="تفعيل أو تعطيل التنبيه اليومي لمراجعة المبيعات"
                />
              </div>
            </div>

            {/* تفاصيل التردد والتوقيت (تظهر عند التفعيل فقط) */}
            {enableDailySalesReminder ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 space-y-3">
                  <h4 className="text-xs font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>تحديد تردد وتوقيت إرسال التنبيه اليومي:</span>
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* الخيار الأول: قبل موعد إغلاق الورشة بساعة */}
                    <div
                      onClick={() => setDailySalesReminderMode('closing_offset')}
                      className={`p-3.5 rounded-2xl border-2 transition cursor-pointer flex flex-col justify-between gap-2 ${
                        dailySalesReminderMode === 'closing_offset'
                          ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30'
                          : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="reminderMode"
                            checked={dailySalesReminderMode === 'closing_offset'}
                            onChange={() => setDailySalesReminderMode('closing_offset')}
                            className="text-amber-600 focus:ring-amber-500"
                          />
                          <span>قبل إغلاق الورشة بساعة</span>
                        </span>
                        <span className="text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 px-2 py-0.5 rounded-full font-bold">
                          موصى به
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                        يتم تنبيهك قبل موعد إغلاق الورشة المعتاد بـ 60 دقيقة لإنهاء تسجيل الفواتير والمقبوضات.
                      </p>

                      {dailySalesReminderMode === 'closing_offset' && (
                        <div className="pt-2 border-t border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
                          <label className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
                            موعد إغلاق الورشة:
                          </label>
                          <input
                            type="time"
                            value={workshopClosingHour}
                            onChange={(e) => setWorkshopClosingHour(e.target.value)}
                            className="px-2.5 py-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono font-bold"
                          />
                        </div>
                      )}
                    </div>

                    {/* الخيار الثاني: وقت ثابت ومحدد */}
                    <div
                      onClick={() => setDailySalesReminderMode('fixed_time')}
                      className={`p-3.5 rounded-2xl border-2 transition cursor-pointer flex flex-col justify-between gap-2 ${
                        dailySalesReminderMode === 'fixed_time'
                          ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30'
                          : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 hover:border-stone-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-900 dark:text-stone-100 flex items-center gap-1.5">
                          <input
                            type="radio"
                            name="reminderMode"
                            checked={dailySalesReminderMode === 'fixed_time'}
                            onChange={() => setDailySalesReminderMode('fixed_time')}
                            className="text-amber-600 focus:ring-amber-500"
                          />
                          <span>وقت ثابت ومحدد يومياً</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
                        يتم إرسال التنبيه في موعد ثابت تحدده بدقة كل مساء بغض النظر عن ساعات الدوام.
                      </p>

                      {dailySalesReminderMode === 'fixed_time' && (
                        <div className="pt-2 border-t border-amber-200 dark:border-amber-800/60 flex items-center justify-between">
                          <label className="text-[11px] font-bold text-stone-700 dark:text-stone-300">
                            ساعة التنبيه الثابتة:
                          </label>
                          <input
                            type="time"
                            value={dailySalesReminderTime}
                            onChange={(e) => setDailySalesReminderTime(e.target.value)}
                            className="px-2.5 py-1 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono font-bold"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* معاينة وتجربة التنبيه فوراً */}
                <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-stone-800 dark:text-stone-200">
                      معاينة الإشعار في شريط التنبيهات
                    </p>
                    <p className="text-[11px] text-stone-500">
                      اضغط لاختبار ظهور الإشعار في جرس التنبيهات والتأكد من مطابقة الصيغة
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendTestReminder}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-600" />
                    <span>إرسال إشعار تجريبي الآن</span>
                  </button>
                </div>

                {testReminderSent && (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    <span>تم إرسال إشعار تجريبي بنجاح! تفقّد جرس الإشعارات في شريط الأدوات العلوي.</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-stone-50 dark:bg-stone-800/30 border border-dashed border-stone-300 dark:border-stone-700 text-center space-y-2">
                <ShieldOff className="w-8 h-8 text-stone-400 mx-auto" />
                <h4 className="text-xs font-bold text-stone-700 dark:text-stone-300">
                  تم تعطيل التنبيه اليومي لمراجعة المبيعات
                </h4>
                <p className="text-[11px] text-stone-500 max-w-md mx-auto">
                  لن يظهر أي تنبيه يومي لمراجعة المبيعات في جرس الإشعارات. يمكنك إعادة تفعيله في أي وقت بضغطة واحدة من الزر أعلاه.
                </p>
              </div>
            )}

            {/* Save Button for Reminders Tab */}
            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveProfile}
                className="px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-md shadow-amber-600/20 transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>حفظ وتطبيق إعدادات التنبيهات</span>
              </button>
            </div>
          </div>
        )}

        {/* TAB 3: DATA EXPORT (تصدير البيانات) */}
        {activeTab === 'export_data' && (
          <div className="mt-4 space-y-4">
            <div className="p-5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-stone-800 dark:text-stone-200 space-y-3">
              <div className="flex items-center gap-2.5 text-amber-800 dark:text-amber-300">
                <Database className="w-5 h-5 flex-shrink-0" />
                <h3 className="font-black text-sm">
                  أداة تصدير البيانات للورشة
                </h3>
              </div>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                تتيح لصاحب الورشة تحميل وحفظ نسخة آمنة من أرشيف مبيعاته ومنتجاته وسجلاته لضمان الأمان والخصوصية وسهولة حفظ نسخة احتياطية من كافة أنشطة المنظومة.
              </p>
            </div>

            {exportSuccessTarget && (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2 animate-in fade-in">
                <Check className="w-4 h-4 flex-shrink-0 text-emerald-600" />
                <span>
                  {exportSuccessTarget === 'local'
                    ? 'تم تصدير وتحميل بيانات الورشة (نوع التخزين: محلياً) بنجاح على جهازك!'
                    : 'تم تصدير وتحميل بيانات الورشة (نوع التخزين: سحابياً) بنجاح على جهازك!'}
                </span>
              </div>
            )}

            {exportError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{exportError}</span>
              </div>
            )}

            {/* Storage Export Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* خيار التخزين المحلي */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/80 flex flex-col justify-between gap-3 shadow-2xs hover:border-amber-400 transition">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-black text-[10px]">
                      نوع التخزين: محلياً
                    </span>
                    <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <h4 className="text-xs font-black text-stone-900 dark:text-stone-100">
                    تصدير بيانات التخزين المحلي
                  </h4>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed font-medium">
                    تحميل وتصدير نسخة آمنة من أرشيف المبيعات والمنتجات والخامات المحفوظة محلياً على هذا الجهاز لضمان الخصوصية والعمل دون انقطاع.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleExportData('local')}
                  disabled={exportingTarget !== null}
                  className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-95"
                >
                  {exportingTarget === 'local' ? (
                    <span>جاري تجهيز التصدير...</span>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>تحميل نسخة (نوع التخزين: محلياً)</span>
                    </>
                  )}
                </button>
              </div>

              {/* خيار التخزين السحابي */}
              <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/80 flex flex-col justify-between gap-3 shadow-2xs hover:border-amber-400 transition">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-black text-[10px]">
                      نوع التخزين: سحابياً
                    </span>
                    <Download className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  </div>
                  <h4 className="text-xs font-black text-stone-900 dark:text-stone-100">
                    تصدير بيانات التخزين السحابي
                  </h4>
                  <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed font-medium">
                    تحميل وتصدير نسخة متزامنة من كافة سجلات الورشة والفواتير وحسابات العملاء والموردين لضمان استمرارية العمل ومشاركة السجلات.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleExportData('cloud')}
                  disabled={exportingTarget !== null}
                  className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shadow-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 active:scale-95"
                >
                  {exportingTarget === 'cloud' ? (
                    <span>جاري تجهيز التصدير...</span>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>تحميل نسخة (نوع التخزين: سحابياً)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Package Contents Breakdown */}
            <div className="p-4 rounded-2xl bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700/60 space-y-2">
              <span className="text-xs font-black text-stone-700 dark:text-stone-300 block">
                محتويات حزمة تصدير البيانات:
              </span>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-stone-600 dark:text-stone-400 font-medium list-disc list-inside">
                <li>بيانات البراند وهوية المشغل واللقب العائلي</li>
                <li>سجلات الخزن النقدية وحركاتها المالية</li>
                <li>أرشيف المبيعات والطلبيات وكشوف العملاء</li>
                <li>سجلات الموردين وفواتير الشراء</li>
                <li>أرصدة الخامات ومتوسط التكلفة المرجح</li>
                <li>أوامر التشغيل وتتبع الهالك</li>
                <li>ملفات العمال والسلف وكشوف الرواتب</li>
                <li>أرشيف المنتجات الجاهزة والمسعرة</li>
              </ul>
            </div>
          </div>
        )}

        {/* TAB 3: FACTORY RESET (تصفير قاعدة البيانات المحمي بكلمة المرور) */}
        {activeTab === 'factory_reset' && (
          <form onSubmit={handleExecuteFactoryReset} className="mt-4 space-y-4">
            <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-900 text-rose-900 dark:text-rose-200 text-xs space-y-2">
              <div className="flex items-center gap-2 font-black text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                <span>تنبيه أمني شديد الحساسية: تصفير قاعدة البيانات الشامل</span>
              </div>
              <p className="leading-relaxed">
                هذا الإجراء سيقوم بحذف كافة طلبيات المبيعات، أصول الخامات المخزنية، فواتير التوريد، كشوفات العملاء، مستحقات العمالة، وحركات الخزينة تماماً والعودة لنقطة الصفر المطلق. لا يمكن التراجع عن هذه العملية!
              </p>
            </div>

            {resetError && (
              <div className="p-3 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-100 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                <span>{resetError}</span>
              </div>
            )}

            {resetSuccess && (
              <div className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-100 text-xs font-bold flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>تم تصفير كافة الجداول بنجاح والعودة لحالة المصنع النظيفة!</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                سبب التصفير المعتمد *
              </label>
              <input
                type="text"
                required
                value={resetReason}
                onChange={(e) => setResetReason(e.target.value)}
                placeholder="مثال: بدء دورة مالية جديدة للعام أو جرد شامل"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs font-bold outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1 text-stone-700 dark:text-stone-300">
                كلمة مرور حسابك النشط للتأكيد الأمني *
              </label>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  placeholder="أدخل كلمة المرور المسجلة بحسابك"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-stone-800 font-mono text-xs font-bold outline-none text-left"
                  dir="ltr"
                />
                <KeyRound className="w-4 h-4 text-stone-400 absolute right-3 top-3 pointer-events-none" />
              </div>
              <span className="text-[10px] text-stone-400 mt-1 block">
                تطابق كلمة المرور شرط إلزامي لمنع التصفير العرضي أو غير المصرح به.
              </span>
            </div>

            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-stone-500"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={resetLoading}
                className="px-6 py-2.5 rounded-xl text-xs font-black text-white bg-rose-600 hover:bg-rose-700 shadow-md shadow-rose-600/30 transition cursor-pointer disabled:opacity-50 flex items-center gap-2"
              >
                {resetLoading ? (
                  <span>جاري التحقق والتصفير...</span>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>تأكيد تصفير البيانات والعودة للصفر</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'error_reports' && (
          <div className="mt-5 space-y-4">
            <div className="p-4 sm:p-5 rounded-2xl bg-[#0C1427] text-white border-2 border-amber-500/40 shadow-xl flex items-center justify-between gap-4">
              <div className="space-y-1.5 text-right">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                    <ShieldCheck className="w-4 h-4 text-amber-400" />
                  </div>
                  <span className="text-xs sm:text-sm font-black text-amber-300">
                    تقارير الأعطال
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                      errorReportsEnabled
                        ? 'bg-amber-500 text-slate-950 shadow-xs'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {errorReportsEnabled ? 'مفتوحة' : 'مقفولة'}
                  </span>
                </div>
                <p className="text-xs text-amber-100/80 leading-relaxed pr-9">
                  لما يحصل عطل في التطبيق، بيتبعتلنا سطر تقني بسيط بيقول إيه اللي حصل عشان نصلحه. سطور تقنية بس — من غير أي بيانات شغل، ولا أسماء عملاء، ولا فواتير. تقدر توقفها في أي وقت.
                </p>
                <div className="text-[11px] font-bold text-slate-300 pr-9">
                  الحالة الحالية: <span className={errorReportsEnabled ? 'text-amber-300' : 'text-slate-400'}>{errorReportsEnabled ? 'مفتوحة' : 'مقفولة'}</span>
                </div>
              </div>

              <ShamsSwitch
                checked={errorReportsEnabled}
                onChange={() => handleToggleErrorReports()}
                label={errorReportsEnabled ? 'مفتوحة' : 'مقفولة'}
                labelClassName="text-xs font-black text-amber-200"
                ariaLabel="تبديل إرسال تقارير الأعطال التقنية"
              />
            </div>
          </div>
        )}
      </div>

      {/* نافذة تأكيد نجاح حفظ نسخة البيانات */}
      {showCelebrationModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" dir="rtl">
          <div className="w-full max-w-md p-6 rounded-3xl bg-white dark:bg-stone-900 border-2 border-emerald-500/80 dark:border-emerald-500 shadow-2xl space-y-4 text-center animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/30">
              <Check className="w-9 h-9 stroke-[3]" />
            </div>

            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-black border border-emerald-200 dark:border-emerald-800">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>حفظ آمن ومكتمل</span>
              </span>
              <h3 className="text-base sm:text-lg font-black text-stone-900 dark:text-stone-100 leading-snug">
                تم حفظ كامل بيانات ورشتك بنجاح في جهازك، بياناتك في أمان تام
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed font-medium">
                تم تنزيل ملف النسخة في جهازك بنجاح، ويتضمن كامل أرشيف الخامات والمنتجات والمبيعات والفواتير وسجلات الخزن.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-stone-50 dark:bg-stone-800/60 border border-stone-200 dark:border-stone-700/80 text-right space-y-1.5 text-xs">
              <div className="flex justify-between items-center text-stone-700 dark:text-stone-300">
                <span className="text-stone-500">اسم الورشة:</span>
                <span className="font-black text-amber-800 dark:text-amber-300">{profile.brandName || 'ورشة الشمساوية'}</span>
              </div>
              <div className="flex justify-between items-center text-stone-700 dark:text-stone-300">
                <span className="text-stone-500">حالة النسخة:</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">مكتملة ومحفوظة في جهازك</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCelebrationModal(false)}
              className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm shadow-md shadow-emerald-600/20 transition cursor-pointer active:scale-95"
            >
              استمرار العمل في الورشة
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
