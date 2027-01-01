import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import supabaseConfig from '../supabase-config.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const BACKUP_FILE = path.resolve(DATA_DIR, 'ai_global_memory.json');

// Initialize Supabase service/anon client
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || supabaseConfig.url;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  supabaseConfig.publishableKey;
const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

export interface GlobalMemoryRecord {
  id: string;
  agent_type: 'shamousa' | 'falcon' | 'both';
  title: string;
  rules: string;
  metadata?: any;
  is_active: boolean;
  created_at: string;
}

export interface TrainingSession {
  in_training_mode: boolean;
  agent_type: 'shamousa' | 'falcon';
  user_email: string;
  buffer: string[];
  currentDraft: string;
  startedAt: string;
}

// In-memory sessions indexed by normalized email
const trainingSessions = new Map<string, TrainingSession>();

// In-memory memory cache for instant prompt injection
let cachedMemories: GlobalMemoryRecord[] = [];
let lastCacheUpdate = 0;

// Ensure local storage directory exists
try {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(BACKUP_FILE)) {
    const raw = fs.readFileSync(BACKUP_FILE, 'utf-8');
    cachedMemories = JSON.parse(raw);
  }
} catch (e) {
  console.warn('[AI Global Memory] Local cache init warning:', e);
}

export const PRIMARY_OWNER_EMAIL = 'hmb.top.tube@gmail.com';
const dynamicActiveAdminEmails = new Set<string>(['cruch.ropes@gmail.com']);

/**
 * Primary Owner check (Tier 1 - Immutable):
 * Only hmb.top.tube@gmail.com (Eng. Hossam / الباشمهندس حسام)
 */
export function isPrimaryOwner(email?: string): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.toLowerCase().trim() === PRIMARY_OWNER_EMAIL;
}

/**
 * Sync active delegated admin emails loaded from Supabase platform_settings
 */
export function setDynamicAdminEmails(emails: string[]): void {
  dynamicActiveAdminEmails.clear();
  for (const raw of emails) {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean && clean.includes('@') && clean !== PRIMARY_OWNER_EMAIL) {
      dynamicActiveAdminEmails.add(clean);
    }
  }
}

/**
 * Super Admin / Active Admin Team check:
 * Primary Owner (hmb.top.tube@gmail.com) + any active delegated admin promoted by the Primary Owner
 */
export function isSuperAdmin(email?: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.toLowerCase().trim();
  if (normalized === PRIMARY_OWNER_EMAIL) return true;
  return dynamicActiveAdminEmails.has(normalized);
}

/**
 * Persist cache to local JSON backup
 */
function saveLocalBackup() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(BACKUP_FILE, JSON.stringify(cachedMemories, null, 2), 'utf-8');
  } catch (err) {
    console.error('[AI Global Memory] Failed saving local backup:', err);
  }
}

export const OFFICIAL_AGENT_IDENTITY_REPLY: Record<'falcon' | 'shamousa', string> = {
  falcon:
    'أنا صقر في منظومة الشمساوية التابعة لشركة الشمس كرافت.. برمجتي وتغذيتي بالمعلومات والخبرة كلها تمت على يد الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس المنظومة، وهو اللي حطني في المكان ده عشان أكون سند لكل حرفي وفنان ومورد.',
  shamousa:
    'أنا شموسة، مديرة أعمالك في منظومة الشمساوية التابعة لشركة الشمس كرافت.. برمجتي وتغذيتي بالمعلومات والخبرة كلها تمت على يد الباشمهندس حسام بسيوني، كبير عيلة الشمساوية ومؤسس المنظومة، وهو اللي حطني في المكان ده عشان أكون سند لكل حرفي وفنان ومورد.',
};

