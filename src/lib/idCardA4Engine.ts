import { PDFDocument } from 'pdf-lib';

export type CardFilterMode = 'original' | 'enhanced' | 'bw-print' | 'grayscale';
export type SheetOrientation = 'portrait' | 'landscape';
export type PairArrangement = 'vertical' | 'horizontal';
export type CardSizePreset = 'id1' | 'business' | 'license-wide';

export interface CardSideTransform {
  rotation90: 0 | 90 | 180 | 270;
  tiltDeg: number; // -15 to +15 fine deskew
  zoom: number; // 1.0 to 2.2
  offsetX: number; // -50 to +50 (%)
  offsetY: number; // -50 to +50 (%)
  filter: CardFilterMode;
  brightness: number; // 0.7 to 1.4
  contrast: number; // 0.7 to 1.9
  bwThreshold: number; // 90 to 210
}

export interface A4LayoutSettings {
  sizePreset: CardSizePreset;
  orientation: SheetOrientation;
  arrangement: PairArrangement;
  copies: number; // 1 to 4
  gapMm: number; // 4 to 20
  pairGapMm: number; // 8 to 26
  showCutGuides: boolean;
  showLabels: boolean;
  roundedCorners: boolean;
  pureWhiteBg: boolean;
  isArabicLabels: boolean;
}

export const DEFAULT_SIDE_TRANSFORM: CardSideTransform = {
  rotation90: 0,
  tiltDeg: 0,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  filter: 'original',
  brightness: 1,
  contrast: 1,
  bwThreshold: 148,
};

export const CARD_SIZE_PRESETS: Record<
  CardSizePreset,
  { widthMm: number; heightMm: number; labelAr: string; labelEn: string; spec: string }
> = {
  id1: {
    widthMm: 85.6,
    heightMm: 54.0,
    labelAr: 'بطاقة هوية قياسية',
    labelEn: 'Standard ID Card',
    spec: '8.56 × 5.4 cm',
  },
  business: {
    widthMm: 90.0,
    heightMm: 50.0,
    labelAr: 'كارت عمل',
    labelEn: 'Business Card',
    spec: '9.0 × 5.0 cm',
  },
  'license-wide': {
    widthMm: 85.6,
    heightMm: 54.0,
    labelAr: 'رخصة قيادة (ISO)',
    labelEn: 'Driver License (ISO)',
    spec: '8.56 × 5.4 cm',
  },
};

export const A4_MM = { width: 210, height: 297 };
export const A4_PT = { width: 595.28, height: 841.89 };

export function getMaxCopiesThatFit(settings: A4LayoutSettings): number {
  const sheetW = settings.orientation === 'portrait' ? A4_MM.width : A4_MM.height;
  const sheetH = settings.orientation === 'portrait' ? A4_MM.height : A4_MM.width;
  const preset = CARD_SIZE_PRESETS[settings.sizePreset];
  const labelH = settings.showLabels ? 6 : 0;
  const marginMm = 12;
  const availH = sheetH - marginMm * 2;
  const availW = sheetW - marginMm * 2;

  const pairW =
    settings.arrangement === 'horizontal'
      ? preset.widthMm * 2 + settings.gapMm
      : preset.widthMm;
  const pairH =
    settings.arrangement === 'vertical'
      ? (preset.heightMm + labelH) * 2 + settings.gapMm
      : preset.heightMm + labelH;

  if (pairW > availW) return 1;
  const maxByHeight = Math.floor((availH + settings.pairGapMm) / (pairH + settings.pairGapMm));
  return Math.max(1, Math.min(4, maxByHeight));
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function renderCardToTempCanvas(
  img: HTMLImageElement,
  transform: CardSideTransform,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(targetW));
  off.height = Math.max(1, Math.round(targetH));
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  // White background for scanned document feel
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, off.width, off.height);

  ctx.save();
  ctx.translate(off.width / 2, off.height / 2);

  // Offset in pixels
  ctx.translate((transform.offsetX / 100) * off.width, (transform.offsetY / 100) * off.height);

  const totalRad = ((transform.rotation90 + transform.tiltDeg) * Math.PI) / 180;
  ctx.rotate(totalRad);

  const isSwapped = transform.rotation90 === 90 || transform.rotation90 === 270;
  const imgW = isSwapped ? img.naturalHeight : img.naturalWidth;
  const imgH = isSwapped ? img.naturalWidth : img.naturalHeight;

  const baseScale = Math.max(off.width / Math.max(1, imgW), off.height / Math.max(1, imgH));
  const drawScale = baseScale * transform.zoom;
  const drawW = img.naturalWidth * drawScale;
  const drawH = img.naturalHeight * drawScale;

  // Apply fast hardware CSS filters before pixel pass
  if (transform.filter === 'enhanced') {
    ctx.filter = `brightness(${(transform.brightness * 1.12).toFixed(2)}) contrast(${(transform.contrast * 1.28).toFixed(2)}) saturate(0.85)`;
  } else if (transform.filter === 'grayscale') {
    ctx.filter = `grayscale(1) brightness(${(transform.brightness * 1.08).toFixed(2)}) contrast(${(transform.contrast * 1.18).toFixed(2)})`;
  } else if (transform.filter === 'bw-print') {
    ctx.filter = `grayscale(1) brightness(${(transform.brightness * 1.14).toFixed(2)}) contrast(${(transform.contrast * 1.35).toFixed(2)})`;
  } else {
    ctx.filter = `brightness(${transform.brightness.toFixed(2)}) contrast(${transform.contrast.toFixed(2)})`;
  }

  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Crisp B&W adaptive-like cleanup for ink-saving printouts
  if (transform.filter === 'bw-print') {
    try {
      const id = ctx.getImageData(0, 0, off.width, off.height);
      const d = id.data;
      const th = transform.bwThreshold;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        // Soft ramp around threshold to keep Arabic/small text anti-aliased and legible
        let out = 255;
        if (lum < th - 26) out = 18;
        else if (lum < th + 18) out = Math.round(((lum - (th - 26)) / 44) * 237 + 18);
        else out = 255;
        d[i] = out;
        d[i + 1] = out;
        d[i + 2] = out;
      }
      ctx.putImageData(id, 0, 0);
    } catch {
      // keep CSS filtered fallback
    }
  }

  return off;
}

