import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Brush,
  Check,
  Copy,
  Cpu,
  Download,
  Eraser,
  Eye,
  FolderKanban,
  ImagePlus,
  Layers,
  Loader2,
  Paintbrush,
  Pipette,
  RotateCcw,
  Scissors,
  Search,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
  Undo2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { AI_BG_REMOVER_PRO_UI, AI_BG_REMOVER_UI } from '../../i18n/aiBgRemoverStrings.ts';
import { PHASE2_STRINGS } from '../../i18n/phase2FormatsAndChromaStrings.ts';
import { PHASE3_STRINGS } from '../../i18n/phase3ViralAndSeoStrings.ts';
import { ShareResultCardButton } from './ShareResultCardModal.tsx';
import { loadImageOrHeicFromFile } from '../../lib/heicDecoder.ts';
import {
  detectCornerBackgroundColor,
  parseHexToRgb,
  removeSolidBackgroundFromRgba,
  rgbToHex,
  type RgbColor,
} from '../../lib/solidBgRemoverEngine.ts';
import {
  applyMatteAndDecontaminate,
  DEFAULT_BG_REMOVER_SETTINGS,
  DEFAULT_BG_REPLACE_OPTIONS,
  GRADIENT_BG_PRESETS,
  renderSampleSubjectCanvas,
  segmentForegroundMask,
  SOLID_BG_PRESETS,
  type BgHintMode,
  type BgRemoverSettings,
  type BgReplaceMode,
  type BgReplaceOptions,
} from '../../lib/aiBgRemoverEngine.ts';
import {
  buildBatchZipBlob,
  createBatchItemsFromFiles,
  revokeBatchItemUrls,
  runBatchQueue,
} from '../../lib/bgRemoverPro/batchQueue.ts';
import {
  computeSubjectFootBounds,
  drawAutoContactShadow,
  drawBlurredOriginalBackdrop,
  exportCutoutBlob,
  harmonizeForegroundRgba,
  parseHexColor,
  runHairAndEdgePipeline,
  sampleBackdropAverageColor,
} from '../../lib/bgRemoverPro/mattingEngine.ts';
import {
  clearBestEdgesModelCache,
  loadAndCacheBestEdgesModel,
  probeBestEdgesModel,
  type DownloadModelProgress,
  type ModelProbeStatus,
} from '../../lib/bgRemoverPro/modelLoader.ts';
import {
  DEFAULT_HAIR_REFINE_OPTIONS,
  DEFAULT_STUDIO_OUTPUT_OPTIONS,
  type BatchItem,
  type ExecutionProvider,
  type ExportFormat,
  type ExportScale,
  type HairRefineOptions,
  type ModelTier,
  type StudioBgMode,
  type StudioOutputOptions,
} from '../../lib/bgRemoverPro/types.ts';
import { BestEdgesWorkerClient } from '../../lib/bgRemoverPro/workerClient.ts';
import { BatchQueuePanel } from './bgRemoverPro/BatchQueuePanel.tsx';
import { BeforeAfterLoupe } from './bgRemoverPro/BeforeAfterLoupe.tsx';
import { ModelConsentModal } from './bgRemoverPro/ModelConsentModal.tsx';
import { QuickShortcutsStrip, StickyActionToolbar } from './ExcelWorkspaceChrome.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

type RightTab = 'segment' | 'chroma' | 'replace' | 'brush' | 'batch';
type BrushMode = 'none' | 'keep' | 'erase';

const MAX_WORKING_EDGE = 1280;

function drawGradientRect(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  start: string,
  end: string,
  angleDeg: number
) {
  const rad = (angleDeg * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;
  const half = Math.hypot(w, h) / 2;
  const x0 = cx - Math.cos(rad) * half;
  const y0 = cy - Math.sin(rad) * half;
  const x1 = cx + Math.cos(rad) * half;
  const y1 = cy + Math.sin(rad) * half;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, start);
  grad.addColorStop(1, end);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  blurPx: number
) {
  ctx.save();
  if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const dx = (w - drawW) / 2;
  const dy = (h - drawH) / 2;
  ctx.drawImage(img, dx - blurPx, dy - blurPx, drawW + blurPx * 2, drawH + blurPx * 2);
  ctx.restore();
}