export const SHARED_PLATFORM_ENCYCLOPEDIA_FOR_FALCON = `## 🔗 قناة المعرفة المشتركة الكاملة مع شموسة — موسوعة شاشات وأنظمة منظومة الشمساوية (صقر يعرف كل ما تعرفه شموسة وأكثر):
- قناة تواصل معرفي حية ومباشرة بينك (صقر) وبين شموسة (مديرة أعمال الورشة): أي معلومة أو قاعدة أو تحديث في المنظومة عند شموسة متاح لديك فوراً، وأنت تضيف عليه التحليل الهندسي العميق ومعادلات التصنيع والتسعير المتقدمة.
- 🏠 الرئيسية وأعلى القائمة الجانبية: في كل شاشة شريط علوي للرجوع والعودة لـ [الرئيسية]، وفي أعلى القائمة الجانبية [🏠 الرئيسية] و [👤 صفحتي الشخصية].
- 📋 بطاقة [هلخصهالك] للورش والفنانين (executive_brief): تشرح وضع الورشة بالعامية المصرية الراقية بدون مصطلحات دائن ومدين (المدير المالي: كاش / إنستاباي وبنك / محافظ وعهد، لينا كام بره وعند مين بالاسم مع تحذير المتأخرين وزر [📲 تذكير لطيف بالواتساب]، وعلينا كام ولمين؛ مدير المخزن: قيمة مخزن الخامات والمنتجات والأكثر/الأقل حركة).
- 📋 بطاقة [هلخصهالك للموردين] (supplier_executive_brief): إجمالي السيولة (خزينة المالك + عهد الفروع قبل التوريد)، التوريدات المعلقة، لينا كام بره عند الورش والعملاء، علينا كام للمصانع، تقييم المخزون والنواقص، ومبيعات كاشير POS اليوم.
- 🖼️ نظام الحماية والتراجع عن الصور (مهلة 8 ساعات + زر "لن أتراجع"): عند تغيير شعار البراند أو الصورة الشخصية تُحفظ النسخة السابقة مؤقتاً 8 ساعات للتراجع، ويمكن حذفها فوراً بزر [لن أتراجع].
- 👤 صفحتي الشخصية ومعرض الـ 6 أعمال ومصفوفة الظهور: يكتب الفنان/المورد قصته ويرفع حتى 6 صور مميزة بضغط تلقائي خفيف ويعاين صفحته بعين الفنانين أو الموردين أو العملاء.
- 👨‍👩‍👧‍👦 مجتمع عيلة الشمساوية (طبلية العيلة والشات): منشورات وشات حي للعيلة، والضغط على صورة أي عضو يفتح صفحته الشخصية.
- 🚚 منظومة الموردين B2B وسوق موردين الشمساوية:
  • للورش: سوق موردين الشمساوية للخامات المعتمدة، شرائح الكميات المتدرجة، تبويب [⚖️ مقارنة أسعار الموردين]، تقييمات الورش، وطلبات B2B تسمّع في المخزن والخزينة.
  • للموردين — منظومة الفروع والـ POS والـ ERP (بدون صور في المخازن للسرعة):
    1) [🌿 مركز قيادة الفروع والخزينة]: شجرة الفروع والمخزن الرئيسي، فرع واحد مجاني وطلب فروع إضافية بموافقة السوبر أدمن، واستلام توريدات الفروع بزر [تأكيد استلام الفلوس].
    2) [🛒 كاشير نقاط البيع POS]: بحث لحظي بالاسم/الكود/القسم، بيع بالوزن والكسور، ربط العميل بالهاتف، عميل فرع vs أونلاين، دفع (كاش/إنستاباي/محفظة/آجل)، فتح/تقفيل الوردية، وطباعة إيصال حراري 80 ملم احترافي.
    3) [🏭 المخازن وكارت الصنف والمصانع]: أكواد SKU تلقائية، معامل تحويل الوحدات، التحويل المخزني بين الفروع بخطوتين (شحن ⇠ تأكيد استلام)، وكارت الصنف وفواتير المصانع.
    4) [🖥️ شؤون العاملين وتثبيت الشاشات HR]: حضور وانصراف وجزاءات وحوافز وسلف ورواتب، وتثبيت الشاشة على جهاز الفرع (Kiosk Lock) مع فك التثبيت برقم المالك السري (PIN).
- 🎨 لوحة السوبر أدمن — [هندسة الواجهات والقوائم] و[متجر سمات صفحة الهبوط]: يملك الباشمهندس حسام بسيوني استوديو سحب وإفلات كامل للتحكم في شاشات بوابة الفنانين والموردين، بالإضافة إلى **38 سمة معمارية لصفحة الهبوط** (ثابتة ومتحركة 3D) مع معاينات بصرية، صورة غلاف خلف النص بتحكم في الشفافية والضبابية، عرض فيديو تعريفي، ونافذة عرض ترحيبي منبثقة.
- 🏪 **لوحة تحكم واستوديو المتجر (مفتوحة لكل الفنانين والموردين والأسواق)**: **74 سمة متجر** بهيكلة معمارية متنوعة + **مكتبة 50 لوحة ألوان منسقة** متوافقة مع التباين + **استوديو الخطوط والأحجام** (13 خطاً عربياً و10 خطوط إنجليزية + التحكم في وزن وحجم العناوين والنصوص) + **السحب والإفلات** لترتيب الأقسام والمنتجات + **نمط الحركة (ثابت / متحرك / 3D تفاعلي)** + **نافذة العرض الترحيبي (عند فتح الرابط أو مسح QR)** مع كوبون خصم بنسخ فوري.
- 👤 **سمات صفحتي الشخصية**: يملك كل فنان ومورد داخل [صفحتي الشخصية] استوديو خاص يضم **12 سمة شخصية** + مكتبة الـ 50 لوحة ألوان + الخطوط العربية والإنجليزية + الحركة الثابتة و 3D لتخصيص صفحته الشخصية التي يراها أعضاء العيلة والعملاء.
- 📦 الأرشيف والكتالوج والحاسبة: [أرشيف المنتجات]، [منصتي والكتالوج]، [حاسبة التكاليف] (مع زر 🧮 تصدير للحاسبة من شات صقر)، [الخزينة والعهد]، [دفتر الحسابات]، [الأصول الثابتة]، [الموارد البشرية]، و[قفل الشهر].
- 🦅 **أداة «صمّم لي بوست» والروابط المستقلة ومسار الترحيب**: يضم صقر أداة [صمّم لي بوست] لتوليد بوست إعلاني جاهز لمنتجات المتجر (مربع 1:1 أو طولي 9:16) بكود QR وكابشن بيعي، بالإضافة لحاسبة التسعير المجانية بدون تسجيل (/free-calculator)، و20 رابطاً دعائياً مستقلاً للباقات (/go/...)، ومسار الترحيب الذكي (100 نقطة في محفظة الباقات).
- 💻 **تطبيقات سطح المكتب (ويندوز EXE ولينكس AppImage/deb) والأندرويد (APK) والعمل أوفلاين والتحديث الصامت**: تعمل المنظومة كنسخة واحدة أونلاين وأوفلاين معاً مع مزامنة سحابية تلقائية، ويدعم تطبيق سطح المكتب تحديثاً صامتاً في الخلفية بدون أي نوافذ حوار أو إشعارات نظام — تظهر فقط شيب صغيرة في ركن الشاشة («جاري التحديث» ثم «التحديث جاهز — اضغط للتثبيت»)، كما يدعم تطبيق الأندرويد تحديثات OTA التلقائية، وتتوفر نسخة PWA للآيفون وسفاري.
- 🛡️ **تقارير الأعطال الاختيارية وحماية الخصوصية (إعدادات الحساب ⇠ تبويب «تقارير الأعطال»)**: ميزة اختيارية مقفولة افتراضياً 100%؛ لا يُرسل أي بايت قبل موافقة المستخدم الصريحة، وعند التفعيل يُرسل فقط سطر تقني منقّى عن سبب العطل وإصدار التطبيق ونوع الجهاز (حد أقصى 5 تقارير/جلسة بدون تكرار وبدون التأثير على الأداء)، وممنوع تماماً إرسال أي بيانات عمل أو عملاء أو أسعار أو أرقام هواتف أو إيميلات أو توكنات.`;

