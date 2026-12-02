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
}

const DEFAULT_TAYGOS_V1 = 'https://taygos-apis-768687356856.europe-west2.run.app/api/v1';
const SUPER_ADMIN_EMAILS = new Set(['hmb.top.tube@gmail.com', 'hmb.top.tupe@gmail.com']);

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
  • ث6 (الهامش Margin vs الزيادة Markup): الهامش من البيع P = TC ÷ (1 − m − c)، والزيادة على التكلفة P = TC × (1 + u) ÷ (1 − c) (زيادة 50% على التكلفة تعادل هامش 33.33% من البيع).`;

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
    headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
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
  return fetch(`${url}/rest/v1/${restPath.replace(/^\/+/, '')}`, {
    ...init,
    headers,
  });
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
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const user: any = await res.json();
    if (!user?.id) return null;
    return { id: String(user.id), email: String(user.email || '').toLowerCase() };
  } catch {
    return null;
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

  if (customPrompt) {
    return `${identityGuard}\n\n${customPrompt}\n\n${SHARED_PLATFORM_ENCYCLOPEDIA}${sharedBrainPrompt}`;
  }

  return `${identityGuard}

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
        error: 'مفتاح TAYGOS_API_KEY غير مضاف في متغيرات Cloudflare Workers.',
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

