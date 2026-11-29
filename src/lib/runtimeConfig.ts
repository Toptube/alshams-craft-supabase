/**
 * Runtime Origin & Cloudflare / External Hosting Configuration
 *
 * - Default (AI Studio & Same-Origin Reverse Proxy):
 *   VITE_API_BASE_URL is empty -> all /api/* calls go to same origin.
 *   VITE_PUBLIC_APP_URL is empty -> shareable links use window.location.origin.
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

let interceptorInstalled = false;

/**
 * Installs a lightweight fetch interceptor ONLY when VITE_API_BASE_URL is configured.
 * Routes every relative `/api/*` request seamlessly to the configured external backend
 * while remaining a zero-overhead no-op in AI Studio and same-origin deployments.
 */
export function installRuntimeApiInterceptor(): void {
  if (interceptorInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  const apiBase = getApiBaseUrl();
  if (!apiBase) return;

  interceptorInstalled = true;
  const nativeFetch = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      if (typeof input === 'string' && (input.startsWith('/api/') || input === '/api')) {
        return nativeFetch(`${apiBase}${input}`, init);
      }
      if (input instanceof URL && input.origin === window.location.origin && input.pathname.startsWith('/api/')) {
        return nativeFetch(`${apiBase}${input.pathname}${input.search}`, init);
      }
      if (typeof Request !== 'undefined' && input instanceof Request) {
        const reqUrl = new URL(input.url);
        if (reqUrl.origin === window.location.origin && reqUrl.pathname.startsWith('/api/')) {
          const rewritten = new Request(`${apiBase}${reqUrl.pathname}${reqUrl.search}`, input);
          return nativeFetch(rewritten, init);
        }
      }
    } catch {
      // Fallback safely to nativeFetch
    }
    return nativeFetch(input, init);
  };
}
