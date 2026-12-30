import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Layers,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Upload,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { SVG_VECTORIZER_STRINGS } from '../../i18n/svgVectorizerStrings.ts';
import { buildDxfFromVectorResult } from '../../lib/svgVectorizer/vectorizerCore.ts';
import { sanitizePreviewSvg } from '../../lib/previewSanitizer.ts';
import {
  DEFAULT_VECTORIZER_OPTIONS,
  applyCutPresetOptions,
  computeLiveSvgFidelity,
  exportVectorPdf,
  generateSyntheticLogoSample,
  runVectorizerWorker,
} from '../../lib/svgVectorizer/vectorizerRenderer.ts';
import type {
  CutPreset,
  DiffViewMode,
  FidelityMetrics,
  ThresholdMethod,
  VectorMode,
  VectorizerOptions,
  VectorizerResult,
} from '../../lib/svgVectorizer/vectorizerTypes.ts';

type WorkbenchTab = 'trace' | 'curve' | 'cut' | 'export';

const QUICK_ZOOMS = [100, 200, 400, 800, 1600] as const;
const MAX_INPUT_DIM = 900;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(2)} MB`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const SvgVectorizerWorkbench: React.FC = () => {
  const { lang } = useApp();
  const s = SVG_VECTORIZER_STRINGS[lang];
  const isRTL = lang === 'ar' || lang === 'ur';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const runCounterRef = useRef(0);

  const [options, setOptions] = useState<VectorizerOptions>(DEFAULT_VECTORIZER_OPTIONS);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('trace');
  const [diffMode, setDiffMode] = useState<DiffViewMode>('split');
  const [zoomPercent, setZoomPercent] = useState<number>(200);
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.65);

  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [sourceName, setSourceName] = useState<string>('emblem-demo');
  const [sourceSize, setSourceSize] = useState<{ w: number; h: number }>({ w: 420, h: 420 });

  const [result, setResult] = useState<VectorizerResult | null>(null);
  const [svgPreviewUrl, setSvgPreviewUrl] = useState<string>('');
  const [fidelity, setFidelity] = useState<FidelityMetrics | null>(null);
  const [isTracing, setIsTracing] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const executeTrace = useCallback(async (opts: VectorizerOptions) => {
    const canvas = sourceCanvasRef.current;
    if (!canvas || canvas.width <= 0 || canvas.height <= 0) return;

    const currentRun = ++runCounterRef.current;
    setIsTracing(true);
    setErrorMsg(null);

    try {
      const traced = await runVectorizerWorker(canvas, opts);
      if (runCounterRef.current !== currentRun) return;
      setResult(traced);

      const metrics = await computeLiveSvgFidelity(canvas, traced.svgMarkup);
      if (runCounterRef.current !== currentRun) return;
      setFidelity(metrics);
    } catch (err) {
      if (runCounterRef.current !== currentRun) return;
      setErrorMsg(err instanceof Error ? err.message : 'Vectorization failed');
    } finally {
      if (runCounterRef.current === currentRun) {
        setIsTracing(false);
      }
    }
  }, []);

  // Manage Blob URL lifecycle for crisp SVG rendering without dangerouslySetInnerHTML
  useEffect(() => {
    if (!result?.svgMarkup) {
      setSvgPreviewUrl('');
      return;
    }
    const safeSvg = sanitizePreviewSvg(result.svgMarkup);
    const blob = new Blob([safeSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setSvgPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [result?.svgMarkup]);

  const loadSampleLogo = useCallback(() => {
    const canvas = sourceCanvasRef.current ?? document.createElement('canvas');
    sourceCanvasRef.current = canvas;
    generateSyntheticLogoSample(canvas);
    setSourceSize({ w: canvas.width, h: canvas.height });
    setSourceName('emblem-demo');
    setSourceUrl(canvas.toDataURL('image/png'));
    void executeTrace(options);
  }, [executeTrace, options]);

  const loadImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const objUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not decode image'));
          el.src = objUrl;
        });

        const scale = Math.min(1, MAX_INPUT_DIM / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = sourceCanvasRef.current ?? document.createElement('canvas');
        sourceCanvasRef.current = canvas;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        setSourceSize({ w, h });
        setSourceName(file.name.replace(/\.[^.]+$/, '') || 'vectorized');
        setSourceUrl(canvas.toDataURL('image/png'));
        await executeTrace(options);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load image');
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    },
    [executeTrace, options]
  );

  // Initialize built-in geometric emblem on mount
  useEffect(() => {
    const canvas = document.createElement('canvas');
    sourceCanvasRef.current = canvas;
    generateSyntheticLogoSample(canvas);
    setSourceSize({ w: canvas.width, h: canvas.height });
    setSourceUrl(canvas.toDataURL('image/png'));
    void executeTrace(DEFAULT_VECTORIZER_OPTIONS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced auto-retrace when options change
  useEffect(() => {
    if (!sourceUrl) return;
    const timer = window.setTimeout(() => {
      void executeTrace(options);
    }, 240);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  // Global clipboard paste support (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            void loadImageFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageFile]);

  const updateOption = <K extends keyof VectorizerOptions>(key: K, value: VectorizerOptions[K]) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  const handlePresetClick = (preset: CutPreset) => {
    setOptions((prev) => applyCutPresetOptions(prev, preset));
  };

  const handleCopySvg = async () => {
    if (!result?.svgMarkup) return;
    try {
      await navigator.clipboard.writeText(result.svgMarkup);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Clipboard unavailable');
    }
  };

  const handleDownloadSvg = () => {
    if (!result?.svgMarkup) return;
    const blob = new Blob([result.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, `${sourceName}.svg`);
  };

  const handleDownloadDxf = () => {
    if (!result) return;
    const dxf = buildDxfFromVectorResult(result);
    const blob = new Blob([dxf], { type: 'application/dxf;charset=utf-8' });
    triggerBlobDownload(blob, `${sourceName}.dxf`);
  };

  const handleDownloadPdf = async () => {
    if (!result) return;
    setIsExportingPdf(true);
    try {
      const pdfBlob = await exportVectorPdf(result, options);
      triggerBlobDownload(pdfBlob, `${sourceName}.pdf`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const stageAspect = useMemo(() => {
    if (!sourceSize.w || !sourceSize.h) return 1;
    return sourceSize.w / sourceSize.h;
  }, [sourceSize.h, sourceSize.w]);

  const previewBaseWidth = useMemo(() => {
    const base = Math.min(460, Math.max(260, sourceSize.w));
    return Math.round((base * zoomPercent) / 100);
  }, [sourceSize.w, zoomPercent]);

  const previewBaseHeight = Math.max(1, Math.round(previewBaseWidth / stageAspect));

  const tabs: { id: WorkbenchTab; label: string; icon: React.ReactNode }[] = [
    { id: 'trace', label: s.tabs.trace, icon: <Layers className="w-4 h-4 shrink-0" /> },
    { id: 'curve', label: s.tabs.curve, icon: <SlidersHorizontal className="w-4 h-4 shrink-0" /> },
    { id: 'cut', label: s.tabs.cut, icon: <Scissors className="w-4 h-4 shrink-0" /> },
    { id: 'export', label: s.tabs.export, icon: <Download className="w-4 h-4 shrink-0" /> },
  ];

  const diffModes: DiffViewMode[] = ['vector', 'split', 'overlay', 'side-by-side'];
  const cutPresets: CutPreset[] = ['logo-web', 'cricut-vinyl', 'laser-cut', 'none'];

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="w-full space-y-5 text-slate-900 dark:text-slate-100"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void loadImageFile(file);
      }}
    >
      {/* Top Action Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/70 backdrop-blur-xl px-5 py-4 shadow-sm">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {s.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
            {s.privacyLine}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void loadImageFile(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors shadow-sm cursor-pointer"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>{s.uploadBtn}</span>
          </button>

          <button
            type="button"
            onClick={loadSampleLogo}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/90 dark:bg-white/5 hover:bg-slate-200/90 dark:hover:bg-white/10 text-slate-800 dark:text-slate-100 px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-amber-500" />
            <span>{s.sampleBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => void executeTrace(options)}
            disabled={isTracing}
            className="inline-flex items-center gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${isTracing ? 'animate-spin' : ''}`} />
            <span>{isTracing ? s.tracing : s.traceBtn}</span>
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Live 1600% Diff Stage */}
        <section
          className={`xl:col-span-8 rounded-2xl border transition-colors bg-white/85 dark:bg-slate-900/75 backdrop-blur-xl overflow-hidden shadow-sm ${
            isDragging
              ? 'border-teal-500 ring-2 ring-teal-500/30'
              : 'border-slate-200/80 dark:border-white/10'
          }`}
        >
          {/* Diff Mode + Telemetry Toolbar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 dark:border-white/10 px-4 py-3">
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 overflow-x-auto">
              {diffModes.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setDiffMode(mode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    diffMode === mode
                      ? 'bg-white dark:bg-slate-950 text-teal-700 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {s.diffModes[mode]}
                </button>
              ))}
            </div>

            {result && (
              <div className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap overflow-x-auto">
                <span className="font-semibold text-teal-700 dark:text-teal-300">
                  {s.fidelityLabel} {fidelity ? `${fidelity.scorePercent.toFixed(1)}%` : '—'}
                </span>
                <span className="mx-1.5 opacity-40">·</span>
                <span>
                  {s.pathsLabel} {result.pathCount}
                </span>
                <span className="mx-1.5 opacity-40">·</span>
                <span>
                  {s.nodesLabel} {result.nodeCount}
                </span>
                <span className="mx-1.5 opacity-40">·</span>
                <span>{formatBytes(result.byteSize)}</span>
              </div>
            )}
          </div>

          {/* Scrollable High-Zoom Viewport */}
          <div
            className="relative h-[440px] sm:h-[500px] overflow-auto flex items-center justify-center p-6"
            style={{
              backgroundImage:
                'linear-gradient(45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.14) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.14) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.14) 75%)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
            }}
          >
            {diffMode === 'side-by-side' ? (
              <div className="flex flex-col sm:flex-row gap-4 items-start justify-center m-auto">
                <div
                  className="shrink-0 border border-slate-300/70 dark:border-white/15 bg-white shadow-md overflow-hidden"
                  style={{ width: previewBaseWidth, height: previewBaseHeight }}
                >
                  {sourceUrl && (
                    <img
                      src={sourceUrl}
                      alt="Original raster"
                      className="w-full h-full object-contain block"
                      style={{ imageRendering: zoomPercent >= 200 ? 'pixelated' : 'auto' }}
                    />
                  )}
                </div>
                <div
                  className="shrink-0 border border-teal-500/40 bg-white shadow-md overflow-hidden"
                  style={{ width: previewBaseWidth, height: previewBaseHeight }}
                >
                  {svgPreviewUrl && (
                    <img
                      src={svgPreviewUrl}
                      alt="Vectorized SVG"
                      className="w-full h-full object-contain block"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div
                className="relative shrink-0 border border-slate-300/80 dark:border-white/15 bg-white shadow-lg overflow-hidden m-auto"
                style={{ width: previewBaseWidth, height: previewBaseHeight }}
              >
                {diffMode === 'vector' && svgPreviewUrl && (
                  <img
                    src={svgPreviewUrl}
                    alt="Vectorized SVG"
                    className="w-full h-full object-contain block"
                  />
                )}

                {diffMode === 'overlay' && (
                  <>
                    {sourceUrl && (
                      <img
                        src={sourceUrl}
                        alt="Original raster"
                        className="absolute inset-0 w-full h-full object-contain block"
                        style={{ imageRendering: zoomPercent >= 200 ? 'pixelated' : 'auto' }}
                      />
                    )}
                    {svgPreviewUrl && (
                      <img
                        src={svgPreviewUrl}
                        alt="Vectorized SVG overlay"
                        className="absolute inset-0 w-full h-full object-contain block"
                        style={{ opacity: overlayOpacity }}
                      />
                    )}
                  </>
                )}

                {diffMode === 'split' && (
                  <>
                    {svgPreviewUrl && (
                      <img
                        src={svgPreviewUrl}
                        alt="Vectorized SVG"
                        className="absolute inset-0 w-full h-full object-contain block"
                      />
                    )}
                    {sourceUrl && (
                      <div
                        className="absolute inset-0 overflow-hidden"
                        style={{
                          clipPath: isRTL
                            ? `inset(0 0 0 ${100 - splitPercent}%)`
                            : `inset(0 ${100 - splitPercent}% 0 0)`,
                        }}
                      >
                        <img
                          src={sourceUrl}
                          alt="Original raster"
                          className="w-full h-full object-contain block"
                          style={{ imageRendering: zoomPercent >= 200 ? 'pixelated' : 'auto' }}
                        />
                      </div>
                    )}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.9)] pointer-events-none"
                      style={isRTL ? { right: `${splitPercent}%` } : { left: `${splitPercent}%` }}
                    />
                  </>
                )}
              </div>
            )}

            {isDragging && (
              <div className="absolute inset-0 bg-teal-950/60 backdrop-blur-sm flex items-center justify-center text-white text-sm font-semibold">
                {s.dropHint}
              </div>
            )}
          </div>

          {/* Zoom (100%..1600%) & Split/Overlay Controls */}
          <div className="border-t border-slate-200/80 dark:border-white/10 px-4 py-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between bg-slate-50/70 dark:bg-slate-950/40">
            <div className="flex items-center gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <ZoomIn className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>{s.zoomLabel}</span>
                <span className="tabular-nums text-slate-900 dark:text-white">{zoomPercent}%</span>
              </div>
              <input
                type="range"
                min={100}
                max={1600}
                step={25}
                value={zoomPercent}
                onChange={(e) => setZoomPercent(Number(e.target.value))}
                className="w-32 sm:w-40 accent-teal-600 cursor-pointer"
              />
              <div className="flex items-center gap-1">
                {QUICK_ZOOMS.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomPercent(z)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                      zoomPercent === z
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-300/80 dark:hover:bg-white/20'
                    }`}
                  >
                    {z}%
                  </button>
                ))}
              </div>
            </div>

            {diffMode === 'split' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {s.splitLabel}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPercent}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="w-28 accent-teal-600 cursor-pointer"
                />
                <span className="tabular-nums w-9 text-end font-semibold">{splitPercent}%</span>
              </div>
            )}

            {diffMode === 'overlay' && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  SVG
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(overlayOpacity * 100)}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value) / 100)}
                  className="w-28 accent-teal-600 cursor-pointer"
                />
                <span className="tabular-nums w-9 text-end font-semibold">
                  {Math.round(overlayOpacity * 100)}%
                </span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-t border-rose-200/70 dark:border-rose-500/30">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Controls Sidebar */}
        <aside className="xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-slate-900/75 backdrop-blur-xl shadow-sm overflow-hidden">
          {/* Tab Switcher */}
          <div className="grid grid-cols-4 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/40">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'text-teal-700 dark:text-teal-300 border-b-2 border-teal-600 bg-white/80 dark:bg-slate-900/80'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span className="truncate max-w-full">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4">
            {activeTab === 'trace' && (
              <>
                {/* Mode Toggle */}
                <div className="grid grid-cols-2 gap-2">
                  {(['monochrome', 'multicolor'] as VectorMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateOption('mode', m)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        options.mode === m
                          ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {s.modes[m]}
                    </button>
                  ))}
                </div>

                {options.mode === 'monochrome' ? (
                  <div className="space-y-3">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                        {s.thresholdMethod}
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(['otsu', 'manual'] as ThresholdMethod[]).map((tm) => (
                          <button
                            key={tm}
                            type="button"
                            onClick={() => updateOption('thresholdMethod', tm)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              options.thresholdMethod === tm
                                ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {s.thresholdMethods[tm]}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {s.thresholdLabel}
                        </span>
                        <span className="tabular-nums font-semibold">
                          {options.thresholdMethod === 'otsu' && result
                            ? result.usedThreshold
                            : options.threshold}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={254}
                        value={options.threshold}
                        disabled={options.thresholdMethod === 'otsu'}
                        onChange={(e) => updateOption('threshold', Number(e.target.value))}
                        className="w-full accent-teal-600 disabled:opacity-50 cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 text-xs font-medium cursor-pointer">
                      <span>{s.invertLabel}</span>
                      <input
                        type="checkbox"
                        checked={options.invert}
                        onChange={(e) => updateOption('invert', e.target.checked)}
                        className="w-4 h-4 accent-teal-600"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <label className="block space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {s.colorCountLabel}
                        </span>
                        <span className="tabular-nums font-semibold">{options.colorCount}</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={32}
                        value={options.colorCount}
                        onChange={(e) => updateOption('colorCount', Number(e.target.value))}
                        className="w-full accent-teal-600 cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 py-1 text-xs font-medium cursor-pointer">
                      <span>{s.stackOverlapLabel}</span>
                      <input
                        type="checkbox"
                        checked={options.stackOverlap}
                        onChange={(e) => updateOption('stackOverlap', e.target.checked)}
                        className="w-4 h-4 accent-teal-600"
                      />
                    </label>
                  </div>
                )}

                <label className="flex items-center justify-between gap-3 py-1 text-xs font-medium border-t border-slate-200/70 dark:border-white/10 pt-3 cursor-pointer">
                  <span>{s.logoSnapLabel}</span>
                  <input
                    type="checkbox"
                    checked={options.logoCleanSnap}
                    onChange={(e) => updateOption('logoCleanSnap', e.target.checked)}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>

                {result && result.paletteHex.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/10">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                      {s.paletteLabel} ({result.paletteHex.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {result.paletteHex.map((hex) => (
                        <div
                          key={hex}
                          title={hex}
                          className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2 py-1 text-[11px] font-mono"
                        >
                          <span
                            className="w-3.5 h-3.5 rounded-sm border border-black/15 shrink-0"
                            style={{ backgroundColor: hex }}
                          />
                          <span>{hex}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTab === 'curve' && (
              <div className="space-y-3.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{s.denoiseLabel}</span>
                    <span className="tabular-nums font-semibold">{options.denoise}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={options.denoise}
                    onChange={(e) => updateOption('denoise', Number(e.target.value))}
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{s.contrastLabel}</span>
                    <span className="tabular-nums font-semibold">{options.contrast.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2.0}
                    step={0.05}
                    value={options.contrast}
                    onChange={(e) => updateOption('contrast', Number(e.target.value))}
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{s.turdSizeLabel}</span>
                    <span className="tabular-nums font-semibold">{options.turdSize} px²</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={2}
                    value={options.turdSize}
                    onChange={(e) => updateOption('turdSize', Number(e.target.value))}
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{s.alphaMaxLabel}</span>
                    <span className="tabular-nums font-semibold">{options.alphaMax.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.5}
                    step={0.05}
                    value={options.alphaMax}
                    onChange={(e) => updateOption('alphaMax', Number(e.target.value))}
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{s.toleranceLabel}</span>
                    <span className="tabular-nums font-semibold">
                      {options.optTolerance.toFixed(2)} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={5.0}
                    step={0.1}
                    value={options.optTolerance}
                    onChange={(e) => updateOption('optTolerance', Number(e.target.value))}
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{s.precisionLabel}</span>
                    <span className="tabular-nums font-semibold">{options.precision}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={options.precision}
                    onChange={(e) => updateOption('precision', Number(e.target.value))}
                    className="w-full accent-teal-600 cursor-pointer"
                  />
                </label>
              </div>
            )}

            {activeTab === 'cut' && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {s.cutPresetHeading}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {cutPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handlePresetClick(preset)}
                      className={`text-start px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        options.cutPreset === preset
                          ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      {s.cutPresets[preset]}
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-xs font-medium cursor-pointer">
                  <span>{s.strokeCutLabel}</span>
                  <input
                    type="checkbox"
                    checked={options.strokeCutMode}
                    onChange={(e) => updateOption('strokeCutMode', e.target.checked)}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
              </div>
            )}

            {activeTab === 'export' && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  {s.exportHeading}
                </div>

                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  disabled={!result}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 shrink-0" />
                  <span>{s.downloadSvg}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadDxf}
                  disabled={!result}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-900 dark:text-white px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Scissors className="w-4 h-4 shrink-0 text-amber-500" />
                  <span>{s.downloadDxf}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleDownloadPdf()}
                  disabled={!result || isExportingPdf}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-900 dark:text-white px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <FileText className="w-4 h-4 shrink-0 text-rose-500" />
                  <span>{s.downloadPdf}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopySvg()}
                  disabled={!result}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 hover:bg-teal-500/20 text-teal-700 dark:text-teal-300 px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                  <span>{copied ? s.copied : s.copySvg}</span>
                </button>

                {result && (
                  <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2.5">
                      <div className="text-slate-500 dark:text-slate-400">{s.fidelityLabel}</div>
                      <div className="text-base font-bold text-teal-700 dark:text-teal-300 mt-0.5">
                        {fidelity ? `${fidelity.scorePercent.toFixed(1)}%` : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-2.5">
                      <div className="text-slate-500 dark:text-slate-400">{s.sizeLabel}</div>
                      <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                        {formatBytes(result.byteSize)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
