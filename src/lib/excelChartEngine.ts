import ExcelJS from 'exceljs';

export type ChartType = 'bar' | 'horizontal-bar' | 'line' | 'area' | 'donut';
export type ChartAggregation = 'sum' | 'avg' | 'count' | 'first';
export type ChartThemeId = 'aurora' | 'ocean' | 'emerald' | 'sunset' | 'corporate' | 'mono';

export interface ChartTheme {
  id: ChartThemeId;
  labelAr: string;
  labelEn: string;
  colors: string[];
  bgDark: string;
  bgLight: string;
}

export const CHART_THEMES: readonly ChartTheme[] = [
  {
    id: 'aurora',
    labelAr: 'شفق أرجواني',
    labelEn: 'Aurora',
    colors: ['#7c3aed', '#ec4899', '#06b6d4', '#f59e0b', '#10b981', '#8b5cf6', '#f43f5e', '#38bdf8'],
    bgDark: '#0f172a',
    bgLight: '#ffffff',
  },
  {
    id: 'ocean',
    labelAr: 'محيط سماوي',
    labelEn: 'Ocean',
    colors: ['#0284c7', '#06b6d4', '#14b8a6', '#3b82f6', '#6366f1', '#22d3ee', '#0ea5e9', '#0f766e'],
    bgDark: '#0b1120',
    bgLight: '#f8fafc',
  },
  {
    id: 'emerald',
    labelAr: 'زمردي احترافي',
    labelEn: 'Emerald',
    colors: ['#059669', '#10b981', '#34d399', '#0d9488', '#84cc16', '#22c55e', '#14b8a6', '#047857'],
    bgDark: '#052e16',
    bgLight: '#ffffff',
  },
  {
    id: 'sunset',
    labelAr: 'غروب دافئ',
    labelEn: 'Sunset',
    colors: ['#f97316', '#ef4444', '#f59e0b', '#ec4899', '#a855f7', '#fb923c', '#eab308', '#e11d48'],
    bgDark: '#1c1017',
    bgLight: '#fffaf5',
  },
  {
    id: 'corporate',
    labelAr: 'شركات كلاسيك',
    labelEn: 'Corporate',
    colors: ['#1d4ed8', '#334155', '#0f766e', '#b45309', '#4338ca', '#64748b', '#0369a1', '#be123c'],
    bgDark: '#0f172a',
    bgLight: '#ffffff',
  },
  {
    id: 'mono',
    labelAr: 'أحادي حديث',
    labelEn: 'Monochrome',
    colors: ['#0f172a', '#334155', '#475569', '#64748b', '#94a3b8', '#1e293b', '#cbd5e1', '#020617'],
    bgDark: '#09090b',
    bgLight: '#ffffff',
  },
] as const;

export interface ParsedTabularDataset {
  sheetName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  numericColumns: string[];
}

export interface ChartSeriesPoint {
  label: string;
  values: number[];
}

export interface BuiltChartData {
  labels: string[];
  seriesNames: string[];
  series: number[][]; // [seriesIdx][labelIdx]
  totals: number[];
}

export interface ChartRenderOptions {
  chartType: ChartType;
  title: string;
  subtitle: string;
  themeId: ChartThemeId;
  darkBg: boolean;
  showGrid: boolean;
  showValues: boolean;
  showLegend: boolean;
  width: number;
  height: number;
}

export const SAMPLE_SALES_DATASET: ParsedTabularDataset = {
  sheetName: 'Sales_2026',
  headers: ['Quarter / الربع', 'Revenue / الإيرادات', 'Expenses / المصروفات', 'Profit / الربح'],
  rows: [
    ['Q1 2026', 48500, 29400, 19100],
    ['Q2 2026', 62300, 34200, 28100],
    ['Q3 2026', 57800, 31500, 26300],
    ['Q4 2026', 84200, 41900, 42300],
  ],
  numericColumns: ['Revenue / الإيرادات', 'Expenses / المصروفات', 'Profit / الربح'],
};

