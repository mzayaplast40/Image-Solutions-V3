export type ExifImageFormat = 'jpeg' | 'png' | 'webp' | 'other';

export type ExifFieldGroup =
  | 'camera'
  | 'gps'
  | 'datetime'
  | 'author'
  | 'copyright'
  | 'software'
  | 'technical'
  | 'xmp'
  | 'ai'
  | 'c2pa';

export type PrivacyRiskLevel = 'clean' | 'low' | 'medium' | 'high' | 'critical';

export type ScrubPresetId =
  | 'social'
  | 'gps-only'
  | 'ai-keep-copyright'
  | 'nuclear'
  | 'custom';

export interface ExifMetadataField {
  key: string;
  group: ExifFieldGroup;
  labelAr: string;
  labelEn: string;
  value: string;
  sensitive: boolean;
  riskWeight?: number;
  tagId?: number;
}

export interface ExifInspectionReport {
  format: ExifImageFormat;
  formatLabel: string;
  byteLength: number;
  hasMetadata: boolean;
  hasExif: boolean;
  hasGps: boolean;
  hasXmp: boolean;
  hasIptc: boolean;
  hasComments: boolean;
  hasIccProfile: boolean;
  hasAiTrace: boolean;
  hasC2pa: boolean;
  aiSources: string[];
  orientation?: number;
  segmentCount: number;
  metadataBytesEstimate: number;
  riskScore: number;
  riskLevel: PrivacyRiskLevel;
  fields: ExifMetadataField[];
}

export interface StripExifOptions {
  stripIccProfile?: boolean;
  preset?: ScrubPresetId;
  /** Optional explicit set of field keys to keep (overrides preset for matching TIFF/text fields). */
  keepKeys?: string[];
  /** Optional explicit set of field keys to remove. When omitted, preset rules apply. */
  removeKeys?: string[];
  /** Keep EXIF Orientation tag (0x0112) when not baking orientation into pixels. */
  keepOrientation?: boolean;
}

export interface StripExifResult {
  cleanedBytes: Uint8Array;
  originalBytes: number;
  cleanedSizeBytes: number;
  savedBytes: number;
  lossless: boolean;
  removedSegments: string[];
  removedKeys: string[];
  keptKeys: string[];
  orientationNeedsBake: boolean;
  beforeReport: ExifInspectionReport;
  afterReport: ExifInspectionReport;
}

export interface ScrubAuditFileItem {
  fileName: string;
  formatLabel: string;
  originalBytes: number;
  cleanedSizeBytes: number;
  savedBytes: number;
  lossless: boolean;
  beforeRiskScore: number;
  afterRiskScore: number;
  beforeAiSources: string[];
  removedSegments: string[];
  removedFields: Array<{ key: string; group: ExifFieldGroup; value: string }>;
  remainingFieldCount: number;
}

export interface AuditHtmlLabels {
  reportTitle: string;
  generatedLabel: string;
  privacyNote: string;
  fileLabel: string;
  riskBeforeAfterLabel: string;
  sizeDeltaLabel: string;
  remainingLabel: string;
  removedFieldsLabel: string;
  noFieldsRemovedLabel: string;
  aiDetectedLabel: string;
  printLabel: string;
  dir: 'rtl' | 'ltr';
}

const AI_SIGNATURE_RULES: Array<{ label: string; patterns: string[] }> = [
  { label: 'C2PA / Content Credentials', patterns: ['c2pa', 'jumbf', 'jumb', 'cabx', 'contentauth', 'trainedalgorithmicmedia', 'compositewithtrainedalgorithmicmedia'] },
  { label: 'Stable Diffusion', patterns: ['stable diffusion', 'automatic1111', 'sdxl', 'negative prompt:', 'cfg scale:', 'sampler:', 'k_euler', 'k_dpmpp', 'civitai', 'dreamstudio'] },
  { label: 'ComfyUI', patterns: ['comfyui', '"class_type"', 'ksampler', 'cliptextencode', 'checkpointloader'] },
  { label: 'Midjourney', patterns: ['midjourney', '--ar ', '--v 5', '--v 6', '--niji', 'job id:'] },
  { label: 'DALL·E / OpenAI', patterns: ['dall-e', 'dall·e', 'openai', 'gpt-image'] },
  { label: 'Adobe Firefly', patterns: ['adobe firefly', 'firefly'] },
  { label: 'NovelAI', patterns: ['novelai', 'nai diffusion'] },
  { label: 'Google Imagen', patterns: ['imagen', 'synthid'] },
];

const AI_PNG_KEYWORDS = new Set([
  'parameters',
  'prompt',
  'workflow',
  'dream',
  'negative_prompt',
  'sd-metadata',
  'generation_info',
  'sui_image_params',
]);

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let out = '';
  const end = Math.min(bytes.length, start + len);
  for (let i = start; i < end; i++) {
    const ch = bytes[i];
    if (ch === 0) break;
    if (ch >= 32 && ch <= 126) {
      out += String.fromCharCode(ch);
    }
  }
  return out.trim();
}

function readUtf8Slice(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  const slice = bytes.subarray(start, end);
  return new TextDecoder('utf-8', { fatal: false }).decode(slice).replace(/\0+$/, '').trim();
}

function readPngKeyword(bytes: Uint8Array, dataStart: number, len: number): { keyword: string; valuePreview: string } {
  const maxEnd = Math.min(bytes.length, dataStart + len);
  let nul = dataStart;
  while (nul < maxEnd && bytes[nul] !== 0) nul++;
  const keyword = readAscii(bytes, dataStart, Math.min(79, nul - dataStart));
  const valueStart = Math.min(maxEnd, nul + 1);
  const valuePreview = readUtf8Slice(bytes, valueStart, Math.min(240, maxEnd - valueStart));
  return { keyword, valuePreview };
}

function detectAiSourcesFromText(text: string): { sources: string[]; hasC2pa: boolean } {
  if (!text) return { sources: [], hasC2pa: false };
  const lower = text.toLowerCase();
  const sources: string[] = [];
  let hasC2pa = false;
  for (const rule of AI_SIGNATURE_RULES) {
    if (rule.patterns.some((p) => lower.includes(p))) {
      sources.push(rule.label);
      if (rule.label.startsWith('C2PA')) hasC2pa = true;
    }
  }
  return { sources, hasC2pa };
}

export function detectBinaryImageFormat(bytes: Uint8Array): ExifImageFormat {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return 'webp';
  }
  return 'other';
}

export function computePrivacyRiskScore(params: {
  hasGps: boolean;
  hasC2pa: boolean;
  hasAiTrace: boolean;
  hasXmp: boolean;
  hasIptc: boolean;
  hasComments: boolean;
  fields: ExifMetadataField[];
}): { riskScore: number; riskLevel: PrivacyRiskLevel } {
  let score = 0;
  const groups = new Set(params.fields.map((f) => f.group));
  const keys = new Set(params.fields.map((f) => f.key));

  if (params.hasGps || groups.has('gps')) score += 38;
  if (keys.has('BodySerialNumber')) score += 22;
  if (groups.has('camera')) score += 12;
  if (groups.has('datetime')) score += 10;
  if (params.hasC2pa || groups.has('c2pa')) score += 18;
  if (params.hasAiTrace || groups.has('ai')) score += 20;
  if (keys.has('Artist') || groups.has('author')) score += 8;
  if (groups.has('software') || params.hasComments) score += 8;
  if (params.hasXmp || params.hasIptc || groups.has('xmp')) score += 6;

  const clamped = Math.max(0, Math.min(100, score));
  const riskLevel: PrivacyRiskLevel =
    clamped === 0
      ? 'clean'
      : clamped < 25
      ? 'low'
      : clamped < 50
      ? 'medium'
      : clamped < 75
      ? 'high'
      : 'critical';

  return { riskScore: clamped, riskLevel };
}

