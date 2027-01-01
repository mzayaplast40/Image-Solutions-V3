export type PdfColorMode = 'color' | 'grayscale' | 'mono-threshold';

export type TargetSizePresetId = 'none' | '100kb' | '500kb' | '1mb' | '2mb' | '5mb' | 'custom';

export const TARGET_SIZE_PRESETS_KB: Record<Exclude<TargetSizePresetId, 'none' | 'custom'>, number> = {
  '100kb': 100,
  '500kb': 500,
  '1mb': 1024,
  '2mb': 2048,
  '5mb': 5120,
};

export const MAX_BATCH_PDFS = 20;
export const HARD_CAP_TARGET_PASSES = 8;

export interface CompressPdfProConfig {
  targetDpi: number;
  jpegQuality: number; // 0.25 .. 0.95
  colorMode: PdfColorMode;
  monoThreshold: number; // 80 .. 220
  stripMetadata: boolean;
  stripThumbnails: boolean;
  dedupeStreams: boolean;
  flattenToImages: boolean; // false = guarantee selectable text stays text
  targetSizePreset: TargetSizePresetId;
  customTargetKb: number;
  maxPasses: number; // capped at HARD_CAP_TARGET_PASSES (8)
}

export const DEFAULT_COMPRESS_PRO_CONFIG: CompressPdfProConfig = {
  targetDpi: 150,
  jpegQuality: 0.72,
  colorMode: 'color',
  monoThreshold: 160,
  stripMetadata: true,
  stripThumbnails: true,
  dedupeStreams: true,
  flattenToImages: false,
  targetSizePreset: 'none',
  customTargetKb: 500,
  maxPasses: HARD_CAP_TARGET_PASSES,
};

export interface ImageCompressionStat {
  refKey: string;
  pageNumbers: number[];
  origWidth: number;
  origHeight: number;
  newWidth: number;
  newHeight: number;
  originalBytes: number;
  newBytes: number;
  savedBytes: number;
  filter: string;
  status: 'compressed' | 'skipped-larger' | 'skipped-unsupported' | 'skipped-small' | 'deduped';
  reason?: string;
}

export interface PageCompressionStat {
  pageNumber: number;
  imageCount: number;
  imageBytesBefore: number;
  imageBytesAfter: number;
  savedBytes: number;
  savedPercent: number;
  hasSelectableText: boolean;
}

export interface TargetSearchAttempt {
  pass: number;
  dpi: number;
  quality: number;
  colorMode: PdfColorMode;
  outputBytes: number;
  metTarget: boolean;
}

export interface CompressPdfProReport {
  originalBytes: number;
  outputBytes: number;
  savedBytes: number;
  savedPercent: number;
  originalPageCount: number;
  outputPageCount: number;
  removedBlankPageNumbers: number[];
  flattenedFieldCount: number;
  repairedModeUsed: boolean;
  croppedPagesCount: number;
  engineMode: 'content-aware' | 'flatten-raster' | 'structural';
  textPreserved: boolean;
  usedFlatten: boolean;
  metadataStripped: boolean;
  thumbnailsStripped: number;
  dedupedImagesCount: number;
  dedupedFontsCount: number;
  imagesInspected: number;
  imagesCompressed: number;
  imagesSkippedLarger: number;
  imagesSkippedUnsupported: number;
  imageStats: ImageCompressionStat[];
  pageStats: PageCompressionStat[];
  targetBytes: number | null;
  targetMet: boolean | null;
  attempts: TargetSearchAttempt[];
  usedQpdfWasm: boolean;
}

export interface ImageReencodeRequest {
  sourceKind: 'encoded' | 'raw-rgba';
  bytes: ArrayBuffer;
  mimeType: string;
  origWidth: number;
  origHeight: number;
  targetWidth: number;
  targetHeight: number;
  quality: number;
  colorMode: PdfColorMode;
  monoThreshold: number;
}

export interface ImageReencodeResult {
  bytes: ArrayBuffer;
  width: number;
  height: number;
  mimeType: 'image/jpeg' | 'image/png';
}

export type PdfImageWorkerInMessage = {
  type: 'reencode';
  requestId: number;
  payload: ImageReencodeRequest;
};

export type PdfImageWorkerOutMessage =
  | {
      type: 'result';
      requestId: number;
      result: ImageReencodeResult;
    }
  | {
      type: 'error';
      requestId: number;
      message: string;
    };

export interface BatchCsvRow {
  fileName: string;
  originalBytes: number;
  outputBytes: number;
  savedBytes: number;
  savedPercent: number;
  pagesBefore: number;
  pagesAfter: number;
  imagesCompressed: number;
  textPreserved: boolean;
  targetMet: boolean | null;
  status: 'ok' | 'error';
  errorMessage?: string;
}
