import { authedFetch } from '../lib/apiClient';
import { resolveApiUrl } from '../lib/runtimeConfig';
import {
  AudienceRole,
  AudienceRule,
  MAX_SHOWCASE_POSTS,
  MemberPersonalProfile,
  MemberProfileThemeConfig,
  ProfileVisibilityMatrix,
  ShowcasePostItem,
  normalizeVisibilityMatrix,
} from '../types/memberProfile';
import {
  ArtisanSkillLevel,
  GrowthHubConfig,
  SocialEmbedPlatform,
  TrainerEmbeddedPost,
  TrainerLessonAlert,
  saveStoredGrowthHubConfig,
} from '../types/artisanGrowth';
import { UserProfile } from '../types';
import { markOnboardingStepManualDone } from '../services/onboardingJourneyService';
import { maybeUploadDataUrlToStorage } from '../services/mediaStorageService';

export function resolveAudienceRoleFromUser(profile?: UserProfile | null): AudienceRole {
  if (!profile) return 'customers';
  if ((profile as any)?.accountRole === 'supplier') return 'suppliers';
  if (profile.id || profile.workshopId) return 'artisans';
  return 'customers';
}

const PROFILE_CACHE_TTL_MS = 2 * 60 * 1000;
const memberProfileMemCache = new Map<
  string,
  { expiresAt: number; profile: MemberPersonalProfile; isOwner: boolean }
>();
const memberProfileInFlight = new Map<
  string,
  Promise<{
    success: boolean;
    profile?: MemberPersonalProfile;
    isOwner?: boolean;
    error?: string;
  }>
>();

function makeProfileCacheKey(memberId: string, viewerRole: string): string {
  return `${memberId.trim().toLowerCase()}::${viewerRole}`;
}

function resolveMaybeApiMediaUrl(url?: string | null): string | null {
  if (typeof url !== 'string') return url ?? null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/')) return resolveApiUrl(trimmed);
  return trimmed;
}

function normalizeMemberProfileMedia(raw: MemberPersonalProfile): MemberPersonalProfile {
  return {
    ...raw,
    personalAvatar: resolveMaybeApiMediaUrl(raw.personalAvatar),
    coverImage: resolveMaybeApiMediaUrl(raw.coverImage),
    brandLogo: resolveMaybeApiMediaUrl(raw.brandLogo) || undefined,
    brandLogoEn: resolveMaybeApiMediaUrl(raw.brandLogoEn),
    visibility: normalizeVisibilityMatrix(raw.visibility),
    showcasePosts: Array.isArray(raw.showcasePosts)
      ? raw.showcasePosts.slice(0, MAX_SHOWCASE_POSTS).map((post) => ({
          ...post,
          imageUrl: resolveMaybeApiMediaUrl(post.imageUrl) || post.imageUrl,
        }))
      : [],
    trainerPosts: Array.isArray(raw.trainerPosts) ? raw.trainerPosts : [],
    craftsLabels: Array.isArray(raw.craftsLabels) ? raw.craftsLabels : [],
  };
}

export function getCachedMemberPersonalProfile(
  memberId: string,
  viewerRole: AudienceRole | 'owner' = 'customers'
): { profile: MemberPersonalProfile; isOwner: boolean } | null {
  if (!memberId) return null;
  const key = makeProfileCacheKey(memberId, viewerRole);
  const mem = memberProfileMemCache.get(key);
  if (mem) return { profile: mem.profile, isOwner: mem.isOwner };

  if (typeof window !== 'undefined') {
    const storageKey = `alshams_mp_cache_${key}`;
    try {
      const raw = sessionStorage.getItem(storageKey) || localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.profile) {
          return {
            profile: normalizeMemberProfileMedia(parsed.profile),
            isOwner: Boolean(parsed.isOwner),
          };
        }
      }
    } catch {}
  }
  return null;
}

export function invalidateMemberProfileCache(memberId?: string): void {
  if (!memberId) {
    memberProfileMemCache.clear();
    return;
  }
  const prefix = `${memberId.trim().toLowerCase()}::`;
  for (const k of Array.from(memberProfileMemCache.keys())) {
    if (k.startsWith(prefix)) {
      memberProfileMemCache.delete(k);
      try {
        sessionStorage.removeItem(`alshams_mp_cache_${k}`);
        localStorage.removeItem(`alshams_mp_cache_${k}`);
      } catch {}
    }
  }
}

