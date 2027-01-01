/**
 * Extended Cloud-Native API Routes for Cloudflare Workers (100% Supabase REST, ZERO filesystem / data/*.json)
 *
 * Covers:
 * - Super Admin Sync Health & Auto-Repair (`GET /api/admin/sync-health`)
 * - Public Store Coupons & Bundle Deals (`GET /api/store/coupons`)
 * - Family Hub (`GET /api/family/feed`, posts, votes, reactions, comments, chat, moderation)
 * - Shamousa Custom Rules, Libraries, Unanswered Questions, Knowledge Store & Memories
 * - Loyalty Economy (config, wallet, redeem, admin grant)
 * - Admin Workshop Management (deep-data, selective-delete, status, award, credentials, audit, appeal, visibility)
 * - B2B Workshop Orders, Referrals, Group Buying & AI Social Copy
 * - Suppliers Registration, Orders, Customers, Treasuries, Transactions, Expenses, Reviews & Offer Alerts
 * - Admin Customers Directory, Trainers Overview, Supplier Moderation, Live FX Rates, API Audit & DB Diagnostics
 * - Safe Video Meta (`GET /api/utils/video-meta` with strict host allowlist)
 * - Announcement Receipts & Unified Materials Community Contributions
 */

import { handleSupplierErpEdgeRoutes } from './cloudflare-supplier-erp-routes';

export interface ExtraEdgeHelpers {
  env: Record<string, any>;
  ctx?: { waitUntil?: (p: Promise<any>) => void };
  supabaseRestFetch: (env: any, path: string, init?: RequestInit) => Promise<Response | null>;
  verifySupabaseUser: (request: Request, env: any) => Promise<{ id: string; email: string } | null>;
  querySingleSupabaseRow: (
    env: any,
    table: string,
    column: string,
    value: string,
    useIlike?: boolean
  ) => Promise<any | null>;
  jsonResponse: (payload: unknown, status?: number) => Response;
  isSuperAdminEmail: (email?: string) => boolean;
  resolveAdminAlertTarget: (
    env: any
  ) => Promise<{ phone: string; apiKey: string; tgToken: string; tgChatId: string }>;
  sendTelegramOrderAlert: (
    botToken: string,
    chatId: string,
    text: string,
    whatsappReplyUrl?: string,
    buttonLabel?: string,
    photos?: Array<{ url: string; caption?: string }>
  ) => Promise<{ ok: boolean; error?: string }>;
  readSecretSetting: (env: any, key: string) => Promise<any | null>;
  writeSecretSetting: (env: any, key: string, value: any) => Promise<boolean>;
  resolveCallerWorkshopId: (env: any, caller: { id: string; email: string }) => Promise<string>;
  resolveWorkshopCandidateIds: (
    env: any,
    caller: { id: string; email: string },
    requestedWid?: string
  ) => Promise<{ ws: any | null; ids: string[] }>;
  loadEdgeWorkshopStoreConfig: (env: any, workshopId: string, wsRow?: any) => Promise<Record<string, any>>;
  saveEdgeWorkshopStoreConfig: (
    env: any,
    workshopId: string,
    mergedStoreConfig: Record<string, any>
  ) => Promise<boolean>;
  recordSyncFailure: (
    env: any,
    ctx: any,
    info: { route: string; statusCode: number; workshopId?: string; userEmail?: string; reason: string }
  ) => Promise<void>;
  uploadDataUriToEdgeSupabaseStorage: (env: any, dataUri: string, slug: string) => Promise<string | null>;
  stripSecretsFromWorkshopConfig: (cfg: any) => Record<string, any>;
}

const DEFAULT_LOYALTY_CONFIG = {
  enabled: true,
  earnRatePercent: 5,
  pointsPerEgp: 1,
  minRedeemPoints: 50,
  maxOrderDiscountPercent: 25,
  welcomeBonusPoints: 25,
  referralInviterPoints: 50,
  referralInviteePoints: 25,
  packagesEnabled: true,
  shoppingEnabled: true,
};

async function restJsonArray(h: ExtraEdgeHelpers, path: string): Promise<any[]> {
  const res = await h.supabaseRestFetch(h.env, path, { method: 'GET' }).catch(() => null);
  if (!res || !res.ok) return [];
  const data: any = await res.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

async function readDurableKnowledgeStoreEdge(h: ExtraEdgeHelpers): Promise<{ rowId?: string; store: Record<string, any> }> {
  const rows = await restJsonArray(
    h,
    'ai_global_memory?select=id,content,metadata,title&title=eq.__SHAMOUSA_KNOWLEDGE_STORE_V2__&order=created_at.desc&limit=1'
  );
  if (rows[0]) {
    const raw = rows[0].metadata?.store || rows[0].content;
    if (raw && typeof raw === 'object') return { rowId: rows[0].id, store: raw };
    if (typeof raw === 'string') {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return { rowId: rows[0].id, store: parsed };
      } catch {}
    }
  }
  const fallbackVal = await h.readSecretSetting(h.env, 'shamousa_knowledge_store_v2');
  return { store: fallbackVal && typeof fallbackVal === 'object' ? fallbackVal : {} };
}