export function getPresetKeysToRemove(
  report: ExifInspectionReport,
  preset: ScrubPresetId
): string[] {
  if (preset === 'nuclear') {
    const keys = report.fields.map((f) => f.key);
    if (report.hasIccProfile) keys.push('ICCProfile');
    return keys;
  }
  if (preset === 'gps-only') {
    return report.fields
      .filter((f) => f.group === 'gps' || f.key.toLowerCase().includes('gps'))
      .map((f) => f.key);
  }
  if (preset === 'ai-keep-copyright') {
    return report.fields
      .filter(
        (f) =>
          f.group === 'ai' ||
          f.group === 'c2pa' ||
          (f.group === 'xmp' && /c2pa|ai|prompt|parameter|workflow/i.test(`${f.key} ${f.value}`))
      )
      .map((f) => f.key);
  }
  if (preset === 'social') {
    return report.fields
      .filter((f) => f.group !== 'copyright' && f.key !== 'Orientation')
      .map((f) => f.key);
  }
  return report.fields.filter((f) => f.group !== 'copyright').map((f) => f.key);
}

function readExifValueString(
  view: DataView,
  bytes: Uint8Array,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean
): string {
  const type = view.getUint16(entryOffset + 2, littleEndian);
  const count = view.getUint32(entryOffset + 4, littleEndian);
  const typeSizes: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const unitSize = typeSizes[type] ?? 1;
  const totalSize = count * unitSize;
  const valueOffset =
    totalSize <= 4 ? entryOffset + 8 : tiffStart + view.getUint32(entryOffset + 8, littleEndian);

  if (valueOffset < tiffStart || valueOffset + totalSize > bytes.length) {
    return '';
  }

  if (type === 2) {
    return readAscii(bytes, valueOffset, count);
  }
  if (type === 3 && count === 1) {
    return String(view.getUint16(valueOffset, littleEndian));
  }
  if (type === 4 && count === 1) {
    return String(view.getUint32(valueOffset, littleEndian));
  }
  if (type === 5 && count === 1 && valueOffset + 8 <= bytes.length) {
    const num = view.getUint32(valueOffset, littleEndian);
    const den = view.getUint32(valueOffset + 4, littleEndian);
    if (den === 0) return '';
    const val = num / den;
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  if (type === 10 && count === 1 && valueOffset + 8 <= bytes.length) {
    const num = view.getInt32(valueOffset, littleEndian);
    const den = view.getInt32(valueOffset + 4, littleEndian);
    if (den === 0) return '';
    return (num / den).toFixed(2);
  }
  return '';
}

function readGpsDmsCoordinate(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean,
  maxBytes: number
): number | null {
  const type = view.getUint16(entryOffset + 2, littleEndian);
  const count = view.getUint32(entryOffset + 4, littleEndian);
  if (type !== 5 || count !== 3) return null;
  const offset = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (offset < tiffStart || offset + 24 > maxBytes) return null;

  const degDen = view.getUint32(offset + 4, littleEndian) || 1;
  const minDen = view.getUint32(offset + 12, littleEndian) || 1;
  const secDen = view.getUint32(offset + 20, littleEndian) || 1;

  const deg = view.getUint32(offset, littleEndian) / degDen;
  const min = view.getUint32(offset + 8, littleEndian) / minDen;
  const sec = view.getUint32(offset + 16, littleEndian) / secDen;

  return deg + min / 60 + sec / 3600;
}

const TIFF_TAG_META: Record<
  number,
  { key: string; group: ExifFieldGroup; ar: string; en: string; sensitive: boolean; weight: number }
> = {
  0x010f: { key: 'Make', group: 'camera', ar: 'الشركة المصنّعة للكاميرا', en: 'Camera Make', sensitive: true, weight: 8 },
  0x0110: { key: 'Model', group: 'camera', ar: 'طراز الكاميرا / الهاتف', en: 'Camera / Device Model', sensitive: true, weight: 10 },
  0x0131: { key: 'Software', group: 'software', ar: 'البرنامج أو نظام التشغيل', en: 'Software / OS', sensitive: true, weight: 8 },
  0x0132: { key: 'DateTime', group: 'datetime', ar: 'تاريخ التعديل (EXIF)', en: 'Modify Date (EXIF)', sensitive: true, weight: 8 },
  0x013b: { key: 'Artist', group: 'author', ar: 'اسم المصوّر / المؤلف', en: 'Artist / Author', sensitive: true, weight: 8 },
  0x8298: { key: 'Copyright', group: 'copyright', ar: 'حقوق الملكية', en: 'Copyright', sensitive: false, weight: 0 },
  0x0112: { key: 'Orientation', group: 'technical', ar: 'اتجاه الصورة (Orientation)', en: 'Image Orientation', sensitive: false, weight: 0 },
  0x9003: { key: 'DateTimeOriginal', group: 'datetime', ar: 'تاريخ ووقت الالتقاط', en: 'Date/Time Original', sensitive: true, weight: 10 },
  0x9004: { key: 'DateTimeDigitized', group: 'datetime', ar: 'تاريخ الرقمنة', en: 'Date Digitized', sensitive: true, weight: 8 },
  0x829a: { key: 'ExposureTime', group: 'technical', ar: 'سرعة الغالق', en: 'Exposure Time', sensitive: false, weight: 0 },
  0x829d: { key: 'FNumber', group: 'technical', ar: 'فتحة العدسة (f-stop)', en: 'Aperture (f-stop)', sensitive: false, weight: 0 },
  0x8827: { key: 'ISO', group: 'technical', ar: 'حساسية الضوء (ISO)', en: 'ISO Speed', sensitive: false, weight: 0 },
  0x920a: { key: 'FocalLength', group: 'technical', ar: 'البعد البؤري (mm)', en: 'Focal Length (mm)', sensitive: false, weight: 0 },
  0xa431: { key: 'BodySerialNumber', group: 'camera', ar: 'الرقم التسلسلي للكاميرا', en: 'Camera Serial Number', sensitive: true, weight: 22 },
  0xa434: { key: 'LensModel', group: 'camera', ar: 'طراز العدسة', en: 'Lens Model', sensitive: true, weight: 6 },
};

function parseTiffExifBlock(
  bytes: Uint8Array,
  tiffStart: number,
  blockLen: number,
  fields: ExifMetadataField[],
  aiSourcesSet: Set<string>
): { hasGps: boolean; orientation?: number; hasAiTrace: boolean } {
  const maxEnd = Math.min(bytes.length, tiffStart + blockLen);
  if (tiffStart + 8 > maxEnd) return { hasGps: false, hasAiTrace: false };

  const endianMark = readAscii(bytes, tiffStart, 2);
  if (endianMark !== 'II' && endianMark !== 'MM') return { hasGps: false, hasAiTrace: false };
  const littleEndian = endianMark === 'II';

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = view.getUint16(tiffStart + 2, littleEndian);
  if (magic !== 42) return { hasGps: false, hasAiTrace: false };

  const ifd0Rel = view.getUint32(tiffStart + 4, littleEndian);
  const ifd0Pos = tiffStart + ifd0Rel;
  if (ifd0Pos + 2 > maxEnd) return { hasGps: false, hasAiTrace: false };

  let exifIfdPos: number | null = null;
  let gpsIfdPos: number | null = null;
  let hasGps = false;
  let hasAiTrace = false;
  let orientation: number | undefined;
  const seenKeys = new Set(fields.map((f) => f.key));

  const pushField = (field: ExifMetadataField) => {
    if (!field.value || seenKeys.has(field.key)) return;
    seenKeys.add(field.key);
    fields.push(field);
  };

  const scanIfd = (ifdPos: number) => {
    if (ifdPos + 2 > maxEnd) return;
    const count = view.getUint16(ifdPos, littleEndian);
    for (let i = 0; i < count; i++) {
      const entryOffset = ifdPos + 2 + i * 12;
      if (entryOffset + 12 > maxEnd) break;
      const tag = view.getUint16(entryOffset, littleEndian);

      if (tag === 0x8769) {
        exifIfdPos = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
        continue;
      }
      if (tag === 0x8825) {
        gpsIfdPos = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
        hasGps = true;
        continue;
      }

      const meta = TIFF_TAG_META[tag];
      if (!meta) continue;
      const val = readExifValueString(view, bytes, tiffStart, entryOffset, littleEndian);
      if (!val) continue;

      if (tag === 0x0112) {
        const parsedOrient = Number.parseInt(val, 10);
        if (Number.isFinite(parsedOrient)) orientation = parsedOrient;
      }
      if (tag === 0x0131) {
        const ai = detectAiSourcesFromText(val);
        if (ai.sources.length > 0) {
          hasAiTrace = true;
          ai.sources.forEach((s) => aiSourcesSet.add(s));
        }
      }

      pushField({
        key: meta.key,
        group: meta.group,
        labelAr: meta.ar,
        labelEn: meta.en,
        value: val,
        sensitive: meta.sensitive,
        riskWeight: meta.weight,
        tagId: tag,
      });
    }
  };

  scanIfd(ifd0Pos);
  if (exifIfdPos !== null) {
    scanIfd(exifIfdPos);
  }

  if (gpsIfdPos !== null && gpsIfdPos + 2 <= maxEnd) {
    hasGps = true;
    const gpsCount = view.getUint16(gpsIfdPos, littleEndian);
    let latRef = 'N';
    let lonRef = 'E';
    let latVal: number | null = null;
    let lonVal: number | null = null;

    for (let i = 0; i < gpsCount; i++) {
      const entryOffset = gpsIfdPos + 2 + i * 12;
      if (entryOffset + 12 > maxEnd) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      if (tag === 0x0001) {
        latRef = readExifValueString(view, bytes, tiffStart, entryOffset, littleEndian) || 'N';
      } else if (tag === 0x0002) {
        latVal = readGpsDmsCoordinate(view, tiffStart, entryOffset, littleEndian, maxEnd);
      } else if (tag === 0x0003) {
        lonRef = readExifValueString(view, bytes, tiffStart, entryOffset, littleEndian) || 'E';
      } else if (tag === 0x0004) {
        lonVal = readGpsDmsCoordinate(view, tiffStart, entryOffset, littleEndian, maxEnd);
      }
    }

    if (latVal !== null && lonVal !== null) {
      const signedLat = latRef.toUpperCase() === 'S' ? -latVal : latVal;
      const signedLon = lonRef.toUpperCase() === 'W' ? -lonVal : lonVal;
      pushField({
        key: 'GPSCoordinates',
        group: 'gps',
        labelAr: 'إحداثيات الموقع الجغرافي (GPS)',
        labelEn: 'GPS Location Coordinates',
        value: `${signedLat.toFixed(6)}, ${signedLon.toFixed(6)}`,
        sensitive: true,
        riskWeight: 38,
        tagId: 0x8825,
      });
    } else {
      pushField({
        key: 'GPSIFD',
        group: 'gps',
        labelAr: 'بيانات موقع جغرافي (GPS IFD)',
        labelEn: 'GPS Metadata Block Present',
        value: 'Present',
        sensitive: true,
        riskWeight: 38,
        tagId: 0x8825,
      });
    }
  }

  return { hasGps, orientation, hasAiTrace };
}

/**
 * Surgically filters selected TIFF EXIF tags out of a TIFF block in place on a copy.
 * Returns null if all entries in IFD0 would be removed (caller can drop the whole Exif block).
 */
function filterTiffBlockTags(
  tiffSlice: Uint8Array,
  removeKeys: Set<string>
): { filtered: Uint8Array; removedKeys: string[]; keptKeys: string[] } | null {
  if (tiffSlice.length < 8) return null;
  const copy = new Uint8Array(tiffSlice.length);
  copy.set(tiffSlice);

  const endianMark = readAscii(copy, 0, 2);
  if (endianMark !== 'II' && endianMark !== 'MM') return null;
  const littleEndian = endianMark === 'II';
  const view = new DataView(copy.buffer, copy.byteOffset, copy.byteLength);
  if (view.getUint16(2, littleEndian) !== 42) return null;

  const removedKeys: string[] = [];
  const keptKeys: string[] = [];

  const filterIfd = (ifdPos: number): number => {
    if (ifdPos + 2 > copy.length) return 0;
    const count = view.getUint16(ifdPos, littleEndian);
    const keptEntries: Uint8Array[] = [];
    for (let i = 0; i < count; i++) {
      const entryOffset = ifdPos + 2 + i * 12;
      if (entryOffset + 12 > copy.length) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      if (tag === 0x8825) {
        if (removeKeys.has('GPSCoordinates') || removeKeys.has('GPSIFD')) {
          removedKeys.push('GPS');
          continue;
        }
        keptKeys.push('GPS');
        keptEntries.push(copy.slice(entryOffset, entryOffset + 12));
        continue;
      }
      if (tag === 0x8769) {
        const subOffset = view.getUint32(entryOffset + 8, littleEndian);
        const subKept = filterIfd(subOffset);
        if (subKept > 0) {
          keptEntries.push(copy.slice(entryOffset, entryOffset + 12));
        }
        continue;
      }

      const meta = TIFF_TAG_META[tag];
      if (meta && removeKeys.has(meta.key)) {
        removedKeys.push(meta.key);
        continue;
      }
      if (meta) keptKeys.push(meta.key);
      keptEntries.push(copy.slice(entryOffset, entryOffset + 12));
    }

    // Rewrite IFD entry count + compact entries, keeping next-IFD pointer as 0
    view.setUint16(ifdPos, keptEntries.length, littleEndian);
    let writePos = ifdPos + 2;
    for (const entry of keptEntries) {
      copy.set(entry, writePos);
      writePos += 12;
    }
    if (writePos + 4 <= copy.length) {
      view.setUint32(writePos, 0, littleEndian);
      // Zero trailing stale bytes for privacy
      for (let z = writePos + 4; z < ifdPos + 2 + count * 12 + 4 && z < copy.length; z++) {
        copy[z] = 0;
      }
    }
    return keptEntries.length;
  };

  const ifd0Pos = view.getUint32(4, littleEndian);
  const keptCount = filterIfd(ifd0Pos);
  if (keptCount === 0) {
    return null;
  }
  return { filtered: copy, removedKeys, keptKeys };
}

export function inspectImageExifMetadata(bytes: Uint8Array): ExifInspectionReport {
  const format = detectBinaryImageFormat(bytes);
  const fields: ExifMetadataField[] = [];
  const aiSourcesSet = new Set<string>();
  let hasExif = false;
  let hasGps = false;
  let hasXmp = false;
  let hasIptc = false;
  let hasComments = false;
  let hasIccProfile = false;
  let hasAiTrace = false;
  let hasC2pa = false;
  let orientation: number | undefined;
  let segmentCount = 0;
  let metadataBytesEstimate = 0;

  if (format === 'jpeg') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 2;
    while (pos + 4 <= bytes.length) {
      if (bytes[pos] !== 0xff) break;
      const marker = bytes[pos + 1];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
        pos += 2;
        continue;
      }
      const segLen = view.getUint16(pos + 2, false);
      if (segLen < 2 || pos + 2 + segLen > bytes.length) break;
      const dataStart = pos + 4;
      const dataLen = segLen - 2;

      if (marker === 0xe1) {
        const sig6 = readAscii(bytes, dataStart, 6);
        if (sig6 === 'Exif') {
          hasExif = true;
          segmentCount += 1;
          metadataBytesEstimate += segLen + 2;
          const tiffResult = parseTiffExifBlock(bytes, dataStart + 6, dataLen - 6, fields, aiSourcesSet);
          if (tiffResult.hasGps) hasGps = true;
          if (tiffResult.hasAiTrace) hasAiTrace = true;
          if (tiffResult.orientation) orientation = tiffResult.orientation;
        } else {
          const headerText = readUtf8Slice(bytes, dataStart, Math.min(dataLen, 4096));
          if (headerText.includes('http://ns.adobe.com/xap')) {
            hasXmp = true;
            segmentCount += 1;
            metadataBytesEstimate += segLen + 2;
            const ai = detectAiSourcesFromText(headerText);
            if (ai.hasC2pa) hasC2pa = true;
            if (ai.sources.length > 0) {
              hasAiTrace = true;
              ai.sources.forEach((s) => aiSourcesSet.add(s));
            }
            fields.push({
              key: `XMP-${segmentCount}`,
              group: ai.hasC2pa ? 'c2pa' : ai.sources.length > 0 ? 'ai' : 'xmp',
              labelAr: ai.hasC2pa
                ? 'حزمة XMP تتضمن بصمة C2PA'
                : ai.sources.length > 0
                ? 'حزمة XMP تتضمن آثار ذكاء اصطناعي'
                : 'حزمة بيانات XMP',
              labelEn: ai.hasC2pa
                ? 'Adobe XMP (C2PA Trace)'
                : ai.sources.length > 0
                ? 'Adobe XMP (AI Trace)'
                : 'Adobe XMP Packet',
              value:
                ai.sources.length > 0
                  ? `${ai.sources.join(', ')} (${dataLen} bytes)`
                  : `${dataLen} bytes`,
              sensitive: true,
              riskWeight: ai.hasC2pa ? 18 : ai.sources.length > 0 ? 20 : 6,
            });
          } else {
            segmentCount += 1;
            metadataBytesEstimate += segLen + 2;
          }
        }
      } else if (marker === 0xe2) {
        const iccHdr = readAscii(bytes, dataStart, 11);
        if (iccHdr === 'ICC_PROFILE') {
          hasIccProfile = true;
          metadataBytesEstimate += segLen + 2;
        }
      } else if (marker === 0xeb) {
        // JPEG APP11 — JUMBF / C2PA Content Credentials
        segmentCount += 1;
        metadataBytesEstimate += segLen + 2;
        const snippet = readUtf8Slice(bytes, dataStart, Math.min(dataLen, 2048));
        const ai = detectAiSourcesFromText(snippet);
        const isJumbf = snippet.toLowerCase().includes('jumb') || snippet.toLowerCase().includes('c2pa') || readAscii(bytes, dataStart, 2) === 'JP';
        if (isJumbf || ai.hasC2pa) {
          hasC2pa = true;
          hasAiTrace = true;
          aiSourcesSet.add('C2PA / Content Credentials');
        }
        ai.sources.forEach((s) => aiSourcesSet.add(s));
        fields.push({
          key: `APP11-JUMBF-${segmentCount}`,
          group: 'c2pa',
          labelAr: 'بيانات اعتماد المحتوى C2PA / JUMBF (APP11)',
          labelEn: 'C2PA / JUMBF Credentials (APP11)',
          value: `JUMBF (${dataLen} bytes)`,
          sensitive: true,
          riskWeight: 18,
        });
      } else if (marker === 0xed) {
        hasIptc = true;
        segmentCount += 1;
        metadataBytesEstimate += segLen + 2;
        fields.push({
          key: `IPTC-${segmentCount}`,
          group: 'xmp',
          labelAr: 'بيانات IPTC / Photoshop',
          labelEn: 'IPTC / Photoshop Segment',
          value: `${dataLen} bytes`,
          sensitive: true,
          riskWeight: 6,
        });
      } else if (marker === 0xfe) {
        hasComments = true;
        segmentCount += 1;
        metadataBytesEstimate += segLen + 2;
        const commentText = readUtf8Slice(bytes, dataStart, Math.min(dataLen, 240));
        const ai = detectAiSourcesFromText(commentText);
        if (ai.hasC2pa) hasC2pa = true;
        if (ai.sources.length > 0) {
          hasAiTrace = true;
          ai.sources.forEach((s) => aiSourcesSet.add(s));
        }
        fields.push({
          key: `COM-${segmentCount}`,
          group: ai.sources.length > 0 ? 'ai' : 'software',
          labelAr: ai.sources.length > 0 ? 'تعليق ذكاء اصطناعي (JPEG COM)' : 'تعليق مدمج (JPEG Comment)',
          labelEn: ai.sources.length > 0 ? 'AI Prompt / Comment (JPEG COM)' : 'Embedded JPEG Comment',
          value: commentText || `${dataLen} bytes`,
          sensitive: true,
          riskWeight: ai.sources.length > 0 ? 20 : 8,
        });
      } else if (marker >= 0xe3 && marker <= 0xef) {
        segmentCount += 1;
        metadataBytesEstimate += segLen + 2;
      }

      pos += 2 + segLen;
    }
  } else if (format === 'png') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 8;
    while (pos + 12 <= bytes.length) {
      const len = view.getUint32(pos, false);
      const type = readAscii(bytes, pos + 4, 4);
      const dataStart = pos + 8;
      if (dataStart + len + 4 > bytes.length) break;

      if (type === 'eXIf') {
        hasExif = true;
        segmentCount += 1;
        metadataBytesEstimate += len + 12;
        const tiffResult = parseTiffExifBlock(bytes, dataStart, len, fields, aiSourcesSet);
        if (tiffResult.hasGps) hasGps = true;
        if (tiffResult.hasAiTrace) hasAiTrace = true;
        if (tiffResult.orientation) orientation = tiffResult.orientation;
      } else if (type === 'caBX') {
        // C2PA Content Credentials chunk in PNG
        hasC2pa = true;
        hasAiTrace = true;
        segmentCount += 1;
        metadataBytesEstimate += len + 12;
        aiSourcesSet.add('C2PA / Content Credentials');
        fields.push({
          key: `PNG-caBX-${segmentCount}`,
          group: 'c2pa',
          labelAr: 'بيانات اعتماد المحتوى C2PA (PNG caBX)',
          labelEn: 'C2PA Content Credentials (PNG caBX)',
          value: `${len} bytes`,
          sensitive: true,
          riskWeight: 18,
        });
      } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
        hasComments = true;
        segmentCount += 1;
        metadataBytesEstimate += len + 12;
        const { keyword, valuePreview } = readPngKeyword(bytes, dataStart, len);
        const lowerKw = keyword.toLowerCase();
        const combined = `${keyword} ${valuePreview}`;
        const ai = detectAiSourcesFromText(combined);
        const isAiKeyword = AI_PNG_KEYWORDS.has(lowerKw);
        if (combined.toLowerCase().includes('xmp')) {
          hasXmp = true;
        }
        if (ai.hasC2pa) hasC2pa = true;
        if (isAiKeyword || ai.sources.length > 0) {
          hasAiTrace = true;
          if (ai.sources.length > 0) {
            ai.sources.forEach((s) => aiSourcesSet.add(s));
          } else if (lowerKw === 'parameters') {
            aiSourcesSet.add('Stable Diffusion');
          } else if (lowerKw === 'workflow' || lowerKw === 'prompt') {
            aiSourcesSet.add('ComfyUI / AI Generator');
          }
        }
        const isCopyrightChunk = lowerKw === 'copyright';
        const isAuthorChunk = lowerKw === 'author' || lowerKw === 'artist';
        const group: ExifFieldGroup = ai.hasC2pa
          ? 'c2pa'
          : isAiKeyword || ai.sources.length > 0
          ? 'ai'
          : isCopyrightChunk
          ? 'copyright'
          : isAuthorChunk
          ? 'author'
          : 'xmp';
        fields.push({
          key: `PNG-${type}-${keyword || segmentCount}`,
          group,
          labelAr:
            group === 'ai'
              ? `أمر توليد ذكاء اصطناعي (${keyword || type})`
              : group === 'c2pa'
              ? `بصمة C2PA (${keyword || type})`
              : group === 'copyright'
              ? `حقوق الملكية (${keyword})`
              : `حقل نصي (${keyword || type})`,
          labelEn:
            group === 'ai'
              ? `AI Prompt / Metadata (${keyword || type})`
              : group === 'c2pa'
              ? `C2PA Metadata (${keyword || type})`
              : group === 'copyright'
              ? `Copyright (${keyword})`
              : `PNG Text Chunk (${keyword || type})`,
          value: valuePreview || `${len} bytes`,
          sensitive: group !== 'copyright',
          riskWeight: group === 'ai' ? 20 : group === 'c2pa' ? 18 : group === 'copyright' ? 0 : 6,
        });
      } else if (type === 'tIME') {
        hasComments = true;
        segmentCount += 1;
        metadataBytesEstimate += len + 12;
        if (len >= 7) {
          const year = view.getUint16(dataStart, false);
          const month = bytes[dataStart + 2];
          const day = bytes[dataStart + 3];
          fields.push({
            key: 'PNG-tIME',
            group: 'datetime',
            labelAr: 'تاريخ آخر تعديل (PNG tIME)',
            labelEn: 'PNG Modification Timestamp',
            value: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            sensitive: true,
            riskWeight: 8,
          });
        }
      } else if (type === 'iCCP') {
        hasIccProfile = true;
      } else if (type === 'IEND') {
        break;
      }

      pos = dataStart + len + 4;
    }
  } else if (format === 'webp') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let pos = 12;
    while (pos + 8 <= bytes.length) {
      const fourCc = readAscii(bytes, pos, 4);
      const chunkLen = view.getUint32(pos + 4, true);
      const paddedLen = chunkLen + (chunkLen % 2);
      const dataStart = pos + 8;
      if (dataStart + chunkLen > bytes.length) break;

      if (fourCc === 'EXIF') {
        hasExif = true;
        segmentCount += 1;
        metadataBytesEstimate += 8 + paddedLen;
        const offsetInChunk = readAscii(bytes, dataStart, 6) === 'Exif' ? 6 : 0;
        const tiffResult = parseTiffExifBlock(
          bytes,
          dataStart + offsetInChunk,
          chunkLen - offsetInChunk,
          fields,
          aiSourcesSet
        );
        if (tiffResult.hasGps) hasGps = true;
        if (tiffResult.hasAiTrace) hasAiTrace = true;
        if (tiffResult.orientation) orientation = tiffResult.orientation;
      } else if (fourCc === 'XMP') {
        hasXmp = true;
        segmentCount += 1;
        metadataBytesEstimate += 8 + paddedLen;
        const xmpText = readUtf8Slice(bytes, dataStart, Math.min(chunkLen, 4096));
        const ai = detectAiSourcesFromText(xmpText);
        if (ai.hasC2pa) hasC2pa = true;
        if (ai.sources.length > 0) {
          hasAiTrace = true;
          ai.sources.forEach((s) => aiSourcesSet.add(s));
        }
        fields.push({
          key: 'WebP-XMP',
          group: ai.hasC2pa ? 'c2pa' : ai.sources.length > 0 ? 'ai' : 'xmp',
          labelAr: ai.hasC2pa ? 'حزمة WebP XMP ببصمة C2PA' : 'حزمة XMP في WebP',
          labelEn: ai.hasC2pa ? 'WebP XMP (C2PA Trace)' : 'WebP XMP Metadata',
          value: ai.sources.length > 0 ? `${ai.sources.join(', ')} (${chunkLen} bytes)` : `${chunkLen} bytes`,
          sensitive: true,
          riskWeight: ai.hasC2pa ? 18 : ai.sources.length > 0 ? 20 : 6,
        });
      } else if (fourCc === 'JUMB' || fourCc === 'C2PA') {
        hasC2pa = true;
        hasAiTrace = true;
        segmentCount += 1;
        metadataBytesEstimate += 8 + paddedLen;
        aiSourcesSet.add('C2PA / Content Credentials');
        fields.push({
          key: `WebP-${fourCc}`,
          group: 'c2pa',
          labelAr: `بصمة محتوى ذكاء اصطناعي (WebP ${fourCc})`,
          labelEn: `WebP C2PA / JUMBF (${fourCc})`,
          value: `${chunkLen} bytes`,
          sensitive: true,
          riskWeight: 18,
        });
      } else if (fourCc === 'ICCP') {
        hasIccProfile = true;
      }

      pos = dataStart + paddedLen;
    }
  }

  const hasMetadata =
    hasExif || hasGps || hasXmp || hasIptc || hasComments || hasC2pa || hasAiTrace || segmentCount > 0;
  const formatLabels: Record<ExifImageFormat, string> = {
    jpeg: 'JPEG',
    png: 'PNG',
    webp: 'WebP',
    other: 'Image',
  };

  const { riskScore, riskLevel } = computePrivacyRiskScore({
    hasGps,
    hasC2pa,
    hasAiTrace,
    hasXmp,
    hasIptc,
    hasComments,
    fields,
  });

  return {
    format,
    formatLabel: formatLabels[format],
    byteLength: bytes.length,
    hasMetadata,
    hasExif,
    hasGps,
    hasXmp,
    hasIptc,
    hasComments,
    hasIccProfile,
    hasAiTrace,
    hasC2pa,
    aiSources: Array.from(aiSourcesSet),
    orientation,
    segmentCount,
    metadataBytesEstimate,
    riskScore,
    riskLevel,
    fields,
  };
}

