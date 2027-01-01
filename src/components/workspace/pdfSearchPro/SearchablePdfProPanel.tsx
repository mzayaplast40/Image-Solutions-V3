import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Languages,
  Plus,
  RefreshCw,
  ScanText,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../../types/tools.ts';
import { PDF_SEARCH_PRO_UI } from '../../../i18n/stageI9Strings.ts';
import { inspectPdfTextAndTokensBrowser } from '../../../lib/pdfExtractBrowser.ts';
import type { PdfExtractedPageText } from '../../../lib/pdfExtractEngine.ts';
import { buildZipArchive, type ZipEntryInput } from '../../../lib/zipArchive.ts';
import {
  buildHocrDocument,
  buildOcrJsonDocument,
  buildOrderedTextFromWords,
  buildSearchHitsCsv,
  computeQualityGrade,
  smartSearchAcrossDocs,
  validateSearchRegex,
} from '../../../lib/pdfSearchPro/arabicSearch.ts';
import {
  checkLocalOcrLanguages,
  reOcrSinglePageAtDpi,
  runSearchablePdfOcrPipeline,
} from '../../../lib/pdfSearchPro/ocrPipeline.ts';
import { embedInvisibleOcrTextLayer } from '../../../lib/pdfSearchPro/searchablePdfBuilder.ts';
import {
  DEFAULT_PREPROCESS_OPTIONS,
  DEFAULT_SMART_SEARCH_OPTIONS,
  MAX_SEARCH_BATCH_PDFS,
  type BatchSearchPdfEntry,
  type OcrDpi,
  type OcrLangAvailability,
  type OcrLangCode,
  type OcrPageResult,
  type OcrProgressEvent,
  type OcrWordBox,
  type PreprocessOptions,
  type SearchablePdfExportStats,
  type SmartSearchHit,
  type SmartSearchOptions,
} from '../../../lib/pdfSearchPro/types.ts';

interface SearchablePdfProPanelProps {
  sourceBytes: Uint8Array;
  sourceName: string;
  pageCount: number;
  existingPages: PdfExtractedPageText[];
  thumbnails: string[];
  lang: Language;
}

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

function pagesFromExisting(existingPages: PdfExtractedPageText[], pageCount: number): OcrPageResult[] {
  const total = Math.max(pageCount, existingPages.length);
  const out: OcrPageResult[] = [];
  for (let i = 1; i <= total; i += 1) {
    const src = existingPages.find((p) => p.pageNumber === i);
    const text = src?.text ?? '';
    const hasText = text.trim().length >= 8;
    const words: OcrWordBox[] = (src?.tokens ?? [])
      .map((tok, idx) => ({
        id: `nat-p${i}-w${idx + 1}`,
        pageNumber: i,
        text: tok.str.trim(),
        confidence: 100,
        x: tok.x,
        y: tok.y,
        width: tok.width,
        height: tok.height,
      }))
      .filter((w) => w.text.length > 0);
    out.push({
      pageNumber: i,
      pageWidthPt: 595,
      pageHeightPt: 842,
      dpi: 250,
      avgConfidence: hasText ? 100 : 0,
      qualityGrade: hasText ? 'high' : 'low',
      words,
      fullText: text,
      hasExistingTextLayer: hasText,
      usedOcr: false,
      skewAngleDeg: 0,
    });
  }
  return out;
}

function confidenceChipClass(conf: number, isEdited: boolean): string {
  if (isEdited) {
    return 'border-sky-500/60 bg-sky-500/15 text-[var(--text-primary)] ring-1 ring-sky-400/40';
  }
  if (conf >= 80) {
    return 'border-emerald-500/40 bg-emerald-500/10 text-[var(--text-primary)] hover:border-emerald-400';
  }
  if (conf >= 55) {
    return 'border-amber-500/50 bg-amber-500/10 text-[var(--text-primary)] hover:border-amber-400';
  }
  return 'border-red-500/50 bg-red-500/15 text-[var(--text-primary)] hover:border-red-400';
}

