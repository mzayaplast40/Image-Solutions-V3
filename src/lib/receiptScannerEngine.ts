import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export type ScanFilterPreset =
  | 'original'
  | 'magic-color'
  | 'grayscale'
  | 'bw-document'
  | 'receipt-crisp';

export interface ReceiptPageItem {
  id: string;
  name: string;
  objectUrl: string;
  filter: ScanFilterPreset;
  brightness: number; // -40..40
  contrast: number; // -40..60
  rotation: number; // 0, 90, 180, 270
  amount: string;
  label: string;
}

export interface ExpenseSummary {
  subtotal: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  itemCount: number;
}

export function computeExpenseSummary(
  amounts: Array<string | number>,
  taxPercent: number
): ExpenseSummary {
  let subtotal = 0;
  let itemCount = 0;
  for (const raw of amounts) {
    const cleaned = String(raw ?? '')
      .replace(/,/g, '.')
      .replace(/[^\d.-]/g, '');
    const num = Number.parseFloat(cleaned);
    if (Number.isFinite(num) && num >= 0) {
      subtotal += num;
      if (num > 0) itemCount += 1;
    }
  }
  const safeTax = Number.isFinite(taxPercent) ? Math.max(0, Math.min(100, taxPercent)) : 0;
  const taxAmount = (subtotal * safeTax) / 100;
  return {
    subtotal: Number(subtotal.toFixed(2)),
    taxPercent: safeTax,
    taxAmount: Number(taxAmount.toFixed(2)),
    grandTotal: Number((subtotal + taxAmount).toFixed(2)),
    itemCount,
  };
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Applies CamScanner-style lighting/contrast/B&W enhancement directly to RGBA pixels.
 */
export function applyDocumentScanFilter(
  rgba: Uint8ClampedArray,
  preset: ScanFilterPreset,
  brightness = 0,
  contrast = 0
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length);
  const bOffset = brightness * 2.1;
  const cAdj = Math.max(-0.6, Math.min(2.2, (contrast + 100) / 100));
  const cFactor = (259 * (cAdj * 100 - 100 + 255)) / (255 * (259 - (cAdj * 100 - 100)));

  // Estimate quick white-point luminance from sampled pixels for adaptive Magic Color / B&W
  let sumLum = 0;
  let maxLum = 180;
  let samples = 0;
  const step = Math.max(4, Math.floor(rgba.length / 4000) * 4);
  for (let i = 0; i < rgba.length; i += step) {
    const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    sumLum += lum;
    if (lum > maxLum) maxLum = lum;
    samples += 1;
  }
  const avgLum = samples > 0 ? sumLum / samples : 160;
  const whiteScale = 255 / Math.max(150, maxLum * 0.94);

  for (let i = 0; i < rgba.length; i += 4) {
    let r = rgba[i];
    let g = rgba[i + 1];
    let b = rgba[i + 2];
    const a = rgba[i + 3];

    if (preset === 'magic-color') {
      r = clampByte(r * whiteScale);
      g = clampByte(g * whiteScale);
      b = clampByte(b * whiteScale);
      // Soft S-curve boost
      r = clampByte((r - 128) * 1.24 + 132);
      g = clampByte((g - 128) * 1.24 + 132);
      b = clampByte((b - 128) * 1.24 + 132);
      // Lift slightly dirty off-white paper to pure white
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 208) {
        r = clampByte(r + (255 - r) * 0.72);
        g = clampByte(g + (255 - g) * 0.72);
        b = clampByte(b + (255 - b) * 0.72);
      }
    } else if (preset === 'grayscale') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = g = b = clampByte((lum - 128) * 1.18 + 130);
    } else if (preset === 'bw-document') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const threshold = Math.max(105, Math.min(205, avgLum * 0.86));
      const bw = lum >= threshold ? 255 : 22;
      r = g = b = bw;
    } else if (preset === 'receipt-crisp') {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const stretched = lum * whiteScale;
      const crisp = (stretched - 128) * 1.95 + 148;
      const finalV = crisp > 205 ? 255 : crisp < 90 ? 15 : crisp;
      r = g = b = clampByte(finalV);
    }

    // Apply user brightness & contrast fine-tuning
    if (brightness !== 0 || contrast !== 0) {
      r = clampByte(cFactor * (r + bOffset - 128) + 128);
      g = clampByte(cFactor * (g + bOffset - 128) + 128);
      b = clampByte(cFactor * (b + bOffset - 128) + 128);
    }

    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  }

  return out;
}

export async function renderEnhancedReceiptCanvas(
  img: HTMLImageElement,
  page: Pick<ReceiptPageItem, 'filter' | 'brightness' | 'contrast' | 'rotation'>,
  maxEdge = 1800
): Promise<HTMLCanvasElement> {
  const natW = img.naturalWidth || 1000;
  const natH = img.naturalHeight || 1400;
  const scale = Math.max(natW, natH) > maxEdge ? maxEdge / Math.max(natW, natH) : 1;
  const sw = Math.max(1, Math.round(natW * scale));
  const sh = Math.max(1, Math.round(natH * scale));

  const rot = ((page.rotation % 360) + 360) % 360;
  const swap = rot === 90 || rot === 270;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? sh : sw;
  canvas.height = swap ? sw : sh;
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -sw / 2, -sh / 2, sw, sh);
  ctx.restore();

  if (page.filter !== 'original' || page.brightness !== 0 || page.contrast !== 0) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const filtered = applyDocumentScanFilter(
      imgData.data,
      page.filter,
      page.brightness,
      page.contrast
    );
    imgData.data.set(filtered);
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

