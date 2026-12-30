export type RedactionKind = 'face' | 'plate' | 'phone' | 'email' | 'manual';

export type RedactionStyle = 'blur' | 'pixelate' | 'black-bar' | 'emoji' | 'solid';

export type RedactionSource =
  | 'native-face-api'
  | 'heuristic-face'
  | 'heuristic-plate'
  | 'ocr'
  | 'manual';

export type AnonymizerExportFormat = 'png' | 'jpeg' | 'webp';

export interface RedactionBox {
  id: string;
  kind: RedactionKind;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number; // 0..1
  /** When true, region is intentionally kept visible (e.g. "protect the crowd"). */
  protected: boolean;
  label: string;
  source: RedactionSource;
}

export interface AnonymizerSettings {
  style: RedactionStyle;
  blurRadius: number; // 6..48
  pixelSize: number; // 6..42
  solidColor: string;
  emoji: string;
  padPercent: number; // 0..25
  stripExifGps: boolean;
  exportFormat: AnonymizerExportFormat;
  exportQuality: number; // 0.6..1
}

export interface OcrWordBox {
  text: string;
  confidence: number;
  bbox: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

export interface DetectionSummary {
  totalDetected: number;
  activeRedactions: number;
  protectedCount: number;
  byKind: Record<RedactionKind, number>;
  engineUsed: string;
  usedOcr: boolean;
}

/**
 * Privacy-safe audit report containing aggregate counts ONLY (zero image data, zero raw PII strings).
 */
export interface RedactionReportPayload {
  generatedAt: string;
  imageWidth: number;
  imageHeight: number;
  exportFormat: AnonymizerExportFormat;
  redactionStyle: RedactionStyle;
  exifMetadataStripped: boolean;
  exifFieldsRemovedCount: number;
  counts: {
    totalDetected: number;
    totalRedacted: number;
    totalProtected: number;
    byKind: Record<RedactionKind, number>;
  };
  weakBlurWarningShown: boolean;
}

export interface BatchAuditItem {
  fileName: string;
  width: number;
  height: number;
  detectedCount: number;
  redactedCount: number;
  exifFieldsRemoved: number;
}

export interface AnonymizerWorkerRequest {
  requestId: number;
  width: number;
  height: number;
  rgbaBuffer: ArrayBuffer;
  detectFaces: boolean;
  detectPlates: boolean;
}

export interface AnonymizerWorkerResponse {
  requestId: number;
  boxes: RedactionBox[];
  error?: string;
}