export function SearchablePdfProPanel({
  sourceBytes,
  sourceName,
  pageCount,
  existingPages,
  thumbnails,
  lang,
}: SearchablePdfProPanelProps) {
  const s = PDF_SEARCH_PRO_UI[lang];
  const isRtl = lang === 'ar' || lang === 'ur';

  const [ocrLang, setOcrLang] = useState<OcrLangCode>('ara+eng');
  const [availability, setAvailability] = useState<OcrLangAvailability>({ ara: true, eng: true, urd: false });
  const [preprocess, setPreprocess] = useState<PreprocessOptions>(DEFAULT_PREPROCESS_OPTIONS);
  const [ocrPages, setOcrPages] = useState<OcrPageResult[]>(() => pagesFromExisting(existingPages, pageCount));
  const [editedWordIds, setEditedWordIds] = useState<Set<string>>(() => new Set());
  const [activeReviewPage, setActiveReviewPage] = useState<number>(1);
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<string>('');

  const [running, setRunning] = useState<boolean>(false);
  const [progress, setProgress] = useState<OcrProgressEvent | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [lastStats, setLastStats] = useState<SearchablePdfExportStats | null>(null);
  const [exportBusy, setExportBusy] = useState<boolean>(false);

  const [searchOpts, setSearchOpts] = useState<SmartSearchOptions>(DEFAULT_SMART_SEARCH_OPTIONS);
  const [batchDocs, setBatchDocs] = useState<BatchSearchPdfEntry[]>([]);
  const [batchLoading, setBatchLoading] = useState<boolean>(false);
  const [selectedHitKey, setSelectedHitKey] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);

  // Sync baseline pages whenever the loaded PDF changes
  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
    setProgress(null);
    setOcrError(null);
    setExportNotice(null);
    setLastStats(null);
    setEditingWordId(null);
    setEditedWordIds(new Set());
    setOcrPages(pagesFromExisting(existingPages, pageCount));
    setActiveReviewPage(1);
  }, [sourceBytes, sourceName, existingPages, pageCount]);

  // Probe local OCR traineddata availability (zero CDN calls)
  useEffect(() => {
    let active = true;
    void checkLocalOcrLanguages().then((res) => {
      if (active) setAvailability(res);
    });
    return () => {
      active = false;
    };
  }, []);

  // Abort OCR workers on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const needsUrduWarning = (ocrLang === 'urd' || ocrLang === 'ara+urd') && !availability.urd;
  const pagesWithoutText = useMemo(
    () => ocrPages.filter((p) => !p.hasExistingTextLayer && !p.usedOcr).map((p) => p.pageNumber),
    [ocrPages]
  );
  const hasOcrResults = useMemo(() => ocrPages.some((p) => p.usedOcr), [ocrPages]);
  const currentReviewPage = useMemo(
    () => ocrPages.find((p) => p.pageNumber === activeReviewPage) ?? ocrPages[0] ?? null,
    [ocrPages, activeReviewPage]
  );

  const handleRunOcr = useCallback(async () => {
    if (running || needsUrduWarning) return;
    setOcrError(null);
    setExportNotice(null);
    setRunning(true);

    const targets = pagesWithoutText.length > 0 ? pagesWithoutText : ocrPages.map((p) => p.pageNumber);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const updated = await runSearchablePdfOcrPipeline({
        pdfBytes: sourceBytes,
        pageNumbersToOcr: targets,
        existingPages: ocrPages,
        lang: ocrLang,
        preprocess,
        signal: controller.signal,
        onProgress: (ev) => setProgress(ev),
      });
      if (!controller.signal.aborted) {
        setOcrPages(updated);
        if (targets.length > 0) setActiveReviewPage(targets[0]);
      }
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'OCR failed');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);
    }
  }, [running, needsUrduWarning, pagesWithoutText, ocrPages, sourceBytes, ocrLang, preprocess]);

  const handleCancelOcr = useCallback(() => {
    abortRef.current?.abort();
    setRunning(false);
  }, []);

  const handleReOcrPage = useCallback(
    async (pageNumber: number) => {
      if (running || needsUrduWarning) return;
      setOcrError(null);
      setExportNotice(null);
      setRunning(true);
      const controller = new AbortController();
      abortRef.current = controller;
      setProgress({
        pageNumber,
        totalPages: 1,
        stage: 'render',
        percent: 5,
        langUsed: ocrLang,
      });

      try {
        const updated = await reOcrSinglePageAtDpi({
          pdfBytes: sourceBytes,
          pageNumber,
          existingPages: ocrPages,
          lang: ocrLang,
          preprocess,
          higherDpi: 300,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setOcrPages(updated);
          setActiveReviewPage(pageNumber);
          setProgress({
            pageNumber,
            totalPages: 1,
            stage: 'done',
            percent: 100,
            langUsed: ocrLang,
          });
        }
      } catch (err) {
        setOcrError(err instanceof Error ? err.message : 'Re-OCR failed');
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setRunning(false);
      }
    },
    [running, needsUrduWarning, ocrLang, sourceBytes, ocrPages, preprocess]
  );

  const commitWordEdit = useCallback(
    (pageNumber: number, wordId: string, nextText: string) => {
      const cleaned = nextText.trim();
      setEditingWordId(null);
      setEditingDraft('');
      if (!cleaned) return;

      setOcrPages((prev) =>
        prev.map((page) => {
          if (page.pageNumber !== pageNumber) return page;
          const nextWords = page.words.map((w) =>
            w.id === wordId ? { ...w, text: cleaned } : w
          );
          const avgConf =
            nextWords.length > 0
              ? Math.round(nextWords.reduce((sum, w) => sum + w.confidence, 0) / nextWords.length)
              : page.avgConfidence;
          return {
            ...page,
            words: nextWords,
            fullText: buildOrderedTextFromWords(nextWords),
            avgConfidence: avgConf,
            qualityGrade: computeQualityGrade(avgConf),
            usedOcr: page.usedOcr || true,
          };
        })
      );
      setEditedWordIds((prev) => {
        const next = new Set(prev);
        next.add(wordId);
        return next;
      });
    },
    []
  );

  const handleExportSearchablePdf = useCallback(async () => {
    if (exportBusy) return;
    setExportBusy(true);
    setOcrError(null);
    setExportNotice(null);
    try {
      const res = await embedInvisibleOcrTextLayer(sourceBytes, ocrPages);
      setLastStats(res.stats);
      setExportNotice(s.savedNotice);
      triggerDownload(res.bytes, 'application/pdf', `${stripPdfExt(sourceName)}-searchable.pdf`);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Failed to build searchable PDF');
    } finally {
      setExportBusy(false);
    }
  }, [exportBusy, sourceBytes, ocrPages, sourceName, s.savedNotice]);

  const buildCombinedTxt = useCallback((): string => {
    return ocrPages
      .map((p) => {
        const body = p.words.length > 0 ? buildOrderedTextFromWords(p.words) : p.fullText;
        return `--- Page ${p.pageNumber} ---\n${body}`;
      })
      .join('\n\n');
  }, [ocrPages]);

  const handleExportTxt = useCallback(() => {
    const encoded = new TextEncoder().encode(`\uFEFF${buildCombinedTxt()}`);
    triggerDownload(encoded, 'text/plain;charset=utf-8', `${stripPdfExt(sourceName)}-ocr.txt`);
  }, [buildCombinedTxt, sourceName]);

  const handleExportHocr = useCallback(() => {
    const hocr = buildHocrDocument(ocrPages, sourceName);
    triggerDownload(
      new TextEncoder().encode(hocr),
      'application/xhtml+xml;charset=utf-8',
      `${stripPdfExt(sourceName)}.hocr`
    );
  }, [ocrPages, sourceName]);

  const handleExportJson = useCallback(() => {
    const json = buildOcrJsonDocument(ocrPages, sourceName);
    triggerDownload(
      new TextEncoder().encode(json),
      'application/json;charset=utf-8',
      `${stripPdfExt(sourceName)}-ocr.json`
    );
  }, [ocrPages, sourceName]);

  const handleExportZip = useCallback(async () => {
    if (exportBusy) return;
    setExportBusy(true);
    setOcrError(null);
    try {
      const base = stripPdfExt(sourceName);
      const { bytes: pdfBytes, stats } = await embedInvisibleOcrTextLayer(sourceBytes, ocrPages);
      setLastStats(stats);
      setExportNotice(s.savedNotice);
      const enc = new TextEncoder();
      const entries: ZipEntryInput[] = [
        { name: `${base}-searchable.pdf`, data: pdfBytes },
        { name: `${base}-ocr.txt`, data: enc.encode(`\uFEFF${buildCombinedTxt()}`) },
        { name: `${base}.hocr`, data: enc.encode(buildHocrDocument(ocrPages, sourceName)) },
        { name: `${base}-ocr.json`, data: enc.encode(buildOcrJsonDocument(ocrPages, sourceName)) },
      ];
      const zipBytes = buildZipArchive(entries);
      triggerDownload(zipBytes, 'application/zip', `${base}-searchable-bundle.zip`);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      setExportBusy(false);
    }
  }, [exportBusy, sourceName, sourceBytes, ocrPages, s.savedNotice, buildCombinedTxt]);

  const handleAddBatchPdfs = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      setBatchLoading(true);
      try {
        const remainingSlots = Math.max(0, MAX_SEARCH_BATCH_PDFS - 1 - batchDocs.length);
        const files = Array.from(fileList)
          .filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name))
          .slice(0, remainingSlots);

        const additions: BatchSearchPdfEntry[] = [];
        for (const file of files) {
          const id = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const inspected = await inspectPdfTextAndTokensBrowser(bytes);
            additions.push({
              id,
              fileName: file.name,
              sizeBytes: file.size,
              pageCount: inspected.pageCount,
              pages: pagesFromExisting(inspected.pages, inspected.pageCount),
              status: 'done',
            });
          } catch (err) {
            additions.push({
              id,
              fileName: file.name,
              sizeBytes: file.size,
              pageCount: 0,
              pages: [],
              status: 'error',
              error: err instanceof Error ? err.message : 'Parse error',
            });
          }
        }
        if (additions.length > 0) {
          setBatchDocs((prev) => [...prev, ...additions]);
        }
      } finally {
        setBatchLoading(false);
        if (batchInputRef.current) batchInputRef.current.value = '';
      }
    },
    [batchDocs.length]
  );

  const regexStatus = useMemo(() => {
    if (!searchOpts.useRegex || !searchOpts.query.trim()) {
      return { valid: true as const };
    }
    return validateSearchRegex(searchOpts.query.trim());
  }, [searchOpts.useRegex, searchOpts.query]);

  const smartHits = useMemo<SmartSearchHit[]>(() => {
    if (!searchOpts.query.trim() || !regexStatus.valid) return [];
    const docs = [
      { fileName: sourceName, pages: ocrPages },
      ...batchDocs.filter((d) => d.status === 'done').map((d) => ({ fileName: d.fileName, pages: d.pages })),
    ];
    return smartSearchAcrossDocs(docs, searchOpts);
  }, [sourceName, ocrPages, batchDocs, searchOpts, regexStatus.valid]);

  const activeHit = useMemo(() => {
    if (smartHits.length === 0) return null;
    if (selectedHitKey) {
      const found = smartHits.find((h) => `${h.docName}-${h.pageNumber}-${h.matchIndex}` === selectedHitKey);
      if (found) return found;
    }
    return smartHits[0];
  }, [smartHits, selectedHitKey]);

  const handleExportHitsCsv = useCallback(() => {
    if (smartHits.length === 0) return;
    const csv = buildSearchHitsCsv(smartHits);
    triggerDownload(
      new TextEncoder().encode(csv),
      'text/csv;charset=utf-8',
      `${stripPdfExt(sourceName)}-search-hits.csv`
    );
  }, [smartHits, sourceName]);

  const qualityLabel = (grade: 'high' | 'medium' | 'low'): string => {
    if (grade === 'high') return s.qualityHigh;
    if (grade === 'medium') return s.qualityMedium;
    return s.qualityLow;
  };

  const qualityBadgeClass = (grade: 'high' | 'medium' | 'low'): string => {
    if (grade === 'high') return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400';
    if (grade === 'medium') return 'border-amber-500/40 bg-amber-500/15 text-amber-400';
    return 'border-red-500/40 bg-red-500/15 text-red-400';
  };

  const activeHitThumb =
    activeHit && activeHit.docName === sourceName ? thumbnails[activeHit.pageNumber - 1] ?? null : null;

  return (
    <section
      dir={isRtl ? 'rtl' : 'ltr'}
      className="mt-6 space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex items-center gap-2.5">
          <ScanText className="h-5 w-5 text-[var(--accent-text)]" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{s.panelTitle}</h3>
        </div>
        <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-text)]">
          {s.panelBadge}
        </span>
      </div>

      {/* OCR Controls */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {/* Language Picker */}
          <label className="space-y-1 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Languages className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.ocrLangLabel}</span>
            </span>
            <select
              value={ocrLang}
              onChange={(e) => setOcrLang(e.target.value as OcrLangCode)}
              disabled={running}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
            >
              <option value="auto">{s.langAuto}</option>
              <option value="ara+eng">{s.langAraEng}</option>
              <option value="ara">{s.langAra}</option>
              <option value="eng">{s.langEng}</option>
              <option value="urd">{s.langUrd}</option>
              <option value="ara+urd">{s.langAraUrd}</option>
            </select>
          </label>

          {/* DPI Picker */}
          <label className="space-y-1 text-xs">
            <span className="block font-semibold text-[var(--text-primary)]">{s.dpiLabel}</span>
            <select
              value={preprocess.dpi}
              onChange={(e) =>
                setPreprocess((prev) => ({
                  ...prev,
                  dpi: Number(e.target.value) as OcrDpi,
                }))
              }
              disabled={running}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
            >
              <option value={200}>200 DPI</option>
              <option value={250}>250 DPI</option>
              <option value={300}>300 DPI</option>
            </select>
          </label>

          {/* Preprocessing Toggles */}
          <div className="sm:col-span-2 flex flex-wrap items-end gap-4 pb-1 text-xs text-[var(--text-secondary)]">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={preprocess.deskew}
                disabled={running}
                onChange={(e) => setPreprocess((prev) => ({ ...prev, deskew: e.target.checked }))}
              />
              <span>{s.optDeskew}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={preprocess.denoise}
                disabled={running}
                onChange={(e) => setPreprocess((prev) => ({ ...prev, denoise: e.target.checked }))}
              />
              <span>{s.optDenoise}</span>
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={preprocess.binarize}
                disabled={running}
                onChange={(e) => setPreprocess((prev) => ({ ...prev, binarize: e.target.checked }))}
              />
              <span>{s.optBinarize}</span>
            </label>
          </div>
        </div>

        {/* Missing Urdu Warning */}
        {needsUrduWarning && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{s.urduMissingNote}</span>
          </div>
        )}

        {/* Run / Cancel & Progress */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={running || needsUrduWarning}
            onClick={() => void handleRunOcr()}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
          >
            <ScanText className={`h-4 w-4 ${running ? 'animate-pulse' : ''}`} />
            <span>{s.runOcrBtn}</span>
            {pagesWithoutText.length > 0 && (
              <span className="rounded bg-white/20 px-1.5 py-0.5 font-mono text-[10px]">
                {pagesWithoutText.length}
              </span>
            )}
          </button>

          {running && (
            <button
              type="button"
              onClick={handleCancelOcr}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/25"
            >
              <X className="h-3.5 w-3.5" />
              <span>{s.cancelOcrBtn}</span>
            </button>
          )}

          {progress && (
            <div className="flex-1 min-w-[200px] space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                <span className="font-mono">
                  P{progress.pageNumber}/{progress.totalPages} · {progress.stage} · {progress.langUsed}
                </span>
                <span className="font-mono font-bold text-[var(--accent-text)]">{progress.percent}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full bg-[var(--btn-primary)] transition-all duration-200"
                  style={{ width: `${Math.max(0, Math.min(100, progress.percent))}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {ocrError && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {ocrError}
          </div>
        )}

        {exportNotice && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{exportNotice}</span>
            {lastStats && (
              <span className="font-mono text-[11px] opacity-90">
                ({lastStats.pagesWithEmbeddedLayer}/{lastStats.pagesProcessed} pages · {lastStats.totalWordsEmbedded} words · AR {lastStats.arabicWordsEmbedded} · LAT {lastStats.latinWordsEmbedded})
              </span>
            )}
          </div>
        )}

        {/* Exports Bar */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleExportSearchablePdf()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{s.exportSearchablePdfBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleExportTxt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>TXT</span>
          </button>
          <button
            type="button"
            onClick={handleExportHocr}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>{s.exportHocrBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>{s.exportJsonBtn}</span>
          </button>
          <button
            type="button"
            disabled={exportBusy}
            onClick={() => void handleExportZip()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-50"
          >
            <FileArchive className="h-3.5 w-3.5" />
            <span>{s.exportZipBtn}</span>
          </button>
        </div>
      </div>

      {/* Confidence & Click-to-Correct Review */}
      {currentReviewPage && (hasOcrResults || currentReviewPage.words.length > 0) && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-[var(--text-primary)]">{s.confidenceLabel}</span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${qualityBadgeClass(
                  currentReviewPage.qualityGrade
                )}`}
              >
                {qualityLabel(currentReviewPage.qualityGrade)} · {currentReviewPage.avgConfidence}%
              </span>
              {Math.abs(currentReviewPage.skewAngleDeg) >= 0.2 && (
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  ∠ {currentReviewPage.skewAngleDeg.toFixed(1)}°
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={running || needsUrduWarning}
              onClick={() => void handleReOcrPage(currentReviewPage.pageNumber)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] hover:border-[var(--accent-text)] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${running ? 'animate-spin' : ''}`} />
              <span>{s.reOcrPageBtn}</span>
            </button>
          </div>

          {/* Page Chips */}
          <div className="flex flex-wrap gap-1.5">
            {ocrPages.map((p) => {
              const active = p.pageNumber === currentReviewPage.pageNumber;
              const dotColor =
                p.qualityGrade === 'high'
                  ? 'bg-emerald-400'
                  : p.qualityGrade === 'medium'
                    ? 'bg-amber-400'
                    : 'bg-red-400';
              return (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => {
                    setActiveReviewPage(p.pageNumber);
                    setEditingWordId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    active
                      ? 'border-[var(--accent-text)] bg-[var(--purple-panel)]/25 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                  <span className="font-mono">P{p.pageNumber}</span>
                  <span className="font-mono opacity-80">{p.avgConfidence}%</span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-[var(--text-muted)]">{s.editWordHint}</p>

          {/* Word Chips Grid */}
          <div
            dir="auto"
            className="max-h-56 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 flex flex-wrap gap-1.5"
          >
            {currentReviewPage.words.slice(0, 400).map((w) => {
              const isEditing = editingWordId === w.id;
              const isEdited = editedWordIds.has(w.id);

              if (isEditing) {
                return (
                  <span
                    key={w.id}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-text)] bg-[var(--bg-page)] px-1.5 py-0.5"
                  >
                    <input
                      type="text"
                      dir="auto"
                      autoFocus
                      value={editingDraft}
                      onChange={(e) => setEditingDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitWordEdit(currentReviewPage.pageNumber, w.id, editingDraft);
                        if (e.key === 'Escape') {
                          setEditingWordId(null);
                          setEditingDraft('');
                        }
                      }}
                      className="w-28 bg-transparent text-xs text-[var(--text-primary)] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitWordEdit(currentReviewPage.pageNumber, w.id, editingDraft)}
                      className="text-emerald-400 hover:text-emerald-300"
                      aria-label="Save"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingWordId(null);
                        setEditingDraft('');
                      }}
                      className="text-[var(--text-muted)] hover:text-red-300"
                      aria-label="Cancel"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </span>
                );
              }

              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setEditingWordId(w.id);
                    setEditingDraft(w.text);
                  }}
                  title={`${w.confidence}%`}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition ${confidenceChipClass(
                    w.confidence,
                    isEdited
                  )}`}
                >
                  <span>{w.text}</span>
                  <span className="font-mono text-[9px] opacity-70">{w.confidence}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Arabic-Aware Smart Search & Multi-PDF Search */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
            <Search className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{s.smartSearchTitle}</span>
          </h4>
          <span className="text-[11px] text-[var(--text-muted)]">{s.batchNote}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            dir="auto"
            value={searchOpts.query}
            onChange={(e) => {
              setSelectedHitKey(null);
              setSearchOpts((prev) => ({ ...prev, query: e.target.value }));
            }}
            placeholder={s.smartSearchPlaceholder}
            className="flex-1 min-w-[220px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-text)] focus:outline-none"
          />

          <input
            ref={batchInputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => void handleAddBatchPdfs(e.target.files)}
          />
          <button
            type="button"
            disabled={batchLoading || batchDocs.length >= MAX_SEARCH_BATCH_PDFS - 1}
            onClick={() => batchInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{s.batchAddBtn}</span>
            <span className="font-mono text-[10px] text-[var(--accent-text)]">
              {batchDocs.length + 1}/{MAX_SEARCH_BATCH_PDFS}
            </span>
          </button>

          <button
            type="button"
            disabled={smartHits.length === 0}
            onClick={handleExportHitsCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)] disabled:opacity-40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{s.exportCsvHitsBtn}</span>
          </button>
        </div>

        {/* Search Toggles */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={searchOpts.normalizeArabic}
              onChange={(e) => setSearchOpts((prev) => ({ ...prev, normalizeArabic: e.target.checked }))}
            />
            <span>{s.optNormArabic}</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={searchOpts.normalizeDigits}
              onChange={(e) => setSearchOpts((prev) => ({ ...prev, normalizeDigits: e.target.checked }))}
            />
            <span>{s.optNormDigits}</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={searchOpts.wholeWord}
              onChange={(e) => setSearchOpts((prev) => ({ ...prev, wholeWord: e.target.checked }))}
            />
            <span>{s.optWholeWord}</span>
          </label>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={searchOpts.useRegex}
              onChange={(e) => setSearchOpts((prev) => ({ ...prev, useRegex: e.target.checked }))}
            />
            <span className="font-mono">{s.optRegex}</span>
          </label>
          <select
            value={searchOpts.multiTerm}
            onChange={(e) =>
              setSearchOpts((prev) => ({ ...prev, multiTerm: e.target.value as 'and' | 'or' }))
            }
            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
          >
            <option value="and">{s.multiAnd}</option>
            <option value="or">{s.multiOr}</option>
          </select>
        </div>

        {!regexStatus.valid && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 font-mono text-[11px] text-red-300">
            {regexStatus.error}
          </div>
        )}

        {/* Added Batch PDF Chips */}
        {batchDocs.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {batchDocs.map((doc) => (
              <span
                key={doc.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] ${
                  doc.status === 'error'
                    ? 'border-red-500/40 bg-red-500/10 text-red-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                <span className="max-w-[160px] truncate font-medium">{doc.fileName}</span>
                {doc.status === 'done' && (
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">({doc.pageCount}p)</span>
                )}
                <button
                  type="button"
                  onClick={() => setBatchDocs((prev) => prev.filter((d) => d.id !== doc.id))}
                  className="text-[var(--text-muted)] hover:text-red-300"
                  aria-label="Remove PDF"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Hits List + Highlighted Thumbnail Overlay */}
        {searchOpts.query.trim() && regexStatus.valid && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-2">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                <span className="font-mono text-[var(--accent-text)]">{smartHits.length}</span>{' '}
                <span>{s.hitsCountLabel}</span>
              </div>

              {smartHits.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                  {s.noHitsLabel}
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto">
                  {smartHits.slice(0, 150).map((hit) => {
                    const key = `${hit.docName}-${hit.pageNumber}-${hit.matchIndex}`;
                    const selected =
                      activeHit &&
                      activeHit.docName === hit.docName &&
                      activeHit.pageNumber === hit.pageNumber &&
                      activeHit.matchIndex === hit.matchIndex;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setSelectedHitKey(key)}
                        className={`w-full rounded-lg border p-2.5 text-start text-xs transition ${
                          selected
                            ? 'border-[var(--accent-text)] bg-[var(--purple-panel)]/20'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-muted)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                          <span className="truncate text-[var(--accent-text)]">
                            {hit.docName} · P{hit.pageNumber}
                          </span>
                          <span className="font-mono text-[var(--text-muted)]">{hit.term}</span>
                        </div>
                        <p dir="auto" className="mt-1 leading-relaxed text-[var(--text-secondary)]">
                          {hit.snippet}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Thumbnail Preview with Hit Highlight Boxes */}
            <div className="lg:col-span-4 flex flex-col items-center justify-start">
              {activeHitThumb ? (
                <div className="relative w-full max-w-[220px] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-white shadow">
                  <img
                    src={activeHitThumb}
                    alt={`Page ${activeHit?.pageNumber ?? 1}`}
                    className="block h-auto w-full object-contain"
                  />
                  {activeHit?.boxes.map((b, idx) => (
                    <div
                      key={idx}
                      style={{
                        left: `${b.x * 100}%`,
                        top: `${b.y * 100}%`,
                        width: `${b.width * 100}%`,
                        height: `${b.height * 100}%`,
                      }}
                      className="pointer-events-none absolute rounded-sm bg-yellow-400/50 ring-1 ring-amber-500"
                    />
                  ))}
                </div>
              ) : (
                activeHit && (
                  <div className="w-full rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-[11px] text-[var(--text-muted)]">
                    {activeHit.docName} · P{activeHit.pageNumber}
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
