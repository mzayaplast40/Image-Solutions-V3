import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  Check,
  Download,
  Eraser,
  FileArchive,
  FileText,
  FormInput,
  Layers,
  Link2,
  Maximize2,
  Moon,
  Plus,
  RotateCcw,
  Save,
  ScanSearch,
  Search,
  Sparkles,
  Stamp,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../../types/tools.ts';
import type { PdfPageOverlayItem } from '../../../lib/pdfEditorEngine.ts';
import { PDF_EDITOR_PRO_UI } from '../../../i18n/stageI9Strings.ts';
import {
  buildEditorDocKey,
  deleteEditorDraft,
  loadEditorDraft,
  saveEditorDraft,
} from '../../../lib/pdfEditorPro/autosaveDb.ts';
import { detectFormFieldsOnImageData } from '../../../lib/pdfEditorPro/formDetector.ts';
import {
  checkLocalArabicTtfFonts,
  hasRtlText,
  type LocalArabicFontAvailability,
} from '../../../lib/pdfEditorPro/fontMatcher.ts';
import {
  applyProEditsToPdf,
  findAndReplaceRuns,
} from '../../../lib/pdfEditorPro/textEditEngine.ts';
import {
  exportPdfPagesAsPngZip,
  extractDetailedTextRunsBrowser,
  renderUnicodeReplacementPatchPng,
} from '../../../lib/pdfEditorPro/textRunsBrowser.ts';
import type {
  EditorAutosavePayload,
  ExtractedTextRun,
  PdfBookmarkEdit,
  PdfLinkEdit,
  ProEditorApplyStats,
  ProFormFieldSpec,
  ProFormFieldType,
  SavedStampPreset,
  TextReplacementEdit,
  WhiteoutPatchEdit,
} from '../../../lib/pdfEditorPro/types.ts';

interface PdfEditorProPanelProps {
  sourceBytes: Uint8Array;
  sourceName: string;
  pageCount: number;
  currentPage: number;
  renderedImageDataUrl: string | null;
  items: PdfPageOverlayItem[];
  darkPreview: boolean;
  onToggleDarkPreview: () => void;
  onFitWidth: () => void;
  onInsertOverlay: (item: PdfPageOverlayItem) => void;
  onReorderLayer: (id: string, dir: 'up' | 'down') => void;
  onDeleteOverlay: (id: string) => void;
  onSelectOverlay: (id: string) => void;
  lang: Language;
}

const STAMPS_STORAGE_KEY = 'image-solutions-pdf-stamps-v1';

const DEFAULT_STAMPS: SavedStampPreset[] = [
  { id: 'st-approved', label: 'Approved', text: 'APPROVED', colorHex: '#059669', shape: 'rect', includeDate: true },
  { id: 'st-ar-approved', label: 'معتمد', text: 'معتمد', colorHex: '#059669', shape: 'rect', includeDate: true },
  { id: 'st-conf', label: 'Confidential', text: 'CONFIDENTIAL', colorHex: '#DC2626', shape: 'pill', includeDate: false },
  { id: 'st-date', label: 'Date Stamp', text: 'RECEIVED', colorHex: '#4F46E5', shape: 'seal', includeDate: true },
];

