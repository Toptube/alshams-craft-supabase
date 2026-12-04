import { createClient, SupabaseClient, SupportedStorage } from '@supabase/supabase-js';
import config from '../../supabase-config.json';

/**
 * Storage adapter detector:
 * Tests localStorage once at initialization (setItem + removeItem inside try/catch).
 * If localStorage is functional, returns undefined so supabase-js uses default localStorage.
 * If localStorage is blocked or fails (e.g. private mode, disabled storage), returns an in-memory Map adapter.
 */
function getStorageAdapter(): SupportedStorage | undefined {
  if (typeof window === 'undefined') return undefined;

  try {
    const testKey = '__sb_test__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return undefined; // Use default supabase-js storage (localStorage)
  } catch {
    const memoryMap = new Map<string, string>();
    return {
      getItem: (key: string): string | null => memoryMap.get(key) || null,
      setItem: (key: string, value: string): void => {
        memoryMap.set(key, value);
      },
      removeItem: (key: string): void => {
        memoryMap.delete(key);
      },
    };
  }
}

/**
 * Non-deadlocking in-process auth lock.
 * Replaces browser `navigator.locks` (Web Locks API), which frequently deadlocks
 * across Android Chrome, Safari, PWA standalone reloads, and multi-tab sessions —
 * preventing `supabase.auth.getSession()` from ever hanging a page indefinitely.
 */
const inProcessLocks = new Map<string, Promise<unknown>>();

async function safeInProcessLock<R>(
  name: string,
  acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const prev = inProcessLocks.get(name) || Promise.resolve();
  const waitMs = acquireTimeout > 0 ? Math.min(acquireTimeout, 3500) : 3500;

  let releaseCurrent: () => void = () => {};
  const currentDone = new Promise<void>((resolve) => {
    releaseCurrent = resolve;
  });

  const runAfterPrev = (async () => {
    await Promise.race([
      prev.catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, waitMs)),
    ]);
    try {
      return await fn();
    } finally {
      releaseCurrent();
      if (inProcessLocks.get(name) === currentDone) {
        inProcessLocks.delete(name);
      }
    }
  })();

  inProcessLocks.set(name, currentDone);
  return runAfterPrev;
}

/**
 * Timed Supabase fetch wrapper:
 * Ensures NO Supabase REST or Auth request can hang forever on flaky mobile networks.
 * - Normal DB / Auth queries: 14s timeout
 * - Storage uploads (/storage/v1/): 45s timeout
 */
const timedSupabaseFetch: typeof fetch = (input, init) => {
  if (init?.signal) {
    return fetch(input, init);
  }
  const urlStr =
    typeof input === 'string'
      ? input
      : input instanceof URL
      ? input.href
      : typeof Request !== 'undefined' && input instanceof Request
      ? input.url
      : '';
  const isStorageCall = /\/storage\/v1\//i.test(urlStr);
  const timeoutMs = isStorageCall ? 45_000 : 14_000;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return fetch(input, {
    ...init,
    signal: controller.signal,
  }).finally(() => {
    clearTimeout(timer);
  });
};

const chosenStorage = getStorageAdapter();

const envUrl = typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL;
const envKey = typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY;

export const supabaseConfig = {
  url: envUrl || config.url,
  publishableKey: envKey || config.publishableKey,
};

/**
 * Single, unified Supabase client for the entire frontend application.
 */
export const supabase: SupabaseClient = createClient(supabaseConfig.url, supabaseConfig.publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'pkce',
    lock: safeInProcessLock,
    ...(chosenStorage ? { storage: chosenStorage } : {}),
  },
  global: {
    fetch: timedSupabaseFetch,
  },
});

export default supabase;
