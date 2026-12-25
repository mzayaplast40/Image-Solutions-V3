export type MarketplacePresetId =
  | 'shopify'
  | 'woocommerce'
  | 'amazon'
  | 'noon'
  | 'walmart'
  | 'tiktok_shop'
  | 'temu_shein'
  | 'target_zalando'
  | 'etsy'
  | 'ebay'
  | 'aliexpress'
  | 'mercado_libre'
  | 'rakuten'
  | 'salla_zid'
  | 'magento_opencart'
  | 'instagram_post'
  | 'instagram_tiktok_story'
  | 'facebook_linkedin_ad'
  | 'pinterest_pin'
  | 'youtube_thumbnail'
  | 'x_product_card'
  | 'snapchat_whatsapp_status'
  | 'custom';

export type PresetFilterCategory = 'all' | 'stores' | 'social' | 'custom';
export type BackgroundMode = 'white' | 'transparent' | 'custom';
export type ShadowStyle = 'none' | 'soft' | 'studio' | 'elevated';
export type OutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export interface MarketplacePreset {
  id: MarketplacePresetId;
  width: number;
  height: number;
  paddingPct: number;
  bgMode: BackgroundMode;
  bgColor: string;
  lockPureWhite: boolean;
  shadowStyle: ShadowStyle;
  shadowStrength: number;
  recommendedFormat: OutputFormat;
  recommendedQuality: number;
  group: 'store' | 'marketplace' | 'regional' | 'social' | 'custom';
}

export const MARKETPLACE_PRESETS: MarketplacePreset[] = [
  {
    id: 'shopify',
    width: 2048,
    height: 2048,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 35,
    recommendedFormat: 'image/webp',
    recommendedQuality: 86,
    group: 'store',
  },
  {
    id: 'woocommerce',
    width: 2048,
    height: 2048,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 32,
    recommendedFormat: 'image/webp',
    recommendedQuality: 85,
    group: 'store',
  },
  {
    id: 'amazon',
    width: 2000,
    height: 2000,
    paddingPct: 7.5,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: true,
    shadowStyle: 'soft',
    shadowStrength: 20,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 92,
    group: 'marketplace',
  },
  {
    id: 'noon',
    width: 2000,
    height: 2000,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: true,
    shadowStyle: 'soft',
    shadowStrength: 22,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 90,
    group: 'marketplace',
  },
  {
    id: 'walmart',
    width: 2000,
    height: 2000,
    paddingPct: 7.5,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: true,
    shadowStyle: 'soft',
    shadowStrength: 20,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 92,
    group: 'marketplace',
  },
  {
    id: 'tiktok_shop',
    width: 1200,
    height: 1200,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 26,
    recommendedFormat: 'image/webp',
    recommendedQuality: 88,
    group: 'marketplace',
  },
  {
    id: 'temu_shein',
    width: 1340,
    height: 1785,
    paddingPct: 6,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 24,
    recommendedFormat: 'image/webp',
    recommendedQuality: 88,
    group: 'marketplace',
  },
  {
    id: 'target_zalando',
    width: 1500,
    height: 2000,
    paddingPct: 7,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 24,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 90,
    group: 'marketplace',
  },
  {
    id: 'etsy',
    width: 2000,
    height: 2000,
    paddingPct: 10,
    bgMode: 'custom',
    bgColor: '#FAF8F5',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 42,
    recommendedFormat: 'image/webp',
    recommendedQuality: 88,
    group: 'marketplace',
  },
  {
    id: 'ebay',
    width: 1600,
    height: 1600,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 28,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 88,
    group: 'marketplace',
  },
  {
    id: 'aliexpress',
    width: 1600,
    height: 1600,
    paddingPct: 7,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 24,
    recommendedFormat: 'image/webp',
    recommendedQuality: 85,
    group: 'marketplace',
  },
  {
    id: 'mercado_libre',
    width: 1200,
    height: 1200,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 26,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 88,
    group: 'regional',
  },
  {
    id: 'rakuten',
    width: 1200,
    height: 1200,
    paddingPct: 7,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 25,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 88,
    group: 'regional',
  },
  {
    id: 'salla_zid',
    width: 1000,
    height: 1000,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 34,
    recommendedFormat: 'image/webp',
    recommendedQuality: 86,
    group: 'regional',
  },
  {
    id: 'magento_opencart',
    width: 1200,
    height: 1200,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 30,
    recommendedFormat: 'image/webp',
    recommendedQuality: 86,
    group: 'store',
  },
  {
    id: 'instagram_post',
    width: 1080,
    height: 1080,
    paddingPct: 9,
    bgMode: 'custom',
    bgColor: '#F8FAFC',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 38,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 90,
    group: 'social',
  },
  {
    id: 'instagram_tiktok_story',
    width: 1080,
    height: 1920,
    paddingPct: 11,
    bgMode: 'custom',
    bgColor: '#F4F4F5',
    lockPureWhite: false,
    shadowStyle: 'elevated',
    shadowStrength: 42,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 90,
    group: 'social',
  },
  {
    id: 'facebook_linkedin_ad',
    width: 1200,
    height: 628,
    paddingPct: 9,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 36,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 90,
    group: 'social',
  },
  {
    id: 'pinterest_pin',
    width: 1000,
    height: 1500,
    paddingPct: 10,
    bgMode: 'custom',
    bgColor: '#FAF7F2',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 40,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 90,
    group: 'social',
  },
  {
    id: 'youtube_thumbnail',
    width: 1280,
    height: 720,
    paddingPct: 8,
    bgMode: 'custom',
    bgColor: '#F1F5F9',
    lockPureWhite: false,
    shadowStyle: 'elevated',
    shadowStrength: 44,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 92,
    group: 'social',
  },
  {
    id: 'x_product_card',
    width: 1600,
    height: 900,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 34,
    recommendedFormat: 'image/webp',
    recommendedQuality: 88,
    group: 'social',
  },
  {
    id: 'snapchat_whatsapp_status',
    width: 1080,
    height: 1920,
    paddingPct: 11,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'studio',
    shadowStrength: 38,
    recommendedFormat: 'image/jpeg',
    recommendedQuality: 88,
    group: 'social',
  },
  {
    id: 'custom',
    width: 1600,
    height: 1600,
    paddingPct: 8,
    bgMode: 'white',
    bgColor: '#FFFFFF',
    lockPureWhite: false,
    shadowStyle: 'soft',
    shadowStrength: 30,
    recommendedFormat: 'image/webp',
    recommendedQuality: 86,
    group: 'custom',
  },
];

