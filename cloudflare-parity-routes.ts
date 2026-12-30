/**
 * Parity Edge API Routes for Cloudflare Workers (Zero Node.js APIs — 100% Web Standard + Supabase REST)
 *
 * Ports the routes that existed in Express (`server.ts`) and were still missing from
 * `cloudflare-worker.ts` + `cloudflare-extra-routes.ts` + `cloudflare-supplier-erp-routes.ts`:
 *  1. GET  /api/admin/suppliers
 *  2. POST /api/ai/search
 *  3. POST /api/search/google
 *  4. GET  /api/media/workshop-logo/:id
 *  5. GET  /api/media/marketplace-product/:id
 *
 * Note:
 * - Routes already implemented in `cloudflare-extra-routes.ts` or `cloudflare-worker.ts` are intentionally
 *   NOT duplicated here.
 * - `GET /api/utils/video-stream` is intentionally left unhandled (returns `null` -> 501 fallback)
 *   because Express relies on an in-memory `resolvedVideoStreamMap` minted by `/api/utils/video-meta`,
 *   which requires stateless HMAC token minting or KV coordination in `/api/utils/video-meta` on Workers.
 */

import type { ExtraEdgeHelpers } from './cloudflare-extra-routes';

interface GroundedSearchSource {
  title: string;
  url: string;
  snippet?: string;
}

interface ParitySearchResult {
  answer: string;
  sources: GroundedSearchSource[];
  searchEntryPoint?: string;
  searchUsed: true;
  engine: 'gemini_google_search' | 'web_search_plus_groq' | 'web_search_direct';
}

interface SupplierRow {
  id?: string;
  hide_storefront?: boolean;
  hideStorefront?: boolean;
  hide_from_market?: boolean;
  hideFromMarket?: boolean;
  [key: string]: unknown;
}

interface SupplierCatalogSummaryRow {
  id?: string;
  supplier_id?: string;
  in_market?: boolean | null;
  is_approved?: boolean | null;
}

interface B2bOrderSummaryRow {
  id?: string;
  supplier_id?: string;
  final_total?: number | string | null;
  status?: string | null;
}

interface SupplierCustomerSummaryRow {
  id?: string;
  supplier_id?: string;
}

interface DecodedMediaEntry {
  contentType: string;
  bytes: Uint8Array<ArrayBuffer>;
  ts: number;
}

const EDGE_MEDIA_CACHE_TTL_MS = 10 * 60 * 1000;
const EDGE_MEDIA_CACHE_MAX_ITEMS = 60;
const edgeDecodedMediaCache = new Map<string, DecodedMediaEntry>();

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'image/x-icon',
  'image/vnd.microsoft.icon',
  'image/svg+xml',
]);

async function fetchSupabaseJsonArray<T>(h: ExtraEdgeHelpers, restPath: string): Promise<T[]> {
  const res = await h.supabaseRestFetch(h.env, restPath, { method: 'GET' }).catch(() => null);
  if (!res || !res.ok) return [];
  const data: unknown = await res.json().catch(() => []);
  return Array.isArray(data) ? (data as T[]) : [];
}

function safeDecodeSegment(raw: string): string | null {
  try {
    const decoded = decodeURIComponent(raw).trim();
    return decoded || null;
  } catch {
    return null;
  }
}

