/**
 * Cloudflare Worker Edge Entrypoint + Built-in Native Edge API Engine for Al-Shamsawiyah (alshamsawya)
 *
 * - Serves all static assets & clean SPA routes directly from Cloudflare Workers Static Assets (`env.ASSETS`).
 * - If an external `BACKEND_API_ORIGIN` (different from this Worker's own host) is configured, proxies `/api/*` & `/ws/*` to it.
 * - Otherwise (default — ZERO external server or Render needed!), runs Al-Shamsawiyah's core APIs natively on Cloudflare Edge
 *   using the Variables & Secrets configured directly in Cloudflare Workers (Supabase, Groq, Taygos, Fanar, Ollama, Gemini).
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
  // AI Providers
  GROQ_API_KEY?: string;
  GROQ_API_KEY_SECONDARY?: string;
  GROQ_MODEL?: string;
  TAYGOS_API_KEY?: string;
  TAYGOS_API_URL?: string;
  FANAR_API_KEY?: string;
  FANAR_MODEL?: string;
  OLLAMA_API_KEY?: string;
  GEMINI_API_KEY_FALCON_CHAT?: string;
  GEMINI_API_KEY_FALCON_VISION?: string;
  GEMINI_MODEL?: string;
  FALCON_DAILY_LIMIT?: string;
  SHAMOUSA_DAILY_LIMIT?: string;
}

const DEFAULT_TAYGOS_V1 = 'https://taygos-apis-768687356856.europe-west2.run.app/api/v1';
const SUPER_ADMIN_EMAILS = new Set(['hmb.top.tube@gmail.com']);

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

type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

async function callOpenAiCompatibleChat(
  endpoint: string,
  apiKey: string,
  model: string,
  messages: ChatMsg[],
  extraHeaders: Record<string, string> = {},
  maxTokens = 1100
): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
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
    const text =
      data?.choices?.[0]?.message?.content ||
      data?.message?.content ||
      data?.reply ||
      data?.output_text ||
      '';
    return typeof text === 'string' && text.trim() ? text.trim() : null;
  } catch {
    return null;
  }
}

async function callGeminiChat(
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: ChatMsg[]
): Promise<string | null> {
  try {
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.55, maxOutputTokens: 1100 },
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
  history: any[] = []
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

  // 1. Groq (Primary + Secondary)
  const groqKeys = [env.GROQ_API_KEY, env.GROQ_API_KEY_SECONDARY]
    .map((k) => String(k || '').trim())
    .filter(Boolean);
  const groqModels = [
    String(env.GROQ_MODEL || '').trim(),
    'llama-3.3-70b-versatile',
    'llama-3.1-8b-instant',
  ].filter(Boolean);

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
  const taygosKey = String(env.TAYGOS_API_KEY || '').trim();
  if (taygosKey) {
    const taygosUrl =
      String(env.TAYGOS_API_URL || '').trim() || `${DEFAULT_TAYGOS_V1}/chat/completions`;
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
  const fanarKey = String(env.FANAR_API_KEY || '').trim();
  if (fanarKey) {
    const reply = await callOpenAiCompatibleChat(
      'https://api.fanar.qa/v1/chat/completions',
      fanarKey,
      String(env.FANAR_MODEL || 'Fanar').trim(),
      messages
    );
    if (reply) return { reply, provider: 'fanar_edge' };
  }

  // 4. Gemini Free-Tier Custom Keys
  const geminiKey = String(
    env.GEMINI_API_KEY_FALCON_CHAT || env.GEMINI_API_KEY_FALCON_VISION || ''
  ).trim();
  if (geminiKey) {
    const gModel = String(env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
    const reply = await callGeminiChat(geminiKey, gModel, systemPrompt, messages);
    if (reply) return { reply, provider: 'gemini_edge' };
  }

  return null;
}

async function handleEdgeFalconStudio(body: any, env: CloudflareEnv): Promise<Response> {
  const mode: 'store' | 'workshop' | 'home' =
    body?.mode === 'workshop' ? 'workshop' : body?.mode === 'home' ? 'home' : 'store';
  const hasUploadedImage =
    typeof body?.imageBase64 === 'string' && body.imageBase64.trim().length > 64;
  const userPrompt = String(body?.userPrompt || '').trim().slice(0, 300);
  const taygosKey = String(env.TAYGOS_API_KEY || '').trim();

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
      timestamp: new Date().toISOString(),
    });
  }

  if ((path === '/api/ai/status' || path === '/api/ai/search-health') && method === 'GET') {
    const providers = {
      groq: Boolean(env.GROQ_API_KEY || env.GROQ_API_KEY_SECONDARY),
      taygos: Boolean(env.TAYGOS_API_KEY),
      fanar: Boolean(env.FANAR_API_KEY),
      ollama: Boolean(env.OLLAMA_API_KEY),
      gemini: Boolean(env.GEMINI_API_KEY_FALCON_CHAT || env.GEMINI_API_KEY_FALCON_VISION),
    };
    const anyReady = Object.values(providers).some(Boolean);
    return jsonResponse({
      ok: true,
      ready: anyReady,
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

  // 2. Platform settings (Public read from Supabase)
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

  // 3. Public Marketplace & Suppliers Showcase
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

  // 4. Public Account Login Meta & Client Portal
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

  // 5. Public Shamousa Landing Suggestions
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

  // 6. Lightweight Shamousa & Falcon metadata endpoints
  if (path === '/api/shamousa/knowledge' && method === 'GET') {
    return jsonResponse({ ok: true, items: [], knowledge: [] });
  }
  if (path === '/api/shamousa/custom-libraries' && method === 'GET') {
    return jsonResponse({ ok: true, libraries: [] });
  }
  if (path === '/api/ai/global-memory' && method === 'GET') {
    return jsonResponse({ ok: true, memories: [] });
  }
  if (path === '/api/ai/session') {
    return jsonResponse({ ok: true, messages: [] });
  }
  if (path === '/api/shamousa/knowledge/metrics-event' || path === '/api/shamousa/knowledge/unanswered') {
    return jsonResponse({ ok: true });
  }

  // 7. Shamousa AI Chat (/api/shamousa/chat, /api/ai/shamousa/chat, /api/ai/shamousa)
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

    const artistName = String(body?.artistName || body?.workshopContext?.artistName || '').trim();
    const brandName = String(body?.brandName || body?.workshopContext?.brandName || 'ورشتك').trim();
    const systemPrompt =
      String(body?.systemPrompt || '').trim() ||
      `أنتِ "شموسة"، مديرة أعمال ومساعدة ذكية مصرية ودودة وعملية داخل منظومة الشمساوية لإدارة ورش الحرف اليدوية والموردين والمتاجر. تحدثي بالعامية المصرية الراقية والمختصرة والعملية، وساعدي ${artistName || 'صاحب الورشة'} (${brandName}) في إدارة الورشة والتسعير والمخزون والمتجر بوضوح ومباشرة.`;

    const aiRes = await runEdgeAiFallbackChain(env, systemPrompt, message, body?.history);
    const isSuper = Boolean(user && SUPER_ADMIN_EMAILS.has(user.email));
    if (!aiRes) {
      return jsonResponse({
        reply:
          'أنا معاكي هنا في منظومة الشمساوية ☀️ — حالياً مفاتيح الذكاء الاصطناعي السحابية محتاجة مراجعة سريعة في إعدادات Cloudflare Workers، لكن كل أدوات الحسابات والمتجر والمخزون شغالة معاكي 100%.',
        provider: 'shamousa_local_fallback',
        remaining: isSuper ? 9999 : 49,
      });
    }

    return jsonResponse({
      reply: aiRes.reply,
      provider: isSuper ? aiRes.provider : 'shamousa',
      handoffToFalcon: false,
      sources: [],
      searchUsed: false,
      remaining: isSuper ? 9999 : 49,
    });
  }

  // 8. Falcon AI Chat (/api/ai/chat, /api/chat-agent)
  if ((path === '/api/ai/chat' || path === '/api/chat-agent') && method === 'POST') {
    const user = await verifySupabaseUser(request, env);
    if (!user) {
      return jsonResponse({ error: 'يرجى تسجيل الدخول أولاً للتحدث مع صقر.' }, 401);
    }
    const body: any = await request.json().catch(() => ({}));
    const message = String(body?.message || body?.prompt || '').trim();
    if (!message) return jsonResponse({ error: 'الرسالة فارغة' }, 400);

    const systemPrompt =
      'أنت "صقر الشمساوية AI"، المستشار الفني والتسويقي المتخصص في الحرف اليدوية (مكرمية، كروشيه، جلد طبيعي، خرز، صابون، شموع، ديكور، خشب، إلخ) وإدارة الورش والتسعير في منظومة الشمساوية. قدّم إجابات عملية منظمة ودقيقة باللغة العربية.';

    const aiRes = await runEdgeAiFallbackChain(env, systemPrompt, message, body?.history);
    const isSuper = SUPER_ADMIN_EMAILS.has(user.email);
    if (!aiRes) {
      return jsonResponse(
        {
          error:
            'تأكد من وجود أحد مفاتيح الذكاء الاصطناعي (GROQ_API_KEY أو TAYGOS_API_KEY أو FANAR_API_KEY) في إعدادات Cloudflare Workers > Variables and Secrets.',
          remaining: isSuper ? 9999 : 20,
        },
        503
      );
    }

    return jsonResponse({
      reply: aiRes.reply,
      provider: isSuper ? aiRes.provider : 'falcon',
      sources: [],
      searchUsed: false,
      remaining: isSuper ? 9999 : 19,
    });
  }

  // 9. Falcon Image Studio (/api/ai/falcon-studio, /api/falcon/studio-image)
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

    // Serve SPA & static assets directly from Cloudflare edge
    const assetRes = await env.ASSETS.fetch(request);
    return applySecurityHeaders(assetRes);
  },
};