export function matchesPresetFilter(
  preset: MarketplacePreset,
  filter: PresetFilterCategory
): boolean {
  if (filter === 'all') return true;
  if (filter === 'stores') {
    return preset.group === 'store' || preset.group === 'marketplace' || preset.group === 'regional';
  }
  if (filter === 'social') return preset.group === 'social';
  return preset.group === 'custom';
}

export function getPresetById(id: MarketplacePresetId): MarketplacePreset {
  return MARKETPLACE_PRESETS.find((p) => p.id === id) ?? MARKETPLACE_PRESETS[0];
}

export interface StudioRenderSettings {
  presetId: MarketplacePresetId;
  width: number;
  height: number;
  paddingPct: number;
  autoTrim: boolean;
  bgMode: BackgroundMode;
  bgColor: string;
  enforcePureWhite: boolean;
  shadowStyle: ShadowStyle;
  shadowStrength: number; // 0-100
  brightness: number; // -40 to 40
  contrast: number; // -40 to 40
  saturation: number; // -40 to 40
  sharpen: number; // 0 to 100
  outputFormat: OutputFormat;
  quality: number; // 40-100
  skuPrefix: string;
  separator: '-' | '_';
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  trimmed: boolean;
}

export interface RenderedProductResult {
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
  format: OutputFormat;
  extension: string;
  trimmed: boolean;
}

export interface CatalogManifestRow {
  index: number;
  sku: string;
  variantLabel: string;
  fileName: string;
  altText: string;
  preset: MarketplacePresetId;
  width: number;
  height: number;
  format: string;
  originalBytes: number;
  optimizedBytes: number;
  savingsPct: number;
  background: string;
}

export function clampDimension(value: number, fallback = 1600): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(200, Math.min(4096, Math.round(value)));
}

