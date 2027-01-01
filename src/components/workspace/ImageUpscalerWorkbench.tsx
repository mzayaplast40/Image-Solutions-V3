import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Focus,
  Images,
  Layers,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { IMAGE_UPSCALER_PRO_UI, IMAGE_UPSCALER_UI } from '../../i18n/stageI9Strings.ts';
import {
  generateUpscalerDemoDataUrl,
  runLocalUpscale,
  UPSCALE_PRESETS,
  type UpscaleFactor,
  type UpscalePreset,
} from '../../lib/imageUpscalerEngine.ts';
import { ShareResultCardButton } from './ShareResultCardModal.tsx';
import { PHASE3_STRINGS } from '../../i18n/phase3ViralAndSeoStrings.ts';
import {
  MEMORY_GUARD_PIXELS,
  REALESRGAN_MODEL_SPECS,
  type BatchUpscaleItem,
  type ExecutionProvider,
  type FaceRegionBox,
  type ScaleOption,
  type UpscaleEngineTier,
  type UpscaleExportFormat,
  type UpscaleMode,
  type UpscaleProgressInfo,
} from '../../lib/upscalerPro/types.ts';
import {
  applyDenoiseFirstFilter,
  applyTextDocumentPreprocess,
  chooseAdaptiveTileSize,
  computeTargetDimensions,
  detectFaceRegionPreview,
} from '../../lib/upscalerPro/tilingMath.ts';
import {
  clearUpscaleModelCache,
  formatBytes,
  loadAndCacheUpscaleModel,
  probeUpscaleModel,
  type DownloadModelProgress,
  type UpscaleModelProbe,
} from '../../lib/upscalerPro/modelLoader.ts';
import { UpscaleWorkerClient } from '../../lib/upscalerPro/workerClient.ts';
import {
  buildBatchUpscaleZip,
  createBatchUpscaleItems,
  encodeCanvasBlob,
  exportFormatToExt,
  revokeBatchUpscaleUrls,
  runBatchUpscaleQueue,
} from '../../lib/upscalerPro/batchQueue.ts';
import { UpscaleConsentModal } from './upscalerPro/UpscaleConsentModal.tsx';
import { UpscaleBatchPanel } from './upscalerPro/UpscaleBatchPanel.tsx';
import { FaceRegionZoomModal } from './upscalerPro/FaceRegionZoomModal.tsx';

const MAX_SOURCE_DIM = 2048;

function modeToLightPreset(mode: UpscaleMode): UpscalePreset {
  if (mode === 'anime') return 'anime';
  if (mode === 'text') return 'crisp';
  if (mode === 'denoise') return 'restore';
  return 'photo';
}

function getDeviceMemoryGb(): number | undefined {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined;
}

function drawResizedCanvas(src: HTMLCanvasElement, targetW: number, targetH: number): HTMLCanvasElement {
  if (src.width === targetW && src.height === targetH) return src;
  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, targetW, targetH);
  }
  return out;
}

async function fileToCanvas(file: File, maxDim = MAX_SOURCE_DIM): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image.'));
      el.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(img, 0, 0, w, h);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface RtlSplitOverlayProps {
  containerRef: React.RefObject<HTMLDivElement | null>;
  percent: number;
  onChange: (next: number) => void;
  isRtl: boolean;
  originalLabel: string;
  editedLabel: string;
  loupeEnabled: boolean;
  origSrc: string;
  afterSrc: string;
}

