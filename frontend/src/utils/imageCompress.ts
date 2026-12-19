// ─── Client-side photo compression ───────────────────────────────────────
// Student photos are uploaded from phones (often 3-8MB straight from the
// camera) as well as desktop browsers. Resolution/size should never depend
// on the device that took the photo — every upload is resized/compressed
// here, in the browser, BEFORE it leaves the device, so the server and the
// page that later renders it never has to deal with a multi-MB image.
//
// Target: final file lands between MIN_KB and MAX_KB whenever possible.
// Strategy: downscale to a sensible max dimension for an ID-style photo,
// then binary-search JPEG quality to land just under MAX_KB. If even the
// lowest acceptable quality is still too big, the image is downscaled
// further and quality search repeats (a few rounds max).

const MAX_KB = 200;
const MIN_KB = 50;
const MAX_DIMENSION = 900; // px, longest side — plenty for ID/profile photos
const MIN_QUALITY = 0.35;
const MAX_QUALITY = 0.92;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { resolve(img); };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", quality));
}

/**
 * Resize + compress an image file to roughly MIN_KB–MAX_KB, client-side.
 * Non-image files (or anything that fails to decode) are returned as-is so
 * callers can still run their own validation/error messaging on them.
 */
export async function compressImageToTarget(
  file: File,
  opts: { maxKB?: number; minKB?: number; maxDimension?: number } = {}
): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const maxKB = opts.maxKB ?? MAX_KB;
  const minKB = opts.minKB ?? MIN_KB;
  let maxDim = opts.maxDimension ?? MAX_DIMENSION;

  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch {
    return file; // Couldn't decode — let the caller's own validation handle it
  }

  // Already small enough and no resize needed (rare: a small, clean photo)
  if (file.size <= maxKB * 1024 && Math.max(img.width, img.height) <= maxDim) {
    return file;
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  let bestBlob: Blob | null = null;

  for (let round = 0; round < 4; round++) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    // Binary search quality within [MIN_QUALITY, MAX_QUALITY] for the
    // highest quality that still lands at/under maxKB.
    let lo = MIN_QUALITY, hi = MAX_QUALITY, roundBest: Blob | null = null;
    for (let i = 0; i < 6; i++) {
      const mid = (lo + hi) / 2;
      const blob = await canvasToBlob(canvas, mid);
      if (!blob) break;
      if (blob.size <= maxKB * 1024) {
        roundBest = blob; // good candidate — try for higher quality
        lo = mid;
      } else {
        hi = mid; // too big — need lower quality
      }
    }
    // Lowest quality in the range didn't fit either — take it anyway as a
    // fallback for this round (may still be reduced further next round).
    if (!roundBest) roundBest = await canvasToBlob(canvas, MIN_QUALITY);

    if (roundBest) {
      bestBlob = roundBest;
      if (roundBest.size <= maxKB * 1024) {
        // Within budget. Close enough to the floor too — stop here rather
        // than degrading quality/resolution further than needed.
        if (roundBest.size >= minKB * 1024 || maxDim <= 300) break;
      }
    }
    // Still too big (or too tiny in a way a smaller canvas would fix) —
    // shrink the working dimension and try another round.
    maxDim = Math.round(maxDim * 0.75);
  }

  if (!bestBlob) return file;
  const name = file.name.replace(/\.(png|webp|heic|heif|gif|bmp)$/i, ".jpg");
  return new File([bestBlob], name.endsWith(".jpg") || name.endsWith(".jpeg") ? name : `${name}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });
}
