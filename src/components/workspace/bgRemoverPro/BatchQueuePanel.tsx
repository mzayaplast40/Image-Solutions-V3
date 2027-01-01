import { useRef } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { AiBgRemoverProUiStrings } from '../../../i18n/aiBgRemoverStrings.ts';
import type { BatchItem, ExportFormat, ExportScale } from '../../../lib/bgRemoverPro/types.ts';
import { MAX_BATCH_FILES } from '../../../lib/bgRemoverPro/batchQueue.ts';

interface BatchQueuePanelProps {
  ui: AiBgRemoverProUiStrings;
  items: BatchItem[];
  isRunning: boolean;
  isZipping: boolean;
  exportFormat: ExportFormat;
  exportScale: ExportScale;
  onAddFiles: (files: FileList | File[]) => void;
  onStart: () => void;
  onCancel: () => void;
  onClear: () => void;
  onRemoveItem: (id: string) => void;
  onRetryItem: (id: string) => void;
  onDownloadZip: () => void;
}

export function BatchQueuePanel({
  ui,
  items,
  isRunning,
  isZipping,
  exportFormat,
  exportScale,
  onAddFiles,
  onStart,
  onCancel,
  onClear,
  onRemoveItem,
  onRetryItem,
  onDownloadZip,
}: BatchQueuePanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const doneCount = items.filter((i) => i.status === 'done').length;
  const queuedOrErrorCount = items.filter((i) => i.status === 'queued' || i.status === 'error').length;
  const remainingSlots = Math.max(0, MAX_BATCH_FILES - items.length);

  return (
    <div className="space-y-3 text-xs">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/*,.heic,.heif,.avif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[var(--text-primary)]">{ui.batchTitle}</span>
          <span dir="ltr" className="font-mono-tabular text-[11px] font-bold text-[var(--accent-text)]">
            {items.length}/{MAX_BATCH_FILES}
          </span>
        </div>
        <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
          {ui.batchHint}
        </p>
      </div>

      {/* Add / Drop zone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onAddFiles(e.dataTransfer.files);
          }
        }}
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
      >
        <button
          type="button"
          disabled={remainingSlots === 0 || isRunning}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--accent-text)]" />
          <span>{ui.batchAddBtn}</span>
        </button>
        <span dir="ltr" className="font-mono-tabular text-[10px] font-semibold text-[var(--text-secondary)]">
          {exportFormat.toUpperCase()} · {exportScale}×
        </span>
      </div>

      {items.length >= MAX_BATCH_FILES && (
        <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
          {ui.batchMaxNotice}
        </p>
      )}

      {/* Action buttons */}
      {items.length > 0 && (
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/12 px-2.5 text-[11px] font-bold text-rose-600 dark:text-rose-300"
            >
              <Square className="h-3 w-3" />
              <span>{ui.batchCancelBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={queuedOrErrorCount === 0}
              onClick={onStart}
              className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg brand-gradient px-2.5 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-40"
            >
              <Play className="h-3 w-3" />
              <span>{ui.batchStartBtn}</span>
            </button>
          )}

          <button
            type="button"
            disabled={doneCount === 0 || isZipping}
            onClick={onDownloadZip}
            className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-40"
          >
            {isZipping ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}
            <span>{ui.batchZipBtn}</span>
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={onClear}
            className="col-span-2 inline-flex min-h-[34px] items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-rose-500 disabled:opacity-40 sm:col-span-1"
          >
            <Trash2 className="h-3 w-3" />
            <span>{ui.batchClearBtn}</span>
          </button>
        </div>
      )}

      {/* Overall progress bar */}
      {items.length > 0 && (
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-semibold text-[var(--text-secondary)]">
            <span>{ui.batchProgressLabel}</span>
            <span dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
              {doneCount} / {items.length}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-page)]">
            <div
              className="h-full rounded-full brand-gradient transition-all duration-200"
              style={{ width: `${Math.round((doneCount / items.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Queue list */}
      {items.length > 0 && (
        <div className="max-h-[290px] space-y-1.5 overflow-y-auto pe-1">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2"
            >
              <img
                src={item.resultUrl ?? item.previewUrl}
                alt={item.name}
                className="h-10 w-10 shrink-0 rounded-lg border border-[var(--border-subtle)] bg-slate-200/40 object-cover dark:bg-slate-800/50"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                  {item.name}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px]">
                  {item.status === 'queued' && (
                    <span className="text-[var(--text-secondary)]">{ui.batchStatusQueued}</span>
                  )}
                  {item.status === 'processing' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)]">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      {ui.batchStatusProcessing} {item.progress}%
                    </span>
                  )}
                  {item.status === 'done' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      {ui.batchStatusDone}
                      {item.width > 0 && (
                        <span dir="ltr" className="font-mono-tabular text-[var(--text-secondary)]">
                          · {item.width}×{item.height}
                        </span>
                      )}
                    </span>
                  )}
                  {item.status === 'error' && (
                    <span className="inline-flex items-center gap-1 truncate font-semibold text-rose-500">
                      <AlertCircle className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{item.error ?? ui.batchStatusError}</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {item.status === 'error' && !isRunning && (
                  <button
                    type="button"
                    onClick={() => onRetryItem(item.id)}
                    aria-label={ui.batchRetryBtn}
                    title={ui.batchRetryBtn}
                    className="rounded-md p-1 text-[var(--accent-text)] hover:bg-[var(--bg-elevated)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                )}
                {item.status === 'done' && item.resultUrl && (
                  <a
                    href={item.resultUrl}
                    download={`${item.name.replace(/\.[^.]+$/, '')}-cutout.${exportFormat === 'mask' ? 'png' : exportFormat}`}
                    aria-label={ui.downloadBtn}
                    className="rounded-md p-1 text-emerald-600 hover:bg-[var(--bg-elevated)] dark:text-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>
                )}
                {!isRunning && (
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    aria-label="Remove"
                    className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
