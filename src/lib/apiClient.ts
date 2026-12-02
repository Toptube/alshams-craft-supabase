import { supabase } from './supabase';
import { resolveApiUrl } from './runtimeConfig';

/**
 * دالة استدعاء مشتركة للمسارات الخلفية /api/*
 * تُضيف ترويسة Authorization: Bearer <session.access_token> تلقائياً
 * وتدعم التشغيل المحلي أو الاستضافة الخارجية عبر VITE_API_BASE_URL
 * عند الرد 401، تجدد الجلسة بـ supabase.auth.refreshSession() وتعيد المحاولة لمرة واحدة فقط
 * إذا لم يكن هناك مستخدم مسجل ترفض الطلب برسالة "سجّل دخولك الأول"
 */
let cachedToken: { token: string; ts: number } | null = null;
let inFlightToken: Promise<string | null> | null = null;

async function getAccessTokenFast(force = false): Promise<string | null> {
  const now = Date.now();
  if (!force && cachedToken && now - cachedToken.ts < 3000) {
    return cachedToken.token;
  }
  if (!force && inFlightToken) return inFlightToken;

  const job = (async () => {
    try {
      const res = await Promise.race([
        supabase.auth.getSession(),
        new Promise<{ data: { session: null } }>((resolve) =>
          setTimeout(() => resolve({ data: { session: null } }), 4000)
        ),
      ]);
      const tok = res?.data?.session?.access_token || null;
      if (tok) cachedToken = { token: tok, ts: Date.now() };
      return tok;
    } catch {
      return null;
    }
  })().finally(() => {
    inFlightToken = null;
  });

  if (!force) inFlightToken = job;
  return job;
}

async function fetchWithDefaultTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs = 12000
): Promise<Response> {
  if (init.signal) return fetch(input, init);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function authedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  let token = await getAccessTokenFast(false);

  if (!token) {
    throw new Error('سجّل دخولك الأول');
  }

  const resolvedInput: RequestInfo | URL =
    typeof input === 'string' ? resolveApiUrl(input) : input;

  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);

  let response = await fetchWithDefaultTimeout(resolvedInput, {
    ...init,
    headers,
  });

  // إذا كانت الاستجابة 401، نجدد الجلسة ونعيد المحاولة لمرة واحدة فقط
  if (response.status === 401) {
    try {
      cachedToken = null;
      const { data: refreshData, error: refreshError } = await Promise.race([
        supabase.auth.refreshSession(),
        new Promise<{ data: { session: null }; error: { message: string } }>((resolve) =>
          setTimeout(() => resolve({ data: { session: null }, error: { message: 'timeout' } }), 5000)
        ),
      ]);
      if (!refreshError && refreshData?.session?.access_token) {
        token = refreshData.session.access_token;
        cachedToken = { token, ts: Date.now() };
        const retryHeaders = new Headers(init.headers || {});
        retryHeaders.set('Authorization', `Bearer ${token}`);
        response = await fetchWithDefaultTimeout(resolvedInput, {
          ...init,
          headers: retryHeaders,
        });
      }
    } catch (refreshErr) {
      console.error('[authedFetch] Error attempting session refresh on 401:', refreshErr);
    }
  }

  return response;
}
