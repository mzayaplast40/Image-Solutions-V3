import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  SlidersHorizontal,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { buildSavingsCsv, calcSavingsPct, formatBytesLtr } from '../../../lib/compressPro/presets';
import {
  ALL_CODECS,
  CODEC_SPECS,
  MAX_BATCH_COMPRESS_FILES,
  type BatchCompressItem,
  type BatchItemOverride,
  type CodecId,
  type CodecOptions,
} from '../../../lib/compressPro/types';
import type { CompressWorkerPool } from '../../../lib/compressPro/workerPool';
import type { CompressProUiStrings } from '../../../i18n/stageI9Strings';

interface CompressBatchPanelProps {
  pool: CompressWorkerPool;
  baseOptions: CodecOptions;
  defaultTargetKb: number | null;
  allowDownscale: boolean;
  strings: CompressProUiStrings;
  isRtl: boolean;
}

async function decodeFileToRgba(file: File): Promise<{ rgba: Uint8ClampedArray; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(bitmap, 0, 0);
    const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    return { rgba: data.data, width: bitmap.width, height: bitmap.height };
  } finally {
    bitmap.close();
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildOutputFilename(origName: string, ext: string): string {
  const base = origName.replace(/\.[^.]+$/, '') || 'image';
  return `${base}.${ext}`;
}

export const CompressBatchPanel: React.FC<CompressBatchPanelProps> = ({
  pool,
  baseOptions,
  defaultTargetKb,
  allowDownscale,
  strings,
  isRtl,
}) => {
  const [items, setItems] = useState<BatchCompressItem[]>([]);
  const [running, setRunning] = useState(false);
  const [limitNotice, setLimitNotice] = useState(false);
  const [openOverrideId, setOpenOverrideId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<BatchCompressItem[]>([]);
  itemsRef.current = items;

  useEffect(() => {
    return () => {
      for (const item of itemsRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
      }
    };
  }, []);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remaining = MAX_BATCH_COMPRESS_FILES - items.length;
    if (remaining <= 0) {
      setLimitNotice(true);
      return;
    }
    const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length > remaining) setLimitNotice(true);
    else setLimitNotice(false);

    const added: BatchCompressItem[] = imageFiles.slice(0, remaining).map((file, idx) => ({
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      name: file.name,
      originalBytes: file.size,
      status: 'queued',
      progress: 0,
      override: {},
      outcome: null,
      error: null,
      previewUrl: URL.createObjectURL(file),
      resultUrl: null,
      metTarget: null,
    }));
    setItems((prev) => [...prev, ...added]);
  };

  const updateOverride = (id: string, patch: Partial<BatchItemOverride>) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, override: { ...it.override, ...patch } } : it))
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        if (target.resultUrl) URL.revokeObjectURL(target.resultUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const clearAll = () => {
    for (const item of items) {
      URL.revokeObjectURL(item.previewUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    }
    setItems([]);
    setLimitNotice(false);
    setOpenOverrideId(null);
  };

  const runBatch = async () => {
    if (items.length === 0 || running) return;
    setRunning(true);
    const snapshot = [...items];
    const concurrency = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    let cursor = 0;

    const workerLoop = async () => {
      while (cursor < snapshot.length) {
        const idx = cursor++;
        const current = snapshot[idx];
        setItems((prev) =>
          prev.map((it) => (it.id === current.id ? { ...it, status: 'processing', error: null } : it))
        );
        try {
          const { rgba, width, height } = await decodeFileToRgba(current.file);
          const mergedOptions: CodecOptions = {
            ...baseOptions,
            codec: current.override.codec ?? baseOptions.codec,
            quality: current.override.quality ?? baseOptions.quality,
            maxWidth:
              current.override.maxWidth !== undefined ? current.override.maxWidth : baseOptions.maxWidth,
          };
          const targetKb =
            current.override.targetKb !== undefined ? current.override.targetKb : defaultTargetKb;

          let metTarget: boolean | null = null;
          let outcome;
          if (targetKb && targetKb >= 5) {
            const search = await pool.searchTargetSize(
              rgba,
              width,
              height,
              mergedOptions,
              targetKb,
              allowDownscale
            );
            outcome = search.outcome;
            metTarget = search.metTarget;
          } else {
            outcome = await pool.encode(rgba, width, height, mergedOptions, true);
          }

          const resultUrl = URL.createObjectURL(outcome.blob);
          setItems((prev) =>
            prev.map((it) => {
              if (it.id !== current.id) return it;
              if (it.resultUrl) URL.revokeObjectURL(it.resultUrl);
              return {
                ...it,
                status: 'done',
                progress: 100,
                outcome,
                resultUrl,
                metTarget,
                error: null,
              };
            })
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Compression failed.';
          setItems((prev) =>
            prev.map((it) => (it.id === current.id ? { ...it, status: 'error', error: msg } : it))
          );
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: Math.min(concurrency, snapshot.length) }, () => workerLoop()));
    } finally {
      setRunning(false);
    }
  };

  const downloadZipWithCsv = async () => {
    const doneItems = items.filter((it) => it.outcome);
    if (doneItems.length === 0) return;
    const JSZip = (await import('jszip')).default;
    const zip = new JSZip();
    const usedNames = new Map<string, number>();

    for (const item of doneItems) {
      if (!item.outcome) continue;
      let fname = buildOutputFilename(item.name, item.outcome.ext);
      const count = usedNames.get(fname) ?? 0;
      usedNames.set(fname, count + 1);
      if (count > 0) {
        const dot = fname.lastIndexOf('.');
        fname = dot >= 0 ? `${fname.slice(0, dot)}-${count}${fname.slice(dot)}` : `${fname}-${count}`;
      }
      zip.file(fname, item.outcome.blob);
    }
    zip.file('savings-report.csv', buildSavingsCsv(items));
    const blob = await zip.generateAsync({ type: 'blob' });
    triggerBlobDownload(blob, 'compressed-images-bundle.zip');
  };

  const downloadCsvOnly = () => {
    if (items.length === 0) return;
    const blob = new Blob([buildSavingsCsv(items)], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, 'savings-report.csv');
  };

  const doneItems = items.filter((it) => it.outcome);
  const totalOrig = doneItems.reduce((acc, it) => acc + it.originalBytes, 0);
  const totalAfter = doneItems.reduce((acc, it) => acc + (it.outcome?.bytes ?? 0), 0);
  const totalSavingsPct = calcSavingsPct(totalOrig, totalAfter);

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/80 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={running || items.length >= MAX_BATCH_COMPRESS_FILES}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            {strings.batchAddBtn}
          </button>
          <span dir="ltr" className="font-mono-tabular text-xs text-[var(--text-secondary)]">
            {items.length}/{MAX_BATCH_COMPRESS_FILES}
          </span>

          <button
            type="button"
            onClick={runBatch}
            disabled={running || items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            {running ? strings.batchRunning : strings.batchRunBtn}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {doneItems.length > 0 && (
            <>
              <button
                type="button"
                onClick={downloadZipWithCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                <Archive className="h-3.5 w-3.5" />
                {strings.downloadZipBtn}
              </button>
              <button
                type="button"
                onClick={downloadCsvOnly}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                {strings.exportCsvBtn}
              </button>
            </>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              disabled={running}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-rose-400 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {strings.batchClearBtn}
            </button>
          )}
        </div>
      </div>

      {limitNotice && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          {strings.batchLimitNotice}
        </p>
      )}

      {/* Summary bar */}
      {doneItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
          <span className="font-semibold text-[var(--text-primary)]">
            {strings.batchTotalSaved}:{' '}
            <strong dir="ltr" className="font-mono-tabular text-emerald-400">
              {formatBytesLtr(Math.max(0, totalOrig - totalAfter))} ({totalSavingsPct >= 0 ? `-${totalSavingsPct}%` : `+${Math.abs(totalSavingsPct)}%`})
            </strong>
          </span>
          <span dir="ltr" className="font-mono-tabular text-[var(--text-secondary)]">
            {formatBytesLtr(totalOrig)} → {formatBytesLtr(totalAfter)}
          </span>
        </div>
      )}

      {/* Empty state */}
      {items.length === 0 ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }}
          className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-6 py-12 text-center"
        >
          <Upload className="h-8 w-8 text-[var(--accent-text)]" />
          <p className="mt-3 text-sm font-bold text-[var(--text-primary)]">{strings.batchEmptyTitle}</p>
          <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">{strings.batchEmptyDesc}</p>
        </div>
      ) : (
        <div className="max-h-[420px] space-y-2 overflow-y-auto pe-1">
          {items.map((item) => {
            const out = item.outcome;
            const pct = out ? calcSavingsPct(item.originalBytes, out.bytes) : 0;
            const isOpen = openOverrideId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/75 p-2.5"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <img
                    src={item.previewUrl}
                    alt={item.name}
                    className="h-10 w-10 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[var(--text-primary)]">{item.name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      <span dir="ltr" className="font-mono-tabular">
                        {formatBytesLtr(item.originalBytes)}
                      </span>
                      {out && (
                        <>
                          <span>→</span>
                          <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                            {formatBytesLtr(out.bytes)}
                          </span>
                          <span
                            dir="ltr"
                            className={`font-mono-tabular font-semibold ${
                              pct >= 0 ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            ({pct >= 0 ? `-${pct}%` : `+${Math.abs(pct)}%`})
                          </span>
                          <span className="rounded border border-[var(--border-subtle)] px-1 py-0.5 text-[10px]">
                            {CODEC_SPECS[out.codec].label}
                          </span>
                          {out.metrics && (
                            <span dir="ltr" className="font-mono-tabular text-[10px]">
                              SSIM {out.metrics.ssim.toFixed(3)}
                            </span>
                          )}
                        </>
                      )}
                      {item.error && <span className="text-rose-400">{item.error}</span>}
                    </div>
                  </div>

                  {/* Status + Actions */}
                  <div className="flex items-center gap-1.5">
                    {item.status === 'queued' && (
                      <span className="rounded-md bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {strings.batchStatusQueued}
                      </span>
                    )}
                    {item.status === 'processing' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--purple-panel)]/40 px-2 py-0.5 text-[10px] text-[var(--accent-text)]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        {strings.batchStatusProcessing}
                      </span>
                    )}
                    {item.status === 'done' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {strings.batchStatusDone}
                      </span>
                    )}
                    {item.status === 'error' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] text-rose-300">
                        <XCircle className="h-3 w-3" />
                        {strings.batchStatusError}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => setOpenOverrideId(isOpen ? null : item.id)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[10px] font-semibold text-[var(--text-primary)]"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      {strings.batchOverrideBtn}
                    </button>

                    {out && (
                      <button
                        type="button"
                        onClick={() => triggerBlobDownload(out.blob, buildOutputFilename(item.name, out.ext))}
                        className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-text)]"
                        aria-label={strings.downloadBtn}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      disabled={running}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-rose-400 disabled:opacity-40"
                      aria-label="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] sm:grid-cols-4">
                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">{strings.codecLabel}</span>
                      <select
                        value={item.override.codec ?? ''}
                        onChange={(e) =>
                          updateOverride(item.id, {
                            codec: (e.target.value || undefined) as CodecId | undefined,
                          })
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      >
                        <option value="">{strings.batchInheritLabel}</option>
                        {ALL_CODECS.map((id) => (
                          <option key={id} value={id}>
                            {CODEC_SPECS[id].label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">{strings.qualityLabel}</span>
                      <input
                        dir="ltr"
                        type="number"
                        min={5}
                        max={100}
                        placeholder={String(baseOptions.quality)}
                        value={item.override.quality ?? ''}
                        onChange={(e) =>
                          updateOverride(item.id, {
                            quality: e.target.value ? Math.max(5, Math.min(100, Number(e.target.value))) : undefined,
                          })
                        }
                        className="font-mono-tabular w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">{strings.maxWidthLabel}</span>
                      <input
                        dir="ltr"
                        type="number"
                        min={0}
                        max={8192}
                        placeholder={baseOptions.maxWidth > 0 ? String(baseOptions.maxWidth) : strings.keepOriginalPlaceholder}
                        value={item.override.maxWidth ?? ''}
                        onChange={(e) =>
                          updateOverride(item.id, {
                            maxWidth: e.target.value ? Math.max(0, Number(e.target.value)) : undefined,
                          })
                        }
                        className="font-mono-tabular w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[var(--text-secondary)]">{strings.targetKbShort}</span>
                      <input
                        dir="ltr"
                        type="number"
                        min={5}
                        max={20000}
                        placeholder={defaultTargetKb ? String(defaultTargetKb) : '—'}
                        value={item.override.targetKb ?? ''}
                        onChange={(e) =>
                          updateOverride(item.id, {
                            targetKb: e.target.value ? Math.max(5, Number(e.target.value)) : undefined,
                          })
                        }
                        className="font-mono-tabular w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                    </label>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
