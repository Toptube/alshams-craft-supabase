/**
 * Cloudflare Worker Edge Entrypoint for Al-Shamsawiyah (alshamsawya)
 *
 * - Serves all static assets & clean SPA routes (/, /login, /signup, /market, /store/:slug, /w/:slug, /supplier/:slug, /c/:slug, /product/:id)
 *   directly from Cloudflare Workers Static Assets (`env.ASSETS`).
 * - Proxies dynamic `/api/*` and `/ws/*` requests seamlessly to the configured Node/Express backend (`env.BACKEND_API_ORIGIN`),
 *   keeping the browser 100% same-origin on your Cloudflare domain.
 */

interface AssetsFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

interface CloudflareEnv {
  ASSETS: AssetsFetcher;
  BACKEND_API_ORIGIN?: string;
}

function resolveSafeBackendOrigin(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    // Block loopback / link-local metadata addresses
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

function applySecurityHeaders(response: Response): Response {
  // WebSocket 101 responses must be returned unmodified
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

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const isApiOrWs =
      url.pathname === '/api' ||
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/ws/');

    if (isApiOrWs) {
      const backendOrigin = resolveSafeBackendOrigin(env.BACKEND_API_ORIGIN);
      if (!backendOrigin) {
        return new Response(
          JSON.stringify({
            ok: false,
            error: 'BACKEND_API_ORIGIN is not configured on Cloudflare Worker',
            hint: 'Add BACKEND_API_ORIGIN (your Express API URL) under Settings > Variables and Secrets in Cloudflare Workers.',
          }),
          {
            status: 503,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'X-Content-Type-Options': 'nosniff',
            },
          }
        );
      }

      const targetUrl = `${backendOrigin}${url.pathname}${url.search}`;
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

    // Serve SPA & static assets directly from Cloudflare edge
    const assetRes = await env.ASSETS.fetch(request);
    return applySecurityHeaders(assetRes);
  },
};
