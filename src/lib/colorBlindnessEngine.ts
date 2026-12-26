export type VisionDeficiencyId =
  | 'normal'
  | 'protanopia'
  | 'protanomaly'
  | 'deuteranopia'
  | 'deuteranomaly'
  | 'tritanopia'
  | 'tritanomaly'
  | 'achromatopsia'
  | 'achromatomaly';

export interface VisionDeficiencyMeta {
  id: VisionDeficiencyId;
  nameAr: string;
  nameEn: string;
  shortAr: string;
  shortEn: string;
  prevalenceAr: string;
  prevalenceEn: string;
  descAr: string;
  descEn: string;
}

export const VISION_MODES: VisionDeficiencyMeta[] = [
  {
    id: 'normal',
    nameAr: 'الرؤية الطبيعية',
    nameEn: 'Normal Vision',
    shortAr: 'طبيعي',
    shortEn: 'Normal',
    prevalenceAr: '~92%',
    prevalenceEn: '~92%',
    descAr: 'رؤية ثلاثية الألوان كاملة دون أي قصور لوني.',
    descEn: 'Full trichromatic vision with all three cone types active.',
  },
  {
    id: 'protanopia',
    nameAr: 'بروتانوبيا (عمى الأحمر)',
    nameEn: 'Protanopia (Red-Blind)',
    shortAr: 'بروتانوبيا',
    shortEn: 'Protanopia',
    prevalenceAr: '~1% ذكور',
    prevalenceEn: '~1% males',
    descAr: 'غياب مستقبلات اللون الأحمر؛ يبدو الأحمر داكناً ويشبه الأخضر/البني.',
    descEn: 'Missing L-cones; reds look dark and merge with greens and browns.',
  },
  {
    id: 'protanomaly',
    nameAr: 'بروتانومالي (ضعف الأحمر)',
    nameEn: 'Protanomaly (Red-Weak)',
    shortAr: 'بروتانومالي',
    shortEn: 'Protanomaly',
    prevalenceAr: '~1% ذكور',
    prevalenceEn: '~1% males',
    descAr: 'حساسية منخفضة للون الأحمر تجعل التدرجات الحمراء تميل للأخضر.',
    descEn: 'Shifted L-cones reducing red sensitivity and saturation.',
  },
  {
    id: 'deuteranopia',
    nameAr: 'ديوتيرانوبيا (عمى الأخضر)',
    nameEn: 'Deuteranopia (Green-Blind)',
    shortAr: 'ديوتيرانوبيا',
    shortEn: 'Deuteranopia',
    prevalenceAr: '~1% ذكور',
    prevalenceEn: '~1% males',
    descAr: 'غياب مستقبلات الأخضر؛ يصعب التمييز بين الأحمر والأخضر.',
    descEn: 'Missing M-cones; classic red-green confusion without brightness loss.',
  },
  {
    id: 'deuteranomaly',
    nameAr: 'ديوتيرانومالي (ضعف الأخضر)',
    nameEn: 'Deuteranomaly (Green-Weak)',
    shortAr: 'ديوتيرانومالي',
    shortEn: 'Deuteranomaly',
    prevalenceAr: '~5% ذكور',
    prevalenceEn: '~5% males',
    descAr: 'أكثر أنواع ضعف تمييز الألوان شيوعاً عالمياً.',
    descEn: 'Most common color vision deficiency worldwide.',
  },
  {
    id: 'tritanopia',
    nameAr: 'تريتانوبيا (عمى الأزرق)',
    nameEn: 'Tritanopia (Blue-Blind)',
    shortAr: 'تريتانوبيا',
    shortEn: 'Tritanopia',
    prevalenceAr: '<0.01%',
    prevalenceEn: '<0.01%',
    descAr: 'غياب مستقبلات الأزرق؛ يتداخل الأزرق مع الأخضر والأصفر مع الوردي.',
    descEn: 'Missing S-cones; blue blends with green and yellow with pink.',
  },
  {
    id: 'tritanomaly',
    nameAr: 'تريتانومالي (ضعف الأزرق)',
    nameEn: 'Tritanomaly (Blue-Weak)',
    shortAr: 'تريتانومالي',
    shortEn: 'Tritanomaly',
    prevalenceAr: 'نادر',
    prevalenceEn: 'Rare',
    descAr: 'ضعف جزئي في تمييز التدرجات الزرقاء والصفراء.',
    descEn: 'Reduced S-cone sensitivity affecting blue-yellow contrast.',
  },
  {
    id: 'achromatopsia',
    nameAr: 'أكروماتوبسيا (عمى كلي)',
    nameEn: 'Achromatopsia (Monochrome)',
    shortAr: 'أكروماتوبسيا',
    shortEn: 'Achromatopsia',
    prevalenceAr: '~0.003%',
    prevalenceEn: '~0.003%',
    descAr: 'رؤية بالرمادي فقط؛ يعتمد الوضوح تماماً على تباين الإضاءة.',
    descEn: 'Pure grayscale vision; clarity depends solely on luminance contrast.',
  },
  {
    id: 'achromatomaly',
    nameAr: 'أكروماتومالي (ضعف كلي)',
    nameEn: 'Achromatomaly (Partial Mono)',
    shortAr: 'أكروماتومالي',
    shortEn: 'Achromatomaly',
    prevalenceAr: 'نادر جداً',
    prevalenceEn: 'Very rare',
    descAr: 'انخفاض شديد في تشبع جميع الألوان مع بقاء أثر لوني طفيف.',
    descEn: 'Severely muted color saturation with faint residual hue perception.',
  },
];

