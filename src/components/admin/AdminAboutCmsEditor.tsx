import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  HandHeart,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Share2,
  Upload,
} from 'lucide-react';
import { AboutPageCmsConfig, DEFAULT_ABOUT_PAGE_CMS } from '../../types/landingCms';
import { buildStandaloneFunnelUrl } from '../../data/packageFunnels';

interface AdminAboutCmsEditorProps {
  config: AboutPageCmsConfig;
  onChange: (updater: (prev: AboutPageCmsConfig) => AboutPageCmsConfig) => void;
}

const IMAGE_PRESETS = [
  { label: 'صورة العيلة واللافتة (OG + القسم الخامس)', url: '/assets/about/family-group-og.png' },
  { label: 'صورة المهندس حسام الفردية (القسم الثالث)', url: '/assets/about/founder-hossam-portrait.jpg' },
  { label: 'غلاف الهيرو — فنانين وحرفيين مصريين', url: '/assets/about/hero-family.jpg' },
  { label: 'بداية الشمس كرافت — الورشة المصرية', url: '/assets/about/shams-craft-origin.jpg' },
  { label: 'تايجوس — التكنولوجيا لخدمة الحرف', url: '/assets/about/tygos-craft-tech.jpg' },
  { label: 'رؤية المستقبل — القاهرة والعالم العربي', url: '/assets/about/future-vision.jpg' },
];

