import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  HandHeart,
  Image as ImageIcon,
  Images,
  Layers,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Type,
  Upload,
  Video,
} from 'lucide-react';
import {
  AboutCustomSection,
  AboutCustomSectionCtaAction,
  AboutEmbeddedVideoItem,
  AboutPageCmsConfig,
  DEFAULT_ABOUT_PAGE_CMS,
  DEFAULT_ABOUT_SECTION_ORDER,
  resolveAboutSectionOrder,
} from '../../types/landingCms';
import { buildStandaloneFunnelUrl } from '../../data/packageFunnels';
import { ARABIC_FONT_OPTIONS } from '../../lib/themeFonts';
import { maybeUploadDataUrlToStorage } from '../../services/mediaStorageService';

interface AdminAboutCmsEditorProps {
  config: AboutPageCmsConfig;
  onChange: (updater: (prev: AboutPageCmsConfig) => AboutPageCmsConfig) => void;
  onSaveToCloud?: () => Promise<void>;
  saving?: boolean;
}

const IMAGE_PRESETS = [
  { label: 'صورة العيلة واللافتة (OG + القسم ٥)', url: '/assets/about/family-group-og.jpg' },
  { label: 'صورة المهندس حسام الفردية', url: '/assets/about/founder-hossam-portrait.jpg' },
  { label: 'غلاف الهيرو — فنانين مصريين', url: '/assets/about/hero-family.jpg' },
  { label: 'بداية الشمس كرافت — الورشة', url: '/assets/about/shams-craft-origin.jpg' },
  { label: 'تايجوس — التكنولوجيا للحرف', url: '/assets/about/tygos-craft-tech.jpg' },
  { label: 'رؤية المستقبل — القاهرة', url: '/assets/about/future-vision.jpg' },
];

const QUICK_THEME_PRESETS = [
  {
    id: 'shamsawiyah_royal',
    label: 'الشمساوية الملكي (كحلي + برتقالي + بيج)',
    navyHeadline: '#0B152B',
    bodyInk: '#111827',
    accentOrange: '#EA580C',
    beigeBg: '#FAF6EE',
  },
  {
    id: 'ivory_espresso',
    label: 'العاجي الدافئ (بني ملكي + نحاسي)',
    navyHeadline: '#231810',
    bodyInk: '#1C1917',
    accentOrange: '#B45309',
    beigeBg: '#FDFBF7',
  },
  {
    id: 'nile_emerald',
    label: 'النيل الزمردي (كحلي + زمردي + كريمي)',
    navyHeadline: '#0B152B',
    bodyInk: '#0F172A',
    accentOrange: '#047857',
    beigeBg: '#F6F7F2',
  },
  {
    id: 'terracotta_craft',
    label: 'الفخار المصري (كحلي + طوبي دافئ)',
    navyHeadline: '#101E3A',
    bodyInk: '#111827',
    accentOrange: '#C2410C',
    beigeBg: '#F7EFE4',
  },
];

const BUILTIN_SECTION_META: Record<string, { label: string; kind: string }> = {
  hero: { label: 'المقدمة والهيرو الرئيسي', kind: 'أساسي' },
  origin: { label: 'البداية — الشمس كرافت (منذ 2019)', kind: 'أساسي' },
  founder: { label: 'من هو حسام بسيوني؟', kind: 'أساسي' },
  tygos: { label: 'تايجوس (Tygos) — شركتنا التقنية', kind: 'أساسي' },
  familyHeart: { label: 'عيلة الشمساوية (الصورة الجماعية)', kind: 'أساسي' },
  ecosystem: { label: 'وحدات المنظومة', kind: 'أساسي' },
  vision: { label: 'رؤيتنا للمستقبل', kind: 'أساسي' },
  finalInvitation: { label: 'الدعوة الختامية للانضمام', kind: 'أساسي' },
};

const CTA_ACTION_OPTIONS: Array<{ value: AboutCustomSectionCtaAction; label: string }> = [
  { value: 'join_family', label: 'الانضمام لعيلة الشمساوية (فنان / ورشة)' },
  { value: 'join_supplier', label: 'التسجيل كمورد خامات' },
  { value: 'open_market', label: 'فتح سوق الشمساوية' },
  { value: 'open_suppliers_market', label: 'فتح سوق الموردين' },
  { value: 'open_calculator', label: 'فتح حاسبة التسعير المجانية' },
  { value: 'custom_url', label: 'فتح رابط مخصص' },
];

type SimpleSectionKey = 'hero' | 'origin' | 'founder' | 'tygos' | 'familyHeart' | 'ecosystem' | 'vision';