// Standard 3x3 linear RGB matrices (Viénot 1999 & Machado 2009 approximations)
const MATRIX_MAP: Partial<Record<VisionDeficiencyId, [number, number, number, number, number, number, number, number, number]>> = {
  protanopia: [
    0.56667, 0.43333, 0.0,
    0.55833, 0.44167, 0.0,
    0.0, 0.24167, 0.75833,
  ],
  protanomaly: [
    0.81667, 0.18333, 0.0,
    0.33333, 0.66667, 0.0,
    0.0, 0.125, 0.875,
  ],
  deuteranopia: [
    0.625, 0.375, 0.0,
    0.7, 0.3, 0.0,
    0.0, 0.3, 0.7,
  ],
  deuteranomaly: [
    0.8, 0.2, 0.0,
    0.25833, 0.74167, 0.0,
    0.0, 0.14167, 0.85833,
  ],
  tritanopia: [
    0.95, 0.05, 0.0,
    0.0, 0.43333, 0.56667,
    0.0, 0.475, 0.525,
  ],
  tritanomaly: [
    0.96667, 0.03333, 0.0,
    0.0, 0.73333, 0.26667,
    0.0, 0.18333, 0.81667,
  ],
  achromatopsia: [
    0.2126, 0.7152, 0.0722,
    0.2126, 0.7152, 0.0722,
    0.2126, 0.7152, 0.0722,
  ],
  achromatomaly: [
    0.618, 0.320, 0.062,
    0.163, 0.775, 0.062,
    0.163, 0.320, 0.516,
  ],
};

// Precomputed 256-entry sRGB -> linear float LUT
const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i += 1) {
  const s = i / 255;
  SRGB_TO_LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linToSrgbByte(v: number): number {
  const c = v <= 0 ? 0 : v >= 1 ? 1 : v;
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(s * 255)));
}

export interface SimulationStats {
  avgShiftPct: number;
  affectedPixelsPct: number;
}