function triggerDownload(bytes: Uint8Array, mime: string, fileName: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function stripPdfExt(name: string): string {
  return name.replace(/\.pdf$/i, '') || 'document';
}

function renderStampToPngDataUrl(stamp: SavedStampPreset): string {
  const canvas = document.createElement('canvas');
  canvas.width = 460;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const text = stamp.text.trim() || 'APPROVED';
  const dateText = stamp.includeDate ? new Date().toISOString().slice(0, 10) : '';
  const rtl = hasRtlText(text);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = stamp.colorHex;
  ctx.fillStyle = stamp.colorHex;
  ctx.lineWidth = 8;

  if (stamp.shape === 'pill') {
    const r = 68;
    ctx.beginPath();
    ctx.roundRect(12, 12, canvas.width - 24, canvas.height - 24, r);
    ctx.stroke();
  } else {
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    ctx.lineWidth = 2.5;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.font = '700 44px "IBM Plex Sans Arabic", "Cairo", sans-serif';
  ctx.fillText(text, canvas.width / 2, dateText ? 66 : 82);

  if (dateText) {
    ctx.font = '600 24px monospace';
    ctx.direction = 'ltr';
    ctx.fillText(dateText, canvas.width / 2, 114);
  }

  const out = canvas.toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

function loadSavedStamps(): SavedStampPreset[] {
  if (typeof localStorage === 'undefined') return DEFAULT_STAMPS;
  try {
    const raw = localStorage.getItem(STAMPS_STORAGE_KEY);
    if (!raw) return DEFAULT_STAMPS;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as SavedStampPreset[];
    }
    return DEFAULT_STAMPS;
  } catch {
    return DEFAULT_STAMPS;
  }
}

export function PdfEditorProPanel({
  sourceBytes,
  sourceName,
  pageCount,
  currentPage,
  renderedImageDataUrl,
  items,
  darkPreview,
  onToggleDarkPreview,
  onFitWidth,
  onInsertOverlay,
  onReorderLayer,
  onDeleteOverlay,
  onSelectOverlay,
  lang,
}: PdfEditorProPanelProps) {
  const s = PDF_EDITOR_PRO_UI[lang];
  const isRtl = lang === 'ar' || lang === 'ur';
  const docKey = useMemo(() => buildEditorDocKey(sourceName, sourceBytes.byteLength), [sourceName, sourceBytes]);

  const [tab, setTab] = useState<'text' | 'forms' | 'links' | 'stamps'>('text');
  const [arabicFonts, setArabicFonts] = useState<LocalArabicFontAvailability>({ cairo: false, notoNaskh: false });

  // Text edit state
  const [runs, setRuns] = useState<ExtractedTextRun[]>([]);
  const [scanningRuns, setScanningRuns] = useState(false);
  const [editingRunId, setEditingRunId] = useState<string | null>(null);
  const [editingRunText, setEditingRunText] = useState('');
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findCaseSensitive, setFindCaseSensitive] = useState(false);

  // Queued Pro edits (persisted in IndexedDB)
  const [textEdits, setTextEdits] = useState<TextReplacementEdit[]>([]);
  const [links, setLinks] = useState<PdfLinkEdit[]>([]);
  const [bookmarks, setBookmarks] = useState<PdfBookmarkEdit[]>([]);
  const [formFields, setFormFields] = useState<ProFormFieldSpec[]>([]);
  const [whiteouts, setWhiteouts] = useState<WhiteoutPatchEdit[]>([]);

  // Form builder inputs
  const [newFieldType, setNewFieldType] = useState<ProFormFieldType>('text');
  const [newFieldName, setNewFieldName] = useState('custom_field');
  const [newFieldOptions, setNewFieldOptions] = useState('Option 1, Option 2');
  const [detectingForms, setDetectingForms] = useState(false);
  const [lastDetectedCount, setLastDetectedCount] = useState<number | null>(null);

  // Link / Bookmark / Whiteout inputs
  const [linkKind, setLinkKind] = useState<'url' | 'page'>('url');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [linkTargetPage, setLinkTargetPage] = useState(1);
  const [bmTitle, setBmTitle] = useState('');
  const [bmPage, setBmPage] = useState(1);
  const [whiteoutColor, setWhiteoutColor] = useState('#FFFFFF');

  // Stamps
  const [stamps, setStamps] = useState<SavedStampPreset[]>(loadSavedStamps);
  const [newStampText, setNewStampText] = useState('');
  const [newStampColor, setNewStampColor] = useState('#059669');
  const [newStampShape, setNewStampShape] = useState<'rect' | 'pill' | 'seal'>('rect');
  const [newStampDate, setNewStampDate] = useState(true);

  // Autosave & export state
  const [savedDraftFound, setSavedDraftFound] = useState<EditorAutosavePayload | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastStats, setLastStats] = useState<ProEditorApplyStats | null>(null);

  // Probe optional Arabic TTF files
  useEffect(() => {
    let active = true;
    void checkLocalArabicTtfFonts().then((res) => {
      if (active) setArabicFonts(res);
    });
    return () => {
      active = false;
    };
  }, []);

  // Load any saved IndexedDB draft for this document
  useEffect(() => {
    let active = true;
    setRuns([]);
    setEditingRunId(null);
    setTextEdits([]);
    setLinks([]);
    setBookmarks([]);
    setFormFields([]);
    setWhiteouts([]);
    setLastDetectedCount(null);
    setExportNotice(null);
    setExportError(null);
    setLastStats(null);

    void loadEditorDraft(docKey)
      .then((draft) => {
        if (!active) return;
        if (
          draft &&
          (draft.textEdits.length > 0 ||
            draft.links.length > 0 ||
            draft.bookmarks.length > 0 ||
            draft.formFields.length > 0 ||
            draft.whiteouts.length > 0)
        ) {
          setSavedDraftFound(draft);
        } else {
          setSavedDraftFound(null);
        }
      })
      .catch(() => {
        if (active) setSavedDraftFound(null);
      });
    return () => {
      active = false;
    };
  }, [docKey]);

  // Debounced autosave to IndexedDB whenever Pro edits change
  useEffect(() => {
    const hasData =
      textEdits.length > 0 ||
      links.length > 0 ||
      bookmarks.length > 0 ||
      formFields.length > 0 ||
      whiteouts.length > 0;
    if (!hasData) return;

    const timer = window.setTimeout(() => {
      const payload: EditorAutosavePayload = {
        docKey,
        docName: sourceName,
        savedAtIso: new Date().toISOString(),
        textEdits,
        links,
        bookmarks,
        formFields,
        whiteouts,
      };
      void saveEditorDraft(payload)
        .then(() => {
          setAutosaveStatus(`${s.autosaveSaved} · ${new Date().toLocaleTimeString()}`);
        })
        .catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [docKey, sourceName, textEdits, links, bookmarks, formFields, whiteouts, s.autosaveSaved]);

  const handleRestoreDraft = useCallback(() => {
    if (!savedDraftFound) return;
    setTextEdits(savedDraftFound.textEdits);
    setLinks(savedDraftFound.links);
    setBookmarks(savedDraftFound.bookmarks);
    setFormFields(savedDraftFound.formFields);
    setWhiteouts(savedDraftFound.whiteouts);
    setSavedDraftFound(null);
  }, [savedDraftFound]);

  const handleClearDraft = useCallback(() => {
    void deleteEditorDraft(docKey).catch(() => {});
    setSavedDraftFound(null);
    setTextEdits([]);
    setLinks([]);
    setBookmarks([]);
    setFormFields([]);
    setWhiteouts([]);
    setAutosaveStatus(null);
  }, [docKey]);

  const handleScanRuns = useCallback(async () => {
    setScanningRuns(true);
    setExportError(null);
    try {
      const extracted = await extractDetailedTextRunsBrowser(sourceBytes, currentPage);
      setRuns(extracted);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to extract text runs');
    } finally {
      setScanningRuns(false);
    }
  }, [sourceBytes, currentPage]);

  const commitInlineEdit = useCallback(
    (run: ExtractedTextRun, nextText: string) => {
      const cleaned = nextText.trim();
      setEditingRunId(null);
      setEditingRunText('');
      if (!cleaned || cleaned === run.str) return;
      const edit: TextReplacementEdit = {
        id: `te-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: run.pageNumber,
        originalText: run.str,
        newText: cleaned,
        box: { ...run.box },
        fontSizePt: run.fontSizePt,
        originalFontName: run.fontName,
        matchedFontName: run.match.matchedLabel,
        fontMatched: run.match.exactMatch,
        colorHex: run.colorHex,
        backgroundHex: run.backgroundHex,
        isRtl: hasRtlText(cleaned) || run.isRtl,
      };
      setTextEdits((prev) => [...prev, edit]);
    },
    []
  );

  const handleFindReplaceAll = useCallback(async () => {
    if (!findQuery.trim()) return;
    setScanningRuns(true);
    try {
      let targetRuns = runs;
      if (targetRuns.length === 0) {
        targetRuns = await extractDetailedTextRunsBrowser(sourceBytes, currentPage);
        setRuns(targetRuns);
      }
      const additions = findAndReplaceRuns(targetRuns, findQuery, replaceText, findCaseSensitive);
      if (additions.length > 0) {
        setTextEdits((prev) => [...prev, ...additions]);
      }
    } finally {
      setScanningRuns(false);
    }
  }, [findQuery, replaceText, findCaseSensitive, runs, sourceBytes, currentPage]);

  const handleAddFormField = useCallback(() => {
    const opts = newFieldOptions
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean);
    const spec: ProFormFieldSpec = {
      id: `pf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pageNumber: currentPage,
      fieldType: newFieldType,
      name: newFieldName.trim() || `field_${formFields.length + 1}`,
      defaultValue: newFieldType === 'date' ? new Date().toISOString().slice(0, 10) : '',
      checked: false,
      options: opts.length > 0 ? opts : ['Option 1', 'Option 2'],
      box: {
        x: 0.14,
        y: Math.min(0.84, 0.16 + (formFields.length % 7) * 0.08),
        width: newFieldType === 'checkbox' ? 0.032 : newFieldType === 'radio' ? 0.06 : 0.28,
        height: newFieldType === 'checkbox' ? 0.025 : newFieldType === 'radio' ? 0.07 : 0.04,
      },
      detected: false,
    };
    setFormFields((prev) => [...prev, spec]);
  }, [currentPage, newFieldType, newFieldName, newFieldOptions, formFields.length]);

  const handleAutoDetectForms = useCallback(async () => {
    if (!renderedImageDataUrl) return;
    setDetectingForms(true);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to read rendered page image'));
        el.src = renderedImageDataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, img.naturalWidth);
      canvas.height = Math.max(1, img.naturalHeight);
      try {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const detected = detectFormFieldsOnImageData(data.data, canvas.width, canvas.height, currentPage);
        setLastDetectedCount(detected.length);
        if (detected.length > 0) {
          setFormFields((prev) => [...prev, ...detected]);
        }
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Detection failed');
    } finally {
      setDetectingForms(false);
    }
  }, [renderedImageDataUrl, currentPage]);

  const handleAddLink = useCallback(() => {
    if (linkKind === 'url' && !/^https?:\/\//i.test(linkUrl.trim())) return;
    setLinks((prev) => [
      ...prev,
      {
        id: `lk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: currentPage,
        label: linkKind === 'url' ? linkUrl.trim() : `Page ${linkTargetPage}`,
        kind: linkKind,
        url: linkUrl.trim(),
        targetPage: Math.max(1, Math.min(pageCount, linkTargetPage)),
        box: { x: 0.1, y: 0.1 + (prev.length % 6) * 0.06, width: 0.28, height: 0.04 },
      },
    ]);
  }, [linkKind, linkUrl, linkTargetPage, currentPage, pageCount]);

  const handleAddBookmark = useCallback(() => {
    if (!bmTitle.trim()) return;
    setBookmarks((prev) => [
      ...prev,
      {
        id: `bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: bmTitle.trim(),
        targetPage: Math.max(1, Math.min(pageCount, bmPage)),
      },
    ]);
    setBmTitle('');
  }, [bmTitle, bmPage, pageCount]);

  const handleAddWhiteout = useCallback(() => {
    setWhiteouts((prev) => [
      ...prev,
      {
        id: `wo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pageNumber: currentPage,
        box: { x: 0.15, y: 0.2 + (prev.length % 5) * 0.07, width: 0.3, height: 0.05 },
        colorHex: whiteoutColor,
      },
    ]);
  }, [currentPage, whiteoutColor]);

  const handleCreateStamp = useCallback(() => {
    if (!newStampText.trim()) return;
    const preset: SavedStampPreset = {
      id: `st-${Date.now()}`,
      label: newStampText.trim(),
      text: newStampText.trim(),
      colorHex: newStampColor,
      shape: newStampShape,
      includeDate: newStampDate,
    };
    const next = [preset, ...stamps].slice(0, 16);
    setStamps(next);
    setNewStampText('');
    try {
      localStorage.setItem(STAMPS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }, [newStampText, newStampColor, newStampShape, newStampDate, stamps]);

  const handleInsertStamp = useCallback(
    (stamp: SavedStampPreset) => {
      const dataUrl = renderStampToPngDataUrl(stamp);
      if (!dataUrl) return;
      onInsertOverlay({
        id: `stamp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        kind: 'image',
        pageNumber: currentPage,
        x: 0.56,
        y: 0.14,
        width: 0.28,
        height: 0.1,
        imageDataUrl: dataUrl,
        label: stamp.label,
        opacity: 0.94,
      });
    },
    [currentPage, onInsertOverlay]
  );

  const runProExport = useCallback(
    async (flattenForm: boolean) => {
      if (exportBusy) return;
      setExportBusy(true);
      setExportError(null);
      setExportNotice(null);
      try {
        const unicodePatchPngs: Record<string, { pngBytes: Uint8Array; widthPx: number; heightPx: number }> = {};
        for (const edit of textEdits) {
          const hasUnicode = /[^\x00-\xff]/.test(edit.newText);
          if (hasUnicode) {
            unicodePatchPngs[edit.id] = await renderUnicodeReplacementPatchPng(
              edit.newText,
              edit.fontSizePt,
              edit.colorHex,
              edit.isRtl
            );
          }
        }

        const { bytes, stats } = await applyProEditsToPdf(sourceBytes, {
          textEdits,
          links,
          bookmarks,
          formFields,
          whiteouts,
          flattenForm,
          unicodePatchPngs,
        });
        setLastStats(stats);
        setExportNotice(s.savedNotice);
        const suffix = flattenForm ? 'flattened' : 'pro-edited';
        triggerDownload(bytes, 'application/pdf', `${stripPdfExt(sourceName)}-${suffix}.pdf`);
      } catch (err) {
        setExportError(err instanceof Error ? err.message : 'Export failed');
      } finally {
        setExportBusy(false);
      }
    },
    [exportBusy, textEdits, links, bookmarks, formFields, whiteouts, sourceBytes, sourceName, s.savedNotice]
  );

  const handleExportPngZip = useCallback(async () => {
    if (exportBusy) return;
    setExportBusy(true);
    setExportError(null);
    try {
      const zip = await exportPdfPagesAsPngZip(sourceBytes, stripPdfExt(sourceName), 2);
      triggerDownload(zip, 'application/zip', `${stripPdfExt(sourceName)}-pages-png.zip`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'PNG export failed');
    } finally {
      setExportBusy(false);
    }
  }, [exportBusy, sourceBytes, sourceName]);

  const pageLayers = useMemo(
    () => items.filter((it) => it.pageNumber === currentPage),
    [items, currentPage]
  );

  const hasUnmatchedFonts = useMemo(
    () => textEdits.some((e) => !e.fontMatched) || runs.some((r) => !r.match.exactMatch),
    [textEdits, runs]
  );

  return (
    <section
      dir={isRtl ? 'rtl' : 'ltr'}
      className="mt-6 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
    >
      {/* Header + Quick View Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2.5">
          <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{s.studioTitle}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onFitWidth}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>{s.fitWidthBtn}</span>
          </button>
          <button
            type="button"
            onClick={onToggleDarkPreview}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
              darkPreview
                ? 'border-[var(--accent-text)] bg-[var(--purple-panel)]/25 text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
            }`}
          >
            {darkPreview ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{s.darkPreviewToggle}</span>
          </button>
          <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)]">
            {s.studioBadge}
          </span>
        </div>
      </div>

      {/* Restore Autosaved Draft Banner */}
      {savedDraftFound && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-200">
          <span className="flex items-center gap-2">
            <Save className="h-4 w-4 shrink-0" />
            <span>
              {savedDraftFound.docName} ({new Date(savedDraftFound.savedAtIso).toLocaleTimeString()})
            </span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1 font-semibold text-white hover:bg-sky-500"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{s.restoreDraftBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleClearDraft}
              className="rounded-lg border border-sky-400/40 px-2.5 py-1 font-semibold hover:bg-sky-500/20"
            >
              {s.clearDraftBtn}
            </button>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'text' as const, label: s.tabTextEdit, icon: FileText, count: textEdits.length },
          { id: 'forms' as const, label: s.tabForms, icon: FormInput, count: formFields.length },
          { id: 'links' as const, label: s.tabLinks, icon: Link2, count: links.length + bookmarks.length + whiteouts.length },
          { id: 'stamps' as const, label: s.tabStamps, icon: Layers, count: pageLayers.length },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'bg-[var(--btn-primary)] text-white shadow-sm'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              {t.count > 0 && (
                <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">{t.count}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Inline Text Editing + Find & Replace */}
      {tab === 'text' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={scanningRuns}
              onClick={() => void handleScanRuns()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              <span>{s.loadRunsBtn}</span>
            </button>

            <input
              type="text"
              dir="auto"
              value={findQuery}
              onChange={(e) => setFindQuery(e.target.value)}
              placeholder={s.findPlaceholder}
              className="flex-1 min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            />
            <input
              type="text"
              dir="auto"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              placeholder={s.replacePlaceholder}
              className="flex-1 min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            />
            <label className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={findCaseSensitive}
                onChange={(e) => setFindCaseSensitive(e.target.checked)}
              />
              <span>{s.caseSensitive}</span>
            </label>
            <button
              type="button"
              disabled={!findQuery.trim() || scanningRuns}
              onClick={() => void handleFindReplaceAll()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] hover:border-[var(--accent-text)] disabled:opacity-40"
            >
              <Search className="h-3.5 w-3.5" />
              <span>{s.findReplaceAllBtn}</span>
            </button>
          </div>

          {hasUnmatchedFonts && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{s.fontMismatchWarn}</span>
            </div>
          )}

          {!arabicFonts.cairo && !arabicFonts.notoNaskh && (
            <p className="text-[11px] text-[var(--text-muted)]">{s.arabicFontNote}</p>
          )}

          {runs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
              {s.noRunsHint}
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {runs.slice(0, 80).map((run) => {
                const isEditing = editingRunId === run.id;
                return (
                  <div
                    key={run.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-2">
                        <input
                          type="text"
                          dir="auto"
                          autoFocus
                          value={editingRunText}
                          onChange={(e) => setEditingRunText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInlineEdit(run, editingRunText);
                            if (e.key === 'Escape') setEditingRunId(null);
                          }}
                          className="flex-1 rounded border border-[var(--accent-text)] bg-[var(--bg-page)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitInlineEdit(run, editingRunText)}
                          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          <Check className="h-3 w-3" />
                          <span>{s.applyEditBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRunId(null)}
                          className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[11px]"
                        >
                          {s.cancelBtn}
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          dir="auto"
                          onClick={() => {
                            setEditingRunId(run.id);
                            setEditingRunText(run.str);
                          }}
                          className="flex-1 text-start text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                        >
                          {run.str}
                        </button>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
                          <span
                            className="inline-block h-3 w-3 rounded border border-black/20"
                            style={{ backgroundColor: run.colorHex }}
                            title={run.colorHex}
                          />
                          <span
                            className="inline-block h-3 w-3 rounded border border-black/20"
                            style={{ backgroundColor: run.backgroundHex }}
                            title={`BG ${run.backgroundHex}`}
                          />
                          <span>{run.fontSizePt}pt</span>
                          <span className={run.match.exactMatch ? 'text-emerald-400' : 'text-amber-400'}>
                            {run.match.matchedLabel}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {textEdits.length > 0 && (
            <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
              <div className="text-xs font-bold text-[var(--text-primary)]">
                {s.queuedEditsLabel} ({textEdits.length})
              </div>
              {textEdits.map((ed) => (
                <div
                  key={ed.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                >
                  <span dir="auto" className="truncate text-[var(--text-secondary)]">
                    <span className="line-through opacity-60">{ed.originalText}</span> →{' '}
                    <strong className="text-[var(--text-primary)]">{ed.newText}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setTextEdits((prev) => prev.filter((x) => x.id !== ed.id))}
                    className="text-[var(--text-muted)] hover:text-red-400"
                    aria-label="Remove edit"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Fillable Forms & Scanned Form Auto-Detection */}
      {tab === 'forms' && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-primary)]">{s.fieldTypeLabel}</span>
              <select
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value as ProFormFieldType)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="text">Text</option>
                <option value="checkbox">Checkbox</option>
                <option value="radio">Radio Group</option>
                <option value="dropdown">Dropdown</option>
                <option value="date">Date (YYYY-MM-DD)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-[var(--text-primary)]">{s.fieldNameLabel}</span>
              <input
                type="text"
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-[var(--text-primary)]">Radio / Dropdown Options</span>
              <input
                type="text"
                value={newFieldOptions}
                onChange={(e) => setNewFieldOptions(e.target.value)}
                placeholder={s.fieldOptionsPlaceholder}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddFormField}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--btn-primary-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{s.addFieldBtn}</span>
            </button>
            <button
              type="button"
              disabled={detectingForms || !renderedImageDataUrl}
              onClick={() => void handleAutoDetectForms()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-text)] hover:border-[var(--accent-text)] disabled:opacity-50"
            >
              <ScanSearch className="h-3.5 w-3.5" />
              <span>{s.autoDetectFormsBtn}</span>
            </button>
            {lastDetectedCount !== null && (
              <span className="text-xs font-mono text-emerald-400">
                {lastDetectedCount} {s.detectedCountLabel}
              </span>
            )}
          </div>

          {formFields.length > 0 && (
            <div className="max-h-48 overflow-y-auto space-y-1.5">
              {formFields.map((f) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                >
                  <span className="font-mono text-[var(--text-primary)]">
                    P{f.pageNumber} · {f.name}{' '}
                    <span className="rounded bg-[var(--bg-page)] px-1.5 py-0.5 text-[10px] text-[var(--accent-text)]">
                      {f.fieldType}
                    </span>
                    {f.detected && (
                      <span className="ms-1.5 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                        auto
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormFields((prev) => prev.filter((x) => x.id !== f.id))}
                    className="text-[var(--text-muted)] hover:text-red-400"
                    aria-label="Delete field"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Links, Bookmarks & Whiteout */}
      {tab === 'links' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs">
          {/* Links */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Link2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.addLinkBtn}</span>
            </h4>
            <select
              value={linkKind}
              onChange={(e) => setLinkKind(e.target.value as 'url' | 'page')}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-primary)]"
            >
              <option value="url">URL</option>
              <option value="page">{s.linkPageLabel}</option>
            </select>
            {linkKind === 'url' ? (
              <input
                type="url"
                dir="ltr"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder={s.linkUrlPlaceholder}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[var(--text-primary)]"
              />
            ) : (
              <input
                type="number"
                min={1}
                max={Math.max(1, pageCount)}
                value={linkTargetPage}
                onChange={(e) => setLinkTargetPage(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[var(--text-primary)]"
              />
            )}
            <button
              type="button"
              onClick={handleAddLink}
              className="w-full rounded-lg bg-[var(--btn-primary)] px-3 py-1.5 font-semibold text-white"
            >
              {s.addLinkBtn}
            </button>
            {links.map((lk) => (
              <div key={lk.id} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-2 py-1">
                <span className="truncate font-mono text-[11px]">P{lk.pageNumber} → {lk.label}</span>
                <button type="button" onClick={() => setLinks((p) => p.filter((x) => x.id !== lk.id))}>
                  <X className="h-3 w-3 text-red-400" />
                </button>
              </div>
            ))}
          </div>

          {/* Bookmarks */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Bookmark className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.addBookmarkBtn}</span>
            </h4>
            <input
              type="text"
              dir="auto"
              value={bmTitle}
              onChange={(e) => setBmTitle(e.target.value)}
              placeholder={s.bookmarkTitlePlaceholder}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)]"
            />
            <input
              type="number"
              min={1}
              max={Math.max(1, pageCount)}
              value={bmPage}
              onChange={(e) => setBmPage(Number(e.target.value) || 1)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={handleAddBookmark}
              className="w-full rounded-lg bg-[var(--btn-primary)] px-3 py-1.5 font-semibold text-white"
            >
              {s.addBookmarkBtn}
            </button>
            {bookmarks.map((bm) => (
              <div key={bm.id} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-2 py-1">
                <span className="truncate text-[11px]">{bm.title} · P{bm.targetPage}</span>
                <button type="button" onClick={() => setBookmarks((p) => p.filter((x) => x.id !== bm.id))}>
                  <X className="h-3 w-3 text-red-400" />
                </button>
              </div>
            ))}
          </div>

          {/* Whiteout Patches */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Eraser className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.whiteoutLabel}</span>
            </h4>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={whiteoutColor}
                onChange={(e) => setWhiteoutColor(e.target.value)}
                className="h-8 w-12 cursor-pointer rounded border border-[var(--border-subtle)]"
              />
              <span className="font-mono text-[var(--text-secondary)]">{whiteoutColor}</span>
            </div>
            <button
              type="button"
              onClick={handleAddWhiteout}
              className="w-full rounded-lg bg-[var(--btn-primary)] px-3 py-1.5 font-semibold text-white"
            >
              {s.addWhiteoutBtn}
            </button>
            {whiteouts.map((wo) => (
              <div key={wo.id} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-2 py-1">
                <span className="flex items-center gap-1.5 font-mono text-[11px]">
                  <span className="h-3 w-3 rounded border" style={{ backgroundColor: wo.colorHex }} />
                  P{wo.pageNumber}
                </span>
                <button type="button" onClick={() => setWhiteouts((p) => p.filter((x) => x.id !== wo.id))}>
                  <X className="h-3 w-3 text-red-400" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Saved Reusable Stamps & Layers (Z-Order) */}
      {tab === 'stamps' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs">
          {/* Reusable Stamps */}
          <div className="space-y-3">
            <h4 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Stamp className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.stampsTitle}</span>
            </h4>
            <div className="flex flex-wrap gap-2">
              {stamps.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleInsertStamp(st)}
                  style={{ borderColor: st.colorHex, color: st.colorHex }}
                  className="inline-flex items-center gap-1 rounded-lg border bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold hover:opacity-85"
                >
                  <span>{st.label}</span>
                  <span className="text-[10px] opacity-75">+</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
              <input
                type="text"
                dir="auto"
                value={newStampText}
                onChange={(e) => setNewStampText(e.target.value)}
                placeholder={s.stampTextPlaceholder}
                className="flex-1 min-w-[140px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)]"
              />
              <input
                type="color"
                value={newStampColor}
                onChange={(e) => setNewStampColor(e.target.value)}
                className="h-8 w-10 rounded border border-[var(--border-subtle)]"
              />
              <select
                value={newStampShape}
                onChange={(e) => setNewStampShape(e.target.value as 'rect' | 'pill' | 'seal')}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-[var(--text-primary)]"
              >
                <option value="rect">Rect</option>
                <option value="pill">Pill</option>
                <option value="seal">Seal</option>
              </select>
              <label className="flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={newStampDate}
                  onChange={(e) => setNewStampDate(e.target.checked)}
                />
                <span>Date</span>
              </label>
              <button
                type="button"
                onClick={handleCreateStamp}
                className="rounded-lg bg-[var(--btn-primary)] px-3 py-1.5 font-semibold text-white"
              >
                {s.stampCreateBtn}
              </button>
            </div>
          </div>

          {/* Layers Z-Order List */}
          <div className="space-y-2.5">
            <h4 className="flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
              <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.layersTitle} (P{currentPage})</span>
            </h4>
            {pageLayers.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-[var(--text-muted)]">
                0
              </p>
            ) : (
              <div className="max-h-52 space-y-1.5 overflow-y-auto">
                {[...pageLayers].reverse().map((layer, revIdx) => (
                  <div
                    key={layer.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectOverlay(layer.id)}
                      className="flex-1 truncate text-start text-[var(--text-primary)] hover:text-[var(--accent-text)]"
                    >
                      <span className="me-1.5 rounded bg-[var(--bg-page)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-text)]">
                        {layer.kind}
                      </span>
                      <span>
                        {layer.kind === 'text'
                          ? layer.text
                          : layer.kind === 'image' || layer.kind === 'signature'
                            ? layer.label
                            : layer.kind === 'note'
                              ? layer.text
                              : `#${pageLayers.length - revIdx}`}
                      </span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onReorderLayer(layer.id, 'up')}
                        className="rounded p-1 hover:bg-[var(--bg-page)]"
                        title={s.moveUp}
                        aria-label={s.moveUp}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onReorderLayer(layer.id, 'down')}
                        className="rounded p-1 hover:bg-[var(--bg-page)]"
                        title={s.moveDown}
                        aria-label={s.moveDown}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteOverlay(layer.id)}
                        className="rounded p-1 text-red-400 hover:bg-[var(--bg-page)]"
                        aria-label="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Exports & Autosave Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void runProExport(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{s.exportProPdfBtn}</span>
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void runProExport(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{s.exportFlattenBtn}</span>
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleExportPngZip()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-50"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>{s.exportPngZipBtn}</span>
          </button>
        </div>

        {autosaveStatus && (
          <span className="text-[11px] font-mono text-[var(--text-muted)]">{autosaveStatus}</span>
        )}
      </div>

      {exportError && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {exportError}
        </div>
      )}

      {exportNotice && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{exportNotice}</span>
          {lastStats && (
            <span className="font-mono text-[11px] opacity-90">
              (Text {lastStats.textEditsApplied} · Links {lastStats.linksAdded} · BM {lastStats.bookmarksAdded} · Forms {lastStats.formFieldsAdded} · Whiteout {lastStats.whiteoutsApplied}
              {lastStats.flattened ? ' · Flattened' : ''})
            </span>
          )}
        </div>
      )}
    </section>
  );
}
