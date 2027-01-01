export interface NormalizedRect {
  x: number; // 0..1 from left
  y: number; // 0..1 from top
  width: number; // 0..1
  height: number; // 0..1
}

export interface FontMatchResult {
  family: 'helvetica' | 'times' | 'courier';
  bold: boolean;
  italic: boolean;
  isArabicHint: boolean;
  exactMatch: boolean;
  matchedLabel: string;
}

export interface ExtractedTextRun {
  id: string;
  pageNumber: number;
  str: string;
  box: NormalizedRect;
  fontSizePt: number;
  fontName: string;
  fontFamily: string;
  colorHex: string;
  backgroundHex: string;
  isRtl: boolean;
  match: FontMatchResult;
}

export interface TextReplacementEdit {
  id: string;
  pageNumber: number;
  originalText: string;
  newText: string;
  box: NormalizedRect;
  fontSizePt: number;
  originalFontName: string;
  matchedFontName: string;
  fontMatched: boolean;
  colorHex: string;
  backgroundHex: string;
  isRtl: boolean;
}

export interface PdfLinkEdit {
  id: string;
  pageNumber: number;
  label: string;
  kind: 'url' | 'page';
  url: string;
  targetPage: number;
  box: NormalizedRect;
}

export interface PdfBookmarkEdit {
  id: string;
  title: string;
  targetPage: number;
}

export type ProFormFieldType = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'date';

export interface ProFormFieldSpec {
  id: string;
  pageNumber: number;
  fieldType: ProFormFieldType;
  name: string;
  defaultValue: string;
  checked: boolean;
  options: string[];
  box: NormalizedRect;
  detected: boolean;
}

export interface WhiteoutPatchEdit {
  id: string;
  pageNumber: number;
  box: NormalizedRect;
  colorHex: string;
}

export interface SavedStampPreset {
  id: string;
  label: string;
  text: string;
  colorHex: string;
  shape: 'rect' | 'pill' | 'seal';
  includeDate: boolean;
}

export interface ProEditorApplyOptions {
  textEdits: TextReplacementEdit[];
  links: PdfLinkEdit[];
  bookmarks: PdfBookmarkEdit[];
  formFields: ProFormFieldSpec[];
  whiteouts: WhiteoutPatchEdit[];
  flattenForm?: boolean;
  /** Pre-rendered PNG bytes keyed by TextReplacementEdit.id for Arabic/Unicode replacements */
  unicodePatchPngs?: Record<string, { pngBytes: Uint8Array; widthPx: number; heightPx: number }>;
}

export interface ProEditorApplyStats {
  textEditsApplied: number;
  unmatchedFontWarnings: number;
  linksAdded: number;
  bookmarksAdded: number;
  formFieldsAdded: number;
  whiteoutsApplied: number;
  flattened: boolean;
}

export interface EditorAutosavePayload {
  docKey: string;
  docName: string;
  savedAtIso: string;
  textEdits: TextReplacementEdit[];
  links: PdfLinkEdit[];
  bookmarks: PdfBookmarkEdit[];
  formFields: ProFormFieldSpec[];
  whiteouts: WhiteoutPatchEdit[];
}
