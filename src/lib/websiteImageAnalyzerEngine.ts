import {
  extractImageRefsFromHtml,
  inferFormatFromUrlAndMime,
  type AuditedImageItem,
  type DiscoveredImageRef,
} from './siteImageAuditEngine.ts';

export type OutputTargetMode = 'auto' | 'webp' | 'jpeg';
export type HealthStatus = 'excellent' | 'moderate' | 'urgent';

export interface NetworkSpeedProfile {
  id: '3g' | '4g' | 'wifi';
  bps: number;
}

export const NETWORK_PROFILES: readonly NetworkSpeedProfile[] = [
  { id: '3g', bps: 1_600_000 }, // Slow 3G (~1.6 Mbps)
  { id: '4g', bps: 10_000_000 }, // Average 4G (~10 Mbps)
  { id: 'wifi', bps: 50_000_000 }, // Fast Wi-Fi (~50 Mbps)
] as const;

export interface SpeedProfileComparison {
  id: '3g' | '4g' | 'wifi';
  beforeSec: number;
  afterSec: number;
  savedSec: number;
  savedPct: number;
}

export interface AnalyzerImageRow {
  id: string;
  url: string;
  fileName: string;
  sourceKind: DiscoveredImageRef['sourceKind'] | 'url-list' | 'local' | 'demo';
  altText: string;
  hasAltAttribute: boolean;
  hasLazyLoading: boolean;
  hasExplicitDimensions: boolean;
  formatLabel: string;
  mimeType: string;
  width: number | null;
  height: number | null;
  originalBytes: number | null;
  optimizedBytes: number | null;
  optimizedFormat: 'webp' | 'jpg' | 'png' | 'svg' | 'original';
  optimizedMime: string;
  savedBytes: number;
  savedPct: number;
  isRealBenchmark: boolean;
  isModernFormat: boolean;
  issues: Array<'legacy-format' | 'oversized' | 'missing-lazy' | 'missing-dims' | 'missing-alt'>;
  previewUrl: string | null;
  optimizedBlob: Blob | null;
  fetchState: 'pending' | 'measured' | 'estimated' | 'error';
  fetchNote?: string;
}

export interface AnalyzerDashboardSummary {
  totalImages: number;
  measuredCount: number;
  totalOriginalBytes: number;
  totalOptimizedBytes: number;
  totalSavedBytes: number;
  savingsPct: number;
  performanceScore: number;
  healthStatus: HealthStatus;
  legacyCount: number;
  oversizedCount: number;
  missingAltCount: number;
  missingLazyCount: number;
  speeds: SpeedProfileComparison[];
}

export function safeDisplayUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('blob:') || /^data:image\/(png|jpeg|jpg|webp|gif|bmp);base64,/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeArchiveSegment(raw: string, fallback = 'image'): string {
  const cleaned = raw
    .replace(/\\/g, '/')
    .split('/')
    .pop() || fallback;
  const noExt = cleaned.replace(/\.[a-z0-9]{1,6}$/i, '');
  const safe = noExt
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return safe || fallback;
}

export function extractImageDisplayName(url: string, fallbackIndex = 1): string {
  if (!url) return `image-${fallbackIndex}`;
  if (url.startsWith('data:') || url.startsWith('blob:')) return `sample-image-${fallbackIndex}`;
  try {
    const parsed = new URL(url);
    const seg = parsed.pathname.split('/').filter(Boolean).pop();
    if (seg) {
      try {
        return decodeURIComponent(seg).slice(0, 64);
      } catch {
        return seg.slice(0, 64);
      }
    }
  } catch {
    const seg = url.split('/').filter(Boolean).pop();
    if (seg) return seg.slice(0, 64);
  }
  return `image-${fallbackIndex}`;
}

export function buildZipEntryFilename(
  rawUrl: string,
  index: number,
  ext: 'webp' | 'jpg' | 'png' | 'svg' | 'original'
): string {
  const safeExt = ext === 'original' ? 'webp' : ext;
  const base = sanitizeArchiveSegment(extractImageDisplayName(rawUrl, index + 1), `image-${index + 1}`);
  return `${String(index + 1).padStart(2, '0')}-${base}.${safeExt}`;
}

