import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import {
  PDFArray,
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import { extractAllPdfImagesBrowser } from './pdfExtractBrowser.ts';
import type { PdfRawExtractedImage } from './pdfExtractEngine.ts';

let workerConfigured = false;

function ensurePdfWorker(): void {
  if (workerConfigured) return;
  if (typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    workerConfigured = true;
  }
}

export type PdfLinkSource = 'annotation' | 'text';
export type PdfLinkType = 'web' | 'email' | 'phone' | 'other';

export interface PdfExtractedLink {
  id: string;
  pageNumber: number;
  url: string;
  domain: string;
  source: PdfLinkSource;
  type: PdfLinkType;
  label?: string;
}

export interface PdfAssetsExtractionResult {
  fileName: string;
  pageCount: number;
  links: PdfExtractedLink[];
  images: PdfRawExtractedImage[];
  totalImagesBytes: number;
}

const URL_IN_TEXT_RE =
  /\b(?:https?:\/\/[^\s<>"')\]\}،؛]+|www\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+[^\s<>"')\]\}،؛]*)/gi;
const EMAIL_IN_TEXT_RE = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

function cleanExtractedUrl(raw: string): string {
  return raw.trim().replace(/[.,;:!?)]+$/g, '');
}

export function classifyPdfLink(url: string): { type: PdfLinkType; domain: string; normalized: string } {
  const cleaned = cleanExtractedUrl(url);
  if (/^mailto:/i.test(cleaned)) {
    const email = cleaned.replace(/^mailto:/i, '').split('?')[0];
    const domain = email.includes('@') ? email.split('@')[1].toLowerCase() : 'email';
    return { type: 'email', domain, normalized: cleaned };
  }
  if (/^tel:/i.test(cleaned)) {
    return { type: 'phone', domain: 'tel', normalized: cleaned };
  }
  if (/^https?:\/\//i.test(cleaned)) {
    try {
      const parsed = new URL(cleaned);
      return { type: 'web', domain: parsed.hostname.toLowerCase(), normalized: cleaned };
    } catch {
      return { type: 'web', domain: '', normalized: cleaned };
    }
  }
  if (/^www\./i.test(cleaned)) {
    const withProto = `https://${cleaned}`;
    try {
      const parsed = new URL(withProto);
      return { type: 'web', domain: parsed.hostname.toLowerCase(), normalized: withProto };
    } catch {
      return { type: 'web', domain: '', normalized: withProto };
    }
  }
  if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(cleaned)) {
    return { type: 'email', domain: cleaned.split('@')[1].toLowerCase(), normalized: `mailto:${cleaned}` };
  }
  return { type: 'other', domain: '', normalized: cleaned };
}

export function deduplicatePdfLinks(links: PdfExtractedLink[]): PdfExtractedLink[] {
  const seen = new Set<string>();
  const out: PdfExtractedLink[] = [];
  for (const link of links) {
    const key = link.url.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(link);
  }
  return out;
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function buildLinksCsv(links: PdfExtractedLink[], includeBom = true): string {
  const esc = (v: string) => {
    if (/[",\r\n]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
    return v;
  };
  const header = ['Page', 'URL', 'Domain', 'Type', 'Source'].join(',');
  const rows = links.map((l) =>
    [String(l.pageNumber), esc(l.url), esc(l.domain), esc(l.type), esc(l.source)].join(',')
  );
  const csv = [header, ...rows].join('\r\n');
  return includeBom ? `\uFEFF${csv}` : csv;
}

export function buildLinksTxt(links: PdfExtractedLink[], groupByPage = true): string {
  if (links.length === 0) return '';
  if (!groupByPage) {
    return links.map((l) => l.url).join('\n');
  }
  const byPage = new Map<number, PdfExtractedLink[]>();
  for (const l of links) {
    const list = byPage.get(l.pageNumber) ?? [];
    list.push(l);
    byPage.set(l.pageNumber, list);
  }
  const parts: string[] = [];
  for (const [page, items] of Array.from(byPage.entries()).sort((a, b) => a[0] - b[0])) {
    parts.push(`=== Page ${page} (${items.length}) ===`);
    for (const item of items) {
      parts.push(`[${item.source}/${item.type}] ${item.url}`);
    }
    parts.push('');
  }
  return parts.join('\n').trim();
}

export async function buildImagesZipBlob(
  images: PdfRawExtractedImage[],
  manifestLinks?: PdfExtractedLink[]
): Promise<Blob> {
  const zip = new JSZip();
  const folder = zip.folder('images');
  for (const img of images) {
    folder?.file(img.fileName, img.bytes);
  }
  if (manifestLinks && manifestLinks.length > 0) {
    zip.file('links.csv', buildLinksCsv(manifestLinks, true));
    zip.file('links.txt', buildLinksTxt(manifestLinks, true));
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/**
 * Extracts clickable PDF Link annotations AND plain-text URLs/emails across all pages locally.
 */
export async function extractPdfLinksBrowser(
  pdfBytes: Uint8Array,
  onProgress?: (page: number, total: number) => void
): Promise<{ pageCount: number; links: PdfExtractedLink[] }> {
  ensurePdfWorker();
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice() });
  const pdfDoc = await loadingTask.promise;
  const links: PdfExtractedLink[] = [];
  let linkCounter = 0;

  try {
    const total = pdfDoc.numPages;
    for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
      onProgress?.(pageNumber, total);
      const page = await pdfDoc.getPage(pageNumber);
      const seenOnPage = new Set<string>();

      // 1) Clickable PDF Link annotations
      try {
        const annots = await page.getAnnotations({ intent: 'display' });
        for (const raw of annots) {
          const annot = raw as {
            subtype?: string;
            url?: string;
            unsafeUrl?: string;
            action?: string;
          };
          if (annot.subtype !== 'Link') continue;
          const rawUrl = annot.url || annot.unsafeUrl;
          if (!rawUrl || typeof rawUrl !== 'string') continue;
          const { type, domain, normalized } = classifyPdfLink(rawUrl);
          if (!normalized) continue;
          const key = `a:${normalized.toLowerCase()}`;
          if (seenOnPage.has(key)) continue;
          seenOnPage.add(key);
          seenOnPage.add(`t:${normalized.toLowerCase()}`);
          linkCounter += 1;
          links.push({
            id: `lnk-${linkCounter}`,
            pageNumber,
            url: normalized,
            domain,
            source: 'annotation',
            type,
          });
        }
      } catch {
        // Ignore malformed annotation dictionary on individual pages
      }

      // 2) Plain-text URLs and email addresses inside page text stream
      try {
        const textContent = await page.getTextContent();
        const combined = textContent.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');

        const urlMatches = combined.match(URL_IN_TEXT_RE) ?? [];
        for (const raw of urlMatches) {
          const { type, domain, normalized } = classifyPdfLink(raw);
          if (!normalized || normalized.length < 8) continue;
          const key = `t:${normalized.toLowerCase()}`;
          if (seenOnPage.has(key)) continue;
          seenOnPage.add(key);
          linkCounter += 1;
          links.push({
            id: `lnk-${linkCounter}`,
            pageNumber,
            url: normalized,
            domain,
            source: 'text',
            type,
          });
        }

        const emailMatches = combined.match(EMAIL_IN_TEXT_RE) ?? [];
        for (const rawEmail of emailMatches) {
          const { type, domain, normalized } = classifyPdfLink(rawEmail);
          const key = `t:${normalized.toLowerCase()}`;
          if (seenOnPage.has(key)) continue;
          seenOnPage.add(key);
          linkCounter += 1;
          links.push({
            id: `lnk-${linkCounter}`,
            pageNumber,
            url: normalized,
            domain,
            source: 'text',
            type,
          });
        }
      } catch {
        // Continue if text extraction fails on a page
      }

      page.cleanup();
    }

    return { pageCount: total, links };
  } finally {
    await pdfDoc.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

export async function extractPdfAssetsBrowser(
  fileName: string,
  pdfBytes: Uint8Array,
  onProgress?: (stage: 'links' | 'images', page?: number, total?: number) => void
): Promise<PdfAssetsExtractionResult> {
  onProgress?.('links', 0, 1);
  const { pageCount, links } = await extractPdfLinksBrowser(pdfBytes, (p, t) =>
    onProgress?.('links', p, t)
  );
  onProgress?.('images', 0, pageCount);
  const images = await extractAllPdfImagesBrowser(pdfBytes);
  const totalImagesBytes = images.reduce((acc, img) => acc + img.bytes.byteLength, 0);

  return {
    fileName,
    pageCount,
    links,
    images,
    totalImagesBytes,
  };
}

function addUriAnnotation(
  doc: PDFDocument,
  page: ReturnType<PDFDocument['addPage']>,
  rect: [number, number, number, number],
  uri: string
) {
  const linkAnnot = doc.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Link'),
    Rect: rect,
    Border: [0, 0, 0],
    A: {
      Type: PDFName.of('Action'),
      S: PDFName.of('URI'),
      URI: PDFString.of(uri),
    },
  });
  const annotRef = doc.context.register(linkAnnot);
  const existing = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (existing) {
    existing.push(annotRef);
  } else {
    page.node.set(PDFName.of('Annots'), doc.context.obj([annotRef]));
  }
}

async function createSamplePngBytes(
  bgHex1: string,
  bgHex2: string,
  label: string
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Uint8Array();
  const grad = ctx.createLinearGradient(0, 0, 640, 360);
  grad.addColorStop(0, bgHex1);
  grad.addColorStop(1, bgHex2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 360);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(540, 90, 110, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText(label, 48, 175);
  ctx.font = '20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText('Embedded Sample Asset • 640 × 360 px', 48, 215);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return new Uint8Array();
  return new Uint8Array(await blob.arrayBuffer());
}

export async function buildSamplePdfWithAssets(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page1 = doc.addPage([595, 842]);
  page1.drawText('Sample Product Catalog PDF', { x: 50, y: 780, size: 22, font: bold, color: rgb(0.12, 0.14, 0.25) });
  page1.drawText('Official Site: https://example.com/catalog', { x: 50, y: 735, size: 13, font, color: rgb(0.15, 0.35, 0.85) });
  addUriAnnotation(doc, page1, [128, 730, 360, 750], 'https://example.com/catalog');

  page1.drawText('Documentation: https://developer.mozilla.org/en-US/docs/Web/API', {
    x: 50,
    y: 705,
    size: 12,
    font,
    color: rgb(0.15, 0.35, 0.85),
  });
  addUriAnnotation(doc, page1, [138, 700, 480, 720], 'https://developer.mozilla.org/en-US/docs/Web/API');

  page1.drawText('Support Email: hello@example.org', { x: 50, y: 675, size: 12, font, color: rgb(0.2, 0.22, 0.3) });
  addUriAnnotation(doc, page1, [138, 670, 290, 690], 'mailto:hello@example.org');

  const png1Bytes = await createSamplePngBytes('#4f46e5', '#0ea5e9', 'Hero Banner 01');
  if (png1Bytes.byteLength > 0) {
    const img1 = await doc.embedPng(png1Bytes);
    page1.drawImage(img1, { x: 50, y: 360, width: 495, height: 278 });
  }

  const page2 = doc.addPage([595, 842]);
  page2.drawText('Page 2 — Press & Resources', { x: 50, y: 780, size: 20, font: bold, color: rgb(0.12, 0.14, 0.25) });
  page2.drawText('Visit our repo: https://github.com/explore', { x: 50, y: 740, size: 12, font, color: rgb(0.15, 0.35, 0.85) });
  addUriAnnotation(doc, page2, [138, 735, 360, 755], 'https://github.com/explore');
  page2.drawText('Inline text URL: https://www.wikipedia.org/wiki/PDF', { x: 50, y: 710, size: 12, font, color: rgb(0.25, 0.27, 0.35) });

  const png2Bytes = await createSamplePngBytes('#be123c', '#f59e0b', 'Catalog Graphic 02');
  if (png2Bytes.byteLength > 0) {
    const img2 = await doc.embedPng(png2Bytes);
    page2.drawImage(img2, { x: 50, y: 380, width: 495, height: 278 });
  }

  return doc.save();
}
