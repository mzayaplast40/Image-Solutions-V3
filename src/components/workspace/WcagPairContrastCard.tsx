import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, ShieldAlert, XCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { COLOR_EXTRACTOR_UPGRADE_UI } from '../../i18n/colorExtractorUpgradeStrings.ts';
import {
  computeWcagContrast,
  evaluateWcagContrast,
  pickBackgroundAndAccentIndices,
  type WcagLevel,
} from '../../lib/colorExtractorEngine.ts';

export interface ContrastSwatchItem {
  hex: string;
  rgb: { r: number; g: number; b: number };
}

interface WcagPairContrastCardProps {
  swatches: ContrastSwatchItem[];
}

function getLevelBadgeStyles(level: WcagLevel): string {
  switch (level) {
    case 'AAA':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300';
    case 'AA':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300';
    case 'AA-LARGE':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300';
    default:
      return 'border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300';
  }
}

export function WcagPairContrastCard({ swatches }: WcagPairContrastCardProps) {
  const { lang } = useApp();
  const ui = COLOR_EXTRACTOR_UPGRADE_UI[lang];

  const signature = useMemo(() => swatches.map((s) => s.hex).join('|'), [swatches]);
  const [bgIdx, setBgIdx] = useState(0);
  const [accentIdx, setAccentIdx] = useState(1);

  useEffect(() => {
    const auto = pickBackgroundAndAccentIndices(swatches);
    setBgIdx(auto.bgIdx);
    setAccentIdx(auto.accentIdx);
  }, [signature, swatches]);

  if (swatches.length < 2) return null;

  const safeBgIdx = Math.min(bgIdx, swatches.length - 1);
  const safeAccentIdx = Math.min(accentIdx, swatches.length - 1);
  const bg = swatches[safeBgIdx];
  const accent = swatches[safeAccentIdx];

  const rawRatio = computeWcagContrast(bg.rgb, accent.rgb);
  const evalResult = evaluateWcagContrast(rawRatio);

  const badgeLabel =
    evalResult.level === 'AAA'
      ? ui.levelAAA
      : evalResult.level === 'AA'
      ? ui.levelAA
      : evalResult.level === 'AA-LARGE'
      ? ui.levelAALarge
      : ui.levelFail;

  const StatusIcon =
    evalResult.level === 'AAA' || evalResult.level === 'AA'
      ? CheckCircle2
      : evalResult.level === 'AA-LARGE'
      ? ShieldAlert
      : XCircle;

  const handleSwap = () => {
    setBgIdx(safeAccentIdx);
    setAccentIdx(safeBgIdx);
  };

  return (
    <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/90 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-xs font-bold text-[var(--text-primary)]">
            {ui.contrastSectionTitle}
          </h4>
          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
            {ui.contrastSubtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${getLevelBadgeStyles(
              evalResult.level
            )}`}
          >
            <StatusIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="font-mono-tabular">{evalResult.ratio.toFixed(2)}:1</span>
            <span>·</span>
            <span>{badgeLabel}</span>
          </span>
          <button
            type="button"
            onClick={handleSwap}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
          >
            <ArrowLeftRight className="h-3 w-3 text-[var(--accent-text)]" />
            <span>{ui.swapPairLabel}</span>
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-center">
        {/* Live Preview */}
        <div
          className="flex min-h-[68px] items-center gap-3 rounded-lg border border-black/15 px-3.5 py-2.5 sm:col-span-5"
          style={{ backgroundColor: bg.hex, color: accent.hex }}
        >
          <span className="text-2xl font-extrabold leading-none tracking-tight">
            {ui.sampleHeading}
          </span>
          <span className="text-xs font-semibold leading-snug">
            {ui.sampleBody}
          </span>
        </div>

        {/* Selectors + WCAG Pass/Fail Matrix */}
        <div className="space-y-2.5 sm:col-span-7">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {ui.backgroundLabel}:
              </span>
              <span
                className="h-4 w-4 rounded border border-white/25 shadow-xs"
                style={{ backgroundColor: bg.hex }}
              />
              <span dir="ltr" className="font-mono-tabular text-[11px] font-bold text-[var(--text-primary)]">
                {bg.hex}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                {ui.accentLabel}:
              </span>
              <span
                className="h-4 w-4 rounded border border-white/25 shadow-xs"
                style={{ backgroundColor: accent.hex }}
              />
              <span dir="ltr" className="font-mono-tabular text-[11px] font-bold text-[var(--text-primary)]">
                {accent.hex}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)]">
              {ui.normalTextLabel} AA:{' '}
              <strong className={evalResult.normalAA ? 'text-emerald-500' : 'text-rose-500'}>
                {evalResult.normalAA ? ui.passLabel : ui.failLabel}
              </strong>
            </span>
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)]">
              {ui.normalTextLabel} AAA:{' '}
              <strong className={evalResult.normalAAA ? 'text-emerald-500' : 'text-rose-500'}>
                {evalResult.normalAAA ? ui.passLabel : ui.failLabel}
              </strong>
            </span>
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)]">
              {ui.largeTextLabel} AA:{' '}
              <strong className={evalResult.largeAA ? 'text-emerald-500' : 'text-rose-500'}>
                {evalResult.largeAA ? ui.passLabel : ui.failLabel}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-secondary)]">
              <span>{ui.backgroundLabel}</span>
              <select
                value={safeBgIdx}
                onChange={(e) => setBgIdx(Number(e.target.value))}
                dir="ltr"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-tabular text-[11px] font-bold text-[var(--text-primary)]"
              >
                {swatches.map((sw, idx) => (
                  <option key={`bg-${sw.hex}-${idx}`} value={idx}>
                    #{idx + 1} {sw.hex}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-secondary)]">
              <span>{ui.accentLabel}</span>
              <select
                value={safeAccentIdx}
                onChange={(e) => setAccentIdx(Number(e.target.value))}
                dir="ltr"
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono-tabular text-[11px] font-bold text-[var(--text-primary)]"
              >
                {swatches.map((sw, idx) => (
                  <option key={`acc-${sw.hex}-${idx}`} value={idx}>
                    #{idx + 1} {sw.hex}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