function toNumber(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = String(v ?? '')
    .trim()
    .replace(/,/g, '')
    .replace(/[$€£¥%]/g, '')
    .replace(/\s+/g, '');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function detectNumericColumns(headers: string[], rows: Array<Array<string | number>>): string[] {
  return headers.filter((_, colIdx) => {
    let numericCount = 0;
    let nonEmpty = 0;
    for (const r of rows) {
      const val = r[colIdx];
      if (String(val ?? '').trim() === '') continue;
      nonEmpty += 1;
      if (toNumber(val) !== null) numericCount += 1;
    }
    return nonEmpty > 0 && numericCount / nonEmpty >= 0.6;
  });
}

function parseCsvLines(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = clean.split('\n').find((l) => l.trim().length > 0) ?? '';
  const delim =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ';'
      : firstLine.includes('\t') && !firstLine.includes(',')
        ? '\t'
        : ',';

  const result: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) result.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) result.push(row);
  return result;
}

export async function parseExcelOrCsvFile(file: File): Promise<ParsedTabularDataset> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const matrix = parseCsvLines(text);
    if (matrix.length < 2) {
      throw new Error('File must contain a header row and at least one data row.');
    }
    const headers = matrix[0].map((h, i) => h || `Column ${i + 1}`);
    const rows = matrix.slice(1).map((r) => headers.map((_, i) => r[i] ?? ''));
    return {
      sheetName: file.name.replace(/\.[^.]+$/, ''),
      headers,
      rows,
      numericColumns: detectNumericColumns(headers, rows),
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2) {
    throw new Error('Workbook has no usable table rows.');
  }

  const headerRow = sheet.getRow(1);
  const colCount = Math.max(headerRow.cellCount, sheet.columnCount);
  const headers: string[] = [];
  for (let c = 1; c <= colCount; c++) {
    const val = headerRow.getCell(c).text?.trim();
    headers.push(val || `Col ${c}`);
  }

  const rows: Array<Array<string | number>> = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const vals: Array<string | number> = [];
    let hasValue = false;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      const raw = cell.value;
      let out: string | number = '';
      if (typeof raw === 'number') {
        out = raw;
        hasValue = true;
      } else if (raw && typeof raw === 'object' && 'result' in raw) {
        const res = (raw as { result: unknown }).result;
        out = typeof res === 'number' ? res : String(res ?? '');
        if (String(out).trim()) hasValue = true;
      } else {
        out = cell.text?.trim() ?? '';
        if (out) hasValue = true;
      }
      vals.push(out);
    }
    if (hasValue) rows.push(vals);
  });

  if (!rows.length) {
    throw new Error('No data rows found in the first worksheet.');
  }

  return {
    sheetName: sheet.name,
    headers,
    rows,
    numericColumns: detectNumericColumns(headers, rows),
  };
}

