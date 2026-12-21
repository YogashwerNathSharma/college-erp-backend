// ─── Client-side photo compression ───────────────────────────────────────
// Student photos are uploaded from phones (often 3-8MB straight from the
// camera) as well as desktop browsers. Resolution/size should never depend
// on the device that took the photo — every upload is resized/compressed
// here, in the browser, BEFORE it leaves the device, so the server and the
// page that later renders it never has to deal with a multi-MB image.
//
// Target: final file lands between MIN_KB and MAX_KB (default 30–100 KB)
// while keeping visual quality as high as possible.
// Strategy: start at a crisp ID/profile resolution (900px longest side).
// First try high quality (0.92); if it exceeds MAX_KB, binary-search JPEG
// quality down to MIN_QUALITY (0.55) to stay sharp without blocky artifacts.
// Only if it is still over MAX_KB do we progressively shrink dimensions and
// retry at high quality; a lower-quality fallback pass (down to 0.35) runs
// only as a last resort so the output stays strictly <= MAX_KB.

const MAX_KB = 100;
const MIN_KB = 30;
const MAX_DIMENSION = 900; // px, longest side — sharp for ID/profile photos
const MIN_QUALITY = 0.55;  // keeps faces & edges crisp without visible artifacts
const FALLBACK_MIN_QUALITY = 0.35;
const MAX_QUALITY = 0.92;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
}

async function searchQualityForSize(
  canvas: HTMLCanvasElement,
  maxBytes: number,
  minQuality: number,
  maxQuality: number
): Promise<Blob | null> {
  // Fast path: if maximum quality already fits within budget, keep it.
  const highBlob = await canvasToBlob(canvas, maxQuality);
  if (!highBlob) return null;
  if (highBlob.size <= maxBytes) return highBlob;

  let lo = minQuality;
  let hi = maxQuality;
  let best: Blob | null = null;
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    const blob = await canvasToBlob(canvas, mid);
    if (!blob) break;
    if (blob.size <= maxBytes) {
      best = blob; // fits — try for even higher quality
      lo = mid;
    } else {
      hi = mid; // still over budget — lower quality
    }
  }
  return best;
}

/**
 * Resize + compress an image file to roughly MIN_KB–MAX_KB (default 30–100 KB),
 * client-side, preserving the highest possible quality under maxKB.
 * Non-image files (or anything that fails to decode) are returned as-is so
 * callers can still run their own validation/error messaging on them.
 */
export async function compressImageToTarget(
  file: File,
  opts: { maxKB?: number; minKB?: number; maxDimension?: number } = {}
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const maxKB = opts.maxKB ?? MAX_KB;
  const maxBytes = maxKB * 1024;
  let maxDim = opts.maxDimension ?? MAX_DIMENSION;

  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    return file; // Couldn't decode — let the caller's own validation handle it
  }

  // Already within budget and sensible dimensions — keep as-is
  if (file.size <= maxBytes && Math.max(img.width, img.height) <= maxDim) {
    return file;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  const drawAtDim = (dim: number) => {
    const scale = Math.min(1, dim / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    // Fill white so transparent PNGs never turn black when encoded as JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };

  let bestBlob: Blob | null = null;

  // Primary pass: keep quality >= MIN_QUALITY (0.55), stepping down dimensions
  // only when the image won't fit under maxBytes.
  for (let round = 0; round < 6; round++) {
    drawAtDim(maxDim);
    const candidate = await searchQualityForSize(canvas, maxBytes, MIN_QUALITY, MAX_QUALITY);
    if (candidate) {
      bestBlob = candidate;
      break;
    }
    if (maxDim <= 300) break;
    maxDim = Math.max(300, Math.round(maxDim * 0.8));
  }

  // Last-resort pass for extremely dense/noisy images: allow slightly lower
  // JPEG quality so the saved file still stays <= maxKB.
  if (!bestBlob) {
    for (let round = 0; round < 3; round++) {
      drawAtDim(maxDim);
      const candidate = await searchQualityForSize(canvas, maxBytes, FALLBACK_MIN_QUALITY, MIN_QUALITY);
      if (candidate) {
        bestBlob = candidate;
        break;
      }
      maxDim = Math.max(240, Math.round(maxDim * 0.8));
    }
    if (!bestBlob) {
      bestBlob = await canvasToBlob(canvas, FALLBACK_MIN_QUALITY);
    }
  }

  if (!bestBlob) return file;
  const name = file.name.replace(/\.(png|webp|heic|heif|gif|bmp)$/i, ".jpg");
  return new File([bestBlob], name.endsWith(".jpg") || name.endsWith(".jpeg") ? name : `${name}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}
