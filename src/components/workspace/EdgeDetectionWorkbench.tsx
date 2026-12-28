import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  ImageDown,
  Loader2,
  ScanLine,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { EDGE_DETECTION_UI } from '../../i18n/edgeDetectionStrings.ts';
import {
  DEFAULT_EDGE_OPTIONS,
  buildEdgeSvg,
  generateSampleEdgeCanvas,
  processEdgeDetection,
  type EdgeColorStyle,
  type EdgeDetectionOptions,
  type EdgeMethod,
  type GradientOperator,
} from '../../lib/edgeDetectionEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

const METHODS: EdgeMethod[] = ['canny', 'xdog', 'log', 'gradient'];
const OPERATORS: GradientOperator[] = ['sobel', 'scharr', 'prewitt', 'roberts'];
const COLOR_STYLES: EdgeColorStyle[] = [
  'black-on-white',
  'white-on-black',
  'original-color',
  'rainbow',
  'transparent',
  'custom',
];

const MAX_PREVIEW_DIM = 900;

export function EdgeDetectionWorkbench() {
  const { lang } = useApp();
  const ui = EDGE_DETECTION_UI[lang] ?? EDGE_DETECTION_UI.en;
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [opts, setOpts] = useState<EdgeDetectionOptions>(DEFAULT_EDGE_OPTIONS);
  const [sourceName, setSourceName] = useState<string>('line-art-sample');
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [origImageData, setOrigImageData] = useState<ImageData | null>(null);
  const [origDims, setOrigDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [lastMask, setLastMask] = useState<Float32Array | null>(null);
  const [edgeRatioPct, setEdgeRatioPct] = useState<number>(0);
  const [processingMs, setProcessingMs] = useState<number>(0);
  const [autoThreshHint, setAutoThreshHint] = useState<{ low: number; high: number } | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isExportingSvg, setIsExportingSvg] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'split' | 'after' | 'before'>('split');
  const [splitPct, setSplitPct] = useState<number>(52);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const applyCanvasAsSource = (canvas: HTMLCanvasElement, name: string, naturalW: number, naturalH: number) => {
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setSourceName(name);
    setOrigDims({ w: naturalW, h: naturalH });
    setOrigImageData(imgData);
    setSourceUrl(canvas.toDataURL('image/png'));
  };

  const loadSample = () => {
    const canvas = generateSampleEdgeCanvas(760, 520);
    applyCanvasAsSource(canvas, 'architectural-sample', canvas.width, canvas.height);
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
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, tw, th);
      applyCanvasAsSource(
        canvas,
        file.name.replace(/\.[^.]+$/, '') || 'edge-art',
        img.naturalWidth,
        img.naturalHeight
      );
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  // Load workflow handoff or built-in sample on mount
  useEffect(() => {
    const handoff = consumeWorkflowHandoff('image', 'edge-detection-line-art');
    if (handoff?.files?.length) {
      void loadImageFile(handoff.files[0]);
    } else {
      loadSample();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-run edge detection cleanly with slight debounce on slider changes
  useEffect(() => {
    if (!origImageData) return;
    setIsProcessing(true);
    const timer = window.setTimeout(() => {
      const res = processEdgeDetection(origImageData, opts);
      const canvas = document.createElement('canvas');
      canvas.width = res.width;
      canvas.height = res.height;
      canvas.getContext('2d')!.putImageData(res.imageData, 0, 0);
      outputCanvasRef.current = canvas;
      setOutputUrl(canvas.toDataURL('image/png'));
      setLastMask(res.edgeMask);
      setEdgeRatioPct(res.edgeRatioPct);
      setProcessingMs(res.processingMs);
      setAutoThreshHint(
        res.autoLow !== undefined && res.autoHigh !== undefined
          ? { low: res.autoLow, high: res.autoHigh }
          : null
      );
      setIsProcessing(false);
    }, 35);
    return () => window.clearTimeout(timer);
  }, [origImageData, opts]);

  const updateOpt = <K extends keyof EdgeDetectionOptions>(
    key: K,
    val: EdgeDetectionOptions[K]
  ) => {
    setOpts((prev) => ({ ...prev, [key]: val }));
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
        a.download = `${sourceName}-${opts.method}.png`;
        a.click();
        URL.revokeObjectURL(url);
      },
      'image/png',
      1
    );
  };

  const downloadSvg = () => {
    if (!lastMask || !origImageData) return;
    setIsExportingSvg(true);
    window.setTimeout(() => {
      try {
        const svg = buildEdgeSvg(lastMask, origImageData.width, origImageData.height, {
          colorStyle: opts.colorStyle,
          edgeColor: opts.edgeColor,
          bgColor: opts.bgColor,
          thickness: opts.thickness,
        });
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sourceName}-${opts.method}.svg`;
        a.click();
        URL.revokeObjectURL(url);
      } finally {
        setIsExportingSvg(false);
      }
    }, 20);
  };

  const getHandoffFiles = async (): Promise<File[]> => {
    const canvas = outputCanvasRef.current;
    if (!canvas) return [];
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 1)
    );
    if (!blob) return [];
    return [new File([blob], `${sourceName}-${opts.method}.png`, { type: 'image/png' })];
  };

  const isTransparentPreview = useMemo(() => opts.colorStyle === 'transparent', [opts.colorStyle]);

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      {/* Header / Dropzone Bar */}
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
              <ScanLine className="h-4 w-4" />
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
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={loadSample}
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/50 transition cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.loadSample}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <div className="lg:col-span-4 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          {/* Detection Method */}
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-2">
              {ui.methodLabel}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {METHODS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateOpt('method', m)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                    opts.method === m
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {ui.methods[m]}
                </button>
              ))}
            </div>
          </div>

          {/* Method-Specific Controls */}
          {opts.method === 'canny' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <label className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                <span>{ui.autoThreshold}</span>
                <input
                  type="checkbox"
                  checked={opts.cannyAuto}
                  onChange={(e) => updateOpt('cannyAuto', e.target.checked)}
                  className="accent-[var(--btn-primary)]"
                />
              </label>
              {opts.cannyAuto && autoThreshHint && (
                <div className="text-[10px] font-mono text-[var(--accent-text)]">
                  Auto: Low {autoThreshHint.low} · High {autoThreshHint.high}
                </div>
              )}
              {!opts.cannyAuto && (
                <>
                  <div>
                    <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                      <span>{ui.lowThreshold}</span>
                      <span className="font-mono text-[var(--text-primary)]">{opts.cannyLow}</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={200}
                      value={opts.cannyLow}
                      onChange={(e) => updateOpt('cannyLow', Number(e.target.value))}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                      <span>{ui.highThreshold}</span>
                      <span className="font-mono text-[var(--text-primary)]">{opts.cannyHigh}</span>
                    </div>
                    <input
                      type="range"
                      min={15}
                      max={250}
                      value={opts.cannyHigh}
                      onChange={(e) => updateOpt('cannyHigh', Number(e.target.value))}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {opts.method === 'xdog' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>{ui.lineStrength}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.xdogLineStrength}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={40}
                  value={opts.xdogLineStrength}
                  onChange={(e) => updateOpt('xdogLineStrength', Number(e.target.value))}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>{ui.shadingPct}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.xdogShading}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={opts.xdogShading}
                  onChange={(e) => updateOpt('xdogShading', Number(e.target.value))}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>{ui.sharpness}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.xdogSharpness.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={10}
                  step={0.5}
                  value={opts.xdogSharpness}
                  onChange={(e) => updateOpt('xdogSharpness', Number(e.target.value))}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            </div>
          )}

          {opts.method === 'log' && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                <span>{ui.logThreshold}</span>
                <span className="font-mono text-[var(--text-primary)]">{opts.logThreshold}</span>
              </div>
              <input
                type="range"
                min={2}
                max={80}
                value={opts.logThreshold}
                onChange={(e) => updateOpt('logThreshold', Number(e.target.value))}
                className="w-full accent-[var(--btn-primary)]"
              />
            </div>
          )}

          {opts.method === 'gradient' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1.5">
                  {ui.operatorLabel}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {OPERATORS.map((op) => (
                    <button
                      key={op}
                      type="button"
                      onClick={() => updateOpt('gradientOperator', op)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold uppercase cursor-pointer ${
                        opts.gradientOperator === op
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {op}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>{ui.gradientThreshold}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.gradientThreshold}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={opts.gradientThreshold}
                  onChange={(e) => updateOpt('gradientThreshold', Number(e.target.value))}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            </div>
          )}

          {/* Blur Sigma & Line Thickness */}
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-bold text-[var(--text-secondary)] mb-1">
                <span>{ui.blurSigma}</span>
                <span className="font-mono text-[var(--text-primary)]">{opts.blurSigma.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={0.2}
                value={opts.blurSigma}
                onChange={(e) => updateOpt('blurSigma', Number(e.target.value))}
                className="w-full accent-[var(--btn-primary)]"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold text-[var(--text-secondary)] mb-1">
                <span>{ui.thickness}</span>
                <span className="font-mono text-[var(--text-primary)]">{opts.thickness}px</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={opts.thickness}
                onChange={(e) => updateOpt('thickness', Number(e.target.value))}
                className="w-full accent-[var(--btn-primary)]"
              />
            </div>
          </div>

          {/* Cleanup & Color Edge Toggles */}
          <div className="space-y-2 text-xs">
            <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-medium text-[var(--text-primary)] cursor-pointer">
              <span>{ui.removeShortEdges}</span>
              <input
                type="checkbox"
                checked={opts.removeShortEdges}
                onChange={(e) => updateOpt('removeShortEdges', e.target.checked)}
                className="accent-[var(--btn-primary)]"
              />
            </label>
            {opts.removeShortEdges && (
              <div className="px-2">
                <div className="flex justify-between text-[11px] text-[var(--text-secondary)] mb-1">
                  <span>{ui.minEdgeLength}</span>
                  <span className="font-mono text-[var(--text-primary)]">{opts.minEdgeLength}px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={60}
                  value={opts.minEdgeLength}
                  onChange={(e) => updateOpt('minEdgeLength', Number(e.target.value))}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            )}
            <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-medium text-[var(--text-primary)] cursor-pointer">
              <span>{ui.detectColorEdges}</span>
              <input
                type="checkbox"
                checked={opts.detectColorEdges}
                onChange={(e) => updateOpt('detectColorEdges', e.target.checked)}
                className="accent-[var(--btn-primary)]"
              />
            </label>
          </div>

          {/* Color & Canvas Styling */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[var(--text-secondary)]">
              {ui.colorStyleLabel}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {COLOR_STYLES.map((style) => (
                <button
                  key={style}
                  type="button"
                  onClick={() => updateOpt('colorStyle', style)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
                    opts.colorStyle === style
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {ui.styles[style]}
                </button>
              ))}
            </div>
            {(opts.colorStyle === 'custom' || opts.colorStyle === 'transparent') && (
              <div className="flex items-center gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <span>{ui.edgeColorLabel}</span>
                  <input
                    type="color"
                    value={opts.edgeColor}
                    onChange={(e) => updateOpt('edgeColor', e.target.value)}
                    className="h-7 w-9 rounded border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                  />
                </label>
                {opts.colorStyle === 'custom' && (
                  <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span>{ui.bgColorLabel}</span>
                    <input
                      type="color"
                      value={opts.bgColor}
                      onChange={(e) => updateOpt('bgColor', e.target.value)}
                      className="h-7 w-9 rounded border border-[var(--border-subtle)] bg-transparent cursor-pointer"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Preview & Export Column */}
        <div className="lg:col-span-8 space-y-4">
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
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadPng}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:opacity-95 cursor-pointer"
                >
                  <ImageDown className="h-3.5 w-3.5" />
                  <span>{ui.downloadPng}</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingSvg}
                  onClick={downloadSvg}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]/60 disabled:opacity-60 cursor-pointer"
                >
                  {isExportingSvg ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>{isExportingSvg ? ui.exportingSvg : ui.downloadSvg}</span>
                </button>
              </div>
            </div>

            {/* Live Preview Stage */}
            <div
              className={`relative overflow-hidden rounded-xl border border-[var(--border-subtle)] ${
                isTransparentPreview
                  ? 'bg-[repeating-conic-gradient(#cbd5e1_0%_25%,#ffffff_0%_50%)] bg-[length:18px_18px]'
                  : 'bg-[var(--bg-page)]'
              }`}
            >
              {isProcessing && (
                <div className="absolute top-3 end-3 z-30 inline-flex items-center gap-1.5 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-bold text-white">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{ui.processingLabel}</span>
                </div>
              )}

              <ZoomPanViewport
                requireHandForSinglePointer={viewMode === 'split'}
                resetKey={viewMode}
                viewportClassName="flex min-h-[280px] w-full items-center justify-center"
                contentClassName="flex w-full items-center justify-center"
              >

              {sourceUrl && outputUrl && viewMode === 'split' && (
                <div dir="ltr" className="relative w-full select-none">
                  <img
                    src={outputUrl}
                    alt={ui.viewAfter}
                    className="w-full h-auto block max-h-[540px] object-contain mx-auto"
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={sourceUrl}
                      alt={ui.viewBefore}
                      className="w-full h-auto block max-h-[540px] object-contain mx-auto"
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
                  className="w-full h-auto block max-h-[540px] object-contain mx-auto"
                />
              )}

              {viewMode === 'before' && sourceUrl && (
                <img
                  src={sourceUrl}
                  alt={ui.viewBefore}
                  className="w-full h-auto block max-h-[540px] object-contain mx-auto"
                />
              )}
              </ZoomPanViewport>
            </div>

            {/* Stats Strip */}
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5">
                <div className="text-[11px] text-[var(--text-secondary)]">{ui.dimensionsStat}</div>
                <div className="font-mono font-extrabold text-[var(--text-primary)] mt-0.5">
                  {origDims.w} × {origDims.h}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5">
                <div className="text-[11px] text-[var(--text-secondary)]">{ui.edgeRatioStat}</div>
                <div className="font-mono font-extrabold text-[var(--accent-text)] mt-0.5">
                  {edgeRatioPct.toFixed(2)}%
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

          {/* Compact Algorithm Comparison Table */}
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
