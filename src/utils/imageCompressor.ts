export const MAX_ITEM_IMAGES = 3;

export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  targetMaxKb?: number;
  initialQuality?: number;
  preserveTransparency?: boolean;
}

/**
 * Adaptive client-side compressor for ANY existing data:image/... URI (or fetched blob dataUrl).
 * Resizes inside max bounds and iteratively lowers WebP/JPEG quality until comfortably under targetMaxKb.
 */
export async function compressImageDataUrl(
  rawDataUrl: string,
  options: ImageCompressionOptions = {}
): Promise<string> {
  const trimmed = String(rawDataUrl || '').trim();
  if (!trimmed || !trimmed.startsWith('data:image/')) return trimmed;

  const {
    maxWidth = 900,
    maxHeight = 900,
    targetMaxKb = 48,
    initialQuality = 0.76,
    preserveTransparency = false,
  } = options;

  const targetBase64Len = Math.round(targetMaxKb * 1024 * 1.37);

  // Preserve small vector SVGs as-is
  if (trimmed.startsWith('data:image/svg+xml') && trimmed.length <= targetBase64Len) {
    return trimmed;
  }
  // Already tiny & well under budget
  if (trimmed.length <= targetBase64Len && !trimmed.startsWith('data:image/bmp')) {
    return trimmed;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('ملف الصورة غير صالح أو تالف'));
    img.onload = () => {
      const naturalW = Math.max(1, img.naturalWidth || img.width || 1);
      const naturalH = Math.max(1, img.naturalHeight || img.height || 1);

      const initialScale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
      const width = Math.max(1, Math.round(naturalW * initialScale));
      const height = Math.max(1, Math.round(naturalH * initialScale));

      const encodeAt = (w: number, h: number, mime: string, q: number): string => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return trimmed;

        if (!preserveTransparency && mime === 'image/jpeg') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.clearRect(0, 0, w, h);
        }

        ctx.drawImage(img, 0, 0, w, h);
        return canvas.toDataURL(mime, q);
      };

      const supportsWebp = (() => {
        try {
          const probe = document.createElement('canvas');
          probe.width = 2;
          probe.height = 2;
          return probe.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
        } catch {
          return false;
        }
      })();

      const primaryMime = supportsWebp ? 'image/webp' : preserveTransparency ? 'image/png' : 'image/jpeg';
      const qualitySteps = [initialQuality, 0.72, 0.62, 0.52, 0.42, 0.34, 0.26].filter(
        (q, idx, arr) => q <= initialQuality && arr.indexOf(q) === idx
      );
      const resizeFactors = [1, 0.78, 0.58, 0.42, 0.3];

      let bestResult = trimmed;

      for (const factor of resizeFactors) {
        const passW = Math.max(120, Math.round(width * factor));
        const passH = Math.max(120, Math.round(height * factor));

        for (const q of qualitySteps) {
          const candidate = encodeAt(passW, passH, primaryMime, q);
          if (candidate.startsWith('data:image/')) {
            if (bestResult === trimmed || candidate.length < bestResult.length) {
              bestResult = candidate;
            }
            if (candidate.length <= targetBase64Len) {
              resolve(candidate);
              return;
            }
          }
        }
      }

      // Fallback to JPEG if PNG/WebP still exceeded budget
      if (bestResult.length > targetBase64Len && !preserveTransparency && primaryMime !== 'image/jpeg') {
        for (const factor of [0.78, 0.55, 0.38]) {
          const jpegFallback = encodeAt(
            Math.max(120, Math.round(width * factor)),
            Math.max(120, Math.round(height * factor)),
            'image/jpeg',
            0.5
          );
          if (jpegFallback.startsWith('data:image/jpeg') && jpegFallback.length < bestResult.length) {
            bestResult = jpegFallback;
            if (bestResult.length <= targetBase64Len) break;
          }
        }
      }

      resolve(bestResult);
    };
    img.src = trimmed;
  });
}

/**
 * Adaptive client-side image compressor for store products, raw materials, covers, and logos.
 * Resizes images inside max bounds and iteratively adjusts WebP/JPEG compression quality
 * until the payload stays comfortably under targetMaxKb to keep database rows lightweight.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<string> {
  const {
    maxWidth = 840,
    maxHeight = 840,
    targetMaxKb = 45,
    initialQuality = 0.76,
    preserveTransparency = false,
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
    reader.onload = async () => {
      const rawDataUrl = String(reader.result || '');
      if (!rawDataUrl) {
        reject(new Error('ملف الصورة فارغ'));
        return;
      }
      try {
        const compressed = await compressImageDataUrl(rawDataUrl, {
          maxWidth,
          maxHeight,
          targetMaxKb,
          initialQuality,
          preserveTransparency,
        });
        resolve(compressed);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsDataURL(file);
  });
}