function RtlSplitOverlay({
  containerRef,
  percent,
  onChange,
  isRtl,
  originalLabel,
  editedLabel,
  loupeEnabled,
  origSrc,
  afterSrc,
}: RtlSplitOverlayProps) {
  const draggingRef = useRef(false);
  const [loupePos, setLoupePos] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const ratio = isRtl ? (rect.right - clientX) / rect.width : (clientX - rect.left) / rect.width;
      const clamped = Math.max(0, Math.min(100, ratio * 100));
      onChange(clamped);
    },
    [containerRef, isRtl, onChange]
  );

  const updateLoupe = useCallback(
    (clientX: number, clientY: number) => {
      if (!loupeEnabled) return;
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
      const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
      setLoupePos({ x, y, w: rect.width, h: rect.height });
    },
    [containerRef, loupeEnabled]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientX(e.clientX);
    updateLoupe(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingRef.current) {
      e.stopPropagation();
      updateFromClientX(e.clientX);
    }
    if (loupeEnabled) updateLoupe(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.max(0, Math.min(100, percent + (isRtl ? -step : step))));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(0, Math.min(100, percent + (isRtl ? step : -step))));
    }
  };

  const loupeRadius = 76;
  const loupeZoom = 3;
  const dividerStyle: React.CSSProperties = isRtl
    ? { right: `${percent}%`, transform: 'translateX(50%)' }
    : { left: `${percent}%`, transform: 'translateX(-50%)' };

  return (
    <div
      className="absolute inset-0 z-20 cursor-ew-resize touch-none select-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        draggingRef.current = false;
        setLoupePos(null);
      }}
      role="slider"
      tabIndex={0}
      aria-label={`${originalLabel} / ${editedLabel}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      onKeyDown={handleKeyDown}
    >
      {/* Corner labels anchored logically for RTL/LTR mirroring */}
      <span className="pointer-events-none absolute top-2.5 start-2.5 rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
        {originalLabel}
      </span>
      <span className="pointer-events-none absolute top-2.5 end-2.5 rounded-md bg-sky-600/85 px-2 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
        {editedLabel}
      </span>

      {/* Divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.65)]"
        style={dividerStyle}
      >
        <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0f172a]/85 text-xs font-bold text-white shadow-lg">
          ↔
        </div>
      </div>

      {/* RTL-mirrored before/after loupe */}
      {loupeEnabled && loupePos && (
        <div
          className="pointer-events-none absolute overflow-hidden rounded-full border-2 border-white shadow-2xl"
          style={{
            width: `${loupeRadius * 2}px`,
            height: `${loupeRadius * 2}px`,
            left: `${loupePos.x - loupeRadius}px`,
            top: `${loupePos.y - loupeRadius}px`,
          }}
        >
          {/* Base upscaled magnified layer */}
          <div
            className="absolute inset-0 bg-no-repeat"
            style={{
              backgroundImage: `url(${afterSrc})`,
              backgroundSize: `${loupePos.w * loupeZoom}px ${loupePos.h * loupeZoom}px`,
              backgroundPosition: `${loupeRadius - loupePos.x * loupeZoom}px ${loupeRadius - loupePos.y * loupeZoom}px`,
            }}
          />
          {/* Original magnified half (right half in RTL, left half in LTR) */}
          <div
            className="absolute inset-0 bg-no-repeat"
            style={{
              backgroundImage: `url(${origSrc})`,
              backgroundSize: `${loupePos.w * loupeZoom}px ${loupePos.h * loupeZoom}px`,
              backgroundPosition: `${loupeRadius - loupePos.x * loupeZoom}px ${loupeRadius - loupePos.y * loupeZoom}px`,
              clipPath: isRtl ? 'inset(0 0 0 50%)' : 'inset(0 50% 0 0)',
            }}
          />
          <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/90" />
        </div>
      )}
    </div>
  );
}

export function ImageUpscalerWorkbench() {
  const { lang, pendingDroppedFile, consumePendingDroppedFile } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = IMAGE_UPSCALER_UI[lang] ?? IMAGE_UPSCALER_UI.en;
  const pro = IMAGE_UPSCALER_PRO_UI[lang] ?? IMAGE_UPSCALER_PRO_UI.en;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const srcCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ownedUrlsRef = useRef<string[]>([]);
  const workerClientRef = useRef<UpscaleWorkerClient | null>(null);
  const activeReqIdRef = useRef<number>(-1);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);
  const batchItemsRef = useRef<BatchUpscaleItem[]>([]);

  const [activeTab, setActiveTab] = useState<'single' | 'batch'>('single');
  const [engineTier, setEngineTier] = useState<UpscaleEngineTier>('light');
  const [mode, setMode] = useState<UpscaleMode>('photo');
  const [scaleOption, setScaleOption] = useState<ScaleOption>('2x');
  const [customEdgePx, setCustomEdgePx] = useState<number>(3840);
  const [preset, setPreset] = useState<UpscalePreset>('photo');

  const [srcDims, setSrcDims] = useState<{ w: number; h: number } | null>(null);
  const [outMeta, setOutMeta] = useState<{
    w: number;
    h: number;
    scale: number;
    ms: number;
    capped: boolean;
    provider: ExecutionProvider;
  } | null>(null);
  const [fileName, setFileName] = useState('upscaled-image');
  const [origDataUrl, setOrigDataUrl] = useState<string | null>(null);
  const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);

  const [sharpness, setSharpness] = useState(UPSCALE_PRESETS.photo.sharpness);
  const [edgeSmooth, setEdgeSmooth] = useState(UPSCALE_PRESETS.photo.edgeSmooth);
  const [denoise, setDenoise] = useState(UPSCALE_PRESETS.photo.denoise);
  const [clarity, setClarity] = useState(UPSCALE_PRESETS.photo.clarity);
  const [exportFormat, setExportFormat] = useState<UpscaleExportFormat>('png');
  const [exportQuality, setExportQuality] = useState(92);
  const [encodedEstimate, setEncodedEstimate] = useState<{
    bytes: number;
    actualFormat: UpscaleExportFormat;
  } | null>(null);

  const [comparePercent, setComparePercent] = useState(50);
  const [zoomMode, setZoomMode] = useState<'fit' | '1x' | '2x'>('fit');
  const [loupeEnabled, setLoupeEnabled] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progressInfo, setProgressInfo] = useState<UpscaleProgressInfo | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // Neural model & consent state
  const [activeModelKey, setActiveModelKey] = useState<'photo' | 'anime'>('photo');
  const [modelProbe, setModelProbe] = useState<UpscaleModelProbe | null>(null);
  const [provider, setProvider] = useState<ExecutionProvider>('cpu');
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentStatus, setConsentStatus] = useState<'idle' | 'downloading' | 'initializing' | 'missing' | 'error'>(
    'idle'
  );
  const [consentProgress, setConsentProgress] = useState<DownloadModelProgress | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);

  // Face region zoom state
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [faceRegion, setFaceRegion] = useState<FaceRegionBox | null>(null);

  // Batch queue state
  const [batchItems, setBatchItems] = useState<BatchUpscaleItem[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);

  useEffect(() => {
    batchItemsRef.current = batchItems;
  }, [batchItems]);

  // Initial silent cache check for photo model
  useEffect(() => {
    let active = true;
    void probeUpscaleModel('photo').then((p) => {
      if (active) setModelProbe(p);
    });
    return () => {
      active = false;
    };
  }, []);

  // Unmount cleanup: object URLs, worker, abort controllers
  useEffect(() => {
    return () => {
      downloadAbortRef.current?.abort();
      batchAbortRef.current?.abort();
      workerClientRef.current?.dispose();
      workerClientRef.current = null;
      for (const u of ownedUrlsRef.current) URL.revokeObjectURL(u);
      ownedUrlsRef.current = [];
      for (const item of batchItemsRef.current) revokeBatchUpscaleUrls(item);
    };
  }, []);

  const predictedTarget = useMemo(() => {
    if (!srcDims) return null;
    return computeTargetDimensions(srcDims.w, srcDims.h, scaleOption, customEdgePx, 8192);
  }, [srcDims, scaleOption, customEdgePx]);

  // Refresh live encoded file size & AVIF fallback indicator whenever output/format/quality changes
  useEffect(() => {
    const out = outCanvasRef.current;
    if (!out || !resultDataUrl) {
      setEncodedEstimate(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void encodeCanvasBlob(out, exportFormat, exportQuality)
        .then(({ blob, actualFormat }) => {
          if (!cancelled) {
            setEncodedEstimate({ bytes: blob.size, actualFormat });
          }
        })
        .catch(() => {
          if (!cancelled) setEncodedEstimate(null);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [resultDataUrl, exportFormat, exportQuality]);

  const preprocessCanvas = useCallback((src: HTMLCanvasElement, activeMode: UpscaleMode): ImageData => {
    const sctx = src.getContext('2d')!;
    const raw = sctx.getImageData(0, 0, src.width, src.height);
    if (activeMode === 'denoise') {
      const denoised = applyDenoiseFirstFilter(raw.data, src.width, src.height, 0.72);
      return new ImageData(denoised, src.width, src.height);
    }
    if (activeMode === 'text') {
      const crisp = applyTextDocumentPreprocess(raw.data, src.width, src.height);
      return new ImageData(crisp, src.width, src.height);
    }
    return raw;
  }, []);

  const ensureNeuralModelKey = useCallback(async (desiredMode: UpscaleMode): Promise<'photo' | 'anime'> => {
    if (desiredMode === 'anime') {
      const animeProbe = await probeUpscaleModel('anime');
      if (animeProbe.state === 'cached' || animeProbe.state === 'available') {
        return 'anime';
      }
    }
    return 'photo';
  }, []);

  const initNeuralWorker = useCallback(
    async (modelKey: 'photo' | 'anime', buffer: ArrayBuffer): Promise<ExecutionProvider> => {
      if (!workerClientRef.current) {
        workerClientRef.current = new UpscaleWorkerClient();
      }
      const p = await workerClientRef.current.init(buffer, modelKey, true);
      setActiveModelKey(modelKey);
      setProvider(p);
      setEngineTier('neural');
      return p;
    },
    []
  );

  const runLightEngineOnCanvas = useCallback(
    (
      src: HTMLCanvasElement,
      activeMode: UpscaleMode,
      activeScale: ScaleOption,
      targetEdge: number,
      sSharp: number,
      sSmooth: number,
      sDenoise: number,
      sClarity: number,
      onPct?: (pct: number) => void
    ): { canvas: HTMLCanvasElement; w: number; h: number; effectiveScale: number; ms: number; capped: boolean } => {
      const target = computeTargetDimensions(src.width, src.height, activeScale, targetEdge, 4096);
      const engineFactor: UpscaleFactor = target.effectiveScale > 2.2 ? 4 : 2;
      const preprocessed = preprocessCanvas(src, activeMode);
      const lightPreset = modeToLightPreset(activeMode);
      const res = runLocalUpscale(preprocessed, {
        factor: engineFactor,
        preset: lightPreset,
        sharpness: sSharp,
        edgeSmooth: sSmooth,
        denoise: sDenoise,
        clarity: sClarity,
        maxOutputDimension: 4096,
        onProgress: onPct,
      });

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = res.outputWidth;
      rawCanvas.height = res.outputHeight;
      rawCanvas.getContext('2d')!.putImageData(res.imageData, 0, 0);

      const finalCanvas = drawResizedCanvas(rawCanvas, target.width, target.height);
      if (finalCanvas !== rawCanvas) {
        rawCanvas.width = 0;
        rawCanvas.height = 0;
      }

      return {
        canvas: finalCanvas,
        w: finalCanvas.width,
        h: finalCanvas.height,
        effectiveScale: Math.round((finalCanvas.width / Math.max(1, src.width)) * 100) / 100,
        ms: res.elapsedMs,
        capped: res.cappedByLimit || target.cappedByMemory,
      };
    },
    [preprocessCanvas]
  );

  const runNeuralEngineOnCanvas = useCallback(
    async (
      src: HTMLCanvasElement,
      activeMode: UpscaleMode,
      activeScale: ScaleOption,
      targetEdge: number,
      onProg: (info: UpscaleProgressInfo) => void
    ): Promise<{
      canvas: HTMLCanvasElement;
      w: number;
      h: number;
      effectiveScale: number;
      ms: number;
      capped: boolean;
      usedProvider: ExecutionProvider;
    }> => {
      const client = workerClientRef.current;
      if (!client || !client.isReady) {
        throw new Error('Neural worker is not ready.');
      }

      const target = computeTargetDimensions(src.width, src.height, activeScale, targetEdge, 8192);
      onProg({ currentTile: 0, totalTiles: 1, percent: 4, etaSeconds: null, stage: 'preprocess' });
      const preprocessed = preprocessCanvas(src, activeMode);

      const isGpu = client.executionProvider === 'webgpu';
      const tileSize = chooseAdaptiveTileSize(src.width, src.height, getDeviceMemoryGb(), isGpu);

      const job = client.upscaleTiled(
        preprocessed.data,
        src.width,
        src.height,
        tileSize,
        16,
        onProg
      );
      activeReqIdRef.current = job.requestId;
      const result = await job.promise;
      activeReqIdRef.current = -1;

      onProg({ currentTile: 1, totalTiles: 1, percent: 97, etaSeconds: null, stage: 'downscale' });

      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = result.width;
      rawCanvas.height = result.height;
      const rawCtx = rawCanvas.getContext('2d')!;
      rawCtx.putImageData(new ImageData(result.rgba, result.width, result.height), 0, 0);

      // Downscale-after for 2x, 3x, or custom target using 4x neural output
      const finalCanvas = drawResizedCanvas(rawCanvas, target.width, target.height);
      if (finalCanvas !== rawCanvas) {
        rawCanvas.width = 0;
        rawCanvas.height = 0;
      }

      return {
        canvas: finalCanvas,
        w: finalCanvas.width,
        h: finalCanvas.height,
        effectiveScale: Math.round((finalCanvas.width / Math.max(1, src.width)) * 100) / 100,
        ms: result.durationMs,
        capped: target.cappedByMemory,
        usedProvider: result.provider,
      };
    },
    [preprocessCanvas]
  );

  const executeSingleUpscale = useCallback(
    async (
      nextTier: UpscaleEngineTier = engineTier,
      nextMode: UpscaleMode = mode,
      nextScale: ScaleOption = scaleOption,
      nextCustomEdge: number = customEdgePx,
      nextSharpness = sharpness,
      nextEdgeSmooth = edgeSmooth,
      nextDenoise = denoise,
      nextClarity = clarity
    ) => {
      const src = srcCanvasRef.current;
      if (!src) return;
      setIsProcessing(true);
      setErrorMsg(null);
      setInfoNotice(null);
      setProgressInfo({ currentTile: 0, totalTiles: 1, percent: 8, etaSeconds: null, stage: 'preprocess' });

      try {
        if (nextTier === 'neural' && workerClientRef.current?.isReady) {
          const res = await runNeuralEngineOnCanvas(src, nextMode, nextScale, nextCustomEdge, (info) =>
            setProgressInfo(info)
          );
          if (outCanvasRef.current && outCanvasRef.current !== res.canvas) {
            outCanvasRef.current.width = 0;
            outCanvasRef.current.height = 0;
          }
          outCanvasRef.current = res.canvas;
          setResultDataUrl(res.canvas.toDataURL('image/png'));
          setOutMeta({
            w: res.w,
            h: res.h,
            scale: res.effectiveScale,
            ms: res.ms,
            capped: res.capped,
            provider: res.usedProvider,
          });
        } else {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 20));
          const res = runLightEngineOnCanvas(
            src,
            nextMode,
            nextScale,
            nextCustomEdge,
            nextSharpness,
            nextEdgeSmooth,
            nextDenoise,
            nextClarity,
            (pct) => setProgressInfo({ currentTile: 0, totalTiles: 1, percent: pct, etaSeconds: null, stage: 'tiling' })
          );
          if (outCanvasRef.current && outCanvasRef.current !== res.canvas) {
            outCanvasRef.current.width = 0;
            outCanvasRef.current.height = 0;
          }
          outCanvasRef.current = res.canvas;
          setResultDataUrl(res.canvas.toDataURL('image/png'));
          setOutMeta({
            w: res.w,
            h: res.h,
            scale: res.effectiveScale,
            ms: res.ms,
            capped: res.capped,
            provider: 'cpu',
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upscale failed';
        if (msg === 'CANCELLED') {
          setInfoNotice(pro.cancelledNotice);
        } else {
          setErrorMsg(msg);
        }
      } finally {
        setIsProcessing(false);
        setProgressInfo(null);
      }
    },
    [
      engineTier,
      mode,
      scaleOption,
      customEdgePx,
      sharpness,
      edgeSmooth,
      denoise,
      clarity,
      runNeuralEngineOnCanvas,
      runLightEngineOnCanvas,
      pro.cancelledNotice,
    ]
  );

  const handleSelectEngine = async (tier: UpscaleEngineTier) => {
    setErrorMsg(null);
    setInfoNotice(null);
    if (tier === 'light') {
      setEngineTier('light');
      setProvider('cpu');
      if (srcCanvasRef.current) {
        void executeSingleUpscale('light');
      }
      return;
    }

    const desiredKey = await ensureNeuralModelKey(mode);
    setActiveModelKey(desiredKey);

    if (workerClientRef.current?.isReady && workerClientRef.current.currentModelKey === desiredKey) {
      setEngineTier('neural');
      if (srcCanvasRef.current) {
        void executeSingleUpscale('neural');
      }
      return;
    }

    const probe = await probeUpscaleModel(desiredKey);
    setModelProbe(probe);
    setConsentError(null);
    setConsentProgress(null);

    if (probe.state === 'cached') {
      setConsentOpen(true);
      setConsentStatus('initializing');
      try {
        const buf = await loadAndCacheUpscaleModel(desiredKey, (p) => setConsentProgress(p));
        await initNeuralWorker(desiredKey, buf);
        setConsentOpen(false);
        setConsentStatus('idle');
        if (srcCanvasRef.current) {
          void executeSingleUpscale('neural');
        }
      } catch (err) {
        setConsentStatus('error');
        setConsentError(err instanceof Error ? err.message : 'Failed to initialize neural model.');
      }
      return;
    }

    setConsentStatus(probe.state === 'missing' ? 'missing' : 'idle');
    setConsentOpen(true);
  };

  const handleConfirmConsentDownload = async () => {
    const controller = new AbortController();
    downloadAbortRef.current = controller;
    setConsentStatus('downloading');
    setConsentError(null);
    setConsentProgress({ loadedBytes: 0, totalBytes: null, percent: 2 });

    try {
      const buf = await loadAndCacheUpscaleModel(
        activeModelKey,
        (p) => setConsentProgress(p),
        controller.signal
      );
      setConsentStatus('initializing');
      await initNeuralWorker(activeModelKey, buf);
      const updatedProbe = await probeUpscaleModel(activeModelKey);
      setModelProbe(updatedProbe);
      setConsentOpen(false);
      setConsentStatus('idle');
      if (srcCanvasRef.current) {
        void executeSingleUpscale('neural');
      }
    } catch (err) {
      if (controller.signal.aborted) {
        setConsentStatus('idle');
        return;
      }
      const msg = err instanceof Error ? err.message : 'Download failed.';
      if (msg.startsWith('MODEL_MISSING:')) {
        setConsentStatus('missing');
      } else {
        setConsentStatus('error');
        setConsentError(msg);
      }
    } finally {
      downloadAbortRef.current = null;
    }
  };

  const handleCancelConsent = () => {
    downloadAbortRef.current?.abort();
    setConsentOpen(false);
    setConsentStatus('idle');
  };

  const handleClearCache = async () => {
    await clearUpscaleModelCache('photo');
    await clearUpscaleModelCache('anime');
    workerClientRef.current?.dispose();
    workerClientRef.current = null;
    setEngineTier('light');
    setProvider('cpu');
    const p = await probeUpscaleModel(activeModelKey);
    setModelProbe(p);
  };

  const handleCancelActiveJob = () => {
    if (activeReqIdRef.current >= 0 && workerClientRef.current) {
      workerClientRef.current.cancel(activeReqIdRef.current);
      activeReqIdRef.current = -1;
    }
  };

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
        setInfoNotice(null);
        setComparePercent(50);

        if (autoRun) {
          void executeSingleUpscale();
        }
      };
      img.onerror = () => setErrorMsg(ui.uploadSub);
      img.src = src;
    },
    [executeSingleUpscale, ui.uploadSub]
  );

  useEffect(() => {
    if (pendingDroppedFile && pendingDroppedFile.type.startsWith('image/')) {
      const f = consumePendingDroppedFile();
      if (f) {
        const u = URL.createObjectURL(f);
        ownedUrlsRef.current.push(u);
        setActiveTab('single');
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

  const handleModeClick = (nextMode: UpscaleMode) => {
    setMode(nextMode);
    const lp = modeToLightPreset(nextMode);
    setPreset(lp);
    const params = UPSCALE_PRESETS[lp];
    setSharpness(params.sharpness);
    setEdgeSmooth(params.edgeSmooth);
    setDenoise(params.denoise);
    setClarity(params.clarity);
    if (srcCanvasRef.current) {
      void executeSingleUpscale(
        engineTier,
        nextMode,
        scaleOption,
        customEdgePx,
        params.sharpness,
        params.edgeSmooth,
        params.denoise,
        params.clarity
      );
    }
  };

  const handleScaleClick = (nextScale: ScaleOption, nextCustom = customEdgePx) => {
    setScaleOption(nextScale);
    if (nextScale === 'custom') setCustomEdgePx(nextCustom);
    if (srcCanvasRef.current) {
      void executeSingleUpscale(engineTier, mode, nextScale, nextCustom);
    }
  };

  const handleOpenFaceZoom = async () => {
    const src = srcCanvasRef.current;
    if (!src || !outCanvasRef.current) return;
    const sctx = src.getContext('2d')!;
    const rgba = sctx.getImageData(0, 0, src.width, src.height).data;
    const box = await detectFaceRegionPreview(src, rgba, src.width, src.height);
    setFaceRegion(box);
    setFaceModalOpen(true);
  };

  const handleDownload = async () => {
    const out = outCanvasRef.current;
    if (!out) return;
    try {
      const { blob, actualFormat } = await encodeCanvasBlob(out, exportFormat, exportQuality);
      const ext = exportFormatToExt(actualFormat);
      const scaleTag = scaleOption === 'custom' ? `${customEdgePx}px` : scaleOption;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName}-${scaleTag}.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Export failed.');
    }
  };

  // Batch handlers
  const handleBatchAdd = (files: FileList | File[]) => {
    setBatchItems((prev) => [...prev, ...createBatchUpscaleItems(files, prev.length)]);
  };

  const handleBatchRemove = (id: string) => {
    setBatchItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) revokeBatchUpscaleUrls(target);
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleBatchClear = () => {
    setBatchItems((prev) => {
      for (const item of prev) revokeBatchUpscaleUrls(item);
      return [];
    });
  };

  const handleBatchRetry = (id: string) => {
    setBatchItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, status: 'queued', progress: 0, error: null } : i))
    );
  };

  const handleBatchStart = async () => {
    const controller = new AbortController();
    batchAbortRef.current = controller;
    setIsBatchRunning(true);
    setErrorMsg(null);
    const useNeural = engineTier === 'neural' && workerClientRef.current?.isReady;

    try {
      await runBatchUpscaleQueue(
        batchItemsRef.current,
        useNeural ? 1 : 2,
        async (item, onProgress) => {
          const srcCanvas = await fileToCanvas(item.file, MAX_SOURCE_DIM);
          try {
            let outCanvas: HTMLCanvasElement;
            if (useNeural) {
              const res = await runNeuralEngineOnCanvas(srcCanvas, mode, scaleOption, customEdgePx, (p) =>
                onProgress(p.percent)
              );
              outCanvas = res.canvas;
            } else {
              const res = runLightEngineOnCanvas(
                srcCanvas,
                mode,
                scaleOption,
                customEdgePx,
                sharpness,
                edgeSmooth,
                denoise,
                clarity,
                onProgress
              );
              outCanvas = res.canvas;
            }
            const { blob } = await encodeCanvasBlob(outCanvas, exportFormat, exportQuality);
            const width = outCanvas.width;
            const height = outCanvas.height;
            outCanvas.width = 0;
            outCanvas.height = 0;
            return { blob, width, height };
          } finally {
            srcCanvas.width = 0;
            srcCanvas.height = 0;
          }
        },
        (id, patch) => {
          setBatchItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
        },
        controller.signal
      );
    } finally {
      setIsBatchRunning(false);
      batchAbortRef.current = null;
    }
  };

  const handleBatchCancel = () => {
    batchAbortRef.current?.abort();
    handleCancelActiveJob();
  };

  const handleBatchZip = async () => {
    try {
      const zipBlob = await buildBatchUpscaleZip(batchItems, exportFormat);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `upscaled-batch-${Date.now()}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ZIP export failed.');
    }
  };

  const activeSpec = REALESRGAN_MODEL_SPECS[activeModelKey];
  const predictedMp = predictedTarget
    ? Math.round(((predictedTarget.width * predictedTarget.height) / 1_000_000) * 10) / 10
    : 0;
  const showMemoryGuard = predictedTarget !== null && predictedTarget.width * predictedTarget.height > MEMORY_GUARD_PIXELS;

  const renderTopBar = () => (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            activeTab === 'single'
              ? 'bg-[var(--btn-primary)] text-white shadow-sm'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {pro.tabSingle}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('batch')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
            activeTab === 'batch'
              ? 'bg-[var(--btn-primary)] text-white shadow-sm'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Images className="h-3.5 w-3.5" />
          {pro.tabBatch}
          {batchItems.length > 0 && (
            <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">{batchItems.length}</span>
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {modelProbe?.state === 'cached' && (
          <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {pro.cachedBadge}
          </span>
        )}
        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold uppercase text-[var(--text-secondary)]">
          <Cpu className="h-3.5 w-3.5 text-[var(--accent-text)]" />
          {engineTier === 'neural' ? provider : 'CPU'}
        </span>
      </div>
    </div>
  );

  const renderControlSidebar = (compactForBatch = false) => (
    <aside className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          {ui.badgeLocal}
        </span>
        <h3 className="mt-1 text-lg font-bold text-[var(--text-primary)]">{ui.heading}</h3>
      </div>

      {/* Engine Tier Switcher */}
      <div className="space-y-1.5">
        <div className="text-xs font-bold text-[var(--text-primary)]">{pro.engineLabel}</div>
        <div className="grid grid-cols-1 gap-1.5">
          <button
            type="button"
            onClick={() => void handleSelectEngine('light')}
            className={`flex flex-col items-start rounded-xl border px-3 py-2 text-start transition ${
              engineTier === 'light'
                ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <span className="text-xs font-bold">{pro.engineLight}</span>
            <span className="mt-0.5 text-[10px] leading-snug opacity-80">{pro.engineLightHint}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSelectEngine('neural')}
            className={`flex flex-col items-start rounded-xl border px-3 py-2 text-start transition ${
              engineTier === 'neural'
                ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)]/10 text-[var(--text-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
            }`}
          >
            <span className="flex w-full items-center justify-between text-xs font-bold">
              <span>{pro.engineNeural}</span>
              <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            </span>
            <span className="mt-0.5 text-[10px] leading-snug opacity-80">{pro.engineNeuralHint}</span>
          </button>
        </div>
      </div>

      {/* 4 Modes */}
      <div className="space-y-1.5">
        <div className="text-xs font-bold text-[var(--text-primary)]">{pro.modeLabel}</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'photo', label: pro.modePhoto },
              { id: 'anime', label: pro.modeAnime },
              { id: 'text', label: pro.modeText },
              { id: 'denoise', label: pro.modeDenoise },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeClick(m.id)}
              className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                mode === m.id
                  ? 'bg-[var(--btn-primary)] text-white shadow-sm'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scale 2x / 3x / 4x / Custom */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-[var(--text-primary)]">{ui.scaleLabel}</div>
        <div className="grid grid-cols-4 gap-1.5">
          {(['2x', '3x', '4x', 'custom'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleScaleClick(s)}
              className={`min-h-[38px] rounded-xl text-xs font-bold uppercase transition ${
                scaleOption === s
                  ? 'bg-[var(--btn-primary)] text-white shadow-sm'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {s === 'custom' ? 'PX' : s}
            </button>
          ))}
        </div>

        {scaleOption === 'custom' && (
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
            <div className="text-[11px] font-semibold text-[var(--text-secondary)]">{pro.customTargetLabel}</div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleScaleClick('custom', 3840)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  customEdgePx === 3840
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                {pro.custom4k}
              </button>
              <button
                type="button"
                onClick={() => handleScaleClick('custom', 3000)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                  customEdgePx === 3000
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                {pro.custom3000}
              </button>
            </div>
            <input
              type="number"
              min={128}
              max={8192}
              value={customEdgePx}
              onChange={(e) => setCustomEdgePx(Math.max(128, Math.min(8192, Number(e.target.value) || 1024)))}
              placeholder={pro.customPxPlaceholder}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
            />
          </div>
        )}

        {engineTier === 'neural' && scaleOption !== '4x' && (
          <p className="text-[10px] leading-snug text-[var(--text-secondary)]">{pro.downscaleAfterNote}</p>
        )}
      </div>

      {/* Fine Sliders (active for Light fallback) */}
      {engineTier === 'light' && (
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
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
      )}

      {!compactForBatch && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void executeSingleUpscale()}
            disabled={isProcessing}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl brand-gradient px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-45"
          >
            <Wand2 className="h-4 w-4" />
            {ui.runLocalBtn}
          </button>
          {isProcessing && engineTier === 'neural' && (
            <button
              type="button"
              onClick={handleCancelActiveJob}
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-700"
              aria-label={pro.cancelBtn}
            >
              <Square className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Export Controls */}
      <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
        <div className="text-xs font-semibold text-[var(--text-primary)]">{ui.exportFormat}</div>
        <div className="grid grid-cols-4 gap-1">
          {(['png', 'jpeg', 'webp', 'avif'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setExportFormat(fmt)}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-bold uppercase transition ${
                exportFormat === fmt
                  ? 'bg-[var(--btn-primary)] text-white'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {fmt === 'jpeg' ? 'JPG' : fmt}
            </button>
          ))}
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

        {!compactForBatch && outMeta && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-[11px]">
            <div className="flex items-center justify-between text-[var(--text-secondary)]">
              <span>{pro.exportSizeLabel}</span>
              <span className="font-bold text-[var(--text-primary)]">
                {outMeta.w}×{outMeta.h} px
              </span>
            </div>
            {encodedEstimate && (
              <div className="mt-1 flex items-center justify-between text-[var(--text-secondary)]">
                <span className="uppercase">{exportFormatToExt(encodedEstimate.actualFormat)}</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">
                  {formatBytes(encodedEstimate.bytes)}
                </span>
              </div>
            )}
            {encodedEstimate && exportFormat === 'avif' && encodedEstimate.actualFormat !== 'avif' && (
              <p className="mt-1.5 text-[10px] leading-snug text-amber-700 dark:text-amber-300">
                {pro.avifFallbackNote}
              </p>
            )}
          </div>
        )}

        {!compactForBatch && (
          <>
            <button
              type="button"
              onClick={() => void handleDownload()}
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
                    downloadName: `${fileName}-${scaleLabel}`,
                    beforeSrc: origDataUrl,
                    afterSrc: resultDataUrl,
                  };
                }}
              />
            )}
          </>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{ui.privacyNote}</p>
    </aside>
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      {renderTopBar()}

      {activeTab === 'batch' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <UpscaleBatchPanel
            isRtl={isRtl}
            ui={pro}
            items={batchItems}
            isRunning={isBatchRunning}
            exportFormat={exportFormat}
            onAddFiles={handleBatchAdd}
            onStart={() => void handleBatchStart()}
            onCancel={handleBatchCancel}
            onClear={handleBatchClear}
            onRemoveItem={handleBatchRemove}
            onRetryItem={handleBatchRetry}
            onDownloadZip={() => void handleBatchZip()}
          />
          {renderControlSidebar(true)}
        </div>
      ) : !srcDims ? (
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
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          {/* Main Before / After Compare Stage */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                <span>
                  {srcDims.w}×{srcDims.h} px
                </span>
                <span>{isRtl ? '←' : '→'}</span>
                <span className="font-bold text-[var(--text-primary)]">
                  {outMeta
                    ? `${outMeta.w}×${outMeta.h} px (${outMeta.scale}×)`
                    : predictedTarget
                    ? `${predictedTarget.width}×${predictedTarget.height} px`
                    : '—'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {resultDataUrl && (
                  <>
                    <button
                      type="button"
                      onClick={() => setLoupeEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                        loupeEnabled
                          ? 'bg-[var(--btn-primary)] text-white'
                          : 'border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                      }`}
                    >
                      <Search className="h-3.5 w-3.5" />
                      {pro.loupeToggle}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOpenFaceZoom()}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
                    >
                      <Focus className="h-3.5 w-3.5" />
                      {pro.faceZoomBtn}
                    </button>
                  </>
                )}

                <span className="ms-1 text-xs text-[var(--text-secondary)]">{ui.zoomLabel}:</span>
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

            {showMemoryGuard && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {pro.memoryGuardWarning(predictedMp)}
              </div>
            )}

            {outMeta?.capped && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {ui.dimCapWarning(outMeta.w, outMeta.h)}
              </div>
            )}

            {infoNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-sky-500/35 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-800 dark:text-sky-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {infoNotice}
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs leading-relaxed text-rose-800 dark:text-rose-200">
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
                      style={{
                        clipPath: isRtl
                          ? `inset(0 0 0 ${100 - comparePercent}%)`
                          : `inset(0 ${100 - comparePercent}% 0 0)`,
                      }}
                    >
                      <img
                        src={origDataUrl}
                        alt={ui.beforeLabel}
                        className="block h-full w-full object-fill"
                      />
                    </div>
                    <RtlSplitOverlay
                      containerRef={stageRef}
                      percent={comparePercent}
                      onChange={setComparePercent}
                      isRtl={isRtl}
                      originalLabel={ui.beforeLabel}
                      editedLabel={`${ui.afterLabel} ${outMeta ? outMeta.scale + '×' : scaleOption}`}
                      loupeEnabled={loupeEnabled}
                      origSrc={origDataUrl}
                      afterSrc={resultDataUrl}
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
                  <div className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-3 bg-black/65 px-6 text-white backdrop-blur-xs">
                    <Loader2 className="h-8 w-8 animate-spin text-sky-400" />
                    <div className="text-center">
                      <p className="text-sm font-bold">
                        {ui.processing} {progressInfo ? `${progressInfo.percent}%` : ''}
                      </p>
                      {progressInfo && progressInfo.totalTiles > 1 && (
                        <p className="mt-1 text-xs text-slate-200">
                          {pro.tileProgressLabel(progressInfo.currentTile, progressInfo.totalTiles)}
                          {progressInfo.etaSeconds !== null ? ` · ${pro.etaLabel(progressInfo.etaSeconds)}` : ''}
                        </p>
                      )}
                    </div>
                    {progressInfo && (
                      <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/20">
                        <div
                          className="h-full rounded-full bg-sky-400 transition-all duration-150"
                          style={{ width: `${Math.max(5, progressInfo.percent)}%` }}
                        />
                      </div>
                    )}
                    {engineTier === 'neural' && (
                      <button
                        type="button"
                        onClick={handleCancelActiveJob}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                      >
                        <Square className="h-3 w-3" />
                        {pro.cancelBtn}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </ZoomPanViewport>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
              <span>
                {outMeta
                  ? ui.outputSummary(outMeta.w, outMeta.h, outMeta.scale, outMeta.ms)
                  : `${srcDims.w}×${srcDims.h} px`}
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
                accept="image/png,image/jpeg,image/webp,image/avif"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </div>
          </div>

          {renderControlSidebar(false)}
        </div>
      )}

      {/* Consent Dialog */}
      <UpscaleConsentModal
        open={consentOpen}
        isRtl={isRtl}
        ui={pro}
        spec={activeSpec}
        probe={modelProbe}
        status={consentStatus}
        progress={consentProgress}
        errorMsg={consentError}
        onConfirm={() => void handleConfirmConsentDownload()}
        onCancel={handleCancelConsent}
        onUseLight={() => {
          setConsentOpen(false);
          setEngineTier('light');
          setProvider('cpu');
          if (srcCanvasRef.current) void executeSingleUpscale('light');
        }}
        onClearCache={() => void handleClearCache()}
      />

      {/* Face Region Zoom Inspector */}
      <FaceRegionZoomModal
        open={faceModalOpen}
        isRtl={isRtl}
        ui={pro}
        beforeLabel={ui.beforeLabel}
        afterLabel={ui.afterLabel}
        srcCanvas={srcCanvasRef.current}
        outCanvas={outCanvasRef.current}
        region={faceRegion}
        onClose={() => setFaceModalOpen(false)}
      />
    </div>
  );
}
