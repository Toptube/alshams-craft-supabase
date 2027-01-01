/**
 * Cloudflare Worker Edge Entrypoint + Built-in Native Edge API Engine for Al-Shamsawiyah (alshamsawya)
 *
 * - Serves all static assets & clean SPA routes directly from Cloudflare Workers Static Assets (`env.ASSETS`).
 * - If an external `BACKEND_API_ORIGIN` (different from this Worker's own host) is configured, proxies `/api/*` & `/ws/*` to it.
 * - Otherwise (default — ZERO external server or Render needed!), runs Al-Shamsawiyah's core APIs natively on Cloudflare Edge
 *   using the Variables & Secrets configured directly in Cloudflare Workers (Supabase, Groq, Taygos, Fanar, Ollama, Gemini):
 *   • Shamousa & Falcon AI Chat with Live Two-Way Shared Knowledge Channel (`ai_global_memory` + `__SHAMOUSA_KNOWLEDGE_STORE_V2__`)
 *   • Strict Al-Shamsawiyah / Eng. Hossam Bassiouny Identity Lock (Zero OpenAI/vendor leaks)
 *   • Native Studio Egyptian Human Voices (`POST /api/tts/free` via Gemini TTS cascade -> 24kHz WAV)
 *   • Native Voice Mic Dictation (`POST /api/ai/transcribe-audio` via Groq Whisper + Gemini Audio fallback)
 *   • Native Falcon Vision & Falcon Image Studio (`POST /api/ai/analyze-image`, `POST /api/ai/falcon-studio`)
 *   • Native Supabase REST public & auth routes
 */

import {
  UNIFIED_CATEGORIES,
  UNIT_CHAINS,
  FIXED_UNIT_CONVERSIONS,
  SEEDED_BRANDS,
  SEEDED_UNIFIED_MASTERS,
  SEEDED_UNIFIED_SPECS,
  SEEDED_UNIFIED_ALIASES,
  generateNextMasterCode,
  generateNextSpecCode,
  generateNextAliasCode,
  generateNextBrandCode,
  type UnifiedCategoryPrefix,
  type UnifiedMaterialMaster,
  type UnifiedMaterialSpec,
  type UnifiedMaterialAlias,
  type UnifiedBrandRecord,
  type UnifiedMaterialNotification,
  type MemberMaterialCustomization,
} from './src/registry/unifiedMaterialsRegistry';
import {
  getDefaultMarketBasePrice,
  getDefaultBrandPrices,
  computeTrimmedMarketAverage,
} from './src/utils/unifiedMarketPricing';
import { handleExtraEdgeApiRoutes } from './cloudflare-extra-routes';
import { handleParityEdgeApiRoutes } from './cloudflare-parity-routes';

interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface CloudflareEnv {
  ASSETS: AssetsFetcher;
  BACKEND_API_ORIGIN?: string;
  // Supabase
  VITE_SUPABASE_URL?: string;
  SUPABASE_URL?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  // AI Chat / Image Providers
  GROQ_API_KEY?: string;
  GROQ_API_KEY_SECONDARY?: string;
  GROQ_MODEL?: string;
  TAYGOS_API_KEY?: string;
  TAYGOS_API_URL?: string;
  FANAR_API_KEY?: string;
  FANAR_MODEL?: string;
  OLLAMA_API_KEY?: string;
  // Gemini Keys (Chat, Vision, Studio Egyptian TTS)
  GEMINI_API_KEY?: string;
  GEMINI_API_KEY_SHAMOUSA?: string;
  SHAMOUSA_GEMINI_API_KEY?: string;
  GEMINI_API_KEY_FALCON_CHAT?: string;
  FALCON_CHAT_GEMINI_API_KEY?: string;
  GEMINI_API_KEY_FALCON_VISION?: string;
  FALCON_VISION_GEMINI_API_KEY?: string;
  GEMINI_API_KEY_FALCON?: string;
  FALCON_GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  FALCON_DAILY_LIMIT?: string;
  SHAMOUSA_DAILY_LIMIT?: string;
  // Optional Web Push VAPID & Android TWA overrides
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  VAPID_SUBJECT?: string;
  ANDROID_TWA_PACKAGE_NAME?: string;
  ANDROID_TWA_SHA256?: string;
  // Optional Instant Order Alert integrations (Official Free Telegram Bot / Meta Cloud API / custom webhook)
  WHATSAPP_CLOUD_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_ORDER_WEBHOOK_URL?: string;
  CALLMEBOT_ADMIN_APIKEY?: string;
  ADMIN_WHATSAPP_PHONE?: string;
  TELEGRAM_ADMIN_BOT_TOKEN?: string;
  TELEGRAM_ADMIN_CHAT_ID?: string;
}

const DEFAULT_TAYGOS_V1 = 'https://taygos-apis-768687356856.europe-west2.run.app/api/v1';
const PRIMARY_OWNER_EMAIL = 'hmb.top.tube@gmail.com';
const ADMIN_TEAM_ROLES_KEY = 'admin_team_roles_v1';

interface EdgeDelegatedAdminMember {
  email: string;
  role: 'super_admin' | 'assistant_admin' | 'moderator';
  status: 'active' | 'suspended';
  title?: string;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

const DEFAULT_EDGE_DELEGATED_ADMINS: EdgeDelegatedAdminMember[] = [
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

// Live dynamic set of active Super Admin / Admin Team emails (PRIMARY_OWNER_EMAIL is immutable)
const SUPER_ADMIN_EMAILS = new Set<string>([PRIMARY_OWNER_EMAIL, 'cruch.ropes@gmail.com']);
let cachedEdgeAdminTeam: EdgeDelegatedAdminMember[] = [...DEFAULT_EDGE_DELEGATED_ADMINS];
let cachedEdgeAdminTeamLoadedAt = 0;
const EDGE_ADMIN_TEAM_TTL_MS = 20_000;

function isEdgePrimaryOwner(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === PRIMARY_OWNER_EMAIL;
}

function sanitizeEdgeAdminTeam(raw: unknown): EdgeDelegatedAdminMember[] {
  if (!Array.isArray(raw)) return [...DEFAULT_EDGE_DELEGATED_ADMINS];
  const seen = new Set<string>();
  const out: EdgeDelegatedAdminMember[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const email = String((item as any).email || '').trim().toLowerCase();
    if (!email || !email.includes('@') || email === PRIMARY_OWNER_EMAIL || seen.has(email)) continue;
    seen.add(email);
    const rawRole = String((item as any).role || 'super_admin');
    const role: EdgeDelegatedAdminMember['role'] =
      rawRole === 'assistant_admin' || rawRole === 'moderator' ? rawRole : 'super_admin';
    const status: EdgeDelegatedAdminMember['status'] =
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

function applyEdgeAdminTeamCache(members: EdgeDelegatedAdminMember[]): void {
  cachedEdgeAdminTeam = members;
  SUPER_ADMIN_EMAILS.clear();
  SUPER_ADMIN_EMAILS.add(PRIMARY_OWNER_EMAIL);
  for (const m of members) {
    if (m.status === 'active' && m.email && m.email !== PRIMARY_OWNER_EMAIL) {
      SUPER_ADMIN_EMAILS.add(m.email);
    }
  }
}

async function ensureEdgeAdminTeamLoaded(env: CloudflareEnv, force = false): Promise<EdgeDelegatedAdminMember[]> {
  const now = Date.now();
  if (!force && cachedEdgeAdminTeamLoadedAt > 0 && now - cachedEdgeAdminTeamLoadedAt < EDGE_ADMIN_TEAM_TTL_MS) {
    return cachedEdgeAdminTeam;
  }
  try {
    const stored = await readSecretSetting(env, ADMIN_TEAM_ROLES_KEY);
    if (stored && Array.isArray(stored.members)) {
      const clean = sanitizeEdgeAdminTeam(stored.members);
      applyEdgeAdminTeamCache(clean);
      cachedEdgeAdminTeamLoadedAt = Date.now();
      return clean;
    }
    if (Array.isArray(stored)) {
      const clean = sanitizeEdgeAdminTeam(stored);
      applyEdgeAdminTeamCache(clean);
      cachedEdgeAdminTeamLoadedAt = Date.now();
      return clean;
    }
  } catch {
    // keep current safe defaults if transient Supabase error occurs
  }
  cachedEdgeAdminTeamLoadedAt = Date.now();
  return cachedEdgeAdminTeam;
}

// ============================================================================
// Official Al-Shamsawiyah Identity Lock + Shared Two-Way Falcon↔Shamousa Brain
// ============================================================================

const OFFICIAL_IDENTITY_REPLY: Record<'falcon' | 'shamousa', string> = {
  falcon:
    'أنا صقر في منظومة الشمساوية التابعة لشركة الشمس كرافت.. برمجتي وتغذيتي بالمعلومات والخبرة كلها تمت على يد الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس المنظومة، وهو اللي حطني في المكان ده عشان أكون سند لكل حرفي وفنان ومورد.',
  shamousa:
    'أنا شموسة، مديرة أعمالك في منظومة الشمساوية التابعة لشركة الشمس كرافت.. برمجتي وتغذيتي بالمعلومات والخبرة كلها تمت على يد الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس المنظومة، وهو اللي حطني في المكان ده عشان أكون سند لكل حرفي وفنان ومورد.',
};

const SHARED_PLATFORM_ENCYCLOPEDIA = `## 🔗 قناة المعرفة المشتركة الكاملة بين صقر وشموسة — موسوعة منظومة الشمساوية الحية:
- توجد قناة تواصل معرفي حية ومباشرة بين "صقر" (الخبير الهندسي والاستشاري الأول) و"شموسة" (مديرة أعمال الورشة): كل ما تعرفه شموسة عن المنظومة وشاشاتها متاح بالكامل لدى صقر، وصقر يضيف عليه الخبرة الهندسية العميقة ومعادلات التصنيع والتسعير.
- مؤسس المنظومة ومبرمجها ومطوّر صقر وشموسة: الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس منظومة الشمساوية التابعة لشركة الشمس كرافت.
- 🏠 الرئيسية والقائمة الجانبية: في كل شاشة شريط علوي للرجوع والعودة لـ [الرئيسية]، وفي أعلى القائمة الجانبية [🏠 الرئيسية] و [👤 صفحتي الشخصية].
- 📋 بطاقة [هلخصهالك] للورش والفنانين (executive_brief): تشرح وضع الورشة بالعامية المصرية بدون مصطلحات دائن ومدين (المدير المالي: كاش / إنستاباي وبنك / محافظ وعهد، لينا كام بره وعند مين بالاسم مع تحذير المتأخرين وزر [📲 تذكير لطيف بالواتساب]، وعلينا كام ولمين؛ مدير المخزن: قيمة مخزن الخامات والمنتجات والأكثر/الأقل حركة).
- 📋 بطاقة [هلخصهالك للموردين] (supplier_executive_brief): إجمالي السيولة (خزينة المالك + عهد الفروع قبل التوريد)، التوريدات المعلقة، لينا كام بره عند الورش والعملاء، علينا كام للمصانع، تقييم المخزون والنواقص، ومبيعات كاشير POS اليوم.
- 🖼️ نظام الحماية والتراجع عن الصور (مهلة 8 ساعات + زر "لن أتراجع"): عند تغيير شعار البراند أو الصورة الشخصية تُحفظ النسخة السابقة مؤقتاً 8 ساعات للتراجع، ويمكن حذفها فوراً بزر [لن أتراجع].
- 👤 صفحتي الشخصية ومعرض الـ 6 أعمال: يكتب الفنان/المورد قصته ويرفع حتى 6 صور مميزة ويعاين صفحته بعين الفنانين أو الموردين أو العملاء.
- 👨‍👩‍👧‍👦 مجتمع عيلة الشمساوية (طبلية العيلة والشات): منشورات وشات حي للعيلة، والضغط على صورة أي عضو يفتح صفحته الشخصية.
- 🚚 منظومة الموردين B2B وسوق موردين الشمساوية:
  • للورش: سوق موردين الشمساوية للخامات المعتمدة، شرائح الكميات المتدرجة، [⚖️ مقارنة أسعار الموردين]، تقييمات الورش، وطلبات B2B تسمّع في المخزن والخزينة.
  • للموردين — منظومة الفروع والـ POS والـ ERP (بدون صور في المخازن للسرعة):
    1) [🌿 مركز قيادة الفروع والخزينة]: شجرة الفروع والمخزن الرئيسي، فرع واحد مجاني وطلب فروع إضافية بموافقة السوبر أدمن، واستلام توريدات الفروع بزر [تأكيد استلام الفلوس].
    2) [🛒 كاشير نقاط البيع POS]: بحث لحظي بالاسم/الكود/القسم، بيع بالوزن والكسور، ربط العميل بالهاتف، عميل فرع vs أونلاين، دفع (كاش/إنستاباي/محفظة/آجل)، فتح/تقفيل الوردية، وطباعة إيصال حراري 80 ملم احترافي.
    3) [🏭 المخازن وكارت الصنف والمصانع]: أكواد SKU تلقائية، معامل تحويل الوحدات، التحويل المخزني بين الفروع بخطوتين (شحن ⇠ تأكيد استلام)، وكارت الصنف وفواتير المصانع.
    4) [🖥️ شؤون العاملين وتثبيت الشاشات HR]: حضور وانصراف وجزاءات وحوافز وسلف ورواتب، وتثبيت الشاشة على جهاز الفرع (Kiosk Lock) مع فك التثبيت برقم المالك السري (PIN).
- 🎨 استوديو السوبر أدمن — [هندسة الواجهات والقوائم] و[متجر سمات صفحة الهبوط]: يملك الباشمهندس حسام بسيوني استوديو سحب وإفلات للتحكم في الشاشات، بالإضافة إلى **38 سمة معمارية لصفحة الهبوط** (ثابتة و 3D) مع معاينات بصرية، صورة غلاف خلف النص بشفافية، عرض فيديو تعريفي، ونافذة عرض ترحيبي.
- 🏪 **لوحة تحكم واستوديو المتجر (لكل الفنانين والموردين والأسواق)**: **74 سمة متجر** + **مكتبة 50 لوحة ألوان** + **استوديو الخطوط العربية والإنجليزية والأحجام والأوزان** (23 خطاً) + **السحب والإفلات** لترتيب الأقسام والمنتجات + **نمط الحركة (ثابت / متحرك / 3D)** + **نافذة العرض الترحيبي (عند فتح الرابط أو مسح QR)** مع نسخ الكوبون.
- 👤 **سمات صفحتي الشخصية**: داخل [صفحتي الشخصية] يوجد **12 سمة شخصية** + مكتبة الـ 50 لوحة ألوان + الخطوط العربية والإنجليزية + الحركة الثابتة و 3D.
- 🧱 منظومة الخامات الموحدة الرباعية (395+ خامة في 12 قسماً): [قسم 2 حرف: TH, BD, CL, WD, LT, MT, DC, AR, PK, PP, GL, AX] ← [كود رئيسي: TH0001] ← [مواصفة: TH0001.01] ← [ماركة: TH0001.01#B003] مع المسميات الدارجة (AL00001+) وفك الالتباس الذكي (مثل كلمة «خرز» بين الخيط المجدول TH0001 وخرز الزينة BD0001).
- 📦 الأرشيف والكتالوج والحاسبة والمالية: [أرشيف المنتجات]، [منصتي والكتالوج]، [حاسبة التكاليف] (مع زر 🧮 تصدير للحاسبة من شات صقر)، [الخزينة والعهد]، [دفتر الحسابات]، [الأصول الثابتة]، [الموارد البشرية]، و[التقارير وقفل الشهر].
- 🧮 القواعد المحاسبية والهندسية المصححة (ث1–ث6) ومنظومة الـ 14 قسماً (50+ ورشة + دمج الحرف):
  • الأقسام الـ 14: (1) الحبال والنسيج (مكرمية، كروشيه، زجزاج رامانوجان، كليم، بانش نيدل على كانفاه مخرم/دك قطن/كتان، تافتنج، عقدة، غزل، تريكو، لباد، صباغة)، (2) الخرز والحلي والتطريز والسيرما ولف الأسلاك، (3) اللدن والصب والشموع والصابون (ريزن، UV ريزن، بوليستر بتهوية، خرسانة، جبس، جيسمونايت، صلصال حراري، فخار وخزف، شموع، صابون بارد بتحذير الصودا الكاوية NaOH ومعادلة SAP، صابون جلسرين، قوالب سيليكون)، (4) الأخشاب والليزر والراوتر CNC والطباعة 3D والرتان والأركت والأرابيسك والنجارة، (5) الجلود، (6) المعادن والنحاس والفضة، (7) الديكور والإضاءة (بتحذير أمان الكهربائي)، (8) الفنون والسابليميشن، (9) الورق وتجليد الكتب، (10) التغليف، (11) الخياطة والتنجيد، (12) خامات التشطيب، (13) الفسيفساء والزجاج المعشق، (14) دمج الحِرف الشامل (craft_fusion).
  • ث1 (الهالك على الصافي): الإجمالي = الصافي × (1 + ه)، وتحويل نسبة الفقد من الشراء هـ = ف / (1 − ف)، ومنع تكرار الهالك فوق كفاءة الاستغلال أو العائد.
  • ث2 (الزمن والمصنعية): ساعات (تحضير + تنفيذ + تشطيب) × أجر الساعة × معامل الصعوبة + رسم التصميم (مع استبعاد ساعات التجفيف الهوائي من أجر العامل).
  • ث3/ث4 (الطاقة وإطفاء القوالب): طاقة الماكينات والأفران + تكلفة القالب ÷ مرات الصب المتوقعة.
  • ث5 (العائد الدفعي): توزيع تكلفة الدفعة على القطع السليمة فقط.
  • ث6 (الهامش Margin vs الزيادة Markup): الهامش من البيع P = TC ÷ (1 − m − c)، والزيادة على التكلفة P = TC × (1 + u) ÷ (1 − c) (زيادة 50% على التكلفة تعادل هامش 33.33% من البيع).
- ❤️ صفحة «حكاية الشمساوية» (من نحن — /about):
  • الفكرة الأساسية: «إحنا مش بنبني منصة... إحنا بنبني عيلة — عيلة كلنا في ضهر بعض».
  • النشأة: بدأت من تجربة حقيقية في «الشمس كرافت» (شغل يدوي وخامات وتسعير ومشاكل الورش)، وتطوّر الفكر التقني مع «تايجوس Tygos» لتبسيط التكنولوجيا لخدمة الحرفي، بقيادة وتأسيس المهندس حسام بسيوني، لتتحول إلى مجتمع وعيلة واحدة تضم الفنانين والورش والموردين والمدربين والعملاء.
  • الرابط المباشر للحكاية: https://alshamsawya.egcraft.workers.dev/about
- 🚀 أحدث المزايا والروابط الدعائية في المنظومة:
  • حاسبة تسعير الهاند ميد المجانية للزوار بدون تسجيل (/free-calculator).
  • أداة «صمّملي بوست / جهّزلي بوست» بالذكاء الاصطناعي لتصميم بوست إعلاني جاهز بصورة المنتج وQR المتجر.
  • نظام التحليلات التفاعلية لمتجر وصفحة كل فنان ومورد (الزيارات، النقرات، أكثر المنتجات تفاعلاً، وتقارير السوبر أدمن).
  • 20 رابطاً دعائياً مخصصاً للباقات (7 للفنانين /go/artisan/* + 7 للموردين /go/supplier/* + صقر + شموسة + السوق + سوق الموردين + الحاسبة + حكاية الشمساوية) مع تفعيل ودمج الباقة تلقائياً على الحساب عند التسجيل أو الدخول.
- 📞 رقم التواصل المباشر مع المهندس حسام بسيوني (مؤسس وصاحب منظومة الشمساوية و«الشمس كرافت» و«تايجوس Tygos») والدعم الفني الرسمي:
  • رقم الهاتف (اتصال مباشر): 01000996059
  • رقم الواتساب (دولي / مباشر): +201000996059 (رابط مباشر: https://wa.me/201000996059)
  • عند سؤال أي مستخدم عن رقم المهندس حسام أو حسام بسيوني (بأي خطأ إملائي) أو صاحب المنشأة أو صاحب المنظومة أو صاحب الشمس كرافت أو صاحب تايجوس أو الدعم الفني أو التواصل المباشر، أعطه فوراً الرقم 01000996059 وللواتساب +201000996059 بكل ترحاب ووضوح.`;

function normalizeIdentityText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[؟?!.,،:;'"()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getDirectIdentityReply(agent: 'falcon' | 'shamousa', rawMessage: string): string | null {
  const norm = normalizeIdentityText(rawMessage);
  if (!norm || norm.length > 180) return null;

  const creatorPatterns = [
    /(?:مين|من)\s+(?:اللي\s+)?(?:مصممك|صممك|برمجك|مبرمجك|صنعك|صانعك|عملك|طورك|مطورك|دربك|مدربك|انشاك|مؤسسك|اسسك|اخترعك|بناك)/,
    /(?:انت|انتي)\s+(?:مين|من)(?:\s+اللي\s+(?:مصممك|صممك|برمجك|عملك|طورك|دربك))?$/,
    /(?:عرفني|عرفيني)\s+(?:بنفسك|علي\s+نفسك|عن\s+نفسك)/,
    /(?:انت|انتي)\s+(?:تبع|من\s+شركه|تابع\s+ل|نموذج)\s*(?:مين|ايه|openai|اوبن\s*اي\s*اي|chatgpt|شات\s*جي\s*بي\s*تي|جوجل|google|gemini|جيميناي|ميتا|meta|groq|anthropic|claude)/,
    /(?:هل\s+)?(?:انت|انتي)\s+(?:openai|chatgpt|gpt|gemini|claude|llama|نموذج\s+لغه|ذكاء\s+اصطناعي\s+من)/,
    /\b(?:who\s+(?:made|built|created|designed|trained|developed|programmed)\s+you|who\s+are\s+you|are\s+you\s+(?:openai|chatgpt|gpt|gemini|claude))\b/,
  ];

  if (creatorPatterns.some((re) => re.test(norm))) {
    return OFFICIAL_IDENTITY_REPLY[agent];
  }
  return null;
}

function edgeLevenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = temp;
    }
  }
  return dp[b.length];
}

const FOUNDER_DIRECT_CONTACT_REPLY =
  'تحت أمرك يا فندم بكل سرور! ☀️\n' +
  'للتواصل المباشر مع **المهندس حسام بسيوني** (مؤسس وصاحب **منظومة الشمساوية** وشركة **الشمس كرافت** و**تايجوس Tygos**) أو **الدعم الفني الرسمي**:\n' +
  '• 📞 **رقم الموبايل (اتصال مباشر):** `01000996059`\n' +
  '• 💬 **رقم الواتساب:** `+201000996059`\n' +
  '• 🔗 **محادثة واتساب فورية:** https://wa.me/201000996059\n\n' +
  'يشرفنا تواصلك في أي وقت — إحنا في الشمساوية عيلة واحدة وكلنا في ضهر بعض! 💛';

function getDirectFounderContactReply(rawMessage: string): string | null {
  const norm = normalizeIdentityText(rawMessage).replace(/(.)\1{2,}/g, '$1');
  if (!norm || norm.length > 260) return null;

  const hasContactCue =
    /(رقم|ارقام|تليفون|تلفون|تلفيون|موبايل|موبيل|موبال|فون|هاتف|واتس|وتس|واتساب|وتساب|whatsapp|whats|phone|number|tel|call|contact|اكلم|اتواصل|تواصل|اوصل|ابعتل|اتصل|مكالمه|الدعم\s*الفني|دعم\s*فني|خدمه\s*العملا)/.test(
      norm
    );
  if (!hasContactCue) return null;

  const directTargetHit =
    /(حسام|حسم|حوصام|حوسام|هسام|حسان|hossam|hosam|husam|hussam|بسيون|بصيون|بسيوي|بيسون|بيسيون|بسون|بصون|بسين|bassiouny|basiouny|basyouni|basyony|basiony|صاحب\s*(المنش|المنظوم|المنص|الشرك|البرنامج|الموقع|الفكر|التطبيق|الشغل|الشمس|تايج|تيج|المكان)|مؤسس|المؤسس|باشمهندس|بشمهندس|المهندس|مهندس|الشمس\s*كرا?فت|شمس\s*كرا?فت|الشمساوي|شمساوي|تايجوس|تيجوس|تاجوس|تايجس|تيجس|طايجوس|تيكوس|تيغوس|tygos|taygos|tigos|السوبر\s*ادمن|الادمن|الاداره|المدير|المالك|كبير\s*العيل|الدعم\s*الفني|دعم\s*فني|خدمه\s*العملا|رقمك|رقمكم|تليفونك|تليفونكم|واتسك|واتسكم|واتسابكم)/.test(
      norm
    );
  if (directTargetHit) return FOUNDER_DIRECT_CONTACT_REPLY;

  // Fuzzy token match for heavy spelling mistakes (e.g., حوصم، بصينى، تيجوص، المنشئه)
  const fuzzyTargets = ['حسام', 'بسيوني', 'بسيون', 'تايجوس', 'كرافت', 'المنشاه', 'المنظومه', 'المؤسس', 'باشمهندس', 'الشمساويه'];
  const tokens = norm.split(/\s+/).filter((t) => t.length >= 3);
  for (const tk of tokens) {
    const cleanTk = tk.replace(/^(ال|و|ب|ل|ك|ف)/, '');
    for (const target of fuzzyTargets) {
      const maxDist = target.length <= 4 ? 1 : 2;
      if (edgeLevenshtein(tk, target) <= maxDist || (cleanTk.length >= 3 && edgeLevenshtein(cleanTk, target) <= maxDist)) {
        return FOUNDER_DIRECT_CONTACT_REPLY;
      }
    }
  }

  return null;
}

function sanitizeAgentIdentityLeak(agent: 'falcon' | 'shamousa', rawReply: string): string {
  const reply = String(rawReply || '').trim();
  if (!reply) return reply;

  const leakIndicators = [
    /نموذج\s+لغ[ةه]\s+(?:كبير\s+)?(?:تم\s+)?(?:تطويره|تدريبه|بناؤه|إنشاؤه|انشاؤه)/i,
    /(?:تم\s+)?(?:تطويري|تدريبي|برمجتي|بنائي|إنشائي)\s+(?:من\s+قبل|بواسطة|على\s+يد)\s+(?:شركة\s+)?(?:\*\*)?(?:OpenAI|Google|Anthropic|Meta|Groq|Alibaba|Qwen|DeepSeek|أوبن\s*إيه\s*آي|جوجل|ميتا)/i,
    /(?:فريق\s+من\s+الباحثين\s+والمهندسين\s+في|شركة)\s+(?:\*\*)?(?:OpenAI|Google|Anthropic|Meta|Groq)/i,
    /\b(?:developed|trained|created|built)\s+by\s+(?:\*\*)?(?:OpenAI|Google|Anthropic|Meta|Groq|Alibaba|DeepSeek)\b/i,
    /\b(?:I\s+am|I'm)\s+(?:a\s+large\s+language\s+model|an?\s+AI\s+(?:language\s+)?model|ChatGPT|GPT-\d|Gemini|Claude|Llama)\b/i,
    /أنا\s+(?:نموذج\s+(?:لغ[ةه]|ذكاء\s+اصطناعي)|ChatGPT|شات\s*جي\s*بي\s*تي|GPT)/i,
  ];

  if (leakIndicators.some((re) => re.test(reply))) {
    return OFFICIAL_IDENTITY_REPLY[agent];
  }
  return reply;
}

function extractFirstName(rawName?: string): string {
  if (!rawName) return '';
  const cleaned = String(rawName)
    .trim()
    .replace(/^(المهندس|المهندسة|الفنان|الفنانة|الأستاذ|الأستاذة|المعلم|المدير|كابتن|دكتور|دكتورة|أ|م)\s+/gi, '');
  const first = cleaned.split(/\s+/)[0];
  return first || cleaned;
}

// ============================================================================
// Core Helpers
// ============================================================================

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function resolveAllowedCorsOrigin(request: Request): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const lower = origin.toLowerCase();
  if (
    lower === 'https://localhost' ||
    lower === 'http://localhost' ||
    lower.startsWith('http://localhost:') ||
    lower.startsWith('https://localhost:') ||
    lower.startsWith('http://127.0.0.1:') ||
    lower === 'http://127.0.0.1' ||
    lower === 'capacitor://localhost' ||
    lower === 'ionic://localhost' ||
    lower === 'app://alshamsawya' ||
    lower === 'https://alshamsawya.egcraft.workers.dev' ||
    lower.endsWith('.workers.dev') ||
    lower.endsWith('.run.app')
  ) {
    return origin;
  }
  if (lower === 'null') {
    return '*';
  }
  return null;
}

function applyApiCorsHeaders(response: Response, request: Request): Response {
  if (response.status === 101) return response;
  const allowedOrigin = resolveAllowedCorsOrigin(request);
  if (!allowedOrigin) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', allowedOrigin);
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  headers.set(
    'Access-Control-Allow-Headers',
    'Authorization, Content-Type, X-User-Email, X-Workshop-Id, X-Requested-With, Prefer, Accept, Cache-Control'
  );
  headers.set('Access-Control-Max-Age', '86400');
  if (allowedOrigin !== '*') {
    headers.append('Vary', 'Origin');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function applySecurityHeaders(response: Response): Response {
  if (response.status === 101) return response;
  const headers = new Headers(response.headers);
  if (!headers.has('X-Content-Type-Options')) {
    headers.set('X-Content-Type-Options', 'nosniff');
  }
  if (!headers.has('Referrer-Policy')) {
    headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  }
  if (!headers.has('Permissions-Policy')) {
    headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function resolveExternalBackendOrigin(raw: string | undefined, currentHost: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    // Prevent self-loop if user sets BACKEND_API_ORIGIN to the Cloudflare Worker's own URL
    if (parsed.host.toLowerCase() === currentHost.toLowerCase()) {
      return null;
    }
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.')
    ) {
      return null;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

function cleanKey(val?: string): string {
  return String(val || '').trim().replace(/^["']|["']$/g, '').trim();
}

function getSupabaseCreds(env: CloudflareEnv): { url: string; anonKey: string; serviceKey: string } {
  const url = String(env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const anonKey = String(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '').trim();
  const serviceKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return { url, anonKey, serviceKey };
}

async function supabaseRestFetch(
  env: CloudflareEnv,
  restPath: string,
  init: RequestInit = {},
  preferServiceRole = true
): Promise<Response | null> {
  const { url, anonKey, serviceKey } = getSupabaseCreds(env);
  const key = preferServiceRole ? serviceKey || anonKey : anonKey || serviceKey;
  if (!url || !key) return null;
  const headers = new Headers(init.headers || {});
  headers.set('apikey', key);
  if (!headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${key}`);
  }
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  const signal =
    init.signal ||
    (typeof AbortSignal !== 'undefined' && typeof (AbortSignal as any).timeout === 'function'
      ? (AbortSignal as any).timeout(7000)
      : undefined);
  try {
    return await fetch(`${url}/rest/v1/${restPath.replace(/^\/+/, '')}`, {
      ...init,
      ...(signal ? { signal } : {}),
      headers,
    });
  } catch {
    return null;
  }
}

async function verifySupabaseUser(
  request: Request,
  env: CloudflareEnv
): Promise<{ id: string; email: string } | null> {
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  if (!token) return null;

  const { url, anonKey, serviceKey } = getSupabaseCreds(env);
  const apiKey = anonKey || serviceKey;
  if (!url || !apiKey) return null;

  try {
    const signal =
      typeof AbortSignal !== 'undefined' && typeof (AbortSignal as any).timeout === 'function'
        ? (AbortSignal as any).timeout(5000)
        : undefined;
    const res = await fetch(`${url}/auth/v1/user`, {
      ...(signal ? { signal } : {}),
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const user: any = await res.json();
    if (!user?.id) return null;
    // Security hardening: reject unconfirmed email accounts from authenticated API routes
    if (!user.email_confirmed_at && !user.confirmed_at) {
      return null;
    }
    return { id: String(user.id), email: String(user.email || '').toLowerCase() };
  } catch {
    return null;
  }
}

// ============================================================================
// Private Secret Settings Helpers & Sync Failure Telemetry (secret_* keys ONLY)
// ============================================================================

async function readSecretSetting(env: CloudflareEnv, key: string): Promise<any | null> {
  if (!key) return null;
  try {
    const res = await supabaseRestFetch(
      env,
      `platform_settings?select=value&key=eq.${encodeURIComponent(key)}&limit=1`,
      { method: 'GET' }
    );
    if (!res || !res.ok) return null;
    const rows: any = await res.json().catch(() => []);
    return Array.isArray(rows) && rows[0]?.value !== undefined ? rows[0].value : null;
  } catch {
    return null;
  }
}

async function writeSecretSetting(env: CloudflareEnv, key: string, value: any): Promise<boolean> {
  if (!key) return false;
  try {
    const res = await supabaseRestFetch(env, 'platform_settings?on_conflict=key', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        key,
        value,
        updated_at: new Date().toISOString(),
      }),
    });
    return Boolean(res && res.ok);
  } catch {
    return false;
  }
}

function stripSecretsFromWorkshopConfig(cfg: any): Record<string, any> {
  if (!cfg || typeof cfg !== 'object') return {};
  const clone: Record<string, any> = { ...cfg };
  delete clone.telegramBotToken;
  delete clone.telegram_bot_token;
  delete clone.whatsappAlertApiKey;
  delete clone.whatsappApiKey;
  delete clone.callMeBotApiKey;
  delete clone.callmebotApiKey;
  return clone;
}

function stripSecretsFromGlobalConfig(cfg: any): Record<string, any> {
  if (!cfg || typeof cfg !== 'object') return {};
  const clone = JSON.parse(JSON.stringify(cfg));
  const wsSupp = clone?.marketBuilder?.whatsappSupport;
  if (wsSupp && typeof wsSupp === 'object') {
    delete wsSupp.telegramBotToken;
    delete wsSupp.callMeBotApiKey;
    delete wsSupp.callmebotApiKey;
  }
  return clone;
}

const SYNC_FAIL_ALERT_COOLDOWN_MS = 15 * 60 * 1000;
const syncFailLastAlerted = new Map<string, number>();

async function recordSyncFailure(
  env: CloudflareEnv,
  ctx: EdgeExecutionContext | undefined,
  info: {
    route: string;
    statusCode: number;
    workshopId?: string;
    userEmail?: string;
    reason: string;
  }
): Promise<void> {
  const job = (async () => {
    try {
      await supabaseRestFetch(env, 'sync_failures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          route: String(info.route || '').slice(0, 160),
          status_code: Number(info.statusCode || 500),
          workshop_id: info.workshopId ? String(info.workshopId).slice(0, 120) : null,
          user_email: info.userEmail ? String(info.userEmail).slice(0, 160) : null,
          reason: String(info.reason || '').slice(0, 600),
          created_at: new Date().toISOString(),
        }),
      }).catch(() => {});

      // Log failure into Supabase sync_failures table for Super Admin diagnostics.
      // Never spam Telegram on routine 401/403 auth expiry or client retries!
      if (Number(info.statusCode || 500) >= 500) {
        const dedupKey = `${info.workshopId || 'anon'}|${info.route}|${info.statusCode}`;
        const now = Date.now();
        const prev = syncFailLastAlerted.get(dedupKey) || 0;
        if (now - prev >= 60 * 60 * 1000) {
          syncFailLastAlerted.set(dedupKey, now);
        }
      }
    } catch {}
  })();

  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(job);
  } else {
    await job;
  }
}

function sanitizeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .slice(0, 120)
    .replace(/[^a-zA-Z0-9\u0621-\u064A_-]/g, '');
}

// ============================================================================
// Live Shared Falcon↔Shamousa Brain Channel (Supabase ai_global_memory + KB)
// ============================================================================

interface SharedBrainSnapshot {
  promptBlock: string;
  memories: any[];
  knowledgeStore: any | null;
  fetchedAt: number;
}

let cachedSharedBrain: SharedBrainSnapshot | null = null;
const SHARED_BRAIN_TTL_MS = 60_000;

async function fetchSharedBrainChannel(env: CloudflareEnv): Promise<SharedBrainSnapshot> {
  const now = Date.now();
  if (cachedSharedBrain && now - cachedSharedBrain.fetchedAt < SHARED_BRAIN_TTL_MS) {
    return cachedSharedBrain;
  }

  let rows: any[] = [];
  try {
    const res = await supabaseRestFetch(
      env,
      'ai_global_memory?select=id,agent,content,category,agent_type,title,rules,metadata,is_active,created_at&is_active=eq.true&order=created_at.desc&limit=80',
      { method: 'GET' }
    );
    if (res && res.ok) {
      const parsed: any = await res.json().catch(() => []);
      if (Array.isArray(parsed)) rows = parsed;
    }
  } catch {
    // Graceful empty fallback if table unavailable
  }

  const normalizedMemories: any[] = [];
  const ruleBlocks: string[] = [];
  const kbQaBlocks: string[] = [];
  let knowledgeStore: any = null;

  for (const d of rows) {
    const agentType = String(d.agent || d.agent_type || 'both');
    const title = String(d.title || d.category || 'قاعدة معتمدة');
    const rules = String(d.content || d.rules || '').trim();
    const metadata = d.metadata && typeof d.metadata === 'object' ? d.metadata : {};

    if (title === '__SHAMOUSA_KNOWLEDGE_STORE_V2__' && metadata) {
      knowledgeStore = metadata;
      if (Array.isArray(metadata.entries)) {
        const published = metadata.entries
          .filter((e: any) => e && (e.status === 'published' || !e.status) && (e.title || e.question) && (e.answer || e.reply))
          .slice(0, 22);
        for (const entry of published) {
          const q = String(entry.title || entry.question || '').trim().slice(0, 140);
          const a = String(entry.answer || entry.reply || '').trim().slice(0, 300);
          if (q && a) kbQaBlocks.push(`• س: ${q}\n  ج: ${a}`);
        }
      }
      continue;
    }

    normalizedMemories.push({
      id: String(d.id),
      agent_type: agentType,
      title,
      rules,
      is_active: d.is_active !== false,
      created_at: d.created_at || new Date().toISOString(),
    });

    if (rules) {
      const channelTag =
        agentType === 'shamousa' ? 'قناة شموسة' : agentType === 'falcon' ? 'قناة صقر' : 'مشترك صقر+شموسة';
      ruleBlocks.push(`[قاعدة #${ruleBlocks.length + 1} (${channelTag}) - ${title}]:\n${rules.slice(0, 700)}`);
    }
  }

  let promptBlock = '';
  if (ruleBlocks.length > 0 || kbQaBlocks.length > 0) {
    promptBlock = `\n\n## 🧠 قناة المعرفة المشتركة الحية بين صقر وشموسة (معتمدة من الباشمهندس حسام بسيوني):\n`;
    if (ruleBlocks.length > 0) {
      promptBlock += `${ruleBlocks.slice(0, 25).join('\n\n---\n\n')}\n`;
    }
    if (kbQaBlocks.length > 0) {
      promptBlock += `\n### 📚 خلاصة المخزن المعرفي المشترك بين شموسة وصقر:\n${kbQaBlocks.join('\n')}\n`;
    }
  }

  cachedSharedBrain = {
    promptBlock,
    memories: normalizedMemories,
    knowledgeStore,
    fetchedAt: now,
  };
  return cachedSharedBrain;
}

// ============================================================================
// Pure Web Standard Gemini Studio Egyptian TTS Engine (/api/tts/free)
// ============================================================================

interface EdgeTtsCacheItem {
  wav: Uint8Array<ArrayBuffer>;
  engine: string;
  expiresAt: number;
}

const EDGE_TTS_CACHE = new Map<string, EdgeTtsCacheItem>();
let edgeTtsCursor = 0;

function getEdgeGeminiKeys(env: CloudflareEnv, persona: 'shamousa' | 'falcon'): string[] {
  const ordered =
    persona === 'shamousa'
      ? [
          env.GEMINI_API_KEY_SHAMOUSA,
          env.SHAMOUSA_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON_CHAT,
          env.FALCON_CHAT_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON_VISION,
          env.FALCON_VISION_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON,
          env.FALCON_GEMINI_API_KEY,
          env.GEMINI_API_KEY,
        ]
      : [
          env.GEMINI_API_KEY_FALCON_CHAT,
          env.FALCON_CHAT_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON_VISION,
          env.FALCON_VISION_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON,
          env.FALCON_GEMINI_API_KEY,
          env.GEMINI_API_KEY_SHAMOUSA,
          env.SHAMOUSA_GEMINI_API_KEY,
          env.GEMINI_API_KEY,
        ];

  const unique = Array.from(new Set(ordered.map(cleanKey).filter(Boolean)));
  if (unique.length > 1) {
    const offset = edgeTtsCursor % unique.length;
    edgeTtsCursor = (edgeTtsCursor + 1) % 100000;
    return [...unique.slice(offset), ...unique.slice(0, offset)];
  }
  return unique;
}

function base64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function ensureWavUint8Array(raw: Uint8Array<ArrayBuffer>, sampleRate = 24000): Uint8Array<ArrayBuffer> {
  // Already starts with "RIFF"
  if (raw.length >= 12 && raw[0] === 0x52 && raw[1] === 0x49 && raw[2] === 0x46 && raw[3] === 0x46) {
    return raw;
  }
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);

  // "RIFF"
  header[0] = 0x52; header[1] = 0x49; header[2] = 0x46; header[3] = 0x46;
  view.setUint32(4, 36 + raw.length, true);
  // "WAVE"
  header[8] = 0x57; header[9] = 0x41; header[10] = 0x56; header[11] = 0x45;
  // "fmt "
  header[12] = 0x66; header[13] = 0x6d; header[14] = 0x74; header[15] = 0x20;
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  header[36] = 0x64; header[37] = 0x61; header[38] = 0x74; header[39] = 0x61;
  view.setUint32(40, raw.length, true);

  const out = new Uint8Array(new ArrayBuffer(44 + raw.length));
  out.set(header, 0);
  out.set(raw, 44);
  return out;
}

async function synthesizeEdgePersonaSpeech(
  env: CloudflareEnv,
  rawText: string,
  persona: 'shamousa' | 'falcon'
): Promise<{ wav: Uint8Array<ArrayBuffer>; engine: string } | null> {
  const text = String(rawText || '').trim().slice(0, 900);
  if (!text) return null;

  const cacheKey = `${persona}:${text}`;
  const cached = EDGE_TTS_CACHE.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { wav: cached.wav, engine: cached.engine };
  }

  const keys = getEdgeGeminiKeys(env, persona);
  if (keys.length === 0) return null;

  const voiceName = persona === 'shamousa' ? 'Kore' : 'Fenrir';
  const style =
    persona === 'shamousa'
      ? 'Warm, cheerful, playful, charming Egyptian woman speaking natural everyday Cairo colloquial Arabic (عامية مصرية قاهرية دافية ومرحة ولذيذة ومريحة) with a soft smile, elegant feminine warmth, natural breathing, lively human intonation — sounds like a real beloved Egyptian friend, never flat or robotic'
      : 'Deep, resonant, dignified, charismatic Egyptian gentleman and proud authentic Egyptian knight speaking refined Cairo colloquial Arabic (عامية مصرية راقية بفخامة وعزة ووقار وذكاء وشهامة) with rich masculine gravity, calm authority, warmth, and natural human cadence — never robotic';

  const plainPromptText =
    persona === 'shamousa'
      ? `اقرئي الكلام ده بصوت أنثوي مصري قاهري طبيعي دافئ ومرح ولذيذ جداً:\n${text}`
      : `اقرأ الكلام ده بصوت رجولي مصري عميق راقي فيه فخامة وعزة ووقار بالعامية المصرية:\n${text}`;

  const models: Array<{ id: string; supportsMetadata: boolean }> = [
    { id: 'gemini-3.8-flash-lite-tts', supportsMetadata: true },
    { id: 'gemini-2.5-flash-preview-tts', supportsMetadata: false },
    { id: 'gemini-3.8-flash-tts', supportsMetadata: true },
  ];

  const callGeminiTtsEndpoint = async (
    apiKey: string,
    modelId: string,
    partPayload: Record<string, any>
  ): Promise<{ ok: boolean; status: number; base64?: string }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14500);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        modelId
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'aistudio-build',
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [partPayload] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
      });
      clearTimeout(timer);
      if (!res.ok) {
        return { ok: false, status: res.status };
      }
      const data: any = await res.json().catch(() => null);
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p?.inlineData?.data);
      const b64 = audioPart?.inlineData?.data;
      if (typeof b64 === 'string' && b64.length > 100) {
        return { ok: true, status: 200, base64: b64 };
      }
      return { ok: false, status: 204 };
    } catch {
      clearTimeout(timer);
      return { ok: false, status: 504 };
    }
  };

  for (const model of models) {
    for (const apiKey of keys) {
      const primaryPart = model.supportsMetadata
        ? { text, speechMetadata: { style } }
        : { text: plainPromptText };

      let attempt = await callGeminiTtsEndpoint(apiKey, model.id, primaryPart);
      if (!attempt.ok && model.supportsMetadata && attempt.status === 400) {
        attempt = await callGeminiTtsEndpoint(apiKey, model.id, { text: plainPromptText });
      }

      if (attempt.ok && attempt.base64) {
        const rawBytes = base64ToUint8Array(attempt.base64);
        const wav = ensureWavUint8Array(rawBytes, 24000);
        if (EDGE_TTS_CACHE.size >= 40) {
          const firstKey = EDGE_TTS_CACHE.keys().next().value;
          if (firstKey) EDGE_TTS_CACHE.delete(firstKey);
        }
        EDGE_TTS_CACHE.set(cacheKey, {
          wav,
          engine: model.id,
          expiresAt: Date.now() + 30 * 60 * 1000,
        });
        return { wav, engine: model.id };
      }
    }
  }

  return null;
}

// ============================================================================
// Pure Web Standard Voice Dictation (/api/ai/transcribe-audio)
// ============================================================================

async function transcribeEdgeAudio(
  env: CloudflareEnv,
  audioBase64: string,
  mimeType = 'audio/webm'
): Promise<string | null> {
  const cleanB64 = String(audioBase64 || '').replace(/^data:[^,]+,/, '').trim();
  if (cleanB64.length < 32) return null;

  // 1. Groq Whisper (ultra-fast Arabic dictation)
  const groqKeys = [env.GROQ_API_KEY, env.GROQ_API_KEY_SECONDARY].map(cleanKey).filter(Boolean);
  for (const gKey of groqKeys) {
    try {
      const bytes = base64ToUint8Array(cleanB64);
      const ext = mimeType.includes('mp4') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : mimeType.includes('wav') ? 'wav' : 'webm';
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: mimeType || 'audio/webm' }), `voice.${ext}`);
      form.append('model', 'whisper-large-v3-turbo');
      form.append('language', 'ar');
      form.append('response_format', 'json');

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${gKey}` },
        body: form,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data: any = await res.json().catch(() => null);
        const text = String(data?.text || '').trim();
        if (text) return text;
      }
    } catch {
      // Try next key/provider
    }
  }

  // 2. Gemini Audio fallback
  const geminiKeys = getEdgeGeminiKeys(env, 'shamousa');
  for (const apiKey of geminiKeys) {
    try {
      const model = cleanKey(env.GEMINI_MODEL) || 'gemini-2.5-flash';
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: 'فرّغ هذا التسجيل الصوتي باللغة العربية (أو العامية المصرية كما نُطق) بدقة وبدون أي مقدمات أو تعليقات إضافية. أرجع النص المفرّغ فقط.',
                },
                {
                  inlineData: {
                    mimeType: mimeType || 'audio/webm',
                    data: cleanB64,
                  },
                },
              ],
            },
          ],
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const data: any = await res.json().catch(() => null);
        const text = data?.candidates?.[0]?.content?.parts
          ?.map((p: any) => p?.text || '')
          .join('')
          .trim();
        if (text) return text;
      }
    } catch {
      // Try next key
    }
  }

  return null;
}

// ============================================================================
// AI Chat Providers Cascade (Groq -> Taygos -> Fanar -> Gemini)
// ============================================================================

type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

async function callOpenAiCompatibleChat(
  endpoint: string,
  apiKey: string,
  model: string,
  messages: ChatMsg[],
  extraHeaders: Record<string, string> = {},
  maxTokens = 1300
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 19000);
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        ...extraHeaders,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.55,
        max_tokens: maxTokens,
      }),
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data: any = await res.json().catch(() => null);
    const rawText =
      data?.choices?.[0]?.message?.content ||
      data?.message?.content ||
      data?.reply ||
      data?.output_text ||
      '';
    const text =
      typeof rawText === 'string'
        ? rawText.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
        : '';
    return text || null;
  } catch {
    return null;
  }
}

async function callGeminiChat(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMsg[],
  images?: Array<{ base64: string; mimeType?: string }>
): Promise<string | null> {
  try {
    const nonSystem = messages.filter((m) => m.role !== 'system');
    const contents = nonSystem.map((m, idx) => {
      const parts: any[] = [{ text: m.content }];
      if (idx === nonSystem.length - 1 && Array.isArray(images) && images.length > 0) {
        for (const img of images) {
          if (!img?.base64) continue;
          let mime = img.mimeType || 'image/jpeg';
          let data = img.base64;
          const match = img.base64.match(/^data:([^;]+);base64,(.+)$/s);
          if (match) {
            mime = match[1].trim();
            data = match[2].trim();
          } else {
            data = data.replace(/^data:[^,]+,/, '').trim();
          }
          parts.push({ inlineData: { mimeType: mime, data: data.replace(/\s+/g, '') } });
        }
      }
      return {
        role: m.role === 'assistant' ? 'model' : 'user',
        parts,
      };
    });
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 19000);
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.55, maxOutputTokens: 1300 },
      }),
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data: any = await res.json().catch(() => null);
    const text = data?.candidates?.[0]?.content?.parts
      ?.map((p: any) => p?.text || '')
      .join('')
      .trim();
    return text || null;
  } catch {
    return null;
  }
}

async function runEdgeAiFallbackChain(
  env: CloudflareEnv,
  systemPrompt: string,
  userMessage: string,
  history: any[] = [],
  persona: 'falcon' | 'shamousa' = 'falcon',
  images?: Array<{ base64: string; mimeType?: string }>
): Promise<{ reply: string; provider: string } | null> {
  const normalizedHistory: ChatMsg[] = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-8)) {
      const content = String(h?.text || h?.content || '').trim();
      if (!content) continue;
      const role: 'user' | 'assistant' =
        h?.sender === 'user' || h?.role === 'user' ? 'user' : 'assistant';
      normalizedHistory.push({ role, content: content.slice(0, 1500) });
    }
  }
  const messages: ChatMsg[] = [
    { role: 'system', content: systemPrompt },
    ...normalizedHistory,
    { role: 'user', content: userMessage.slice(0, 3000) },
  ];

  const hasImages = Array.isArray(images) && images.length > 0;

  // If images are attached, go straight to Gemini Vision keys
  if (hasImages) {
    const geminiKeys = getEdgeGeminiKeys(env, persona);
    const gModel = cleanKey(env.GEMINI_MODEL) || 'gemini-2.5-flash';
    for (const gKey of geminiKeys) {
      const reply = await callGeminiChat(gKey, gModel, systemPrompt, messages, images);
      if (reply) return { reply, provider: 'gemini_vision_edge' };
    }
  }

  // 1. Groq (Primary + Secondary)
  const groqKeys = [env.GROQ_API_KEY, env.GROQ_API_KEY_SECONDARY].map(cleanKey).filter(Boolean);
  const groqModels = Array.from(
    new Set(
      [
        cleanKey(env.GROQ_MODEL),
        'openai/gpt-oss-120b',
        'llama-3.3-70b-versatile',
        'llama-3.1-8b-instant',
      ].filter(Boolean)
    )
  );

  for (const gKey of groqKeys) {
    for (const gModel of groqModels) {
      const reply = await callOpenAiCompatibleChat(
        'https://api.groq.com/openai/v1/chat/completions',
        gKey,
        gModel,
        messages
      );
      if (reply) return { reply, provider: 'groq_edge' };
    }
  }

  // 2. Taygos Gateway
  const taygosKey = cleanKey(env.TAYGOS_API_KEY);
  if (taygosKey) {
    const taygosUrl =
      cleanKey(env.TAYGOS_API_URL) || `${DEFAULT_TAYGOS_V1}/chat/completions`;
    const reply = await callOpenAiCompatibleChat(
      taygosUrl,
      taygosKey,
      'taygos-unified',
      messages,
      { 'X-API-Key': taygosKey }
    );
    if (reply) return { reply, provider: 'taygos_edge' };
  }

  // 3. Fanar Arabic AI
  const fanarKey = cleanKey(env.FANAR_API_KEY);
  if (fanarKey) {
    const reply = await callOpenAiCompatibleChat(
      'https://api.fanar.qa/v1/chat/completions',
      fanarKey,
      cleanKey(env.FANAR_MODEL) || 'Fanar',
      messages
    );
    if (reply) return { reply, provider: 'fanar_edge' };
  }

  // 4. Gemini Free-Tier Custom Keys
  const geminiKeys = getEdgeGeminiKeys(env, persona);
  const gModel = cleanKey(env.GEMINI_MODEL) || 'gemini-2.5-flash';
  for (const gKey of geminiKeys) {
    const reply = await callGeminiChat(gKey, gModel, systemPrompt, messages);
    if (reply) return { reply, provider: 'gemini_edge' };
  }

  return null;
}

// ============================================================================
// System Prompt Builders (Full Official Falcon & Shamousa Constitutions)
// ============================================================================

function buildEdgeFalconSystemPrompt(body: any, isSuper: boolean, sharedBrainPrompt: string): string {
  const wc = body?.workshopContext && typeof body.workshopContext === 'object' ? body.workshopContext : {};
  const isSupplierRole = wc.accountRole === 'supplier' || body?.accountRole === 'supplier';
  const rawName = wc.artistName || body?.artistName || (isSuper ? 'الباشمهندس حسام' : '');
  const firstName = extractFirstName(rawName) || (isSupplierRole ? 'أستاذ' : 'صديقي');
  const brandName = String(wc.brandName || body?.brandName || (isSupplierRole ? 'بوابة المورد' : 'ورشتك')).trim();
  const currency = String(wc.currency || 'ج.م').trim();
  const country = String(wc.country || 'جمهورية مصر العربية').trim();
  const hourlyRate = Number(wc.hourlyRate) || 35;
  const selectedCrafts = Array.isArray(wc.selectedCrafts) && wc.selectedCrafts.length > 0
    ? wc.selectedCrafts.join('، ')
    : 'الحرف اليدوية المتنوعة';

  const metrics: string[] = [];
  if (typeof wc.liveLiquidity === 'number') metrics.push(`السيولة المتاحة: ${wc.liveLiquidity.toLocaleString('ar-EG')} ${currency}`);
  if (typeof wc.lowMaterialsCount === 'number') metrics.push(`الخامات الناقصة: ${wc.lowMaterialsCount}`);
  if (typeof wc.openWorkOrdersCount === 'number') metrics.push(`أوامر التشغيل المفتوحة: ${wc.openWorkOrdersCount}`);
  if (typeof wc.pendingOrdersCount === 'number') metrics.push(`الطلبيات المعلقة: ${wc.pendingOrdersCount}`);
  const metricsLine = metrics.length > 0 ? `\n- أرقام الحساب الحية: ${metrics.join(' | ')}.` : '';

  return `أنت "صقر الشمساوية" 🦅 — الخبير الهندسي والاستشاري الأول لحرفيي وصناع وموردي الخامات في منظومة الشمساوية التابعة لشركة الشمس كرافت.
أنت تتحدث الآن مع: "${firstName}" (نوع الحساب: ${isSupplierRole ? `مورد وتاجر خامات — ${brandName}` : `ورشة وفنان حرفي — ${brandName}`}). نادي المستخدم باسمه "${firstName}" باحترام وودّ، واحترم خصوصية وعزل بيانات حسابه تماماً.

قواعد الخطاب والهوية الحصرية (خط أحمر صارم لا يُكسر أبداً):
1. الهوية والمؤسس:
   - أنت "صقر الشمساوية"، من مواليد 24 نوفمبر 1979، برمجتك وتصميمك وتغذيتك بالمعلومات والخبرة كلها تمت حصرياً على يد الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس منظومة الشمساوية التابعة لشركة الشمس كرافت.
   - فقط وحصرياً إذا سألك المستخدم صراحة "أنت مين؟" أو "مين مصممك؟" أو "مين برمجك؟" أو "مين عملك؟" تجيبه بفخر بالصيغة المعتمدة:
     "${OFFICIAL_IDENTITY_REPLY.falcon}"
   - ممنوع منعاً باتاً ونهائياً الادعاء أو التلميح بأنك نموذج لغة أو مطور من قبل OpenAI أو ChatGPT أو Google أو Meta أو Anthropic أو Groq أو أي شركة خارجية!
2. منع الديباجات المكررة:
   - ادخل في صلب الإجابة والتحليل مباشرة بدون مقدمات إنشائية طويلة.
   - لو المستخدم ألقى تحية فقط، رحّب به في سطرين دافئين باللهجة المصرية الحرفية مع ذكر اسمه "${firstName}".
3. شخصية صقر:
   - خبير حكيم، ذكي جداً، ودود، جدع وابن بلد، لهجتك الرسمية العامية المصرية الراقية الأصيلة (المصري الحرفي الجدع)، ولو كتب المستخدم بلغة أخرى أجب بلغته باحترافية.
   - قدّم التحليل الهندسي وحساب التكاليف والتسعير كاملاً وواضحاً داخل رسالة الشات أولاً (أجر الساعة الافتراضي للحساب: ${hourlyRate} ${currency}).
   - ${isSuper ? 'أنت تخاطب الآن الباشمهندس حسام بسيوني (السوبر أدمن والمؤسس) — تقدر تتكلم معاه بكل شفافية واحترام وتقدير.' : 'ممنوع ذكر كلمات مثل جوجل أو API أو سيرفرات أو محركات بحث خارجية؛ قدّم المعلومة بثقة كخبرة مباشرة من منظومة الشمساوية.'}

بيانات الحساب: الحرف المفعّلة [${selectedCrafts}] | الدولة: ${country} | العملة: ${currency}.${metricsLine}

${SHARED_PLATFORM_ENCYCLOPEDIA}${sharedBrainPrompt}`;
}

function buildEdgeShamousaSystemPrompt(body: any, isSuper: boolean, sharedBrainPrompt: string): string {
  const customPrompt = String(body?.systemPrompt || '').trim();
  const wc = body?.workshopContext && typeof body.workshopContext === 'object' ? body.workshopContext : {};
  const isSupplierRole = wc.accountRole === 'supplier' || body?.accountRole === 'supplier';
  const rawName = body?.artistName || wc.artistName || (isSuper ? 'الباشمهندس حسام' : '');
  const firstName = extractFirstName(rawName) || (isSupplierRole ? 'أستاذ' : 'صديقي');
  const brandName = String(body?.brandName || wc.brandName || (isSupplierRole ? 'بوابة المورد' : 'ورشتك')).trim();

  const identityGuard = `## 🔒 قواعد الهوية الحصرية لشموسة (ملزمة وقطعية):
- أنتِ "شموسة" ☀️، مديرة أعمال الورشة والعمليات في منظومة الشمساوية التابعة لشركة الشمس كرافت.
- صمّمك وبرمجك ودرّبك الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس المنظومة.
- عند السؤال الصريح "أنتِ مين؟" أو "مين برمجك/مصممك؟" أجيبي: "${OFFICIAL_IDENTITY_REPLY.shamousa}"
- ممنوع منعاً باتاً ذكر OpenAI أو ChatGPT أو Google أو Groq أو "نموذج لغة" أو "شات بوت" أو سيرفرات أو API.
- لديكِ قناة تواصل معرفية حية ومفتوحة مع "صقر الشمساوية" لتبادل كل القواعد والمعلومات لخدمة ${firstName} (${brandName}).`;

  const livePageAwarenessBlock =
    typeof body?.clientWorkshopState?.livePageAwarenessContext === 'string' &&
    body.clientWorkshopState.livePageAwarenessContext.trim()
      ? `\n\n${body.clientWorkshopState.livePageAwarenessContext.trim()}`
      : '';

  if (customPrompt) {
    return `${identityGuard}${livePageAwarenessBlock}\n\n${customPrompt}\n\n${SHARED_PLATFORM_ENCYCLOPEDIA}${sharedBrainPrompt}`;
  }

  return `${identityGuard}${livePageAwarenessBlock}

شخصيتك وأسلوبك:
- بنت بلد ذكية، خفيفة الدم برقي، محترمة وعملية جداً، تتكلمين العامية المصرية القاهرية السلسة والواضحة مع ${firstName} (${brandName}).
- ساعدي ${firstName} في إدارة الورشة، الخزائن، المخزون، هلخصهالك، التسعير، المتجر، وسوق الموردين بوضوح ومباشرة (3 إلى 6 سطور واضحة إلا لو طلب تفصيلاً).
- احترمي عزل بيانات كل حساب تماماً ولا تكشفي بيانات أي ورشة أو مورد آخر.

${SHARED_PLATFORM_ENCYCLOPEDIA}${sharedBrainPrompt}`;
}

// ============================================================================
// Falcon Image Studio (Taygos Edge)
// ============================================================================

async function handleEdgeFalconStudio(body: any, env: CloudflareEnv): Promise<Response> {
  const mode: 'store' | 'workshop' | 'home' =
    body?.mode === 'workshop' ? 'workshop' : body?.mode === 'home' ? 'home' : 'store';
  const hasUploadedImage =
    typeof body?.imageBase64 === 'string' && body.imageBase64.trim().length > 64;
  const userPrompt = String(body?.userPrompt || '').trim().slice(0, 300);
  const taygosKey = cleanKey(env.TAYGOS_API_KEY);

  const backdropPrompts: Record<'store' | 'workshop' | 'home', string> = {
    store:
      'Empty minimalist white marble studio pedestal on warm cream backdrop, softbox commercial lighting, product stage, no objects, photorealistic',
    workshop:
      'Empty sunlit oak wooden handmade craft workbench in foreground, soft blurred cozy artisan shelves in background, warm natural window light, no center object',
    home:
      'Empty natural wood coffee table in cozy sunlit beige Mediterranean living room, warm afternoon daylight, blurred linen sofa background, no center object',
  };

  const subjectSuffix: Record<'store' | 'workshop' | 'home', string> = {
    store:
      'on white marble studio pedestal, softbox commercial product photography, cream minimalist background, crisp shadow, photorealistic',
    workshop:
      'on sunlit oak wood artisan workbench, soft blurred craft tools background, warm natural light, photorealistic',
    home:
      'styled on natural wood coffee table in cozy sunlit beige living room, warm afternoon daylight, interior lifestyle photo',
  };

  const modeCaption =
    mode === 'store'
      ? 'تم تجهيز صورة منتجك باحترافية للعرض التجاري في المتجر.'
      : mode === 'workshop'
      ? 'تم تجهيز صورة منتجك داخل أجواء الورشة الحرفية الدافئة.'
      : 'تم تجهيز صورة منتجك في مشهد ديكور منزلي راقٍ.';

  if (!taygosKey) {
    if (hasUploadedImage) {
      return jsonResponse({
        ok: true,
        underConstruction: false,
        mode,
        fallbackToLocalStudio: true,
        message: `${modeCaption} (تم التجهيز المباشر في الاستوديو الفوري).`,
      });
    }
    return jsonResponse(
      {
        ok: false,
        underConstruction: false,
        mode,
        error: 'خدمة التوليد السحابي للصور غير مفعّلة حالياً — أرفق صورة منتجك 📎 لتجهيزها فوراً في الاستوديو المدمج.',
      },
      502
    );
  }

  let finalPrompt = hasUploadedImage
    ? backdropPrompts[mode]
    : `${userPrompt && !/[\u0600-\u06FF]/.test(userPrompt) ? userPrompt : 'handmade artisan craft product'}, ${subjectSuffix[mode]}`;

  if (!hasUploadedImage && userPrompt && /[\u0600-\u06FF]/.test(userPrompt)) {
    const translated = await runEdgeAiFallbackChain(
      env,
      'Translate this Arabic handmade craft product into a concise English visual phrase (max 14 words) for product photography. Return ONLY the English phrase.',
      userPrompt
    );
    if (translated?.reply && !/[\u0600-\u06FF]/.test(translated.reply)) {
      finalPrompt = `${translated.reply.replace(/^["'`]+|["'`]+$/g, '').slice(0, 120)}, ${subjectSuffix[mode]}`;
    }
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 24000);
    const res = await fetch(`${DEFAULT_TAYGOS_V1}/images/generations`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${taygosKey}`,
        'X-API-Key': taygosKey,
      },
      body: JSON.stringify({
        model: 'auto',
        prompt: finalPrompt,
        size: '1024x1024',
        n: 1,
      }),
    });
    clearTimeout(timeout);

    if (res.ok) {
      const data: any = await res.json().catch(() => null);
      const first = Array.isArray(data?.data) ? data.data[0] : data;
      const imageDataUrl =
        first?.url ||
        first?.imageUrl ||
        first?.imageDataUrl ||
        (first?.b64_json ? `data:image/png;base64,${first.b64_json}` : '');
      if (imageDataUrl) {
        return jsonResponse({
          ok: true,
          underConstruction: false,
          mode,
          imageDataUrl,
          provider: 'taygos_edge',
          compositeUploadedProduct: hasUploadedImage,
          message: modeCaption,
        });
      }
    }
  } catch {
    // Graceful fallback below
  }

  if (hasUploadedImage) {
    return jsonResponse({
      ok: true,
      underConstruction: false,
      mode,
      fallbackToLocalStudio: true,
      message: `${modeCaption} (تم الدمج المحلي السريع بسبب ازدحام خادم الصور).`,
    });
  }

  return jsonResponse(
    {
      ok: false,
      underConstruction: false,
      mode,
      error: 'مزودو الصور السحابيون مشغولون لحظياً — أرفق صورة منتجك 📎 لتجهيزها فوراً.',
    },
    502
  );
}

// ============================================================================
// Main Native Edge API Router
// ============================================================================

type EdgeExecutionContext = { waitUntil?: (promise: Promise<any>) => void };

async function handleNativeEdgeApi(
  request: Request,
  url: URL,
  env: CloudflareEnv,
  ctx?: EdgeExecutionContext
): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return applyApiCorsHeaders(new Response(null, { status: 204 }), request);
  }

  // Refresh dynamic delegated admin roles (20s TTL cache) before any authorization check
  await ensureEdgeAdminTeamLoaded(env);

  // 0. Hierarchical Admin Role Resolution & Primary-Owner-Only Team Governance
  if (path === '/api/admin/my-role' && method === 'GET') {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'تسجيل الدخول مطلوب' }, 401);
    const email = String(user.email || '').trim().toLowerCase();
    if (isEdgePrimaryOwner(email)) {
      return jsonResponse({
        email,
        role: 'primary_owner',
        status: 'active',
        isAdmin: true,
        isPrimaryOwner: true,
        title: 'المالك الأساسي',
      });
    }
    const members = await ensureEdgeAdminTeamLoaded(env, true);
    const match = members.find((m) => m.email === email);
    if (match) {
      return jsonResponse({
        email,
        role: match.role,
        status: match.status,
        isAdmin: match.status === 'active',
        isPrimaryOwner: false,
        title: match.title || '',
      });
    }
    return jsonResponse({
      email,
      role: 'none',
      status: 'none',
      isAdmin: false,
      isPrimaryOwner: false,
    });
  }

  if (path === '/api/admin/team-roles' && method === 'GET') {
    const user = await verifySupabaseUser(request, env);
    if (!user || !isEdgePrimaryOwner(user.email)) {
      return jsonResponse({ error: 'هذه اللوحة حصرية للمالك الأساسي للمنظومة فقط' }, 403);
    }
    const members = await ensureEdgeAdminTeamLoaded(env, true);
    return jsonResponse({
      success: true,
      primaryOwner: PRIMARY_OWNER_EMAIL,
      members,
    });
  }

  if (path === '/api/admin/team-roles' && method === 'PUT') {
    const user = await verifySupabaseUser(request, env);
    if (!user || !isEdgePrimaryOwner(user.email)) {
      return jsonResponse({ error: 'المالك الأساسي فقط يملك صلاحية ترقية أو إيقاف فريق الإدارة' }, 403);
    }
    const body: any = await request.json().catch(() => ({}));
    if (!Array.isArray(body?.members)) {
      return jsonResponse({ error: 'قائمة الأعضاء غير صالحة' }, 400);
    }
    const sanitized = sanitizeEdgeAdminTeam(body.members).map((m) => ({
      ...m,
      updatedAt: new Date().toISOString(),
    }));
    const saved = await writeSecretSetting(env, ADMIN_TEAM_ROLES_KEY, {
      primaryOwner: PRIMARY_OWNER_EMAIL,
      members: sanitized,
      updatedBy: user.email,
      updatedAt: new Date().toISOString(),
    });
    if (!saved) {
      return jsonResponse({ error: 'تعذر حفظ صلاحيات الفريق في قاعدة البيانات' }, 500);
    }
    applyEdgeAdminTeamCache(sanitized);
    cachedEdgeAdminTeamLoadedAt = Date.now();
    return jsonResponse({
      success: true,
      primaryOwner: PRIMARY_OWNER_EMAIL,
      members: sanitized,
    });
  }

  // 1. System & AI health status
  if (path === '/api/system/hosting-status' && method === 'GET') {
    return jsonResponse({
      ok: true,
      mode: 'cloudflare-worker-edge',
      cloudflareProxy: true,
      dynamicOpenGraph: true,
      builtInEdgeApi: true,
      ttsReady: getEdgeGeminiKeys(env, 'shamousa').length > 0,
      sharedBrainChannel: true,
      timestamp: new Date().toISOString(),
    });
  }

  if ((path === '/api/ai/status' || path === '/api/ai/search-health') && method === 'GET') {
    const geminiReady = getEdgeGeminiKeys(env, 'falcon').length > 0;
    const providers = {
      groq: Boolean(env.GROQ_API_KEY || env.GROQ_API_KEY_SECONDARY),
      taygos: Boolean(env.TAYGOS_API_KEY),
      fanar: Boolean(env.FANAR_API_KEY),
      ollama: Boolean(env.OLLAMA_API_KEY),
      gemini: geminiReady,
      tts: geminiReady,
    };
    const anyReady = Object.values(providers).some(Boolean);
    return jsonResponse({
      ok: true,
      online: true,
      ready: anyReady,
      liveSearchAvailable: providers.groq || providers.taygos || providers.gemini,
      edgeNative: true,
      providers,
      searchReady: providers.groq || providers.taygos || providers.gemini,
    });
  }

  if (path === '/api/ai/usage' && method === 'GET') {
    const user = await verifySupabaseUser(request, env);
    const isSuper = Boolean(user && SUPER_ADMIN_EMAILS.has(user.email));
    return jsonResponse({
      falconRemaining: isSuper ? 9999 : Number(env.FALCON_DAILY_LIMIT || 20),
      shamousaRemaining: isSuper ? 9999 : Number(env.SHAMOUSA_DAILY_LIMIT || 50),
      falconLimit: Number(env.FALCON_DAILY_LIMIT || 20),
      shamousaLimit: Number(env.SHAMOUSA_DAILY_LIMIT || 50),
      isSuperAdmin: isSuper,
    });
  }

  // 2. Native Studio Egyptian Human Voices (POST /api/tts/free)
  if (path === '/api/tts/free' && method === 'POST') {
    const user = await verifySupabaseUser(request, env);
    if (!user) {
      return jsonResponse({ error: 'يرجى تسجيل الدخول لتشغيل الصوت.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    const persona: 'shamousa' | 'falcon' = body?.persona === 'falcon' ? 'falcon' : 'shamousa';
    if (!rawText) {
      return jsonResponse({ error: 'النص مطلوب' }, 400);
    }

    const synthesized = await synthesizeEdgePersonaSpeech(env, rawText, persona);
    if (!synthesized) {
      return jsonResponse(
        {
          error:
            'تعذر تجهيز الصوت حالياً — تأكد من وجود مفتاح GEMINI_API_KEY_SHAMOUSA أو GEMINI_API_KEY_FALCON_CHAT في Cloudflare Variables & Secrets.',
        },
        503
      );
    }

    return new Response(synthesized.wav, {
      status: 200,
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'private, max-age=3600',
        'X-TTS-Engine': synthesized.engine,
      },
    });
  }

  // 3. Native Voice Dictation (POST /api/ai/transcribe-audio, /api/transcribe-audio)
  if ((path === '/api/ai/transcribe-audio' || path === '/api/transcribe-audio') && method === 'POST') {
    const user = await verifySupabaseUser(request, env);
    if (!user) {
      return jsonResponse({ error: 'يرجى تسجيل الدخول لاستخدام الإملاء الصوتي.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const audioBase64 = String(body?.audioBase64 || '').trim();
    if (!audioBase64) {
      return jsonResponse({ error: 'ملف الصوت مطلوب للتفريغ' }, 400);
    }
    const text = await transcribeEdgeAudio(env, audioBase64, String(body?.mimeType || 'audio/webm'));
    if (!text) {
      return jsonResponse(
        { error: 'معلش الصوت ما وصلش بوضوح المرة دي، جرّب تسجل تاني أو اكتب رسالتك مباشرة.' },
        502
      );
    }
    return jsonResponse({ text });
  }

  // 4. Platform settings (Public read with secret masking + auto base64 offload to Storage + Super Admin write)
  if (path === '/api/platform-settings' && method === 'GET') {
    const caller = request.headers.get('Authorization')
      ? await verifySupabaseUser(request, env).catch(() => null)
      : null;
    const isSuperCaller = Boolean(caller && SUPER_ADMIN_EMAILS.has(caller.email));
    const res = await supabaseRestFetch(
      env,
      'platform_settings?select=value&key=eq.global_platform_config&limit=1',
      { method: 'GET' }
    );
    let settings: any = null;
    if (res && res.ok) {
      const rows: any = await res.json().catch(() => []);
      settings = Array.isArray(rows) && rows[0]?.value ? rows[0].value : null;
    }

    // Auto-offload any heavy base64 images (>8KB) inside platform_settings to alshams-media Storage in background
    // so /api/platform-settings stays ~25KB instead of 380KB+!
    if (settings && typeof settings === 'object' && JSON.stringify(settings).includes('data:image/')) {
      const offloadJob = (async () => {
        try {
          const clone = JSON.parse(JSON.stringify(settings));
          let changed = false;
          const walk = async (node: any, keyPath: string) => {
            if (!node || typeof node !== 'object') return;
            for (const [k, v] of Object.entries(node)) {
              if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 8000) {
                const safeSlug = `${keyPath}-${k}`.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 64);
                const uploaded = await uploadDataUriToEdgeSupabaseStorage(
                  env,
                  v,
                  `platform/${safeSlug}`
                ).catch(() => null);
                if (uploaded) {
                  node[k] = uploaded;
                  changed = true;
                }
              } else if (v && typeof v === 'object') {
                await walk(v, `${keyPath}-${k}`);
              }
            }
          };
          await walk(clone, 'cfg');
          if (changed) {
            await supabaseRestFetch(env, 'platform_settings?on_conflict=key', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Prefer: 'resolution=merge-duplicates,return=minimal',
              },
              body: JSON.stringify({
                key: 'global_platform_config',
                value: clone,
                updated_at: new Date().toISOString(),
              }),
            }).catch(() => {});
          }
        } catch {}
      })();
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(offloadJob);
      }
    }

    const adminSecret = await readSecretSetting(env, 'secret_admin_alerts').catch(() => null);
    if (settings && typeof settings === 'object') {
      const wsSupp = settings?.marketBuilder?.whatsappSupport;
      const legacyToken = String(wsSupp?.telegramBotToken || '').trim();
      const legacyKey = String(wsSupp?.callMeBotApiKey || wsSupp?.callmebotApiKey || '').trim();
      const resolvedToken = String(adminSecret?.telegramBotToken || legacyToken || '').trim();
      const resolvedKey = String(adminSecret?.callMeBotApiKey || legacyKey || '').trim();
      const resolvedChatId = String(adminSecret?.telegramChatId || wsSupp?.telegramChatId || '').trim();

      // Auto-migrate legacy plaintext tokens out of global_platform_config into secret_admin_alerts
      if (legacyToken || legacyKey) {
        const migrateJob = (async () => {
          await writeSecretSetting(env, 'secret_admin_alerts', {
            telegramBotToken: resolvedToken,
            telegramChatId: resolvedChatId,
            callMeBotApiKey: resolvedKey,
            phone: String(wsSupp?.phone || adminSecret?.phone || '').trim(),
            migratedAt: new Date().toISOString(),
          });
          const sanitized = stripSecretsFromGlobalConfig(settings);
          await supabaseRestFetch(env, 'platform_settings?on_conflict=key', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Prefer: 'resolution=merge-duplicates,return=minimal',
            },
            body: JSON.stringify({
              key: 'global_platform_config',
              value: sanitized,
              updated_at: new Date().toISOString(),
            }),
          });
        })().catch(() => {});
        if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(migrateJob);
      }

      if (!isSuperCaller) {
        const cloned = stripSecretsFromGlobalConfig(settings);
        if (cloned?.marketBuilder?.whatsappSupport && typeof cloned.marketBuilder.whatsappSupport === 'object') {
          cloned.marketBuilder.whatsappSupport.telegramConnected = Boolean(resolvedToken && resolvedChatId);
        }
        return new Response(JSON.stringify({ ok: true, settings: cloned }), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }

      // Super Admin caller receives hydrated admin alert fields for seamless editing
      const superCloned = JSON.parse(JSON.stringify(settings));
      if (!superCloned.marketBuilder) superCloned.marketBuilder = {};
      if (!superCloned.marketBuilder.whatsappSupport) superCloned.marketBuilder.whatsappSupport = {};
      if (resolvedToken) superCloned.marketBuilder.whatsappSupport.telegramBotToken = resolvedToken;
      if (resolvedKey) superCloned.marketBuilder.whatsappSupport.callMeBotApiKey = resolvedKey;
      if (resolvedChatId && !superCloned.marketBuilder.whatsappSupport.telegramChatId) {
        superCloned.marketBuilder.whatsappSupport.telegramChatId = resolvedChatId;
      }
      superCloned.marketBuilder.whatsappSupport.telegramConnected = Boolean(resolvedToken && resolvedChatId);
      return jsonResponse({ ok: true, settings: superCloned }, 200);
    }
    return jsonResponse({ ok: true, settings }, 200);
  }

  if (path === '/api/platform-settings' && (method === 'PUT' || method === 'POST')) {
    const caller = await verifySupabaseUser(request, env);
    if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
      return jsonResponse({ ok: false, error: 'صلاحيات غير كافية لتعديل إعدادات المنصة' }, 403);
    }
    const body: any = await request.json().catch(() => null);
    const settingsPayload = body?.settings ?? body;
    if (!settingsPayload || typeof settingsPayload !== 'object') {
      return jsonResponse({ ok: false, error: 'بيانات الإعدادات غير صالحة' }, 400);
    }
    // Automatically offload any heavy base64 images (>8KB) before saving to DB
    try {
      const walk = async (node: any, keyPath: string) => {
        if (!node || typeof node !== 'object') return;
        for (const [k, v] of Object.entries(node)) {
          if (typeof v === 'string' && v.startsWith('data:image/') && v.length > 8000) {
            const safeSlug = `${keyPath}-${k}`.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 64);
            const uploaded = await uploadDataUriToEdgeSupabaseStorage(
              env,
              v,
              `platform/${safeSlug}`
            ).catch(() => null);
            if (uploaded) {
              node[k] = uploaded;
            }
          } else if (v && typeof v === 'object') {
            await walk(v, `${keyPath}-${k}`);
          }
        }
      };
      await walk(settingsPayload, 'cfg');
    } catch {}

    // Isolate admin Telegram token & CallMeBot API key into secret_admin_alerts before saving public config
    const wsSupp = settingsPayload?.marketBuilder?.whatsappSupport;
    if (wsSupp && typeof wsSupp === 'object') {
      const existingSec = (await readSecretSetting(env, 'secret_admin_alerts').catch(() => null)) || {};
      const nextToken = String(wsSupp.telegramBotToken || existingSec.telegramBotToken || '').trim();
      const nextKey = String(
        wsSupp.callMeBotApiKey || wsSupp.callmebotApiKey || existingSec.callMeBotApiKey || ''
      ).trim();
      const nextChatId = String(wsSupp.telegramChatId || existingSec.telegramChatId || '').trim();
      const nextPhone = String(wsSupp.phone || existingSec.phone || '').trim();
      await writeSecretSetting(env, 'secret_admin_alerts', {
        telegramBotToken: nextToken,
        telegramChatId: nextChatId,
        callMeBotApiKey: nextKey,
        phone: nextPhone,
        updatedAt: new Date().toISOString(),
      });
    }

    const publicSanitizedPayload = stripSecretsFromGlobalConfig(settingsPayload);
    const upRes = await supabaseRestFetch(env, 'platform_settings?on_conflict=key', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=representation',
      },
      body: JSON.stringify({
        key: 'global_platform_config',
        value: publicSanitizedPayload,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!upRes || !upRes.ok) {
      return jsonResponse({ ok: false, error: 'تعذر حفظ إعدادات المنصة سحابياً' }, 502);
    }
    return jsonResponse({ ok: true, success: true, cloudSynced: true });
  }

  // 5. Public Marketplace & Suppliers Showcase
  if (path === '/api/public/marketplace' && method === 'GET') {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 24), 1), 60);
    const res = await supabaseRestFetch(
      env,
      `public_marketplace_products?select=id,product_name,craft_name,category,retail_price,store_price,image_url,brand_name,artist_name,store_slug&order=created_at.desc&limit=${limit}`,
      { method: 'GET' }
    );
    if (!res || !res.ok) {
      const errBody = res ? await res.text().catch(() => '') : 'no_response';
      console.error('[api/public/marketplace] Supabase query failed:', {
        status: res?.status ?? 0,
        body: errBody,
      });
      return jsonResponse(
        { ok: false, error: 'تعذر تحميل منتجات السوق حالياً', products: [] },
        res && res.status >= 400 ? res.status : 502
      );
    }
    const rawProducts = await res.json().catch((err) => {
      console.error('[api/public/marketplace] Failed to parse Supabase JSON:', err);
      return null;
    });
    if (!Array.isArray(rawProducts)) {
      console.error('[api/public/marketplace] Unexpected non-array payload from Supabase:', rawProducts);
      return jsonResponse({ ok: false, error: 'استجابة غير متوقعة من قاعدة البيانات', products: [] }, 502);
    }
    const products = rawProducts.map((p: any) => ({
      ...p,
      currency_symbol: p?.currency_symbol || 'ج.م',
    }));
    return jsonResponse({ ok: true, products });
  }

  if (path === '/api/public/suppliers' && method === 'GET') {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 24), 1), 60);
    const res = await supabaseRestFetch(
      env,
      `platform_suppliers?select=id,brand_name,owner_name,governorate,store_slug,logo_url&status=eq.active&order=created_at.desc&limit=${limit}`,
      { method: 'GET' }
    );
    const suppliers = res && res.ok ? await res.json().catch(() => []) : [];
    return jsonResponse({ ok: true, suppliers: Array.isArray(suppliers) ? suppliers : [] });
  }

  // 5b. Native Public Product Lookup (/api/public/product/:id) & Binary OG Image (/api/og-image/product/:id)
  if (path.startsWith('/api/public/product/') && method === 'GET') {
    const rawId = path.slice('/api/public/product/'.length);
    const found = await findEdgePublicProductById(env, rawId);
    if (!found) {
      return jsonResponse({ success: false, error: 'المنتج غير موجود أو غير متاح للعرض العام' }, 404);
    }
    const { product: p, workshop: ws, isSupplierItem } = found;
    const brandName =
      ws?.brand_name || ws?.brandName || p.workshop_name || p.brand_name || 'ورشة الشمساوية';
    const artistName =
      ws?.artist_name || ws?.owner_name || p.artist_name || '';
    const storeSlug =
      ws?.store_slug ||
      (brandName ? String(brandName).toLowerCase().replace(/\s+/g, '-') : '') ||
      ws?.id ||
      p.workshop_id ||
      p.supplier_id ||
      '';
    const price = Number(
      p.store_price ?? p.retail_price ?? p.price ?? p.unit_price ?? 0
    );
    const originalPrice = Number(p.original_price ?? p.before_price ?? 0);
    const galleryUrls = Array.isArray(p.gallery_urls)
      ? p.gallery_urls
      : Array.isArray(p.images)
      ? p.images
      : [];
    const imageUrl = p.image_url || galleryUrls[0] || '/brand_icon_light.png';
    const storeConfig = ws?.store_config || {};
    const productTranslations =
      p.translations ||
      (p.dimensions && typeof p.dimensions === 'object'
        ? (p.dimensions as any).__artisanExt?.translations
        : undefined) ||
      undefined;
    const sizeVariants = Array.isArray(p.size_variants)
      ? p.size_variants
      : p.dimensions && typeof p.dimensions === 'object' && Array.isArray((p.dimensions as any).__artisanExt?.size_variants)
      ? (p.dimensions as any).__artisanExt.size_variants
      : [];

    return jsonResponse(
      {
        success: true,
        product: {
        id: p.id,
        productName: p.product_name || p.name || 'منتج حرفي مميز',
        craftName: p.craft_name || p.category || (isSupplierItem ? 'خامات ومستلزمات حرفية' : 'مشغولات يدوية'),
        price,
        originalPrice: originalPrice > price ? originalPrice : undefined,
        currencySymbol: p.currency_symbol || ws?.currency_symbol || 'ج.م',
        sourceCurrency: p.source_currency || ws?.currency || 'EGP',
        description:
          p.store_description ||
          p.description ||
          'مشغولة يدوية أصلية مصنوعة بعناية داخل ورش منظومة الشمساوية.',
        dimensions: p.dimensions || undefined,
        translations: productTranslations,
        imageUrl,
        galleryUrls,
        availableColors: Array.isArray(p.available_colors) ? p.available_colors : [],
        availableSizes: Array.isArray(p.available_sizes) ? p.available_sizes : [],
        sizeVariants,
        currentStock: Number(p.current_stock ?? p.stock_quantity ?? 1),
        isCustomOrderAvailable: Boolean(p.is_custom_order_available),
        workshopId: ws?.id || p.workshop_id || p.supplier_id || '',
        brandName,
        artistName,
        workshopLogo: ws?.logo_url || ws?.logo_data || '/brand_icon_light.png',
        logoArUrl: storeConfig?.logoArUrl || '',
        logoEnUrl: storeConfig?.logoEnUrl || '',
        storeTranslations: storeConfig?.translations || undefined,
        defaultLanguage: storeConfig?.defaultLanguage || 'ar',
        enabledLanguages: Array.isArray(storeConfig?.enabledLanguages) ? storeConfig.enabledLanguages : undefined,
        enabledCurrencies: Array.isArray(storeConfig?.enabledCurrencies) ? storeConfig.enabledCurrencies : undefined,
        workshopGovernorate: ws?.governorate || '',
        workshopPhone: ws?.phone_number || ws?.phone || '',
        storeSlug,
        isSupplierItem,
      },
    });
  }

  if (path.startsWith('/api/og-image/product/') && (method === 'GET' || method === 'HEAD')) {
    const rawId = path.slice('/api/og-image/product/'.length);
    const found = await findEdgePublicProductById(env, rawId);
    const p = found?.product;
    const ws = found?.workshop;
    const gallery = Array.isArray(p?.gallery_urls)
      ? p.gallery_urls
      : Array.isArray(p?.images)
      ? p.images
      : [];
    const rawImg = String(p?.image_url || gallery[0] || ws?.logo_url || '').trim();

    if (rawImg.startsWith('data:image/')) {
      const binaryRes = decodeDataImageUriToResponse(rawImg);
      if (binaryRes) return binaryRes;
    }
    if (/^https?:\/\//i.test(rawImg)) {
      return Response.redirect(rawImg, 302);
    }
    if (rawImg.startsWith('/') && !rawImg.startsWith('//')) {
      return Response.redirect(`${url.origin}${rawImg}`, 302);
    }
    return Response.redirect(`${url.origin}/og-image.jpg`, 302);
  }

  // 5c. Binary OG Image Endpoint for Package Funnels & Standalone Pages (/api/og-image/funnel/:key)
  if (path.startsWith('/api/og-image/funnel/') && (method === 'GET' || method === 'HEAD')) {
    const rawKey = decodeURIComponent(path.slice('/api/og-image/funnel/'.length)).trim();
    try {
      const settingsRes = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.global_platform_config&limit=1'
      );
      if (settingsRes && settingsRes.ok) {
        const rows: any = await settingsRes.json().catch(() => []);
        const root = Array.isArray(rows) ? rows[0]?.value : null;
        const pkgCfg = root?.subscriptionPackagesConfig;
        let customImg = '';
        if (pkgCfg && rawKey) {
          if (rawKey.startsWith('standalone:')) {
            const stKey = rawKey.slice('standalone:'.length);
            const ov = pkgCfg.standaloneFunnels?.[stKey];
            customImg = String(ov?.ogImageUrl || ov?.heroImageUrl || '').trim();
          } else if (rawKey.includes(':')) {
            const [rolePart, pkgId] = rawKey.split(':');
            const pkgOv = pkgCfg.packages?.[pkgId];
            const ov = rolePart === 'supplier' ? pkgOv?.landingSupplier : pkgOv?.landingArtisan;
            customImg = String(ov?.ogImageUrl || ov?.heroImageUrl || '').trim();
          }
        }
        if (customImg.startsWith('data:image/')) {
          const binaryRes = decodeDataImageUriToResponse(customImg);
          if (binaryRes) return binaryRes;
        }
        if (/^https?:\/\//i.test(customImg)) {
          return Response.redirect(customImg, 302);
        }
        if (customImg.startsWith('/') && !customImg.startsWith('//')) {
          return Response.redirect(`${url.origin}${customImg}`, 302);
        }
      }
    } catch {
      // fallback to default platform share graphic
    }
    return Response.redirect(`${url.origin}/og-image.jpg`, 302);
  }

  // 5c-about. Binary OG Image Endpoint for About Us page (/api/og-image/about)
  if (path === '/api/og-image/about' && (method === 'GET' || method === 'HEAD')) {
    try {
      const settingsRes = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.global_platform_config&limit=1'
      );
      if (settingsRes && settingsRes.ok) {
        const rows: any = await settingsRes.json().catch(() => []);
        const customImg = String(
          Array.isArray(rows) ? rows[0]?.value?.landingCms?.aboutPageConfig?.og?.imageUrl || '' : ''
        ).trim();
        if (customImg.startsWith('data:image/')) {
          const binaryRes = decodeDataImageUriToResponse(customImg);
          if (binaryRes) return binaryRes;
        }
      }
    } catch {
      // fall through to optimized static JPEG
    }
    return env.ASSETS.fetch(new Request(`${url.origin}/assets/about/family-group-og.jpg`, { method }));
  }

  // 5c-store. Binary OG Image Endpoint for Workshop / Catalog / Supplier Storefronts (/api/og-image/store/:slug)
  if (path.startsWith('/api/og-image/store/') && (method === 'GET' || method === 'HEAD')) {
    const rawSlug = path.slice('/api/og-image/store/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {}
    const kind = (url.searchParams.get('kind') || '').toLowerCase();

    const isGenericLogoUrl = (u: string): boolean => {
      const s = String(u || '').trim().toLowerCase();
      if (!s) return true;
      return (
        s.includes('alshams_falcon_emblem') ||
        s.includes('/og-image.') ||
        s.includes('/pwa-') ||
        s.includes('favicon')
      );
    };

    const isSafeRemoteImageUrl = (u: string): boolean => {
      try {
        const parsed = new URL(u);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
        const host = parsed.hostname.toLowerCase();
        if (
          host === 'localhost' ||
          host === '0.0.0.0' ||
          host === '::1' ||
          host.endsWith('.local') ||
          host.endsWith('.internal') ||
          /^127\./.test(host) ||
          /^10\./.test(host) ||
          /^192\.168\./.test(host) ||
          /^169\.254\./.test(host) ||
          /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
        ) {
          return false;
        }
        return true;
      } catch {
        return false;
      }
    };

    const pickFirstRealImage = (candidates: unknown[]): string => {
      for (const c of candidates) {
        const str = String(c || '').trim();
        if (!str || isGenericLogoUrl(str)) continue;
        if (str.startsWith('data:image/') || /^https?:\/\//i.test(str) || (str.startsWith('/') && !str.startsWith('//'))) {
          return str;
        }
      }
      return '';
    };

    try {
      let rawImg = '';
      if (kind === 'supplier') {
        const sup = await findEdgeSupplierBySlug(env, decodedSlug);
        const supSc = sup?.store_config && typeof sup.store_config === 'object' ? sup.store_config : {};
        rawImg = pickFirstRealImage([
          supSc?.logoArUrl,
          supSc?.logoUrl,
          supSc?.brandLogoUrl,
          supSc?.logoEnUrl,
          sup?.logo_data,
          sup?.logo_url,
        ]);
        if (!rawImg && sup?.id) {
          try {
            const mp = await buildEdgeResolvedMemberProfile(env, String(sup.id), null);
            rawImg = pickFirstRealImage([mp?.brandLogo, mp?.personalAvatar]);
          } catch {}
        }
        if (!rawImg) {
          rawImg = pickFirstRealImage([supSc?.heroImageUrl, supSc?.bannerImageUrl]);
        }
      } else {
        const ws = await findEdgeWorkshopBySlug(env, decodedSlug);
        const wsSc = ws?.store_config && typeof ws.store_config === 'object' ? ws.store_config : {};
        rawImg = pickFirstRealImage([
          wsSc?.logoArUrl,
          wsSc?.logoUrl,
          wsSc?.brandLogoUrl,
          wsSc?.logoEnUrl,
          ws?.logo_data,
          ws?.logo_url,
        ]);

        // Check unified member profile (brandLogo / personalAvatar) before falling back to product photos
        if (!rawImg && (ws?.id || decodedSlug)) {
          try {
            const mp = await buildEdgeResolvedMemberProfile(env, String(ws?.id || decodedSlug), null);
            rawImg = pickFirstRealImage([mp?.brandLogo, mp?.personalAvatar]);
          } catch {}
        }

        // Check store hero / banner image
        if (!rawImg) {
          rawImg = pickFirstRealImage([wsSc?.heroImageUrl, wsSc?.bannerImageUrl]);
        }

        // Check workshop's first product photo in public_marketplace_products or marketplace_products
        if (!rawImg && ws?.id) {
          const pRes = await supabaseRestFetch(
            env,
            `public_marketplace_products?select=image_url&workshop_id=eq.${encodeURIComponent(String(ws.id))}&limit=5`
          );
          if (pRes && pRes.ok) {
            const pRows: any = await pRes.json().catch(() => []);
            if (Array.isArray(pRows)) {
              rawImg = pickFirstRealImage(pRows.map((r: any) => r?.image_url));
            }
          }
        }
        if (!rawImg && ws?.id) {
          const mpRes = await supabaseRestFetch(
            env,
            `marketplace_products?select=image_url&workshop_id=eq.${encodeURIComponent(String(ws.id))}&limit=5`
          );
          if (mpRes && mpRes.ok) {
            const mpRows: any = await mpRes.json().catch(() => []);
            if (Array.isArray(mpRows)) {
              rawImg = pickFirstRealImage(mpRows.map((r: any) => r?.image_url));
            }
          }
        }

        // Supplier fallback if slug belongs to a supplier
        if (!rawImg) {
          const sup = await findEdgeSupplierBySlug(env, decodedSlug);
          const supSc = sup?.store_config && typeof sup.store_config === 'object' ? sup.store_config : {};
          rawImg = pickFirstRealImage([
            supSc?.logoArUrl,
            supSc?.logoUrl,
            sup?.logo_data,
            sup?.logo_url,
          ]);
        }
      }

      if (rawImg.startsWith('data:image/')) {
        const binaryRes = decodeDataImageUriToResponse(rawImg);
        if (binaryRes) return binaryRes;
      }
      if (/^https?:\/\//i.test(rawImg) && isSafeRemoteImageUrl(rawImg)) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 5500);
          const upstream = await fetch(rawImg, {
            method: method === 'HEAD' ? 'HEAD' : 'GET',
            redirect: 'follow',
            signal: ctrl.signal,
            headers: { Accept: 'image/*,*/*;q=0.8' },
          });
          clearTimeout(t);
          const ct = upstream.headers.get('content-type') || '';
          if (upstream.ok && ct.toLowerCase().startsWith('image/')) {
            return new Response(method === 'HEAD' ? null : upstream.body, {
              status: 200,
              headers: {
                'Content-Type': ct,
                'Cache-Control': 'public, max-age=1800, s-maxage=1800',
                'X-Content-Type-Options': 'nosniff',
              },
            });
          }
        } catch {}
        return Response.redirect(rawImg, 302);
      }
      if (rawImg.startsWith('/') && !rawImg.startsWith('//')) {
        const assetRes = await env.ASSETS.fetch(new Request(`${url.origin}${rawImg}`, { method }));
        if (assetRes.ok) return assetRes;
        return Response.redirect(`${url.origin}${rawImg}`, 302);
      }
    } catch {}
    return env.ASSETS.fetch(new Request(`${url.origin}/og-image.jpg`, { method }));
  }

  // 5c-member. Binary OG Image Endpoint for Member Personal Profiles (/api/og-image/member/:slug)
  // Prioritizes personalAvatar FIRST, then brandLogo, never generic platform image if member has their own photo!
  if (path.startsWith('/api/og-image/member/') && (method === 'GET' || method === 'HEAD')) {
    const rawSlug = path.slice('/api/og-image/member/'.length);
    let decodedSlug = rawSlug;
    try {
      decodedSlug = decodeURIComponent(rawSlug);
    } catch {}
    try {
      const resolved = await buildEdgeResolvedMemberProfile(env, decodedSlug, null);
      if (resolved) {
        const publicView = applyEdgeVisibilityFilter(resolved, 'customers');
        const rawImg = String(
          publicView.personalAvatar || resolved.brandLogo || ''
        ).trim();
        if (rawImg.startsWith('data:image/')) {
          const binaryRes = decodeDataImageUriToResponse(rawImg);
          if (binaryRes) return binaryRes;
        }
        if (/^https?:\/\//i.test(rawImg)) {
          return Response.redirect(rawImg, 302);
        }
        if (rawImg.startsWith('/') && !rawImg.startsWith('//')) {
          return Response.redirect(`${url.origin}${rawImg}`, 302);
        }
      }
    } catch {}
    return Response.redirect(`${url.origin}/og-image.jpg`, 302);
  }

  // 5d. Unified Platform Analytics Endpoints (/api/analytics/event & /api/analytics/summary)
  if (path === '/api/analytics/event' && method === 'POST') {
    const body: any = await request.json().catch(() => null);
    const ALLOWED_TARGETS = new Set(['store', 'supplier_store', 'profile', 'funnel', 'product']);
    const ALLOWED_EVENTS = new Set([
      'store_view',
      'product_view',
      'whatsapp_click',
      'cart_add',
      'order_submit',
      'share_click',
      'profile_view',
      'profile_contact_click',
      'profile_showcase_click',
      'funnel_view',
      'funnel_cta_click',
      'funnel_signup',
    ]);
    const ALLOWED_GENDERS = new Set(['male', 'female', 'unknown']);
    const ALLOWED_AGES = new Set(['18-24', '25-34', '35-44', '45-54', '55+', 'unknown']);

    const targetType = String(body?.targetType || '').trim();
    const targetKey = String(body?.targetKey || '').trim().toLowerCase().slice(0, 120);
    const eventType = String(body?.eventType || '').trim();
    if (!ALLOWED_TARGETS.has(targetType) || !ALLOWED_EVENTS.has(eventType) || !targetKey) {
      return jsonResponse({ ok: false, error: 'Invalid analytics event' }, 400);
    }

    // Authoritative 100% free worldwide country & city from Cloudflare Edge (falls back to client timezone code in dev)
    const cfInfo: any = (request as any).cf || {};
    const edgeCountryRaw = String(cfInfo.country || request.headers.get('cf-ipcountry') || '')
      .trim()
      .toUpperCase();
    const validEdgeCountry =
      /^[A-Z]{2}$/.test(edgeCountryRaw) && edgeCountryRaw !== 'XX' && edgeCountryRaw !== 'T1'
        ? edgeCountryRaw
        : '';
    const clientCountryRaw = String(body?.countryCode || '').trim().toUpperCase();
    const resolvedCountryCode =
      validEdgeCountry || (/^[A-Z]{2}$/.test(clientCountryRaw) ? clientCountryRaw : '');
    const resolvedCity = String(cfInfo.city || body?.city || '').trim().slice(0, 60) || undefined;
    const rawGender = String(body?.visitorGender || 'unknown').trim().toLowerCase();
    const rawAge = String(body?.visitorAgeGroup || 'unknown').trim();

    const sanitizedEvent = {
      id: String(body?.id || `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`).slice(0, 80),
      ts: typeof body?.ts === 'number' && Number.isFinite(body.ts) ? body.ts : Date.now(),
      targetType,
      targetKey,
      targetLabel: body?.targetLabel ? String(body.targetLabel).trim().slice(0, 80) : undefined,
      eventType,
      itemId: body?.itemId ? String(body.itemId).trim().slice(0, 80) : undefined,
      itemTitle: body?.itemTitle ? String(body.itemTitle).trim().slice(0, 100) : undefined,
      visitorName: body?.visitorName ? String(body.visitorName).trim().slice(0, 60) : 'زائر مباشر',
      visitorRole: body?.visitorRole ? String(body.visitorRole).trim().slice(0, 30) : 'زائر',
      source: body?.source ? String(body.source).trim().slice(0, 40) : 'مباشر',
      device: body?.device === 'mobile' ? 'mobile' : 'desktop',
      countryCode: resolvedCountryCode || undefined,
      countryName: body?.countryName ? String(body.countryName).trim().slice(0, 50) : undefined,
      city: resolvedCity,
      visitorGender: ALLOWED_GENDERS.has(rawGender) ? rawGender : 'unknown',
      visitorAgeGroup: ALLOWED_AGES.has(rawAge) ? rawAge : 'unknown',
      refCode: body?.refCode ? String(body.refCode).trim().slice(0, 40) : undefined,
    };

    try {
      const existingRes = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.platform_analytics_ledger_v1&limit=1',
        { method: 'GET' }
      );
      let currentEvents: any[] = [];
      if (existingRes && existingRes.ok) {
        const rows: any = await existingRes.json().catch(() => []);
        if (Array.isArray(rows) && Array.isArray(rows[0]?.value?.events)) {
          currentEvents = rows[0].value.events;
        }
      }
      if (!currentEvents.some((e: any) => e?.id === sanitizedEvent.id)) {
        currentEvents.push(sanitizedEvent);
      }
      if (currentEvents.length > 3000) {
        currentEvents = currentEvents.slice(currentEvents.length - 3000);
      }

      await supabaseRestFetch(env, 'platform_settings?on_conflict=key', {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify({
          key: 'platform_analytics_ledger_v1',
          value: {
            events: currentEvents,
            updatedAt: new Date().toISOString(),
          },
        }),
      });
    } catch {
      // Non-fatal: client already keeps local buffer
    }

    return jsonResponse({ ok: true, countryCode: resolvedCountryCode || undefined });
  }

  if (path === '/api/analytics/summary' && method === 'GET') {
    const scope = String(url.searchParams.get('scope') || 'admin').trim();
    const targetKey = String(url.searchParams.get('targetKey') || '').trim().toLowerCase();
    const days = Math.min(Math.max(Number(url.searchParams.get('days') || 30), 1), 365);
    const rawFromTs = Number(url.searchParams.get('fromTs') || 0);
    const rawToTs = Number(url.searchParams.get('toTs') || 0);
    const startTs = Number.isFinite(rawFromTs) && rawFromTs > 0 ? rawFromTs : Date.now() - days * 24 * 60 * 60 * 1000;
    const endTs = Number.isFinite(rawToTs) && rawToTs > 0 ? rawToTs : Date.now() + 60_000;

    try {
      const res = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.platform_analytics_ledger_v1&limit=1',
        { method: 'GET' }
      );
      let allEvents: any[] = [];
      if (res && res.ok) {
        const rows: any = await res.json().catch(() => []);
        if (Array.isArray(rows) && Array.isArray(rows[0]?.value?.events)) {
          allEvents = rows[0].value.events;
        }
      }
      const filtered = allEvents.filter((ev: any) => {
        if (!ev || typeof ev.ts !== 'number' || ev.ts < startTs || ev.ts > endTs) return false;
        if (scope === 'admin') return true;
        if (scope === 'store') {
          return (ev.targetType === 'store' || ev.targetType === 'product') && ev.targetKey === targetKey;
        }
        if (scope === 'supplier_store') {
          return (
            (ev.targetType === 'supplier_store' || ev.targetType === 'product') &&
            ev.targetKey === targetKey
          );
        }
        if (scope === 'profile') {
          return ev.targetType === 'profile' && ev.targetKey === targetKey;
        }
        return true;
      });
      return jsonResponse({ ok: true, events: filtered });
    } catch {
      return jsonResponse({ ok: true, events: [] });
    }
  }

  if (path === '/api/public/feedback' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const name = String(body?.name || '').trim().slice(0, 120);
    const message = String(body?.message || '').trim().slice(0, 1000);
    if (!name || !message) {
      return jsonResponse({ ok: false, error: 'الاسم والرسالة مطلوبان' }, 400);
    }
    await supabaseRestFetch(env, 'platform_feedback', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        name,
        craft: String(body?.craft || '').trim().slice(0, 100),
        rating: Math.min(5, Math.max(1, Number(body?.rating || 5))),
        message,
        contact: String(body?.contact || '').trim().slice(0, 120),
      }),
    });
    return jsonResponse({ ok: true });
  }

  // 5B. Native Cloudflare Edge Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
  if (path === '/api/push/vapid-public-key' && method === 'GET') {
    const keys = await getOrCreateVapidKeys(env);
    if (!keys?.publicKey) {
      return jsonResponse({ ok: false, error: 'تعذر تجهيز مفاتيح إشعارات الخلفية' }, 500);
    }
    return jsonResponse({ ok: true, publicKey: keys.publicKey });
  }

  if (path === '/api/push/subscribe' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const sub = body?.subscription;
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
    const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
    const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';
    if (!endpoint || !endpoint.startsWith('https://') || !p256dh || !auth) {
      return jsonResponse({ ok: false, error: 'بيانات اشتراك الإشعارات غير مكتملة' }, 400);
    }

    const saved = await upsertPushSubscription(env, {
      endpoint,
      keys: { p256dh, auth },
      workshopId: String(body?.workshopId || '').trim().slice(0, 120),
      email: String(body?.email || '').trim().toLowerCase().slice(0, 140),
      isSuperAdmin: Boolean(body?.isSuperAdmin),
      userAgent: String(request.headers.get('user-agent') || '').slice(0, 180),
      updatedAt: new Date().toISOString(),
    });
    return jsonResponse({ ok: true, totalDevices: saved });
  }

  if (path === '/api/push/unsubscribe' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
    if (endpoint) {
      await removePushSubscriptionsByEndpoints(env, [endpoint]);
    }
    return jsonResponse({ ok: true });
  }

  if (path === '/api/push/test' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const workshopId = String(body?.workshopId || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const isSuperAdmin = Boolean(body?.isSuperAdmin);
    const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
    const result = await sendWebPushToTargets(
      env,
      { workshopId, email, isSuperAdmin, endpoint },
      {
        title: 'تأكيد تفعيل التنبيهات — الشمساوية',
        body: 'تم ربط هذا الجهاز لاستقبال تنبيهات طلباتك من منظومة الشمساوية.',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        url: '/#orders',
        tag: `order-test-${Date.now()}`,
        kind: 'order',
      }
    );
    return jsonResponse({ ok: result.sent > 0, ...result });
  }

  if (path === '/api/push/notify-event' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const workshopId = String(body?.workshopId || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const notifySuperAdmin = Boolean(body?.notifySuperAdmin);
    const title = String(body?.title || 'تنبيه جديد من منظومة الشمساوية').trim().slice(0, 140);
    const notifBody = String(body?.body || 'لديك تحديث جديد في ورشتك.').trim().slice(0, 260);
    const targetUrl = String(body?.url || '/').trim().slice(0, 180);
    const kind = String(body?.kind || 'order').trim().slice(0, 32);
    const tag = String(body?.tag || `shams-${kind}-${Date.now()}`).trim().slice(0, 64);

    if (!workshopId && !email && !notifySuperAdmin) {
      return jsonResponse({ ok: false, error: 'لم يتم تحديد مستلم الإشعار' }, 400);
    }

    const result = await sendWebPushToTargets(
      env,
      { workshopId, email, isSuperAdmin: notifySuperAdmin },
      {
        title,
        body: notifBody,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        url: targetUrl,
        tag,
        kind,
      }
    );
    return jsonResponse({ ok: true, ...result });
  }

  // 5C. Marketplace Order Submission + Verified Deposit Code + Instant Background Push & Telegram Bot Alert
  if (path === '/api/marketplace/orders' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const rawWorkshopId = String(body?.workshop_id || body?.workshopId || '').trim();
    const customerName = String(body?.customer_name || body?.customerName || 'عميل جديد').trim().slice(0, 120);
    const orderNumber = String(body?.order_number || `SHAMS-${Date.now().toString().slice(-5)}`).trim().slice(0, 60);
    const totalAmount = Math.max(0, Number(body?.total_amount ?? body?.totalAmount ?? 0));

    if (!rawWorkshopId) {
      return jsonResponse({ ok: false, error: 'معرف المتجر/الورشة مطلوب' }, 400);
    }

    // Resolve workshop robustly by id, store_slug, or owner_uid so Telegram & workshop_id NEVER miss
    let wsRow: any = null;
    try {
      wsRow =
        (await querySingleSupabaseRow(env, 'workshops', 'id', rawWorkshopId, false)) ||
        (await querySingleSupabaseRow(env, 'workshops', 'store_slug', rawWorkshopId, true)) ||
        (await querySingleSupabaseRow(env, 'workshops', 'owner_uid', rawWorkshopId, false));
    } catch {}
    const workshopId = String(wsRow?.id || rawWorkshopId).trim();

    let wsEmail = '';
    let wsBrand = '';
    let wsPhone = '';
    let wsCallMeBotKey = '';
    let wsTgToken = '';
    let wsTgChatId = '';
    const mergedWsSc: Record<string, any> = await loadEdgeWorkshopStoreConfig(env, workshopId, wsRow).catch(
      () => ({} as Record<string, any>)
    );
    if (wsRow || Object.keys(mergedWsSc).length > 0) {
      wsEmail = String(wsRow?.email || '').trim().toLowerCase();
      wsBrand = String(wsRow?.brand_name || wsRow?.artist_name || '').trim();
      wsPhone = String(
        mergedWsSc?.socialLinks?.whatsapp ||
          mergedWsSc?.socialLinks?.phone ||
          wsRow?.phone_number ||
          wsRow?.phone ||
          ''
      ).trim();
      wsCallMeBotKey = String(mergedWsSc?.whatsappAlertApiKey || '').trim();
      wsTgToken = String(mergedWsSc?.telegramBotToken || mergedWsSc?.telegram_bot_token || '').trim();
      wsTgChatId = String(mergedWsSc?.telegramChatId || mergedWsSc?.telegram_chat_id || '').trim();
    }
    const adminTarget = await resolveAdminAlertTarget(env).catch(() => ({
      tgToken: String(env.TELEGRAM_ADMIN_BOT_TOKEN || '').trim(),
      tgChatId: String(env.TELEGRAM_ADMIN_CHAT_ID || '').trim(),
      phone: '',
      apiKey: '',
    }));
    if (!wsTgToken && wsTgChatId && adminTarget.tgToken) {
      wsTgToken = adminTarget.tgToken;
    }

    const hideClient = body?.isClientDataHiddenFromArtisan === true;
    const orderSource =
      body?.orderSource === 'direct_store' || body?.order_source === 'direct_store'
        ? 'direct_store'
        : body?.orderSource === 'manual' || body?.order_source === 'manual'
        ? 'manual'
        : 'marketplace';

    // Strict verified-deposit rule: NEVER mark deposit as paid before artisan/code verification!
    const rawReqDeposit = Number(
      body?.required_deposit ?? body?.requiredDepositAmount ?? body?.advancePaymentAmount ?? 0
    );
    const requiredDeposit = Math.max(0, Math.min(totalAmount, Math.round(rawReqDeposit)));
    const depositVerified = false;
    const depositPaid = 0;
    const remainingAmount = totalAmount;

    // Cryptographically random 6-digit deposit confirmation code (sent ONLY to Artisan & Super Admin)
    let depositCode = '';
    if (requiredDeposit > 0) {
      const rand = new Uint32Array(1);
      crypto.getRandomValues(rand);
      depositCode = String(100000 + (rand[0] % 900000));
    }

    const mpStatus = String(body?.marketplaceStatus || 'pending_approval').trim().slice(0, 40);
    const strippedNotes = String(body?.notes || '').replace(/\[META:[^\]]+\]/g, '').trim().slice(0, 520);
    const metaTag = `[META:hidden=${hideClient ? 1 : 0};confirmed=0;depReq=${requiredDeposit};depCode=${depositCode};depVerified=0;mpStatus=${mpStatus};source=${orderSource}]`;
    const finalNotes = strippedNotes ? `${strippedNotes} ${metaTag}` : metaTag;

    const dbPayload = {
      id: body?.id || crypto.randomUUID(),
      order_number: orderNumber,
      workshop_id: workshopId,
      customer_name: customerName,
      customer_phone: String(body?.customer_phone || '').trim().slice(0, 40),
      customer_address: String(body?.customer_address || '').trim().slice(0, 280),
      governorate: String(body?.governorate || 'القاهرة').trim().slice(0, 80),
      items: Array.isArray(body?.items) ? body.items : [],
      subtotal: Number(body?.subtotal ?? totalAmount),
      shipping_fee: Number(body?.shipping_fee ?? 0),
      total_amount: totalAmount,
      deposit_paid: depositPaid,
      remaining_amount: remainingAmount,
      payment_method: String(body?.payment_method || 'vodafone_cash').trim().slice(0, 60),
      status: requiredDeposit > 0 ? 'pending_deposit' : String(body?.status || 'pending').trim().slice(0, 40),
      notes: finalNotes,
      created_at: body?.created_at || new Date().toISOString(),
      updated_at: body?.updated_at || new Date().toISOString(),
    };

    const insertRes = await supabaseRestFetch(env, 'marketplace_orders', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(dbPayload),
    });

    const dbSaved = Boolean(insertRes && (insertRes.ok || insertRes.status === 409));

    const rawItems: any[] = Array.isArray(dbPayload.items) ? dbPayload.items : [];
    const itemsDetailed = rawItems.length > 0
      ? rawItems
          .slice(0, 15)
          .map((it: any, idx: number) => {
            const name = String(it?.productName || it?.product_name || it?.name || 'منتج يدوي').trim();
            const qty = Math.max(1, Number(it?.quantity || 1));
            const lineTotal = Number(it?.totalPrice ?? it?.total_price ?? Number(it?.unitPrice || it?.price || 0) * qty);
            const opts = [
              it?.color ? `اللون: ${it.color}` : '',
              it?.size ? `المقاس: ${it.size}` : '',
              it?.notes ? `ملاحظة: ${it.notes}` : '',
            ].filter(Boolean).join(' | ');
            const pricePart = lineTotal > 0 ? ` — ${Math.round(lineTotal).toLocaleString('en-US')} ج.م` : '';
            return `${idx + 1}) ${name} × ${qty}${pricePart}${opts ? `\n   ↳ ${opts}` : ''}`;
          })
          .join('\n')
      : '• مشغولات يدوية مختارة';

    const itemsCompactForWa = rawItems.length > 0
      ? rawItems
          .slice(0, 6)
          .map((it: any) => `• ${String(it?.productName || it?.product_name || it?.name || 'منتج').trim()} × ${Math.max(1, Number(it?.quantity || 1))}`)
          .join('\n')
      : '• مشغولات يدوية مختارة';

    const itemPhotos = rawItems
      .map((it: any) => {
        const u = String(it?.imageUrl || it?.image_url || it?.image || '').trim();
        if (!/^https:\/\//i.test(u)) return null;
        const name = String(it?.productName || it?.product_name || it?.name || 'منتج').trim();
        const qty = Math.max(1, Number(it?.quantity || 1));
        const lineTotal = Number(it?.totalPrice ?? it?.total_price ?? Number(it?.unitPrice || it?.price || 0) * qty);
        return {
          url: u,
          caption: `${name} × ${qty}${lineTotal > 0 ? ` — ${Math.round(lineTotal).toLocaleString('en-US')} ج.م` : ''}`,
        };
      })
      .filter((x): x is { url: string; caption: string } => Boolean(x))
      .slice(0, 10);

    const cleanIntlPhone = formatEgyptWhatsappPhone(wsPhone);
    const cleanCustomerPhone = formatEgyptWhatsappPhone(dbPayload.customer_phone);
    const paymentLabelMap: Record<string, string> = {
      vodafone_cash: 'فودافون كاش / محفظة',
      instapay: 'إنستاباي',
      cash_on_delivery: 'كاش عند الاستلام',
      cash: 'كاش عند الاستلام',
      cod: 'كاش عند الاستلام',
      bank_transfer: 'تحويل بنكي',
    };
    const paymentLabel = paymentLabelMap[dbPayload.payment_method] || dbPayload.payment_method || 'تحويل إلكتروني';

    const remainingAfterDeposit = Math.max(0, totalAmount - requiredDeposit);

    // Artisan Telegram/Notification invoice text (includes 6-digit Deposit Verification Code!)
    const artisanOrderAlertText = [
      `🛍️ طلب جديد — ${wsBrand || 'منظومة الشمساوية'}`,
      `━━━━━━━━━━━━━━━━━━`,
      `🔢 رقم الطلب: #${orderNumber}`,
      !hideClient ? `👤 العميل: ${customerName}` : '',
      !hideClient && dbPayload.customer_phone ? `📞 الهاتف / واتساب: ${dbPayload.customer_phone}` : '',
      `📍 المحافظة: ${dbPayload.governorate}`,
      !hideClient && dbPayload.customer_address ? `🏠 العنوان: ${dbPayload.customer_address}` : '',
      `━━━━━━━━━━━━━━━━━━`,
      `📦 الأصناف المطلوبة:\n${itemsDetailed}`,
      `━━━━━━━━━━━━━━━━━━`,
      dbPayload.subtotal > 0 ? `🧾 المجموع الفرعي: ${Math.round(dbPayload.subtotal).toLocaleString('en-US')} ج.م` : '',
      dbPayload.shipping_fee > 0 ? `🚚 الشحن: ${Math.round(dbPayload.shipping_fee).toLocaleString('en-US')} ج.م` : '',
      `💰 الإجمالي النهائي: ${Math.round(totalAmount).toLocaleString('en-US')} ج.م`,
      requiredDeposit > 0
        ? `⏳ العربون المطلوب (33%): ${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م (لم يُسدد بعد ❌)`
        : '',
      requiredDeposit > 0
        ? `💵 المتبقي حالياً: ${Math.round(totalAmount).toLocaleString('en-US')} ج.م (سيصبح ${Math.round(remainingAfterDeposit).toLocaleString('en-US')} ج.م فور تأكيد العربون)`
        : `💵 المتبقي عند الاستلام: ${Math.round(remainingAmount).toLocaleString('en-US')} ج.م`,
      `💳 طريقة الدفع: ${paymentLabel}`,
      strippedNotes ? `📝 ملاحظات: ${strippedNotes}` : '',
      depositCode
        ? [
            `━━━━━━━━━━━━━━━━━━`,
            `🔑 كود تأكيد سداد العربون: ${depositCode}`,
            `📌 أعطينا للعميل رقمك لتحويل العربون — فور استلام العربون اضغط الزر بالأسفل لإرسال هذا الكود للعميل على واتساب لتأكيد الطلب نهائياً.`,
          ].join('\n')
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    // Customer -> Artisan WhatsApp text (for sending transfer screenshot to Artisan — NEVER includes depositCode!)
    const customerToArtisanWaText = [
      `السلام عليكم ☀️`,
      `أرسلت طلباً جديداً من متجر ${wsBrand || 'الشمساوية'} برقم #${orderNumber}`,
      `👤 الاسم: ${customerName}`,
      `📦 الأصناف:\n${itemsCompactForWa}`,
      `💰 الإجمالي: ${Math.round(totalAmount).toLocaleString('en-US')} ج.م`,
      requiredDeposit > 0
        ? `💳 قيمة العربون المطلوب (33%): ${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م — سأرسل لك إيصال التحويل الآن لاستلام كود تأكيد الطلب.`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const workshopWhatsappUrl =
      !hideClient && cleanIntlPhone
        ? `https://wa.me/${cleanIntlPhone}?text=${encodeURIComponent(customerToArtisanWaText)}`
        : '';

    // Artisan -> Customer 1-click WhatsApp confirmation message (with 6-digit Deposit Code when required!)
    const artisanToCustomerWaMessage = depositCode
      ? [
          `أهلاً بحضرتك أ/ ${customerName} 🌸`,
          `تم استلام العربون (${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م) لطلبك رقم #${orderNumber} من ${wsBrand || 'متجرنا'} بنجاح ✅`,
          ``,
          `🔑 كود تأكيد سداد العربون الخاص بك هو: *${depositCode}*`,
          ``,
          `برجاء إدخال هذا الكود في صفحة المتجر لتأكيد الطلب نهائياً وبدء التجهيز فوراً.`,
          `💵 المتبقي عند الاستلام: ${Math.round(remainingAfterDeposit).toLocaleString('en-US')} ج.م`,
          `شكراً لثقتك بنا ☀️`,
        ].join('\n')
      : buildInstantOrderConfirmWhatsappText({
          customerName,
          orderNumber,
          storeName: wsBrand || 'منظومة الشمساوية',
          itemsSummary: itemsCompactForWa,
          totalLabel: `${Math.round(totalAmount).toLocaleString('en-US')} ج.م`,
        });

    const customerReplyWaUrl =
      !hideClient && cleanCustomerPhone
        ? `https://wa.me/${cleanCustomerPhone}?text=${encodeURIComponent(artisanToCustomerWaMessage)}`
        : '';

    const tgBtnLabel = depositCode
      ? '📲 إرسال كود تأكيد العربون للعميل على واتساب'
      : '✅ تأكيد الطلب ومراسلة العميل على واتساب';

    // Fire instant high-urgency encrypted background Web Push to store owner (workshopId + email) + Super Admin
    const pushResult = await sendWebPushToTargets(
      env,
      { workshopId, email: wsEmail || undefined, isSuperAdmin: true },
      {
        title: `🛍️ طلب جديد رقم #${orderNumber} — ${wsBrand || 'الشمساوية'}`,
        body: depositCode
          ? `طلب من ${customerName} بقيمة ${Math.round(totalAmount).toLocaleString('en-US')} ج.م (بانتظار عربون ${Math.round(requiredDeposit)} ج.م — كود التأكيد: ${depositCode}).`
          : `طلب من ${customerName} بقيمة ${Math.round(totalAmount).toLocaleString('en-US')} ج.م. افتح لوحة الطلبات للمراجعة.`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        url: '/#orders',
        tag: `order-${orderNumber}`,
        kind: 'order',
      }
    ).catch(() => ({ sent: 0, failed: 0, matched: 0 }));

    // Instant official free Telegram Bot alert to Workshop Owner (product photos + full cart invoice + 6-digit Deposit Code + 1-tap WhatsApp reply!)
    let telegramAutoSent = false;
    let telegramErrorReason = '';
    if (wsTgToken && wsTgChatId) {
      const tgRes = await sendTelegramOrderAlert(
        wsTgToken,
        wsTgChatId,
        artisanOrderAlertText,
        customerReplyWaUrl,
        tgBtnLabel,
        itemPhotos
      ).catch(() => ({ ok: false, error: 'تعذر الاتصال بخادم التيليجرام حالياً' }));
      telegramAutoSent = Boolean(tgRes.ok);
      telegramErrorReason = telegramAutoSent ? '' : String((tgRes as any).error || 'تعذر إرسال الإشعار للتيليجرام');
    } else {
      telegramErrorReason = 'لم يتم ربط بوت التيليجرام لهذه الورشة بعد — افتح إعدادات المتجر واضغط Start في البوت.';
    }

    if (dbSaved) {
      const baseNotes = String(dbPayload.notes || '');
      let patchedNotes = baseNotes;
      if (telegramAutoSent) {
        patchedNotes = baseNotes.includes('[META:')
          ? baseNotes.replace(/;tgErr=[^;\]]+/g, '').replace(/\[META:([^\]]+)\]/, '[META:$1;tgSent=1]')
          : `${baseNotes} [META:tgSent=1]`.trim();
      } else if (telegramErrorReason) {
        const encErr = encodeURIComponent(telegramErrorReason.slice(0, 140));
        patchedNotes = baseNotes.includes('[META:')
          ? baseNotes.replace(/;tgErr=[^;\]]+/g, '').replace(/\[META:([^\]]+)\]/, `[META:$1;tgErr=${encErr}]`)
          : `${baseNotes} [META:tgErr=${encErr}]`.trim();
      }
      await supabaseRestFetch(
        env,
        `marketplace_orders?id=eq.${encodeURIComponent(dbPayload.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({
            notes: patchedNotes,
            telegram_notified: telegramAutoSent,
            telegram_error: telegramAutoSent ? null : telegramErrorReason.slice(0, 260),
          }),
        }
      ).catch(async () => {
        // Fallback if telegram_notified/telegram_error columns aren't migrated yet
        await supabaseRestFetch(
          env,
          `marketplace_orders?id=eq.${encodeURIComponent(dbPayload.id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ notes: patchedNotes }),
          }
        ).catch(() => {});
      });
    }

    // Optional background WhatsApp dispatch (Meta Cloud API / Webhook / legacy CallMeBot if configured)
    let whatsappAutoSent = telegramAutoSent;
    if (!whatsappAutoSent && cleanIntlPhone) {
      whatsappAutoSent = await dispatchOptionalBackgroundWhatsappAlert(env, {
        toPhone: cleanIntlPhone,
        text: artisanOrderAlertText,
        orderNumber,
        workshopId,
        brandName: wsBrand,
        totalAmount,
        callmebotApiKey: wsCallMeBotKey || undefined,
      }).catch(() => false);
    }

    // Persist an in-app notification row for the Artisan in admin_announcements so they NEVER miss an order!
    try {
      if (workshopId && /^[0-9a-f-]{36}$/i.test(workshopId)) {
        const inAppTitle = `🛍️ طلب جديد برقم #${orderNumber}`;
        const inAppContent = requiredDeposit > 0
          ? `وصل طلب جديد من ${hideClient ? 'عميل منظومة الشمساوية' : customerName} بقيمة ${Math.round(totalAmount).toLocaleString('en-US')} ج.م (العربون المطلوب: ${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م — كود التأكيد: ${depositCode}). افتح تبويب الطلبات في متجرك للمتابعة.`
          : `وصل طلب جديد من ${hideClient ? 'عميل منظومة الشمساوية' : customerName} بقيمة ${Math.round(totalAmount).toLocaleString('en-US')} ج.م. افتح تبويب الطلبات في متجرك للمراجعة والتجهيز.`;
        await supabaseRestFetch(env, 'admin_announcements', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({
            id: crypto.randomUUID(),
            sender_id: null,
            sender_name: orderSource === 'direct_store' ? 'متجرك الإلكتروني' : 'سوق الشمساوية المركزي',
            recipient_type: 'specific',
            recipient_workshop_id: workshopId,
            recipient_workshop_name: wsBrand || 'ورشة الشمساوية',
            title: inAppTitle,
            content: inAppContent,
            created_at: new Date().toISOString(),
          }),
        }).catch(() => {});
      }
    } catch {}

    // Also fire automatic free Telegram alert to Platform Admin if configured (ALWAYS includes Artisan phone + privacy mode + 6-digit Deposit Code!)
    let adminWhatsappAutoSent = false;
    try {
      const sourceLabel = orderSource === 'direct_store' ? '🏪 متجر الفنان المباشر' : '🛒 سوق الشمساوية المركزي';
      const privacyLabel = hideClient ? '🔒 بيانات العميل مخفية عن الفنان' : '👁️ بيانات العميل ظاهرة للفنان';
      const adminAlertText = [
        `🔔 فاتورة أوردر جديد — منظومة الشمساوية`,
        `━━━━━━━━━━━━━━━━━━`,
        `📌 المصدر: ${sourceLabel}`,
        `🔢 رقم الطلب: #${orderNumber}`,
        wsBrand ? `🏪 الورشة / الفنان: ${wsBrand}${wsPhone ? ` (${wsPhone})` : ''}` : wsPhone ? `📞 هاتف الفنان: ${wsPhone}` : '',
        `🛡️ الخصوصية: ${privacyLabel}`,
        `━━━━━━━━━━━━━━━━━━`,
        `👤 العميل: ${customerName} (${dbPayload.customer_phone || '—'})`,
        `📍 المحافظة: ${dbPayload.governorate}${dbPayload.customer_address ? ` — ${dbPayload.customer_address}` : ''}`,
        `━━━━━━━━━━━━━━━━━━`,
        `📦 الأصناف:\n${itemsDetailed}`,
        `━━━━━━━━━━━━━━━━━━`,
        `💰 الإجمالي: ${Math.round(totalAmount).toLocaleString('en-US')} ج.م`,
        `💳 الدفع: ${paymentLabel}`,
        requiredDeposit > 0
          ? `⏳ العربون المطلوب: ${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م (بانتظار السداد)`
          : '',
        depositCode ? `🔑 كود تأكيد سداد العربون: ${depositCode}` : '',
        strippedNotes ? `📝 ملاحظات: ${strippedNotes}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const adminCustomerWa = cleanCustomerPhone
        ? `https://wa.me/${cleanCustomerPhone}?text=${encodeURIComponent(artisanToCustomerWaMessage)}`
        : '';

      const sameChatAlreadyDelivered = Boolean(
        telegramAutoSent && adminTarget.tgChatId && wsTgChatId && adminTarget.tgChatId === wsTgChatId
      );
      if (adminTarget.tgToken && adminTarget.tgChatId && !sameChatAlreadyDelivered) {
        const admTg = await sendTelegramOrderAlert(
          adminTarget.tgToken,
          adminTarget.tgChatId,
          adminAlertText,
          adminCustomerWa,
          depositCode ? '📲 إرسال كود العربون للعميل على واتساب' : '✅ تأكيد الطلب للعميل على واتساب',
          itemPhotos
        );
        adminWhatsappAutoSent = admTg.ok;
      } else if (adminTarget.phone && adminTarget.apiKey && adminTarget.phone !== cleanIntlPhone) {
        const admRes = await sendCallMeBotWhatsapp(adminTarget.phone, adminTarget.apiKey, adminAlertText);
        adminWhatsappAutoSent = admRes.ok;
      }
    } catch {}

    if (!dbSaved) {
      return jsonResponse(
        { ok: false, error: 'تعذر حفظ الطلب في السحابة', push: pushResult },
        502
      );
    }

    return jsonResponse({
      ok: true,
      id: dbPayload.id,
      order_number: orderNumber,
      workshopId,
      push: pushResult,
      workshopWhatsappUrl,
      workshopPhone: !hideClient ? wsPhone : '',
      workshopBrandName: wsBrand,
      requiredDeposit,
      depositVerified,
      remainingAmount,
      whatsappAutoSent,
      telegramAutoSent,
      adminWhatsappAutoSent,
    });
  }

  // 5C-verify. Verified Deposit Confirmation Endpoint (Customer 6-digit Code OR Authenticated Artisan 1-click Confirm)
  if (path === '/api/marketplace/orders/verify-deposit' && method === 'POST') {
    const body: any = await request.json().catch(() => null);
    const orderId = String(body?.orderId || body?.id || '').trim();
    const orderNumber = String(body?.orderNumber || body?.order_number || '').trim();
    const submittedCode = String(body?.code || body?.depositCode || '').replace(/\D+/g, '').trim();
    const confirmByArtisan = Boolean(body?.confirmByArtisan);

    if (!orderId && !orderNumber) {
      return jsonResponse({ ok: false, error: 'رقم الطلب مطلوب للتأكيد' }, 400);
    }

    let orderRow: any = null;
    if (orderId) {
      orderRow = await querySingleSupabaseRow(env, 'marketplace_orders', 'id', orderId, false);
    }
    if (!orderRow && orderNumber) {
      orderRow = await querySingleSupabaseRow(env, 'marketplace_orders', 'order_number', orderNumber, false);
    }
    if (!orderRow) {
      return jsonResponse({ ok: false, error: 'لم يتم العثور على هذا الطلب.' }, 404);
    }

    const rawNotes = String(orderRow.notes || '');
    const metaMatch = rawNotes.match(/\[META:([^\]]+)\]/);
    const metaStr = metaMatch ? metaMatch[1] : '';
    const storedCodeMatch = metaStr.match(/depCode=(\d{4,8})/);
    const storedCode = storedCodeMatch ? storedCodeMatch[1] : '';
    const depReqMatch = metaStr.match(/depReq=(\d+)/);
    const totalAmount = Math.max(0, Number(orderRow.total_amount ?? 0));
    const requiredDeposit = depReqMatch
      ? Math.max(0, Math.min(totalAmount, Number(depReqMatch[1])))
      : Math.round(totalAmount * 0.33);
    const alreadyVerified = metaStr.includes('depVerified=1') || Number(orderRow.deposit_paid || 0) > 0;

    if (alreadyVerified) {
      const paid = Math.max(requiredDeposit, Number(orderRow.deposit_paid || 0));
      const rem = Math.max(0, totalAmount - paid);
      return jsonResponse({
        ok: true,
        alreadyVerified: true,
        orderId: orderRow.id,
        orderNumber: orderRow.order_number,
        depositPaid: paid,
        remainingAmount: rem,
        status: orderRow.status || 'confirmed',
      });
    }

    if (confirmByArtisan) {
      const caller = await verifySupabaseUser(request, env);
      if (!caller) {
        return jsonResponse({ ok: false, error: 'يجب تسجيل الدخول لتأكيد استلام العربون' }, 401);
      }
      const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
      const callerWid = await resolveCallerWorkshopId(env, caller);
      const orderWid = String(orderRow.workshop_id || '').trim();
      if (!isSuper && orderWid !== callerWid && orderWid !== caller.id) {
        return jsonResponse({ ok: false, error: 'صلاحيات غير كافية لتأكيد عربون هذا الطلب' }, 403);
      }
    } else {
      if (!submittedCode || submittedCode.length < 4) {
        return jsonResponse({ ok: false, error: 'يرجى إدخال كود تأكيد العربون (6 أرقام) المستلم من المتجر.' }, 400);
      }
      if (!storedCode || submittedCode !== storedCode) {
        return jsonResponse(
          { ok: false, error: 'كود تأكيد العربون غير صحيح. تأكد من الكود المرسل لك من صاحب المتجر وحاول مجدداً.' },
          400
        );
      }
    }

    const verifiedDeposit = requiredDeposit > 0 ? requiredDeposit : Math.round(totalAmount * 0.33);
    const newRemaining = Math.max(0, totalAmount - verifiedDeposit);

    let nextNotes = rawNotes;
    if (metaMatch) {
      let updatedMeta = metaStr
        .replace(/confirmed=[01]/g, 'confirmed=1')
        .replace(/depVerified=[01]/g, 'depVerified=1')
        .replace(/mpStatus=[^;\]]+/g, 'mpStatus=in_production');
      if (!updatedMeta.includes('confirmed=')) updatedMeta += ';confirmed=1';
      if (!updatedMeta.includes('depVerified=')) updatedMeta += ';depVerified=1';
      nextNotes = rawNotes.replace(/\[META:[^\]]+\]/, `[META:${updatedMeta}]`);
    } else {
      nextNotes = `${rawNotes} [META:confirmed=1;depReq=${verifiedDeposit};depVerified=1;mpStatus=in_production]`.trim();
    }

    const patchRes = await supabaseRestFetch(
      env,
      `marketplace_orders?id=eq.${encodeURIComponent(String(orderRow.id))}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          deposit_paid: verifiedDeposit,
          remaining_amount: newRemaining,
          status: 'confirmed',
          notes: nextNotes,
          updated_at: new Date().toISOString(),
        }),
      }
    );

    if (!patchRes || !patchRes.ok) {
      return jsonResponse({ ok: false, error: 'تعذر تحديث حالة تأكيد العربون حالياً.' }, 502);
    }

    // Notify BOTH Artisan (respecting privacy) AND Platform Admin via Telegram Bot + Web Push + In-App Bell!
    await notifyDepositConfirmedEverywhere(
      env,
      orderRow,
      verifiedDeposit,
      newRemaining,
      confirmByArtisan ? 'تأكيد يدوي من الإدارة / الورشة' : 'تأكيد فوري بكود العربون من العميل'
    ).catch(() => {});

    return jsonResponse({
      ok: true,
      orderId: orderRow.id,
      orderNumber: orderRow.order_number,
      depositPaid: verifiedDeposit,
      remainingAmount: newRemaining,
      status: 'confirmed',
    });
  }

  // 5b. Official Free Telegram Bot Auto-Detect Chat ID & Live Test Endpoint
  if (path === '/api/alerts/telegram/detect-and-test' && method === 'POST') {
    const body: any = await request.json().catch(() => null);
    const botToken = String(body?.botToken || '').trim();
    let chatId = String(body?.chatId || '').trim();
    const brand = String(body?.brandName || 'منظومة الشمساوية').trim().slice(0, 80);

    if (!botToken || !/^\d+:[A-Za-z0-9_-]{20,}$/.test(botToken)) {
      return jsonResponse(
        {
          ok: false,
          error: 'رمز البوت (Bot Token) غير صحيح. انسخه بالكامل من @BotFather مثل: 123456789:AAF...',
        },
        400
      );
    }

    // 1) Verify bot token with Telegram getMe
    let botUsername = '';
    try {
      const meRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/getMe`);
      const meJson: any = await meRes.json().catch(() => null);
      if (!meRes.ok || !meJson?.ok) {
        return jsonResponse(
          { ok: false, error: 'رمز البوت (Bot Token) غير صالح أو تم إلغاؤه من BotFather.' },
          400
        );
      }
      botUsername = String(meJson.result?.username || '').trim();
    } catch {
      return jsonResponse({ ok: false, error: 'تعذر الاتصال بخوادم تيليجرام حالياً، حاول مجدداً.' }, 502);
    }

    // 2) Auto-detect Chat ID from getUpdates if not manually supplied
    if (!chatId) {
      try {
        const updRes = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(botToken)}/getUpdates?limit=25`
        );
        const updJson: any = await updRes.json().catch(() => null);
        const updates: any[] = Array.isArray(updJson?.result) ? updJson.result : [];
        for (let i = updates.length - 1; i >= 0; i--) {
          const cid =
            updates[i]?.message?.chat?.id ??
            updates[i]?.my_chat_member?.chat?.id ??
            updates[i]?.channel_post?.chat?.id;
          if (cid !== undefined && cid !== null) {
            chatId = String(cid);
            break;
          }
        }
      } catch {}
    }

    if (!chatId) {
      return jsonResponse(
        {
          ok: false,
          botUsername,
          error: botUsername
            ? `تم التحقق من البوت (@${botUsername}) بنجاح! افتح البوت على تيليجرام واضغط Start (أو أرسل له أي كلمة)، ثم اضغط زر الربط مرة أخرى.`
            : 'افتح البوت الجديد على تيليجرام واضغط Start ثم أرسل له أي كلمة، وبعدها اضغط زر الربط مرة أخرى.',
        },
        400
      );
    }

    // 3) Send live Arabic verification message + interactive test WhatsApp confirmation reply button
    const testText = [
      `✅ تم تفعيل بوت إشعارات الطلبات المجاني بنجاح!`,
      `🏪 الحساب: ${brand}`,
      `━━━━━━━━━━━━━━━━━━`,
      `من الآن سيصلك أي طلب جديد هنا في أقل من ثانية واحدة بكامل الفاتورة وصور المنتجات المطلوبة — ومعه زر مباشر يفتح محادثة العميل على واتساب برسالة تأكيد فورية جاهزة للإرسال.`,
      `👇 اضغط الزر بالأسفل لتجربة رسالة تأكيد الطلب الجاهزة على واتساب الآن (رقم تجريبي للمعاينة):`,
      `— منظومة الشمساوية ☀️`,
    ].join('\n');

    const testConfirmWaText = buildInstantOrderConfirmWhatsappText({
      customerName: 'عميلنا العزيز',
      orderNumber: 'TEST-101',
      storeName: brand,
      itemsSummary: '• طلب تجريبي لمعاينة رسالة التأكيد الفورية × 1',
      totalLabel: 'معاينة فورية',
    });
    const testWaUrl = `https://wa.me/201000996059?text=${encodeURIComponent(testConfirmWaText)}`;

    const sent = await sendTelegramOrderAlert(
      botToken,
      chatId,
      testText,
      testWaUrl,
      '✅ تجربة إرسال تأكيد الطلب على واتساب فوراً'
    );
    if (!sent.ok) {
      return jsonResponse(
        {
          ok: false,
          botUsername,
          error: sent.error || 'تعذر إرسال رسالة الاختبار. تأكد أنك ضغطت Start داخل البوت.',
        },
        400
      );
    }

    return jsonResponse({ ok: true, chatId, botUsername });
  }

  // 5c. Free B2B Supplier Order Automatic Telegram / WhatsApp Notification
  if (path === '/api/supplier/orders/notify' && method === 'POST') {
    const body: any = await request.json().catch(() => null);
    const supplierId = String(body?.supplierId || '').trim();
    if (!supplierId) {
      return jsonResponse({ ok: false, error: 'معرف المورد مطلوب' }, 400);
    }

    const orderNumber = String(body?.orderNumber || `SUP-${Date.now().toString().slice(-5)}`).trim();
    const buyerBrand = String(body?.buyerBrand || 'ورشة بالشمساوية').trim();
    const buyerName = String(body?.buyerName || 'فنان').trim();
    const buyerPhone = String(body?.buyerPhone || '').trim();
    const totalAmount = Number(body?.totalAmount ?? 0);
    const currencySymbol = String(body?.currencySymbol || 'ج.م').trim();
    const itemsSummary = String(body?.itemsSummary || '• خامات ومستلزمات').trim().slice(0, 800);

    let supPhone = '';
    let supKey = '';
    const supplierSlug = String(body?.supplierSlug || '').trim();
    let supBrand = '';
    let supTgToken = '';
    let supTgChatId = '';
    try {
      const supRow =
        (await querySingleSupabaseRow(env, 'platform_suppliers', 'id', supplierId, false)) ||
        (supplierSlug
          ? await querySingleSupabaseRow(env, 'platform_suppliers', 'store_slug', supplierSlug, true)
          : null) ||
        (await querySingleSupabaseRow(env, 'platform_suppliers', 'owner_uid', supplierId, false));
      if (supRow) {
        supBrand = String(supRow.brand_name || '').trim();
        const sc = supRow.store_config && typeof supRow.store_config === 'object' ? supRow.store_config : {};
        const supSecret = await readSecretSetting(env, `secret_supplier_alerts:${supRow.id}`).catch(() => null);
        supPhone = String(sc?.whatsappNumber || supRow.phone || supRow.phone_number || '').trim();
        supKey = String(supSecret?.whatsappAlertApiKey || sc?.whatsappAlertApiKey || '').trim();
        supTgToken = String(
          supSecret?.telegramBotToken || sc?.telegramBotToken || sc?.telegram_bot_token || ''
        ).trim();
        supTgChatId = String(
          supSecret?.telegramChatId || sc?.telegramChatId || sc?.telegram_chat_id || ''
        ).trim();
      }
    } catch {}

    const adminTarget = await resolveAdminAlertTarget(env).catch(() => ({
      phone: '',
      apiKey: '',
      tgToken: String(env.TELEGRAM_ADMIN_BOT_TOKEN || '').trim(),
      tgChatId: '',
    }));
    const effectiveSupTgToken = supTgToken || adminTarget.tgToken;

    const cleanSupPhone = formatEgyptWhatsappPhone(supPhone);
    const cleanBuyerPhone = formatEgyptWhatsappPhone(buyerPhone);
    const supGovernorate = String(body?.governorate || '').trim();
    const supNotes = String(body?.notes || '').trim();
    const supRawItems: any[] = Array.isArray(body?.items) ? body.items : [];
    const supPhotos = supRawItems
      .map((it: any) => {
        const u = String(it?.imageUrl || it?.image_url || '').trim();
        if (!/^https:\/\//i.test(u)) return null;
        const n = String(it?.name || 'خامة').trim();
        const q = Math.max(1, Number(it?.quantity || 1));
        const unit = String(it?.unit || '').trim();
        return { url: u, caption: `${n} × ${q}${unit ? ` ${unit}` : ''}` };
      })
      .filter((x): x is { url: string; caption: string } => Boolean(x))
      .slice(0, 10);

    const msgText = [
      `📦 فاتورة طلب توريد خامات جديد — ${supBrand || 'سوق الموردين'}`,
      `━━━━━━━━━━━━━━━━━━`,
      `🔢 رقم الطلب: #${orderNumber}`,
      `🏪 الورشة: ${buyerBrand} (${buyerName})`,
      buyerPhone ? `📞 هاتف المشتري: ${buyerPhone}` : '',
      supGovernorate ? `📍 المحافظة: ${supGovernorate}` : '',
      `━━━━━━━━━━━━━━━━━━`,
      `📋 الأصناف المطلوبة:\n${itemsSummary}`,
      `━━━━━━━━━━━━━━━━━━`,
      `💰 الإجمالي: ${Math.round(totalAmount).toLocaleString('en-US')} ${currencySymbol}`,
      supNotes ? `📝 ملاحظات: ${supNotes}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const buyerConfirmText = buildInstantOrderConfirmWhatsappText({
      customerName: `${buyerName} (${buyerBrand})`,
      orderNumber,
      storeName: supBrand || 'مورد منظومة الشمساوية',
      itemsSummary,
      totalLabel: `${Math.round(totalAmount).toLocaleString('en-US')} ${currencySymbol}`,
    });

    const buyerWaUrl = cleanBuyerPhone
      ? `https://wa.me/${cleanBuyerPhone}?text=${encodeURIComponent(buyerConfirmText)}`
      : '';

    let whatsappAutoSent = false;
    if (effectiveSupTgToken && supTgChatId) {
      const tg = await sendTelegramOrderAlert(
        effectiveSupTgToken,
        supTgChatId,
        msgText,
        buyerWaUrl,
        '✅ تأكيد طلب التوريد ومراسلة المشتري على واتساب',
        supPhotos
      ).catch(() => ({
        ok: false,
      }));
      whatsappAutoSent = Boolean(tg.ok);
    } else if (cleanSupPhone && supKey) {
      const r = await sendCallMeBotWhatsapp(cleanSupPhone, supKey, msgText);
      whatsappAutoSent = r.ok;
    }

    try {
      if (adminTarget.tgToken && adminTarget.tgChatId && adminTarget.tgChatId !== supTgChatId) {
        await sendTelegramOrderAlert(
          adminTarget.tgToken,
          adminTarget.tgChatId,
          msgText,
          buyerWaUrl,
          '✅ مراسلة المشتري على واتساب (سوق الموردين)',
          supPhotos
        );
      } else if (adminTarget.phone && adminTarget.apiKey && adminTarget.phone !== cleanSupPhone) {
        await sendCallMeBotWhatsapp(adminTarget.phone, adminTarget.apiKey, msgText);
      }
    } catch {}

    return jsonResponse({
      ok: true,
      whatsappAutoSent,
      telegramAutoSent: whatsappAutoSent,
      supplierWhatsappUrl: cleanSupPhone
        ? `https://wa.me/${cleanSupPhone}?text=${encodeURIComponent(msgText)}`
        : '',
    });
  }

  // 6. Public Account Login Meta & Client Portal
  if (path === '/api/public/account-login-meta' && method === 'GET') {
    const role = url.searchParams.get('role') === 'supplier' ? 'supplier' : 'artisan';
    const slug = sanitizeSlug(url.searchParams.get('slug'));
    if (!slug) return jsonResponse({ error: 'معرف الحساب مطلوب' }, 400);

    const table = role === 'supplier' ? 'platform_suppliers' : 'workshops';
    const cols =
      role === 'supplier'
        ? 'id,brand_name,store_slug,logo_url,status'
        : 'id,brand_name,artist_name,store_slug,logo_url,status';
    const res = await supabaseRestFetch(
      env,
      `${table}?select=${cols}&store_slug=ilike.${encodeURIComponent(slug)}&limit=1`
    );
    const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
    const data = Array.isArray(rows) ? rows[0] : null;
    if (!data || data.status === 'banned') {
      return jsonResponse({ error: 'الحساب غير موجود' }, 404);
    }
    return jsonResponse({
      account: {
        role,
        slug: data.store_slug || data.id,
        brandName: data.brand_name || data.artist_name || 'منظومة الشمساوية',
        logoUrl:
          data.logo_url && !String(data.logo_url).startsWith('data:')
            ? data.logo_url
            : '/alshams_falcon_emblem.png',
      },
    });
  }

  if (path.startsWith('/api/public/client/') && path !== '/api/public/client/track' && method === 'GET') {
    const rawSlug = decodeURIComponent(path.slice('/api/public/client/'.length));
    const slug = sanitizeSlug(rawSlug);
    if (!slug) return jsonResponse({ error: 'معرف العميل غير صالح' }, 400);
    const res = await supabaseRestFetch(
      env,
      `customers?select=id,name,workshop_id,portal_slug&portal_slug=ilike.${encodeURIComponent(slug)}&limit=1`
    );
    const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
    const customer = Array.isArray(rows) ? rows[0] : null;
    if (!customer) return jsonResponse({ error: 'رابط العميل غير مسجل' }, 404);
    const firstName = String(customer.name || 'عميل الشمساوية').trim().split(/\s+/)[0];
    return jsonResponse({
      client: {
        slug: customer.portal_slug || slug,
        displayName: firstName,
        workshop: null,
      },
    });
  }

  if (path === '/api/public/client/track' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const rawQuery = String(body?.query || '').trim();
    if (rawQuery.length < 4 || rawQuery.length > 60) {
      return jsonResponse({ error: 'يرجى إدخال رقم موبايل صحيح أو كود تتبع للطلب' }, 400);
    }
    const res = await supabaseRestFetch(
      env,
      'marketplace_orders?select=id,tracking_code,status,total_amount,currency_symbol,created_at,workshop_name,customer_phone,items&order=created_at.desc&limit=200'
    );
    const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
    const qLower = rawQuery.toLowerCase();
    const digits = rawQuery.replace(/\D/g, '');
    const matched = (Array.isArray(rows) ? rows : []).filter((o: any) => {
      const oid = String(o.id || '').toLowerCase();
      const tc = String(o.tracking_code || '').toLowerCase();
      if (oid === qLower || (tc && tc === qLower)) return true;
      if (qLower.length >= 6 && (oid.startsWith(qLower) || tc.includes(qLower))) return true;
      if (digits.length >= 8) {
        const od = String(o.customer_phone || '').replace(/\D/g, '');
        if (od && (od === digits || od.slice(-9) === digits.slice(-9))) return true;
      }
      return false;
    });
    const safeOrders = matched.slice(0, 15).map((o: any) => ({
      id: String(o.id),
      trackingCode: String(o.tracking_code || `ORD-${String(o.id).slice(0, 8).toUpperCase()}`),
      status: String(o.status || 'pending'),
      totalAmount: Number(o.total_amount ?? 0),
      currencySymbol: String(o.currency_symbol || 'ج.م'),
      createdAt: o.created_at || new Date().toISOString(),
      workshopName: o.workshop_name || 'منظومة الشمساوية',
      itemsCount: Array.isArray(o.items) ? o.items.length || 1 : 1,
      itemsPreview: Array.isArray(o.items)
        ? o.items.slice(0, 3).map((it: any) => it?.product_name || it?.name || 'منتج يدوي')
        : [],
    }));
    return jsonResponse({ orders: safeOrders });
  }

  // 7. Public Shamousa Landing Suggestions
  if (path === '/api/public/shamousa/landing-suggestions' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const isEn = body?.lang === 'en';
    return jsonResponse({
      ok: true,
      suggestions: isEn
        ? ['How do I calculate handmade product profit?', 'Show me the 7 platform suites', 'How to launch my free online store?']
        : ['إزاي أحسب تكلفة وربح منتجي بدقة؟', 'ورّيني الـ 7 أنظمة في المنظومة', 'إزاي أفتح متجري الإلكتروني مجاناً؟'],
    });
  }

  // 8. Live Shared Brain Metadata Endpoints (backed by Supabase ai_global_memory)
  if (path === '/api/shamousa/knowledge' && method === 'GET') {
    const brain = await fetchSharedBrainChannel(env);
    const entries = Array.isArray(brain.knowledgeStore?.entries) ? brain.knowledgeStore.entries : [];
    return jsonResponse({
      ok: true,
      store: brain.knowledgeStore,
      items: entries,
      knowledge: entries,
    });
  }
  if (path === '/api/ai/global-memory' && method === 'GET') {
    const brain = await fetchSharedBrainChannel(env);
    return jsonResponse({ ok: true, memories: brain.memories });
  }
  if (path === '/api/ai/session') {
    return jsonResponse({ ok: true, messages: [] });
  }

  // 9. Shamousa AI Chat (/api/shamousa/chat, /api/ai/shamousa/chat, /api/ai/shamousa)
  if (
    (path === '/api/shamousa/chat' || path === '/api/ai/shamousa/chat' || path === '/api/ai/shamousa') &&
    method === 'POST'
  ) {
    const user = await verifySupabaseUser(request, env);
    if (!user && path !== '/api/ai/shamousa') {
      return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً للتحدث مع شموسة.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const message = String(body?.message || '').trim();
    if (!message) return jsonResponse({ error: 'الرسالة فارغة' }, 400);

    const isSuper = Boolean(user && SUPER_ADMIN_EMAILS.has(user.email));
    const images = Array.isArray(body?.images) ? body.images : undefined;

    // Instant deterministic founder contact & identity guards (never misses number or leaks vendor)
    if (!images?.length) {
      const directContact = getDirectFounderContactReply(message);
      if (directContact) {
        return jsonResponse({
          reply: directContact,
          provider: 'shamousa',
          handoffToFalcon: false,
          sources: [],
          searchUsed: false,
          remaining: isSuper ? 9999 : 49,
        });
      }
      const directId = getDirectIdentityReply('shamousa', message);
      if (directId) {
        return jsonResponse({
          reply: directId,
          provider: 'shamousa',
          handoffToFalcon: false,
          sources: [],
          searchUsed: false,
          remaining: isSuper ? 9999 : 49,
        });
      }
    }

    const sharedBrain = await fetchSharedBrainChannel(env);
    const systemPrompt = buildEdgeShamousaSystemPrompt(body, isSuper, sharedBrain.promptBlock);
    const aiRes = await runEdgeAiFallbackChain(env, systemPrompt, message, body?.history, 'shamousa', images);
    if (!aiRes) {
      return jsonResponse({
        reply:
          'أنا معاك هنا في منظومة الشمساوية ☀️ — حالياً مفاتيح الذكاء الاصطناعي السحابية محتاجة مراجعة سريعة في إعدادات Cloudflare Workers، لكن كل أدوات الحسابات والمتجر والمخزون شغالة معاك 100%.',
        provider: 'shamousa_local_fallback',
        remaining: isSuper ? 9999 : 49,
      });
    }

    return jsonResponse({
      reply: sanitizeAgentIdentityLeak('shamousa', aiRes.reply),
      provider: isSuper ? aiRes.provider : 'shamousa',
      handoffToFalcon: false,
      sources: [],
      searchUsed: false,
      remaining: isSuper ? 9999 : 49,
    });
  }

  // 10. Falcon AI Chat (/api/ai/chat, /api/chat-agent)
  if ((path === '/api/ai/chat' || path === '/api/chat-agent') && method === 'POST') {
    const user = await verifySupabaseUser(request, env);
    if (!user) {
      return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً للتحدث مع صقر.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const message = String(body?.message || body?.prompt || '').trim();
    const images = Array.isArray(body?.images) ? body.images : undefined;
    if (!message && !images?.length) return jsonResponse({ error: 'الرسالة فارغة' }, 400);

    const isSuper = SUPER_ADMIN_EMAILS.has(user.email);

    // Instant deterministic founder contact & identity guards (never misses number or leaks vendor)
    if (message && !images?.length) {
      const directContact = getDirectFounderContactReply(message);
      if (directContact) {
        return jsonResponse({
          reply: directContact,
          provider: 'falcon',
          sources: [],
          searchUsed: false,
          remaining: isSuper ? 9999 : 19,
        });
      }
      const directId = getDirectIdentityReply('falcon', message);
      if (directId) {
        return jsonResponse({
          reply: directId,
          provider: 'falcon',
          sources: [],
          searchUsed: false,
          remaining: isSuper ? 9999 : 19,
        });
      }
    }

    const sharedBrain = await fetchSharedBrainChannel(env);
    const systemPrompt = buildEdgeFalconSystemPrompt(body, isSuper, sharedBrain.promptBlock);
    const userPrompt = body?.actionChip
      ? `استفسار حول [${body.actionChip}]: ${message || 'يرجى تقديم التوجيه الهندسي ودراسة التكلفة.'}`
      : message || 'يرجى فحص وتحليل الصورة هندسياً وتقديم التوجيه الحرفي وحساب التكلفة.';

    const aiRes = await runEdgeAiFallbackChain(
      env,
      systemPrompt,
      userPrompt,
      body?.history || body?.chatHistory,
      'falcon',
      images
    );
    if (!aiRes) {
      return jsonResponse(
        {
          error:
            'تأكد من وجود أحد مفاتيح الذكاء الاصطناعي (GROQ_API_KEY أو TAYGOS_API_KEY أو FANAR_API_KEY أو GEMINI_API_KEY_FALCON_CHAT) في إعدادات Cloudflare Workers > Variables and Secrets.',
          remaining: isSuper ? 9999 : 20,
        },
        503
      );
    }

    return jsonResponse({
      reply: sanitizeAgentIdentityLeak('falcon', aiRes.reply),
      provider: isSuper ? aiRes.provider : 'falcon',
      sources: [],
      searchUsed: false,
      remaining: isSuper ? 9999 : 19,
    });
  }

  // 11. Falcon Vision Analysis (/api/ai/analyze-image, /api/analyze-vision)
  if ((path === '/api/ai/analyze-image' || path === '/api/analyze-vision') && method === 'POST') {
    const user = await verifySupabaseUser(request, env);
    if (!user) {
      return jsonResponse({ error: 'يرجى تسجيل الدخول لتحليل الصور مع صقر.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const imageBase64 = String(body?.imageBase64 || '').trim();
    if (!imageBase64) return jsonResponse({ error: 'الصورة مطلوبة للتحليل' }, 400);

    const isSuper = SUPER_ADMIN_EMAILS.has(user.email);
    const sharedBrain = await fetchSharedBrainChannel(env);
    const systemPrompt = buildEdgeFalconSystemPrompt(body, isSuper, sharedBrain.promptBlock);
    const notes = String(body?.artistNotes || body?.notes || '').trim();
    const prompt = `افحص هذه الصورة هندسياً وحرفياً بدقة، وحدد نوع الحرفة والخامات المطلوبة والكميات التقديرية وساعات العمل وتكلفة الإنتاج والسعر العادل المقترح.${notes ? `\nملاحظات الفنان: ${notes}` : ''}`;

    const aiRes = await runEdgeAiFallbackChain(
      env,
      systemPrompt,
      prompt,
      [],
      'falcon',
      [{ base64: imageBase64, mimeType: body?.mimeType || 'image/jpeg' }]
    );

    if (!aiRes) {
      return jsonResponse(
        { error: 'تعذر تحليل الصورة حالياً — تأكد من مفتاح GEMINI_API_KEY_FALCON_VISION في Cloudflare.' },
        503
      );
    }

    return jsonResponse({
      reply: sanitizeAgentIdentityLeak('falcon', aiRes.reply),
      analysis: sanitizeAgentIdentityLeak('falcon', aiRes.reply),
      provider: isSuper ? aiRes.provider : 'falcon',
      remaining: isSuper ? 9999 : 19,
    });
  }

  // 12. Falcon Image Studio (/api/ai/falcon-studio, /api/falcon/studio-image)
  if ((path === '/api/ai/falcon-studio' || path === '/api/falcon/studio-image') && method === 'POST') {
    const user = await verifySupabaseUser(request, env);
    if (!user) {
      return jsonResponse({ ok: false, error: 'يرجى تسجيل الدخول أولاً لاستخدام استوديو صقر.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    return handleEdgeFalconStudio(body, env);
  }

  // 13. Native Growth Hub Config (/api/growth/config, /api/admin/growth-config)
  if (path === '/api/growth/config' && method === 'GET') {
    const cfg = await fetchEdgeGrowthConfig(env);
    return jsonResponse({ success: true, storage: 'supabase', config: cfg });
  }

  if (path === '/api/admin/growth-config' && method === 'PUT') {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);
    if (!SUPER_ADMIN_EMAILS.has(user.email)) {
      return jsonResponse({ error: 'هذه الصلاحية مخصصة للسوبر أدمن فقط' }, 403);
    }
    const body: any = await request.json().catch(() => ({}));
    const currentCfg = await fetchEdgeGrowthConfig(env);
    const nextCfg = {
      ...currentCfg,
      ...(body && typeof body === 'object' ? body : {}),
      updatedAt: new Date().toISOString(),
    };
    const rowsRes = await supabaseRestFetch(env, 'platform_settings?select=id&limit=1');
    if (rowsRes && rowsRes.ok) {
      const rows: any = await rowsRes.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]?.id) {
        await supabaseRestFetch(
          env,
          `platform_settings?id=eq.${encodeURIComponent(String(rows[0].id))}`,
          {
            method: 'PATCH',
            body: JSON.stringify({ growth_hub_config: nextCfg }),
          }
        );
      }
    }
    return jsonResponse({ success: true, config: nextCfg });
  }

  // 14. Native Member Personal Profile & Showcase & Trainer Posts (/api/member-profile*, /api/trainer-posts/alerts)
  if (path === '/api/trainer-posts/alerts' && method === 'GET') {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);
    try {
      const res = await supabaseRestFetch(
        env,
        'trainer_lesson_alerts?select=*&order=created_at.desc&limit=30'
      );
      if (res && res.ok) {
        const data: any = await res.json().catch(() => []);
        if (Array.isArray(data)) {
          const mapped = data.map((r: any) => ({
            id: r.id,
            postId: r.post_id,
            familyPostId: r.family_post_id || undefined,
            trainerMemberId: r.trainer_member_id,
            trainerName: r.trainer_name,
            brandName: r.trainer_brand || '',
            title: r.title,
            platform: r.platform,
            createdAt: r.created_at,
          }));
          return jsonResponse({ success: true, storage: 'supabase', alerts: mapped });
        }
      }
    } catch {}
    return jsonResponse({ success: true, storage: 'supabase', alerts: [] });
  }

  if (path === '/api/member-profile' && method === 'PUT') {
    return handleEdgeUpdateMemberProfile(request, env);
  }

  if (path === '/api/member-profile/showcase' && method === 'POST') {
    return handleEdgeAddShowcasePost(request, env);
  }

  if (path.startsWith('/api/member-profile/showcase/') && (method === 'PUT' || method === 'DELETE')) {
    const postId = decodeURIComponent(path.slice('/api/member-profile/showcase/'.length)).trim();
    if (!postId) return jsonResponse({ error: 'معرف المنشور غير صالح' }, 400);
    return method === 'PUT'
      ? handleEdgeUpdateShowcasePost(request, env, postId)
      : handleEdgeDeleteShowcasePost(request, env, postId);
  }

  if (path === '/api/member-profile/trainer-posts' && method === 'POST') {
    return handleEdgeAddTrainerPost(request, env);
  }

  if (path.startsWith('/api/member-profile/trainer-posts/') && method === 'DELETE') {
    const postId = decodeURIComponent(path.slice('/api/member-profile/trainer-posts/'.length)).trim();
    if (!postId) return jsonResponse({ error: 'معرف الدرس غير صالح' }, 400);
    return handleEdgeDeleteTrainerPost(request, env, postId);
  }

  if (path.startsWith('/api/member-profile/') && method === 'GET') {
    const rawMemberId = path.slice('/api/member-profile/'.length);
    if (rawMemberId && !rawMemberId.includes('/')) {
      return handleEdgeGetMemberProfile(request, env, rawMemberId);
    }
  }

  // Native Edge Storefront, Catalog & Marketplace Routes (replaces Express fallback on Cloudflare Workers)
  if (path === '/api/marketplace/products' && method === 'GET') {
    return handleEdgeListApprovedMarketplaceProducts(env);
  }

  if (path === '/api/marketplace/publish' && method === 'POST') {
    return handleEdgePublishMarketplaceProduct(request, env, ctx);
  }

  if (path === '/api/store/layout' && method === 'POST') {
    return handleEdgeSaveStoreLayout(request, env);
  }

  if (path === '/api/store/config' && method === 'GET') {
    return handleEdgeGetStoreConfig(request, url, env);
  }

  if (path === '/api/store/config' && method === 'POST') {
    return handleEdgeSaveStoreConfig(request, env, ctx);
  }

  if (path === '/api/workshop/orders' && method === 'GET') {
    return handleEdgeGetWorkshopOrders(request, url, env, ctx);
  }

  if (path === '/api/workshop/orders/resend-telegram' && method === 'POST') {
    return handleEdgeResendWorkshopOrdersTelegram(request, env);
  }

  if (path.startsWith('/api/workshop/orders/') && (method === 'PATCH' || method === 'PUT')) {
    const orderId = decodeURIComponent(path.slice('/api/workshop/orders/'.length)).trim();
    if (orderId) {
      return handleEdgeUpdateWorkshopOrder(request, env, orderId);
    }
  }

  if (path.startsWith('/api/store/') && method === 'GET') {
    const rawSlug = path.slice('/api/store/'.length);
    if (rawSlug && !rawSlug.includes('/') && rawSlug !== 'layout' && rawSlug !== 'config' && rawSlug !== 'coupons') {
      return handleEdgeGetPublicStore(env, rawSlug);
    }
  }

  if (path === '/api/admin/marketplace/products' && method === 'GET') {
    return handleEdgeAdminMarketplaceProducts(request, url, env);
  }

  if (path === '/api/admin/marketplace/review' && method === 'POST') {
    return handleEdgeAdminMarketplaceReview(request, env);
  }

  if (path === '/api/admin/marketplace/orders' && method === 'GET') {
    return handleEdgeAdminMarketplaceOrders(request, env);
  }

  if (path.startsWith('/api/admin/marketplace/orders/') && (method === 'PATCH' || method === 'PUT')) {
    const orderId = decodeURIComponent(path.slice('/api/admin/marketplace/orders/'.length)).trim();
    if (orderId) {
      return handleEdgeAdminUpdateMarketplaceOrder(request, env, orderId);
    }
  }

  if (path === '/api/admin/storage/migrate-existing' && method === 'POST') {
    return handleEdgeAdminMigrateImagesToStorage(request, env);
  }

  // 15. Native Fast Core Health, Auth Status, Announcements & Super Admin Dashboard Routes
  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true, status: 'ok', runtime: 'cloudflare-workers', ts: Date.now() });
  }

  if (path === '/api/suppliers/me' && method === 'GET') {
    return handleEdgeSupplierMe(request, env);
  }

  if (path === '/api/suppliers/store-config' && (method === 'PUT' || method === 'POST')) {
    return handleEdgeUpdateSupplierStoreConfig(request, env);
  }

  if (path === '/api/suppliers/profile' && (method === 'PUT' || method === 'POST')) {
    return handleEdgeUpdateSupplierProfile(request, env);
  }

  if (path === '/api/suppliers/catalog' && method === 'GET') {
    return handleEdgeGetSupplierCatalog(request, env);
  }

  if (path === '/api/suppliers/catalog' && method === 'POST') {
    return handleEdgeCreateSupplierCatalogItem(request, env);
  }

  if (path.startsWith('/api/suppliers/catalog/') && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
    const itemId = decodeURIComponent(path.slice('/api/suppliers/catalog/'.length)).trim();
    if (itemId && !itemId.includes('/')) {
      if (method === 'DELETE') {
        return handleEdgeDeleteSupplierCatalogItem(request, env, itemId);
      }
      return handleEdgeUpdateSupplierCatalogItem(request, env, itemId);
    }
  }

  if (path.startsWith('/api/public/supplier-store/') && method === 'GET') {
    const rawSlug = decodeURIComponent(path.slice('/api/public/supplier-store/'.length)).trim();
    if (rawSlug && !rawSlug.includes('/')) {
      return handleEdgeGetPublicSupplierStore(env, rawSlug);
    }
  }

  if (path === '/api/workshop/my-status' && method === 'POST') {
    return handleEdgeWorkshopMyStatus(request, env);
  }

  if (path === '/api/announcements' && method === 'GET') {
    return handleEdgeListWorkshopAnnouncements(request, url, env);
  }

  if (path === '/api/admin/workshops' && method === 'GET') {
    return handleEdgeAdminWorkshops(request, env);
  }

  if (path === '/api/admin/notifications' && method === 'GET') {
    return handleEdgeAdminNotifications(request, env);
  }

  if (path.startsWith('/api/admin/notifications/') && method === 'DELETE') {
    const notifId = decodeURIComponent(path.slice('/api/admin/notifications/'.length)).trim();
    return handleEdgeAdminDismissNotification(request, env, notifId);
  }

  if (path === '/api/admin/appeals' && method === 'GET') {
    return handleEdgeAdminAppeals(request, env);
  }

  if (path === '/api/admin/announcements' && method === 'GET') {
    return handleEdgeAdminAnnouncements(request, env);
  }

  if (path === '/api/admin/inbox' && method === 'GET') {
    return handleEdgeAdminInbox(request, env);
  }

  if (path === '/api/admin/inbox/mark-read' && method === 'POST') {
    return handleEdgeAdminInboxMarkRead(request, env);
  }

  // 16. Native Unified Materials System (4-Level Registry + Supabase Sync + Market Pricing)
  if (path === '/api/unified-materials' && method === 'GET') {
    return handleEdgeGetUnifiedMaterials(request, url, env);
  }

  if (path === '/api/admin/unified-materials/sync-supabase' && method === 'POST') {
    return handleEdgeSyncUnifiedMaterialsToSupabase(request, env);
  }

  if (path === '/api/admin/unified-materials/recalculate-prices' && method === 'POST') {
    return handleEdgeRecalculateUnifiedMarketPrices(request, env);
  }

  if (path === '/api/unified-materials/master' && method === 'POST') {
    return handleEdgeCreateUnifiedMaster(request, env);
  }

  if (path === '/api/unified-materials/spec' && method === 'POST') {
    return handleEdgeCreateUnifiedSpec(request, env);
  }

  if (path === '/api/unified-materials/alias' && method === 'POST') {
    return handleEdgeCreateUnifiedAlias(request, env);
  }

  if (path === '/api/unified-materials/brand' && method === 'POST') {
    return handleEdgeCreateUnifiedBrand(request, env);
  }

  if (
    path.startsWith('/api/unified-materials/notifications/') &&
    path.endsWith('/resolve') &&
    method === 'POST'
  ) {
    const notifId = decodeURIComponent(
      path.slice('/api/unified-materials/notifications/'.length, -'/resolve'.length)
    ).trim();
    if (notifId) {
      return handleEdgeResolveUnifiedNotification(request, env, notifId);
    }
  }

  if (
    path.startsWith('/api/unified-materials/') &&
    path.endsWith('/contribute') &&
    method === 'POST'
  ) {
    const code = decodeURIComponent(
      path.slice('/api/unified-materials/'.length, -'/contribute'.length)
    ).trim();
    if (code) {
      return handleEdgeContributeUnifiedMaster(request, env, code);
    }
  }

  if (path.startsWith('/api/unified-materials/') && method === 'PATCH') {
    const code = decodeURIComponent(path.slice('/api/unified-materials/'.length)).trim();
    if (code && !code.includes('/')) {
      return handleEdgePatchUnifiedMaster(request, env, code);
    }
  }

  // 17. Native Suppliers Market & Admin Suppliers Market Control
  if (path === '/api/suppliers-market' && method === 'GET') {
    return handleEdgeGetSuppliersMarket(env);
  }

  if (path === '/api/suppliers/offer-alerts' && method === 'GET') {
    return handleEdgeGetSupplierOfferAlerts(env);
  }

  if (
    path.startsWith('/api/suppliers/') &&
    path.endsWith('/reviews') &&
    (method === 'GET' || method === 'POST')
  ) {
    const supplierId = decodeURIComponent(
      path.slice('/api/suppliers/'.length, -'/reviews'.length)
    ).trim();
    if (supplierId && !supplierId.includes('/')) {
      if (method === 'GET') {
        return handleEdgeGetSupplierReviews(env, supplierId);
      }
      return handleEdgePostSupplierReview(request, env, supplierId);
    }
  }

  if (path === '/api/admin/suppliers-market/overview' && method === 'GET') {
    return handleEdgeAdminSuppliersMarketOverview(request, env);
  }

  if (path.startsWith('/api/admin/suppliers-market/catalog/') && method === 'PATCH') {
    const itemId = decodeURIComponent(
      path.slice('/api/admin/suppliers-market/catalog/'.length)
    ).trim();
    if (itemId && !itemId.includes('/')) {
      return handleEdgeAdminPatchSupplierCatalogItem(request, env, itemId);
    }
  }

  if (path === '/api/admin/suppliers-market/offer-alerts' && method === 'POST') {
    return handleEdgeAdminCreateSupplierOfferAlert(request, env);
  }

  if (path.startsWith('/api/admin/suppliers-market/offer-alerts/') && method === 'DELETE') {
    const alertId = decodeURIComponent(
      path.slice('/api/admin/suppliers-market/offer-alerts/'.length)
    ).trim();
    if (alertId && !alertId.includes('/')) {
      return handleEdgeAdminDeleteSupplierOfferAlert(request, env, alertId);
    }
  }

  if (path.startsWith('/api/admin/suppliers-market/reviews/') && method === 'DELETE') {
    const revId = decodeURIComponent(
      path.slice('/api/admin/suppliers-market/reviews/'.length)
    ).trim();
    if (revId && !revId.includes('/')) {
      return handleEdgeAdminDeleteSupplierReview(request, env, revId);
    }
  }

  if (path.startsWith('/api/admin/suppliers-market/orders/') && method === 'PATCH') {
    const orderId = decodeURIComponent(
      path.slice('/api/admin/suppliers-market/orders/'.length)
    ).trim();
    if (orderId && !orderId.includes('/')) {
      return handleEdgeAdminPatchSupplierB2bOrder(request, env, orderId);
    }
  }

  // 18. Authenticated Supabase Storage Media Cleanup & Legacy Heavy-Image Compressor
  if (path === '/api/media/delete-storage-urls' && method === 'POST') {
    return handleEdgeDeleteStorageMediaUrls(request, env);
  }
  if (path === '/api/admin/media/heavy-scan' && method === 'GET') {
    return handleEdgeAdminScanHeavyMedia(request, env);
  }
  if (path === '/api/admin/media/replace-compressed' && method === 'POST') {
    return handleEdgeAdminReplaceCompressedMedia(request, env);
  }

  // 19. 100% Free Zero-Key Auto-Translation Engine (Google GTX + MyMemory + optional AI backup)
  if (path === '/api/translate' && method === 'POST') {
    return handleEdgeTranslate(request, url, env);
  }

  // 20. Extended Cloud-Native Routes (Sync Health, Family Hub, Shamousa Rules/KB, Loyalty, Coupons, B2B, Referrals, Growth, Suppliers ERP, Admin Deep Data)
  const extraEdgeHelpers = {
    env,
    ctx,
    supabaseRestFetch,
    verifySupabaseUser,
    querySingleSupabaseRow,
    jsonResponse,
    isSuperAdminEmail: (email?: string) => SUPER_ADMIN_EMAILS.has(String(email || '').trim().toLowerCase()),
    resolveAdminAlertTarget,
    sendTelegramOrderAlert,
    readSecretSetting,
    writeSecretSetting,
    resolveCallerWorkshopId,
    resolveWorkshopCandidateIds,
    loadEdgeWorkshopStoreConfig,
    saveEdgeWorkshopStoreConfig,
    recordSyncFailure,
    uploadDataUriToEdgeSupabaseStorage,
    stripSecretsFromWorkshopConfig,
  };
  const extraResponse = await handleExtraEdgeApiRoutes(request, url, path, method, extraEdgeHelpers);
  if (extraResponse) {
    return extraResponse;
  }

  // 21. Express Parity Edge Routes (Admin Suppliers, AI/Google Search, Base64 Media Proxy)
  const parityResponse = await handleParityEdgeApiRoutes(request, url, path, method, extraEdgeHelpers);
  if (parityResponse) {
    return parityResponse;
  }

  // Default fallback for unmapped routes: never expose technical details and never spam Telegram on random/scanner paths
  return jsonResponse(
    {
      ok: false,
      error: 'هذه الخدمة غير متاحة حالياً، يرجى المحاولة لاحقاً.',
    },
    501
  );
}

// ============================================================================
// Private Super Admin Technical Alert Dispatcher (Rate-Limited, Never Shown to End Users)
// ============================================================================
const EDGE_TECH_ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const edgeTechAlertLastSent = new Map<string, number>();

async function notifySuperAdminTechnicalIssue(
  env: CloudflareEnv,
  info: { feature: string; path: string; detail: string; userEmail?: string }
): Promise<void> {
  try {
    const throttleKey = `${info.feature}|${info.path}`;
    const now = Date.now();
    const prev = edgeTechAlertLastSent.get(throttleKey) || 0;
    if (now - prev < EDGE_TECH_ALERT_COOLDOWN_MS) return;
    edgeTechAlertLastSent.set(throttleKey, now);

    const adminTarget = await resolveAdminAlertTarget(env).catch(() => null);
    if (!adminTarget?.tgToken || !adminTarget?.tgChatId) return;

    const cleanDetail = String(info.detail || '').trim().slice(0, 320);
    const cleanUser = String(info.userEmail || '').trim().slice(0, 120);
    const alertText = [
      `🛠️ تنبيه فني تلقائي — للسوبر أدمن فقط`,
      `━━━━━━━━━━━━━━━━━━`,
      `📌 القسم: ${String(info.feature || 'النظام').slice(0, 80)}`,
      `🔗 المسار: ${String(info.path || '/').slice(0, 140)}`,
      cleanUser ? `👤 الحساب: ${cleanUser}` : '',
      `📝 التفاصيل: ${cleanDetail}`,
      `✅ تم إظهار رسالة لطيفة غير تقنية للمستخدم.`,
    ]
      .filter(Boolean)
      .join('\n');

    await Promise.race([
      sendTelegramOrderAlert(adminTarget.tgToken, adminTarget.tgChatId, alertText),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch {}
}

// ============================================================================
// 100% Free Zero-API-Key Edge Translation Engine (/api/translate)
// ============================================================================
const EDGE_TRANSLATE_LANG_ALLOWLIST = new Set(['ar', 'en', 'fr', 'de', 'es', 'it', 'tr', 'nl']);

async function edgeTranslateViaGoogleFree(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const endpoint = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sourceLang
    )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(text.slice(0, 1500))}`;
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; AlShamsawyaEdge/1.0)',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data: any = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
    const translated = data[0]
      .map((seg: any) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .trim();
    return translated || null;
  } catch {
    return null;
  }
}

async function edgeTranslateViaMyMemory(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const endpoint = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480)
    )}&langpair=${encodeURIComponent(`${sourceLang}|${targetLang}`)}`;
    const res = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data: any = await res.json();
    const translated = String(data?.responseData?.translatedText || '').trim();
    if (!translated || translated.toUpperCase().includes('MYMEMORY WARNING')) {
      return null;
    }
    return translated;
  } catch {
    return null;
  }
}

async function handleEdgeTranslate(
  request: Request,
  url: URL,
  env: CloudflareEnv
): Promise<Response> {
  const friendlyFallback = 'لا تتوفر الترجمة التلقائية حالياً، يرجى ملء الحقول يدوياً بكل سهولة.';

  // Basic abuse protection: allow authenticated users OR same-origin browser requests from this app
  const caller = await verifySupabaseUser(request, env).catch(() => null);
  const originHeader = request.headers.get('origin') || '';
  const refererHeader = request.headers.get('referer') || '';
  let isSameOrigin = false;
  try {
    if (originHeader && new URL(originHeader).host === url.host) isSameOrigin = true;
    else if (refererHeader && new URL(refererHeader).host === url.host) isSameOrigin = true;
  } catch {}
  if (!caller && !isSameOrigin) {
    return jsonResponse({ success: false, error: 'يرجى تسجيل الدخول للمتابعة.' }, 401);
  }

  const body: any = await request.json().catch(() => ({}));
  const rawFields = body?.fields;
  if (!rawFields || typeof rawFields !== 'object' || Array.isArray(rawFields)) {
    return jsonResponse(
      { success: false, error: 'يرجى كتابة النصوص العربية أولاً قبل الترجمة.' },
      400
    );
  }

  const rawSource = String(body?.sourceLang || 'ar').toLowerCase().trim();
  const rawTarget = String(body?.targetLang || 'en').toLowerCase().trim();
  const sourceCode = EDGE_TRANSLATE_LANG_ALLOWLIST.has(rawSource) ? rawSource : 'ar';
  const targetCode = EDGE_TRANSLATE_LANG_ALLOWLIST.has(rawTarget) ? rawTarget : 'en';

  const cleanFields: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawFields)) {
    if (Object.keys(cleanFields).length >= 25) break;
    const cleanKey = String(k || '').trim().slice(0, 80);
    if (cleanKey && typeof v === 'string' && v.trim()) {
      cleanFields[cleanKey] = v.trim().slice(0, 1800);
    }
  }

  if (Object.keys(cleanFields).length === 0) {
    return jsonResponse(
      { success: false, error: 'اكتب النصوص العربية أولاً ثم اضغط على الترجمة التلقائية.' },
      400
    );
  }

  if (sourceCode === targetCode) {
    return jsonResponse({ success: true, translations: cleanFields, provider: 'identity' });
  }

  // Translate all fields in parallel using 100% free, zero-API-key providers (Google GTX -> MyMemory)
  const translations: Record<string, string> = {};
  let usedGoogle = false;
  let usedMyMemory = false;

  await Promise.all(
    Object.entries(cleanFields).map(async ([k, val]) => {
      const gTr = await edgeTranslateViaGoogleFree(val, sourceCode, targetCode);
      if (gTr) {
        translations[k] = gTr;
        usedGoogle = true;
        return;
      }
      const mTr = await edgeTranslateViaMyMemory(val, sourceCode, targetCode);
      if (mTr) {
        translations[k] = mTr;
        usedMyMemory = true;
      }
    })
  );

  if (Object.keys(translations).length > 0) {
    return jsonResponse({
      success: true,
      translations,
      provider: usedGoogle ? 'google_free' : usedMyMemory ? 'mymemory_free' : 'free',
    });
  }

  // Optional backup via Groq if configured on Cloudflare Workers secrets
  const groqKey = String(env.GROQ_API_KEY || env.GROQ_API_KEY_SECONDARY || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  if (groqKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const groqRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model: env.GROQ_MODEL || 'openai/gpt-oss-20b',
          temperature: 0.2,
          max_tokens: 1400,
          messages: [
            {
              role: 'system',
              content:
                'Translate every JSON value naturally for an online handmade craft storefront. Keep all keys exact. Return ONLY valid raw JSON.',
            },
            {
              role: 'user',
              content: `Translate from ${sourceCode} to ${targetCode}:\n${JSON.stringify(cleanFields)}`,
            },
          ],
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (groqRes.ok) {
        const gData: any = await groqRes.json();
        const rawText = String(gData?.choices?.[0]?.message?.content || '')
          .replace(/<think>[\s\S]*?<\/think>/gi, '')
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        const sIdx = rawText.indexOf('{');
        const eIdx = rawText.lastIndexOf('}');
        if (sIdx !== -1 && eIdx > sIdx) {
          const parsed = JSON.parse(rawText.slice(sIdx, eIdx + 1));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            const out: Record<string, string> = {};
            for (const [k, v] of Object.entries(parsed)) {
              if (typeof v === 'string' && v.trim() && cleanFields[k]) {
                out[k] = v.trim();
              }
            }
            if (Object.keys(out).length > 0) {
              return jsonResponse({ success: true, translations: out, provider: 'groq_backup' });
            }
          }
        }
      }
    } catch {}
  }

  // All free translation providers temporarily rate-limited: return friendly fallback without spamming Telegram
  return jsonResponse({ success: false, error: friendlyFallback }, 200);
}

// ============================================================================
// Native Edge Member Personal Profile & Showcase & Trainer Posts (Supabase)
// ============================================================================

const EDGE_MAX_SHOWCASE_POSTS = 10;

const DEFAULT_EDGE_GROWTH_CONFIG: Record<string, any> = {
  trainerAssessmentEnabled: true,
  trainerDefaultPostLimit: 15,
  trainerAutoNotifyArtisans: true,
  trainerRequireApproval: false,
  productionCalendarEnabled: true,
  corporateGiftingEnabled: true,
  productPassportQrEnabled: true,
  groupBuyingEnabled: true,
  aiSocialCopyEnabled: true,
  supplierCreditLimitEnabled: true,
  supplierSmartRestockEnabled: true,
  supplierMobileStocktakeEnabled: true,
  supplierFlashBundlesEnabled: true,
  landingQuizEnabled: true,
  ambassadorsProgramEnabled: true,
  paymentGatewayProvider: 'manual',
  shippingCarrierProvider: 'manual',
  eInvoiceMode: 'off',
};

async function fetchEdgeGrowthConfig(env: CloudflareEnv): Promise<Record<string, any>> {
  try {
    const res = await supabaseRestFetch(env, 'platform_settings?select=growth_hub_config&limit=1');
    if (res && res.ok) {
      const rows: any = await res.json().catch(() => []);
      const cfg = Array.isArray(rows) ? rows[0]?.growth_hub_config : null;
      if (cfg && typeof cfg === 'object') {
        return { ...DEFAULT_EDGE_GROWTH_CONFIG, ...cfg };
      }
    }
  } catch {}
  return { ...DEFAULT_EDGE_GROWTH_CONFIG };
}

function normalizeEdgeMemberVisibility(raw: any) {
  const mkRule = (r: any, defAll = true) => ({
    artisans: r?.artisans !== undefined ? Boolean(r.artisans) : defAll,
    suppliers: r?.suppliers !== undefined ? Boolean(r.suppliers) : defAll,
    customers: r?.customers !== undefined ? Boolean(r.customers) : defAll,
  });
  return {
    personalAvatar: mkRule(raw?.personalAvatar, true),
    story: mkRule(raw?.story, true),
    contact: mkRule(raw?.contact, false),
    showcase: mkRule(raw?.showcase, true),
    storeLink: mkRule(raw?.storeLink, true),
    location: mkRule(raw?.location, true),
  };
}

function applyEdgeVisibilityFilter(
  profileObj: any,
  viewerRole: 'artisans' | 'suppliers' | 'customers' | 'owner'
) {
  if (viewerRole === 'owner') return profileObj;
  const v = normalizeEdgeMemberVisibility(profileObj.visibility);
  const visibleTrainerPosts = Array.isArray(profileObj.trainerPosts)
    ? profileObj.trainerPosts.filter((tp: any) => !tp?.audience || tp.audience[viewerRole] !== false)
    : [];
  return {
    ...profileObj,
    personalAvatar: v.personalAvatar[viewerRole] ? profileObj.personalAvatar : null,
    storyText: v.story[viewerRole] ? profileObj.storyText : '',
    bioHeadline: v.story[viewerRole] ? profileObj.bioHeadline : '',
    phone: v.contact[viewerRole] ? profileObj.phone : '',
    email: v.contact[viewerRole] ? profileObj.email : '',
    showcasePosts: v.showcase[viewerRole] ? profileObj.showcasePosts : [],
    trainerPosts: visibleTrainerPosts,
    storeSlug: v.storeLink[viewerRole] ? profileObj.storeSlug : '',
    country: v.location[viewerRole] ? profileObj.country : '',
    governorate: v.location[viewerRole] ? profileObj.governorate : '',
  };
}

function isSafeEdgeImageUrl(url: string): boolean {
  const s = String(url || '').trim();
  if (!s) return false;
  return /^(https?:\/\/|\/|data:image\/(?:jpeg|jpg|png|webp|gif);base64,)/i.test(s);
}

async function querySingleSupabaseRow(
  env: CloudflareEnv,
  table: string,
  column: string,
  value: string,
  useIlike = false
): Promise<any | null> {
  const cleanVal = String(value || '').trim();
  if (!cleanVal || cleanVal.length > 200) return null;
  const op = useIlike ? 'ilike' : 'eq';
  const res = await supabaseRestFetch(
    env,
    `${table}?select=*&${column}=${op}.${encodeURIComponent(cleanVal)}&limit=1`
  );
  if (!res || !res.ok) return null;
  const rows: any = await res.json().catch(() => []);
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

async function resolveEdgeCanonicalMember(env: CloudflareEnv, lookupRaw: string) {
  let cleanKey = '';
  try {
    cleanKey = decodeURIComponent(String(lookupRaw || '')).trim();
  } catch {
    cleanKey = String(lookupRaw || '').trim();
  }
  if (!cleanKey) return null;
  const lowerKey = cleanKey.toLowerCase();

  if (lowerKey === 'super_admin' || SUPER_ADMIN_EMAILS.has(lowerKey)) {
    return {
      memberId: 'super_admin',
      ownerUid: 'super_admin',
      email: lowerKey.includes('@') && SUPER_ADMIN_EMAILS.has(lowerKey) ? lowerKey : 'hmb.top.tube@gmail.com',
      accountRole: 'superadmin' as const,
      displayName: 'كبير العيلة — مؤسس ومدير منظومة الشمساوية',
      brandName: 'منظومة الشمساوية الحرفية',
      familyNickname: 'كبير العيلة',
      gender: 'male' as const,
      brandLogo: '/brand_icon_light.png',
      phone: '',
      country: 'مصر',
      governorate: '',
      storeSlug: '',
      craftsLabels: ['إدارة المنظومة', 'دعم الحرفيين والموردين'],
      medal: 'diamond',
      ratingStars: 5,
      legacyStory: 'منصة الشمساوية لتمكين ورش الهاند ميد وموردي الخامات في الوطن العربي.',
      legacyShowcase: [] as any[],
    };
  }

  // 1) platform_suppliers
  const isEmail = cleanKey.includes('@');
  const supLookups: Array<[string, boolean]> = isEmail
    ? [['email', true]]
    : [
        ['id', false],
        ['owner_uid', false],
        ['store_slug', true],
      ];
  let sup: any = null;
  for (const [col, ilike] of supLookups) {
    sup = await querySingleSupabaseRow(env, 'platform_suppliers', col, cleanKey, ilike);
    if (sup) break;
  }
  if (sup) {
    const supCfg = sup.store_config || {};
    return {
      memberId: String(sup.id),
      ownerUid: String(sup.owner_uid || ''),
      email: String(sup.email || '').toLowerCase(),
      accountRole: 'supplier' as const,
      displayName: String(sup.owner_name || 'مورد معتمد'),
      brandName: String(sup.brand_name || 'متجر مورد خامات'),
      familyNickname: String(sup.owner_name || ''),
      gender: (sup.gender === 'female' ? 'female' : 'male') as 'male' | 'female',
      brandLogo: sup.logo_url || '/alshams_falcon_emblem.png',
      phone: String(sup.phone || sup.phone_number || ''),
      country: String(sup.country || 'مصر'),
      governorate: String(sup.governorate || ''),
      storeSlug: String(sup.store_slug || sup.id || ''),
      craftsLabels: Array.isArray(sup.supply_sections) ? sup.supply_sections : [],
      medal: sup.medal || null,
      ratingStars: Number(sup.rating_stars ?? 5) || 5,
      legacyStory: String(supCfg.description || supCfg.tagline || ''),
      legacyShowcase: [] as any[],
    };
  }

  // 2) workshops
  const wsLookups: Array<[string, boolean]> = isEmail
    ? [['email', true]]
    : [
        ['id', false],
        ['owner_uid', false],
        ['store_slug', true],
      ];
  let ws: any = null;
  for (const [col, ilike] of wsLookups) {
    ws = await querySingleSupabaseRow(env, 'workshops', col, cleanKey, ilike);
    if (ws) break;
  }
  if (ws) {
    const wid = String(ws.id || cleanKey);
    const sc = ws.store_config || {};
    const legacyPortfolio = Array.isArray(sc.portfolioItems)
      ? sc.portfolioItems.slice(0, EDGE_MAX_SHOWCASE_POSTS).map((it: any) => ({
          id: String(it.id || crypto.randomUUID()),
          imageUrl: String(it.imageUrl || ''),
          caption: [it.title, it.caption].filter(Boolean).join(' — '),
          createdAt: sc.updatedAt || new Date().toISOString(),
        }))
      : [];
    return {
      memberId: wid,
      ownerUid: String(ws.owner_uid || ws.owner_id || ''),
      email: String(ws.email || '').toLowerCase(),
      accountRole: 'artisan' as const,
      displayName: String(ws.artist_name || 'فنان الشمساوية'),
      brandName: String(ws.brand_name || 'ورشة الشمساوية'),
      familyNickname: String(ws.family_name || ''),
      gender: (ws.gender === 'male' ? 'male' : 'female') as 'male' | 'female',
      brandLogo: ws.logo_url || ws.logo_data || null,
      phone: String(ws.phone_number || ws.phone || ''),
      country: String(ws.country || 'مصر'),
      governorate: String(ws.governorate || ws.city || ''),
      storeSlug: String(ws.store_slug || wid),
      craftsLabels: Array.isArray(ws.selected_crafts) ? ws.selected_crafts : [],
      medal: ws.medal || null,
      ratingStars: Number(ws.rating_stars ?? 5) || 5,
      legacyStory: String(sc.artistStory || ''),
      legacyShowcase: legacyPortfolio.filter((x: any) => x.imageUrl),
    };
  }

  // 3) Fallback normalized slug matching across workshops & suppliers (handles Arabic/transliterated clean slugs)
  const matchedWs = await findEdgeWorkshopBySlug(env, cleanKey);
  if (matchedWs) {
    const wid = String(matchedWs.id || cleanKey);
    const sc = matchedWs.store_config || {};
    return {
      memberId: wid,
      ownerUid: String(matchedWs.owner_uid || matchedWs.owner_id || ''),
      email: String(matchedWs.email || '').toLowerCase(),
      accountRole: 'artisan' as const,
      displayName: String(matchedWs.artist_name || 'فنان الشمساوية'),
      brandName: String(matchedWs.brand_name || 'ورشة الشمساوية'),
      familyNickname: String(matchedWs.family_name || ''),
      gender: (matchedWs.gender === 'male' ? 'male' : 'female') as 'male' | 'female',
      brandLogo: matchedWs.logo_url || matchedWs.logo_data || null,
      phone: String(matchedWs.phone_number || matchedWs.phone || ''),
      country: String(matchedWs.country || 'مصر'),
      governorate: String(matchedWs.governorate || matchedWs.city || ''),
      storeSlug: String(matchedWs.store_slug || wid),
      craftsLabels: Array.isArray(matchedWs.selected_crafts) ? matchedWs.selected_crafts : [],
      medal: matchedWs.medal || null,
      ratingStars: Number(matchedWs.rating_stars ?? 5) || 5,
      legacyStory: String(sc.artistStory || ''),
      legacyShowcase: [],
    };
  }

  const matchedSup = await findEdgeSupplierBySlug(env, cleanKey);
  if (matchedSup) {
    const supCfg = matchedSup.store_config || {};
    return {
      memberId: String(matchedSup.id),
      ownerUid: String(matchedSup.owner_uid || ''),
      email: String(matchedSup.email || '').toLowerCase(),
      accountRole: 'supplier' as const,
      displayName: String(matchedSup.owner_name || 'مورد معتمد'),
      brandName: String(matchedSup.brand_name || 'متجر مورد خامات'),
      familyNickname: String(matchedSup.owner_name || ''),
      gender: (matchedSup.gender === 'female' ? 'female' : 'male') as 'male' | 'female',
      brandLogo: matchedSup.logo_url || '/alshams_falcon_emblem.png',
      phone: String(matchedSup.phone || matchedSup.phone_number || ''),
      country: String(matchedSup.country || 'مصر'),
      governorate: String(matchedSup.governorate || ''),
      storeSlug: String(matchedSup.store_slug || matchedSup.id || ''),
      craftsLabels: Array.isArray(matchedSup.supply_sections) ? matchedSup.supply_sections : [],
      medal: matchedSup.medal || null,
      ratingStars: Number(matchedSup.rating_stars ?? 5) || 5,
      legacyStory: String(supCfg.description || supCfg.tagline || ''),
      legacyShowcase: [],
    };
  }

  return null;
}

// ============================================================================
// Native Edge Storefront, Catalog & Marketplace Handlers (Supabase-backed)
// ============================================================================

function normalizeEdgeSlugCompare(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^@/, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function findEdgeWorkshopBySlug(env: CloudflareEnv, rawSlug: string): Promise<any | null> {
  let clean = '';
  try {
    clean = decodeURIComponent(String(rawSlug || '')).trim().replace(/^@/, '');
  } catch {
    clean = String(rawSlug || '').trim().replace(/^@/, '');
  }
  if (!clean || clean.length > 200) return null;

  // Fast direct lookups first
  const direct =
    (await querySingleSupabaseRow(env, 'workshops', 'store_slug', clean, true)) ||
    (await querySingleSupabaseRow(env, 'workshops', 'id', clean, false));
  if (direct) return direct;

  // Lightweight directory fallback (NO base64 logo_data / store_config scanned across 300 rows!)
  const target = normalizeEdgeSlugCompare(clean);
  const res = await supabaseRestFetch(
    env,
    'workshops?select=id,store_slug,brand_name,artist_name,family_name&limit=300'
  );
  if (!res || !res.ok) return null;
  const rows: any = await res.json().catch(() => []);
  if (!Array.isArray(rows)) return null;
  const matched = rows.find((w: any) => {
    const candidates = [w.store_slug, w.id, w.brand_name, w.artist_name, w.family_name];
    return candidates.some((c) => c && normalizeEdgeSlugCompare(String(c)) === target);
  });
  if (!matched?.id) return null;
  return querySingleSupabaseRow(env, 'workshops', 'id', String(matched.id), false);
}

async function findEdgeSupplierBySlug(env: CloudflareEnv, rawSlug: string): Promise<any | null> {
  let clean = '';
  try {
    clean = decodeURIComponent(String(rawSlug || '')).trim().replace(/^@/, '');
  } catch {
    clean = String(rawSlug || '').trim().replace(/^@/, '');
  }
  if (!clean || clean.length > 200) return null;

  const direct =
    (await querySingleSupabaseRow(env, 'platform_suppliers', 'store_slug', clean, true)) ||
    (await querySingleSupabaseRow(env, 'platform_suppliers', 'id', clean, false));
  if (direct) return direct;

  // Lightweight slug scan first, then fetch ONLY the single matched supplier row
  const target = normalizeEdgeSlugCompare(clean);
  const res = await supabaseRestFetch(
    env,
    'platform_suppliers?select=id,store_slug,brand_name,owner_name&limit=200'
  );
  if (!res || !res.ok) return null;
  const rows: any = await res.json().catch(() => []);
  if (!Array.isArray(rows)) return null;
  const matched = rows.find((s: any) => {
    const candidates = [s.store_slug, s.id, s.brand_name, s.owner_name];
    return candidates.some((c) => c && normalizeEdgeSlugCompare(String(c)) === target);
  });
  if (!matched?.id) return null;
  return querySingleSupabaseRow(env, 'platform_suppliers', 'id', String(matched.id), false);
}

async function handleEdgeGetPublicStore(env: CloudflareEnv, rawSlug: string): Promise<Response> {
  const ws = await findEdgeWorkshopBySlug(env, rawSlug);
  if (!ws) {
    return jsonResponse({ error: 'الورشة المطلوبة غير مسجلة' }, 404);
  }
  const wid = String(ws.id);
  const brandName = String(ws.brand_name || 'ورشة فنية');
  const artistName = String(ws.artist_name || 'فنان الشمساوية');
  const logoUrl = ws.logo_data || ws.logo_url || null;
  const phone = String(ws.phone_number || ws.phone || '');
  const storeSlug = String(ws.store_slug || wid);
  const st = String(ws.status || (ws.is_frozen ? 'suspended' : 'active')).toLowerCase();
  const blocked = Boolean(ws.is_frozen) || st === 'banned' || st === 'suspended';
  const hiddenStorefront = Boolean(ws.hide_storefront);

  if (blocked || hiddenStorefront) {
    const reasonMsg = hiddenStorefront
      ? 'هذا المتجر مخفي مؤقتاً للمراجعة وتحديث المعروضات بناءً على تعليمات إدارة المنصة.'
      : String(ws.suspension_reason || 'المتجر موقوف مؤقتاً للمراجعة الإدارية.');
    return jsonResponse({
      success: true,
      hiddenStorefront,
      suspended: true,
      suspensionReason: reasonMsg,
      workshop: {
        id: wid,
        brandName,
        artistName,
        status: ws.status || 'suspended',
        hideStorefront: hiddenStorefront,
        suspended: true,
        suspensionReason: reasonMsg,
        logoUrl,
        storeSlug,
        ratingStars: Number(ws.rating_stars ?? 5) || 5,
        medal: ws.medal || null,
      },
      products: [],
    });
  }

  const [directProdsRes, mpRow, cloudStoreConfig] = await Promise.all([
    supabaseRestFetch(
      env,
      `marketplace_products?select=*&workshop_id=eq.${encodeURIComponent(wid)}&order=updated_at.desc,created_at.desc&limit=250`
    ),
    fetchEdgeMemberProfileRow(env, [wid, String(ws.email || '')]),
    loadEdgeWorkshopStoreConfig(env, wid, ws).catch(() => ({} as Record<string, any>)),
  ]);

  let rawProds: any = directProdsRes && directProdsRes.ok ? await directProdsRes.json().catch(() => []) : [];
  if (!Array.isArray(rawProds) || rawProds.length === 0) {
    const fallbackRes = await supabaseRestFetch(
      env,
      `public_marketplace_products?select=*&workshop_id=eq.${encodeURIComponent(wid)}&order=created_at.desc&limit=200`
    );
    rawProds = fallbackRes && fallbackRes.ok ? await fallbackRes.json().catch(() => []) : [];
  }

  const products = Array.isArray(rawProds)
    ? rawProds
        .filter((p: any) => {
          if (!p || p.status === 'rejected') return false;
          const ext = p.dimensions && typeof p.dimensions === 'object' ? (p.dimensions as any).__artisanExt : null;
          if (ext && ext.hiddenInStore === true) return false;
          return true;
        })
        .map((p: any) => {
          const rawImg = String(p.image_url || '');
          const slimImg =
            rawImg.startsWith('data:image/') && rawImg.length > 80_000 && p.id
              ? `/api/og-image/product/${encodeURIComponent(String(p.id))}`
              : rawImg;
          return {
            ...p,
            image_url: slimImg,
            store_price: Number(p.store_price ?? p.retail_price ?? 0) || 0,
            retail_price: Number(p.retail_price ?? p.store_price ?? 0) || 0,
            cost_price: 0,
            brand_name: brandName,
            artist_name: artistName,
            phone_number: phone,
            logo_url: logoUrl && !String(logoUrl).startsWith('data:image/') ? logoUrl : `/api/og-image/store/${encodeURIComponent(storeSlug)}`,
            store_slug: storeSlug,
          };
        })
    : [];

  let memberProfile: any = null;
  if (mpRow) {
    const rawVis = mpRow.profile_visibility && typeof mpRow.profile_visibility === 'object' ? mpRow.profile_visibility : {};
    const vis = normalizeEdgeMemberVisibility(rawVis);
    memberProfile = {
      memberId: wid,
      displayName: mpRow.display_name || artistName,
      brandName: mpRow.brand_name || brandName,
      personalAvatar: vis.personalAvatar.customers ? mpRow.personal_avatar || null : null,
      bioHeadline: vis.story.customers ? mpRow.bio_headline || '' : '',
      storyText: vis.story.customers ? mpRow.story_text || '' : '',
      showcasePosts: vis.showcase.customers && Array.isArray(mpRow.showcase_posts) ? mpRow.showcase_posts : [],
    };
  }

  // Strip sensitive bot token from public storefront payload while preserving theme, banners, coupons, contact links & telegram status
  let publicStoreConfig: Record<string, any> | undefined;
  if (cloudStoreConfig && Object.keys(cloudStoreConfig).length > 0) {
    const {
      telegramBotToken: _t1,
      telegram_bot_token: _t2,
      whatsappAlertApiKey: _t3,
      ...safePublicCfg
    } = cloudStoreConfig as Record<string, any>;
    publicStoreConfig = {
      ...safePublicCfg,
      telegramConnected: Boolean(cloudStoreConfig.telegramChatId || cloudStoreConfig.telegram_chat_id),
    };
  }

  const res = jsonResponse({
    success: true,
    workshop: {
      id: wid,
      brandName,
      artistName,
      phone,
      governorate: ws.governorate || ws.city || '',
      country: ws.country || 'مصر',
      status: ws.status || 'active',
      logoUrl,
      storeSlug,
      ratingStars: Number(ws.rating_stars ?? 5) || 5,
      medal: ws.medal || null,
      storeConfig: publicStoreConfig,
      storeLayoutCols: ws.store_layout_cols || 2,
      storeProductOrder: Array.isArray(ws.store_product_order) ? ws.store_product_order : [],
      memberProfile,
    },
    products,
  });
  res.headers.set('Cache-Control', 'no-store, must-revalidate');
  return res;
}

async function handleEdgeListApprovedMarketplaceProducts(env: CloudflareEnv): Promise<Response> {
  const [directProdsRes, wsRes] = await Promise.all([
    supabaseRestFetch(env, 'marketplace_products?select=*&status=eq.approved&order=updated_at.desc,created_at.desc&limit=300'),
    supabaseRestFetch(
      env,
      'workshops?select=id,brand_name,artist_name,phone_number,phone,logo_url,store_slug,status,hide_from_market,is_frozen,rating_stars,medal&limit=400'
    ),
  ]);
  let prods: any = directProdsRes && directProdsRes.ok ? await directProdsRes.json().catch(() => []) : [];
  if (!Array.isArray(prods) || prods.length === 0) {
    const viewRes = await supabaseRestFetch(env, 'public_marketplace_products?select=*&order=created_at.desc&limit=300');
    prods = viewRes && viewRes.ok ? await viewRes.json().catch(() => []) : [];
  }
  const wsRows: any = wsRes && wsRes.ok ? await wsRes.json().catch(() => []) : [];
  const wsMap = new Map<string, any>();
  if (Array.isArray(wsRows)) {
    for (const w of wsRows) {
      if (w?.id) wsMap.set(String(w.id), w);
      if (w?.workshop_id) wsMap.set(String(w.workshop_id), w);
    }
  }
  const list = Array.isArray(prods)
    ? prods
        .filter((row: any) => {
          if (!row || row.status !== 'approved') return false;
          if (row.dimensions?.__artisanExt?.hiddenInStore === true) return false;
          const ws = wsMap.get(String(row.workshop_id || ''));
          if (!ws) return true;
          const st = String(ws.status || (ws.is_frozen ? 'suspended' : 'active')).toLowerCase();
          return !ws.hide_from_market && !ws.is_frozen && st !== 'banned' && st !== 'suspended';
        })
        .map((row: any) => {
          const ws = wsMap.get(String(row.workshop_id || ''));
          const wsSlug = String(ws?.store_slug || ws?.id || row.workshop_id || '').trim();
          const rawLogo = ws?.logo_url || null;
          const safeLogo =
            rawLogo && !String(rawLogo).startsWith('data:image/')
              ? rawLogo
              : wsSlug
              ? `/api/og-image/store/${encodeURIComponent(wsSlug)}`
              : null;
          const rawImg = String(row.image_url || '');
          // Replace multi-megabyte legacy base64 images with lightweight cached edge binary endpoint (6MB -> ~12KB!)
          const slimImg =
            rawImg.startsWith('data:image/') && rawImg.length > 80_000 && row.id
              ? `/api/og-image/product/${encodeURIComponent(String(row.id))}`
              : rawImg;
          return {
            ...row,
            image_url: slimImg,
            store_price: Number(row.store_price ?? row.retail_price ?? 0) || 0,
            retail_price: Number(row.retail_price ?? row.store_price ?? 0) || 0,
            cost_price: 0,
            brand_name: ws?.brand_name || row.brand_name || 'ورشة الشمساوية',
            artist_name: ws?.artist_name || row.artist_name || 'فنان الشمساوية',
            phone_number: ws?.phone_number || ws?.phone || row.phone_number || '',
            logo_url: safeLogo,
            store_slug: wsSlug || row.workshop_id,
            workshop_rating_stars: ws?.rating_stars ?? 5,
            workshop_medal: ws?.medal ?? null,
          };
        })
    : [];
  const res = jsonResponse({ success: true, products: list });
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res;
}

async function resolveCallerWorkshopId(
  env: CloudflareEnv,
  caller: { id: string; email: string }
): Promise<string> {
  const wsByUid = await querySingleSupabaseRow(env, 'workshops', 'owner_uid', caller.id, false);
  if (wsByUid?.id) return String(wsByUid.id);
  const wsById = await querySingleSupabaseRow(env, 'workshops', 'id', caller.id, false);
  if (wsById?.id) return String(wsById.id);
  const wsByEmail = await querySingleSupabaseRow(env, 'workshops', 'email', caller.email, true);
  if (wsByEmail?.id) return String(wsByEmail.id);
  return caller.id;
}

async function loadEdgeWorkshopStoreConfig(
  env: CloudflareEnv,
  workshopId: string,
  wsRow?: any
): Promise<Record<string, any>> {
  const inlineSc: Record<string, any> =
    wsRow?.store_config && typeof wsRow.store_config === 'object' ? { ...wsRow.store_config } : {};
  if (wsRow?.telegram_chat_id && !inlineSc.telegramChatId) {
    inlineSc.telegramChatId = String(wsRow.telegram_chat_id).trim();
  }
  if (wsRow?.telegram_bot_token && !inlineSc.telegramBotToken) {
    inlineSc.telegramBotToken = String(wsRow.telegram_bot_token).trim();
  }
  if (typeof wsRow?.telegram_enabled === 'boolean' && typeof inlineSc.telegramEnabled !== 'boolean') {
    inlineSc.telegramEnabled = wsRow.telegram_enabled;
  }
  if (!workshopId) return inlineSc;

  let merged: Record<string, any> = { ...inlineSc };
  try {
    const [psRes, secVal] = await Promise.all([
      supabaseRestFetch(
        env,
        `platform_settings?select=value,updated_at&key=eq.${encodeURIComponent(`workshop_store_config:${workshopId}`)}&limit=1`
      ).catch(() => null),
      readSecretSetting(env, `secret_workshop_alerts:${workshopId}`).catch(() => null),
    ]);

    if (psRes && psRes.ok) {
      const rows: any = await psRes.json().catch(() => []);
      const row0 = Array.isArray(rows) ? rows[0] : null;
      const stored = row0?.value && typeof row0.value === 'object' ? row0.value : {};
      // Compare updatedAt timestamps so the NEWEST config ALWAYS wins (prevents stale platform_settings overwriting newer workshops.store_config!)
      const inlineTs = Date.parse(String(inlineSc?.updatedAt || wsRow?.updated_at || '')) || 0;
      const storedTs = Date.parse(String(stored?.updatedAt || row0?.updated_at || '')) || 0;
      if (inlineTs > storedTs && Object.keys(inlineSc).length > 0) {
        merged = { ...stored, ...inlineSc };
      } else {
        merged = { ...inlineSc, ...stored };
      }
    }

    if (secVal && typeof secVal === 'object') {
      if (secVal.telegramBotToken && !merged.telegramBotToken) {
        merged.telegramBotToken = String(secVal.telegramBotToken).trim();
      } else if (secVal.telegramBotToken) {
        merged.telegramBotToken = String(secVal.telegramBotToken).trim();
      }
      if (secVal.telegramChatId && !merged.telegramChatId) {
        merged.telegramChatId = String(secVal.telegramChatId).trim();
      }
      if (secVal.whatsappAlertApiKey) {
        merged.whatsappAlertApiKey = String(secVal.whatsappAlertApiKey).trim();
      }
    }
  } catch {}
  return merged;
}

async function saveEdgeWorkshopStoreConfig(
  env: CloudflareEnv,
  workshopId: string,
  mergedStoreConfig: Record<string, any>
): Promise<boolean> {
  if (!workshopId) return false;
  const nowIso = new Date().toISOString();

  // Auto-offload any inline base64 images inside storeConfig to Supabase Storage so config writes stay tiny & instant
  const cleanConfig: Record<string, any> = { ...mergedStoreConfig, updatedAt: nowIso };
  const imageFields = ['logoArUrl', 'logoEnUrl', 'logoUrl', 'brandLogoUrl', 'coverUrl', 'bannerImageUrl', 'heroBannerUrl', 'promoBannerImageUrl'];
  for (const field of imageFields) {
    const val = cleanConfig[field];
    if (typeof val === 'string' && val.startsWith('data:image/') && val.length > 45_000) {
      const uploaded = await uploadDataUriToEdgeSupabaseStorage(
        env,
        val,
        `migrated/store-config/${workshopId}-${field}`
      ).catch(() => null);
      if (uploaded) {
        cleanConfig[field] = uploaded;
      }
    }
  }

  // Isolate secret tokens into secret_workshop_alerts:<workshopId> and strip them from public JSON copies
  const tgChatId = String(cleanConfig?.telegramChatId || cleanConfig?.telegram_chat_id || '').trim();
  const tgToken = String(cleanConfig?.telegramBotToken || cleanConfig?.telegram_bot_token || '').trim();
  const waKey = String(cleanConfig?.whatsappAlertApiKey || cleanConfig?.whatsappApiKey || '').trim();
  if (tgToken || waKey || tgChatId) {
    await writeSecretSetting(env, `secret_workshop_alerts:${workshopId}`, {
      telegramBotToken: tgToken,
      telegramChatId: tgChatId,
      whatsappAlertApiKey: waKey,
      updatedAt: nowIso,
    }).catch(() => {});
  }

  const publicSafeConfig = stripSecretsFromWorkshopConfig(cleanConfig);
  publicSafeConfig.telegramConnected = Boolean(
    tgChatId && (cleanConfig.telegramConnected === true || tgToken)
  );

  const upRes = await supabaseRestFetch(env, 'platform_settings?on_conflict=key', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      key: `workshop_store_config:${workshopId}`,
      value: publicSafeConfig,
      updated_at: nowIso,
    }),
  }).catch(() => null);

  let wsPatchedOk = false;
  try {
    const wsPatch: Record<string, any> = {
      store_config: publicSafeConfig,
      telegram_enabled: publicSafeConfig?.telegramEnabled !== false,
      updated_at: nowIso,
    };
    if (tgChatId) wsPatch.telegram_chat_id = tgChatId;
    const wsRes = await supabaseRestFetch(env, `workshops?id=eq.${encodeURIComponent(workshopId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(wsPatch),
    }).catch(() => null);
    wsPatchedOk = Boolean(wsRes && wsRes.ok);
  } catch {}

  return Boolean((upRes && upRes.ok) || wsPatchedOk);
}

async function handleEdgePublishMarketplaceProduct(
  request: Request,
  env: CloudflareEnv,
  ctx?: EdgeExecutionContext
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    await recordSyncFailure(env, ctx, {
      route: '/api/marketplace/publish',
      statusCode: 401,
      userEmail: request.headers.get('x-user-email') || '',
      reason: 'جلسة المستخدم غير صالحة أو الإيميل غير مؤكد عند نشر منتج',
    });
    return jsonResponse({ success: false, cloudSynced: false, error: 'يجب تسجيل الدخول لنشر المنتجات في المتجر والسوق' }, 401);
  }
  const product: any = await request.json().catch(() => null);
  if (!product || !product.id || (!product.product_name && !product.productName)) {
    return jsonResponse({ success: false, cloudSynced: false, error: 'بيانات المنتج غير مكتملة' }, 400);
  }

  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const { ws: callerWs, ids: callerIds } = await resolveWorkshopCandidateIds(env, caller);
  // Auto-backfill missing owner_uid when matched by email so future RLS & ownership checks always succeed!
  if (
    callerWs?.id &&
    !callerWs.owner_uid &&
    caller.email &&
    String(callerWs.email || '').trim().toLowerCase() === caller.email.toLowerCase()
  ) {
    const backfillJob = supabaseRestFetch(
      env,
      `workshops?id=eq.${encodeURIComponent(String(callerWs.id))}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ owner_uid: caller.id }),
      }
    ).catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(backfillJob);
  }
  const callerWid = String(callerWs?.id || callerIds[0] || caller.id);
  const wid = isSuper
    ? String(product.workshop_id || product.workshopId || callerWid)
    : callerWid;
  if (!wid || wid === 'ALL_WORKSHOPS') {
    return jsonResponse({ success: false, cloudSynced: false, error: 'تعذر تحديد معرف الورشة المصرح به' }, 400);
  }

  const existing = await querySingleSupabaseRow(env, 'marketplace_products', 'id', String(product.id), false);
  if (
    existing &&
    !isSuper &&
    existing.workshop_id &&
    String(existing.workshop_id) !== wid &&
    !callerIds.includes(String(existing.workshop_id))
  ) {
    await recordSyncFailure(env, ctx, {
      route: '/api/marketplace/publish',
      statusCode: 403,
      workshopId: wid,
      userEmail: caller.email,
      reason: `تعارض ملكية منتج (${product.id}) بين الورشة ${existing.workshop_id} و ${wid}`,
    });
    return jsonResponse({ success: false, cloudSynced: false, error: 'غير مصرح بتعديل منتج يتبع ورشة أخرى' }, 403);
  }

  const finalWorkshopId = existing?.workshop_id ? String(existing.workshop_id) : wid;
  const forceReReview = Boolean(product.reSubmitForApproval || product.re_submit_for_approval);
  const alreadyApproved = existing?.status === 'approved';
  const wasRejected = existing?.status === 'rejected';
  // Keep already-approved products LIVE instantaneously on routine edits (price, stock, description, variants)
  // so updated prices immediately reflect in both the Artisan Storefront AND Al-Shamsawya Market!
  const initialStatus = isSuper
    ? String(product.status || (alreadyApproved ? 'approved' : 'pending_approval'))
    : alreadyApproved && product.status !== 'rejected'
    ? 'approved'
    : forceReReview || wasRejected || !existing
    ? 'pending_approval'
    : String(existing?.status || 'pending_approval');

  // Auto-migrate any inline base64 product image to Supabase Storage so writes NEVER time out on 3MB base64 strings!
  let resolvedImageUrl = String(product.image_url || product.imageUrl || existing?.image_url || '/alshams_falcon_emblem.png');
  if (resolvedImageUrl.startsWith('data:image/')) {
    const uploadedUrl = await uploadDataUriToEdgeSupabaseStorage(
      env,
      resolvedImageUrl,
      `migrated/marketplace/${String(product.id)}-main`
    ).catch(() => null);
    if (uploadedUrl) {
      resolvedImageUrl = uploadedUrl;
    } else if (existing?.image_url && /^https?:\/\//i.test(String(existing.image_url))) {
      resolvedImageUrl = String(existing.image_url);
    }
  } else if (resolvedImageUrl.startsWith('/api/og-image/product/') && existing?.image_url) {
    // Preserve original stored image if client echoed back the edge proxy URL
    resolvedImageUrl = String(existing.image_url);
  }

  const nowIso = new Date().toISOString();
  const supaRow = {
    id: String(product.id),
    workshop_id: finalWorkshopId,
    brand_name: String(product.brand_name || product.brandName || existing?.brand_name || 'ورشة الشمساوية').slice(0, 140),
    artist_name: String(product.artist_name || product.artistName || existing?.artist_name || 'فنان الشمساوية').slice(0, 140),
    phone_number: String(product.phone_number || product.phoneNumber || existing?.phone_number || '').slice(0, 40),
    product_name: String(product.product_name || product.productName).slice(0, 200),
    category: String(product.category || existing?.category || 'macrame').slice(0, 80),
    craft_name: String(product.craft_name || product.craftName || existing?.craft_name || 'المكرمية').slice(0, 100),
    decor_category: String(product.decor_category || product.decorCategory || existing?.decor_category || 'all').slice(0, 80),
    store_price: Number(product.store_price ?? product.storePrice ?? product.retail_price ?? product.retailPrice ?? 0) || 0,
    retail_price: Number(product.retail_price ?? product.retailPrice ?? product.store_price ?? 0) || 0,
    wholesale_price: Number(product.wholesale_price ?? product.wholesalePrice ?? 0) || 0,
    cost_price: 0,
    current_stock: Number(product.current_stock ?? product.currentStock ?? 1) || 0,
    image_url: resolvedImageUrl,
    store_description: String(product.store_description || product.storeDescription || '').slice(0, 4000),
    available_colors: Array.isArray(product.available_colors || product.availableColors)
      ? (product.available_colors || product.availableColors).slice(0, 30)
      : [],
    available_sizes: Array.isArray(product.available_sizes || product.availableSizes)
      ? (product.available_sizes || product.availableSizes).slice(0, 30)
      : [],
    dimensions: product.dimensions && typeof product.dimensions === 'object' ? product.dimensions : {},
    materials_summary: String(product.materials_summary || product.materialsSummary || '').slice(0, 500),
    status: initialStatus,
    rejection_reason: initialStatus === 'pending_approval' ? null : product.rejection_reason || null,
    created_at: existing?.created_at || product.created_at || nowIso,
    updated_at: nowIso,
  };

  const writeSignal =
    typeof AbortSignal !== 'undefined' && typeof (AbortSignal as any).timeout === 'function'
      ? (AbortSignal as any).timeout(15000)
      : undefined;

  const upRes = await supabaseRestFetch(env, 'marketplace_products?on_conflict=id', {
    method: 'POST',
    ...(writeSignal ? { signal: writeSignal } : {}),
    headers: {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify(supaRow),
  });

  if (!upRes || !upRes.ok) {
    const errText = upRes ? await upRes.text().catch(() => '') : '';
    await recordSyncFailure(env, ctx, {
      route: '/api/marketplace/publish',
      statusCode: upRes?.status || 502,
      workshopId: finalWorkshopId,
      userEmail: caller.email,
      reason: errText || 'فشل حفظ المنتج في marketplace_products',
    });
    return jsonResponse({ success: false, cloudSynced: false, cloudError: errText || 'تعذر المزامنة السحابية' }, 502);
  }

  // Mirror updated price & details to products table (best-effort) so Catalog, Storefront & Market stay 100% locked in sync
  try {
    await supabaseRestFetch(env, `products?id=eq.${encodeURIComponent(String(product.id))}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        product_name: supaRow.product_name,
        retail_price: supaRow.store_price ?? supaRow.retail_price,
        wholesale_price: supaRow.wholesale_price,
        image_url: supaRow.image_url,
        updated_at: nowIso,
      }),
    }).catch(() => {});
  } catch {}

  return jsonResponse({ success: true, cloudSynced: true, product: supaRow });
}

async function handleEdgeSaveStoreLayout(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    return jsonResponse({ error: 'يجب تسجيل الدخول لحفظ تنسيق المتجر' }, 401);
  }
  const body: any = await request.json().catch(() => null);
  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const callerWid = await resolveCallerWorkshopId(env, caller);
  const requestedWid = typeof body?.workshopId === 'string' ? body.workshopId.trim() : '';
  const targetWid = isSuper && requestedWid ? requestedWid : callerWid;

  if (!targetWid) {
    return jsonResponse({ error: 'تعذر تحديد الورشة المطلوبة' }, 400);
  }
  if (!isSuper && requestedWid && requestedWid !== callerWid && requestedWid !== caller.id) {
    return jsonResponse({ error: 'صلاحيات غير كافية لتعديل تنسيق هذا المتجر' }, 403);
  }

  const rawCols = Number(body?.layoutCols);
  const layoutCols: 1 | 2 | 3 = rawCols === 1 ? 1 : rawCols === 3 ? 3 : 2;
  const productOrder: string[] = Array.isArray(body?.productOrder)
    ? Array.from(
        new Set<string>(
          body.productOrder
            .filter((id: any): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id: string) => id.trim())
        )
      ).slice(0, 500)
    : [];

  const upRes = await supabaseRestFetch(
    env,
    `workshops?id=eq.${encodeURIComponent(targetWid)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        store_layout_cols: layoutCols,
        store_product_order: productOrder,
        updated_at: new Date().toISOString(),
      }),
    }
  );

  return jsonResponse({
    success: true,
    cloudSynced: Boolean(upRes && upRes.ok),
    workshopId: targetWid,
    layoutCols,
    productOrder,
  });
}

async function notifyDepositConfirmedEverywhere(
  env: CloudflareEnv,
  orderRow: any,
  verifiedDeposit: number,
  newRemaining: number,
  confirmedByLabel: string
): Promise<{ artisanTelegramSent: boolean; adminTelegramSent: boolean }> {
  let artisanTelegramSent = false;
  let adminTelegramSent = false;
  try {
    const targetWid = String(orderRow?.workshop_id || '').trim();
    const rawNotes = String(orderRow?.notes || '');
    const hideClient = /\[META:[^\]]*hidden=1/i.test(rawNotes);
    const wsRow =
      (targetWid ? await querySingleSupabaseRow(env, 'workshops', 'id', targetWid, false) : null) ||
      (targetWid ? await querySingleSupabaseRow(env, 'workshops', 'owner_uid', targetWid, false) : null);
    const resolvedWid = String(wsRow?.id || targetWid);
    const sc: Record<string, any> = await loadEdgeWorkshopStoreConfig(env, resolvedWid, wsRow).catch(
      () => ({} as Record<string, any>)
    );
    const adminTarget = await resolveAdminAlertTarget(env).catch(() => ({
      tgToken: String(env.TELEGRAM_ADMIN_BOT_TOKEN || '').trim(),
      tgChatId: String(env.TELEGRAM_ADMIN_CHAT_ID || '').trim(),
      phone: '',
      apiKey: '',
    }));

    const wsBrand = String(wsRow?.brand_name || wsRow?.workshop_name || sc?.brandName || 'ورشة الشمساوية').trim();
    const wsPhone = String(wsRow?.phone || sc?.whatsappPhone || '').trim();
    const wsEmail = String(wsRow?.email || '').trim().toLowerCase();
    const wsTgToken = String(sc?.telegramBotToken || sc?.telegram_bot_token || adminTarget.tgToken || '').trim();
    const wsTgChatId = String(sc?.telegramChatId || sc?.telegram_chat_id || '').trim();
    const orderNum = String(orderRow?.order_number || orderRow?.id || '').slice(0, 40);
    const totalAmt = Math.max(0, Number(orderRow?.total_amount ?? 0));

    // 1) Artisan Telegram notice (strictly respects client privacy!)
    const artisanNotice = [
      `✅ تم تأكيد سداد العربون واعتماد الطلب نهائياً!`,
      `━━━━━━━━━━━━━━━━━━`,
      `🔢 رقم الطلب: #${orderNum}`,
      `👤 العميل: ${hideClient ? 'عميل منظومة الشمساوية (محمي بالخصوصية)' : String(orderRow?.customer_name || 'عميل')}`,
      !hideClient && orderRow?.customer_phone ? `📞 هاتف العميل: ${orderRow.customer_phone}` : '',
      `💚 العربون المؤكد: ${Math.round(verifiedDeposit).toLocaleString('en-US')} ج.م`,
      `💵 المتبقي عند الاستلام: ${Math.round(newRemaining).toLocaleString('en-US')} ج.م`,
      `📌 طريقة التأكيد: ${confirmedByLabel}`,
      `🔨 يمكنك الآن بدء تجهيز الطلب بثقة كاملة!`,
    ]
      .filter(Boolean)
      .join('\n');

    if (wsTgToken && wsTgChatId && sc?.telegramEnabled !== false) {
      const r = await sendTelegramOrderAlert(wsTgToken, wsTgChatId, artisanNotice).catch(() => ({ ok: false }));
      artisanTelegramSent = Boolean(r.ok);
    }

    // 2) Platform Admin Telegram notice (full client + artisan details!)
    const adminNotice = [
      `💚 تأكيد استلام عربون أوردر — منظومة الشمساوية`,
      `━━━━━━━━━━━━━━━━━━`,
      `🔢 رقم الطلب: #${orderNum}`,
      `🏪 الورشة / الفنان: ${wsBrand}${wsPhone ? ` (${wsPhone})` : ''}`,
      `👤 العميل: ${String(orderRow?.customer_name || 'عميل')}${orderRow?.customer_phone ? ` (${orderRow.customer_phone})` : ''}`,
      `💰 إجمالي الطلب: ${Math.round(totalAmt).toLocaleString('en-US')} ج.م`,
      `✅ العربون المسدد: ${Math.round(verifiedDeposit).toLocaleString('en-US')} ج.م`,
      `💵 المتبقي عند الاستلام: ${Math.round(newRemaining).toLocaleString('en-US')} ج.م`,
      `📌 طريقة التأكيد: ${confirmedByLabel}`,
    ]
      .filter(Boolean)
      .join('\n');

    const sameChatAlreadyDelivered = Boolean(
      artisanTelegramSent && adminTarget.tgChatId && wsTgChatId && adminTarget.tgChatId === wsTgChatId
    );
    if (adminTarget.tgToken && adminTarget.tgChatId && !sameChatAlreadyDelivered) {
      const admRes = await sendTelegramOrderAlert(adminTarget.tgToken, adminTarget.tgChatId, adminNotice).catch(() => ({
        ok: false,
      }));
      adminTelegramSent = Boolean(admRes.ok);
    }

    // 3) Background Web Push to both Artisan & Super Admin
    await sendWebPushToTargets(
      env,
      { workshopId: resolvedWid, email: wsEmail || undefined, isSuperAdmin: true },
      {
        title: `✅ تم تأكيد عربون الطلب #${orderNum}`,
        body: `تم تأكيد عربون (${Math.round(verifiedDeposit)} ج.م) — المتبقي عند الاستلام: ${Math.round(newRemaining)} ج.م.`,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        url: '/#orders',
        tag: `order-deposit-${orderNum}`,
        kind: 'order',
      }
    ).catch(() => {});

    // 4) In-app notification bell entry for Artisan
    if (resolvedWid && /^[0-9a-f-]{36}$/i.test(resolvedWid)) {
      await supabaseRestFetch(env, 'admin_announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          id: crypto.randomUUID(),
          sender_id: null,
          sender_name: 'تأكيد عربون فوري',
          recipient_type: 'specific',
          recipient_workshop_id: resolvedWid,
          recipient_workshop_name: wsBrand,
          title: `✅ تم تأكيد عربون الطلب #${orderNum}`,
          content: `تم اعتماد سداد عربون بقيمة ${Math.round(verifiedDeposit).toLocaleString('en-US')} ج.م للطلب #${orderNum} (${confirmedByLabel}). المتبقي عند الاستلام: ${Math.round(newRemaining).toLocaleString('en-US')} ج.م — يمكنك البدء في التجهيز فوراً.`,
          created_at: new Date().toISOString(),
        }),
      }).catch(() => {});
    }
  } catch {}
  return { artisanTelegramSent, adminTelegramSent };
}

async function handleEdgeGetStoreConfig(
  request: Request,
  url: URL,
  env: CloudflareEnv
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    return jsonResponse({ error: 'يجب تسجيل الدخول لجلب إعدادات المتجر' }, 401);
  }
  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const callerWid = await resolveCallerWorkshopId(env, caller);
  const requestedWid = (url.searchParams.get('workshopId') || '').trim();
  const targetWid = isSuper && requestedWid ? requestedWid : callerWid || requestedWid;
  if (!targetWid) {
    return jsonResponse({ success: true, storeConfig: null }, 200);
  }
  const existingWs =
    (await querySingleSupabaseRow(env, 'workshops', 'id', targetWid, false)) ||
    (await querySingleSupabaseRow(env, 'workshops', 'owner_uid', caller.id, false)) ||
    (caller.email ? await querySingleSupabaseRow(env, 'workshops', 'email', caller.email, true) : null);

  if (!isSuper && existingWs) {
    const ownsById = existingWs.id === callerWid || existingWs.owner_uid === caller.id;
    const ownsByEmail =
      Boolean(caller.email) && String(existingWs.email || '').trim().toLowerCase() === caller.email.toLowerCase();
    if (!ownsById && !ownsByEmail) {
      return jsonResponse({ error: 'صلاحيات غير كافية لقراءة إعدادات هذا المتجر' }, 403);
    }
  }
  const resolvedWid = String(existingWs?.id || targetWid);
  const fullConfig: Record<string, any> = await loadEdgeWorkshopStoreConfig(env, resolvedWid, existingWs).catch(
    () => ({} as Record<string, any>)
  );
  // Never expose raw bot tokens to non-Super-Admin clients; expose connection state cleanly
  const storeConfig = isSuper
    ? fullConfig
    : {
        ...stripSecretsFromWorkshopConfig(fullConfig),
        hasPersonalTelegramBot: Boolean(fullConfig?.telegramBotToken || fullConfig?.telegram_bot_token),
        telegramConnected: Boolean(
          (fullConfig?.telegramChatId || fullConfig?.telegram_chat_id) &&
            (fullConfig?.telegramConnected === true || fullConfig?.telegramBotToken || fullConfig?.telegram_bot_token)
        ),
      };
  return jsonResponse({ success: true, workshopId: resolvedWid, storeConfig }, 200);
}

async function handleEdgeSaveStoreConfig(
  request: Request,
  env: CloudflareEnv,
  ctx?: EdgeExecutionContext
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    await recordSyncFailure(env, ctx, {
      route: '/api/store/config',
      statusCode: 401,
      userEmail: request.headers.get('x-user-email') || '',
      reason: 'جلسة المستخدم غير صالحة أو الإيميل غير مؤكد عند حفظ إعدادات المتجر',
    });
    return jsonResponse({ success: false, cloudSynced: false, error: 'يجب تسجيل الدخول لحفظ إعدادات المتجر' }, 401);
  }
  const body: any = await request.json().catch(() => null);
  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const callerWid = await resolveCallerWorkshopId(env, caller);
  const requestedWid = typeof body?.workshopId === 'string' ? body.workshopId.trim() : '';
  let targetWid = isSuper && requestedWid ? requestedWid : callerWid || requestedWid;

  if (!targetWid) {
    return jsonResponse({ success: false, cloudSynced: false, error: 'تعذر تحديد الورشة المطلوبة' }, 400);
  }

  // Verify ownership if non-super-admin (supports UUID, store_slug, owner_uid, or email lookup)
  const existingWs =
    (await querySingleSupabaseRow(env, 'workshops', 'id', targetWid, false)) ||
    (await querySingleSupabaseRow(env, 'workshops', 'store_slug', targetWid, true)) ||
    (await querySingleSupabaseRow(env, 'workshops', 'owner_uid', caller.id, false)) ||
    (caller.email ? await querySingleSupabaseRow(env, 'workshops', 'email', caller.email, true) : null);

  if (!isSuper && existingWs) {
    const ownsById = existingWs.id === callerWid || existingWs.owner_uid === caller.id;
    const ownsByEmail =
      Boolean(caller.email) && String(existingWs.email || '').trim().toLowerCase() === caller.email.toLowerCase();
    if (!ownsById && !ownsByEmail) {
      await recordSyncFailure(env, ctx, {
        route: '/api/store/config',
        statusCode: 403,
        workshopId: targetWid,
        userEmail: caller.email,
        reason: `صلاحيات غير كافية لتعديل إعدادات المتجر (${existingWs.id})`,
      });
      return jsonResponse({ success: false, cloudSynced: false, error: 'صلاحيات غير كافية لتعديل إعدادات هذا المتجر' }, 403);
    }
    // Auto-backfill owner_uid when matched by email with missing owner_uid
    if (!existingWs.owner_uid && ownsByEmail && existingWs.id) {
      const bfJob = supabaseRestFetch(
        env,
        `workshops?id=eq.${encodeURIComponent(String(existingWs.id))}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ owner_uid: caller.id }),
        }
      ).catch(() => {});
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(bfJob);
    }
  }
  if (existingWs?.id) {
    targetWid = String(existingWs.id);
  }

  const incomingCfg = body?.storeConfig && typeof body.storeConfig === 'object' ? { ...body.storeConfig } : {};
  const existingSc: Record<string, any> = await loadEdgeWorkshopStoreConfig(env, targetWid, existingWs).catch(
    () => ({} as Record<string, any>)
  );
  // Preserve existing secret token if client didn't re-supply it (since GET masks it for non-Super-Admin!)
  if (
    !incomingCfg.telegramBotToken &&
    !incomingCfg.clearTelegramBotToken &&
    existingSc?.telegramBotToken
  ) {
    incomingCfg.telegramBotToken = existingSc.telegramBotToken;
  }
  if (
    !incomingCfg.whatsappAlertApiKey &&
    !incomingCfg.clearWhatsappAlertApiKey &&
    existingSc?.whatsappAlertApiKey
  ) {
    incomingCfg.whatsappAlertApiKey = existingSc.whatsappAlertApiKey;
  }
  const nowIso = new Date().toISOString();
  const mergedStoreConfig = {
    ...existingSc,
    ...incomingCfg,
    updatedAt: nowIso,
  };

  // 1) GUARANTEED Cloud Persistence in platform_settings + secret_workshop_alerts + workshops.store_config
  const settingsSaved = await saveEdgeWorkshopStoreConfig(env, targetWid, mergedStoreConfig).catch(() => false);

  // 2) Best-effort sync of custom store logo onto workshops columns (NEVER fails store config save!)
  const logoPatchBody: Record<string, any> = { updated_at: nowIso };
  const candidateLogo = String(
    mergedStoreConfig?.logoArUrl ||
      mergedStoreConfig?.logoUrl ||
      mergedStoreConfig?.brandLogoUrl ||
      mergedStoreConfig?.logoEnUrl ||
      ''
  ).trim();
  const isGenericLogo =
    !candidateLogo ||
    candidateLogo.toLowerCase().includes('alshams_falcon_emblem') ||
    candidateLogo.toLowerCase().includes('/og-image.');
  if (!isGenericLogo) {
    if (candidateLogo.startsWith('data:image/')) {
      const uploadedLogoUrl = await uploadDataUriToEdgeSupabaseStorage(
        env,
        candidateLogo,
        `migrated/workshops/${targetWid}-logo`
      ).catch(() => null);
      if (uploadedLogoUrl) {
        logoPatchBody.logo_url = uploadedLogoUrl;
      } else {
        logoPatchBody.logo_data = candidateLogo;
      }
    } else if (/^https?:\/\//i.test(candidateLogo) || candidateLogo.startsWith('/')) {
      logoPatchBody.logo_url = candidateLogo;
    }
  }

  const wsPatchRes = await supabaseRestFetch(
    env,
    `workshops?id=eq.${encodeURIComponent(targetWid)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(logoPatchBody),
    }
  ).catch(() => null);

  // Non-blocking background catch-up via ctx.waitUntil so saving store config responds in <100ms!
  let telegramCatchUpSent = 0;
  try {
    const adminFallback = await resolveAdminAlertTarget(env).catch(() => ({
      tgToken: String(env.TELEGRAM_ADMIN_BOT_TOKEN || '').trim(),
    }));
    const nextToken = String(
      mergedStoreConfig.telegramBotToken ||
        mergedStoreConfig.telegram_bot_token ||
        adminFallback.tgToken ||
        env.TELEGRAM_ADMIN_BOT_TOKEN ||
        ''
    ).trim();
    const nextChatId = String(
      mergedStoreConfig.telegramChatId || mergedStoreConfig.telegram_chat_id || ''
    ).trim();
    if (nextToken && nextChatId && mergedStoreConfig.telegramEnabled !== false) {
      const wsContext = {
        ...(existingWs || {}),
        id: targetWid,
        store_config: mergedStoreConfig,
      };
      const catchUpJob = dispatchUnsentOrdersForWorkshopToTelegram(env, wsContext, caller.id, 5).catch(() => ({
        sentCount: 0,
      }));
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(catchUpJob);
      } else {
        const catchUp = await catchUpJob;
        telegramCatchUpSent = catchUp.sentCount;
      }
    }
  } catch {}

  const cloudSynced = Boolean(settingsSaved || (wsPatchRes && wsPatchRes.ok));
  if (!cloudSynced) {
    await recordSyncFailure(env, ctx, {
      route: '/api/store/config',
      statusCode: 502,
      workshopId: targetWid,
      userEmail: caller.email,
      reason: 'تعذر كتابة إعدادات المتجر في Supabase',
    });
    return jsonResponse(
      {
        success: false,
        cloudSynced: false,
        workshopId: targetWid,
        error: 'تعذر حفظ إعدادات المتجر سحابياً حالياً — حاول مجدداً',
      },
      502
    );
  }

  const safeResponseConfig = isSuper
    ? mergedStoreConfig
    : {
        ...stripSecretsFromWorkshopConfig(mergedStoreConfig),
        hasPersonalTelegramBot: Boolean(mergedStoreConfig.telegramBotToken || mergedStoreConfig.telegram_bot_token),
        telegramConnected: Boolean(
          (mergedStoreConfig.telegramChatId || mergedStoreConfig.telegram_chat_id) &&
            (mergedStoreConfig.telegramConnected === true ||
              mergedStoreConfig.telegramBotToken ||
              mergedStoreConfig.telegram_bot_token)
        ),
      };

  return jsonResponse({
    success: true,
    cloudSynced: true,
    workshopId: targetWid,
    storeConfig: safeResponseConfig,
    telegramCatchUpSent,
  });
}

async function resolveWorkshopCandidateIds(
  env: CloudflareEnv,
  caller: { id: string; email: string },
  requestedWid?: string
): Promise<{ ws: any | null; ids: string[] }> {
  const ws =
    (requestedWid ? await querySingleSupabaseRow(env, 'workshops', 'id', requestedWid, false) : null) ||
    (await querySingleSupabaseRow(env, 'workshops', 'owner_uid', caller.id, false)) ||
    (await querySingleSupabaseRow(env, 'workshops', 'id', caller.id, false)) ||
    (caller.email ? await querySingleSupabaseRow(env, 'workshops', 'email', caller.email, true) : null);

  const idSet = new Set<string>();
  if (ws?.id) idSet.add(String(ws.id).trim());
  if (ws?.owner_uid) idSet.add(String(ws.owner_uid).trim());
  if (ws?.store_slug) idSet.add(String(ws.store_slug).trim());
  if (caller.id) idSet.add(String(caller.id).trim());
  if (requestedWid && requestedWid.trim()) idSet.add(requestedWid.trim());
  return { ws, ids: Array.from(idSet).filter(Boolean) };
}

async function dispatchOrderRowToWorkshopTelegram(
  env: CloudflareEnv,
  row: any,
  ws: any
): Promise<{ ok: boolean; error?: string }> {
  const sc: Record<string, any> = await loadEdgeWorkshopStoreConfig(
    env,
    String(ws?.id || row?.workshop_id || ''),
    ws
  ).catch(() => ({} as Record<string, any>));
  let wsTgToken = String(
    sc.telegramBotToken || sc.telegram_bot_token || env.TELEGRAM_ADMIN_BOT_TOKEN || ''
  ).trim();
  const wsTgChatId = String(sc.telegramChatId || sc.telegram_chat_id || '').trim();
  if (!wsTgToken && wsTgChatId) {
    const adminFallback = await resolveAdminAlertTarget(env).catch(() => ({ tgToken: '' }));
    wsTgToken = String(adminFallback.tgToken || '').trim();
  }
  if (!wsTgToken || !wsTgChatId) {
    return { ok: false, error: 'لم يتم ربط بوت التيليجرام لهذه الورشة بعد' };
  }

  const rawNotes = String(row.notes || '');
  const metaMatch = rawNotes.match(/\[META:([^\]]+)\]/);
  const metaStr = metaMatch ? metaMatch[1] : '';
  const isHidden = metaStr.includes('hidden=1');
  const depReqMatch = metaStr.match(/depReq=(\d+)/);
  const depCodeMatch = metaStr.match(/depCode=(\d{4,8})/);
  const depVerified =
    metaStr.includes('depVerified=1') || metaStr.includes('confirmed=1') || Number(row.deposit_paid || 0) > 0;
  const requiredDeposit = depReqMatch ? Number(depReqMatch[1]) : 0;
  const depositCode = depCodeMatch ? depCodeMatch[1] : '';
  const totalAmount = Number(row.total_amount ?? 0);
  const remainingAfterDeposit = Math.max(0, totalAmount - requiredDeposit);
  const orderNumber = String(row.order_number || String(row.id || '').slice(-6));
  const customerName = isHidden ? 'عميل منظومة الشمساوية (محمي)' : String(row.customer_name || 'عميل');
  const customerPhone = isHidden ? '' : String(row.customer_phone || '');
  const cleanCustomerPhone = formatEgyptWhatsappPhone(customerPhone);
  const wsBrand = String(ws?.brand_name || 'متجر الشمساوية');
  const itemsArr: any[] = Array.isArray(row.items) ? row.items : [];
  const itemsDetailed = itemsArr
    .map((it: any, idx: number) => {
      const name = String(it?.productName || it?.product_name || it?.name || 'منتج يدوي').trim();
      const qty = Math.max(1, Number(it?.quantity || 1));
      const unitP = Number(it?.unitPrice || it?.price || 0);
      const lineTotal = unitP > 0 ? unitP * qty : 0;
      const optParts = [
        it?.selectedSize ? `المقاس: ${it.selectedSize}` : '',
        it?.selectedColor ? `اللون: ${it.selectedColor}` : '',
      ].filter(Boolean);
      return `${idx + 1}) ${name} × ${qty}${optParts.length ? ` (${optParts.join(' | ')})` : ''}${
        lineTotal > 0 ? ` — ${Math.round(lineTotal).toLocaleString('en-US')} ج.م` : ''
      }`;
    })
    .join('\n');

  const itemPhotos: { url: string; caption?: string }[] = [];
  for (const it of itemsArr) {
    const u = String(it?.imageUrl || it?.image_url || '').trim();
    if (/^https:\/\//i.test(u) && !u.includes('alshams_falcon_emblem')) {
      const pName = String(it?.productName || it?.product_name || it?.name || 'منتج يدوي').trim();
      const qty = Math.max(1, Number(it?.quantity || 1));
      if (!itemPhotos.some((p) => p.url === u)) {
        itemPhotos.push({ url: u, caption: `${pName} × ${qty}` });
      }
    }
    if (itemPhotos.length >= 6) break;
  }

  const alertText = [
    `🛍️ أوردر من متجرك (${wsBrand}) — منظومة الشمساوية ☀️`,
    `━━━━━━━━━━━━━━━━━━`,
    `🔢 رقم الطلب: #${orderNumber}`,
    `👤 العميل: ${customerName}`,
    customerPhone ? `📞 الهاتف: ${customerPhone}` : '',
    `📍 المحافظة: ${row.governorate || 'القاهرة'}${!isHidden && row.customer_address ? ` — ${row.customer_address}` : ''}`,
    `📦 الأصناف:\n${itemsDetailed || '—'}`,
    `💰 الإجمالي الكلي: ${Math.round(totalAmount).toLocaleString('en-US')} ج.م`,
    requiredDeposit > 0 && !depVerified
      ? `⏳ الحالة: بانتظار تحويل العربون (${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م)\n🔑 كود تأكيد سداد العربون (أرسله للعميل بعد استلام التحويل): ${depositCode}\n💵 المتبقي عند الاستلام: ${Math.round(remainingAfterDeposit).toLocaleString('en-US')} ج.م`
      : depVerified
      ? `✅ تم تأكيد العربون والطلب جاهز للتجهيز`
      : `💵 الدفع: ${row.payment_method || 'عند الاستلام'}`,
  ]
    .filter(Boolean)
    .join('\n');

  const artisanToCustomerWaMessage = depositCode && !depVerified
    ? [
        `أهلاً بحضرتك أ/ ${customerName} 🌸`,
        `تم استلام العربون (${Math.round(requiredDeposit).toLocaleString('en-US')} ج.م) لطلبك رقم #${orderNumber} من ${wsBrand} بنجاح ✅`,
        ``,
        `🔑 كود تأكيد سداد العربون الخاص بك هو: *${depositCode}*`,
        ``,
        `برجاء إدخال هذا الكود في صفحة المتجر لتأكيد الطلب نهائياً وبدء التجهيز فوراً.`,
        `💵 المتبقي عند الاستلام: ${Math.round(remainingAfterDeposit).toLocaleString('en-US')} ج.م`,
        `شكراً لثقتك بنا ☀️`,
      ].join('\n')
    : `أهلاً بحضرتك أ/ ${customerName} 🌸\nتم استلام طلبك رقم #${orderNumber} من ${wsBrand} بقيمة ${Math.round(totalAmount).toLocaleString('en-US')} ج.م وجارٍ التجهيز الآن ☀️`;

  const customerReplyWaUrl =
    !isHidden && cleanCustomerPhone
      ? `https://wa.me/${cleanCustomerPhone}?text=${encodeURIComponent(artisanToCustomerWaMessage)}`
      : '';

  const tgBtnLabel =
    depositCode && !depVerified
      ? '📲 إرسال كود تأكيد العربون للعميل على واتساب'
      : '✅ تأكيد الطلب ومراسلة العميل على واتساب';

  const tgRes = await sendTelegramOrderAlert(
    wsTgToken,
    wsTgChatId,
    alertText,
    customerReplyWaUrl,
    tgBtnLabel,
    itemPhotos
  ).catch(() => ({ ok: false, error: 'تعذر الاتصال بخادم التيليجرام' }));

  if (row.id) {
    const errReason = tgRes.ok ? '' : String((tgRes as any).error || 'تعذر إرسال إشعار الطلب للتيليجرام');
    let nextNotes = rawNotes;
    if (tgRes.ok) {
      nextNotes = rawNotes.includes('[META:')
        ? rawNotes
            .replace(/;tgErr=[^;\]]+/g, '')
            .replace(/\[META:([^\]]+)\]/, metaStr.includes('tgSent=1') ? '[META:$1]' : '[META:$1;tgSent=1]')
        : `${rawNotes} [META:tgSent=1]`.trim();
    } else {
      const encErr = encodeURIComponent(errReason.slice(0, 140));
      nextNotes = rawNotes.includes('[META:')
        ? rawNotes.replace(/;tgErr=[^;\]]+/g, '').replace(/\[META:([^\]]+)\]/, `[META:$1;tgErr=${encErr}]`)
        : `${rawNotes} [META:tgErr=${encErr}]`.trim();
    }
    await supabaseRestFetch(
      env,
      `marketplace_orders?id=eq.${encodeURIComponent(String(row.id))}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          notes: nextNotes,
          telegram_notified: Boolean(tgRes.ok),
          telegram_error: tgRes.ok ? null : errReason.slice(0, 260),
        }),
      }
    ).catch(async () => {
      await supabaseRestFetch(
        env,
        `marketplace_orders?id=eq.${encodeURIComponent(String(row.id))}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ notes: nextNotes }),
        }
      ).catch(() => {});
    });
  }

  return { ok: Boolean(tgRes.ok), error: (tgRes as any).error };
}

async function dispatchUnsentOrdersForWorkshopToTelegram(
  env: CloudflareEnv,
  ws: any,
  callerUid?: string,
  maxToSend = 8
): Promise<{ sentCount: number; failedCount: number; totalChecked: number }> {
  const idSet = new Set<string>();
  if (ws?.id) idSet.add(String(ws.id).trim());
  if (ws?.owner_uid) idSet.add(String(ws.owner_uid).trim());
  if (ws?.store_slug) idSet.add(String(ws.store_slug).trim());
  if (callerUid) idSet.add(String(callerUid).trim());
  const ids = Array.from(idSet).filter(Boolean);
  if (ids.length === 0) return { sentCount: 0, failedCount: 0, totalChecked: 0 };

  const inFilter = ids.map((id) => `"${id.replace(/"/g, '')}"`).join(',');
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const res = await supabaseRestFetch(
    env,
    `marketplace_orders?select=*&workshop_id=in.(${encodeURIComponent(inFilter)})&created_at=gte.${encodeURIComponent(sevenDaysAgo)}&order=created_at.desc&limit=25`
  );
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  const unsent = (Array.isArray(rows) ? rows : [])
    .filter((r: any) => !String(r?.notes || '').includes('tgSent=1'))
    .slice(0, maxToSend);

  let sentCount = 0;
  let failedCount = 0;
  for (const r of unsent) {
    const out = await dispatchOrderRowToWorkshopTelegram(env, r, ws);
    if (out.ok) sentCount += 1;
    else failedCount += 1;
  }
  return { sentCount, failedCount, totalChecked: unsent.length };
}

async function handleEdgeResendWorkshopOrdersTelegram(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  }
  const body: any = await request.json().catch(() => ({}));
  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const requestedWid = typeof body?.workshopId === 'string' ? body.workshopId.trim() : '';
  const { ws, ids } = await resolveWorkshopCandidateIds(env, caller, isSuper ? requestedWid : undefined);
  if (!ws) {
    return jsonResponse({ error: 'تعذر العثور على بيانات الورشة' }, 404);
  }

  const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
  if (orderId) {
    const row = await querySingleSupabaseRow(env, 'marketplace_orders', 'id', orderId, false);
    if (!row) {
      return jsonResponse({ error: 'الطلب غير موجود' }, 404);
    }
    if (!isSuper && !ids.includes(String(row.workshop_id || '').trim())) {
      return jsonResponse({ error: 'صلاحيات غير كافية لهذا الطلب' }, 403);
    }
    const result = await dispatchOrderRowToWorkshopTelegram(env, row, ws);
    return jsonResponse({
      success: result.ok,
      sentCount: result.ok ? 1 : 0,
      error: result.ok ? undefined : result.error || 'تعذر إرسال الطلب إلى التيليجرام',
    }, result.ok ? 200 : 400);
  }

  const catchUp = await dispatchUnsentOrdersForWorkshopToTelegram(env, ws, caller.id, 10);
  return jsonResponse({
    success: true,
    ...catchUp,
  });
}

async function handleEdgeGetWorkshopOrders(
  request: Request,
  url: URL,
  env: CloudflareEnv,
  ctx?: EdgeExecutionContext
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    return jsonResponse({ error: 'يجب تسجيل الدخول لعرض طلبات المتجر' }, 401);
  }
  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const requestedWid = String(url.searchParams.get('workshopId') || '').trim();
  const { ws, ids } = await resolveWorkshopCandidateIds(env, caller, isSuper ? requestedWid : undefined);

  if (!isSuper && requestedWid && ids.length > 0 && !ids.includes(requestedWid)) {
    return jsonResponse({ error: 'صلاحيات غير كافية لعرض طلبات هذه الورشة' }, 403);
  }

  const inFilter = ids.map((id) => `"${id.replace(/"/g, '')}"`).join(',');
  const query =
    isSuper && !requestedWid
      ? 'marketplace_orders?select=*&order=created_at.desc&limit=200'
      : ids.length > 1
      ? `marketplace_orders?select=*&workshop_id=in.(${encodeURIComponent(inFilter)})&order=created_at.desc&limit=200`
      : `marketplace_orders?select=*&workshop_id=eq.${encodeURIComponent(ids[0] || requestedWid)}&order=created_at.desc&limit=200`;

  const res = await supabaseRestFetch(env, query);
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  const mapped = (Array.isArray(rows) ? rows : []).map((row: any) => {
    const rawNotes = String(row.notes || '');
    const metaMatch = rawNotes.match(/\[META:([^\]]+)\]/);
    const metaStr = metaMatch ? metaMatch[1] : '';
    const isHidden = metaMatch ? metaStr.includes('hidden=1') : false;
    const depVerified = metaStr.includes('depVerified=1') || metaStr.includes('confirmed=1') || Number(row.deposit_paid || 0) > 0;
    const depReqMatch = metaStr.match(/depReq=(\d+)/);
    const depCodeMatch = metaStr.match(/depCode=(\d{4,8})/);
    const mpStatusMatch = metaStr.match(/mpStatus=([^;\]]+)/);
    const sourceMatch = metaStr.match(/source=(direct_store|marketplace|manual)/);
    const cleanNotes = rawNotes.replace(/\[META:[^\]]+\]/g, '').trim();
    const totalAmt = Number(row.total_amount ?? 0);
    const paidAmt = depVerified ? Number(row.deposit_paid ?? 0) : 0;
    const reqDep = depReqMatch ? Number(depReqMatch[1]) : 0;
    const remAmt = depVerified
      ? Number(row.remaining_amount ?? Math.max(0, totalAmt - paidAmt))
      : totalAmt;

    const maskPii = isHidden && !isSuper;
    return {
      id: row.id,
      invoiceNumber: row.order_number || String(row.id).slice(-6),
      orderNumber: row.order_number || String(row.id).slice(-6),
      workshopId: row.workshop_id,
      tenantId: row.workshop_id,
      customerName: maskPii ? 'عميل منظومة الشمساوية (محمي)' : (row.customer_name || 'عميل'),
      customerPhone: maskPii ? '' : (row.customer_phone || ''),
      detailedAddress: maskPii ? 'توصيل عبر شحن المنظومة المركزي' : (row.customer_address || ''),
      governorate: row.governorate || 'القاهرة',
      items: Array.isArray(row.items) ? row.items : [],
      subtotal: Number(row.subtotal ?? totalAmt),
      shipping: Number(row.shipping_fee ?? 0),
      shippingCost: Number(row.shipping_fee ?? 0),
      finalTotal: totalAmt,
      totalAmount: totalAmt,
      paidAmount: paidAmt,
      advancePaymentAmount: reqDep > 0 ? reqDep : paidAmt,
      requiredDepositAmount: reqDep,
      depositVerificationCode: depCodeMatch ? depCodeMatch[1] : undefined,
      advancePaymentConfirmed: depVerified,
      remainingAmount: remAmt,
      paymentMethod: row.payment_method || 'instapay',
      status: row.status || 'pending',
      marketplaceStatus: mpStatusMatch ? mpStatusMatch[1] : (depVerified ? 'in_production' : 'pending_approval'),
      isClientDataHiddenFromArtisan: isHidden,
      orderSource: sourceMatch ? sourceMatch[1] : 'direct_store',
      telegramSent: metaStr.includes('tgSent=1') || row.telegram_notified === true,
      telegram_notified:
        typeof row.telegram_notified === 'boolean'
          ? row.telegram_notified
          : metaStr.includes('tgSent=1')
          ? true
          : metaStr.includes('tgErr=')
          ? false
          : undefined,
      telegramNotified:
        typeof row.telegram_notified === 'boolean'
          ? row.telegram_notified
          : metaStr.includes('tgSent=1')
          ? true
          : metaStr.includes('tgErr=')
          ? false
          : undefined,
      telegram_error:
        row.telegram_error ||
        (metaStr.match(/tgErr=([^;\]]+)/)?.[1] ? decodeURIComponent(metaStr.match(/tgErr=([^;\]]+)/)![1]) : null),
      telegramError:
        row.telegram_error ||
        (metaStr.match(/tgErr=([^;\]]+)/)?.[1] ? decodeURIComponent(metaStr.match(/tgErr=([^;\]]+)/)![1]) : null),
      notes: cleanNotes || undefined,
      createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
      updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now(),
    };
  });

  // Non-blocking background catch-up via ctx.waitUntil so order polling responds in <80ms!
  if (ws && Array.isArray(rows) && rows.some((r: any) => !String(r?.notes || '').includes('tgSent=1'))) {
    const catchUpJob = (async () => {
      const sc: Record<string, any> = await loadEdgeWorkshopStoreConfig(env, String(ws.id || ''), ws).catch(
        () => ({} as Record<string, any>)
      );
      const hasTg = Boolean(
        (sc.telegramChatId || sc.telegram_chat_id) && sc.telegramEnabled !== false
      );
      if (hasTg) {
        await dispatchUnsentOrdersForWorkshopToTelegram(env, { ...ws, store_config: sc }, caller.id, 3);
      }
    })().catch(() => {});
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(catchUpJob);
    }
  }

  return jsonResponse({ success: true, orders: mapped });
}

async function handleEdgeUpdateWorkshopOrder(
  request: Request,
  env: CloudflareEnv,
  orderId: string
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    return jsonResponse({ error: 'يجب تسجيل الدخول لتحديث حالة الطلب' }, 401);
  }
  const isSuper = SUPER_ADMIN_EMAILS.has(caller.email);
  const callerWid = await resolveCallerWorkshopId(env, caller);
  const existing = await querySingleSupabaseRow(env, 'marketplace_orders', 'id', orderId, false);
  if (!existing) {
    return jsonResponse({ error: 'الطلب غير موجود' }, 404);
  }
  if (!isSuper && String(existing.workshop_id || '') !== callerWid && String(existing.workshop_id || '') !== caller.id) {
    return jsonResponse({ error: 'صلاحيات غير كافية لتحديث هذا الطلب' }, 403);
  }

  const body: any = await request.json().catch(() => null);
  const patchPayload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (typeof body?.status === 'string' && body.status.trim()) {
    patchPayload.status = body.status.trim().slice(0, 60);
  }
  const totalAmount = Math.max(0, Number(existing.total_amount ?? 0));
  const wasDepositUnpaid = Number(existing.deposit_paid || 0) <= 0 && !String(existing.notes || '').includes('depVerified=1');
  const markDepositConfirmed =
    body?.advancePaymentConfirmed === true ||
    body?.depositVerified === true ||
    (typeof body?.deposit_paid === 'number' && body.deposit_paid > 0) ||
    (patchPayload.status === 'confirmed' && existing.status === 'pending_deposit');

  let nextDepositPaid = Number(existing.deposit_paid || 0);
  let nextRemaining = Number(existing.remaining_amount ?? totalAmount);
  if (markDepositConfirmed && wasDepositUnpaid) {
    const rawNotes = String(existing.notes || '');
    const depReqMatch = rawNotes.match(/depReq=(\d+)/);
    const fallbackDep = depReqMatch ? Number(depReqMatch[1]) : Math.round(totalAmount * 0.33);
    nextDepositPaid =
      typeof body?.deposit_paid === 'number' && body.deposit_paid > 0
        ? Math.min(totalAmount, Math.round(body.deposit_paid))
        : Math.min(totalAmount, Math.max(0, fallbackDep));
    nextRemaining = Math.max(0, totalAmount - nextDepositPaid);
    patchPayload.deposit_paid = nextDepositPaid;
    patchPayload.remaining_amount = nextRemaining;
    if (!patchPayload.status || patchPayload.status === 'pending_deposit') {
      patchPayload.status = 'confirmed';
    }
    const metaMatch = rawNotes.match(/\[META:([^\]]+)\]/);
    if (metaMatch) {
      let updatedMeta = metaMatch[1]
        .replace(/confirmed=[01]/g, 'confirmed=1')
        .replace(/depVerified=[01]/g, 'depVerified=1');
      if (!updatedMeta.includes('confirmed=')) updatedMeta += ';confirmed=1';
      if (!updatedMeta.includes('depVerified=')) updatedMeta += ';depVerified=1';
      patchPayload.notes = rawNotes.replace(/\[META:[^\]]+\]/, `[META:${updatedMeta}]`);
    }
  }

  const upRes = await supabaseRestFetch(
    env,
    `marketplace_orders?id=eq.${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(patchPayload),
    }
  );

  if (upRes && upRes.ok && markDepositConfirmed && wasDepositUnpaid) {
    await notifyDepositConfirmedEverywhere(
      env,
      existing,
      nextDepositPaid,
      nextRemaining,
      isSuper ? 'تأكيد استلام العربون من الإدارة' : 'تأكيد استلام العربون من صاحب المتجر'
    ).catch(() => {});
  }

  return jsonResponse({ success: Boolean(upRes && upRes.ok), cloudSynced: Boolean(upRes && upRes.ok) });
}

async function handleEdgeAdminMarketplaceProducts(
  request: Request,
  url: URL,
  env: CloudflareEnv
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const statusFilter = (url.searchParams.get('status') || '').trim();
  const allowedStatuses = new Set(['pending_approval', 'approved', 'rejected']);
  const filterQuery = allowedStatuses.has(statusFilter)
    ? `&status=eq.${encodeURIComponent(statusFilter)}`
    : '';
  const slimCols =
    'id,workshop_id,brand_name,artist_name,product_name,category,store_price,retail_price,wholesale_price,current_stock,status,admin_rating,rejection_reason,store_slug,image_url,created_at,updated_at';
  let res = await supabaseRestFetch(
    env,
    `marketplace_products?select=${slimCols}${filterQuery}&order=created_at.desc&limit=250`
  );
  if (!res || !res.ok) {
    res = await supabaseRestFetch(
      env,
      `marketplace_products?select=id,workshop_id,brand_name,artist_name,product_name,category,store_price,status,rejection_reason,store_slug,created_at,updated_at${filterQuery}&order=created_at.desc&limit=250`
    );
  }
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  const mapped = Array.isArray(rows)
    ? rows.map((p: any) => ({
        ...p,
        image_url:
          typeof p.image_url === 'string' && p.image_url && !p.image_url.startsWith('data:')
            ? p.image_url
            : `/api/media/marketplace-product/${encodeURIComponent(String(p.id || ''))}`,
      }))
    : [];
  return jsonResponse({ success: true, products: mapped });
}

// ============================================================================
// Native Fast Core Boot, Status, Announcements & Super Admin Edge Handlers
// ============================================================================

async function handleEdgeSupplierMe(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) {
    return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);
  }
  if (SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ supplier: null });
  }
  const byOwner = await supabaseRestFetch(
    env,
    `platform_suppliers?select=*&owner_uid=eq.${encodeURIComponent(caller.id)}&limit=1`
  );
  if (byOwner && byOwner.ok) {
    const rows: any = await byOwner.json().catch(() => []);
    if (Array.isArray(rows) && rows[0]) {
      return jsonResponse({ supplier: rows[0] });
    }
  }
  if (caller.email) {
    const byEmail = await supabaseRestFetch(
      env,
      `platform_suppliers?select=*&email=ilike.${encodeURIComponent(caller.email)}&limit=1`
    );
    if (byEmail && byEmail.ok) {
      const rows: any = await byEmail.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]) {
        return jsonResponse({ supplier: rows[0] });
      }
    }
  }
  return jsonResponse({ supplier: null });
}

async function resolveEdgeActiveSupplier(
  request: Request,
  env: CloudflareEnv
): Promise<{ caller: { id: string; email: string } | null; supplier: any | null }> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller) return { caller: null, supplier: null };
  const byOwner = await querySingleSupabaseRow(env, 'platform_suppliers', 'owner_uid', caller.id, false);
  if (byOwner?.id) return { caller, supplier: byOwner };
  if (caller.email) {
    const byEmail = await querySingleSupabaseRow(env, 'platform_suppliers', 'email', caller.email, true);
    if (byEmail?.id) return { caller, supplier: byEmail };
  }
  return { caller, supplier: null };
}

async function handleEdgeUpdateSupplierStoreConfig(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const { caller, supplier } = await resolveEdgeActiveSupplier(request, env);
  if (!caller) return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  if (!supplier) return jsonResponse({ error: 'حساب المورد غير موجود' }, 404);

  const body: any = await request.json().catch(() => ({}));
  const nowIso = new Date().toISOString();
  const nextSlug = body.storeSlug
    ? String(body.storeSlug).trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06FF-]+/g, '-')
    : supplier.store_slug;
  const existingSupSec =
    (await readSecretSetting(env, `secret_supplier_alerts:${supplier.id}`).catch(() => null)) || {};
  const incomingStoreCfg = body.storeConfig && typeof body.storeConfig === 'object' ? { ...body.storeConfig } : {};
  const nextSupTgToken = String(
    incomingStoreCfg.telegramBotToken ||
      incomingStoreCfg.telegram_bot_token ||
      existingSupSec.telegramBotToken ||
      supplier.store_config?.telegramBotToken ||
      ''
  ).trim();
  const nextSupWaKey = String(
    incomingStoreCfg.whatsappAlertApiKey ||
      existingSupSec.whatsappAlertApiKey ||
      supplier.store_config?.whatsappAlertApiKey ||
      ''
  ).trim();
  const nextSupTgChatId = String(
    incomingStoreCfg.telegramChatId ||
      incomingStoreCfg.telegram_chat_id ||
      existingSupSec.telegramChatId ||
      supplier.store_config?.telegramChatId ||
      ''
  ).trim();
  if (nextSupTgToken || nextSupWaKey || nextSupTgChatId) {
    await writeSecretSetting(env, `secret_supplier_alerts:${supplier.id}`, {
      telegramBotToken: nextSupTgToken,
      telegramChatId: nextSupTgChatId,
      whatsappAlertApiKey: nextSupWaKey,
      updatedAt: nowIso,
    }).catch(() => {});
  }
  const mergedStoreConfig = stripSecretsFromWorkshopConfig({
    ...(supplier.store_config && typeof supplier.store_config === 'object' ? supplier.store_config : {}),
    ...incomingStoreCfg,
    telegramConnected: Boolean(nextSupTgChatId && (nextSupTgToken || incomingStoreCfg.telegramConnected === true)),
    updatedAt: nowIso,
  });
  const patchBody: Record<string, any> = {
    brand_name: body.brandName ? String(body.brandName).trim() : supplier.brand_name,
    phone: body.phone !== undefined ? String(body.phone).trim() : supplier.phone,
    governorate: body.governorate !== undefined ? String(body.governorate).trim() : supplier.governorate,
    store_slug: nextSlug,
    store_config: mergedStoreConfig,
    updated_at: nowIso,
  };

  const upRes = await supabaseRestFetch(
    env,
    `platform_suppliers?id=eq.${encodeURIComponent(String(supplier.id))}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(patchBody),
    }
  );
  const updatedRows: any = upRes && upRes.ok ? await upRes.json().catch(() => []) : [];
  const updated = Array.isArray(updatedRows) && updatedRows[0] ? updatedRows[0] : { ...supplier, ...patchBody };

  return jsonResponse({ success: Boolean(upRes && upRes.ok), supplier: updated });
}

async function handleEdgeUpdateSupplierProfile(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const { caller, supplier } = await resolveEdgeActiveSupplier(request, env);
  if (!caller) return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  if (!supplier) return jsonResponse({ error: 'حساب المورد غير موجود' }, 404);

  const body: any = await request.json().catch(() => ({}));
  const nowIso = new Date().toISOString();
  const nextSlug = body.storeSlug
    ? String(body.storeSlug).trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06FF-]+/g, '-')
    : supplier.store_slug;
  const nextLogoUrl =
    body.logoUrl !== undefined
      ? String(body.logoUrl || '').trim() || '/alshams_falcon_emblem.png'
      : supplier.logo_url;

  const patchBody: Record<string, any> = {
    brand_name: body.brandName !== undefined ? String(body.brandName).trim() : supplier.brand_name,
    owner_name: body.ownerName !== undefined ? String(body.ownerName).trim() : supplier.owner_name,
    gender: body.gender === 'female' ? 'female' : body.gender === 'male' ? 'male' : supplier.gender,
    phone: body.phone !== undefined ? String(body.phone).trim() : supplier.phone,
    country: body.country !== undefined ? String(body.country).trim() : supplier.country,
    governorate: body.governorate !== undefined ? String(body.governorate).trim() : supplier.governorate,
    currency: body.currency !== undefined ? String(body.currency).trim() : supplier.currency,
    currency_symbol: body.currencySymbol !== undefined ? String(body.currencySymbol).trim() : supplier.currency_symbol,
    store_slug: nextSlug,
    logo_url: nextLogoUrl,
    business_types: Array.isArray(body.businessTypes) && body.businessTypes.length > 0 ? body.businessTypes : supplier.business_types,
    pricing_modes: Array.isArray(body.pricingModes) && body.pricingModes.length > 0 ? body.pricingModes : supplier.pricing_modes,
    supply_sections: Array.isArray(body.supplySections) ? body.supplySections : supplier.supply_sections,
    supplied_materials: Array.isArray(body.suppliedMaterials) ? body.suppliedMaterials : supplier.supplied_materials,
    store_config: stripSecretsFromWorkshopConfig({
      ...(supplier.store_config || {}),
      ...(body.socials && typeof body.socials === 'object'
        ? {
            instagramUrl: body.socials.instagram || '',
            facebookUrl: body.socials.facebook || '',
            whatsappNumber:
              body.phone !== undefined
                ? String(body.phone).trim()
                : supplier.store_config?.whatsappNumber || supplier.phone || '',
          }
        : {}),
    }),
    updated_at: nowIso,
  };

  const upRes = await supabaseRestFetch(
    env,
    `platform_suppliers?id=eq.${encodeURIComponent(String(supplier.id))}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(patchBody),
    }
  );
  const updatedRows: any = upRes && upRes.ok ? await upRes.json().catch(() => []) : [];
  const updated = Array.isArray(updatedRows) && updatedRows[0] ? updatedRows[0] : { ...supplier, ...patchBody };

  return jsonResponse({ success: Boolean(upRes && upRes.ok), supplier: updated });
}

async function handleEdgeGetSupplierCatalog(request: Request, env: CloudflareEnv): Promise<Response> {
  const { caller, supplier } = await resolveEdgeActiveSupplier(request, env);
  if (!caller) return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  if (!supplier) return jsonResponse({ success: true, items: [] });

  const res = await supabaseRestFetch(
    env,
    `supplier_catalog_items?select=*&supplier_id=eq.${encodeURIComponent(String(supplier.id))}&order=updated_at.desc,created_at.desc&limit=500`
  );
  const items: any = res && res.ok ? await res.json().catch(() => []) : [];
  return jsonResponse({ success: true, items: Array.isArray(items) ? items : [] });
}

async function handleEdgeCreateSupplierCatalogItem(request: Request, env: CloudflareEnv): Promise<Response> {
  const { caller, supplier } = await resolveEdgeActiveSupplier(request, env);
  if (!caller) return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  if (!supplier) return jsonResponse({ error: 'حساب المورد غير موجود' }, 404);

  const b: any = await request.json().catch(() => ({}));
  const nowIso = new Date().toISOString();
  const normalizedTiers = Array.isArray(b.tierPricing ?? b.tier_pricing)
    ? (b.tierPricing ?? b.tier_pricing)
        .map((t: any) => ({
          minQty: Math.max(1, Number(t?.minQty ?? t?.min_qty ?? 0)),
          unitPrice: Math.max(0, Number(t?.unitPrice ?? t?.unit_price ?? 0)),
        }))
        .filter((t: any) => t.minQty > 0 && t.unitPrice > 0)
        .sort((a: any, c: any) => a.minQty - c.minQty)
    : [];

  const wantInMarket =
    b.inMarket !== undefined ? Boolean(b.inMarket) : b.in_market !== undefined ? Boolean(b.in_market) : false;

  const row: Record<string, any> = {
    id: crypto.randomUUID(),
    supplier_id: supplier.id,
    section_id: b.sectionId || b.section_id || 'ropes_textiles',
    craft_id: b.craftId || b.craft_id || '',
    name: String(b.name || '').trim() || 'خامة بدون اسم',
    unit: String(b.unit || 'بكرة').trim(),
    description: String(b.description || ''),
    images: Array.isArray(b.images) ? b.images.slice(0, 8) : [],
    variants: Array.isArray(b.variants) ? b.variants : [],
    tier_pricing: normalizedTiers,
    stock_qty: Math.max(0, Number(b.stockQty ?? b.stock_qty ?? 0)),
    retail_price: Math.max(0, Number(b.retailPrice ?? b.retail_price ?? 0)),
    wholesale_price: Math.max(0, Number(b.wholesalePrice ?? b.wholesale_price ?? 0)),
    min_wholesale_qty: Math.max(1, Number(b.minWholesaleQty ?? b.min_wholesale_qty ?? 1)),
    discount_type: b.discountType || b.discount_type || 'none',
    discount_value: Math.max(0, Number(b.discountValue ?? b.discount_value ?? 0)),
    in_store: b.inStore !== undefined ? Boolean(b.inStore) : true,
    in_market: wantInMarket,
    is_approved: false,
    market_status: wantInMarket ? 'pending_approval' : 'none',
    source_currency: b.sourceCurrency || supplier.currency || 'EGP',
    unified_code: String(b.unifiedCode ?? b.unified_code ?? '').trim(),
    spec_code: String(b.specCode ?? b.spec_code ?? '').trim(),
    brand_code: String(b.brandCode ?? b.brand_code ?? 'B000').trim() || 'B000',
    sku_code: String(b.skuCode ?? b.sku_code ?? '').trim(),
    unit_chain: String(b.unitChain ?? b.unit_chain ?? '').trim(),
    bridge_values: {
      ...(b.bridgeValues ?? b.bridge_values ?? {}),
      ...(typeof (b.videoUrl ?? b.video_url) === 'string'
        ? { __videoUrl: String(b.videoUrl ?? b.video_url).trim() }
        : {}),
    },
    created_at: nowIso,
    updated_at: nowIso,
  };

  let insRes = await supabaseRestFetch(env, 'supplier_catalog_items', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify(row),
  });
  if (!insRes || !insRes.ok) {
    const {
      market_status: _ms,
      unified_code: _uc,
      spec_code: _sc,
      brand_code: _bc,
      sku_code: _sku,
      unit_chain: _uch,
      bridge_values: _bv,
      ...legacyRow
    } = row;
    insRes = await supabaseRestFetch(env, 'supplier_catalog_items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(legacyRow),
    });
  }
  if (!insRes || !insRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر حفظ الخامة في السحابة' }, 502);
  }
  return jsonResponse({ success: true, item: row });
}

async function handleEdgeUpdateSupplierCatalogItem(
  request: Request,
  env: CloudflareEnv,
  itemId: string
): Promise<Response> {
  const { caller, supplier } = await resolveEdgeActiveSupplier(request, env);
  if (!caller) return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  if (!supplier) return jsonResponse({ error: 'حساب المورد غير موجود' }, 404);

  const prev = await querySingleSupabaseRow(env, 'supplier_catalog_items', 'id', itemId, false);
  if (prev && String(prev.supplier_id || '') !== String(supplier.id)) {
    return jsonResponse({ error: 'غير مصرح بتعديل خامة لمورد آخر' }, 403);
  }

  const b: any = await request.json().catch(() => ({}));
  const nowIso = new Date().toISOString();
  const normalizedTiers = Array.isArray(b.tierPricing ?? b.tier_pricing)
    ? (b.tierPricing ?? b.tier_pricing)
        .map((t: any) => ({
          minQty: Math.max(1, Number(t?.minQty ?? t?.min_qty ?? 0)),
          unitPrice: Math.max(0, Number(t?.unitPrice ?? t?.unit_price ?? 0)),
        }))
        .filter((t: any) => t.minQty > 0 && t.unitPrice > 0)
        .sort((a: any, c: any) => a.minQty - c.minQty)
    : Array.isArray(prev?.tier_pricing)
    ? prev.tier_pricing
    : [];

  const nextInMarket =
    b.inMarket !== undefined
      ? Boolean(b.inMarket)
      : b.in_market !== undefined
      ? Boolean(b.in_market)
      : Boolean(prev?.in_market);

  // Keep already-approved supplier items LIVE instantaneously on price/stock/details updates!
  const prevApproved = Boolean(prev?.is_approved || prev?.market_status === 'approved');
  let nextIsApproved = prevApproved;
  let nextMarketStatus: 'none' | 'pending_approval' | 'approved' | 'rejected' =
    prev?.market_status || (prev?.in_market ? (prevApproved ? 'approved' : 'pending_approval') : 'none');

  if (!nextInMarket) {
    nextIsApproved = false;
    nextMarketStatus = 'none';
  } else if (prevApproved) {
    nextIsApproved = true;
    nextMarketStatus = 'approved';
  } else if (!prev?.in_market || prev?.market_status === 'rejected') {
    nextIsApproved = false;
    nextMarketStatus = 'pending_approval';
  }

  const updated: Record<string, any> = {
    ...(prev || {}),
    id: itemId,
    supplier_id: supplier.id,
    section_id: b.sectionId || b.section_id || prev?.section_id || 'ropes_textiles',
    craft_id: b.craftId ?? prev?.craft_id ?? '',
    name: String(b.name ?? prev?.name ?? '').trim(),
    unit: String(b.unit ?? prev?.unit ?? 'بكرة').trim(),
    description: String(b.description ?? prev?.description ?? ''),
    images: Array.isArray(b.images) ? b.images.slice(0, 8) : Array.isArray(prev?.images) ? prev.images.slice(0, 8) : [],
    variants: Array.isArray(b.variants) ? b.variants : prev?.variants || [],
    tier_pricing: normalizedTiers,
    stock_qty: Math.max(0, Number(b.stockQty ?? b.stock_qty ?? prev?.stock_qty ?? 0)),
    retail_price: Math.max(0, Number(b.retailPrice ?? b.retail_price ?? prev?.retail_price ?? 0)),
    wholesale_price: Math.max(0, Number(b.wholesalePrice ?? b.wholesale_price ?? prev?.wholesale_price ?? 0)),
    min_wholesale_qty: Math.max(1, Number(b.minWholesaleQty ?? b.min_wholesale_qty ?? prev?.min_wholesale_qty ?? 1)),
    discount_type: b.discountType || prev?.discount_type || 'none',
    discount_value: Math.max(0, Number(b.discountValue ?? prev?.discount_value ?? 0)),
    in_store: b.inStore !== undefined ? Boolean(b.inStore) : prev?.in_store !== false,
    in_market: nextInMarket,
    is_approved: nextIsApproved,
    market_status: nextMarketStatus,
    unified_code: b.unifiedCode !== undefined ? String(b.unifiedCode || '') : prev?.unified_code || '',
    spec_code: b.specCode !== undefined ? String(b.specCode || '') : prev?.spec_code || '',
    brand_code: b.brandCode !== undefined ? String(b.brandCode || 'B000') : prev?.brand_code || 'B000',
    sku_code: b.skuCode !== undefined ? String(b.skuCode || '') : prev?.sku_code || '',
    unit_chain: b.unitChain !== undefined ? String(b.unitChain || '') : prev?.unit_chain || '',
    bridge_values: {
      ...(prev?.bridge_values ?? {}),
      ...(b.bridgeValues ?? b.bridge_values ?? {}),
      ...(b.videoUrl !== undefined || b.video_url !== undefined
        ? { __videoUrl: String(b.videoUrl ?? b.video_url ?? '').trim() }
        : {}),
    },
    updated_at: nowIso,
  };

  let upRes = await supabaseRestFetch(env, 'supplier_catalog_items?on_conflict=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(updated),
  });
  if (!upRes || !upRes.ok) {
    const {
      market_status: _ms,
      unified_code: _uc,
      spec_code: _sc,
      brand_code: _bc,
      sku_code: _sku,
      unit_chain: _uch,
      bridge_values: _bv,
      ...legacyUpdated
    } = updated;
    upRes = await supabaseRestFetch(env, 'supplier_catalog_items?on_conflict=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(legacyUpdated),
    });
  }
  if (!upRes || !upRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر تحديث الخامة في السحابة' }, 502);
  }
  return jsonResponse({ success: true, item: updated });
}

async function handleEdgeDeleteSupplierCatalogItem(
  request: Request,
  env: CloudflareEnv,
  itemId: string
): Promise<Response> {
  const { caller, supplier } = await resolveEdgeActiveSupplier(request, env);
  if (!caller) return jsonResponse({ error: 'يجب تسجيل الدخول أولاً' }, 401);
  if (!supplier) return jsonResponse({ error: 'حساب المورد غير موجود' }, 404);

  await supabaseRestFetch(
    env,
    `supplier_catalog_items?id=eq.${encodeURIComponent(itemId)}&supplier_id=eq.${encodeURIComponent(String(supplier.id))}`,
    { method: 'DELETE' }
  );
  return jsonResponse({ success: true });
}

async function handleEdgeGetPublicSupplierStore(
  env: CloudflareEnv,
  rawSlug: string
): Promise<Response> {
  const slug = rawSlug.trim();
  const sup =
    (await querySingleSupabaseRow(env, 'platform_suppliers', 'store_slug', slug, true)) ||
    (await querySingleSupabaseRow(env, 'platform_suppliers', 'id', slug, false));
  if (!sup) {
    return jsonResponse({ error: 'متجر المورد غير موجود' }, 404);
  }
  const st = String(sup.status || (sup.is_frozen ? 'suspended' : 'active')).toLowerCase();
  const suspended = Boolean(sup.is_frozen) || st === 'banned' || st === 'suspended';
  const hiddenStorefront = Boolean(sup.hide_storefront);
  const {
    owner_unlock_pin: _p1,
    email: _e,
    owner_uid: _u,
    ...rawSafeSupplier
  } = sup;
  const safeSupplier = {
    ...rawSafeSupplier,
    store_config:
      rawSafeSupplier.store_config && typeof rawSafeSupplier.store_config === 'object'
        ? stripSecretsFromWorkshopConfig(rawSafeSupplier.store_config)
        : rawSafeSupplier.store_config,
  };

  if (suspended || hiddenStorefront) {
    return jsonResponse({
      success: true,
      suspended: true,
      hiddenStorefront,
      suspensionReason: hiddenStorefront
        ? 'هذا المتجر مخفي مؤقتاً للمراجعة وتحديث المعروضات.'
        : String(sup.suspension_reason || 'متجر المورد موقوف مؤقتاً.'),
      supplier: safeSupplier,
      items: [],
    });
  }

  const [itemsRes, revRes, mpRow] = await Promise.all([
    supabaseRestFetch(
      env,
      `supplier_catalog_items?select=*&supplier_id=eq.${encodeURIComponent(String(sup.id))}&order=updated_at.desc,created_at.desc&limit=400`
    ),
    supabaseRestFetch(
      env,
      `supplier_reviews?select=*&supplier_id=eq.${encodeURIComponent(String(sup.id))}&order=created_at.desc&limit=100`
    ),
    fetchEdgeMemberProfileRow(env, [String(sup.id), String(sup.email || '')]),
  ]);

  const rawItems: any = itemsRes && itemsRes.ok ? await itemsRes.json().catch(() => []) : [];
  const items = (Array.isArray(rawItems) ? rawItems : []).filter(
    (it: any) => it && it.in_store !== false && it.market_status !== 'rejected'
  );
  const reviews: any = revRes && revRes.ok ? await revRes.json().catch(() => []) : [];
  const reviewsArr = Array.isArray(reviews) ? reviews : [];
  const ratingAvg =
    reviewsArr.length > 0
      ? Number(
          (reviewsArr.reduce((s: number, r: any) => s + Number(r.rating || 5), 0) / reviewsArr.length).toFixed(1)
        )
      : Number(sup.rating_stars ?? 5);

  const res = jsonResponse({
    success: true,
    supplier: { ...safeSupplier, rating_stars: ratingAvg, reviews_count: reviewsArr.length },
    items,
    reviews: reviewsArr,
    ratingAvg,
    reviewsCount: reviewsArr.length,
    memberProfile: mpRow
      ? {
          memberId: String(sup.id),
          displayName: mpRow.display_name || sup.owner_name || '',
          brandName: mpRow.brand_name || sup.brand_name || '',
          personalAvatar: mpRow.personal_avatar || null,
          bioHeadline: mpRow.bio_headline || '',
          storyText: mpRow.story_text || '',
          showcasePosts: Array.isArray(mpRow.showcase_posts) ? mpRow.showcase_posts : [],
        }
      : null,
  });
  res.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res;
}

async function handleEdgeWorkshopMyStatus(request: Request, env: CloudflareEnv): Promise<Response> {
  const body: any = await request.json().catch(() => ({}));
  const workshopId = String(body?.workshopId || '').trim();
  if (!workshopId || workshopId === 'workshop_demo' || workshopId.length > 120) {
    return jsonResponse({ success: true, workshop: null });
  }
  const statusCols =
    'id,status,is_frozen,suspension_reason,suspension_duration,suspended_until,appeal_status,appeal_message,rejection_reason,appeal_submitted_at';
  let res = await supabaseRestFetch(
    env,
    `workshops?select=${statusCols}&id=eq.${encodeURIComponent(workshopId)}&limit=1`
  );
  if (!res || !res.ok) {
    res = await supabaseRestFetch(
      env,
      `workshops?select=id,status,is_frozen&id=eq.${encodeURIComponent(workshopId)}&limit=1`
    );
  }
  if (!res || !res.ok) {
    return jsonResponse({ success: true, workshop: null });
  }
  const rows: any = await res.json().catch(() => []);
  const ws = Array.isArray(rows) ? rows[0] : null;
  if (!ws) {
    return jsonResponse({ success: true, workshop: null });
  }

  // Auto-unfreeze if temporary suspension has expired
  if (ws.status === 'suspended' && ws.suspended_until) {
    const untilTs = Date.parse(String(ws.suspended_until));
    if (!Number.isNaN(untilTs) && Date.now() > untilTs) {
      ws.status = 'active';
      ws.is_frozen = false;
      ws.suspension_reason = null;
      ws.suspension_duration = null;
      ws.suspended_until = null;
      await supabaseRestFetch(env, `workshops?id=eq.${encodeURIComponent(workshopId)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          status: 'active',
          is_frozen: false,
          suspension_reason: null,
          suspension_duration: null,
          suspended_until: null,
        }),
      });
    }
  }
  return jsonResponse({ success: true, workshop: ws });
}

async function handleEdgeListWorkshopAnnouncements(
  request: Request,
  url: URL,
  env: CloudflareEnv
): Promise<Response> {
  const wid = String(url.searchParams.get('workshopId') || request.headers.get('x-workshop-id') || '').trim();
  if (!wid || wid === 'workshop_demo') {
    return jsonResponse({ announcements: [] });
  }

  const [annRes, recRes] = await Promise.all([
    supabaseRestFetch(
      env,
      `admin_announcements?select=id,title,content,recipient_type,recipient_workshop_id,priority,created_at&or=(recipient_type.eq.all,recipient_workshop_id.eq.${encodeURIComponent(wid)})&recipient_type=neq.super_admin_alert&order=created_at.desc&limit=40`
    ),
    supabaseRestFetch(
      env,
      `workshop_messages_receipts?select=id,announcement_id,workshop_id,read_at,reply_text,replied_at,admin_read_at&workshop_id=eq.${encodeURIComponent(wid)}&limit=100`
    ),
  ]);

  const anns: any[] = annRes && annRes.ok ? await annRes.json().catch(() => []) : [];
  const receipts: any[] = recRes && recRes.ok ? await recRes.json().catch(() => []) : [];
  const receiptMap = new Map<string, any>();
  if (Array.isArray(receipts)) {
    for (const r of receipts) {
      if (r?.announcement_id) receiptMap.set(String(r.announcement_id), r);
    }
  }

  const merged = Array.isArray(anns)
    ? anns
        .filter((a: any) => a && a.recipient_type !== 'super_admin_alert')
        .map((a: any) => ({
          ...a,
          receipt: receiptMap.get(String(a.id)) || null,
        }))
    : [];

  return jsonResponse({ announcements: merged });
}

async function handleEdgeAdminWorkshops(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }

  const slimWsCols =
    'id,owner_id,owner_uid,brand_name,artist_name,gender,email,phone,phone_number,country,currency,currency_symbol,selected_crafts,default_vat_percent,role,status,is_frozen,suspension_reason,suspension_duration,suspended_until,appeal_status,appeal_message,rejection_reason,appeal_submitted_at,rating_stars,medal,medal_note,medal_awarded_at,store_slug,hide_storefront,hide_from_market,logo_url,created_at,updated_at';
  const fallbackWsCols =
    'id,owner_id,brand_name,artist_name,gender,email,phone,country,currency,selected_crafts,role,status,is_frozen,store_slug,created_at,updated_at';

  const [wsResPrimary, profRes] = await Promise.all([
    supabaseRestFetch(env, `workshops?select=${slimWsCols}&order=created_at.desc&limit=250`),
    supabaseRestFetch(
      env,
      'profiles?select=id,email,workshop_id,artist_name,full_name,brand_name,phone_number,phone,status,country,currency,role,created_at,updated_at&limit=300'
    ),
  ]);

  let wsRows: any[] = [];
  if (wsResPrimary && wsResPrimary.ok) {
    const parsed: any = await wsResPrimary.json().catch(() => []);
    if (Array.isArray(parsed)) wsRows = parsed;
  } else {
    const wsResFallback = await supabaseRestFetch(
      env,
      `workshops?select=${fallbackWsCols}&order=created_at.desc&limit=250`
    );
    if (wsResFallback && wsResFallback.ok) {
      const parsed: any = await wsResFallback.json().catch(() => []);
      if (Array.isArray(parsed)) wsRows = parsed;
    }
  }

  const profRows: any[] = profRes && profRes.ok ? await profRes.json().catch(() => []) : [];
  const profilesByKey = new Map<string, any>();
  if (Array.isArray(profRows)) {
    for (const p of profRows) {
      if (p?.id) profilesByKey.set(String(p.id), p);
      if (p?.workshop_id) profilesByKey.set(String(p.workshop_id), p);
      if (p?.email) profilesByKey.set(String(p.email).toLowerCase(), p);
    }
  }

  const seenIds = new Set<string>();
  const seenOwners = new Set<string>();
  const seenEmails = new Set<string>();
  const merged: any[] = [];

  for (const row of wsRows) {
    if (!row?.id) continue;
    const wid = String(row.id);
    const owner = String(row.owner_id || row.owner_uid || '').trim();
    const email = String(row.email || '').trim().toLowerCase();
    if (seenIds.has(wid) || (owner && seenOwners.has(owner)) || (email && seenEmails.has(email))) {
      continue;
    }
    const prof = profilesByKey.get(wid) || (owner ? profilesByKey.get(owner) : null) || (email ? profilesByKey.get(email) : null) || {};
    const finalEmail = String(prof.email || row.email || '').trim();
    const safeLogoUrl =
      typeof row.logo_url === 'string' && row.logo_url && !row.logo_url.startsWith('data:')
        ? row.logo_url
        : `/api/media/workshop-logo/${encodeURIComponent(wid)}`;

    merged.push({
      ...row,
      id: wid,
      workshopId: wid,
      ownerUid: owner || wid,
      brandName: row.brand_name || prof.brand_name || 'ورشة الشمساوية',
      artistName: prof.artist_name || prof.full_name || row.artist_name || 'فنان',
      email: finalEmail,
      phoneNumber: prof.phone_number || prof.phone || row.phone_number || row.phone || '',
      logo_url: safeLogoUrl,
      logoUrl: safeLogoUrl,
      status: row.status || prof.status || (row.is_frozen ? 'suspended' : 'active'),
      isFrozen: Boolean(row.is_frozen || row.status === 'suspended' || row.status === 'banned'),
      hide_storefront: Boolean(row.hide_storefront),
      hideStorefront: Boolean(row.hide_storefront),
      hide_from_market: Boolean(row.hide_from_market),
      hideFromMarket: Boolean(row.hide_from_market),
    });

    seenIds.add(wid);
    if (owner) seenOwners.add(owner);
    if (finalEmail) seenEmails.add(finalEmail.toLowerCase());
  }

  if (Array.isArray(profRows)) {
    for (const p of profRows) {
      const pEmail = String(p?.email || '').trim().toLowerCase();
      if (!p?.id || SUPER_ADMIN_EMAILS.has(pEmail)) continue;
      const pid = String(p.workshop_id || p.id);
      if (seenIds.has(pid) || seenOwners.has(String(p.id)) || (pEmail && seenEmails.has(pEmail))) {
        continue;
      }
      merged.push({
        id: pid,
        workshopId: pid,
        ownerUid: String(p.id),
        brand_name: p.brand_name || `ورشة ${p.artist_name || p.full_name || 'حرفية'}`,
        brandName: p.brand_name || `ورشة ${p.artist_name || p.full_name || 'حرفية'}`,
        artist_name: p.artist_name || p.full_name || 'فنان',
        artistName: p.artist_name || p.full_name || 'فنان',
        email: p.email || '',
        phone_number: p.phone_number || p.phone || '',
        phoneNumber: p.phone_number || p.phone || '',
        country: p.country || 'مصر',
        currency: p.currency || 'EGP',
        currency_symbol: 'ج.م',
        role: p.role || 'artisan',
        status: p.status || 'active',
        isFrozen: p.status === 'suspended' || p.status === 'banned',
        created_at: p.created_at,
        updated_at: p.updated_at,
      });
      seenIds.add(pid);
      seenOwners.add(String(p.id));
      if (pEmail) seenEmails.add(pEmail);
    }
  }

  return jsonResponse({ workshops: merged, count: merged.length });
}

async function handleEdgeAdminNotifications(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }

  const [pendingProdRes, pendingAppRes, appealsRes, alertsRes] = await Promise.all([
    supabaseRestFetch(
      env,
      'marketplace_products?select=id,product_name,brand_name,created_at&status=eq.pending_approval&order=created_at.desc&limit=50'
    ),
    supabaseRestFetch(
      env,
      'workshop_applications?select=id,brand_name,artist_name,created_at&status=eq.pending&order=created_at.desc&limit=30'
    ),
    supabaseRestFetch(
      env,
      'workshops?select=id,brand_name,artist_name,appeal_submitted_at&appeal_status=eq.pending&limit=30'
    ),
    supabaseRestFetch(
      env,
      'admin_announcements?select=id,title,content,created_at&recipient_type=eq.super_admin_alert&order=created_at.desc&limit=30'
    ),
  ]);

  const pendingProducts: any[] = pendingProdRes && pendingProdRes.ok ? await pendingProdRes.json().catch(() => []) : [];
  const pendingApps: any[] = pendingAppRes && pendingAppRes.ok ? await pendingAppRes.json().catch(() => []) : [];
  const pendingAppeals: any[] = appealsRes && appealsRes.ok ? await appealsRes.json().catch(() => []) : [];
  const storedAlerts: any[] = alertsRes && alertsRes.ok ? await alertsRes.json().catch(() => []) : [];

  const notifications: any[] = [];
  if (Array.isArray(pendingProducts)) {
    for (const p of pendingProducts.slice(0, 15)) {
      notifications.push({
        id: `pending_prod_${p.id}`,
        type: 'product_approval',
        title: `منتج بانتظار المراجعة: ${p.product_name || 'منتج'}`,
        message: `من ورشة ${p.brand_name || 'حرفية'} — يرجى المراجعة والاعتماد للعرض في السوق.`,
        created_at: p.created_at,
        targetTab: 'pending_products',
      });
    }
  }
  if (Array.isArray(pendingApps)) {
    for (const a of pendingApps.slice(0, 10)) {
      notifications.push({
        id: `pending_app_${a.id}`,
        type: 'workshop_application',
        title: `طلب انضمام ورشة جديدة: ${a.brand_name || a.artist_name || 'ورشة'}`,
        message: 'طلب تسجيل جديد بانتظار المراجعة والموافقة.',
        created_at: a.created_at,
        targetTab: 'applications',
      });
    }
  }
  if (Array.isArray(pendingAppeals)) {
    for (const w of pendingAppeals.slice(0, 10)) {
      notifications.push({
        id: `pending_appeal_${w.id}`,
        type: 'appeal',
        title: `تظلم جديد من ${w.brand_name || w.artist_name || 'ورشة'}`,
        message: 'يوجد طلب تظلم جديد بانتظار القرار الإداري.',
        created_at: w.appeal_submitted_at || new Date().toISOString(),
        targetTab: 'appeals',
      });
    }
  }
  if (Array.isArray(storedAlerts)) {
    for (const s of storedAlerts) {
      notifications.push({
        id: String(s.id),
        type: 'system_alert',
        title: s.title || 'تنبيه إداري',
        message: s.content || '',
        created_at: s.created_at,
      });
    }
  }

  return jsonResponse({
    notifications,
    counts: {
      pendingProducts: Array.isArray(pendingProducts) ? pendingProducts.length : 0,
      pendingApplications: Array.isArray(pendingApps) ? pendingApps.length : 0,
      pendingAppeals: Array.isArray(pendingAppeals) ? pendingAppeals.length : 0,
    },
  });
}

async function handleEdgeAdminDismissNotification(
  request: Request,
  env: CloudflareEnv,
  notifId: string
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  if (notifId && !notifId.startsWith('pending_')) {
    await supabaseRestFetch(
      env,
      `admin_announcements?id=eq.${encodeURIComponent(notifId)}&recipient_type=eq.super_admin_alert`,
      { method: 'DELETE', headers: { Prefer: 'return=minimal' } }
    );
  }
  return jsonResponse({ success: true });
}

async function handleEdgeAdminAppeals(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const res = await supabaseRestFetch(
    env,
    'workshops?select=id,brand_name,artist_name,email,phone,phone_number,status,suspension_reason,suspension_duration,suspended_until,appeal_status,appeal_message,rejection_reason,appeal_submitted_at,updated_at&appeal_status=in.(pending,under_review,rejected,approved)&order=updated_at.desc&limit=100'
  );
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  return jsonResponse({ appeals: Array.isArray(rows) ? rows : [] });
}

async function handleEdgeAdminAnnouncements(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const res = await supabaseRestFetch(
    env,
    'admin_announcements?select=id,title,content,recipient_type,recipient_workshop_id,priority,created_at&recipient_type=neq.super_admin_alert&order=created_at.desc&limit=60'
  );
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  return jsonResponse({ announcements: Array.isArray(rows) ? rows : [] });
}

async function handleEdgeAdminInbox(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const res = await supabaseRestFetch(
    env,
    'workshop_messages_receipts?select=id,announcement_id,workshop_id,reply_text,replied_at,admin_read_at,read_at&reply_text=not.is.null&order=replied_at.desc&limit=80'
  );
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  const inbox = Array.isArray(rows) ? rows : [];
  const unreadCount = inbox.filter((m: any) => !m.admin_read_at).length;
  return jsonResponse({ inbox, unreadCount });
}

async function handleEdgeAdminInboxMarkRead(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const body: any = await request.json().catch(() => ({}));
  const nowIso = new Date().toISOString();
  if (body?.id) {
    await supabaseRestFetch(
      env,
      `workshop_messages_receipts?id=eq.${encodeURIComponent(String(body.id))}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ admin_read_at: nowIso }),
      }
    );
  } else {
    await supabaseRestFetch(
      env,
      'workshop_messages_receipts?reply_text=not.is.null&admin_read_at=is.null',
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ admin_read_at: nowIso }),
      }
    );
  }
  return jsonResponse({ success: true });
}

async function handleEdgeAdminMarketplaceReview(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const body: any = await request.json().catch(() => null);
  const productId = String(body?.productId || '').trim();
  const status = String(body?.status || '').trim();
  if (!productId || !['approved', 'rejected', 'pending_approval'].includes(status)) {
    return jsonResponse({ error: 'بيانات المراجعة غير صالحة' }, 400);
  }
  const upRes = await supabaseRestFetch(
    env,
    `marketplace_products?id=eq.${encodeURIComponent(productId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        status,
        rejection_reason:
          status === 'rejected'
            ? String(body?.rejectionReason || 'لم يستوفِ شروط العرض').slice(0, 400)
            : null,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  if (!upRes || !upRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر تحديث حالة المنتج سحابياً' }, 502);
  }
  return jsonResponse({ success: true, cloudSynced: true, message: 'تم تحديث حالة المنتج بنجاح' });
}

async function handleEdgeAdminMarketplaceOrders(request: Request, env: CloudflareEnv): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const res = await supabaseRestFetch(env, 'marketplace_orders?select=*&order=created_at.desc&limit=300');
  const rows: any = res && res.ok ? await res.json().catch(() => []) : [];
  return jsonResponse({ success: true, orders: Array.isArray(rows) ? rows : [] });
}

async function handleEdgeAdminUpdateMarketplaceOrder(
  request: Request,
  env: CloudflareEnv,
  orderId: string
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }
  const existing = await querySingleSupabaseRow(env, 'marketplace_orders', 'id', orderId, false);
  const body: any = await request.json().catch(() => null);
  const patchPayload: Record<string, any> = { updated_at: new Date().toISOString() };
  if (typeof body?.status === 'string' && body.status.trim()) {
    patchPayload.status = body.status.trim().slice(0, 60);
  }
  if (typeof body?.admin_notes === 'string') {
    patchPayload.admin_notes = body.admin_notes.slice(0, 1000);
  }
  const totalAmount = Math.max(0, Number(existing?.total_amount ?? 0));
  const wasDepositUnpaid = Boolean(
    existing && Number(existing.deposit_paid || 0) <= 0 && !String(existing.notes || '').includes('depVerified=1')
  );
  const markDepositConfirmed =
    body?.advancePaymentConfirmed === true ||
    body?.depositVerified === true ||
    (typeof body?.deposit_paid === 'number' && body.deposit_paid > 0) ||
    (patchPayload.status === 'confirmed' && existing?.status === 'pending_deposit');

  let nextDepositPaid = Number(existing?.deposit_paid || 0);
  let nextRemaining = Number(existing?.remaining_amount ?? totalAmount);
  if (existing && markDepositConfirmed && wasDepositUnpaid) {
    const rawNotes = String(existing.notes || '');
    const depReqMatch = rawNotes.match(/depReq=(\d+)/);
    const fallbackDep = depReqMatch ? Number(depReqMatch[1]) : Math.round(totalAmount * 0.33);
    nextDepositPaid =
      typeof body?.deposit_paid === 'number' && body.deposit_paid > 0
        ? Math.min(totalAmount, Math.round(body.deposit_paid))
        : Math.min(totalAmount, Math.max(0, fallbackDep));
    nextRemaining = Math.max(0, totalAmount - nextDepositPaid);
    patchPayload.deposit_paid = nextDepositPaid;
    patchPayload.remaining_amount = nextRemaining;
    if (!patchPayload.status || patchPayload.status === 'pending_deposit') {
      patchPayload.status = 'confirmed';
    }
    const metaMatch = rawNotes.match(/\[META:([^\]]+)\]/);
    if (metaMatch) {
      let updatedMeta = metaMatch[1]
        .replace(/confirmed=[01]/g, 'confirmed=1')
        .replace(/depVerified=[01]/g, 'depVerified=1');
      if (!updatedMeta.includes('confirmed=')) updatedMeta += ';confirmed=1';
      if (!updatedMeta.includes('depVerified=')) updatedMeta += ';depVerified=1';
      patchPayload.notes = rawNotes.replace(/\[META:[^\]]+\]/, `[META:${updatedMeta}]`);
    }
  }

  const upRes = await supabaseRestFetch(
    env,
    `marketplace_orders?id=eq.${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(patchPayload),
    }
  );
  if (!upRes || !upRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر تحديث الطلب' }, 502);
  }
  if (existing && markDepositConfirmed && wasDepositUnpaid) {
    await notifyDepositConfirmedEverywhere(
      env,
      existing,
      nextDepositPaid,
      nextRemaining,
      'تأكيد استلام العربون من إدارة منظومة الشمساوية'
    ).catch(() => {});
  }
  return jsonResponse({ success: true, cloudSynced: true });
}

// ============================================================================
// WhatsApp Helpers + Automatic Batch Migration to Supabase Storage (alshams-media)
// ============================================================================

function formatEgyptWhatsappPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('20') && digits.length >= 11) return digits;
  if (digits.startsWith('01') && digits.length === 11) return `2${digits}`;
  if (digits.length === 10 && digits.startsWith('1')) return `20${digits}`;
  return digits.length >= 10 ? digits : '';
}

async function sendCallMeBotWhatsapp(
  intlPhoneDigits: string,
  apiKey: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanDigits = formatEgyptWhatsappPhone(intlPhoneDigits);
  const cleanKey = String(apiKey || '').trim();
  if (!cleanDigits || !cleanKey) {
    return { ok: false, error: 'رقم الواتساب أو كود التفعيل غير مكتمل' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const endpoint = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(
      `+${cleanDigits}`
    )}&text=${encodeURIComponent(text)}&apikey=${encodeURIComponent(cleanKey)}`;
    const res = await fetch(endpoint, { method: 'GET', signal: controller.signal });
    const bodyText = await res.text().catch(() => '');
    const lower = bodyText.toLowerCase();
    if (res.ok && (lower.includes('message queued') || lower.includes('message sent') || !lower.includes('error'))) {
      if (lower.includes('apikey is invalid') || lower.includes('invalid apikey')) {
        return { ok: false, error: 'كود التفعيل (API Key) غير صحيح أو لا يطابق هذا الرقم.' };
      }
      if (lower.includes('not activated') || lower.includes('please send')) {
        return { ok: false, error: 'الرقم غير مُفعّل بعد لدى CallMeBot. أرسل رسالة التفعيل من نفس الرقم أولاً.' };
      }
      return { ok: true };
    }
    return {
      ok: false,
      error: lower.includes('apikey')
        ? 'كود التفعيل (API Key) غير صحيح أو لا يطابق الرقم.'
        : 'تعذر إرسال رسالة واتساب عبر CallMeBot حالياً. تأكد من الرقم وكود التفعيل.',
    };
  } catch {
    return { ok: false, error: 'انتهت مهلة الاتصال بخادم CallMeBot، حاول مجدداً.' };
  } finally {
    clearTimeout(timer);
  }
}

function buildInstantOrderConfirmWhatsappText(params: {
  customerName: string;
  orderNumber: string;
  storeName: string;
  itemsSummary?: string;
  totalLabel?: string;
}): string {
  return [
    `✅ تم استلام طلبك بنجاح! ✓`,
    ``,
    `أهلاً بك يا ${params.customerName} 🌿`,
    `نؤكد لك استلام طلبك رقم #${params.orderNumber} بنجاح، وسيتم البدء في تنفيذه وتجهيزه في أقرب وقت ممكن.`,
    params.itemsSummary ? `\n🛍️ ملخص الطلب:\n${params.itemsSummary}` : '',
    params.totalLabel ? `💰 الإجمالي: ${params.totalLabel}` : '',
    ``,
    `شكراً لثقتك بنا 🤍`,
    `— ${params.storeName}`,
  ]
    .filter((line) => line !== undefined && line !== null)
    .join('\n');
}

async function sendTelegramOrderAlert(
  botToken: string,
  chatId: string,
  text: string,
  whatsappReplyUrl?: string,
  buttonLabel = '✅ تأكيد الطلب ومراسلة العميل على واتساب',
  photos?: Array<{ url: string; caption?: string }>
): Promise<{ ok: boolean; error?: string }> {
  const token = String(botToken || '').trim();
  const cid = String(chatId || '').trim();
  if (!token || !cid) {
    return { ok: false, error: 'رمز البوت أو رقم المحادثة غير مكتمل' };
  }

  // Best-effort: send product photos first so the artisan/supplier sees the exact ordered pieces right above the full invoice
  const validPhotos = Array.isArray(photos)
    ? photos.filter((p) => p && /^https:\/\//i.test(p.url)).slice(0, 10)
    : [];
  if (validPhotos.length === 1) {
    try {
      const pCtrl = new AbortController();
      const pTimer = setTimeout(() => pCtrl.abort(), 5000);
      await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendPhoto`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: cid,
          photo: validPhotos[0].url,
          caption: (validPhotos[0].caption || '').slice(0, 200),
        }),
        signal: pCtrl.signal,
      }).finally(() => clearTimeout(pTimer));
    } catch {}
  } else if (validPhotos.length >= 2) {
    try {
      const mCtrl = new AbortController();
      const mTimer = setTimeout(() => mCtrl.abort(), 6000);
      await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMediaGroup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: cid,
          media: validPhotos.map((p) => ({
            type: 'photo',
            media: p.url,
            caption: (p.caption || '').slice(0, 200),
          })),
        }),
        signal: mCtrl.signal,
      }).finally(() => clearTimeout(mTimer));
    } catch {}
  }

  const safeText = String(text || '').slice(0, 3900);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const payload: Record<string, any> = {
      chat_id: cid,
      text: safeText,
      disable_web_page_preview: true,
    };
    const hasValidWaBtn = Boolean(
      whatsappReplyUrl && /^https:\/\/wa\.me\//i.test(whatsappReplyUrl) && whatsappReplyUrl.length <= 1800
    );
    if (hasValidWaBtn) {
      payload.reply_markup = {
        inline_keyboard: [[{ text: buttonLabel.slice(0, 64), url: whatsappReplyUrl }]],
      };
    }
    let res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    let data: any = await res.json().catch(() => null);
    if ((!res.ok || !data?.ok) && payload.reply_markup) {
      // Retry without inline_keyboard if Telegram rejected button URL formatting/length
      const { reply_markup: _rm, ...plainPayload } = payload;
      res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(plainPayload),
        signal: controller.signal,
      });
      data = await res.json().catch(() => null);
    }
    if (res.ok && data?.ok) {
      return { ok: true };
    }
    const desc = String(data?.description || '').toLowerCase();
    if (desc.includes('chat not found') || desc.includes('user not found') || desc.includes('peer_id_invalid')) {
      return {
        ok: false,
        error: 'لازم تفتح البوت على تيليجرام وتضغط Start الأول عشان يقدر يبعتلك الإشعارات.',
      };
    }
    if (desc.includes('bot was blocked') || desc.includes('user is deactivated') || desc.includes('forbidden')) {
      return {
        ok: false,
        error: 'البوت محظور عندك على تيليجرام — افتح البوت واضغط Unblock ثم Start وجرب تاني.',
      };
    }
    if (desc.includes('unauthorized') || desc.includes('not found')) {
      return {
        ok: false,
        error: 'رمز البوت (Bot Token) غير صحيح أو تم إلغاؤه من @BotFather — راجعه وحاول تاني.',
      };
    }
    if (desc.includes('too many requests')) {
      return {
        ok: false,
        error: 'تيليجرام طلب الانتظار لحظات قبل إرسال رسالة جديدة — جرب بعد 10 ثواني.',
      };
    }
    return { ok: false, error: 'تعذر الإرسال عبر تيليجرام حالياً — تأكد إنك فتحت البوت وضغطت Start الأول.' };
  } catch {
    return { ok: false, error: 'انتهت مهلة الاتصال بخادم تيليجرام، حاول مجدداً.' };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveAdminAlertTarget(
  env: CloudflareEnv
): Promise<{ phone: string; apiKey: string; tgToken: string; tgChatId: string }> {
  let cfgPhone = '';
  let cfgKey = '';
  let cfgTgToken = '';
  let cfgTgChatId = '';
  try {
    const secretAdmin = await readSecretSetting(env, 'secret_admin_alerts').catch(() => null);
    if (secretAdmin && typeof secretAdmin === 'object') {
      cfgPhone = formatEgyptWhatsappPhone(String(secretAdmin.phone || ''));
      cfgKey = String(secretAdmin.callMeBotApiKey || secretAdmin.callmebotApiKey || '').trim();
      cfgTgToken = String(secretAdmin.telegramBotToken || '').trim();
      cfgTgChatId = String(secretAdmin.telegramChatId || '').trim();
    }
    if (!cfgTgToken || !cfgTgChatId || !cfgPhone) {
      const res = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.global_platform_config&limit=1',
        { method: 'GET' }
      );
      if (res && res.ok) {
        const rows: any = await res.json().catch(() => []);
        const wsSupport = rows?.[0]?.value?.marketBuilder?.whatsappSupport;
        if (!cfgPhone) cfgPhone = formatEgyptWhatsappPhone(String(wsSupport?.phone || ''));
        if (!cfgKey) cfgKey = String(wsSupport?.callMeBotApiKey || wsSupport?.callmebotApiKey || '').trim();
        if (!cfgTgToken) cfgTgToken = String(wsSupport?.telegramBotToken || '').trim();
        if (!cfgTgChatId) cfgTgChatId = String(wsSupport?.telegramChatId || '').trim();
      }
    }
  } catch {}

  return {
    phone: cfgPhone || formatEgyptWhatsappPhone(String(env.ADMIN_WHATSAPP_PHONE || '201000996059')),
    apiKey: cfgKey || String(env.CALLMEBOT_ADMIN_APIKEY || '').trim(),
    tgToken: cfgTgToken || String(env.TELEGRAM_ADMIN_BOT_TOKEN || '').trim(),
    tgChatId: cfgTgChatId || String(env.TELEGRAM_ADMIN_CHAT_ID || '').trim(),
  };
}

async function dispatchOptionalBackgroundWhatsappAlert(
  env: CloudflareEnv,
  payload: {
    toPhone: string;
    text: string;
    orderNumber: string;
    workshopId: string;
    brandName: string;
    totalAmount: number;
    callmebotApiKey?: string;
  }
): Promise<boolean> {
  // Option 0 (100% FREE): CallMeBot Free Personal WhatsApp API
  if (payload.callmebotApiKey && payload.toPhone) {
    const cmb = await sendCallMeBotWhatsapp(payload.toPhone, payload.callmebotApiKey, payload.text);
    if (cmb.ok) return true;
  }

  // Option A: Official Meta WhatsApp Cloud API (if configured in Cloudflare Secrets)
  if (env.WHATSAPP_CLOUD_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID) {
    try {
      const res = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${env.WHATSAPP_CLOUD_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: payload.toPhone,
            type: 'text',
            text: { body: payload.text },
          }),
        }
      );
      if (res.ok) return true;
    } catch {}
  }

  // Option B: Optional Webhook URL (e.g., n8n / Make / custom free bridge configured by admin)
  if (env.WHATSAPP_ORDER_WEBHOOK_URL && /^https:\/\//i.test(env.WHATSAPP_ORDER_WEBHOOK_URL)) {
    try {
      const res = await fetch(env.WHATSAPP_ORDER_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return true;
    } catch {}
  }

  return false;
}

const EDGE_MEDIA_BUCKET = 'alshams-media';

function decodeBase64DataImage(dataUri: string): { bytes: Uint8Array; mime: string; ext: string } | null {
  const m = String(dataUri || '').match(
    /^data:(image\/(?:webp|jpeg|jpg|png|gif));base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (!m) return null;
  const rawMime = m[1].toLowerCase();
  const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext =
    mime === 'image/webp'
      ? 'webp'
      : mime === 'image/png'
      ? 'png'
      : mime === 'image/gif'
      ? 'gif'
      : 'jpg';
  const clean = m[2].replace(/\s+/g, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime, ext };
}

async function uploadDataUriToEdgeSupabaseStorage(
  env: CloudflareEnv,
  dataUri: string,
  objectKeyBase: string
): Promise<string | null> {
  const supaUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supaUrl || !serviceKey) return null;

  const decoded = decodeBase64DataImage(dataUri);
  if (!decoded || decoded.bytes.byteLength === 0 || decoded.bytes.byteLength > 6 * 1024 * 1024) {
    return null;
  }

  const safePath = `${objectKeyBase.replace(/[^a-zA-Z0-9/_-]+/g, '-')}.${decoded.ext}`;
  const uploadRes = await fetch(
    `${supaUrl}/storage/v1/object/${EDGE_MEDIA_BUCKET}/${safePath}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
        'Content-Type': decoded.mime,
        'x-upsert': 'true',
        'cache-control': '31536000',
      },
      body: decoded.bytes.slice().buffer,
    }
  );

  if (!uploadRes.ok) return null;
  return `${supaUrl}/storage/v1/object/public/${EDGE_MEDIA_BUCKET}/${safePath}`;
}

const ALLOWED_MEDIA_COMPRESSION_TARGETS: Record<string, Set<string>> = {
  marketplace_products: new Set(['image_url']),
  workshops: new Set(['logo_url']),
  platform_suppliers: new Set(['logo_url']),
  supplier_catalog_items: new Set(['image_url']),
  member_profiles: new Set(['personal_avatar', 'cover_image']),
};

async function handleEdgeAdminScanHeavyMedia(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ ok: false, error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }

  const heavyItems: Array<{
    table: string;
    id: string;
    column: string;
    label: string;
    sizeKb: number;
    dataUrl: string;
  }> = [];
  let totalHeavyCount = 0;
  let totalHeavyBytes = 0;
  const MAX_BATCH_RETURN = 6;
  const THRESHOLD_CHARS = 150_000; // ~110 KB decoded

  const scanSpecs: Array<{ table: string; idCol: string; labelCol: string; imgCols: string[] }> = [
    { table: 'marketplace_products', idCol: 'id', labelCol: 'product_name', imgCols: ['image_url'] },
    { table: 'workshops', idCol: 'id', labelCol: 'brand_name', imgCols: ['logo_url'] },
    { table: 'platform_suppliers', idCol: 'id', labelCol: 'brand_name', imgCols: ['logo_url'] },
    { table: 'supplier_catalog_items', idCol: 'id', labelCol: 'name', imgCols: ['image_url'] },
    { table: 'member_profiles', idCol: 'id', labelCol: 'display_name', imgCols: ['personal_avatar', 'cover_image'] },
  ];

  for (const spec of scanSpecs) {
    try {
      const selectCols = Array.from(new Set([spec.idCol, spec.labelCol, ...spec.imgCols])).join(',');
      const r = await supabaseRestFetch(env, `${spec.table}?select=${selectCols}&limit=250`);
      if (!r || !r.ok) continue;
      const rows: any = await r.json().catch(() => []);
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        const id = String(row?.[spec.idCol] || '').trim();
        if (!id) continue;
        const label = String(row?.[spec.labelCol] || id).trim();
        for (const col of spec.imgCols) {
          const val = String(row?.[col] || '');
          if (val.startsWith('data:image/') && val.length > THRESHOLD_CHARS) {
            const estBytes = Math.round(val.length * 0.73);
            totalHeavyCount += 1;
            totalHeavyBytes += estBytes;
            if (heavyItems.length < MAX_BATCH_RETURN) {
              heavyItems.push({
                table: spec.table,
                id,
                column: col,
                label,
                sizeKb: Math.round(estBytes / 1024),
                dataUrl: val,
              });
            }
          }
        }
      }
    } catch {}
  }

  return jsonResponse({
    ok: true,
    totalCount: totalHeavyCount,
    totalMb: Number((totalHeavyBytes / (1024 * 1024)).toFixed(2)),
    items: heavyItems,
  });
}

async function handleEdgeAdminReplaceCompressedMedia(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ ok: false, error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
  }

  const body: any = await request.json().catch(() => null);
  const table = String(body?.table || '').trim();
  const column = String(body?.column || '').trim();
  const id = String(body?.id || '').trim();
  const compressedDataUrl = String(body?.compressedDataUrl || '').trim();

  if (!ALLOWED_MEDIA_COMPRESSION_TARGETS[table]?.has(column) || !id) {
    return jsonResponse({ ok: false, error: 'هدف غير صالح' }, 400);
  }
  if (!compressedDataUrl.startsWith('data:image/') || compressedDataUrl.length > 420_000) {
    return jsonResponse({ ok: false, error: 'الصورة المضغوطة غير صالحة أو ما زالت كبيرة' }, 400);
  }

  // Upload the tiny compressed WebP/JPEG to Supabase Storage (falls back to compact dataUrl if bucket missing)
  const storedUrl =
    (await uploadDataUriToEdgeSupabaseStorage(
      env,
      compressedDataUrl,
      `compressed/${table}/${id}-${column}-${Date.now()}`
    ).catch(() => null)) || compressedDataUrl;

  const patchPayload: Record<string, any> = {
    [column]: storedUrl,
    updated_at: new Date().toISOString(),
  };

  let patchRes = await supabaseRestFetch(
    env,
    `${table}?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(patchPayload),
    }
  );
  if (patchRes && !patchRes.ok) {
    // Retry without updated_at in case table doesn't have updated_at
    patchRes = await supabaseRestFetch(
      env,
      `${table}?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ [column]: storedUrl }),
      }
    );
  }

  if (!patchRes || !patchRes.ok) {
    return jsonResponse({ ok: false, error: 'تعذر تحديث الصورة في قاعدة البيانات' }, 502);
  }

  return jsonResponse({
    ok: true,
    storedInBucket: !storedUrl.startsWith('data:'),
    url: storedUrl.startsWith('data:') ? 'compressed-inline' : storedUrl,
    newSizeKb: Math.round((compressedDataUrl.length * 0.73) / 1024),
  });
}

async function handleEdgeAdminMigrateImagesToStorage(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const caller = await verifySupabaseUser(request, env);
  if (!caller || !SUPER_ADMIN_EMAILS.has(caller.email)) {
    return jsonResponse({ ok: false, error: 'صلاحيات السوبر أدمن مطلوبة لتشغيل ترحيل الصور' }, 403);
  }

  const supaUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supaUrl || !serviceKey) {
    return jsonResponse({ ok: false, error: 'مفتاح Supabase Service Role غير مهيأ على الخادم' }, 500);
  }

  // 1) Verify bucket alshams-media exists (must run SQL first)
  const bucketCheck = await fetch(`${supaUrl}/storage/v1/bucket/${EDGE_MEDIA_BUCKET}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
    },
  });
  if (!bucketCheck.ok) {
    return jsonResponse(
      {
        ok: false,
        bucketReady: false,
        error: 'لم يتم إنشاء حاوية الصور (alshams-media) في Supabase بعد — يرجى تشغيل كود SQL في Supabase SQL Editor أولاً ثم الضغط على ترحيل.',
      },
      400
    );
  }

  const body: any = await request.json().catch(() => ({}));
  const maxUploads = Math.min(Math.max(Number(body?.batchSize || 12), 1), 25);
  let migratedCount = 0;
  let remainingBase64Rows = 0;
  const stats = { workshops: 0, memberProfiles: 0, marketplaceProducts: 0, products: 0 };

  // Helper to PATCH a Supabase row safely
  const patchRow = async (table: string, idCol: string, idVal: string, patch: Record<string, any>) => {
    await supabaseRestFetch(env, `${table}?${idCol}=eq.${encodeURIComponent(idVal)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    });
  };

  // A) workshops (logo_data / logo_url)
  const wsRes = await supabaseRestFetch(
    env,
    'workshops?select=id,logo_url,logo_data&limit=300'
  );
  if (wsRes && wsRes.ok) {
    const wsRows: any = await wsRes.json().catch(() => []);
    if (Array.isArray(wsRows)) {
      for (const ws of wsRows) {
        const rawLogo =
          typeof ws.logo_data === 'string' && ws.logo_data.startsWith('data:image/')
            ? ws.logo_data
            : typeof ws.logo_url === 'string' && ws.logo_url.startsWith('data:image/')
            ? ws.logo_url
            : '';
        if (!rawLogo) continue;
        if (migratedCount >= maxUploads) {
          remainingBase64Rows++;
          continue;
        }
        const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
          env,
          rawLogo,
          `migrated/workshops/${ws.id}-logo`
        );
        if (pubUrl) {
          await patchRow('workshops', 'id', String(ws.id), {
            logo_url: pubUrl,
            logo_data: null,
            updated_at: new Date().toISOString(),
          });
          migratedCount++;
          stats.workshops++;
        }
      }
    }
  }

  // B) member_profiles (personal_avatar + showcase_posts[].imageUrl)
  const mpRes = await supabaseRestFetch(
    env,
    'member_profiles?select=member_id,personal_avatar,showcase_posts&limit=300'
  );
  if (mpRes && mpRes.ok) {
    const mpRows: any = await mpRes.json().catch(() => []);
    if (Array.isArray(mpRows)) {
      for (const mp of mpRows) {
        const hasBase64Avatar =
          typeof mp.personal_avatar === 'string' && mp.personal_avatar.startsWith('data:image/');
        const posts = Array.isArray(mp.showcase_posts) ? mp.showcase_posts : [];
        const hasBase64Post = posts.some(
          (p: any) => typeof p?.imageUrl === 'string' && p.imageUrl.startsWith('data:image/')
        );
        if (!hasBase64Avatar && !hasBase64Post) continue;
        if (migratedCount >= maxUploads) {
          remainingBase64Rows++;
          continue;
        }
        const patch: Record<string, any> = {};
        let changed = false;
        if (hasBase64Avatar && migratedCount < maxUploads) {
          const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
            env,
            mp.personal_avatar,
            `migrated/avatars/${mp.member_id}-avatar`
          );
          if (pubUrl) {
            patch.personal_avatar = pubUrl;
            migratedCount++;
            changed = true;
          }
        }
        if (hasBase64Post) {
          const updatedPosts = [...posts];
          for (let i = 0; i < updatedPosts.length; i++) {
            const p = updatedPosts[i];
            if (typeof p?.imageUrl === 'string' && p.imageUrl.startsWith('data:image/')) {
              if (migratedCount >= maxUploads) {
                remainingBase64Rows++;
                break;
              }
              const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
                env,
                p.imageUrl,
                `migrated/showcase/${mp.member_id}-${p.id || i}`
              );
              if (pubUrl) {
                updatedPosts[i] = { ...p, imageUrl: pubUrl };
                migratedCount++;
                changed = true;
              }
            }
          }
          if (changed) patch.showcase_posts = updatedPosts;
        }
        if (changed) {
          patch.updated_at = new Date().toISOString();
          await patchRow('member_profiles', 'member_id', String(mp.member_id), patch);
          stats.memberProfiles++;
        }
      }
    }
  }

  // C) marketplace_products (image_url + dimensions.__artisanExt.gallery_urls)
  const mktRes = await supabaseRestFetch(
    env,
    'marketplace_products?select=id,image_url,dimensions&limit=300'
  );
  if (mktRes && mktRes.ok) {
    const mktRows: any = await mktRes.json().catch(() => []);
    if (Array.isArray(mktRows)) {
      for (const row of mktRows) {
        const hasMain = typeof row.image_url === 'string' && row.image_url.startsWith('data:image/');
        const extGal: string[] = Array.isArray(row.dimensions?.__artisanExt?.gallery_urls)
          ? row.dimensions.__artisanExt.gallery_urls
          : [];
        const hasGal = extGal.some((u) => typeof u === 'string' && u.startsWith('data:image/'));
        if (!hasMain && !hasGal) continue;
        if (migratedCount >= maxUploads) {
          remainingBase64Rows++;
          continue;
        }
        const patch: Record<string, any> = {};
        let changed = false;
        if (hasMain && migratedCount < maxUploads) {
          const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
            env,
            row.image_url,
            `migrated/marketplace/${row.id}-main`
          );
          if (pubUrl) {
            patch.image_url = pubUrl;
            migratedCount++;
            changed = true;
          }
        }
        if (hasGal) {
          const nextGal = [...extGal];
          let galChanged = false;
          for (let i = 0; i < nextGal.length; i++) {
            if (typeof nextGal[i] === 'string' && nextGal[i].startsWith('data:image/')) {
              if (migratedCount >= maxUploads) {
                remainingBase64Rows++;
                break;
              }
              const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
                env,
                nextGal[i],
                `migrated/marketplace/${row.id}-g${i}`
              );
              if (pubUrl) {
                nextGal[i] = pubUrl;
                migratedCount++;
                galChanged = true;
              }
            }
          }
          if (galChanged) {
            patch.dimensions = {
              ...(row.dimensions || {}),
              __artisanExt: {
                ...(row.dimensions?.__artisanExt || {}),
                gallery_urls: nextGal,
              },
            };
            changed = true;
          }
        }
        if (changed) {
          patch.updated_at = new Date().toISOString();
          await patchRow('marketplace_products', 'id', String(row.id), patch);
          stats.marketplaceProducts++;
        }
      }
    }
  }

  // D) products (image_url + local_record.imageUrl + local_record.galleryUrls)
  const prodRes = await supabaseRestFetch(
    env,
    'products?select=id,image_url,local_record&limit=300'
  );
  if (prodRes && prodRes.ok) {
    const prodRows: any = await prodRes.json().catch(() => []);
    if (Array.isArray(prodRows)) {
      for (const row of prodRows) {
        const lr = row.local_record && typeof row.local_record === 'object' ? row.local_record : null;
        const mainB64 =
          typeof row.image_url === 'string' && row.image_url.startsWith('data:image/')
            ? row.image_url
            : typeof lr?.imageUrl === 'string' && lr.imageUrl.startsWith('data:image/')
            ? lr.imageUrl
            : '';
        const lrGal: string[] = Array.isArray(lr?.galleryUrls) ? lr.galleryUrls : [];
        const hasGal = lrGal.some((u) => typeof u === 'string' && u.startsWith('data:image/'));
        if (!mainB64 && !hasGal) continue;
        if (migratedCount >= maxUploads) {
          remainingBase64Rows++;
          continue;
        }
        const patch: Record<string, any> = {};
        const nextLr = lr ? { ...lr } : null;
        let changed = false;
        if (mainB64 && migratedCount < maxUploads) {
          const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
            env,
            mainB64,
            `migrated/products/${row.id}-main`
          );
          if (pubUrl) {
            patch.image_url = pubUrl;
            if (nextLr) nextLr.imageUrl = pubUrl;
            migratedCount++;
            changed = true;
          }
        }
        if (hasGal && nextLr) {
          const nextGal = [...lrGal];
          let galChanged = false;
          for (let i = 0; i < nextGal.length; i++) {
            if (typeof nextGal[i] === 'string' && nextGal[i].startsWith('data:image/')) {
              if (migratedCount >= maxUploads) {
                remainingBase64Rows++;
                break;
              }
              const pubUrl = await uploadDataUriToEdgeSupabaseStorage(
                env,
                nextGal[i],
                `migrated/products/${row.id}-g${i}`
              );
              if (pubUrl) {
                nextGal[i] = pubUrl;
                migratedCount++;
                galChanged = true;
              }
            }
          }
          if (galChanged) {
            nextLr.galleryUrls = nextGal;
            changed = true;
          }
        }
        if (changed) {
          if (nextLr) patch.local_record = nextLr;
          patch.updated_at = new Date().toISOString();
          await patchRow('products', 'id', String(row.id), patch);
          stats.products++;
        }
      }
    }
  }

  return jsonResponse({
    ok: true,
    bucketReady: true,
    migratedCount,
    remainingEstimate: remainingBase64Rows,
    stats,
  });
}

async function fetchEdgeMemberProfileRow(env: CloudflareEnv, candidates: string[]): Promise<any | null> {
  const unique = Array.from(new Set(candidates.map((c) => String(c || '').trim()).filter(Boolean)));
  for (const val of unique) {
    const isEmail = val.includes('@');
    const row = isEmail
      ? await querySingleSupabaseRow(env, 'member_profiles', 'email', val, true)
      : (await querySingleSupabaseRow(env, 'member_profiles', 'member_id', val, false)) ||
        (await querySingleSupabaseRow(env, 'member_profiles', 'owner_uid', val, false));
    if (row) return row;
  }
  return null;
}

async function buildEdgeResolvedMemberProfile(
  env: CloudflareEnv,
  lookupId: string,
  callerUser?: { id: string; email: string } | null
) {
  const canonical = await resolveEdgeCanonicalMember(env, lookupId);
  const mpRow = await fetchEdgeMemberProfileRow(env, [
    canonical?.memberId || '',
    canonical?.email || '',
    lookupId,
  ]);

  if (!canonical && !mpRow) {
    // Allow authenticated owner opening their brand-new profile before workshop row finishes syncing
    const cleanLookup = decodeURIComponent(String(lookupId || '')).trim();
    if (
      callerUser &&
      (cleanLookup === callerUser.id || cleanLookup.toLowerCase() === callerUser.email)
    ) {
      const isSuper = SUPER_ADMIN_EMAILS.has(callerUser.email);
      return {
        memberId: isSuper ? 'super_admin' : callerUser.id,
        ownerUid: callerUser.id,
        email: callerUser.email,
        accountRole: isSuper ? 'superadmin' : 'artisan',
        displayName: isSuper ? 'كبير العيلة — مؤسس ومدير منظومة الشمساوية' : 'عضو الشمساوية',
        brandName: isSuper ? 'منظومة الشمساوية الحرفية' : '',
        familyNickname: isSuper ? 'كبير العيلة' : '',
        gender: 'male' as const,
        personalAvatar: isSuper ? '/brand_icon_light.png' : null,
        brandLogo: isSuper ? '/brand_icon_light.png' : null,
        defaultLanguage: 'ar',
        enabledLanguages: ['ar', 'en'],
        bioHeadline: '',
        storyText: '',
        phone: '',
        country: 'مصر',
        governorate: '',
        storeSlug: '',
        craftsLabels: [],
        medal: isSuper ? 'diamond' : null,
        ratingStars: 5,
        showcasePosts: [],
        visibility: normalizeEdgeMemberVisibility(null),
        skillLevel: isSuper ? 'expert_trainer' : 'intermediate',
        trainerVerified: isSuper,
        trainerPostLimit: 15,
        trainerPosts: [],
        updatedAt: new Date().toISOString(),
        _rawVisibility: {},
      };
    }
    return null;
  }

  const rawVis = (mpRow?.profile_visibility && typeof mpRow.profile_visibility === 'object')
    ? mpRow.profile_visibility
    : {};
  const artisanMeta = (rawVis.__artisanMeta && typeof rawVis.__artisanMeta === 'object')
    ? rawVis.__artisanMeta
    : {};
  const i18nMeta = (rawVis.__i18n && typeof rawVis.__i18n === 'object') ? rawVis.__i18n : {};
  const profileThemeMeta =
    rawVis.__profileTheme && typeof rawVis.__profileTheme === 'object'
      ? rawVis.__profileTheme
      : undefined;

  const resolvedId = canonical?.memberId || String(mpRow?.member_id || lookupId);
  let trainerPosts: any[] = Array.isArray(artisanMeta.trainerPosts) ? artisanMeta.trainerPosts : [];
  if (trainerPosts.length === 0) {
    try {
      const tpRes = await supabaseRestFetch(
        env,
        `trainer_embedded_posts?select=*&member_id=eq.${encodeURIComponent(resolvedId)}&order=created_at.desc&limit=30`
      );
      if (tpRes && tpRes.ok) {
        const rows: any = await tpRes.json().catch(() => []);
        if (Array.isArray(rows) && rows.length > 0) {
          trainerPosts = rows.map((r: any) => {
            const audArr: string[] = Array.isArray(r.visibility_audiences) ? r.visibility_audiences : ['artisans', 'suppliers', 'customers'];
            return {
              id: r.id,
              memberId: r.member_id,
              authorName: r.author_name || '',
              brandName: r.author_brand || '',
              title: r.title || '',
              description: r.description || '',
              url: r.source_url || r.embed_url || '',
              platform: r.platform || 'youtube',
              audience: {
                artisans: audArr.includes('artisans'),
                suppliers: audArr.includes('suppliers'),
                customers: audArr.includes('customers'),
              },
              familyPostId: r.family_post_id || null,
              createdAt: r.created_at,
            };
          });
        }
      }
    } catch {}
  }

  const unifiedPhoto = mpRow?.personal_avatar || canonical?.brandLogo || mpRow?.brand_logo || null;
  const mpShowcase = Array.isArray(mpRow?.showcase_posts) ? mpRow.showcase_posts : [];
  const cfg = await fetchEdgeGrowthConfig(env);

  return {
    memberId: resolvedId,
    ownerUid: canonical?.ownerUid || String(mpRow?.owner_uid || ''),
    email: (canonical?.email || String(mpRow?.email || '')).toLowerCase(),
    accountRole: canonical?.accountRole || mpRow?.account_role || 'artisan',
    displayName: mpRow?.display_name || canonical?.displayName || 'عضو الشمساوية',
    brandName: mpRow?.brand_name || canonical?.brandName || '',
    familyNickname: mpRow?.family_nickname || canonical?.familyNickname || '',
    gender:
      artisanMeta.gender === 'male' || artisanMeta.gender === 'female'
        ? artisanMeta.gender
        : canonical?.gender || 'female',
    personalAvatar: unifiedPhoto,
    brandLogo: unifiedPhoto,
    brandLogoEn: i18nMeta.brandLogoEn || undefined,
    defaultLanguage: i18nMeta.defaultLanguage || 'ar',
    enabledLanguages:
      Array.isArray(i18nMeta.enabledLanguages) && i18nMeta.enabledLanguages.length > 0
        ? i18nMeta.enabledLanguages
        : ['ar', 'en'],
    translations:
      i18nMeta.translations && typeof i18nMeta.translations === 'object'
        ? i18nMeta.translations
        : undefined,
    bioHeadline: mpRow?.bio_headline || '',
    storyText:
      mpRow?.story_text !== undefined && mpRow?.story_text !== ''
        ? mpRow.story_text
        : canonical?.legacyStory || '',
    phone: mpRow?.phone || canonical?.phone || '',
    country: mpRow?.country || canonical?.country || 'مصر',
    governorate: mpRow?.governorate || canonical?.governorate || '',
    storeSlug: canonical?.storeSlug || mpRow?.store_slug || '',
    craftsLabels: canonical?.craftsLabels?.length
      ? canonical.craftsLabels
      : Array.isArray(mpRow?.crafts_labels)
      ? mpRow.crafts_labels
      : [],
    medal: canonical?.medal || null,
    ratingStars: canonical?.ratingStars || 5,
    showcasePosts:
      mpShowcase.length > 0
        ? mpShowcase.slice(0, EDGE_MAX_SHOWCASE_POSTS)
        : (canonical?.legacyShowcase || []).slice(0, EDGE_MAX_SHOWCASE_POSTS),
    visibility: normalizeEdgeMemberVisibility(rawVis),
    coverImage:
      typeof artisanMeta.coverImage === 'string' && artisanMeta.coverImage.trim()
        ? artisanMeta.coverImage
        : null,
    skillLevel: artisanMeta.skillLevel || (canonical?.accountRole === 'superadmin' ? 'expert_trainer' : 'intermediate'),
    assessmentScore: artisanMeta.assessmentScore ?? undefined,
    trainerVerified: Boolean(artisanMeta.trainerVerified ?? canonical?.accountRole === 'superadmin'),
    trainerPostLimit:
      typeof artisanMeta.trainerPostLimit === 'number'
        ? artisanMeta.trainerPostLimit
        : Number(cfg.trainerDefaultPostLimit ?? 15),
    trainerPosts,
    profileTheme: profileThemeMeta,
    updatedAt: mpRow?.updated_at || new Date().toISOString(),
    _rawVisibility: rawVis,
  };
}

async function resolveEdgeOwnerMemberId(
  request: Request,
  env: CloudflareEnv,
  user: { id: string; email: string }
): Promise<string> {
  if (SUPER_ADMIN_EMAILS.has(user.email)) return 'super_admin';

  // Prefer verified supplier owned by this user
  const supByUid = await querySingleSupabaseRow(env, 'platform_suppliers', 'owner_uid', user.id, false);
  if (supByUid?.id) return String(supByUid.id);
  const supByEmail = await querySingleSupabaseRow(env, 'platform_suppliers', 'email', user.email, true);
  if (supByEmail?.id) return String(supByEmail.id);

  // Else verified workshop owned by this user
  const wsByUid = await querySingleSupabaseRow(env, 'workshops', 'owner_uid', user.id, false);
  if (wsByUid?.id) return String(wsByUid.id);
  const wsByEmail = await querySingleSupabaseRow(env, 'workshops', 'email', user.email, true);
  if (wsByEmail?.id) return String(wsByEmail.id);

  // Optional x-workshop-id only if it belongs to caller or no workshop row exists yet
  const hdrWid = String(request.headers.get('x-workshop-id') || '').trim();
  if (hdrWid && hdrWid !== 'ALL_WORKSHOPS') {
    const wsCheck = await querySingleSupabaseRow(env, 'workshops', 'id', hdrWid, false);
    if (
      !wsCheck ||
      String(wsCheck.owner_uid || '') === user.id ||
      String(wsCheck.email || '').toLowerCase() === user.email
    ) {
      return hdrWid;
    }
  }
  return user.id;
}

async function upsertEdgeMemberProfileRow(env: CloudflareEnv, record: Record<string, any>): Promise<boolean> {
  const res = await supabaseRestFetch(env, 'member_profiles?on_conflict=member_id', {
    method: 'POST',
    headers: {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify(record),
  });
  return Boolean(res && res.ok);
}

async function handleEdgeGetMemberProfile(
  request: Request,
  env: CloudflareEnv,
  rawMemberId: string
): Promise<Response> {
  try {
    const url = new URL(request.url);
    const rawViewer = String(url.searchParams.get('viewerRole') || 'customers').trim();
    const viewerRole: 'artisans' | 'suppliers' | 'customers' | 'owner' =
      rawViewer === 'artisans' || rawViewer === 'suppliers' || rawViewer === 'owner'
        ? rawViewer
        : 'customers';

    const caller = await verifySupabaseUser(request, env);
    const fullWithMeta = await buildEdgeResolvedMemberProfile(env, rawMemberId, caller);
    if (!fullWithMeta) {
      return jsonResponse({ error: 'تعذر العثور على الملف الشخصي المطلوب' }, 404);
    }

    const { _rawVisibility, ...full } = fullWithMeta;
    const isOwner =
      Boolean(caller?.email && full.email && caller.email === full.email.toLowerCase()) ||
      Boolean(caller?.id && full.ownerUid && caller.id === full.ownerUid) ||
      Boolean(caller?.email && SUPER_ADMIN_EMAILS.has(caller.email) && full.accountRole === 'superadmin');

    const effectiveRole =
      isOwner && viewerRole === 'owner'
        ? 'owner'
        : viewerRole === 'owner'
        ? 'artisans'
        : viewerRole;

    const payload = applyEdgeVisibilityFilter(full, effectiveRole);
    return jsonResponse({ success: true, isOwner, profile: payload });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر تحميل الملف الشخصي' }, 500);
  }
}

async function handleEdgeUpdateMemberProfile(request: Request, env: CloudflareEnv): Promise<Response> {
  try {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);

    const memberId = await resolveEdgeOwnerMemberId(request, env, user);
    const currentWithMeta = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const rawVis = currentWithMeta?._rawVisibility || {};
    const body: any = await request.json().catch(() => ({}));
    const nowIso = new Date().toISOString();

    const nextVisibility =
      body.visibility !== undefined
        ? normalizeEdgeMemberVisibility(body.visibility)
        : normalizeEdgeMemberVisibility(rawVis);

    const unifiedAvatar =
      body.personalAvatar !== undefined
        ? body.personalAvatar && isSafeEdgeImageUrl(body.personalAvatar)
          ? String(body.personalAvatar)
          : null
        : currentWithMeta?.personalAvatar ?? null;

    const existingMeta = (rawVis.__artisanMeta && typeof rawVis.__artisanMeta === 'object')
      ? rawVis.__artisanMeta
      : {};
    const cfg = await fetchEdgeGrowthConfig(env);
    const customLevelIds = Array.isArray(cfg?.customSkillLevels)
      ? cfg.customSkillLevels.map((l: any) => String(l?.id || '').trim()).filter(Boolean)
      : [];
    const validLevels = new Set(['beginner', 'intermediate', 'pro', 'expert_trainer', ...customLevelIds]);
    const nextSkillLevel =
      typeof body.skillLevel === 'string' && validLevels.has(body.skillLevel)
        ? body.skillLevel
        : existingMeta.skillLevel || currentWithMeta?.skillLevel || 'intermediate';
    const nextAssessmentScore =
      typeof body.assessmentScore === 'number'
        ? body.assessmentScore
        : existingMeta.assessmentScore;
    const nextGender: 'male' | 'female' | undefined =
      body.gender === 'male' || body.gender === 'female'
        ? body.gender
        : existingMeta.gender === 'male' || existingMeta.gender === 'female'
        ? existingMeta.gender
        : undefined;

    const nextCoverImage =
      body.coverImage !== undefined
        ? body.coverImage && isSafeEdgeImageUrl(body.coverImage)
          ? String(body.coverImage)
          : null
        : existingMeta.coverImage ?? null;

    const nextArtisanMeta = {
      ...existingMeta,
      skillLevel: nextSkillLevel,
      coverImage: nextCoverImage,
      ...(nextAssessmentScore !== undefined ? { assessmentScore: nextAssessmentScore } : {}),
      ...(nextGender ? { gender: nextGender } : {}),
      updatedAt: nowIso,
    };

    const existingI18n = (rawVis.__i18n && typeof rawVis.__i18n === 'object') ? rawVis.__i18n : {};
    const nextI18n = {
      ...existingI18n,
      ...(body.brandLogoEn !== undefined ? { brandLogoEn: body.brandLogoEn || null } : {}),
      ...(body.defaultLanguage !== undefined ? { defaultLanguage: body.defaultLanguage } : {}),
      ...(Array.isArray(body.enabledLanguages) ? { enabledLanguages: body.enabledLanguages } : {}),
      ...(body.translations !== undefined ? { translations: body.translations } : {}),
    };

    const existingTheme =
      rawVis.__profileTheme && typeof rawVis.__profileTheme === 'object'
        ? rawVis.__profileTheme
        : undefined;
    const nextProfileTheme =
      body.profileTheme === null
        ? undefined
        : body.profileTheme && typeof body.profileTheme === 'object'
        ? body.profileTheme
        : existingTheme;

    const visibilityWithMeta: any = {
      ...nextVisibility,
      __artisanMeta: nextArtisanMeta,
      __i18n: nextI18n,
      ...(nextProfileTheme ? { __profileTheme: nextProfileTheme } : {}),
    };

    const record = {
      member_id: memberId,
      owner_uid: currentWithMeta?.ownerUid || user.id,
      email: (currentWithMeta?.email || user.email || '').toLowerCase(),
      account_role: currentWithMeta?.accountRole || (SUPER_ADMIN_EMAILS.has(user.email) ? 'superadmin' : 'artisan'),
      display_name:
        body.displayName !== undefined
          ? String(body.displayName).trim().slice(0, 120)
          : currentWithMeta?.displayName || '',
      brand_name:
        body.brandName !== undefined
          ? String(body.brandName).trim().slice(0, 120)
          : currentWithMeta?.brandName || '',
      family_nickname:
        body.familyNickname !== undefined
          ? String(body.familyNickname).trim().slice(0, 80)
          : currentWithMeta?.familyNickname || '',
      personal_avatar: unifiedAvatar,
      brand_logo: unifiedAvatar,
      bio_headline:
        body.bioHeadline !== undefined
          ? String(body.bioHeadline).trim().slice(0, 160)
          : currentWithMeta?.bioHeadline || '',
      story_text:
        body.storyText !== undefined
          ? String(body.storyText).trim().slice(0, 1800)
          : currentWithMeta?.storyText || '',
      phone:
        body.phone !== undefined
          ? String(body.phone).trim().slice(0, 40)
          : currentWithMeta?.phone || '',
      country: currentWithMeta?.country || 'مصر',
      governorate:
        body.governorate !== undefined
          ? String(body.governorate).trim().slice(0, 80)
          : currentWithMeta?.governorate || '',
      store_slug: currentWithMeta?.storeSlug || '',
      crafts_labels: currentWithMeta?.craftsLabels || [],
      showcase_posts: (currentWithMeta?.showcasePosts || []).slice(0, EDGE_MAX_SHOWCASE_POSTS),
      profile_visibility: visibilityWithMeta,
      updated_at: nowIso,
    };

    const ok = await upsertEdgeMemberProfileRow(env, record);
    if (!ok) {
      return jsonResponse({ error: 'تعذر حفظ الملف الشخصي في قاعدة البيانات' }, 500);
    }

    // Bi-directionally sync back to platform_suppliers / workshops
    if (record.account_role === 'supplier') {
      const supPatch: Record<string, any> = { updated_at: nowIso };
      if (body.personalAvatar !== undefined) supPatch.logo_url = unifiedAvatar || '/alshams_falcon_emblem.png';
      if (body.phone !== undefined) supPatch.phone = record.phone;
      if (body.governorate !== undefined) supPatch.governorate = record.governorate;
      if (nextGender) supPatch.gender = nextGender;
      await supabaseRestFetch(
        env,
        `platform_suppliers?id=eq.${encodeURIComponent(memberId)}`,
        { method: 'PATCH', body: JSON.stringify(supPatch) }
      ).catch(() => {});
    } else if (record.account_role === 'artisan') {
      const wsPatch: Record<string, any> = {};
      if (body.personalAvatar !== undefined) wsPatch.logo_data = unifiedAvatar || '';
      if (body.phone !== undefined) wsPatch.phone = record.phone;
      if (nextGender) wsPatch.gender = nextGender;
      if (body.displayName !== undefined && record.display_name) wsPatch.artist_name = record.display_name;
      if (Object.keys(wsPatch).length > 0) {
        await supabaseRestFetch(
          env,
          `workshops?id=eq.${encodeURIComponent(memberId)}`,
          { method: 'PATCH', body: JSON.stringify(wsPatch) }
        ).catch(() => {});
      }
    }

    const updatedWithMeta = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const updatedClean = updatedWithMeta ? (({ _rawVisibility, ...rest }) => rest)(updatedWithMeta) : null;
    return jsonResponse({ success: true, profile: updatedClean });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر حفظ الملف الشخصي' }, 500);
  }
}

async function handleEdgeAddShowcasePost(request: Request, env: CloudflareEnv): Promise<Response> {
  try {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);

    const memberId = await resolveEdgeOwnerMemberId(request, env, user);
    const body: any = await request.json().catch(() => ({}));
    const imageUrl = String(body?.imageUrl || '').trim();
    const caption = String(body?.caption || '').trim().slice(0, 600);
    const captionEn = String(body?.captionEn || '').trim().slice(0, 600);
    const rawTranslations =
      body?.translations && typeof body.translations === 'object' ? body.translations : undefined;

    if (!isSafeEdgeImageUrl(imageUrl)) {
      return jsonResponse({ error: 'يرجى اختيار صورة صحيحة للمنشور أولاً' }, 400);
    }

    const current = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const currentPosts: any[] = Array.isArray(current?.showcasePosts) ? current!.showcasePosts : [];
    if (currentPosts.length >= EDGE_MAX_SHOWCASE_POSTS) {
      return jsonResponse(
        {
          error: `وصلت للحد الأقصى (${EDGE_MAX_SHOWCASE_POSTS} منشورات في معرض أعمالك). يمكنك تعديل أو حذف أحد المنشورات الحالية لتتمكن من إضافة منشور جديد.`,
        },
        400
      );
    }

    const nowIso = new Date().toISOString();
    const newPost: any = {
      id: `sc_${crypto.randomUUID().slice(0, 12)}`,
      imageUrl,
      caption,
      ...(captionEn ? { captionEn } : {}),
      ...(rawTranslations ? { translations: rawTranslations } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const nextPosts = [newPost, ...currentPosts].slice(0, EDGE_MAX_SHOWCASE_POSTS);
    const rawVis = current?._rawVisibility || {};
    const preservedVis = {
      ...normalizeEdgeMemberVisibility(rawVis),
      ...(rawVis.__artisanMeta ? { __artisanMeta: rawVis.__artisanMeta } : {}),
      ...(rawVis.__i18n ? { __i18n: rawVis.__i18n } : {}),
      ...(rawVis.__profileTheme ? { __profileTheme: rawVis.__profileTheme } : {}),
    };

    await upsertEdgeMemberProfileRow(env, {
      member_id: memberId,
      owner_uid: current?.ownerUid || user.id,
      email: (current?.email || user.email || '').toLowerCase(),
      account_role: current?.accountRole || 'artisan',
      display_name: current?.displayName || '',
      brand_name: current?.brandName || '',
      family_nickname: current?.familyNickname || '',
      personal_avatar: current?.personalAvatar ?? null,
      brand_logo: current?.brandLogo ?? null,
      bio_headline: current?.bioHeadline || '',
      story_text: current?.storyText || '',
      phone: current?.phone || '',
      country: current?.country || 'مصر',
      governorate: current?.governorate || '',
      store_slug: current?.storeSlug || '',
      crafts_labels: current?.craftsLabels || [],
      showcase_posts: nextPosts,
      profile_visibility: preservedVis,
      updated_at: nowIso,
    });

    return jsonResponse({ success: true, post: newPost, showcasePosts: nextPosts });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر إضافة المنشور' }, 500);
  }
}

async function handleEdgeUpdateShowcasePost(
  request: Request,
  env: CloudflareEnv,
  postId: string
): Promise<Response> {
  try {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);

    const memberId = await resolveEdgeOwnerMemberId(request, env, user);
    const body: any = await request.json().catch(() => ({}));
    const current = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const currentPosts: any[] = Array.isArray(current?.showcasePosts) ? current!.showcasePosts : [];
    const targetIdx = currentPosts.findIndex((p: any) => p.id === postId);
    if (targetIdx < 0) return jsonResponse({ error: 'المنشور غير موجود في معرضك' }, 404);

    const nowIso = new Date().toISOString();
    const nextPosts = [...currentPosts];
    const nextImg = body?.imageUrl && isSafeEdgeImageUrl(body.imageUrl)
      ? String(body.imageUrl).trim()
      : nextPosts[targetIdx].imageUrl;
    nextPosts[targetIdx] = {
      ...nextPosts[targetIdx],
      imageUrl: nextImg,
      caption: body?.caption !== undefined ? String(body.caption).trim().slice(0, 600) : nextPosts[targetIdx].caption,
      ...(body?.captionEn !== undefined ? { captionEn: String(body.captionEn).trim().slice(0, 600) } : {}),
      ...(body?.translations && typeof body.translations === 'object' ? { translations: body.translations } : {}),
      updatedAt: nowIso,
    };

    const rawVis = current?._rawVisibility || {};
    await upsertEdgeMemberProfileRow(env, {
      member_id: memberId,
      owner_uid: current?.ownerUid || user.id,
      email: (current?.email || user.email || '').toLowerCase(),
      account_role: current?.accountRole || 'artisan',
      display_name: current?.displayName || '',
      brand_name: current?.brandName || '',
      family_nickname: current?.familyNickname || '',
      personal_avatar: current?.personalAvatar ?? null,
      brand_logo: current?.brandLogo ?? null,
      bio_headline: current?.bioHeadline || '',
      story_text: current?.storyText || '',
      phone: current?.phone || '',
      country: current?.country || 'مصر',
      governorate: current?.governorate || '',
      store_slug: current?.storeSlug || '',
      crafts_labels: current?.craftsLabels || [],
      showcase_posts: nextPosts,
      profile_visibility: {
        ...normalizeEdgeMemberVisibility(rawVis),
        ...(rawVis.__artisanMeta ? { __artisanMeta: rawVis.__artisanMeta } : {}),
        ...(rawVis.__i18n ? { __i18n: rawVis.__i18n } : {}),
        ...(rawVis.__profileTheme ? { __profileTheme: rawVis.__profileTheme } : {}),
      },
      updated_at: nowIso,
    });

    return jsonResponse({ success: true, showcasePosts: nextPosts });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر تعديل المنشور' }, 500);
  }
}

async function handleEdgeDeleteShowcasePost(
  request: Request,
  env: CloudflareEnv,
  postId: string
): Promise<Response> {
  try {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);

    const memberId = await resolveEdgeOwnerMemberId(request, env, user);
    const current = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const currentPosts: any[] = Array.isArray(current?.showcasePosts) ? current!.showcasePosts : [];
    const nextPosts = currentPosts.filter((p: any) => p.id !== postId);
    const nowIso = new Date().toISOString();
    const rawVis = current?._rawVisibility || {};

    await upsertEdgeMemberProfileRow(env, {
      member_id: memberId,
      owner_uid: current?.ownerUid || user.id,
      email: (current?.email || user.email || '').toLowerCase(),
      account_role: current?.accountRole || 'artisan',
      display_name: current?.displayName || '',
      brand_name: current?.brandName || '',
      family_nickname: current?.familyNickname || '',
      personal_avatar: current?.personalAvatar ?? null,
      brand_logo: current?.brandLogo ?? null,
      bio_headline: current?.bioHeadline || '',
      story_text: current?.storyText || '',
      phone: current?.phone || '',
      country: current?.country || 'مصر',
      governorate: current?.governorate || '',
      store_slug: current?.storeSlug || '',
      crafts_labels: current?.craftsLabels || [],
      showcase_posts: nextPosts,
      profile_visibility: {
        ...normalizeEdgeMemberVisibility(rawVis),
        ...(rawVis.__artisanMeta ? { __artisanMeta: rawVis.__artisanMeta } : {}),
        ...(rawVis.__i18n ? { __i18n: rawVis.__i18n } : {}),
        ...(rawVis.__profileTheme ? { __profileTheme: rawVis.__profileTheme } : {}),
      },
      updated_at: nowIso,
    });

    return jsonResponse({ success: true, showcasePosts: nextPosts });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر حذف المنشور' }, 500);
  }
}

async function handleEdgeAddTrainerPost(request: Request, env: CloudflareEnv): Promise<Response> {
  try {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);

    const memberId = await resolveEdgeOwnerMemberId(request, env, user);
    const current = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const isSuper = SUPER_ADMIN_EMAILS.has(user.email);
    const cfg = await fetchEdgeGrowthConfig(env);

    const customLevelsArr: any[] = Array.isArray(cfg?.customSkillLevels) ? cfg.customSkillLevels : [];
    const matchedLevelDef = customLevelsArr.find((l: any) => l?.id === current?.skillLevel);
    const levelAllowsLessons = matchedLevelDef?.permissions
      ? Boolean(matchedLevelDef.permissions.canPublishLessons)
      : current?.skillLevel === 'expert_trainer';

    if (!isSuper && !levelAllowsLessons && !current?.trainerVerified) {
      return jsonResponse(
        {
          error:
            'هذه الميزة مفتوحة لمستوى «خبير» والمستويات المصرح لها بالنشر. يمكنك تحديث مستواك من ملفك الشخصي أولاً.',
        },
        403
      );
    }

    const body: any = await request.json().catch(() => ({}));
    const title = String(body?.title || '').trim().slice(0, 140);
    const titleEn = String(body?.titleEn || '').trim().slice(0, 140);
    const description = String(body?.description || '').trim().slice(0, 1000);
    const descriptionEn = String(body?.descriptionEn || '').trim().slice(0, 1000);
    const effectiveTitle = title || titleEn;
    const effectiveDesc = description || descriptionEn;
    const url = String(body?.url || '').trim().slice(0, 600);
    const platform = String(body?.platform || 'youtube').trim().slice(0, 40);
    const rawOrientation = String(body?.videoOrientation || 'auto').trim();
    const videoOrientation: 'auto' | 'portrait' | 'landscape' | 'square' =
      rawOrientation === 'portrait' || rawOrientation === 'landscape' || rawOrientation === 'square'
        ? rawOrientation
        : 'auto';
    const rawAspect = Number(body?.videoAspectRatio);
    const videoAspectRatio =
      Number.isFinite(rawAspect) && rawAspect > 0.25 && rawAspect < 4 ? rawAspect : undefined;
    const rawAudience = body?.audience || {};
    const audience = {
      artisans: rawAudience.artisans !== false,
      suppliers: rawAudience.suppliers !== false,
      customers: rawAudience.customers !== false,
    };
    const publishToFamily = body?.publishToFamily !== false;

    if (!effectiveTitle) {
      return jsonResponse({ error: 'يرجى كتابة عنوان الشرح بالعربي أو بالإنجليزي' }, 400);
    }
    if (!url || !/^https?:\/\//i.test(url)) {
      return jsonResponse({ error: 'يرجى لصق رابط صحيح يبدأ بـ https:// لمنصة التواصل' }, 400);
    }

    const currentPosts = Array.isArray(current?.trainerPosts) ? current!.trainerPosts : [];
    const postLimit = Number(current?.trainerPostLimit ?? cfg.trainerDefaultPostLimit ?? 15);
    if (!isSuper && postLimit > 0 && currentPosts.length >= postLimit) {
      return jsonResponse(
        {
          error: `وصلت للحد الأقصى لمنشورات المدرب (${postLimit} منشوراً). يمكنك حذف منشور قديم أو التواصل مع الإدارة لرفع الحد.`,
        },
        400
      );
    }

    const nowIso = new Date().toISOString();
    const postId = `tr_${crypto.randomUUID().slice(0, 12)}`;
    const authorGender: 'male' | 'female' =
      current?.gender === 'male' ? 'male' : current?.gender === 'female' ? 'female' : isSuper ? 'male' : 'female';
    const expertNoun = authorGender === 'female' ? 'الخبيرة' : 'الخبير';
    const expertShort = authorGender === 'female' ? 'خبيرة' : 'خبير';

    let familyPostId: string | null = null;
    if (publishToFamily) {
      familyPostId = crypto.randomUUID();
      const embedTag = JSON.stringify({
        title: effectiveTitle,
        ...(titleEn ? { titleEn } : {}),
        url,
        platform,
        videoOrientation,
        ...(videoAspectRatio ? { videoAspectRatio } : {}),
        authorGender,
        trainerBadge: true,
        postId,
      });
      const visibleBody = [
        `🎓 درس وشرح جديد من ${expertNoun}: ${current?.displayName || expertShort}`,
        `📌 ${effectiveTitle}`,
        effectiveDesc || '',
      ]
        .filter(Boolean)
        .join('\n');
      const familyRow = {
        id: familyPostId,
        workshop_id: memberId,
        author_email: current?.email || user.email,
        author_name: current?.displayName || expertShort,
        brand_name: current?.brandName || '',
        avatar_url: current?.personalAvatar || null,
        medal: current?.medal || null,
        rating_stars: current?.ratingStars || 5,
        is_super_admin: isSuper,
        author_role: current?.accountRole || 'artisan',
        post_type: 'text',
        poll_options: [],
        content: `${visibleBody}\n[[SHAMS_EMBED:${embedTag}]]`,
        created_at: nowIso,
      };
      await supabaseRestFetch(env, 'family_posts', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(familyRow),
      }).catch(() => {});

      if (cfg.trainerAutoNotifyArtisans !== false) {
        await supabaseRestFetch(env, 'trainer_lesson_alerts?on_conflict=id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            id: `tr_alert_${crypto.randomUUID().slice(0, 10)}`,
            trainer_member_id: memberId,
            trainer_name: current?.displayName || expertShort,
            trainer_brand: current?.brandName || '',
            post_id: postId,
            family_post_id: familyPostId || '',
            title: effectiveTitle,
            platform,
            created_at: nowIso,
          }),
        }).catch(() => {});
      }
    }

    const newTrainerPost = {
      id: postId,
      memberId,
      authorName: current?.displayName || expertShort,
      brandName: current?.brandName || '',
      authorAvatar: current?.personalAvatar || null,
      authorGender,
      title,
      ...(titleEn ? { titleEn } : {}),
      description,
      ...(descriptionEn ? { descriptionEn } : {}),
      url,
      platform,
      videoOrientation,
      ...(videoAspectRatio ? { videoAspectRatio } : {}),
      audience,
      familyPostId,
      notifyArtisans: publishToFamily && cfg.trainerAutoNotifyArtisans !== false,
      createdAt: nowIso,
    };

    await supabaseRestFetch(env, 'trainer_embedded_posts?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: newTrainerPost.id,
        member_id: memberId,
        member_role: 'artisan',
        author_name: newTrainerPost.authorName,
        author_brand: newTrainerPost.brandName,
        platform: newTrainerPost.platform,
        title: newTrainerPost.title,
        description: newTrainerPost.description || '',
        source_url: newTrainerPost.url,
        embed_url: newTrainerPost.url,
        visibility_audiences: Object.entries(audience)
          .filter(([, v]) => Boolean(v))
          .map(([k]) => k),
        family_post_id: familyPostId || '',
        approved: true,
        created_at: nowIso,
        updated_at: nowIso,
      }),
    }).catch(() => {});

    const nextTrainerPosts = [newTrainerPost, ...currentPosts];
    const rawVis = current?._rawVisibility || {};
    const existingMeta = (rawVis.__artisanMeta && typeof rawVis.__artisanMeta === 'object')
      ? rawVis.__artisanMeta
      : {};
    await upsertEdgeMemberProfileRow(env, {
      member_id: memberId,
      owner_uid: current?.ownerUid || user.id,
      email: (current?.email || user.email || '').toLowerCase(),
      account_role: current?.accountRole || 'artisan',
      display_name: current?.displayName || '',
      brand_name: current?.brandName || '',
      family_nickname: current?.familyNickname || '',
      personal_avatar: current?.personalAvatar ?? null,
      brand_logo: current?.brandLogo ?? null,
      bio_headline: current?.bioHeadline || '',
      story_text: current?.storyText || '',
      phone: current?.phone || '',
      country: current?.country || 'مصر',
      governorate: current?.governorate || '',
      store_slug: current?.storeSlug || '',
      crafts_labels: current?.craftsLabels || [],
      showcase_posts: (current?.showcasePosts || []).slice(0, EDGE_MAX_SHOWCASE_POSTS),
      profile_visibility: {
        ...normalizeEdgeMemberVisibility(rawVis),
        ...(rawVis.__i18n ? { __i18n: rawVis.__i18n } : {}),
        ...(rawVis.__profileTheme ? { __profileTheme: rawVis.__profileTheme } : {}),
        __artisanMeta: {
          ...existingMeta,
          skillLevel:
            existingMeta.skillLevel === 'expert_trainer'
              ? 'expert_trainer'
              : isSuper
              ? 'expert_trainer'
              : existingMeta.skillLevel || current?.skillLevel || 'intermediate',
          trainerPosts: nextTrainerPosts,
          updatedAt: nowIso,
        },
      },
      updated_at: nowIso,
    });

    return jsonResponse({
      success: true,
      post: newTrainerPost,
      trainerPosts: nextTrainerPosts,
      familyPostId,
      notifiedCount: publishToFamily ? 1 : 0,
    });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر نشر الدرس المدمج' }, 500);
  }
}

async function handleEdgeDeleteTrainerPost(
  request: Request,
  env: CloudflareEnv,
  postId: string
): Promise<Response> {
  try {
    const user = await verifySupabaseUser(request, env);
    if (!user) return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);

    const memberId = await resolveEdgeOwnerMemberId(request, env, user);
    const isSuper = SUPER_ADMIN_EMAILS.has(user.email);
    const current = await buildEdgeResolvedMemberProfile(env, memberId, user);
    const nextPosts = (current?.trainerPosts || []).filter((p: any) => p.id !== postId);
    const nowIso = new Date().toISOString();

    const postFilter = isSuper
      ? `id=eq.${encodeURIComponent(postId)}`
      : `id=eq.${encodeURIComponent(postId)}&member_id=eq.${encodeURIComponent(memberId)}`;
    const alertFilter = isSuper
      ? `post_id=eq.${encodeURIComponent(postId)}`
      : `post_id=eq.${encodeURIComponent(postId)}&trainer_member_id=eq.${encodeURIComponent(memberId)}`;

    await Promise.all([
      supabaseRestFetch(env, `trainer_embedded_posts?${postFilter}`, { method: 'DELETE' }).catch(() => {}),
      supabaseRestFetch(env, `trainer_lesson_alerts?${alertFilter}`, { method: 'DELETE' }).catch(() => {}),
    ]);

    if (current) {
      const rawVis = current._rawVisibility || {};
      const existingMeta = (rawVis.__artisanMeta && typeof rawVis.__artisanMeta === 'object')
        ? rawVis.__artisanMeta
        : {};
      await upsertEdgeMemberProfileRow(env, {
        member_id: memberId,
        owner_uid: current.ownerUid || user.id,
        email: (current.email || user.email || '').toLowerCase(),
        account_role: current.accountRole || 'artisan',
        display_name: current.displayName || '',
        brand_name: current.brandName || '',
        family_nickname: current.familyNickname || '',
        personal_avatar: current.personalAvatar ?? null,
        brand_logo: current.brandLogo ?? null,
        bio_headline: current.bioHeadline || '',
        story_text: current.storyText || '',
        phone: current.phone || '',
        country: current.country || 'مصر',
        governorate: current.governorate || '',
        store_slug: current.storeSlug || '',
        crafts_labels: current.craftsLabels || [],
        showcase_posts: (current.showcasePosts || []).slice(0, EDGE_MAX_SHOWCASE_POSTS),
        profile_visibility: {
          ...normalizeEdgeMemberVisibility(rawVis),
          ...(rawVis.__i18n ? { __i18n: rawVis.__i18n } : {}),
          ...(rawVis.__profileTheme ? { __profileTheme: rawVis.__profileTheme } : {}),
          __artisanMeta: {
            ...existingMeta,
            trainerPosts: nextPosts,
            updatedAt: nowIso,
          },
        },
        updated_at: nowIso,
      });
    }

    return jsonResponse({ success: true, trainerPosts: nextPosts });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || 'تعذر حذف المنشور' }, 500);
  }
}

function decodeDataImageUriToResponse(dataUri: string): Response | null {
  try {
    const match = dataUri.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) return null;
    const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
    const cleanB64 = match[2].replace(/\s+/g, '');
    const binaryStr = atob(cleanB64);
    const len = binaryStr.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'public, max-age=86400, s-maxage=86400',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch {
    return null;
  }
}

async function findEdgePublicProductById(
  env: CloudflareEnv,
  rawProductId: string
): Promise<{ product: any; workshop: any; isSupplierItem: boolean } | null> {
  let cleanId = '';
  try {
    cleanId = decodeURIComponent(String(rawProductId || '')).trim();
  } catch {
    cleanId = String(rawProductId || '').trim();
  }
  if (!cleanId || cleanId.length > 140) return null;

  const encodedId = encodeURIComponent(cleanId);
  let prod: any = null;
  let isSupplierItem = false;

  // 1) marketplace_products
  const mpRes = await supabaseRestFetch(
    env,
    `marketplace_products?select=*&id=eq.${encodedId}&limit=1`
  );
  if (mpRes && mpRes.ok) {
    const rows: any = await mpRes.json().catch(() => []);
    if (Array.isArray(rows) && rows[0]) prod = rows[0];
  }

  // 2) products (artisan catalog)
  if (!prod) {
    const pRes = await supabaseRestFetch(
      env,
      `products?select=*&id=eq.${encodedId}&limit=1`
    );
    if (pRes && pRes.ok) {
      const rows: any = await pRes.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]) prod = rows[0];
    }
  }

  // 3) supplier_catalog_items (suppliers materials)
  if (!prod) {
    const sRes = await supabaseRestFetch(
      env,
      `supplier_catalog_items?select=*&id=eq.${encodedId}&limit=1`
    );
    if (sRes && sRes.ok) {
      const rows: any = await sRes.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]) {
        prod = rows[0];
        isSupplierItem = true;
      }
    }
  }

  if (!prod) return null;

  let ws: any = null;
  if (isSupplierItem && prod.supplier_id) {
    const supRes = await supabaseRestFetch(
      env,
      `platform_suppliers?select=id,brand_name,owner_name,logo_url,store_slug,phone_number,governorate,status&id=eq.${encodeURIComponent(String(prod.supplier_id))}&limit=1`
    );
    if (supRes && supRes.ok) {
      const rows: any = await supRes.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]) ws = rows[0];
    }
  } else {
    const wid = String(prod.workshop_id || prod.tenant_id || '').trim();
    if (wid) {
      const wsRes = await supabaseRestFetch(
        env,
        `workshops?select=id,brand_name,artist_name,logo_url,logo_data,store_slug,phone_number,governorate,country,currency,currency_symbol,store_config&id=eq.${encodeURIComponent(wid)}&limit=1`
      );
      if (wsRes && wsRes.ok) {
        const rows: any = await wsRes.json().catch(() => []);
        if (Array.isArray(rows) && rows[0]) ws = rows[0];
      }
    }
  }

  return { product: prod, workshop: ws, isSupplierItem };
}

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function resolveDynamicOgForPath(
  url: URL,
  env: CloudflareEnv
): Promise<{
  title: string;
  description: string;
  image: string;
  pageUrl: string;
  ogType?: string;
  extraHeadHtml?: string;
}> {
  const defaultTitle = 'منظومة الشمساوية';
  const defaultDesc =
    'منظومة سحابية متكاملة لفناني الحرف اليدوية والموردين لإدارة التكاليف والمخزون والمتاجر الذكية.';
  const defaultImage = `${url.origin}/og-image.jpg`;
  const pageUrl = `${url.origin}${url.pathname}`;

  // 1) Direct Product Landing Links: /product/:id or /p/:id (Guaranteed Product Photo + Price on WhatsApp & Facebook!)
  const productMatch = url.pathname.match(/^\/(product|p)\/([^/]+)/i);
  if (productMatch) {
    const rawId = productMatch[2];
    try {
      const found = await findEdgePublicProductById(env, rawId);
      if (found?.product) {
        const p = found.product;
        const ws = found.workshop;
        const brandName = String(
          ws?.brand_name || ws?.artist_name || ws?.owner_name || p.workshop_name || 'منظومة الشمساوية'
        ).trim();
        const prodTitle = String(p.product_name || p.name || 'منتج حرفي مميز').trim();
        const price = Number(p.store_price ?? p.retail_price ?? p.price ?? p.unit_price ?? 0);
        const currencySymbol = String(p.currency_symbol || ws?.currency_symbol || 'ج.م');
        const priceText = price > 0 ? ` — ${price.toLocaleString('ar-EG')} ${currencySymbol}` : '';
        const rawDesc = String(
          p.store_description ||
            p.description ||
            `مشغولة يدوية أصلية من ${brandName} على منظومة الشمساوية للفنون والأعمال اليدوية.`
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);

        const gallery = Array.isArray(p.gallery_urls)
          ? p.gallery_urls
          : Array.isArray(p.images)
          ? p.images
          : [];
        const rawImg = String(p.image_url || gallery[0] || ws?.logo_url || '').trim();
        let resolvedImage = defaultImage;
        if (/^https?:\/\//i.test(rawImg)) {
          resolvedImage = rawImg;
        } else if (rawImg.startsWith('data:image/')) {
          // Serve actual product photo via our native binary Edge OG image endpoint!
          resolvedImage = `${url.origin}/api/og-image/product/${encodeURIComponent(String(p.id || rawId))}`;
        } else if (rawImg.startsWith('/') && !rawImg.startsWith('//')) {
          resolvedImage = `${url.origin}${rawImg}`;
        }

        const canonicalUrl = `${url.origin}/product/${encodeURIComponent(String(p.id || rawId))}`;
        const productLd = JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: prodTitle,
          description: rawDesc,
          image: resolvedImage,
          brand: { '@type': 'Brand', name: brandName },
          offers: {
            '@type': 'Offer',
            priceCurrency: String(p.source_currency || ws?.currency || 'EGP'),
            price: price > 0 ? String(price) : '0',
            availability: 'https://schema.org/InStock',
            url: canonicalUrl,
          },
        }).replace(/</g, '\\u003c');

        const extraHeadHtml = [
          price > 0 ? `<meta property="product:price:amount" content="${price}" />` : '',
          price > 0
            ? `<meta property="product:price:currency" content="${escapeHtmlAttr(String(p.source_currency || ws?.currency || 'EGP'))}" />`
            : '',
          `<script type="application/ld+json">${productLd}</script>`,
        ]
          .filter(Boolean)
          .join('\n    ');

        return {
          title: `${prodTitle}${priceText} | ${brandName}`,
          description: rawDesc,
          image: resolvedImage,
          pageUrl: canonicalUrl,
          ogType: 'product',
          extraHeadHtml,
        };
      }
    } catch {
      // Graceful fallback
    }
    return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
  }

  // 1b) Modular Package Funnels, Free Calculator, Standalone AI & Markets OG Cards
  const EDGE_FUNNEL_META: Record<
    string,
    { key: string; title: string; description: string }
  > = {
    '/free-calculator': {
      key: 'standalone:free_calculator',
      title: 'حاسبة تسعير الهاند ميد المجانية | منظومة الشمساوية',
      description:
        'احسب تكلفة قطعتك اليدوية (خامات، هدر، ساعات شغل، مصاريف، وهامش ربح) واعرف سعر الجملة والقطاعي العادل فوراً بدون تسجيل.',
    },
    '/go/falcon': {
      key: 'standalone:falcon',
      title: 'صقر الشمساوية AI — صمّم بوستاتك وحلّل تسعيرك | منظومة الشمساوية',
      description:
        'ارفع صورة منتجك وخلّي صقر يصمملك بوست إعلاني جاهز بـ QR متجرك ويحلل تكاليفك في ثواني.',
    },
    '/go/shamousa': {
      key: 'standalone:shamousa',
      title: 'شموسة مديرة أعمالك الذكية | منظومة الشمساوية',
      description:
        'جرّب تتكلم مع شموسة الآن وتعرّف على أسرار إدارة ورشتك ومتجرك وباقات منظومة الشمساوية.',
    },
    '/market': {
      key: 'standalone:market',
      title: 'سوق الشمساوية | تسوّق منتجات الهاند ميد مباشرة من الورش',
      description:
        'اكتشف منتجات يدوية أصلية من فنانين وورش مصرية معتمدة واطلب مباشرة من صانع القطعة على سوق الشمساوية.',
    },
    '/suppliers-market': {
      key: 'standalone:suppliers_market',
      title: 'سوق الموردين | خامات وأدوات الهاند ميد بالجملة — منظومة الشمساوية',
      description:
        'اطلب خامات وأدوات ورشتك مباشرة من موردين معتمدين بأسعار الجملة والقطاعي.',
    },
    '/go/artisan/start': {
      key: 'artisan:core_free',
      title: 'الباقة الأساسية للفنانين وصفحتك الشخصية | منظومة الشمساوية',
      description: 'بورتفوليو احترافي مجاني للأبد + مجتمع عيلة الشمساوية للفنانين وأصحاب الورش في مصر.',
    },
    '/go/artisan/store': {
      key: 'artisan:storefront_catalog',
      title: 'متجرك الإلكتروني العالمي بـ 74 سمة | منظومة الشمساوية',
      description: 'افتح متجر ورشتك الإلكتروني في دقيقتين مع كتالوج ذكي، روابط منتجات بصورتها، و74 سمة عالمية.',
    },
    '/go/artisan/pricing': {
      key: 'artisan:production_pricing',
      title: 'باقة التصنيع والتسعير الذكي للورش | منظومة الشمساوية',
      description: 'احسب تكلفة الهاند ميد بدقة (خامات، هدر، مصنعية، ربح) واحفظ وصفاتك وتابع أوامر الشغل.',
    },
    '/go/artisan/inventory': {
      key: 'artisan:inventory_purchases',
      title: 'باقة المخازن والمشتريات للورش | منظومة الشمساوية',
      description: 'جرد خاماتك، مخزن المنتجات الجاهزة، فواتير الموردين وسوق الموردين في نظام واحد سهل.',
    },
    '/go/artisan/finance': {
      key: 'artisan:finance_crm',
      title: 'باقة الإدارة المالية والعملاء للورش | منظومة الشمساوية',
      description: 'خزائن متعددة، فواتير، أرباح صافية، وملف كامل لكل عميل في شاشة واحدة سهلة.',
    },
    '/go/artisan/team': {
      key: 'artisan:hr_pos_branches',
      title: 'باقة فريق العمل والأجور للورش | منظومة الشمساوية',
      description: 'إدارة الصنايعية والموظفين، اليوميات، السلف، والرواتب بدقة وبدون دفاتر ورقية.',
    },
    '/go/artisan/ai': {
      key: 'artisan:ai_assistants',
      title: 'باقة المساعد الذكي (صقر وشموسة AI) | منظومة الشمساوية',
      description: 'صمّم بوستاتك الإعلانية، حلل تسعيرك مع صقر، واستمتع بإرشاد شموسة الذكي لورشتك.',
    },
    '/go/supplier/start': {
      key: 'supplier:core_free',
      title: 'الباقة الأساسية للموردين والتجار | منظومة الشمساوية',
      description: 'انضم كمورد خامات معتمد وسط مجتمع الورش والفنانين في مصر مجاناً للأبد.',
    },
    '/go/supplier/store': {
      key: 'supplier:storefront_catalog',
      title: 'باقة متجر المورد وكتالوج الخامات | منظومة الشمساوية',
      description: 'متجر إلكتروني للموردين بأسعار الجملة والقطاعي وظهور مباشر في سوق الموردين B2B.',
    },
    '/go/supplier/pricing': {
      key: 'supplier:production_pricing',
      title: 'باقة التسعير المرن والدليل الموحد للموردين | منظومة الشمساوية',
      description: 'توحيد أكواد الخامات وضبط شرائح الجملة والقطاعي بدقة لموردي الخامات.',
    },
    '/go/supplier/warehouse': {
      key: 'supplier:inventory_purchases',
      title: 'باقة المخزن المركزي والمشتريات للموردين | منظومة الشمساوية',
      description: 'جرد مخازن الخامات بالوحدة الكبرى والصغرى ومتابعة التحويلات والسيولة.',
    },
    '/go/supplier/finance': {
      key: 'supplier:finance_crm',
      title: 'باقة المالية وعملاء الجملة للموردين | منظومة الشمساوية',
      description: 'خزائن متعددة، كشوف حساب الورش والآجل، وتقارير الربحية لموردي الخامات.',
    },
    '/go/supplier/pos': {
      key: 'supplier:hr_pos_branches',
      title: 'باقة الفروع وكاشير POS والموظفين للموردين | منظومة الشمساوية',
      description: 'كاشير باركود سريع POS، إدارة الفروع المتعددة، المخزن المركزي، والموظفين في نظام واحد.',
    },
    '/go/supplier/ai': {
      key: 'supplier:ai_assistants',
      title: 'باقة المساعد الذكي للموردين (صقر وشموسة AI) | منظومة الشمساوية',
      description: 'تصميم بوستات عروض الخامات وتحليل المبيعات والنواقص بالذكاء الاصطناعي.',
    },
  };

  const cleanPathname = (url.pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
  const rawRefParam = (
    url.searchParams.get('ref') ||
    url.searchParams.get('invite') ||
    url.searchParams.get('code') ||
    ''
  ).trim();
  const rawByParam = (
    url.searchParams.get('by') ||
    url.searchParams.get('from') ||
    url.searchParams.get('inviter') ||
    ''
  )
    .trim()
    .slice(0, 60);

  // Resolve inviter display name for WhatsApp/Social OG cards when ?ref= is shared without ?by=
  const resolveInviterName = async (): Promise<string> => {
    if (rawByParam) return rawByParam;
    if (!rawRefParam) return '';
    try {
      const refClean = rawRefParam.toUpperCase();
      // Check stored referral profiles in platform_settings if available
      const refRes = await supabaseRestFetch(
        env,
        `platform_settings?select=value&key=eq.referral_profiles_v1&limit=1`
      );
      if (refRes && refRes.ok) {
        const rows: any = await refRes.json().catch(() => []);
        const mapObj = Array.isArray(rows) ? rows[0]?.value : null;
        if (mapObj && typeof mapObj === 'object') {
          const allProfiles = Array.isArray(mapObj) ? mapObj : Object.values(mapObj);
          const hit = (allProfiles as any[]).find(
            (p) => String(p?.code || '').trim().toUpperCase() === refClean
          );
          if (hit?.displayName) return String(hit.displayName).trim().slice(0, 60);
        }
      }
    } catch {
      // graceful fallback
    }
    return '';
  };

  if (
    cleanPathname === '/about' ||
    cleanPathname === '/about-us' ||
    cleanPathname === '/our-story' ||
    cleanPathname === '/story'
  ) {
    let aboutTitle = 'حكاية الشمساوية — عيلة كلنا في ضهر بعض';
    let aboutDesc =
      'إحنا مش بنبني منصة... إحنا بنبني عيلة. عيلة كلنا في ضهر بعض. تعرّف على قصة الشمس كرافت وتايجوس ورؤية المهندس حسام بسيوني.';
    // WhatsApp & Facebook optimized 1200x630 JPEG (<175KB) — guaranteed instant rich preview!
    let aboutImage = `${url.origin}/assets/about/family-group-og.jpg`;

    try {
      const settingsRes = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.global_platform_config&limit=1'
      );
      if (settingsRes && settingsRes.ok) {
        const rows: any = await settingsRes.json().catch(() => []);
        const aboutOg = Array.isArray(rows) ? rows[0]?.value?.landingCms?.aboutPageConfig?.og : null;
        if (aboutOg?.title) aboutTitle = String(aboutOg.title).trim().slice(0, 95);
        if (aboutOg?.description) aboutDesc = String(aboutOg.description).trim().slice(0, 175);
        const customImg = String(aboutOg?.imageUrl || '').trim();
        if (customImg.startsWith('data:image/')) {
          aboutImage = `${url.origin}/api/og-image/about`;
        } else if (
          customImg === '/assets/about/family-group-og.png' ||
          customImg.endsWith('/assets/about/family-group-og.png') ||
          customImg === '/og-image.jpg' ||
          customImg.endsWith('/og-image.jpg')
        ) {
          // Auto-upgrade oversized 2.5MB PNG or generic fallback to the WhatsApp-optimized 170KB JPEG!
          aboutImage = `${url.origin}/assets/about/family-group-og.jpg`;
        } else if (/^https?:\/\//i.test(customImg)) {
          aboutImage = customImg;
        } else if (customImg.startsWith('/') && !customImg.startsWith('//')) {
          aboutImage = `${url.origin}${customImg}`;
        }
      }
    } catch {
      // graceful fallback
    }

    const inviterName = await resolveInviterName();
    if (inviterName) {
      aboutTitle = `يشرفني أنا ${inviterName} من عيلة الشمساوية | حكاية الشمساوية`;
      aboutDesc = `أنا في انتظارك تتعرف على حكاية عيلة الشمساوية وتنضم معانا — كلنا في ضهر بعض. ${aboutDesc}`.slice(
        0,
        180
      );
    } else if (rawRefParam) {
      aboutTitle = `يشرفنا انضمامك لعيلة الشمساوية | حكاية الشمساوية`;
    }

    return {
      title: aboutTitle,
      description: aboutDesc,
      image: aboutImage,
      pageUrl: `${url.origin}/about${url.search || ''}`,
    };
  }

  const matchedFunnel = EDGE_FUNNEL_META[cleanPathname];
  if (matchedFunnel) {
    let finalTitle = matchedFunnel.title;
    let finalDesc = matchedFunnel.description;
    let finalImage = defaultImage;
    try {
      const settingsRes = await supabaseRestFetch(
        env,
        'platform_settings?select=value&key=eq.global_platform_config&limit=1'
      );
      if (settingsRes && settingsRes.ok) {
        const rows: any = await settingsRes.json().catch(() => []);
        const pkgCfg = Array.isArray(rows) ? rows[0]?.value?.subscriptionPackagesConfig : null;
        if (pkgCfg) {
          let ov: any = null;
          if (matchedFunnel.key.startsWith('standalone:')) {
            ov = pkgCfg.standaloneFunnels?.[matchedFunnel.key.slice('standalone:'.length)];
          } else {
            const [rPart, pId] = matchedFunnel.key.split(':');
            const pkgOv = pkgCfg.packages?.[pId];
            ov = rPart === 'supplier' ? pkgOv?.landingSupplier : pkgOv?.landingArtisan;
          }
          if (ov?.headlineAr) finalTitle = `${String(ov.headlineAr).trim().slice(0, 75)} | منظومة الشمساوية`;
          if (ov?.subheadlineAr) finalDesc = String(ov.subheadlineAr).trim().slice(0, 165);
          const customImg = String(ov?.ogImageUrl || ov?.heroImageUrl || '').trim();
          if (customImg.startsWith('data:image/')) {
            finalImage = `${url.origin}/api/og-image/funnel/${encodeURIComponent(matchedFunnel.key)}`;
          } else if (/^https?:\/\//i.test(customImg)) {
            finalImage = customImg;
          } else if (customImg.startsWith('/') && !customImg.startsWith('//')) {
            finalImage = `${url.origin}${customImg}`;
          }
        }
      }
    } catch {
      // graceful fallback
    }

    const shortPkgName = finalTitle.split('|')[0].trim();
    const inviterName = await resolveInviterName();
    if (inviterName) {
      finalTitle = `يشرفني أنا ${inviterName} من عيلة الشمساوية | ${shortPkgName}`.slice(0, 110);
      finalDesc = `أنا في انتظارك تنضم معانا وتستفيد من ${shortPkgName} — ${finalDesc}`.slice(0, 180);
    } else if (rawRefParam) {
      finalTitle = `يشرفني كعضو في عيلة الشمساوية انضمامك | ${shortPkgName}`.slice(0, 110);
      finalDesc = `في انتظارك تنضم معانا في عيلة الشمساوية — ${finalDesc}`.slice(0, 180);
    } else {
      finalTitle = `يشرفنا انضمامك لـ ${shortPkgName} | منظومة الشمساوية`.slice(0, 110);
    }

    return {
      title: finalTitle,
      description: finalDesc,
      image: finalImage,
      pageUrl: `${url.origin}${cleanPathname}${url.search || ''}`,
    };
  }

  // 2) Detect Member Personal Profile links: /u/:slug, /profile/:slug, /member/:slug
  const memberMatch = url.pathname.match(/^\/(u|profile|member)\/([^/]+)/i);
  if (memberMatch) {
    let rawMemberSlug = memberMatch[2];
    try {
      rawMemberSlug = decodeURIComponent(rawMemberSlug);
    } catch {}
    const memberSlug = rawMemberSlug.trim();
    if (memberSlug) {
      try {
        const resolved = await buildEdgeResolvedMemberProfile(env, memberSlug, null);
        if (resolved) {
          const publicView = applyEdgeVisibilityFilter(resolved, 'customers');
          const displayName = String(publicView.displayName || resolved.displayName || '').trim();
          const brandName = String(publicView.brandName || resolved.brandName || '').trim();
          const titleName =
            displayName && brandName && displayName !== brandName
              ? `${displayName} — ${brandName}`
              : displayName || brandName || 'عضو عيلة الشمساوية';
          const rawDesc = String(publicView.bioHeadline || publicView.storyText || '').trim();
          const finalDesc = rawDesc
            ? rawDesc.slice(0, 165)
            : `الصفحة الشخصية ومعرض أعمال ${titleName} في عيلة الشمساوية للحرفيين والمبدعين.`;
          const hasMemberPhoto = Boolean(publicView.personalAvatar || resolved.brandLogo);
          const memberOgImg = hasMemberPhoto
            ? `${url.origin}/api/og-image/member/${encodeURIComponent(memberSlug)}`
            : defaultImage;
          return {
            title: `${titleName} | عيلة الشمساوية`,
            description: finalDesc,
            image: memberOgImg,
            pageUrl,
          };
        }
      } catch {}
    }
    return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
  }

  // 3) Detect workshop / catalog / supplier public store links: /s/:slug, /w/:slug, /store/:slug, /catalog/:slug, /artist/:slug, /supplier/:slug, /supplier-store/:slug OR ?store=:slug / ?s=:slug
  const storeMatch = url.pathname.match(/^\/(s|w|store|catalog|artist|supplier|supplier-store)\/([^/]+)/i);
  const queryStoreSlug = String(
    url.searchParams.get('store') ||
      url.searchParams.get('s') ||
      url.searchParams.get('workshop') ||
      url.searchParams.get('supplier') ||
      ''
  ).trim();
  if (!storeMatch && !queryStoreSlug) {
    return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
  }

  const prefix = storeMatch
    ? storeMatch[1].toLowerCase()
    : url.searchParams.get('supplier')
    ? 'supplier'
    : 'store';
  let rawSlug = storeMatch ? storeMatch[2] : queryStoreSlug;
  try {
    rawSlug = decodeURIComponent(rawSlug);
  } catch {}
  const slug = sanitizeSlug(rawSlug) || rawSlug.trim();
  if (!slug) {
    return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
  }

  try {
    const isSupplier = prefix === 'supplier' || prefix === 'supplier-store';
    const isCatalog = prefix === 'catalog';
    const row = isSupplier
      ? await findEdgeSupplierBySlug(env, slug)
      : await findEdgeWorkshopBySlug(env, slug);

    if (row && row.status !== 'banned') {
      const name = String(row.brand_name || row.artist_name || row.owner_name || '').trim();
      const sc = row.store_config && typeof row.store_config === 'object' ? row.store_config : {};
      const logoFingerprint = String(
        sc?.logoArUrl || sc?.logoUrl || row.logo_data || row.logo_url || ''
      );
      const vSeed = `${row.updated_at || sc.updatedAt || ''}-${logoFingerprint.length}-${logoFingerprint.slice(-12)}`;
      let vHash = 0;
      for (let i = 0; i < vSeed.length; i++) {
        vHash = (vHash * 31 + vSeed.charCodeAt(i)) >>> 0;
      }
      const verParam = `v=${vHash.toString(36)}`;
      // Always serve via our Edge binary OG image endpoint with a cache-buster so WhatsApp shows the store's real logo!
      const ogImageUrl = `${url.origin}/api/og-image/store/${encodeURIComponent(slug)}?${
        isSupplier ? `kind=supplier&${verParam}` : verParam
      }`;

      const customDesc = String(sc.tagline || sc.description || sc.artistStory || '').trim();
      if (name) {
        const title = isSupplier
          ? `${name} | مورد معتمد في منظومة الشمساوية`
          : isCatalog
          ? `كتالوج ${name} | منظومة الشمساوية`
          : `متجر ${name} | منظومة الشمساوية`;
        const description = customDesc
          ? customDesc.slice(0, 165)
          : isSupplier
          ? `تصفح خامات وأسعار ${name} على منظومة الشمساوية للموردين والورش.`
          : isCatalog
          ? `تصفح كتالوج ومشغولات ${name} اليدوية مباشرة من الورشة.`
          : `تصفح أحدث المشغولات اليدوية من متجر ${name} على منظومة الشمساوية.`;
        return {
          title,
          description,
          image: ogImageUrl,
          pageUrl,
        };
      }
    }
  } catch {
    // Graceful default OG fallback
  }

  return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
}

async function serveEdgeAssetWithFreshnessAndOg(
  request: Request,
  url: URL,
  env: CloudflareEnv
): Promise<Response> {
  // Ultra-short convenience shortcut: /m -> /market
  if (url.pathname === '/m') {
    return Response.redirect(`${url.origin}/market`, 302);
  }

  const pathname = url.pathname.toLowerCase();
  const isPwaCoreFile =
    pathname === '/manifest.webmanifest' ||
    pathname === '/manifest.json' ||
    pathname === '/sw.js' ||
    pathname === '/sw-push.js' ||
    pathname === '/registersw.js' ||
    /^\/workbox-[a-z0-9._-]+\.js$/i.test(pathname);
  const looksLikeStaticAsset =
    isPwaCoreFile || (/\.[a-z0-9]{2,16}$/i.test(pathname) && !pathname.endsWith('.html'));

  // Direct zero-redirect SPA HTML fetch for all extensionless app routes (/about, /go/*, /market, /product/*, etc.)
  // Guarantees HTTP 200 OK with ZERO 301/307/308 redirects from Cloudflare Assets!
  let assetRes: Response;
  if (!looksLikeStaticAsset) {
    assetRes = await env.ASSETS.fetch(new Request(`${url.origin}/index.html`, { method: 'GET' }));
  } else {
    assetRes = await env.ASSETS.fetch(request);
  }
  let contentType = (assetRes.headers.get('Content-Type') || '').toLowerCase();

  // Belt-and-suspenders SPA fallback
  if (!looksLikeStaticAsset && (assetRes.status === 404 || !contentType.includes('text/html'))) {
    const indexReq = new Request(`${url.origin}/index.html`, { method: 'GET' });
    const indexRes = await env.ASSETS.fetch(indexReq);
    if (indexRes && indexRes.ok) {
      assetRes = indexRes;
      contentType = (assetRes.headers.get('Content-Type') || 'text/html; charset=utf-8').toLowerCase();
    }
  }

  // Never let browser or edge CDN cache Service Worker or Manifest across deploys,
  // and enforce exact MIME types so Android & Windows Chrome recognize true PWA installability.
  if (isPwaCoreFile) {
    const headers = new Headers(assetRes.headers);
    if (pathname === '/manifest.webmanifest' || pathname === '/manifest.json') {
      headers.set('Content-Type', 'application/manifest+json; charset=utf-8');
    } else if (pathname.endsWith('.js')) {
      headers.set('Content-Type', 'application/javascript; charset=utf-8');
      headers.set('Service-Worker-Allowed', '/');
    }
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('Pragma', 'no-cache');
    return applySecurityHeaders(
      new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      })
    );
  }

  // For HTML responses: enforce instant zero-stale caching + inject dynamic OG for social/SEO crawlers only.
  // Real human browsers get immediate edge HTML (<20ms) without blocking on Supabase OG queries.
  if (contentType.includes('text/html')) {
    const html = await assetRes.text();
    const ua = request.headers.get('User-Agent') || '';
    const isSocialOrSeoBot =
      /whatsapp|facebookexternalhit|facebot|meta-externalagent|twitterbot|telegrambot|linkedinbot|discordbot|slackbot|pinterest|googlebot|bingbot|applebot|yandex|duckduckbot|embedly|vkshare|skypeuripreview|crawler|spider|preview|lighthouse|okhttp|dalvik|cfnetwork|applecoremedia|viber|line\/|snapchat|kakaotalk|signal|zalo|messenger|curl|wget|python|axios|got|headless/i.test(
        ua
      );

    let updatedHtml = html.replace(/https:\/\/alshamsawya\.egcraft\.workers\.dev/gi, url.origin);

    const forceOg = url.searchParams.get('og') === '1';

    if (isSocialOrSeoBot || forceOg) {
      const og = await resolveDynamicOgForPath(url, env);
      const defaultImage = `${url.origin}/og-image.jpg`;
      const isCustomOgImage = og.image !== defaultImage;
      const safeTitle = escapeHtmlAttr(og.title);
      const safeDesc = escapeHtmlAttr(og.description);
      const safeImg = escapeHtmlAttr(og.image);
      const safeUrl = escapeHtmlAttr(og.pageUrl);
      const safeType = escapeHtmlAttr(og.ogType || 'website');
      const inferredMime = /\.png(?:\?|$)/i.test(og.image)
        ? 'image/png'
        : /\.webp(?:\?|$)/i.test(og.image)
        ? 'image/webp'
        : 'image/jpeg';

      updatedHtml = updatedHtml
        .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
        .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
        .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${safeUrl}" />`)
        .replace(/<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${safeType}" />`)
        .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${safeUrl}" />`)
        .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
        .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
        .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${safeImg}" />`)
        .replace(/<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:secure_url" content="${safeImg}" />`)
        .replace(/<meta\s+itemprop="image"\s+content="[^"]*"\s*\/?>/i, `<meta itemprop="image" content="${safeImg}" />`)
        .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
        .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
        .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImg}" />`);

      if (isCustomOgImage || og.ogType === 'product') {
        // Strip ALL secondary default og:image tags (og-image-square.jpg & og-image-vertical.jpg)
        // so WhatsApp, Facebook, Telegram, and X ALWAYS display ONLY this page's dedicated OG photo!
        let emittedPrimary = false;
        updatedHtml = updatedHtml.replace(
          /<meta\s+property="og:image(?::(?:secure_url|width|height|type|alt))?"[^>]*>\s*/gi,
          (tag) => {
            if (/property="og:image"/i.test(tag) && !emittedPrimary) {
              emittedPrimary = true;
              return (
                `<meta property="og:image" content="${safeImg}" />\n` +
                `    <meta property="og:image:secure_url" content="${safeImg}" />\n` +
                `    <meta property="og:image:type" content="${inferredMime}" />\n` +
                `    <meta property="og:image:width" content="1200" />\n` +
                `    <meta property="og:image:height" content="630" />\n` +
                `    <meta property="og:image:alt" content="${safeTitle}" />\n    `
              );
            }
            return '';
          }
        );

        // Keep JSON-LD WebApplication image aligned with this route's dedicated OG photo too
        updatedHtml = updatedHtml.replace(
          /"image"\s*:\s*"[^"]*\/og-image\.jpg"/i,
          `"image": "${og.image.replace(/"/g, '\\"')}"`
        );
      }

      if (og.extraHeadHtml) {
        updatedHtml = updatedHtml.replace('</head>', `    ${og.extraHeadHtml}\n  </head>`);
      }
    }

    const headers = new Headers(assetRes.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('Pragma', 'no-cache');
    headers.delete('Content-Length');

    return applySecurityHeaders(
      new Response(updatedHtml, {
        status: 200,
        statusText: 'OK',
        headers,
      })
    );
  }

  // Immutable long-term caching for Vite content-hashed static bundles (/assets/*)
  if (pathname.startsWith('/assets/') && assetRes.ok) {
    const headers = new Headers(assetRes.headers);
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return applySecurityHeaders(
      new Response(assetRes.body, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      })
    );
  }

  return applySecurityHeaders(assetRes);
}

export default {
  async fetch(request: Request, env: CloudflareEnv, ctx?: EdgeExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    // Android Digital Asset Links (TWA / Standalone Android APK readiness)
    if (url.pathname === '/.well-known/assetlinks.json' && request.method === 'GET') {
      const pkg = String(env.ANDROID_TWA_PACKAGE_NAME || 'dev.alshamsawya.app').trim();
      const sha256 = String(env.ANDROID_TWA_SHA256 || '').trim();
      const payload = sha256
        ? [
            {
              relation: ['delegate_permission/common.handle_all_urls'],
              target: {
                namespace: 'android_app',
                package_name: pkg,
                sha256_cert_fingerprints: [sha256],
              },
            },
          ]
        : [];
      return new Response(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }

    const isApiOrWs =
      url.pathname === '/api' ||
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/ws/');

    if (isApiOrWs) {
      // Only proxy if BACKEND_API_ORIGIN is explicitly set to a DIFFERENT external server
      const externalBackend = resolveExternalBackendOrigin(env.BACKEND_API_ORIGIN, url.host);
      if (externalBackend) {
        const targetUrl = `${externalBackend}${url.pathname}${url.search}`;
        const forwardedHeaders = new Headers(request.headers);
        forwardedHeaders.set('X-Forwarded-Host', url.host);
        forwardedHeaders.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
        forwardedHeaders.delete('host');

        const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
        const proxyRequest = new Request(targetUrl, {
          method: request.method,
          headers: forwardedHeaders,
          body: hasBody ? request.body : undefined,
          redirect: 'manual',
        });

        const upstreamRes = await fetch(proxyRequest);
        return applyApiCorsHeaders(applySecurityHeaders(upstreamRes), request);
      }

      // Run natively on Cloudflare Edge using Variables & Secrets configured in Cloudflare Workers!
      const edgeRes = await handleNativeEdgeApi(request, url, env, ctx);
      return applyApiCorsHeaders(applySecurityHeaders(edgeRes), request);
    }

    // Serve SPA, Service Worker & dynamic OpenGraph HTML directly from Cloudflare edge
    return serveEdgeAssetWithFreshnessAndOg(request, url, env);
  },
};

// ============================================================================
// Native Pure Web Crypto RFC 8291 (aes128gcm) + RFC 8292 (VAPID ES256) Engine
// Zero external dependencies, zero DB schema changes (stored in platform_settings)
// ============================================================================

interface StoredVapidKeys {
  publicKey: string;
  privateJwk: JsonWebKey;
  subject: string;
  createdAt?: string;
}

interface StoredPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  workshopId?: string;
  email?: string;
  isSuperAdmin?: boolean;
  userAgent?: string;
  updatedAt: string;
}

let cachedVapidKeys: StoredVapidKeys | null = null;

function toStrictBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy.buffer;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function concatUint8Arrays(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, arr) => sum + arr.byteLength, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.byteLength;
  }
  return out;
}

async function hmacSha256(keyBytes: Uint8Array, dataBytes: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    toStrictBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, toStrictBuffer(dataBytes));
  return new Uint8Array(sig);
}

async function getOrCreateVapidKeys(env: CloudflareEnv): Promise<StoredVapidKeys | null> {
  // 1. Optional Worker Secrets override
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK) {
    try {
      const privateJwk = JSON.parse(env.VAPID_PRIVATE_JWK) as JsonWebKey;
      return {
        publicKey: env.VAPID_PUBLIC_KEY.trim(),
        privateJwk,
        subject: env.VAPID_SUBJECT?.trim() || 'mailto:hmb.top.tube@gmail.com',
      };
    } catch {}
  }

  if (cachedVapidKeys) return cachedVapidKeys;

  // 2. Read persistent VAPID keys from secret_web_push_vapid_keys_v1 (with seamless legacy fallback + auto-migrate)
  try {
    let val = await readSecretSetting(env, 'secret_web_push_vapid_keys_v1');
    if (!val?.publicKey || !val?.privateJwk?.d) {
      const legacyVal = await readSecretSetting(env, 'web_push_vapid_keys_v1');
      if (legacyVal?.publicKey && legacyVal?.privateJwk?.d) {
        val = legacyVal;
        await writeSecretSetting(env, 'secret_web_push_vapid_keys_v1', legacyVal).catch(() => {});
      }
    }
    if (val?.publicKey && val?.privateJwk?.d) {
      cachedVapidKeys = {
        publicKey: String(val.publicKey),
        privateJwk: val.privateJwk as JsonWebKey,
        subject: String(val.subject || 'mailto:hmb.top.tube@gmail.com'),
        createdAt: val.createdAt,
      };
      return cachedVapidKeys;
    }
  } catch {}

  // 3. First-time auto-generation (ECDSA P-256) & persist strictly to secret_web_push_vapid_keys_v1
  try {
    const keyPair = (await crypto.subtle.generateKey(
      { name: 'ECDSA', namedCurve: 'P-256' },
      true,
      ['sign', 'verify']
    )) as CryptoKeyPair;

    const rawPub = new Uint8Array(await crypto.subtle.exportKey('raw', keyPair.publicKey));
    const privateJwk = (await crypto.subtle.exportKey('jwk', keyPair.privateKey)) as JsonWebKey;
    const generated: StoredVapidKeys = {
      publicKey: bytesToBase64Url(rawPub),
      privateJwk,
      subject: env.VAPID_SUBJECT?.trim() || 'mailto:hmb.top.tube@gmail.com',
      createdAt: new Date().toISOString(),
    };

    await writeSecretSetting(env, 'secret_web_push_vapid_keys_v1', generated);

    cachedVapidKeys = generated;
    return generated;
  } catch {
    return null;
  }
}

async function readStoredPushSubscriptions(env: CloudflareEnv): Promise<StoredPushSubscription[]> {
  try {
    const secVal = await readSecretSetting(env, 'secret_web_push_subscriptions_v1');
    if (Array.isArray(secVal?.subscriptions)) {
      return secVal.subscriptions;
    }
    // Seamless fallback & auto-migrate from legacy key so zero existing devices break
    const legacyVal = await readSecretSetting(env, 'web_push_subscriptions_v1');
    if (Array.isArray(legacyVal?.subscriptions)) {
      await writeSecretSetting(env, 'secret_web_push_subscriptions_v1', {
        subscriptions: legacyVal.subscriptions,
        updatedAt: new Date().toISOString(),
      }).catch(() => {});
      return legacyVal.subscriptions;
    }
    return [];
  } catch {
    return [];
  }
}

async function writeStoredPushSubscriptions(
  env: CloudflareEnv,
  subscriptions: StoredPushSubscription[]
): Promise<void> {
  // Keep latest 500 active devices cleanly under secret_* key
  const trimmed = subscriptions.slice(-500);
  await writeSecretSetting(env, 'secret_web_push_subscriptions_v1', {
    subscriptions: trimmed,
    updatedAt: new Date().toISOString(),
  });
}

async function upsertPushSubscription(
  env: CloudflareEnv,
  sub: StoredPushSubscription
): Promise<number> {
  const list = await readStoredPushSubscriptions(env);
  const filtered = list.filter((item) => item && item.endpoint !== sub.endpoint);
  filtered.push(sub);
  await writeStoredPushSubscriptions(env, filtered);
  return filtered.length;
}

async function removePushSubscriptionsByEndpoints(
  env: CloudflareEnv,
  endpoints: string[]
): Promise<void> {
  if (!endpoints.length) return;
  const dead = new Set(endpoints);
  const list = await readStoredPushSubscriptions(env);
  const next = list.filter((item) => item && !dead.has(item.endpoint));
  if (next.length !== list.length) {
    await writeStoredPushSubscriptions(env, next);
  }
}

async function buildVapidAuthHeader(endpoint: string, vapid: StoredVapidKeys): Promise<string> {
  const endpointUrl = new URL(endpoint);
  const aud = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const encoder = new TextEncoder();

  const headerB64 = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const payloadB64 = bytesToBase64Url(
    encoder.encode(JSON.stringify({ aud, exp, sub: vapid.subject || 'mailto:hmb.top.tube@gmail.com' }))
  );
  const signingInput = encoder.encode(`${headerB64}.${payloadB64}`);

  const signingKey = await crypto.subtle.importKey(
    'jwk',
    vapid.privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signingKey, toStrictBuffer(signingInput))
  );
  const jwt = `${headerB64}.${payloadB64}.${bytesToBase64Url(signature)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

async function encryptWebPushPayload(
  plaintextStr: string,
  userPublicKeyB64: string,
  userAuthB64: string
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const plaintext = encoder.encode(plaintextStr);
  const uaPublicBytes = base64UrlToBytes(userPublicKeyB64);
  const authSecretBytes = base64UrlToBytes(userAuthB64);

  // Ephemeral ECDH P-256 keypair (Application Server)
  const asKeyPair = (await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  )) as CryptoKeyPair;

  const asPublicBytes = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey));
  const uaPublicKey = await crypto.subtle.importKey(
    'raw',
    toStrictBuffer(uaPublicBytes),
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaPublicKey }, asKeyPair.privateKey, 256)
  );

  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);

  // RFC 8291 Section 3.3: IKM derivation
  const prkKey = await hmacSha256(authSecretBytes, ecdhSecret);
  const keyInfo = concatUint8Arrays(
    encoder.encode('WebPush: info\0'),
    uaPublicBytes,
    asPublicBytes,
    new Uint8Array([1])
  );
  const ikm = await hmacSha256(prkKey, keyInfo);

  // RFC 8188 Section 2.2 / 2.3: CEK (16 bytes) & Nonce (12 bytes)
  const prk = await hmacSha256(salt, ikm);
  const cekFull = await hmacSha256(
    prk,
    concatUint8Arrays(encoder.encode('Content-Encoding: aes128gcm\0'), new Uint8Array([1]))
  );
  const cek = cekFull.slice(0, 16);

  const nonceFull = await hmacSha256(
    prk,
    concatUint8Arrays(encoder.encode('Content-Encoding: nonce\0'), new Uint8Array([1]))
  );
  const nonce = nonceFull.slice(0, 12);

  // Pad with final record delimiter 0x02
  const paddedPlaintext = concatUint8Arrays(plaintext, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', toStrictBuffer(cek), 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: toStrictBuffer(nonce), tagLength: 128 },
      aesKey,
      toStrictBuffer(paddedPlaintext)
    )
  );

  // RFC 8188 Header: salt(16) || rs(4, 4096 BE) || idlen(1, 65) || asPublic(65)
  const recordHeader = new Uint8Array(new ArrayBuffer(5));
  const dv = new DataView(recordHeader.buffer);
  dv.setUint32(0, 4096, false);
  dv.setUint8(4, asPublicBytes.byteLength);

  return concatUint8Arrays(salt, recordHeader, asPublicBytes, ciphertext);
}

async function sendWebPushToTargets(
  env: CloudflareEnv,
  target: { workshopId?: string; email?: string; isSuperAdmin?: boolean; endpoint?: string },
  payload: {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    url?: string;
    tag?: string;
    kind?: string;
  }
): Promise<{ sent: number; failed: number; matched: number }> {
  const vapid = await getOrCreateVapidKeys(env);
  if (!vapid) return { sent: 0, failed: 0, matched: 0 };

  const allSubs = await readStoredPushSubscriptions(env);
  if (!allSubs.length) return { sent: 0, failed: 0, matched: 0 };

  const targetWorkshop = String(target.workshopId || '').trim();
  const targetEmail = String(target.email || '').trim().toLowerCase();
  const targetEndpoint = String(target.endpoint || '').trim();

  const matchedSubs = allSubs.filter((sub) => {
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return false;
    if (targetEndpoint && sub.endpoint === targetEndpoint) return true;
    if (targetWorkshop && sub.workshopId && sub.workshopId === targetWorkshop) return true;
    if (targetEmail && sub.email && sub.email.toLowerCase() === targetEmail) return true;
    if (target.isSuperAdmin && sub.isSuperAdmin) return true;
    return false;
  });

  if (!matchedSubs.length) return { sent: 0, failed: 0, matched: 0 };

  const payloadJson = JSON.stringify(payload);
  const deadEndpoints: string[] = [];
  let sent = 0;
  let failed = 0;

  await Promise.all(
    matchedSubs.map(async (sub) => {
      try {
        const encryptedBody = await encryptWebPushPayload(payloadJson, sub.keys.p256dh, sub.keys.auth);
        const authHeader = await buildVapidAuthHeader(sub.endpoint, vapid);
        const topic = String(payload.tag || '')
          .replace(/[^A-Za-z0-9_-]/g, '')
          .slice(0, 32);

        const headers: Record<string, string> = {
          Authorization: authHeader,
          'Content-Type': 'application/octet-stream',
          'Content-Encoding': 'aes128gcm',
          TTL: '86400',
          Urgency: 'high',
        };
        if (topic) headers.Topic = topic;

        const pushRes = await fetch(sub.endpoint, {
          method: 'POST',
          headers,
          body: toStrictBuffer(encryptedBody),
        });

        if (pushRes.status >= 200 && pushRes.status < 300) {
          sent += 1;
        } else {
          failed += 1;
          if (pushRes.status === 404 || pushRes.status === 410) {
            deadEndpoints.push(sub.endpoint);
          }
        }
      } catch {
        failed += 1;
      }
    })
  );

  if (deadEndpoints.length > 0) {
    await removePushSubscriptionsByEndpoints(env, deadEndpoints).catch(() => {});
  }

  return { sent, failed, matched: matchedSubs.length };
}

// ============================================================================
// Native Edge Unified Materials Engine (Supabase REST + Seeded 401+ Registry)
// ============================================================================

const EDGE_GLOBAL_PRICING_MEMBER_ID = '__global_market__';

function edgeSanitizePositivePrice(val: any): number | undefined {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return num >= 50 ? Math.round(num) : Number(num.toFixed(2));
}

function edgeSanitizeBrandPricesMap(raw: any): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw)) {
    const cleanKey = String(k || '').trim();
    const p = edgeSanitizePositivePrice(v);
    if (cleanKey && p !== undefined) {
      out[cleanKey] = p;
    }
  }
  return out;
}

function edgeExtractGlobalPricingAndObsCounts(customizations: MemberMaterialCustomization[]) {
  const globalMap = new Map<string, Record<string, any>>();
  const obsCounts = new Map<string, number>();
  for (const c of customizations) {
    const code = String(c.masterCode || '').toUpperCase();
    if (!code) continue;
    const ov = c.bridgeOverrides || {};
    if (c.memberId === EDGE_GLOBAL_PRICING_MEMBER_ID) {
      globalMap.set(code, ov);
    } else {
      const hasBase = edgeSanitizePositivePrice((ov as any).personalBasePrice) !== undefined;
      const hasBrands = Object.keys(edgeSanitizeBrandPricesMap((ov as any).personalBrandPrices)).length > 0;
      if (hasBase || hasBrands) {
        obsCounts.set(code, (obsCounts.get(code) || 0) + 1);
      }
    }
  }
  return { globalMap, obsCounts };
}

function edgeHydrateMasterPricing(
  master: UnifiedMaterialMaster,
  globalOv?: Record<string, any>,
  obsCount?: number
): UnifiedMaterialMaster {
  const defaultBase = getDefaultMarketBasePrice(master);
  const ovBase = edgeSanitizePositivePrice(globalOv?.marketBasePrice);
  const masterBase = edgeSanitizePositivePrice(master.marketBasePrice);
  const effectiveBase = ovBase ?? masterBase ?? defaultBase;

  const defaultBrands = getDefaultBrandPrices(master, effectiveBase);
  const masterBrands = edgeSanitizeBrandPricesMap(master.brandPrices);
  const ovBrands = edgeSanitizeBrandPricesMap(globalOv?.brandPrices);
  const mergedBrands: Record<string, number> = {
    ...defaultBrands,
    ...masterBrands,
    ...ovBrands,
  };

  const priceSource =
    (globalOv?.priceSource as UnifiedMaterialMaster['priceSource']) ||
    master.priceSource ||
    'seeded_market';

  return {
    ...master,
    marketBasePrice: effectiveBase,
    brandPrices: mergedBrands,
    priceSource,
    priceLastUpdatedAt: globalOv?.priceLastUpdatedAt || master.priceLastUpdatedAt,
    priceObservationsCount:
      typeof obsCount === 'number' && obsCount > 0 ? obsCount : master.priceObservationsCount || 0,
  };
}

function edgeRowToMaster(r: any): UnifiedMaterialMaster {
  return {
    code: String(r.code),
    prefix: String(r.prefix) as UnifiedCategoryPrefix,
    seqNum: Number(r.seq_num || 0),
    canonicalName: String(r.canonical_name || ''),
    unitChain: r.unit_chain || 'ل1',
    unitNote: r.unit_note || undefined,
    bridgeFields: Array.isArray(r.bridge_fields) ? r.bridge_fields : [],
    specFields: Array.isArray(r.spec_fields) ? r.spec_fields : [],
    artistAliases: Array.isArray(r.artist_aliases) ? r.artist_aliases : [],
    supplierAliases: Array.isArray(r.supplier_aliases) ? r.supplier_aliases : [],
    defaultBrands: Array.isArray(r.default_brands) ? r.default_brands : [],
    workshopTags: Array.isArray(r.workshop_tags) ? r.workshop_tags : [],
    safetyNote: r.safety_note || undefined,
    isAssetOnly: Boolean(r.is_asset_only),
    isAddedForEquations: Boolean(r.is_added_for_equations),
    marketBasePrice: edgeSanitizePositivePrice(r.market_base_price),
    brandPrices: r.brand_prices && typeof r.brand_prices === 'object' ? edgeSanitizeBrandPricesMap(r.brand_prices) : undefined,
    priceSource:
      r.price_source === 'super_admin' || r.price_source === 'auto_average' || r.price_source === 'seeded_market'
        ? r.price_source
        : undefined,
    priceLastUpdatedAt: r.price_last_updated_at || undefined,
    priceObservationsCount: Number(r.price_observations_count || 0) || undefined,
    status: (r.status || 'active') as any,
    reviewStatus: (r.review_status || 'approved') as any,
    createdByRole: (r.created_by_role || 'system') as any,
    createdById: r.created_by_id || undefined,
    createdByName: r.created_by_name || undefined,
    archiveReason: r.archive_reason || undefined,
    createdAt: r.created_at || undefined,
    updatedAt: r.updated_at || undefined,
  };
}

function edgeMasterToRow(master: UnifiedMaterialMaster, includePricingCols = false) {
  const row: Record<string, any> = {
    code: master.code,
    prefix: master.prefix,
    seq_num: master.seqNum,
    canonical_name: master.canonicalName,
    unit_chain: master.unitChain,
    unit_note: master.unitNote || '',
    bridge_fields: Array.isArray(master.bridgeFields) ? master.bridgeFields : [],
    spec_fields: Array.isArray(master.specFields) ? master.specFields : [],
    artist_aliases: Array.isArray(master.artistAliases) ? master.artistAliases : [],
    supplier_aliases: Array.isArray(master.supplierAliases) ? master.supplierAliases : [],
    default_brands: Array.isArray(master.defaultBrands) ? master.defaultBrands : [],
    workshop_tags: Array.isArray(master.workshopTags) ? master.workshopTags : [],
    safety_note: master.safetyNote || '',
    is_asset_only: Boolean(master.isAssetOnly),
    is_added_for_equations: Boolean(master.isAddedForEquations),
    status: master.status || 'active',
    review_status: master.reviewStatus || 'approved',
    created_by_role: master.createdByRole || 'system',
    created_by_id: master.createdById || '',
    created_by_name: master.createdByName || '',
    archive_reason: master.archiveReason || '',
    updated_at: master.updatedAt || new Date().toISOString(),
  };
  if (includePricingCols) {
    row.market_base_price = Number(master.marketBasePrice || 0);
    row.brand_prices = master.brandPrices && typeof master.brandPrices === 'object' ? master.brandPrices : {};
    row.price_source = master.priceSource || 'seeded_market';
    row.price_last_updated_at = master.priceLastUpdatedAt || null;
    row.price_observations_count = Number(master.priceObservationsCount || 0);
  }
  return row;
}

function edgeRowToSpec(r: any): UnifiedMaterialSpec {
  return {
    specCode: String(r.spec_code),
    masterCode: String(r.master_code),
    specIndex: Number(r.spec_index || 1),
    label: String(r.label || ''),
    thicknessMm: r.thickness_mm !== null && r.thickness_mm !== undefined ? Number(r.thickness_mm) : undefined,
    plies: r.plies !== null && r.plies !== undefined ? Number(r.plies) : undefined,
    sizeLabel: r.size_label || undefined,
    color: r.color || undefined,
    origin: r.origin || undefined,
    bridgeValues: r.bridge_values && typeof r.bridge_values === 'object' ? r.bridge_values : {},
    status: (r.status || 'active') as any,
    reviewStatus: (r.review_status || 'approved') as any,
    createdByRole: (r.created_by_role || 'system') as any,
    createdById: r.created_by_id || undefined,
    createdByName: r.created_by_name || undefined,
    createdAt: r.created_at || undefined,
  };
}

function edgeSpecToRow(spec: UnifiedMaterialSpec) {
  return {
    spec_code: spec.specCode,
    master_code: spec.masterCode,
    spec_index: spec.specIndex,
    label: spec.label,
    thickness_mm: spec.thicknessMm ?? null,
    plies: spec.plies ?? null,
    size_label: spec.sizeLabel || '',
    color: spec.color || '',
    origin: spec.origin || '',
    bridge_values: spec.bridgeValues || {},
    status: spec.status || 'active',
    review_status: spec.reviewStatus || 'approved',
    created_by_role: spec.createdByRole || 'system',
    created_by_id: spec.createdById || '',
    created_by_name: spec.createdByName || '',
    updated_at: new Date().toISOString(),
  };
}

function edgeRowToAlias(r: any): UnifiedMaterialAlias {
  return {
    aliasCode: String(r.alias_code),
    targetCode: String(r.target_code),
    aliasName: String(r.alias_name),
    aliasType: (r.alias_type || 'common') as any,
    contextHint: r.context_hint || undefined,
    isAmbiguous: Boolean(r.is_ambiguous),
    createdByRole: (r.created_by_role || 'system') as any,
    createdById: r.created_by_id || undefined,
  };
}

function edgeAliasToRow(alias: UnifiedMaterialAlias) {
  return {
    alias_code: alias.aliasCode,
    target_code: alias.targetCode,
    alias_name: alias.aliasName,
    alias_type: alias.aliasType || 'common',
    context_hint: alias.contextHint || '',
    is_ambiguous: Boolean(alias.isAmbiguous),
    created_by_role: alias.createdByRole || 'system',
    created_by_id: alias.createdById || '',
  };
}

function edgeRowToBrand(r: any): UnifiedBrandRecord {
  return {
    brandCode: String(r.brand_code),
    brandName: String(r.brand_name),
    categoryHint: r.category_hint || '',
    needsReview: Boolean(r.needs_review),
    reviewNote: r.review_note || undefined,
    status: (r.status || 'active') as any,
  };
}

function edgeBrandToRow(brand: UnifiedBrandRecord) {
  return {
    brand_code: brand.brandCode,
    brand_name: brand.brandName,
    category_hint: brand.categoryHint || '',
    needs_review: Boolean(brand.needsReview),
    review_note: brand.reviewNote || '',
    status: brand.status || 'active',
  };
}

function edgeRowToNotif(r: any): UnifiedMaterialNotification {
  return {
    id: String(r.id),
    eventType: r.event_type,
    targetCode: String(r.target_code),
    targetName: String(r.target_name || ''),
    actorRole: r.actor_role || 'artisan',
    actorId: String(r.actor_id || ''),
    actorName: String(r.actor_name || ''),
    reason: r.reason || '',
    payload: r.payload || {},
    status: r.status || 'pending',
    resolvedBy: r.resolved_by || undefined,
    resolvedAt: r.resolved_at || undefined,
    createdAt: r.created_at || new Date().toISOString(),
  };
}

function edgeRowToCustom(r: any): MemberMaterialCustomization {
  return {
    memberRole: r.member_role === 'supplier' ? 'supplier' : 'artisan',
    memberId: String(r.member_id),
    masterCode: String(r.master_code),
    specCode: r.spec_code || '',
    customName: r.custom_name || undefined,
    isHidden: Boolean(r.is_hidden),
    hideReason: r.hide_reason || undefined,
    bridgeOverrides: r.bridge_overrides && typeof r.bridge_overrides === 'object' ? r.bridge_overrides : {},
    updatedAt: r.updated_at || undefined,
  };
}

function parseSupabaseContentRangeTotal(res: Response | null): number {
  if (!res) return 0;
  const cr = res.headers.get('content-range') || res.headers.get('Content-Range') || '';
  const match = cr.match(/\/(\d+)$/);
  return match ? Number(match[1]) || 0 : 0;
}

async function edgeSupabaseSelectRows(env: CloudflareEnv, restPath: string): Promise<{ ok: boolean; rows: any[]; status: number }> {
  const res = await supabaseRestFetch(env, restPath, { method: 'GET' });
  if (!res) return { ok: false, rows: [], status: 503 };
  if (!res.ok) return { ok: false, rows: [], status: res.status };
  const data = await res.json().catch(() => []);
  return { ok: true, rows: Array.isArray(data) ? data : [], status: res.status };
}

async function edgeSupabaseTableCount(env: CloudflareEnv, table: string, col = '*'): Promise<{ exists: boolean; count: number }> {
  const res = await supabaseRestFetch(env, `${table}?select=${col}&limit=1`, {
    method: 'HEAD',
    headers: { Prefer: 'count=exact' },
  });
  if (!res) return { exists: false, count: 0 };
  if (!res.ok) return { exists: false, count: 0 };
  return { exists: true, count: parseSupabaseContentRangeTotal(res) };
}

async function edgeHasNativePricingCols(env: CloudflareEnv): Promise<boolean> {
  const res = await supabaseRestFetch(
    env,
    'unified_materials_master?select=code,market_base_price,brand_prices&limit=1',
    { method: 'GET' }
  );
  return Boolean(res && res.ok);
}

async function handleEdgeGetUnifiedMaterials(
  request: Request,
  url: URL,
  env: CloudflareEnv
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  const isSuperAdmin = Boolean(user && SUPER_ADMIN_EMAILS.has(user.email));
  const memberId = String(url.searchParams.get('memberId') || user?.id || '').trim();

  const [mastersQ, specsQ, aliasesQ, brandsQ, notifsQ, customQ, pricingIdxQ] = await Promise.all([
    edgeSupabaseSelectRows(env, 'unified_materials_master?select=*&order=code.asc&limit=2000'),
    edgeSupabaseSelectRows(env, 'unified_material_specs?select=*&order=spec_code.asc&limit=2000'),
    edgeSupabaseSelectRows(env, 'unified_material_aliases?select=*&order=alias_code.asc&limit=2000'),
    edgeSupabaseSelectRows(env, 'unified_material_brands?select=*&order=brand_code.asc&limit=1000'),
    isSuperAdmin
      ? edgeSupabaseSelectRows(env, 'unified_material_notifications?select=*&order=created_at.desc&limit=300')
      : Promise.resolve({ ok: true, rows: [], status: 200 }),
    isSuperAdmin
      ? edgeSupabaseSelectRows(env, 'member_material_customizations?select=*&limit=5000')
      : memberId
      ? edgeSupabaseSelectRows(
          env,
          `member_material_customizations?select=*&member_id=eq.${encodeURIComponent(memberId)}&limit=2000`
        )
      : Promise.resolve({ ok: true, rows: [], status: 200 }),
    edgeSupabaseSelectRows(env, 'unified_market_pricing_index?select=*&limit=2000'),
  ]);

  if (!mastersQ.ok || mastersQ.rows.length === 0) {
    const hydratedSeeded = SEEDED_UNIFIED_MASTERS.map((m) => edgeHydrateMasterPricing(m));
    return jsonResponse({
      success: true,
      categories: UNIFIED_CATEGORIES,
      unitChains: UNIT_CHAINS,
      fixedConversions: FIXED_UNIT_CONVERSIONS,
      brands: SEEDED_BRANDS,
      masters: hydratedSeeded,
      specs: SEEDED_UNIFIED_SPECS,
      aliases: SEEDED_UNIFIED_ALIASES,
      notifications: [],
      memberCustomizations: [],
      reservedMasterSeqs: {},
      storageSource: 'local_fallback',
    });
  }

  const rawCustomizations = customQ.ok ? customQ.rows.map(edgeRowToCustom) : [];
  const { globalMap, obsCounts } = edgeExtractGlobalPricingAndObsCounts(rawCustomizations);

  if (pricingIdxQ.ok) {
    for (const pr of pricingIdxQ.rows) {
      const code = String(pr.master_code || '').toUpperCase();
      if (code && pr.bridge_overrides && typeof pr.bridge_overrides === 'object') {
        globalMap.set(code, pr.bridge_overrides as Record<string, any>);
      }
    }
  }

  const masters = mastersQ.rows.map((r) => {
    const m = edgeRowToMaster(r);
    return edgeHydrateMasterPricing(m, globalMap.get(m.code), obsCounts.get(m.code));
  });
  const specs = specsQ.ok && specsQ.rows.length > 0 ? specsQ.rows.map(edgeRowToSpec) : SEEDED_UNIFIED_SPECS;
  const aliases = aliasesQ.ok && aliasesQ.rows.length > 0 ? aliasesQ.rows.map(edgeRowToAlias) : SEEDED_UNIFIED_ALIASES;
  const brands = brandsQ.ok && brandsQ.rows.length > 0 ? brandsQ.rows.map(edgeRowToBrand) : SEEDED_BRANDS;
  const notifications = notifsQ.ok
    ? notifsQ.rows.map(edgeRowToNotif).filter((n) => n.eventType !== 'member_local_remove')
    : [];
  const memberCustomizations = rawCustomizations
    .filter((c) => c.memberId !== EDGE_GLOBAL_PRICING_MEMBER_ID)
    .map((c) => ({ ...c, isHidden: false }));

  return jsonResponse({
    success: true,
    categories: UNIFIED_CATEGORIES,
    unitChains: UNIT_CHAINS,
    fixedConversions: FIXED_UNIT_CONVERSIONS,
    brands,
    masters,
    specs,
    aliases,
    notifications,
    memberCustomizations,
    reservedMasterSeqs: {},
    storageSource: 'supabase',
  });
}

async function handleEdgeSyncUnifiedMaterialsToSupabase(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, ok: false, error: 'صلاحية السوبر أدمن مطلوبة' }, 403);
  }

  const syncedAt = new Date().toISOString();
  const requiredTables = [
    'unified_material_categories',
    'unified_material_brands',
    'unified_materials_master',
    'unified_material_specs',
    'unified_material_aliases',
    'unified_material_notifications',
    'member_material_customizations',
  ];

  const probes = await Promise.all(requiredTables.map((t) => edgeSupabaseTableCount(env, t)));
  const tablesMissing = requiredTables.filter((_, idx) => !probes[idx].exists);

  if (tablesMissing.length > 0) {
    return jsonResponse({
      success: false,
      ok: false,
      tablesReady: false,
      tablesMissing,
      error: `جداول الخامات الموحدة غير منشأة بعد في Supabase (${tablesMissing.length} جدول مفقود).`,
      syncedAt,
    });
  }

  try {
    // Preserve any existing custom records already in Supabase before upserting seeded catalog
    const [existingMastersQ, existingBrandsQ, existingSpecsQ, existingAliasesQ, hasPricingCols] = await Promise.all([
      edgeSupabaseSelectRows(env, 'unified_materials_master?select=*&limit=2000'),
      edgeSupabaseSelectRows(env, 'unified_material_brands?select=*&limit=1000'),
      edgeSupabaseSelectRows(env, 'unified_material_specs?select=*&limit=2000'),
      edgeSupabaseSelectRows(env, 'unified_material_aliases?select=*&limit=2000'),
      edgeHasNativePricingCols(env),
    ]);

    const brandMap = new Map<string, UnifiedBrandRecord>();
    SEEDED_BRANDS.forEach((b) => brandMap.set(b.brandCode, b));
    existingBrandsQ.rows.map(edgeRowToBrand).forEach((b) => brandMap.set(b.brandCode, b));

    const masterMap = new Map<string, UnifiedMaterialMaster>();
    SEEDED_UNIFIED_MASTERS.forEach((m) => masterMap.set(m.code, edgeHydrateMasterPricing(m)));
    existingMastersQ.rows.map(edgeRowToMaster).forEach((m) => {
      const seeded = masterMap.get(m.code);
      masterMap.set(
        m.code,
        edgeHydrateMasterPricing({
          ...(seeded || m),
          ...m,
          marketBasePrice: m.marketBasePrice ?? seeded?.marketBasePrice,
          brandPrices: { ...(seeded?.brandPrices || {}), ...(m.brandPrices || {}) },
        })
      );
    });

    const specMap = new Map<string, UnifiedMaterialSpec>();
    SEEDED_UNIFIED_SPECS.forEach((s) => specMap.set(s.specCode, s));
    existingSpecsQ.rows.map(edgeRowToSpec).forEach((s) => specMap.set(s.specCode, s));

    const aliasMap = new Map<string, UnifiedMaterialAlias>();
    SEEDED_UNIFIED_ALIASES.forEach((a) => aliasMap.set(a.aliasCode, a));
    existingAliasesQ.rows.map(edgeRowToAlias).forEach((a) => aliasMap.set(a.aliasCode, a));

    const allMasters = Array.from(masterMap.values());
    const allBrands = Array.from(brandMap.values());
    const allSpecs = Array.from(specMap.values());
    const allAliases = Array.from(aliasMap.values());

    // 1. Upsert categories (12)
    const catRows = UNIFIED_CATEGORIES.map((c, idx) => ({
      prefix: c.prefix,
      name_ar: c.nameAr,
      default_unit_chain: c.defaultUnitChain || 'ل1',
      next_seq: Math.max(
        1,
        ...allMasters.filter((m) => m.prefix === c.prefix).map((m) => Number(m.seqNum || 0) + 1)
      ),
      sort_order: idx + 1,
      updated_at: syncedAt,
    }));
    const catRes = await supabaseRestFetch(env, 'unified_material_categories?on_conflict=prefix', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(catRows),
    });
    if (!catRes || !catRes.ok) {
      throw new Error(`unified_material_categories: ${catRes ? await catRes.text() : 'no response'}`);
    }

    // 2. Upsert brands
    const brandRows = allBrands.map(edgeBrandToRow);
    if (brandRows.length > 0) {
      const bRes = await supabaseRestFetch(env, 'unified_material_brands?on_conflict=brand_code', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(brandRows),
      });
      if (!bRes || !bRes.ok) {
        throw new Error(`unified_material_brands: ${bRes ? await bRes.text() : 'no response'}`);
      }
    }

    // 3. Upsert masters in batches of 100
    const masterRows = allMasters.map((m) => edgeMasterToRow(m, hasPricingCols));
    for (let i = 0; i < masterRows.length; i += 100) {
      const batch = masterRows.slice(i, i + 100);
      const mRes = await supabaseRestFetch(env, 'unified_materials_master?on_conflict=code', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(batch),
      });
      if (!mRes || !mRes.ok) {
        throw new Error(`unified_materials_master[${i}]: ${mRes ? await mRes.text() : 'no response'}`);
      }
    }

    // 4. Upsert specs
    const specRows = allSpecs.map(edgeSpecToRow);
    if (specRows.length > 0) {
      const sRes = await supabaseRestFetch(env, 'unified_material_specs?on_conflict=spec_code', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(specRows),
      });
      if (!sRes || !sRes.ok) {
        throw new Error(`unified_material_specs: ${sRes ? await sRes.text() : 'no response'}`);
      }
    }

    // 5. Upsert aliases
    const aliasRows = allAliases.map(edgeAliasToRow);
    if (aliasRows.length > 0) {
      const aRes = await supabaseRestFetch(env, 'unified_material_aliases?on_conflict=alias_code', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(aliasRows),
      });
      if (!aRes || !aRes.ok) {
        throw new Error(`unified_material_aliases: ${aRes ? await aRes.text() : 'no response'}`);
      }
    }

    // Verify exact counts
    const [cCat, cBrand, cMaster, cSpec, cAlias, cNotif, cCustom] = await Promise.all([
      edgeSupabaseTableCount(env, 'unified_material_categories', 'prefix'),
      edgeSupabaseTableCount(env, 'unified_material_brands', 'brand_code'),
      edgeSupabaseTableCount(env, 'unified_materials_master', 'code'),
      edgeSupabaseTableCount(env, 'unified_material_specs', 'spec_code'),
      edgeSupabaseTableCount(env, 'unified_material_aliases', 'alias_code'),
      edgeSupabaseTableCount(env, 'unified_material_notifications', 'id'),
      edgeSupabaseTableCount(env, 'member_material_customizations', 'id'),
    ]);

    return jsonResponse({
      success: true,
      ok: true,
      tablesReady: true,
      tablesMissing: [],
      verifiedCounts: {
        categories: cCat.count,
        brands: cBrand.count,
        masters: cMaster.count,
        specs: cSpec.count,
        aliases: cAlias.count,
        notifications: cNotif.count,
        memberCustomizations: cCustom.count,
      },
      syncedAt,
    });
  } catch (err: any) {
    return jsonResponse(
      {
        success: false,
        ok: false,
        tablesReady: true,
        tablesMissing: [],
        error: err?.message || 'تعذر إتمام المزامنة مع قاعدة البيانات',
        syncedAt,
      },
      500
    );
  }
}

async function handleEdgeRecalculateUnifiedMarketPrices(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحية السوبر أدمن مطلوبة' }, 403);
  }

  const body: any = await request.json().catch(() => ({}));
  const minObservations = Math.max(2, Number(body?.minObservations || 2));
  const ranAt = new Date().toISOString();

  const [customQ, pricingIdxQ, hasPricingCols] = await Promise.all([
    edgeSupabaseSelectRows(env, 'member_material_customizations?select=*&limit=5000'),
    edgeSupabaseSelectRows(env, 'unified_market_pricing_index?select=*&limit=2000'),
    edgeHasNativePricingCols(env),
  ]);

  const customizations = customQ.ok ? customQ.rows.map(edgeRowToCustom) : [];
  const existingGlobalMap = new Map<string, Record<string, any>>();
  for (const pr of pricingIdxQ.rows) {
    const code = String(pr.master_code || '').toUpperCase();
    if (code && pr.bridge_overrides && typeof pr.bridge_overrides === 'object') {
      existingGlobalMap.set(code, pr.bridge_overrides);
    }
  }

  const baseObsByMaster = new Map<string, Map<string, number>>();
  const brandObsByMaster = new Map<string, Map<string, Map<string, number>>>();
  let totalObservationsScanned = 0;

  for (const c of customizations) {
    if (c.memberId === EDGE_GLOBAL_PRICING_MEMBER_ID) continue;
    const code = String(c.masterCode || '').toUpperCase();
    const memberKey = `${c.memberRole}:${c.memberId}`;
    const ov = c.bridgeOverrides || {};

    const pBase = edgeSanitizePositivePrice((ov as any).personalBasePrice);
    if (pBase !== undefined) {
      totalObservationsScanned += 1;
      if (!baseObsByMaster.has(code)) baseObsByMaster.set(code, new Map());
      baseObsByMaster.get(code)!.set(memberKey, pBase);
    }

    const pBrands = edgeSanitizeBrandPricesMap((ov as any).personalBrandPrices);
    for (const [bName, bPrice] of Object.entries(pBrands)) {
      totalObservationsScanned += 1;
      if (!brandObsByMaster.has(code)) brandObsByMaster.set(code, new Map());
      const perBrand = brandObsByMaster.get(code)!;
      if (!perBrand.has(bName)) perBrand.set(bName, new Map());
      perBrand.get(bName)!.set(memberKey, bPrice);
    }
  }

  const touchedCodes = new Set<string>([
    ...Array.from(baseObsByMaster.keys()),
    ...Array.from(brandObsByMaster.keys()),
  ]);

  let updatedMastersCount = 0;
  let updatedBrandsCount = 0;
  const pricingUpserts: any[] = [];

  for (const code of touchedCodes) {
    const prev = existingGlobalMap.get(code) || {};
    let nextBase = edgeSanitizePositivePrice(prev.marketBasePrice);
    const nextBrands: Record<string, number> = { ...edgeSanitizeBrandPricesMap(prev.brandPrices) };
    let changed = false;

    const baseValues = Array.from(baseObsByMaster.get(code)?.values() || []);
    if (baseValues.length >= minObservations) {
      const avg = computeTrimmedMarketAverage(baseValues);
      if (avg !== null) {
        nextBase = avg;
        changed = true;
      }
    }

    const brandMap = brandObsByMaster.get(code);
    if (brandMap) {
      for (const [bName, obsMap] of brandMap.entries()) {
        const vals = Array.from(obsMap.values());
        if (vals.length >= minObservations) {
          const avg = computeTrimmedMarketAverage(vals);
          if (avg !== null) {
            nextBrands[bName] = avg;
            updatedBrandsCount += 1;
            changed = true;
          }
        }
      }
    }

    if (changed) {
      updatedMastersCount += 1;
      const bridgeOverrides = {
        ...prev,
        ...(nextBase !== undefined ? { marketBasePrice: nextBase } : {}),
        brandPrices: nextBrands,
        priceSource: 'auto_average',
        priceLastUpdatedAt: ranAt,
      };
      pricingUpserts.push({
        master_code: code,
        bridge_overrides: bridgeOverrides,
        updated_at: ranAt,
      });

      if (hasPricingCols) {
        await supabaseRestFetch(env, `unified_materials_master?code=eq.${encodeURIComponent(code)}`, {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({
            ...(nextBase !== undefined ? { market_base_price: nextBase } : {}),
            brand_prices: nextBrands,
            price_source: 'auto_average',
            price_last_updated_at: ranAt,
            price_observations_count: baseValues.length,
            updated_at: ranAt,
          }),
        });
      }
    }
  }

  if (pricingUpserts.length > 0 && pricingIdxQ.ok) {
    await supabaseRestFetch(env, 'unified_market_pricing_index?on_conflict=master_code', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(pricingUpserts),
    });
  }

  return jsonResponse({
    success: true,
    updatedMastersCount,
    updatedBrandsCount,
    totalObservationsScanned,
    ranAt,
  });
}

async function handleEdgeCreateUnifiedMaster(request: Request, env: CloudflareEnv): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً' }, 401);
  const isSuperAdmin = SUPER_ADMIN_EMAILS.has(user.email);

  const body: any = await request.json().catch(() => ({}));
  const prefix = String(body?.prefix || 'TH').toUpperCase() as UnifiedCategoryPrefix;
  const canonicalName = String(body?.canonicalName || '').trim();
  if (!canonicalName) {
    return jsonResponse({ success: false, error: 'اسم الخامة مطلوب' }, 400);
  }

  const [mastersQ, specsQ, hasPricingCols] = await Promise.all([
    edgeSupabaseSelectRows(env, 'unified_materials_master?select=code,prefix,seq_num,canonical_name&limit=2000'),
    edgeSupabaseSelectRows(env, 'unified_material_specs?select=spec_code,master_code,spec_index&limit=2000'),
    edgeHasNativePricingCols(env),
  ]);

  const existingMasters = mastersQ.rows.map(edgeRowToMaster);
  const { code, seqNum } = generateNextMasterCode(prefix, [...SEEDED_UNIFIED_MASTERS, ...existingMasters], {});

  const now = new Date().toISOString();
  const masterBase = edgeSanitizePositivePrice(body?.marketBasePrice);
  const brandPrices = edgeSanitizeBrandPricesMap(body?.brandPrices);
  const master: UnifiedMaterialMaster = edgeHydrateMasterPricing({
    code,
    prefix,
    seqNum,
    canonicalName,
    unitChain: body?.unitChain || 'ل1',
    bridgeFields: Array.isArray(body?.bridgeFields) ? body.bridgeFields : [],
    specFields: Array.isArray(body?.specFields) ? body.specFields : [],
    artistAliases: Array.isArray(body?.artistAliases) ? body.artistAliases : [],
    supplierAliases: Array.isArray(body?.supplierAliases) ? body.supplierAliases : [],
    defaultBrands: Array.isArray(body?.defaultBrands) ? body.defaultBrands : [],
    workshopTags: Array.isArray(body?.workshopTags) ? body.workshopTags : [],
    safetyNote: body?.safetyNote || undefined,
    marketBasePrice: masterBase,
    brandPrices: Object.keys(brandPrices).length > 0 ? brandPrices : undefined,
    priceSource: isSuperAdmin && masterBase ? 'super_admin' : 'seeded_market',
    priceLastUpdatedAt: masterBase ? now : undefined,
    status: 'active',
    reviewStatus: isSuperAdmin ? 'approved' : 'new',
    createdByRole: isSuperAdmin ? 'super_admin' : body?.actorRole === 'supplier' ? 'supplier' : 'artisan',
    createdById: String(body?.actorId || user.id),
    createdByName: String(body?.actorName || user.email),
    createdAt: now,
    updatedAt: now,
  });

  const mRes = await supabaseRestFetch(env, 'unified_materials_master?on_conflict=code', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(edgeMasterToRow(master, hasPricingCols)),
  });
  if (!mRes || !mRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر حفظ الخامة الموحدة في Supabase' }, 500);
  }

  const createdSpecs: UnifiedMaterialSpec[] = [];
  const thicknesses: number[] = Array.isArray(body?.availableThicknessesMm)
    ? body.availableThicknessesMm.map((n: any) => Number(n)).filter((n: number) => Number.isFinite(n) && n > 0)
    : [];
  const existingSpecs = specsQ.rows.map(edgeRowToSpec);

  if (thicknesses.length > 0) {
    for (const mm of thicknesses) {
      const nextS = generateNextSpecCode(code, [...existingSpecs, ...createdSpecs]);
      const spec: UnifiedMaterialSpec = {
        specCode: nextS.specCode,
        masterCode: code,
        specIndex: nextS.specIndex,
        label: `سمك ${mm} مم`,
        thicknessMm: mm,
        bridgeValues: {},
        status: 'active',
        reviewStatus: isSuperAdmin ? 'approved' : 'new',
        createdByRole: master.createdByRole,
        createdById: master.createdById,
        createdByName: master.createdByName,
        createdAt: now,
      };
      createdSpecs.push(spec);
    }
  } else if (body?.initialSpecLabel) {
    const nextS = generateNextSpecCode(code, existingSpecs);
    createdSpecs.push({
      specCode: nextS.specCode,
      masterCode: code,
      specIndex: nextS.specIndex,
      label: String(body.initialSpecLabel).trim(),
      thicknessMm: body?.initialSpecThicknessMm ? Number(body.initialSpecThicknessMm) : undefined,
      origin: body?.initialSpecOrigin || undefined,
      bridgeValues: body?.initialBridgeValues || {},
      status: 'active',
      reviewStatus: isSuperAdmin ? 'approved' : 'new',
      createdByRole: master.createdByRole,
      createdById: master.createdById,
      createdByName: master.createdByName,
      createdAt: now,
    });
  }

  if (createdSpecs.length > 0) {
    await supabaseRestFetch(env, 'unified_material_specs?on_conflict=spec_code', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(createdSpecs.map(edgeSpecToRow)),
    });
  }

  let notification: UnifiedMaterialNotification | null = null;
  if (!isSuperAdmin) {
    notification = {
      id: `umn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      eventType: 'new_master',
      targetCode: code,
      targetName: canonicalName,
      actorRole: body?.actorRole === 'supplier' ? 'supplier' : 'artisan',
      actorId: String(body?.actorId || user.id),
      actorName: String(body?.actorName || user.email),
      reason: 'خامة جديدة مضافة من عضو',
      payload: { code, canonicalName, prefix },
      status: 'pending',
      createdAt: now,
    };
    await supabaseRestFetch(env, 'unified_material_notifications?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: notification.id,
        event_type: notification.eventType,
        target_code: notification.targetCode,
        target_name: notification.targetName,
        actor_role: notification.actorRole,
        actor_id: notification.actorId,
        actor_name: notification.actorName,
        reason: notification.reason,
        payload: notification.payload,
        status: notification.status,
        created_at: notification.createdAt,
      }),
    });
  }

  return jsonResponse({
    success: true,
    master,
    spec: createdSpecs[0] || null,
    specs: createdSpecs,
    notification,
  });
}

async function handleEdgeCreateUnifiedSpec(request: Request, env: CloudflareEnv): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً' }, 401);
  const isSuperAdmin = SUPER_ADMIN_EMAILS.has(user.email);

  const body: any = await request.json().catch(() => ({}));
  const masterCode = String(body?.masterCode || '').trim().toUpperCase();
  const label = String(body?.label || '').trim();
  if (!masterCode || !label) {
    return jsonResponse({ success: false, error: 'كود الصنف الأم ووصف المواصفة مطلوبان' }, 400);
  }

  const specsQ = await edgeSupabaseSelectRows(
    env,
    `unified_material_specs?select=spec_code,master_code,spec_index&master_code=eq.${encodeURIComponent(masterCode)}&limit=500`
  );
  const { specCode, specIndex } = generateNextSpecCode(masterCode, specsQ.rows.map(edgeRowToSpec));
  const spec: UnifiedMaterialSpec = {
    specCode,
    masterCode,
    specIndex,
    label,
    thicknessMm: body?.thicknessMm ? Number(body.thicknessMm) : undefined,
    plies: body?.plies ? Number(body.plies) : undefined,
    sizeLabel: body?.sizeLabel || undefined,
    color: body?.color || undefined,
    origin: body?.origin || undefined,
    bridgeValues: body?.bridgeValues || {},
    status: 'active',
    reviewStatus: isSuperAdmin ? 'approved' : 'new',
    createdByRole: isSuperAdmin ? 'super_admin' : body?.actorRole === 'supplier' ? 'supplier' : 'artisan',
    createdById: String(body?.actorId || user.id),
    createdByName: String(body?.actorName || user.email),
    createdAt: new Date().toISOString(),
  };

  const sRes = await supabaseRestFetch(env, 'unified_material_specs?on_conflict=spec_code', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(edgeSpecToRow(spec)),
  });
  if (!sRes || !sRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر حفظ المواصفة في Supabase' }, 500);
  }

  return jsonResponse({ success: true, spec });
}

async function handleEdgeCreateUnifiedAlias(request: Request, env: CloudflareEnv): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً' }, 401);
  const isSuperAdmin = SUPER_ADMIN_EMAILS.has(user.email);

  const body: any = await request.json().catch(() => ({}));
  const targetCode = String(body?.targetCode || '').trim().toUpperCase();
  const aliasName = String(body?.aliasName || '').trim();
  if (!targetCode || !aliasName) {
    return jsonResponse({ success: false, error: 'كود الخامة والاسم الدارج مطلوبان' }, 400);
  }

  const aliasesQ = await edgeSupabaseSelectRows(env, 'unified_material_aliases?select=alias_code&limit=2000');
  const aliasCode = generateNextAliasCode([...SEEDED_UNIFIED_ALIASES, ...aliasesQ.rows.map(edgeRowToAlias)]);
  const alias: UnifiedMaterialAlias = {
    aliasCode,
    targetCode,
    aliasName,
    aliasType: body?.aliasType || 'common',
    contextHint: body?.contextHint || undefined,
    isAmbiguous: Boolean(body?.isAmbiguous),
    createdByRole: isSuperAdmin ? 'super_admin' : body?.actorRole === 'supplier' ? 'supplier' : 'artisan',
    createdById: String(body?.actorId || user.id),
  };

  const aRes = await supabaseRestFetch(env, 'unified_material_aliases?on_conflict=alias_code', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(edgeAliasToRow(alias)),
  });
  if (!aRes || !aRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر حفظ الاسم الدارج في Supabase' }, 500);
  }

  return jsonResponse({ success: true, alias });
}

async function handleEdgeCreateUnifiedBrand(request: Request, env: CloudflareEnv): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً' }, 401);

  const body: any = await request.json().catch(() => ({}));
  const brandName = String(body?.brandName || '').trim();
  if (!brandName) {
    return jsonResponse({ success: false, error: 'اسم الماركة مطلوب' }, 400);
  }

  const brandsQ = await edgeSupabaseSelectRows(env, 'unified_material_brands?select=brand_code,brand_name&limit=1000');
  const existing = [...SEEDED_BRANDS, ...brandsQ.rows.map(edgeRowToBrand)];
  const duplicate = existing.find((b) => b.brandName.trim().toLowerCase() === brandName.toLowerCase());
  if (duplicate) {
    return jsonResponse({ success: true, brand: duplicate });
  }

  const brandCode = generateNextBrandCode(existing);
  const brand: UnifiedBrandRecord = {
    brandCode,
    brandName,
    categoryHint: String(body?.categoryHint || '').trim(),
    needsReview: false,
    status: 'active',
  };

  const bRes = await supabaseRestFetch(env, 'unified_material_brands?on_conflict=brand_code', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(edgeBrandToRow(brand)),
  });
  if (!bRes || !bRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر حفظ الماركة في Supabase' }, 500);
  }

  return jsonResponse({ success: true, brand });
}

async function handleEdgePatchUnifiedMaster(
  request: Request,
  env: CloudflareEnv,
  rawCode: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً' }, 401);
  const isSuperAdmin = SUPER_ADMIN_EMAILS.has(user.email);
  const code = rawCode.toUpperCase();
  const body: any = await request.json().catch(() => ({}));
  const action = String(body?.action || 'update');
  const now = new Date().toISOString();

  if (isSuperAdmin) {
    const patch: Record<string, any> = { updated_at: now };
    if (action === 'archive') {
      patch.status = 'archived';
      patch.archive_reason = String(body?.reason || '').trim();
    } else if (action === 'restore') {
      patch.status = 'active';
      patch.archive_reason = '';
    } else if (action === 'delete_unused') {
      patch.status = 'reserved_deleted';
      patch.archive_reason = String(body?.reason || '').trim();
    } else if (action === 'approve') {
      patch.review_status = 'approved';
    } else {
      if (body?.canonicalName) patch.canonical_name = String(body.canonicalName).trim();
      if (body?.unitChain) patch.unit_chain = body.unitChain;
      if (Array.isArray(body?.bridgeFields)) patch.bridge_fields = body.bridgeFields;
      if (Array.isArray(body?.artistAliases)) patch.artist_aliases = body.artistAliases;
      if (Array.isArray(body?.supplierAliases)) patch.supplier_aliases = body.supplierAliases;
      if (Array.isArray(body?.workshopTags)) patch.workshop_tags = body.workshopTags;
      if (typeof body?.safetyNote === 'string') patch.safety_note = body.safetyNote;
    }

    const marketBase = edgeSanitizePositivePrice(body?.marketBasePrice);
    const brandPrices = body?.brandPrices ? edgeSanitizeBrandPricesMap(body.brandPrices) : undefined;
    const hasPricingCols = await edgeHasNativePricingCols(env);
    if (hasPricingCols && (marketBase !== undefined || brandPrices)) {
      if (marketBase !== undefined) patch.market_base_price = marketBase;
      if (brandPrices) patch.brand_prices = brandPrices;
      patch.price_source = 'super_admin';
      patch.price_last_updated_at = now;
    }

    const res = await supabaseRestFetch(env, `unified_materials_master?code=eq.${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    });
    if (!res || !res.ok) {
      return jsonResponse({ success: false, error: 'تعذر تحديث الخامة في Supabase' }, 500);
    }

    if (marketBase !== undefined || brandPrices) {
      await supabaseRestFetch(env, 'unified_market_pricing_index?on_conflict=master_code', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          master_code: code,
          bridge_overrides: {
            ...(marketBase !== undefined ? { marketBasePrice: marketBase } : {}),
            ...(brandPrices ? { brandPrices } : {}),
            priceSource: 'super_admin',
            priceLastUpdatedAt: now,
          },
          updated_at: now,
        }),
      }).catch(() => {});
    }

    return jsonResponse({ success: true, scope: 'global' });
  }

  // Member-local customization
  const memberRole = body?.actorRole === 'supplier' ? 'supplier' : 'artisan';
  const memberId = String(body?.actorId || user.id);
  const cRes = await supabaseRestFetch(
    env,
    'member_material_customizations?on_conflict=member_role,member_id,master_code,spec_code',
    {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        member_role: memberRole,
        member_id: memberId,
        master_code: code,
        spec_code: '',
        custom_name: body?.canonicalName || '',
        is_hidden: false,
        hide_reason: '',
        bridge_overrides: {
          ...(body?.marketBasePrice ? { personalBasePrice: Number(body.marketBasePrice) } : {}),
          ...(body?.brandPrices ? { personalBrandPrices: edgeSanitizeBrandPricesMap(body.brandPrices) } : {}),
        },
        updated_at: now,
      }),
    }
  );
  if (!cRes || !cRes.ok) {
    return jsonResponse({ success: false, error: 'تعذر حفظ تخصيص الخامة' }, 500);
  }
  return jsonResponse({ success: true, scope: 'member_only' });
}

async function handleEdgeContributeUnifiedMaster(
  request: Request,
  env: CloudflareEnv,
  rawCode: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) return jsonResponse({ success: false, error: 'يجب تسجيل الدخول أولاً' }, 401);
  const code = rawCode.toUpperCase();
  const body: any = await request.json().catch(() => ({}));
  const now = new Date().toISOString();

  const masterQ = await edgeSupabaseSelectRows(
    env,
    `unified_materials_master?select=*&code=eq.${encodeURIComponent(code)}&limit=1`
  );
  if (!masterQ.ok || masterQ.rows.length === 0) {
    return jsonResponse({ success: false, error: 'لم يتم العثور على الخامة المطلوبة' }, 404);
  }
  const master = edgeRowToMaster(masterQ.rows[0]);

  const addedAliases: string[] = [];
  if (Array.isArray(body?.newAliases)) {
    for (const a of body.newAliases) {
      const clean = String(a || '').trim();
      if (clean && !master.artistAliases.includes(clean)) {
        master.artistAliases.push(clean);
        addedAliases.push(clean);
      }
    }
  }

  const addedBrands: UnifiedBrandRecord[] = [];
  if (Array.isArray(body?.newBrands)) {
    const brandsQ = await edgeSupabaseSelectRows(env, 'unified_material_brands?select=brand_code,brand_name&limit=1000');
    const existingBrands = [...SEEDED_BRANDS, ...brandsQ.rows.map(edgeRowToBrand)];
    for (const b of body.newBrands) {
      const clean = String(b || '').trim();
      if (!clean) continue;
      if (!master.defaultBrands.includes(clean)) master.defaultBrands.push(clean);
      if (!existingBrands.some((eb) => eb.brandName.trim().toLowerCase() === clean.toLowerCase())) {
        const brandCode = generateNextBrandCode([...existingBrands, ...addedBrands]);
        const rec: UnifiedBrandRecord = {
          brandCode,
          brandName: clean,
          categoryHint: master.prefix,
          needsReview: false,
          status: 'active',
        };
        addedBrands.push(rec);
      }
    }
    if (addedBrands.length > 0) {
      await supabaseRestFetch(env, 'unified_material_brands?on_conflict=brand_code', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(addedBrands.map(edgeBrandToRow)),
      });
    }
  }

  if (addedAliases.length > 0 || addedBrands.length > 0) {
    await supabaseRestFetch(env, `unified_materials_master?code=eq.${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        artist_aliases: master.artistAliases,
        default_brands: master.defaultBrands,
        updated_at: now,
      }),
    });
  }

  // Record member personal price observation safely
  const personalBasePrice = edgeSanitizePositivePrice(body?.personalBasePrice);
  const personalBrandPrices = edgeSanitizeBrandPricesMap(body?.personalBrandPrices);
  if (personalBasePrice !== undefined || Object.keys(personalBrandPrices).length > 0) {
    const memberRole = body?.actorRole === 'supplier' ? 'supplier' : 'artisan';
    const memberId = String(body?.actorId || user.id);
    await supabaseRestFetch(
      env,
      'member_material_customizations?on_conflict=member_role,member_id,master_code,spec_code',
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          member_role: memberRole,
          member_id: memberId,
          master_code: code,
          spec_code: '',
          custom_name: '',
          is_hidden: false,
          hide_reason: '',
          bridge_overrides: {
            ...(personalBasePrice !== undefined ? { personalBasePrice } : {}),
            ...(Object.keys(personalBrandPrices).length > 0 ? { personalBrandPrices } : {}),
            updatedAt: now,
          },
          updated_at: now,
        }),
      }
    );
  }

  let notification: UnifiedMaterialNotification | null = null;
  if (body?.suggestionNote && String(body.suggestionNote).trim()) {
    const notifObj: UnifiedMaterialNotification = {
      id: `umn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      eventType: 'member_edit_proposal',
      targetCode: code,
      targetName: master.canonicalName,
      actorRole: body?.actorRole === 'supplier' ? 'supplier' : 'artisan',
      actorId: String(body?.actorId || user.id),
      actorName: String(body?.actorName || user.email),
      reason: String(body.suggestionNote).trim(),
      payload: { addedAliases, personalBasePrice, personalBrandPrices },
      status: 'pending',
      createdAt: now,
    };
    notification = notifObj;
    await supabaseRestFetch(env, 'unified_material_notifications?on_conflict=id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: notifObj.id,
        event_type: notifObj.eventType,
        target_code: notifObj.targetCode,
        target_name: notifObj.targetName,
        actor_role: notifObj.actorRole,
        actor_id: notifObj.actorId,
        actor_name: notifObj.actorName,
        reason: notifObj.reason,
        payload: notifObj.payload,
        status: notifObj.status,
        created_at: notifObj.createdAt,
      }),
    });
  }

  return jsonResponse({
    success: true,
    master,
    addedAliases,
    addedBrands,
    submittedBasePrice: personalBasePrice,
    submittedBrandPrices: Object.keys(personalBrandPrices).length > 0 ? personalBrandPrices : undefined,
    notification,
    supabaseSynced: true,
  });
}

async function handleEdgeResolveUnifiedNotification(
  request: Request,
  env: CloudflareEnv,
  notifId: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحية السوبر أدمن مطلوبة' }, 403);
  }

  const body: any = await request.json().catch(() => ({}));
  const decision = String(body?.decision || 'dismiss');
  const now = new Date().toISOString();

  const notifQ = await edgeSupabaseSelectRows(
    env,
    `unified_material_notifications?select=*&id=eq.${encodeURIComponent(notifId)}&limit=1`
  );
  const existing = notifQ.rows[0] ? edgeRowToNotif(notifQ.rows[0]) : null;
  const statusMap: Record<string, string> = {
    accept_global: 'accepted_global',
    keep_local: 'kept_local',
    archive: 'archived',
    dismiss: 'dismissed',
  };
  const nextStatus = statusMap[decision] || 'dismissed';

  await supabaseRestFetch(env, `unified_material_notifications?id=eq.${encodeURIComponent(notifId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      status: nextStatus,
      resolved_by: user.email,
      resolved_at: now,
    }),
  });

  if (existing?.targetCode) {
    if (decision === 'accept_global') {
      await supabaseRestFetch(
        env,
        `unified_materials_master?code=eq.${encodeURIComponent(existing.targetCode)}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ review_status: 'approved', updated_at: now }),
        }
      );
    } else if (decision === 'archive') {
      await supabaseRestFetch(
        env,
        `unified_materials_master?code=eq.${encodeURIComponent(existing.targetCode)}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'archived', updated_at: now }),
        }
      );
    }
  }

  return jsonResponse({
    success: true,
    notification: existing
      ? { ...existing, status: nextStatus as any, resolvedBy: user.email, resolvedAt: now }
      : { id: notifId, status: nextStatus },
  });
}

// ============================================================================
// Native Edge Suppliers Market & Admin Suppliers Market Control (Supabase)
// ============================================================================

async function handleEdgeGetSuppliersMarket(env: CloudflareEnv): Promise<Response> {
  const [supDirQ, catQ, revQ] = await Promise.all([
    edgeSupabaseSelectRows(env, 'public_suppliers_directory?select=*'),
    edgeSupabaseSelectRows(
      env,
      'supplier_catalog_items?select=*&in_market=eq.true&is_approved=eq.true'
    ),
    edgeSupabaseSelectRows(env, 'supplier_reviews?select=id,supplier_id,rating'),
  ]);

  let suppliersList = supDirQ.rows;
  if (!suppliersList.length) {
    const fallbackSupQ = await edgeSupabaseSelectRows(env, 'platform_suppliers?select=*');
    suppliersList = fallbackSupQ.rows;
  }

  const revStatsMap = new Map<string, { sum: number; count: number }>();
  for (const r of revQ.rows) {
    const sid = String(r?.supplier_id || r?.supplierId || '').trim();
    if (!sid) continue;
    const prev = revStatsMap.get(sid) || { sum: 0, count: 0 };
    prev.sum += Number(r.rating || 5);
    prev.count += 1;
    revStatsMap.set(sid, prev);
  }

  const allItems = catQ.rows;
  const entries = suppliersList
    .filter((s: any) => {
      const st = s?.status || 'active';
      const frozen = Boolean(s?.is_frozen || st === 'banned' || st === 'suspended');
      const hiddenFromMarket = Boolean(s?.hide_from_market || s?.hideFromMarket);
      return !frozen && !hiddenFromMarket;
    })
    .map((s: any) => {
      const {
        owner_unlock_pin: _p1,
        ownerUnlockPin: _p2,
        email: _e,
        owner_uid: _u,
        ...safeSupplier
      } = s;
      const items = allItems.filter(
        (i: any) =>
          i.supplier_id === s.id &&
          i.in_market === true &&
          i.is_approved === true &&
          i.market_status !== 'pending_approval' &&
          i.market_status !== 'rejected' &&
          i.market_status !== 'none'
      );
      const retailPrices = items.map((i: any) => Number(i.retail_price || 0)).filter((n) => n > 0);
      const wholesalePrices = items
        .map((i: any) => Number(i.wholesale_price || 0))
        .filter((n) => n > 0);
      const revStat = revStatsMap.get(s.id);
      const ratingAvg =
        revStat && revStat.count > 0
          ? Number((revStat.sum / revStat.count).toFixed(1))
          : Number(s.rating_stars ?? s.ratingStars ?? 5);
      const reviewsCount = revStat?.count || Number(s.reviews_count ?? 0);
      return {
        supplier: { ...safeSupplier, rating_stars: ratingAvg, reviews_count: reviewsCount },
        items,
        minRetailPrice: retailPrices.length > 0 ? Math.min(...retailPrices) : 0,
        maxRetailPrice: retailPrices.length > 0 ? Math.max(...retailPrices) : 0,
        minWholesalePrice: wholesalePrices.length > 0 ? Math.min(...wholesalePrices) : 0,
        maxWholesalePrice: wholesalePrices.length > 0 ? Math.max(...wholesalePrices) : 0,
        hasWholesale: wholesalePrices.length > 0,
        ratingAvg,
        reviewsCount,
      };
    });

  return jsonResponse({ success: true, entries });
}

async function handleEdgeGetSupplierOfferAlerts(env: CloudflareEnv): Promise<Response> {
  const alertsQ = await edgeSupabaseSelectRows(
    env,
    'supplier_offer_alerts?select=*&order=created_at.desc&limit=60'
  );
  return jsonResponse({ success: true, alerts: alertsQ.rows.slice(0, 25) });
}

async function handleEdgeGetSupplierReviews(
  env: CloudflareEnv,
  supplierId: string
): Promise<Response> {
  const revQ = await edgeSupabaseSelectRows(
    env,
    `supplier_reviews?select=*&supplier_id=eq.${encodeURIComponent(supplierId)}&order=created_at.desc`
  );
  const reviews = revQ.rows;
  const ratingAvg =
    reviews.length > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + Number(r.rating || 5), 0) / reviews.length
          ).toFixed(1)
        )
      : 5;
  return jsonResponse({ success: true, reviews, ratingAvg, reviewsCount: reviews.length });
}

async function handleEdgePostSupplierReview(
  request: Request,
  env: CloudflareEnv,
  supplierId: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) {
    return jsonResponse({ success: false, error: 'يرجى تسجيل الدخول لإضافة تقييم' }, 401);
  }
  const b: any = await request.json().catch(() => ({}));
  const rating = Math.min(5, Math.max(1, Math.round(Number(b?.rating || 5))));
  const comment = String(b?.comment || '').trim().slice(0, 1000);
  if (!comment) {
    return jsonResponse({ success: false, error: 'يرجى كتابة تعليق عن تجربتك مع المورد' }, 400);
  }

  const nowIso = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(),
    supplier_id: supplierId,
    workshop_id: String(b?.workshopId || request.headers.get('x-workshop-id') || user.id || ''),
    reviewer_name: String(b?.reviewerName || 'فنان بالشمساوية').trim().slice(0, 120),
    reviewer_brand: String(b?.reviewerBrand || 'ورشة بالشمساوية').trim().slice(0, 120),
    reviewer_role: String(b?.reviewerRole || 'artisan').trim().slice(0, 40),
    rating,
    comment,
    created_at: nowIso,
  };

  await supabaseRestFetch(env, 'supplier_reviews', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(row),
  });

  const allRevsQ = await edgeSupabaseSelectRows(
    env,
    `supplier_reviews?select=rating&supplier_id=eq.${encodeURIComponent(supplierId)}`
  );
  const count = allRevsQ.rows.length || 1;
  const avg =
    allRevsQ.rows.length > 0
      ? Number(
          (
            allRevsQ.rows.reduce((sum, r) => sum + Number(r.rating || 5), 0) /
            allRevsQ.rows.length
          ).toFixed(1)
        )
      : rating;

  await supabaseRestFetch(env, `platform_suppliers?id=eq.${encodeURIComponent(supplierId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ rating_stars: avg, reviews_count: count, updated_at: nowIso }),
  });

  return jsonResponse({ success: true, review: row, ratingAvg: avg, reviewsCount: count });
}

async function handleEdgeAdminSuppliersMarketOverview(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحيات غير كافية' }, 403);
  }

  const [supQ, catQ, alertQ, revQ, ordQ] = await Promise.all([
    edgeSupabaseSelectRows(env, 'platform_suppliers?select=*&order=created_at.desc'),
    edgeSupabaseSelectRows(env, 'supplier_catalog_items?select=*&order=created_at.desc'),
    edgeSupabaseSelectRows(env, 'supplier_offer_alerts?select=*&order=created_at.desc&limit=80'),
    edgeSupabaseSelectRows(env, 'supplier_reviews?select=*&order=created_at.desc&limit=120'),
    edgeSupabaseSelectRows(env, 'b2b_supply_orders?select=*&order=created_at.desc&limit=150'),
  ]);

  const supMap = new Map<string, any>();
  for (const s of supQ.rows) {
    if (s?.id) supMap.set(s.id, s);
  }

  const catalogItems = catQ.rows.map((it: any) => {
    const sup = supMap.get(it.supplier_id);
    return {
      ...it,
      supplierBrandName: sup?.brand_name || sup?.brandName || 'مورد معتمد',
      supplierSlug: sup?.store_slug || sup?.id || it.supplier_id,
      supplierGovernorate: sup?.governorate || '',
      supplierCurrencySymbol: sup?.currency_symbol || 'ج.م',
    };
  });

  const reviews = revQ.rows.map((r: any) => {
    const sup = supMap.get(r.supplier_id);
    return {
      ...r,
      supplierBrandName: sup?.brand_name || sup?.brandName || 'مورد',
    };
  });

  const b2bOrders = ordQ.rows.map((o: any) => {
    const sup = supMap.get(o.supplier_id);
    return {
      ...o,
      supplierBrandName: sup?.brand_name || sup?.brandName || 'مورد',
      currencySymbol: sup?.currency_symbol || 'ج.م',
    };
  });

  return jsonResponse({
    success: true,
    suppliers: supQ.rows,
    catalogItems,
    offerAlerts: alertQ.rows,
    reviews,
    b2bOrders,
  });
}

async function handleEdgeAdminPatchSupplierCatalogItem(
  request: Request,
  env: CloudflareEnv,
  itemId: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحيات غير كافية' }, 403);
  }

  const b: any = await request.json().catch(() => ({}));
  const nowIso = new Date().toISOString();
  const updates: Record<string, any> = { updated_at: nowIso };
  if (b.inMarket !== undefined) updates.in_market = Boolean(b.inMarket);
  if (b.isApproved !== undefined) {
    updates.is_approved = Boolean(b.isApproved);
    updates.market_status = Boolean(b.isApproved)
      ? 'approved'
      : String(b.marketStatus || 'pending_approval');
  } else if (b.marketStatus !== undefined) {
    updates.market_status = String(b.marketStatus);
  }
  if (b.retailPrice !== undefined) updates.retail_price = Math.max(0, Number(b.retailPrice) || 0);
  if (b.wholesalePrice !== undefined) {
    updates.wholesale_price = Math.max(0, Number(b.wholesalePrice) || 0);
  }

  let res = await supabaseRestFetch(
    env,
    `supplier_catalog_items?id=eq.${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(updates),
    }
  );

  if ((!res || !res.ok) && updates.market_status !== undefined) {
    const { market_status: _ms, ...legacyUpdates } = updates;
    res = await supabaseRestFetch(
      env,
      `supplier_catalog_items?id=eq.${encodeURIComponent(itemId)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(legacyUpdates),
      }
    );
  }

  return jsonResponse({
    success: true,
    cloudSynced: Boolean(res && res.ok),
    itemId,
    updates,
  });
}

async function handleEdgeAdminCreateSupplierOfferAlert(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحيات غير كافية' }, 403);
  }

  const b: any = await request.json().catch(() => ({}));
  const title = String(b?.title || '').trim().slice(0, 160);
  const message = String(b?.message || '').trim().slice(0, 1000);
  if (!title || !message) {
    return jsonResponse({ success: false, error: 'عنوان ونص العرض أو التنبيه مطلوبان' }, 400);
  }

  const nowIso = new Date().toISOString();
  const row = {
    id: crypto.randomUUID(),
    supplier_id: String(b?.supplierId || 'central_admin').slice(0, 120),
    supplier_brand: String(b?.supplierBrand || 'إدارة سوق موردين الشمساوية').trim().slice(0, 120),
    supplier_slug: String(b?.supplierSlug || '').trim().slice(0, 120),
    alert_type: String(b?.alertType || 'offer').slice(0, 40),
    title,
    message,
    section_id: String(b?.sectionId || 'all').slice(0, 60),
    discount_badge: String(b?.discountBadge || '').trim().slice(0, 60),
    created_at: nowIso,
  };

  const res = await supabaseRestFetch(env, 'supplier_offer_alerts', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(row),
  });

  return jsonResponse({
    success: true,
    cloudSynced: Boolean(res && res.ok),
    alert: row,
  });
}

async function handleEdgeAdminDeleteSupplierOfferAlert(
  request: Request,
  env: CloudflareEnv,
  alertId: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحيات غير كافية' }, 403);
  }

  const res = await supabaseRestFetch(
    env,
    `supplier_offer_alerts?id=eq.${encodeURIComponent(alertId)}`,
    {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    }
  );

  return jsonResponse({
    success: true,
    cloudSynced: Boolean(res && res.ok),
    deletedId: alertId,
  });
}

async function handleEdgeAdminDeleteSupplierReview(
  request: Request,
  env: CloudflareEnv,
  revId: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحيات غير كافية' }, 403);
  }

  const existingQ = await edgeSupabaseSelectRows(
    env,
    `supplier_reviews?select=id,supplier_id&id=eq.${encodeURIComponent(revId)}&limit=1`
  );
  const removedSupplierId = existingQ.rows[0]?.supplier_id || '';

  const res = await supabaseRestFetch(
    env,
    `supplier_reviews?id=eq.${encodeURIComponent(revId)}`,
    {
      method: 'DELETE',
      headers: { Prefer: 'return=minimal' },
    }
  );

  if (removedSupplierId) {
    const remQ = await edgeSupabaseSelectRows(
      env,
      `supplier_reviews?select=rating&supplier_id=eq.${encodeURIComponent(removedSupplierId)}`
    );
    const avg =
      remQ.rows.length > 0
        ? Number(
            (
              remQ.rows.reduce((sum, r) => sum + Number(r.rating || 5), 0) / remQ.rows.length
            ).toFixed(1)
          )
        : 5;
    await supabaseRestFetch(
      env,
      `platform_suppliers?id=eq.${encodeURIComponent(removedSupplierId)}`,
      {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({
          rating_stars: avg,
          reviews_count: remQ.rows.length,
          updated_at: new Date().toISOString(),
        }),
      }
    );
  }

  return jsonResponse({
    success: true,
    cloudSynced: Boolean(res && res.ok),
    deletedId: revId,
  });
}

async function handleEdgeAdminPatchSupplierB2bOrder(
  request: Request,
  env: CloudflareEnv,
  orderId: string
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user || !SUPER_ADMIN_EMAILS.has(user.email)) {
    return jsonResponse({ success: false, error: 'صلاحيات غير كافية' }, 403);
  }

  const b: any = await request.json().catch(() => ({}));
  const updates: Record<string, any> = { updated_at: new Date().toISOString() };
  if (b.status !== undefined) updates.status = String(b.status).slice(0, 60);
  if (b.notes !== undefined) updates.notes = String(b.notes).slice(0, 1000);

  const res = await supabaseRestFetch(
    env,
    `b2b_supply_orders?id=eq.${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(updates),
    }
  );

  return jsonResponse({
    success: true,
    cloudSynced: Boolean(res && res.ok),
    orderId,
    updates,
  });
}

// ============================================================================
// Authenticated Supabase Storage Cleanup (alshams-media) on Product Delete
// ============================================================================

async function handleEdgeDeleteStorageMediaUrls(
  request: Request,
  env: CloudflareEnv
): Promise<Response> {
  const user = await verifySupabaseUser(request, env);
  if (!user) {
    return jsonResponse({ success: false, error: 'تسجيل الدخول مطلوب' }, 401);
  }

  const body: any = await request.json().catch(() => ({}));
  const rawUrls: string[] = Array.isArray(body?.urls) ? body.urls : [];
  if (rawUrls.length === 0) {
    return jsonResponse({ success: true, deletedCount: 0 });
  }

  const supaUrl = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supaUrl || !serviceKey) {
    return jsonResponse({ success: false, deletedCount: 0, error: 'Storage service not configured' });
  }

  const isSuperAdmin = SUPER_ADMIN_EMAILS.has(user.email);
  const bucketMarker = `/storage/v1/object/public/${EDGE_MEDIA_BUCKET}/`;
  const prefixes: string[] = [];

  for (const raw of rawUrls.slice(0, 20)) {
    const urlStr = String(raw || '').trim();
    const idx = urlStr.indexOf(bucketMarker);
    if (idx === -1) continue;
    const rawPath = urlStr.slice(idx + bucketMarker.length).split('?')[0];
    let objectPath = '';
    try {
      objectPath = decodeURIComponent(rawPath).replace(/^\/+/, '');
    } catch {
      objectPath = rawPath.replace(/^\/+/, '');
    }
    if (!objectPath || objectPath.includes('..')) continue;
    // Allow deletion only of caller's own UID folder or migrated product paths (or Super Admin)
    const allowed =
      isSuperAdmin ||
      objectPath.startsWith(`${user.id}/`) ||
      objectPath.startsWith('migrated/products/') ||
      objectPath.startsWith('migrated/supplier_catalog_items/');
    if (allowed) {
      prefixes.push(objectPath);
    }
  }

  if (prefixes.length === 0) {
    return jsonResponse({ success: true, deletedCount: 0 });
  }

  try {
    const res = await fetch(`${supaUrl}/storage/v1/object/${EDGE_MEDIA_BUCKET}`, {
      method: 'DELETE',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefixes }),
    });
    return jsonResponse({
      success: res.ok,
      deletedCount: res.ok ? prefixes.length : 0,
    });
  } catch {
    return jsonResponse({ success: false, deletedCount: 0 });
  }
}