export function buildChartData(
  dataset: ParsedTabularDataset,
  labelColumn: string,
  valueColumns: string[],
  aggregation: ChartAggregation,
  maxCategories = 18
): BuiltChartData {
  const labelIdx = Math.max(0, dataset.headers.indexOf(labelColumn));
  const valIndices = valueColumns
    .map((c) => dataset.headers.indexOf(c))
    .filter((i) => i >= 0);

  const effectiveCols = valIndices.length > 0 ? valIndices : [dataset.headers.length > 1 ? 1 : 0];
  const seriesNames = effectiveCols.map((i) => dataset.headers[i]);

  const bucketMap = new Map<string, number[][]>();
  for (const row of dataset.rows) {
    const rawLabel = String(row[labelIdx] ?? '').trim() || '—';
    if (!bucketMap.has(rawLabel)) {
      bucketMap.set(
        rawLabel,
        effectiveCols.map(() => [])
      );
    }
    const buckets = bucketMap.get(rawLabel)!;
    effectiveCols.forEach((colIdx, sIdx) => {
      const num = toNumber(row[colIdx]);
      if (num !== null) {
        buckets[sIdx].push(num);
      } else if (aggregation === 'count') {
        if (String(row[colIdx] ?? '').trim()) buckets[sIdx].push(1);
      }
    });
  }

  const entries = Array.from(bucketMap.entries()).slice(0, maxCategories);
  const labels = entries.map(([label]) => label);
  const series: number[][] = effectiveCols.map((_, sIdx) =>
    entries.map(([, buckets]) => {
      const nums = buckets[sIdx];
      if (!nums.length) return 0;
      if (aggregation === 'count') return nums.length;
      if (aggregation === 'first') return Number(nums[0].toFixed(2));
      const sum = nums.reduce((a, b) => a + b, 0);
      if (aggregation === 'avg') return Number((sum / nums.length).toFixed(2));
      return Number(sum.toFixed(2));
    })
  );

  const totals = series.map((arr) => Number(arr.reduce((a, b) => a + b, 0).toFixed(2)));
  return { labels, seriesNames, series, totals };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function buildChartSvg(data: BuiltChartData, opts: ChartRenderOptions): string {
  const theme = CHART_THEMES.find((t) => t.id === opts.themeId) ?? CHART_THEMES[0];
  const W = opts.width || 1200;
  const H = opts.height || 680;
  const bg = opts.darkBg ? theme.bgDark : theme.bgLight;
  const fg = opts.darkBg ? '#f8fafc' : '#0f172a';
  const muted = opts.darkBg ? '#94a3b8' : '#64748b';
  const gridColor = opts.darkBg ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.18)';

  const padTop = opts.title || opts.subtitle ? 105 : 48;
  const padBottom = opts.showLegend ? 105 : 68;
  const padLeft = opts.chartType === 'horizontal-bar' ? 148 : 82;
  const padRight = 52;
  const plotW = Math.max(100, W - padLeft - padRight);
  const plotH = Math.max(100, H - padTop - padBottom);

  const elements: string[] = [];
  elements.push(`<rect width="${W}" height="${H}" rx="20" fill="${bg}"/>`);

  // Header
  if (opts.title) {
    elements.push(
      `<text x="48" y="54" fill="${fg}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="28" font-weight="800">${escapeXml(opts.title)}</text>`
    );
  }
  if (opts.subtitle) {
    elements.push(
      `<text x="48" y="82" fill="${muted}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="14" font-weight="500">${escapeXml(opts.subtitle)}</text>`
    );
  }

  const count = data.labels.length;
  const sCount = data.series.length;

  if (count === 0 || sCount === 0) {
    elements.push(
      `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="${muted}" font-size="18">No data available</text>`
    );
  } else if (opts.chartType === 'donut') {
    const values = data.series[0].map((v) => Math.max(0, v));
    const sum = values.reduce((a, b) => a + b, 0) || 1;
    const cx = W * 0.42;
    const cy = padTop + plotH / 2;
    const outerR = Math.min(plotW * 0.36, plotH * 0.45);
    const innerR = outerR * 0.56;
    let angle = -Math.PI / 2;

    values.forEach((v, i) => {
      const slice = (v / sum) * Math.PI * 2;
      const a0 = angle;
      const a1 = angle + Math.max(slice, 0.0001);
      angle = a1;
      const large = slice > Math.PI ? 1 : 0;
      const x1 = cx + Math.cos(a0) * outerR;
      const y1 = cy + Math.sin(a0) * outerR;
      const x2 = cx + Math.cos(a1) * outerR;
      const y2 = cy + Math.sin(a1) * outerR;
      const x3 = cx + Math.cos(a1) * innerR;
      const y3 = cy + Math.sin(a1) * innerR;
      const x4 = cx + Math.cos(a0) * innerR;
      const y4 = cy + Math.sin(a0) * innerR;
      const color = theme.colors[i % theme.colors.length];
      elements.push(
        `<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${outerR} ${outerR} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} L ${x3.toFixed(2)} ${y3.toFixed(2)} A ${innerR} ${innerR} 0 ${large} 0 ${x4.toFixed(2)} ${y4.toFixed(2)} Z" fill="${color}" stroke="${bg}" stroke-width="2"/>`
      );
      if (opts.showValues && slice > 0.25) {
        const mid = (a0 + a1) / 2;
        const lr = (outerR + innerR) / 2;
        const pct = `${Math.round((v / sum) * 100)}%`;
        elements.push(
          `<text x="${(cx + Math.cos(mid) * lr).toFixed(1)}" y="${(cy + Math.sin(mid) * lr + 4).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-family="JetBrains Mono, monospace" font-size="13" font-weight="700">${pct}</text>`
        );
      }
    });

    // Center total
    elements.push(
      `<text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="${fg}" font-family="JetBrains Mono, monospace" font-size="24" font-weight="800">${formatCompact(sum)}</text>`
    );
    elements.push(
      `<text x="${cx}" y="${cy + 18}" text-anchor="middle" fill="${muted}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="12">${escapeXml(data.seriesNames[0] || 'Total')}</text>`
    );

    // Side Legend for Donut
    const lx = W * 0.68;
    let ly = Math.max(padTop + 20, cy - Math.min(count, 10) * 14);
    data.labels.slice(0, 12).forEach((lbl, i) => {
      const color = theme.colors[i % theme.colors.length];
      const pct = ((values[i] / sum) * 100).toFixed(1);
      elements.push(`<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="4" fill="${color}"/>`);
      elements.push(
        `<text x="${lx + 22}" y="${ly}" fill="${fg}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="13" font-weight="600">${escapeXml(lbl.slice(0, 22))}</text>`
      );
      elements.push(
        `<text x="${W - 44}" y="${ly}" text-anchor="end" fill="${muted}" font-family="JetBrains Mono, monospace" font-size="12">${formatCompact(values[i])} (${pct}%)</text>`
      );
      ly += 28;
    });
  } else if (opts.chartType === 'horizontal-bar') {
    const maxVal = Math.max(1, ...data.series.flat().map((v) => Math.max(0, v))) * 1.12;
    const ticks = 5;
    for (let t = 0; t <= ticks; t++) {
      const gx = padLeft + (t / ticks) * plotW;
      if (opts.showGrid) {
        elements.push(`<line x1="${gx}" y1="${padTop}" x2="${gx}" y2="${padTop + plotH}" stroke="${gridColor}" stroke-width="1"/>`);
      }
      elements.push(
        `<text x="${gx}" y="${padTop + plotH + 22}" text-anchor="middle" fill="${muted}" font-family="JetBrains Mono, monospace" font-size="12">${formatCompact((t / ticks) * maxVal)}</text>`
      );
    }
    const rowH = plotH / count;
    const barGap = 4;
    const barH = Math.max(6, Math.min(28, (rowH * 0.72 - barGap * (sCount - 1)) / sCount));
    data.labels.forEach((lbl, idx) => {
      const cy = padTop + idx * rowH + rowH / 2;
      elements.push(
        `<text x="${padLeft - 14}" y="${cy + 4}" text-anchor="end" fill="${fg}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="13" font-weight="600">${escapeXml(lbl.slice(0, 18))}</text>`
      );
      const totalBarsH = sCount * barH + (sCount - 1) * barGap;
      data.series.forEach((arr, sIdx) => {
        const val = Math.max(0, arr[idx] ?? 0);
        const bw = (val / maxVal) * plotW;
        const by = cy - totalBarsH / 2 + sIdx * (barH + barGap);
        const color = theme.colors[sIdx % theme.colors.length];
        elements.push(`<rect x="${padLeft}" y="${by.toFixed(1)}" width="${Math.max(2, bw).toFixed(1)}" height="${barH.toFixed(1)}" rx="5" fill="${color}"/>`);
        if (opts.showValues) {
          elements.push(
            `<text x="${(padLeft + bw + 8).toFixed(1)}" y="${(by + barH / 2 + 4).toFixed(1)}" fill="${fg}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700">${formatCompact(val)}</text>`
          );
        }
      });
    });
  } else {
    // Vertical Bar / Line / Area
    const maxVal = Math.max(1, ...data.series.flat().map((v) => Math.max(0, v))) * 1.15;
    const ticks = 5;
    for (let t = 0; t <= ticks; t++) {
      const gy = padTop + plotH - (t / ticks) * plotH;
      if (opts.showGrid) {
        elements.push(`<line x1="${padLeft}" y1="${gy}" x2="${padLeft + plotW}" y2="${gy}" stroke="${gridColor}" stroke-width="1"/>`);
      }
      elements.push(
        `<text x="${padLeft - 12}" y="${gy + 4}" text-anchor="end" fill="${muted}" font-family="JetBrains Mono, monospace" font-size="12">${formatCompact((t / ticks) * maxVal)}</text>`
      );
    }

    const slotW = plotW / count;
    // X axis labels
    data.labels.forEach((lbl, idx) => {
      const x = padLeft + idx * slotW + slotW / 2;
      elements.push(
        `<text x="${x}" y="${padTop + plotH + 24}" text-anchor="middle" fill="${fg}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="12" font-weight="600">${escapeXml(lbl.slice(0, 14))}</text>`
      );
    });

    if (opts.chartType === 'bar') {
      const groupW = slotW * 0.72;
      const barGap = 4;
      const barW = Math.max(6, Math.min(48, (groupW - barGap * (sCount - 1)) / sCount));
      const actualGroupW = sCount * barW + (sCount - 1) * barGap;

      data.series.forEach((arr, sIdx) => {
        const color = theme.colors[sIdx % theme.colors.length];
        arr.forEach((rawVal, idx) => {
          const val = Math.max(0, rawVal);
          const bh = (val / maxVal) * plotH;
          const bx = padLeft + idx * slotW + (slotW - actualGroupW) / 2 + sIdx * (barW + barGap);
          const by = padTop + plotH - bh;
          elements.push(`<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="6" fill="${color}"/>`);
          if (opts.showValues) {
            elements.push(
              `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 7).toFixed(1)}" text-anchor="middle" fill="${fg}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700">${formatCompact(val)}</text>`
            );
          }
        });
      });
    } else {
      // Line or Area
      const defs: string[] = [];
      data.series.forEach((arr, sIdx) => {
        const color = theme.colors[sIdx % theme.colors.length];
        const pts = arr.map((rawVal, idx) => {
          const val = Math.max(0, rawVal);
          const x = padLeft + idx * slotW + slotW / 2;
          const y = padTop + plotH - (val / maxVal) * plotH;
          return { x, y, val };
        });
        const pathD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
        if (opts.chartType === 'area' && pts.length > 0) {
          const gradId = `areaGrad${sIdx}`;
          defs.push(
            `<linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${color}" stop-opacity="0.38"/><stop offset="100%" stop-color="${color}" stop-opacity="0.02"/></linearGradient>`
          );
          const baseline = padTop + plotH;
          const areaD = `${pathD} L ${pts[pts.length - 1].x.toFixed(1)} ${baseline} L ${pts[0].x.toFixed(1)} ${baseline} Z`;
          elements.push(`<path d="${areaD}" fill="url(#${gradId})"/>`);
        }
        elements.push(`<path d="${pathD}" fill="none" stroke="${color}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`);
        pts.forEach((p) => {
          elements.push(`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5" fill="${bg}" stroke="${color}" stroke-width="3"/>`);
          if (opts.showValues) {
            elements.push(
              `<text x="${p.x.toFixed(1)}" y="${(p.y - 12).toFixed(1)}" text-anchor="middle" fill="${fg}" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700">${formatCompact(p.val)}</text>`
            );
          }
        });
      });
      if (defs.length) {
        elements.unshift(`<defs>${defs.join('')}</defs>`);
      }
    }
  }

  // Bottom Legend for non-donut charts
  if (opts.showLegend && opts.chartType !== 'donut' && data.seriesNames.length > 0) {
    let lx = 48;
    const ly = H - 30;
    data.seriesNames.forEach((name, sIdx) => {
      const color = theme.colors[sIdx % theme.colors.length];
      elements.push(`<rect x="${lx}" y="${ly - 11}" width="14" height="14" rx="4" fill="${color}"/>`);
      elements.push(
        `<text x="${lx + 20}" y="${ly}" fill="${fg}" font-family="Cairo, Plus Jakarta Sans, sans-serif" font-size="13" font-weight="600">${escapeXml(name.slice(0, 24))}</text>`
      );
      lx += Math.max(120, name.length * 9 + 50);
    });
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${elements.join('')}</svg>`;
}

export async function svgToPngBlob(svg: string, width = 1600, height = 900): Promise<Blob> {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to rasterize SVG'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG export failed'))),
        'image/png',
        1
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