export async function fetchMemberPersonalProfile(
  memberId: string,
  viewerRole: AudienceRole | 'owner' = 'customers',
  options?: { force?: boolean }
): Promise<{
  success: boolean;
  profile?: MemberPersonalProfile;
  isOwner?: boolean;
  error?: string;
}> {
  if (!memberId) return { success: false, error: 'معرف العضو غير متوفر' };
  const key = makeProfileCacheKey(memberId, viewerRole);

  if (!options?.force) {
    const mem = memberProfileMemCache.get(key);
    if (mem && mem.expiresAt > Date.now()) {
      return { success: true, profile: mem.profile, isOwner: mem.isOwner };
    }
    const existing = memberProfileInFlight.get(key);
    if (existing) return existing;
  }

  const reqPromise = (async () => {
    try {
      const res = await authedFetch(
        `/api/member-profile/${encodeURIComponent(memberId)}?viewerRole=${encodeURIComponent(viewerRole)}`
      );
      const json = await res.json().catch(() => ({}));
      if (res.ok && json?.profile) {
        const normalizedProfile = normalizeMemberProfileMedia(json.profile);
        const isOwnerFlag = Boolean(json.isOwner);
        memberProfileMemCache.set(key, {
          expiresAt: Date.now() + PROFILE_CACHE_TTL_MS,
          profile: normalizedProfile,
          isOwner: isOwnerFlag,
        });
        if (typeof window !== 'undefined') {
          const storageKey = `alshams_mp_cache_${key}`;
          const serialized = JSON.stringify({ profile: normalizedProfile, isOwner: isOwnerFlag });
          try {
            sessionStorage.setItem(storageKey, serialized);
          } catch {}
          try {
            // Keep lightweight persistent copy for packaged Android APK / Desktop cold starts
            if (serialized.length < 220_000) {
              localStorage.setItem(storageKey, serialized);
            }
          } catch {}
        }
        return {
          success: true,
          profile: normalizedProfile,
          isOwner: isOwnerFlag,
        };
      }
      return { success: false, error: json?.error || 'تعذر تحميل الملف الشخصي' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'حدث خطأ في الاتصال' };
    } finally {
      memberProfileInFlight.delete(key);
    }
  })();

  memberProfileInFlight.set(key, reqPromise);
  return reqPromise;
}

