import { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  ScanText,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { PDF_TABLE_SPLITTER_UI } from '../../i18n/stage4ToolsStrings.ts';
import {
  inspectPdfTextAndTokensBrowser,
  recoverPdfPagesViaOcrBrowser,
} from '../../lib/pdfExtractBrowser.ts';
import {
  containsArabicText,
  type PdfPositionedTextToken,
} from '../../lib/pdfExtractEngine.ts';
import {
  buildCsvFromPdfTables,
  buildExcelFromPdfTables,
  buildExtractedTablesFromTokens,
  computeTableColumnTotals,
  extractPdfTablesByPage,
  generateSampleMultiPageTablePdf,
  matrixHasGarbledOrGreekEncoding,
  type ExtractedPdfPageTable,
  type ExtractTableOptions,
} from '../../lib/pdfTableSplitterEngine.ts';
import { consumeWorkflowHandoff, textToDataFile } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

export function PdfTableSplitterWorkbench() {
  const { lang } = useApp();
  const ui = PDF_TABLE_SPLITTER_UI[lang] ?? PDF_TABLE_SPLITTER_UI.en;
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadIdRef = useRef<number>(0);

  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [sourceName, setSourceName] = useState<string>('tables.pdf');
  const [pages, setPages] = useState<ExtractedPdfPageTable[]>([]);
  const [activePageIdx, setActivePageIdx] = useState<number>(0);
  const [gapThreshold, setGapThreshold] = useState<number>(14);
  const [firstRowHeader, setFirstRowHeader] = useState<boolean>(true);
  const [splitByPage, setSplitByPage] = useState<boolean>(true);
  const [includeTotals, setIncludeTotals] = useState<boolean>(true);
  const [direction, setDirection] = useState<'auto' | 'rtl' | 'ltr'>('auto');

  const [pdfTokens, setPdfTokens] = useState<PdfPositionedTextToken[]>([]);
  const [ocrTokens, setOcrTokens] = useState<PdfPositionedTextToken[] | null>(null);
  const [rawTokensByPage, setRawTokensByPage] = useState<Record<number, PdfPositionedTextToken[]>>(
    {}
  );
  const [extractionSource, setExtractionSource] = useState<'pdf-layer' | 'ocr-recovered'>(
    'pdf-layer'
  );
  const [ocrRunning, setOcrRunning] = useState<boolean>(false);
  const [ocrStatusMsg, setOcrStatusMsg] = useState<string | null>(null);
  const [recoveredViaOcrNotice, setRecoveredViaOcrNotice] = useState<boolean>(false);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const currentOpts = (): ExtractTableOptions => ({
    xGapThreshold: gapThreshold,
    firstRowHeader,
    direction,
  });

  const runOcrRecovery = async (
    bytes: Uint8Array,
    rawByPage: Record<number, PdfPositionedTextToken[]>,
    loadId: number,
    opts: ExtractTableOptions
  ) => {
    setOcrRunning(true);
    setOcrStatusMsg(ui.ocrRecovering);
    setErrorMsg(null);
    try {
      const recovered = await recoverPdfPagesViaOcrBrowser(bytes, rawByPage, (prog) => {
        if (loadIdRef.current === loadId) {
          setOcrStatusMsg(lang === 'ar' ? prog.messageAr : ui.ocrRecovering);
        }
      });
      if (loadIdRef.current !== loadId) return;

      setOcrTokens(recovered.allTokens);
      const ocrPages = buildExtractedTablesFromTokens(recovered.allTokens, opts);
      if (ocrPages.length > 0) {
        setPages(ocrPages);
        setActivePageIdx(0);
        setExtractionSource('ocr-recovered');
        setRecoveredViaOcrNotice(true);
        setErrorMsg(null);
      } else {
        setErrorMsg(ui.noTablesWarn);
      }
    } catch (err) {
      if (loadIdRef.current !== loadId) return;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to run local OCR recovery.');
    } finally {
      if (loadIdRef.current === loadId) {
        setOcrRunning(false);
        setOcrStatusMsg(null);
      }
    }
  };

  const parseBytes = async (
    bytes: Uint8Array,
    opts: ExtractTableOptions = currentOpts()
  ) => {
    const loadId = loadIdRef.current + 1;
    loadIdRef.current = loadId;

    setIsParsing(true);
    setErrorMsg(null);
    setOcrRunning(false);
    setOcrStatusMsg(null);
    setOcrTokens(null);
    setRecoveredViaOcrNotice(false);
    setExtractionSource('pdf-layer');

    try {
      const [extracted, inspected] = await Promise.all([
        extractPdfTablesByPage(bytes, opts),
        inspectPdfTextAndTokensBrowser(bytes),
      ]);
      if (loadIdRef.current !== loadId) return;

      setPdfTokens(inspected.allTokens);
      setRawTokensByPage(inspected.rawTokensByPage);

      const tokenTables = buildExtractedTablesFromTokens(inspected.allTokens, opts);
      const initialPages =
        extracted.length > 0 && !matrixHasGarbledOrGreekEncoding(extracted)
          ? extracted
          : tokenTables.length > 0
            ? tokenTables
            : extracted;

      setPages(initialPages);
      setActivePageIdx(0);

      const needsOcr =
        inspected.hasGarbledEncoding ||
        inspected.isLikelyScanned ||
        matrixHasGarbledOrGreekEncoding(initialPages) ||
        initialPages.length === 0;

      setIsParsing(false);

      if (needsOcr) {
        await runOcrRecovery(bytes, inspected.rawTokensByPage, loadId, opts);
      }
    } catch (err) {
      if (loadIdRef.current !== loadId) return;
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse PDF tables.');
      setIsParsing(false);
    }
  };

  const reclusterCurrentLayer = async (
    nextOpts: ExtractTableOptions = currentOpts(),
    targetSource: 'pdf-layer' | 'ocr-recovered' = extractionSource
  ) => {
    if (targetSource === 'ocr-recovered' && ocrTokens) {
      const nextPages = buildExtractedTablesFromTokens(ocrTokens, nextOpts);
      setPages(nextPages);
      setActivePageIdx(0);
      setExtractionSource('ocr-recovered');
      setErrorMsg(nextPages.length === 0 ? ui.noTablesWarn : null);
      return;
    }

    if (!pdfBytes) return;
    setIsParsing(true);
    setErrorMsg(null);
    try {
      const direct = await extractPdfTablesByPage(pdfBytes, nextOpts);
      const fallback = buildExtractedTablesFromTokens(pdfTokens, nextOpts);
      const nextPages =
        direct.length > 0 && !matrixHasGarbledOrGreekEncoding(direct)
          ? direct
          : fallback.length > 0
            ? fallback
            : direct;
      setPages(nextPages);
      setActivePageIdx(0);
      setExtractionSource('pdf-layer');
      if (nextPages.length === 0) setErrorMsg(ui.noTablesWarn);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to re-parse PDF tables.');
    } finally {
      setIsParsing(false);
    }
  };

  const loadPdfFile = async (file?: File | null) => {
    if (!file) return;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    setPdfBytes(bytes);
    setSourceName(file.name.replace(/\.pdf$/i, '') || 'extracted-tables');
    await parseBytes(bytes);
  };

  const loadSample = async () => {
    setIsParsing(true);
    try {
      const sample = await generateSampleMultiPageTablePdf();
      setPdfBytes(sample);
      setSourceName('q1-q2-sales-ledger');
      await parseBytes(sample);
    } finally {
      setIsParsing(false);
    }
  };

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('pdf', 'pdf-table-splitter-xlsx');
    if (handoff?.files?.length) {
      const file = handoff.files[0];
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        void loadPdfFile(file);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentPage = pages[activePageIdx];

  const updateCell = (rowIdx: number, colIdx: number, value: string) => {
    setPages((prev) =>
      prev.map((p, pIdx) => {
        if (pIdx !== activePageIdx) return p;
        const nextRows = p.rows.map((r, rIdx) =>
          rIdx === rowIdx ? r.map((c, cIdx) => (cIdx === colIdx ? value : c)) : r
        );
        const { numericColumns, columnTotals } = computeTableColumnTotals(
          nextRows,
          p.headers.length
        );
        return { ...p, rows: nextRows, numericColumns, columnTotals };
      })
    );
  };

  const addRow = () => {
    setPages((prev) =>
      prev.map((p, pIdx) =>
        pIdx === activePageIdx
          ? { ...p, rows: [...p.rows, p.headers.map(() => '')] }
          : p
      )
    );
  };

  const exportXlsx = async () => {
    if (!pages.length) return;
    const bytes = await buildExcelFromPdfTables(pages, {
      splitByPage,
      includeTotalsRow: includeTotals,
      totalsLabel: ui.totalsRowLabel,
    });
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    if (!pages.length) return;
    const csv = buildCsvFromPdfTables(pages);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[var(--accent-text)] font-bold text-sm">
              <FileSpreadsheet className="h-4 w-4" />
              <span>{ui.heading}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{ui.subheading}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => void loadPdfFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              disabled={isParsing || ocrRunning}
              onClick={() => void loadSample()}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/50 transition cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.loadSample}</span>
            </button>
          </div>
        </div>

        {/* Parsing Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-[var(--border-subtle)] items-center">
          <div className="md:col-span-3">
            <div className="flex justify-between text-[11px] font-bold text-[var(--text-secondary)] mb-1">
              <span>{ui.gapSensitivity}</span>
              <span className="font-mono text-[var(--text-primary)]">{gapThreshold}px</span>
            </div>
            <input
              type="range"
              min={6}
              max={42}
              value={gapThreshold}
              onChange={(e) => setGapThreshold(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
              {ui.tableDirLabel}
            </label>
            <select
              value={direction}
              onChange={(e) => {
                const nextDir = e.target.value as 'auto' | 'rtl' | 'ltr';
                setDirection(nextDir);
                if (pdfBytes) {
                  void reclusterCurrentLayer({
                    xGapThreshold: gapThreshold,
                    firstRowHeader,
                    direction: nextDir,
                  });
                }
              }}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
            >
              <option value="auto">{ui.dirAuto}</option>
              <option value="rtl">{ui.dirRtl}</option>
              <option value="ltr">{ui.dirLtr}</option>
            </select>
          </div>

          <label className="md:col-span-2 flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={firstRowHeader}
              onChange={(e) => {
                const checked = e.target.checked;
                setFirstRowHeader(checked);
                if (pdfBytes) {
                  void reclusterCurrentLayer({
                    xGapThreshold: gapThreshold,
                    firstRowHeader: checked,
                    direction,
                  });
                }
              }}
              className="accent-[var(--btn-primary)]"
            />
            <span>{ui.firstRowHeader}</span>
          </label>

          <label className="md:col-span-3 flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={splitByPage}
              onChange={(e) => setSplitByPage(e.target.checked)}
              className="accent-[var(--btn-primary)]"
            />
            <span>{ui.splitByPage}</span>
          </label>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              disabled={!pdfBytes || isParsing || ocrRunning}
              onClick={() => void reclusterCurrentLayer()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isParsing ? 'animate-spin' : ''}`} />
              <span>{ui.reparseBtn}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={includeTotals}
              onChange={(e) => setIncludeTotals(e.target.checked)}
              className="accent-[var(--btn-primary)]"
            />
            <span>{ui.includeTotals}</span>
          </label>

          {pdfBytes && (
            <div className="flex flex-wrap items-center gap-2">
              {ocrTokens && (
                <button
                  type="button"
                  disabled={isParsing || ocrRunning}
                  onClick={() =>
                    void reclusterCurrentLayer(
                      currentOpts(),
                      extractionSource === 'ocr-recovered' ? 'pdf-layer' : 'ocr-recovered'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>
                    {extractionSource === 'ocr-recovered'
                      ? ui.switchToPdfLayer
                      : ui.switchToOcrLayer}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={isParsing || ocrRunning}
                onClick={() =>
                  void runOcrRecovery(pdfBytes, rawTokensByPage, loadIdRef.current, currentOpts())
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)]/45 px-3 py-1.5 text-xs font-bold text-[var(--accent-text)] hover:bg-[var(--purple-panel)] cursor-pointer disabled:opacity-50"
              >
                <ScanText className={`h-3.5 w-3.5 ${ocrRunning ? 'animate-pulse' : ''}`} />
                <span>{ui.ocrBtn}</span>
              </button>
            </div>
          )}
        </div>

        {ocrRunning && ocrStatusMsg && (
          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--btn-primary)]/35 bg-[var(--purple-panel)]/50 px-4 py-2.5 text-xs font-semibold text-[var(--accent-text)]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
            <span>{ocrStatusMsg}</span>
          </div>
        )}

        {!ocrRunning && recoveredViaOcrNotice && extractionSource === 'ocr-recovered' && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <ScanText className="h-4 w-4 shrink-0" />
            <span>{ui.ocrRecoveredBanner}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
            {errorMsg}
          </div>
        )}
      </div>

      {(isParsing || (ocrRunning && !currentPage)) && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 text-sm font-semibold text-[var(--text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-text)]" />
          <span>{ocrRunning && ocrStatusMsg ? ocrStatusMsg : ui.parsing}</span>
        </div>
      )}

      {!isParsing && !ocrRunning && !currentPage && (
        <div className="rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
          {ui.emptyHint}
        </div>
      )}

      {!isParsing && currentPage && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {pages.map((p, idx) => (
                <button
                  key={`${p.pageNumber}-${idx}`}
                  type="button"
                  onClick={() => setActivePageIdx(idx)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    idx === activePageIdx
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ui.pageTab} {p.pageNumber}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{ui.addRow}</span>
              </button>
              <button
                type="button"
                onClick={() => void exportXlsx()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>{ui.exportXlsx}</span>
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <span>{ui.exportCsv}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
              <span className="text-[var(--text-secondary)]">{ui.rowsLabel}: </span>
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {currentPage.rows.length}
              </span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
              <span className="text-[var(--text-secondary)]">{ui.colsLabel}: </span>
              <span className="font-mono font-bold text-[var(--text-primary)]">
                {currentPage.headers.length}
              </span>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
              <span className="text-[var(--text-secondary)]">{ui.numericColsLabel}: </span>
              <span className="font-mono font-bold text-[var(--accent-text)]">
                {currentPage.numericColumns.length}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table
              dir={currentPage.isRtl ? 'rtl' : 'ltr'}
              className="w-full min-w-[540px] border-collapse text-xs"
            >
              <thead>
                <tr className="bg-[var(--purple-panel)]/50">
                  {currentPage.headers.map((h, cIdx) => (
                    <th
                      key={cIdx}
                      dir="auto"
                      className="border-b border-e last:border-e-0 border-[var(--border-subtle)] px-3 py-2.5 text-start font-bold text-[var(--text-primary)]"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {currentPage.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="border-b border-[var(--border-subtle)] last:border-b-0">
                    {currentPage.headers.map((_, cIdx) => {
                      const val = row[cIdx] ?? '';
                      const isCellArabic = Boolean(currentPage.isRtl) || containsArabicText(val);
                      return (
                        <td
                          key={cIdx}
                          className="border-e last:border-e-0 border-[var(--border-subtle)] p-1"
                        >
                          <input
                            type="text"
                            dir="auto"
                            value={val}
                            onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                            className={`w-full rounded-lg bg-transparent px-2 py-1.5 ${
                              isCellArabic ? 'font-sans' : 'font-mono'
                            } text-[var(--text-primary)] focus:bg-[var(--bg-page)] focus:outline-none`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              {includeTotals && currentPage.numericColumns.length > 0 && (
                <tfoot>
                  <tr className="bg-[var(--purple-panel)]/35 font-extrabold">
                    {currentPage.headers.map((_, cIdx) => (
                      <td
                        key={cIdx}
                        dir="auto"
                        className="border-t border-e last:border-e-0 border-[var(--border-subtle)] px-3 py-2 font-sans text-[var(--accent-text)]"
                      >
                        {cIdx === 0 && currentPage.columnTotals[cIdx] === null
                          ? ui.totalsRowLabel
                          : currentPage.columnTotals[cIdx]?.toLocaleString() ?? ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          <WorkflowHandoffBar
            kind="data"
            getFiles={() => [
              textToDataFile(
                buildCsvFromPdfTables(pages),
                `${sourceName}.csv`,
                'text/csv;charset=utf-8'
              ),
            ]}
            sourceLabel={ui.heading}
          />

          <p className="text-[11px] text-[var(--text-secondary)]">{ui.localNote}</p>
        </div>
      )}
    </div>
  );
}
