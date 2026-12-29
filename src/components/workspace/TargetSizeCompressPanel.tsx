import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Download, Loader2, Target, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { formatBytes, type ExportFormat } from '../../lib/imageEngine.ts';
import {
  TARGET_KB_PRESETS,
  compressCanvasToTargetSize,
  type CompressTargetMime,
  type TargetSizeCompressResult,
} from '../../lib/targetSizeCompress.ts';
import { TARGET_SIZE_COMPRESS_UI } from '../../i18n/targetSizeAndPassportStrings.ts';

interface TargetSizeCompressPanelProps {
  exportFormat: ExportFormat;
  sourceName: string;
  renderCanvas: () => HTMLCanvasElement | null;
  onFormatAutoSwitch: (fmt: CompressTargetMime) => void;
  onQualityMatched: (quality: number, actualBytes: number) => void;
  onClearTarget?: () => void;
  invalidateKey?: string;
}

export function TargetSizeCompressPanel({
  exportFormat,
  sourceName,
  renderCanvas,
  onFormatAutoSwitch,
  onQualityMatched,
  onClearTarget,
  invalidateKey,
}: TargetSizeCompressPanelProps) {
  const { lang } = useApp();
  const ui = TARGET_SIZE_COMPRESS_UI[lang];

  const [selectedKb, setSelectedKb] = useState<number | null>(null);
  const [customKb, setCustomKb] = useState<string>('100');
  const [allowDownscale, setAllowDownscale] = useState<boolean>(true);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [switchedFromPng, setSwitchedFromPng] = useState<boolean>(false);
  const [result, setResult] = useState<TargetSizeCompressResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setResult(null);
    setSelectedKb(null);
    setSwitchedFromPng(false);
  }, [invalidateKey]);

  const runTargetCompression = async (targetKb: number) => {
    const safeKb = Math.max(5, Math.min(20000, Math.round(targetKb)));
    const canvas = renderCanvas();
    if (!canvas) return;

    let mime: CompressTargetMime;
    if (exportFormat === 'image/png') {
      mime = 'image/webp';
      setSwitchedFromPng(true);
      onFormatAutoSwitch('image/webp');
    } else {
      mime = exportFormat;
      setSwitchedFromPng(false);
    }

    setSelectedKb(safeKb);
    setCustomKb(String(safeKb));
    setErrorMsg(null);
    setIsRunning(true);
    try {
      const compressed = await compressCanvasToTargetSize(canvas, mime, safeKb, {
        allowDownscale,
        maxIterations: 10,
      });
      setResult(compressed);
      onQualityMatched(compressed.quality, compressed.bytes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Compression failed');
      setResult(null);
    } finally {
      setIsRunning(false);
    }
  };

  const handleDownloadExact = () => {
    if (!result) return;
    const ext = result.mimeType === 'image/jpeg' ? 'jpg' : 'webp';
    const kbLabel = Math.round(result.targetBytes / 1024);
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName || 'image'}-${kbLabel}kb.${ext}`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleClear = () => {
    setSelectedKb(null);
    setResult(null);
    setSwitchedFromPng(false);
    setErrorMsg(null);
    onClearTarget?.();
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--purple-panel)] text-[var(--accent-text)]">
            <Target className="h-4 w-4" />
          </span>
          <div>
            <h4 className="text-xs font-bold text-[var(--text-primary)]">{ui.heading}</h4>
            <p className="text-[11px] leading-snug text-[var(--text-secondary)]">{ui.subtitle}</p>
          </div>
        </div>
        {(result || selectedKb !== null) && (
          <button
            type="button"
            onClick={handleClear}
            title={ui.clearTargetBtn}
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* One-click KB presets */}
      <div className="grid grid-cols-4 gap-1.5">
        {TARGET_KB_PRESETS.map((kb) => {
          const active = selectedKb === kb;
          return (
            <button
              key={kb}
              type="button"
              disabled={isRunning}
              onClick={() => void runTargetCompression(kb)}
              className={`min-h-[36px] rounded-lg border px-1.5 text-xs font-bold font-mono-tabular transition cursor-pointer disabled:opacity-60 ${
                active
                  ? 'border-transparent brand-gradient text-white shadow-sm'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]'
              }`}
            >
              {kb} {ui.kbUnit}
            </button>
          );
        })}
      </div>

      {/* Custom KB input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const parsed = Number(customKb);
          if (Number.isFinite(parsed) && parsed >= 5) {
            void runTargetCompression(parsed);
          }
        }}
        className="flex items-end gap-2"
      >
        <div className="flex-1">
          <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
            {ui.customLabel}
          </label>
          <input
            type="number"
            min={5}
            max={20000}
            step={5}
            value={customKb}
            onChange={(e) => setCustomKb(e.target.value)}
            className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-mono-tabular text-[var(--text-primary)]"
          />
        </div>
        <button
          type="submit"
          disabled={isRunning}
          className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg brand-gradient px-3.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60"
        >
          {isRunning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Target className="h-3.5 w-3.5" />}
          <span>{isRunning ? ui.compressingLabel : ui.applyBtn}</span>
        </button>
      </form>

      <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] cursor-pointer">
        <input
          type="checkbox"
          checked={allowDownscale}
          onChange={(e) => setAllowDownscale(e.target.checked)}
          className="accent-[#C209C1]"
        />
        <span>{ui.allowDownscaleLabel}</span>
      </label>

      {switchedFromPng && (
        <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-600 dark:text-amber-300">
          {ui.pngAutoSwitchHint}
        </p>
      )}

      {errorMsg && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-300">
          {errorMsg}
        </p>
      )}

      {result && (
        <div
          className={`space-y-2.5 rounded-lg border p-3 ${
            result.metTarget
              ? 'border-emerald-500/30 bg-emerald-500/10'
              : 'border-amber-500/30 bg-amber-500/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span
              className={`inline-flex items-center gap-1.5 ${
                result.metTarget ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'
              }`}
            >
              {result.metTarget ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{result.metTarget ? ui.resultAchieved : ui.resultClosest}</span>
            </span>
            <span className="font-mono-tabular text-[var(--text-primary)]">
              {formatBytes(result.bytes)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] text-[var(--text-secondary)]">
            <div>
              <span className="block opacity-80">{ui.targetLabel}</span>
              <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {Math.round(result.targetBytes / 1024)} {ui.kbUnit}
              </span>
            </div>
            <div>
              <span className="block opacity-80">{ui.qualityFoundLabel}</span>
              <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {Math.round(result.quality * 100)}%
              </span>
            </div>
            <div>
              <span className="block opacity-80">{ui.dimensionsLabel}</span>
              <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {result.width}×{result.height}
                {result.scaled ? ` (${ui.scaledNote})` : ''}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadExact}
            className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-lg brand-gradient px-3 text-xs font-bold text-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {ui.downloadExactBtn} ({formatBytes(result.bytes)})
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
