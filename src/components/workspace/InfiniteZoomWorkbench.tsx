import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Film,
  Layers,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { INFINITE_ZOOM_UI } from '../../i18n/infiniteZoomStrings.ts';
import { generateHollowFrameDemoCanvas } from '../../lib/drosteEffectEngine.ts';
import type { DrosteBlendMode } from '../../lib/drosteSpiralEngine.ts';
import {
  DEFAULT_INFINITE_ZOOM_CONFIG,
  clampInfiniteZoomConfig,
  computeInfiniteZoomDimensions,
  exportInfiniteZoomGif,
  exportInfiniteZoomVideo,
  generateCosmicTunnelDemoCanvas,
  renderInfiniteZoomFrameBuffer,
  type InfiniteZoomAA,
  type InfiniteZoomConfig,
  type InfiniteZoomDirection,
  type InfiniteZoomExportResult,
  type InfiniteZoomFormat,
  type InfiniteZoomFps,
  type InfiniteZoomSize,
} from '../../lib/infiniteZoomEngine.ts';
import { formatFileSize } from '../../lib/screenRecorderEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function InfiniteZoomWorkbench() {
  const { lang } = useApp();
  const s = INFINITE_ZOOM_UI[lang] ?? INFINITE_ZOOM_UI.en;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const srcBufferRef = useRef<{ data: Uint8ClampedArray; w: number; h: number } | null>(null);
  const phaseRef = useRef(0);
  const draggingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const [sourceEl, setSourceEl] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [sourceName, setSourceName] = useState('infinite-zoom');
  const [config, setConfig] = useState<InfiniteZoomConfig>(DEFAULT_INFINITE_ZOOM_CONFIG);
  const [isPlaying, setIsPlaying] = useState(true);
  const [phaseDisplay, setPhaseDisplay] = useState(0);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isDraggingCenter, setIsDraggingCenter] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportResult, setExportResult] = useState<InfiniteZoomExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const configRef = useRef(config);
  configRef.current = config;

  const updateConfig = useCallback((patch: Partial<InfiniteZoomConfig>) => {
    setConfig((prev) => clampInfiniteZoomConfig({ ...prev, ...patch }));
  }, []);

  // Build snappy preview RGBA buffer whenever source image changes
  const preparePreviewBuffer = useCallback((el: HTMLImageElement | HTMLCanvasElement) => {
    const srcW = el instanceof HTMLImageElement ? el.naturalWidth : el.width;
    const srcH = el instanceof HTMLImageElement ? el.naturalHeight : el.height;
    const { width, height } = computeInfiniteZoomDimensions(srcW, srcH, 320);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(el, 0, 0, width, height);
    srcBufferRef.current = {
      data: ctx.getImageData(0, 0, width, height).data,
      w: width,
      h: height,
    };
  }, []);

  const loadImageFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const base = file.name.replace(/\.[^/.]+$/, '') || 'infinite-zoom';
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        preparePreviewBuffer(img);
        setSourceEl(img);
        setSourceName(base);
        setExportResult(null);
        setExportError(null);
        phaseRef.current = 0;
        setPhaseDisplay(0);
        URL.revokeObjectURL(url);
      };
      img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    },
    [preparePreviewBuffer]
  );

  // Consume incoming image workflow handoff
  useEffect(() => {
    const payload = consumeWorkflowHandoff('image', 'infinite-zoom-animation');
    if (payload && payload.files.length > 0) {
      loadImageFile(payload.files[0]);
    }
  }, [loadImageFile]);

  const loadTunnelDemo = useCallback(() => {
    const demo = generateCosmicTunnelDemoCanvas(720);
    preparePreviewBuffer(demo);
    setSourceEl(demo);
    setSourceName('neon-portal-zoom');
    setExportResult(null);
    setExportError(null);
    setConfig({
      ...DEFAULT_INFINITE_ZOOM_CONFIG,
      innerScalePct: 48,
      strands: 1,
      twistDeg: 18,
      direction: 'in',
      durationSec: 3,
      cyclesPerLoop: 1,
      blendMode: 'above',
    });
  }, [preparePreviewBuffer]);

  const loadFrameDemo = useCallback(() => {
    const demo = generateHollowFrameDemoCanvas(720);
    preparePreviewBuffer(demo);
    setSourceEl(demo);
    setSourceName('png-frame-zoom');
    setExportResult(null);
    setExportError(null);
    setConfig({
      ...DEFAULT_INFINITE_ZOOM_CONFIG,
      innerScalePct: 58,
      strands: 0,
      twistDeg: 8,
      direction: 'in',
      durationSec: 3,
      cyclesPerLoop: 1,
      blendMode: 'behind',
      preserveTransparency: true,
    });
  }, [preparePreviewBuffer]);

  const paintPreviewAtPhase = useCallback((phase: number) => {
    const buf = srcBufferRef.current;
    const canvas = previewCanvasRef.current;
    if (!buf || !canvas) return;
    if (canvas.width !== buf.w || canvas.height !== buf.h) {
      canvas.width = buf.w;
      canvas.height = buf.h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pixels = renderInfiniteZoomFrameBuffer(
      buf.data,
      buf.w,
      buf.h,
      configRef.current,
      phase,
      1
    );
    ctx.putImageData(new ImageData(pixels, buf.w, buf.h), 0, 0);
  }, []);

  // Re-paint immediately when paused or config changes
  useEffect(() => {
    if (!sourceEl) return;
    paintPreviewAtPhase(phaseRef.current);
  }, [sourceEl, config, paintPreviewAtPhase]);

  // Smooth live animation loop
  useEffect(() => {
    if (!sourceEl || !isPlaying || isExporting) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const dur = Math.max(0.5, configRef.current.durationSec);
      phaseRef.current = (phaseRef.current + dt / dur) % 1;
      paintPreviewAtPhase(phaseRef.current);
      if (now - lastUiUpdate > 80) {
        setPhaseDisplay(phaseRef.current);
        lastUiUpdate = now;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sourceEl, isPlaying, isExporting, paintPreviewAtPhase]);

  const handleExport = useCallback(async () => {
    if (!sourceEl || isExporting) return;
    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);
    setExportResult(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res =
        config.exportFormat === 'gif'
          ? await exportInfiniteZoomGif(
              sourceEl,
              config,
              sourceName,
              setExportProgress,
              controller.signal
            )
          : await exportInfiniteZoomVideo(
              sourceEl,
              config,
              sourceName,
              setExportProgress,
              controller.signal
            );
      setExportResult(res);
      downloadBlob(res.blob, res.filename);
    } catch (err) {
      if ((err as Error)?.message !== 'CANCELLED') {
        setExportError((err as Error)?.message || 'EXPORT_FAILED');
      }
    } finally {
      setIsExporting(false);
      abortRef.current = null;
    }
  }, [sourceEl, config, sourceName, isExporting]);

  const handleCancelExport = () => {
    abortRef.current?.abort();
  };

  const getVideoHandoffFiles = useCallback(async (): Promise<File[]> => {
    if (exportResult && exportResult.actualFormat !== 'gif') {
      return [
        new File([exportResult.blob], exportResult.filename, {
          type: exportResult.mimeType,
        }),
      ];
    }
    if (!sourceEl) return [];
    const res = await exportInfiniteZoomVideo(
      sourceEl,
      { ...config, exportFormat: 'webm', exportSize: 720, fps: 24, antiAliasing: 1 },
      sourceName
    );
    setExportResult(res);
    return [new File([res.blob], res.filename, { type: res.mimeType })];
  }, [exportResult, sourceEl, config, sourceName]);

  const updateCenterFromPointer = (e: React.PointerEvent) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    updateConfig({
      centerX: Math.round(xPct * 10) / 10,
      centerY: Math.round(yPct * 10) / 10,
    });
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadImageFile(f);
          e.target.value = '';
        }}
      />

      {!sourceEl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const f = e.dataTransfer.files?.[0];
            if (f) loadImageFile(f);
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition-colors ${
            isDraggingFile
              ? 'border-[#C209C1] bg-[#C209C1]/10'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
          }`}
        >
          <div className="brand-gradient mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg">
            <Film className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">{s.uploadTitle}</h2>
          <p className="mt-1.5 max-w-xl text-sm text-[var(--text-secondary)]">{s.uploadSubtitle}</p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="brand-gradient inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-md hover:opacity-95"
            >
              <Upload className="h-4 w-4" />
              {s.selectImageBtn}
            </button>
            <button
              type="button"
              onClick={loadTunnelDemo}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              {s.demoTunnelBtn}
            </button>
            <button
              type="button"
              onClick={loadFrameDemo}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Layers className="h-4 w-4 text-[var(--accent-text)]" />
              {s.demoFrameBtn}
            </button>
          </div>

          <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            {s.localBadge}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Sticky Top Action Bar */}
          <div className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/95 px-3 py-2.5 shadow-sm backdrop-blur">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Upload className="h-3.5 w-3.5" />
                {s.changeImageBtn}
              </button>
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {isPlaying ? s.pauseBtn : s.playBtn}
              </button>
              <button
                type="button"
                onClick={() => setConfig(DEFAULT_INFINITE_ZOOM_CONFIG)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {s.resetBtn}
              </button>
            </div>

            <div className="flex items-center gap-2">
              {isExporting ? (
                <button
                  type="button"
                  onClick={handleCancelExport}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700"
                >
                  <X className="h-3.5 w-3.5" />
                  {s.cancelBtn} ({exportProgress}%)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleExport}
                  className="brand-gradient inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-bold text-white shadow-sm hover:opacity-95"
                >
                  <Download className="h-3.5 w-3.5" />
                  {s.exportBtn} ({config.exportFormat.toUpperCase()})
                </button>
              )}
            </div>
          </div>

          {isExporting && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-text)]" />
                  {s.exportingLabel}
                </span>
                <span className="font-mono-tabular text-[var(--accent-text)]">{exportProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-page)]">
                <div
                  className="brand-gradient h-full transition-all duration-150"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            </div>
          )}

          {exportResult && !isExporting && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs">
              <div className="space-y-0.5 text-emerald-800 dark:text-emerald-200">
                <div className="font-bold">
                  {exportResult.filename} · {exportResult.width}×{exportResult.height} ·{' '}
                  {exportResult.frameCount}f · {formatFileSize(exportResult.blob.size)}
                </div>
                {exportResult.isFallback && <div>{s.fallbackNotice}</div>}
              </div>
              <button
                type="button"
                onClick={() => downloadBlob(exportResult.blob, exportResult.filename)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                {s.downloadReadyBtn}
              </button>
            </div>
          )}

          {exportError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {exportError}
            </div>
          )}

          {/* Split View */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left/Center Live Animation Preview */}
            <div className="flex flex-col gap-3 lg:col-span-8">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(true);
                }}
                onDragLeave={() => setIsDraggingFile(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingFile(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) loadImageFile(f);
                }}
                className={`relative min-h-[380px] overflow-hidden rounded-2xl border ${
                  isDraggingFile
                    ? 'border-[#C209C1] bg-[#C209C1]/10'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                }`}
              >
                <ZoomPanViewport
                  className="min-h-[380px] w-full"
                  contentClassName="p-4 pb-12"
                  requireHandForSinglePointer={true}
                >
                <div
                  ref={stageRef}
                  dir="ltr"
                  className="relative inline-block max-w-full select-none rounded-lg shadow-lg"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.22) 75%)',
                    backgroundSize: '18px 18px',
                    backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                  }}
                >
                  <canvas
                    ref={previewCanvasRef}
                    className="block max-h-[500px] min-w-[260px] w-auto max-w-full rounded-lg"
                    style={{ width: '440px', height: 'auto' }}
                  />

                  {/* Draggable Zoom Center Handle */}
                  <div className="pointer-events-none absolute inset-0">
                    {isDraggingCenter && (
                      <>
                        <div
                          className="absolute top-0 bottom-0 w-px bg-white/80 shadow"
                          style={{ left: `${config.centerX}%` }}
                        />
                        <div
                          className="absolute left-0 right-0 h-px bg-white/80 shadow"
                          style={{ top: `${config.centerY}%` }}
                        />
                      </>
                    )}
                    <button
                      type="button"
                      aria-label={s.dragHandleAria}
                      title={s.dragHandleAria}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        draggingRef.current = true;
                        setIsDraggingCenter(true);
                        (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
                        updateCenterFromPointer(e);
                      }}
                      onPointerMove={(e) => {
                        if (!draggingRef.current) return;
                        e.preventDefault();
                        updateCenterFromPointer(e);
                      }}
                      onPointerUp={(e) => {
                        if (!draggingRef.current) return;
                        draggingRef.current = false;
                        setIsDraggingCenter(false);
                        try {
                          (e.currentTarget as HTMLButtonElement).releasePointerCapture(e.pointerId);
                        } catch {
                          // ignore
                        }
                      }}
                      onPointerCancel={() => {
                        draggingRef.current = false;
                        setIsDraggingCenter(false);
                      }}
                      style={{
                        left: `${config.centerX}%`,
                        top: `${config.centerY}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className={`pointer-events-auto absolute flex h-8 w-8 touch-none items-center justify-center rounded-full border-2 border-white bg-[#C209C1]/85 text-white shadow-[0_0_0_2px_rgba(0,0,0,0.45),0_4px_14px_rgba(0,0,0,0.35)] transition-transform ${
                        isDraggingCenter
                          ? 'scale-115 cursor-grabbing ring-4 ring-white/40'
                          : 'cursor-grab hover:scale-110'
                      }`}
                    >
                      <Crosshair className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                </ZoomPanViewport>
              </div>

              {/* Manual Frame Scrubber */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">{s.scrubberLabel}</span>
                  <span className="font-mono-tabular text-[var(--accent-text)]">
                    {Math.round(phaseDisplay * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  value={Math.round(phaseDisplay * 1000)}
                  onChange={(e) => {
                    const p = Number(e.target.value) / 1000;
                    setIsPlaying(false);
                    phaseRef.current = p;
                    setPhaseDisplay(p);
                    paintPreviewAtPhase(p);
                  }}
                  className="w-full accent-[#C209C1]"
                />
                <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={loadTunnelDemo}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    {s.demoTunnelBtn}
                  </button>
                  <button
                    type="button"
                    onClick={loadFrameDemo}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    {s.demoFrameBtn}
                  </button>
                </div>
              </div>

              {/* Video Workflow Handoff Bar (Video Compressor & Reels/TikTok Trimmer) */}
              <WorkflowHandoffBar kind="video" getFiles={getVideoHandoffFiles} />
            </div>

            {/* Right Control Panel */}
            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 lg:col-span-4">
              {/* 1. Nested Copy Settings */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[var(--text-primary)]">{s.nestedGroup}</h3>
                  <button
                    type="button"
                    onClick={() => updateConfig({ centerX: 50, centerY: 50 })}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    {s.centerBtn}
                  </button>
                </div>

                <SliderRow
                  label={s.innerScaleLabel}
                  value={config.innerScalePct}
                  unit="%"
                  min={15}
                  max={80}
                  onChange={(v) => updateConfig({ innerScalePct: v })}
                />

                <div className="grid grid-cols-2 gap-2">
                  <SliderRow
                    label={s.centerXLabel}
                    value={config.centerX}
                    unit="%"
                    min={0}
                    max={100}
                    step={0.5}
                    onChange={(v) => updateConfig({ centerX: v })}
                  />
                  <SliderRow
                    label={s.centerYLabel}
                    value={config.centerY}
                    unit="%"
                    min={0}
                    max={100}
                    step={0.5}
                    onChange={(v) => updateConfig({ centerY: v })}
                  />
                </div>
                <p className="rounded-lg bg-[var(--bg-page)] px-2 py-1 text-[10px] text-[var(--text-secondary)]">
                  {s.dragHint}
                </p>

                <SliderRow
                  label={s.twistLabel}
                  value={config.twistDeg}
                  unit="°"
                  min={-180}
                  max={180}
                  onChange={(v) => updateConfig({ twistDeg: v })}
                />
              </div>

              {/* 2. Animation Settings */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <h3 className="text-xs font-bold text-[var(--text-primary)]">{s.animGroup}</h3>

                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'in', label: s.zoomInOpt },
                      { id: 'out', label: s.zoomOutOpt },
                    ] as Array<{ id: InfiniteZoomDirection; label: string }>
                  ).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updateConfig({ direction: d.id })}
                      className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold ${
                        config.direction === d.id
                          ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <SliderRow
                    label={s.durationLabel}
                    value={config.durationSec}
                    unit="s"
                    min={1.5}
                    max={12}
                    step={0.5}
                    onChange={(v) => updateConfig({ durationSec: v })}
                  />
                  <SliderRow
                    label={s.cyclesLabel}
                    value={config.cyclesPerLoop}
                    unit="×"
                    min={1}
                    max={4}
                    step={1}
                    onChange={(v) => updateConfig({ cyclesPerLoop: v })}
                  />
                </div>

                {/* Strands (-6..+6) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--text-primary)]">{s.strandsLabel}</span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => updateConfig({ strands: Math.max(-6, config.strands - 1) })}
                        className="flex h-5 w-5 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-page)]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="font-mono-tabular min-w-[26px] text-center font-bold text-[var(--accent-text)]">
                        {config.strands > 0 ? `+${config.strands}` : config.strands}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateConfig({ strands: Math.min(6, config.strands + 1) })}
                        className="flex h-5 w-5 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-page)]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={1}
                    value={config.strands}
                    onChange={(e) => updateConfig({ strands: Number(e.target.value) })}
                    className="w-full accent-[#C209C1]"
                  />
                  <p className="text-[10px] text-[var(--text-secondary)]">{s.strandsNote}</p>
                </div>

                <SliderRow
                  label={s.globalRotLabel}
                  value={config.globalRotationDeg}
                  unit="°"
                  min={-180}
                  max={180}
                  onChange={(v) => updateConfig({ globalRotationDeg: v })}
                />
              </div>

              {/* 3. Blend Mode */}
              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                <span className="text-xs font-bold text-[var(--text-primary)]">{s.blendGroup}</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'above', label: s.blendAbove },
                      { id: 'behind', label: s.blendBehind },
                    ] as Array<{ id: DrosteBlendMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateConfig({ blendMode: m.id })}
                      className={`min-h-[34px] rounded-lg border px-2 text-[11px] font-semibold ${
                        config.blendMode === m.id
                          ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Quality & Export Settings */}
              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
                <h3 className="text-xs font-bold text-[var(--text-primary)]">{s.exportGroup}</h3>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-primary)]">{s.formatLabel}</span>
                  <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                    {(['gif', 'webm', 'mp4'] as InfiniteZoomFormat[]).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => updateConfig({ exportFormat: fmt })}
                        className={`px-2.5 py-1 text-[11px] font-bold uppercase ${
                          config.exportFormat === fmt
                            ? 'brand-gradient text-white'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {fmt}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-primary)]">{s.sizeLabel}</span>
                  <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                    {([400, 720, 1080] as InfiniteZoomSize[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => updateConfig({ exportSize: sz })}
                        className={`px-2 py-1 text-[11px] font-bold ${
                          config.exportSize === sz
                            ? 'brand-gradient text-white'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {sz}px
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-primary)]">{s.fpsLabel}</span>
                  <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                    {([24, 30, 50] as InfiniteZoomFps[]).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() => updateConfig({ fps })}
                        className={`px-2.5 py-1 text-[11px] font-bold ${
                          config.fps === fps
                            ? 'brand-gradient text-white'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {fps}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[var(--text-primary)]">{s.aaLabel}</span>
                  <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                    {([1, 2] as InfiniteZoomAA[]).map((aa) => (
                      <button
                        key={aa}
                        type="button"
                        onClick={() => updateConfig({ antiAliasing: aa })}
                        className={`min-w-[38px] px-2.5 py-1 text-[11px] font-bold ${
                          config.antiAliasing === aa
                            ? 'brand-gradient text-white'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {aa}x
                      </button>
                    ))}
                  </div>
                </div>

                {config.exportFormat === 'gif' && (
                  <label className="flex cursor-pointer items-center justify-between gap-2 text-[11px] font-semibold text-[var(--text-primary)]">
                    <span>{s.preserveTransparencyLabel}</span>
                    <input
                      type="checkbox"
                      checked={config.preserveTransparency}
                      onChange={(e) => updateConfig({ preserveTransparency: e.target.checked })}
                      className="h-4 w-4 accent-[#C209C1]"
                    />
                  </label>
                )}

                {!(config.exportFormat === 'gif' && config.preserveTransparency) && (
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-[var(--text-secondary)]">{s.bgColorLabel}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[var(--text-primary)]">
                        {config.bgColor}
                      </span>
                      <input
                        type="color"
                        value={config.bgColor}
                        onChange={(e) => updateConfig({ bgColor: e.target.value })}
                        className="h-7 w-9 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Localized Comparison Table (all 15 languages) */}
      <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{s.comparisonTitle}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--bg-page)] text-[var(--text-secondary)]">
                {s.compHeaders.map((h, i) => (
                  <th
                    key={i}
                    className={`border-b border-[var(--border-subtle)] px-4 py-2.5 text-start font-bold ${
                      i === 1 ? 'text-[var(--accent-text)]' : ''
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {s.compRows.map((row, ri) => (
                <tr key={ri} className="border-b border-[var(--border-subtle)] last:border-b-0">
                  {row.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`px-4 py-2.5 ${
                        ci === 0
                          ? 'font-semibold text-[var(--text-primary)]'
                          : ci === 1
                            ? 'font-semibold text-emerald-700 dark:text-emerald-300'
                            : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SliderRow({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className="truncate font-semibold text-[var(--text-primary)]">{label}</span>
        <span className="font-mono-tabular shrink-0 text-[var(--accent-text)]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#C209C1]"
      />
    </div>
  );
}
