import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  RotateCcw,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { TABLE_BUILDER_UI } from '../../i18n/stage4ToolsStrings.ts';
import {
  SAMPLE_TABLE_DATA,
  importExcelToTable,
  parsePastedTableText,
  serializeTable,
  type TableAlignment,
  type TableGridData,
  type TableOutputFormat,
} from '../../lib/tableBuilderEngine.ts';
import { consumeWorkflowHandoff, textToDataFile } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

const FORMATS: Array<{ id: TableOutputFormat; label: string; ext: string; mime: string }> = [
  { id: 'markdown', label: 'Markdown', ext: 'md', mime: 'text/markdown' },
  { id: 'html', label: 'HTML', ext: 'html', mime: 'text/html' },
  { id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv' },
  { id: 'ascii', label: 'ASCII', ext: 'txt', mime: 'text/plain' },
  { id: 'unicode', label: 'Unicode Box', ext: 'txt', mime: 'text/plain' },
  { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json' },
];

export function TableBuilderWorkbench() {
  const { lang } = useApp();
  const ui = TABLE_BUILDER_UI[lang] ?? TABLE_BUILDER_UI.en;
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [table, setTable] = useState<TableGridData>(SAMPLE_TABLE_DATA);
  const [format, setFormat] = useState<TableOutputFormat>('markdown');
  const [showPaste, setShowPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleImportFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const parsed = await importExcelToTable(file);
      setTable(parsed);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import file.');
    }
  };

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('data', 'markdown-ascii-table-builder');
    if (handoff?.files?.length) {
      const file = handoff.files[0];
      if (/\.(xlsx|csv|tsv|txt)$/i.test(file.name)) {
        void handleImportFile(file);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const outputText = useMemo(() => serializeTable(table, format), [table, format]);
  const activeFormatMeta = FORMATS.find((f) => f.id === format) ?? FORMATS[0];

  const updateHeader = (colIdx: number, val: string) => {
    setTable((prev) => ({
      ...prev,
      headers: prev.headers.map((h, i) => (i === colIdx ? val : h)),
    }));
  };

  const updateCell = (rowIdx: number, colIdx: number, val: string) => {
    setTable((prev) => ({
      ...prev,
      rows: prev.rows.map((r, rI) =>
        rI === rowIdx ? r.map((c, cI) => (cI === colIdx ? val : c)) : r
      ),
    }));
  };

  const cycleAlignment = (colIdx: number) => {
    const order: TableAlignment[] = ['left', 'center', 'right'];
    setTable((prev) => {
      const current = prev.alignments[colIdx] ?? 'left';
      const next = order[(order.indexOf(current) + 1) % order.length];
      return {
        ...prev,
        alignments: prev.alignments.map((a, i) => (i === colIdx ? next : a)),
      };
    });
  };

  const addRow = () => {
    setTable((prev) => ({
      ...prev,
      rows: [...prev.rows, prev.headers.map(() => '')],
    }));
  };

  const removeLastRow = () => {
    setTable((prev) => ({
      ...prev,
      rows: prev.rows.length > 1 ? prev.rows.slice(0, -1) : prev.rows,
    }));
  };

  const addCol = () => {
    setTable((prev) => ({
      headers: [...prev.headers, `Column ${prev.headers.length + 1}`],
      rows: prev.rows.map((r) => [...r, '']),
      alignments: [...prev.alignments, 'left'],
    }));
  };

  const removeLastCol = () => {
    setTable((prev) =>
      prev.headers.length <= 1
        ? prev
        : {
            headers: prev.headers.slice(0, -1),
            rows: prev.rows.map((r) => r.slice(0, -1)),
            alignments: prev.alignments.slice(0, -1),
          }
    );
  };

  const removeRowAt = (rowIdx: number) => {
    setTable((prev) => ({
      ...prev,
      rows: prev.rows.length > 1 ? prev.rows.filter((_, i) => i !== rowIdx) : prev.rows,
    }));
  };

  const applyPaste = () => {
    const parsed = parsePastedTableText(pasteText);
    if (!parsed) {
      setErrorMsg('No valid rows found in pasted text.');
      return;
    }
    setTable(parsed);
    setPasteText('');
    setShowPaste(false);
    setErrorMsg(null);
  };

  const copyOutput = async () => {
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const downloadOutput = () => {
    const blob = new Blob([outputText], { type: `${activeFormatMeta.mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `table-builder.${activeFormatMeta.ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[var(--accent-text)] font-bold text-sm">
              <Table2 className="h-4 w-4" />
              <span>{ui.heading}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{ui.subheading}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.tsv,.txt"
              className="hidden"
              onChange={(e) => void handleImportFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95 transition cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{ui.importExcel}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPaste((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/50 transition cursor-pointer"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>{ui.pasteBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setTable(SAMPLE_TABLE_DATA)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{ui.resetSample}</span>
            </button>
          </div>
        </div>

        {showPaste && (
          <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2.5">
            <textarea
              rows={4}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={ui.pastePlaceholder}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
            />
            <button
              type="button"
              onClick={applyPaste}
              className="rounded-lg bg-[var(--btn-primary)] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              {ui.applyPaste}
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-medium text-rose-500">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Visual Editable Grid */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addRow}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
          >
            {ui.addRow}
          </button>
          <button
            type="button"
            onClick={addCol}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
          >
            {ui.addCol}
          </button>
          <button
            type="button"
            onClick={removeLastRow}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500 cursor-pointer"
          >
            {ui.removeRow}
          </button>
          <button
            type="button"
            onClick={removeLastCol}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-500 cursor-pointer"
          >
            {ui.removeCol}
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full min-w-[540px] border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--purple-panel)]/45">
                {table.headers.map((header, colIdx) => {
                  const align = table.alignments[colIdx] ?? 'left';
                  const AlignIcon =
                    align === 'center' ? AlignCenter : align === 'right' ? AlignRight : AlignLeft;
                  return (
                    <th key={colIdx} className="border-b border-e border-[var(--border-subtle)] p-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={header}
                          onChange={(e) => updateHeader(colIdx, e.target.value)}
                          className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1 font-bold text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:bg-[var(--bg-surface)] focus:outline-none"
                        />
                        <button
                          type="button"
                          title={ui.alignLabel}
                          onClick={() => cycleAlignment(colIdx)}
                          className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:text-[var(--accent-text)] cursor-pointer"
                        >
                          <AlignIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </th>
                  );
                })}
                <th className="w-10 border-b border-[var(--border-subtle)] p-2" />
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="border-b border-[var(--border-subtle)] last:border-b-0">
                  {table.headers.map((_, colIdx) => (
                    <td key={colIdx} className="border-e border-[var(--border-subtle)] p-1.5">
                      <input
                        type="text"
                        value={row[colIdx] ?? ''}
                        onChange={(e) => updateCell(rowIdx, colIdx, e.target.value)}
                        className="w-full rounded-lg bg-transparent px-2 py-1.5 text-[var(--text-primary)] focus:bg-[var(--bg-page)] focus:outline-none"
                      />
                    </td>
                  ))}
                  <td className="p-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => removeRowAt(rowIdx)}
                      aria-label={ui.removeRow}
                      className="rounded-md p-1 text-[var(--text-secondary)] hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Output Formats */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  format === f.id
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void copyOutput()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? ui.copied : ui.copyBtn}</span>
            </button>
            <button
              type="button"
              onClick={downloadOutput}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{ui.downloadBtn}</span>
            </button>
          </div>
        </div>

        <pre
          dir="ltr"
          className="max-h-80 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-xs font-mono text-[var(--text-primary)] leading-relaxed whitespace-pre"
        >
          {outputText}
        </pre>

        <WorkflowHandoffBar
          kind="data"
          getFiles={() => [
            textToDataFile(
              outputText,
              `table-builder.${activeFormatMeta.ext}`,
              `${activeFormatMeta.mime};charset=utf-8`
            ),
          ]}
          sourceLabel={ui.heading}
        />

        <p className="text-[11px] text-[var(--text-secondary)]">{ui.localNote}</p>
      </div>
    </div>
  );
}
