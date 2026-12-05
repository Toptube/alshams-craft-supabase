import { supabase } from '../lib/supabase';
import { compressImageDataUrl, compressImageFile } from '../utils/imageCompressor';

export const ALSHAMS_MEDIA_BUCKET = 'alshams-media';
export type AlshamsMediaFolder =
  | 'products'
  | 'avatars'
  | 'logos'
  | 'showcase'
  | 'materials'
  | 'about'
  | 'covers';

// If bucket has not been provisioned yet in Supabase, avoid hammering upload calls for 60s
let bucketUnavailableUntil = 0;

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; mime: string } | null {
  const match = String(dataUrl || '').match(
    /^data:(image\/(?:webp|jpeg|jpg|png|gif));base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const ext =
    mime === 'image/webp'
      ? 'webp'
      : mime === 'image/png'
      ? 'png'
      : mime === 'image/gif'
      ? 'gif'
      : 'jpg';
  const cleanB64 = match[2].replace(/\s+/g, '');
  const binary = atob(cleanB64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mime }), ext, mime };
}

function sanitizeSegment(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Automatically compresses ANY heavy data:image/... URI (so no multi-MB image ever enters the DB/Storage)
 * and uploads it to Supabase Storage (`alshams-media`) scoped to the user's UID folder.
 *
 * Graceful fallback: if offline, unauthenticated, or bucket hasn't been created yet via SQL,
 * transparently returns the COMPACT compressed dataUrl (<= ~95KB) so uploads never bloat the DB.
 */
export async function maybeUploadDataUrlToStorage(
  value: string | null | undefined,
  folder: AlshamsMediaFolder = 'products',
  filePrefix = 'img'
): Promise<string | null> {
  if (!value || typeof value !== 'string') return value ?? null;
  let trimmed = value.trim();
  if (!trimmed) return null;

  // Already a hosted HTTP/relative URL — keep as-is
  if (!trimmed.startsWith('data:image/')) return trimmed;

  // Hard universal compression guard: crush any data:image/... exceeding ~95KB BEFORE uploading or falling back
  if (trimmed.length > 130_000 && typeof document !== 'undefined') {
    try {
      const isSmallBrandAsset = folder === 'avatars' || folder === 'logos';
      const isHeroCover = folder === 'covers';
      trimmed = await compressImageDataUrl(trimmed, {
        maxWidth: isSmallBrandAsset ? 512 : isHeroCover ? 1440 : 960,
        maxHeight: isSmallBrandAsset ? 512 : isHeroCover ? 1600 : 960,
        targetMaxKb: isSmallBrandAsset ? 60 : isHeroCover ? 92 : 85,
        initialQuality: 0.78,
        preserveTransparency: folder === 'logos',
      });
    } catch {
      // Keep trimmed if canvas cannot decode (e.g. animated gif)
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) return trimmed;
  if (Date.now() < bucketUnavailableUntil) return trimmed;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData?.session?.user?.id;
    if (!uid) return trimmed;

    const decoded = dataUrlToBlob(trimmed);
    if (!decoded) return trimmed;

    // Enforce 2MB safety cap matching bucket policy
    if (decoded.blob.size > 2 * 1024 * 1024) return trimmed;

    const safeFolder = sanitizeSegment(folder) || 'media';
    const safePrefix = sanitizeSegment(filePrefix) || 'img';
    const rand = Math.random().toString(36).slice(2, 8);
    const objectPath = `${uid}/${safeFolder}/${safePrefix}-${Date.now()}-${rand}.${decoded.ext}`;

    const { error } = await supabase.storage
      .from(ALSHAMS_MEDIA_BUCKET)
      .upload(objectPath, decoded.blob, {
        contentType: decoded.mime,
        cacheControl: '31536000',
        upsert: true,
      });

    if (error) {
      const msg = String(error.message || '').toLowerCase();
      if (msg.includes('bucket') && (msg.includes('not found') || msg.includes('does not exist'))) {
        bucketUnavailableUntil = Date.now() + 60_000;
      }
      return trimmed;
    }

    const { data: pub } = supabase.storage.from(ALSHAMS_MEDIA_BUCKET).getPublicUrl(objectPath);
    if (pub?.publicUrl && /^https?:\/\//i.test(pub.publicUrl)) {
      return pub.publicUrl;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

export async function maybeUploadGalleryToStorage(
  urls: string[] | null | undefined,
  folder: 'products' | 'showcase' | 'materials' = 'products',
  filePrefix = 'gal'
): Promise<string[]> {
  if (!Array.isArray(urls) || urls.length === 0) return [];
  const results = await Promise.all(
    urls.slice(0, 7).map((u, idx) => maybeUploadDataUrlToStorage(u, folder, `${filePrefix}-${idx}`))
  );
  return results.filter((u): u is string => Boolean(u));
}

/**
 * Deletes an old replaced cloud media URL if it lives inside our `alshams-media` storage bucket.
 * Always safe to call on default/relative/data URLs (it becomes a no-op).
 */
export async function deleteReplacedMediaIfStored(oldUrl?: string | null): Promise<boolean> {
  if (!oldUrl || typeof oldUrl !== 'string' || !oldUrl.includes(PUBLIC_BUCKET_MARKER)) {
    return false;
  }
  const removed = await deleteProductMediaFromStorage([oldUrl]).catch(() => 0);
  return removed > 0;
}

/**
 * Universal one-call upload pipeline:
 * 1) Automatically compresses ANY File (even 5-20MB camera photos) down to compact kilobytes (WebP/JPEG).
 * 2) Uploads to Supabase Storage (`alshams-media`) when online/authenticated (falls back to compact dataUrl if offline).
 * 3) Automatically deletes the previous replaced image from cloud storage so zero old files accumulate.
 */
export async function compressUploadAndReplaceMedia(
  file: File,
  options: {
    previousUrl?: string | null;
    folder: AlshamsMediaFolder;
    filePrefix: string;
    maxWidth: number;
    maxHeight: number;
    targetMaxKb?: number;
    initialQuality?: number;
    preserveTransparency?: boolean;
  }
): Promise<{ url: string; sizeKb: number; deletedOld: boolean }> {
  const targetMaxKb = options.targetMaxKb ?? 85;
  const compressedDataUrl = await compressImageFile(file, {
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    targetMaxKb,
    initialQuality: options.initialQuality ?? 0.8,
    preserveTransparency: options.preserveTransparency ?? false,
  });

  const base64Part = compressedDataUrl.includes(',') ? compressedDataUrl.split(',')[1] : compressedDataUrl;
  const sizeKb = Math.max(1, Math.round((base64Part.length * 0.75) / 1024));

  const uploadedUrl =
    (await maybeUploadDataUrlToStorage(compressedDataUrl, options.folder, options.filePrefix)) ||
    compressedDataUrl;

  let deletedOld = false;
  if (
    options.previousUrl &&
    options.previousUrl !== uploadedUrl &&
    options.previousUrl.includes(PUBLIC_BUCKET_MARKER)
  ) {
    deletedOld = await deleteReplacedMediaIfStored(options.previousUrl);
  }

  return { url: uploadedUrl, sizeKb, deletedOld };
}

const PUBLIC_BUCKET_MARKER = `/storage/v1/object/public/${ALSHAMS_MEDIA_BUCKET}/`;

export function extractAlshamsMediaObjectPath(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const idx = trimmed.indexOf(PUBLIC_BUCKET_MARKER);
  if (idx === -1) return null;
  const raw = trimmed.slice(idx + PUBLIC_BUCKET_MARKER.length).split('?')[0];
  try {
    const decoded = decodeURIComponent(raw).replace(/^\/+/, '');
    if (!decoded || decoded.includes('..')) return null;
    return decoded;
  } catch {
    const clean = raw.replace(/^\/+/, '');
    return clean && !clean.includes('..') ? clean : null;
  }
}

/**
 * Deletes all Supabase Storage (`alshams-media`) image files belonging to a permanently deleted product.
 * Attempts direct Supabase Storage removal first (user-owned paths), then invokes the authenticated
 * edge cleanup route so legacy/migrated paths are also removed cleanly.
 */
export async function deleteProductMediaFromStorage(
  urls: Array<string | null | undefined>
): Promise<number> {
  const uniqueUrls = Array.from(
    new Set(
      urls
        .filter((u): u is string => typeof u === 'string' && u.includes(PUBLIC_BUCKET_MARKER))
        .map((u) => u.trim())
    )
  );
  if (uniqueUrls.length === 0) return 0;

  const objectPaths = uniqueUrls
    .map((u) => extractAlshamsMediaObjectPath(u))
    .filter((p): p is string => Boolean(p));

  let deleted = 0;

  // 1) Direct authenticated Supabase Storage delete (works for `<uid>/...` files)
  if (objectPaths.length > 0) {
    try {
      const { data, error } = await supabase.storage
        .from(ALSHAMS_MEDIA_BUCKET)
        .remove(objectPaths);
      if (!error && Array.isArray(data)) {
        deleted = data.length;
      }
    } catch {
      // Fall through to server-side cleanup
    }
  }

  // 2) Server-side authenticated cleanup (handles migrated/ paths with service role)
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (token) {
      const res = await fetch('/api/media/delete-storage-urls', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ urls: uniqueUrls }),
      });
      if (res.ok) {
        const json: any = await res.json().catch(() => null);
        if (typeof json?.deletedCount === 'number' && json.deletedCount > deleted) {
          deleted = json.deletedCount;
        }
      }
    }
  } catch {
    // Best-effort cleanup
  }

  return deleted;
}