/**
 * Bundles multiple enhanced receipt canvases into a single A4 PDF with optional expense summary page.
 */
export async function buildScannedReceiptsPdf(options: {
  pages: Array<{ canvas: HTMLCanvasElement; label: string; amount: string }>;
  includeSummaryPage: boolean;
  summary: ExpenseSummary;
  currency: string;
  reportTitle: string;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const A4_W = 595.28;
  const A4_H = 841.89;
  const margin = 28;

  if (options.includeSummaryPage) {
    const summaryPage = pdfDoc.addPage([A4_W, A4_H]);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

    summaryPage.drawRectangle({
      x: 0,
      y: A4_H - 96,
      width: A4_W,
      height: 96,
      color: rgb(0.24, 0.04, 0.38),
    });
    summaryPage.drawText((options.reportTitle || 'Scanned Receipts Summary').replace(/[^\x20-\x7E]/g, ''), {
      x: 40,
      y: A4_H - 54,
      size: 20,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    summaryPage.drawText(`Date: ${new Date().toISOString().slice(0, 10)}   |   Pages: ${options.pages.length}`, {
      x: 40,
      y: A4_H - 76,
      size: 10,
      font: fontRegular,
      color: rgb(0.88, 0.82, 0.94),
    });

    let y = A4_H - 134;
    summaryPage.drawText('Page', { x: 40, y, size: 11, font: fontBold, color: rgb(0.15, 0.15, 0.2) });
    summaryPage.drawText('Description / Note', { x: 110, y, size: 11, font: fontBold, color: rgb(0.15, 0.15, 0.2) });
    summaryPage.drawText(`Amount (${options.currency})`, { x: 455, y, size: 11, font: fontBold, color: rgb(0.15, 0.15, 0.2) });
    y -= 10;
    summaryPage.drawLine({
      start: { x: 40, y },
      end: { x: A4_W - 40, y },
      thickness: 1,
      color: rgb(0.8, 0.8, 0.85),
    });
    y -= 20;

    options.pages.forEach((p, idx) => {
      if (y < 140) return;
      const safeLabel = (p.label || `Receipt #${idx + 1}`).replace(/[^\x20-\x7E]/g, '').slice(0, 42) || `Receipt #${idx + 1}`;
      const amtNum = Number.parseFloat(String(p.amount).replace(/,/g, '.').replace(/[^\d.-]/g, ''));
      const amtStr = Number.isFinite(amtNum) ? `${amtNum.toFixed(2)}` : '—';
      summaryPage.drawText(`#${idx + 1}`, { x: 40, y, size: 10, font: fontRegular, color: rgb(0.3, 0.3, 0.35) });
      summaryPage.drawText(safeLabel, { x: 110, y, size: 10, font: fontRegular, color: rgb(0.12, 0.12, 0.16) });
      summaryPage.drawText(amtStr, { x: 465, y, size: 10, font: fontBold, color: rgb(0.12, 0.12, 0.16) });
      y -= 20;
    });

    y -= 14;
    summaryPage.drawLine({
      start: { x: 340, y },
      end: { x: A4_W - 40, y },
      thickness: 1,
      color: rgb(0.7, 0.7, 0.75),
    });
    y -= 22;
    summaryPage.drawText(`Subtotal:`, { x: 350, y, size: 11, font: fontRegular, color: rgb(0.25, 0.25, 0.3) });
    summaryPage.drawText(`${options.summary.subtotal.toFixed(2)} ${options.currency}`, { x: 455, y, size: 11, font: fontBold, color: rgb(0.1, 0.1, 0.15) });
    y -= 20;
    summaryPage.drawText(`Tax (${options.summary.taxPercent}%):`, { x: 350, y, size: 11, font: fontRegular, color: rgb(0.25, 0.25, 0.3) });
    summaryPage.drawText(`${options.summary.taxAmount.toFixed(2)} ${options.currency}`, { x: 455, y, size: 11, font: fontBold, color: rgb(0.1, 0.1, 0.15) });
    y -= 24;
    summaryPage.drawText(`Grand Total:`, { x: 350, y, size: 13, font: fontBold, color: rgb(0.45, 0.05, 0.55) });
    summaryPage.drawText(`${options.summary.grandTotal.toFixed(2)} ${options.currency}`, { x: 455, y, size: 13, font: fontBold, color: rgb(0.45, 0.05, 0.55) });
  }

  for (const item of options.pages) {
    const dataUrl = item.canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1];
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const embedded = await pdfDoc.embedJpg(bytes);

    const availW = A4_W - margin * 2;
    const availH = A4_H - margin * 2;
    const ratio = Math.min(availW / item.canvas.width, availH / item.canvas.height);
    const drawW = item.canvas.width * ratio;
    const drawH = item.canvas.height * ratio;

    const page = pdfDoc.addPage([A4_W, A4_H]);
    page.drawImage(embedded, {
      x: (A4_W - drawW) / 2,
      y: (A4_H - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return pdfDoc.save();
}