export function formatBytesReadable(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function computeLoadTimeSeconds(bytes: number, bps: number): number {
  if (!Number.isFinite(bytes) || bytes <= 0 || !Number.isFinite(bps) || bps <= 0) return 0;
  return Math.round(((bytes * 8) / bps) * 100) / 100;
}

export function computeSpeedComparisons(
  originalBytes: number,
  optimizedBytes: number
): SpeedProfileComparison[] {
  const orig = Math.max(0, Number.isFinite(originalBytes) ? originalBytes : 0);
  const opt = Math.max(0, Math.min(orig, Number.isFinite(optimizedBytes) ? optimizedBytes : orig));
  return NETWORK_PROFILES.map((profile) => {
    const beforeSec = computeLoadTimeSeconds(orig, profile.bps);
    const afterSec = computeLoadTimeSeconds(opt, profile.bps);
    const savedSec = Math.max(0, Math.round((beforeSec - afterSec) * 100) / 100);
    const savedPct = beforeSec > 0 ? Math.round((savedSec / beforeSec) * 100) : 0;
    return {
      id: profile.id,
      beforeSec,
      afterSec,
      savedSec,
      savedPct,
    };
  });
}

export function computeHealthStatus(score: number): HealthStatus {
  if (score >= 80) return 'excellent';
  if (score >= 55) return 'moderate';
  return 'urgent';
}

export function computeAnalyzerSummary(rows: AnalyzerImageRow[]): AnalyzerDashboardSummary {
  let measuredCount = 0;
  let totalOriginalBytes = 0;
  let totalOptimizedBytes = 0;
  let legacyCount = 0;
  let oversizedCount = 0;
  let missingAltCount = 0;
  let missingLazyCount = 0;

  for (const r of rows) {
    if (r.originalBytes !== null && r.originalBytes > 0) {
      if (r.isRealBenchmark) measuredCount += 1;
      totalOriginalBytes += r.originalBytes;
      totalOptimizedBytes += r.optimizedBytes !== null ? Math.min(r.originalBytes, r.optimizedBytes) : r.originalBytes;
    }
    if (r.issues.includes('legacy-format')) legacyCount += 1;
    if (r.issues.includes('oversized')) oversizedCount += 1;
    if (r.issues.includes('missing-alt')) missingAltCount += 1;
    if (r.issues.includes('missing-lazy')) missingLazyCount += 1;
  }

  const totalSavedBytes = Math.max(0, totalOriginalBytes - totalOptimizedBytes);
  const savingsPct = totalOriginalBytes > 0 ? Math.round((totalSavedBytes / totalOriginalBytes) * 100) : 0;

  const denom = Math.max(1, rows.length);
  const penalty =
    savingsPct * 0.45 +
    (oversizedCount / denom) * 24 +
    (legacyCount / denom) * 16 +
    (missingLazyCount / denom) * 9 +
    (missingAltCount / denom) * 6;
  const performanceScore = Math.max(5, Math.min(100, Math.round(100 - penalty)));

  return {
    totalImages: rows.length,
    measuredCount,
    totalOriginalBytes,
    totalOptimizedBytes,
    totalSavedBytes,
    savingsPct,
    performanceScore,
    healthStatus: computeHealthStatus(performanceScore),
    legacyCount,
    oversizedCount,
    missingAltCount,
    missingLazyCount,
    speeds: computeSpeedComparisons(totalOriginalBytes, totalOptimizedBytes),
  };
}

export function parseHtmlOrUrlList(input: string, baseUrl = 'https://example.com', limit = 30): DiscoveredImageRef[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  let safeBase = baseUrl.trim() || 'https://example.com';
  if (!/^https?:\/\//i.test(safeBase)) safeBase = `https://${safeBase}`;

  const fromHtml = extractImageRefsFromHtml(trimmed, safeBase, limit);
  const seen = new Set(fromHtml.map((r) => r.url));
  const combined: DiscoveredImageRef[] = [...fromHtml];

  // Also detect plain image URLs pasted line-by-line or space/comma-separated
  const urlMatches = trimmed.match(/https?:\/\/[^\s"'<>(),;]+/gi) || [];
  for (const raw of urlMatches) {
    if (combined.length >= limit) break;
    const clean = raw.replace(/[.,;!?)]+$/, '');
    if (seen.has(clean)) continue;
    const looksLikeImage =
      /\.(png|jpe?g|webp|avif|gif|bmp|svg|ico)(\?.*)?$/i.test(clean) ||
      /images\.unsplash\.com|cdn|upload|media|img/i.test(clean);
    if (!looksLikeImage && fromHtml.length > 0) continue;
    try {
      const parsed = new URL(clean);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      seen.add(parsed.toString());
      combined.push({
        url: parsed.toString(),
        sourceKind: 'img',
        altText: '',
        hasAltAttribute: false,
        hasLazyLoading: false,
        hasExplicitDimensions: false,
      });
    } catch {
      // Skip malformed tokens
    }
  }

  return combined;
}

export function convertAuditedItemToRow(item: AuditedImageItem, idx: number): AnalyzerImageRow {
  const fmt = item.formatLabel.toUpperCase();
  const estOpt = item.estimatedWebpBytes ?? item.sizeBytes;
  const saved = item.sizeBytes !== null && estOpt !== null ? Math.max(0, item.sizeBytes - estOpt) : 0;
  const savedPct = item.sizeBytes && item.sizeBytes > 0 ? Math.round((saved / item.sizeBytes) * 100) : 0;
  return {
    id: `img-${idx}-${sanitizeArchiveSegment(item.url, 'asset')}`,
    url: item.url,
    fileName: extractImageDisplayName(item.url, idx + 1),
    sourceKind: item.sourceKind,
    altText: item.altText,
    hasAltAttribute: item.hasAltAttribute,
    hasLazyLoading: item.hasLazyLoading,
    hasExplicitDimensions: item.hasExplicitDimensions,
    formatLabel: fmt,
    mimeType: item.mimeType,
    width: null,
    height: null,
    originalBytes: item.sizeBytes,
    optimizedBytes: estOpt,
    optimizedFormat: fmt === 'SVG' ? 'svg' : 'webp',
    optimizedMime: fmt === 'SVG' ? 'image/svg+xml' : 'image/webp',
    savedBytes: saved,
    savedPct,
    isRealBenchmark: false,
    isModernFormat: item.isModernFormat,
    issues: [...item.issues],
    previewUrl: safeDisplayUrl(item.url),
    optimizedBlob: null,
    fetchState: item.sizeKnown ? 'estimated' : 'pending',
  };
}

export function pickTargetFormatForCompression(
  sourceMime: string,
  webpBlob: Blob | null,
  jpgBlob: Blob | null,
  originalBytes: number,
  targetMode: OutputTargetMode
): { blob: Blob | null; format: 'webp' | 'jpg' | 'png' | 'original'; mime: string } {
  if (sourceMime.includes('svg')) {
    return { blob: null, format: 'original', mime: 'image/svg+xml' };
  }
  if (targetMode === 'webp' && webpBlob) {
    return { blob: webpBlob, format: 'webp', mime: 'image/webp' };
  }
  if (targetMode === 'jpeg' && jpgBlob) {
    return { blob: jpgBlob, format: 'jpg', mime: 'image/jpeg' };
  }
  // Auto: choose smallest real encoded output
  if (webpBlob && jpgBlob) {
    return webpBlob.size <= jpgBlob.size
      ? { blob: webpBlob, format: 'webp', mime: 'image/webp' }
      : { blob: jpgBlob, format: 'jpg', mime: 'image/jpeg' };
  }
  if (webpBlob) return { blob: webpBlob, format: 'webp', mime: 'image/webp' };
  if (jpgBlob) return { blob: jpgBlob, format: 'jpg', mime: 'image/jpeg' };
  return {
    blob: null,
    format: originalBytes > 0 ? 'original' : 'webp',
    mime: sourceMime || 'image/webp',
  };
}

function escapeCsvField(val: string): string {
  if (val.includes(',') || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function formatAnalyzerCsvReport(rows: AnalyzerImageRow[]): string {
  const header = [
    'File Name',
    'URL',
    'Original Format',
    'Dimensions',
    'Original Bytes',
    'Optimized Format',
    'Optimized Bytes',
    'Saved Bytes',
    'Saved %',
    'Measurement',
    'Issues',
  ].join(',');
  const lines = rows.map((r) =>
    [
      escapeCsvField(r.fileName),
      escapeCsvField(r.url),
      r.formatLabel,
      r.width && r.height ? `${r.width}x${r.height}` : 'unknown',
      r.originalBytes !== null ? String(r.originalBytes) : 'unknown',
      r.optimizedFormat.toUpperCase(),
      r.optimizedBytes !== null ? String(r.optimizedBytes) : 'unknown',
      String(r.savedBytes),
      `${r.savedPct}%`,
      r.isRealBenchmark ? 'Real Browser Benchmark' : 'Format Heuristic',
      escapeCsvField(r.issues.join(' | ')),
    ].join(',')
  );
  return [header, ...lines].join('\n');
}

export async function benchmarkImageDataUrl(
  dataUrl: string,
  originalBytes: number,
  sourceMime: string,
  targetMode: OutputTargetMode,
  webpQuality = 0.8,
  jpegQuality = 0.82
): Promise<{
  width: number;
  height: number;
  webpBlob: Blob | null;
  jpgBlob: Blob | null;
  chosen: { blob: Blob | null; format: 'webp' | 'jpg' | 'png' | 'original'; mime: string };
} | null> {
  if (typeof Image === 'undefined' || typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      try {
        const w = img.naturalWidth || 1;
        const h = img.naturalHeight || 1;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        const webpBlob = await new Promise<Blob | null>((res) =>
          canvas.toBlob((b) => res(b), 'image/webp', webpQuality)
        );
        // White backdrop for JPEG to avoid black transparency
        const jpgCanvas = document.createElement('canvas');
        jpgCanvas.width = w;
        jpgCanvas.height = h;
        const jCtx = jpgCanvas.getContext('2d');
        if (jCtx) {
          jCtx.fillStyle = '#ffffff';
          jCtx.fillRect(0, 0, w, h);
          jCtx.drawImage(img, 0, 0, w, h);
        }
        const jpgBlob = await new Promise<Blob | null>((res) =>
          (jCtx ? jpgCanvas : canvas).toBlob((b) => res(b), 'image/jpeg', jpegQuality)
        );

        const chosen = pickTargetFormatForCompression(sourceMime, webpBlob, jpgBlob, originalBytes, targetMode);
        resolve({ width: w, height: h, webpBlob, jpgBlob, chosen });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export async function generateSampleAuditFiles(): Promise<
  Array<{
    file: File;
    label: string;
    hasAlt: boolean;
    hasLazy: boolean;
    hasDims: boolean;
    sourceKind: 'img' | 'og-image' | 'css-bg';
  }>
> {
  const specs = [
    {
      name: 'hero-banner-uncompressed.png',
      mime: 'image/png' as const,
      w: 1600,
      h: 900,
      c1: '#1e1b4b',
      c2: '#0284c7',
      c3: '#c026d3',
      title: 'HERO BANNER 1600×900',
      subtitle: 'Heavy unoptimized PNG — Ideal for WebP',
      hasAlt: false,
      hasLazy: false,
      hasDims: false,
      sourceKind: 'img' as const,
      noise: true,
    },
    {
      name: 'product-showcase-card.jpg',
      mime: 'image/jpeg' as const,
      w: 1200,
      h: 1200,
      c1: '#0f172a',
      c2: '#ea580c',
      c3: '#fbbf24',
      title: 'PRODUCT PHOTO',
      subtitle: '1200×1200 Legacy JPEG',
      hasAlt: true,
      hasLazy: false,
      hasDims: true,
      sourceKind: 'img' as const,
      noise: true,
    },
    {
      name: 'blog-feature-cover.png',
      mime: 'image/png' as const,
      w: 1280,
      h: 720,
      c1: '#064e3b',
      c2: '#0d9488',
      c3: '#38bdf8',
      title: 'OG:IMAGE COVER',
      subtitle: 'Social Preview Asset (PNG)',
      hasAlt: true,
      hasLazy: true,
      hasDims: true,
      sourceKind: 'og-image' as const,
      noise: false,
    },
    {
      name: 'section-background.jpg',
      mime: 'image/jpeg' as const,
      w: 1440,
      h: 810,
      c1: '#312e81',
      c2: '#be185d',
      c3: '#f43f5e',
      title: 'CSS BACKGROUND',
      subtitle: 'Full-width hero texture',
      hasAlt: true,
      hasLazy: false,
      hasDims: true,
      sourceKind: 'css-bg' as const,
      noise: true,
    },
    {
      name: 'author-avatar-modern.webp',
      mime: 'image/webp' as const,
      w: 480,
      h: 480,
      c1: '#18181b',
      c2: '#6366f1',
      c3: '#22d3ee',
      title: 'MODERN WEBP',
      subtitle: 'Already optimized',
      hasAlt: true,
      hasLazy: true,
      hasDims: true,
      sourceKind: 'img' as const,
      noise: false,
    },
  ];

  const out: Array<{
    file: File;
    label: string;
    hasAlt: boolean;
    hasLazy: boolean;
    hasDims: boolean;
    sourceKind: 'img' | 'og-image' | 'css-bg';
  }> = [];

  for (const s of specs) {
    const canvas = document.createElement('canvas');
    canvas.width = s.w;
    canvas.height = s.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    const grad = ctx.createLinearGradient(0, 0, s.w, s.h);
    grad.addColorStop(0, s.c1);
    grad.addColorStop(0.55, s.c2);
    grad.addColorStop(1, s.c3);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s.w, s.h);

    // Rich photographic-like circles & soft shapes so PNG/JPG compress authentically
    for (let i = 0; i < 28; i++) {
      const rx = ((i * 173 + 91) % s.w);
      const ry = ((i * 257 + 63) % s.h);
      const rr = 40 + (i % 6) * 38;
      ctx.beginPath();
      ctx.arc(rx, ry, rr, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.04 + (i % 5) * 0.025})`;
      ctx.fill();
    }

    if (s.noise) {
      const imgData = ctx.getImageData(0, 0, s.w, s.h);
      const data = imgData.data;
      // Deterministic subtle film grain so PNG starts genuinely large vs WebP
      let seed = 1337 + s.w;
      for (let i = 0; i < data.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const delta = ((seed >>> 24) & 31) - 15;
        data[i] = Math.max(0, Math.min(255, data[i] + delta));
        data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + delta));
        data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + delta));
      }
      ctx.putImageData(imgData, 0, 0);
    }

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `bold ${Math.round(Math.min(s.w, s.h) * 0.085)}px sans-serif`;
    ctx.fillText(s.title, s.w / 2, s.h / 2 - 22);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `600 ${Math.round(Math.min(s.w, s.h) * 0.04)}px monospace`;
    ctx.fillText(s.subtitle, s.w / 2, s.h / 2 + 34);

    const quality = s.mime === 'image/jpeg' ? 0.96 : s.mime === 'image/webp' ? 0.78 : undefined;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), s.mime, quality)
    );
    if (!blob) continue;

    out.push({
      file: new File([blob], s.name, { type: s.mime }),
      label: s.name,
      hasAlt: s.hasAlt,
      hasLazy: s.hasLazy,
      hasDims: s.hasDims,
      sourceKind: s.sourceKind,
    });
  }

  return out;
}

export function buildLocalRowFromInferred(
  ref: DiscoveredImageRef,
  idx: number
): AnalyzerImageRow {
  const inferred = inferFormatFromUrlAndMime(ref.url);
  const fmt = inferred.formatLabel.toUpperCase();
  const isModern = fmt === 'WEBP' || fmt === 'AVIF' || fmt === 'SVG';
  const issues: AnalyzerImageRow['issues'] = [];
  if (!isModern && fmt !== 'ICO') issues.push('legacy-format');
  if (ref.sourceKind === 'img' && !ref.hasLazyLoading) issues.push('missing-lazy');
  if (ref.sourceKind === 'img' && !ref.hasExplicitDimensions) issues.push('missing-dims');
  if (ref.sourceKind === 'img' && !ref.hasAltAttribute) issues.push('missing-alt');

  return {
    id: `html-${idx}-${sanitizeArchiveSegment(ref.url, 'img')}`,
    url: ref.url,
    fileName: extractImageDisplayName(ref.url, idx + 1),
    sourceKind: ref.sourceKind,
    altText: ref.altText,
    hasAltAttribute: ref.hasAltAttribute,
    hasLazyLoading: ref.hasLazyLoading,
    hasExplicitDimensions: ref.hasExplicitDimensions,
    formatLabel: fmt,
    mimeType: inferred.mimeType,
    width: null,
    height: null,
    originalBytes: null,
    optimizedBytes: null,
    optimizedFormat: fmt === 'SVG' ? 'svg' : 'webp',
    optimizedMime: fmt === 'SVG' ? 'image/svg+xml' : 'image/webp',
    savedBytes: 0,
    savedPct: 0,
    isRealBenchmark: false,
    isModernFormat: isModern,
    issues,
    previewUrl: safeDisplayUrl(ref.url),
    optimizedBlob: null,
    fetchState: 'pending',
  };
}