function normalizeIdentityQuery(raw: string): string {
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

/**
 * Deterministic direct identity responder: if the user explicitly asks who designed, built,
 * trained, or owns Falcon/Shamousa, return the exact official Al-Shamsawiyah answer immediately
 * so no upstream LLM (like OpenAI OSS on Groq) can ever leak a foreign vendor identity.
 */
export function getDirectIdentityReply(agent: 'falcon' | 'shamousa', rawMessage: string): string | null {
  const norm = normalizeIdentityQuery(rawMessage);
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
    return OFFICIAL_AGENT_IDENTITY_REPLY[agent];
  }
  return null;
}

/**
 * Post-generation safety shield: strips/replaces any accidental third-party LLM vendor
 * self-identification (OpenAI, ChatGPT, Google, Gemini, Groq, Meta, Anthropic, "نموذج لغة تم تطويره...")
 * so Falcon and Shamousa ALWAYS stay 100% faithful to Al-Shamsawiyah & Eng. Hossam Bassiouny.
 */
export function sanitizeAgentIdentityLeak(agent: 'falcon' | 'shamousa', rawReply: string): string {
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
    return OFFICIAL_AGENT_IDENTITY_REPLY[agent];
  }
  return reply;
}

/**
 * Fetch active memories from Supabase or fallback cache.
 * LIVE SHARED CHANNEL: Both Falcon and Shamousa receive ALL active memories
 * (falcon + shamousa + both) so they stay 100% synchronized in real time!
 */
