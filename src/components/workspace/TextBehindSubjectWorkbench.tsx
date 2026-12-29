import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  MousePointer2,
  Paintbrush,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { TEXT_BEHIND_SUBJECT_UI } from '../../i18n/textBehindSubjectStrings.ts';
import {
  DEFAULT_BG_REMOVER_SETTINGS,
  renderSampleSubjectCanvas,
  type BgHintMode,
  type BgRemoverSettings,
} from '../../lib/aiBgRemoverEngine.ts';
import { loadImageOrHeicFromFile } from '../../lib/heicDecoder.ts';
import {
  applyMaskBrushStroke,
  buildRefinedCutoutRgba,
  computeSubjectMask,
  createDefaultTextLayer,
  hitTestTextLayer,
  renderFullResolutionExportBlob,
  renderTextBehindComposition,
  TEXT_BEHIND_BLEND_MODES,
  TEXT_BEHIND_FONT_PRESETS,
  type TextDirectionMode,
  type TextExportFormat,
  type TextLayer,
  type TextLayerBounds,
} from '../../lib/textBehindSubjectEngine.ts';

type InspectorTab = 'text' | 'style' | 'effects' | 'mask' | 'export';
type ViewMode = 'composite' | 'original' | 'mask';
type BrushMode = 'none' | 'restore' | 'erase';

const MAX_WORKING_EDGE = 1280;
const WEIGHT_OPTIONS = [400, 500, 600, 700, 800, 900];

