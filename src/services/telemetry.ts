import { Capacitor } from '@capacitor/core';
import { supabase } from '../lib/supabase';
import pkg from '../../package.json';

const CONSENT_KEY = 'alshams_error_reports_consent';
const CONSENT_VERSION = 'v1';
const MAX_REPORTS_PER_SESSION = 5;
const MAX_ERROR_NAME_LEN = 120;
const MAX_ERROR_MESSAGE_LEN = 500;
const MAX_STACK_LEN = 4000;
const MAX_ROUTE_LEN = 200;

interface MainProcessErrorPayload {
  name?: string;
  message?: string;
  stack?: string;
  source?: string;
}

interface AlShamsDesktopBridge {
  platform?: string;
  isDesktop?: boolean;
  onMainError?: (cb: (payload: MainProcessErrorPayload) => void) => void;
}

declare global {
  interface Window {
    alshamsDesktop?: AlShamsDesktopBridge;
  }
}

function generateSessionRef(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback below
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// Random per-boot session reference — kept strictly in memory, never persisted
const SESSION_REF = generateSessionRef();
const reportedFingerprints = new Set<string>();
let reportCount = 0;
let handlersInstalled = false;

export function hasConsent(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(CONSENT_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function setConsent(granted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (granted) {
      window.localStorage.setItem(CONSENT_KEY, 'granted');
    } else {
      window.localStorage.removeItem(CONSENT_KEY);
    }
  } catch {
    // silently ignore storage errors
  }
}

function scrubSensitiveText(raw: string, maxLength: number): string {
  try {
    let text = String(raw || '');
    if (!text) return '';

    // 1) Strip Bearer tokens
    text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');

    // 2) Strip JWT / eyJ tokens (full 3-part or partial prefixes)
    text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+){0,2}\b/g, '[redacted-token]');

    // 3) Strip common auth/session/key assignments
    text = text.replace(
      /\b(access_token|refresh_token|apikey|api_key|authorization|token|password|secret)\s*[:=]\s*[^\s&'",;}\]]+/gi,
      '$1=[redacted]'
    );

    // 4) Strip Supabase publishable/secret keys if ever reflected
    text = text.replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, '[redacted-key]');

    // 5) Strip URL query strings (?query=...)
    text = text.replace(/\?[^\s'"`#)\]]+/g, '');

    // 6) Strip email addresses
    text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]');

    // 7) Strip phone numbers (9 to 15 digits with optional +, spaces, dashes, or parens)
    text = text.replace(/(?:\+|00)?\d(?:[\s\-()]?\d){8,14}/g, '[redacted-phone]');

    text = text.trim();
    if (text.length > maxLength) {
      return text.slice(0, maxLength);
    }
    return text;
  } catch {
    return '';
  }
}

function getAppVersion(): string {
  try {
    const envVersion =
      typeof import.meta !== 'undefined' &&
      ((import.meta as any).env?.VITE_APP_VERSION || (import.meta as any).env?.APP_VERSION);
    if (typeof envVersion === 'string' && envVersion.trim()) {
      return envVersion.trim().slice(0, 64);
    }
    if (typeof pkg?.version === 'string' && pkg.version.trim()) {
      return pkg.version.trim().slice(0, 64);
    }
  } catch {
    // ignore
  }
  return '0.0.0';
}

function detectPlatform(): 'desktop' | 'android' | 'web' {
  try {
    if (typeof window !== 'undefined') {
      if (window.alshamsDesktop?.isDesktop || window.alshamsDesktop?.platform) {
        return 'desktop';
      }
    }
    if (Capacitor.isNativePlatform()) {
      return 'android';
    }
  } catch {
    // fallback to web
  }
  return 'web';
}

function detectOsName(): string {
  try {
    if (typeof window !== 'undefined' && window.alshamsDesktop?.platform) {
      const p = String(window.alshamsDesktop.platform).toLowerCase();
      if (p === 'win32') return 'Windows';
      if (p === 'linux') return 'Linux';
      if (p === 'darwin') return 'macOS';
      return p.slice(0, 40);
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
    if (/android/i.test(ua)) return 'Android';
    if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
    if (/windows/i.test(ua)) return 'Windows';
    if (/mac os x|macintosh/i.test(ua)) return 'macOS';
    if (/linux/i.test(ua)) return 'Linux';
  } catch {
    // ignore
  }
  return 'Unknown';
}

function getCleanRoute(): string {
  try {
    if (typeof window === 'undefined' || !window.location) return '/';
    const rawPath = window.location.pathname || '/';
    const withoutQueryOrHash = rawPath.split('?')[0].split('#')[0] || '/';
    return scrubSensitiveText(withoutQueryOrHash, MAX_ROUTE_LEN) || '/';
  } catch {
    return '/';
  }
}

function extractErrorFields(
  error: unknown,
  context?: { source?: string }
): { error_name: string; error_message: string; stack: string } {
  let rawName = 'Error';
  let rawMessage = '';
  let rawStack = '';

  if (error instanceof Error) {
    rawName = error.name || 'Error';
    rawMessage = error.message || '';
    rawStack = error.stack || '';
  } else if (error && typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    if (typeof obj.name === 'string' && obj.name.trim()) rawName = obj.name;
    if (typeof obj.message === 'string' && obj.message.trim()) rawMessage = obj.message;
    else if (typeof obj.reason === 'string') rawMessage = obj.reason;
    if (typeof obj.stack === 'string') rawStack = obj.stack;
  } else if (typeof error === 'string') {
    rawMessage = error;
  } else if (error !== undefined && error !== null) {
    rawMessage = String(error);
  }

  if (context?.source && typeof context.source === 'string' && !rawName.includes(':')) {
    rawName = `${context.source}:${rawName}`;
  }

  return {
    error_name: scrubSensitiveText(rawName, MAX_ERROR_NAME_LEN) || 'Error',
    error_message: scrubSensitiveText(rawMessage, MAX_ERROR_MESSAGE_LEN) || 'Unknown error',
    stack: scrubSensitiveText(rawStack, MAX_STACK_LEN),
  };
}

function isIgnorablePreviewNoise(error: unknown): boolean {
  try {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === 'string'
        ? error
        : (error as any)?.message || '';
    if (!msg) return false;
    return (
      msg.includes('WebSocket closed without opened') ||
      msg.includes('SendBeforeConnectError') ||
      msg.includes('ResizeObserver loop')
    );
  } catch {
    return false;
  }
}

export function reportError(error: unknown, context?: { source?: string }): void {
  try {
    if (!hasConsent()) return;
    if (reportCount >= MAX_REPORTS_PER_SESSION) return;
    if (isIgnorablePreviewNoise(error)) return;

    const { error_name, error_message, stack } = extractErrorFields(error, context);
    const fingerprint = `${error_name}::${error_message}`;

    if (reportedFingerprints.has(fingerprint)) return;
    reportedFingerprints.add(fingerprint);
    reportCount += 1;

    const payload = {
      app_version: getAppVersion(),
      platform: detectPlatform(),
      os_name: detectOsName(),
      error_name,
      error_message,
      stack,
      route: getCleanRoute(),
      session_ref: SESSION_REF,
      consent_version: CONSENT_VERSION,
    };

    void Promise.resolve(supabase.from('client_errors').insert(payload)).catch(() => {
      // silently ignore any network, RLS, or missing-table failures
    });
  } catch {
    // telemetry must never interrupt or throw inside the app
  }
}

export function installGlobalErrorHandlers(): void {
  try {
    if (handlersInstalled || typeof window === 'undefined') return;
    handlersInstalled = true;

    window.addEventListener('error', (event: ErrorEvent) => {
      try {
        const err = event.error || new Error(event.message || 'Uncaught window error');
        reportError(err, { source: 'window.error' });
      } catch {
        // ignore
      }
    });

    window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
      try {
        reportError(event.reason, { source: 'unhandledrejection' });
      } catch {
        // ignore
      }
    });

    if (typeof window.alshamsDesktop?.onMainError === 'function') {
      window.alshamsDesktop.onMainError((payload) => {
        try {
          reportError(payload, { source: payload?.source || 'electron.main' });
        } catch {
          // ignore
        }
      });
    }
  } catch {
    // silently ignore handler registration errors
  }
}
