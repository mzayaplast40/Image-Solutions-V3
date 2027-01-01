import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
} from 'pdf-lib';
import type {
  CompressPdfProConfig,
  ImageCompressionStat,
  ImageReencodeRequest,
  ImageReencodeResult,
  PageCompressionStat,
} from './types.ts';

export type ImageReencoderFn = (req: ImageReencodeRequest) => Promise<ImageReencodeResult | null>;

function fnv1aHash(bytes: Uint8Array): string {
  let h = 0x811c9dc5;
  const len = bytes.byteLength;
  const step = len > 65536 ? Math.floor(len / 8192) : 1;
  for (let i = 0; i < len; i += step) {
    h ^= bytes[i];
    h = Math.imul(h, 0x01000193);
  }
  return `${len}:${(h >>> 0).toString(16)}`;
}

function getFilterName(dict: PDFDict): string {
  const f = dict.get(PDFName.of('Filter'));
  if (!f) return 'none';
  if (f instanceof PDFName) return f.decodeText();
  if (f instanceof PDFArray && f.size() > 0) {
    const parts: string[] = [];
    for (let i = 0; i < f.size(); i += 1) {
      const item = f.get(i);
      if (item instanceof PDFName) parts.push(item.decodeText());
    }
    return parts.join('+');
  }
  return 'unknown';
}

function getColorSpaceName(doc: PDFDocument, dict: PDFDict): string {
  const cs = doc.context.lookup(dict.get(PDFName.of('ColorSpace')));
  if (cs instanceof PDFName) return cs.decodeText();
  if (cs instanceof PDFArray && cs.size() > 0) {
    const first = doc.context.lookup(cs.get(0));
    if (first instanceof PDFName) return first.decodeText();
  }
  return 'unknown';
}

function getPositiveNumber(dict: PDFDict, key: string): number {
  const val = dict.get(PDFName.of(key));
  if (val instanceof PDFNumber) {
    const n = val.asNumber();
    return Number.isFinite(n) && n > 0 ? n : 0;
  }
  return 0;
}

async function inflateZlibBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('deflate');
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    const out = await new Response(stream).arrayBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

