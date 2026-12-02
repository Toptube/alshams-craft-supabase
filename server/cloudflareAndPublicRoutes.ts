import type { Express, Request, Response, NextFunction } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

/**
 * Cloudflare & External Hosting Middleware + Public Role/Client Portal Endpoints
 * + Dynamic Server-Side OpenGraph Meta Injection
 */

export function getRealClientIp(req: Request): string {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '').toLowerCase();
}

function buildAllowedOriginChecker() {
  const explicitSet = new Set<string>();

  const addCandidate = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(',')) {
      const clean = part.trim();
      if (!clean) continue;
      if (clean.startsWith('http://') || clean.startsWith('https://')) {
        explicitSet.add(normalizeOrigin(clean));
      } else {
        const bare = clean.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
        if (bare) {
          explicitSet.add(`https://${bare.toLowerCase()}`);
          if (!bare.toLowerCase().startsWith('www.')) {
            explicitSet.add(`https://www.${bare.toLowerCase()}`);
          }
        }
      }
    }
  };

  // Official deployed Cloudflare Workers production origin
  addCandidate('https://alshamsawya.egcraft.workers.dev');
  addCandidate(process.env.ALLOWED_ORIGINS);
  addCandidate(process.env.PUBLIC_APP_URL);
  addCandidate(process.env.VITE_PUBLIC_APP_URL);
  addCandidate(process.env.CLOUDFLARE_DOMAIN);

  return (origin: string, hostHeader?: string): boolean => {
    if (!origin) return true;
    const norm = normalizeOrigin(origin);
    if (explicitSet.has(norm)) return true;

    try {
      const parsed = new URL(norm);
      const hostname = parsed.hostname.toLowerCase();

      // Same-origin match against Host / X-Forwarded-Host
      if (hostHeader) {
        const cleanHost = hostHeader.split(',')[0].trim().toLowerCase();
        if (parsed.host.toLowerCase() === cleanHost) return true;
      }

      // Local dev & AI Studio preview origins
      if (
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.endsWith('.run.app') ||
        hostname.endsWith('.aistudio.google.com') ||
        hostname.endsWith('.googleusercontent.com') ||
        hostname.endsWith('.pages.dev')
      ) {
        return true;
      }

      // Subdomain match for configured CLOUDFLARE_DOMAIN
      const cfDomain = (process.env.CLOUDFLARE_DOMAIN || '')
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '')
        .toLowerCase();
      if (cfDomain && (hostname === cfDomain || hostname.endsWith(`.${cfDomain}`))) {
        return true;
      }
    } catch {
      return false;
    }

    return false;
  };
}

export function configureCloudflareAndCors(app: Express): void {
  // Trust Cloudflare / reverse-proxy headers (X-Forwarded-Proto, X-Forwarded-Host, X-Forwarded-For)
  app.set('trust proxy', 1);

  const isOriginAllowed = buildAllowedOriginChecker();

  app.use((req: Request, res: Response, next: NextFunction) => {
    // Baseline security headers (keep iframe-compatible for AI Studio preview)
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    const forwardedHost =
      (typeof req.headers['x-forwarded-host'] === 'string' && req.headers['x-forwarded-host']) ||
      req.headers.host ||
      '';

    if (origin) {
      if (isOriginAllowed(origin, forwardedHost)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PUT, PATCH, DELETE, OPTIONS'
        );
        res.setHeader(
          'Access-Control-Allow-Headers',
          'Content-Type, Authorization, X-Requested-With, x-user-email, x-workshop-id'
        );
        res.setHeader('Access-Control-Max-Age', '86400');
      }
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  });
}

// Simple Cloudflare-IP aware rate limiter for public portal endpoints
const publicRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkPublicRateLimit(key: string, maxReq: number, windowMs: number): boolean {
  const now = Date.now();
  if (publicRateBuckets.size > 2000) {
    for (const [k, v] of publicRateBuckets.entries()) {
      if (now > v.resetAt) publicRateBuckets.delete(k);
    }
  }
  const existing = publicRateBuckets.get(key);
  if (!existing || now > existing.resetAt) {
    publicRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxReq) return false;
  existing.count += 1;
  return true;
}

function sanitizeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .slice(0, 120)
    .replace(/[^a-zA-Z0-9\u0621-\u064A_-]/g, '');
}

function normalizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function registerPublicPortalRoutes(
  app: Express,
  supabaseAdminClient: SupabaseClient
): void {
  // Hosting & Cloudflare diagnostics (non-sensitive)
  app.get('/api/system/hosting-status', (req: Request, res: Response) => {
    const cfRay = typeof req.headers['cf-ray'] === 'string' ? req.headers['cf-ray'] : '';
    const cfCountry =
      typeof req.headers['cf-ipcountry'] === 'string' ? req.headers['cf-ipcountry'] : undefined;
    res.json({
      ok: true,
      mode: process.env.NODE_ENV === 'production' ? 'production' : 'development',
      cloudflareProxy: Boolean(cfRay),
      cfCountry: cfCountry || null,
      dynamicOpenGraph: true,
      publicAppUrlConfigured: Boolean(
        process.env.PUBLIC_APP_URL || process.env.VITE_PUBLIC_APP_URL || process.env.CLOUDFLARE_DOMAIN
      ),
      timestamp: new Date().toISOString(),
    });
  });

  // Public non-sensitive branding for personal login links (/w/:slug/login, /supplier/:slug/login)
  app.get('/api/public/account-login-meta', async (req: Request, res: Response) => {
    const ip = getRealClientIp(req);
    if (!checkPublicRateLimit(`login_meta:${ip}`, 60, 5 * 60_000)) {
      return res.status(429).json({ error: 'طلبات كثيرة جداً، يرجى المحاولة بعد قليل' });
    }

    const role = req.query.role === 'supplier' ? 'supplier' : 'artisan';
    const slug = sanitizeSlug(req.query.slug);
    if (!slug) {
      return res.status(400).json({ error: 'معرف الحساب مطلوب' });
    }

    try {
      if (role === 'supplier') {
        let data: any = null;
        const bySlug = await supabaseAdminClient
          .from('platform_suppliers')
          .select('id, brand_name, store_slug, logo_url, status')
          .ilike('store_slug', slug)
          .limit(1)
          .maybeSingle();
        data = bySlug.data;
        if (!data) {
          const byId = await supabaseAdminClient
            .from('platform_suppliers')
            .select('id, brand_name, store_slug, logo_url, status')
            .eq('id', slug)
            .limit(1)
            .maybeSingle();
          data = byId.data;
        }

        if (!data || data.status === 'banned') {
          return res.status(404).json({ error: 'حساب المورد غير موجود' });
        }
        return res.json({
          account: {
            role: 'supplier',
            slug: data.store_slug || data.id,
            brandName: data.brand_name || 'مورد الشمساوية',
            logoUrl:
              data.logo_url && !String(data.logo_url).startsWith('data:')
                ? data.logo_url
                : '/alshams_falcon_emblem.png',
          },
        });
      }

      let data: any = null;
      const bySlug = await supabaseAdminClient
        .from('workshops')
        .select('id, brand_name, artist_name, store_slug, logo_url, status')
        .ilike('store_slug', slug)
        .limit(1)
        .maybeSingle();
      data = bySlug.data;
      if (!data) {
        const byId = await supabaseAdminClient
          .from('workshops')
          .select('id, brand_name, artist_name, store_slug, logo_url, status')
          .eq('id', slug)
          .limit(1)
          .maybeSingle();
        data = byId.data;
      }

      if (!data || data.status === 'banned') {
        return res.status(404).json({ error: 'الورشة غير موجودة' });
      }
      return res.json({
        account: {
          role: 'artisan',
          slug: data.store_slug || data.id,
          brandName: data.brand_name || data.artist_name || 'ورشة الشمساوية',
          logoUrl:
            data.logo_url && !String(data.logo_url).startsWith('data:')
              ? data.logo_url
              : '/alshams_falcon_emblem.png',
        },
      });
    } catch {
      return res.status(500).json({ error: 'تعذر تحميل بيانات بوابة الدخول' });
    }
  });

  // Public Client Portal Sub-URL (/c/:slug, /client/:slug) — ZERO private PII leaked
  app.get('/api/public/client/:slug', async (req: Request, res: Response) => {
    const ip = getRealClientIp(req);
    if (!checkPublicRateLimit(`client_portal:${ip}`, 60, 5 * 60_000)) {
      return res.status(429).json({ error: 'طلبات كثيرة جداً، يرجى المحاولة لاحقاً' });
    }

    const slug = sanitizeSlug(req.params.slug);
    if (!slug) {
      return res.status(400).json({ error: 'معرف العميل غير صالح' });
    }

    try {
      let customerRow: any = null;

      // Primary lookup by portal_slug (if column exists)
      const bySlug = await supabaseAdminClient
        .from('customers')
        .select('id, name, workshop_id, portal_slug')
        .ilike('portal_slug', slug)
        .limit(1)
        .maybeSingle();

      if (!bySlug.error && bySlug.data) {
        customerRow = bySlug.data;
      } else {
        // Fallback: lookup by exact ID or trailing 6-char ID suffix encoded in generated slug
        const suffixMatch = slug.match(/-([a-z0-9]{6,})$/i);
        const idCandidate = suffixMatch ? suffixMatch[1] : slug;
        const { data: candidates } = await supabaseAdminClient
          .from('customers')
          .select('id, name, workshop_id')
          .limit(300);

        if (Array.isArray(candidates)) {
          const lowerSlug = slug.toLowerCase();
          customerRow =
            candidates.find((c: any) => String(c.id).toLowerCase() === lowerSlug) ||
            candidates.find(
              (c: any) =>
                idCandidate.length >= 6 &&
                String(c.id).toLowerCase().startsWith(idCandidate.toLowerCase())
            ) ||
            candidates.find(
              (c: any) =>
                String(c.name || '')
                  .trim()
                  .toLowerCase()
                  .replace(/\s+/g, '-') === lowerSlug
            ) ||
            null;
        }
      }

      if (!customerRow) {
        return res.status(404).json({ error: 'رابط العميل غير مسجل' });
      }

      let workshopInfo: any = null;
      if (customerRow.workshop_id) {
        const { data: ws } = await supabaseAdminClient
          .from('workshops')
          .select('id, brand_name, artist_name, store_slug, logo_url')
          .eq('id', customerRow.workshop_id)
          .limit(1)
          .maybeSingle();
        if (ws) {
          workshopInfo = {
            id: ws.id,
            brandName: ws.brand_name || ws.artist_name || 'ورشة الشمساوية',
            storeSlug: ws.store_slug || ws.id,
            logoUrl:
              ws.logo_url && !String(ws.logo_url).startsWith('data:')
                ? ws.logo_url
                : '/alshams_falcon_emblem.png',
          };
        }
      }

      // Only return safe public greeting name (never phone, address, or financial balances!)
      const rawName = String(customerRow.name || '').trim();
      const firstName = rawName.split(/\s+/)[0] || 'عميل الشمساوية';

      return res.json({
        client: {
          slug: customerRow.portal_slug || slug,
          displayName: firstName,
          workshop: workshopInfo,
        },
      });
    } catch {
      return res.status(500).json({ error: 'تعذر تحميل بوابة العميل حالياً' });
    }
  });

  // Safe Client Order Tracking (requires phone or order tracking code; returns non-PII status summary)
  app.post('/api/public/client/track', async (req: Request, res: Response) => {
    const ip = getRealClientIp(req);
    if (!checkPublicRateLimit(`client_track:${ip}`, 25, 5 * 60_000)) {
      return res.status(429).json({ error: 'تم تجاوز الحد المسموح للبحث، حاول بعد 5 دقائق' });
    }

    const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (rawQuery.length < 4 || rawQuery.length > 60) {
      return res.status(400).json({ error: 'يرجى إدخال رقم موبايل صحيح أو كود تتبع للطلب' });
    }

    try {
      const digits = normalizePhoneDigits(rawQuery);
      const { data: rows, error } = await supabaseAdminClient
        .from('marketplace_orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);

      if (error || !Array.isArray(rows)) {
        return res.json({ orders: [] });
      }

      const qLower = rawQuery.toLowerCase();
      const matched = rows.filter((o: any) => {
        const orderId = String(o.id || '').toLowerCase();
        const tracking = String(o.tracking_code || '').toLowerCase();
        if (orderId === qLower || (tracking && tracking === qLower)) return true;
        if (qLower.length >= 6 && (orderId.startsWith(qLower) || tracking.includes(qLower))) {
          return true;
        }
        if (digits.length >= 8) {
          const orderDigits = normalizePhoneDigits(String(o.customer_phone || ''));
          if (
            orderDigits &&
            (orderDigits === digits || orderDigits.slice(-9) === digits.slice(-9))
          ) {
            return true;
          }
        }
        return false;
      });

      const safeOrders = matched.slice(0, 15).map((o: any) => {
        const itemsArr = Array.isArray(o.items) ? o.items : [];
        const preview = itemsArr
          .slice(0, 3)
          .map((it: any) => it?.product_name || it?.productName || it?.name || 'منتج يدوي')
          .filter(Boolean);
        return {
          id: String(o.id),
          trackingCode: String(o.tracking_code || `ORD-${String(o.id).slice(0, 8).toUpperCase()}`),
          status: String(o.status || 'pending'),
          totalAmount: Number(o.total_amount ?? o.total ?? 0),
          currencySymbol: String(o.currency_symbol || 'ج.م'),
          createdAt: o.created_at || new Date().toISOString(),
          workshopName: o.workshop_name || o.brand_name || 'منظومة الشمساوية',
          itemsCount: itemsArr.length || 1,
          itemsPreview: preview,
        };
      });

      return res.json({ orders: safeOrders });
    } catch {
      return res.status(500).json({ error: 'تعذر البحث عن الطلبات حالياً' });
    }
  });

  // ---------------------------------------------------------------------------
  // Unified Platform Analytics Endpoints (/api/analytics/event & /api/analytics/summary)
  // ---------------------------------------------------------------------------
  const ANALYTICS_LOCAL_FILE = path.resolve(process.cwd(), 'data/analytics_events.json');
  const ALLOWED_ANALYTICS_TARGETS = new Set([
    'store',
    'supplier_store',
    'profile',
    'funnel',
    'product',
  ]);
  const ALLOWED_ANALYTICS_EVENTS = new Set([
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

  const readLocalAnalyticsEvents = (): any[] => {
    try {
      if (fs.existsSync(ANALYTICS_LOCAL_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(ANALYTICS_LOCAL_FILE, 'utf-8'));
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  };

  const writeLocalAnalyticsEvents = (events: any[]): void => {
    try {
      const dir = path.dirname(ANALYTICS_LOCAL_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(ANALYTICS_LOCAL_FILE, JSON.stringify(events.slice(-1800)), 'utf-8');
    } catch {}
  };

  app.post('/api/analytics/event', async (req: Request, res: Response) => {
    const ip = getRealClientIp(req);
    if (!checkPublicRateLimit(`analytics-ev:${ip}`, 180, 60_000)) {
      return res.status(429).json({ ok: false, error: 'Too many analytics events' });
    }
    const body = req.body || {};
    const targetType = String(body.targetType || '').trim();
    const targetKey = String(body.targetKey || '').trim().toLowerCase().slice(0, 120);
    const eventType = String(body.eventType || '').trim();
    if (
      !ALLOWED_ANALYTICS_TARGETS.has(targetType) ||
      !ALLOWED_ANALYTICS_EVENTS.has(eventType) ||
      !targetKey
    ) {
      return res.status(400).json({ ok: false, error: 'Invalid analytics event payload' });
    }

    const sanitizedEvent = {
      id: String(body.id || `ev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`).slice(0, 80),
      ts: typeof body.ts === 'number' && Number.isFinite(body.ts) ? body.ts : Date.now(),
      targetType,
      targetKey,
      targetLabel: body.targetLabel ? String(body.targetLabel).trim().slice(0, 80) : undefined,
      eventType,
      itemId: body.itemId ? String(body.itemId).trim().slice(0, 80) : undefined,
      itemTitle: body.itemTitle ? String(body.itemTitle).trim().slice(0, 100) : undefined,
      visitorName: body.visitorName ? String(body.visitorName).trim().slice(0, 60) : 'زائر مباشر',
      visitorRole: body.visitorRole ? String(body.visitorRole).trim().slice(0, 30) : 'زائر',
      source: body.source ? String(body.source).trim().slice(0, 40) : 'مباشر',
      device: body.device === 'mobile' ? 'mobile' : 'desktop',
      refCode: body.refCode ? String(body.refCode).trim().slice(0, 40) : undefined,
    };

    // 1) Local persistent buffer
    const localList = readLocalAnalyticsEvents();
    if (!localList.some((e: any) => e?.id === sanitizedEvent.id)) {
      localList.push(sanitizedEvent);
      writeLocalAnalyticsEvents(localList);
    }

    // 2) Supabase cloud ledger (platform_settings row key='platform_analytics_ledger_v1')
    try {
      const { data: existingRow } = await supabaseAdminClient
        .from('platform_settings')
        .select('value')
        .eq('key', 'platform_analytics_ledger_v1')
        .maybeSingle();

      const cloudList: any[] = Array.isArray((existingRow as any)?.value?.events)
        ? [...(existingRow as any).value.events]
        : [];
      if (!cloudList.some((e: any) => e?.id === sanitizedEvent.id)) {
        cloudList.push(sanitizedEvent);
      }
      const trimmed = cloudList.length > 1800 ? cloudList.slice(cloudList.length - 1800) : cloudList;
      await supabaseAdminClient.from('platform_settings').upsert(
        {
          key: 'platform_analytics_ledger_v1',
          value: { events: trimmed, updatedAt: new Date().toISOString() },
        },
        { onConflict: 'key' }
      );
    } catch {
      // Non-fatal in local/offline mode
    }

    return res.json({ ok: true });
  });

  app.get('/api/analytics/summary', async (req: Request, res: Response) => {
    const scope = String(req.query.scope || 'admin').trim();
    const targetKey = String(req.query.targetKey || '').trim().toLowerCase();
    const days = Math.min(Math.max(Number(req.query.days || 30), 1), 365);
    const cutoffTs = Date.now() - days * 24 * 60 * 60 * 1000;

    const mergedMap = new Map<string, any>();
    for (const ev of readLocalAnalyticsEvents()) {
      if (ev && ev.id) mergedMap.set(ev.id, ev);
    }
    try {
      const { data: existingRow } = await supabaseAdminClient
        .from('platform_settings')
        .select('value')
        .eq('key', 'platform_analytics_ledger_v1')
        .maybeSingle();
      const cloudList = (existingRow as any)?.value?.events;
      if (Array.isArray(cloudList)) {
        for (const ev of cloudList) {
          if (ev && ev.id) mergedMap.set(ev.id, ev);
        }
      }
    } catch {}

    const filtered = Array.from(mergedMap.values()).filter((ev: any) => {
      if (!ev || typeof ev.ts !== 'number' || ev.ts < cutoffTs) return false;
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

    return res.json({ ok: true, events: filtered });
  });
}

// -----------------------------------------------------------------------------
// Dynamic Server-Side OpenGraph / SEO Meta Injection (Cloudflare & Social Cards)
// -----------------------------------------------------------------------------
interface OgMetaPayload {
  title: string;
  description: string;
  image?: string;
}

const ogCache = new Map<string, { meta: OgMetaPayload; expiresAt: number }>();

function escapeHtmlAttr(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCachedOg(key: string): OgMetaPayload | null {
  const entry = ogCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ogCache.delete(key);
    return null;
  }
  return entry.meta;
}

function setCachedOg(key: string, meta: OgMetaPayload): void {
  if (ogCache.size >= 200) {
    const firstKey = ogCache.keys().next().value;
    if (firstKey) ogCache.delete(firstKey);
  }
  ogCache.set(key, { meta, expiresAt: Date.now() + 60_000 });
}

function applyOgToHtml(html: string, meta: OgMetaPayload, canonicalUrl: string): string {
  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const safeUrl = escapeHtmlAttr(canonicalUrl);
  const safeImg =
    meta.image && (meta.image.startsWith('https://') || meta.image.startsWith('http://') || meta.image.startsWith('/'))
      ? escapeHtmlAttr(meta.image)
      : '/pwa-512x512.png';

  let out = html
    .replace(/<title>[^<]*<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );

  if (!/<meta\s+property="og:url"/i.test(out)) {
    out = out.replace('</head>', `    <meta property="og:url" content="${safeUrl}" />\n  </head>`);
  }
  return out;
}

export async function injectDynamicOpenGraphHtml(
  rawHtml: string,
  req: Request,
  supabaseAdminClient: SupabaseClient
): Promise<string> {
  const pathname = (req.path || '/').replace(/\/+$/, '') || '/';
  const proto =
    (typeof req.headers['x-forwarded-proto'] === 'string' &&
      req.headers['x-forwarded-proto'].split(',')[0].trim()) ||
    req.protocol ||
    'https';
  const host =
    (typeof req.headers['x-forwarded-host'] === 'string' &&
      req.headers['x-forwarded-host'].split(',')[0].trim()) ||
    req.headers.host ||
    'localhost:3000';
  const canonicalUrl = `${proto}://${host}${pathname}`;

  try {
    // 1. Static semantic routes
    if (/^\/(?:market|marketplace)$/i.test(pathname)) {
      return applyOgToHtml(
        rawHtml,
        {
          title: 'سوق الشمساوية المركزي | مشغولات يدوية وحرفية أصيلة',
          description:
            'تسوق مباشرة من مئات ورش وفنانين منظومة الشمساوية — مكرمية، كروشيه، جلد طبيعي، خرز، ديكورات وهدايا يدوية فاخرة.',
        },
        canonicalUrl
      );
    }
    if (/^\/suppliers-market$/i.test(pathname)) {
      return applyOgToHtml(
        rawHtml,
        {
          title: 'سوق موردين الشمساوية للخامات (B2B)',
          description:
            'مصانع وموردو خامات الهاند ميد والخيوط والجلود والإكسسوارات بأسعار الجملة والقطاعي لورش الشمساوية.',
        },
        canonicalUrl
      );
    }
    if (/^\/login\/client$/i.test(pathname) || /^\/(?:c|client)\/[^/?#]+/i.test(pathname)) {
      return applyOgToHtml(
        rawHtml,
        {
          title: 'بوابة عملاء الشمساوية | تتبع طلباتك بسهولة',
          description: 'تابع حالة طلباتك وتواصل مع ورشتك المفضلة مباشرة عبر منظومة الشمساوية.',
        },
        canonicalUrl
      );
    }
    if (/^\/(?:login|signup|register)/i.test(pathname)) {
      return applyOgToHtml(
        rawHtml,
        {
          title: pathname.startsWith('/login')
            ? 'تسجيل الدخول | منظومة الشمساوية'
            : 'فتح حساب جديد | منظومة الشمساوية',
          description:
            'بوابة الدخول والتسجيل السحابية لفناني الحرف اليدوية والموردين في منظومة الشمساوية.',
        },
        canonicalUrl
      );
    }

    // 2. Dynamic Artisan Storefront (/store/:slug, /w/:slug, /artist/:slug, /s/:slug)
    const storeMatch = pathname.match(/^\/(?:store|w|artist|s)\/([^/?#]+)(?:\/login)?$/i);
    if (storeMatch) {
      let rawSlug = storeMatch[1];
      try {
        rawSlug = decodeURIComponent(rawSlug);
      } catch {}
      const slug = sanitizeSlug(rawSlug);
      if (slug) {
        const isLogin = /\/login$/i.test(pathname);
        const cacheKey = `store:${isLogin ? 'login:' : ''}${slug.toLowerCase()}`;
        const cached = getCachedOg(cacheKey);
        if (cached) return applyOgToHtml(rawHtml, cached, canonicalUrl);

        let ws: any = null;
        const bySlug = await supabaseAdminClient
          .from('workshops')
          .select('id, brand_name, artist_name, store_slug, logo_url')
          .ilike('store_slug', slug)
          .limit(1)
          .maybeSingle();
        ws = bySlug.data;
        if (!ws) {
          const byId = await supabaseAdminClient
            .from('workshops')
            .select('id, brand_name, artist_name, store_slug, logo_url')
            .eq('id', slug)
            .limit(1)
            .maybeSingle();
          ws = byId.data;
        }

        if (ws) {
          const brand = ws.brand_name || ws.artist_name || 'ورشة الشمساوية';
          const img =
            ws.logo_url && !String(ws.logo_url).startsWith('data:')
              ? ws.logo_url
              : `/api/public/media/workshop/${encodeURIComponent(ws.id)}/logo`;
          const meta: OgMetaPayload = {
            title: isLogin ? `دخول ورشة ${brand} | منظومة الشمساوية` : `متجر ${brand} | منظومة الشمساوية`,
            description: isLogin
              ? `بوابة الدخول المباشرة لحساب ورشة ${brand} على منظومة الشمساوية السحابية.`
              : `تصفح أحدث المنتجات والمشغولات اليدوية من ${brand} واطلب مباشرة عبر منظومة الشمساوية.`,
            image: img,
          };
          setCachedOg(cacheKey, meta);
          return applyOgToHtml(rawHtml, meta, canonicalUrl);
        }
      }
    }

    // 3. Dynamic Supplier Storefront (/supplier/:slug, /sup/:slug)
    const supMatch = pathname.match(/^\/(?:supplier|sup)\/([^/?#]+)(?:\/login)?$/i);
    if (supMatch) {
      let rawSlug = supMatch[1];
      try {
        rawSlug = decodeURIComponent(rawSlug);
      } catch {}
      const slug = sanitizeSlug(rawSlug);
      if (slug) {
        const isLogin = /\/login$/i.test(pathname);
        const cacheKey = `sup:${isLogin ? 'login:' : ''}${slug.toLowerCase()}`;
        const cached = getCachedOg(cacheKey);
        if (cached) return applyOgToHtml(rawHtml, cached, canonicalUrl);

        let sup: any = null;
        const bySlug = await supabaseAdminClient
          .from('platform_suppliers')
          .select('id, brand_name, store_slug, logo_url')
          .ilike('store_slug', slug)
          .limit(1)
          .maybeSingle();
        sup = bySlug.data;
        if (!sup) {
          const byId = await supabaseAdminClient
            .from('platform_suppliers')
            .select('id, brand_name, store_slug, logo_url')
            .eq('id', slug)
            .limit(1)
            .maybeSingle();
          sup = byId.data;
        }

        if (sup) {
          const brand = sup.brand_name || 'مورد الشمساوية';
          const meta: OgMetaPayload = {
            title: isLogin ? `دخول مورد ${brand} | منظومة الشمساوية` : `متجر المورد ${brand} | سوق موردين الشمساوية`,
            description: isLogin
              ? `بوابة الدخول المباشرة لحساب المورد ${brand} على منظومة الشمساوية.`
              : `تصفح خامات وأسعار الجملة والقطاعي من ${brand} عبر سوق موردين الشمساوية.`,
            image:
              sup.logo_url && !String(sup.logo_url).startsWith('data:')
                ? sup.logo_url
                : '/pwa-512x512.png',
          };
          setCachedOg(cacheKey, meta);
          return applyOgToHtml(rawHtml, meta, canonicalUrl);
        }
      }
    }

    // 4. Dynamic Product Landing (/product/:id, /p/:id)
    const prodMatch = pathname.match(/^\/(?:product|p)\/([^/?#]+)$/i);
    if (prodMatch) {
      let pid = prodMatch[1];
      try {
        pid = decodeURIComponent(pid);
      } catch {}
      const cacheKey = `prod:${pid}`;
      const cached = getCachedOg(cacheKey);
      if (cached) return applyOgToHtml(rawHtml, cached, canonicalUrl);

      const { data: prod } = await supabaseAdminClient
        .from('marketplace_products')
        .select('id, product_name, description, retail_price, currency_symbol, image_url')
        .eq('id', pid)
        .limit(1)
        .maybeSingle();

      if (prod) {
        const priceText = prod.retail_price
          ? ` — السعر: ${Number(prod.retail_price).toLocaleString('ar-EG')} ${prod.currency_symbol || 'ج.م'}`
          : '';
        const meta: OgMetaPayload = {
          title: `${prod.product_name || 'منتج يدوي'} | سوق الشمساوية`,
          description: `${String(prod.description || 'قطعة يدوية مميزة من منظومة الشمساوية').slice(0, 140)}${priceText}`,
          image:
            prod.image_url && !String(prod.image_url).startsWith('data:')
              ? prod.image_url
              : `/api/public/media/product/${encodeURIComponent(prod.id)}`,
        };
        setCachedOg(cacheKey, meta);
        return applyOgToHtml(rawHtml, meta, canonicalUrl);
      }
    }
  } catch {
    // Graceful fallback to original HTML on transient errors
  }

  return rawHtml;
}