export const AdminAboutCmsEditor: React.FC<AdminAboutCmsEditorProps> = ({
  config,
  onChange,
  onSaveToCloud,
  saving = false,
}) => {
  const [openKey, setOpenKey] = useState<string>('hero');
  const [designStudioOpen, setDesignStudioOpen] = useState<boolean>(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [uploadingSlots, setUploadingSlots] = useState<Record<string, boolean>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const aboutUrl = buildStandaloneFunnelUrl('about');

  const orderedSectionIds = useMemo(() => resolveAboutSectionOrder(config), [config]);
  const hiddenSet = useMemo(() => new Set(config.hiddenSectionIds || []), [config.hiddenSectionIds]);
  const customSectionsMap = useMemo(() => {
    const map = new Map<string, AboutCustomSection>();
    for (const sec of config.customSections || []) {
      if (sec?.id) map.set(sec.id, sec);
    }
    return map;
  }, [config.customSections]);

  const handleCopyAboutUrl = async () => {
    try {
      await navigator.clipboard.writeText(aboutUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {}
  };

  /** Prepares a clean image and uploads it directly to Supabase Storage (alshams-media) */
  const prepareAndUploadImage = async (file: File, prefix: string): Promise<string> => {
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1440;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result || ''));
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.onerror = () => resolve(String(reader.result || ''));
        img.src = String(reader.result || '');
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

    if (!dataUrl) return '';
    return (await maybeUploadDataUrlToStorage(dataUrl, 'about', prefix)) || dataUrl;
  };

  const handleSingleImageUpload = async (
    slotKey: string,
    file: File,
    onDone: (url: string) => void
  ) => {
    setUploadingSlots((prev) => ({ ...prev, [slotKey]: true }));
    try {
      const url = await prepareAndUploadImage(file, slotKey);
      if (url) onDone(url);
    } finally {
      setUploadingSlots((prev) => ({ ...prev, [slotKey]: false }));
    }
  };

  const handleMultiGalleryUpload = async (
    slotKey: string,
    files: FileList,
    currentUrls: string[],
    onDone: (nextUrls: string[]) => void
  ) => {
    const fileArr = Array.from(files).slice(0, 10);
    if (fileArr.length === 0) return;
    setUploadingSlots((prev) => ({ ...prev, [slotKey]: true }));
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < fileArr.length; i++) {
        const url = await prepareAndUploadImage(fileArr[i], `${slotKey}-${i}`);
        if (url) uploaded.push(url);
      }
      if (uploaded.length > 0) {
        onDone([...currentUrls, ...uploaded]);
      }
    } finally {
      setUploadingSlots((prev) => ({ ...prev, [slotKey]: false }));
    }
  };

  const reorderSections = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    onChange((prev) => {
      const order = resolveAboutSectionOrder(prev);
      const fromIdx = order.indexOf(sourceId);
      const toIdx = order.indexOf(targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const next = [...order];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, sectionOrder: next };
    });
  };

  const moveSectionByOffset = (sectionId: string, delta: -1 | 1) => {
    onChange((prev) => {
      const order = resolveAboutSectionOrder(prev);
      const idx = order.indexOf(sectionId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= order.length) return prev;
      const next = [...order];
      const [moved] = next.splice(idx, 1);
      next.splice(nextIdx, 0, moved);
      return { ...prev, sectionOrder: next };
    });
  };

  const toggleSectionVisibility = (sectionId: string) => {
    onChange((prev) => {
      const current = new Set(prev.hiddenSectionIds || []);
      if (current.has(sectionId)) {
        current.delete(sectionId);
      } else {
        current.add(sectionId);
      }
      return { ...prev, hiddenSectionIds: Array.from(current) };
    });
  };

  const handleAddCustomSection = (insertAfterId?: string) => {
    const newId = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const count = (config.customSections || []).length + 1;
    const newSection: AboutCustomSection = {
      id: newId,
      eyebrow: `مجموعة جديدة #${count}`,
      headline: 'عنوان المجموعة الجديدة',
      headlineHighlight: '',
      subheadline: 'وصف مختصر يمهّد للفكرة الرئيسية للمجموعة.',
      bodyParagraphs: ['اكتب هنا تفاصيل المجموعة أو القصة أو الرسالة التي تريد إيصالها لزوار صفحة من نحن.'],
      bulletPoints: [],
      ctaLabel: 'انضم لعيلة الشمساوية',
      ctaAction: 'join_family',
      ctaUrl: '',
      imageUrl: '',
      galleryUrls: [],
      bgImageUrl: '',
      videos: [],
      themeStyle: 'warm',
      layoutStyle: 'split_right',
      defaultOpen: true,
    };

    onChange((prev) => {
      const currentOrder = resolveAboutSectionOrder(prev);
      const nextOrder = [...currentOrder];
      if (insertAfterId && nextOrder.includes(insertAfterId)) {
        nextOrder.splice(nextOrder.indexOf(insertAfterId) + 1, 0, newId);
      } else {
        const finalIdx = nextOrder.indexOf('finalInvitation');
        if (finalIdx >= 0) {
          nextOrder.splice(finalIdx, 0, newId);
        } else {
          nextOrder.push(newId);
        }
      }
      return {
        ...prev,
        customSections: [...(prev.customSections || []), newSection],
        sectionOrder: nextOrder,
      };
    });
    setOpenKey(newId);
  };

  const handleDuplicateCustomSection = (section: AboutCustomSection) => {
    const copyId = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const copy: AboutCustomSection = {
      ...section,
      id: copyId,
      headline: `${section.headline} (نسخة)`,
      bodyParagraphs: [...(section.bodyParagraphs || [])],
      bulletPoints: [...(section.bulletPoints || [])],
      galleryUrls: [...(section.galleryUrls || [])],
      videos: (section.videos || []).map((v, i) => ({ ...v, id: `${v.id}_c${i}` })),
    };

    onChange((prev) => {
      const order = resolveAboutSectionOrder(prev);
      const idx = order.indexOf(section.id);
      const nextOrder = [...order];
      if (idx >= 0) nextOrder.splice(idx + 1, 0, copyId);
      else nextOrder.push(copyId);
      return {
        ...prev,
        customSections: [...(prev.customSections || []), copy],
        sectionOrder: nextOrder,
      };
    });
    setOpenKey(copyId);
  };

  const handleDeleteCustomSection = (sectionId: string) => {
    onChange((prev) => ({
      ...prev,
      customSections: (prev.customSections || []).filter((s) => s.id !== sectionId),
      sectionOrder: resolveAboutSectionOrder(prev).filter((id) => id !== sectionId),
      hiddenSectionIds: (prev.hiddenSectionIds || []).filter((id) => id !== sectionId),
    }));
    if (openKey === sectionId) setOpenKey('');
  };

  const updateCustomSection = (
    sectionId: string,
    updater: (sec: AboutCustomSection) => AboutCustomSection
  ) => {
    onChange((prev) => ({
      ...prev,
      customSections: (prev.customSections || []).map((sec) =>
        sec.id === sectionId ? updater(sec) : sec
      ),
    }));
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-white dark:bg-[#081024] border border-[#D4CCBC] dark:border-[#22355E] text-xs sm:text-sm font-medium text-[#0B152B] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]';

  const labelClass = 'block text-xs font-black text-[#0B152B] dark:text-[#F7F3EA] mb-1';

  const renderSectionImageField = (
    slotKey: string,
    label: string,
    value: string | undefined,
    onSet: (url: string) => void
  ) => {
    const isBusy = Boolean(uploadingSlots[slotKey]);
    return (
      <div className="space-y-2">
        <label className={labelClass}>{label}</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            dir="ltr"
            value={value || ''}
            onChange={(e) => onSet(e.target.value)}
            placeholder="/assets/about/... أو رابط صورة مباشر"
            className={`${inputClass} flex-1 font-mono`}
          />
          <label className="px-3 py-2 rounded-xl bg-[#0B152B] hover:bg-[#162647] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap">
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 text-[#FBBF24] animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5 text-[#FBBF24]" />
            )}
            <span>{isBusy ? 'جاري الرفع...' : 'رفع صورة'}</span>
            <input
              type="file"
              accept="image/*"
              disabled={isBusy}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleSingleImageUpload(slotKey, f, onSet);
                e.target.value = '';
              }}
            />
          </label>
          {value && (
            <button
              type="button"
              onClick={() => onSet('')}
              className="px-2.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer shrink-0"
              title="مسح الصورة"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {IMAGE_PRESETS.map((preset) => (
            <button
              key={preset.url}
              type="button"
              onClick={() => onSet(preset.url)}
              className={`px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                value === preset.url
                  ? 'bg-[#EA580C] text-white border-[#EA580C]'
                  : 'bg-[#FAF6EE] dark:bg-[#132040] border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#CBD5E1] hover:border-[#EA580C]'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {value && (
          <div className="w-full max-w-xs rounded-xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] bg-[#0B152B]/5">
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="w-full h-28 object-cover"
            />
          </div>
        )}
      </div>
    );
  };

  /** Multi-photo gallery manager for every built-in and custom section */
  const renderGalleryManager = (
    slotKey: string,
    urls: string[] | undefined,
    onSetUrls: (next: string[]) => void
  ) => {
    const list = Array.isArray(urls) ? urls.filter(Boolean) : [];
    const isBusy = Boolean(uploadingSlots[slotKey]);
    const movePhoto = (idx: number, delta: -1 | 1) => {
      const target = idx + delta;
      if (target < 0 || target >= list.length) return;
      const next = [...list];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      onSetUrls(next);
    };

    return (
      <div className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#DFD2BA] dark:border-[#22355E] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-black text-[#0B152B] dark:text-[#FAF6EE]">
            <Images className="w-4 h-4 text-[#EA580C]" />
            <span>ألبوم صور إضافي داخل هذه المجموعة ({list.length})</span>
          </div>
          <label className="px-3 py-1.5 rounded-lg bg-[#0B152B] hover:bg-[#162647] text-white text-[11px] font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
            {isBusy ? (
              <Loader2 className="w-3.5 h-3.5 text-[#FBBF24] animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5 text-[#FBBF24]" />
            )}
            <span>{isBusy ? 'جاري رفع الصور...' : 'إضافة صور (متعدد)'}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={isBusy}
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleMultiGalleryUpload(slotKey, e.target.files, list, onSetUrls);
                }
                e.target.value = '';
              }}
            />
          </label>
        </div>

        {list.length === 0 ? (
          <p className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1]">
            يمكنك رفع صورة أو عدة صور إضافية لتظهر كمعرض صور أنيق داخل المجموعة (مع تكبير عند الضغط).
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
            {list.map((imgUrl, idx) => (
              <div
                key={`${imgUrl.slice(0, 32)}_${idx}`}
                className="rounded-xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#0D162E]"
              >
                <img
                  src={imgUrl}
                  alt={`صورة ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-24 object-cover"
                />
                <div className="flex items-center justify-between gap-1 p-1.5 bg-[#FAF6EE] dark:bg-[#081024]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePhoto(idx, -1)}
                      className="p-1 rounded-md border border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#FAF6EE] disabled:opacity-35 cursor-pointer"
                      title="تقديم"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === list.length - 1}
                      onClick={() => movePhoto(idx, 1)}
                      className="p-1 rounded-md border border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#FAF6EE] disabled:opacity-35 cursor-pointer"
                      title="تأخير"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSetUrls(list.filter((_, i) => i !== idx))}
                    className="p-1 rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    title="حذف الصورة"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  /** Unlimited Interactive Video Links Manager */
  const renderVideosManager = (
    videos: AboutEmbeddedVideoItem[] | undefined,
    onSetVideos: (next: AboutEmbeddedVideoItem[]) => void
  ) => {
    const list = Array.isArray(videos) ? videos : [];
    const addVideo = () => {
      onSetVideos([
        ...list,
        {
          id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: '',
          url: '',
          position: 'below',
        },
      ]);
    };
    return (
      <div className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#DFD2BA] dark:border-[#22355E] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-black text-[#EA580C]">
            <Video className="w-4 h-4" />
            <span>فيديوهات مدمجة في هذه المجموعة ({list.length}) — يوتيوب / فيسبوك / إنستجرام / تيك توك</span>
          </div>
          <button
            type="button"
            onClick={addVideo}
            className="px-3 py-1.5 rounded-lg bg-[#0B152B] hover:bg-[#162647] text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[#FBBF24]" />
            <span>إضافة فيديو</span>
          </button>
        </div>

        {list.length === 0 ? (
          <p className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1]">
            يمكنك إضافة فيديو واحد أو عدة فيديوهات وتحديد مكان كل فيديو (فوق الكلام أو أسفل الكلام) ليفتح داخل الصفحة بدون مغادرة المنظومة.
          </p>
        ) : (
          <div className="space-y-2.5">
            {list.map((vid, idx) => (
              <div
                key={vid.id}
                className="rounded-xl bg-white dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-[#0B152B] dark:text-[#FBBF24] tabular-nums">
                    فيديو #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSetVideos(
                          list.map((v) => (v.id === vid.id ? { ...v, position: 'above' } : v))
                        )
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                        vid.position === 'above'
                          ? 'bg-[#EA580C] text-white border-[#EA580C]'
                          : 'bg-[#FAF6EE] dark:bg-[#081024] border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#CBD5E1]'
                      }`}
                    >
                      فوق الكلام
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVideos(
                          list.map((v) => (v.id === vid.id ? { ...v, position: 'below' } : v))
                        )
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                        vid.position !== 'above'
                          ? 'bg-[#EA580C] text-white border-[#EA580C]'
                          : 'bg-[#FAF6EE] dark:bg-[#081024] border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#CBD5E1]'
                      }`}
                    >
                      أسفل الكلام
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetVideos(list.filter((v) => v.id !== vid.id))}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title="حذف الفيديو"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={vid.title}
                    onChange={(e) =>
                      onSetVideos(
                        list.map((v) => (v.id === vid.id ? { ...v, title: e.target.value } : v))
                      )
                    }
                    placeholder="عنوان الفيديو (اختياري)"
                    className={inputClass}
                  />
                  <input
                    type="url"
                    dir="ltr"
                    value={vid.url}
                    onChange={(e) =>
                      onSetVideos(
                        list.map((v) => (v.id === vid.id ? { ...v, url: e.target.value } : v))
                      )
                    }
                    placeholder="https://youtube.com/... أو facebook / instagram / tiktok"
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderStandardSectionFields = (key: SimpleSectionKey, extra?: React.ReactNode) => {
    const sec = config[key];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>العنوان العلوي الصغير</label>
            <input
              type="text"
              value={sec.eyebrow}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: { ...prev[key], eyebrow: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>نص الزر في نهاية المجموعة</label>
            <input
              type="text"
              value={sec.ctaLabel}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: { ...prev[key], ctaLabel: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>الهيدلاين / عنوان المجموعة</label>
            <input
              type="text"
              value={sec.headline}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: { ...prev[key], headline: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>الجزء المميّز باللون البرتقالي (اختياري)</label>
            <input
              type="text"
              value={sec.headlineHighlight || ''}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: { ...prev[key], headlineHighlight: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>العنوان الفرعي</label>
          <textarea
            rows={2}
            value={sec.subheadline}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                [key]: { ...prev[key], subheadline: e.target.value },
              }))
            }
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>فقرات الكلام (كل سطر = فقرة مستقلة)</label>
          <textarea
            rows={4}
            value={(sec.bodyParagraphs || []).join('\n')}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                [key]: {
                  ...prev[key],
                  bodyParagraphs: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                },
              }))
            }
            className={inputClass}
          />
        </div>

        {key !== 'hero' && (
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B152B] dark:text-[#FAF6EE] cursor-pointer">
            <input
              type="checkbox"
              checked={sec.defaultOpen !== false}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: { ...prev[key], defaultOpen: e.target.checked },
                }))
              }
              className="w-4 h-4 accent-[#EA580C]"
            />
            <span>المجموعة مفتوحة افتراضياً للزائر (ويقدر يطويها ويفتحها بالسهم)</span>
          </label>
        )}

        {extra}

        {renderVideosManager(sec.videos, (nextVideos) =>
          onChange((prev) => ({
            ...prev,
            [key]: { ...prev[key], videos: nextVideos },
          }))
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#E6DAC4] dark:border-[#22355E]">
          {key !== 'ecosystem' &&
            renderSectionImageField(`${key}_main`, 'الصورة الرئيسية للمجموعة', sec.imageUrl, (url) =>
              onChange((prev) => ({
                ...prev,
                [key]: { ...prev[key], imageUrl: url },
              }))
            )}
          {renderSectionImageField(
            `${key}_bg`,
            'صورة الخلفية الشفافة وراء الكلام',
            sec.bgImageUrl,
            (url) =>
              onChange((prev) => ({
                ...prev,
                [key]: { ...prev[key], bgImageUrl: url },
              }))
          )}
        </div>

        {renderGalleryManager(`${key}_gallery`, sec.galleryUrls, (nextUrls) =>
          onChange((prev) => ({
            ...prev,
            [key]: { ...prev[key], galleryUrls: nextUrls },
          }))
        )}
      </div>
    );
  };

  const renderSectionEditorBody = (sectionId: string) => {
    if (sectionId === 'hero') {
      return renderStandardSectionFields(
        'hero',
        <div>
          <label className={labelClass}>الشريط التوقيعي أسفل صورة الهيرو</label>
          <input
            type="text"
            value={config.hero.captionQuote}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                hero: { ...prev.hero, captionQuote: e.target.value },
              }))
            }
            className={inputClass}
          />
        </div>
      );
    }

    if (sectionId === 'origin') {
      return renderStandardSectionFields(
        'origin',
        <div className="space-y-3">
          <div>
            <label className={labelClass}>نقاط الملاحظات من أرض الواقع (كل سطر = نقطة)</label>
            <textarea
              rows={3}
              value={(config.origin.observations || []).join('\n')}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  origin: {
                    ...prev.origin,
                    observations: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                  },
                }))
              }
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>سؤال نقطة التحول</label>
              <input
                type="text"
                value={config.origin.turningQuestion}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    origin: { ...prev.origin, turningQuestion: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>الإجابة الختامية</label>
              <input
                type="text"
                value={config.origin.turningAnswer}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    origin: { ...prev.origin, turningAnswer: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>
        </div>
      );
    }

    if (sectionId === 'founder') {
      return renderStandardSectionFields(
        'founder',
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>الاسم</label>
              <input
                type="text"
                value={config.founder.founderName}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    founder: { ...prev.founder, founderName: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>الصفة التعريفية</label>
              <input
                type="text"
                value={config.founder.founderTitle}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    founder: { ...prev.founder, founderTitle: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>الاقتباس الشخصي</label>
            <textarea
              rows={3}
              value={config.founder.quote}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  founder: { ...prev.founder, quote: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
        </div>
      );
    }

    if (sectionId === 'tygos') {
      return renderStandardSectionFields(
        'tygos',
        <div className="space-y-3">
          <div>
            <label className={labelClass}>المجالات التي نركز عليها (كل سطر = مجال)</label>
            <textarea
              rows={3}
              value={(config.tygos.sectors || []).join('\n')}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  tygos: {
                    ...prev.tygos,
                    sectors: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                  },
                }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>الجملة الختامية</label>
            <textarea
              rows={2}
              value={config.tygos.closingLine}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  tygos: { ...prev.tygos, closingLine: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
        </div>
      );
    }

    if (sectionId === 'familyHeart') {
      return renderStandardSectionFields(
        'familyHeart',
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>الجملة التوقيعية (الجزء الأول)</label>
            <input
              type="text"
              value={config.familyHeart.monumentStatement}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  familyHeart: { ...prev.familyHeart, monumentStatement: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>الجملة التوقيعية (الجزء البرتقالي)</label>
            <input
              type="text"
              value={config.familyHeart.monumentHighlight}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  familyHeart: { ...prev.familyHeart, monumentHighlight: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
        </div>
      );
    }

    if (sectionId === 'ecosystem') {
      return renderStandardSectionFields('ecosystem');
    }

    if (sectionId === 'vision') {
      return renderStandardSectionFields(
        'vision',
        <div>
          <label className={labelClass}>أحلامنا وطموحاتنا (كل سطر = نقطة)</label>
          <textarea
            rows={4}
            value={(config.vision.dreams || []).join('\n')}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                vision: {
                  ...prev.vision,
                  dreams: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                },
              }))
            }
            className={inputClass}
          />
        </div>
      );
    }

    if (sectionId === 'finalInvitation') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>العنوان العلوي الصغير</label>
              <input
                type="text"
                value={config.finalInvitation.eyebrow}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    finalInvitation: { ...prev.finalInvitation, eyebrow: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>الهيدلاين الختامي</label>
              <input
                type="text"
                value={config.finalInvitation.headline}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    finalInvitation: { ...prev.finalInvitation, headline: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>الجزء المميّز بالبرتقالي</label>
              <input
                type="text"
                value={config.finalInvitation.headlineHighlight}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    finalInvitation: {
                      ...prev.finalInvitation,
                      headlineHighlight: e.target.value,
                    },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>فقرات النص (كل سطر = فقرة)</label>
            <textarea
              rows={3}
              value={(config.finalInvitation.bodyParagraphs || []).join('\n')}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  finalInvitation: {
                    ...prev.finalInvitation,
                    bodyParagraphs: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                  },
                }))
              }
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>زر الفنان / الورشة</label>
              <input
                type="text"
                value={config.finalInvitation.primaryCtaLabel}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    finalInvitation: { ...prev.finalInvitation, primaryCtaLabel: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>زر المورد</label>
              <input
                type="text"
                value={config.finalInvitation.supplierCtaLabel}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    finalInvitation: { ...prev.finalInvitation, supplierCtaLabel: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>زر السوق</label>
              <input
                type="text"
                value={config.finalInvitation.marketCtaLabel}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    finalInvitation: { ...prev.finalInvitation, marketCtaLabel: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>

          {renderVideosManager(config.finalInvitation.videos, (nextVideos) =>
            onChange((prev) => ({
              ...prev,
              finalInvitation: { ...prev.finalInvitation, videos: nextVideos },
            }))
          )}

          {renderGalleryManager(
            'finalInvitation_gallery',
            config.finalInvitation.galleryUrls,
            (nextUrls) =>
              onChange((prev) => ({
                ...prev,
                finalInvitation: { ...prev.finalInvitation, galleryUrls: nextUrls },
              }))
          )}
        </div>
      );
    }

    // Custom Admin-Created Group
    const customSec = customSectionsMap.get(sectionId);
    if (!customSec) return null;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>العنوان العلوي الصغير</label>
            <input
              type="text"
              value={customSec.eyebrow}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({ ...s, eyebrow: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>ستايل خلفية المجموعة</label>
            <select
              value={customSec.themeStyle || 'warm'}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({
                  ...s,
                  themeStyle: e.target.value as 'light' | 'warm' | 'dark',
                }))
              }
              className={inputClass}
            >
              <option value="light">فاتح (متناسق مع خلفية الصفحة)</option>
              <option value="warm">بيج دافئ مميز</option>
              <option value="dark">كحلي ملكي داكن (مثل قسم عيلة الشمساوية)</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>توزيع الصورة والنص</label>
            <select
              value={customSec.layoutStyle || 'split_right'}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({
                  ...s,
                  layoutStyle: e.target.value as 'split_right' | 'split_left' | 'centered',
                }))
              }
              className={inputClass}
            >
              <option value="split_right">النص يمين + الصورة يسار</option>
              <option value="split_left">الصورة يمين + النص يسار</option>
              <option value="centered">عمود متمركز عريض</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>الهيدلاين / عنوان المجموعة</label>
            <input
              type="text"
              value={customSec.headline}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({ ...s, headline: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>الجزء المميّز باللون البرتقالي (اختياري)</label>
            <input
              type="text"
              value={customSec.headlineHighlight || ''}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({
                  ...s,
                  headlineHighlight: e.target.value,
                }))
              }
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>العنوان الفرعي</label>
          <textarea
            rows={2}
            value={customSec.subheadline}
            onChange={(e) =>
              updateCustomSection(sectionId, (s) => ({ ...s, subheadline: e.target.value }))
            }
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>فقرات الكلام (كل سطر = فقرة)</label>
          <textarea
            rows={4}
            value={(customSec.bodyParagraphs || []).join('\n')}
            onChange={(e) =>
              updateCustomSection(sectionId, (s) => ({
                ...s,
                bodyParagraphs: e.target.value.split('\n').filter((l) => l.trim().length > 0),
              }))
            }
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>نقاط بارزة داخل المجموعة (اختياري — كل سطر = نقطة)</label>
          <textarea
            rows={3}
            value={(customSec.bulletPoints || []).join('\n')}
            onChange={(e) =>
              updateCustomSection(sectionId, (s) => ({
                ...s,
                bulletPoints: e.target.value.split('\n').filter((l) => l.trim().length > 0),
              }))
            }
            placeholder="مثال: دعم فني مباشر لكل ورشة..."
            className={inputClass}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>نص الزر (اتركه فارغاً لإخفاء الزر)</label>
            <input
              type="text"
              value={customSec.ctaLabel || ''}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({ ...s, ctaLabel: e.target.value }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>وظيفة الزر</label>
            <select
              value={customSec.ctaAction || 'join_family'}
              onChange={(e) =>
                updateCustomSection(sectionId, (s) => ({
                  ...s,
                  ctaAction: e.target.value as AboutCustomSectionCtaAction,
                }))
              }
              className={inputClass}
            >
              {CTA_ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
          {customSec.ctaAction === 'custom_url' && (
            <div>
              <label className={labelClass}>الرابط المخصص</label>
              <input
                type="url"
                dir="ltr"
                value={customSec.ctaUrl || ''}
                onChange={(e) =>
                  updateCustomSection(sectionId, (s) => ({ ...s, ctaUrl: e.target.value }))
                }
                placeholder="https://..."
                className={`${inputClass} font-mono`}
              />
            </div>
          )}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B152B] dark:text-[#FAF6EE] cursor-pointer">
          <input
            type="checkbox"
            checked={customSec.defaultOpen !== false}
            onChange={(e) =>
              updateCustomSection(sectionId, (s) => ({ ...s, defaultOpen: e.target.checked }))
            }
            className="w-4 h-4 accent-[#EA580C]"
          />
          <span>المجموعة مفتوحة افتراضياً للزائر</span>
        </label>

        {renderVideosManager(customSec.videos, (nextVideos) =>
          updateCustomSection(sectionId, (s) => ({ ...s, videos: nextVideos }))
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#E6DAC4] dark:border-[#22355E]">
          {renderSectionImageField(
            `${sectionId}_main`,
            'الصورة الرئيسية للمجموعة',
            customSec.imageUrl,
            (url) => updateCustomSection(sectionId, (s) => ({ ...s, imageUrl: url }))
          )}
          {renderSectionImageField(
            `${sectionId}_bg`,
            'صورة الخلفية الشفافة وراء الكلام',
            customSec.bgImageUrl,
            (url) => updateCustomSection(sectionId, (s) => ({ ...s, bgImageUrl: url }))
          )}
        </div>

        {renderGalleryManager(`${sectionId}_gallery`, customSec.galleryUrls, (nextUrls) =>
          updateCustomSection(sectionId, (s) => ({ ...s, galleryUrls: nextUrls }))
        )}
      </div>
    );
  };

  const getSectionTitleInfo = (sectionId: string) => {
    const customSec = customSectionsMap.get(sectionId);
    if (customSec) {
      return {
        label: customSec.headline || 'مجموعة مخصصة',
        subtitle: customSec.eyebrow || 'مجموعة مضافة يدوياً',
        isCustom: true,
      };
    }
    const meta = BUILTIN_SECTION_META[sectionId] || { label: sectionId, kind: 'أساسي' };
    let preview = '';
    if (sectionId === 'finalInvitation') {
      preview = config.finalInvitation.headline;
    } else if (sectionId === 'founder') {
      preview = `${config.founder.headline} · ${config.founder.founderName}`;
    } else if (sectionId in config) {
      preview = (config[sectionId as SimpleSectionKey]?.headline || '').trim();
    }
    return {
      label: meta.label,
      subtitle: preview || meta.kind,
      isCustom: false,
    };
  };

  return (
    <div className="space-y-5">
      {/* شريط الرابط المباشر + الحفظ والنشر الفوري */}
      <div className="rounded-2xl bg-[#0B152B] text-[#FAF6EE] border border-[#EA580C]/40 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-black text-[#F97316]">
            <HandHeart className="w-4 h-4" />
            <span>لوحة التحكم الكاملة في صفحة «من نحن — حكاية الشمساوية»</span>
          </div>
          <p className="text-xs sm:text-sm font-mono text-[#FAF6EE] break-all" dir="ltr">
            {aboutUrl}
          </p>
          <p className="text-[11px] font-medium text-[#E2E8F0]">
            عدّل أي هيدلاين أو نص، ارفع صور وألبومات وفيديوهات، أضف مجموعات جديدة، واسحب وأفلت لتبديل ترتيب المجموعات بحرية كاملة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onSaveToCloud && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSaveToCloud()}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'جاري النشر...' : 'حفظ ونشر للجميع'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyAboutUrl}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
              copiedUrl ? 'bg-emerald-600 text-white' : 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
            }`}
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'تم النسخ' : 'نسخ الرابط'}</span>
          </button>

          <a
            href={aboutUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح الصفحة</span>
          </a>

          <button
            type="button"
            onClick={() =>
              onChange(() => ({
                ...DEFAULT_ABOUT_PAGE_CMS,
                sectionOrder: [...DEFAULT_ABOUT_SECTION_ORDER],
                hiddenSectionIds: [],
                customSections: [],
              }))
            }
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-600/80 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
        </div>
      </div>

      {/* 1. استوديو التصميم العام والخطوط والألوان وبطاقة المشاركة OG */}
      <div className="rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] overflow-hidden">
        <button
          type="button"
          onClick={() => setDesignStudioOpen((v) => !v)}
          className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-right hover:bg-[#FAF6EE]/80 dark:hover:bg-[#132040]/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C]/12 text-[#EA580C] flex items-center justify-center shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-[#0B152B] dark:text-[#FAF6EE] truncate">
                الهوية العامة للصفحة (السمات، الخطوط، الألوان، شفافية الخلفية، وبطاقة واتساب OG)
              </h3>
              <p className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] truncate">
                عنوان السطر الأول: {config.pageHeaderTitle || 'حكاية الشمساوية'} · شفافية الخلفية: {config.colors.bgImageOpacity}%
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#0B152B] dark:text-[#FBBF24] shrink-0 transition-transform duration-200 ${
              designStudioOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {designStudioOpen && (
          <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-[#E6DAC4] dark:border-[#22355E] space-y-5">
            <div>
              <label className={labelClass}>عنوان السطر الأول في الصفحة (افتراضياً: حكاية الشمساوية)</label>
              <input
                type="text"
                value={config.pageHeaderTitle || 'حكاية الشمساوية'}
                onChange={(e) =>
                  onChange((prev) => ({ ...prev, pageHeaderTitle: e.target.value }))
                }
                className={inputClass}
              />
            </div>

            <div className="space-y-2">
              <label className={labelClass}>اختر سمة لونية جاهزة بضغطة واحدة</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {QUICK_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        themePreset: preset.id,
                        colors: {
                          ...prev.colors,
                          navyHeadline: preset.navyHeadline,
                          bodyInk: preset.bodyInk,
                          accentOrange: preset.accentOrange,
                          beigeBg: preset.beigeBg,
                        },
                      }))
                    }
                    className={`p-2.5 rounded-xl border text-right transition cursor-pointer ${
                      config.themePreset === preset.id
                        ? 'border-[#EA580C] ring-2 ring-[#EA580C]/25 bg-[#FAF6EE] dark:bg-[#132040]'
                        : 'border-[#D4CCBC] dark:border-[#22355E] bg-white dark:bg-[#081024] hover:border-[#EA580C]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 mb-1.5">
                      {[preset.beigeBg, preset.navyHeadline, preset.accentOrange].map((c, idx) => (
                        <span
                          key={idx}
                          className="w-4 h-4 rounded-full border border-black/15"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <p className="text-[11px] font-black text-[#0B152B] dark:text-[#FAF6EE]">
                      {preset.label}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-black text-[#EA580C]">
                <Type className="w-4 h-4" />
                <span>خطوط الصفحة (العناوين والفقرات)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>خط العناوين</label>
                  <select
                    value={config.typography?.headingFont || 'Cairo'}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        typography: {
                          headingFont: e.target.value,
                          bodyFont: prev.typography?.bodyFont || 'Cairo',
                          headingScale: prev.typography?.headingScale || 1,
                          bodyScale: prev.typography?.bodyScale || 1,
                        },
                      }))
                    }
                    className={inputClass}
                  >
                    {ARABIC_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.labelAr} — {f.styleAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>خط النصوص والفقرات</label>
                  <select
                    value={config.typography?.bodyFont || 'Cairo'}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        typography: {
                          headingFont: prev.typography?.headingFont || 'Cairo',
                          bodyFont: e.target.value,
                          headingScale: prev.typography?.headingScale || 1,
                          bodyScale: prev.typography?.bodyScale || 1,
                        },
                      }))
                    }
                    className={inputClass}
                  >
                    {ARABIC_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.labelAr} — {f.styleAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: 'navyHeadline' as const, label: 'لون العناوين (كحلي)' },
                { key: 'bodyInk' as const, label: 'لون الكتابة (أسود)' },
                { key: 'accentOrange' as const, label: 'اللون المميّز (برتقالي)' },
                { key: 'beigeBg' as const, label: 'لون خلفية الصفحة' },
              ].map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#D4CCBC] dark:border-[#22355E] p-3 space-y-2"
                >
                  <label className="block text-[11px] font-black text-[#0B152B] dark:text-[#FAF6EE]">
                    {item.label}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={config.colors[item.key]}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          colors: { ...prev.colors, [item.key]: e.target.value },
                        }))
                      }
                      className="w-9 h-9 rounded-lg border-0 cursor-pointer bg-transparent"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={config.colors[item.key]}
                      onChange={(e) =>
                        onChange((prev) => ({
                          ...prev,
                          colors: { ...prev.colors, [item.key]: e.target.value },
                        }))
                      }
                      className={`${inputClass} font-mono text-xs`}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#D4CCBC] dark:border-[#22355E] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-[#0B152B] dark:text-[#FAF6EE]">
                  درجة وضوح الصور الشفافة وراء الكلام (0% مخفية — 65% قوية)
                </label>
                <span className="text-xs font-mono font-black text-[#EA580C] tabular-nums">
                  {config.colors.bgImageOpacity}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={65}
                step={1}
                value={config.colors.bgImageOpacity}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    colors: { ...prev.colors, bgImageOpacity: Number(e.target.value) },
                  }))
                }
                className="w-full accent-[#EA580C]"
              />
              <div
                className="relative rounded-xl overflow-hidden border border-[#DFD2BA] p-4"
                style={{ backgroundColor: config.colors.beigeBg }}
              >
                <img
                  src={config.hero.bgImageUrl || '/assets/about/hero-family.jpg'}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  style={{ opacity: (config.colors.bgImageOpacity ?? 24) / 100 }}
                />
                <div className="relative z-10 space-y-1">
                  <p className="text-sm font-black" style={{ color: config.colors.navyHeadline }}>
                    معاينة فورية: هكذا يظهر العنوان فوق الصورة الشفافة
                  </p>
                  <p className="text-xs font-semibold" style={{ color: config.colors.bodyInk }}>
                    والكتابة واضحة ومقروءة بسهولة مع بروز تفاصيل الصورة الهادئة في الخلفية.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E6DAC4] dark:border-[#22355E] space-y-3">
              <div className="flex items-center gap-2 text-xs font-black text-[#EA580C]">
                <Share2 className="w-4 h-4" />
                <span>بطاقة مشاركة الرابط على واتساب وفيسبوك (OG)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>عنوان الرابط عند المشاركة</label>
                  <input
                    type="text"
                    value={config.og.title}
                    onChange={(e) =>
                      onChange((prev) => ({ ...prev, og: { ...prev.og, title: e.target.value } }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>وصف الرابط عند المشاركة</label>
                  <input
                    type="text"
                    value={config.og.description}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        og: { ...prev.og, description: e.target.value },
                      }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>
              {renderSectionImageField(
                'og_image',
                'صورة بطاقة الرابط للواتساب والسوشيال',
                config.og.imageUrl,
                (url) => onChange((prev) => ({ ...prev, og: { ...prev.og, imageUrl: url } }))
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. شريط إدارة وترتيب المجموعات بالسحب والإفلات + إضافة مجموعة جديدة */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-sm font-black text-[#0B152B] dark:text-[#FAF6EE]">
            <Layers className="w-4 h-4 text-[#EA580C]" />
            <span>مجموعات وأقسام الصفحة ({orderedSectionIds.length}) — اسحب وأفلت لتغيير الترتيب</span>
          </div>
          <p className="text-xs text-[#475569] dark:text-[#94A3B8]">
            امسك أي مجموعة من مقبض السحب (أو استخدم أسهم ↑ ↓ على الموبايل) لتقديمها أو تأخيرها، وافتح أي مجموعة لتعديل الهيدلاين والنصوص والصور والفيديوهات.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleAddCustomSection()}
          className="px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer transition whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مجموعة جديدة</span>
        </button>
      </div>

      {/* 3. القائمة الموحّدة القابلة للسحب والإفلات لجميع المجموعات (الأساسية + المضافة) */}
      <div className="space-y-3">
        {orderedSectionIds.map((sectionId, idx) => {
          const info = getSectionTitleInfo(sectionId);
          const isOpen = openKey === sectionId;
          const isHidden = hiddenSet.has(sectionId);
          const isDragging = draggingId === sectionId;
          const isDragOver = dragOverId === sectionId && draggingId !== sectionId;
          const customSec = customSectionsMap.get(sectionId);

          return (
            <div
              key={sectionId}
              draggable
              onDragStart={(e) => {
                setDraggingId(sectionId);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', sectionId);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverId !== sectionId) setDragOverId(sectionId);
              }}
              onDragLeave={() => {
                if (dragOverId === sectionId) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const droppedId = draggingId || e.dataTransfer.getData('text/plain');
                reorderSections(droppedId, sectionId);
                setDraggingId(null);
                setDragOverId(null);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setDragOverId(null);
              }}
              className={`rounded-2xl border transition-all overflow-hidden ${
                isDragOver
                  ? 'border-[#EA580C] ring-2 ring-[#EA580C]/35 bg-[#FFF7ED] dark:bg-[#172544]'
                  : isHidden
                  ? 'border-dashed border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0A1224] opacity-75'
                  : 'border-[#D4CCBC] dark:border-[#22355E] bg-[#FFFDF8] dark:bg-[#0D162E]'
              } ${isDragging ? 'opacity-50 scale-[0.99]' : ''}`}
            >
              {/* رأس المجموعة مع مقبض السحب + أزرار الترتيب + الإظهار/الإخفاء + النسخ/الحذف */}
              <div className="px-3 sm:px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <div
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#EA580C] hover:bg-[#FAF6EE] dark:hover:bg-[#132040] cursor-grab active:cursor-grabbing shrink-0"
                    title="اسحب وأفلت لتغيير ترتيب المجموعة"
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>

                  <span className="text-xs font-mono font-black text-[#EA580C] tabular-nums shrink-0 w-6 text-center">
                    {String(idx + 1).padStart(2, '0')}
                  </span>

                  <button
                    type="button"
                    onClick={() => setOpenKey((prev) => (prev === sectionId ? '' : sectionId))}
                    className="flex-1 min-w-0 text-right cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-sm font-black text-[#0B152B] dark:text-[#FAF6EE]">
                      <span className="truncate">{info.label}</span>
                      <span className="text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] shrink-0">
                        · {info.isCustom ? 'مجموعة مضافة' : 'مجموعة أساسية'}
                        {isHidden ? ' · مخفية' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#475569] dark:text-[#CBD5E1] truncate mt-0.5">
                      {info.subtitle}
                    </p>
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSectionByOffset(sectionId, -1)}
                    className="w-8 h-8 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center text-[#0B152B] dark:text-[#FAF6EE] hover:border-[#EA580C] disabled:opacity-30 cursor-pointer"
                    title="تحريك للأعلى"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === orderedSectionIds.length - 1}
                    onClick={() => moveSectionByOffset(sectionId, 1)}
                    className="w-8 h-8 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center text-[#0B152B] dark:text-[#FAF6EE] hover:border-[#EA580C] disabled:opacity-30 cursor-pointer"
                    title="تحريك للأسفل"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSectionVisibility(sectionId)}
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition ${
                      isHidden
                        ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                        : 'border-[#D4CCBC] dark:border-[#22355E] text-[#0B152B] dark:text-[#FAF6EE] hover:border-[#EA580C]'
                    }`}
                    title={isHidden ? 'إظهار المجموعة للزوار' : 'إخفاء المجموعة مؤقتاً'}
                  >
                    {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>

                  {customSec && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDuplicateCustomSection(customSec)}
                        className="w-8 h-8 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center text-[#0B152B] dark:text-[#FAF6EE] hover:border-[#EA580C] cursor-pointer"
                        title="تكرار المجموعة"
                      >
                        <CopyPlus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomSection(sectionId)}
                        className="w-8 h-8 rounded-lg border border-rose-300 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        title="حذف المجموعة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => setOpenKey((prev) => (prev === sectionId ? '' : sectionId))}
                    className="w-8 h-8 rounded-lg bg-[#FAF6EE] dark:bg-[#132040] border border-[#D4CCBC] dark:border-[#22355E] flex items-center justify-center text-[#0B152B] dark:text-[#FBBF24] cursor-pointer"
                    title={isOpen ? 'طي المحرر' : 'فتح المحرر'}
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {isOpen && (
                <div className="px-4 sm:px-5 pb-5 pt-3 border-t border-[#E6DAC4] dark:border-[#22355E] space-y-4">
                  {renderSectionEditorBody(sectionId)}

                  <div className="pt-3 border-t border-[#E6DAC4] dark:border-[#22355E] flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddCustomSection(sectionId)}
                      className="px-3 py-1.5 rounded-lg border border-[#D4CCBC] dark:border-[#22355E] hover:border-[#EA580C] text-xs font-bold text-[#0B152B] dark:text-[#FAF6EE] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>إضافة مجموعة جديدة بعد هذه المجموعة</span>
                    </button>

                    {onSaveToCloud && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void onSaveToCloud()}
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        <span>حفظ ونشر التعديلات</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* زر إضافة مجموعة جديدة في الأسفل + حفظ */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={() => handleAddCustomSection()}
          className="px-4 py-2.5 rounded-xl bg-[#0B152B] hover:bg-[#162647] text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <ImageIcon className="w-4 h-4 text-[#FBBF24]" />
          <span>+ إضافة مجموعة جديدة لصفحة من نحن</span>
        </button>

        {onSaveToCloud && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSaveToCloud()}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-2 shadow-sm cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>{saving ? 'جاري النشر...' : 'حفظ ونشر كل تعديلات صفحة من نحن'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
