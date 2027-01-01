import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileBarChart2,
  Loader2,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { formatBytes } from '../../../lib/imageEngine.ts';
import type {
  CompressPdfProConfig,
  CompressPdfProReport,
  PdfColorMode,
  TargetSizePresetId,
} from '../../../lib/compressPdfPro/types.ts';
import { COMPRESS_PDF_PRO_UI } from '../../../i18n/stageI9Strings.ts';
import type { Language } from '../../../types/tools.ts';

interface CompressPdfProPanelProps {
  lang: Language;
  config: CompressPdfProConfig;
  onChange: (next: CompressPdfProConfig) => void;
  onRunPro: () => void;
  isProcessing: boolean;
  report: CompressPdfProReport | null;
  onOpenCompare: () => void;
  hasCompareThumbs: boolean;
}

const TARGET_CHIPS: ReadonlyArray<{ id: TargetSizePresetId; label: string }> = [
  { id: 'none', label: 'OFF' },
  { id: '100kb', label: '100 KB' },
  { id: '500kb', label: '500 KB' },
  { id: '1mb', label: '1 MB' },
  { id: '2mb', label: '2 MB' },
  { id: '5mb', label: '5 MB' },
  { id: 'custom', label: 'CUSTOM' },
];

export const CompressPdfProPanel: React.FC<CompressPdfProPanelProps> = ({
  lang,
  config,
  onChange,
  onRunPro,
  isProcessing,
  report,
  onOpenCompare,
  hasCompareThumbs,
}) => {
  const s = COMPRESS_PDF_PRO_UI[lang] ?? COMPRESS_PDF_PRO_UI.en;
  const isRtl = lang === 'ar' || lang === 'ur';
  const [reportTab, setReportTab] = useState<'page' | 'image'>('page');

  const update = (patch: Partial<CompressPdfProConfig>) => {
    onChange({ ...config, ...patch });
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="rounded-xl border border-[var(--btn-primary)]/35 bg-[var(--purple-panel)]/20 p-4 backdrop-blur-sm space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{s.panelTitle}</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              config.flattenToImages
                ? 'border border-amber-500/40 bg-amber-500/15 text-amber-400'
                : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
            }`}
          >
            {config.flattenToImages ? (
              <AlertTriangle className="h-3 w-3" />
            ) : (
              <ShieldCheck className="h-3 w-3" />
            )}
            <span>{config.flattenToImages ? s.textFlattenedWarn : s.textGuaranteedBadge}</span>
          </span>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
            {s.panelBadge}
          </span>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* DPI / Quality / Color Mode */}
        <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3.5">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label className="font-semibold text-[var(--text-primary)]">{s.dpiLabel}</label>
              <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                {config.targetDpi} DPI
              </span>
            </div>
            <input
              type="range"
              min={72}
              max={300}
              step={6}
              value={config.targetDpi}
              onChange={(e) => update({ targetDpi: Number(e.target.value) })}
              className="w-full accent-[var(--btn-primary)]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label className="font-semibold text-[var(--text-primary)]">{s.qualityLabel}</label>
              <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                {Math.round(config.jpegQuality * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.25}
              max={0.95}
              step={0.05}
              value={config.jpegQuality}
              onChange={(e) => update({ jpegQuality: Number(e.target.value) })}
              className="w-full accent-[var(--btn-primary)]"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">{s.colorModeLabel}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'color', label: s.modeColor },
                  { id: 'grayscale', label: s.modeGray },
                  { id: 'mono-threshold', label: s.modeMono },
                ] as ReadonlyArray<{ id: PdfColorMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => update({ colorMode: m.id })}
                  className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                    config.colorMode === m.id
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {config.colorMode === 'mono-threshold' && (
              <div>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-[var(--text-secondary)]">{s.monoThresholdLabel}</span>
                  <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {config.monoThreshold}
                  </span>
                </div>
                <input
                  type="range"
                  min={80}
                  max={220}
                  step={5}
                  value={config.monoThreshold}
                  onChange={(e) => update({ monoThreshold: Number(e.target.value) })}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            )}
          </div>
        </div>

        {/* Target-Size Mode & Hygiene Toggles */}
        <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3.5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Target className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                {s.targetSizeLabel}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">{s.maxPassesNote}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {TARGET_CHIPS.map((chip) => {
                const label =
                  chip.id === 'none'
                    ? s.targetOff
                    : chip.id === 'custom'
                      ? s.targetCustom
                      : chip.label;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    dir={chip.id === 'none' || chip.id === 'custom' ? undefined : 'ltr'}
                    onClick={() => update({ targetSizePreset: chip.id })}
                    className={`min-h-[30px] rounded-md border px-2.5 text-[11px] font-bold transition-colors ${
                      config.targetSizePreset === chip.id
                        ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            {config.targetSizePreset === 'custom' && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={20}
                  max={50000}
                  dir="ltr"
                  value={config.customTargetKb}
                  onChange={(e) =>
                    update({ customTargetKb: Math.max(20, Number(e.target.value) || 500) })
                  }
                  className="min-h-[34px] w-32 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 font-mono-tabular text-xs text-[var(--text-primary)]"
                />
                <span dir="ltr" className="font-mono-tabular text-xs font-semibold text-[var(--text-secondary)]">
                  KB
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={config.stripMetadata}
                onChange={(e) => update({ stripMetadata: e.target.checked })}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
              <span>{s.stripMetadata}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={config.stripThumbnails}
                onChange={(e) => update({ stripThumbnails: e.target.checked })}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
              <span>{s.stripThumbnails}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={config.dedupeStreams}
                onChange={(e) => update({ dedupeStreams: e.target.checked })}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
              <span>{s.dedupeStreams}</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-amber-400">
              <input
                type="checkbox"
                checked={config.flattenToImages}
                onChange={(e) => update({ flattenToImages: e.target.checked })}
                className="h-4 w-4 accent-amber-500"
              />
              <span>{s.flattenToggle}</span>
            </label>
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--text-secondary)]">{s.batchCapNote}</span>
        <div className="flex flex-wrap items-center gap-2">
          {hasCompareThumbs && (
            <button
              type="button"
              onClick={onOpenCompare}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
            >
              <Eye className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.compareBtn}</span>
            </button>
          )}
          <button
            type="button"
            disabled={isProcessing}
            onClick={onRunPro}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-4 text-xs font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50"
          >
            {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
            <span>{s.runProBtn}</span>
          </button>
        </div>
      </div>

      {/* Target Search Status & Attempts */}
      {report && report.targetBytes !== null && (
        <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div
            className={`flex items-center gap-2 text-xs font-bold ${
              report.targetMet ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {report.targetMet ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="h-4 w-4 shrink-0" />
            )}
            <span>
              {report.targetMet ? s.targetMetLabel : s.targetUnreachableLabel}{' '}
              <span dir="ltr" className="font-mono-tabular">
                ({formatBytes(report.outputBytes)} / {formatBytes(report.targetBytes)})
              </span>
            </span>
          </div>
          {report.attempts.length > 0 && (
            <div>
              <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                {s.attemptsTitle}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {report.attempts.map((a) => (
                  <span
                    key={a.pass}
                    dir="ltr"
                    className={`rounded border px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                      a.metTarget
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    #{a.pass}: {a.dpi}dpi · {Math.round(a.quality * 100)}% → {formatBytes(a.outputBytes)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Per-Page & Per-Image Savings Report */}
      {report && (
        <div className="space-y-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <FileBarChart2 className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{s.statsTitle}</span>
            </h4>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setReportTab('page')}
                className={`min-h-[28px] rounded px-2.5 text-[11px] font-bold ${
                  reportTab === 'page'
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                {s.perPageTab} ({report.pageStats.length})
              </button>
              <button
                type="button"
                onClick={() => setReportTab('image')}
                className={`min-h-[28px] rounded px-2.5 text-[11px] font-bold ${
                  reportTab === 'image'
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                {s.perImageTab} ({report.imageStats.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5">
              <span className="text-[var(--text-secondary)]">{s.imagesStat}</span>
              <div dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {report.imagesCompressed} / {report.imagesInspected}
              </div>
            </div>
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5">
              <span className="text-[var(--text-secondary)]">{s.dedupeStat}</span>
              <div dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {report.dedupedImagesCount + report.dedupedFontsCount}
              </div>
            </div>
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5">
              <span className="text-[var(--text-secondary)]">{s.thumbnailsStat}</span>
              <div dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                {report.thumbnailsStripped}
              </div>
            </div>
            <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5">
              <span className="text-[var(--text-secondary)]">{s.metadataStat}</span>
              <div className="font-bold text-emerald-400">
                {report.metadataStripped ? '✓' : '—'}
              </div>
            </div>
          </div>

          {reportTab === 'page' ? (
            <div className="max-h-48 overflow-auto">
              <table className="w-full text-[11px]">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-1.5 text-start font-semibold">{s.colPage}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colImages}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colBefore}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colAfter}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colSaved}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colText}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {report.pageStats.map((p) => (
                    <tr key={p.pageNumber}>
                      <td dir="ltr" className="py-1.5 font-mono-tabular font-bold text-[var(--text-primary)]">
                        #{p.pageNumber}
                      </td>
                      <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-secondary)]">
                        {p.imageCount}
                      </td>
                      <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-secondary)]">
                        {formatBytes(p.imageBytesBefore)}
                      </td>
                      <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-primary)]">
                        {formatBytes(p.imageBytesAfter)}
                      </td>
                      <td
                        dir="ltr"
                        className={`py-1.5 font-mono-tabular font-bold ${
                          p.savedBytes > 0 ? 'text-emerald-400' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {p.savedBytes > 0 ? `-${p.savedPercent}%` : '0%'}
                      </td>
                      <td className="py-1.5 font-semibold">
                        {p.hasSelectableText ? (
                          <span className="text-emerald-400">✓</span>
                        ) : (
                          <span className="text-[var(--text-secondary)]">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="max-h-48 overflow-auto">
              <table className="w-full text-[11px]">
                <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-1.5 text-start font-semibold">{s.colPage}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colDims}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colBefore}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colAfter}</th>
                    <th className="py-1.5 text-start font-semibold">{s.colStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/60">
                  {report.imageStats.map((img) => {
                    const statusLabel =
                      img.status === 'compressed'
                        ? s.statusCompressed
                        : img.status === 'skipped-larger'
                          ? s.statusSkippedLarger
                          : img.status === 'skipped-small'
                            ? s.statusSkippedSmall
                            : s.statusSkippedUnsupported;
                    return (
                      <tr key={img.refKey}>
                        <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-primary)]">
                          {img.pageNumbers.length > 0 ? `#${img.pageNumbers.join(',')}` : '—'}
                        </td>
                        <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-secondary)]">
                          {img.origWidth}×{img.origHeight} → {img.newWidth}×{img.newHeight}
                        </td>
                        <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-secondary)]">
                          {formatBytes(img.originalBytes)}
                        </td>
                        <td dir="ltr" className="py-1.5 font-mono-tabular text-[var(--text-primary)]">
                          {formatBytes(img.newBytes)}
                        </td>
                        <td
                          className={`py-1.5 font-semibold ${
                            img.status === 'compressed'
                              ? 'text-emerald-400'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {statusLabel}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
