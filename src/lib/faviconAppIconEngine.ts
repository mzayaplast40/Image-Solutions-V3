import JSZip from 'jszip';
import { encodePngBlobsToIco } from './imageCodecBinary.ts';
import {
  computeContainSquareRect,
  FAVICON_ICON_SPECS,
  generateFaviconHtmlSnippet,
  generateWebManifestJson,
} from './faviconGeneratorEngine.ts';

export type IconBgType = 'transparent' | 'solid' | 'gradient';
export type IconShapeMask = 'square' | 'rounded' | 'circle';

export interface FaviconDesignConfig {
  bgType: IconBgType;
  bgColor: string;
  gradientEnd: string;
  gradientAngle: number; // degrees
  shape: IconShapeMask;
  cornerRadiusPct: number; // 0..50 (used for rounded)
  paddingPct: number; // 0..35
  appName: string;
  shortName: string;
  themeColor: string;
  manifestBgColor: string;
  basePath: string;
  displayMode: 'standalone' | 'minimal-ui' | 'browser' | 'fullscreen';
}

export interface GeneratedIconAsset {
  size: number;
  fileName: string;
  labelAr: string;
  labelEn: string;
  purposeAr: string;
  purposeEn: string;
  blob: Blob;
  dataUrl: string;
}

export interface GeneratedFaviconPack {
  icons: GeneratedIconAsset[];
  icoBlob: Blob;
  manifestJson: string;
  htmlSnippet: string;
}

export const DEFAULT_FAVICON_CONFIG: FaviconDesignConfig = {
  bgType: 'gradient',
  bgColor: '#4f46e5',
  gradientEnd: '#0ea5e9',
  gradientAngle: 135,
  shape: 'rounded',
  cornerRadiusPct: 22,
  paddingPct: 14,
  appName: 'Brand Studio',
  shortName: 'Brand',
  themeColor: '#4f46e5',
  manifestBgColor: '#0f172a',
  basePath: '/',
  displayMode: 'standalone',
};

function traceShapePath(
  ctx: CanvasRenderingContext2D,
  size: number,
  shape: IconShapeMask,
  cornerRadiusPct: number
) {
  ctx.beginPath();
  if (shape === 'circle') {
    const r = size / 2;
    ctx.arc(r, r, r, 0, Math.PI * 2);
  } else if (shape === 'rounded') {
    const r = Math.min(size / 2, (size * Math.max(0, Math.min(50, cornerRadiusPct))) / 100);
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
  } else {
    ctx.rect(0, 0, size, size);
  }
  ctx.closePath();
}

export function drawIconToCanvas(
  canvas: HTMLCanvasElement,
  source: HTMLImageElement | HTMLCanvasElement,
  size: number,
  config: FaviconDesignConfig,
  options: { showSafeZone?: boolean } = {}
): void {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, size, size);
  ctx.save();

  traceShapePath(ctx, size, config.shape, config.cornerRadiusPct);
  ctx.clip();

  if (config.bgType === 'solid') {
    ctx.fillStyle = config.bgColor;
    ctx.fillRect(0, 0, size, size);
  } else if (config.bgType === 'gradient') {
    const rad = (config.gradientAngle * Math.PI) / 180;
    const cx = size / 2;
    const cy = size / 2;
    const dx = Math.cos(rad) * cx;
    const dy = Math.sin(rad) * cy;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, config.bgColor);
    grad.addColorStop(1, config.gradientEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const srcW = source instanceof HTMLImageElement ? source.naturalWidth || source.width : source.width;
  const srcH = source instanceof HTMLImageElement ? source.naturalHeight || source.height : source.height;
  const rect = computeContainSquareRect(srcW, srcH, size, config.paddingPct);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height);
  ctx.restore();

  if (options.showSafeZone) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1.5, size * 0.008);
    ctx.setLineDash([Math.max(4, size * 0.02), Math.max(4, size * 0.02)]);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

export function createSampleLogoCanvas(text = 'B'): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.clearRect(0, 0, 512, 512);

  // Geometric crisp emblem
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.moveTo(256, 128);
  ctx.lineTo(368, 256);
  ctx.lineTo(256, 384);
  ctx.lineTo(144, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 132px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 2).toUpperCase() || 'B', 256, 264);
  return c;
}

export function buildCustomManifestJson(config: FaviconDesignConfig): string {
  const base = generateWebManifestJson({
    appName: config.appName,
    shortName: config.shortName,
    themeColor: config.themeColor,
    backgroundColor: config.manifestBgColor,
    basePath: config.basePath,
  });
  try {
    const parsed = JSON.parse(base) as Record<string, unknown>;
    parsed.display = config.displayMode;
    parsed.icons = [
      {
        src: `${config.basePath.endsWith('/') ? config.basePath : `${config.basePath}/`}android-chrome-192x192.png`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: `${config.basePath.endsWith('/') ? config.basePath : `${config.basePath}/`}android-chrome-512x512.png`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ];
    return JSON.stringify(parsed, null, 2);
  } catch {
    return base;
  }
}

export async function generateFullFaviconPack(
  source: HTMLImageElement | HTMLCanvasElement,
  config: FaviconDesignConfig
): Promise<GeneratedFaviconPack> {
  const icons: GeneratedIconAsset[] = [];
  const icoInputs: Array<{ size: number; pngBytes: Uint8Array }> = [];

  for (const spec of FAVICON_ICON_SPECS) {
    const canvas = document.createElement('canvas');
    drawIconToCanvas(canvas, source, spec.size, config);
    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
    });
    if (spec.size === 16 || spec.size === 32 || spec.size === 48) {
      icoInputs.push({
        size: spec.size,
        pngBytes: new Uint8Array(await blob.arrayBuffer()),
      });
    }
    icons.push({
      size: spec.size,
      fileName: spec.fileName,
      labelAr: spec.labelAr,
      labelEn: spec.labelEn,
      purposeAr: spec.purposeAr,
      purposeEn: spec.purposeEn,
      blob,
      dataUrl,
    });
  }

  const icoBytes = encodePngBlobsToIco(icoInputs);
  const icoBlob = new Blob([icoBytes.slice()], { type: 'image/x-icon' });
  const manifestJson = buildCustomManifestJson(config);
  const htmlSnippet = generateFaviconHtmlSnippet({
    appName: config.appName,
    themeColor: config.themeColor,
    basePath: config.basePath,
    includeManifest: true,
  });

  return { icons, icoBlob, manifestJson, htmlSnippet };
}

export async function buildFaviconPackZipBlob(pack: GeneratedFaviconPack): Promise<Blob> {
  const zip = new JSZip();
  for (const icon of pack.icons) {
    zip.file(icon.fileName, icon.blob);
  }
  zip.file('favicon.ico', pack.icoBlob);
  zip.file('site.webmanifest', pack.manifestJson);
  zip.file('favicon-snippet.html', pack.htmlSnippet);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