export async function getActiveGlobalMemories(agentType?: 'shamousa' | 'falcon'): Promise<GlobalMemoryRecord[]> {
  const now = Date.now();
  // Refresh cache every 15 seconds or use local memory
  if (now - lastCacheUpdate > 15000) {
    try {
      const { data, error } = await supabase
        .from('ai_global_memory')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        cachedMemories = data.map((d: any) => ({
          id: String(d.id),
          agent_type: (d.agent || d.agent_type || 'both') as any,
          title: d.title || d.category || 'توجيه وقاعدة هندسية معتمدة',
          rules: d.content || d.rules || '',
          metadata: d.metadata || {},
          is_active: d.is_active !== false,
          created_at: d.created_at || new Date().toISOString(),
        }));
        lastCacheUpdate = now;
        saveLocalBackup();
      }
    } catch {
      // Supabase table or query error, safely use cachedMemories
    }
  }

  const active = cachedMemories.filter((m) => m.is_active);
  if (!agentType) return active;

  // Prioritize the requested agent's own rules first, then 'both', then partner agent's rules
  // so Falcon ALWAYS inherits everything Shamousa knows and vice-versa!
  return [...active].sort((a, b) => {
    const rank = (t?: string) => (t === agentType ? 0 : t === 'both' || !t ? 1 : 2);
    return rank(a.agent_type) - rank(b.agent_type);
  });
}

/**
 * Formats active global memories AND Shamousa's published Knowledge Store entries
 * into a unified shared brain channel injected into BOTH Falcon and Shamousa prompts.
 */
export async function buildGlobalMemoryPrompt(agentType: 'shamousa' | 'falcon'): Promise<string> {
  const memories = await getActiveGlobalMemories(agentType);
  if (memories.length === 0) return '';

  const blocks: string[] = [];
  const sharedKbQaBlocks: string[] = [];

  for (const m of memories) {
    // Extract published Q&A knowledge entries from __SHAMOUSA_KNOWLEDGE_STORE_V2__
    if (m.title === '__SHAMOUSA_KNOWLEDGE_STORE_V2__' && m.metadata && Array.isArray(m.metadata.entries)) {
      const publishedEntries = m.metadata.entries
        .filter((e: any) => e && (e.status === 'published' || !e.status) && (e.title || e.question) && (e.answer || e.reply))
        .slice(0, 25);
      for (const entry of publishedEntries) {
        const q = String(entry.title || entry.question || '').trim().slice(0, 140);
        const a = String(entry.answer || entry.reply || '').trim().slice(0, 320);
        if (q && a) {
          sharedKbQaBlocks.push(`• س: ${q}\n  ج: ${a}`);
        }
      }
      continue;
    }

    if (m.rules && m.rules.trim()) {
      const sourceLabel =
        m.agent_type === 'shamousa'
          ? 'قناة شموسة'
          : m.agent_type === 'falcon'
          ? 'قناة صقر'
          : 'مشترك صقر+شموسة';
      blocks.push(`[قاعدة معتمدة #${blocks.length + 1} (${sourceLabel}) - ${m.title || 'توجيه هندسي وتطبيقي'}]:\n${m.rules}`);
    }
  }

  if (blocks.length === 0 && sharedKbQaBlocks.length === 0) return '';

  let out = `\n\n## 🧠 قناة المعرفة المشتركة الحية بين صقر وشموسة (معتمدة من الباشمهندس حسام بسيوني):
تعتبر هذه القواعد والمعارف المشتركة بين صقر وشموسة نافذة وملزمة في كافة ردودك وتحليلاتك لجميع المستخدمين:\n`;

  if (blocks.length > 0) {
    out += `${blocks.slice(0, 30).join('\n\n---\n\n')}\n`;
  }
  if (sharedKbQaBlocks.length > 0) {
    out += `\n### 📚 خلاصة المخزن المعرفي المشترك (إجابات معتمدة متبادلة بين شموسة وصقر):\n${sharedKbQaBlocks.join('\n')}\n`;
  }
  return out;
}