function stripJpegMetadataLossless(
  bytes: Uint8Array,
  stripIccProfile: boolean,
  removeKeys: Set<string> | null
): {
  cleanedBytes: Uint8Array;
  removedSegments: string[];
  removedKeys: string[];
  keptKeys: string[];
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Uint8Array[] = [bytes.subarray(0, 2)];
  const removed = new Set<string>();
  const removedKeys: string[] = [];
  const keptKeys: string[] = [];
  let pos = 2;
  let xmpIdx = 0;
  let app11Idx = 0;
  let iptcIdx = 0;
  let comIdx = 0;

  const shouldRemoveAll = removeKeys === null;

  while (pos + 2 <= bytes.length) {
    if (bytes[pos] !== 0xff) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    const marker = bytes[pos + 1];
    if (marker === 0xda) {
      chunks.push(bytes.subarray(pos));
      break;
    }
    if (marker === 0xd9) {
      chunks.push(bytes.subarray(pos, pos + 2));
      break;
    }
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd8)) {
      chunks.push(bytes.subarray(pos, pos + 2));
      pos += 2;
      continue;
    }
    if (pos + 4 > bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    const segLen = view.getUint16(pos + 2, false);
    const totalLen = 2 + segLen;
    if (segLen < 2 || pos + totalLen > bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    const dataStart = pos + 4;
    let shouldDrop = false;

    if (marker === 0xe1) {
      const sig6 = readAscii(bytes, dataStart, 6);
      if (sig6 === 'Exif') {
        if (shouldRemoveAll) {
          shouldDrop = true;
          removed.add('EXIF (APP1)');
        } else {
          const tiffSlice = bytes.subarray(dataStart + 6, pos + totalLen);
          const filtered = filterTiffBlockTags(tiffSlice, removeKeys);
          if (!filtered) {
            shouldDrop = true;
            removed.add('EXIF (APP1)');
          } else {
            removedKeys.push(...filtered.removedKeys);
            keptKeys.push(...filtered.keptKeys);
            if (filtered.removedKeys.length > 0) {
              removed.add(`EXIF (${filtered.removedKeys.join(', ')})`);
            }
            const rebuilt = new Uint8Array(4 + 6 + filtered.filtered.length);
            rebuilt.set(bytes.subarray(pos, dataStart + 6), 0);
            rebuilt.set(filtered.filtered, 10);
            chunks.push(rebuilt);
            pos += totalLen;
            continue;
          }
        }
      } else {
        xmpIdx += 1;
        const dropThis = shouldRemoveAll || Array.from(removeKeys).some((k) => k.startsWith('XMP-'));
        if (dropThis) {
          shouldDrop = true;
          removed.add('XMP / APP1');
        }
      }
    } else if (marker === 0xe2) {
      const isIcc = readAscii(bytes, dataStart, 11) === 'ICC_PROFILE';
      if (isIcc && (stripIccProfile || removeKeys?.has('ICCProfile'))) {
        shouldDrop = true;
        removed.add('ICC Color Profile');
      } else if (!isIcc && shouldRemoveAll) {
        shouldDrop = true;
        removed.add('APP2');
      }
    } else if (marker === 0xeb) {
      app11Idx += 1;
      const dropThis = shouldRemoveAll || Array.from(removeKeys).some((k) => k.startsWith('APP11-JUMBF'));
      if (dropThis) {
        shouldDrop = true;
        removed.add('C2PA / JUMBF (APP11)');
        removedKeys.push(`APP11-JUMBF-${app11Idx}`);
      }
    } else if (marker === 0xed) {
      iptcIdx += 1;
      const dropThis = shouldRemoveAll || Array.from(removeKeys).some((k) => k.startsWith('IPTC-'));
      if (dropThis) {
        shouldDrop = true;
        removed.add('IPTC / Photoshop (APP13)');
        removedKeys.push(`IPTC-${iptcIdx}`);
      }
    } else if (marker === 0xfe) {
      comIdx += 1;
      const dropThis = shouldRemoveAll || Array.from(removeKeys).some((k) => k.startsWith('COM-'));
      if (dropThis) {
        shouldDrop = true;
        removed.add('JPEG Comment (COM)');
        removedKeys.push(`COM-${comIdx}`);
      }
    } else if (marker >= 0xe3 && marker <= 0xef && shouldRemoveAll) {
      shouldDrop = true;
      removed.add(`APP${marker - 0xe0}`);
    }

    if (!shouldDrop) {
      chunks.push(bytes.subarray(pos, pos + totalLen));
    }

    pos += totalLen;
  }

  const totalOut = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalOut);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return {
    cleanedBytes: out,
    removedSegments: Array.from(removed),
    removedKeys: Array.from(new Set(removedKeys)),
    keptKeys: Array.from(new Set(keptKeys)),
  };
}