export async function saveMemberPersonalProfile(payload: {
  displayName?: string;
  brandName?: string;
  personalAvatar?: string | null;
  coverImage?: string | null;
  brandLogoEn?: string | null;
  bioHeadline?: string;
  storyText?: string;
  familyNickname?: string;
  gender?: 'male' | 'female';
  phone?: string;
  governorate?: string;
  visibility?: ProfileVisibilityMatrix;
  skillLevel?: ArtisanSkillLevel;
  assessmentScore?: number;
  defaultLanguage?: string;
  enabledLanguages?: string[];
  translations?: Record<string, any>;
  profileTheme?: MemberProfileThemeConfig | null;
}): Promise<{
  success: boolean;
  profile?: MemberPersonalProfile;
  error?: string;
}> {
  try {
    const nextPayload = { ...payload };
    if (typeof nextPayload.personalAvatar === 'string' && nextPayload.personalAvatar.startsWith('data:image/')) {
      nextPayload.personalAvatar = await maybeUploadDataUrlToStorage(
        nextPayload.personalAvatar,
        'avatars',
        'avatar'
      );
    }
    if (typeof nextPayload.coverImage === 'string' && nextPayload.coverImage.startsWith('data:image/')) {
      nextPayload.coverImage = await maybeUploadDataUrlToStorage(
        nextPayload.coverImage,
        'showcase',
        'cover'
      );
    }
    if (typeof nextPayload.brandLogoEn === 'string' && nextPayload.brandLogoEn.startsWith('data:image/')) {
      nextPayload.brandLogoEn = await maybeUploadDataUrlToStorage(
        nextPayload.brandLogoEn,
        'logos',
        'logo-en'
      );
    }
    const res = await authedFetch('/api/member-profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextPayload),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && json?.profile) {
      invalidateMemberProfileCache();
      try {
        const savedProf = json.profile;
        const hasRealDetails = Boolean(
          (payload.phone && payload.phone.replace(/\s+/g, '').length >= 9) ||
            (payload.governorate && payload.governorate.trim().length >= 2) ||
            (payload.storyText && payload.storyText.trim().length >= 10) ||
            (payload.bioHeadline && payload.bioHeadline.trim().length >= 4) ||
            payload.personalAvatar
        );
        if (hasRealDetails) {
          const accKeys = [
            savedProf.memberId,
            savedProf.email,
            savedProf.ownerUid,
          ]
            .map((k: any) => String(k || '').trim().toLowerCase())
            .filter(Boolean);
          for (const k of accKeys) {
            markOnboardingStepManualDone(k, 'profile_identity');
          }
        }
      } catch {}
      return {
        success: true,
        profile: normalizeMemberProfileMedia(json.profile),
      };
    }
    return { success: false, error: json?.error || 'تعذر حفظ بيانات الملف الشخصي' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء الحفظ' };
  }
}

export async function addMemberShowcasePost(payload: {
  imageUrl: string;
  caption: string;
  captionEn?: string;
  translations?: Record<string, string>;
}): Promise<{
  success: boolean;
  post?: ShowcasePostItem;
  showcasePosts?: ShowcasePostItem[];
  error?: string;
}> {
  try {
    const uploadedImg =
      typeof payload.imageUrl === 'string' && payload.imageUrl.startsWith('data:image/')
        ? (await maybeUploadDataUrlToStorage(payload.imageUrl, 'showcase', 'post')) || payload.imageUrl
        : payload.imageUrl;
    const res = await authedFetch('/api/member-profile/showcase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, imageUrl: uploadedImg }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success) {
      return {
        success: true,
        post: json.post,
        showcasePosts: Array.isArray(json.showcasePosts) ? json.showcasePosts : [],
      };
    }
    return { success: false, error: json?.error || 'تعذر إضافة المنشور' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء النشر' };
  }
}

export async function updateMemberShowcasePost(
  postId: string,
  payload: {
    imageUrl?: string;
    caption: string;
    captionEn?: string;
    translations?: Record<string, string>;
  }
): Promise<{
  success: boolean;
  showcasePosts?: ShowcasePostItem[];
  error?: string;
}> {
  try {
    const res = await authedFetch(`/api/member-profile/showcase/${encodeURIComponent(postId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success) {
      return {
        success: true,
        showcasePosts: Array.isArray(json.showcasePosts) ? json.showcasePosts : [],
      };
    }
    return { success: false, error: json?.error || 'تعذر تحديث المنشور' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء التحديث' };
  }
}

export async function deleteMemberShowcasePost(postId: string): Promise<{
  success: boolean;
  showcasePosts?: ShowcasePostItem[];
  error?: string;
}> {
  try {
    const res = await authedFetch(`/api/member-profile/showcase/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success) {
      return {
        success: true,
        showcasePosts: Array.isArray(json.showcasePosts) ? json.showcasePosts : [],
      };
    }
    return { success: false, error: json?.error || 'تعذر حذف المنشور' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء الحذف' };
  }
}

export async function addTrainerEmbeddedPost(payload: {
  title: string;
  titleEn?: string;
  description: string;
  descriptionEn?: string;
  url: string;
  platform: SocialEmbedPlatform;
  videoOrientation?: 'auto' | 'portrait' | 'landscape' | 'square';
  videoAspectRatio?: number;
  audience: AudienceRule;
  publishToFamily?: boolean;
}): Promise<{
  success: boolean;
  post?: TrainerEmbeddedPost;
  trainerPosts?: TrainerEmbeddedPost[];
  familyPostId?: string | null;
  notifiedCount?: number;
  error?: string;
}> {
  try {
    const res = await authedFetch('/api/member-profile/trainer-posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success) {
      return {
        success: true,
        post: json.post,
        trainerPosts: Array.isArray(json.trainerPosts) ? json.trainerPosts : [],
        familyPostId: json.familyPostId || null,
        notifiedCount: json.notifiedCount || 0,
      };
    }
    return { success: false, error: json?.error || 'تعذر نشر الدرس المدمج' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء النشر' };
  }
}

export async function deleteTrainerEmbeddedPost(postId: string): Promise<{
  success: boolean;
  trainerPosts?: TrainerEmbeddedPost[];
  error?: string;
}> {
  try {
    const res = await authedFetch(`/api/member-profile/trainer-posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success) {
      return {
        success: true,
        trainerPosts: Array.isArray(json.trainerPosts) ? json.trainerPosts : [],
      };
    }
    return { success: false, error: json?.error || 'تعذر حذف منشور المدرب' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء الحذف' };
  }
}

export async function fetchTrainerLessonAlerts(): Promise<TrainerLessonAlert[]> {
  try {
    const res = await authedFetch('/api/trainer-posts/alerts');
    const json = await res.json().catch(() => ({}));
    if (res.ok && Array.isArray(json?.alerts)) {
      return json.alerts;
    }
  } catch {}
  return [];
}

export async function syncGrowthHubConfigFromCloud(): Promise<GrowthHubConfig> {
  try {
    const res = await fetch('/api/growth/config');
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.config) {
      return saveStoredGrowthHubConfig(json.config);
    }
  } catch {}
  return saveStoredGrowthHubConfig({});
}

export async function saveGrowthHubConfigToCloud(config: Partial<GrowthHubConfig>): Promise<{
  success: boolean;
  config?: GrowthHubConfig;
  error?: string;
}> {
  try {
    const res = await authedFetch('/api/admin/growth-config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(config),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok && json?.success && json?.config) {
      const saved = saveStoredGrowthHubConfig(json.config);
      return { success: true, config: saved };
    }
    return { success: false, error: json?.error || 'تعذر حفظ إعدادات مركز النمو' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'خطأ اتصال أثناء الحفظ' };
  }
}
