import { useEffect, useState } from 'react';

const DATA_SAVER_KEY = 'alshams_data_saver_v1';
export const DATA_SAVER_CHANGED_EVENT = 'alshams_data_saver_changed';

export interface NetworkConnectionSummary {
  isCellularOrMetered: boolean;
  effectiveType: string;
  labelAr: string;
}

export function getNetworkConnectionSummary(): NetworkConnectionSummary {
  if (typeof navigator === 'undefined') {
    return { isCellularOrMetered: false, effectiveType: 'wifi', labelAr: 'واي فاي / اتصال سريع' };
  }
  const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
  if (!conn) {
    return { isCellularOrMetered: false, effectiveType: 'unknown', labelAr: 'متصل' };
  }
  const type = String(conn.type || '').toLowerCase();
  const effectiveType = String(conn.effectiveType || '').toLowerCase();
  const saveData = Boolean(conn.saveData);
  const isCellular =
    saveData ||
    type === 'cellular' ||
    effectiveType === '2g' ||
    effectiveType === 'slow-2g' ||
    effectiveType === '3g';

  if (type === 'wifi' || type === 'ethernet') {
    return {
      isCellularOrMetered: saveData,
      effectiveType: effectiveType || type,
      labelAr: saveData ? 'واي فاي (توفير البيانات مفعّل بالجهاز)' : 'واي فاي (سريع)',
    };
  }
  if (isCellular) {
    return {
      isCellularOrMetered: true,
      effectiveType: effectiveType || type || 'cellular',
      labelAr: `بيانات الهاتف (${(effectiveType || 'موبايل').toUpperCase()})`,
    };
  }
  return {
    isCellularOrMetered: false,
    effectiveType: effectiveType || '4g',
    labelAr: 'اتصال عادي',
  };
}

export function getDataSaverEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = localStorage.getItem(DATA_SAVER_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
    const conn = (navigator as any)?.connection;
    return Boolean(conn?.saveData);
  } catch {
    return false;
  }
}

export function setDataSaverEnabled(enabled: boolean): boolean {
  if (typeof window === 'undefined') return enabled;
  try {
    localStorage.setItem(DATA_SAVER_KEY, String(Boolean(enabled)));
  } catch {}
  try {
    document.documentElement.dataset.dataSaver = enabled ? '1' : '0';
  } catch {}
  window.dispatchEvent(
    new CustomEvent<{ enabled: boolean }>(DATA_SAVER_CHANGED_EVENT, {
      detail: { enabled: Boolean(enabled) },
    })
  );
  return Boolean(enabled);
}

/**
 * Returns true when heavy catalog images or background APK pre-downloads
 * should wait for Wi-Fi or explicit user tap to protect mobile data bundles.
 */
export function shouldDeferHeavyMedia(): boolean {
  if (!getDataSaverEnabled()) return false;
  const net = getNetworkConnectionSummary();
  // On Wi-Fi / Ethernet, load full HD seamlessly; on cellular or unknown metered mobile networks, save data!
  if (net.isCellularOrMetered) return true;
  if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) {
    const conn = (navigator as any)?.connection;
    // If browser doesn't report wifi/ethernet explicitly on mobile and user turned Data Saver ON, respect their choice!
    const rawType = String(conn?.type || '').toLowerCase();
    if (rawType !== 'wifi' && rawType !== 'ethernet') {
      return true;
    }
  }
  return false;
}

export function useDataSaverMode() {
  const [enabled, setEnabled] = useState<boolean>(() => getDataSaverEnabled());
  const [network, setNetwork] = useState<NetworkConnectionSummary>(() => getNetworkConnectionSummary());

  useEffect(() => {
    try {
      document.documentElement.dataset.dataSaver = enabled ? '1' : '0';
    } catch {}
  }, [enabled]);

  useEffect(() => {
    const syncPref = () => {
      setEnabled(getDataSaverEnabled());
      setNetwork(getNetworkConnectionSummary());
    };
    window.addEventListener(DATA_SAVER_CHANGED_EVENT, syncPref);
    const conn = (navigator as any)?.connection;
    if (conn && typeof conn.addEventListener === 'function') {
      conn.addEventListener('change', syncPref);
    }
    return () => {
      window.removeEventListener(DATA_SAVER_CHANGED_EVENT, syncPref);
      if (conn && typeof conn.removeEventListener === 'function') {
        conn.removeEventListener('change', syncPref);
      }
    };
  }, []);

  const toggle = (next?: boolean) => {
    const target = typeof next === 'boolean' ? next : !enabled;
    setDataSaverEnabled(target);
    setEnabled(target);
  };

  return {
    dataSaverEnabled: enabled,
    deferHeavyMedia: enabled && shouldDeferHeavyMedia(),
    network,
    setDataSaver: toggle,
  };
}