function cleanEnvKey(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function collectOrderedGeminiKeys(
  env: Record<string, unknown>,
  agent: 'shamousa' | 'falcon' | 'search'
): string[] {
  const ordered =
    agent === 'shamousa'
      ? [
          env.GEMINI_API_KEY_SHAMOUSA,
          env.SHAMOUSA_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON_CHAT,
          env.FALCON_CHAT_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON,
          env.FALCON_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON_VISION,
          env.FALCON_VISION_GEMINI_API_KEY,
          env.GEMINI_API_KEY,
        ]
      : [
          env.GEMINI_API_KEY_FALCON_CHAT,
          env.FALCON_CHAT_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON,
          env.FALCON_GEMINI_API_KEY,
          env.GEMINI_API_KEY_SHAMOUSA,
          env.SHAMOUSA_GEMINI_API_KEY,
          env.GEMINI_API_KEY_FALCON_VISION,
          env.FALCON_VISION_GEMINI_API_KEY,
          env.GEMINI_API_KEY,
        ];
  return Array.from(new Set(ordered.map(cleanEnvKey).filter(Boolean)));
}

function collectGroqKeys(env: Record<string, unknown>): string[] {
  return Array.from(
    new Set([cleanEnvKey(env.GROQ_API_KEY), cleanEnvKey(env.GROQ_API_KEY_SECONDARY)].filter(Boolean))
  );
}

function stripRawSearchCitations(text: string): string {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/【[^】]*】/g, '')
    .replace(/\[\d+†[^\]]*\]/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchGoogleNewsRssEdge(query: string, limit = 6): Promise<GroundedSearchSource[]> {
  try {
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ar&gl=EG&ceid=EG:ar`;
    const res = await fetch(rssUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AlShamsawyaEdge/1.0)',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const sources: GroundedSearchSource[] = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    let match: RegExpExecArray | null;
    while ((match = itemRegex.exec(xml)) !== null && sources.length < limit) {
      const block = match[1] || '';
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/i);
      const descMatch = block.match(/<description>([\s\S]*?)<\/description>/i);
      const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      const title = decodeXmlEntities(titleMatch?.[1] || '');
      const link = decodeXmlEntities(linkMatch?.[1] || '');
      const desc = decodeXmlEntities(descMatch?.[1] || '').slice(0, 220);
      const pubDate = decodeXmlEntities(pubMatch?.[1] || '');
      if (title && /^https?:\/\//i.test(link)) {
        sources.push({
          title,
          url: link,
          snippet: desc || (pubDate ? `تاريخ النشر: ${pubDate}` : undefined),
        });
      }
    }
    return sources;
  } catch {
    return [];
  }
}

interface GeminiGroundingChunk {
  web?: { title?: string; uri?: string };
}

interface GeminiSearchApiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
    groundingMetadata?: {
      groundingChunks?: GeminiGroundingChunk[];
      searchEntryPoint?: { renderedContent?: string };
    };
  }>;
  error?: { code?: number; message?: string; status?: string };
}

async function runEdgeGeminiGoogleSearch(
  env: Record<string, unknown>,
  query: string,
  agent: 'shamousa' | 'falcon' | 'search',
  systemInstruction: string
): Promise<{ result?: ParitySearchResult; rateLimited?: boolean; lastError?: string }> {
  const keys = collectOrderedGeminiKeys(env, agent);
  if (keys.length === 0) return {};

  const configuredModel = cleanEnvKey(env.GEMINI_MODEL);
  const candidateModels = Array.from(
    new Set([configuredModel, 'gemini-2.5-flash', 'gemini-2.0-flash'].filter(Boolean))
  );

  let rateLimited = false;
  let lastError = '';

  // Cap attempts to stay well under Worker latency budgets
  const keysToTry = keys.slice(0, 2);
  for (const apiKey of keysToTry) {
    for (const model of candidateModels) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents: [{ role: 'user', parts: [{ text: query }] }],
            tools: [{ google_search: {} }],
          }),
          signal: AbortSignal.timeout(14000),
        });

        if (res.status === 429) {
          rateLimited = true;
          lastError = '429 RESOURCE_EXHAUSTED';
          break;
        }
        if (!res.ok) {
          const errJson = (await res.json().catch(() => null)) as GeminiSearchApiResponse | null;
          lastError = errJson?.error?.message || `HTTP ${res.status}`;
          continue;
        }

        const data = (await res.json().catch(() => null)) as GeminiSearchApiResponse | null;
        const candidate = data?.candidates?.[0];
        const rawText = (candidate?.content?.parts || [])
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('\n')
          .trim();
        const answer = stripRawSearchCitations(rawText);

        const chunks = candidate?.groundingMetadata?.groundingChunks || [];
        const sources: GroundedSearchSource[] = [];
        const seen = new Set<string>();
        for (const ch of chunks) {
          const uri = String(ch?.web?.uri || '').trim();
          const title = String(ch?.web?.title || '').trim();
          if (uri && /^https?:\/\//i.test(uri) && !seen.has(uri)) {
            seen.add(uri);
            sources.push({ title: title || uri, url: uri });
          }
          if (sources.length >= 6) break;
        }
        const searchEntryPoint = candidate?.groundingMetadata?.searchEntryPoint?.renderedContent;

        if (answer && sources.length > 0) {
          return {
            result: {
              answer,
              sources,
              searchEntryPoint,
              searchUsed: true,
              engine: 'gemini_google_search',
            },
          };
        }
        if (answer) {
          const rssExtra = await fetchGoogleNewsRssEdge(query, 5);
          return {
            result: {
              answer,
              sources: rssExtra.slice(0, 6),
              searchEntryPoint,
              searchUsed: true,
              engine: 'gemini_google_search',
            },
          };
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  return { rateLimited, lastError };
}

interface GroqExecutedTool {
  output?: string;
}

interface GroqChatApiResponse {
  choices?: Array<{
    message?: {
      content?: string;
      executed_tools?: GroqExecutedTool[];
    };
  }>;
}

function extractSourcesFromGroqTools(executedTools?: GroqExecutedTool[]): GroundedSearchSource[] {
  if (!Array.isArray(executedTools)) return [];
  const sources: GroundedSearchSource[] = [];
  const seen = new Set<string>();

  for (const tool of executedTools) {
    const out = String(tool?.output || '');
    if (!out) continue;

    for (const m of out.matchAll(/【\d+†([^†】]+)†([^】]+)】/g)) {
      if (sources.length >= 6) break;
      const title = String(m[1] || '').trim();
      let domainOrUrl = String(m[2] || '').trim();
      if (!domainOrUrl) continue;
      if (!/^https?:\/\//i.test(domainOrUrl)) {
        domainOrUrl = `https://${domainOrUrl.replace(/^\/+/, '')}`;
      }
      if (!seen.has(domainOrUrl) && !domainOrUrl.includes('exa.ai/search')) {
        seen.add(domainOrUrl);
        sources.push({ title: title || domainOrUrl, url: domainOrUrl });
      }
    }

    for (const um of out.matchAll(/https?:\/\/[^\s"'<>)\]]+/g)) {
      if (sources.length >= 6) break;
      const foundUrl = um[0].replace(/[.,;]+$/, '');
      if (
        !seen.has(foundUrl) &&
        !foundUrl.includes('exa.ai/search') &&
        !foundUrl.includes('google.com/search')
      ) {
        seen.add(foundUrl);
        sources.push({
          title: foundUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60),
          url: foundUrl,
        });
      }
    }
  }

  return sources.slice(0, 6);
}

