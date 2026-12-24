export interface FontMetadata {
  fileName: string;
  fileSizeBytes: number;
  format: 'TTF' | 'OTF' | 'WOFF' | 'WOFF2' | 'Unknown';
  cssFormatHint: string;
  familyName: string;
  subfamily: string;
  fullName: string;
  postScriptName: string;
  version: string;
  designer: string;
  copyright: string;
  weightClass: number | null;
  isItalic: boolean;
  unitsPerEm: number | null;
  numGlyphs: number | null;
  tables: string[];
}

export function detectFontFormat(fileName: string, buffer: ArrayBuffer): {
  format: FontMetadata['format'];
  cssFormatHint: string;
} {
  const bytes = new Uint8Array(buffer.slice(0, 4));
  const sig = String.fromCharCode(...bytes);
  if (sig === 'wOF2') return { format: 'WOFF2', cssFormatHint: 'woff2' };
  if (sig === 'wOFF') return { format: 'WOFF', cssFormatHint: 'woff' };
  if (sig === 'OTTO') return { format: 'OTF', cssFormatHint: 'opentype' };
  if (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) {
    return { format: 'TTF', cssFormatHint: 'truetype' };
  }
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.woff2')) return { format: 'WOFF2', cssFormatHint: 'woff2' };
  if (lower.endsWith('.woff')) return { format: 'WOFF', cssFormatHint: 'woff' };
  if (lower.endsWith('.otf')) return { format: 'OTF', cssFormatHint: 'opentype' };
  if (lower.endsWith('.ttf')) return { format: 'TTF', cssFormatHint: 'truetype' };
  return { format: 'Unknown', cssFormatHint: 'truetype' };
}

function decodeUtf16Be(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const code = (bytes[i] << 8) | bytes[i + 1];
    if (code === 0) continue;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

function decodeMacRoman(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0) continue;
    out += String.fromCharCode(bytes[i]);
  }
  return out.trim();
}

/**
 * Lightweight SFNT binary parser for TTF / OTF metadata (name, head, OS/2, maxp tables).
 * Gracefully falls back to filename metadata for compressed WOFF/WOFF2 binaries.
 */
export function parseFontMetadata(fileName: string, buffer: ArrayBuffer): FontMetadata {
  const { format, cssFormatHint } = detectFontFormat(fileName, buffer);
  const fallbackFamily = fileName
    .replace(/\.(ttf|otf|woff2?|eot)$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim() || 'CustomFont';

  const meta: FontMetadata = {
    fileName,
    fileSizeBytes: buffer.byteLength,
    format,
    cssFormatHint,
    familyName: fallbackFamily,
    subfamily: 'Regular',
    fullName: fallbackFamily,
    postScriptName: fallbackFamily.replace(/\s+/g, '-'),
    version: '—',
    designer: '—',
    copyright: '—',
    weightClass: null,
    isItalic: /italic|oblique/i.test(fileName),
    unitsPerEm: null,
    numGlyphs: null,
    tables: [],
  };

  if (format !== 'TTF' && format !== 'OTF') {
    return meta;
  }

  try {
    const view = new DataView(buffer);
    if (buffer.byteLength < 12) return meta;
    const numTables = view.getUint16(4, false);
    const tableOffsets = new Map<string, { offset: number; length: number }>();
    for (let i = 0; i < numTables; i++) {
      const entry = 12 + i * 16;
      if (entry + 16 > buffer.byteLength) break;
      const tag = String.fromCharCode(
        view.getUint8(entry),
        view.getUint8(entry + 1),
        view.getUint8(entry + 2),
        view.getUint8(entry + 3)
      );
      const offset = view.getUint32(entry + 8, false);
      const length = view.getUint32(entry + 12, false);
      tableOffsets.set(tag, { offset, length });
      meta.tables.push(tag.trim());
    }

    // head table -> unitsPerEm
    const head = tableOffsets.get('head');
    if (head && head.offset + 20 <= buffer.byteLength) {
      meta.unitsPerEm = view.getUint16(head.offset + 18, false);
    }

    // maxp table -> numGlyphs
    const maxp = tableOffsets.get('maxp');
    if (maxp && maxp.offset + 6 <= buffer.byteLength) {
      meta.numGlyphs = view.getUint16(maxp.offset + 4, false);
    }

    // OS/2 table -> weightClass & italic flag
    const os2 = tableOffsets.get('OS/2');
    if (os2 && os2.offset + 64 <= buffer.byteLength) {
      meta.weightClass = view.getUint16(os2.offset + 4, false);
      const fsSelection = view.getUint16(os2.offset + 62, false);
      meta.isItalic = (fsSelection & 1) !== 0;
    }

    // name table -> strings
    const nameTbl = tableOffsets.get('name');
    if (nameTbl && nameTbl.offset + 6 <= buffer.byteLength) {
      const count = view.getUint16(nameTbl.offset + 2, false);
      const stringOffset = view.getUint16(nameTbl.offset + 4, false);
      const storageStart = nameTbl.offset + stringOffset;
      const records = new Map<number, string>();

      for (let i = 0; i < count; i++) {
        const recPos = nameTbl.offset + 6 + i * 12;
        if (recPos + 12 > buffer.byteLength) break;
        const platformId = view.getUint16(recPos, false);
        const nameId = view.getUint16(recPos + 6, false);
        const len = view.getUint16(recPos + 8, false);
        const off = view.getUint16(recPos + 10, false);
        const absStart = storageStart + off;
        if (absStart + len > buffer.byteLength) continue;
        const slice = new Uint8Array(buffer, absStart, len);

        if (platformId === 3 || platformId === 0) {
          const val = decodeUtf16Be(slice);
          if (val && (!records.has(nameId) || platformId === 3)) {
            records.set(nameId, val);
          }
        } else if (platformId === 1 && !records.has(nameId)) {
          const val = decodeMacRoman(slice);
          if (val) records.set(nameId, val);
        }
      }

      if (records.get(1)) meta.familyName = records.get(1)!;
      if (records.get(2)) meta.subfamily = records.get(2)!;
      if (records.get(4)) meta.fullName = records.get(4)!;
      if (records.get(5)) meta.version = records.get(5)!;
      if (records.get(6)) meta.postScriptName = records.get(6)!;
      if (records.get(0)) meta.copyright = records.get(0)!;
      if (records.get(9)) meta.designer = records.get(9)!;
    }
  } catch {
    // Keep graceful fallback metadata
  }

  return meta;
}

export function buildFontFaceCss(options: {
  familyName: string;
  fileName: string;
  cssFormatHint: string;
  weight?: number | string;
  style?: 'normal' | 'italic';
  display?: 'swap' | 'block' | 'fallback' | 'optional';
  baseUrl?: string;
  dataUri?: string;
}): string {
  const safeFamily = options.familyName.replace(/['"]/g, '');
  const src = options.dataUri
    ? `url('${options.dataUri}') format('${options.cssFormatHint}')`
    : `url('${(options.baseUrl || '/fonts/').replace(/\/?$/, '/')}${options.fileName}') format('${options.cssFormatHint}')`;

  return `@font-face {
  font-family: '${safeFamily}';
  src: ${src};
  font-weight: ${options.weight ?? 400};
  font-style: ${options.style ?? 'normal'};
  font-display: ${options.display ?? 'swap'};
}`;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
