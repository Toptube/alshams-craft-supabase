import {
  fetchPlatformSettingsCloud,
  savePlatformSettingsCloud,
} from '../db/marketplaceCloud';
import {
  StorefrontThemeSpec,
  WORLD_STOREFRONT_THEME_LIST,
} from '../lib/storefrontThemes';

export interface ThemeStoreGovernanceConfig {
  /** Theme IDs hidden by Super Admin from artisan & supplier Theme Store */
  hiddenThemeIds: string[];
  /** Theme IDs starred/featured by Super Admin to appear first */
  featuredThemeIds: string[];
  updatedAt?: string;
}

const STORAGE_KEY = 'alshams_theme_store_governance_v1';
export const THEME_GOVERNANCE_UPDATED_EVENT = 'alshams_theme_governance_updated';

export const DEFAULT_THEME_GOVERNANCE: ThemeStoreGovernanceConfig = {
  hiddenThemeIds: [],
  featuredThemeIds: [
    'arch_boutique',
    'bento_studio',
    'travertine-atelier',
    'khan-alkhalili-brass',
    'macrame-boho-studio',
    'emerald-arabesque',
    'cairo-modernist-zamalek',
    'nile-alabaster-medusa',
  ],
};

export function normalizeThemeGovernance(
  raw?: Partial<ThemeStoreGovernanceConfig> | null
): ThemeStoreGovernanceConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_THEME_GOVERNANCE };
  }
  return {
    hiddenThemeIds: Array.isArray(raw.hiddenThemeIds)
      ? Array.from(new Set(raw.hiddenThemeIds.filter((id) => typeof id === 'string')))
      : [],
    featuredThemeIds: Array.isArray(raw.featuredThemeIds)
      ? Array.from(new Set(raw.featuredThemeIds.filter((id) => typeof id === 'string')))
      : [...DEFAULT_THEME_GOVERNANCE.featuredThemeIds],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined,
  };
}

export function getStoredThemeGovernance(): ThemeStoreGovernanceConfig {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_THEME_GOVERNANCE };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeThemeGovernance(JSON.parse(raw));
    }
  } catch {}
  return { ...DEFAULT_THEME_GOVERNANCE };
}

export function saveStoredThemeGovernance(
  cfg: ThemeStoreGovernanceConfig
): ThemeStoreGovernanceConfig {
  const normalized = normalizeThemeGovernance({
    ...cfg,
    updatedAt: new Date().toISOString(),
  });
  try {
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(
        new CustomEvent(THEME_GOVERNANCE_UPDATED_EVENT, { detail: normalized })
      );
    }
  } catch {}
  return normalized;
}

/**
 * Syncs theme visibility & featured config from Supabase platform_settings
 * without clobbering any other platform settings.
 */
export async function syncThemeGovernanceFromCloud(): Promise<ThemeStoreGovernanceConfig> {
  try {
    const cloud = await fetchPlatformSettingsCloud();
    if (cloud && cloud.themeStoreGovernance) {
      return saveStoredThemeGovernance(cloud.themeStoreGovernance);
    }
  } catch {}
  return getStoredThemeGovernance();
}

/**
 * Saves Super Admin theme governance (hidden/visible & featured themes)
 * safely into Supabase global_platform_config while preserving all existing keys.
 */
export async function saveThemeGovernanceCloud(
  cfg: ThemeStoreGovernanceConfig,
  adminEmail?: string
): Promise<{ success: boolean; cloudSynced?: boolean; config: ThemeStoreGovernanceConfig; error?: string }> {
  const saved = saveStoredThemeGovernance(cfg);
  try {
    const existingCloud = (await fetchPlatformSettingsCloud().catch(() => null)) || {};
    const mergedPayload = {
      ...existingCloud,
      themeStoreGovernance: saved,
      updatedAt: saved.updatedAt,
    };
    const res = await savePlatformSettingsCloud(mergedPayload, adminEmail);
    return {
      success: res.success,
      cloudSynced: res.cloudSynced,
      config: saved,
      error: res.error,
    };
  } catch (err: any) {
    return {
      success: false,
      cloudSynced: false,
      config: saved,
      error: err?.message || 'تعذر مزامنة إعدادات متجر السمات سحابياً',
    };
  }
}

/**
 * Returns the ordered list of themes visible to the current audience.
 * - For Artisans & Suppliers: excludes hiddenThemeIds (unless currently active on their store).
 * - For Super Admin: returns ALL 74 themes so any theme can be toggled on/off.
 */
export function getVisibleStorefrontThemes(
  governance: ThemeStoreGovernanceConfig,
  options?: {
    includeHidden?: boolean;
    alwaysIncludeId?: string | null;
  }
): StorefrontThemeSpec[] {
  const hiddenSet = new Set(governance.hiddenThemeIds || []);
  const featuredSet = new Set(governance.featuredThemeIds || []);

  const filtered = WORLD_STOREFRONT_THEME_LIST.filter((theme) => {
    if (options?.includeHidden) return true;
    if (options?.alwaysIncludeId && theme.id === options.alwaysIncludeId) return true;
    return !hiddenSet.has(theme.id);
  });

  // Sort featured themes first while keeping classic & Tygos order clean
  return [...filtered].sort((a, b) => {
    const fa = featuredSet.has(a.id) ? 0 : 1;
    const fb = featuredSet.has(b.id) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    return 0;
  });
}