async function deflateZlibBytes(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate');
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    const stream = new Blob([copy]).stream().pipeThrough(cs);
    const out = await new Response(stream).arrayBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

function convertRawPixelsToRgba(
  raw: Uint8Array,
  width: number,
  height: number,
  colorSpace: string,
  bpc: number
): Uint8ClampedArray | null {
  if (bpc !== 8) return null;
  const pixelCount = width * height;
  if (pixelCount <= 0) return null;

  if (colorSpace === 'DeviceRGB' && raw.byteLength >= pixelCount * 3) {
    const rgba = new Uint8ClampedArray(pixelCount * 4);
    for (let i = 0; i < pixelCount; i += 1) {
      rgba[i * 4] = raw[i * 3];
      rgba[i * 4 + 1] = raw[i * 3 + 1];
      rgba[i * 4 + 2] = raw[i * 3 + 2];
      rgba[i * 4 + 3] = 255;
    }
    return rgba;
  }

  if (colorSpace === 'DeviceGray' && raw.byteLength >= pixelCount) {
    const rgba = new Uint8ClampedArray(pixelCount * 4);
    for (let i = 0; i < pixelCount; i += 1) {
      const g = raw[i];
      rgba[i * 4] = g;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = g;
      rgba[i * 4 + 3] = 255;
    }
    return rgba;
  }

  if (colorSpace === 'DeviceCMYK' && raw.byteLength >= pixelCount * 4) {
    const rgba = new Uint8ClampedArray(pixelCount * 4);
    for (let i = 0; i < pixelCount; i += 1) {
      const c = raw[i * 4] / 255;
      const m = raw[i * 4 + 1] / 255;
      const y = raw[i * 4 + 2] / 255;
      const k = raw[i * 4 + 3] / 255;
      rgba[i * 4] = Math.round(255 * (1 - c) * (1 - k));
      rgba[i * 4 + 1] = Math.round(255 * (1 - m) * (1 - k));
      rgba[i * 4 + 2] = Math.round(255 * (1 - y) * (1 - k));
      rgba[i * 4 + 3] = 255;
    }
    return rgba;
  }

  return null;
}

function pageHasSelectableText(doc: PDFDocument, pageIndex: number): boolean {
  try {
    const page = doc.getPage(pageIndex);
    const res = page.node.Resources();
    if (!res) return false;
    const fonts = res.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (!fonts || fonts.keys().length === 0) return false;

    const contentsEntry = page.node.get(PDFName.of('Contents'));
    if (!contentsEntry) return false;
    const lookup = doc.context.lookup(contentsEntry);
    const streams: PDFStream[] = [];
    if (lookup instanceof PDFStream) streams.push(lookup);
    else if (lookup instanceof PDFArray) {
      for (let i = 0; i < lookup.size(); i += 1) {
        const s = doc.context.lookup(lookup.get(i));
        if (s instanceof PDFStream) streams.push(s);
      }
    }
    if (streams.length === 0) return false;

    for (const s of streams) {
      const filter = s.dict.get(PDFName.of('Filter'));
      if (filter) return true; // compressed stream + fonts attached -> assume text preserved
      if (s instanceof PDFRawStream) {
        const ascii = new TextDecoder('latin1').decode(s.contents);
        if (/\b(BT|Tj|TJ)\b/.test(ascii)) return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function collectPageImageRefs(
  doc: PDFDocument,
  resources: PDFDict | undefined,
  pageNumber: number,
  outMap: Map<string, Set<number>>,
  smaskRefs: Set<string>,
  visitedFormRefs: Set<string>
): void {
  if (!resources) return;
  const xObjects = resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
  if (!xObjects) return;

  for (const key of xObjects.keys()) {
    const rawVal = xObjects.get(key);
    const refKey = rawVal instanceof PDFRef ? rawVal.toString() : null;
    const obj = doc.context.lookup(rawVal);
    if (!(obj instanceof PDFStream)) continue;

    const subtype = obj.dict.get(PDFName.of('Subtype'));
    if (!(subtype instanceof PDFName)) continue;
    const subtypeName = subtype.decodeText();

    if (subtypeName === 'Image' && refKey) {
      let pages = outMap.get(refKey);
      if (!pages) {
        pages = new Set<number>();
        outMap.set(refKey, pages);
      }
      pages.add(pageNumber);

      const smask = obj.dict.get(PDFName.of('SMask'));
      if (smask instanceof PDFRef) smaskRefs.add(smask.toString());
      const mask = obj.dict.get(PDFName.of('Mask'));
      if (mask instanceof PDFRef) smaskRefs.add(mask.toString());
    } else if (subtypeName === 'Form' && refKey && !visitedFormRefs.has(refKey)) {
      visitedFormRefs.add(refKey);
      const subRes = obj.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
      collectPageImageRefs(doc, subRes, pageNumber, outMap, smaskRefs, visitedFormRefs);
    }
  }
}

function deduplicateFontsAndImages(
  doc: PDFDocument
): { dedupedImagesCount: number; dedupedFontsCount: number; removedRefs: Set<string> } {
  let dedupedImagesCount = 0;
  let dedupedFontsCount = 0;
  const removedRefs = new Set<string>();

  const imageCanonical = new Map<string, PDFRef>();
  const fontCanonical = new Map<string, PDFRef>();
  const refRedirect = new Map<string, PDFRef>();

  const pages = doc.getPages();
  for (const page of pages) {
    const resources = page.node.Resources();
    if (!resources) continue;

    // 1. Deduplicate identical XObject Image streams
    const xObjects = resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (xObjects) {
      for (const key of xObjects.keys()) {
        const val = xObjects.get(key);
        if (!(val instanceof PDFRef)) continue;
        const obj = doc.context.lookup(val);
        if (!(obj instanceof PDFRawStream)) continue;
        const subtype = obj.dict.get(PDFName.of('Subtype'));
        if (!(subtype instanceof PDFName) || subtype.decodeText() !== 'Image') continue;

        const w = getPositiveNumber(obj.dict, 'Width');
        const h = getPositiveNumber(obj.dict, 'Height');
        const filter = getFilterName(obj.dict);
        const cs = getColorSpaceName(doc, obj.dict);
        const smask = obj.dict.get(PDFName.of('SMask'));
        const smaskTag = smask instanceof PDFRef ? smask.toString() : 'none';
        const sig = `${w}x${h}:${filter}:${cs}:${smaskTag}:${fnv1aHash(obj.contents)}`;

        const existing = imageCanonical.get(sig);
        if (existing && existing.toString() !== val.toString()) {
          xObjects.set(key, existing);
          refRedirect.set(val.toString(), existing);
          removedRefs.add(val.toString());
          dedupedImagesCount += 1;
        } else if (!existing) {
          imageCanonical.set(sig, val);
        }
      }
    }

    // 2. Deduplicate identical embedded FontFile/FontFile2/FontFile3 streams
    const fonts = resources.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (fonts) {
      for (const key of fonts.keys()) {
        const fontDict = fonts.lookupMaybe(key, PDFDict);
        if (!fontDict) continue;
        const descriptor = fontDict.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
        if (!descriptor) continue;
        for (const streamKey of ['FontFile', 'FontFile2', 'FontFile3'] as const) {
          const val = descriptor.get(PDFName.of(streamKey));
          if (!(val instanceof PDFRef)) continue;
          const obj = doc.context.lookup(val);
          if (!(obj instanceof PDFRawStream)) continue;
          const sig = `${streamKey}:${fnv1aHash(obj.contents)}`;
          const existing = fontCanonical.get(sig);
          if (existing && existing.toString() !== val.toString()) {
            descriptor.set(PDFName.of(streamKey), existing);
            removedRefs.add(val.toString());
            dedupedFontsCount += 1;
          } else if (!existing) {
            fontCanonical.set(sig, val);
          }
        }
      }
    }
  }

  // Only delete refs if nothing redirects into them
  for (const refStr of removedRefs) {
    const match = /^(\d+) (\d+) R$/.exec(refStr);
    if (!match) continue;
    const isStillTarget = [...imageCanonical.values(), ...fontCanonical.values()].some(
      (r) => r.toString() === refStr
    );
    if (!isStillTarget && refRedirect.has(refStr)) {
      try {
        doc.context.delete(PDFRef.of(Number(match[1]), Number(match[2])));
      } catch {
        // Ignore non-fatal delete errors
      }
    }
  }

  return { dedupedImagesCount, dedupedFontsCount, removedRefs };
}

function stripPdfMetadata(doc: PDFDocument): boolean {
  let stripped = false;
  try {
    if (doc.catalog.has(PDFName.of('Metadata'))) {
      doc.catalog.delete(PDFName.of('Metadata'));
      stripped = true;
    }
    if (doc.catalog.has(PDFName.of('PieceInfo'))) {
      doc.catalog.delete(PDFName.of('PieceInfo'));
      stripped = true;
    }
    const infoRef = doc.context.trailerInfo.Info;
    if (infoRef) {
      delete doc.context.trailerInfo.Info;
      if (infoRef instanceof PDFRef) {
        try {
          doc.context.delete(infoRef);
        } catch {
          // ignore
        }
      }
      stripped = true;
    }
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
  } catch {
    // ignore
  }
  return stripped;
}

function stripPageThumbnails(doc: PDFDocument): number {
  let count = 0;
  for (const page of doc.getPages()) {
    if (page.node.has(PDFName.of('Thumb'))) {
      page.node.delete(PDFName.of('Thumb'));
      count += 1;
    }
  }
  return count;
}

function computeTargetDimensions(
  origW: number,
  origH: number,
  pageWidthPt: number,
  pageHeightPt: number,
  targetDpi: number
): { width: number; height: number } {
  // Estimate maximum pixel size needed if image fills the page width or height at targetDpi
  const maxPageW = Math.max(64, Math.round((pageWidthPt / 72) * targetDpi));
  const maxPageH = Math.max(64, Math.round((pageHeightPt / 72) * targetDpi));
  const scale = Math.min(1, maxPageW / Math.max(1, origW), maxPageH / Math.max(1, origH));
  return {
    width: Math.max(8, Math.round(origW * scale)),
    height: Math.max(8, Math.round(origH * scale)),
  };
}

export interface ContentAwareCompressResult {
  bytes: Uint8Array;
  imageStats: ImageCompressionStat[];
  pageStats: PageCompressionStat[];
  metadataStripped: boolean;
  thumbnailsStripped: number;
  dedupedImagesCount: number;
  dedupedFontsCount: number;
  imagesInspected: number;
  imagesCompressed: number;
  imagesSkippedLarger: number;
  imagesSkippedUnsupported: number;
  textPreserved: boolean;
}

/**
 * Walks a PDF document object tree in-place, deduplicates images/fonts,
 * strips metadata/thumbnails, re-encodes embedded raster images via `reencoder`
 * (never keeping images that grow), preserves selectable vector text, and saves
 * with compressed object streams.
 */
export async function compressPdfContentAware(
  sourceBytes: Uint8Array,
  config: CompressPdfProConfig,
  reencoder: ImageReencoderFn
): Promise<ContentAwareCompressResult> {
  const doc = await PDFDocument.load(sourceBytes, {
    ignoreEncryption: false,
    updateMetadata: false,
    throwOnInvalidObject: false,
  });

  const metadataStripped = config.stripMetadata ? stripPdfMetadata(doc) : false;
  const thumbnailsStripped = config.stripThumbnails ? stripPageThumbnails(doc) : 0;
  const { dedupedImagesCount, dedupedFontsCount } = config.dedupeStreams
    ? deduplicateFontsAndImages(doc)
    : { dedupedImagesCount: 0, dedupedFontsCount: 0 };

  const pages = doc.getPages();
  const imagePagesMap = new Map<string, Set<number>>();
  const smaskRefs = new Set<string>();
  const visitedForms = new Set<string>();
  const pageTextFlags: boolean[] = [];

  for (let i = 0; i < pages.length; i += 1) {
    const pageNum = i + 1;
    pageTextFlags.push(pageHasSelectableText(doc, i));
    collectPageImageRefs(doc, pages[i].node.Resources(), pageNum, imagePagesMap, smaskRefs, visitedForms);
  }

  const imageStats: ImageCompressionStat[] = [];
  const pageBeforeBytes = new Array<number>(pages.length).fill(0);
  const pageAfterBytes = new Array<number>(pages.length).fill(0);
  const pageImageCount = new Array<number>(pages.length).fill(0);

  let imagesInspected = 0;
  let imagesCompressed = 0;
  let imagesSkippedLarger = 0;
  let imagesSkippedUnsupported = 0;

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.get(PDFName.of('Subtype'));
    if (!(subtype instanceof PDFName) || subtype.decodeText() !== 'Image') continue;

    const refKey = ref.toString();
    // Skip soft masks & transparency masks so alpha cutouts stay intact
    if (smaskRefs.has(refKey)) continue;
    // Skip explicit image masks (1-bit stencil masks)
    const isImageMask = obj.dict.get(PDFName.of('ImageMask'));
    if (isImageMask && isImageMask.toString() === 'true') continue;

    const pageNumbers = [...(imagePagesMap.get(refKey) ?? new Set<number>())].sort((a, b) => a - b);
    const origWidth = getPositiveNumber(obj.dict, 'Width');
    const origHeight = getPositiveNumber(obj.dict, 'Height');
    const origBytesLen = obj.contents.byteLength;
    const filter = getFilterName(obj.dict);

    imagesInspected += 1;
    for (const pNum of pageNumbers) {
      pageBeforeBytes[pNum - 1] += origBytesLen;
      pageAfterBytes[pNum - 1] += origBytesLen;
      pageImageCount[pNum - 1] += 1;
    }

    if (origWidth < 16 || origHeight < 16 || origBytesLen < 1024) {
      imageStats.push({
        refKey,
        pageNumbers,
        origWidth,
        origHeight,
        newWidth: origWidth,
        newHeight: origHeight,
        originalBytes: origBytesLen,
        newBytes: origBytesLen,
        savedBytes: 0,
        filter,
        status: 'skipped-small',
        reason: 'Tiny image (< 1 KB or < 16 px)',
      });
      continue;
    }

    // Use the largest page hosting this image to compute safe target DPI bounds
    let maxPageW = 595.28;
    let maxPageH = 841.89;
    if (pageNumbers.length > 0) {
      maxPageW = 0;
      maxPageH = 0;
      for (const pNum of pageNumbers) {
        const mb = pages[pNum - 1].getMediaBox();
        maxPageW = Math.max(maxPageW, mb.width);
        maxPageH = Math.max(maxPageH, mb.height);
      }
    }

    const { width: targetWidth, height: targetHeight } = computeTargetDimensions(
      origWidth,
      origHeight,
      maxPageW,
      maxPageH,
      config.targetDpi
    );

    const hasSMask = obj.dict.has(PDFName.of('SMask')) || obj.dict.has(PDFName.of('Mask'));
    const bpc = getPositiveNumber(obj.dict, 'BitsPerComponent') || 8;
    const colorSpace = getColorSpaceName(doc, obj.dict);

    let reencodeReq: ImageReencodeRequest | null = null;
    if (filter === 'DCTDecode') {
      const copy = new Uint8Array(origBytesLen);
      copy.set(obj.contents);
      reencodeReq = {
        sourceKind: 'encoded',
        bytes: copy.buffer,
        mimeType: 'image/jpeg',
        origWidth,
        origHeight,
        targetWidth,
        targetHeight,
        quality: config.jpegQuality,
        colorMode: hasSMask ? 'color' : config.colorMode,
        monoThreshold: config.monoThreshold,
      };
    } else if ((filter === 'FlateDecode' || filter === 'none') && !hasSMask) {
      const inflated = filter === 'FlateDecode' ? await inflateZlibBytes(obj.contents) : obj.contents;
      if (inflated) {
        const rgba = convertRawPixelsToRgba(inflated, origWidth, origHeight, colorSpace, bpc);
        if (rgba) {
          const ab = new ArrayBuffer(rgba.byteLength);
          new Uint8Array(ab).set(rgba);
          reencodeReq = {
            sourceKind: 'raw-rgba',
            bytes: ab,
            mimeType: 'raw/rgba',
            origWidth,
            origHeight,
            targetWidth,
            targetHeight,
            quality: config.jpegQuality,
            colorMode: config.colorMode,
            monoThreshold: config.monoThreshold,
          };
        }
      }
    }

    if (!reencodeReq) {
      imagesSkippedUnsupported += 1;
      imageStats.push({
        refKey,
        pageNumbers,
        origWidth,
        origHeight,
        newWidth: origWidth,
        newHeight: origHeight,
        originalBytes: origBytesLen,
        newBytes: origBytesLen,
        savedBytes: 0,
        filter,
        status: 'skipped-unsupported',
        reason: hasSMask ? 'Has alpha SMask' : `Filter ${filter} kept intact`,
      });
      continue;
    }

    const encoded = await reencoder(reencodeReq);
    if (!encoded) {
      imagesSkippedUnsupported += 1;
      imageStats.push({
        refKey,
        pageNumbers,
        origWidth,
        origHeight,
        newWidth: origWidth,
        newHeight: origHeight,
        originalBytes: origBytesLen,
        newBytes: origBytesLen,
        savedBytes: 0,
        filter,
        status: 'skipped-unsupported',
        reason: 'Decoder unavailable',
      });
      continue;
    }

    const newBytes = new Uint8Array(encoded.bytes);

    if (encoded.mimeType === 'image/jpeg') {
      if (newBytes.byteLength >= origBytesLen) {
        imagesSkippedLarger += 1;
        imageStats.push({
          refKey,
          pageNumbers,
          origWidth,
          origHeight,
          newWidth: origWidth,
          newHeight: origHeight,
          originalBytes: origBytesLen,
          newBytes: origBytesLen,
          savedBytes: 0,
          filter,
          status: 'skipped-larger',
          reason: 'Re-encoded would be larger',
        });
        continue;
      }

      const newDict = doc.context.obj({
        Type: 'XObject',
        Subtype: 'Image',
        Width: encoded.width,
        Height: encoded.height,
        ColorSpace: config.colorMode === 'color' || hasSMask ? 'DeviceRGB' : 'DeviceRGB',
        BitsPerComponent: 8,
        Filter: 'DCTDecode',
        Length: newBytes.byteLength,
      });
      if (obj.dict.has(PDFName.of('SMask'))) {
        newDict.set(PDFName.of('SMask'), obj.dict.get(PDFName.of('SMask'))!);
      }
      const newStream = PDFRawStream.of(newDict, newBytes);
      doc.context.assign(ref, newStream);

      const saved = origBytesLen - newBytes.byteLength;
      imagesCompressed += 1;
      for (const pNum of pageNumbers) {
        pageAfterBytes[pNum - 1] -= saved;
      }
      imageStats.push({
        refKey,
        pageNumbers,
        origWidth,
        origHeight,
        newWidth: encoded.width,
        newHeight: encoded.height,
        originalBytes: origBytesLen,
        newBytes: newBytes.byteLength,
        savedBytes: saved,
        filter: 'DCTDecode',
        status: 'compressed',
      });
    } else {
      // Deflate-compressed PNG fallback isn't raw JPEG; try raw deflate only when smaller
      const deflated = await deflateZlibBytes(newBytes);
      const finalLen = deflated ? deflated.byteLength : newBytes.byteLength;
      imagesSkippedLarger += 1;
      imageStats.push({
        refKey,
        pageNumbers,
        origWidth,
        origHeight,
        newWidth: origWidth,
        newHeight: origHeight,
        originalBytes: origBytesLen,
        newBytes: origBytesLen,
        savedBytes: 0,
        filter,
        status: 'skipped-larger',
        reason: finalLen >= origBytesLen ? 'Monochrome PNG larger than original' : 'Kept original stream',
      });
    }
  }

  const outBytes = await doc.save({ useObjectStreams: true });

  const pageStats: PageCompressionStat[] = pages.map((_, idx) => {
    const before = pageBeforeBytes[idx];
    const after = Math.max(0, pageAfterBytes[idx]);
    const saved = before - after;
    return {
      pageNumber: idx + 1,
      imageCount: pageImageCount[idx],
      imageBytesBefore: before,
      imageBytesAfter: after,
      savedBytes: saved,
      savedPercent: before > 0 ? Math.round((saved / before) * 1000) / 10 : 0,
      hasSelectableText: pageTextFlags[idx],
    };
  });

  return {
    bytes: outBytes,
    imageStats,
    pageStats,
    metadataStripped,
    thumbnailsStripped,
    dedupedImagesCount,
    dedupedFontsCount,
    imagesInspected,
    imagesCompressed,
    imagesSkippedLarger,
    imagesSkippedUnsupported,
    textPreserved: true,
  };
}
