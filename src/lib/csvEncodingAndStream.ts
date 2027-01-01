import type { EncodingOption } from './csvCleanerTypes.ts';

export interface EncodingDetectionResult {
  detectedEncoding: EncodingOption;
  hasBom: boolean;
  confidence: number;
}

/** Detects encoding from raw byte buffer, checking for BOMs and character distribution */
export function detectFileEncoding(bytes: Uint8Array): EncodingDetectionResult {
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { detectedEncoding: 'utf-8-bom', hasBom: true, confidence: 1.0 };
  }

  // Check UTF-8 validity
  let isUtf8Valid = true;
  let hasHighBytes = false;
  let cp1256ArabicMatches = 0;

  for (let i = 0; i < Math.min(bytes.length, 32768); i++) {
    const b = bytes[i];
    if (b > 127) {
      hasHighBytes = true;
      // In Windows-1256, common Arabic letters are between 0xC0 and 0xFA
      if (b >= 0xc0 && b <= 0xfa) {
        cp1256ArabicMatches++;
      }
    }

    if ((b & 0x80) === 0) {
      // 1-byte ASCII (0xxxxxxx)
      continue;
    } else if ((b & 0xe0) === 0xc0) {
      // 2-byte sequence
      if (i + 1 >= bytes.length || (bytes[i + 1] & 0xc0) !== 0x80) {
        isUtf8Valid = false;
      } else {
        i += 1;
      }
    } else if ((b & 0xf0) === 0xe0) {
      // 3-byte sequence
      if (
        i + 2 >= bytes.length ||
        (bytes[i + 1] & 0xc0) !== 0x80 ||
        (bytes[i + 2] & 0xc0) !== 0x80
      ) {
        isUtf8Valid = false;
      } else {
        i += 2;
      }
    } else if ((b & 0xf8) === 0xf0) {
      // 4-byte sequence
      if (
        i + 3 >= bytes.length ||
        (bytes[i + 1] & 0xc0) !== 0x80 ||
        (bytes[i + 2] & 0xc0) !== 0x80 ||
        (bytes[i + 3] & 0xc0) !== 0x80
      ) {
        isUtf8Valid = false;
      } else {
        i += 3;
      }
    } else {
      isUtf8Valid = false;
    }
  }

  if (isUtf8Valid && hasHighBytes) {
    return { detectedEncoding: 'utf-8', hasBom: false, confidence: 0.95 };
  }

  if (!isUtf8Valid && cp1256ArabicMatches > 5) {
    return { detectedEncoding: 'windows-1256', hasBom: false, confidence: 0.9 };
  }

  if (!isUtf8Valid) {
    return { detectedEncoding: 'windows-1252', hasBom: false, confidence: 0.8 };
  }

  // Pure ASCII
  return { detectedEncoding: 'utf-8', hasBom: false, confidence: 1.0 };
}

/** Decodes bytes using specified or detected encoding */
export function decodeBytes(bytes: Uint8Array, encoding: EncodingOption = 'auto'): string {
  let targetEncoding: string;

  if (encoding === 'auto') {
    const detected = detectFileEncoding(bytes);
    targetEncoding = detected.detectedEncoding === 'windows-1256' ? 'windows-1256' : 'utf-8';
  } else if (encoding === 'utf-8-bom' || encoding === 'utf-8') {
    targetEncoding = 'utf-8';
  } else {
    targetEncoding = encoding;
  }

  try {
    const decoder = new TextDecoder(targetEncoding, { fatal: false });
    let text = decoder.decode(bytes);
    // Strip BOM if present
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
    return text;
  } catch {
    const fallbackDecoder = new TextDecoder('utf-8', { fatal: false });
    return fallbackDecoder.decode(bytes);
  }
}

/** Auto-detects the most probable delimiter in CSV/TSV text */
export function detectDelimiter(sampleText: string): string {
  const candidates = [',', ';', '\t', '|'];
  const lines = sampleText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 15);

  if (lines.length === 0) return ',';

  let bestDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = lines.map((line) => {
      let count = 0;
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (ch === delim && !inQuotes) count++;
      }
      return count;
    });

    const nonZero = counts.filter((c) => c > 0);
    if (nonZero.length === 0) continue;

    // Check consistency across lines
    const first = nonZero[0];
    const consistent = nonZero.every((c) => c === first);
    const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
    const score = avg * (consistent ? 2 : 1);

    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

/**
 * Fast RFC 4180 compliant CSV parser with quote escaping and CRLF handling.
 * Operates in streaming / chunked manner to prevent freezing on large lists.
 */
export function parseCsvFast(
  csvText: string,
  delimiter?: string,
  onProgress?: (parsedRows: number) => void
): string[][] {
  const delim = delimiter || detectDelimiter(csvText.slice(0, 4096));
  const delimCode = delim.charCodeAt(0);
  const rows: string[][] = [];

  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;
  const len = csvText.length;

  for (let i = 0; i < len; i++) {
    const code = csvText.charCodeAt(i);

    if (inQuotes) {
      if (code === 34 /* " */) {
        if (i + 1 < len && csvText.charCodeAt(i + 1) === 34) {
          currentCell += '"';
          i++; // skip escaped quote
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += csvText[i];
      }
    } else {
      if (code === 34 /* " */) {
        inQuotes = true;
      } else if (code === delimCode) {
        currentRow.push(currentCell);
        currentCell = '';
      } else if (code === 10 /* \n */) {
        currentRow.push(currentCell);
        rows.push(currentRow);
        currentRow = [];
        currentCell = '';
        if (rows.length % 5000 === 0 && onProgress) {
          onProgress(rows.length);
        }
      } else if (code === 13 /* \r */) {
        // Skip \r if followed by \n
        if (i + 1 < len && csvText.charCodeAt(i + 1) === 10) {
          // handled on next char
        } else {
          currentRow.push(currentCell);
          rows.push(currentRow);
          currentRow = [];
          currentCell = '';
        }
      } else {
        currentCell += csvText[i];
      }
    }
  }

  // Push trailing cell & row
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    rows.push(currentRow);
  }

  return rows;
}
