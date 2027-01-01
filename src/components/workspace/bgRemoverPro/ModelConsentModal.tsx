import { AlertTriangle, CheckCircle2, Cpu, Download, HardDrive, Loader2, ShieldCheck, Trash2, X } from 'lucide-react';
import type { AiBgRemoverProUiStrings } from '../../../i18n/aiBgRemoverStrings.ts';
import type { DownloadModelProgress, ModelProbeStatus } from '../../../lib/bgRemoverPro/modelLoader.ts';
import { formatBytesCompact } from '../../../lib/bgRemoverPro/modelLoader.ts';
import { BIREFNET_MODEL_CONFIG } from '../../../lib/bgRemoverPro/types.ts';

interface ModelConsentModalProps {
  open: boolean;
  isRtl: boolean;
  ui: AiBgRemoverProUiStrings;
  probe: ModelProbeStatus | null;
  phase: 'idle' | 'downloading' | 'initializing' | 'missing' | 'error';
  progress: DownloadModelProgress | null;
  errorText: string | null;
  onConfirmDownload: () => void;
  onCancel: () => void;
  onUseFast: () => void;
  onClearCache: () => void;
}

export function ModelConsentModal({
  open,
  isRtl,
  ui,
  probe,
  phase,
  progress,
  errorText,
  onConfirmDownload,
  onCancel,
  onUseFast,
  onClearCache,
}: ModelConsentModalProps) {
  if (!open) return null;

  const isBusy = phase === 'downloading' || phase === 'initializing';
  const isCached = probe?.state === 'cached';
  const exactSize =
    probe?.state === 'cached' && probe.sizeBytes > 0
      ? formatBytesCompact(probe.sizeBytes)
      : probe?.state === 'available' && probe.sizeBytes
      ? formatBytesCompact(probe.sizeBytes)
      : BIREFNET_MODEL_CONFIG.estimatedSizeLabel;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-labelledby="bg-model-consent-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onCancel();
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
              <Cpu className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3
                id="bg-model-consent-title"
                className="text-sm font-bold text-[var(--text-primary)]"
              >
                {phase === 'missing' ? ui.consentMissingTitle : ui.consentTitle}
              </h3>
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                {BIREFNET_MODEL_CONFIG.displayName} · {ui.consentLicense}
              </p>
            </div>
          </div>
          {!isBusy && (
            <button
              type="button"
              onClick={onCancel}
              aria-label={ui.consentCancelBtn}
              className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="space-y-4 px-5 py-4 text-xs">
          {phase === 'missing' ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="leading-relaxed">{ui.consentMissingBody}</p>
              </div>
              <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                {BIREFNET_MODEL_CONFIG.requiredFiles.map((filePath) => (
                  <code
                    key={filePath}
                    dir="ltr"
                    className="block rounded-md bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]"
                  >
                    {filePath}
                  </code>
                ))}
              </div>
            </div>
          ) : (
            <>
              <p className="leading-relaxed text-[var(--text-secondary)]">
                {ui.consentBody}
              </p>

              <div className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <HardDrive className="h-3.5 w-3.5" />
                    {ui.consentSize}
                  </span>
                  <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {exactSize}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                    {ui.consentOrigin}
                  </span>
                  <code dir="ltr" className="truncate font-mono text-[10px] font-semibold text-[var(--accent-text)]">
                    {BIREFNET_MODEL_CONFIG.modelUrl}
                  </code>
                </div>
                {isCached && (
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span className="font-semibold">{ui.modelCachedBadge}</span>
                    </span>
                    <button
                      type="button"
                      onClick={onClearCache}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      {ui.consentClearCache}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {isBusy && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-primary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
                  {phase === 'downloading' ? ui.consentDownloading : ui.consentInitializing}
                </span>
                {progress && (
                  <span dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">
                    {progress.percent}%
                  </span>
                )}
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className="h-full rounded-full brand-gradient transition-all duration-150"
                  style={{ width: `${phase === 'initializing' ? 100 : progress?.percent ?? 10}%` }}
                />
              </div>
              {progress && progress.totalBytes && (
                <div dir="ltr" className="text-end font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                  {formatBytesCompact(progress.loadedBytes)} / {formatBytesCompact(progress.totalBytes)}
                </div>
              )}
            </div>
          )}

          {phase === 'error' && errorText && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] font-medium text-rose-600 dark:text-rose-300">
              {errorText}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-5 py-3">
          {isBusy ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              {ui.consentCancelBtn}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onUseFast}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                {ui.consentUseFastBtn}
              </button>
              {phase !== 'missing' && (
                <button
                  type="button"
                  onClick={onConfirmDownload}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg brand-gradient px-3.5 text-xs font-bold text-white hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{ui.consentDownloadBtn}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
