/**
 * Runtime Origin & Cloudflare / External Hosting Configuration + Anti-Hang API Timeout Guard
 *
 * - Default (AI Studio & Same-Origin Cloudflare Workers):
 *   VITE_API_BASE_URL is empty -> all /api/* calls go to same origin with a safe timeout guard.
 *
 * - External Split Hosting (e.g., Cloudflare Pages frontend + Cloud Run/VPS Node API):
 *   Set VITE_API_BASE_URL=https://api.yourdomain.com
 *   Set VITE_PUBLIC_APP_URL=https://yourdomain.com
 */

function stripTrailingSlash(value: string): string {
  return value.trim().replace(/\/+$/, '');
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getApiBaseUrl(): string {
  const raw =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_API_BASE_URL) || '';
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const cleaned = stripTrailingSlash(raw);
  return isSafeHttpUrl(cleaned) ? cleaned : '';
}

export function getPublicAppOrigin(): string {
  const configured =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_PUBLIC_APP_URL) || '';
  if (typeof configured === 'string' && configured.trim()) {
    const cleaned = stripTrailingSlash(configured);
    if (isSafeHttpUrl(cleaned)) return cleaned;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return stripTrailingSlash(window.location.origin);
  }
  return '';
}

export function resolveApiUrl(input: string): string {
  if (!input || typeof input !== 'string') return input;
  const base = getApiBaseUrl();
  if (!base) return input;
  if (input.startsWith('/api/') || input === '/api') {
    return `${base}${input}`;
  }
  return input;
}

export function resolveWsUrl(wsPath: string): string {
  const normalizedPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  const apiBase = getApiBaseUrl();
  if (apiBase) {
    try {
      const parsed = new URL(apiBase);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}${normalizedPath}`;
    } catch {}
  }
  if (typeof window !== 'undefined' && window.location) {
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${window.location.host}${normalizedPath}`;
  }
  return normalizedPath;
}

function resolveApiTimeoutMs(pathname: string): number {
  if (
    pathname.startsWith('/api/ai/') ||
    pathname.startsWith('/api/tts/') ||
    pathname.startsWith('/api/admin/migrate-media')
  ) {
    return 65_000;
  }
  return 18_000;
}

let interceptorInstalled = false;

/**
 * Installs a lightweight global fetch interceptor:
 * 1) Rewrites relative `/api/*` requests to VITE_API_BASE_URL if configured.
 * 2) Applies a safe AbortController timeout to every `/api/*` request that lacks its own signal,
 *    so slow or stalled mobile connections never leave any page spinning indefinitely.
 */
export function installRuntimeApiInterceptor(): void {
  if (interceptorInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }

  interceptorInstalled = true;
  const apiBase = getApiBaseUrl();
  const nativeFetch = window.fetch.bind(window);

  const wrappedFetch: typeof window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    let targetInput: RequestInfo | URL = input;
    let matchedApiPath = '';

    try {
      if (typeof input === 'string' && (input.startsWith('/api/') || input === '/api')) {
        matchedApiPath = input.split('?')[0];
        if (apiBase) targetInput = `${apiBase}${input}`;
      } else if (
        input instanceof URL &&
        input.origin === window.location.origin &&
        input.pathname.startsWith('/api/')
      ) {
        matchedApiPath = input.pathname;
        if (apiBase) targetInput = `${apiBase}${input.pathname}${input.search}`;
      } else if (typeof Request !== 'undefined' && input instanceof Request) {
        const reqUrl = new URL(input.url);
        if (reqUrl.origin === window.location.origin && reqUrl.pathname.startsWith('/api/')) {
          matchedApiPath = reqUrl.pathname;
          if (apiBase) {
            targetInput = new Request(`${apiBase}${reqUrl.pathname}${reqUrl.search}`, input);
          }
        }
      }
    } catch {
      // Fallback safely to original input
    }

    // Apply anti-hang timeout guard on `/api/*` calls that do not already supply an AbortSignal
    if (
      matchedApiPath &&
      !init?.signal &&
      !(typeof Request !== 'undefined' && targetInput instanceof Request && targetInput.signal)
    ) {
      const controller = new AbortController();
      const timeoutMs = resolveApiTimeoutMs(matchedApiPath);
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      return nativeFetch(targetInput, {
        ...init,
        signal: controller.signal,
      }).finally(() => {
        window.clearTimeout(timer);
      });
    }

    return nativeFetch(targetInput, init);
  };

  try {
    const desc = Object.getOwnPropertyDescriptor(window, 'fetch');
    if (desc && !desc.writable && !desc.set) {
      if (desc.configurable) {
        Object.defineProperty(window, 'fetch', {
          value: wrappedFetch,
          writable: true,
          configurable: true,
        });
      }
      return;
    }
    window.fetch = wrappedFetch;
  } catch {
    try {
      Object.defineProperty(window, 'fetch', {
        value: wrappedFetch,
        writable: true,
        configurable: true,
      });
    } catch {
      // Sandboxed host defines a non-configurable getter-only window.fetch; skip gracefully.
    }
  }
}