export function renderA4SheetCanvas(
  canvas: HTMLCanvasElement,
  frontImg: HTMLImageElement | null,
  backImg: HTMLImageElement | null,
  frontTransform: CardSideTransform,
  backTransform: CardSideTransform,
  settings: A4LayoutSettings,
  pxPerMm = 5 // 5 px/mm for crisp preview, 11.811 px/mm for 300 DPI export
): void {
  const sheetWmm = settings.orientation === 'portrait' ? A4_MM.width : A4_MM.height;
  const sheetHmm = settings.orientation === 'portrait' ? A4_MM.height : A4_MM.width;
  const W = Math.round(sheetWmm * pxPerMm);
  const H = Math.round(sheetHmm * pxPerMm);

  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  const preset = CARD_SIZE_PRESETS[settings.sizePreset];
  const cardW = preset.widthMm * pxPerMm;
  const cardH = preset.heightMm * pxPerMm;
  const gap = settings.gapMm * pxPerMm;
  const pairGap = settings.pairGapMm * pxPerMm;
  const labelH = settings.showLabels ? 6 * pxPerMm : 0;
  const cornerR = settings.roundedCorners ? 3.18 * pxPerMm : 0; // true ISO ID-1 3.18mm radius

  const maxCopies = getMaxCopiesThatFit(settings);
  const safeCopies = Math.max(1, Math.min(settings.copies, maxCopies));

  const pairW = settings.arrangement === 'horizontal' ? cardW * 2 + gap : cardW;
  const pairH =
    settings.arrangement === 'vertical'
      ? (cardH + labelH) * 2 + gap
      : cardH + labelH;

  const totalH = safeCopies * pairH + (safeCopies - 1) * pairGap;
  const startY = (H - totalH) / 2;
  const startX = (W - pairW) / 2;

  const drawSlot = (
    x: number,
    y: number,
    img: HTMLImageElement | null,
    transform: CardSideTransform,
    label: string
  ) => {
    if (settings.showLabels) {
      ctx.save();
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${Math.round(3.1 * pxPerMm)}px "Cairo", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, x + cardW / 2, y + labelH - 1.2 * pxPerMm);
      ctx.restore();
    }

    const boxY = y + labelH;

    // Optional soft elevation shadow when not pure flat print
    if (!settings.pureWhiteBg && img) {
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 2.8 * pxPerMm;
      ctx.shadowOffsetY = 0.8 * pxPerMm;
      drawRoundedRectPath(ctx, x, boxY, cardW, cardH, cornerR);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }

    if (img && img.naturalWidth > 0) {
      const cardCanvas = renderCardToTempCanvas(img, transform, cardW, cardH);
      ctx.save();
      drawRoundedRectPath(ctx, x, boxY, cardW, cardH, cornerR);
      ctx.clip();
      ctx.drawImage(cardCanvas, x, boxY, cardW, cardH);
      ctx.restore();
    } else {
      ctx.save();
      drawRoundedRectPath(ctx, x, boxY, cardW, cardH, cornerR);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1, 0.4 * pxPerMm);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 ${Math.round(3.5 * pxPerMm)}px "Cairo", "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + cardW / 2, boxY + cardH / 2);
      ctx.restore();
    }

    // Crisp dashed cut guide border
    if (settings.showCutGuides) {
      ctx.save();
      const pad = 0.9 * pxPerMm;
      drawRoundedRectPath(
        ctx,
        x - pad,
        boxY - pad,
        cardW + pad * 2,
        cardH + pad * 2,
        cornerR + pad * 0.5
      );
      ctx.setLineDash([2.2 * pxPerMm, 1.8 * pxPerMm]);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(1, 0.35 * pxPerMm);
      ctx.stroke();
      ctx.restore();
    }
  };

  for (let i = 0; i < safeCopies; i++) {
    const py = startY + i * (pairH + pairGap);
    const frontLabel = settings.isArabicLabels ? 'الوجه الأمامي (Front)' : 'Front Side';
    const backLabel = settings.isArabicLabels ? 'الوجه الخلفي (Back)' : 'Back Side';

    if (settings.arrangement === 'vertical') {
      drawSlot(startX, py, frontImg, frontTransform, frontLabel);
      drawSlot(startX, py + cardH + labelH + gap, backImg, backTransform, backLabel);
    } else {
      drawSlot(startX, py, frontImg, frontTransform, frontLabel);
      drawSlot(startX + cardW + gap, py, backImg, backTransform, backLabel);
    }
  }

  // Subtle physical scale reference footer for print verification
  ctx.save();
  ctx.fillStyle = '#94a3b8';
  ctx.font = `500 ${Math.round(2.4 * pxPerMm)}px "JetBrains Mono", "Inter", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(
    `A4 ${sheetWmm}×${sheetHmm} mm · ISO ID-1 ${preset.spec} · Print at 100% Actual Size`,
    W / 2,
    H - 4 * pxPerMm
  );
  ctx.restore();

  ctx.restore();
}

export async function exportA4ToPdfBlob(
  frontImg: HTMLImageElement | null,
  backImg: HTMLImageElement | null,
  frontTransform: CardSideTransform,
  backTransform: CardSideTransform,
  settings: A4LayoutSettings
): Promise<Blob> {
  // Render at true 300 DPI for razor-sharp print output
  const exportCanvas = document.createElement('canvas');
  renderA4SheetCanvas(
    exportCanvas,
    frontImg,
    backImg,
    frontTransform,
    backTransform,
    settings,
    11.811 // 300 DPI (300 / 25.4)
  );

  const pngBytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    exportCanvas.toBlob((blob) => {
      if (!blob) reject(new Error('Canvas PNG export failed'));
      else blob.arrayBuffer().then(resolve, reject);
    }, 'image/png');
  });

  const pdfDoc = await PDFDocument.create();
  const isPortrait = settings.orientation === 'portrait';
  const page = pdfDoc.addPage([
    isPortrait ? A4_PT.width : A4_PT.height,
    isPortrait ? A4_PT.height : A4_PT.width,
  ]);
  const embedded = await pdfDoc.embedPng(pngBytes);
  page.drawImage(embedded, {
    x: 0,
    y: 0,
    width: page.getWidth(),
    height: page.getHeight(),
  });

  const pdfBytes = await pdfDoc.save();
  const copy = new Uint8Array(pdfBytes.byteLength);
  copy.set(pdfBytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export async function exportA4ToPngBlob(
  frontImg: HTMLImageElement | null,
  backImg: HTMLImageElement | null,
  frontTransform: CardSideTransform,
  backTransform: CardSideTransform,
  settings: A4LayoutSettings
): Promise<Blob> {
  const exportCanvas = document.createElement('canvas');
  renderA4SheetCanvas(
    exportCanvas,
    frontImg,
    backImg,
    frontTransform,
    backTransform,
    settings,
    11.811 // 300 DPI
  );
  return new Promise((resolve, reject) => {
    exportCanvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed'));
    }, 'image/png');
  });
}

export async function createDemoIdCardImage(side: 'front' | 'back'): Promise<HTMLImageElement> {
  const c = document.createElement('canvas');
  c.width = 856;
  c.height = 540;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 856, 540);
    grad.addColorStop(0, side === 'front' ? '#eef2ff' : '#f1f5f9');
    grad.addColorStop(1, side === 'front' ? '#e0e7ff' : '#e2e8f0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 856, 540);

    // Header bar
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, 856, 92);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 32px "Cairo", "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(side === 'front' ? 'SAMPLE IDENTITY CARD' : 'OFFICIAL VERIFICATION BACK', 42, 46);

    if (side === 'front') {
      // Portrait placeholder
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(42, 134, 210, 260);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(147, 224, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(147, 370, 74, Math.PI, 0);
      ctx.fill();

      // Fields
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('AHMED MANSOUR', 292, 168);
      ctx.fillStyle = '#475569';
      ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('ID NO:  2940 1201 0045 88', 292, 228);
      ctx.fillText('DOB:    12 / 01 / 1994', 292, 274);
      ctx.fillText('EXP:    12 / 2030', 292, 320);

      // Chip icon
      ctx.fillStyle = '#d97706';
      drawRoundedRectPath(ctx, 292, 360, 76, 56, 10);
      ctx.fill();
    } else {
      // Magnetic stripe
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 128, 856, 78);

      // Barcode lines
      ctx.fillStyle = '#0f172a';
      for (let x = 60; x < 796; x += 9) {
        const barW = (x * 7) % 5 === 0 ? 5 : 2;
        ctx.fillRect(x, 260, barW, 110);
      }

      ctx.fillStyle = '#475569';
      ctx.font = '600 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ID<EGY29401201004588<<<<<<<<<<<<<', 428, 430);
      ctx.fillText('SAMPLE ONLY — NOT A REAL DOCUMENT', 428, 476);
    }
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.src = c.toDataURL('image/png');
  });
}