export function getFormatExtension(format: OutputFormat): 'webp' | 'jpg' | 'png' {
  if (format === 'image/webp') return 'webp';
  if (format === 'image/jpeg') return 'jpg';
  return 'png';
}

export function sanitizeSlugPart(input: string, fallback = 'item'): string {
  const cleaned = input
    .trim()
    .replace(/[\s/\\:*?"<>|]+/g, '-')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export function buildSkuFileName(
  skuPrefix: string,
  variantLabel: string,
  index: number,
  separator: '-' | '_',
  format: OutputFormat
): string {
  const base = sanitizeSlugPart(skuPrefix, 'SKU-101');
  const rawVariant = variantLabel.trim() || (index === 0 ? 'main' : `variant${separator}${index + 1}`);
  const safeVariant = sanitizeSlugPart(rawVariant, index === 0 ? 'main' : `v${index + 1}`);
  const ext = getFormatExtension(format);
  return `${base}${separator}${safeVariant}.${ext}`;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Neutralizes spreadsheet formula prefixes (CWE-1236) and quotes CSV cells per RFC 4180.
 */
export function csvSafeCell(raw: string | number): string {
  const str = String(raw ?? '');
  const trimmedStart = str.replace(/^[\t\r ]+/, '');
  const neutralized = /^[=+\-@\t\r]/.test(trimmedStart) ? `'${str}` : str;
  const escaped = neutralized.replace(/"/g, '""');
  return /[",\r\n]/.test(escaped) ? `"${escaped}"` : escaped;
}

export function buildCatalogCsvManifest(rows: CatalogManifestRow[]): string {
  const header = [
    'Index',
    'SKU',
    'Variant',
    'FileName',
    'AltText',
    'Preset',
    'Width',
    'Height',
    'Format',
    'OriginalBytes',
    'OptimizedBytes',
    'SavingsPct',
    'Background',
  ];
  const lines = [header.join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.index,
        csvSafeCell(row.sku),
        csvSafeCell(row.variantLabel),
        csvSafeCell(row.fileName),
        csvSafeCell(row.altText),
        csvSafeCell(row.preset),
        row.width,
        row.height,
        csvSafeCell(row.format),
        row.originalBytes,
        row.optimizedBytes,
        row.savingsPct.toFixed(1),
        csvSafeCell(row.background),
      ].join(',')
    );
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function buildCatalogJsonManifest(
  rows: CatalogManifestRow[],
  settings: Pick<
    StudioRenderSettings,
    'presetId' | 'width' | 'height' | 'paddingPct' | 'bgMode' | 'bgColor' | 'outputFormat' | 'quality'
  >
): string {
  const totalOriginal = rows.reduce((sum, r) => sum + r.originalBytes, 0);
  const totalOptimized = rows.reduce((sum, r) => sum + r.optimizedBytes, 0);
  const payload = {
    schema: 'image-solutions.ecommerce-catalog.v1',
    generatedAt: new Date().toISOString(),
    preset: settings.presetId,
    dimensions: { width: settings.width, height: settings.height },
    paddingPct: settings.paddingPct,
    background: settings.bgMode === 'transparent' ? 'transparent' : settings.bgColor,
    outputFormat: settings.outputFormat,
    quality: settings.quality,
    totals: {
      count: rows.length,
      originalBytes: totalOriginal,
      optimizedBytes: totalOptimized,
      savingsPct:
        totalOriginal > 0
          ? Number((((totalOriginal - totalOptimized) / totalOriginal) * 100).toFixed(1))
          : 0,
    },
    assets: rows,
  };
  return JSON.stringify(payload, null, 2);
}

export interface ProductEmbedSnippets {
  dataUri: string;
  htmlImg: string;
  markdown: string;
  cssRule: string;
}

export function buildEmbedSnippets(params: {
  dataUrl: string;
  fileName: string;
  altText: string;
  width: number;
  height: number;
  bgColor: string;
  bgTransparent: boolean;
}): ProductEmbedSnippets {
  const safeAlt = params.altText
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  const safeMdAlt = params.altText.replace(/[\[\]]/g, '');
  const safeFile = sanitizeSlugPart(params.fileName, 'product.webp');
  const previewSrc = `./images/${safeFile}`;
  const htmlImg = `<img src="${previewSrc}" alt="${safeAlt}" width="${params.width}" height="${params.height}" loading="lazy" decoding="async" />`;
  const markdown = `![${safeMdAlt}](${previewSrc})`;
  const bg = params.bgTransparent ? 'transparent' : params.bgColor;
  const cssRule = `.product-media {\n  aspect-ratio: ${params.width} / ${params.height};\n  background-color: ${bg};\n  background-image: url('${previewSrc}');\n  background-size: contain;\n  background-position: center;\n  background-repeat: no-repeat;\n}`;
  return {
    dataUri: params.dataUrl,
    htmlImg,
    markdown,
    cssRule,
  };
}

/**
 * Pure pixel-level bounding-box detector to auto-trim uniform outer borders or transparency.
 * Safe to run in both browser and Node unit tests.
 */
export function detectSubjectBoundsFromPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 18
): BoundingBox {
  if (width <= 2 || height <= 2 || data.length < width * height * 4) {
    return { x: 0, y: 0, width, height, trimmed: false };
  }

  // Sample corner pixels to determine background color & transparency
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  const transparentCornerCount = corners.filter((idx) => data[idx + 3] < 20).length;
  const useAlphaTrim = transparentCornerCount >= 3;

  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  if (!useAlphaTrim) {
    for (const idx of corners) {
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
    }
    bgR = Math.round(bgR / 4);
    bgG = Math.round(bgG / 4);
    bgB = Math.round(bgB / 4);
  }

  const isBackground = (idx: number): boolean => {
    const a = data[idx + 3];
    if (useAlphaTrim) return a < 18;
    if (a < 18) return true;
    const dr = Math.abs(data[idx] - bgR);
    const dg = Math.abs(data[idx + 1] - bgG);
    const db = Math.abs(data[idx + 2] - bgB);
    return dr <= tolerance && dg <= tolerance && db <= tolerance;
  };

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x * 4;
      if (!isBackground(idx)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height, trimmed: false };
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  // Avoid collapsing tiny accidental speck
  if (boxW < width * 0.04 && boxH < height * 0.04) {
    return { x: 0, y: 0, width, height, trimmed: false };
  }

  const trimmed = boxW < width * 0.985 || boxH < height * 0.985;
  return { x: minX, y: minY, width: boxW, height: boxH, trimmed };
}

function applyUnsharpLuminance(imageData: ImageData, amount: number): void {
  if (amount <= 0) return;
  const { width, height, data } = imageData;
  const strength = (amount / 100) * 0.95;
  const copy = new Uint8ClampedArray(data);
  const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      if (copy[i + 3] === 0) continue;
      const up = ((y - 1) * width + x) * 4;
      const dn = ((y + 1) * width + x) * 4;
      const lt = (y * width + (x - 1)) * 4;
      const rt = (y * width + (x + 1)) * 4;

      const cLum = 0.299 * copy[i] + 0.587 * copy[i + 1] + 0.114 * copy[i + 2];
      const nLum =
        (0.299 * copy[up] + 0.587 * copy[up + 1] + 0.114 * copy[up + 2]) * 0.25 +
        (0.299 * copy[dn] + 0.587 * copy[dn + 1] + 0.114 * copy[dn + 2]) * 0.25 +
        (0.299 * copy[lt] + 0.587 * copy[lt + 1] + 0.114 * copy[lt + 2]) * 0.25 +
        (0.299 * copy[rt] + 0.587 * copy[rt + 1] + 0.114 * copy[rt + 2]) * 0.25;

      const diff = (cLum - nLum) * strength;
      data[i] = clampByte(copy[i] + diff);
      data[i + 1] = clampByte(copy[i + 1] + diff);
      data[i + 2] = clampByte(copy[i + 2] + diff);
    }
  }
}

export async function renderProductFrame(
  source: HTMLImageElement,
  settings: StudioRenderSettings,
  previewMaxDim?: number
): Promise<{ canvas: HTMLCanvasElement; trimmed: boolean }> {
  const targetW = clampDimension(settings.width);
  const targetH = clampDimension(settings.height);
  const scaleRatio =
    previewMaxDim && Math.max(targetW, targetH) > previewMaxDim
      ? previewMaxDim / Math.max(targetW, targetH)
      : 1;
  const outW = Math.max(1, Math.round(targetW * scaleRatio));
  const outH = Math.max(1, Math.round(targetH * scaleRatio));

  const srcW = source.naturalWidth || source.width;
  const srcH = source.naturalHeight || source.height;

  // Detect subject bounding box on a downscaled analysis canvas for speed
  let cropBox: BoundingBox = { x: 0, y: 0, width: srcW, height: srcH, trimmed: false };
  if (settings.autoTrim && srcW > 0 && srcH > 0) {
    const analysisMax = 320;
    const aScale = Math.min(1, analysisMax / Math.max(srcW, srcH));
    const aW = Math.max(2, Math.round(srcW * aScale));
    const aH = Math.max(2, Math.round(srcH * aScale));
    const aCanvas = document.createElement('canvas');
    aCanvas.width = aW;
    aCanvas.height = aH;
    const aCtx = aCanvas.getContext('2d', { willReadFrequently: true });
    if (aCtx) {
      aCtx.drawImage(source, 0, 0, aW, aH);
      const pixels = aCtx.getImageData(0, 0, aW, aH).data;
      const detected = detectSubjectBoundsFromPixels(pixels, aW, aH, 16);
      if (detected.trimmed) {
        cropBox = {
          x: Math.max(0, Math.floor(detected.x / aScale)),
          y: Math.max(0, Math.floor(detected.y / aScale)),
          width: Math.min(srcW, Math.ceil(detected.width / aScale)),
          height: Math.min(srcH, Math.ceil(detected.height / aScale)),
          trimmed: true,
        };
      }
    }
  }

  // Compute safe placement box using Padding (%)
  const padFrac = Math.max(0, Math.min(35, settings.paddingPct)) / 100;
  const innerW = Math.max(1, outW * (1 - padFrac * 2));
  const innerH = Math.max(1, outH * (1 - padFrac * 2));
  const fitScale = Math.min(innerW / Math.max(1, cropBox.width), innerH / Math.max(1, cropBox.height));
  const drawW = Math.max(1, Math.round(cropBox.width * fitScale));
  const drawH = Math.max(1, Math.round(cropBox.height * fitScale));
  const drawX = Math.round((outW - drawW) / 2);
  const liftOffset = settings.shadowStyle === 'elevated' ? Math.round(outH * 0.028) : 0;
  const drawY = Math.round((outH - drawH) / 2) - liftOffset;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas, trimmed: cropBox.trimmed };

  // Background fill (enforce #FFFFFF when required by Amazon/Noon or JPEG export)
  const mustBeOpaque = settings.outputFormat === 'image/jpeg';
  const effectiveTransparent =
    !settings.enforcePureWhite && !mustBeOpaque && settings.bgMode === 'transparent';
  const effectiveBgColor = settings.enforcePureWhite
    ? '#FFFFFF'
    : settings.bgMode === 'white'
      ? '#FFFFFF'
      : settings.bgColor || '#FFFFFF';

  if (!effectiveTransparent) {
    ctx.fillStyle = effectiveBgColor;
    ctx.fillRect(0, 0, outW, outH);
  }

  // Render realistic layered product shadow
  const strength = Math.max(0, Math.min(100, settings.shadowStrength)) / 100;
  if (settings.shadowStyle !== 'none' && strength > 0) {
    const baseY = drawY + drawH + (settings.shadowStyle === 'elevated' ? liftOffset * 0.95 : outH * 0.004);
    const rx = Math.max(12, drawW * (settings.shadowStyle === 'studio' ? 0.44 : settings.shadowStyle === 'elevated' ? 0.36 : 0.4));
    const ry = Math.max(6, Math.min(outH * 0.06, drawH * (settings.shadowStyle === 'studio' ? 0.07 : 0.055)));

    // Contact shadow ellipse
    ctx.save();
    ctx.translate(outW / 2, baseY);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx);
    const centerAlpha = (settings.shadowStyle === 'studio' ? 0.34 : settings.shadowStyle === 'elevated' ? 0.22 : 0.24) * strength;
    grad.addColorStop(0, `rgba(15, 23, 42, ${centerAlpha.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(15, 23, 42, ${(centerAlpha * 0.38).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Prepare subject on an offscreen canvas so brightness/contrast/sat/sharpen only touch the product
  const subjectCanvas = document.createElement('canvas');
  subjectCanvas.width = drawW;
  subjectCanvas.height = drawH;
  const sCtx = subjectCanvas.getContext('2d', { willReadFrequently: true });
  if (sCtx) {
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    const bPct = 100 + settings.brightness;
    const cPct = 100 + settings.contrast;
    const sPct = 100 + settings.saturation;
    sCtx.filter = `brightness(${bPct}%) contrast(${cPct}%) saturate(${sPct}%)`;
    sCtx.drawImage(
      source,
      cropBox.x,
      cropBox.y,
      cropBox.width,
      cropBox.height,
      0,
      0,
      drawW,
      drawH
    );
    sCtx.filter = 'none';

    // Apply subtle sharpen only if requested and canvas is reasonable
    if (settings.sharpen > 0 && drawW * drawH <= 4_600_000) {
      const imgData = sCtx.getImageData(0, 0, drawW, drawH);
      applyUnsharpLuminance(imgData, settings.sharpen);
      sCtx.putImageData(imgData, 0, 0);
    }

    // Add soft directional drop shadow behind non-rectangular alpha silhouettes
    ctx.save();
    if (settings.shadowStyle === 'studio' || settings.shadowStyle === 'elevated') {
      const alpha = (settings.shadowStyle === 'elevated' ? 0.24 : 0.16) * strength;
      ctx.shadowColor = `rgba(15, 23, 42, ${alpha.toFixed(3)})`;
      ctx.shadowBlur = Math.round(outW * (settings.shadowStyle === 'elevated' ? 0.045 : 0.025));
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(outH * (settings.shadowStyle === 'elevated' ? 0.028 : 0.012));
    }
    ctx.drawImage(subjectCanvas, drawX, drawY);
    ctx.restore();
  }

  return { canvas, trimmed: cropBox.trimmed };
}

export async function exportProductResult(
  source: HTMLImageElement,
  settings: StudioRenderSettings
): Promise<RenderedProductResult> {
  const { canvas, trimmed } = await renderProductFrame(source, settings);
  const quality = Math.max(0.4, Math.min(1, settings.quality / 100));
  const format: OutputFormat = settings.outputFormat;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Image export failed'));
      },
      format,
      format === 'image/png' ? undefined : quality
    );
  });

  const dataUrl = canvas.toDataURL(format, format === 'image/png' ? undefined : quality);
  return {
    blob,
    dataUrl,
    width: canvas.width,
    height: canvas.height,
    byteSize: blob.size,
    format,
    extension: getFormatExtension(format),
    trimmed,
  };
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image'));
    img.src = src;
  });
}

export interface DemoProductSeed {
  id: string;
  label: string;
  variantLabel: string;
  altText: string;
  originalBytes: number;
  dataUrl: string;
}

/**
 * Generates 3 crisp vector-styled product cutouts on transparent PNG canvases so users can
 * immediately test batch framing, shadows, pure-white marketplace compliance, ZIP & manifest export.
 */
export function generateDemoProductPack(): DemoProductSeed[] {
  const makeCanvas = (size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void): string => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) draw(ctx, size);
    return c.toDataURL('image/png');
  };

  // 1. Minimalist wireless studio headphones
  const headphones = makeCanvas(760, (ctx, s) => {
    ctx.translate(s / 2, s / 2 + 25);
    // Headband arch
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 48;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -10, 210, Math.PI * 1.08, Math.PI * -0.08, false);
    ctx.stroke();

    // Inner cushion highlight
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(0, -6, 186, Math.PI * 1.16, Math.PI * -0.16, false);
    ctx.stroke();

    // Metallic yokes
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(-200, -10);
    ctx.lineTo(-195, 90);
    ctx.moveTo(200, -10);
    ctx.lineTo(195, 90);
    ctx.stroke();

    // Left & right ear cups
    const drawCup = (x: number, rot: number) => {
      ctx.save();
      ctx.translate(x, 120);
      ctx.rotate(rot);
      const grad = ctx.createLinearGradient(-55, -90, 55, 90);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(0.5, '#0F172A');
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-62, -98, 124, 196, 56);
      ctx.fill();
      ctx.fillStyle = '#0B1120';
      ctx.beginPath();
      ctx.roundRect(-36, -82, 72, 164, 34);
      ctx.fill();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-52, -74, 104, 148, 44);
      ctx.stroke();
      ctx.restore();
    };
    drawCup(-160, 0.16);
    drawCup(160, -0.16);
  });

  // 2. Luxury amber skincare dropper bottle
  const bottle = makeCanvas(760, (ctx, s) => {
    ctx.translate(s / 2, s / 2 + 20);
    // Dropper bulb
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-38, -280, 76, 105, 36);
    ctx.fill();
    // Gold collar
    const collar = ctx.createLinearGradient(-64, -182, 64, -182);
    collar.addColorStop(0, '#A16207');
    collar.addColorStop(0.45, '#FDE68A');
    collar.addColorStop(1, '#713F12');
    ctx.fillStyle = collar;
    ctx.beginPath();
    ctx.roundRect(-58, -190, 116, 48, 10);
    ctx.fill();
    // Amber glass body
    const glass = ctx.createLinearGradient(-115, -135, 115, 210);
    glass.addColorStop(0, '#B45309');
    glass.addColorStop(0.35, '#78350F');
    glass.addColorStop(0.65, '#451A03');
    glass.addColorStop(1, '#92400E');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.roundRect(-118, -132, 236, 372, 42);
    ctx.fill();
    // Vertical specular glass highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.roundRect(-92, -104, 24, 316, 12);
    ctx.fill();
    // Minimal paper label
    ctx.fillStyle = '#FAF8F5';
    ctx.beginPath();
    ctx.roundRect(-112, -18, 224, 168, 8);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-72, 24, 144, 12);
    ctx.fillStyle = '#64748B';
    ctx.fillRect(-56, 52, 112, 7);
    ctx.fillRect(-40, 74, 80, 7);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-28, 112, 56, 6);
  });

  // 3. Matte ceramic specialty coffee mug
  const mug = makeCanvas(760, (ctx, s) => {
    ctx.translate(s / 2 - 20, s / 2 + 25);
    // Handle
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(135, 10, 96, -Math.PI * 0.48, Math.PI * 0.48, false);
    ctx.stroke();
    ctx.strokeStyle = '#14B8A6';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(135, 6, 106, -Math.PI * 0.36, Math.PI * 0.24, false);
    ctx.stroke();

    // Ceramic body
    const body = ctx.createLinearGradient(-155, -140, 155, 190);
    body.addColorStop(0, '#14B8A6');
    body.addColorStop(0.45, '#0F766E');
    body.addColorStop(1, '#115E59');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-155, -155, 310, 345, [18, 18, 56, 56]);
    ctx.fill();

    // Rim ellipse
    ctx.fillStyle = '#042F2E';
    ctx.beginPath();
    ctx.ellipse(0, -152, 154, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#99F6E4';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(0, -152, 150, 30, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle sheen band
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(-122, -108, 36, 250, 18);
    ctx.fill();
  });

  return [
    {
      id: 'demo-headphones',
      label: 'Studio Wireless Headphones',
      variantLabel: 'main',
      altText: 'Matte slate wireless studio headphones on clean product backdrop',
      originalBytes: 342 * 1024,
      dataUrl: headphones,
    },
    {
      id: 'demo-serum',
      label: 'Botanical Amber Serum',
      variantLabel: 'variant-2',
      altText: 'Amber glass botanical serum dropper bottle with minimal cream label',
      originalBytes: 288 * 1024,
      dataUrl: bottle,
    },
    {
      id: 'demo-mug',
      label: 'Ceramic Espresso Mug',
      variantLabel: 'variant-3',
      altText: 'Deep teal matte ceramic specialty coffee mug with rounded handle',
      originalBytes: 264 * 1024,
      dataUrl: mug,
    },
  ];
}
