export interface JewelVisibilityPrefs {
  /** إظهار جوهرة الشمساوية أثناء العمل داخل التطبيق */
  showInsideApp: boolean;
  /** إظهار جوهرة الشمساوية كأيقونة عائمة فوق التطبيقات بعد إغلاق التطبيق (أندرويد) */
  showOutsideApp: boolean;
}

const STORAGE_KEY = 'alshams_jewel_visibility_prefs_v1';
export const JEWEL_VISIBILITY_CHANGED_EVENT = 'alshams_jewel_visibility_changed';

const DEFAULT_PREFS: JewelVisibilityPrefs = {
  showInsideApp: true,
  showOutsideApp: true,
};

export function getJewelVisibilityPrefs(): JewelVisibilityPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<JewelVisibilityPrefs>;
    return {
      showInsideApp:
        typeof parsed.showInsideApp === 'boolean'
          ? parsed.showInsideApp
          : DEFAULT_PREFS.showInsideApp,
      showOutsideApp:
        typeof parsed.showOutsideApp === 'boolean'
          ? parsed.showOutsideApp
          : DEFAULT_PREFS.showOutsideApp,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setJewelVisibilityPrefs(
  patch: Partial<JewelVisibilityPrefs>
): JewelVisibilityPrefs {
  const current = getJewelVisibilityPrefs();
  const next: JewelVisibilityPrefs = {
    showInsideApp:
      typeof patch.showInsideApp === 'boolean' ? patch.showInsideApp : current.showInsideApp,
    showOutsideApp:
      typeof patch.showOutsideApp === 'boolean' ? patch.showOutsideApp : current.showOutsideApp,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(
      new CustomEvent<JewelVisibilityPrefs>(JEWEL_VISIBILITY_CHANGED_EVENT, { detail: next })
    );
  }
  return next;
}