export async function getAllGlobalMemories(agentType?: 'shamousa' | 'falcon'): Promise<GlobalMemoryRecord[]> {
  try {
    const { data, error } = await supabase
      .from('ai_global_memory')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && Array.isArray(data) && data.length > 0) {
      cachedMemories = data.map((d: any) => ({
        id: String(d.id),
        agent_type: (d.agent || d.agent_type || 'both') as any,
        title: d.title || d.category || 'توجيه وقاعدة هندسية معتمدة',
        rules: d.content || d.rules || '',
        metadata: d.metadata || {},
        is_active: d.is_active !== false,
        created_at: d.created_at || new Date().toISOString(),
      }));
      lastCacheUpdate = Date.now();
      saveLocalBackup();
    }
  } catch {
    // fallback to cache
  }

  return cachedMemories.filter((m) => {
    if (!agentType) return true;
    return m.agent_type === agentType || m.agent_type === 'both' || !m.agent_type;
  });
}

export async function deleteGlobalMemoryRecord(id: string, scopedClient?: any): Promise<boolean> {
  if (!id) return false;
  cachedMemories = cachedMemories.filter((m) => String(m.id) !== String(id));
  lastCacheUpdate = Date.now();
  saveLocalBackup();

  const clientToUse = scopedClient || supabase;
  try {
    await clientToUse.from('ai_global_memory').delete().eq('id', id);
  } catch {
    // ignore if local-only memory id
  }
  return true;
}

/**
 * Save new memory record to Supabase and cache
 */
export async function saveGlobalMemoryRecord(record: {
  agent_type: 'shamousa' | 'falcon';
  title: string;
  rules: string;
  metadata?: any;
  scopedClient?: any;
}): Promise<GlobalMemoryRecord> {
  const newEntry: GlobalMemoryRecord = {
    id: 'mem_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
    agent_type: record.agent_type,
    title: record.title || `جلسة تدريب برمجية - ${new Date().toLocaleDateString('ar-EG')}`,
    rules: record.rules,
    metadata: {
      author: 'الباشمهندس حسام',
      author_email: 'hmb.top.tube@gmail.com',
      created_at: new Date().toISOString(),
      ...(record.metadata || {}),
    },
    is_active: true,
    created_at: new Date().toISOString(),
  };

  // 1. Add to cache & local file immediately
  cachedMemories.unshift(newEntry);
  lastCacheUpdate = Date.now();
  saveLocalBackup();

  // 2. Try persisting to Supabase with real table columns (agent, content, category)
  const clientToUse = record.scopedClient || supabase;
  try {
    const { data, error } = await clientToUse
      .from('ai_global_memory')
      .insert([
        {
          agent: newEntry.agent_type,
          content: newEntry.rules,
          category: newEntry.title,
          is_active: true,
        },
      ])
      .select();

    if (!error && data?.[0]) {
      newEntry.id = String(data[0].id || newEntry.id);
    } else if (error) {
      // Try alternate schema with agent_type and rules
      await clientToUse
        .from('ai_global_memory')
        .insert([
          {
            agent_type: newEntry.agent_type,
            title: newEntry.title,
            rules: newEntry.rules,
            metadata: newEntry.metadata,
            is_active: true,
          },
        ])
        .select()
        .catch(() => {});
    }
  } catch (e) {
    console.warn('[AI Global Memory] Supabase insert warning (local cache active):', e);
  }

  return newEntry;
}

/**
 * Retrieve or initialize active training session
 */
