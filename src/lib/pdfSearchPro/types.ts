export type OcrLangCode = 'ara' | 'eng' | 'urd' | 'ara+eng' | 'ara+urd' | 'auto';

export const MAX_SEARCH_BATCH_PDFS = 20;

export type OcrDpi = 200 | 250 | 300;

export interface PreprocessOptions {
  deskew: boolean;
  denoise: boolean;
  binarize: boolean;
  threshold: number; // 0 = auto Otsu, 60..220 = manual
  dpi: OcrDpi;
}

export const DEFAULT_PREPROCESS_OPTIONS: PreprocessOptions = {
  deskew: true,
  denoise: true,
  binarize: true,
  threshold: 0,
  dpi: 250,
};

export interface OcrWordBox {
  id: string;
  pageNumber: number;
  text: string;
  confidence: number; // 0 .. 100
  /** Normalized 0..1 top-left coordinates */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrPageResult {
  pageNumber: number;
  pageWidthPt: number;
  pageHeightPt: number;
  dpi: OcrDpi;
  avgConfidence: number; // 0 .. 100
  qualityGrade: 'high' | 'medium' | 'low';
  words: OcrWordBox[];
  fullText: string;
  hasExistingTextLayer: boolean;
  usedOcr: boolean;
  skewAngleDeg: number;
}

export interface SmartSearchOptions {
  query: string;
  normalizeArabic: boolean;
  normalizeDigits: boolean;
  wholeWord: boolean;
  useRegex: boolean;
  multiTerm: 'or' | 'and';
  caseSensitive: boolean;
}

export const DEFAULT_SMART_SEARCH_OPTIONS: SmartSearchOptions = {
  query: '',
  normalizeArabic: true,
  normalizeDigits: true,
  wholeWord: false,
  useRegex: false,
  multiTerm: 'and',
  caseSensitive: false,
};

export interface SmartSearchHitBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SmartSearchHit {
  docName: string;
  pageNumber: number;
  term: string;
  snippet: string;
  boxes: SmartSearchHitBox[];
  matchIndex: number;
}

export interface BatchSearchPdfEntry {
  id: string;
  fileName: string;
  sizeBytes: number;
  pageCount: number;
  pages: OcrPageResult[];
  status: 'pending' | 'processing' | 'done' | 'error';
  error?: string;
}

export interface OcrProgressEvent {
  pageNumber: number;
  totalPages: number;
  stage: 'render' | 'preprocess' | 'ocr' | 'done' | 'cancelled';
  percent: number;
  langUsed: string;
}

export interface SearchablePdfExportStats {
  pagesProcessed: number;
  pagesWithEmbeddedLayer: number;
  totalWordsEmbedded: number;
  arabicWordsEmbedded: number;
  latinWordsEmbedded: number;
}

export type OcrLangAvailability = {
  ara: boolean;
  eng: boolean;
  urd: boolean;
};