export function simulateImageData(
  source: ImageData,
  mode: VisionDeficiencyId
): { imageData: ImageData; stats: SimulationStats } {
  const out = new Uint8ClampedArray(source.data.length);
  if (mode === 'normal') {
    out.set(source.data);
    return {
      imageData: new ImageData(out, source.width, source.height),
      stats: { avgShiftPct: 0, affectedPixelsPct: 0 },
    };
  }

  const m = MATRIX_MAP[mode]!;
  const src = source.data;
  const pixelCount = source.width * source.height;
  let totalDelta = 0;
  let affected = 0;

  for (let i = 0; i < src.length; i += 4) {
    const r0 = src[i];
    const g0 = src[i + 1];
    const b0 = src[i + 2];
    const a0 = src[i + 3];

    const rl = SRGB_TO_LIN[r0];
    const gl = SRGB_TO_LIN[g0];
    const bl = SRGB_TO_LIN[b0];

    const r1 = linToSrgbByte(m[0] * rl + m[1] * gl + m[2] * bl);
    const g1 = linToSrgbByte(m[3] * rl + m[4] * gl + m[5] * bl);
    const b1 = linToSrgbByte(m[6] * rl + m[7] * gl + m[8] * bl);

    out[i] = r1;
    out[i + 1] = g1;
    out[i + 2] = b1;
    out[i + 3] = a0;

    if (a0 > 16) {
      const dist = Math.hypot(r1 - r0, g1 - g0, b1 - b0) / 441.67; // max sqrt(3*255^2)
      totalDelta += dist;
      if (dist > 0.08) affected += 1;
    }
  }

  return {
    imageData: new ImageData(out, source.width, source.height),
    stats: {
      avgShiftPct: pixelCount > 0 ? Math.round((totalDelta / pixelCount) * 1000) / 10 : 0,
      affectedPixelsPct: pixelCount > 0 ? Math.round((affected / pixelCount) * 1000) / 10 : 0,
    },
  };
}

/**
 * Generates a realistic UI Dashboard & Palette sample canvas so designers can test all 8 vision modes instantly.
 */
export function createSampleUiAccessibilityCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 560;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 960, 560);

  // Header
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 960, 68);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Accessibility QA Dashboard — Color Vision Sample', 32, 42);

  // Status badges row
  const badges: Array<[string, string, string]> = [
    ['Success • Paid', '#16a34a', '#ffffff'],
    ['Warning • Pending', '#eab308', '#0f172a'],
    ['Critical • Failed', '#dc2626', '#ffffff'],
    ['Info • Updated', '#2563eb', '#ffffff'],
    ['Promo • New', '#9333ea', '#ffffff'],
  ];
  badges.forEach(([txt, bg, fg], i) => {
    const x = 32 + i * 182;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, 96, 168, 44, 10);
    ctx.fill();
    ctx.fillStyle = fg;
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(txt, x + 84, 123);
  });
  ctx.textAlign = 'start';

  // Bar Chart Card
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(32, 168, 560, 260, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Monthly Conversion vs Error Rate', 56, 202);

  const bars = [
    { label: 'Q1', val: 150, color: '#16a34a' },
    { label: 'Q2', val: 110, color: '#dc2626' },
    { label: 'Q3', val: 175, color: '#2563eb' },
    { label: 'Q4', val: 135, color: '#eab308' },
    { label: 'Q5', val: 162, color: '#14b8a6' },
    { label: 'Q6', val: 95, color: '#ec4899' },
  ];
  bars.forEach((b, i) => {
    const x = 66 + i * 82;
    const y = 388 - b.val;
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.roundRect(x, y, 52, b.val, [8, 8, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, x + 26, 408);
  });
  ctx.textAlign = 'start';

  // Color Wheel / Swatches Card
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(620, 168, 308, 260, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('Brand Spectrum Test', 644, 202);

  const slices = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899'];
  slices.forEach((col, i) => {
    const a0 = (i / slices.length) * Math.PI * 2;
    const a1 = ((i + 1) / slices.length) * Math.PI * 2;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(774, 312);
    ctx.arc(774, 312, 86, a0, a1);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(774, 312, 34, 0, Math.PI * 2);
  ctx.fill();

  // Bottom Color Strip
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(32, 452, 896, 80, 14);
  ctx.fill();
  ctx.stroke();

  const rainbow = ctx.createLinearGradient(56, 0, 904, 0);
  rainbow.addColorStop(0, '#dc2626');
  rainbow.addColorStop(0.2, '#f97316');
  rainbow.addColorStop(0.4, '#facc15');
  rainbow.addColorStop(0.55, '#22c55e');
  rainbow.addColorStop(0.75, '#0ea5e9');
  rainbow.addColorStop(0.9, '#6366f1');
  rainbow.addColorStop(1, '#d946ef');
  ctx.fillStyle = rainbow;
  ctx.beginPath();
  ctx.roundRect(56, 472, 848, 40, 10);
  ctx.fill();

  return c;
}

export async function exportComparisonReportPng(
  originalData: ImageData,
  simulatedData: ImageData,
  labelOriginal: string,
  labelSimulated: string,
  stats: SimulationStats
): Promise<Blob> {
  const pad = 28;
  const headerH = 68;
  const gap = 24;
  const w = originalData.width;
  const h = originalData.height;

  const canvas = document.createElement('canvas');
  canvas.width = w * 2 + gap + pad * 2;
  canvas.height = h + headerH + pad * 2 + 24;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`Color Vision Report — ${labelSimulated}`, pad, 38);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(
    `Avg color shift: ${stats.avgShiftPct}%  •  Noticeably affected pixels: ${stats.affectedPixelsPct}%`,
    pad,
    58
  );

  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const tctx = tmp.getContext('2d')!;

  tctx.putImageData(originalData, 0, 0);
  ctx.drawImage(tmp, pad, headerH + pad);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText(labelOriginal, pad, headerH + pad - 8);

  tctx.putImageData(simulatedData, 0, 0);
  ctx.drawImage(tmp, pad + w + gap, headerH + pad);
  ctx.fillText(labelSimulated, pad + w + gap, headerH + pad - 8);

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), 'image/png')
  );
}

