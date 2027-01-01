import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { ImageUpscalerProUiStrings } from '../../../i18n/stageI9Strings.ts';
import { formatBytes } from '../../../lib/upscalerPro/modelLoader.ts';
import { exportFormatToExt } from '../../../lib/upscalerPro/batchQueue.ts';
import { MAX_BATCH_UPSCALE_FILES, type BatchUpscaleItem, type UpscaleExportFormat } from '../../../lib/upscalerPro/types.ts';

interface UpscaleBatchPanelProps {
  isRtl: boolean;
  ui: ImageUpscalerProUiStrings;
  items: BatchUpscaleItem[];
  isRunning: boolean;
  exportFormat: UpscaleExportFormat;
  onAddFiles: (files: FileList | File[]) => void;
  onStart: () => void;
  onCancel: () => void;
  onClear: () => void;
  onRemoveItem: (id: string) => void;
  onRetryItem: (id: string) => void;
  onDownloadZip: () => void;
}

export function UpscaleBatchPanel({
  isRtl,
  ui,
  items,
  isRunning,
  exportFormat,
  onAddFiles,
  onStart,
  onCancel,
  onClear,
  onRemoveItem,
  onRetryItem,
  onDownloadZip,
}: UpscaleBatchPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const doneCount = items.filter((i) => i.status === 'done').length;
  const queuedOrErrCount = items.filter((i) => i.status === 'queued' || i.status === 'error').length;
  const canAddMore = items.length < MAX_BATCH_UPSCALE_FILES;

  const handleDownloadOne = (item: BatchUpscaleItem) => {
    if (!item.resultUrl) return;
    const ext = exportFormatToExt(exportFormat);
    const base = item.name.replace(/\.[^.]+$/, '') || 'image';
    const a = document.createElement('a');
    a.href = item.resultUrl;
    a.download = `${base}-upscaled.${ext}`;
    a.click();
  };

  const statusBadge = (item: BatchUpscaleItem) => {
    if (item.status === 'done') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          {ui.batchStatusDone}
        </span>
      );
    }
    if (item.status === 'processing') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300">
          <Loader2 className="h-3 w-3 animate-spin" />
          {ui.batchStatusProcessing} {item.progress}%
        </span>
      );
    }
    if (item.status === 'error') {
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-3 w-3" />
          {ui.batchStatusError}
        </span>
      );
    }
    return (
      <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
        {ui.batchStatusQueued}
      </span>
    );
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (!canAddMore) return;
    if (e.dataTransfer.files?.length) onAddFiles(e.dataTransfer.files);
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      {/* Header & actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div>
          <h3 className="text-base font-bold text-[var(--text-primary)]">{ui.batchTitle}</h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{ui.batchHint}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={!canAddMore || isRunning}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-1.5 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-45"
          >
            <Upload className="h-3.5 w-3.5" />
            {ui.batchAddBtn} ({items.length}/{MAX_BATCH_UPSCALE_FILES})
          </button>

          {!isRunning ? (
            <button
              type="button"
              onClick={onStart}
              disabled={queuedOrErrCount === 0}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-1.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5" />
              {ui.batchStartBtn}
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700"
            >
              <Square className="h-3.5 w-3.5" />
              {ui.batchCancelBtn}
            </button>
          )}

          <button
            type="button"
            onClick={onDownloadZip}
            disabled={doneCount === 0 || isRunning}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            {ui.batchZipBtn} ({doneCount})
          </button>

          {items.length > 0 && !isRunning && (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {ui.batchClearBtn}
            </button>
          )}
        </div>
      </div>

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (canAddMore) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => canAddMore && !isRunning && inputRef.current?.click()}
        className={`flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition ${
          dragging
            ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/5'
            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--btn-primary)]'
        } ${!canAddMore || isRunning ? 'cursor-default opacity-70' : ''}`}
      >
        <Upload className="h-6 w-6 text-[var(--accent-text)]" />
        <p className="mt-2 text-sm font-bold text-[var(--text-primary)]">{ui.batchAddBtn}</p>
        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{ui.batchMaxNotice}</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/avif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) onAddFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Queue list */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-start gap-2.5">
                <img
                  src={item.resultUrl ?? item.previewUrl}
                  alt={item.name}
                  className="h-14 w-14 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-1">
                    <p className="truncate text-xs font-bold text-[var(--text-primary)]" title={item.name}>
                      {item.name}
                    </p>
                    {!isRunning && (
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.id)}
                        className="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                        aria-label={ui.closeBtn}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {statusBadge(item)}
                  {item.status === 'done' && (
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      {item.outWidth}×{item.outHeight} px · {formatBytes(item.outBytes)}
                    </p>
                  )}
                  {item.error && (
                    <p className="truncate text-[10px] text-rose-600 dark:text-rose-300" title={item.error}>
                      {item.error}
                    </p>
                  )}
                </div>
              </div>

              {item.status === 'processing' && (
                <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full rounded-full bg-[var(--btn-primary)] transition-all duration-150"
                    style={{ width: `${item.progress}%` }}
                  />
                </div>
              )}

              {(item.status === 'done' || item.status === 'error') && !isRunning && (
                <div className="flex items-center justify-end gap-1.5 pt-0.5">
                  {item.status === 'error' && (
                    <button
                      type="button"
                      onClick={() => onRetryItem(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      {ui.batchRetryBtn}
                    </button>
                  )}
                  {item.status === 'done' && item.resultUrl && (
                    <button
                      type="button"
                      onClick={() => handleDownloadOne(item)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-600/25 dark:text-emerald-300"
                    >
                      <Download className="h-3 w-3" />
                      {exportFormatToExt(exportFormat).toUpperCase()}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
