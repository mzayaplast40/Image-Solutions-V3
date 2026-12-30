import type {
  AnonymizerExportFormat,
  DetectionSummary,
  OcrWordBox,
  RedactionBox,
  RedactionKind,
  RedactionReportPayload,
} from './anonymizerTypes.ts';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

let boxSeq = 0;

export function makeBoxId(prefix: string): string {
  boxSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${boxSeq}`;
}

export function computeBoxIoU(a: Pick<RedactionBox, 'x' | 'y' | 'width' | 'height'>, b: Pick<RedactionBox, 'x' | 'y' | 'width' | 'height'>): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Deduplicates overlapping detections keeping highest-confidence boxes.
 */
export function mergeAndDedupeBoxes(boxes: RedactionBox[], iouThreshold = 0.35): RedactionBox[] {
  const sorted = [...boxes].sort((a, b) => b.confidence - a.confidence);
  const kept: RedactionBox[] = [];
  for (const candidate of sorted) {
    const duplicate = kept.some(
      (k) => k.kind === candidate.kind && computeBoxIoU(k, candidate) >= iouThreshold
    );
    if (!duplicate) {
      kept.push(candidate);
    }
  }
  return kept;
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  // Dual-space YCbCr + RGB screening covering light, medium, tan, olive, and deep skin tones
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  if (y < 42 || y > 248) return false;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const ycbcrMatch = cb >= 77 && cb <= 130 && cr >= 132 && cr <= 178;
  if (!ycbcrMatch) return false;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  return maxC - minC >= 16 && r >= g * 0.92 && r > b;
}

interface ComponentStats {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  count: number;
}

function extractConnectedComponents(
  mask: Uint8Array,
  w: number,
  h: number,
  minPixels: number
): ComponentStats[] {
  const visited = new Uint8Array(w * h);
  const results: ComponentStats[] = [];
  const stack = new Int32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x;
      if (mask[start] === 0 || visited[start] === 1) continue;

      let sp = 0;
      stack[sp++] = start;
      visited[start] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;

      while (sp > 0) {
        const idx = stack[--sp];
        const cy = Math.floor(idx / w);
        const cx = idx - cy * w;
        count++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx > 0) {
          const n = idx - 1;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            stack[sp++] = n;
          }
        }
        if (cx < w - 1) {
          const n = idx + 1;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            stack[sp++] = n;
          }
        }
        if (cy > 0) {
          const n = idx - w;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            stack[sp++] = n;
          }
        }
        if (cy < h - 1) {
          const n = idx + w;
          if (mask[n] && !visited[n]) {
            visited[n] = 1;
            stack[sp++] = n;
          }
        }
      }

      if (count >= minPixels) {
        results.push({ minX, maxX, minY, maxY, count });
      }
    }
  }
  return results;
}

/**
 * Downsamples RGBA buffer into a clean grid for fast Worker detection.
 */
function downsampleRgba(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  maxDim: number
): { data: Uint8ClampedArray; w: number; h: number; scaleX: number; scaleY: number } {
  const longest = Math.max(srcW, srcH);
  if (longest <= maxDim) {
    return { data: rgba, w: srcW, h: srcH, scaleX: 1, scaleY: 1 };
  }
  const ratio = maxDim / longest;
  const w = Math.max(16, Math.round(srcW * ratio));
  const h = Math.max(16, Math.round(srcH * ratio));
  const out = new Uint8ClampedArray(w * h * 4);
  const scaleX = srcW / w;
  const scaleY = srcH / h;

  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor(y * scaleY));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor(x * scaleX));
      const si = (sy * srcW + sx) * 4;
      const di = (y * w + x) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return { data: out, w, h, scaleX, scaleY };
}

function morphErode(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (
        mask[idx] &&
        mask[idx - 1] &&
        mask[idx + 1] &&
        mask[idx - w] &&
        mask[idx + w]
      ) {
        out[idx] = 1;
      }
    }
  }
  return out;
}

function morphDilate(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (
        mask[idx] ||
        mask[idx - 1] ||
        mask[idx + 1] ||
        mask[idx - w] ||
        mask[idx + w]
      ) {
        out[idx] = 1;
      }
    }
  }
  return out;
}

/**
 * Lightweight on-device face heuristic used automatically when the native browser FaceDetector API
 * is unavailable (100% offline, zero CDN downloads). Combines dual-space YCbCr+RGB skin segmentation
 * with morphological cleanup, aspect-ratio gating, and facial feature contrast validation.
 */
export function detectFacesHeuristic(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): RedactionBox[] {
  const { data, w, h, scaleX, scaleY } = downsampleRgba(rgba, srcW, srcH, 240);
  const rawMask = new Uint8Array(w * h);
  const luma = new Float32Array(w * h);

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];
    luma[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (a >= 128 && isSkinPixel(r, g, b)) {
      rawMask[i] = 1;
    }
  }

  // Clean stray single-pixel noise then close small eye/mouth holes
  const cleaned = morphDilate(morphErode(rawMask, w, h), w, h);
  const minArea = Math.max(120, Math.round(w * h * 0.008));
  const comps = extractConnectedComponents(cleaned, w, h, minArea);

  const boxes: RedactionBox[] = [];
  for (const c of comps) {
    const bw = c.maxX - c.minX + 1;
    const bh = c.maxY - c.minY + 1;
    if (bw < 12 || bh < 14) continue;
    const aspect = bw / bh;
    if (aspect < 0.52 || aspect > 1.38) continue;

    const fillRatio = c.count / (bw * bh);
    if (fillRatio < 0.42 || fillRatio > 0.96) continue;

    // Verify internal luminance variance (distinguishes faces with eyes/mouth from flat orange/tan walls)
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    let darkCount = 0;
    const eyeBandStart = c.minY + Math.floor(bh * 0.18);
    const eyeBandEnd = c.minY + Math.floor(bh * 0.55);
    let eyeBandSum = 0;
    let eyeBandN = 0;

    for (let y = c.minY; y <= c.maxY; y++) {
      for (let x = c.minX; x <= c.maxX; x++) {
        const l = luma[y * w + x];
        sum += l;
        sumSq += l * l;
        n++;
        if (l < 85) darkCount++;
        if (y >= eyeBandStart && y <= eyeBandEnd) {
          eyeBandSum += l;
          eyeBandN++;
        }
      }
    }

    const mean = sum / Math.max(1, n);
    const std = Math.sqrt(Math.max(0, sumSq / Math.max(1, n) - mean * mean));
    const darkFrac = darkCount / Math.max(1, n);
    const eyeMean = eyeBandSum / Math.max(1, eyeBandN);
    const eyeDrop = Math.max(0, mean - eyeMean);

    // Require genuine tonal structure inside candidate face region
    if (std < 14) continue;
    const confidence = clamp(
      0.42 +
        Math.min(0.28, (std - 12) / 90) +
        Math.min(0.18, eyeDrop / 45) +
        (darkFrac > 0.03 ? 0.1 : 0) -
        Math.abs(aspect - 0.82) * 0.2,
      0.45,
      0.92
    );

    boxes.push({
      id: makeBoxId('face'),
      kind: 'face',
      x: Math.round(c.minX * scaleX),
      y: Math.round(c.minY * scaleY),
      width: Math.round(bw * scaleX),
      height: Math.round(bh * scaleY),
      confidence,
      protected: false,
      label: `Face ${boxes.length + 1}`,
      source: 'heuristic-face',
    });
  }

  return mergeAndDedupeBoxes(boxes, 0.35);
}

/**
 * Heuristic license-plate detector targeting high-contrast horizontal rectangular regions
 * with aspect ratios between 2.0:1 and 5.2:1 and dense vertical character-stroke edges.
 */
export function detectPlatesHeuristic(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number
): RedactionBox[] {
  const { data, w, h, scaleX, scaleY } = downsampleRgba(rgba, srcW, srcH, 360);
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    gray[i] = 0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2];
  }

  // Horizontal Sobel derivative captures dense vertical strokes inside license plates
  const edgeMask = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx =
        Math.abs(
          gray[(y - 1) * w + (x + 1)] +
            2 * gray[y * w + (x + 1)] +
            gray[(y + 1) * w + (x + 1)] -
            (gray[(y - 1) * w + (x - 1)] +
              2 * gray[y * w + (x - 1)] +
              gray[(y + 1) * w + (x - 1)])
        ) / 4;
      if (gx > 34) {
        edgeMask[y * w + x] = 1;
      }
    }
  }

  // Horizontal morphological closing merges individual plate glyphs into solid rectangle bands
  const closed = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      let count = 0;
      const x0 = Math.max(0, x - 4);
      const x1 = Math.min(w - 1, x + 4);
      for (let kx = x0; kx <= x1; kx++) {
        if (edgeMask[rowOff + kx]) count++;
      }
      if (count >= 2) {
        closed[rowOff + x] = 1;
      }
    }
  }

  const comps = extractConnectedComponents(closed, w, h, Math.max(85, Math.round(w * h * 0.0022)));
  const boxes: RedactionBox[] = [];

  for (const c of comps) {
    const bw = c.maxX - c.minX + 1;
    const bh = c.maxY - c.minY + 1;
    if (bw < 28 || bh < 9 || bw > w * 0.72 || bh > h * 0.25) continue;
    const aspect = bw / bh;
    if (aspect < 1.95 || aspect > 5.4) continue;

    const fillRatio = c.count / (bw * bh);
    if (fillRatio < 0.48) continue;

    // Count horizontal contrast transitions across mid-row (plates have dense character glyphs)
    let transitions = 0;
    let brightPixels = 0;
    let sampleCount = 0;
    const yMid = Math.floor((c.minY + c.maxY) * 0.5);
    const sampleRows = [
      clamp(yMid - Math.floor(bh * 0.2), c.minY, c.maxY),
      yMid,
      clamp(yMid + Math.floor(bh * 0.2), c.minY, c.maxY),
    ];

    let minG = 255;
    let maxG = 0;
    for (const ry of sampleRows) {
      let prev = gray[ry * w + c.minX];
      for (let x = c.minX + 1; x <= c.maxX; x++) {
        const cur = gray[ry * w + x];
        if (cur < minG) minG = cur;
        if (cur > maxG) maxG = cur;
        if (cur > 145) brightPixels++;
        if (Math.abs(cur - prev) > 38) transitions++;
        prev = cur;
        sampleCount++;
      }
    }

    const contrastRange = maxG - minG;
    const avgRowTransitions = transitions / sampleRows.length;
    const brightRatio = brightPixels / Math.max(1, sampleCount);

    if (contrastRange < 75 || avgRowTransitions < 5 || brightRatio < 0.12) continue;

    const conf = clamp(
      0.45 +
        Math.min(0.25, (avgRowTransitions - 4) / 20) +
        Math.min(0.18, (contrastRange - 65) / 220) -
        Math.abs(aspect - 3.4) * 0.04,
      0.45,
      0.9
    );

    boxes.push({
      id: makeBoxId('plate'),
      kind: 'plate',
      x: Math.round(c.minX * scaleX),
      y: Math.round(c.minY * scaleY),
      width: Math.round(bw * scaleX),
      height: Math.round(bh * scaleY),
      confidence: conf,
      protected: false,
      label: `Plate ${boxes.length + 1}`,
      source: 'heuristic-plate',
    });
  }

  return mergeAndDedupeBoxes(boxes, 0.3);
}

const ARABIC_INDIC_MAP: Record<string, string> = {
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

function normalizeDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (d) => ARABIC_INDIC_MAP[d] ?? d);
}

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i;
const PHONE_RE = /(?:\+?\d[\d\s\-().]{6,17}\d)/;
const PLATE_CODE_RE = /^(?=.*[A-Za-z\u0621-\u064A])(?=.*\d)[A-Za-z0-9\u0621-\u064A-]{4,10}$/;

/**
 * Classifies an OCR token or grouped text snippet into email, phone, or plate-like string.
 */
export function classifySensitiveText(raw: string): 'email' | 'phone' | 'plate' | null {
  const cleaned = normalizeDigits(raw.trim());
  if (cleaned.length < 4) return null;
  if (EMAIL_RE.test(cleaned)) return 'email';
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (PHONE_RE.test(cleaned) && digitsOnly.length >= 7 && digitsOnly.length <= 15) {
    // Exclude plain years or tiny codes with no separators unless 8+ digits
    if (digitsOnly.length >= 8 || /[\s\-()+]/.test(cleaned)) {
      return 'phone';
    }
  }
  const compact = cleaned.replace(/[\s]+/g, '');
  if (PLATE_CODE_RE.test(compact)) {
    return 'plate';
  }
  return null;
}

/**
 * Scans OCR word bounding boxes (including adjacent pairs for spaced phones / license plates)
 * and emits privacy redaction boxes.
 */
export function extractSensitiveBoxesFromOcrWords(words: readonly OcrWordBox[]): RedactionBox[] {
  const out: RedactionBox[] = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const text = (w.text || '').trim();
    if (!text) continue;

    const kind = classifySensitiveText(text);
    if (kind) {
      out.push({
        id: makeBoxId(kind),
        kind,
        x: Math.round(w.bbox.x0),
        y: Math.round(w.bbox.y0),
        width: Math.max(8, Math.round(w.bbox.x1 - w.bbox.x0)),
        height: Math.max(8, Math.round(w.bbox.y1 - w.bbox.y0)),
        confidence: clamp((w.confidence || 65) / 100, 0.5, 0.99),
        protected: false,
        label: kind === 'email' ? 'Email' : kind === 'phone' ? 'Phone' : 'Plate (OCR)',
        source: 'ocr',
      });
      continue;
    }

    // Check 2-word and 3-word inline sequences (e.g. "ABC 1234" or "+1 555 0199")
    for (let span = 2; span <= 3 && i + span <= words.length; span++) {
      const slice = words.slice(i, i + span);
      const first = slice[0];
      const last = slice[slice.length - 1];
      const lineMidY = (first.bbox.y0 + first.bbox.y1) * 0.5;
      const avgH = Math.max(8, first.bbox.y1 - first.bbox.y0);
      const sameLine = slice.every(
        (tok) => Math.abs((tok.bbox.y0 + tok.bbox.y1) * 0.5 - lineMidY) < avgH * 0.75
      );
      const closeX = slice.every((tok, idx) => {
        if (idx === 0) return true;
        return tok.bbox.x0 - slice[idx - 1].bbox.x1 < avgH * 2.5;
      });
      if (!sameLine || !closeX) continue;

      const joined = slice.map((tok) => tok.text.trim()).join(' ');
      const groupKind = classifySensitiveText(joined);
      if (groupKind) {
        const x0 = Math.min(...slice.map((t) => t.bbox.x0));
        const y0 = Math.min(...slice.map((t) => t.bbox.y0));
        const x1 = Math.max(...slice.map((t) => t.bbox.x1));
        const y1 = Math.max(...slice.map((t) => t.bbox.y1));
        out.push({
          id: makeBoxId(groupKind),
          kind: groupKind,
          x: Math.round(x0),
          y: Math.round(y0),
          width: Math.max(10, Math.round(x1 - x0)),
          height: Math.max(10, Math.round(y1 - y0)),
          confidence: clamp(
            slice.reduce((acc, t) => acc + (t.confidence || 65), 0) / (slice.length * 100),
            0.5,
            0.98
          ),
          protected: false,
          label:
            groupKind === 'email'
              ? 'Email'
              : groupKind === 'phone'
              ? 'Phone'
              : 'Plate (OCR)',
          source: 'ocr',
        });
        i += span - 1;
        void last;
        break;
      }
    }
  }

  return mergeAndDedupeBoxes(out, 0.35);
}

export function summarizeRedactionBoxes(
  boxes: readonly RedactionBox[],
  engineUsed: string,
  usedOcr: boolean
): DetectionSummary {
  const byKind: Record<RedactionKind, number> = {
    face: 0,
    plate: 0,
    phone: 0,
    email: 0,
    manual: 0,
  };
  let activeRedactions = 0;
  let protectedCount = 0;
  for (const b of boxes) {
    byKind[b.kind] += 1;
    if (b.protected) protectedCount += 1;
    else activeRedactions += 1;
  }
  return {
    totalDetected: boxes.length,
    activeRedactions,
    protectedCount,
    byKind,
    engineUsed,
    usedOcr,
  };
}

export function buildRedactionReportPayload(params: {
  boxes: readonly RedactionBox[];
  width: number;
  height: number;
  exportFormat: AnonymizerExportFormat;
  redactionStyle: RedactionReportPayload['redactionStyle'];
  exifMetadataStripped: boolean;
  exifFieldsRemovedCount: number;
}): RedactionReportPayload {
  const summary = summarizeRedactionBoxes(params.boxes, 'local', false);
  return {
    generatedAt: new Date().toISOString(),
    imageWidth: params.width,
    imageHeight: params.height,
    exportFormat: params.exportFormat,
    redactionStyle: params.redactionStyle,
    exifMetadataStripped: params.exifMetadataStripped,
    exifFieldsRemovedCount: params.exifFieldsRemovedCount,
    counts: {
      totalDetected: summary.totalDetected,
      totalRedacted: summary.activeRedactions,
      totalProtected: summary.protectedCount,
      byKind: summary.byKind,
    },
    weakBlurWarningShown:
      params.redactionStyle === 'blur' || params.redactionStyle === 'pixelate',
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildRedactionReportJson(payload: RedactionReportPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function buildRedactionReportHtml(
  payload: RedactionReportPayload,
  labels: {
    title: string;
    privacyNote: string;
    summaryHeading: string;
    kindHeading: string;
    dir: 'rtl' | 'ltr';
    generatedLabel: string;
    dimensionsLabel: string;
    styleLabel: string;
    exifLabel: string;
    totalRedactedLabel: string;
    totalProtectedLabel: string;
    kindLabels: Record<RedactionKind, string>;
    blurWarning: string;
  }
): string {
  const rows = (Object.keys(payload.counts.byKind) as RedactionKind[])
    .map(
      (k) =>
        `<tr><td>${escapeHtml(labels.kindLabels[k])}</td><td style="text-align:end;font-variant-numeric:tabular-nums">${payload.counts.byKind[k]}</td></tr>`
    )
    .join('\n');

  const warnBlock = payload.weakBlurWarningShown
    ? `<p style="padding:10px 12px;border:1px solid #d97706;background:#fef3c7;color:#78350f;border-radius:8px;font-size:13px">${escapeHtml(labels.blurWarning)}</p>`
    : '';

  return `<!doctype html>
<html lang="${labels.dir === 'rtl' ? 'ar' : 'en'}" dir="${labels.dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(labels.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 720px; margin: 32px auto; padding: 0 20px; color: #0f172a; line-height: 1.5; }
  h1 { font-size: 22px; margin-bottom: 6px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; }
  th, td { border: 1px solid #e2e8f0; padding: 8px 12px; text-align: start; font-size: 14px; }
  th { background: #f8fafc; font-weight: 600; }
  .note { background: #f1f5f9; padding: 12px; border-radius: 8px; font-size: 13px; color: #334155; }
</style>
</head>
<body>
  <h1>${escapeHtml(labels.title)}</h1>
  <div class="meta">${escapeHtml(labels.generatedLabel)}: ${escapeHtml(payload.generatedAt)}</div>
  <p class="note">${escapeHtml(labels.privacyNote)}</p>
  ${warnBlock}
  <h2>${escapeHtml(labels.summaryHeading)}</h2>
  <table>
    <tr><td>${escapeHtml(labels.dimensionsLabel)}</td><td>${payload.imageWidth} × ${payload.imageHeight} px (${escapeHtml(payload.exportFormat.toUpperCase())})</td></tr>
    <tr><td>${escapeHtml(labels.styleLabel)}</td><td>${escapeHtml(payload.redactionStyle)}</td></tr>
    <tr><td>${escapeHtml(labels.exifLabel)}</td><td>${payload.exifMetadataStripped ? `Yes (${payload.exifFieldsRemovedCount})` : 'No'}</td></tr>
    <tr><td>${escapeHtml(labels.totalRedactedLabel)}</td><td>${payload.counts.totalRedacted}</td></tr>
    <tr><td>${escapeHtml(labels.totalProtectedLabel)}</td><td>${payload.counts.totalProtected}</td></tr>
  </table>
  <h2>${escapeHtml(labels.kindHeading)}</h2>
  <table>
    ${rows}
  </table>
</body>
</html>`;
}
