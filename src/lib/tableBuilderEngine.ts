import ExcelJS from 'exceljs';

export type TableAlignment = 'left' | 'center' | 'right';
export type TableOutputFormat = 'markdown' | 'html' | 'csv' | 'ascii' | 'unicode' | 'json';

export interface TableGridData {
  headers: string[];
  rows: string[][];
  alignments: TableAlignment[];
}

export const SAMPLE_TABLE_DATA: TableGridData = {
  headers: ['Feature', 'Status', 'Mode', 'Export'],
  rows: [
    ['Charts Studio', 'Active', '100% Local', 'PNG / SVG'],
    ['Table Builder', 'Active', '100% Local', 'MD / HTML / ASCII'],
    ['Font Inspector', 'Active', '100% Local', 'CSS @font-face'],
    ['PDF Splitter', 'Active', '100% Local', 'XLSX / CSV'],
  ],
  alignments: ['left', 'center', 'center', 'right'],
};

function padText(text: string, width: number, align: TableAlignment): string {
  const clean = text ?? '';
  const diff = Math.max(0, width - clean.length);
  if (align === 'right') return ' '.repeat(diff) + clean;
  if (align === 'center') {
    const left = Math.floor(diff / 2);
    return ' '.repeat(left) + clean + ' '.repeat(diff - left);
  }
  return clean + ' '.repeat(diff);
}

function escapeHtml(text: string): string {
  return (text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeCsvCell(text: string): string {
  const val = text ?? '';
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

export function serializeTable(data: TableGridData, format: TableOutputFormat): string {
  const cols = data.headers.length;
  if (cols === 0) return '';
  const normAlign = (i: number): TableAlignment => data.alignments[i] ?? 'left';
  const normRows = data.rows.map((r) => data.headers.map((_, i) => r[i] ?? ''));

  if (format === 'markdown') {
    const sep = data.headers.map((_, i) => {
      const a = normAlign(i);
      if (a === 'center') return ':---:';
      if (a === 'right') return '---:';
      return '---';
    });
    const escMd = (s: string) => (s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
    const lines = [
      `| ${data.headers.map(escMd).join(' | ')} |`,
      `| ${sep.join(' | ')} |`,
      ...normRows.map((r) => `| ${r.map(escMd).join(' | ')} |`),
    ];
    return lines.join('\n');
  }

  if (format === 'csv') {
    return [
      data.headers.map(escapeCsvCell).join(','),
      ...normRows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
  }

  if (format === 'json') {
    const objs = normRows.map((r) => {
      const obj: Record<string, string> = {};
      data.headers.forEach((h, i) => {
        obj[h || `col_${i + 1}`] = r[i];
      });
      return obj;
    });
    return JSON.stringify(objs, null, 2);
  }

  if (format === 'html') {
    const ths = data.headers
      .map((h, i) => `      <th style="text-align:${normAlign(i)}">${escapeHtml(h)}</th>`)
      .join('\n');
    const trs = normRows
      .map(
        (r) =>
          `    <tr>\n${r
            .map((c, i) => `      <td style="text-align:${normAlign(i)}">${escapeHtml(c)}</td>`)
            .join('\n')}\n    </tr>`
      )
      .join('\n');
    return `<table>\n  <thead>\n    <tr>\n${ths}\n    </tr>\n  </thead>\n  <tbody>\n${trs}\n  </tbody>\n</table>`;
  }

  // ASCII or Unicode box table
  const widths = data.headers.map((h, i) =>
    Math.max(3, h.length, ...normRows.map((r) => (r[i] ?? '').length))
  );
  const isUni = format === 'unicode';
  const hLine = isUni ? '─' : '-';
  const vLine = isUni ? '│' : '|';
  const makeBorder = (l: string, m: string, r: string) =>
    `${l}${widths.map((w) => hLine.repeat(w + 2)).join(m)}${r}`;

  const top = isUni ? makeBorder('┌', '┬', '┐') : makeBorder('+', '+', '+');
  const mid = isUni ? makeBorder('├', '┼', '┤') : makeBorder('+', '+', '+');
  const bot = isUni ? makeBorder('└', '┴', '┘') : makeBorder('+', '+', '+');

  const formatRow = (row: string[]) =>
    `${vLine} ${row.map((c, i) => padText(c, widths[i], normAlign(i))).join(` ${vLine} `)} ${vLine}`;

  return [top, formatRow(data.headers), mid, ...normRows.map(formatRow), bot].join('\n');
}

export function parsePastedTableText(raw: string): TableGridData | null {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 1) return null;

  // Detect Markdown table
  if (lines[0].includes('|')) {
    const cleaned = lines
      .filter((l) => !/^\|?[\s:|-]+\|?$/.test(l) || l.replace(/[\s:|+-]/g, '').length > 0)
      .map((l) =>
        l
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim())
      );
    if (!cleaned.length) return null;
    const headers = cleaned[0];
    const rows = cleaned.slice(1).map((r) => headers.map((_, i) => r[i] ?? ''));
    return { headers, rows, alignments: headers.map(() => 'left') };
  }

  // Detect TSV or CSV
  const delim = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const matrix = lines.map((line) => line.split(delim).map((c) => c.trim().replace(/^"|"$/g, '')));
  const headers = matrix[0];
  const rows = matrix.slice(1).map((r) => headers.map((_, i) => r[i] ?? ''));
  return { headers, rows, alignments: headers.map(() => 'left') };
}

export async function importExcelToTable(file: File): Promise<TableGridData> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const parsed = parsePastedTableText(text);
    if (!parsed) throw new Error('Could not parse table from file.');
    return parsed;
  }
  const buffer = await file.arrayBuffer();
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws || ws.rowCount === 0) throw new Error('Empty workbook.');
  const maxCols = Math.min(20, Math.max(1, ws.columnCount || ws.getRow(1).cellCount));
  const headers: string[] = [];
  for (let c = 1; c <= maxCols; c++) {
    headers.push(ws.getRow(1).getCell(c).text?.trim() || `Col ${c}`);
  }
  const rows: string[][] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1 || rows.length >= 200) return;
    rows.push(headers.map((_, i) => row.getCell(i + 1).text?.trim() ?? ''));
  });
  return { headers, rows, alignments: headers.map(() => 'left') };
}
