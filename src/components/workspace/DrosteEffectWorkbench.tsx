import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  Eye,
  Frame,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { DROSTE_EFFECT_UI } from '../../i18n/drosteEffectStrings.ts';
import {
  DEFAULT_DROSTE_EFFECT_CONFIG,
  clampDrosteEffectConfig,
  generateHollowFrameDemoCanvas,
  generateNestedPosterDemoCanvas,
  renderDrosteEffectCanvas,
  type DrosteEffectAA,
  type DrosteEffectBlendMode,
  type DrosteEffectConfig,
  type DrosteRenderStats,
} from '../../lib/drosteEffectEngine.ts';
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

export function DrosteEffectWorkbench() {
  const { lang } = useApp();
  const s = DROSTE_EFFECT_UI[lang] ?? DROSTE_EFFECT_UI.en;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);

  const [sourceEl, setSourceEl] = useState<HTMLImageElement | HTMLCanvasElement | null>(null);
  const [sourceName, setSourceName] = useState<string>('droste-art');
  const [config, setConfig] = useState<DrosteEffectConfig>(DEFAULT_DROSTE_EFFECT_CONFIG);
  const [stats, setStats] = useState<DrosteRenderStats | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isDraggingCenter, setIsDraggingCenter] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportFile, setExportFile] = useState<File | null>(null);

  const updateConfig = useCallback((patch: Partial<DrosteEffectConfig>) => {
    setConfig((prev) => clampDrosteEffectConfig({ ...prev, ...patch }));
  }, []);

  const loadImageFile = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;
    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'droste-art';
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setSourceEl(img);
      setSourceName(baseName);
      setShowOriginal(false);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, []);

  // Consume incoming workflow handoff (e.g., from Background Remover or Converter)
  useEffect(() => {
    const payload = consumeWorkflowHandoff('image', 'droste-effect-generator');
    if (payload && payload.files.length > 0) {
      loadImageFile(payload.files[0]);
    }
  }, [loadImageFile]);

  const loadHollowFrameDemo = useCallback(() => {
    const demo = generateHollowFrameDemoCanvas(800);
    setSourceEl(demo);
    setSourceName('hollow-png-frame');
    setShowOriginal(false);
    setConfig({
      ...DEFAULT_DROSTE_EFFECT_CONFIG,
      scalePct: 72,
      centerX: 50,
      centerY: 50,
      rotationDeg: 6,
      blendMode: 'behind',
      antiAliasing: 2,
      preserveTransparency: true,
    });
  }, []);

  const loadPosterDemo = useCallback(() => {
    const demo = generateNestedPosterDemoCanvas(800);
    setSourceEl(demo);
    setSourceName('nested-poster');
    setShowOriginal(false);
    setConfig({
      ...DEFAULT_DROSTE_EFFECT_CONFIG,
      scalePct: 60,
      centerX: 50,
      centerY: 50,
      rotationDeg: 8,
      blendMode: 'above',
      antiAliasing: 2,
      preserveTransparency: true,
    });
  }, []);

  // Render preview canvas whenever source, config, or drag state changes
  useEffect(() => {
    if (!sourceEl || !previewCanvasRef.current) return;
    const outCanvas = previewCanvasRef.current;

    if (showOriginal) {
      const w = sourceEl instanceof HTMLImageElement ? sourceEl.naturalWidth : sourceEl.width;
      const h = sourceEl instanceof HTMLImageElement ? sourceEl.naturalHeight : sourceEl.height;
      outCanvas.width = Math.max(1, w);
      outCanvas.height = Math.max(1, h);
      const ctx = outCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
        ctx.drawImage(sourceEl, 0, 0, outCanvas.width, outCanvas.height);
      }
      return;
    }

    const { canvas, stats: nextStats } = renderDrosteEffectCanvas(sourceEl, config, {
      maxDim: isDraggingCenter ? 420 : 880,
      aaOverride: isDraggingCenter ? 1 : config.antiAliasing,
    });
    outCanvas.width = canvas.width;
    outCanvas.height = canvas.height;
    const ctx = outCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(canvas, 0, 0);
    }
    setStats(nextStats);
  }, [sourceEl, config, showOriginal, isDraggingCenter]);

  // Keep a lightweight handoff File synced lazily when source/config settles
  const getHandoffFiles = useCallback(async (): Promise<File[]> => {
    if (!sourceEl) return [];
    const { canvas } = renderDrosteEffectCanvas(sourceEl, config, {
      maxDim: 1920,
      aaOverride: config.antiAliasing,
    });
    return await new Promise<File[]>((resolve) => {
      canvas.toBlob((blob) => {
        if (!blob) return resolve([]);
        const f = new File([blob], `${sourceName}-droste.png`, { type: 'image/png' });
        setExportFile(f);
        resolve([f]);
      }, 'image/png');
    });
  }, [sourceEl, config, sourceName]);

  const handleExportPng = useCallback(async () => {
    if (!sourceEl || isExporting) return;
    setIsExporting(true);
    try {
      await new Promise((r) => setTimeout(r, 20));
      const maxDim = config.antiAliasing === 3 ? 1800 : config.antiAliasing === 2 ? 2200 : 2800;
      const { canvas } = renderDrosteEffectCanvas(sourceEl, config, {
        maxDim,
        aaOverride: config.antiAliasing,
      });
      await new Promise<void>((resolve) => {
        canvas.toBlob((blob) => {
          if (blob) {
            const filename = `${sourceName}-droste-exact.png`;
            setExportFile(new File([blob], filename, { type: 'image/png' }));
            downloadBlob(blob, filename);
          }
          resolve();
        }, 'image/png');
      });
    } finally {
      setIsExporting(false);
    }
  }, [sourceEl, config, sourceName, isExporting]);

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
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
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
            <Frame className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)]">{s.uploadTitle}</h2>
          <p className="mt-1.5 max-w-xl text-sm text-[var(--text-secondary)]">{s.uploadSubtitle}</p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="brand-gradient inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white shadow-md transition-opacity hover:opacity-95"
            >
              <Upload className="h-4 w-4" />
              {s.selectImageBtn}
            </button>
            <button
              type="button"
              onClick={loadHollowFrameDemo}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              {s.demoFrameBtn}
            </button>
            <button
              type="button"
              onClick={loadPosterDemo}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <ImageIcon className="h-4 w-4 text-[var(--accent-text)]" />
              {s.demoPosterBtn}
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
                onClick={() => setShowOriginal((v) => !v)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                  showOriginal
                    ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                {showOriginal ? s.compareBefore : s.compareAfter}
              </button>
              <button
                type="button"
                onClick={() => setConfig(DEFAULT_DROSTE_EFFECT_CONFIG)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {s.resetBtn}
              </button>
            </div>

            <div className="flex items-center gap-2">
              {stats?.hasTransparency && (
                <span className="hidden rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 sm:inline-flex">
                  {s.pngDetectedBadge}
                </span>
              )}
              <button
                type="button"
                disabled={isExporting}
                onClick={handleExportPng}
                className="brand-gradient inline-flex min-h-[38px] items-center gap-2 rounded-lg px-4 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 disabled:opacity-60"
              >
                {isExporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                {isExporting ? s.exportingLabel : s.exportPngBtn}
              </button>
            </div>
          </div>

          {/* Split View: Canvas Stage + Pro Control Panel */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Live Interactive Preview */}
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
                    className="block max-h-[540px] w-auto max-w-full rounded-lg"
                  />

                  {!showOriginal && (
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
                            // ignore if capture already released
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
                  )}
                </div>
                </ZoomPanViewport>
              </div>

              {/* Compact Stats + Demo Switchers */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-4 text-[var(--text-secondary)]">
                  <span>
                    {s.depthStat}:{' '}
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {stats ? stats.maxDepthUsed : '—'}
                    </strong>
                  </span>
                  <span>
                    {s.timeStat}:{' '}
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {stats ? `${stats.renderMs}ms` : '—'}
                    </strong>
                  </span>
                  <span>
                    <strong className="font-mono-tabular text-[var(--text-primary)]">
                      {stats ? `${stats.width}×${stats.height}` : '—'}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={loadHollowFrameDemo}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    {s.demoFrameBtn}
                  </button>
                  <button
                    type="button"
                    onClick={loadPosterDemo}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    {s.demoPosterBtn}
                  </button>
                </div>
              </div>

              {/* Workflow Handoff Bar */}
              <WorkflowHandoffBar
                kind="image"
                getFiles={() => (exportFile ? [exportFile] : getHandoffFiles())}
              />
            </div>

            {/* Right Control Panel */}
            <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4 lg:col-span-4">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{s.controlsTitle}</h3>
                <span className="font-mono-tabular text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  100% Local
                </span>
              </div>

              {/* Scale (%) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">{s.scaleLabel}</span>
                  <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                    {config.scalePct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={90}
                  step={1}
                  value={config.scalePct}
                  onChange={(e) => updateConfig({ scalePct: Number(e.target.value) })}
                  className="w-full accent-[#C209C1]"
                />
                <p className="text-[11px] text-[var(--text-secondary)]">{s.scaleHint}</p>
              </div>

              {/* Center X / Y */}
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)]">
                    <Crosshair className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    {s.dragHandleAria}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateConfig({ centerX: 50, centerY: 50 })}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    {s.centerBtn}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="mb-0.5 flex justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)]">{s.centerXLabel}</span>
                      <span className="font-mono-tabular text-[var(--accent-text)]">
                        {config.centerX}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={config.centerX}
                      onChange={(e) => updateConfig({ centerX: Number(e.target.value) })}
                      className="w-full accent-[#C209C1]"
                    />
                  </div>
                  <div>
                    <div className="mb-0.5 flex justify-between text-[11px]">
                      <span className="text-[var(--text-secondary)]">{s.centerYLabel}</span>
                      <span className="font-mono-tabular text-[var(--accent-text)]">
                        {config.centerY}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={0.5}
                      value={config.centerY}
                      onChange={(e) => updateConfig({ centerY: Number(e.target.value) })}
                      className="w-full accent-[#C209C1]"
                    />
                  </div>
                </div>
                <p className="rounded-lg bg-[var(--bg-page)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
                  {s.dragHint}
                </p>
              </div>

              {/* Rotation per Level */}
              <div className="space-y-1 border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">{s.rotationLabel}</span>
                  <span className="font-mono-tabular font-bold text-[var(--accent-text)]">
                    {config.rotationDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  value={config.rotationDeg}
                  onChange={(e) => updateConfig({ rotationDeg: Number(e.target.value) })}
                  className="w-full accent-[#C209C1]"
                />
              </div>

              {/* Blend Mode */}
              <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-primary)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  {s.blendModeLabel}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'above', label: s.blendAbove },
                      { id: 'behind', label: s.blendBehind },
                    ] as Array<{ id: DrosteEffectBlendMode; label: string }>
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => updateConfig({ blendMode: mode.id })}
                      className={`min-h-[38px] rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                        config.blendMode === mode.id
                          ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                {config.blendMode === 'behind' && (
                  <p className="text-[11px] text-[var(--text-secondary)]">{s.blendBehindTip}</p>
                )}
              </div>

              {/* Anti-Aliasing (1x, 2x, 3x) */}
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {s.antiAliasingLabel}
                </span>
                <div className="inline-flex overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                  {([1, 2, 3] as DrosteEffectAA[]).map((aa) => (
                    <button
                      key={aa}
                      type="button"
                      onClick={() => updateConfig({ antiAliasing: aa })}
                      className={`min-w-[40px] px-2.5 py-1 text-xs font-bold transition-colors ${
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

              {/* Preserve Transparency */}
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <span>{s.preserveTransparencyLabel}</span>
                  <input
                    type="checkbox"
                    checked={config.preserveTransparency}
                    onChange={(e) => updateConfig({ preserveTransparency: e.target.checked })}
                    className="h-4 w-4 accent-[#C209C1]"
                  />
                </label>

                {!config.preserveTransparency && (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">{s.bgColorLabel}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tabular text-[11px] text-[var(--text-primary)]">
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
