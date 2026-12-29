export type CompressTargetMime = 'image/jpeg' | 'image/webp';

export const TARGET_KB_PRESETS = [20, 50, 100, 200] as const;

export interface TargetSizeCompressResult {
  blob: Blob;
  quality: number;
  bytes: number;
  targetBytes: number;
  width: number;
  height: number;
  scaled: boolean;
  metTarget: boolean;
  iterations: number;
  mimeType: CompressTargetMime;
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: CompressTargetMime,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode canvas blob'));
          return;
        }
        resolve(blob);
      },
      mimeType,
      Math.max(0.01, Math.min(1, quality))
    );
  });
}

function scaleCanvas(source: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(64, Math.round(source.width * scale));
  out.height = Math.max(64, Math.round(source.height * scale));
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, out.width, out.height);
  }
  return out;
}

async function binarySearchQuality(
  canvas: HTMLCanvasElement,
  mimeType: CompressTargetMime,
  targetBytes: number,
  maxIterations: number
): Promise<{ bestFit: { blob: Blob; quality: number } | null; smallest: { blob: Blob; quality: number }; iterations: number }> {
  let lo = 0.04;
  let hi = 0.98;
  let iterations = 0;

  let bestFit: { blob: Blob; quality: number } | null = null;
  // Probe lowest quality first so we immediately know if fitting is possible at this resolution
  const lowBlob = await encodeCanvas(canvas, mimeType, lo);
  iterations++;
  let smallest = { blob: lowBlob, quality: lo };

  if (lowBlob.size <= targetBytes) {
    bestFit = { blob: lowBlob, quality: lo };
  } else {
    return { bestFit: null, smallest, iterations };
  }

  // Probe highest quality in case the image already fits without reducing quality
  const highBlob = await encodeCanvas(canvas, mimeType, hi);
  iterations++;
  if (highBlob.size <= targetBytes) {
    return {
      bestFit: { blob: highBlob, quality: hi },
      smallest,
      iterations,
    };
  }

  // Binary search for the highest quality whose encoded blob stays <= targetBytes
  while (iterations < maxIterations && hi - lo > 0.015) {
    const mid = (lo + hi) / 2;
    const blob = await encodeCanvas(canvas, mimeType, mid);
    iterations++;
    if (blob.size < smallest.blob.size) {
      smallest = { blob, quality: mid };
    }
    if (blob.size <= targetBytes) {
      bestFit = { blob, quality: mid };
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return { bestFit, smallest, iterations };
}

/**
 * Compresses a Canvas image to hit an exact target size in KB using client-side
 * `canvas.toBlob` and binary search on quality. Optionally falls back to progressive
 * high-quality downscaling when even the lowest quality exceeds the target KB.
 */
export async function compressCanvasToTargetSize(
  sourceCanvas: HTMLCanvasElement,
  mimeType: CompressTargetMime,
  targetKb: number,
  options?: {
    allowDownscale?: boolean;
    maxIterations?: number;
  }
): Promise<TargetSizeCompressResult> {
  const safeTargetKb = Math.max(5, Math.min(20000, Math.round(targetKb)));
  const targetBytes = safeTargetKb * 1024;
  const allowDownscale = options?.allowDownscale ?? true;
  const maxIterations = options?.maxIterations ?? 10;

  let totalIterations = 0;
  const firstPass = await binarySearchQuality(sourceCanvas, mimeType, targetBytes, maxIterations);
  totalIterations += firstPass.iterations;

  if (firstPass.bestFit) {
    return {
      blob: firstPass.bestFit.blob,
      quality: Number(firstPass.bestFit.quality.toFixed(3)),
      bytes: firstPass.bestFit.blob.size,
      targetBytes,
      width: sourceCanvas.width,
      height: sourceCanvas.height,
      scaled: false,
      metTarget: true,
      iterations: totalIterations,
      mimeType,
    };
  }

  let bestOverall = {
    blob: firstPass.smallest.blob,
    quality: firstPass.smallest.quality,
    width: sourceCanvas.width,
    height: sourceCanvas.height,
    scaled: false,
  };

  if (allowDownscale) {
    const scaleSteps = [0.85, 0.72, 0.6, 0.48, 0.36, 0.28, 0.2];
    for (const scale of scaleSteps) {
      if (sourceCanvas.width * scale < 64 && sourceCanvas.height * scale < 64) break;
      const resized = scaleCanvas(sourceCanvas, scale);
      const pass = await binarySearchQuality(resized, mimeType, targetBytes, Math.max(6, maxIterations - 2));
      totalIterations += pass.iterations;
      if (pass.bestFit) {
        return {
          blob: pass.bestFit.blob,
          quality: Number(pass.bestFit.quality.toFixed(3)),
          bytes: pass.bestFit.blob.size,
          targetBytes,
          width: resized.width,
          height: resized.height,
          scaled: true,
          metTarget: true,
          iterations: totalIterations,
          mimeType,
        };
      }
      if (pass.smallest.blob.size < bestOverall.blob.size) {
        bestOverall = {
          blob: pass.smallest.blob,
          quality: pass.smallest.quality,
          width: resized.width,
          height: resized.height,
          scaled: true,
        };
      }
    }
  }

  return {
    blob: bestOverall.blob,
    quality: Number(bestOverall.quality.toFixed(3)),
    bytes: bestOverall.blob.size,
    targetBytes,
    width: bestOverall.width,
    height: bestOverall.height,
    scaled: bestOverall.scaled,
    metTarget: bestOverall.blob.size <= targetBytes,
    iterations: totalIterations,
    mimeType,
  };
}
