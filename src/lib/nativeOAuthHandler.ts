import { App as CapApp } from '@capacitor/app';
import { supabase } from './supabase';
import {
  consumePendingNativeAuthCallback,
  isAndroidNativeApp,
  subscribeToNativeAuthCallback,
} from './shamsNativeBridge';

export interface OAuthCallbackPayload {
  url?: string;
  code?: string;
  accessToken?: string;
  refreshToken?: string;
  error?: string;
  errorDescription?: string;
}

export const NATIVE_OAUTH_RESULT_EVENT = 'alshams_native_oauth_result';

let installed = false;
const processedCodes = new Set<string>();

export function isElectronDesktopApp(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean((window as any)?.alshamsDesktop?.isDesktop);
}

export function getDesktopAuthBridge(): {
  beginOAuthFlow?: () => Promise<{ port?: number; nonce?: string }>;
  openExternalUrl?: (url: string) => Promise<{ opened?: boolean }>;
  consumePendingCallback?: () => Promise<OAuthCallbackPayload | null>;
  onCallback?: (cb: (payload: OAuthCallbackPayload) => void) => () => void;
} | null {
  if (typeof window === 'undefined') return null;
  return (window as any)?.alshamsDesktop?.auth || null;
}

function parsePayloadFromCallbackUrl(rawUrl: string): OAuthCallbackPayload | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const lower = rawUrl.toLowerCase();
  if (
    !lower.startsWith('com.alshams.craft://auth-callback') &&
    !lower.startsWith('alshamsawya://auth-callback')
  ) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    const code = parsed.searchParams.get('code') || '';
    const error = parsed.searchParams.get('error') || '';
    const errorDescription = parsed.searchParams.get('error_description') || '';
    const hashParams = new URLSearchParams((parsed.hash || '').replace(/^#/, ''));
    const accessToken =
      hashParams.get('access_token') || parsed.searchParams.get('access_token') || '';
    const refreshToken =
      hashParams.get('refresh_token') || parsed.searchParams.get('refresh_token') || '';
    if (!code && !accessToken && !error) return null;
    return { url: rawUrl, code, accessToken, refreshToken, error, errorDescription };
  } catch {
    return null;
  }
}

async function completeNativeOAuthCallback(payload: OAuthCallbackPayload | null): Promise<void> {
  if (!payload) return;

  if (payload.error) {
    window.dispatchEvent(
      new CustomEvent(NATIVE_OAUTH_RESULT_EVENT, {
        detail: {
          ok: false,
          error: payload.errorDescription || payload.error,
        },
      })
    );
    return;
  }

  try {
    if (payload.code) {
      if (processedCodes.has(payload.code)) return;
      processedCodes.add(payload.code);
      const { error } = await supabase.auth.exchangeCodeForSession(payload.code);
      if (error) {
        processedCodes.delete(payload.code);
        window.dispatchEvent(
          new CustomEvent(NATIVE_OAUTH_RESULT_EVENT, {
            detail: { ok: false, error: error.message || 'تعذر إتمام الدخول بحساب Google.' },
          })
        );
        return;
      }
      window.dispatchEvent(new CustomEvent(NATIVE_OAUTH_RESULT_EVENT, { detail: { ok: true } }));
      return;
    }

    if (payload.accessToken && payload.refreshToken) {
      const { error } = await supabase.auth.setSession({
        access_token: payload.accessToken,
        refresh_token: payload.refreshToken,
      });
      if (error) {
        window.dispatchEvent(
          new CustomEvent(NATIVE_OAUTH_RESULT_EVENT, {
            detail: { ok: false, error: error.message || 'تعذر تفعيل جلسة الدخول.' },
          })
        );
        return;
      }
      window.dispatchEvent(new CustomEvent(NATIVE_OAUTH_RESULT_EVENT, { detail: { ok: true } }));
    }
  } catch (err: any) {
    window.dispatchEvent(
      new CustomEvent(NATIVE_OAUTH_RESULT_EVENT, {
        detail: { ok: false, error: err?.message || 'حدث خطأ أثناء إتمام تسجيل الدخول.' },
      })
    );
  }
}

/**
 * Installs a single unified OAuth return listener for BOTH Android APK (deep link)
 * and Electron Desktop Windows/Linux (loopback + alshamsawya:// custom protocol).
 */
export function installNativeOAuthCallbackListener(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  // 1. Android APK deep-link callback (com.alshams.craft://auth-callback?code=...)
  if (isAndroidNativeApp()) {
    const handleUrl = (url: string) => {
      const parsed = parsePayloadFromCallbackUrl(url);
      if (parsed) {
        void completeNativeOAuthCallback(parsed);
      }
    };

    void consumePendingNativeAuthCallback().then((pendingUrl) => {
      if (pendingUrl) handleUrl(pendingUrl);
    });

    subscribeToNativeAuthCallback(handleUrl);

    // Also listen to Capacitor's built-in appUrlOpen & appStateChange as belt-and-suspenders
    void CapApp.addListener('appUrlOpen', ({ url }) => {
      if (url) handleUrl(url);
    }).catch(() => {});

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void consumePendingNativeAuthCallback().then((pendingUrl) => {
          if (pendingUrl) handleUrl(pendingUrl);
        });
      }
    }).catch(() => {});
  }

  // 2. Electron Desktop Windows EXE / Linux callback (127.0.0.1 loopback & alshamsawya://)
  const desktopAuth = getDesktopAuthBridge();
  if (desktopAuth) {
    void desktopAuth.consumePendingCallback?.().then((pending) => {
      if (pending) {
        void completeNativeOAuthCallback(pending);
      }
    });

    desktopAuth.onCallback?.((payload) => {
      void completeNativeOAuthCallback(payload);
    });
  }
}