function stripPngMetadataLossless(
  bytes: Uint8Array,
  stripIccProfile: boolean,
  removeKeys: Set<string> | null
): {
  cleanedBytes: Uint8Array;
  removedSegments: string[];
  removedKeys: string[];
  keptKeys: string[];
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunks: Uint8Array[] = [bytes.subarray(0, 8)];
  const removed = new Set<string>();
  const removedKeys: string[] = [];
  const keptKeys: string[] = [];
  const shouldRemoveAll = removeKeys === null;
  let pos = 8;
  let segCount = 0;

  while (pos + 12 <= bytes.length) {
    const len = view.getUint32(pos, false);
    const type = readAscii(bytes, pos + 4, 4);
    const totalChunk = 12 + len;
    if (pos + totalChunk > bytes.length) {
      chunks.push(bytes.subarray(pos));
      break;
    }

    if (type === 'eXIf') {
      segCount += 1;
      if (shouldRemoveAll) {
        removed.add('PNG eXIf');
      } else {
        const tiffSlice = bytes.subarray(pos + 8, pos + 8 + len);
        const filtered = filterTiffBlockTags(tiffSlice, removeKeys);
        if (!filtered) {
          removed.add('PNG eXIf');
        } else {
          removedKeys.push(...filtered.removedKeys);
          keptKeys.push(...filtered.keptKeys);
          if (filtered.removedKeys.length > 0) {
            removed.add(`PNG eXIf (${filtered.removedKeys.join(', ')})`);
          }
          const rebuilt = new Uint8Array(12 + filtered.filtered.length);
          rebuilt.set(bytes.subarray(pos, pos + 8), 0);
          rebuilt.set(filtered.filtered, 8);
          rebuilt.set(bytes.subarray(pos + 8 + len, pos + totalChunk), 8 + filtered.filtered.length);
          chunks.push(rebuilt);
          pos += totalChunk;
          continue;
        }
      }
    } else if (type === 'caBX') {
      segCount += 1;
      const dropThis = shouldRemoveAll || Array.from(removeKeys).some((k) => k.startsWith('PNG-caBX-'));
      if (dropThis) {
        removed.add('PNG caBX (C2PA)');
        removedKeys.push(`PNG-caBX-${segCount}`);
      } else {
        chunks.push(bytes.subarray(pos, pos + totalChunk));
      }
    } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
      segCount += 1;
      const { keyword } = readPngKeyword(bytes, pos + 8, len);
      const fieldKey = `PNG-${type}-${keyword || segCount}`;
      const dropThis = shouldRemoveAll || removeKeys.has(fieldKey);
      if (dropThis) {
        removed.add(`PNG ${type}`);
        removedKeys.push(fieldKey);
      } else {
        keptKeys.push(fieldKey);
        chunks.push(bytes.subarray(pos, pos + totalChunk));
      }
    } else if (type === 'tIME') {
      segCount += 1;
      const dropThis = shouldRemoveAll || removeKeys.has('PNG-tIME');
      if (dropThis) {
        removed.add('PNG tIME');
        removedKeys.push('PNG-tIME');
      } else {
        chunks.push(bytes.subarray(pos, pos + totalChunk));
      }
    } else if (type === 'iCCP' && (stripIccProfile || removeKeys?.has('ICCProfile'))) {
      removed.add('PNG iCCP');
    } else {
      chunks.push(bytes.subarray(pos, pos + totalChunk));
    }

    pos += totalChunk;
    if (type === 'IEND') break;
  }

  const totalOut = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalOut);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return {
    cleanedBytes: out,
    removedSegments: Array.from(removed),
    removedKeys: Array.from(new Set(removedKeys)),
    keptKeys: Array.from(new Set(keptKeys)),
  };
}

