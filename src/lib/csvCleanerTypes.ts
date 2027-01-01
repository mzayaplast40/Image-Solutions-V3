export type DedupeMatchMode = 'exact' | 'case_whitespace' | 'fuzzy';

export type FuzzyAlgorithm = 'jaro_winkler' | 'levenshtein';

export type DedupeKeepStrategy = 'first' | 'last' | 'most_complete' | 'merge_fields';

export interface ArabicNormalizationOptions {
  removeTashkeel: boolean;
  removeTatweel: boolean;
  unifyAlefHamza: boolean;
  unifyYaAlifMaqsura: boolean;
  unifyTaMarbutaHa: boolean;
  normalizeArabicDigits: boolean;
}

export interface PhoneCountryConfig {
  countryCode: string;
  dialCode: string;
  nameAr: string;
  nameEn: string;
  nationalLength: number[];
  trunkPrefix?: string;
}

export interface DuplicateCluster {
  clusterId: string;
  representativeIndex: number;
  rowIndices: number[];
  similarityScore: number;
  matchKeySample: string;
  selectedResolution: DedupeKeepStrategy;
}

export type ColumnType =
  | 'text'
  | 'integer'
  | 'decimal'
  | 'date'
  | 'email'
  | 'phone'
  | 'url'
  | 'national_id_eg'
  | 'national_id_sa'
  | 'iban'
  | 'boolean'
  | 'empty';

export interface ColumnTopValue {
  value: string;
  count: number;
  percent: number;
}

export interface ColumnOutlier {
  rowIndex: number;
  value: string;
  reason: string;
}

export interface ColumnProfile {
  columnIndex: number;
  headerName: string;
  inferredType: ColumnType;
  totalCount: number;
  nonEmptyCount: number;
  nullCount: number;
  nullPercentage: number;
  uniqueCount: number;
  uniquePercentage: number;
  topValues: ColumnTopValue[];
  outliers: ColumnOutlier[];
  invalidFormatCount: number;
}

export type RecipeActionType =
  | 'trim_whitespace'
  | 'change_case'
  | 'standardize_dates'
  | 'split_name'
  | 'split_column'
  | 'merge_columns'
  | 'fill_blanks'
  | 'regex_replace'
  | 'drop_column'
  | 'normalize_arabic'
  | 'normalize_phone';

export type TextCaseTarget = 'upper' | 'lower' | 'title' | 'sentence';

export interface CleaningRecipeStep {
  id: string;
  action: RecipeActionType;
  targetColumnIndices: number[];
  enabled: boolean;
  descriptionAr: string;
  descriptionEn: string;
  params: {
    textCase?: TextCaseTarget;
    dateFormat?: 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY';
    delimiter?: string;
    fillValue?: string;
    fillStrategy?: 'static' | 'forward' | 'mode';
    regexFind?: string;
    regexReplace?: string;
    regexFlags?: string;
    mergeSeparator?: string;
    newColumnNames?: string[];
    phoneCountryCode?: string;
    arabicOptions?: Partial<ArabicNormalizationOptions>;
  };
}

export interface CleaningRecipe {
  version: 1;
  title: string;
  createdAt: number;
  steps: CleaningRecipeStep[];
}

export type EncodingOption =
  | 'auto'
  | 'utf-8'
  | 'utf-8-bom'
  | 'windows-1256'
  | 'iso-8859-6'
  | 'windows-1252';

export interface CleanerProgressReport {
  phase: 'parsing' | 'deduping' | 'profiling' | 'exporting';
  percentage: number;
  processedRows: number;
  totalRows: number;
  message?: string;
}

export interface EnhancedCleanOptions {
  hasHeader: boolean;
  /** Array of column indices (0-based) to compare, or empty / 'all' for all columns */
  keyColumns: number[] | 'all';
  matchMode: DedupeMatchMode;
  fuzzyAlgorithm: FuzzyAlgorithm;
  similarityThreshold: number; // 0.7 to 1.0
  keepStrategy: DedupeKeepStrategy;
  removeEmptyRows: boolean;
  trimAndCollapseWhitespace: boolean;
  arabicNormalization: ArabicNormalizationOptions;
  normalizePhoneNumbers: boolean;
  defaultPhoneCountry: string; // e.g. 'SA', 'EG', 'AE'
  recipeSteps: CleaningRecipeStep[];
}

export interface CleaningReportMetrics {
  totalInputRows: number;
  headerCount: number;
  cleanRowsCount: number;
  duplicatesRemoved: number;
  emptyRowsRemoved: number;
  cellsTrimmed: number;
  fuzzyClustersCount: number;
  fixesAppliedCount: number;
  durationMs: number;
  columnProfiles: ColumnProfile[];
}

export interface EnhancedCleanResult {
  headers: string[];
  cleanedRows: string[][];
  removedDuplicates: string[][];
  clusters: DuplicateCluster[];
  report: CleaningReportMetrics;
}

export type CleanerWorkerRequest =
  | {
      type: 'parse_stream';
      requestId: number;
      fileBytes: Uint8Array;
      fileName: string;
      encoding: EncodingOption;
      delimiter?: string;
    }
  | {
      type: 'execute_dedupe_and_profile';
      requestId: number;
      headers: string[];
      rows: string[][];
      options: EnhancedCleanOptions;
    }
  | {
      type: 'cancel';
      requestId: number;
    };

export type CleanerWorkerResponse =
  | {
      type: 'progress';
      requestId: number;
      report: CleanerProgressReport;
    }
  | {
      type: 'parse_stream_success';
      requestId: number;
      headers: string[];
      rows: string[][];
      detectedEncoding: string;
      detectedDelimiter: string;
      sheetName: string;
    }
  | {
      type: 'execute_success';
      requestId: number;
      result: EnhancedCleanResult;
    }
  | {
      type: 'cancelled';
      requestId: number;
    }
  | {
      type: 'error';
      requestId: number;
      errorMessage: string;
    };