async function writeDurableKnowledgeStoreEdge(h: ExtraEdgeHelpers, store: Record<string, any>): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const okSettings = await h.writeSecretSetting(h.env, 'shamousa_knowledge_store_v2', {
    ...store,
    updatedAt: nowIso,
  });
  try {
    const existing = await restJsonArray(
      h,
      'ai_global_memory?select=id&title=eq.__SHAMOUSA_KNOWLEDGE_STORE_V2__&limit=1'
    );
    const serialized = JSON.stringify(store);
    if (existing[0]?.id) {
      await h.supabaseRestFetch(h.env, `ai_global_memory?id=eq.${encodeURIComponent(String(existing[0].id))}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          content: serialized,
          metadata: { kind: 'knowledge_store_v2', updatedAt: nowIso },
        }),
      });
    } else {
      await h.supabaseRestFetch(h.env, 'ai_global_memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({
          agent_type: 'both',
          title: '__SHAMOUSA_KNOWLEDGE_STORE_V2__',
          content: serialized,
          category: 'knowledge_store',
          is_active: true,
          metadata: { kind: 'knowledge_store_v2', updatedAt: nowIso },
        }),
      });
    }
  } catch {}
  return okSettings;
}

async function resolveActiveSupplierEdge(
  h: ExtraEdgeHelpers,
  caller: { id: string; email: string }
): Promise<any | null> {
  const byOwner = await h.querySingleSupabaseRow(h.env, 'platform_suppliers', 'owner_uid', caller.id, false);
  if (byOwner?.id) return byOwner;
  if (caller.email) {
    const byEmail = await h.querySingleSupabaseRow(h.env, 'platform_suppliers', 'email', caller.email, true);
    if (byEmail?.id) return byEmail;
  }
  return null;
}

function isAllowedVideoMetaUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    // Reject raw IPv4/IPv6/localhost/internal hosts to prevent SSRF
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.includes(':')
    ) {
      return null;
    }
    const allowedHosts = [
      'youtube.com',
      'm.youtube.com',
      'youtu.be',
      'vimeo.com',
      'player.vimeo.com',
      'tiktok.com',
      'vm.tiktok.com',
      'facebook.com',
      'm.facebook.com',
      'fb.watch',
      'instagram.com',
      'cloudflarestream.com',
      'videodelivery.net',
    ];
    const allowed = allowedHosts.some((ah) => host === ah || host.endsWith(`.${ah}`));
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

function buildFamilyActorKey(wid: string, email: string, uid?: string): string {
  return (wid || email || uid || 'anon').trim().toLowerCase();
}

export async function handleExtraEdgeApiRoutes(
  request: Request,
  url: URL,
  path: string,
  method: string,
  h: ExtraEdgeHelpers
): Promise<Response | null> {
  // ==========================================================================
  // 1. SUPER ADMIN SYNC HEALTH & AUTO-REPAIR (GET /api/admin/sync-health)
  // ==========================================================================
  if (path === '/api/admin/sync-health' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة لفحص صحة المزامنة' }, 403);
    }
    const autoRepair = url.searchParams.get('repair') !== 'false';

    const [workshops, psConfigRows, secretRows, catalogProds, marketProds, profiles, failures] =
      await Promise.all([
        restJsonArray(h, 'workshops?select=id,brand_name,artist_name,email,owner_uid,store_slug,store_config,telegram_chat_id,telegram_enabled,updated_at,status&limit=500'),
        restJsonArray(h, 'platform_settings?select=key,value,updated_at&key=like.workshop_store_config:*&limit=500'),
        restJsonArray(h, 'platform_settings?select=key,value,updated_at&key=like.secret_workshop_alerts:*&limit=500'),
        restJsonArray(h, 'products?select=id,workshop_id,in_store&limit=2000'),
        restJsonArray(h, 'marketplace_products?select=id,workshop_id,status,updated_at&limit=2000'),
        restJsonArray(h, 'profiles?select=id,email,workshop_id&limit=1000'),
        restJsonArray(h, 'sync_failures?select=*&order=created_at.desc&limit=50'),
      ]);

    const psConfigMap = new Map<string, any>();
    for (const r of psConfigRows) {
      const wid = String(r.key || '').replace('workshop_store_config:', '');
      if (wid) psConfigMap.set(wid, r);
    }
    const secretMap = new Map<string, any>();
    for (const r of secretRows) {
      const wid = String(r.key || '').replace('secret_workshop_alerts:', '');
      if (wid) secretMap.set(wid, r.value || {});
    }
    const profileByEmail = new Map<string, string>();
    for (const p of profiles) {
      const em = String(p.email || '').trim().toLowerCase();
      if (em && p.id) profileByEmail.set(em, String(p.id));
    }

    const catCountByWs = new Map<string, number>();
    for (const p of catalogProds) {
      const wid = String(p.workshop_id || '');
      if (wid) catCountByWs.set(wid, (catCountByWs.get(wid) || 0) + 1);
    }
    const mktCountByWs = new Map<string, { total: number; approved: number }>();
    for (const p of marketProds) {
      const wid = String(p.workshop_id || '');
      if (!wid) continue;
      const cur = mktCountByWs.get(wid) || { total: 0, approved: 0 };
      cur.total += 1;
      if (p.status === 'approved') cur.approved += 1;
      mktCountByWs.set(wid, cur);
    }

    const repairedOwnerUids: string[] = [];
    const report: any[] = [];

    for (const ws of workshops) {
      const wid = String(ws.id || '');
      const wsEmail = String(ws.email || '').trim().toLowerCase();
      let hasOwnerUid = Boolean(ws.owner_uid);

      if (!hasOwnerUid && autoRepair && wsEmail && profileByEmail.has(wsEmail)) {
        const matchedUid = profileByEmail.get(wsEmail)!;
        const patchRes = await h
          .supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(wid)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
            body: JSON.stringify({ owner_uid: matchedUid }),
          })
          .catch(() => null);
        if (patchRes && patchRes.ok) {
          hasOwnerUid = true;
          repairedOwnerUids.push(wid);
        }
      }

      const psRow = psConfigMap.get(wid);
      const inlineSc = ws.store_config && typeof ws.store_config === 'object' ? ws.store_config : null;
      const psSc = psRow?.value && typeof psRow.value === 'object' ? psRow.value : null;
      const sec = secretMap.get(wid) || {};
      const hasCloudConfig = Boolean(
        (inlineSc && Object.keys(inlineSc).length > 0) || (psSc && Object.keys(psSc).length > 0)
      );
      const lastUpdated =
        [inlineSc?.updatedAt, psSc?.updatedAt, psRow?.updated_at, ws.updated_at]
          .filter(Boolean)
          .sort()
          .reverse()[0] || null;
      const hasTelegramChat = Boolean(ws.telegram_chat_id || sec.telegramChatId || inlineSc?.telegramChatId || psSc?.telegramChatId);
      const hasTelegramToken = Boolean(sec.telegramBotToken);
      const mktStats = mktCountByWs.get(wid) || { total: 0, approved: 0 };

      report.push({
        workshopId: wid,
        brandName: ws.brand_name || 'ورشة بدون اسم',
        artistName: ws.artist_name || '',
        email: wsEmail,
        storeSlug: ws.store_slug || wid,
        status: ws.status || 'active',
        hasOwnerUid,
        hasCloudConfig,
        activeTheme: psSc?.themePreset || inlineSc?.themePreset || 'default',
        lastConfigUpdatedAt: lastUpdated,
        catalogProductsCount: catCountByWs.get(wid) || 0,
        cloudMarketplaceProductsCount: mktStats.total,
        approvedMarketplaceProductsCount: mktStats.approved,
        telegramConnected: Boolean(hasTelegramChat && (hasTelegramToken || psSc?.telegramConnected || inlineSc?.telegramConnected)),
        hasPersonalTelegramBot: hasTelegramToken,
      });
    }

    return h.jsonResponse({
      ok: true,
      checkedAt: new Date().toISOString(),
      summary: {
        totalWorkshops: report.length,
        withCloudConfig: report.filter((r) => r.hasCloudConfig).length,
        missingOwnerUid: report.filter((r) => !r.hasOwnerUid).length,
        repairedOwnerUidsCount: repairedOwnerUids.length,
        telegramConnectedCount: report.filter((r) => r.telegramConnected).length,
        recentSyncFailuresCount: failures.length,
      },
      repairedOwnerUids,
      workshops: report,
      recentFailures: failures,
    });
  }

  // ==========================================================================
  // 2. PUBLIC STORE COUPONS & BUNDLES (GET /api/store/coupons — ZERO SECRETS!)
  // ==========================================================================
  if (path === '/api/store/coupons' && method === 'GET') {
    const [psRows, wsRows] = await Promise.all([
      restJsonArray(h, 'platform_settings?select=key,value&key=like.workshop_store_config:*&limit=500'),
      restJsonArray(h, 'workshops?select=id,store_config&limit=500'),
    ]);
    const couponsByWorkshop: Record<string, any[]> = {};
    const bundlesByWorkshop: Record<string, any> = {};

    const collect = (wid: string, cfg: any) => {
      if (!wid || !cfg || typeof cfg !== 'object') return;
      if (cfg.couponsEnabled !== false && Array.isArray(cfg.coupons)) {
        const active = cfg.coupons
          .filter((c: any) => c && c.active && c.code)
          .map((c: any) => ({
            id: c.id,
            code: String(c.code).trim().toUpperCase(),
            discountType: c.discountType || 'percent',
            discountValue: Number(c.discountValue || 0),
            minOrderAmount: Number(c.minOrderAmount || 0),
            maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : undefined,
            active: true,
            expiresAt: c.expiresAt || undefined,
          }));
        if (active.length > 0) couponsByWorkshop[wid] = active;
      }
      if (cfg.bundleDeal && cfg.bundleDeal.enabled && Number(cfg.bundleDeal.discountValue) > 0) {
        bundlesByWorkshop[wid] = {
          enabled: true,
          minItems: Number(cfg.bundleDeal.minItems || 2),
          discountType: cfg.bundleDeal.discountType || 'percent',
          discountValue: Number(cfg.bundleDeal.discountValue || 0),
          label: cfg.bundleDeal.label || '',
        };
      }
    };

    for (const w of wsRows) collect(String(w.id || ''), w.store_config);
    for (const r of psRows) collect(String(r.key || '').replace('workshop_store_config:', ''), r.value);

    return h.jsonResponse({ success: true, couponsByWorkshop, bundlesByWorkshop });
  }

  // ==========================================================================
  // 3. SHAMOUSA CUSTOM RULES, LIBRARIES, UNANSWERED & KNOWLEDGE STORE
  // ==========================================================================
  if (path === '/api/shamousa/custom-rules' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const val = await h.readSecretSetting(h.env, 'shamousa_custom_rules_v1');
    return h.jsonResponse({ rules: Array.isArray(val?.rules) ? val.rules : Array.isArray(val) ? val : [] });
  }

  if (path === '/api/shamousa/custom-libraries' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const val = await h.readSecretSetting(h.env, 'shamousa_custom_libraries_v1');
    return h.jsonResponse({ ok: true, store: val && typeof val === 'object' ? val : null });
  }

  if (path === '/api/admin/shamousa/custom-libraries' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'إضافة وتعديل مكتبات شموسة متاحة للسوبر أدمن فقط' }, 403);
    }
    const body: any = await request.json().catch(() => null);
    if (!body?.store || typeof body.store !== 'object') {
      return h.jsonResponse({ error: 'بيانات المكتبة غير صالحة' }, 400);
    }
    await h.writeSecretSetting(h.env, 'shamousa_custom_libraries_v1', body.store);
    return h.jsonResponse({ ok: true, updatedAt: Date.now() });
  }

  if (
    (path === '/api/shamousa/unanswered' || path === '/api/shamousa/knowledge/unanswered') &&
    method === 'POST'
  ) {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ ok: false }, 401);
    const body: any = await request.json().catch(() => ({}));
    const question = String(body?.question || body?.query || '').trim().slice(0, 600);
    if (!question) return h.jsonResponse({ ok: false, error: 'السؤال مطلوب' }, 400);

    const existing = await h.readSecretSetting(h.env, 'shamousa_unanswered_v1');
    const list: any[] = Array.isArray(existing?.questions) ? existing.questions : [];
    const entry = {
      id: `unans_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      question,
      userEmail: caller.email,
      workshopId: body?.workshopId || '',
      context: String(body?.context || '').slice(0, 400),
      createdAt: new Date().toISOString(),
    };
    list.unshift(entry);
    await h.writeSecretSetting(h.env, 'shamousa_unanswered_v1', { questions: list.slice(0, 200) });
    return h.jsonResponse({ ok: true, id: entry.id });
  }

  if (path === '/api/shamousa/knowledge/metrics-event' && method === 'POST') {
    return h.jsonResponse({ ok: true });
  }

  if (path === '/api/shamousa/knowledge' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const { store } = await readDurableKnowledgeStoreEdge(h);
    return h.jsonResponse({ ok: true, store });
  }

  if (path === '/api/admin/shamousa/unanswered' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'هذه الشاشة مخصصة للسوبر أدمن فقط' }, 403);
    }
    const [qVal, rVal] = await Promise.all([
      h.readSecretSetting(h.env, 'shamousa_unanswered_v1'),
      h.readSecretSetting(h.env, 'shamousa_custom_rules_v1'),
    ]);
    return h.jsonResponse({
      questions: Array.isArray(qVal?.questions) ? qVal.questions : [],
      rules: Array.isArray(rVal?.rules) ? rVal.rules : [],
    });
  }

  if (path.startsWith('/api/admin/shamousa/unanswered/') && path.endsWith('/resolve') && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'هذه الشاشة مخصصة للسوبر أدمن فقط' }, 403);
    }
    const id = decodeURIComponent(
      path.slice('/api/admin/shamousa/unanswered/'.length, -'/resolve'.length)
    ).trim();
    const body: any = await request.json().catch(() => ({}));
    const title = String(body?.title || '').trim() || 'قاعدة من قاموس السوبر أدمن';
    const answer = String(body?.answer || '').trim();
    if (!answer) return h.jsonResponse({ error: 'يرجى كتابة إجابة شموسة المعتمدة قبل الحفظ' }, 400);
    const rawKeywords = body?.keywords;
    const keywords: string[] = Array.isArray(rawKeywords)
      ? rawKeywords.map((k: any) => String(k || '').trim()).filter(Boolean)
      : String(rawKeywords || '')
          .split(/[،,\n]+/)
          .map((k) => k.trim())
          .filter(Boolean);

    const [qVal, rVal] = await Promise.all([
      h.readSecretSetting(h.env, 'shamousa_unanswered_v1'),
      h.readSecretSetting(h.env, 'shamousa_custom_rules_v1'),
    ]);
    const questions: any[] = Array.isArray(qVal?.questions) ? qVal.questions : [];
    const target = questions.find((q) => String(q.id) === id);
    const rules: any[] = Array.isArray(rVal?.rules) ? rVal.rules : [];
    const newRule = {
      id: `srule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      keywords: keywords.length > 0 ? keywords : target?.question ? [target.question] : [title],
      answer,
      createdAt: new Date().toISOString(),
    };
    rules.unshift(newRule);
    await Promise.all([
      h.writeSecretSetting(h.env, 'shamousa_custom_rules_v1', { rules: rules.slice(0, 300) }),
      h.writeSecretSetting(h.env, 'shamousa_unanswered_v1', {
        questions: questions.filter((q) => String(q.id) !== id),
      }),
    ]);
    return h.jsonResponse({ ok: true, rule: newRule });
  }

  if (path.startsWith('/api/admin/shamousa/unanswered/') && method === 'DELETE') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'هذه الشاشة مخصصة للسوبر أدمن فقط' }, 403);
    }
    const id = decodeURIComponent(path.slice('/api/admin/shamousa/unanswered/'.length)).trim();
    const qVal = await h.readSecretSetting(h.env, 'shamousa_unanswered_v1');
    const questions: any[] = Array.isArray(qVal?.questions) ? qVal.questions : [];
    await h.writeSecretSetting(h.env, 'shamousa_unanswered_v1', {
      questions: questions.filter((q) => String(q.id) !== id),
    });
    return h.jsonResponse({ ok: true });
  }

  if (path === '/api/admin/shamousa/knowledge/save' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const body: any = await request.json().catch(() => null);
    const nextStore = body?.store || body;
    if (!nextStore || typeof nextStore !== 'object') {
      return h.jsonResponse({ error: 'بيانات المعرفة غير صالحة' }, 400);
    }
    await writeDurableKnowledgeStoreEdge(h, nextStore);
    return h.jsonResponse({ ok: true, saved: true, updatedAt: new Date().toISOString() });
  }

  if (path === '/api/admin/shamousa/knowledge/draft' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const body: any = await request.json().catch(() => ({}));
    const topic = String(body?.topic || body?.question || '').trim();
    return h.jsonResponse({
      ok: true,
      draft: {
        title: topic || 'مسودة معرفة جديدة',
        answer: topic
          ? `رد استرشادي مقترح بخصوص (${topic}): يمكنك تعديله وصياغته بأسلوب الشمساوية ثم الضغط على حفظ.`
          : '',
        keywords: topic ? topic.split(/\s+/).filter((w) => w.length > 2).slice(0, 6) : [],
      },
    });
  }

  if (path === '/api/admin/shamousa/landing-suggestions' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const val = await h.readSecretSetting(h.env, 'shamousa_landing_suggestions_v1');
    return h.jsonResponse({ ok: true, suggestions: Array.isArray(val?.suggestions) ? val.suggestions : [] });
  }

  if (path === '/api/admin/shamousa/landing-suggestions/mark-read' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const val = await h.readSecretSetting(h.env, 'shamousa_landing_suggestions_v1');
    const list = (Array.isArray(val?.suggestions) ? val.suggestions : []).map((s: any) => ({
      ...s,
      read: true,
    }));
    await h.writeSecretSetting(h.env, 'shamousa_landing_suggestions_v1', { suggestions: list });
    return h.jsonResponse({ ok: true });
  }

  if (path === '/api/admin/memories' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const rows = await restJsonArray(h, 'ai_global_memory?select=*&order=created_at.desc&limit=200');
    return h.jsonResponse({ ok: true, memories: rows });
  }

  if (path.startsWith('/api/admin/memories/') && method === 'DELETE') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const id = decodeURIComponent(path.slice('/api/admin/memories/'.length)).trim();
    if (!id) return h.jsonResponse({ error: 'المعرف مطلوب' }, 400);
    const delRes = await h.supabaseRestFetch(h.env, `ai_global_memory?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return h.jsonResponse({ ok: Boolean(delRes && delRes.ok) });
  }

  // ==========================================================================
  // 4. LOYALTY ECONOMY (Public config, wallet, redeem, admin grant)
  // ==========================================================================
  if (path === '/api/public/loyalty/config' && method === 'GET') {
    const { store } = await readDurableKnowledgeStoreEdge(h);
    const loyalty = store.loyaltyEconomy || {};
    const config = { ...DEFAULT_LOYALTY_CONFIG, ...(loyalty.config || {}) };
    const offers = Array.isArray(loyalty.offers) ? loyalty.offers.filter((o: any) => o && o.active !== false) : [];
    return h.jsonResponse({ ok: true, config, offers });
  }

  if (path === '/api/admin/loyalty/config' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'إعدادات النقاط والعروض متاحة للسوبر أدمن فقط' }, 403);
    }
    const body: any = await request.json().catch(() => ({}));
    const { store } = await readDurableKnowledgeStoreEdge(h);
    const prev = store.loyaltyEconomy || {};
    const nextConfig = { ...DEFAULT_LOYALTY_CONFIG, ...(prev.config || {}), ...(body?.config || {}) };
    const nextOffers = Array.isArray(body?.offers) ? body.offers : Array.isArray(prev.offers) ? prev.offers : [];
    store.loyaltyEconomy = { ...prev, config: nextConfig, offers: nextOffers };
    await writeDurableKnowledgeStoreEdge(h, store);
    return h.jsonResponse({ ok: true, config: nextConfig, offers: nextOffers });
  }

  if (path === '/api/loyalty/wallet' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'حساب غير مصرح له' }, 401);
    const wid = await h.resolveCallerWorkshopId(h.env, caller);
    const accountKey = (wid || caller.email || caller.id).toLowerCase();
    const { store } = await readDurableKnowledgeStoreEdge(h);
    const loyalty = store.loyaltyEconomy || {};
    const wallets = loyalty.walletsByAccount && typeof loyalty.walletsByAccount === 'object' ? loyalty.walletsByAccount : {};
    const wallet = wallets[accountKey] || wallets[caller.email] || {
      accountId: accountKey,
      packagesWalletPoints: 0,
      shoppingWalletPoints: 0,
      ledger: [],
    };
    return h.jsonResponse({
      ok: true,
      wallet,
      config: { ...DEFAULT_LOYALTY_CONFIG, ...(loyalty.config || {}) },
    });
  }

  if (path === '/api/loyalty/wallet/redeem' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const points = Math.max(0, Math.floor(Number(body?.points || 0)));
    const bucket = body?.bucket === 'packages' ? 'packagesWalletPoints' : 'shoppingWalletPoints';
    if (points <= 0) return h.jsonResponse({ error: 'عدد النقاط غير صالح' }, 400);

    const wid = await h.resolveCallerWorkshopId(h.env, caller);
    const accountKey = (wid || caller.email || caller.id).toLowerCase();
    const { store } = await readDurableKnowledgeStoreEdge(h);
    const loyalty = store.loyaltyEconomy || {};
    const wallets = loyalty.walletsByAccount && typeof loyalty.walletsByAccount === 'object' ? loyalty.walletsByAccount : {};
    const wallet = wallets[accountKey] || {
      accountId: accountKey,
      packagesWalletPoints: 0,
      shoppingWalletPoints: 0,
      ledger: [],
    };
    if (Number(wallet[bucket] || 0) < points) {
      return h.jsonResponse({ error: 'رصيد النقاط غير كافٍ' }, 400);
    }
    wallet[bucket] = Number(wallet[bucket] || 0) - points;
    wallet.ledger = [
      {
        id: `loy_${Date.now()}`,
        type: 'redeem',
        bucket: body?.bucket || 'shopping',
        points: -points,
        note: String(body?.note || 'استبدال نقاط').slice(0, 140),
        createdAt: new Date().toISOString(),
      },
      ...(Array.isArray(wallet.ledger) ? wallet.ledger.slice(0, 99) : []),
    ];
    wallets[accountKey] = wallet;
    store.loyaltyEconomy = { ...loyalty, walletsByAccount: wallets };
    await writeDurableKnowledgeStoreEdge(h, store);
    return h.jsonResponse({ ok: true, wallet });
  }

  if (path === '/api/admin/loyalty/wallets' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const { store } = await readDurableKnowledgeStoreEdge(h);
    const walletsObj = store?.loyaltyEconomy?.walletsByAccount || {};
    return h.jsonResponse({ ok: true, wallets: Object.values(walletsObj) });
  }

  if (path === '/api/admin/loyalty/grant' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const body: any = await request.json().catch(() => ({}));
    const accountId = String(body?.accountId || body?.workshopId || body?.email || '').trim().toLowerCase();
    const points = Math.floor(Number(body?.points || 0));
    const bucket = body?.bucket === 'packages' ? 'packagesWalletPoints' : 'shoppingWalletPoints';
    if (!accountId || !points) return h.jsonResponse({ error: 'بيانات المنح غير مكتملة' }, 400);

    const { store } = await readDurableKnowledgeStoreEdge(h);
    const loyalty = store.loyaltyEconomy || {};
    const wallets = loyalty.walletsByAccount && typeof loyalty.walletsByAccount === 'object' ? loyalty.walletsByAccount : {};
    const wallet = wallets[accountId] || {
      accountId,
      packagesWalletPoints: 0,
      shoppingWalletPoints: 0,
      ledger: [],
    };
    wallet[bucket] = Math.max(0, Number(wallet[bucket] || 0) + points);
    wallet.ledger = [
      {
        id: `loy_${Date.now()}`,
        type: points >= 0 ? 'grant' : 'deduct',
        bucket: body?.bucket || 'shopping',
        points,
        note: String(body?.note || 'منحة من إدارة الشمساوية').slice(0, 140),
        createdAt: new Date().toISOString(),
      },
      ...(Array.isArray(wallet.ledger) ? wallet.ledger.slice(0, 99) : []),
    ];
    wallets[accountId] = wallet;
    store.loyaltyEconomy = { ...loyalty, walletsByAccount: wallets };
    await writeDurableKnowledgeStoreEdge(h, store);
    return h.jsonResponse({ ok: true, wallet });
  }

  // ==========================================================================
  // 5. FAMILY HUB (100% Supabase tables — Zero WebSockets / Zero fs!)
  // ==========================================================================
  if (path.startsWith('/api/family/')) {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول لمجتمع عيلة الشمساوية' }, 401);

    const superAdmin = h.isSuperAdminEmail(caller.email);
    const headerWid = (request.headers.get('x-workshop-id') || '').trim();
    const callerWid = headerWid || (await h.resolveCallerWorkshopId(h.env, caller));
    const actorKey = buildFamilyActorKey(callerWid, caller.email, caller.id);

    // Load restrictions
    const restrictions = await restJsonArray(h, 'family_restrictions?select=*&limit=500');
    const findMyRestriction = (wid: string, em: string) =>
      restrictions.find((r: any) => {
        const st = String(r.status || 'active');
        if (st === 'active') return false;
        const rWid = String(r.workshop_id || '').toLowerCase();
        const rEmail = String(r.author_email || '').toLowerCase();
        return (wid && rWid === wid.toLowerCase()) || (em && rEmail === em.toLowerCase());
      }) || null;
    const myRestriction = findMyRestriction(callerWid, caller.email);

    if (path === '/api/family/feed' && method === 'GET') {
      if (myRestriction?.status === 'banned' && !superAdmin) {
        return h.jsonResponse({
          blocked: true,
          restriction: myRestriction,
          posts: [],
          chatMessages: [],
          members: [],
          restrictions: [],
        });
      }
      const [postsRows, commentsRows, chatRows, workshopsRows, suppliersRows, votesStore, reactionsStore] =
        await Promise.all([
          restJsonArray(h, 'family_posts?select=*&order=created_at.desc&limit=120'),
          restJsonArray(h, 'family_comments?select=*&order=created_at.asc&limit=500'),
          restJsonArray(h, 'family_chat_messages?select=*&order=created_at.desc&limit=120'),
          restJsonArray(h, 'workshops?select=id,brand_name,artist_name,email,logo_url,medal,rating_stars&limit=400'),
          restJsonArray(h, 'platform_suppliers?select=id,brand_name,owner_name,email,logo_url,medal,rating_stars&limit=300'),
          h.readSecretSetting(h.env, 'family_poll_votes_v1'),
          h.readSecretSetting(h.env, 'family_post_reactions_v1'),
        ]);

      const dirById = new Map<string, any>();
      const dirByEmail = new Map<string, any>();
      for (const w of workshopsRows) {
        const entry = {
          id: String(w.id),
          memberId: String(w.id),
          accountRole: 'artisan',
          email: String(w.email || '').toLowerCase(),
          artistName: w.artist_name || 'فنان الشمساوية',
          brandName: w.brand_name || 'ورشة الشمساوية',
          avatarUrl: w.logo_url || null,
          medal: w.medal || null,
          ratingStars: Number(w.rating_stars ?? 5),
        };
        dirById.set(entry.id, entry);
        if (entry.email) dirByEmail.set(entry.email, entry);
      }
      for (const s of suppliersRows) {
        const entry = {
          id: String(s.id),
          memberId: String(s.id),
          accountRole: 'supplier',
          email: String(s.email || '').toLowerCase(),
          artistName: s.owner_name || 'مورد معتمد',
          brandName: s.brand_name || 'متجر مورد معتمد',
          avatarUrl: s.logo_url || null,
          medal: s.medal || null,
          ratingStars: Number(s.rating_stars ?? 5),
        };
        dirById.set(entry.id, entry);
        if (entry.email) dirByEmail.set(entry.email, entry);
      }

      const enrich = (row: any) => {
        const rowEmail = String(row.author_email || '').toLowerCase();
        const isSup = h.isSuperAdminEmail(rowEmail) || Boolean(row.is_super_admin);
        const dir = dirById.get(String(row.workshop_id || '')) || dirByEmail.get(rowEmail);
        return {
          id: String(row.id),
          workshopId: String(row.workshop_id || dir?.id || ''),
          memberId: isSup ? 'super_admin' : dir?.memberId || String(row.workshop_id || ''),
          authorEmail: rowEmail,
          authorRole: isSup ? 'superadmin' : dir?.accountRole || row.author_role || 'artisan',
          isSuperAdmin: isSup,
          authorName: isSup
            ? 'م. حسام بسيوني — كبير العيلة'
            : row.author_name || dir?.artistName || 'فنان الشمساوية',
          brandName: isSup
            ? 'منظومة الشمساوية'
            : row.brand_name || dir?.brandName || 'ورشة الشمساوية',
          avatarUrl: isSup ? '/brand_icon_light.png' : row.avatar_url || dir?.avatarUrl || null,
          medal: isSup ? 'diamond' : row.medal || dir?.medal || null,
          ratingStars: isSup ? 5 : Number(row.rating_stars ?? dir?.ratingStars ?? 5),
          content: String(row.content || ''),
          createdAt: row.created_at || new Date().toISOString(),
        };
      };

      const votesMap: Record<string, Record<string, string>> =
        votesStore && typeof votesStore === 'object' ? votesStore : {};
      const reactsMap: Record<string, Record<string, string>> =
        reactionsStore && typeof reactionsStore === 'object' ? reactionsStore : {};

      const commentsByPost = new Map<string, any[]>();
      for (const c of commentsRows) {
        const pid = String(c.post_id || '');
        if (!pid) continue;
        const arr = commentsByPost.get(pid) || [];
        arr.push({ ...enrich(c), postId: pid });
        commentsByPost.set(pid, arr);
      }

      const posts = postsRows.map((p: any) => {
        const ep = enrich(p);
        const postVotes = votesMap[ep.id] || {};
        const rawOpts: any[] = Array.isArray(p.poll_options) ? p.poll_options : [];
        const pollOptions = rawOpts.map((opt: any, idx: number) => {
          const optId = String(opt?.id || `opt_${idx}`);
          const optText = typeof opt === 'string' ? opt : String(opt?.text || '');
          const count = Object.values(postVotes).filter((v) => v === optId).length;
          return {
            id: optId,
            text: optText,
            votesCount: count,
            votedByMe: postVotes[actorKey] === optId,
          };
        });
        const postReacts = reactsMap[ep.id] || {};
        const counts = { like: 0, dislike: 0, love: 0, clap: 0, rose: 0 };
        for (const rType of Object.values(postReacts)) {
          if (rType in counts) (counts as any)[rType] += 1;
        }
        return {
          ...ep,
          postType: p.post_type === 'poll' ? 'poll' : 'text',
          pollOptions,
          totalVotes: Object.keys(postVotes).length,
          reactions: counts,
          myReaction: postReacts[actorKey] || null,
          comments: commentsByPost.get(ep.id) || [],
        };
      });

      const chatMessages = chatRows.map(enrich).reverse();
      const members = superAdmin
        ? Array.from(dirById.values())
            .filter((m) => !h.isSuperAdminEmail(m.email))
            .map((m) => {
              const r = findMyRestriction(m.id, m.email);
              return {
                workshopId: m.id,
                memberId: m.memberId,
                accountRole: m.accountRole,
                email: m.email,
                artistName: m.artistName,
                brandName: m.brandName,
                avatarUrl: m.avatarUrl,
                medal: m.medal,
                ratingStars: m.ratingStars,
                restrictionStatus: r?.status || 'active',
                restrictionReason: r?.reason || '',
              };
            })
        : [];

      return h.jsonResponse({
        blocked: false,
        restriction: myRestriction,
        isSuperAdmin: superAdmin,
        posts,
        chatMessages,
        restrictions: superAdmin ? restrictions.filter((r: any) => r.status !== 'active') : [],
        members,
      });
    }

    if (path === '/api/family/posts' && method === 'POST') {
      if (!superAdmin && (myRestriction?.status === 'banned' || myRestriction?.status === 'muted')) {
        return h.jsonResponse(
          { error: 'حسابك مقيد مؤقتاً عن النشر في مجتمع العيلة', restriction: myRestriction },
          403
        );
      }
      const body: any = await request.json().catch(() => ({}));
      const content = String(body?.content || '').trim().slice(0, 3000);
      if (!content) return h.jsonResponse({ error: 'اكتب محتوى المنشور أولاً' }, 400);
      const postType = body?.postType === 'poll' ? 'poll' : 'text';
      const pollOptions =
        postType === 'poll' && Array.isArray(body?.pollOptions)
          ? body.pollOptions
              .map((o: any, i: number) => ({
                id: `opt_${i}_${Date.now().toString(36)}`,
                text: String(typeof o === 'string' ? o : o?.text || '').trim().slice(0, 140),
              }))
              .filter((o: any) => o.text)
              .slice(0, 6)
          : [];
      const ap = body?.authorProfile || {};
      const row = {
        id: crypto.randomUUID(),
        workshop_id: callerWid || caller.id,
        author_email: caller.email,
        author_name: superAdmin ? 'م. حسام بسيوني — كبير العيلة' : String(ap.artistName || 'فنان الشمساوية').slice(0, 120),
        brand_name: superAdmin ? 'منظومة الشمساوية' : String(ap.brandName || 'ورشة الشمساوية').slice(0, 140),
        avatar_url: ap.avatarUrl || null,
        is_super_admin: superAdmin,
        post_type: postType,
        poll_options: pollOptions,
        content,
        created_at: new Date().toISOString(),
      };
      const ins = await h.supabaseRestFetch(h.env, 'family_posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      if (!ins || !ins.ok) return h.jsonResponse({ error: 'تعذر نشر المنشور حالياً' }, 502);
      return h.jsonResponse({
        ok: true,
        post: {
          id: row.id,
          workshopId: row.workshop_id,
          authorEmail: row.author_email,
          isSuperAdmin: row.is_super_admin,
          authorName: row.author_name,
          brandName: row.brand_name,
          avatarUrl: row.avatar_url,
          postType,
          pollOptions: pollOptions.map((o: any) => ({ ...o, votesCount: 0, votedByMe: false })),
          totalVotes: 0,
          reactions: { like: 0, dislike: 0, love: 0, clap: 0, rose: 0 },
          myReaction: null,
          content: row.content,
          createdAt: row.created_at,
          comments: [],
        },
      });
    }

    if (path.startsWith('/api/family/posts/') && path.endsWith('/vote') && method === 'POST') {
      const postId = decodeURIComponent(path.slice('/api/family/posts/'.length, -'/vote'.length)).trim();
      const body: any = await request.json().catch(() => ({}));
      const optionId = String(body?.optionId || '').trim();
      if (!postId || !optionId) return h.jsonResponse({ error: 'بيانات التصويت ناقصة' }, 400);
      const votesStore = (await h.readSecretSetting(h.env, 'family_poll_votes_v1')) || {};
      const postVotes = votesStore[postId] && typeof votesStore[postId] === 'object' ? votesStore[postId] : {};
      postVotes[actorKey] = optionId;
      votesStore[postId] = postVotes;
      await h.writeSecretSetting(h.env, 'family_poll_votes_v1', votesStore);

      const postRow = await h.querySingleSupabaseRow(h.env, 'family_posts', 'id', postId, false);
      const rawOpts: any[] = Array.isArray(postRow?.poll_options) ? postRow.poll_options : [];
      const pollOptions = rawOpts.map((opt: any, idx: number) => {
        const oid = String(opt?.id || `opt_${idx}`);
        return {
          id: oid,
          text: typeof opt === 'string' ? opt : String(opt?.text || ''),
          votesCount: Object.values(postVotes).filter((v) => v === oid).length,
          votedByMe: postVotes[actorKey] === oid,
        };
      });
      return h.jsonResponse({ ok: true, postId, totalVotes: Object.keys(postVotes).length, pollOptions });
    }

    if (path.startsWith('/api/family/posts/') && path.endsWith('/react') && method === 'POST') {
      const postId = decodeURIComponent(path.slice('/api/family/posts/'.length, -'/react'.length)).trim();
      const body: any = await request.json().catch(() => ({}));
      const reaction = String(body?.reaction || '').trim();
      const validReacts = new Set(['like', 'dislike', 'love', 'clap', 'rose']);
      const reactsStore = (await h.readSecretSetting(h.env, 'family_post_reactions_v1')) || {};
      const postReacts = reactsStore[postId] && typeof reactsStore[postId] === 'object' ? reactsStore[postId] : {};
      let myReaction: string | null = null;
      if (!reaction || postReacts[actorKey] === reaction) {
        delete postReacts[actorKey];
      } else if (validReacts.has(reaction)) {
        postReacts[actorKey] = reaction;
        myReaction = reaction;
      }
      reactsStore[postId] = postReacts;
      await h.writeSecretSetting(h.env, 'family_post_reactions_v1', reactsStore);
      const counts = { like: 0, dislike: 0, love: 0, clap: 0, rose: 0 };
      for (const r of Object.values(postReacts)) {
        if (String(r) in counts) (counts as any)[String(r)] += 1;
      }
      return h.jsonResponse({ ok: true, postId, reactions: counts, myReaction });
    }

    if (path.startsWith('/api/family/posts/') && path.endsWith('/comments') && method === 'POST') {
      if (!superAdmin && (myRestriction?.status === 'banned' || myRestriction?.status === 'muted')) {
        return h.jsonResponse({ error: 'حسابك مقيد مؤقتاً عن التعليق', restriction: myRestriction }, 403);
      }
      const postId = decodeURIComponent(path.slice('/api/family/posts/'.length, -'/comments'.length)).trim();
      const body: any = await request.json().catch(() => ({}));
      const content = String(body?.content || '').trim().slice(0, 1500);
      if (!postId || !content) return h.jsonResponse({ error: 'التعليق مطلوب' }, 400);
      const ap = body?.authorProfile || {};
      const row = {
        id: crypto.randomUUID(),
        post_id: postId,
        workshop_id: callerWid || caller.id,
        author_email: caller.email,
        author_name: superAdmin ? 'م. حسام بسيوني — كبير العيلة' : String(ap.artistName || 'فنان الشمساوية').slice(0, 120),
        brand_name: superAdmin ? 'منظومة الشمساوية' : String(ap.brandName || 'ورشة الشمساوية').slice(0, 140),
        avatar_url: ap.avatarUrl || null,
        is_super_admin: superAdmin,
        content,
        created_at: new Date().toISOString(),
      };
      const ins = await h.supabaseRestFetch(h.env, 'family_comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(row),
      });
      if (!ins || !ins.ok) return h.jsonResponse({ error: 'تعذر إضافة التعليق' }, 502);
      return h.jsonResponse({
        ok: true,
        comment: {
          id: row.id,
          postId,
          workshopId: row.workshop_id,
          authorEmail: row.author_email,
          isSuperAdmin: row.is_super_admin,
          authorName: row.author_name,
          brandName: row.brand_name,
          avatarUrl: row.avatar_url,
          content: row.content,
          createdAt: row.created_at,
        },
      });
    }

    if (path.startsWith('/api/family/posts/') && method === 'DELETE') {
      const postId = decodeURIComponent(path.slice('/api/family/posts/'.length)).trim();
      const existing = await h.querySingleSupabaseRow(h.env, 'family_posts', 'id', postId, false);
      if (!existing) return h.jsonResponse({ ok: true });
      const owns =
        superAdmin ||
        String(existing.author_email || '').toLowerCase() === caller.email ||
        String(existing.workshop_id || '') === callerWid;
      if (!owns) return h.jsonResponse({ error: 'غير مصرح بحذف هذا المنشور' }, 403);
      await h.supabaseRestFetch(h.env, `family_posts?id=eq.${encodeURIComponent(postId)}`, { method: 'DELETE' });
      return h.jsonResponse({ ok: true });
    }

    if (path.startsWith('/api/family/comments/') && method === 'DELETE') {
      const commentId = decodeURIComponent(path.slice('/api/family/comments/'.length)).trim();
      const existing = await h.querySingleSupabaseRow(h.env, 'family_comments', 'id', commentId, false);
      if (!existing) return h.jsonResponse({ ok: true });
      const owns =
        superAdmin ||
        String(existing.author_email || '').toLowerCase() === caller.email ||
        String(existing.workshop_id || '') === callerWid;
      if (!owns) return h.jsonResponse({ error: 'غير مصرح بحذف هذا التعليق' }, 403);
      await h.supabaseRestFetch(h.env, `family_comments?id=eq.${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      return h.jsonResponse({ ok: true });
    }

    if (path === '/api/family/chat' && method === 'POST') {
      if (!superAdmin && (myRestriction?.status === 'banned' || myRestriction?.status === 'muted')) {
        return h.jsonResponse({ error: 'حسابك مقيد مؤقتاً عن الدردشة', restriction: myRestriction }, 403);
      }
      const body: any = await request.json().catch(() => ({}));
      const content = String(body?.content || '').trim().slice(0, 1500);
      if (!content) return h.jsonResponse({ error: 'اكتب رسالتك أولاً' }, 400);
      const ap = body?.authorProfile || {};
      const row = {
        id: crypto.randomUUID(),
        workshop_id: callerWid || caller.id,
        author_email: caller.email,
        author_name: superAdmin ? 'م. حسام بسيوني — كبير العيلة' : String(ap.artistName || 'فنان الشمساوية').slice(0, 120),
        brand_name: superAdmin ? 'منظومة الشمساوية' : String(ap.brandName || 'ورشة الشمساوية').slice(0, 140),
        avatar_url: ap.avatarUrl || null,
        is_super_admin: superAdmin,
        content,
        created_at: new Date().toISOString(),
      };
      const ins = await h.supabaseRestFetch(h.env, 'family_chat_messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(row),
      });
      if (!ins || !ins.ok) return h.jsonResponse({ error: 'تعذر إرسال الرسالة' }, 502);
      return h.jsonResponse({
        ok: true,
        message: {
          id: row.id,
          workshopId: row.workshop_id,
          authorEmail: row.author_email,
          isSuperAdmin: row.is_super_admin,
          authorName: row.author_name,
          brandName: row.brand_name,
          avatarUrl: row.avatar_url,
          content: row.content,
          createdAt: row.created_at,
        },
      });
    }

    if (path.startsWith('/api/family/chat/') && method === 'DELETE') {
      const msgId = decodeURIComponent(path.slice('/api/family/chat/'.length)).trim();
      const existing = await h.querySingleSupabaseRow(h.env, 'family_chat_messages', 'id', msgId, false);
      if (!existing) return h.jsonResponse({ ok: true });
      const owns =
        superAdmin ||
        String(existing.author_email || '').toLowerCase() === caller.email ||
        String(existing.workshop_id || '') === callerWid;
      if (!owns) return h.jsonResponse({ error: 'غير مصرح بحذف هذه الرسالة' }, 403);
      await h.supabaseRestFetch(h.env, `family_chat_messages?id=eq.${encodeURIComponent(msgId)}`, {
        method: 'DELETE',
      });
      return h.jsonResponse({ ok: true });
    }

    if (path === '/api/family/moderation' && method === 'POST') {
      if (!superAdmin) return h.jsonResponse({ error: 'صلاحيات الإشراف للسوبر أدمن فقط' }, 403);
      const body: any = await request.json().catch(() => ({}));
      const targetWid = String(body?.workshopId || '').trim();
      const targetEmail = String(body?.authorEmail || body?.email || '').trim().toLowerCase();
      const status = ['active', 'muted', 'banned'].includes(String(body?.status)) ? String(body.status) : 'active';
      const reason = String(body?.reason || '').trim().slice(0, 300);
      if (!targetWid && !targetEmail) return h.jsonResponse({ error: 'معرف العضو مطلوب' }, 400);

      await h.supabaseRestFetch(h.env, 'family_restrictions?on_conflict=workshop_id', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          workshop_id: targetWid || targetEmail,
          author_email: targetEmail || null,
          status,
          reason,
          updated_at: new Date().toISOString(),
        }),
      });
      return h.jsonResponse({ ok: true, status });
    }
  }

  // ==========================================================================
  // 6. ADMIN WORKSHOPS MANAGEMENT & DEEP DATA
  // ==========================================================================
  const adminWsMatch = path.match(/^\/api\/admin\/workshops\/([^/]+)(?:\/([^/]+))?$/);
  if (adminWsMatch) {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const targetWid = decodeURIComponent(adminWsMatch[1]).trim();
    const subAction = adminWsMatch[2] || '';

    if (subAction === 'deep-data' && method === 'GET') {
      const q = `workshop_id=eq.${encodeURIComponent(targetWid)}&limit=500`;
      const [materials, products, marketplaceProducts, treasuries, orders, mktOrders, customers, suppliers, employees, workOrders] =
        await Promise.all([
          restJsonArray(h, `materials?select=*&${q}`),
          restJsonArray(h, `products?select=*&${q}`),
          restJsonArray(h, `marketplace_products?select=*&${q}`),
          restJsonArray(h, `treasuries?select=*&${q}`),
          restJsonArray(h, `orders?select=*&${q}`),
          restJsonArray(h, `marketplace_orders?select=*&${q}`),
          restJsonArray(h, `customers?select=*&${q}`),
          restJsonArray(h, `suppliers?select=*&${q}`),
          restJsonArray(h, `employees?select=*&${q}`),
          restJsonArray(h, `work_orders?select=*&${q}`),
        ]);

      const mktMap = new Map<string, any>();
      for (const mp of marketplaceProducts) mktMap.set(String(mp.id), mp);
      const productsMap = new Map<string, any>();
      for (const p of products) {
        const mp = mktMap.get(String(p.id));
        productsMap.set(String(p.id), {
          ...p,
          marketplace_status: mp?.status || null,
          store_price: mp?.store_price ?? p.retail_price ?? 0,
          image_url: p.image_url || mp?.image_url || null,
        });
      }
      for (const [id, mp] of mktMap.entries()) {
        if (!productsMap.has(id)) {
          productsMap.set(id, {
            id: mp.id,
            workshop_id: mp.workshop_id || targetWid,
            product_name: mp.product_name,
            category: mp.category || mp.craft_name || 'عام',
            craft_name: mp.craft_name || mp.category || 'عام',
            cost_price: Number(mp.cost_price || 0),
            wholesale_price: Number(mp.wholesale_price || 0),
            retail_price: Number(mp.retail_price || mp.store_price || 0),
            store_price: Number(mp.store_price || mp.retail_price || 0),
            image_url: mp.image_url || null,
            current_stock: Number(mp.current_stock ?? 1),
            marketplace_status: mp.status || 'pending_approval',
            is_active: true,
            created_at: mp.created_at,
            updated_at: mp.updated_at,
          });
        }
      }

      return h.jsonResponse({
        materials,
        products: Array.from(productsMap.values()),
        marketplaceProducts,
        treasuries,
        orders: [...orders, ...mktOrders],
        customers,
        suppliers,
        employees,
        workOrders,
      });
    }

    if (subAction === 'selective-delete' && method === 'POST') {
      const targetWs = await h.querySingleSupabaseRow(h.env, 'workshops', 'id', targetWid, false);
      if (String(targetWs?.email || '').trim().toLowerCase() === 'hmb.top.tube@gmail.com') {
        return h.jsonResponse({ error: 'لا يمكن حذف أو تعديل بيانات حساب المالك الأساسي للمنظومة' }, 403);
      }
      const body: any = await request.json().catch(() => ({}));
      const sections: string[] = Array.isArray(body?.sections) ? body.sections : [];
      const tableMap: Record<string, string[]> = {
        materials: ['materials'],
        products: ['products', 'marketplace_products'],
        orders: ['orders', 'marketplace_orders', 'work_orders'],
        customers: ['customers'],
        suppliers: ['suppliers', 'supplier_invoices'],
        finance: ['treasuries', 'safe_transactions', 'expenses', 'custodies'],
        employees: ['employees'],
      };
      const deleted: string[] = [];
      for (const sec of sections) {
        const tables = tableMap[sec] || [];
        for (const tbl of tables) {
          await h.supabaseRestFetch(h.env, `${tbl}?workshop_id=eq.${encodeURIComponent(targetWid)}`, {
            method: 'DELETE',
          }).catch(() => {});
          deleted.push(tbl);
        }
      }
      return h.jsonResponse({ success: true, deleted });
    }

    if (subAction === 'status' && method === 'POST') {
      const targetWs = await h.querySingleSupabaseRow(h.env, 'workshops', 'id', targetWid, false);
      if (String(targetWs?.email || '').trim().toLowerCase() === 'hmb.top.tube@gmail.com') {
        return h.jsonResponse({ error: 'لا يمكن إيقاف أو حظر حساب المالك الأساسي للمنظومة' }, 403);
      }
      const body: any = await request.json().catch(() => ({}));
      const status = String(body?.status || 'active');
      const reason = String(body?.reason || body?.suspensionReason || '').trim();
      const patch = {
        status,
        is_frozen: status === 'suspended' || status === 'banned',
        suspension_reason: status === 'active' ? null : reason || 'تم تعليق الحساب مؤقتاً من قبل الإدارة',
        updated_at: new Date().toISOString(),
      };
      const res = await h.supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(targetWid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), ...patch });
    }

    if (subAction === 'award' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (body?.medal !== undefined) patch.medal = body.medal;
      if (body?.ratingStars !== undefined || body?.rating_stars !== undefined) {
        patch.rating_stars = Math.min(5, Math.max(1, Number(body.ratingStars ?? body.rating_stars ?? 5)));
      }
      const res = await h.supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(targetWid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), ...patch });
    }

    if (subAction === 'visibility' && method === 'PATCH') {
      const body: any = await request.json().catch(() => ({}));
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      if (typeof body?.hide_from_market === 'boolean' || typeof body?.hideFromMarket === 'boolean') {
        patch.hide_from_market = Boolean(body.hide_from_market ?? body.hideFromMarket);
      }
      if (typeof body?.hide_storefront === 'boolean' || typeof body?.hideStorefront === 'boolean') {
        patch.hide_storefront = Boolean(body.hide_storefront ?? body.hideStorefront);
      }
      const res = await h.supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(targetWid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), ...patch });
    }

    if (subAction === 'appeal' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const decision = String(body?.decision || 'approved');
      const patch =
        decision === 'approved'
          ? { status: 'active', is_frozen: false, suspension_reason: null, appeal_status: 'approved', updated_at: new Date().toISOString() }
          : { appeal_status: 'rejected', admin_appeal_reply: String(body?.reply || '').slice(0, 400), updated_at: new Date().toISOString() };
      await h.supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(targetWid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      return h.jsonResponse({ success: true, ...patch });
    }

    if (subAction === 'audit' && method === 'GET') {
      const ws = await h.querySingleSupabaseRow(h.env, 'workshops', 'id', targetWid, false);
      const [prods, orders, failures] = await Promise.all([
        restJsonArray(h, `marketplace_products?select=id,status&workshop_id=eq.${encodeURIComponent(targetWid)}`),
        restJsonArray(h, `marketplace_orders?select=id,status,total_amount&workshop_id=eq.${encodeURIComponent(targetWid)}`),
        restJsonArray(h, `sync_failures?select=*&workshop_id=eq.${encodeURIComponent(targetWid)}&order=created_at.desc&limit=15`),
      ]);
      return h.jsonResponse({
        ok: true,
        workshop: ws,
        metrics: {
          productsCount: prods.length,
          approvedProducts: prods.filter((p: any) => p.status === 'approved').length,
          ordersCount: orders.length,
          totalRevenue: orders.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0),
        },
        recentFailures: failures,
      });
    }

    if (subAction === 'credentials' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const newPassword = String(body?.password || '').trim();
      const ws = await h.querySingleSupabaseRow(h.env, 'workshops', 'id', targetWid, false);
      if (String(ws?.email || '').trim().toLowerCase() === 'hmb.top.tube@gmail.com') {
        return h.jsonResponse({ error: 'لا يمكن تعديل كلمة مرور حساب المالك الأساسي للمنظومة' }, 403);
      }
      const authUid = String(ws?.owner_uid || body?.ownerUid || '').trim();
      if (!authUid || newPassword.length < 6) {
        return h.jsonResponse({ error: 'تعذر تحديث بيانات الدخول — تأكد من كلمة المرور (6 أحرف على الأقل)' }, 400);
      }
      const supaUrl = String(h.env.SUPABASE_URL || h.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
      const serviceKey = String(h.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!supaUrl || !serviceKey) {
        return h.jsonResponse({ error: 'مفتاح الخدمة غير مضبوط على الخادم' }, 500);
      }
      const authRes = await fetch(`${supaUrl}/auth/v1/admin/users/${encodeURIComponent(authUid)}`, {
        method: 'PUT',
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password: newPassword }),
      });
      return h.jsonResponse({ success: authRes.ok }, authRes.ok ? 200 : 502);
    }

    if (!subAction && method === 'PUT') {
      const body: any = await request.json().catch(() => ({}));
      const allowed: Record<string, any> = { updated_at: new Date().toISOString() };
      for (const k of ['brand_name', 'artist_name', 'phone_number', 'phone', 'country', 'governorate', 'store_slug', 'status', 'medal', 'rating_stars', 'subscription_plan', 'plan_tier']) {
        if (body[k] !== undefined) allowed[k] = body[k];
      }
      const res = await h.supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(targetWid)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(allowed),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok) });
    }
  }

  if (path === '/api/workshop/appeal' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول لإرسال التظلم' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const wid = String(body?.workshopId || (await h.resolveCallerWorkshopId(h.env, caller))).trim();
    const message = String(body?.message || body?.appealMessage || '').trim().slice(0, 1200);
    if (!wid || !message) return h.jsonResponse({ error: 'اكتب رسالة التظلم أولاً' }, 400);
    await h.supabaseRestFetch(h.env, `workshops?id=eq.${encodeURIComponent(wid)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        appeal_message: message,
        appeal_status: 'pending',
        updated_at: new Date().toISOString(),
      }),
    });
    return h.jsonResponse({ success: true, message: 'تم إرسال طلب المراجعة لإدارة المنصة بنجاح' });
  }

  // ==========================================================================
  // 7. B2B WORKSHOP ORDERS (/api/b2b/*)
  // ==========================================================================
  if (path === '/api/b2b/workshop-orders' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const { ids } = await h.resolveWorkshopCandidateIds(h.env, caller);
    if (!ids.length) return h.jsonResponse({ success: true, orders: [] });
    const inFilter = ids.map((id) => `"${id.replace(/"/g, '')}"`).join(',');
    const rows = await restJsonArray(
      h,
      `supplier_b2b_orders?select=*&buyer_workshop_id=in.(${encodeURIComponent(inFilter)})&order=created_at.desc&limit=100`
    );
    return h.jsonResponse({ success: true, orders: rows });
  }

  if (path === '/api/b2b/orders' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const wid = await h.resolveCallerWorkshopId(h.env, caller);
    const row = {
      id: body?.id || crypto.randomUUID(),
      order_number: body?.order_number || `B2B-${Date.now().toString().slice(-6)}`,
      supplier_id: String(body?.supplier_id || body?.supplierId || '').trim(),
      buyer_workshop_id: wid || caller.id,
      buyer_brand: String(body?.buyer_brand || body?.buyerBrand || 'ورشة بالشمساوية').slice(0, 140),
      buyer_name: String(body?.buyer_name || body?.buyerName || caller.email).slice(0, 120),
      buyer_phone: String(body?.buyer_phone || body?.buyerPhone || '').slice(0, 40),
      items: Array.isArray(body?.items) ? body.items : [],
      total_amount: Number(body?.total_amount ?? body?.totalAmount ?? 0),
      status: 'pending',
      notes: String(body?.notes || '').slice(0, 600),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const res = await h.supabaseRestFetch(h.env, 'supplier_b2b_orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(row),
    });
    if (!res || !res.ok) return h.jsonResponse({ error: 'تعذر تسجيل طلب المورد' }, 502);
    return h.jsonResponse({ success: true, order: row });
  }

  if (path.startsWith('/api/b2b/orders/') && path.endsWith('/receive') && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const orderId = decodeURIComponent(path.slice('/api/b2b/orders/'.length, -'/receive'.length)).trim();
    const res = await h.supabaseRestFetch(h.env, `supplier_b2b_orders?id=eq.${encodeURIComponent(orderId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'received', updated_at: new Date().toISOString() }),
    });
    return h.jsonResponse({ success: Boolean(res && res.ok) });
  }

  // ==========================================================================
  // 8. REFERRALS & GROWTH HUB (/api/referrals/*, /api/growth/*)
  // ==========================================================================
  if (path === '/api/referrals/my' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const wid = await h.resolveCallerWorkshopId(h.env, caller);
    const code = `SHAMS-${String(wid || caller.id).replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;
    const refData = (await h.readSecretSetting(h.env, 'referrals_registry_v1')) || { claims: [] };
    const claims: any[] = Array.isArray(refData.claims) ? refData.claims : [];
    const myClaims = claims.filter((c) => c.inviterWorkshopId === wid || c.inviterEmail === caller.email);
    return h.jsonResponse({
      ok: true,
      code,
      totalInvited: myClaims.length,
      claims: myClaims,
    });
  }

  if (path === '/api/public/referrals/resolve' && method === 'POST') {
    const body: any = await request.json().catch(() => ({}));
    const code = String(body?.code || '').trim().toUpperCase();
    return h.jsonResponse({ ok: Boolean(code), code, valid: code.startsWith('SHAMS-') });
  }

  if (path === '/api/referrals/claim' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const code = String(body?.code || '').trim().toUpperCase();
    if (!code) return h.jsonResponse({ error: 'كود الدعوة مطلوب' }, 400);
    const refData = (await h.readSecretSetting(h.env, 'referrals_registry_v1')) || { claims: [] };
    const claims: any[] = Array.isArray(refData.claims) ? refData.claims : [];
    if (claims.some((c) => c.inviteeEmail === caller.email)) {
      return h.jsonResponse({ ok: false, error: 'تم استخدام كود دعوة لهذا الحساب مسبقاً' }, 400);
    }
    claims.unshift({
      id: `ref_${Date.now()}`,
      code,
      inviteeEmail: caller.email,
      inviteeUid: caller.id,
      createdAt: new Date().toISOString(),
    });
    await h.writeSecretSetting(h.env, 'referrals_registry_v1', { claims: claims.slice(0, 1000) });
    return h.jsonResponse({ ok: true, claimed: true });
  }

  if (path === '/api/admin/referrals/overview' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const refData = (await h.readSecretSetting(h.env, 'referrals_registry_v1')) || { claims: [] };
    return h.jsonResponse({ ok: true, claims: Array.isArray(refData.claims) ? refData.claims : [] });
  }

  if (path === '/api/growth/group-buying' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const data = (await h.readSecretSetting(h.env, 'growth_group_buying_v1')) || { pools: [] };
    return h.jsonResponse({ ok: true, pools: Array.isArray(data.pools) ? data.pools : [] });
  }

  if (path === '/api/growth/group-buying' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const wid = await h.resolveCallerWorkshopId(h.env, caller);
    const data = (await h.readSecretSetting(h.env, 'growth_group_buying_v1')) || { pools: [] };
    const pools: any[] = Array.isArray(data.pools) ? data.pools : [];
    const pool = {
      id: `gb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: String(body?.title || 'شراء جماعي للخامات').slice(0, 160),
      materialName: String(body?.materialName || '').slice(0, 140),
      targetQty: Math.max(1, Number(body?.targetQty || 10)),
      currentQty: Math.max(1, Number(body?.initialQty || 1)),
      unit: String(body?.unit || 'كجم').slice(0, 30),
      unitPrice: Number(body?.unitPrice || 0),
      creatorWorkshopId: wid || caller.id,
      creatorEmail: caller.email,
      participants: [{ workshopId: wid || caller.id, email: caller.email, qty: Math.max(1, Number(body?.initialQty || 1)) }],
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    pools.unshift(pool);
    await h.writeSecretSetting(h.env, 'growth_group_buying_v1', { pools: pools.slice(0, 200) });
    return h.jsonResponse({ ok: true, pool });
  }

  if (path.startsWith('/api/growth/group-buying/') && path.endsWith('/join') && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const poolId = decodeURIComponent(path.slice('/api/growth/group-buying/'.length, -'/join'.length)).trim();
    const body: any = await request.json().catch(() => ({}));
    const qty = Math.max(1, Number(body?.qty || 1));
    const wid = await h.resolveCallerWorkshopId(h.env, caller);
    const data = (await h.readSecretSetting(h.env, 'growth_group_buying_v1')) || { pools: [] };
    const pools: any[] = Array.isArray(data.pools) ? data.pools : [];
    const target = pools.find((p) => String(p.id) === poolId);
    if (!target) return h.jsonResponse({ error: 'المجموعة غير موجودة' }, 404);
    target.participants = Array.isArray(target.participants) ? target.participants : [];
    target.participants.push({ workshopId: wid || caller.id, email: caller.email, qty });
    target.currentQty = Number(target.currentQty || 0) + qty;
    await h.writeSecretSetting(h.env, 'growth_group_buying_v1', { pools });
    return h.jsonResponse({ ok: true, pool: target });
  }

  if (path === '/api/growth/ai-social-copy' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const name = String(body?.productName || 'قطعة يدوية فنية').trim();
    const price = Number(body?.price || 0);
    const brand = String(body?.brandName || 'ورشتنا بالشمساوية').trim();
    const copy = `✨ جديد من ${brand}!\n\n🎨 ${name} — شغل يدوي أصلي 100% معمول بحب وإتقان في كل تفصيلة.${
      price > 0 ? `\n💰 السعر: ${Math.round(price).toLocaleString('en-US')} ج.م` : ''
    }\n📦 متاح الشحن لجميع المحافظات.\n\n#شغل_يدوي #هاند_ميد #الشمساوية #صنع_في_مصر`;
    return h.jsonResponse({ ok: true, copy, caption: copy });
  }

  // ==========================================================================
  // 9. SUPPLIERS REGISTRATION, ERP & REVIEWS (/api/suppliers/*)
  // ==========================================================================
  if (path === '/api/suppliers/register' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const brandName = String(body?.brandName || body?.brand_name || '').trim();
    if (!brandName) return h.jsonResponse({ error: 'اسم متجر المورد مطلوب' }, 400);
    const existing = await resolveActiveSupplierEdge(h, caller);
    const nowIso = new Date().toISOString();
    const slugBase = String(body?.storeSlug || brandName)
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);
    const row = {
      id: existing?.id || crypto.randomUUID(),
      owner_uid: caller.id,
      email: caller.email,
      brand_name: brandName,
      owner_name: String(body?.ownerName || body?.owner_name || 'مورد معتمد').trim(),
      phone: String(body?.phone || body?.phoneNumber || '').trim(),
      governorate: String(body?.governorate || 'القاهرة').trim(),
      country: String(body?.country || 'مصر').trim(),
      store_slug: existing?.store_slug || `${slugBase || 'supplier'}-${Date.now().toString(36).slice(-4)}`,
      supply_sections: Array.isArray(body?.supplySections || body?.supply_sections)
        ? body.supplySections || body.supply_sections
        : [],
      status: existing?.status || 'active',
      updated_at: nowIso,
      created_at: existing?.created_at || nowIso,
    };
    const res = await h.supabaseRestFetch(h.env, 'platform_suppliers?on_conflict=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(row),
    });
    if (!res || !res.ok) return h.jsonResponse({ error: 'تعذر تسجيل حساب المورد' }, 502);
    return h.jsonResponse({ success: true, supplier: row });
  }

  if (path === '/api/suppliers/offer-alerts' && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const body: any = await request.json().catch(() => ({}));
    const val = (await h.readSecretSetting(h.env, 'supplier_offer_alerts_v1')) || { alerts: [] };
    const alerts: any[] = Array.isArray(val.alerts) ? val.alerts : [];
    const item = {
      id: `oa_${Date.now()}`,
      supplierId: String(body?.supplierId || caller.id),
      title: String(body?.title || 'عرض خامات جديد').slice(0, 160),
      details: String(body?.details || '').slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    alerts.unshift(item);
    await h.writeSecretSetting(h.env, 'supplier_offer_alerts_v1', { alerts: alerts.slice(0, 100) });
    return h.jsonResponse({ ok: true, alert: item });
  }

  const supReviewsMatch = path.match(/^\/api\/suppliers\/([^/]+)\/reviews$/);
  if (supReviewsMatch) {
    const supplierId = decodeURIComponent(supReviewsMatch[1]).trim();
    if (method === 'GET') {
      const reviews = await restJsonArray(
        h,
        `supplier_reviews?select=*&supplier_id=eq.${encodeURIComponent(supplierId)}&order=created_at.desc&limit=100`
      );
      return h.jsonResponse({ success: true, reviews });
    }
    if (method === 'POST') {
      const caller = await h.verifySupabaseUser(request, h.env);
      if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول لإضافة تقييم' }, 401);
      const body: any = await request.json().catch(() => ({}));
      const wid = await h.resolveCallerWorkshopId(h.env, caller);
      const row = {
        id: crypto.randomUUID(),
        supplier_id: supplierId,
        reviewer_workshop_id: wid || caller.id,
        reviewer_name: String(body?.reviewerName || body?.reviewer_name || 'فنان بالشمساوية').slice(0, 100),
        rating: Math.min(5, Math.max(1, Number(body?.rating || 5))),
        comment: String(body?.comment || '').slice(0, 600),
        created_at: new Date().toISOString(),
      };
      const res = await h.supabaseRestFetch(h.env, 'supplier_reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), review: row });
    }
  }

  // Supplier ERP collections scoped strictly to the authenticated supplier
  if (
    path === '/api/suppliers/orders' ||
    path.startsWith('/api/suppliers/orders/') ||
    path === '/api/suppliers/customers' ||
    path.startsWith('/api/suppliers/customers/') ||
    path === '/api/suppliers/treasuries' ||
    path === '/api/suppliers/transactions' ||
    path === '/api/suppliers/expenses' ||
    path.startsWith('/api/suppliers/expenses/')
  ) {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const supplier = await resolveActiveSupplierEdge(h, caller);
    if (!supplier) return h.jsonResponse({ error: 'حساب المورد غير موجود' }, 404);
    const sid = String(supplier.id);
    const nowIso = new Date().toISOString();

    if (path === '/api/suppliers/orders' && method === 'GET') {
      const rows = await restJsonArray(
        h,
        `supplier_b2b_orders?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=200`
      );
      return h.jsonResponse({ success: true, orders: rows });
    }
    if (path === '/api/suppliers/orders' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const row = {
        ...body,
        id: body?.id || crypto.randomUUID(),
        supplier_id: sid,
        created_at: nowIso,
        updated_at: nowIso,
      };
      const res = await h.supabaseRestFetch(h.env, 'supplier_b2b_orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), order: row });
    }
    if (path.startsWith('/api/suppliers/orders/') && method === 'PATCH') {
      const orderId = decodeURIComponent(path.slice('/api/suppliers/orders/'.length)).trim();
      const body: any = await request.json().catch(() => ({}));
      const res = await h.supabaseRestFetch(
        h.env,
        `supplier_b2b_orders?id=eq.${encodeURIComponent(orderId)}&supplier_id=eq.${encodeURIComponent(sid)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ ...body, updated_at: nowIso }),
        }
      );
      return h.jsonResponse({ success: Boolean(res && res.ok) });
    }

    if (path === '/api/suppliers/customers' && method === 'GET') {
      const rows = await restJsonArray(
        h,
        `supplier_customers?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=300`
      );
      return h.jsonResponse({ success: true, customers: rows });
    }
    if (path === '/api/suppliers/customers' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const row = { ...body, id: body?.id || crypto.randomUUID(), supplier_id: sid, created_at: nowIso, updated_at: nowIso };
      const res = await h.supabaseRestFetch(h.env, 'supplier_customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), customer: row });
    }
    if (path.startsWith('/api/suppliers/customers/') && method === 'PUT') {
      const cid = decodeURIComponent(path.slice('/api/suppliers/customers/'.length)).trim();
      const body: any = await request.json().catch(() => ({}));
      const res = await h.supabaseRestFetch(
        h.env,
        `supplier_customers?id=eq.${encodeURIComponent(cid)}&supplier_id=eq.${encodeURIComponent(sid)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ ...body, updated_at: nowIso }),
        }
      );
      return h.jsonResponse({ success: Boolean(res && res.ok) });
    }
    if (path.startsWith('/api/suppliers/customers/') && method === 'DELETE') {
      const cid = decodeURIComponent(path.slice('/api/suppliers/customers/'.length)).trim();
      const res = await h.supabaseRestFetch(
        h.env,
        `supplier_customers?id=eq.${encodeURIComponent(cid)}&supplier_id=eq.${encodeURIComponent(sid)}`,
        { method: 'DELETE' }
      );
      return h.jsonResponse({ success: Boolean(res && res.ok) });
    }

    if (path === '/api/suppliers/treasuries' && method === 'GET') {
      const [treasuries, transactions] = await Promise.all([
        restJsonArray(h, `supplier_treasuries?select=*&supplier_id=eq.${encodeURIComponent(sid)}&limit=100`),
        restJsonArray(h, `supplier_transactions?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=200`),
      ]);
      return h.jsonResponse({ success: true, treasuries, transactions });
    }
    if (path === '/api/suppliers/treasuries' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const row = { ...body, id: body?.id || crypto.randomUUID(), supplier_id: sid, created_at: nowIso, updated_at: nowIso };
      const res = await h.supabaseRestFetch(h.env, 'supplier_treasuries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), treasury: row });
    }
    if (path === '/api/suppliers/transactions' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const row = { ...body, id: body?.id || crypto.randomUUID(), supplier_id: sid, created_at: nowIso };
      const res = await h.supabaseRestFetch(h.env, 'supplier_transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), transaction: row });
    }
    if (path === '/api/suppliers/expenses' && method === 'GET') {
      const rows = await restJsonArray(
        h,
        `supplier_expenses?select=*&supplier_id=eq.${encodeURIComponent(sid)}&order=created_at.desc&limit=200`
      );
      return h.jsonResponse({ success: true, expenses: rows });
    }
    if (path === '/api/suppliers/expenses' && method === 'POST') {
      const body: any = await request.json().catch(() => ({}));
      const row = { ...body, id: body?.id || crypto.randomUUID(), supplier_id: sid, created_at: nowIso };
      const res = await h.supabaseRestFetch(h.env, 'supplier_expenses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify(row),
      });
      return h.jsonResponse({ success: Boolean(res && res.ok), expense: row });
    }
    if (path.startsWith('/api/suppliers/expenses/') && method === 'DELETE') {
      const eid = decodeURIComponent(path.slice('/api/suppliers/expenses/'.length)).trim();
      const res = await h.supabaseRestFetch(
        h.env,
        `supplier_expenses?id=eq.${encodeURIComponent(eid)}&supplier_id=eq.${encodeURIComponent(sid)}`,
        { method: 'DELETE' }
      );
      return h.jsonResponse({ success: Boolean(res && res.ok) });
    }
  }

  // ==========================================================================
  // 10. SAFE VIDEO META (STRICT ALLOWLIST — ZERO SSRF!)
  // ==========================================================================
  if (path === '/api/utils/video-meta' && method === 'GET') {
    const rawUrl = String(url.searchParams.get('url') || '').trim();
    const safeUrl = isAllowedVideoMetaUrl(rawUrl);
    if (!safeUrl) {
      return h.jsonResponse(
        {
          ok: false,
          error: 'الرابط غير مدعوم — يُسمح فقط بروابط YouTube و Vimeo و TikTok و Facebook و Instagram و Cloudflare Stream.',
        },
        400
      );
    }

    const host = safeUrl.hostname.toLowerCase().replace(/^www\./, '');
    let oembedEndpoint = '';
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
      oembedEndpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(safeUrl.toString())}&format=json`;
    } else if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      oembedEndpoint = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(safeUrl.toString())}`;
    } else if (host === 'tiktok.com' || host === 'vm.tiktok.com') {
      oembedEndpoint = `https://www.tiktok.com/oembed?url=${encodeURIComponent(safeUrl.toString())}`;
    }

    if (oembedEndpoint) {
      try {
        const res = await fetch(oembedEndpoint, { redirect: 'error' });
        if (res.ok) {
          const data: any = await res.json().catch(() => null);
          if (data) {
            return h.jsonResponse({
              ok: true,
              title: String(data.title || '').slice(0, 200),
              thumbnailUrl: String(data.thumbnail_url || ''),
              authorName: String(data.author_name || '').slice(0, 120),
              provider: host,
            });
          }
        }
      } catch {}
    }

    return h.jsonResponse({ ok: true, title: '', thumbnailUrl: '', provider: host });
  }

  // ==========================================================================
  // 11. ADMIN DIRECTORIES, TRAINERS, SUPPLIER MODERATION, FX, AUDIT & DIAGNOSTICS
  // ==========================================================================
  if (path === '/api/admin/fx-rates/live' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const fallbackRates: Record<string, number> = {
      EGP: 1.0,
      USD: 50.5,
      EUR: 54.2,
      SAR: 13.45,
      AED: 13.75,
      KWD: 164.2,
      QAR: 13.85,
      GBP: 64.8,
      TRY: 1.45,
    };
    try {
      const fxRes = await fetch('https://open.er-api.com/v6/latest/EGP');
      if (fxRes.ok) {
        const json: any = await fxRes.json().catch(() => null);
        const raw = json?.rates;
        if (raw && typeof raw === 'object') {
          const rates: Record<string, number> = { EGP: 1.0 };
          for (const code of Object.keys(fallbackRates)) {
            if (code === 'EGP') continue;
            const r = Number(raw[code]);
            rates[code] = r > 0 ? Number((1 / r).toFixed(2)) : fallbackRates[code];
          }
          return h.jsonResponse({ ok: true, source: 'live', rates, updatedAt: new Date().toISOString() });
        }
      }
    } catch {}
    return h.jsonResponse({ ok: true, source: 'fallback', rates: fallbackRates, updatedAt: new Date().toISOString() });
  }

  if (path === '/api/admin/customers-directory' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const [customers, orders] = await Promise.all([
      restJsonArray(h, 'customers?select=*&order=created_at.desc&limit=500'),
      restJsonArray(h, 'marketplace_orders?select=customer_name,customer_phone,governorate,total_amount,created_at&order=created_at.desc&limit=500'),
    ]);
    return h.jsonResponse({ ok: true, customers, recentOrders: orders });
  }

  if (path === '/api/admin/trainers-overview' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const profiles = await restJsonArray(h, 'member_profiles?select=*&limit=400');
    return h.jsonResponse({ ok: true, trainers: profiles.filter((p: any) => p.is_trainer || p.trainer_status) });
  }

  if (path.startsWith('/api/admin/trainers/') && method === 'PUT') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const memberId = decodeURIComponent(path.slice('/api/admin/trainers/'.length)).trim();
    const body: any = await request.json().catch(() => ({}));
    const res = await h.supabaseRestFetch(h.env, `member_profiles?member_id=eq.${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ ...body, updated_at: new Date().toISOString() }),
    });
    return h.jsonResponse({ ok: Boolean(res && res.ok) });
  }

  const trainerPostMatch = path.match(/^\/api\/admin\/trainer-posts\/([^/]+)\/([^/]+)$/);
  if (trainerPostMatch && method === 'DELETE') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const memberId = decodeURIComponent(trainerPostMatch[1]).trim();
    const postId = decodeURIComponent(trainerPostMatch[2]).trim();
    const mp = await h.querySingleSupabaseRow(h.env, 'member_profiles', 'member_id', memberId, false);
    if (mp && Array.isArray(mp.trainer_posts)) {
      const next = mp.trainer_posts.filter((p: any) => String(p.id) !== postId);
      await h.supabaseRestFetch(h.env, `member_profiles?member_id=eq.${encodeURIComponent(memberId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ trainer_posts: next, updated_at: new Date().toISOString() }),
      });
    }
    return h.jsonResponse({ ok: true });
  }

  const adminSupMatch = path.match(/^\/api\/admin\/suppliers\/([^/]+)\/(catalog|visibility|moderation)$/);
  if (adminSupMatch) {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const supId = decodeURIComponent(adminSupMatch[1]).trim();
    const action = adminSupMatch[2];
    if (action === 'catalog' && method === 'GET') {
      const items = await restJsonArray(
        h,
        `supplier_catalog_items?select=*&supplier_id=eq.${encodeURIComponent(supId)}&order=updated_at.desc&limit=400`
      );
      return h.jsonResponse({ ok: true, items });
    }
    if ((action === 'visibility' || action === 'moderation') && method === 'PATCH') {
      const body: any = await request.json().catch(() => ({}));
      const patch: Record<string, any> = { updated_at: new Date().toISOString() };
      for (const k of ['hide_from_market', 'hide_storefront', 'status', 'is_frozen', 'suspension_reason', 'medal', 'rating_stars']) {
        if (body[k] !== undefined) patch[k] = body[k];
      }
      const res = await h.supabaseRestFetch(h.env, `platform_suppliers?id=eq.${encodeURIComponent(supId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(patch),
      });
      return h.jsonResponse({ ok: Boolean(res && res.ok) });
    }
  }

  if (path === '/api/admin/api-audit' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const failures = await restJsonArray(h, 'sync_failures?select=*&order=created_at.desc&limit=50');
    return h.jsonResponse({
      ok: true,
      edgeNative: true,
      checkedAt: new Date().toISOString(),
      recentFailures: failures,
    });
  }

  if (path === '/api/admin/db-diagnostics' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const tables = [
      'workshops',
      'products',
      'marketplace_products',
      'marketplace_orders',
      'platform_settings',
      'platform_suppliers',
      'family_posts',
      'sync_failures',
    ];
    const results: Record<string, { ok: boolean; count: number }> = {};
    await Promise.all(
      tables.map(async (t) => {
        const res = await h.supabaseRestFetch(h.env, `${t}?select=id&limit=1`, {
          method: 'GET',
          headers: { Prefer: 'count=exact' },
        }).catch(() => null);
        const range = res?.headers?.get('content-range') || '';
        const total = Number(range.split('/')[1] || 0);
        results[t] = { ok: Boolean(res && res.ok), count: Number.isFinite(total) ? total : 0 };
      })
    );
    return h.jsonResponse({ ok: true, tables: results, checkedAt: new Date().toISOString() });
  }

  if (path.startsWith('/api/announcements/') && path.endsWith('/receipt') && method === 'POST') {
    const annId = decodeURIComponent(path.slice('/api/announcements/'.length, -'/receipt'.length)).trim();
    const caller = await h.verifySupabaseUser(request, h.env).catch(() => null);
    const body: any = await request.json().catch(() => ({}));
    const wid = String(body?.workshopId || (caller ? await h.resolveCallerWorkshopId(h.env, caller) : '')).trim();
    if (annId && wid) {
      await h.supabaseRestFetch(h.env, 'workshop_messages_receipts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({
          announcement_id: annId,
          workshop_id: wid,
          read_at: new Date().toISOString(),
        }),
      }).catch(() => {});
    }
    return h.jsonResponse({ ok: true });
  }

  if (path.startsWith('/api/unified-materials/') && path.endsWith('/contribute') && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller) return h.jsonResponse({ error: 'يرجى تسجيل الدخول' }, 401);
    const code = decodeURIComponent(path.slice('/api/unified-materials/'.length, -'/contribute'.length)).trim();
    const body: any = await request.json().catch(() => ({}));
    const current = (await h.readSecretSetting(h.env, 'unified_materials_contributions_v1')) || { items: [] };
    const items: any[] = Array.isArray(current.items) ? current.items : [];
    items.unshift({
      id: `umc_${Date.now()}`,
      code,
      contributorEmail: caller.email,
      payload: body,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    await h.writeSecretSetting(h.env, 'unified_materials_contributions_v1', { items: items.slice(0, 200) });
    return h.jsonResponse({ ok: true });
  }

  if (path.startsWith('/api/unified-materials/notifications/') && path.endsWith('/resolve') && method === 'POST') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات السوبر أدمن مطلوبة' }, 403);
    }
    const id = decodeURIComponent(
      path.slice('/api/unified-materials/notifications/'.length, -'/resolve'.length)
    ).trim();
    const current = (await h.readSecretSetting(h.env, 'unified_materials_contributions_v1')) || { items: [] };
    const items = (Array.isArray(current.items) ? current.items : []).map((it: any) =>
      String(it.id) === id ? { ...it, status: 'resolved' } : it
    );
    await h.writeSecretSetting(h.env, 'unified_materials_contributions_v1', { items });
    return h.jsonResponse({ ok: true });
  }

  if (path === '/api/admin/system-report' && method === 'GET') {
    const caller = await h.verifySupabaseUser(request, h.env);
    if (!caller || !h.isSuperAdminEmail(caller.email)) {
      return h.jsonResponse({ error: 'صلاحيات غير كافية: هذا التقرير مخصص حصرياً للسوبر أدمن' }, 403);
    }
    const [wsRows, prodRows, ordRows, mktOrdRows] = await Promise.all([
      restJsonArray(h, 'workshops?select=id,brand_name,artist_name,email,phone_number,status,is_frozen,created_at&order=created_at.desc&limit=500'),
      restJsonArray(h, 'products?select=id,workshop_id&limit=3000'),
      restJsonArray(h, 'orders?select=id,workshop_id,total_amount&limit=3000'),
      restJsonArray(h, 'marketplace_orders?select=id,workshop_id,total_amount&limit=3000'),
    ]);
    const prodCountByWs = new Map<string, number>();
    for (const p of prodRows) {
      const wid = String(p.workshop_id || '');
      if (wid) prodCountByWs.set(wid, (prodCountByWs.get(wid) || 0) + 1);
    }
    const txByWs = new Map<string, number>();
    for (const o of [...ordRows, ...mktOrdRows]) {
      const wid = String(o.workshop_id || '');
      if (wid) txByWs.set(wid, (txByWs.get(wid) || 0) + (Number(o.total_amount) || 0));
    }
    const report = wsRows.map((ws) => {
      const wid = String(ws.id || '');
      const rawStatus = ws.status || (ws.is_frozen ? 'suspended' : 'active');
      const status = rawStatus === 'banned' ? 'محظورة' : rawStatus === 'suspended' ? 'موقوفة مؤقتاً' : 'نشطة';
      return {
        id: wid,
        brandName: ws.brand_name || 'ورشة الشمساوية',
        artistName: ws.artist_name || 'فنان',
        email: ws.email || '',
        phoneNumber: ws.phone_number || '',
        status,
        productsCount: prodCountByWs.get(wid) || 0,
        transactionsTotal: Math.round((txByWs.get(wid) || 0) * 100) / 100,
        createdAt: ws.created_at || null,
      };
    });
    return h.jsonResponse({ success: true, report, generatedAt: new Date().toISOString() });
  }

  // Supplier Multi-Branch ERP, Accounting Tree, Inventory & POS Cashier
  const erpRes = await handleSupplierErpEdgeRoutes(request, url, path, method, h);
  if (erpRes) return erpRes;

  return null;
}