function stripWebpMetadataLossless(
  bytes: Uint8Array,
  stripIccProfile: boolean,
  removeKeys: Set<string> | null
): {
  cleanedBytes: Uint8Array;
  removedSegments: string[];
  removedKeys: string[];
  keptKeys: string[];
} {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const keptChunks: Uint8Array[] = [];
  const removed = new Set<string>();
  const removedKeys: string[] = [];
  const keptKeys: string[] = [];
  const shouldRemoveAll = removeKeys === null;

  let hasRemainingExif = false;
  let hasRemainingXmp = false;
  let hasRemainingIcc = false;

  let pos = 12;
  let vp8xChunkIndex = -1;
  while (pos + 8 <= bytes.length) {
    const fourCc = readAscii(bytes, pos, 4);
    const chunkLen = view.getUint32(pos + 4, true);
    const paddedLen = chunkLen + (chunkLen % 2);
    const totalChunk = 8 + paddedLen;
    if (pos + 8 + chunkLen > bytes.length) {
      keptChunks.push(bytes.subarray(pos));
      break;
    }

    if (fourCc === 'EXIF') {
      if (shouldRemoveAll) {
        removed.add('WebP EXIF');
      } else {
        const offsetInChunk = readAscii(bytes, pos + 8, 6) === 'Exif' ? 6 : 0;
        const tiffSlice = bytes.subarray(pos + 8 + offsetInChunk, pos + 8 + chunkLen);
        const filtered = filterTiffBlockTags(tiffSlice, removeKeys);
        if (!filtered) {
          removed.add('WebP EXIF');
        } else {
          hasRemainingExif = true;
          removedKeys.push(...filtered.removedKeys);
          keptKeys.push(...filtered.keptKeys);
          if (filtered.removedKeys.length > 0) {
            removed.add(`WebP EXIF (${filtered.removedKeys.join(', ')})`);
          }
          const copy = bytes.slice(pos, Math.min(bytes.length, pos + totalChunk));
          copy.set(filtered.filtered, 8 + offsetInChunk);
          keptChunks.push(copy);
        }
      }
    } else if (fourCc === 'XMP') {
      const dropThis = shouldRemoveAll || removeKeys.has('WebP-XMP');
      if (dropThis) {
        removed.add('WebP XMP');
        removedKeys.push('WebP-XMP');
      } else {
        hasRemainingXmp = true;
        keptChunks.push(bytes.slice(pos, Math.min(bytes.length, pos + totalChunk)));
      }
    } else if (fourCc === 'JUMB' || fourCc === 'C2PA') {
      const dropThis = shouldRemoveAll || removeKeys.has(`WebP-${fourCc}`);
      if (dropThis) {
        removed.add(`WebP ${fourCc}`);
        removedKeys.push(`WebP-${fourCc}`);
      } else {
        keptChunks.push(bytes.slice(pos, Math.min(bytes.length, pos + totalChunk)));
      }
    } else if (fourCc === 'ICCP') {
      if (stripIccProfile || removeKeys?.has('ICCProfile')) {
        removed.add('WebP ICCP');
      } else {
        hasRemainingIcc = true;
        keptChunks.push(bytes.slice(pos, Math.min(bytes.length, pos + totalChunk)));
      }
    } else {
      const copy = bytes.slice(pos, Math.min(bytes.length, pos + totalChunk));
      if (fourCc === 'VP8X' && copy.length >= 12) {
        vp8xChunkIndex = keptChunks.length;
      }
      keptChunks.push(copy);
    }

    pos += totalChunk;
  }

  if (vp8xChunkIndex >= 0 && keptChunks[vp8xChunkIndex].length >= 12) {
    let flags = keptChunks[vp8xChunkIndex][8];
    if (!hasRemainingExif) flags &= ~0x08;
    if (!hasRemainingXmp) flags &= ~0x04;
    if (!hasRemainingIcc && (stripIccProfile || removeKeys?.has('ICCProfile'))) flags &= ~0x20;
    keptChunks[vp8xChunkIndex][8] = flags;
  }

  const payloadLen = keptChunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(12 + payloadLen);
  out.set(bytes.subarray(0, 12), 0);
  const outView = new DataView(out.buffer, out.byteOffset, out.byteLength);
  outView.setUint32(4, 4 + payloadLen, true);
  let offset = 12;
  for (const chunk of keptChunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }

  return {
    cleanedBytes: out,
    removedSegments: Array.from(removed),
    removedKeys: Array.from(new Set(removedKeys)),
    keptKeys: Array.from(new Set(keptKeys)),
  };
}