export function TextBehindSubjectWorkbench() {
  const { lang } = useApp();
  const ui = TEXT_BEHIND_SUBJECT_UI[lang] || TEXT_BEHIND_SUBJECT_UI.en;
  const isRtl = isRtlLanguage(lang);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const workingBaseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cutoutCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullSourceRef = useRef<CanvasImageSource | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const srcImageDataRef = useRef<ImageData | null>(null);
  const baseAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const userMaskRef = useRef<Int8Array | null>(null);
  const maskHistoryRef = useRef<Int8Array[]>([]);
  const boundsMapRef = useRef<Map<string, TextLayerBounds>>(new Map());

  const dragStateRef = useRef<{
    kind: 'none' | 'text' | 'brush';
    layerId: string | null;
    offsetX: number;
    offsetY: number;
  }>({ kind: 'none', layerId: null, offsetX: 0, offsetY: 0 });

  const [sourceName, setSourceName] = useState('');
  const [fullDims, setFullDims] = useState<{ w: number; h: number } | null>(null);
  const [workDims, setWorkDims] = useState<{ w: number; h: number } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isSegmenting, setIsSegmenting] = useState(false);
  const [maskStats, setMaskStats] = useState<{ pct: number; ms: number } | null>(null);
  const [maskVersion, setMaskVersion] = useState(0);
  const [undoDepth, setUndoDepth] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('composite');
  const [activeTab, setActiveTab] = useState<InspectorTab>('text');
  const [brushMode, setBrushMode] = useState<BrushMode>('none');
  const [brushSize, setBrushSize] = useState(28);
  const [featherPx, setFeatherPx] = useState(2);

  const [segSettings, setSegSettings] = useState<BgRemoverSettings>({
    ...DEFAULT_BG_REMOVER_SETTINGS,
  });

  const [layers, setLayers] = useState<TextLayer[]>(() => [
    createDefaultTextLayer(0, { isRtl }),
  ]);
  const [selectedLayerId, setSelectedLayerId] = useState<string>(() => '');

  const [exportFormat, setExportFormat] = useState<TextExportFormat>('image/png');
  const [exportQuality, setExportQuality] = useState(0.92);
  const [isExporting, setIsExporting] = useState(false);

  // Initialize selectedLayerId once on mount
  useEffect(() => {
    if (!selectedLayerId && layers[0]) {
      setSelectedLayerId(layers[0].id);
    }
  }, [layers, selectedLayerId]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const selectedLayer = useMemo(
    () => layers.find((l) => l.id === selectedLayerId) ?? layers[0] ?? null,
    [layers, selectedLayerId]
  );

  // Rebuild cached cutout canvas whenever feather, dehalo, or manual brush mask changes
  const rebuildCutoutCanvas = useCallback(() => {
    const srcData = srcImageDataRef.current;
    const baseAlpha = baseAlphaRef.current;
    if (!srcData || !baseAlpha) return;

    const refined = buildRefinedCutoutRgba(
      srcData.data,
      baseAlpha,
      userMaskRef.current,
      srcData.width,
      srcData.height,
      featherPx,
      segSettings.dehalo
    );

    let cutout = cutoutCanvasRef.current;
    if (!cutout) {
      cutout = document.createElement('canvas');
      cutoutCanvasRef.current = cutout;
    }
    if (cutout.width !== srcData.width || cutout.height !== srcData.height) {
      cutout.width = srcData.width;
      cutout.height = srcData.height;
    }
    const ctx = cutout.getContext('2d');
    if (ctx) {
      ctx.putImageData(new ImageData(refined, srcData.width, srcData.height), 0, 0);
    }
    setMaskVersion((v) => v + 1);
  }, [featherPx, segSettings.dehalo]);

  // Run segmentation using the existing aiBgRemoverEngine module and cache result
  const runSegmentation = useCallback(
    (settings: BgRemoverSettings, resetUserMask = false) => {
      const srcData = srcImageDataRef.current;
      if (!srcData) return;
      setIsSegmenting(true);
      window.setTimeout(() => {
        try {
          const result = computeSubjectMask(
            srcData.data,
            srcData.width,
            srcData.height,
            settings
          );
          baseAlphaRef.current = result.alpha;
          if (resetUserMask || !userMaskRef.current) {
            userMaskRef.current = new Int8Array(srcData.width * srcData.height);
            maskHistoryRef.current = [];
            setUndoDepth(0);
          }
          setMaskStats({ pct: result.foregroundRatio, ms: result.elapsedMs });

          const refined = buildRefinedCutoutRgba(
            srcData.data,
            result.alpha,
            userMaskRef.current,
            srcData.width,
            srcData.height,
            featherPx,
            settings.dehalo
          );
          let cutout = cutoutCanvasRef.current;
          if (!cutout) {
            cutout = document.createElement('canvas');
            cutoutCanvasRef.current = cutout;
          }
          cutout.width = srcData.width;
          cutout.height = srcData.height;
          const ctx = cutout.getContext('2d');
          if (ctx) {
            ctx.putImageData(new ImageData(refined, srcData.width, srcData.height), 0, 0);
          }
          setMaskVersion((v) => v + 1);
        } finally {
          setIsSegmenting(false);
        }
      }, 16);
    },
    [featherPx]
  );

  // Re-composite cutout whenever feather or dehalo changes (without re-running LAB segmentation)
  useEffect(() => {
    if (baseAlphaRef.current && srcImageDataRef.current) {
      rebuildCutoutCanvas();
    }
  }, [featherPx, segSettings.dehalo, rebuildCutoutCanvas]);

  // Draw live preview canvas
  const paintPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const base = workingBaseCanvasRef.current;
    if (!canvas || !base || !workDims) return;
    if (canvas.width !== workDims.w || canvas.height !== workDims.h) {
      canvas.width = workDims.w;
      canvas.height = workDims.h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    boundsMapRef.current = renderTextBehindComposition(
      ctx,
      base,
      cutoutCanvasRef.current,
      layers,
      workDims.w,
      workDims.h,
      {
        selectedLayerId: brushMode === 'none' ? selectedLayerId : null,
        showSelectionGuide: brushMode === 'none' && viewMode === 'composite',
        viewMode,
      }
    );
  }, [brushMode, layers, selectedLayerId, viewMode, workDims, maskVersion]);

  useEffect(() => {
    paintPreview();
  }, [paintPreview]);

  // Ensure web fonts trigger redraw immediately after finishing load
  useEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.load) return;
    const activeFamilies = Array.from(new Set(layers.map((l) => l.fontFamily)));
    activeFamilies.forEach((fam) => {
      document.fonts
        .load(`700 48px ${fam}`)
        .then(() => paintPreview())
        .catch(() => {});
    });
  }, [layers, paintPreview]);

  const ingestSource = useCallback(
    (source: HTMLImageElement | HTMLCanvasElement, natW: number, natH: number, name: string) => {
      setErrorMsg(null);
      fullSourceRef.current = source;
      setSourceName(name.replace(/\.[^.]+$/, '') || 'text-behind-subject');
      setFullDims({ w: natW, h: natH });

      const scale = Math.min(1, MAX_WORKING_EDGE / Math.max(natW, natH));
      const w = Math.max(1, Math.round(natW * scale));
      const h = Math.max(1, Math.round(natH * scale));
      setWorkDims({ w, h });

      const baseCanvas = document.createElement('canvas');
      baseCanvas.width = w;
      baseCanvas.height = h;
      const bCtx = baseCanvas.getContext('2d', { willReadFrequently: true });
      if (!bCtx) return;
      bCtx.drawImage(source, 0, 0, w, h);
      workingBaseCanvasRef.current = baseCanvas;
      srcImageDataRef.current = bCtx.getImageData(0, 0, w, h);
      userMaskRef.current = new Int8Array(w * h);
      maskHistoryRef.current = [];
      setUndoDepth(0);
      setViewMode('composite');
      setBrushMode('none');

      runSegmentation(segSettings, true);
    },
    [runSegmentation, segSettings]
  );

  const handleFileSelected = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setErrorMsg(null);
      try {
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        const loaded = await loadImageOrHeicFromFile(file);
        objectUrlRef.current = loaded.objectUrl;
        ingestSource(
          loaded.image,
          loaded.image.naturalWidth || 800,
          loaded.image.naturalHeight || 800,
          file.name
        );
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load image file.');
      }
    },
    [ingestSource]
  );

  const handleLoadSample = useCallback(
    (kind: 'portrait' | 'product') => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      const sampleCanvas = renderSampleSubjectCanvas(kind);
      ingestSource(sampleCanvas, sampleCanvas.width, sampleCanvas.height, `${kind}-sample`);
    },
    [ingestSource]
  );

  // Clipboard paste support (Ctrl+V / Cmd+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            void handleFileSelected(new File([blob], `pasted-${Date.now()}.${ext}`, { type: blob.type }));
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFileSelected]);

  // Layer mutators
  const updateLayer = useCallback((id: string, patch: Partial<TextLayer>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }, []);

  const handleAddLayer = () => {
    const next = createDefaultTextLayer(layers.length, { isRtl });
    setLayers((prev) => [...prev, next]);
    setSelectedLayerId(next.id);
    setBrushMode('none');
    setActiveTab('text');
  };

  const handleDuplicateLayer = (id: string) => {
    const target = layers.find((l) => l.id === id);
    if (!target) return;
    const copy: TextLayer = {
      ...target,
      id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      x: Math.min(0.92, target.x + 0.04),
      y: Math.min(0.92, target.y + 0.06),
    };
    setLayers((prev) => [...prev, copy]);
    setSelectedLayerId(copy.id);
  };

  const handleDeleteLayer = (id: string) => {
    if (layers.length <= 1) return;
    setLayers((prev) => {
      const filtered = prev.filter((l) => l.id !== id);
      if (selectedLayerId === id && filtered[0]) {
        setSelectedLayerId(filtered[0].id);
      }
      return filtered;
    });
  };

  const handleMoveLayerOrder = (id: string, dir: -1 | 1) => {
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  // Pointer helpers for direct canvas drag & mask brush refine
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
      nx: (e.clientX - rect.left) / rect.width,
      ny: (e.clientY - rect.top) / rect.height,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt || !workDims) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    if (brushMode !== 'none' && userMaskRef.current) {
      // Save undo snapshot before painting stroke
      const snap = new Int8Array(userMaskRef.current);
      maskHistoryRef.current = [...maskHistoryRef.current.slice(-14), snap];
      setUndoDepth(maskHistoryRef.current.length);
      dragStateRef.current = { kind: 'brush', layerId: null, offsetX: 0, offsetY: 0 };
      applyMaskBrushStroke(
        userMaskRef.current,
        workDims.w,
        workDims.h,
        pt.x,
        pt.y,
        brushSize,
        brushMode === 'restore' ? 1 : -1
      );
      rebuildCutoutCanvas();
      return;
    }

    const hitId = hitTestTextLayer(pt.x, pt.y, boundsMapRef.current, layers);
    if (hitId) {
      const target = layers.find((l) => l.id === hitId);
      if (target) {
        setSelectedLayerId(hitId);
        dragStateRef.current = {
          kind: 'text',
          layerId: hitId,
          offsetX: pt.nx - target.x,
          offsetY: pt.ny - target.y,
        };
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = dragStateRef.current;
    if (st.kind === 'none') return;
    const pt = getCanvasPoint(e);
    if (!pt || !workDims) return;

    if (st.kind === 'brush' && userMaskRef.current) {
      applyMaskBrushStroke(
        userMaskRef.current,
        workDims.w,
        workDims.h,
        pt.x,
        pt.y,
        brushSize,
        brushMode === 'restore' ? 1 : -1
      );
      rebuildCutoutCanvas();
      return;
    }

    if (st.kind === 'text' && st.layerId) {
      const nx = Math.max(0.02, Math.min(0.98, pt.nx - st.offsetX));
      const ny = Math.max(0.02, Math.min(0.98, pt.ny - st.offsetY));
      updateLayer(st.layerId, { x: nx, y: ny });
    }
  };

  const handleCanvasPointerUp = () => {
    dragStateRef.current = { kind: 'none', layerId: null, offsetX: 0, offsetY: 0 };
  };

  const handleUndoBrush = () => {
    if (maskHistoryRef.current.length === 0) return;
    const prev = maskHistoryRef.current.pop()!;
    userMaskRef.current = prev;
    setUndoDepth(maskHistoryRef.current.length);
    rebuildCutoutCanvas();
  };

  const handleResetBrushMask = () => {
    if (!workDims) return;
    userMaskRef.current = new Int8Array(workDims.w * workDims.h);
    maskHistoryRef.current = [];
    setUndoDepth(0);
    rebuildCutoutCanvas();
  };

  const handleExport = async () => {
    if (!fullSourceRef.current || !cutoutCanvasRef.current || !fullDims) return;
    setIsExporting(true);
    try {
      const blob = await renderFullResolutionExportBlob(
        fullSourceRef.current,
        cutoutCanvasRef.current,
        layers,
        exportFormat,
        exportQuality,
        fullDims.w,
        fullDims.h
      );
      const ext =
        exportFormat === 'image/png'
          ? 'png'
          : exportFormat === 'image/webp'
          ? 'webp'
          : 'jpg';
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${sourceName}-text-behind.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setIsExporting(false);
    }
  };

  const arabicFonts = useMemo(
    () => TEXT_BEHIND_FONT_PRESETS.filter((f) => f.script === 'arabic'),
    []
  );
  const latinFonts = useMemo(
    () => TEXT_BEHIND_FONT_PRESETS.filter((f) => f.script === 'latin'),
    []
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        onChange={(e) => {
          void handleFileSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Upload / Dropzone */}
      {!fullDims ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            void handleFileSelected(e.dataTransfer.files?.[0]);
          }}
          className={`rounded-2xl border-2 border-dashed p-8 md:p-12 text-center transition-colors ${
            isDraggingFile
              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
          }`}
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
            <Type className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[var(--text-primary)]">{ui.title}</h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--text-secondary)]">
            {ui.subtitle}
          </p>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">{ui.dropHint}</p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white hover:opacity-90 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => handleLoadSample('portrait')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.samplePortrait}</span>
            </button>
            <button
              type="button"
              onClick={() => handleLoadSample('product')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-sky-400" />
              <span>{ui.sampleProduct}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Live Canvas & View Bar */}
          <div className="space-y-4 lg:sticky lg:top-[72px] lg:col-span-7">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['composite', 'original', 'mask'] as ViewMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                        viewMode === mode
                          ? 'bg-[var(--btn-primary)] text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]'
                      }`}
                    >
                      {mode === 'composite'
                        ? ui.viewComposite
                        : mode === 'original'
                        ? ui.viewOriginal
                        : ui.viewMask}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{ui.changeImage}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={isExporting}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg brand-gradient px-3.5 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                  >
                    {isExporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>{isExporting ? ui.exportingBtn : ui.downloadBtn}</span>
                  </button>
                </div>
              </div>

              <div className="relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] flex items-center justify-center p-2">
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className={`max-h-[560px] w-auto max-w-full rounded-lg touch-none select-none ${
                    brushMode !== 'none' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                  }`}
                />
                {isSegmenting && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/65 backdrop-blur-xs text-white">
                    <Loader2 className="h-7 w-7 animate-spin text-purple-400" />
                    <span className="text-xs font-bold">{ui.analyzing}</span>
                  </div>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                <span>
                  {brushMode === 'none' ? ui.dragCanvasHint : ui.brushCanvasHint}
                </span>
                {maskStats && (
                  <span className="font-mono-tabular">
                    {ui.maskReady(maskStats.pct, maskStats.ms)}
                  </span>
                )}
              </div>

              {/* Quick Brush Switcher Bar */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                <span className="text-[11px] font-bold text-[var(--text-secondary)]">
                  {ui.brushModeLabel}:
                </span>
                <button
                  type="button"
                  onClick={() => setBrushMode('none')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    brushMode === 'none'
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                  }`}
                >
                  <MousePointer2 className="h-3 w-3" />
                  <span>{ui.brushOff}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('restore')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    brushMode === 'restore'
                      ? 'bg-emerald-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                  }`}
                >
                  <Paintbrush className="h-3 w-3" />
                  <span>{ui.brushRestore}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('erase')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                    brushMode === 'erase'
                      ? 'bg-rose-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                  }`}
                >
                  <Eraser className="h-3 w-3" />
                  <span>{ui.brushErase}</span>
                </button>
                {brushMode !== 'none' && (
                  <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span>{ui.brushSizeLabel}</span>
                    <input
                      type="range"
                      min={8}
                      max={90}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-20 accent-[var(--btn-primary)]"
                    />
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {brushSize}px
                    </span>
                  </label>
                )}
              </div>
            </div>

            {/* Layers List */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <Layers className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>
                    {ui.layersTitle} ({layers.length})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAddLayer}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg brand-gradient px-3 py-1 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{ui.addLayer}</span>
                </button>
              </div>

              <div className="space-y-2">
                {layers.map((layer, idx) => {
                  const isSelected = selectedLayer?.id === layer.id;
                  return (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/35'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--btn-primary)]/60'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { visible: !layer.visible });
                          }}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          aria-label="Toggle visibility"
                        >
                          {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        </button>
                        <span className="truncate text-xs font-bold text-[var(--text-primary)] max-w-[160px]">
                          {layer.text.trim() || '—'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, {
                              placement: layer.placement === 'behind' ? 'front' : 'behind',
                            });
                          }}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                            layer.placement === 'behind'
                              ? 'border-purple-500/40 bg-purple-500/15 text-purple-400'
                              : 'border-sky-500/40 bg-sky-500/15 text-sky-400'
                          }`}
                        >
                          {layer.placement === 'behind' ? ui.behindSubject : ui.inFrontOfSubject}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveLayerOrder(layer.id, -1);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] disabled:opacity-40 cursor-pointer"
                          aria-label="Move up"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === layers.length - 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMoveLayerOrder(layer.id, 1);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] disabled:opacity-40 cursor-pointer"
                          aria-label="Move down"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateLayer(layer.id);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          aria-label={ui.duplicate}
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={layers.length <= 1}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteLayer(layer.id);
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-rose-500 disabled:opacity-40 cursor-pointer"
                          aria-label={ui.delete}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Inspector Tabs */}
          <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-5">
            <div className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
              {(
                [
                  { id: 'text', label: ui.tabText },
                  { id: 'style', label: ui.tabStyle },
                  { id: 'effects', label: ui.tabEffects },
                  { id: 'mask', label: ui.tabMask },
                  { id: 'export', label: ui.tabExport },
                ] as Array<{ id: InspectorTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-2 py-2 text-[11px] font-bold transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'text' && selectedLayer && (
              <div className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {ui.textContentLabel}
                  </span>
                  <textarea
                    rows={3}
                    dir={selectedLayer.direction === 'auto' ? 'auto' : selectedLayer.direction}
                    value={selectedLayer.text}
                    onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {ui.fontLabel}
                  </span>
                  <select
                    value={selectedLayer.fontFamily}
                    onChange={(e) => updateLayer(selectedLayer.id, { fontFamily: e.target.value })}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm text-[var(--text-primary)]"
                  >
                    <optgroup label={ui.arabicFontsGroup}>
                      {arabicFonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.label} {f.bundledLocal ? `(${ui.bundledBadge})` : ''}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={ui.latinFontsGroup}>
                      {latinFonts.map((f) => (
                        <option key={f.id} value={f.family}>
                          {f.label}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {ui.weightLabel}
                    </span>
                    <select
                      value={selectedLayer.fontWeight}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { fontWeight: Number(e.target.value) })
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                    >
                      {WEIGHT_OPTIONS.map((w) => (
                        <option key={w} value={w}>
                          {w}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1.5">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {ui.directionLabel}
                    </span>
                    <select
                      value={selectedLayer.direction}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, {
                          direction: e.target.value as TextDirectionMode,
                        })
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                    >
                      <option value="auto">{ui.dirAuto}</option>
                      <option value="rtl">{ui.dirRtl}</option>
                      <option value="ltr">{ui.dirLtr}</option>
                    </select>
                  </label>
                </div>

                {/* Behind vs Front toggle */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateLayer(selectedLayer.id, { placement: 'behind' })}
                    className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                      selectedLayer.placement === 'behind'
                        ? 'bg-[var(--btn-primary)] text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                    }`}
                  >
                    {ui.behindSubject}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateLayer(selectedLayer.id, { placement: 'front' })}
                    className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                      selectedLayer.placement === 'front'
                        ? 'bg-[var(--btn-primary)] text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                    }`}
                  >
                    {ui.inFrontOfSubject}
                  </button>
                </div>

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.sizeLabel}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {selectedLayer.fontSize}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={28}
                      max={320}
                      value={selectedLayer.fontSize}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.scaleLabel}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {Math.round(selectedLayer.scale * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={3}
                      step={0.05}
                      value={selectedLayer.scale}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { scale: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.rotationLabel}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {selectedLayer.rotation}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selectedLayer.rotation}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { rotation: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.letterSpacingLabel}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {selectedLayer.letterSpacing}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-6}
                      max={40}
                      value={selectedLayer.letterSpacing}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { letterSpacing: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--btn-primary)]"
                    />
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      {ui.arabicSpacingNote}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => updateLayer(selectedLayer.id, { x: 0.5, y: 0.38, rotation: 0 })}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{ui.resetLayerPos}</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'style' && selectedLayer && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {ui.fillModeLabel}
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateLayer(selectedLayer.id, { fillMode: 'solid' })}
                      className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                        selectedLayer.fillMode === 'solid'
                          ? 'bg-[var(--btn-primary)] text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      {ui.fillSolid}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateLayer(selectedLayer.id, { fillMode: 'gradient' })}
                      className={`min-h-[36px] rounded-lg text-xs font-bold cursor-pointer ${
                        selectedLayer.fillMode === 'gradient'
                          ? 'bg-[var(--btn-primary)] text-white'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      {ui.fillGradient}
                    </button>
                  </div>
                </div>

                {selectedLayer.fillMode === 'solid' ? (
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {ui.colorLabel}
                    </span>
                    <input
                      type="color"
                      value={selectedLayer.color}
                      onChange={(e) => updateLayer(selectedLayer.id, { color: e.target.value })}
                      className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent"
                    />
                  </label>
                ) : (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                        <span className="text-[11px] font-bold text-[var(--text-primary)]">
                          {ui.gradientStart}
                        </span>
                        <input
                          type="color"
                          value={selectedLayer.gradientStart}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { gradientStart: e.target.value })
                          }
                          className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
                        <span className="text-[11px] font-bold text-[var(--text-primary)]">
                          {ui.gradientEnd}
                        </span>
                        <input
                          type="color"
                          value={selectedLayer.gradientEnd}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { gradientEnd: e.target.value })
                          }
                          className="h-7 w-10 cursor-pointer rounded border-0 bg-transparent"
                        />
                      </label>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">{ui.gradientAngle}</span>
                        <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                          {selectedLayer.gradientAngle}°
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={selectedLayer.gradientAngle}
                        onChange={(e) =>
                          updateLayer(selectedLayer.id, { gradientAngle: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.opacityLabel}</span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {Math.round(selectedLayer.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={1}
                    step={0.01}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>

                <label className="block space-y-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {ui.blendModeLabel}
                  </span>
                  <select
                    value={selectedLayer.blendMode}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, {
                        blendMode: e.target.value as GlobalCompositeOperation,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    {TEXT_BEHIND_BLEND_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {activeTab === 'effects' && selectedLayer && (
              <div className="space-y-4">
                {/* Outline */}
                <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {ui.outlineLabel}
                    </span>
                    <input
                      type="checkbox"
                      checked={selectedLayer.outlineEnabled}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { outlineEnabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--btn-primary)]"
                    />
                  </label>
                  {selectedLayer.outlineEnabled && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {ui.colorLabel}
                        </span>
                        <input
                          type="color"
                          value={selectedLayer.outlineColor}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { outlineColor: e.target.value })
                          }
                          className="h-6 w-10 cursor-pointer border-0 bg-transparent"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--text-secondary)]">{ui.outlineWidth}</span>
                          <span className="font-mono-tabular">{selectedLayer.outlineWidth}px</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={20}
                          value={selectedLayer.outlineWidth}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { outlineWidth: Number(e.target.value) })
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Shadow */}
                <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {ui.shadowLabel}
                    </span>
                    <input
                      type="checkbox"
                      checked={selectedLayer.shadowEnabled}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { shadowEnabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--btn-primary)]"
                    />
                  </label>
                  {selectedLayer.shadowEnabled && (
                    <div className="space-y-2 pt-1">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--text-secondary)]">{ui.shadowBlur}</span>
                          <span className="font-mono-tabular">{selectedLayer.shadowBlur}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={64}
                          value={selectedLayer.shadowBlur}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { shadowBlur: Number(e.target.value) })
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                          <span>
                            {ui.shadowOffsetX} ({selectedLayer.shadowOffsetX})
                          </span>
                          <input
                            type="range"
                            min={-40}
                            max={40}
                            value={selectedLayer.shadowOffsetX}
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, {
                                shadowOffsetX: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[var(--btn-primary)]"
                          />
                        </label>
                        <label className="space-y-1 text-[11px] text-[var(--text-secondary)]">
                          <span>
                            {ui.shadowOffsetY} ({selectedLayer.shadowOffsetY})
                          </span>
                          <input
                            type="range"
                            min={-40}
                            max={40}
                            value={selectedLayer.shadowOffsetY}
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, {
                                shadowOffsetY: Number(e.target.value),
                              })
                            }
                            className="w-full accent-[var(--btn-primary)]"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                {/* Glow */}
                <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      {ui.glowLabel}
                    </span>
                    <input
                      type="checkbox"
                      checked={selectedLayer.glowEnabled}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, { glowEnabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-[var(--btn-primary)]"
                    />
                  </label>
                  {selectedLayer.glowEnabled && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {ui.colorLabel}
                        </span>
                        <input
                          type="color"
                          value={selectedLayer.glowColor}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { glowColor: e.target.value })
                          }
                          className="h-6 w-10 cursor-pointer border-0 bg-transparent"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[var(--text-secondary)]">{ui.glowBlur}</span>
                          <span className="font-mono-tabular">{selectedLayer.glowBlur}px</span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={72}
                          value={selectedLayer.glowBlur}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, { glowBlur: Number(e.target.value) })
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'mask' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-[var(--text-primary)]">{ui.featherLabel}</span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {featherPx}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={14}
                    value={featherPx}
                    onChange={(e) => setFeatherPx(Number(e.target.value))}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.dehaloLabel}</span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {segSettings.dehalo}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={segSettings.dehalo}
                    onChange={(e) =>
                      setSegSettings((prev) => ({ ...prev, dehalo: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.sensitivityLabel}</span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {segSettings.sensitivity}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={92}
                    value={segSettings.sensitivity}
                    onChange={(e) =>
                      setSegSettings((prev) => ({ ...prev, sensitivity: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.subjectFocusLabel}</span>
                    <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                      {segSettings.subjectFocus}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={segSettings.subjectFocus}
                    onChange={(e) =>
                      setSegSettings((prev) => ({ ...prev, subjectFocus: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {ui.hintModeLabel}
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['auto', 'light', 'dark', 'vivid'] as BgHintMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setSegSettings((prev) => ({ ...prev, hintMode: mode }))}
                        className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
                          segSettings.hintMode === mode
                            ? 'bg-[var(--btn-primary)] text-white'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                        }`}
                      >
                        {mode === 'auto'
                          ? ui.hintAuto
                          : mode === 'light'
                          ? ui.hintLight
                          : mode === 'dark'
                          ? ui.hintDark
                          : ui.hintVivid}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => runSegmentation(segSettings, false)}
                  disabled={isSegmenting}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-4 py-2 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  <Scissors className="h-4 w-4" />
                  <span>{ui.resegmentBtn}</span>
                </button>

                <div className="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
                  <button
                    type="button"
                    disabled={undoDepth === 0}
                    onClick={handleUndoBrush}
                    className="inline-flex flex-1 min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>{ui.undoBrush}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetBrushMask}
                    className="inline-flex flex-1 min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{ui.clearBrush}</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'export' && (
              <div className="space-y-4">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">{ui.exportTitle}</h3>

                <div className="space-y-1.5">
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    {ui.exportFormat}
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'image/png', label: 'PNG' },
                        { id: 'image/jpeg', label: 'JPG' },
                        { id: 'image/webp', label: 'WebP' },
                      ] as Array<{ id: TextExportFormat; label: string }>
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setExportFormat(fmt.id)}
                        className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer ${
                          exportFormat === fmt.id
                            ? 'bg-[var(--btn-primary)] text-white'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {exportFormat !== 'image/png' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.exportQuality}</span>
                      <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                        {Math.round(exportQuality * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={1}
                      step={0.02}
                      value={exportQuality}
                      onChange={(e) => setExportQuality(Number(e.target.value))}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>
                )}

                <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-secondary)]">
                  {ui.fullResNote(fullDims.w, fullDims.h)}
                </p>

                <button
                  type="button"
                  onClick={handleExport}
                  disabled={isExporting}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl brand-gradient px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>{isExporting ? ui.exportingBtn : ui.downloadBtn}</span>
                </button>
              </div>
            )}

            <p className="border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-secondary)]">
              {ui.privacyNote}
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs font-semibold text-rose-400">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