export const AdminAboutCmsEditor: React.FC<AdminAboutCmsEditorProps> = ({
  config,
  onChange,
}) => {
  const [openKey, setOpenKey] = useState<string>('colors_og');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const aboutUrl = buildStandaloneFunnelUrl('about');

  const handleCopyAboutUrl = async () => {
    try {
      await navigator.clipboard.writeText(aboutUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {}
  };

  const handleImageFileUpload = (
    file: File,
    onDone: (dataUrl: string) => void
  ) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          onDone(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onDone(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const toggleCard = (key: string) => {
    setOpenKey((prev) => (prev === key ? '' : key));
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-white dark:bg-[#081024] border border-[#D4CCBC] dark:border-[#22355E] text-xs sm:text-sm font-medium text-[#0B152B] dark:text-[#F7F3EA] focus:outline-none focus:border-[#EA580C]';

  const labelClass = 'block text-xs font-black text-[#0B152B] dark:text-[#F7F3EA] mb-1';

  const renderSectionImageField = (
    label: string,
    value: string | undefined,
    onSet: (url: string) => void
  ) => (
    <div className="space-y-2">
      <label className={labelClass}>{label}</label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          dir="ltr"
          value={value || ''}
          onChange={(e) => onSet(e.target.value)}
          placeholder="/assets/about/..."
          className={`${inputClass} flex-1 font-mono`}
        />
        <label className="px-3 py-2 rounded-xl bg-[#0B152B] hover:bg-[#162647] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
          <Upload className="w-3.5 h-3.5 text-[#FBBF24]" />
          <span>رفع صورة</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImageFileUpload(f, onSet);
              e.target.value = '';
            }}
          />
        </label>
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
        <div className="w-full max-w-xs rounded-xl overflow-hidden border border-[#D4CCBC] dark:border-[#22355E]">
          <img src={value} alt={label} className="w-full h-32 object-cover" />
        </div>
      )}
    </div>
  );

  const renderAccordionBlock = (
    id: string,
    title: string,
    subtitle: string,
    icon: React.ReactNode,
    children: React.ReactNode
  ) => {
    const isOpen = openKey === id;
    return (
      <div className="rounded-2xl bg-[#FFFDF8] dark:bg-[#0D162E] border border-[#D4CCBC] dark:border-[#22355E] overflow-hidden">
        <button
          type="button"
          onClick={() => toggleCard(id)}
          className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-right hover:bg-[#FAF6EE]/80 dark:hover:bg-[#132040]/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EA580C]/12 text-[#EA580C] flex items-center justify-center shrink-0">
              {icon}
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-[#0B152B] dark:text-[#FAF6EE] truncate">
                {title}
              </h3>
              <p className="text-[11px] font-medium text-[#334155] dark:text-[#CBD5E1] truncate">
                {subtitle}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[#0B152B] dark:text-[#FBBF24] shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
        {isOpen && (
          <div className="px-4 sm:px-5 pb-5 pt-2 border-t border-[#E6DAC4] dark:border-[#22355E] space-y-4">
            {children}
          </div>
        )}
      </div>
    );
  };

  type SimpleSectionKey = 'hero' | 'origin' | 'founder' | 'tygos' | 'familyHeart' | 'ecosystem' | 'vision';

  const renderStandardSectionFields = (
    key: SimpleSectionKey,
    extra?: React.ReactNode
  ) => {
    const sec = config[key];
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>العنوان العلوي الصغير (Eyebrow)</label>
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
            <label className={labelClass}>نص زر الدعوة والتسجيل أسفل القسم</label>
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
            <label className={labelClass}>العنوان الرئيسي للقسم (Headline)</label>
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
          {'headlineHighlight' in sec && (
            <div>
              <label className={labelClass}>الجزء المميّز باللون البرتقالي</label>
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
          )}
        </div>

        <div>
          <label className={labelClass}>العنوان الفرعي تحت الهيدلاين</label>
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
          <label className={labelClass}>فقرات النص الأساسية (كل سطر = فقرة)</label>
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

        <div className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#E6DAC4] dark:border-[#22355E] p-3.5 space-y-3">
          <p className="text-xs font-black text-[#EA580C]">
            محتوى القائمة القابلة للفتح والإغلاق (السهم) في هذا القسم:
          </p>
          <div>
            <label className={labelClass}>عنوان زر الفتح والإغلاق</label>
            <input
              type="text"
              value={sec.moreTitle}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: { ...prev[key], moreTitle: e.target.value },
                }))
              }
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>التفاصيل الإضافية داخل القائمة (كل سطر = نقطة)</label>
            <textarea
              rows={3}
              value={(sec.moreDetails || []).join('\n')}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  [key]: {
                    ...prev[key],
                    moreDetails: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                  },
                }))
              }
              className={inputClass}
            />
          </div>
        </div>

        {extra}

        {key !== 'ecosystem' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#E6DAC4] dark:border-[#22355E]">
            {renderSectionImageField('الصورة الرئيسية للقسم', sec.imageUrl, (url) =>
              onChange((prev) => ({
                ...prev,
                [key]: { ...prev[key], imageUrl: url },
              }))
            )}
            {renderSectionImageField('صورة الخلفية الشفافة وراء النص (اختياري)', sec.bgImageUrl, (url) =>
              onChange((prev) => ({
                ...prev,
                [key]: { ...prev[key], bgImageUrl: url },
              }))
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* شريط الرابط المباشر لصفحة من نحن */}
      <div className="rounded-2xl bg-[#0B152B] text-[#FAF6EE] border border-[#EA580C]/40 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs font-black text-[#F97316]">
            <HandHeart className="w-4 h-4" />
            <span>الرابط المباشر لصفحة «من نحن — حكاية عيلة الشمساوية»</span>
          </div>
          <p className="text-xs sm:text-sm font-mono text-[#FAF6EE] break-all" dir="ltr">
            {aboutUrl}
          </p>
          <p className="text-[11px] font-medium text-[#E2E8F0]">
            صورة الرابط على واتساب وفيسبوك: الصورة الجماعية مع لافتة العيلة (وليست الصورة الفردية). بعد أي تعديل هنا اضغط «حفظ ونشر للجميع» بالأعلى.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyAboutUrl}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition ${
              copiedUrl
                ? 'bg-emerald-600 text-white'
                : 'bg-[#EA580C] hover:bg-[#C2410C] text-white'
            }`}
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'تم النسخ ✓' : 'نسخ رابط من نحن'}</span>
          </button>

          <a
            href={aboutUrl}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-black inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>فتح الصفحة</span>
          </a>

          <button
            type="button"
            onClick={() => onChange(() => ({ ...DEFAULT_ABOUT_PAGE_CMS }))}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-rose-600/80 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
        </div>
      </div>

      {/* 1. الألوان وشفافية الخلفية وصورة رابط المشاركة */}
      {renderAccordionBlock(
        'colors_og',
        'الألوان وشفافية الصور الخلفية وبطاقة المشاركة (OG)',
        'تحكم في لون العنوان الكحلي ولون النص الأسود وشفافية الصور وراء الكلام وصورة رابط الواتساب',
        <Palette className="w-4 h-4" />,
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { key: 'navyHeadline' as const, label: 'لون العناوين (كحلي)' },
              { key: 'bodyInk' as const, label: 'لون الكتابة (أسود واضح)' },
              { key: 'accentOrange' as const, label: 'اللون المميّز (برتقالي)' },
              { key: 'beigeBg' as const, label: 'لون خلفية الصفحة (بيج)' },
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

          <div className="rounded-xl bg-[#FAF6EE] dark:bg-[#081024] border border-[#D4CCBC] dark:border-[#22355E] p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-[#0B152B] dark:text-[#FAF6EE]">
                شفافية الصور الخلفية وراء النصوص (0% مخفية — 30% أوضح)
              </label>
              <span className="text-xs font-mono font-black text-[#EA580C]">
                {config.colors.bgImageOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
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
          </div>

          <div className="pt-3 border-t border-[#E6DAC4] dark:border-[#22355E] space-y-3">
            <div className="flex items-center gap-2 text-xs font-black text-[#EA580C]">
              <Share2 className="w-4 h-4" />
              <span>بطاقة مشاركة الرابط على واتساب وفيسبوك (OpenGraph)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>عنوان الرابط عند المشاركة</label>
                <input
                  type="text"
                  value={config.og.title}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      og: { ...prev.og, title: e.target.value },
                    }))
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
              'صورة الرابط (يُفضّل الصورة الجماعية /assets/about/family-group-og.png)',
              config.og.imageUrl,
              (url) =>
                onChange((prev) => ({
                  ...prev,
                  og: { ...prev.og, imageUrl: url },
                }))
            )}
          </div>
        </div>
      )}

      {/* الأقسام الثمانية لصفحة من نحن */}
      {renderAccordionBlock(
        'sec_hero',
        'القسم ١: بداية الحكاية (الهيرو)',
        config.hero.headline,
        <ImageIcon className="w-4 h-4" />,
        renderStandardSectionFields(
          'hero',
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>زر التمرير الثانوي</label>
              <input
                type="text"
                value={config.hero.secondaryCtaLabel}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    hero: { ...prev.hero, secondaryCtaLabel: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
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
          </div>
        )
      )}

      {renderAccordionBlock(
        'sec_origin',
        'القسم ٢: البداية — الشمس كرافت (منذ 2019)',
        config.origin.headline,
        <ImageIcon className="w-4 h-4" />,
        renderStandardSectionFields(
          'origin',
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
        )
      )}

      {renderAccordionBlock(
        'sec_founder',
        'القسم ٣: صاحب الرؤية — المهندس حسام بسيوني (الصورة الفردية)',
        config.founder.founderName,
        <ImageIcon className="w-4 h-4" />,
        renderStandardSectionFields(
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
              <label className={labelClass}>الاقتباس الشخصي للمهندس حسام</label>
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
        )
      )}

      {renderAccordionBlock(
        'sec_tygos',
        'القسم ٤: تايجوس (Tygos) — التكنولوجيا لخدمة الرؤية',
        config.tygos.headline,
        <ImageIcon className="w-4 h-4" />,
        renderStandardSectionFields(
          'tygos',
          <div>
            <label className={labelClass}>الجملة الختامية لفلسفة تايجوس</label>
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
        )
      )}

      {renderAccordionBlock(
        'sec_family',
        'القسم ٥: القلب الحقيقي — عيلة الشمساوية (الصورة الجماعية واللافتة)',
        config.familyHeart.headline,
        <HandHeart className="w-4 h-4" />,
        renderStandardSectionFields(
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
        )
      )}

      {renderAccordionBlock(
        'sec_ecosystem',
        'القسم ٦: عيلتنا بتكبر بإيه؟ (وحدات المنظومة)',
        config.ecosystem.headline,
        <ImageIcon className="w-4 h-4" />,
        renderStandardSectionFields('ecosystem')
      )}

      {renderAccordionBlock(
        'sec_vision',
        'القسم ٧: رؤيتنا للمستقبل',
        config.vision.headline,
        <ImageIcon className="w-4 h-4" />,
        renderStandardSectionFields(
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
        )
      )}

      {renderAccordionBlock(
        'sec_final',
        'القسم ٨: الدعوة الختامية للانضمام للعيلة',
        config.finalInvitation.headline,
        <HandHeart className="w-4 h-4" />,
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>العنوان الختامي</label>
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
                    finalInvitation: { ...prev.finalInvitation, headlineHighlight: e.target.value },
                  }))
                }
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>نص الدعوة الختامية (كل سطر = فقرة)</label>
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
              <label className={labelClass}>نص زر انضمام الفنان/الورشة</label>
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
              <label className={labelClass}>نص زر انضمام المورد</label>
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
              <label className={labelClass}>نص زر تصفح السوق</label>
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
        </div>
      )}
    </div>
  );
};
