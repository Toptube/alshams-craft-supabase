import React, { ComponentType, LazyExoticComponent } from 'react';

const CHUNK_RELOAD_GUARD_KEY = 'alshams_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 25_000;

export function isChunkLoadFailure(error: unknown): boolean {
  const msg = String((error as any)?.message || error || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('Loading chunk') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Unable to preload CSS')
  );
}

export function triggerSingleChunkReload(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const last = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || 0);
    if (Date.now() - last < CHUNK_RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Resilient React.lazy wrapper:
 * - Retries transient dynamic import failures automatically (2 retries: 400ms & 1200ms).
 * - If a stale hashed JS chunk fails right after a Cloudflare deploy, triggers a single
 *   clean reload so the user NEVER gets stuck on an infinite loading spinner or crash screen.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return React.lazy(async () => {
    const retryDelays = [400, 1200];
    let lastError: unknown;

    for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retryDelays.length) {
          await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
        }
      }
    }

    if (isChunkLoadFailure(lastError) && triggerSingleChunkReload()) {
      // Hold suspense smoothly while the browser reloads fresh assets
      return new Promise<{ default: T }>(() => {});
    }

    throw lastError;
  });
}