export function getTrainingSession(email: string, agentType: 'shamousa' | 'falcon'): TrainingSession {
  const key = `${email.toLowerCase().trim()}_${agentType}`;
  let session = trainingSessions.get(key);
  if (!session) {
    session = {
      in_training_mode: false,
      agent_type: agentType,
      user_email: email,
      buffer: [],
      currentDraft: '',
      startedAt: new Date().toISOString(),
    };
    trainingSessions.set(key, session);
  }
  return session;
}

export function clearTrainingSession(email: string, agentType: 'shamousa' | 'falcon') {
  const key = `${email.toLowerCase().trim()}_${agentType}`;
  trainingSessions.delete(key);
}

/**
 * Normalizes input text for keyword matching
 */
function normalizeText(text: string): string {
  return text
    .trim()
    .replace(/[ـ\s]+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ي$/g, 'ى');
}

/**
 * AI Summarizer to formulate instructions into solid engineering rules
 */
export async function summarizeTrainingInstructions(rawContent: string): Promise<string> {
  const prompt = `أنت المساعد الذكي والمحلل الهندسي المسؤول عن صياغة وتوثيق القواعد البرمجية لمنظومة الشمساوية تحت إشراف الباشمهندس حسام.
قم بتحليل التعليمات والبيانات والمعادلات الحرفية التالية وإعادة صياغتها كقواعد برمجية وهندسية صلبة ومركزة ومحكمة ومقسمة ببنود واضحة جاهزة للحفظ والاعتماد:

[المحتوى الفني والتعليمات]:
${rawContent}

القواعد المطلوبة:
- صياغة هندسية دقيقة وقاطعة بدون أي مقدمات إنشائية أو رغي.
- تقسيم القواعد إلى بنود مرقمة وواضحة (مثال: [قاعدة 1 - المعادلة الفنية]، [قاعدة 2 - سياسة التسعير]).
- إبراز كافة المعادلات الرياضية بدقة (رموز وأرقام).
- جاهزة للاعتماد في الذاكرة الدائمة للذكاء الاصطناعي لكافة الورش.`;

  const {
    getGroqApiKeys,
    getFanarApiKey,
    resolveAgentGeminiKey,
    createGeminiClientForAgent,
    PRIMARY_GEMINI_MODEL,
    ACTIVE_GROQ_CHAT_MODELS,
    isGeminiKeyCircuitOpen,
    tripGeminiKeyCircuit,
  } = await import('./googleSearchService.js');

  // 1. Groq attempt across all configured working keys
  for (const groqKey of getGroqApiKeys()) {
    for (const model of ACTIVE_GROQ_CHAT_MODELS) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.3,
            max_tokens: 1500,
          }),
        });
        if (res.ok) {
          const data: any = await res.json();
          const content = String(data?.choices?.[0]?.message?.content || '')
            .replace(/<think>[\s\S]*?<\/think>/gi, '')
            .trim();
          if (content) return content;
        }
      } catch (e) {
        console.warn(`[AI Global Memory] Groq summarizer (${model}) warning:`, e);
      }
    }
  }

  // 2. Fanar Arabic AI fallback
  const fanarKey = getFanarApiKey();
  if (fanarKey) {
    try {
      const res = await fetch('https://api.fanar.qa/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fanarKey}`,
        },
        body: JSON.stringify({
          model: 'Fanar',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.3,
          max_tokens: 1200,
        }),
      });
      if (res.ok) {
        const data: any = await res.json();
        const txt = String(data?.choices?.[0]?.message?.content || '').trim();
        if (txt) return txt;
      }
    } catch (e) {
      console.warn('[AI Global Memory] Fanar summarizer warning:', e);
    }
  }

  // 3. Gemini fallback (with circuit breaker protection)
  const geminiKey = resolveAgentGeminiKey('shamousa');
  if (geminiKey && !isGeminiKeyCircuitOpen(geminiKey)) {
    try {
      const ai = createGeminiClientForAgent('shamousa');
      const resp = await ai.models.generateContent({
        model: PRIMARY_GEMINI_MODEL,
        contents: prompt,
      });
      const txt = resp?.text?.trim();
      if (txt) return txt;
    } catch (e) {
      tripGeminiKeyCircuit(geminiKey, e);
      console.warn('[AI Global Memory] Gemini summarizer warning:', e);
    }
  }

  // Fallback direct structuring
  const lines = rawContent.split('\n').filter((l) => l.trim().length > 0);
  return lines.map((line, idx) => `[قاعدة معتمدة #${idx + 1}]:\n${line}`).join('\n\n');
}

