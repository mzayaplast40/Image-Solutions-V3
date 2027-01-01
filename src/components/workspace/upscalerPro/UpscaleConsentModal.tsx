import { AlertTriangle, CheckCircle2, Cpu, Download, HardDrive, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import type { ImageUpscalerProUiStrings } from '../../../i18n/stageI9Strings.ts';
import { formatBytes, type DownloadModelProgress, type UpscaleModelProbe } from '../../../lib/upscalerPro/modelLoader.ts';
import type { ModelSpec } from '../../../lib/upscalerPro/types.ts';

interface UpscaleConsentModalProps {
  open: boolean;
  isRtl: boolean;
  ui: ImageUpscalerProUiStrings;
  spec: ModelSpec;
  probe: UpscaleModelProbe | null;
  status: 'idle' | 'downloading' | 'initializing' | 'missing' | 'error';
  progress: DownloadModelProgress | null;
  errorMsg: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  onUseLight: () => void;
  onClearCache: () => void;
}

export function UpscaleConsentModal({
  open,
  isRtl,
  ui,
  spec,
  probe,
  status,
  progress,
  errorMsg,
  onConfirm,
  onCancel,
  onUseLight,
  onClearCache,
}: UpscaleConsentModalProps) {
  if (!open) return null;

  const isMissing = status === 'missing' || probe?.state === 'missing';
  const isCached = probe?.state === 'cached';
  const isBusy = status === 'downloading' || status === 'initializing';
  const sizeLabel =
    probe && 'sizeBytes' in probe && probe.sizeBytes && probe.sizeBytes > 0
      ? formatBytes(probe.sizeBytes)
      : spec.estimatedSizeLabel;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isMissing ? ui.consentMissingTitle : ui.consentTitle}
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-6 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                isMissing
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'bg-[var(--btn-primary)]/15 text-[var(--accent-text)]'
              }`}
            >
              {isMissing ? <AlertTriangle className="h-5 w-5" /> : <Cpu className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {isMissing ? ui.consentMissingTitle : ui.consentTitle}
              </h3>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {spec.displayName} · {ui.consentLicense}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label={ui.closeBtn}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          {isMissing ? ui.consentMissingBody : ui.consentBody}
        </p>

        {/* Metadata card */}
        <div className="mt-4 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <HardDrive className="h-3.5 w-3.5" />
              {ui.consentSize}
            </span>
            <span className="font-bold text-[var(--text-primary)]">{sizeLabel}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              {ui.consentOrigin}
            </span>
            <code className="max-w-[60%] truncate rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
              {spec.modelUrl}
            </code>
          </div>
          <p className="border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-secondary)]">
            {ui.consentPrecisionNote}
          </p>
        </div>

        {/* Required model files when missing */}
        {isMissing && (
          <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
            <ul className="space-y-1 font-mono text-[11px] text-amber-800 dark:text-amber-200">
              {spec.requiredFiles.map((file) => (
                <li key={file} className="break-all">
                  • {file}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Download / Init progress */}
        {isBusy && (
          <div className="mt-4 space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
                {status === 'initializing' ? ui.consentInitializing : ui.consentDownloading}
              </span>
              {progress && <span>{progress.percent}%</span>}
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--btn-primary)] transition-all duration-150"
                style={{ width: `${status === 'initializing' ? 100 : progress?.percent ?? 15}%` }}
              />
            </div>
            {progress && status === 'downloading' && (
              <div className="text-end text-[11px] text-[var(--text-secondary)]">
                {formatBytes(progress.loadedBytes)}
                {progress.totalBytes ? ` / ${formatBytes(progress.totalBytes)}` : ''}
              </div>
            )}
          </div>
        )}

        {errorMsg && !isMissing && (
          <div className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        {isCached && !isBusy && !isMissing && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4" />
              {ui.cachedBadge}
            </span>
            <button
              type="button"
              onClick={onClearCache}
              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-80"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {ui.consentClearCache}
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {!isBusy && (
            <button
              type="button"
              onClick={onUseLight}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              {ui.consentUseLightBtn}
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            {ui.consentCancelBtn}
          </button>
          {!isMissing && !isBusy && (
            <button
              type="button"
              onClick={onConfirm}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:opacity-95"
            >
              <Download className="h-3.5 w-3.5" />
              {ui.consentDownloadBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