/**
 * Strips EXIF, GPS, XMP, IPTC, C2PA/JUMBF, AI prompts, and comment metadata losslessly
 * for JPEG, PNG, and WebP. Supports full clean or selective per-field/preset stripping.
 */
export function stripImageMetadataLossless(
  bytes: Uint8Array,
  options: StripExifOptions = {}
): StripExifResult {
  const beforeReport = inspectImageExifMetadata(bytes);
  const preset = options.preset;
  const stripIccProfile = options.stripIccProfile ?? preset === 'nuclear';

  let removeKeys: Set<string> | null = null;
  if (options.removeKeys) {
    removeKeys = new Set(options.removeKeys);
  } else if (preset && preset !== 'nuclear') {
    removeKeys = new Set(getPresetKeysToRemove(beforeReport, preset));
  } else if (options.keepKeys && options.keepKeys.length > 0) {
    const keepSet = new Set(options.keepKeys);
    removeKeys = new Set(
      beforeReport.fields.map((f) => f.key).filter((k) => !keepSet.has(k))
    );
  }

  if (options.keepOrientation && removeKeys) {
    removeKeys.delete('Orientation');
  }

  let cleanedBytes = bytes;
  let removedSegments: string[] = [];
  let removedKeys: string[] = [];
  let keptKeys: string[] = [];
  let lossless = false;

  if (beforeReport.format === 'jpeg') {
    const res = stripJpegMetadataLossless(bytes, stripIccProfile, removeKeys);
    cleanedBytes = res.cleanedBytes;
    removedSegments = res.removedSegments;
    removedKeys = res.removedKeys;
    keptKeys = res.keptKeys;
    lossless = true;
  } else if (beforeReport.format === 'png') {
    const res = stripPngMetadataLossless(bytes, stripIccProfile, removeKeys);
    cleanedBytes = res.cleanedBytes;
    removedSegments = res.removedSegments;
    removedKeys = res.removedKeys;
    keptKeys = res.keptKeys;
    lossless = true;
  } else if (beforeReport.format === 'webp') {
    const res = stripWebpMetadataLossless(bytes, stripIccProfile, removeKeys);
    cleanedBytes = res.cleanedBytes;
    removedSegments = res.removedSegments;
    removedKeys = res.removedKeys;
    keptKeys = res.keptKeys;
    lossless = true;
  }

  const afterReport = inspectImageExifMetadata(cleanedBytes);
  const orientationNeedsBake =
    Boolean(beforeReport.orientation && beforeReport.orientation > 1) &&
    afterReport.orientation === undefined;

  return {
    cleanedBytes,
    originalBytes: bytes.length,
    cleanedSizeBytes: cleanedBytes.length,
    savedBytes: Math.max(0, bytes.length - cleanedBytes.length),
    lossless,
    removedSegments,
    removedKeys,
    keptKeys,
    orientationNeedsBake,
    beforeReport,
    afterReport,
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildScrubAuditJsonReport(items: ScrubAuditFileItem[]): string {
  return JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      privacy: 'Processed 100% locally in browser — zero uploads.',
      fileCount: items.length,
      files: items,
    },
    null,
    2
  );
}