async function runEdgeGroqBrowserSearch(
  env: Record<string, unknown>,
  query: string,
  country: string,
  systemInstruction: string
): Promise<{ result?: ParitySearchResult; rateLimited?: boolean; lastError?: string }> {
  const groqKeys = collectGroqKeys(env);
  if (groqKeys.length === 0) return {};

  const models = ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'];
  let rateLimited = false;
  let lastError = '';
  let attempts = 0;

  for (const model of models) {
    for (const apiKey of groqKeys) {
      if (attempts >= 3) break;
      attempts++;
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            messages: [
              {
                role: 'system',
                content: `${systemInstruction}\n\nاستخدم أداة البحث الحية browser_search للوصول لأحدث المعلومات والأسعار الحقيقية اليوم، وأجب بدقة باللغة العربية.`,
              },
              {
                role: 'user',
                content: `${query}\n\n(مطلوب بحث مباشر وحي الآن بأحدث بيانات وأسعار اليوم في ${country} — أجب بدقة على السؤال المطلوب تحديداً.)`,
              },
            ],
            tools: [{ type: 'browser_search' }],
            temperature: 0.25,
            max_tokens: 1100,
          }),
          signal: AbortSignal.timeout(14000),
        });

        if (res.status === 429) {
          rateLimited = true;
          lastError = '429 Groq quota';
          continue;
        }
        if (!res.ok) {
          lastError = `Groq HTTP ${res.status}`;
          continue;
        }

        const data = (await res.json().catch(() => null)) as GroqChatApiResponse | null;
        const msg = data?.choices?.[0]?.message;
        const answer = stripRawSearchCitations(String(msg?.content || ''));
        if (answer) {
          const sources = extractSourcesFromGroqTools(msg?.executed_tools);
          return {
            result: {
              answer,
              sources,
              searchUsed: true,
              engine: 'web_search_plus_groq',
            },
          };
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }
  }

  return { rateLimited, lastError };
}

