import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid3x3,
  ImageDown,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { CONVOLUTION_UI } from '../../i18n/convolutionStrings.ts';
import {
  DEFAULT_CONVOLUTION_OPTIONS,
  KERNEL_PRESETS,
  applyConvolution,
  computeKernelSum,
  computeNormalizedDivisor,
  createIdentityWeights,
  generateKernelSampleCanvas,
  resizeKernelWeights,
  type ConvolutionOptions,
  type EdgeHandling,
  type KernelPreset,
  type KernelPresetId,
  type KernelSize,
} from '../../lib/convolutionEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

const MATRIX_SIZES: KernelSize[] = [3, 5, 7];
const EDGE_MODES: EdgeHandling[] = ['extend', 'mirror', 'wrap', 'transparent'];
const MAX_PREVIEW_DIM = 760;

export function ConvolutionKernelWorkbench() {
  const { lang } = useApp();
  const ui = CONVOLUTION_UI[lang] ?? CONVOLUTION_UI.en;
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [opts, setOpts] = useState<ConvolutionOptions>(DEFAULT_CONVOLUTION_OPTIONS);
  const [cellDrafts, setCellDrafts] = useState<string[]>(
    DEFAULT_CONVOLUTION_OPTIONS.weights.map(String)
  );
  const [activePreset, setActivePreset] = useState<KernelPresetId | null>('sharpen');
  const [sourceName, setSourceName] = useState<string>('kernel-sample');
  const [origDims, setOrigDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [origImageData, setOrigImageData] = useState<ImageData | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [processingMs, setProcessingMs] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'split' | 'after' | 'before'>('split');
  const [splitPct, setSplitPct] = useState<number>(52);

  const applyCanvasAsSource = (
    canvas: HTMLCanvasElement,
    name: string,
    naturalW: number,
    naturalH: number
  ) => {
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setSourceName(name);
    setOrigDims({ w: naturalW, h: naturalH });
    setOrigImageData(imgData);
    setSourceUrl(canvas.toDataURL('image/png'));
  };

  const loadSample = () => {
    const canvas = generateKernelSampleCanvas(720, 480);
    applyCanvasAsSource(canvas, 'kernel-lab-sample', canvas.width, canvas.height);
  };

  const loadImageFile = async (file?: File | null) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Failed to load image.'));
        el.src = url;
      });
      const scale = Math.min(1, MAX_PREVIEW_DIM / Math.max(img.naturalWidth, img.naturalHeight));
      const tw = Math.max(1, Math.round(img.naturalWidth * scale));
      const th = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      canvas.getContext('2d')!.drawImage(img, 0, 0, tw, th);
      applyCanvasAsSource(
        canvas,
        file.name.replace(/\.[^.]+$/, '') || 'convolution-image',
        img.naturalWidth,
        img.naturalHeight
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('image', 'convolution-kernel-lab');
    if (handoff?.files?.length) {
      void loadImageFile(handoff.files[0]);
    } else {
      loadSample();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!origImageData) return;
    setIsProcessing(true);
    const timer = window.setTimeout(() => {
      const res = applyConvolution(origImageData, opts);
      const canvas = document.createElement('canvas');
      canvas.width = res.width;
      canvas.height = res.height;
      canvas.getContext('2d')!.putImageData(res.imageData, 0, 0);
      outputCanvasRef.current = canvas;
      setOutputUrl(canvas.toDataURL('image/png'));
      setProcessingMs(res.processingMs);
      setIsProcessing(false);
    }, 35);
    return () => window.clearTimeout(timer);
  }, [origImageData, opts]);

  const kernelSum = useMemo(() => computeKernelSum(opts.weights), [opts.weights]);

  const handleSizeChange = (newSize: KernelSize) => {
    const resized = resizeKernelWeights(opts.size, opts.weights, newSize);
    setActivePreset(null);
    setCellDrafts(resized.map(String));
    setOpts((prev) => ({
      ...prev,
      size: newSize,
      weights: resized,
    }));
  };

  const applyPreset = (preset: KernelPreset) => {
    setActivePreset(preset.id);
    setCellDrafts(preset.weights.map(String));
    setOpts((prev) => ({
      ...prev,
      size: preset.size,
      weights: [...preset.weights],
      divisor: preset.divisor,
      offset: preset.offset,
      absoluteValue: Boolean(preset.absoluteValue),
      grayscale: Boolean(preset.grayscale),
    }));
  };

  const handleCellChange = (idx: number, raw: string) => {
    setActivePreset(null);
    setCellDrafts((prev) => prev.map((c, i) => (i === idx ? raw : c)));
    const parsed = parseFloat(raw);
    const numeric = Number.isFinite(parsed) ? parsed : 0;
    setOpts((prev) => ({
      ...prev,
      weights: prev.weights.map((w, i) => (i === idx ? numeric : w)),
    }));
  };

  const handleNormalize = () => {
    const nextDiv = computeNormalizedDivisor(opts.weights);
    setOpts((prev) => ({ ...prev, divisor: nextDiv }));
  };

  const handleReset = () => {
    const identity = createIdentityWeights(opts.size);
    setActivePreset(opts.size === 3 ? 'identity' : null);
    setCellDrafts(identity.map(String));
    setOpts((prev) => ({
      ...prev,
      weights: identity,
      divisor: 1,
      offset: 0,
      absoluteValue: false,
      iterations: 1,
      strength: 100,
      grayscale: false,
      invert: false,
      filterTransparency: false,
    }));
  };

  const downloadPng = () => {
    const canvas = outputCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sourceName}-${activePreset ?? `kernel-${opts.size}x${opts.size}`}.png`;
        a.click();
        URL.revokeObjectURL(url);
      },
      'image/png',
      1
    );
  };

  const getHandoffFiles = async (): Promise<File[]> => {
    const canvas = outputCanvasRef.current;
    if (!canvas) return [];
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 1)
    );
    if (!blob) return [];
    return [new File([blob], `${sourceName}-kernel.png`, { type: 'image/png' })];
  };

  const centerIdx = Math.floor((opts.size * opts.size) / 2);

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      {/* Header / Upload Strip */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void loadImageFile(e.dataTransfer.files?.[0]);
        }}
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[var(--accent-text)] font-bold text-sm">
              <Grid3x3 className="h-4 w-4" />
              <span>{ui.heading}</span>
            </div>
            <p className="text-sm text-[var(--text-secondary)]">{ui.subheading}</p>
            <p className="text-[11px] text-[var(--text-secondary)]/80">{ui.dropHint}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void loadImageFile(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={loadSample}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.loadSample}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Presets Shelf (16 presets) */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold text-[var(--text-primary)]">{ui.presetsLabel}</h3>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{ui.resetBtn}</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {KERNEL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                activePreset === preset.id
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {ui.presets[preset.id]}
            </button>
          ))}
        </div>
      </div>

      {/* Main Lab Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Matrix & Math Controls */}
        <div className="lg:col-span-5 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)]">{ui.sizeLabel}</span>
            <div className="flex items-center gap-1.5">
              {MATRIX_SIZES.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => handleSizeChange(sz)}
                  className={`rounded-lg border px-3 py-1 text-xs font-mono font-bold cursor-pointer ${
                    opts.size === sz
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold text-[var(--text-secondary)]">{ui.matrixTitle}</span>
              <span className="font-mono font-bold text-[var(--accent-text)]">
                {ui.kernelSumLabel}: {kernelSum}
              </span>
            </div>

            <div
              dir="ltr"
              className={`grid gap-1 ${
                opts.size === 3
                  ? 'grid-cols-3'
                  : opts.size === 5
                    ? 'grid-cols-5'
                    : 'grid-cols-7'
              }`}
            >
              {cellDrafts.map((val, idx) => {
                const num = opts.weights[idx] ?? 0;
                const isCenter = idx === centerIdx;
                const tintClass = isCenter
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/55 font-extrabold'
                  : num > 0
                    ? 'border-emerald-500/35 bg-emerald-500/10'
                    : num < 0
                      ? 'border-rose-500/35 bg-rose-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)]';
                return (
                  <input
                    key={`${opts.size}-${idx}`}
                    type="text"
                    inputMode="decimal"
                    value={val}
                    onChange={(e) => handleCellChange(idx, e.target.value)}
                    aria-label={`Kernel cell ${idx + 1}`}
                    className={`w-full rounded-lg border px-1 py-1.5 text-center font-mono text-[11px] text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none ${tintClass}`}
                  />
                );
              })}
            </div>
          </div>

          {/* Divisor + Normalize */}
          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-7">
              <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                {ui.divisorLabel}
              </label>
              <input
                type="number"
                step="any"
                value={opts.divisor}
                onChange={(e) =>
                  setOpts((prev) => ({
                    ...prev,
                    divisor: parseFloat(e.target.value) || 1,
                  }))
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
              />
            </div>
            <div className="col-span-5">
              <button
                type="button"
                onClick={handleNormalize}
                className="w-full rounded-xl border border-[var(--btn-primary)]/50 bg-[var(--purple-panel)]/45 px-3 py-2 text-xs font-bold text-[var(--accent-text)] hover:bg-[var(--purple-panel)]/70 cursor-pointer"
              >
                {ui.normalizeBtn}
              </button>
            </div>
          </div>

          {/* Offset & Iterations & Strength */}
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-bold text-[var(--text-secondary)] mb-1">
                <span>{ui.offsetLabel}</span>
                <span className="font-mono text-[var(--text-primary)]">{opts.offset}</span>
              </div>
              <input
                type="range"
                min={-255}
                max={255}
                value={opts.offset}
                onChange={(e) =>
                  setOpts((prev) => ({ ...prev, offset: Number(e.target.value) }))
                }
                className="w-full accent-[var(--btn-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  <span>{ui.iterationsLabel}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.iterations}×</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={20}
                  value={opts.iterations}
                  onChange={(e) =>
                    setOpts((prev) => ({ ...prev, iterations: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  <span>{ui.strengthLabel}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.strength}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={opts.strength}
                  onChange={(e) =>
                    setOpts((prev) => ({ ...prev, strength: Number(e.target.value) }))
                  }
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            </div>
          </div>

          {/* Edge Handling */}
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--text-secondary)]">
              {ui.edgeHandlingLabel}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {EDGE_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setOpts((prev) => ({ ...prev, edgeHandling: mode }))}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer ${
                    opts.edgeHandling === mode
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ui.edges[mode]}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {[
              {
                label: ui.absoluteValue,
                checked: opts.absoluteValue,
                toggle: () =>
                  setOpts((prev) => ({ ...prev, absoluteValue: !prev.absoluteValue })),
              },
              {
                label: ui.grayscaleToggle,
                checked: opts.grayscale,
                toggle: () =>
                  setOpts((prev) => ({ ...prev, grayscale: !prev.grayscale })),
              },
              {
                label: ui.invertToggle,
                checked: opts.invert,
                toggle: () => setOpts((prev) => ({ ...prev, invert: !prev.invert })),
              },
              {
                label: ui.transparencyToggle,
                checked: opts.filterTransparency,
                toggle: () =>
                  setOpts((prev) => ({
                    ...prev,
                    filterTransparency: !prev.filterTransparency,
                  })),
              },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-medium text-[var(--text-primary)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={item.toggle}
                  className="accent-[var(--btn-primary)]"
                />
                <span className="truncate">{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Live Preview & Export Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5">
                {(['split', 'after', 'before'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      viewMode === mode
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {mode === 'split'
                      ? ui.viewSplit
                      : mode === 'after'
                        ? ui.viewAfter
                        : ui.viewBefore}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={downloadPng}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
              >
                <ImageDown className="h-3.5 w-3.5" />
                <span>{ui.downloadPng}</span>
              </button>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[repeating-conic-gradient(#cbd5e1_0%_25%,#f1f5f9_0%_50%)] bg-[length:16px_16px]">
              {isProcessing && (
                <div className="absolute top-3 end-3 z-30 inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{ui.processingLabel}</span>
                </div>
              )}

              <ZoomPanViewport
                requireHandForSinglePointer={viewMode === 'split'}
                resetKey={viewMode}
                viewportClassName="flex min-h-[260px] w-full items-center justify-center"
                contentClassName="flex w-full items-center justify-center"
              >

              {sourceUrl && outputUrl && viewMode === 'split' && (
                <div dir="ltr" className="relative w-full select-none">
                  <img
                    src={outputUrl}
                    alt={ui.viewAfter}
                    className="w-full h-auto block max-h-[500px] object-contain mx-auto"
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={sourceUrl}
                      alt={ui.viewBefore}
                      className="w-full h-auto block max-h-[500px] object-contain mx-auto"
                    />
                  </div>
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[var(--btn-primary)] shadow"
                    style={{ left: `${splitPct}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    aria-label={ui.viewSplit}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                  />
                </div>
              )}

              {viewMode === 'after' && outputUrl && (
                <img
                  src={outputUrl}
                  alt={ui.viewAfter}
                  className="w-full h-auto block max-h-[500px] object-contain mx-auto"
                />
              )}

              {viewMode === 'before' && sourceUrl && (
                <img
                  src={sourceUrl}
                  alt={ui.viewBefore}
                  className="w-full h-auto block max-h-[500px] object-contain mx-auto"
                />
              )}
              </ZoomPanViewport>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5">
                <div className="text-[11px] text-[var(--text-secondary)]">{ui.dimensionsStat}</div>
                <div className="font-mono font-extrabold text-[var(--text-primary)] mt-0.5">
                  {origDims.w} × {origDims.h}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5">
                <div className="text-[11px] text-[var(--text-secondary)]">{ui.kernelSumLabel}</div>
                <div className="font-mono font-extrabold text-[var(--accent-text)] mt-0.5">
                  {kernelSum} / {opts.divisor}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5">
                <div className="text-[11px] text-[var(--text-secondary)]">{ui.timeStat}</div>
                <div className="font-mono font-extrabold text-[var(--text-primary)] mt-0.5">
                  {processingMs} ms
                </div>
              </div>
            </div>

            <WorkflowHandoffBar
              kind="image"
              getFiles={getHandoffFiles}
              sourceLabel={ui.heading}
            />

            <p className="text-[11px] text-[var(--text-secondary)]">{ui.localNote}</p>
          </div>

          {/* Comparison Guide */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
            <h4 className="text-xs font-extrabold text-[var(--text-primary)]">{ui.compareTitle}</h4>
            <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--purple-panel)]/45 text-[var(--text-primary)]">
                    {ui.compareCols.map((col) => (
                      <th key={col} className="px-3 py-2 text-start font-bold border-b border-[var(--border-subtle)]">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ui.compareRows.map((row) => (
                    <tr key={row[0]} className="border-b border-[var(--border-subtle)] last:border-b-0">
                      <td className="px-3 py-2 font-bold text-[var(--accent-text)]">{row[0]}</td>
                      <td className="px-3 py-2 text-[var(--text-primary)]">{row[1]}</td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">{row[2]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