async function handleNativeEdgeApi(request: Request, url: URL, env: CloudflareEnv): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') {
    return new Response(null, { status: 204 });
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

  // 4. Platform settings (Public read from Supabase)
  if (path === '/api/platform-settings' && method === 'GET') {
    const res = await supabaseRestFetch(
      env,
      'platform_settings?select=value&key=eq.global_platform_config&limit=1',
      { method: 'GET' }
    );
    if (res && res.ok) {
      const rows: any = await res.json().catch(() => []);
      const settings = Array.isArray(rows) && rows[0]?.value ? rows[0].value : null;
      return jsonResponse({ ok: true, settings });
    }
    return jsonResponse({ ok: true, settings: null });
  }

  // 5. Public Marketplace & Suppliers Showcase
  if (path === '/api/public/marketplace' && method === 'GET') {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 24), 1), 60);
    const res = await supabaseRestFetch(
      env,
      `marketplace_products?select=id,product_name,craft_name,category,retail_price,store_price,image_url,brand_name,store_slug,currency_symbol&is_active=eq.true&order=created_at.desc&limit=${limit}`,
      { method: 'GET' }
    );
    const products = res && res.ok ? await res.json().catch(() => []) : [];
    return jsonResponse({ ok: true, products: Array.isArray(products) ? products : [] });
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
  if (path === '/api/shamousa/custom-libraries' && method === 'GET') {
    return jsonResponse({ ok: true, libraries: [] });
  }
  if (path === '/api/ai/global-memory' && method === 'GET') {
    const brain = await fetchSharedBrainChannel(env);
    return jsonResponse({ ok: true, memories: brain.memories });
  }
  if (path === '/api/ai/session') {
    return jsonResponse({ ok: true, messages: [] });
  }
  if (path === '/api/shamousa/knowledge/metrics-event' || path === '/api/shamousa/knowledge/unanswered') {
    return jsonResponse({ ok: true });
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

    // Instant deterministic identity guard (never leaks OpenAI/vendor)
    if (!images?.length) {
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

    // Instant deterministic identity guard (never leaks OpenAI/vendor)
    if (message && !images?.length) {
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

  // Default fallback for unmapped advanced Express-only routes
  return jsonResponse(
    {
      ok: false,
      error: 'هذا المسار المتقدم يتطلب ربط خادم Node/Express خارجي عبر BACKEND_API_ORIGIN.',
      path,
    },
    501
  );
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
): Promise<{ title: string; description: string; image: string; pageUrl: string }> {
  const defaultTitle = 'منظومة الشمساوية';
  const defaultDesc =
    'منظومة سحابية متكاملة لفناني الحرف اليدوية والموردين لإدارة التكاليف والمخزون والمتاجر الذكية.';
  const defaultImage = `${url.origin}/og-image.jpg`;
  const pageUrl = `${url.origin}${url.pathname}`;

  // Detect workshop / supplier public store links: /s/:slug, /w/:slug, /store/:slug, /supplier/:slug
  const storeMatch = url.pathname.match(/^\/(s|w|store|supplier)\/([^/]+)/i);
  if (!storeMatch) {
    return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
  }

  const prefix = storeMatch[1].toLowerCase();
  const slug = sanitizeSlug(decodeURIComponent(storeMatch[2]));
  if (!slug) {
    return { title: defaultTitle, description: defaultDesc, image: defaultImage, pageUrl };
  }

  try {
    const isSupplier = prefix === 'supplier';
    const table = isSupplier ? 'platform_suppliers' : 'workshops';
    const cols = isSupplier
      ? 'brand_name,owner_name,logo_url,status'
      : 'brand_name,artist_name,logo_url,status';
    const res = await supabaseRestFetch(
      env,
      `${table}?select=${cols}&store_slug=ilike.${encodeURIComponent(slug)}&limit=1`
    );
    if (res && res.ok) {
      const rows: any = await res.json().catch(() => []);
      const row = Array.isArray(rows) ? rows[0] : null;
      if (row && row.status !== 'banned') {
        const name = String(row.brand_name || row.artist_name || row.owner_name || '').trim();
        const rawLogo = String(row.logo_url || '').trim();
        const safeLogo =
          rawLogo.startsWith('https://') || rawLogo.startsWith('http://')
            ? rawLogo
            : rawLogo.startsWith('/') && !rawLogo.startsWith('//')
            ? `${url.origin}${rawLogo}`
            : defaultImage;
        if (name) {
          return {
            title: `${name} | منظومة الشمساوية`,
            description: isSupplier
              ? `تصفح خامات وأسعار ${name} على منظومة الشمساوية للموردين والورش.`
              : `تصفح أحدث المشغولات اليدوية من متجر ${name} على منظومة الشمساوية.`,
            image: safeLogo,
            pageUrl,
          };
        }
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

  const assetRes = await env.ASSETS.fetch(request);
  const pathname = url.pathname.toLowerCase();
  const contentType = (assetRes.headers.get('Content-Type') || '').toLowerCase();

  // Never let browser or edge CDN cache Service Worker or Manifest across deploys
  if (
    pathname === '/sw.js' ||
    pathname === '/registerSW.js'.toLowerCase() ||
    pathname === '/manifest.webmanifest'
  ) {
    const headers = new Headers(assetRes.headers);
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

  // For HTML responses: enforce instant zero-stale caching + inject dynamic absolute OpenGraph URLs
  if (contentType.includes('text/html')) {
    const html = await assetRes.text();
    const og = await resolveDynamicOgForPath(url, env);
    const safeTitle = escapeHtmlAttr(og.title);
    const safeDesc = escapeHtmlAttr(og.description);
    const safeImg = escapeHtmlAttr(og.image);
    const safeUrl = escapeHtmlAttr(og.pageUrl);

    let updatedHtml = html
      .replace(/https:\/\/alshamsawya\.egcraft\.workers\.dev/gi, url.origin)
      .replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${safeUrl}" />`)
      .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${safeUrl}" />`)
      .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
      .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
      .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${safeImg}" />`)
      .replace(/<meta\s+property="og:image:secure_url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image:secure_url" content="${safeImg}" />`)
      .replace(/<meta\s+itemprop="image"\s+content="[^"]*"\s*\/?>/i, `<meta itemprop="image" content="${safeImg}" />`)
      .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
      .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
      .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImg}" />`);

    const headers = new Headers(assetRes.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'no-cache, no-store, must-revalidate, max-age=0');
    headers.set('CDN-Cache-Control', 'no-store');
    headers.set('Pragma', 'no-cache');
    headers.delete('Content-Length');

    return applySecurityHeaders(
      new Response(updatedHtml, {
        status: assetRes.status,
        statusText: assetRes.statusText,
        headers,
      })
    );
  }

  return applySecurityHeaders(assetRes);
}

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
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
        return applySecurityHeaders(upstreamRes);
      }

      // Run natively on Cloudflare Edge using Variables & Secrets configured in Cloudflare Workers!
      const edgeRes = await handleNativeEdgeApi(request, url, env);
      return applySecurityHeaders(edgeRes);
    }

    // Serve SPA, Service Worker & dynamic OpenGraph HTML directly from Cloudflare edge
    return serveEdgeAssetWithFreshnessAndOg(request, url, env);
  },
};