async function summarizeSourcesWithEdgeLlm(
  env: Record<string, unknown>,
  query: string,
  sources: GroundedSearchSource[],
  systemInstruction: string
): Promise<string | null> {
  const contextLines = sources
    .map((s, i) => `${i + 1}. ${s.title}${s.snippet ? ` — ${s.snippet}` : ''} (${s.url})`)
    .join('\n');

  const groqKeys = collectGroqKeys(env);
  if (groqKeys.length > 0) {
    try {
      const groqModel = cleanEnvKey(env.GROQ_MODEL) || 'llama-3.3-70b-versatile';
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKeys[0]}`,
        },
        body: JSON.stringify({
          model: groqModel,
          messages: [
            { role: 'system', content: systemInstruction },
            {
              role: 'user',
              content: `السؤال: ${query}\n\nنتائج البحث الحية:\n${contextLines}\n\nلخص النتائج بدقة بالعربية بدون تخمين.`,
            },
          ],
          temperature: 0.35,
          max_tokens: 900,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as GroqChatApiResponse | null;
        const txt = stripRawSearchCitations(String(data?.choices?.[0]?.message?.content || ''));
        if (txt) return txt;
      }
    } catch {
      // fall through to Fanar
    }
  }

  const fanarKey = cleanEnvKey(env.FANAR_API_KEY);
  if (fanarKey) {
    try {
      const fanarModel = cleanEnvKey(env.FANAR_MODEL) || 'Fanar';
      const res = await fetch('https://api.fanar.qa/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${fanarKey}`,
        },
        body: JSON.stringify({
          model: fanarModel,
          messages: [
            { role: 'system', content: systemInstruction },
            {
              role: 'user',
              content: `السؤال: ${query}\n\nنتائج البحث الحية:\n${contextLines}\n\nلخص النتائج بدقة بالعربية بدون تخمين.`,
            },
          ],
          temperature: 0.4,
          max_tokens: 900,
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as GroqChatApiResponse | null;
        const txt = stripRawSearchCitations(String(data?.choices?.[0]?.message?.content || ''));
        if (txt) return txt;
      }
    } catch {
      // ignore
    }
  }

  return null;
}

function cacheEdgeMedia(cacheKey: string, contentType: string, bytes: Uint8Array<ArrayBuffer>): void {
  if (edgeDecodedMediaCache.size >= EDGE_MEDIA_CACHE_MAX_ITEMS) {
    const oldestKey = edgeDecodedMediaCache.keys().next().value;
    if (oldestKey) edgeDecodedMediaCache.delete(oldestKey);
  }
  edgeDecodedMediaCache.set(cacheKey, { contentType, bytes, ts: Date.now() });
}