export function AiBackgroundRemoverWorkbench() {
  const { lang } = useApp();
  const ui = AI_BG_REMOVER_UI[lang] || AI_BG_REMOVER_UI.en;
  const proUi = AI_BG_REMOVER_PRO_UI[lang] || AI_BG_REMOVER_PRO_UI.en;
  const p2c = PHASE2_STRINGS[lang]?.chroma ?? PHASE2_STRINGS.en.chroma;
  const isRtl = isRtlLanguage(lang);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bgImageInputRef = useRef<HTMLInputElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cutoutCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgLayerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const srcImageDataRef = useRef<ImageData | null>(null);
  const chromaRgbaRef = useRef<Uint8ClampedArray | null>(null);
  const baseAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const effectiveAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const userMaskRef = useRef<Int8Array | null>(null);
  const maskHistoryRef = useRef<Int8Array[]>([]);
  const bgImageElRef = useRef<HTMLImageElement | null>(null);
  const isDrawingRef = useRef(false);

  const workerClientRef = useRef<BestEdgesWorkerClient | null>(null);
  const modelAbortRef = useRef<AbortController | null>(null);
  const batchAbortRef = useRef<AbortController | null>(null);

  const [sourceName, setSourceName] = useState('');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [originalDataUrl, setOriginalDataUrl] = useState<string | null>(null);
  const [resultDataUrl, setResultDataUrl] = useState<string | null>(null);
  const [bgCustomUrl, setBgCustomUrl] = useState<string | null>(null);

  const [settings, setSettings] = useState<BgRemoverSettings>(DEFAULT_BG_REMOVER_SETTINGS);
  const [replaceOpts, setReplaceOpts] = useState<BgReplaceOptions>(DEFAULT_BG_REPLACE_OPTIONS);
  const [blurOriginalMode, setBlurOriginalMode] = useState(false);
  const [hairOpts, setHairOpts] = useState<HairRefineOptions>(DEFAULT_HAIR_REFINE_OPTIONS);
  const [studioOpts, setStudioOpts] = useState<StudioOutputOptions>(DEFAULT_STUDIO_OUTPUT_OPTIONS);
  const [rightTab, setRightTab] = useState<RightTab>('segment');
  const [brushMode, setBrushMode] = useState<BrushMode>('none');
  const [brushSize, setBrushSize] = useState(28);
  const [compareMode, setCompareMode] = useState(false);
  const [comparePos, setComparePos] = useState(50);

  // Loupe magnifier state
  const [loupeEnabled, setLoupeEnabled] = useState(false);
  const [loupeState, setLoupeState] = useState<{
    visible: boolean;
    x: number;
    y: number;
    w: number;
    h: number;
  }>({ visible: false, x: 0, y: 0, w: 0, h: 0 });

  // Model tier & consent modal state
  const [modelTier, setModelTier] = useState<ModelTier>('fast');
  const [activeProvider, setActiveProvider] = useState<ExecutionProvider>('cpu');
  const [modelProbe, setModelProbe] = useState<ModelProbeStatus | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentPhase, setConsentPhase] = useState<
    'idle' | 'downloading' | 'initializing' | 'missing' | 'error'
  >('idle');
  const [downloadProgress, setDownloadProgress] = useState<DownloadModelProgress | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);

  // Export state
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [exportScale, setExportScale] = useState<ExportScale>(1);
  const [isExporting, setIsExporting] = useState(false);

  // Batch queue state (up to 50 images)
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const batchItemsRef = useRef<BatchItem[]>([]);
  batchItemsRef.current = batchItems;
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [isZipping, setIsZipping] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [fgRatio, setFgRatio] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [undoCount, setUndoCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Instant Zero-AI Chroma / White Key state
  const [chromaColor, setChromaColor] = useState<RgbColor>({ r: 255, g: 255, b: 255 });
  const [chromaHexInput, setChromaHexInput] = useState('#FFFFFF');
  const [chromaTolerance, setChromaTolerance] = useState(34);
  const [chromaFeather, setChromaFeather] = useState(12);
  const [chromaDefringe, setChromaDefringe] = useState(35);
  const [chromaContiguous, setChromaContiguous] = useState(true);
  const [chromaSeedPoint, setChromaSeedPoint] = useState<{ x: number; y: number } | null>(null);
  const [chromaRemovedPct, setChromaRemovedPct] = useState(0);

  // Clean up worker, abort controllers, and object URLs on unmount
  useEffect(() => {
    void probeBestEdgesModel().then((status) => setModelProbe(status));
    return () => {
      modelAbortRef.current?.abort();
      batchAbortRef.current?.abort();
      workerClientRef.current?.dispose();
      workerClientRef.current = null;
      for (const item of batchItemsRef.current) {
        revokeBatchItemUrls(item);
      }
      if (bgCustomUrl) {
        URL.revokeObjectURL(bgCustomUrl);
      }
    };
  }, []);

  const studioBgMode: StudioBgMode = blurOriginalMode ? 'blur-bg' : replaceOpts.mode;

  const paintBackdropLayer = useCallback(
    (
      w: number,
      h: number,
      origCanvas: HTMLCanvasElement | null,
      targetCanvas: HTMLCanvasElement
    ): { hasBg: boolean; avgColor: RgbColor | null } => {
      targetCanvas.width = w;
      targetCanvas.height = h;
      const bCtx = targetCanvas.getContext('2d');
      if (!bCtx) return { hasBg: false, avgColor: null };
      bCtx.clearRect(0, 0, w, h);

      if (blurOriginalMode && origCanvas) {
        drawBlurredOriginalBackdrop(bCtx, origCanvas, w, h, studioOpts.blurBgStrength);
        return { hasBg: true, avgColor: sampleBackdropAverageColor(targetCanvas) };
      }
      if (replaceOpts.mode === 'solid') {
        bCtx.fillStyle = replaceOpts.solidColor;
        bCtx.fillRect(0, 0, w, h);
        return { hasBg: true, avgColor: parseHexColor(replaceOpts.solidColor) };
      }
      if (replaceOpts.mode === 'gradient') {
        drawGradientRect(
          bCtx,
          w,
          h,
          replaceOpts.gradientStart,
          replaceOpts.gradientEnd,
          replaceOpts.gradientAngle
        );
        return { hasBg: true, avgColor: sampleBackdropAverageColor(targetCanvas) };
      }
      if (replaceOpts.mode === 'image' && bgImageElRef.current) {
        drawCoverImage(bCtx, bgImageElRef.current, w, h, replaceOpts.bgBlur);
        return { hasBg: true, avgColor: sampleBackdropAverageColor(targetCanvas) };
      }
      return { hasBg: false, avgColor: null };
    },
    [blurOriginalMode, replaceOpts, studioOpts.blurBgStrength]
  );

  const renderComposite = useCallback(() => {
    const src = srcImageDataRef.current;
    const baseAlpha = baseAlphaRef.current;
    const outCanvas = outputCanvasRef.current;
    if (!src || !baseAlpha || !outCanvas) return;

    const { width: w, height: h } = src;
    if (outCanvas.width !== w) outCanvas.width = w;
    if (outCanvas.height !== h) outCanvas.height = h;

    const isChroma = chromaRgbaRef.current !== null;
    const activeRgba = chromaRgbaRef.current ?? src.data;

    // 1. Hair & edge refinement (guided filter alpha matting + shift-edge + feather + de-halo)
    let refinedAlpha: Uint8ClampedArray;
    let refinedRgba: Uint8ClampedArray;
    if (!isChroma) {
      const refined = runHairAndEdgePipeline(activeRgba, baseAlpha, w, h, {
        ...hairOpts,
        dehalo: settings.dehalo,
      });
      refinedAlpha = refined.alpha;
      refinedRgba = refined.rgba;
    } else {
      refinedAlpha = new Uint8ClampedArray(baseAlpha);
      refinedRgba = new Uint8ClampedArray(activeRgba);
    }

    // Apply user Keep/Erase brush strokes onto refined alpha
    const userMask = userMaskRef.current;
    const cutoutBytes = applyMatteAndDecontaminate(
      refinedRgba,
      refinedAlpha,
      userMask,
      w,
      h,
      0
    );

    const finalAlpha = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) {
      finalAlpha[i] = cutoutBytes[i * 4 + 3];
    }
    effectiveAlphaRef.current = finalAlpha;

    // 2. Backdrop layer (needed before light harmonization)
    let bgCanvas = bgLayerCanvasRef.current;
    if (!bgCanvas) {
      bgCanvas = document.createElement('canvas');
      bgLayerCanvasRef.current = bgCanvas;
    }
    const backdrop = paintBackdropLayer(w, h, sourceCanvasRef.current, bgCanvas);

    // 3. Light-color harmonization matching foreground tint to new backdrop
    const fgDataBytes =
      studioOpts.harmonizeEnabled && backdrop.hasBg && backdrop.avgColor
        ? harmonizeForegroundRgba(
            cutoutBytes,
            finalAlpha,
            backdrop.avgColor,
            studioOpts.harmonizeStrength
          )
        : cutoutBytes;

    let fgCanvas = cutoutCanvasRef.current;
    if (!fgCanvas) {
      fgCanvas = document.createElement('canvas');
      cutoutCanvasRef.current = fgCanvas;
    }
    if (fgCanvas.width !== w) fgCanvas.width = w;
    if (fgCanvas.height !== h) fgCanvas.height = h;
    const fgCtx = fgCanvas.getContext('2d');
    if (fgCtx) {
      fgCtx.putImageData(
        new ImageData(new Uint8ClampedArray(fgDataBytes), w, h),
        0,
        0
      );
    }

    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    if (backdrop.hasBg) {
      ctx.drawImage(bgCanvas, 0, 0);
    }

    // 4. Auto soft elliptical contact shadow under subject base
    if (studioOpts.contactShadow) {
      const bounds = computeSubjectFootBounds(finalAlpha, w, h);
      drawAutoContactShadow(
        ctx,
        bounds,
        w,
        h,
        studioOpts.contactShadowOpacity,
        studioOpts.contactShadowBlur
      );
    }

    // 5. Foreground cutout layer (with optional studio drop shadow)
    ctx.save();
    if (replaceOpts.shadowEnabled) {
      ctx.shadowColor = `rgba(15, 23, 42, ${replaceOpts.shadowOpacity})`;
      ctx.shadowBlur = replaceOpts.shadowBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = Math.round(replaceOpts.shadowBlur * 0.45);
    }
    ctx.drawImage(fgCanvas, 0, 0);
    ctx.restore();

    setResultDataUrl(outCanvas.toDataURL('image/png'));
  }, [hairOpts, paintBackdropLayer, replaceOpts, settings.dehalo, studioOpts]);

  const computeFgPct = (alpha: Uint8ClampedArray): number => {
    let fg = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i] > 128) fg++;
    }
    return Math.round((fg / Math.max(1, alpha.length)) * 1000) / 10;
  };

  const runSegmentation = useCallback(
    (nextSettings: BgRemoverSettings, tierOverride?: ModelTier) => {
      const src = srcImageDataRef.current;
      if (!src) return;
      const tier = tierOverride ?? modelTier;
      setIsProcessing(true);

      if (tier === 'best-edges' && workerClientRef.current?.isReady) {
        const client = workerClientRef.current;
        void client
          .segment(src.data, src.width, src.height)
          .then((res) => {
            chromaRgbaRef.current = null;
            baseAlphaRef.current = res.alpha;
            setActiveProvider(res.provider);
            setFgRatio(computeFgPct(res.alpha));
            setElapsedMs(res.durationMs);
            renderComposite();
          })
          .catch(() => {
            // Automatic fallback to Fast tier if inference fails
            const seg = segmentForegroundMask(src.data, src.width, src.height, nextSettings);
            chromaRgbaRef.current = null;
            baseAlphaRef.current = seg.alpha;
            setActiveProvider('cpu');
            setFgRatio(seg.foregroundRatio);
            setElapsedMs(seg.elapsedMs);
            renderComposite();
          })
          .finally(() => setIsProcessing(false));
        return;
      }

      requestAnimationFrame(() => {
        try {
          const seg = segmentForegroundMask(src.data, src.width, src.height, nextSettings);
          chromaRgbaRef.current = null;
          baseAlphaRef.current = seg.alpha;
          setActiveProvider('cpu');
          setFgRatio(seg.foregroundRatio);
          setElapsedMs(seg.elapsedMs);
          renderComposite();
        } finally {
          setIsProcessing(false);
        }
      });
    },
    [modelTier, renderComposite]
  );

  const runInstantChroma = useCallback(
    (override?: {
      targetColor?: RgbColor;
      tolerance?: number;
      feather?: number;
      defringe?: number;
      contiguousOnly?: boolean;
      seedPoint?: { x: number; y: number } | null;
    }) => {
      const src = srcImageDataRef.current;
      if (!src) return;
      const t0 = performance.now();
      const targetColor = override?.targetColor ?? chromaColor;
      const tolerance = override?.tolerance ?? chromaTolerance;
      const feather = override?.feather ?? chromaFeather;
      const defringe = override?.defringe ?? chromaDefringe;
      const contiguousOnly = override?.contiguousOnly ?? chromaContiguous;
      const seedPoint = override && 'seedPoint' in override ? override.seedPoint : chromaSeedPoint;

      const res = removeSolidBackgroundFromRgba(src.data, src.width, src.height, {
        targetColor,
        tolerance,
        feather,
        defringeStrength: defringe,
        contiguousOnly,
        seedPoint,
      });

      const total = src.width * src.height;
      const alpha = new Uint8ClampedArray(total);
      for (let i = 0; i < total; i++) {
        alpha[i] = res.outputRgba[i * 4 + 3];
      }
      chromaRgbaRef.current = res.outputRgba;
      baseAlphaRef.current = alpha;
      setChromaRemovedPct(res.removedPercent);
      setFgRatio(Math.max(0, Math.round((100 - res.removedPercent) * 10) / 10));
      setElapsedMs(Math.max(1, Math.round(performance.now() - t0)));
      renderComposite();
    },
    [
      chromaColor,
      chromaContiguous,
      chromaDefringe,
      chromaFeather,
      chromaSeedPoint,
      chromaTolerance,
      renderComposite,
    ]
  );

  // Re-run composite whenever background replacement, hair refinement, or studio options change
  useEffect(() => {
    if (srcImageDataRef.current && baseAlphaRef.current) {
      renderComposite();
    }
  }, [replaceOpts, blurOriginalMode, hairOpts, studioOpts, renderComposite]);

  const loadCanvasSource = useCallback(
    (canvas: HTMLCanvasElement, label: string) => {
      const scale = Math.min(1, MAX_WORKING_EDGE / Math.max(canvas.width, canvas.height));
      const w = Math.max(2, Math.round(canvas.width * scale));
      const h = Math.max(2, Math.round(canvas.height * scale));
      const work = document.createElement('canvas');
      work.width = w;
      work.height = h;
      const wCtx = work.getContext('2d');
      if (!wCtx) return;
      wCtx.drawImage(canvas, 0, 0, w, h);

      const imgData = wCtx.getImageData(0, 0, w, h);
      sourceCanvasRef.current = work;
      srcImageDataRef.current = imgData;
      userMaskRef.current = new Int8Array(w * h);
      maskHistoryRef.current = [];
      setUndoCount(0);
      setSourceName(label);
      setSourceDims({ w, h });
      setOriginalDataUrl(work.toDataURL('image/png'));
      setError(null);
      setCompareMode(false);
      setBrushMode('none');

      const autoBg = detectCornerBackgroundColor(imgData.data, w, h);
      setChromaColor(autoBg);
      setChromaHexInput(rgbToHex(autoBg.r, autoBg.g, autoBg.b));
      setChromaSeedPoint(null);

      if (rightTab === 'chroma') {
        runInstantChroma({ targetColor: autoBg, seedPoint: null });
      } else {
        runSegmentation(settings);
      }
    },
    [rightTab, runInstantChroma, runSegmentation, settings]
  );

  const handleImageFile = useCallback(
    async (file: File) => {
      setError(null);
      try {
        const loaded = await loadImageOrHeicFromFile(file);
        const c = document.createElement('canvas');
        c.width = loaded.width;
        c.height = loaded.height;
        c.getContext('2d')?.drawImage(loaded.image, 0, 0);
        URL.revokeObjectURL(loaded.objectUrl);
        loadCanvasSource(c, file.name);
      } catch {
        setError(ui.errorLoad);
      }
    },
    [loadCanvasSource, ui.errorLoad]
  );

  const handleBgImageFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      bgImageElRef.current = img;
      setBgCustomUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      setReplaceOpts((prev) => ({ ...prev, mode: 'image' }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, []);

  const updateSegmentSetting = useCallback(
    <K extends keyof BgRemoverSettings>(key: K, value: BgRemoverSettings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        if (key === 'edgeSmoothness') {
          setHairOpts((hPrev) => ({ ...hPrev, feather: Number(value) }));
        }
        if (key !== 'dehalo') {
          runSegmentation(next);
        } else {
          requestAnimationFrame(() => renderComposite());
        }
        return next;
      });
    },
    [renderComposite, runSegmentation]
  );

  // Switch between Fast & Best Edges (BiRefNet_lite) with explicit user consent
  const handleSelectModelTier = useCallback(
    async (tier: ModelTier) => {
      if (tier === 'fast') {
        setModelTier('fast');
        setActiveProvider('cpu');
        if (srcImageDataRef.current) runSegmentation(settings, 'fast');
        return;
      }
      if (workerClientRef.current?.isReady) {
        setModelTier('best-edges');
        setActiveProvider(workerClientRef.current.executionProvider);
        if (srcImageDataRef.current) runSegmentation(settings, 'best-edges');
        return;
      }
      setConsentError(null);
      setDownloadProgress(null);
      const status = await probeBestEdgesModel();
      setModelProbe(status);
      setConsentPhase(status.state === 'missing' ? 'missing' : 'idle');
      setConsentOpen(true);
    },
    [runSegmentation, settings]
  );

  const handleConfirmDownloadModel = useCallback(async () => {
    modelAbortRef.current?.abort();
    const ac = new AbortController();
    modelAbortRef.current = ac;
    setConsentError(null);
    setConsentPhase('downloading');
    setDownloadProgress({ loadedBytes: 0, totalBytes: null, percent: 0 });

    try {
      const buffer = await loadAndCacheBestEdgesModel(
        (p) => setDownloadProgress(p),
        ac.signal
      );
      if (ac.signal.aborted) return;

      setConsentPhase('initializing');
      const client = new BestEdgesWorkerClient();
      const provider = await client.init(buffer, true);
      if (ac.signal.aborted) {
        client.dispose();
        return;
      }

      workerClientRef.current?.dispose();
      workerClientRef.current = client;
      setActiveProvider(provider);
      setModelTier('best-edges');
      setModelProbe({ state: 'cached', sizeBytes: buffer.byteLength });
      setConsentOpen(false);
      setConsentPhase('idle');
      if (srcImageDataRef.current) {
        runSegmentation(settings, 'best-edges');
      }
    } catch (err) {
      if (ac.signal.aborted) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.startsWith('MODEL_MISSING:')) {
        setConsentPhase('missing');
        setModelProbe({
          state: 'missing',
          requiredFiles: ['public/models/birefnet-lite/model.onnx'],
          url: '/models/birefnet-lite/model.onnx',
        });
      } else {
        setConsentPhase('error');
        setConsentError(msg);
      }
    }
  }, [runSegmentation, settings]);

  const handleCancelConsent = useCallback(() => {
    modelAbortRef.current?.abort();
    setConsentOpen(false);
    setConsentPhase('idle');
  }, []);

  const handleClearModelCache = useCallback(async () => {
    await clearBestEdgesModelCache();
    workerClientRef.current?.dispose();
    workerClientRef.current = null;
    setModelTier('fast');
    setActiveProvider('cpu');
    const status = await probeBestEdgesModel();
    setModelProbe(status);
  }, []);

  const paintAtPointer = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (brushMode === 'none' || !srcImageDataRef.current || !userMaskRef.current) return;
      const canvas = e.currentTarget;
      const rect = canvas.getBoundingClientRect();
      const { width: w, height: h } = srcImageDataRef.current;
      const cx = ((e.clientX - rect.left) / rect.width) * w;
      const cy = ((e.clientY - rect.top) / rect.height) * h;
      const r = Math.max(4, Math.round((brushSize / Math.max(1, rect.width)) * w));
      const rSq = r * r;
      const val = brushMode === 'keep' ? 1 : -1;
      const mask = userMaskRef.current;

      const minY = Math.max(0, Math.floor(cy - r));
      const maxY = Math.min(h - 1, Math.ceil(cy + r));
      const minX = Math.max(0, Math.floor(cx - r));
      const maxX = Math.min(w - 1, Math.ceil(cx + r));
      for (let y = minY; y <= maxY; y++) {
        const dy = y - cy;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - cx;
          if (dx * dx + dy * dy <= rSq) {
            mask[y * w + x] = val;
          }
        }
      }
      renderComposite();
    },
    [brushMode, brushSize, renderComposite]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      // Instant eyedropper pick when inside Instant Chroma Key tab
      if (rightTab === 'chroma' && brushMode === 'none' && srcImageDataRef.current) {
        const canvas = e.currentTarget;
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const { width: w, height: h, data } = srcImageDataRef.current;
          const px = Math.max(0, Math.min(w - 1, Math.floor(((e.clientX - rect.left) / rect.width) * w)));
          const py = Math.max(0, Math.min(h - 1, Math.floor(((e.clientY - rect.top) / rect.height) * h)));
          const idx = (py * w + px) * 4;
          const picked: RgbColor = { r: data[idx], g: data[idx + 1], b: data[idx + 2] };
          setChromaColor(picked);
          setChromaHexInput(rgbToHex(picked.r, picked.g, picked.b));
          const seed = { x: px, y: py };
          setChromaSeedPoint(seed);
          runInstantChroma({ targetColor: picked, seedPoint: seed });
        }
        return;
      }

      if (brushMode === 'none' || !userMaskRef.current) return;
      maskHistoryRef.current.push(new Int8Array(userMaskRef.current));
      if (maskHistoryRef.current.length > 15) maskHistoryRef.current.shift();
      setUndoCount(maskHistoryRef.current.length);
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      paintAtPointer(e);
    },
    [brushMode, paintAtPointer, rightTab, runInstantChroma]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (loupeEnabled && brushMode === 'none') {
        const rect = e.currentTarget.getBoundingClientRect();
        setLoupeState({
          visible: true,
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          w: rect.width,
          h: rect.height,
        });
      }
      if (!isDrawingRef.current) return;
      paintAtPointer(e);
    },
    [brushMode, loupeEnabled, paintAtPointer]
  );

  const handlePointerUp = useCallback(() => {
    isDrawingRef.current = false;
  }, []);

  const handlePointerLeave = useCallback(() => {
    isDrawingRef.current = false;
    setLoupeState((prev) => (prev.visible ? { ...prev, visible: false } : prev));
  }, []);

  const handleUndoBrush = useCallback(() => {
    const prev = maskHistoryRef.current.pop();
    if (!prev) return;
    userMaskRef.current = prev;
    setUndoCount(maskHistoryRef.current.length);
    renderComposite();
  }, [renderComposite]);

  const handleClearBrush = useCallback(() => {
    if (!userMaskRef.current) return;
    maskHistoryRef.current = [];
    userMaskRef.current.fill(0);
    setUndoCount(0);
    renderComposite();
  }, [renderComposite]);

  const handleDownload = useCallback(
    async (formatOverride?: ExportFormat, scaleOverride?: ExportScale) => {
      const src = srcImageDataRef.current;
      const srcCanvas = sourceCanvasRef.current;
      const fgCanvas = cutoutCanvasRef.current;
      const finalAlpha = effectiveAlphaRef.current;
      if (!src || !srcCanvas || !fgCanvas || !finalAlpha) return;

      const format = formatOverride ?? exportFormat;
      const scale = scaleOverride ?? exportScale;
      setIsExporting(true);
      try {
        const bgCanvas = document.createElement('canvas');
        const backdrop = paintBackdropLayer(src.width, src.height, srcCanvas, bgCanvas);
        const blob = await exportCutoutBlob({
          sourceCanvas: srcCanvas,
          foregroundCanvas: fgCanvas,
          alpha: finalAlpha,
          width: src.width,
          height: src.height,
          bgCanvas: backdrop.hasBg ? bgCanvas : null,
          format,
          scale,
          studioOptions: studioOpts,
          dropShadow: {
            enabled: replaceOpts.shadowEnabled,
            blur: replaceOpts.shadowBlur,
            offsetX: 0,
            offsetY: Math.round(replaceOpts.shadowBlur * 0.45),
            opacity: Math.round(replaceOpts.shadowOpacity * 100),
          },
          jpgFallbackColor: replaceOpts.mode === 'solid' ? replaceOpts.solidColor : '#ffffff',
        });
        bgCanvas.width = 0;
        bgCanvas.height = 0;

        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const base = sourceName.replace(/\.[^.]+$/, '') || 'cutout';
        const ext = format === 'mask' ? 'png' : format;
        const suffix = format === 'mask' ? 'mask' : scale > 1 ? `no-bg-${scale}x` : 'no-bg';
        a.href = url;
        a.download = `${base}-${suffix}.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1200);
      } catch {
        setError(ui.errorLoad);
      } finally {
        setIsExporting(false);
      }
    },
    [exportFormat, exportScale, paintBackdropLayer, replaceOpts, sourceName, studioOpts, ui.errorLoad]
  );

  // Batch queue handlers (max 50 files, concurrency-safe)
  const handleAddBatchFiles = useCallback((files: FileList | File[]) => {
    setBatchItems((prev) => [...prev, ...createBatchItemsFromFiles(files, prev.length)]);
  }, []);

  const handleRemoveBatchItem = useCallback((id: string) => {
    setBatchItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) revokeBatchItemUrls(target);
      return prev.filter((i) => i.id !== id);
    });
  }, []);

  const handleClearBatch = useCallback(() => {
    setBatchItems((prev) => {
      for (const item of prev) revokeBatchItemUrls(item);
      return [];
    });
  }, []);

  const handleStartBatch = useCallback(async () => {
    const items = batchItemsRef.current;
    if (items.length === 0) return;
    batchAbortRef.current?.abort();
    const ac = new AbortController();
    batchAbortRef.current = ac;
    setIsBatchRunning(true);

    const useBest = modelTier === 'best-edges' && workerClientRef.current?.isReady;
    const concurrency = useBest ? 1 : 2;

    try {
      await runBatchQueue(
        items,
        concurrency,
        async (item, onProgress) => {
          onProgress(18);
          const loaded = await loadImageOrHeicFromFile(item.file);
          const scaleFactor = Math.min(1, MAX_WORKING_EDGE / Math.max(loaded.width, loaded.height));
          const w = Math.max(2, Math.round(loaded.width * scaleFactor));
          const h = Math.max(2, Math.round(loaded.height * scaleFactor));
          const workCanvas = document.createElement('canvas');
          workCanvas.width = w;
          workCanvas.height = h;
          const wCtx = workCanvas.getContext('2d');
          if (!wCtx) throw new Error('Canvas unavailable');
          wCtx.drawImage(loaded.image, 0, 0, w, h);
          URL.revokeObjectURL(loaded.objectUrl);

          const imgData = wCtx.getImageData(0, 0, w, h);
          onProgress(40);

          let rawAlpha: Uint8ClampedArray;
          if (useBest && workerClientRef.current?.isReady) {
            const res = await workerClientRef.current.segment(imgData.data, w, h);
            rawAlpha = res.alpha;
          } else {
            const seg = segmentForegroundMask(imgData.data, w, h, settings);
            rawAlpha = seg.alpha;
          }
          onProgress(70);

          const refined = runHairAndEdgePipeline(imgData.data, rawAlpha, w, h, {
            ...hairOpts,
            dehalo: settings.dehalo,
          });
          const cutoutBytes = applyMatteAndDecontaminate(
            refined.rgba,
            refined.alpha,
            null,
            w,
            h,
            0
          );
          const bgCanvas = document.createElement('canvas');
          const backdrop = paintBackdropLayer(w, h, workCanvas, bgCanvas);
          const fgData =
            studioOpts.harmonizeEnabled && backdrop.hasBg && backdrop.avgColor
              ? harmonizeForegroundRgba(
                  cutoutBytes,
                  refined.alpha,
                  backdrop.avgColor,
                  studioOpts.harmonizeStrength
                )
              : cutoutBytes;

          const fgCanvas = document.createElement('canvas');
          fgCanvas.width = w;
          fgCanvas.height = h;
          const fCtx = fgCanvas.getContext('2d');
          if (!fCtx) throw new Error('Foreground canvas unavailable');
          fCtx.putImageData(new ImageData(new Uint8ClampedArray(fgData), w, h), 0, 0);

          onProgress(88);
          const blob = await exportCutoutBlob({
            sourceCanvas: workCanvas,
            foregroundCanvas: fgCanvas,
            alpha: refined.alpha,
            width: w,
            height: h,
            bgCanvas: backdrop.hasBg ? bgCanvas : null,
            format: exportFormat,
            scale: exportScale,
            studioOptions: studioOpts,
            dropShadow: {
              enabled: replaceOpts.shadowEnabled,
              blur: replaceOpts.shadowBlur,
              offsetX: 0,
              offsetY: Math.round(replaceOpts.shadowBlur * 0.45),
              opacity: Math.round(replaceOpts.shadowOpacity * 100),
            },
            jpgFallbackColor: replaceOpts.mode === 'solid' ? replaceOpts.solidColor : '#ffffff',
          });

          workCanvas.width = 0;
          workCanvas.height = 0;
          fgCanvas.width = 0;
          fgCanvas.height = 0;
          bgCanvas.width = 0;
          bgCanvas.height = 0;

          return {
            blob,
            fgRatio: computeFgPct(refined.alpha),
            width: w,
            height: h,
          };
        },
        (id, patch) => {
          setBatchItems((prev) =>
            prev.map((it) => (it.id === id ? { ...it, ...patch } : it))
          );
        },
        ac.signal
      );
    } finally {
      setIsBatchRunning(false);
    }
  }, [
    exportFormat,
    exportScale,
    hairOpts,
    modelTier,
    paintBackdropLayer,
    replaceOpts,
    settings,
    studioOpts,
  ]);

  const handleRetryBatchItem = useCallback(
    (id: string) => {
      setBatchItems((prev) =>
        prev.map((it) =>
          it.id === id ? { ...it, status: 'queued', progress: 0, error: null } : it
        )
      );
      setTimeout(() => void handleStartBatch(), 30);
    },
    [handleStartBatch]
  );

  const handleDownloadBatchZip = useCallback(async () => {
    setIsZipping(true);
    try {
      const zipBlob = await buildBatchZipBlob(batchItemsRef.current, exportFormat);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `background-removed-batch-${exportFormat}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError(ui.errorLoad);
    } finally {
      setIsZipping(false);
    }
  }, [exportFormat, ui.errorLoad]);

  const handleCopy = useCallback(() => {
    const canvas = outputCanvasRef.current;
    if (!canvas || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } catch {
        // clipboard permission denied silently
      }
    }, 'image/png');
  }, []);

  const handleResetAll = useCallback(() => {
    sourceCanvasRef.current = null;
    srcImageDataRef.current = null;
    chromaRgbaRef.current = null;
    baseAlphaRef.current = null;
    effectiveAlphaRef.current = null;
    userMaskRef.current = null;
    maskHistoryRef.current = [];
    setUndoCount(0);
    setSourceName('');
    setSourceDims(null);
    setOriginalDataUrl(null);
    setResultDataUrl(null);
    setCompareMode(false);
    setLoupeEnabled(false);
    setBrushMode('none');
    setBlurOriginalMode(false);
    setChromaSeedPoint(null);
    setChromaRemovedPct(0);
    setSettings(DEFAULT_BG_REMOVER_SETTINGS);
    setReplaceOpts(DEFAULT_BG_REPLACE_OPTIONS);
    setHairOpts(DEFAULT_HAIR_REFINE_OPTIONS);
    setStudioOpts(DEFAULT_STUDIO_OUTPUT_OPTIONS);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  const applyQuickPreset = useCallback(
    (preset: 'transparent' | 'id-white' | 'ecommerce' | 'blur-bg') => {
      if (preset === 'blur-bg') {
        setBlurOriginalMode(true);
        return;
      }
      setBlurOriginalMode(false);
      if (preset === 'transparent') {
        setReplaceOpts((prev) => ({ ...prev, mode: 'transparent', shadowEnabled: false }));
      } else if (preset === 'id-white') {
        setReplaceOpts((prev) => ({
          ...prev,
          mode: 'solid',
          solidColor: '#ffffff',
          shadowEnabled: false,
        }));
      } else {
        setReplaceOpts((prev) => ({
          ...prev,
          mode: 'solid',
          solidColor: '#f8fafc',
          shadowEnabled: true,
          shadowBlur: 22,
          shadowOpacity: 0.34,
        }));
      }
    },
    []
  );

  const hasImage = Boolean(originalDataUrl);

  const checkerboardStyle = useMemo(
    () => ({
      backgroundImage:
        'linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.22) 75%)',
      backgroundSize: '20px 20px',
      backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
    }),
    []
  );

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*,.heic,.heif,.avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImageFile(f);
        }}
      />
      <input
        ref={bgImageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleBgImageFile(f);
        }}
      />

      <StickyActionToolbar
        title={isRtl ? 'مُزيل ومُغيّر خلفية الصور الذكي' : 'Smart Background Remover & Replacer'}
        localBadge={isRtl ? 'محلي 100%' : '100% Local'}
        privacyNote={ui.privacyNote}
        secondaryActions={
          <>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{ui.uploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => loadCanvasSource(renderSampleSubjectCanvas('product'), 'aura-product.png')}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>{ui.sampleProduct}</span>
            </button>
            <button
              type="button"
              onClick={() => loadCanvasSource(renderSampleSubjectCanvas('portrait'), 'studio-portrait.png')}
              className="hidden min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] sm:inline-flex"
            >
              <Sparkles className="h-3.5 w-3.5 text-pink-500" />
              <span>{ui.samplePortrait}</span>
            </button>
          </>
        }
        primaryActions={
          <>
            <ShareResultCardButton
              compact
              disabled={!hasImage || !resultDataUrl}
              buildPayload={() => {
                const p3 = PHASE3_STRINGS[lang]?.shareCard ?? PHASE3_STRINGS.en.shareCard;
                const dimsText = sourceDims ? `${sourceDims.w}×${sourceDims.h} · PNG` : 'PNG Cutout';
                const removedPct = Math.max(0, Math.min(100, Math.round(100 - fgRatio)));
                return {
                  metricHeadline: dimsText,
                  highlightBadge: removedPct > 0 ? p3.removedBadge(removedPct) : p3.cutoutBadge,
                  toolTitle: ui.tabSegment,
                  downloadName: (sourceName || 'cutout').replace(/\.[^.]+$/, ''),
                  beforeSrc: originalDataUrl,
                  afterSrc: resultDataUrl,
                  checkerboardAfter: replaceOpts.mode === 'transparent',
                };
              }}
            />
            <button
              type="button"
              disabled={!hasImage}
              onClick={handleCopy}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{copied ? ui.copied : ui.copyImage}</span>
            </button>
            <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-[10px] font-bold">
              {(['png', 'webp', 'jpg', 'mask'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`rounded-md px-1.5 py-1 uppercase transition-colors ${
                    exportFormat === fmt
                      ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {fmt === 'mask' ? proUi.downloadMask.replace(' PNG', '') : fmt}
                </button>
              ))}
            </div>
            <div className="hidden items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 text-[10px] font-bold sm:inline-flex">
              {([1, 2, 3, 4] as ExportScale[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setExportScale(sc)}
                  dir="ltr"
                  className={`rounded-md px-1.5 py-1 font-mono-tabular transition-colors ${
                    exportScale === sc
                      ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {sc}×
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!hasImage || isExporting}
              onClick={() => void handleDownload()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg brand-gradient px-3.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-40"
            >
              {isExporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>
                {proUi.downloadBtn} {exportFormat.toUpperCase()}
                {exportScale > 1 ? ` ${exportScale}×` : ''}
              </span>
            </button>
          </>
        }
      />

      <QuickShortcutsStrip label={ui.quickLabel}>
        <button
          type="button"
          onClick={() => applyQuickPreset('transparent')}
          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            !blurOriginalMode && replaceOpts.mode === 'transparent'
              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          {ui.transparentPreset}
        </button>
        <button
          type="button"
          onClick={() => applyQuickPreset('id-white')}
          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            !blurOriginalMode && replaceOpts.mode === 'solid' && replaceOpts.solidColor === '#ffffff' && !replaceOpts.shadowEnabled
              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          {ui.idWhitePreset}
        </button>
        <button
          type="button"
          onClick={() => applyQuickPreset('ecommerce')}
          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            !blurOriginalMode && replaceOpts.mode === 'solid' && replaceOpts.shadowEnabled
              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          {ui.ecommercePreset}
        </button>
        <button
          type="button"
          onClick={() => applyQuickPreset('blur-bg')}
          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            blurOriginalMode
              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
          }`}
        >
          {proUi.bgBlurOriginal}
        </button>
        {hasImage && (
          <>
            <button
              type="button"
              onClick={() => {
                setCompareMode((v) => !v);
                setBrushMode('none');
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                compareMode
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              {compareMode ? <Eye className="h-3 w-3" /> : <SplitSquareHorizontal className="h-3 w-3" />}
              <span>{compareMode ? ui.resultView : ui.compareView}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoupeEnabled((v) => !v);
                setBrushMode('none');
                setCompareMode(false);
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                loupeEnabled
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <Search className="h-3 w-3" />
              <span>{proUi.loupeToggle}</span>
            </button>
          </>
        )}
      </QuickShortcutsStrip>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs font-semibold text-rose-600 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!hasImage ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleImageFile(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)] lg:col-span-8"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
              <Scissors className="h-7 w-7" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{ui.dropTitle}</h2>
            <p className="mt-1.5 max-w-md text-xs text-[var(--text-secondary)]">{ui.dropHint}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  loadCanvasSource(renderSampleSubjectCanvas('product'), 'aura-product.png');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-4 w-4 text-amber-500" />
                <span>{ui.sampleProduct}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  loadCanvasSource(renderSampleSubjectCanvas('portrait'), 'studio-portrait.png');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              >
                <Sparkles className="h-4 w-4 text-pink-500" />
                <span>{ui.samplePortrait}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col justify-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-4">
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Layers className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.tabReplace}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {SOLID_BG_PRESETS.slice(0, 4).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setReplaceOpts((prev) => ({ ...prev, mode: 'solid', solidColor: p.hex }));
                    loadCanvasSource(renderSampleSubjectCanvas('product'), 'aura-product.png');
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <span
                    className="h-5 w-5 shrink-0 rounded-md border border-slate-300"
                    style={{ backgroundColor: p.hex }}
                  />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {GRADIENT_BG_PRESETS.slice(0, 4).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setReplaceOpts((prev) => ({
                      ...prev,
                      mode: 'gradient',
                      gradientStart: g.start,
                      gradientEnd: g.end,
                      gradientAngle: g.angle,
                    }));
                    loadCanvasSource(renderSampleSubjectCanvas('portrait'), 'studio-portrait.png');
                  }}
                  className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                >
                  <span
                    className="h-5 w-5 shrink-0 rounded-md"
                    style={{ background: `linear-gradient(${g.angle}deg, ${g.start}, ${g.end})` }}
                  />
                  <span>{g.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
          {/* Live Split-View Preview Canvas */}
          <div className="space-y-3 lg:sticky lg:top-[72px] lg:col-span-7 lg:self-start">
            <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-bold text-[var(--text-primary)]">{sourceName}</span>
                  {sourceDims && (
                    <span className="shrink-0 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                      {sourceDims.w}×{sourceDims.h}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {ui.fgRatio}: {fgRatio}% · {elapsedMs}ms
                  </span>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{ui.newImage}</span>
                  </button>
                </div>
              </div>

              <div className="relative" style={checkerboardStyle}>
                {isProcessing && (
                  <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/40 text-white backdrop-blur-xs">
                    <Loader2 className="h-7 w-7 animate-spin" />
                    <span className="text-xs font-semibold">{ui.processing}</span>
                  </div>
                )}

                <ZoomPanViewport
                  requireHandForSinglePointer={compareMode || brushMode !== 'none' || rightTab === 'chroma'}
                  resetKey={`${compareMode ? 'cmp' : 'edit'}-${originalDataUrl ? 'img' : 'empty'}`}
                  viewportClassName="flex min-h-[360px] w-full items-center justify-center"
                  contentClassName="flex w-full items-center justify-center p-4"
                >

                {compareMode && originalDataUrl && resultDataUrl ? (
                  <div className="relative max-h-[520px] w-full overflow-hidden rounded-xl shadow-md">
                    <img
                      src={resultDataUrl}
                      alt={ui.cutoutLabel}
                      className="block max-h-[520px] w-full object-contain select-none"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}
                    >
                      <img
                        src={originalDataUrl}
                        alt={ui.originalLabel}
                        className="block max-h-[520px] w-full object-contain select-none"
                      />
                    </div>
                    <div
                      className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white shadow"
                      style={{ left: `${comparePos}%` }}
                    />
                    <span className="absolute start-3 top-3 rounded-md bg-black/65 px-2 py-0.5 text-[10px] font-bold text-white">
                      {ui.originalLabel}
                    </span>
                    <span className="absolute end-3 top-3 rounded-md bg-emerald-600/85 px-2 py-0.5 text-[10px] font-bold text-white">
                      {ui.cutoutLabel}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={comparePos}
                      onChange={(e) => setComparePos(Number(e.target.value))}
                      aria-label={ui.compareView}
                      className="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
                    />
                    {/* Keep offscreen canvas mounted for downloads/copy */}
                    <canvas ref={outputCanvasRef} className="hidden" />
                  </div>
                ) : (
                  <div className="relative inline-block max-w-full">
                    <canvas
                      ref={outputCanvasRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handlePointerMove}
                      onPointerUp={handlePointerUp}
                      onPointerLeave={handlePointerLeave}
                      className={`max-h-[520px] max-w-full rounded-xl object-contain shadow-md touch-none ${
                        rightTab === 'chroma' && brushMode === 'none'
                          ? 'cursor-crosshair'
                          : loupeEnabled && brushMode === 'none'
                          ? 'cursor-none'
                          : brushMode === 'none'
                          ? 'cursor-default'
                          : brushMode === 'keep'
                          ? 'cursor-cell'
                          : 'cursor-crosshair'
                      }`}
                    />
                    {loupeEnabled && originalDataUrl && resultDataUrl && (
                      <BeforeAfterLoupe
                        visible={loupeState.visible}
                        x={loupeState.x}
                        y={loupeState.y}
                        width={loupeState.w}
                        height={loupeState.h}
                        originalSrc={originalDataUrl}
                        cutoutSrc={resultDataUrl}
                        originalLabel={ui.originalLabel}
                        cutoutLabel={ui.cutoutLabel}
                      />
                    )}
                  </div>
                )}
                </ZoomPanViewport>
              </div>

              {brushMode !== 'none' && !compareMode && (
                <div className="border-t border-[var(--border-subtle)] bg-[var(--purple-panel)]/40 px-4 py-2 text-[11px] font-medium text-[var(--text-primary)]">
                  {ui.brushHint}
                </div>
              )}
              {loupeEnabled && brushMode === 'none' && !compareMode && (
                <div className="border-t border-[var(--border-subtle)] bg-[var(--purple-panel)]/40 px-4 py-2 text-[11px] font-medium text-[var(--text-primary)]">
                  {proUi.loupeHint}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls Column */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              {/* Control Tabs */}
              <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-page)] p-1 sm:grid-cols-5">
                {(
                  [
                    { id: 'segment', label: ui.tabSegment, Icon: Scissors },
                    { id: 'chroma', label: p2c.tabLabel, Icon: Wand2 },
                    { id: 'replace', label: ui.tabReplace, Icon: Layers },
                    { id: 'brush', label: ui.tabBrush, Icon: Brush },
                    { id: 'batch', label: proUi.tabBatch, Icon: FolderKanban },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setRightTab(id);
                      if (id !== 'brush') setBrushMode('none');
                      else {
                        setCompareMode(false);
                        setLoupeEnabled(false);
                        if (brushMode === 'none') setBrushMode('erase');
                      }
                      if (id === 'chroma' && srcImageDataRef.current) {
                        setCompareMode(false);
                        runInstantChroma();
                      } else if (id === 'segment' && srcImageDataRef.current) {
                        runSegmentation(settings);
                      }
                    }}
                    className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-1 text-[10px] font-bold transition-colors ${
                      rightTab === id
                        ? 'bg-[var(--bg-surface)] text-[var(--accent-text)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              {rightTab === 'chroma' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                      <Wand2 className="h-3 w-3" />
                      {p2c.instantBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const src = srcImageDataRef.current;
                        if (!src) return;
                        const auto = detectCornerBackgroundColor(src.data, src.width, src.height);
                        setChromaColor(auto);
                        setChromaHexInput(rgbToHex(auto.r, auto.g, auto.b));
                        setChromaSeedPoint(null);
                        runInstantChroma({ targetColor: auto, seedPoint: null });
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <RotateCcw className="h-3 w-3 text-[var(--accent-text)]" />
                      <span>{p2c.autoEdgeColor}</span>
                    </button>
                  </div>

                  {/* Quick Swatches & Custom Color */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span>{p2c.targetColor}</span>
                      <span className="font-mono-tabular text-[11px] text-[var(--accent-text)]">
                        {p2c.removedLabel(chromaRemovedPct)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label={p2c.targetColor}
                        value={rgbToHex(chromaColor.r, chromaColor.g, chromaColor.b)}
                        onChange={(e) => {
                          const parsed = parseHexToRgb(e.target.value);
                          if (parsed) {
                            setChromaColor(parsed);
                            setChromaHexInput(e.target.value.toUpperCase());
                            runInstantChroma({ targetColor: parsed, seedPoint: null });
                          }
                        }}
                        className="h-9 w-11 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        value={chromaHexInput}
                        onChange={(e) => {
                          setChromaHexInput(e.target.value);
                          const parsed = parseHexToRgb(e.target.value);
                          if (parsed) {
                            setChromaColor(parsed);
                            runInstantChroma({ targetColor: parsed, seedPoint: null });
                          }
                        }}
                        className="min-h-[36px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 font-mono-tabular text-xs font-bold text-[var(--text-primary)]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { hex: '#FFFFFF', label: p2c.presetWhite },
                        { hex: '#00B140', label: p2c.presetGreen },
                        { hex: '#0047BB', label: p2c.presetBlue },
                        { hex: '#000000', label: p2c.presetBlack },
                      ].map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => {
                            const rgb = parseHexToRgb(preset.hex);
                            if (rgb) {
                              setChromaColor(rgb);
                              setChromaHexInput(preset.hex);
                              setChromaSeedPoint(null);
                              runInstantChroma({ targetColor: rgb, seedPoint: null });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-slate-400/50"
                            style={{ backgroundColor: preset.hex }}
                          />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Contiguous vs Global Toggle */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[var(--text-primary)]">{p2c.modeLabel}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setChromaContiguous(true);
                          runInstantChroma({ contiguousOnly: true });
                        }}
                        className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold transition-colors ${
                          chromaContiguous
                            ? 'bg-[var(--btn-primary)] text-white'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                        }`}
                      >
                        {p2c.modeContiguous}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setChromaContiguous(false);
                          runInstantChroma({ contiguousOnly: false });
                        }}
                        className={`min-h-[34px] rounded-lg px-2 text-[11px] font-bold transition-colors ${
                          !chromaContiguous
                            ? 'bg-[var(--btn-primary)] text-white'
                            : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                        }`}
                      >
                        {p2c.modeGlobal}
                      </button>
                    </div>
                    <p className="text-[11px] leading-snug text-[var(--text-secondary)]">
                      {chromaContiguous ? p2c.modeContiguousHint : p2c.modeGlobalHint}
                    </p>
                  </div>

                  {/* Sliders */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{p2c.tolerance}</span>
                        <span className="font-mono-tabular text-[var(--accent-text)]">{chromaTolerance}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={150}
                        value={chromaTolerance}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setChromaTolerance(v);
                          runInstantChroma({ tolerance: v });
                        }}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{p2c.feather}</span>
                        <span className="font-mono-tabular text-[var(--accent-text)]">{chromaFeather}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={45}
                        value={chromaFeather}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setChromaFeather(v);
                          runInstantChroma({ feather: v });
                        }}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{p2c.defringe}</span>
                        <span className="font-mono-tabular text-[var(--accent-text)]">{chromaDefringe}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={chromaDefringe}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setChromaDefringe(v);
                          runInstantChroma({ defringe: v });
                        }}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                  </div>

                  <p className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-[11px] leading-snug text-[var(--text-secondary)]">
                    <Pipette className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                    <span>{p2c.clickToPick}</span>
                  </p>
                </div>
              )}

              {rightTab === 'segment' && (
                <div className="space-y-4">
                  {/* Model Tier Switcher (Fast / Best Edges BiRefNet_lite) */}
                  <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                        <Cpu className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                        {proUi.tierLabel}
                      </span>
                      <span className="font-mono-tabular text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {activeProvider.toUpperCase()}
                        {modelProbe?.state === 'cached' ? ` · ${proUi.modelCachedBadge}` : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleSelectModelTier('fast')}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                          modelTier === 'fast'
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        }`}
                      >
                        {proUi.tierFast}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSelectModelTier('best-edges')}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold transition-colors ${
                          modelTier === 'best-edges'
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        }`}
                      >
                        {proUi.tierBestEdges}
                      </button>
                    </div>
                    <p className="text-[10px] leading-snug text-[var(--text-secondary)]">
                      {modelTier === 'fast' ? proUi.tierFastHint : proUi.tierBestHint}
                    </p>
                  </div>

                  {/* Hint Mode */}
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                    {(
                      [
                        { id: 'auto', label: ui.hintAuto },
                        { id: 'light', label: ui.hintLight },
                        { id: 'dark', label: ui.hintDark },
                        { id: 'vivid', label: ui.hintVivid },
                      ] as Array<{ id: BgHintMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => updateSegmentSetting('hintMode', m.id)}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                          settings.hintMode === m.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {/* Sliders */}
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{ui.sensitivity}</span>
                        <span className="font-mono-tabular text-[var(--accent-text)]">{settings.sensitivity}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={95}
                        value={settings.sensitivity}
                        onChange={(e) => updateSegmentSetting('sensitivity', Number(e.target.value))}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{proUi.shiftEdgeLabel}</span>
                        <span dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">
                          {hairOpts.shiftEdge > 0 ? `+${hairOpts.shiftEdge}` : hairOpts.shiftEdge} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={hairOpts.shiftEdge}
                        onChange={(e) =>
                          setHairOpts((prev) => ({ ...prev, shiftEdge: Number(e.target.value) }))
                        }
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{proUi.featherLabel}</span>
                        <span dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">{hairOpts.feather} px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={10}
                        step={0.5}
                        value={hairOpts.feather}
                        onChange={(e) =>
                          setHairOpts((prev) => ({ ...prev, feather: Number(e.target.value) }))
                        }
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{ui.subjectFocus}</span>
                        <span className="font-mono-tabular text-[var(--accent-text)]">{settings.subjectFocus}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={settings.subjectFocus}
                        onChange={(e) => updateSegmentSetting('subjectFocus', Number(e.target.value))}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{ui.dehalo}</span>
                        <span className="font-mono-tabular text-[var(--accent-text)]">{settings.dehalo}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={settings.dehalo}
                        onChange={(e) => updateSegmentSetting('dehalo', Number(e.target.value))}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-medium text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={hairOpts.alphaMatting}
                        onChange={(e) =>
                          setHairOpts((prev) => ({ ...prev, alphaMatting: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 accent-[var(--btn-primary)]"
                      />
                      <span className="space-y-0.5">
                        <span className="block font-semibold">{proUi.alphaMattingLabel}</span>
                        <span className="block text-[10px] text-[var(--text-secondary)]">
                          {proUi.alphaMattingHint}
                        </span>
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-medium text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={settings.keepEnclosed}
                        onChange={(e) => updateSegmentSetting('keepEnclosed', e.target.checked)}
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                      <span>{ui.keepEnclosed}</span>
                    </label>
                  </div>
                </div>
              )}

              {rightTab === 'replace' && (
                <div className="space-y-4">
                  {/* Mode buttons (including portrait-style Blur Original backdrop) */}
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                    {(
                      [
                        { id: 'transparent', label: ui.bgTransparent },
                        { id: 'solid', label: ui.bgSolid },
                        { id: 'gradient', label: ui.bgGradient },
                        { id: 'blur-bg', label: proUi.bgBlurOriginal },
                        { id: 'image', label: ui.bgImage },
                      ] as Array<{ id: StudioBgMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          if (m.id === 'blur-bg') {
                            setBlurOriginalMode(true);
                          } else {
                            setBlurOriginalMode(false);
                            setReplaceOpts((prev) => ({ ...prev, mode: m.id as BgReplaceMode }));
                          }
                        }}
                        className={`rounded-lg border px-1.5 py-2 text-[10px] font-bold transition-colors ${
                          studioBgMode === m.id
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {blurOriginalMode && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
                      <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                        <span>{proUi.blurBgStrength}</span>
                        <span dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">
                          {studioOpts.blurBgStrength} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={40}
                        value={studioOpts.blurBgStrength}
                        onChange={(e) =>
                          setStudioOpts((prev) => ({ ...prev, blurBgStrength: Number(e.target.value) }))
                        }
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                  )}

                  {!blurOriginalMode && replaceOpts.mode === 'solid' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-4 gap-2">
                        {SOLID_BG_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setReplaceOpts((prev) => ({ ...prev, solidColor: p.hex }))}
                            className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[10px] font-semibold transition-colors ${
                              replaceOpts.solidColor === p.hex
                                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                            }`}
                          >
                            <span
                              className="h-6 w-full rounded-md border border-slate-300"
                              style={{ backgroundColor: p.hex }}
                            />
                            <span className="truncate text-[var(--text-primary)]">{p.label}</span>
                          </button>
                        ))}
                      </div>
                      <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
                        <span>{ui.solidColorLabel}</span>
                        <input
                          type="color"
                          value={replaceOpts.solidColor}
                          onChange={(e) => setReplaceOpts((prev) => ({ ...prev, solidColor: e.target.value }))}
                          className="h-7 w-12 cursor-pointer rounded border-0 bg-transparent"
                        />
                      </label>
                    </div>
                  )}

                  {!blurOriginalMode && replaceOpts.mode === 'gradient' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        {GRADIENT_BG_PRESETS.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() =>
                              setReplaceOpts((prev) => ({
                                ...prev,
                                gradientStart: g.start,
                                gradientEnd: g.end,
                                gradientAngle: g.angle,
                              }))
                            }
                            className="flex flex-col items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                          >
                            <span
                              className="h-6 w-full rounded-md"
                              style={{ background: `linear-gradient(${g.angle}deg, ${g.start}, ${g.end})` }}
                            />
                            <span>{g.label}</span>
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 font-semibold">
                          <span>{ui.gradientStart}</span>
                          <input
                            type="color"
                            value={replaceOpts.gradientStart}
                            onChange={(e) =>
                              setReplaceOpts((prev) => ({ ...prev, gradientStart: e.target.value }))
                            }
                            className="h-6 w-9 cursor-pointer bg-transparent"
                          />
                        </label>
                        <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 font-semibold">
                          <span>{ui.gradientEnd}</span>
                          <input
                            type="color"
                            value={replaceOpts.gradientEnd}
                            onChange={(e) =>
                              setReplaceOpts((prev) => ({ ...prev, gradientEnd: e.target.value }))
                            }
                            className="h-6 w-9 cursor-pointer bg-transparent"
                          />
                        </label>
                      </div>
                      <div className="text-xs">
                        <div className="mb-1 flex justify-between font-semibold">
                          <span>{ui.gradientAngle}</span>
                          <span className="font-mono-tabular text-[var(--accent-text)]">
                            {replaceOpts.gradientAngle}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={360}
                          value={replaceOpts.gradientAngle}
                          onChange={(e) =>
                            setReplaceOpts((prev) => ({ ...prev, gradientAngle: Number(e.target.value) }))
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    </div>
                  )}

                  {!blurOriginalMode && replaceOpts.mode === 'image' && (
                    <div className="space-y-3">
                      <button
                        type="button"
                        onClick={() => bgImageInputRef.current?.click()}
                        className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                      >
                        <ImagePlus className="h-4 w-4 text-[var(--accent-text)]" />
                        <span>{ui.uploadBgImage}</span>
                      </button>
                      {bgCustomUrl && (
                        <img
                          src={bgCustomUrl}
                          alt="bg"
                          className="h-24 w-full rounded-xl border border-[var(--border-subtle)] object-cover"
                        />
                      )}
                      <div className="text-xs">
                        <div className="mb-1 flex justify-between font-semibold">
                          <span>{ui.bgBlur}</span>
                          <span className="font-mono-tabular text-[var(--accent-text)]">{replaceOpts.bgBlur} px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={20}
                          value={replaceOpts.bgBlur}
                          onChange={(e) =>
                            setReplaceOpts((prev) => ({ ...prev, bgBlur: Number(e.target.value) }))
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    </div>
                  )}

                  {/* Studio Contact Shadow, Drop Shadow & Light-Color Harmonization */}
                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={studioOpts.contactShadow}
                        onChange={(e) =>
                          setStudioOpts((prev) => ({ ...prev, contactShadow: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                      <span>{proUi.contactShadowToggle}</span>
                    </label>
                    {studioOpts.contactShadow && (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <div className="mb-1 flex justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                            <span>{proUi.contactShadowOpacity}</span>
                            <span className="font-mono-tabular">{studioOpts.contactShadowOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={10}
                            max={85}
                            value={studioOpts.contactShadowOpacity}
                            onChange={(e) =>
                              setStudioOpts((prev) => ({
                                ...prev,
                                contactShadowOpacity: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[var(--btn-primary)]"
                          />
                        </div>
                        <div>
                          <div className="mb-1 flex justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                            <span>{proUi.contactShadowBlur}</span>
                            <span className="font-mono-tabular">{studioOpts.contactShadowBlur} px</span>
                          </div>
                          <input
                            type="range"
                            min={6}
                            max={50}
                            value={studioOpts.contactShadowBlur}
                            onChange={(e) =>
                              setStudioOpts((prev) => ({
                                ...prev,
                                contactShadowBlur: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[var(--btn-primary)]"
                          />
                        </div>
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={studioOpts.harmonizeEnabled}
                        onChange={(e) =>
                          setStudioOpts((prev) => ({ ...prev, harmonizeEnabled: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                      <span>{proUi.harmonizeToggle}</span>
                    </label>
                    {studioOpts.harmonizeEnabled && (
                      <div>
                        <div className="mb-1 flex justify-between text-[11px] font-medium text-[var(--text-secondary)]">
                          <span>{proUi.harmonizeStrength}</span>
                          <span className="font-mono-tabular">{studioOpts.harmonizeStrength}%</span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={90}
                          value={studioOpts.harmonizeStrength}
                          onChange={(e) =>
                            setStudioOpts((prev) => ({
                              ...prev,
                              harmonizeStrength: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2.5 font-semibold text-[var(--text-primary)]">
                      <input
                        type="checkbox"
                        checked={replaceOpts.shadowEnabled}
                        onChange={(e) =>
                          setReplaceOpts((prev) => ({ ...prev, shadowEnabled: e.target.checked }))
                        }
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                      <span>{ui.shadowToggle}</span>
                    </label>
                    {replaceOpts.shadowEnabled && (
                      <div>
                        <div className="mb-1 flex justify-between font-medium text-[var(--text-secondary)]">
                          <span>{ui.shadowBlur}</span>
                          <span className="font-mono-tabular">{replaceOpts.shadowBlur} px</span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={48}
                          value={replaceOpts.shadowBlur}
                          onChange={(e) =>
                            setReplaceOpts((prev) => ({ ...prev, shadowBlur: Number(e.target.value) }))
                          }
                          className="w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {rightTab === 'brush' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCompareMode(false);
                        setBrushMode('keep');
                      }}
                      className={`inline-flex min-h-[40px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[11px] font-bold ${
                        brushMode === 'keep'
                          ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      <Paintbrush className="h-4 w-4" />
                      <span>{ui.brushKeep}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCompareMode(false);
                        setBrushMode('erase');
                      }}
                      className={`inline-flex min-h-[40px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[11px] font-bold ${
                        brushMode === 'erase'
                          ? 'border-rose-500 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      <Eraser className="h-4 w-4" />
                      <span>{ui.brushErase}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBrushMode('none')}
                      className={`inline-flex min-h-[40px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-[11px] font-bold ${
                        brushMode === 'none'
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      <Eye className="h-4 w-4" />
                      <span>{ui.brushNone}</span>
                    </button>
                  </div>

                  <div className="text-xs">
                    <div className="mb-1 flex justify-between font-semibold text-[var(--text-primary)]">
                      <span>{ui.brushSize}</span>
                      <span className="font-mono-tabular text-[var(--accent-text)]">{brushSize} px</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={96}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </div>

                  <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {ui.brushHint}
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={undoCount === 0}
                      onClick={handleUndoBrush}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>{ui.undoBrush}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearBrush}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{ui.clearBrush}</span>
                    </button>
                  </div>
                </div>
              )}

              {rightTab === 'batch' && (
                <BatchQueuePanel
                  ui={proUi}
                  items={batchItems}
                  isRunning={isBatchRunning}
                  isZipping={isZipping}
                  exportFormat={exportFormat}
                  exportScale={exportScale}
                  onAddFiles={handleAddBatchFiles}
                  onStart={() => void handleStartBatch()}
                  onCancel={() => batchAbortRef.current?.abort()}
                  onClear={handleClearBatch}
                  onRemoveItem={handleRemoveBatchItem}
                  onRetryItem={handleRetryBatchItem}
                  onDownloadZip={() => void handleDownloadBatchZip()}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ModelConsentModal
        open={consentOpen}
        isRtl={isRtl}
        ui={proUi}
        probe={modelProbe}
        phase={consentPhase}
        progress={downloadProgress}
        errorText={consentError}
        onConfirmDownload={() => void handleConfirmDownloadModel()}
        onCancel={handleCancelConsent}
        onUseFast={() => {
          setModelTier('fast');
          setConsentOpen(false);
        }}
        onClearCache={() => void handleClearModelCache()}
      />
    </div>
  );
}