export function buildScrubAuditHtmlReport(
  items: ScrubAuditFileItem[],
  labels: AuditHtmlLabels
): string {
  const rows = items
    .map((item) => {
      const fieldsHtml =
        item.removedFields.length === 0
          ? `<p class="muted">${escapeHtml(labels.noFieldsRemovedLabel)}</p>`
          : `<ul>${item.removedFields
              .map(
                (f) =>
                  `<li><strong>${escapeHtml(f.key)}</strong> (${escapeHtml(f.group)}): <code dir="ltr">${escapeHtml(f.value.slice(0, 140))}</code></li>`
              )
              .join('')}</ul>`;

      const aiHtml =
        item.beforeAiSources.length > 0
          ? `<p class="badge-ai">${escapeHtml(labels.aiDetectedLabel)}: ${escapeHtml(item.beforeAiSources.join(', '))}</p>`
          : '';

      return `<section class="card">
        <div class="row">
          <h2>${escapeHtml(item.fileName)}</h2>
          <span class="pill">${escapeHtml(item.formatLabel)}</span>
        </div>
        <div class="grid">
          <div><span class="lbl">${escapeHtml(labels.riskBeforeAfterLabel)}</span><strong dir="ltr">${item.beforeRiskScore}% → ${item.afterRiskScore}%</strong></div>
          <div><span class="lbl">${escapeHtml(labels.sizeDeltaLabel)}</span><strong dir="ltr">${item.originalBytes} → ${item.cleanedSizeBytes} B (−${item.savedBytes} B)</strong></div>
          <div><span class="lbl">${escapeHtml(labels.remainingLabel)}</span><strong>${item.remainingFieldCount}</strong></div>
        </div>
        ${aiHtml}
        <h3>${escapeHtml(labels.removedFieldsLabel)}</h3>
        ${fieldsHtml}
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html dir="${labels.dir}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(labels.reportTitle)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f1f5f9; padding: 32px; line-height: 1.5; }
  h1 { margin: 0 0 8px; font-size: 24px; }
  .sub { color: #94a3b8; font-size: 13px; margin-bottom: 24px; }
  .card { background: #1e293b; border: 1px solid #334155; border-radius: 14px; padding: 18px 20px; margin-bottom: 16px; break-inside: avoid; }
  .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .row h2 { margin: 0; font-size: 16px; word-break: break-all; }
  .pill { background: #3b0764; color: #e9d5ff; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin: 14px 0; }
  .lbl { display: block; color: #94a3b8; font-size: 11px; }
  .badge-ai { display: inline-block; background: #7c2d12; color: #ffedd5; padding: 4px 10px; border-radius: 8px; font-size: 12px; margin: 4px 0; }
  ul { margin: 6px 0 0; padding-inline-start: 20px; font-size: 12px; }
  code { background: #0f172a; padding: 1px 6px; border-radius: 4px; font-size: 11px; }
  .muted { color: #94a3b8; font-size: 12px; }
  .print-btn { margin-bottom: 20px; padding: 8px 16px; border-radius: 8px; border: 0; background: #7c3aed; color: #fff; font-weight: 700; cursor: pointer; }
  @media print { body { background: #fff; color: #0f172a; } .card { background: #f8fafc; border-color: #cbd5e1; } .print-btn { display: none; } }
</style>
</head>
<body>
  <h1>${escapeHtml(labels.reportTitle)}</h1>
  <p class="sub">${escapeHtml(labels.generatedLabel)}: ${escapeHtml(new Date().toISOString())} · ${escapeHtml(labels.privacyNote)}</p>
  <button class="print-btn" onclick="window.print()">${escapeHtml(labels.printLabel)}</button>
  ${rows}
</body>
</html>`;
}

/**
 * Render a shareable 1200x630 PNG Privacy Result Card ("Exposure 87% -> 0%").
 */
export function renderPrivacyResultCardBlob(params: {
  title: string;
  subtitle: string;
  beforeScore: number;
  afterScore: number;
  removedCount: number;
  aiRemoved: boolean;
  aiBadgeText: string;
  removedCountLabel: string;
  brandFooter: string;
}): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const w = 1200;
    const h = 630;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas context unavailable'));
      return;
    }

    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.55, '#1e1b4b');
    bg.addColorStop(1, '#3b0764');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Decorative ambient glow circles
    const glow1 = ctx.createRadialGradient(220, 140, 20, 220, 140, 320);
    glow1.addColorStop(0, 'rgba(168, 85, 247, 0.25)');
    glow1.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, w, h);

    const glow2 = ctx.createRadialGradient(980, 480, 20, 980, 480, 340);
    glow2.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
    glow2.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, w, h);

    // Glass card frame
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(64, 56, w - 128, h - 112, 32);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '800 44px "IBM Plex Sans Arabic", system-ui, sans-serif';
    ctx.fillText(params.title, w / 2, 152);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 24px "IBM Plex Sans Arabic", system-ui, sans-serif';
    ctx.fillText(params.subtitle, w / 2, 200);

    // Big Score Delta Display
    ctx.fillStyle = params.beforeScore >= 50 ? '#FB7185' : '#FBBF24';
    ctx.font = '800 108px "JetBrains Mono", monospace';
    ctx.fillText(`${params.beforeScore}%`, w / 2 - 210, 355);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 68px system-ui, sans-serif';
    ctx.fillText('→', w / 2, 345);

    ctx.fillStyle = params.afterScore === 0 ? '#34D399' : '#38BDF8';
    ctx.font = '800 108px "JetBrains Mono", monospace';
    ctx.fillText(`${params.afterScore}%`, w / 2 + 210, 355);

    // Gauge Bars
    const barW = 420;
    const barH = 18;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - barW - 24, 396, barW, barH, 9);
    ctx.fill();
    ctx.fillStyle = params.beforeScore >= 50 ? '#F43F5E' : '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(w / 2 - barW - 24, 396, Math.max(8, (barW * params.beforeScore) / 100), barH, 9);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(w / 2 + 24, 396, barW, barH, 9);
    ctx.fill();
    ctx.fillStyle = params.afterScore === 0 ? '#10B981' : '#38BDF8';
    ctx.beginPath();
    ctx.roundRect(w / 2 + 24, 396, Math.max(8, (barW * Math.max(4, params.afterScore)) / 100), barH, 9);
    ctx.fill();

    // Summary row
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 24px "IBM Plex Sans Arabic", system-ui, sans-serif';
    const summaryText = params.aiRemoved
      ? `${params.removedCountLabel}: ${params.removedCount}  •  ${params.aiBadgeText}`
      : `${params.removedCountLabel}: ${params.removedCount}`;
    ctx.fillText(summaryText, w / 2, 476);

    // Footer brand
    ctx.fillStyle = '#A78BFA';
    ctx.font = '600 20px "IBM Plex Sans Arabic", system-ui, sans-serif';
    ctx.fillText(params.brandFooter, w / 2, 536);

    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Failed to render card PNG'));
        else resolve(blob);
      },
      'image/png'
    );
  });
}