export async function exportAll8GridReportPng(
  sourceData: ImageData,
  isAr: boolean
): Promise<Blob> {
  const deficiencyModes = VISION_MODES.filter((m) => m.id !== 'normal');
  const cols = 4;
  const rows = 2;
  const cellW = Math.min(420, sourceData.width);
  const cellH = Math.round((cellW / sourceData.width) * sourceData.height);
  const pad = 24;
  const gap = 16;
  const labelH = 30;
  const titleH = 56;

  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW + (cols - 1) * gap + pad * 2;
  canvas.height = titleH + rows * (cellH + labelH) + (rows - 1) * gap + pad * 2;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(
    isAr ? 'تقرير محاكاة عمى الألوان (8 أنواع)' : '8-Type Color Vision Deficiency Matrix Report',
    pad,
    38
  );

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = sourceData.width;
  srcCanvas.height = sourceData.height;
  srcCanvas.getContext('2d')!.putImageData(sourceData, 0, 0);

  const scaled = document.createElement('canvas');
  scaled.width = cellW;
  scaled.height = cellH;
  const sctx = scaled.getContext('2d')!;
  sctx.drawImage(srcCanvas, 0, 0, cellW, cellH);
  const scaledData = sctx.getImageData(0, 0, cellW, cellH);

  const tmp = document.createElement('canvas');
  tmp.width = cellW;
  tmp.height = cellH;
  const tctx = tmp.getContext('2d')!;

  deficiencyModes.forEach((mode, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (cellW + gap);
    const y = titleH + pad + row * (cellH + labelH + gap);

    const { imageData, stats } = simulateImageData(scaledData, mode.id);
    tctx.putImageData(imageData, 0, 0);
    ctx.drawImage(tmp, x, y);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(`${mode.shortEn} (Δ ${stats.avgShiftPct}%)`, x, y + cellH + 18);
  });

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Grid export failed'))), 'image/png')
  );
}
