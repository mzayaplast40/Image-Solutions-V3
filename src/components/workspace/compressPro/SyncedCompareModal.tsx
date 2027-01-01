import React, { useEffect, useRef, useState } from 'react';
import { Columns2, RotateCcw, SlidersHorizontal, X, ZoomIn, ZoomOut } from 'lucide-react';
import { calcSavingsPct, formatBytesLtr } from '../../../lib/compressPro/presets';
import { CODEC_SPECS, type EncodeOutcome } from '../../../lib/compressPro/types';
import type { CompressProUiStrings } from '../../../i18n/stageI9Strings';

interface SyncedCompareModalProps {
  open: boolean;
  onClose: () => void;
  beforeUrl: string;
  afterUrl: string;
  originalBytes: number;
  outcome: EncodeOutcome;
  strings: CompressProUiStrings;
  isRtl: boolean;
}

export const SyncedCompareModal: React.FC<SyncedCompareModalProps> = ({
  open,
  onClose,
  beforeUrl,
  afterUrl,
  originalBytes,
  outcome,
  strings,
  isRtl,
}) => {
  const [mode, setMode] = useState<'split' | 'side'>('split');
  const [split, setSplit] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; baseX: number; baseY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
  });

  useEffect(() => {
    if (open) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setSplit(50);
    }
  }, [open, afterUrl]);

  if (!open) return null;

  const savingsPct = calcSavingsPct(originalBytes, outcome.bytes);

  const clampZoom = (next: number) => Math.max(1, Math.min(8, Math.round(next * 100) / 100));

  const onWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
    setZoom((z) => {
      const next = clampZoom(z * factor);
      if (next === 1) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  const onPointerDown: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if (zoom <= 1) return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseX: pan.x,
      baseY: pan.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove: React.PointerEventHandler<HTMLDivElement> = (e) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.baseX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.baseY + (e.clientY - dragRef.current.startY),
    });
  };

  const onPointerUp: React.PointerEventHandler<HTMLDivElement> = () => {
    dragRef.current.active = false;
  };

  const imgTransform: React.CSSProperties = {
    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
    transformOrigin: 'center center',
    willChange: 'transform',
  };

  const clipPath = isRtl
    ? `inset(0 0 0 ${split}%)`
    : `inset(0 ${100 - split}% 0 0)`;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={strings.compareTitle}
    >
      <div className="flex h-full max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">{strings.compareTitle}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              <span>
                {strings.beforeLabel}:{' '}
                <strong dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                  {formatBytesLtr(originalBytes)}
                </strong>
              </span>
              <span>
                {strings.afterLabel}:{' '}
                <strong dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">
                  {formatBytesLtr(outcome.bytes)}
                </strong>
              </span>
              <span>
                {strings.savingsLabel}:{' '}
                <strong
                  dir="ltr"
                  className={`font-mono-tabular ${savingsPct >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}
                >
                  {savingsPct >= 0 ? `-${savingsPct}%` : `+${Math.abs(savingsPct)}%`}
                </strong>
              </span>
              {outcome.metrics && (
                <span>
                  SSIM:{' '}
                  <strong dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                    {outcome.metrics.ssim.toFixed(4)}
                  </strong>{' '}
                  · PSNR:{' '}
                  <strong dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                    {outcome.metrics.psnrDb.toFixed(1)} dB
                  </strong>
                </span>
              )}
              <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-0.5 text-[10px]">
                {CODEC_SPECS[outcome.codec].label} ·{' '}
                {outcome.engineUsed === 'wasm' ? strings.engineWasm : strings.engineFallback}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label={strings.closeBtn}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-4 py-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('split')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                mode === 'split'
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {strings.compareSplitMode}
            </button>
            <button
              type="button"
              onClick={() => setMode('side')}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                mode === 'side'
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              {strings.compareSideMode}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--text-secondary)]">{strings.compareZoomLabel}</span>
            <button
              type="button"
              onClick={() => setZoom((z) => {
                const n = clampZoom(z / 1.5);
                if (n === 1) setPan({ x: 0, y: 0 });
                return n;
              })}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              min={1}
              max={8}
              step={0.1}
              value={zoom}
              onChange={(e) => {
                const n = clampZoom(Number(e.target.value));
                setZoom(n);
                if (n === 1) setPan({ x: 0, y: 0 });
              }}
              className="w-24 accent-[#C209C1]"
            />
            <span dir="ltr" className="font-mono-tabular w-11 text-center text-xs font-bold text-[var(--accent-text)]">
              {zoom.toFixed(1)}×
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z * 1.5))}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3 w-3" />
              {strings.compareResetView}
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div
          className={`relative flex-1 overflow-hidden bg-[var(--bg-page)] ${
            zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          }`}
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {mode === 'split' ? (
            <div className="relative flex h-full w-full items-center justify-center">
              <img
                src={afterUrl}
                alt={strings.afterLabel}
                draggable={false}
                className="pointer-events-none max-h-full max-w-full select-none object-contain"
                style={imgTransform}
              />
              <div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                style={{ clipPath }}
              >
                <img
                  src={beforeUrl}
                  alt={strings.beforeLabel}
                  draggable={false}
                  className="pointer-events-none max-h-full max-w-full select-none object-contain"
                  style={imgTransform}
                />
              </div>

              {/* Divider line */}
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--accent-text)] shadow-[0_0_8px_rgba(194,9,193,0.8)]"
                style={isRtl ? { right: `${split}%` } : { left: `${split}%` }}
              />

              <span className="pointer-events-none absolute start-3 top-3 rounded-md bg-black/70 px-2 py-1 text-[11px] font-semibold text-white">
                {strings.beforeLabel}
              </span>
              <span className="pointer-events-none absolute end-3 top-3 rounded-md bg-black/70 px-2 py-1 text-[11px] font-semibold text-white">
                {strings.afterLabel}
              </span>

              <div className="absolute inset-x-4 bottom-4 flex items-center justify-center">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                  className="w-full max-w-md accent-[#C209C1]"
                  aria-label={strings.compareSplitMode}
                />
              </div>
            </div>
          ) : (
            <div className="grid h-full w-full grid-cols-1 gap-2 p-2 md:grid-cols-2">
              <div className="relative flex items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/20">
                <img
                  src={beforeUrl}
                  alt={strings.beforeLabel}
                  draggable={false}
                  className="pointer-events-none max-h-full max-w-full select-none object-contain"
                  style={imgTransform}
                />
                <span className="pointer-events-none absolute start-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {strings.beforeLabel} ·{' '}
                  <span dir="ltr" className="font-mono-tabular">
                    {formatBytesLtr(originalBytes)}
                  </span>
                </span>
              </div>
              <div className="relative flex items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/20">
                <img
                  src={afterUrl}
                  alt={strings.afterLabel}
                  draggable={false}
                  className="pointer-events-none max-h-full max-w-full select-none object-contain"
                  style={imgTransform}
                />
                <span className="pointer-events-none absolute start-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {strings.afterLabel} ·{' '}
                  <span dir="ltr" className="font-mono-tabular">
                    {formatBytesLtr(outcome.bytes)}
                  </span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
