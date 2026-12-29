import { loadImageFromFile } from './imageEngine.ts';

const HEIC_EXT_RE = /\.(heic|heif)$/i;
const HEIC_MIME_RE = /^image\/(heic|heif)(-sequence)?$/i;

const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

/** Checks file extension and MIME type for Apple HEIC/HEIF containers. */
export function isHeicFile(file: File): boolean {
  if (HEIC_EXT_RE.test(file.name)) return true;
  if (file.type && HEIC_MIME_RE.test(file.type)) return true;
  return false;
}

/** Checks ISO BMFF ftyp header bytes to detect HEIC/HEIF even when renamed. */
export function isHeicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (ftyp !== 'ftyp') return false;
  const majorBrand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
  if (HEIC_BRANDS.has(majorBrand)) return true;
  const boxSize = Math.min(
    bytes.length,
    ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  );
  for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
    const compat = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    ).toLowerCase();
    if (HEIC_BRANDS.has(compat)) return true;
  }
  return false;
}

async function decodeBlobToCanvasNative(blob: Blob): Promise<HTMLCanvasElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
      const canvas = document.createElement('canvas');
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(bmp, 0, 0);
      bmp.close();
      return canvas;
    } catch {
      // Fall back to HTMLImageElement below.
    }
  }

  return new Promise<HTMLCanvasElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Native HEIC decode unavailable'));
    };
    img.src = url;
  });
}

function canvasToEncodedBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/jpeg' | 'image/png',
  quality: number
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Canvas encoding failed'));
        else resolve(blob);
      },
      mime,
      mime === 'image/jpeg' ? quality : undefined
    );
  });
}

/**
 * Decodes a HEIC/HEIF File completely client-side to a JPG or PNG Blob.
 * Tries the browser's native decoder first (e.g. Safari), then dynamically loads `heic2any`.
 */
export async function decodeHeicToBlob(
  file: File,
  targetMime: 'image/jpeg' | 'image/png' = 'image/png',
  quality = 0.92
): Promise<Blob> {
  // 1. Fast path: native decode (Safari / macOS / iOS)
  try {
    const nativeCanvas = await decodeBlobToCanvasNative(file);
    return await canvasToEncodedBlob(nativeCanvas, targetMime, quality);
  } catch {
    // 2. Universal client-side WASM/JS decoder (Chrome, Firefox, Edge)
  }

  const mod = await import('heic2any');
  const heic2any =
    typeof mod.default === 'function'
      ? mod.default
      : (mod as unknown as typeof mod.default);
  if (typeof heic2any !== 'function') {
    throw new Error('Client-side HEIC decoder failed to initialize');
  }
  const output = await heic2any({
    blob: file,
    toType: targetMime,
    quality: targetMime === 'image/jpeg' ? Math.max(0.1, Math.min(1, quality)) : undefined,
  });

  const resultBlob = Array.isArray(output) ? output[0] : output;
  if (!(resultBlob instanceof Blob)) {
    throw new Error('HEIC decoding did not produce a valid image blob');
  }
  return resultBlob;
}

/**
 * Decodes a HEIC/HEIF File completely client-side into a lossless HTMLCanvasElement.
 */
export async function decodeHeicToCanvas(file: File): Promise<HTMLCanvasElement> {
  try {
    return await decodeBlobToCanvasNative(file);
  } catch {
    const pngBlob = await decodeHeicToBlob(file, 'image/png', 1);
    return await decodeBlobToCanvasNative(pngBlob);
  }
}

function loadImageElementFromBlob(blob: Blob): Promise<{
  image: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
}> {
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        image: img,
        objectUrl,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode image blob'));
    };
    img.src = objectUrl;
  });
}

/**
 * Drop-in replacement for `loadImageFromFile` with 100% client-side HEIC/HEIF support.
 * Returns a standard HTMLImageElement and objectUrl (caller must revoke objectUrl).
 */
export async function loadImageOrHeicFromFile(file: File): Promise<{
  image: HTMLImageElement;
  objectUrl: string;
  width: number;
  height: number;
  decodedFromHeic: boolean;
}> {
  const looksHeic = isHeicFile(file);
  if (!looksHeic) {
    try {
      const loaded = await loadImageFromFile(file);
      return { ...loaded, decodedFromHeic: false };
    } catch (err) {
      // Check magic bytes in case a HEIC file was renamed to .jpg or had no extension
      const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
      if (!isHeicBytes(header)) {
        throw err;
      }
    }
  }

  const decodedBlob = await decodeHeicToBlob(file, 'image/png', 1);
  const loaded = await loadImageElementFromBlob(decodedBlob);
  return { ...loaded, decodedFromHeic: true };
}
