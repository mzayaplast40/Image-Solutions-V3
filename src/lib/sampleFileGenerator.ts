import type { ToolDefinition } from '../types/tools.ts';

type SampleKind = 'image' | 'pdf' | 'csv' | 'json' | 'txt';

export function detectSampleKind(tool: ToolDefinition): SampleKind | null {
  if (tool.status !== 'available' || tool.engineLocation === 'server') return null;
  const fmts = tool.supportedInputFormats.map((f) => f.toUpperCase());
  if (fmts.length === 0) return null;

  if (fmts.some((f) => ['PNG', 'JPG', 'JPEG', 'WEBP', 'IMAGE'].includes(f))) {
    return 'image';
  }
  if (fmts.includes('PDF')) {
    return 'pdf';
  }
  if (fmts.includes('CSV')) {
    return 'csv';
  }
  if (fmts.includes('JSON')) {
    return 'json';
  }
  if (fmts.some((f) => f === 'TXT' || f === 'TEXT')) {
    return 'txt';
  }
  return null;
}

async function generateSampleImage(): Promise<File> {
  const width = 1200;
  const height = 800;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#3B0764');
  grad.addColorStop(0.55, '#9333EA');
  grad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft decorative orbs
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(260, 210, 170, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 176, 32, 0.28)';
  ctx.beginPath();
  ctx.arc(960, 610, 210, 0, Math.PI * 2);
  ctx.fill();

  // Frosted center card
  ctx.fillStyle = 'rgba(18, 12, 28, 0.45)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(140, 200, 920, 400, 36);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 68px system-ui, -apple-system, sans-serif';
  ctx.fillText('Image Solutions', width / 2, 370);

  ctx.fillStyle = '#FFD166';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  ctx.fillText('Sample Studio Image  •  1200 × 800 PNG', width / 2, 445);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.font = '500 24px monospace';
  ctx.fillText('100% Local Browser Processing', width / 2, 515);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('Failed to encode sample image'))),
      'image/png'
    );
  });

  return new File([blob], 'sample-studio-1200x800.png', {
    type: 'image/png',
    lastModified: Date.now(),
  });
}

async function generateSamplePdf(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await doc.embedFont(StandardFonts.Helvetica);

  const page1 = doc.addPage([595, 842]);
  page1.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.43, 0.05, 0.75) });
  page1.drawText('Image Solutions - Sample PDF', { x: 48, y: 785, size: 22, font: fontBold, color: rgb(1, 1, 1) });
  page1.drawText('Page 1 of 2  |  Generated locally in your browser', { x: 48, y: 700, size: 12, font: fontReg, color: rgb(0.35, 0.35, 0.4) });
  page1.drawText('Use this sample document to test merging, splitting, compressing, or protecting PDFs.', {
    x: 48,
    y: 660,
    size: 12,
    font: fontReg,
    color: rgb(0.15, 0.15, 0.2),
  });

  const page2 = doc.addPage([595, 842]);
  page2.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.96, 0.62, 0.04) });
  page2.drawText('Summary Table (Sample)', { x: 48, y: 785, size: 22, font: fontBold, color: rgb(0.1, 0.1, 0.1) });
  page2.drawText('Item                  Qty       Unit Price       Total', { x: 48, y: 690, size: 12, font: fontBold, color: rgb(0.15, 0.15, 0.2) });
  page2.drawText('Design Package          1          $240.00      $240.00', { x: 48, y: 660, size: 12, font: fontReg, color: rgb(0.25, 0.25, 0.3) });
  page2.drawText('Optimization Audit      2          $110.00      $220.00', { x: 48, y: 635, size: 12, font: fontReg, color: rgb(0.25, 0.25, 0.3) });
  page2.drawText('Page 2 of 2', { x: 48, y: 48, size: 10, font: fontReg, color: rgb(0.5, 0.5, 0.55) });

  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], 'sample-document-2pages.pdf', {
    type: 'application/pdf',
    lastModified: Date.now(),
  });
}

export async function generateSampleFileForTool(tool: ToolDefinition): Promise<File | null> {
  const kind = detectSampleKind(tool);
  if (!kind) return null;

  if (kind === 'image') {
    return generateSampleImage();
  }
  if (kind === 'pdf') {
    return generateSamplePdf();
  }
  if (kind === 'csv') {
    const csv = [
      'Product,Category,Units,Revenue',
      'Studio Pack,Design,42,2100',
      'Brand Kit,Branding,28,1680',
      'Icon Suite,Assets,65,1300',
      'Template Pro,Documents,51,2550',
    ].join('\n');
    return new File([csv], 'sample-sales-data.csv', { type: 'text/csv;charset=utf-8' });
  }
  if (kind === 'json') {
    const json = JSON.stringify(
      {
        platform: 'Image Solutions',
        mode: 'local-browser',
        sample: true,
        items: [
          { id: 1, name: 'Compress Image', format: 'WEBP' },
          { id: 2, name: 'Merge PDF', format: 'PDF' },
          { id: 3, name: 'Palette Studio', format: 'CSS' },
        ],
      },
      null,
      2
    );
    return new File([json], 'sample-data.json', { type: 'application/json;charset=utf-8' });
  }

  const txt = [
    'Image Solutions — Sample Text File',
    'Line 1: Process everything privately inside your browser.',
    'Line 2: Test counters, formatting, sorting, or comparison tools.',
    'Line 3: Ready to pass between tools with Smart Tool Chaining.',
  ].join('\n');
  return new File([txt], 'sample-notes.txt', { type: 'text/plain;charset=utf-8' });
}