function decodeBase64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildSafeRedirectTarget(rawUrl: string, origin: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return `${origin}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function serveEdgeMediaOrRedirect(
  cacheKey: string,
  rawMedia: string | null | undefined,
  origin: string
): Response {
  const cached = edgeDecodedMediaCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < EDGE_MEDIA_CACHE_TTL_MS) {
    const headers: Record<string, string> = {
      'Content-Type': cached.contentType,
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    };
    if (cached.contentType === 'image/svg+xml') {
      headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
    }
    return new Response(cached.bytes, { status: 200, headers });
  }

  const val = typeof rawMedia === 'string' ? rawMedia.trim() : '';
  if (val.startsWith('data:image/')) {
    const commaIdx = val.indexOf(',');
    if (commaIdx > 0) {
      const meta = val.slice(5, commaIdx);
      const payload = val.slice(commaIdx + 1);
      const parts = meta.split(';');
      const mime = (parts[0] || '').trim().toLowerCase();
      const isBase64 = parts.some((p) => p.trim().toLowerCase() === 'base64');
      if (isBase64 && ALLOWED_IMAGE_MIMES.has(mime) && payload) {
        try {
          const bytes = decodeBase64ToBytes(payload);
          cacheEdgeMedia(cacheKey, mime, bytes);
          const headers: Record<string, string> = {
            'Content-Type': mime,
            'Cache-Control': 'public, max-age=3600',
            'X-Content-Type-Options': 'nosniff',
          };
          if (mime === 'image/svg+xml') {
            headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
          }
          return new Response(bytes, { status: 200, headers });
        } catch {
          // fall through to fallback image
        }
      }
    }
  }

  if (val && !val.startsWith('data:')) {
    const safeLocation = buildSafeRedirectTarget(val, origin);
    if (safeLocation) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: safeLocation,
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: `${origin}/alshams_falcon_emblem.png`,
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

export async function handleParityEdgeApiRoutes(
  request: Request,
  url: URL,
  path: string,
  method: string,
  h: ExtraEdgeHelpers
): Promise<Response | null> {
  // ==========================================================================
  // 1. GET /api/admin/suppliers  (server.ts:14513)
  // ==========================================================================
  if (path === '/api/admin/suppliers' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) {
      return h.jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);
    }
    if (!h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات غير كافية' }, 403);
    }

    const [supRows, catRows, ordRows, custRows] = await Promise.all([
      fetchSupabaseJsonArray<SupplierRow>(
        h,
        'platform_suppliers?select=*&order=created_at.desc'
      ),
      fetchSupabaseJsonArray<SupplierCatalogSummaryRow>(
        h,
        'supplier_catalog_items?select=id,supplier_id,in_market,is_approved'
      ),
      fetchSupabaseJsonArray<B2bOrderSummaryRow>(
        h,
        'b2b_supply_orders?select=id,supplier_id,final_total,status'
      ),
      fetchSupabaseJsonArray<SupplierCustomerSummaryRow>(
        h,
        'supplier_customers?select=id,supplier_id'
      ),
    ]);

    const itemsBySupplier = new Map<string, SupplierCatalogSummaryRow[]>();
    for (const item of catRows) {
      const sid = String(item?.supplier_id || '').trim();
      if (!sid) continue;
      const list = itemsBySupplier.get(sid);
      if (list) list.push(item);
      else itemsBySupplier.set(sid, [item]);
    }

    const ordersBySupplier = new Map<string, B2bOrderSummaryRow[]>();
    for (const ord of ordRows) {
      const sid = String(ord?.supplier_id || '').trim();
      if (!sid) continue;
      const list = ordersBySupplier.get(sid);
      if (list) list.push(ord);
      else ordersBySupplier.set(sid, [ord]);
    }

    const customersBySupplier = new Map<string, number>();
    for (const c of custRows) {
      const sid = String(c?.supplier_id || '').trim();
      if (!sid) continue;
      customersBySupplier.set(sid, (customersBySupplier.get(sid) || 0) + 1);
    }

    const suppliers = supRows.map((s) => {
      const sid = String(s?.id || '');
      const items = itemsBySupplier.get(sid) || [];
      const orders = ordersBySupplier.get(sid) || [];
      const customersCount = customersBySupplier.get(sid) || 0;
      const totalRevenue = orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + Number(o.final_total || 0), 0);

      return {
        ...s,
        hide_storefront: Boolean(s.hide_storefront ?? s.hideStorefront),
        hide_from_market: Boolean(s.hide_from_market ?? s.hideFromMarket),
        itemsCount: items.length,
        marketItemsCount: items.filter(
          (i) => i.in_market !== false && i.is_approved !== false
        ).length,
        ordersCount: orders.length,
        customersCount,
        totalRevenue,
      };
    });

    return h.jsonResponse({ success: true, suppliers }, 200);
  }

  // ==========================================================================
  // 2. POST /api/ai/search  &  POST /api/search/google  (server.ts:6674-6675)
  // ==========================================================================
  if ((path === '/api/ai/search' || path === '/api/search/google') && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) {
      return h.jsonResponse({ error: 'يرجى تسجيل الدخول أولاً' }, 401);
    }
    const superAdmin = h.isSuperAdminEmail(caller.email);
    const body = (await request.json().catch(() => ({}))) as {
      query?: unknown;
      agent?: unknown;
      country?: unknown;
    };

    const rawQuery = typeof body?.query === 'string' ? body.query.trim() : '';
    if (!rawQuery) {
      return h.jsonResponse({ error: 'نص البحث مطلوب' }, 400);
    }
    const cleanQuery = rawQuery.slice(0, 1200);
    const targetAgent: 'shamousa' | 'falcon' | 'search' =
      body?.agent === 'shamousa' ? 'shamousa' : body?.agent === 'falcon' ? 'falcon' : 'search';
    const country =
      typeof body?.country === 'string' && body.country.trim()
        ? body.country.trim().slice(0, 120)
        : 'جمهورية مصر العربية';

    const envRecord = (h.env || {}) as Record<string, unknown>;
    const hasGemini = collectOrderedGeminiKeys(envRecord, targetAgent).length > 0;
    const hasGroq = collectGroqKeys(envRecord).length > 0;
    const hasFanar = Boolean(cleanEnvKey(envRecord.FANAR_API_KEY));

    const systemInstruction = `أنت باحث سوق متخصص في الحرف اليدوية والمشغولات والأسعار في ${country}. استخدم البحث الحي للوصول إلى أحدث المعلومات والأسعار والموردين والاتجاهات الواقعية، وقدم إجابة عربية دقيقة ومنظمة ومباشرة مع ذكر الروابط والمصادر.`;

    let sawRateLimit = false;
    let lastError = '';

    // Step 1: Gemini Google Search Grounding (same env keys as Worker)
    if (hasGemini) {
      const gem = await runEdgeGeminiGoogleSearch(envRecord, cleanQuery, targetAgent, systemInstruction);
      if (gem.result) {
        return h.jsonResponse(gem.result, 200);
      }
      if (gem.rateLimited) sawRateLimit = true;
      if (gem.lastError) lastError = gem.lastError;
    }

    // Step 2: Groq native browser_search (same GROQ_API_KEY / GROQ_API_KEY_SECONDARY)
    if (hasGroq) {
      const groq = await runEdgeGroqBrowserSearch(envRecord, cleanQuery, country, systemInstruction);
      if (groq.result) {
        return h.jsonResponse(groq.result, 200);
      }
      if (groq.rateLimited) sawRateLimit = true;
      if (groq.lastError) lastError = groq.lastError;
    }

    // Step 3: Keyless Google News RSS + optional Groq/Fanar synthesis
    const rssSources = await fetchGoogleNewsRssEdge(cleanQuery, 6);
    if (rssSources.length > 0) {
      const synthesized = await summarizeSourcesWithEdgeLlm(
        envRecord,
        cleanQuery,
        rssSources,
        systemInstruction
      );
      const fallbackResult: ParitySearchResult = {
        answer:
          synthesized ||
          rssSources
            .map((r, i) => `${i + 1}. ${r.title}${r.snippet ? `\n   ${r.snippet}` : ''}`)
            .join('\n\n'),
        sources: rssSources,
        searchUsed: true,
        engine: synthesized ? 'web_search_plus_groq' : 'web_search_direct',
      };
      return h.jsonResponse(fallbackResult, 200);
    }

    // Explicit clear message when NO external search keys are configured on Worker
    if (!hasGemini && !hasGroq && !hasFanar) {
      const missingKeyMsg = superAdmin
        ? 'مفاتيح البحث الخارجي غير مضبوطة في متغيرات الـWorker (GEMINI_API_KEY_* أو GROQ_API_KEY) ولم تتوفر نتائج RSS فورية.'
        : 'خدمة البحث المباشر غير مفعّلة حالياً على الخادم، يرجى المحاولة لاحقاً.';
      return h.jsonResponse({ error: missingKeyMsg }, 503);
    }

    const statusCode = sawRateLimit ? 429 : 502;
    const diplomaticMsg =
      'في ضغط مؤقت على البحث المباشر دلوقتي، جرّب تاني بعد ثواني وهيجيبلك النتائج فوراً.';
    return h.jsonResponse(
      { error: superAdmin ? lastError || diplomaticMsg : diplomaticMsg },
      statusCode
    );
  }

  // ==========================================================================
  // 3. GET /api/media/workshop-logo/:id  (server.ts:6882)
  // ==========================================================================
  if (path.startsWith('/api/media/workshop-logo/') && method === 'GET') {
    const segments = path.split('/');
    if (
      segments.length === 5 &&
      segments[1] === 'api' &&
      segments[2] === 'media' &&
      segments[3] === 'workshop-logo'
    ) {
      const wid = safeDecodeSegment(segments[4]);
      if (!wid) {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `${url.origin}/alshams_falcon_emblem.png`,
            'Cache-Control': 'public, max-age=3600',
          },
        });
      }

      const cacheKey = `ws_logo_${wid}`;
      const cached = edgeDecodedMediaCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < EDGE_MEDIA_CACHE_TTL_MS) {
        return serveEdgeMediaOrRedirect(cacheKey, null, url.origin);
      }

      let rawMedia: string | null = null;
      const pubRows = await fetchSupabaseJsonArray<{ logo_data?: string | null; logo_url?: string | null }>(
        h,
        `public_workshops_directory?select=logo_data,logo_url&id=eq.${encodeURIComponent(wid)}&limit=1`
      );
      if (pubRows[0]) {
        rawMedia = pubRows[0].logo_data || pubRows[0].logo_url || null;
      }

      if (!rawMedia) {
        const wsRows = await fetchSupabaseJsonArray<{ logo_data?: string | null; logo_url?: string | null }>(
          h,
          `workshops?select=logo_data,logo_url&id=eq.${encodeURIComponent(wid)}&limit=1`
        );
        if (wsRows[0]) {
          rawMedia = wsRows[0].logo_data || wsRows[0].logo_url || null;
        }
      }

      return serveEdgeMediaOrRedirect(cacheKey, rawMedia, url.origin);
    }
  }

  // ==========================================================================
  // 4. GET /api/media/marketplace-product/:id  (server.ts:6913)
  // ==========================================================================
  if (path.startsWith('/api/media/marketplace-product/') && method === 'GET') {
    const segments = path.split('/');
    if (
      segments.length === 5 &&
      segments[1] === 'api' &&
      segments[2] === 'media' &&
      segments[3] === 'marketplace-product'
    ) {
      const pid = safeDecodeSegment(segments[4]);
      if (!pid) {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `${url.origin}/alshams_falcon_emblem.png`,
            'Cache-Control': 'public, max-age=3600',
          },
        });
      }

      const cacheKey = `mkt_prod_${pid}`;
      const cached = edgeDecodedMediaCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < EDGE_MEDIA_CACHE_TTL_MS) {
        return serveEdgeMediaOrRedirect(cacheKey, null, url.origin);
      }

      let rawMedia: string | null = null;
      const pubRows = await fetchSupabaseJsonArray<{ image_url?: string | null }>(
        h,
        `public_marketplace_products?select=image_url&id=eq.${encodeURIComponent(pid)}&limit=1`
      );
      if (pubRows[0]?.image_url) {
        rawMedia = pubRows[0].image_url;
      }

      if (!rawMedia) {
        const prodRows = await fetchSupabaseJsonArray<{ image_url?: string | null }>(
          h,
          `marketplace_products?select=image_url&id=eq.${encodeURIComponent(pid)}&limit=1`
        );
        if (prodRows[0]?.image_url) {
          rawMedia = prodRows[0].image_url;
        }
      }

      return serveEdgeMediaOrRedirect(cacheKey, rawMedia, url.origin);
    }
  }

  return null;
}
