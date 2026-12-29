import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { IMAGE_UPSCALER_UI } from '../../i18n/stageI9Strings.ts';
import {
  computeSafeUpscaleDimensions,
  generateUpscalerDemoDataUrl,
  runLocalUpscale,
  UPSCALE_PRESETS,
  type UpscaleFactor,
  type UpscalePreset,
} from '../../lib/imageUpscalerEngine.ts';
import { CompareDividerOverlay } from './BeforeAfterCompare.tsx';
import { ShareResultCardButton } from './ShareResultCardModal.tsx';
import { PHASE3_STRINGS } from '../../i18n/phase3ViralAndSeoStrings.ts';

type ExportFormat = 'png' | 'jpeg' | 'webp';

const MAX_SOURCE_DIM = 2048;

export function ImageUpscalerWorkbench() {
  const { lang, pendingDroppedFile, consumePendingDroppedFile } = useApp();
  const ui = IMAGE_UPSCALER_UI[lang] ?? IMAGE_UPSCALER_UI.en;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ownedUrlsRef = useRef<string[]>([]);

  const [srcDims, setSrcDims] = useState<{ w: number; h: number } | null>(null);
  const [outMeta, setOutMeta] = useState<{ w: number; h: number; scale: number; ms: number; capped: boolean } | null>(
    null
  );
  const [fileName, setFileName] = useState('upscaled-image');
  const [origDataUrl, setOrigDataUrl] = useState<string | null>(null);
  const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);

  const [factor, setFactor] = useState<UpscaleFactor>(2);
  const [preset, setPreset] = useState<UpscalePreset>('photo');
  const [sharpness, setSharpness] = useState(UPSCALE_PRESETS.photo.sharpness);
  const [edgeSmooth, setEdgeSmooth] = useState(UPSCALE_PRESETS.photo.edgeSmooth);
  const [denoise, setDenoise] = useState(UPSCALE_PRESETS.photo.denoise);
  const [clarity, setClarity] = useState(UPSCALE_PRESETS.photo.clarity);
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [exportQuality, setExportQuality] = useState(92);

  const [comparePercent, setComparePercent] = useState(50);
  const [zoomMode, setZoomMode] = useState<'fit' | '1x' | '2x'>('fit');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  useEffect(() => {
    return () => {
      for (const u of ownedUrlsRef.current) URL.revokeObjectURL(u);
      ownedUrlsRef.current = [];
    };
  }, []);

  const runUpscale = useCallback(
    (
      nextFactor: UpscaleFactor,
      nextSharpness: number,
      nextEdgeSmooth: number,
      nextDenoise: number,
      nextClarity: number
    ) => {
      const src = srcCanvasRef.current;
      if (!src) return;
      setIsProcessing(true);
      setProgressPct(10);
      setErrorMsg(null);

      window.setTimeout(() => {
        try {
          const sctx = src.getContext('2d')!;
          const imgData = sctx.getImageData(0, 0, src.width, src.height);
          const result = runLocalUpscale(imgData, {
            factor: nextFactor,
            preset,
            sharpness: nextSharpness,
            edgeSmooth: nextEdgeSmooth,
            denoise: nextDenoise,
            clarity: nextClarity,
            maxOutputDimension: 4096,
            onProgress: (p) => setProgressPct(p),
          });

          const out = document.createElement('canvas');
          out.width = result.outputWidth;
          out.height = result.outputHeight;
          out.getContext('2d')!.putImageData(result.imageData, 0, 0);
          outCanvasRef.current = out;

          setResultDataUrl(out.toDataURL('image/png'));
          setOutMeta({
            w: result.outputWidth,
            h: result.outputHeight,
            scale: result.effectiveScale,
            ms: result.elapsedMs,
            capped: result.cappedByLimit,
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Upscale failed');
        } finally {
          setIsProcessing(false);
          setProgressPct(0);
        }
      }, 24);
    },
    [preset]
  );

  const loadImageSrc = useCallback(
    (src: string, name: string, autoRun = true) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_SOURCE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(img, 0, 0, w, h);
        srcCanvasRef.current = c;

        setSrcDims({ w, h });
        setFileName(name.replace(/\.[^.]+$/, '') || 'upscaled-image');
        setOrigDataUrl(c.toDataURL('image/png'));
        setResultDataUrl(null);
        setOutMeta(null);
        setErrorMsg(null);
        setComparePercent(50);

        if (autoRun) {
          runUpscale(factor, sharpness, edgeSmooth, denoise, clarity);
        }
      };
      img.onerror = () => setErrorMsg(ui.uploadSub);
      img.src = src;
    },
    [factor, sharpness, edgeSmooth, denoise, clarity, runUpscale, ui.uploadSub]
  );

  useEffect(() => {
    if (pendingDroppedFile && pendingDroppedFile.type.startsWith('image/')) {
      const f = consumePendingDroppedFile();
      if (f) {
        const u = URL.createObjectURL(f);
        ownedUrlsRef.current.push(u);
        loadImageSrc(u, f.name);
      }
    }
  }, [pendingDroppedFile, consumePendingDroppedFile, loadImageSrc]);

  const handleFile = (file: File | null | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const u = URL.createObjectURL(file);
    ownedUrlsRef.current.push(u);
    loadImageSrc(u, file.name);
  };

  const handleLoadDemo = () => {
    loadImageSrc(generateUpscalerDemoDataUrl(), 'super-resolution-demo', true);
  };

  const handlePresetClick = (p: UpscalePreset) => {
    setPreset(p);
    const params = UPSCALE_PRESETS[p];
    setSharpness(params.sharpness);
    setEdgeSmooth(params.edgeSmooth);
    setDenoise(params.denoise);
    setClarity(params.clarity);
    if (srcCanvasRef.current) {
      runUpscale(factor, params.sharpness, params.edgeSmooth, params.denoise, params.clarity);
    }
  };

  const handleRunAi = async () => {
    const src = srcCanvasRef.current;
    if (!src) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/images/upscale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: src.toDataURL('image/png'),
          factor,
        }),
      });
      const json = await resp.json();
      if (!resp.ok) {
        throw new Error(`${json.error || 'AI upscale failed'} — ${ui.aiFallbackHint}`);
      }
      if (json.imageDataUrl) {
        const aiImg = new Image();
        aiImg.onload = () => {
          const out = document.createElement('canvas');
          out.width = aiImg.naturalWidth || src.width * factor;
          out.height = aiImg.naturalHeight || src.height * factor;
          out.getContext('2d')!.drawImage(aiImg, 0, 0);
          outCanvasRef.current = out;
          setResultDataUrl(json.imageDataUrl);
          setOutMeta({
            w: out.width,
            h: out.height,
            scale: Math.round((out.width / Math.max(1, src.width)) * 100) / 100,
            ms: 0,
            capped: false,
          });
        };
        aiImg.src = json.imageDataUrl;
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : ui.aiFallbackHint);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    const out = outCanvasRef.current;
    if (!out) return;
    const mime =
      exportFormat === 'jpeg' ? 'image/jpeg' : exportFormat === 'webp' ? 'image/webp' : 'image/png';
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const q = exportFormat === 'png' ? undefined : exportQuality / 100;

    let canvasToExport = out;
    if (exportFormat === 'jpeg') {
      const tmp = document.createElement('canvas');
      tmp.width = out.width;
      tmp.height = out.height;
      const tctx = tmp.getContext('2d')!;
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, tmp.width, tmp.height);
      tctx.drawImage(out, 0, 0);
      canvasToExport = tmp;
    }

    canvasToExport.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName}-${factor}x.${ext}`;
        a.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      },
      mime,
      q
    );
  };

  const predictedTarget = srcDims ? computeSafeUpscaleDimensions(srcDims.w, srcDims.h, factor, 4096) : null;

  if (!srcDims) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              {ui.badgeLocal}
            </span>
            <h2 className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{ui.heading}</h2>
            <p className="mt-1 max-w-2xl text-sm text-[var(--text-secondary)]">{ui.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleLoadDemo}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[var(--btn-primary)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--accent-text)] transition hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-4 w-4" />
            {ui.sampleBtn}
          </button>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex min-h-[340px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
            isDraggingFile
              ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/5'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--btn-primary)]'
          }`}
        >
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--bg-elevated)] text-[var(--accent-text)]">
            <ZoomIn className="h-8 w-8" />
          </div>
          <p className="mt-4 text-lg font-bold text-[var(--text-primary)]">{ui.uploadPrompt}</p>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{ui.uploadSub}</p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      {/* Main Before / After Compare Stage */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <span>{srcDims.w}×{srcDims.h} px</span>
            <span>→</span>
            <span className="font-bold text-[var(--text-primary)]">
              {outMeta ? `${outMeta.w}×${outMeta.h} px (${outMeta.scale}x)` : predictedTarget ? `${predictedTarget.width}×${predictedTarget.height} px` : '—'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="me-1 text-xs text-[var(--text-secondary)]">{ui.zoomLabel}:</span>
            {(['fit', '1x', '2x'] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomMode(z)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold uppercase ${
                  zoomMode === z
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                {z}
              </button>
            ))}
          </div>
        </div>

        {outMeta?.capped && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {ui.dimCapWarning(outMeta.w, outMeta.h)}
          </div>
        )}

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <ZoomPanViewport
          className="rounded-2xl border border-[var(--border-subtle)] bg-[#0f172a]"
          contentClassName="p-3 pb-12"
          requireHandForSinglePointer={true}
        >
          <div
            ref={stageRef}
            className="relative mx-auto w-fit max-w-full overflow-hidden rounded-xl"
            style={
              zoomMode === '1x' && outMeta
                ? { width: `${outMeta.w}px`, maxWidth: 'none' }
                : zoomMode === '2x' && outMeta
                ? { width: `${outMeta.w * 2}px`, maxWidth: 'none' }
                : undefined
            }
          >
            {origDataUrl && resultDataUrl ? (
              <div className="relative select-none overflow-hidden">
                <img
                  src={resultDataUrl}
                  alt={ui.afterLabel}
                  className={
                    zoomMode === 'fit'
                      ? 'block max-h-[68vh] max-w-full object-contain'
                      : 'block h-auto w-full'
                  }
                />
                <div
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
                >
                  <img
                    src={origDataUrl}
                    alt={ui.beforeLabel}
                    className="block h-full w-full object-fill"
                  />
                </div>
                <CompareDividerOverlay
                  containerRef={stageRef}
                  percent={comparePercent}
                  onChange={setComparePercent}
                  originalLabel={ui.beforeLabel}
                  editedLabel={`${ui.afterLabel} ${outMeta ? outMeta.scale + 'x' : factor + 'x'}`}
                />
              </div>
            ) : (
              origDataUrl && (
                <img
                  src={origDataUrl}
                  alt={ui.beforeLabel}
                  className="block max-h-[68vh] max-w-full object-contain"
                />
              )
            )}

            {isProcessing && (
              <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 bg-black/60 text-white backdrop-blur-xs">
                <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
                <span className="text-sm font-semibold">
                  {ui.processing} {progressPct > 0 ? `${progressPct}%` : ''}
                </span>
              </div>
            )}
          </div>
        </ZoomPanViewport>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
          <span>
            {outMeta ? ui.outputSummary(outMeta.w, outMeta.h, outMeta.scale, outMeta.ms) : `${srcDims.w}×${srcDims.h} px`}
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] hover:underline"
          >
            <Upload className="h-3.5 w-3.5" />
            {ui.changeImage}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>
      </div>

      {/* Right Control Panel */}
      <aside className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            {ui.badgeLocal}
          </span>
          <h3 className="mt-1 text-lg font-bold text-[var(--text-primary)]">{ui.heading}</h3>
        </div>

        {/* Scale 2x / 4x */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--text-primary)]">{ui.scaleLabel}</div>
          <div className="grid grid-cols-2 gap-2">
            {([2, 4] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFactor(f);
                  if (srcCanvasRef.current) {
                    runUpscale(f, sharpness, edgeSmooth, denoise, clarity);
                  }
                }}
                className={`min-h-[42px] rounded-xl text-sm font-bold transition ${
                  factor === f
                    ? 'bg-[var(--btn-primary)] text-white shadow-sm'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {f}×
              </button>
            ))}
          </div>
        </div>

        {/* Enhancement Presets */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-[var(--text-primary)]">{ui.presetLabel}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'photo', label: ui.presetPhoto },
                { id: 'crisp', label: ui.presetCrisp },
                { id: 'restore', label: ui.presetRestore },
                { id: 'anime', label: ui.presetAnime },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handlePresetClick(p.id)}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  preset === p.id
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Fine Sliders */}
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{ui.sharpnessLabel}</span>
              <span>{sharpness}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={sharpness}
              onChange={(e) => setSharpness(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{ui.edgeSmoothLabel}</span>
              <span>{edgeSmooth}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={edgeSmooth}
              onChange={(e) => setEdgeSmooth(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{ui.denoiseLabel}</span>
              <span>{denoise}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={denoise}
              onChange={(e) => setDenoise(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>
          <label className="block space-y-1">
            <div className="flex justify-between text-xs text-[var(--text-secondary)]">
              <span>{ui.clarityLabel}</span>
              <span>{clarity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={clarity}
              onChange={(e) => setClarity(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => runUpscale(factor, sharpness, edgeSmooth, denoise, clarity)}
          disabled={isProcessing}
          className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
        >
          <Wand2 className="h-4 w-4" />
          {ui.runLocalBtn}
        </button>

        <button
          type="button"
          onClick={handleRunAi}
          disabled={isProcessing}
          className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--btn-primary)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--accent-text)] transition hover:bg-[var(--bg-elevated)] disabled:opacity-45"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {ui.runAiBtn}
        </button>

        {/* Export Controls */}
        <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
            <span>{ui.exportFormat}</span>
            <div className="flex gap-1">
              {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase ${
                    exportFormat === fmt
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'border border-[var(--border-subtle)] text-[var(--text-primary)]'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : fmt}
                </button>
              ))}
            </div>
          </div>

          {exportFormat !== 'png' && (
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                <span>{ui.exportQuality}</span>
                <span>{exportQuality}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={exportQuality}
                onChange={(e) => setExportQuality(Number(e.target.value))}
                className="w-full accent-[var(--btn-primary)]"
              />
            </label>
          )}

          <button
            type="button"
            onClick={handleDownload}
            disabled={!resultDataUrl}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-45"
          >
            <Download className="h-4 w-4" />
            {ui.downloadBtn}
          </button>

          {resultDataUrl && srcDims && outMeta && (
            <ShareResultCardButton
              buildPayload={() => {
                const p3 = PHASE3_STRINGS[lang]?.shareCard ?? PHASE3_STRINGS.en.shareCard;
                const scaleLabel = `${Number(outMeta.scale.toFixed(1))}×`;
                return {
                  metricHeadline: `${srcDims.w}×${srcDims.h} → ${outMeta.w}×${outMeta.h}`,
                  highlightBadge: p3.upscaledBadge(scaleLabel),
                  toolTitle: ui.heading,
                  downloadName: `${fileName}-${factor}x`,
                  beforeSrc: origDataUrl,
                  afterSrc: resultDataUrl,
                };
              }}
            />
          )}
        </div>

        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{ui.privacyNote}</p>
      </aside>
    </div>
  );
}