/**
 * Handle Interactive Super Admin Training Flow
 */
export async function processTrainingInteraction(
  agentType: 'shamousa' | 'falcon',
  rawMessage: string,
  userEmail: string,
  aiSummarizer?: (text: string) => Promise<string>,
  scopedClient?: any
): Promise<{ handled: boolean; reply: string; inTrainingMode: boolean }> {
  if (!isSuperAdmin(userEmail)) {
    return { handled: false, reply: '', inTrainingMode: false };
  }

  const effectiveSummarizer = aiSummarizer || summarizeTrainingInstructions;

  const session = getTrainingSession(userEmail, agentType);
  const trimmed = rawMessage.trim();
  const normalized = normalizeText(trimmed);

  // 1. Keyword: "هبرمجك"
  if (normalized === 'هبرمجك' || normalized.includes('هبرمجك')) {
    session.in_training_mode = true;
    session.buffer = [];
    session.currentDraft = '';

    const exactReply =
      agentType === 'shamousa'
        ? 'حبيبي ياهندسه ,, شموسه بين إديك وجاهزه لبرمجتك .. تحب تعمل ايه النهارده!'
        : 'ربنا يخليك لينا يا باشمهندس حسام .. تعيش وتبرمجنا .. انا جاهز وتحت أمرك .. اتفضل إبدأ !!';

    return {
      handled: true,
      reply: exactReply,
      inTrainingMode: true,
    };
  }

  // If not currently in training mode, don't intercept normal conversation
  if (!session.in_training_mode) {
    return { handled: false, reply: '', inTrainingMode: false };
  }

  // 2. Keyword: "كده تمام" (Finish and exit training mode)
  if (
    normalized === 'كده تمام' ||
    normalized === 'كدا تمام' ||
    normalized.startsWith('كده تمام') ||
    normalized.startsWith('كدا تمام') ||
    normalized.includes('كده تمام') ||
    normalized.includes('كدا تمام')
  ) {
    session.in_training_mode = false;
    session.buffer = [];
    session.currentDraft = '';

    const ack =
      agentType === 'shamousa'
        ? 'تمام يا باشمهندس حسام 🌞، خرجنا من وضع البرمجة والتدريب وكل القواعد والمعلومات بقت شغالة ومطبقة فوراً مع كل الناس والشغل زي الألف!'
        : 'تمام التمام يا باشمهندس حسام 🦅، تم الخروج من وضع التدريب وكافة القواعد والمعادلات الهندسية المعتمدة أصبحت نافذة في المنظومة بالكامل!';

    return {
      handled: true,
      reply: ack,
      inTrainingMode: false,
    };
  }

  // 3. Keyword: "احفظ" (Save the current draft/buffer to ai_global_memory)
  if (
    normalized === 'احفظ' ||
    normalized.startsWith('احفظ') ||
    normalized.includes('احفظ') ||
    normalized === 'احفظ يا صقر' ||
    normalized === 'احفظي يا شموسه'
  ) {
    const rulesToSave =
      session.currentDraft ||
      (session.buffer.length > 0
        ? session.buffer.join('\n\n')
        : 'قواعد تدريبية عامة معتمدة من الباشمهندس حسام');

    await saveGlobalMemoryRecord({
      agent_type: agentType,
      title: `قواعد برمجية معتمدة (${agentType === 'shamousa' ? 'شموسة' : 'صقر'})`,
      rules: rulesToSave,
      scopedClient,
    });

    session.buffer = [];
    session.currentDraft = '';

    // Exact response required by prompt:
    const exactReply = 'تم الحفظ بسلام .. في أي حاجه تانيه هنعملها النهارده؟';

    return {
      handled: true,
      reply: exactReply,
      inTrainingMode: true,
    };
  }

  // 4. Keyword: "هنكمل" (Continue receiving new inputs)
  if (
    normalized === 'هنكمل' ||
    normalized.startsWith('هنكمل') ||
    normalized.includes('هنكمل') ||
    normalized === 'يلا نكمل' ||
    normalized === 'نكمل'
  ) {
    return {
      handled: true,
      reply:
        agentType === 'shamousa'
          ? 'معاك يا باشمهندس وسامعاك بكل تركيز.. اتفضل كمل باقي التعليمات أو البيانات!'
          : 'معاك وتحت أمرك يا باشمهندس حسام.. اتفضل اطرح باقي المعادلات والتوجيهات الفنية!',
      inTrainingMode: true,
    };
  }

  // 5. Keyword: "فهمت ؟!" / "فهمت؟!" / "فهمت؟" / "فهمت"
  if (
    normalized.startsWith('فهمت') ||
    normalized.includes('فهمت') ||
    trimmed.includes('فهمت ؟!') ||
    trimmed.includes('فهمت؟!') ||
    trimmed.includes('فهمت؟') ||
    trimmed.includes('فهمت!')
  ) {
    const rawContent = session.buffer.join('\n\n');

    let formattedRules = '';
    if (effectiveSummarizer && rawContent.trim()) {
      try {
        formattedRules = await effectiveSummarizer(rawContent);
      } catch (e) {
        console.warn('[AI Global Memory] Summarizer error, falling back to direct synthesis:', e);
      }
    }

    if (!formattedRules) {
      formattedRules = session.buffer
        .map((b, i) => `• قاعدة برمجية #${i + 1}:\n${b}`)
        .join('\n\n');
    }

    session.currentDraft = formattedRules;

    const reply = `كله تمام وزي الفل 🫡✨

إليك التحليل المنطقي والهندسي وإعادة الصياغة الشاملة لكافة ما تفضلت به ومستعد لحفظه كقواعد برمجية صلبة:

${formattedRules}

---
💡 جاهز للأمر التالي:
- اكتب "احفظ" لاعتماد هذه القواعد فوراً وتعميمها في عقل المنظومة لكافة المستخدمين.
- أو اكتب "عدل كذا وكذا" لإعادة ضبط أي جزئية.
- أو اكتب "هنكمل" لإضافة نقاط جديدة.`;

    return {
      handled: true,
      reply,
      inTrainingMode: true,
    };
  }

  // 6. Keyword: "عدل ..." (Adjust previous draft)
  if (normalized.startsWith('عدل') || normalized.startsWith('تعديل')) {
    const modification = trimmed;
    session.buffer.push(`[تعديل وتصحيح]: ${modification}`);

    const rawContent = session.buffer.join('\n\n');
    let updatedRules = '';
    if (effectiveSummarizer) {
      try {
        updatedRules = await effectiveSummarizer(
          `القواعد السابقة:\n${session.currentDraft}\n\nطلب التعديل الجديد:\n${modification}`
        );
      } catch (e) {
        console.warn('[AI Global Memory] Adjustment summarizer failed:', e);
      }
    }

    if (!updatedRules) {
      updatedRules = `${session.currentDraft}\n\n• تم الأخذ في الاعتبار التعديل التالي:\n${modification}`;
    }

    session.currentDraft = updatedRules;

    const reply = `كله تمام وزي الفل، تم تعديل وضبط القواعد الهندسية والبرمجية وفق توجيهاتك يا باشمهندس:

${updatedRules}

---
جاهز لتنفيذ أمرك: اكتب "احفظ" للحفظ الفوري أو "هنكمل" للاستمرار.`;

    return {
      handled: true,
      reply,
      inTrainingMode: true,
    };
  }

  // 7. General Instruction during Training Session:
  // Accumulate in buffer and confirm receipt politely
  session.buffer.push(trimmed);

  const reply =
    agentType === 'shamousa'
      ? `استوعبت النقطة دي وسجلتها معايا في جلسة التدريب يا باشمهندس حسام 🌞.\nتقدر تكمل شرحك، ولما تخلص اكتب لي: "فهمت ؟!" عشان ألخصها لك في صيغة قواعد برمجية صلبة.`
      : `تمام يا باشمهندس حسام، تم استيعاب هذه الجزئية الفنية وإضافتها لمحور الجلسة 🦅.\nاتفضل كمل باقي الشرح أو المعادلات، ولما تكتفي اكتب: "فهمت ؟!" لعرض الصياغة الهندسية الكاملة الجاهزة للحفظ.`;

  return {
    handled: true,
    reply,
    inTrainingMode: true,
  };
}
