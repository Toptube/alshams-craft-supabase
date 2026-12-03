import { supabase } from '../lib/supabase';

export const ALSHAMS_MEDIA_BUCKET = 'alshams-media';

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
 * Automatically uploads a compact data:image/... URI to Supabase Storage (`alshams-media`)
 * scoped to the authenticated user's UID folder (`<auth.uid()>/<folder>/...`).
 *
 * Graceful fallback: if offline, unauthenticated, or bucket hasn't been created yet via SQL,
 * transparently returns the original compact dataUrl so uploads never break.
 */
export async function maybeUploadDataUrlToStorage(
  value: string | null | undefined,
  folder: 'products' | 'avatars' | 'logos' | 'showcase' | 'materials' | 'about' = 'products',
  filePrefix = 'img'
): Promise<string | null> {
  if (!value || typeof value !== 'string') return value ?? null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Already a hosted HTTP/relative URL — keep as-is
  if (!trimmed.startsWith('data:image/')) return trimmed;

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

