import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, StandardFonts } from 'pdf-lib';
import { hasRtlScript } from './arabicSearch.ts';
import type { OcrPageResult, SearchablePdfExportStats } from './types.ts';

function isWinAnsi(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code > 0xff && code !== 0x20ac) return false;
  }
  return true;
}

function escapePdfLiteralString(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
}

function toUtf16BeHex(ch: string): string {
  const cp = ch.codePointAt(0) ?? 0x20;
  if (cp <= 0xffff) {
    return cp.toString(16).toUpperCase().padStart(4, '0');
  }
  const adjusted = cp - 0x10000;
  const high = 0xd800 + (adjusted >> 10);
  const low = 0xdc00 + (adjusted & 0x3ff);
  return `${high.toString(16).toUpperCase().padStart(4, '0')}${low.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * Registers a compact invisible Type3 font backed by a valid UTF-16BE /ToUnicode CMap
 * so Arabic, Urdu, and any Unicode OCR word can be searched, selected, and copied in PDF viewers
 * without bundling a giant TTF font or breaking appearance (paired with PDF Text Render Mode `3 Tr`).
 */
function registerInvisibleUnicodeFont(
  doc: PDFDocument,
  chars: string[]
): { fontRef: PDFRef; charToCode: Map<string, number> } {
  const uniqueChars = [...new Set(chars.filter((c) => c.length > 0))].slice(0, 250);
  const charToCode = new Map<string, number>();
  const encodingDiffs: Array<number | PDFName> = [1];
  const widths: number[] = [];
  const charProcsObj: Record<string, PDFRef> = {};
  const bfcharLines: string[] = [];

  const blankGlyphBytes = new TextEncoder().encode('600 0 d0');
  const blankGlyphRef = doc.context.register(doc.context.flateStream(blankGlyphBytes));

  uniqueChars.forEach((ch, idx) => {
    const code = idx + 1; // 1..250
    charToCode.set(ch, code);
    const glyphName = `g${code}`;
    encodingDiffs.push(PDFName.of(glyphName));
    widths.push(550);
    charProcsObj[glyphName] = blankGlyphRef;
    bfcharLines.push(`<${code.toString(16).toUpperCase().padStart(2, '0')}> <${toUtf16BeHex(ch)}>`);
  });

  const cmapText = [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /OcrUnicodeInvisible def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<01> <FF>',
    'endcodespacerange',
    `${bfcharLines.length} beginbfchar`,
    ...bfcharLines,
    'endbfchar',
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
  ].join('\n');

  const toUnicodeRef = doc.context.register(
    doc.context.flateStream(new TextEncoder().encode(cmapText))
  );

  const encodingDict = doc.context.obj({
    Type: 'Encoding',
    Differences: encodingDiffs,
  });

  const charProcsDict = doc.context.obj(charProcsObj);

  const fontDict = doc.context.obj({
    Type: 'Font',
    Subtype: 'Type3',
    FontBBox: [0, 0, 1000, 1000],
    FontMatrix: [0.001, 0, 0, 0.001, 0, 0],
    CharProcs: charProcsDict,
    Encoding: encodingDict,
    FirstChar: 1,
    LastChar: Math.max(1, uniqueChars.length),
    Widths: widths.length > 0 ? widths : [550],
    ToUnicode: toUnicodeRef,
  });

  const fontRef = doc.context.register(fontDict);
  return { fontRef, charToCode };
}

/**
 * Embeds an invisible searchable OCR text layer (PDF Text Render Mode `3 Tr`)
 * directly into the original PDF pages using low-level pdf-lib operators so
 * pages look 100% identical while becoming searchable & copyable.
 */
export async function embedInvisibleOcrTextLayer(
  sourcePdfBytes: Uint8Array,
  ocrPages: OcrPageResult[]
): Promise<{ bytes: Uint8Array; stats: SearchablePdfExportStats }> {
  const doc = await PDFDocument.load(sourcePdfBytes, {
    ignoreEncryption: false,
    updateMetadata: false,
    throwOnInvalidObject: false,
  });

  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();

  let pagesWithEmbeddedLayer = 0;
  let totalWordsEmbedded = 0;
  let arabicWordsEmbedded = 0;
  let latinWordsEmbedded = 0;

  for (const ocrPage of ocrPages) {
    if (!ocrPage.usedOcr || ocrPage.words.length === 0) continue;
    const pageIdx = ocrPage.pageNumber - 1;
    if (pageIdx < 0 || pageIdx >= pages.length) continue;

    const page = pages[pageIdx];
    const mb = page.getMediaBox();
    const pageW = mb.width;
    const pageH = mb.height;

    const unicodeWords = ocrPage.words.filter((w) => !isWinAnsi(w.text) && w.text.trim().length > 0);
    const latinWords = ocrPage.words.filter((w) => isWinAnsi(w.text) && w.text.trim().length > 0);

    // Ensure Resources -> Font dict exists
    let resources = page.node.Resources();
    if (!resources) {
      resources = doc.context.obj({});
      page.node.set(PDFName.of('Resources'), resources);
    }
    const existingFonts = resources.get(PDFName.of('Font'));
    let fontMapDict: PDFDict;
    if (existingFonts) {
      const looked = doc.context.lookup(existingFonts);
      if (looked instanceof PDFDict) {
        fontMapDict = looked;
      } else {
        fontMapDict = doc.context.obj({});
        resources.set(PDFName.of('Font'), fontMapDict);
      }
    } else {
      fontMapDict = doc.context.obj({});
      resources.set(PDFName.of('Font'), fontMapDict);
    }
    const latinFontName = `OcrLat${ocrPage.pageNumber}`;
    fontMapDict.set(PDFName.of(latinFontName), helvetica.ref);

    // Register per-page invisible Unicode fonts in chunks of 250 unique chars
    const unicodeChars: string[] = [];
    for (const w of unicodeWords) {
      for (const ch of w.text) unicodeChars.push(ch);
    }
    let unicodeFontName: string | null = null;
    let charToCode: Map<string, number> | null = null;
    if (unicodeChars.length > 0) {
      const reg = registerInvisibleUnicodeFont(doc, unicodeChars);
      unicodeFontName = `OcrUni${ocrPage.pageNumber}`;
      charToCode = reg.charToCode;
      fontMapDict.set(PDFName.of(unicodeFontName), reg.fontRef);
    }

    const ops: string[] = ['q', 'BT', '3 Tr'];

    // Emit Latin/WinAnsi invisible text runs (exact horizontal scaling via Tz)
    for (const w of latinWords) {
      const txt = w.text.trim();
      if (!txt) continue;
      const boxW = Math.max(4, w.width * pageW);
      const boxH = Math.max(4, w.height * pageH);
      const x = mb.x + w.x * pageW;
      const y = mb.y + (1 - w.y - w.height) * pageH + boxH * 0.12;
      const fontSize = Math.max(4, Math.min(96, boxH * 0.88));
      const measuredW = Math.max(1, helvetica.widthOfTextAtSize(txt, fontSize));
      const tz = Math.max(30, Math.min(300, Math.round((boxW / measuredW) * 100)));

      ops.push(
        `/${latinFontName} ${fontSize.toFixed(2)} Tf`,
        `${tz} Tz`,
        `1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`,
        `(${escapePdfLiteralString(txt)}) Tj`
      );
      totalWordsEmbedded += 1;
      latinWordsEmbedded += 1;
    }

    // Emit Arabic/Urdu/Unicode invisible text runs using RTL-aware character ordering
    if (unicodeFontName && charToCode) {
      const sortedUnicode = [...unicodeWords].sort((a, b) => {
        if (Math.abs(a.y - b.y) <= 0.015) {
          const rtlLine = hasRtlScript(a.text) || hasRtlScript(b.text);
          return rtlLine ? b.x - a.x : a.x - b.x;
        }
        return a.y - b.y;
      });

      for (const w of sortedUnicode) {
        const txt = w.text.trim();
        if (!txt) continue;
        const boxW = Math.max(4, w.width * pageW);
        const boxH = Math.max(4, w.height * pageH);
        const x = mb.x + w.x * pageW;
        const y = mb.y + (1 - w.y - w.height) * pageH + boxH * 0.12;
        const fontSize = Math.max(4, Math.min(96, boxH * 0.88));

        const hexCodes: string[] = [];
        for (const ch of txt) {
          const code = charToCode.get(ch);
          if (code !== undefined) {
            hexCodes.push(code.toString(16).toUpperCase().padStart(2, '0'));
          }
        }
        if (hexCodes.length === 0) continue;

        const estW = Math.max(1, hexCodes.length * fontSize * 0.55);
        const tz = Math.max(30, Math.min(300, Math.round((boxW / estW) * 100)));

        ops.push(
          `/${unicodeFontName} ${fontSize.toFixed(2)} Tf`,
          `${tz} Tz`,
          `1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`,
          `<${hexCodes.join('')}> Tj`
        );
        totalWordsEmbedded += 1;
        arabicWordsEmbedded += 1;
      }
    }

    ops.push('ET', 'Q');
    const overlayRef = doc.context.register(
      doc.context.flateStream(new TextEncoder().encode(ops.join('\n')))
    );

    const existingContents = page.node.get(PDFName.of('Contents'));
    if (!existingContents) {
      page.node.set(PDFName.of('Contents'), overlayRef);
    } else {
      const looked = doc.context.lookup(existingContents);
      if (looked instanceof PDFArray) {
        looked.push(overlayRef);
      } else {
        const arr = doc.context.obj([existingContents, overlayRef]);
        page.node.set(PDFName.of('Contents'), arr);
      }
    }

    pagesWithEmbeddedLayer += 1;
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    stats: {
      pagesProcessed: ocrPages.length,
      pagesWithEmbeddedLayer,
      totalWordsEmbedded,
      arabicWordsEmbedded,
      latinWordsEmbedded,
    },
  };
}
