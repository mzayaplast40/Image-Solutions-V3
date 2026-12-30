import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Brush,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Eraser,
  Film,
  ImagePlus,
  Lasso,
  Layers,
  MessageSquare,
  PackagePlus,
  RotateCcw,
  Scissors,
  Share2,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Upload,
  Wand2,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { useHistory } from '../../hooks/useHistory.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { getWhatsappStickerStrings } from '../../i18n/whatsappStickerStrings.ts';
import { formatBytes } from '../../lib/imageEngine.ts';
import {
  applyLassoSelectionToMask,
  compositeCutoutWithUserMask,
  computeAiCutoutAlpha,
  fillMagicWandMask,
  paintBrushToMask,
  type Point2D,
} from '../../lib/stickerStudio/stickerMaskTools.ts';
import { buildStylizedStickerBuffers } from '../../lib/stickerStudio/stickerOutlineEngine.ts';
import {
  autoFitStaticStickerBlob,
  buildStickerPackZip,
  buildTrayIconBytes,
  evaluatePlatformCompliance,
  exportAnimatedStickerBlob,
  getPlatformSpec,
  STICKER_PACK_MAX_ITEMS,
} from '../../lib/stickerStudio/stickerPackExport.ts';
import type {
  OutlineWorkerRequest,
  OutlineWorkerResponse,
  StickerExportFormat,
  StickerMotionPreset,
  StickerPackEntry,
  StickerPlatformId,
  StickerPreviewBackdrop,
  StickerRefineTool,
  StickerShapeMask,
  StickerStudioSettings,
  StickerStylePreset,
} from '../../lib/stickerStudio/stickerTypes.ts';
import {
  computeStickerFitRect,
  drawStickerShapeClip,
  removeBorderBackgroundRgba,
  renderStickerToCanvas,
  STICKER_CANVAS_SIZE,
  type StickerOptions,
} from '../../lib/whatsappStickerEngine.ts';
import { HistoryControls } from './HistoryControls.tsx';

type WorkbenchTab = 'cutout' | 'style' | 'text' | 'export';

const DEFAULT_STUDIO_SETTINGS: StickerStudioSettings = {
  platformId: 'whatsapp-static',
  stylePreset: 'white-die-cut',
  shape: 'original',
  fitMode: 'contain',
  paddingPx: 14,
  cutoutMode: 'ai-auto',
  aiSensitivity: 46,
  aiSmoothness: 2,
  aiDehalo: 55,
  bgTolerance: 34,
  outlineEnabled: true,
  outlineColor: '#FFFFFF',
  outlineWidthPx: 14,
  shadowEnabled: true,
  captionText: '',
  captionPosition: 'bottom',
  captionDirection: 'auto',
  captionColor: '#FFFFFF',
  captionStrokeColor: '#0F172A',
  captionFontSize: 48,
  emojiOverlay: null,
  exportFormat: 'webp',
  autoFitBytes: true,
  webpQuality: 0.86,
  motionPreset: 'pulse',
};

const QUICK_EMOJIS = ['🔥', '😂', '❤️', '✨', '👍', '🥳', '💯', '😎', '🎉', '🫶', '⚡', '👑'];

function createSampleStickerDataUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
    <rect width="600" height="600" fill="#e2e8f0"/>
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#6366f1"/>
        <stop offset="100%" stop-color="#ec4899"/>
      </linearGradient>
    </defs>
    <circle cx="300" cy="300" r="205" fill="url(#g)"/>
    <circle cx="232" cy="256" r="26" fill="#0f172a"/>
    <circle cx="368" cy="256" r="26" fill="#0f172a"/>
    <circle cx="224" cy="246" r="8" fill="#ffffff"/>
    <circle cx="360" cy="246" r="8" fill="#ffffff"/>
    <path d="M 215 338 Q 300 422 385 338" fill="none" stroke="#0f172a" stroke-width="24" stroke-linecap="round"/>
    <ellipse cx="188" cy="312" rx="26" ry="15" fill="#fda4af" opacity="0.8"/>
    <ellipse cx="412" cy="312" rx="26" ry="15" fill="#fda4af" opacity="0.8"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function WhatsAppStickerWorkbench() {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const ui = useMemo(() => getWhatsappStickerStrings(lang), [lang]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const outputCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // Worker & cancellable tracking refs
  const workerRef = useRef<Worker | null>(null);
  const workerReqIdRef = useRef(0);
  const pendingImageUrlRef = useRef<string | null>(null);

  // Working 512x512 RGBA buffers for AI segmentation & manual refine masks
  const baseStageRgbaRef = useRef<Uint8ClampedArray | null>(null);
  const baseAiAlphaRef = useRef<Uint8ClampedArray | null>(null);
  const userMaskRef = useRef<Int8Array>(new Int8Array(STICKER_CANVAS_SIZE * STICKER_CANVAS_SIZE));
  const cutoutCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceDataUrl, setSourceDataUrl] = useState<string>('');
  const [fileName, setFileName] = useState('sticker');

  const {
    state: settings,
    set: setSettingsHistory,
    undo: undoSettings,
    redo: redoSettings,
    reset: resetSettingsHistory,
    canUndo,
    canRedo,
    historyCount,
    futureCount,
  } = useHistory<StickerStudioSettings>(DEFAULT_STUDIO_SETTINGS, { maxSteps: 25, debounceMs: 200 });

  const [activeTab, setActiveTab] = useState<WorkbenchTab>('cutout');
  const [backdrop, setBackdrop] = useState<StickerPreviewBackdrop>('checkerboard');
  const [compareRatio, setCompareRatio] = useState<number>(50);

  // Manual cutout refinement states
  const [refineTool, setRefineTool] = useState<StickerRefineTool>('view');
  const [wandAction, setWandAction] = useState<1 | -1>(-1);
  const [brushRadius, setBrushRadius] = useState<number>(18);
  const [isPainting, setIsPainting] = useState(false);
  const [lassoPoints, setLassoPoints] = useState<Point2D[]>([]);
  const [maskVersion, setMaskVersion] = useState(0);

  // Live size & worker state
  const [measuredBytes, setMeasuredBytes] = useState<number>(0);
  const [isWorkerBusy, setIsWorkerBusy] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [copiedFlag, setCopiedFlag] = useState(false);

  // Whole-Pack Builder state (up to 30 stickers)
  const [packName, setPackName] = useState('Custom Stickers');
  const [packPublisher, setPackPublisher] = useState('Image Solutions');
  const [packItems, setPackItems] = useState<StickerPackEntry[]>([]);
  const [isPackingZip, setIsPackingZip] = useState(false);

  // Initialize & terminate Web Worker cleanly
  useEffect(() => {
    try {
      const worker = new Worker(
        new URL('../../lib/stickerStudio/stickerOutline.worker.ts', import.meta.url),
        { type: 'module' }
      );
      workerRef.current = worker;
      return () => {
        worker.terminate();
        workerRef.current = null;
      };
    } catch {
      workerRef.current = null;
      return undefined;
    }
  }, []);

  // Revoke any object URLs cleanly on unmount
  useEffect(() => {
    return () => {
      if (pendingImageUrlRef.current && pendingImageUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(pendingImageUrlRef.current);
      }
    };
  }, []);

  const loadImageFromUrl = useCallback((url: string, label: string, isObjectUrl = false) => {
    if (pendingImageUrlRef.current && pendingImageUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(pendingImageUrlRef.current);
    }
    pendingImageUrlRef.current = isObjectUrl ? url : null;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      userMaskRef.current = new Int8Array(STICKER_CANVAS_SIZE * STICKER_CANVAS_SIZE);
      baseAiAlphaRef.current = null;
      baseStageRgbaRef.current = null;
      setLassoPoints([]);
      setMaskVersion((v) => v + 1);
      setSourceDataUrl(url);
      setSourceImg(img);
      setFileName(label.replace(/\.[^/.]+$/, '') || 'sticker');
    };
    img.src = url;
  }, []);

  const handleFile = useCallback(
    (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const objUrl = URL.createObjectURL(file);
      loadImageFromUrl(objUrl, file.name, true);
    },
    [loadImageFromUrl]
  );

  // Clipboard Ctrl+V image paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) handleFile(file);
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFile]);

  const updateSetting = useCallback(
    <K extends keyof StickerStudioSettings>(key: K, value: StickerStudioSettings[K], immediate = false) => {
      setSettingsHistory((prev) => ({ ...prev, [key]: value }), { immediate });
    },
    [setSettingsHistory]
  );

  const selectPlatformPreset = useCallback(
    (platformId: StickerPlatformId) => {
      const spec = getPlatformSpec(platformId);
      setSettingsHistory(
        (prev) => ({
          ...prev,
          platformId,
          exportFormat: spec.recommendedFormat,
        }),
        { immediate: true }
      );
    },
    [setSettingsHistory]
  );

  const applyStylePreset = useCallback(
    (preset: StickerStylePreset) => {
      setSettingsHistory(
        (prev) => ({
          ...prev,
          stylePreset: preset,
          outlineEnabled: true,
          outlineColor:
            preset === 'white-die-cut'
              ? '#FFFFFF'
              : preset === 'comic-halftone'
              ? '#FEF9C3'
              : preset === 'y2k-glossy'
              ? '#F472B6'
              : prev.outlineColor,
          outlineWidthPx: preset === 'comic-halftone' ? 16 : preset === 'y2k-glossy' ? 15 : 14,
          shadowEnabled: true,
        }),
        { immediate: true }
      );
    },
    [setSettingsHistory]
  );

  // Build base fitted stage RGBA whenever image, shape, fitMode, padding, or caption vertical shift changes
  useEffect(() => {
    if (!sourceImg) return;
    const size = STICKER_CANVAS_SIZE;
    const work = document.createElement('canvas');
    work.width = size;
    work.height = size;
    const wCtx = work.getContext('2d');
    if (!wCtx) return;

    const outlineReserve = settings.outlineEnabled ? settings.outlineWidthPx + 6 : 0;
    const shadowReserve = settings.shadowEnabled ? 8 : 0;
    const textReserve = settings.captionText.trim() ? Math.round(settings.captionFontSize * 0.55) : 0;
    const margin = Math.max(8, settings.paddingPx + outlineReserve + shadowReserve);

    const fitRect = computeStickerFitRect(
      sourceImg.naturalWidth || sourceImg.width,
      sourceImg.naturalHeight || sourceImg.height,
      size,
      margin,
      settings.fitMode
    );
    const yShift = textReserve
      ? settings.captionPosition === 'bottom'
        ? -Math.min(18, textReserve * 0.5)
        : settings.captionPosition === 'top'
        ? Math.min(18, textReserve * 0.5)
        : 0
      : 0;
    const shiftedRect = { ...fitRect, dy: fitRect.dy + yShift };

    wCtx.clearRect(0, 0, size, size);
    wCtx.save();
    if (settings.shape !== 'original') {
      drawStickerShapeClip(wCtx, settings.shape as StickerShapeMask, shiftedRect, size);
      wCtx.clip();
    }
    wCtx.drawImage(sourceImg, shiftedRect.dx, shiftedRect.dy, shiftedRect.dw, shiftedRect.dh);
    wCtx.restore();

    const rgba = wCtx.getImageData(0, 0, size, size).data;
    baseStageRgbaRef.current = rgba;

    // Recompute AI / edge base alpha matte
    if (settings.cutoutMode === 'ai-auto') {
      baseAiAlphaRef.current = computeAiCutoutAlpha(rgba, size, size, {
        sensitivity: settings.aiSensitivity,
        edgeSmoothness: settings.aiSmoothness,
        dehalo: settings.aiDehalo,
      });
    } else if (settings.cutoutMode === 'edge-flood') {
      const stripped = removeBorderBackgroundRgba(rgba, size, size, settings.bgTolerance);
      const alphaOnly = new Uint8ClampedArray(size * size);
      for (let i = 0; i < alphaOnly.length; i++) alphaOnly[i] = stripped[i * 4 + 3];
      baseAiAlphaRef.current = alphaOnly;
    } else {
      const fullAlpha = new Uint8ClampedArray(size * size);
      for (let i = 0; i < fullAlpha.length; i++) fullAlpha[i] = rgba[i * 4 + 3];
      baseAiAlphaRef.current = fullAlpha;
    }
    setMaskVersion((v) => v + 1);
  }, [
    sourceImg,
    settings.shape,
    settings.fitMode,
    settings.paddingPx,
    settings.outlineEnabled,
    settings.outlineWidthPx,
    settings.shadowEnabled,
    settings.captionText,
    settings.captionPosition,
    settings.captionFontSize,
    settings.cutoutMode,
    settings.aiSensitivity,
    settings.aiSmoothness,
    settings.aiDehalo,
    settings.bgTolerance,
  ]);

  // Composite final sticker preview using Worker outline + cutout canvas + auto-fit byte check
  useEffect(() => {
    const outCanvas = outputCanvasRef.current;
    const rawStageRgba = baseStageRgbaRef.current;
    const baseAlpha = baseAiAlphaRef.current;
    if (!outCanvas || !sourceImg || !rawStageRgba || !baseAlpha) return;

    const size = STICKER_CANVAS_SIZE;
    const cutoutRgba = compositeCutoutWithUserMask(
      rawStageRgba,
      baseAlpha,
      userMaskRef.current,
      size,
      size,
      settings.aiDehalo
    );

    if (!cutoutCanvasRef.current) {
      cutoutCanvasRef.current = document.createElement('canvas');
    }
    const cutCanvas = cutoutCanvasRef.current;
    cutCanvas.width = size;
    cutCanvas.height = size;
    const cutCtx = cutCanvas.getContext('2d');
    if (cutCtx) {
      cutCtx.putImageData(new ImageData(new Uint8ClampedArray(cutoutRgba), size, size), 0, 0);
    }

    const legacyOpts: StickerOptions = {
      shape: 'original', // shape clip already baked into stage canvas
      fitMode: settings.fitMode,
      outlineEnabled: settings.outlineEnabled,
      outlineColor: settings.outlineColor,
      outlineWidthPx: settings.outlineWidthPx,
      removeEdgeBg: false,
      bgTolerance: settings.bgTolerance,
      captionText: settings.captionText,
      captionPosition: settings.captionPosition,
      captionDirection: settings.captionDirection,
      captionColor: settings.captionColor,
      captionStrokeColor: settings.captionStrokeColor,
      captionFontSize: settings.captionFontSize,
      paddingPx: 0,
      format: settings.exportFormat === 'png' ? 'png' : 'webp',
      webpQuality: settings.webpQuality,
      shadowEnabled: settings.shadowEnabled,
      stylePreset: settings.stylePreset,
      emojiOverlay: settings.emojiOverlay,
    };

    let cancelled = false;

    const finishRender = (outlineRgba?: Uint8ClampedArray, glossRgba?: Uint8ClampedArray) => {
      if (cancelled) return;
      renderStickerToCanvas(outCanvas, cutCanvas, legacyOpts, {
        preCutoutSource: cutCanvas,
        precomputedOutlineRgba: outlineRgba,
        precomputedGlossRgba: glossRgba,
      });

      // Measure byte budget live (debounced)
      window.setTimeout(() => {
        if (cancelled) return;
        const formatToMeasure =
          settings.exportFormat === 'apng'
            ? null
            : autoFitStaticStickerBlob(
                outCanvas,
                settings.platformId,
                settings.exportFormat,
                settings.autoFitBytes,
                settings.webpQuality
              );

        if (formatToMeasure) {
          formatToMeasure
            .then((res) => {
              if (!cancelled) setMeasuredBytes(res.blob.size);
            })
            .catch(() => {});
        } else {
          exportAnimatedStickerBlob(
            outCanvas,
            settings.platformId,
            settings.motionPreset,
            'apng',
            settings.autoFitBytes
          )
            .then((res) => {
              if (!cancelled) setMeasuredBytes(res.blob.size);
            })
            .catch(() => {});
        }
      }, 90);
    };

    const worker = workerRef.current;
    if (worker) {
      const reqId = ++workerReqIdRef.current;
      setIsWorkerBusy(true);
      const bufferCopy = cutoutRgba.slice().buffer;
      const req: OutlineWorkerRequest = {
        id: reqId,
        type: 'COMPUTE_OUTLINE',
        payload: {
          width: size,
          height: size,
          rgbaBuffer: bufferCopy,
          outlineWidthPx: settings.outlineEnabled ? settings.outlineWidthPx : 0,
          outlineColor: settings.outlineColor,
          stylePreset: settings.stylePreset,
          shadowEnabled: settings.shadowEnabled,
        },
      };

      const onMsg = (ev: MessageEvent<OutlineWorkerResponse>) => {
        if (ev.data.id !== reqId) return;
        worker.removeEventListener('message', onMsg);
        setIsWorkerBusy(false);
        if (ev.data.type === 'OUTLINE_RESULT') {
          finishRender(
            new Uint8ClampedArray(ev.data.outlineBuffer),
            new Uint8ClampedArray(ev.data.glossBuffer)
          );
        } else {
          const fallback = buildStylizedStickerBuffers({
            width: size,
            height: size,
            rgba: cutoutRgba,
            outlineWidthPx: settings.outlineEnabled ? settings.outlineWidthPx : 0,
            outlineColor: settings.outlineColor,
            stylePreset: settings.stylePreset,
            shadowEnabled: settings.shadowEnabled,
          });
          finishRender(fallback.outlineRgba, fallback.glossRgba);
        }
      };

      worker.addEventListener('message', onMsg);
      worker.postMessage(req, [bufferCopy]);

      return () => {
        cancelled = true;
        worker.removeEventListener('message', onMsg);
      };
    }

    const syncBuf = buildStylizedStickerBuffers({
      width: size,
      height: size,
      rgba: cutoutRgba,
      outlineWidthPx: settings.outlineEnabled ? settings.outlineWidthPx : 0,
      outlineColor: settings.outlineColor,
      stylePreset: settings.stylePreset,
      shadowEnabled: settings.shadowEnabled,
    });
    finishRender(syncBuf.outlineRgba, syncBuf.glossRgba);
    return () => {
      cancelled = true;
    };
  }, [
    sourceImg,
    maskVersion,
    settings.stylePreset,
    settings.outlineEnabled,
    settings.outlineColor,
    settings.outlineWidthPx,
    settings.shadowEnabled,
    settings.captionText,
    settings.captionPosition,
    settings.captionDirection,
    settings.captionColor,
    settings.captionStrokeColor,
    settings.captionFontSize,
    settings.emojiOverlay,
    settings.exportFormat,
    settings.autoFitBytes,
    settings.webpQuality,
    settings.platformId,
    settings.motionPreset,
    settings.aiDehalo,
    settings.bgTolerance,
    settings.fitMode,
  ]);

  // Map pointer event into 512x512 stage coordinates
  const getCanvasPoint = useCallback((e: React.PointerEvent<HTMLDivElement>): Point2D | null => {
    const el = stageContainerRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(0, Math.min(STICKER_CANVAS_SIZE - 1, ((e.clientX - rect.left) / rect.width) * STICKER_CANVAS_SIZE));
    const y = Math.max(0, Math.min(STICKER_CANVAS_SIZE - 1, ((e.clientY - rect.top) / rect.height) * STICKER_CANVAS_SIZE));
    return { x, y };
  }, []);

  const handleStagePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (refineTool === 'view') return;
      const pt = getCanvasPoint(e);
      if (!pt) return;

      if (refineTool === 'magic-wand') {
        const rgba = baseStageRgbaRef.current;
        if (!rgba) return;
        fillMagicWandMask(
          rgba,
          STICKER_CANVAS_SIZE,
          STICKER_CANVAS_SIZE,
          pt.x,
          pt.y,
          settings.bgTolerance,
          userMaskRef.current,
          e.shiftKey ? 1 : wandAction
        );
        setMaskVersion((v) => v + 1);
      } else if (refineTool === 'brush-keep' || refineTool === 'brush-erase') {
        setIsPainting(true);
        paintBrushToMask(
          userMaskRef.current,
          STICKER_CANVAS_SIZE,
          STICKER_CANVAS_SIZE,
          pt.x,
          pt.y,
          brushRadius,
          refineTool === 'brush-keep' ? 1 : -1
        );
        setMaskVersion((v) => v + 1);
      } else if (refineTool === 'lasso') {
        setLassoPoints((prev) => [...prev, pt]);
      }
    },
    [brushRadius, getCanvasPoint, refineTool, settings.bgTolerance, wandAction]
  );

  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!isPainting) return;
      if (refineTool !== 'brush-keep' && refineTool !== 'brush-erase') return;
      const pt = getCanvasPoint(e);
      if (!pt) return;
      paintBrushToMask(
        userMaskRef.current,
        STICKER_CANVAS_SIZE,
        STICKER_CANVAS_SIZE,
        pt.x,
        pt.y,
        brushRadius,
        refineTool === 'brush-keep' ? 1 : -1
      );
      setMaskVersion((v) => v + 1);
    },
    [brushRadius, getCanvasPoint, isPainting, refineTool]
  );

  const handleStagePointerUp = useCallback(() => {
    setIsPainting(false);
  }, []);

  const applyLasso = useCallback(
    (action: 1 | -1) => {
      if (lassoPoints.length < 3) return;
      applyLassoSelectionToMask(
        userMaskRef.current,
        STICKER_CANVAS_SIZE,
        STICKER_CANVAS_SIZE,
        lassoPoints,
        action
      );
      setLassoPoints([]);
      setMaskVersion((v) => v + 1);
    },
    [lassoPoints]
  );

  const downloadBlob = useCallback((blob: Blob, downloadName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = downloadName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }, []);

  const handleSingleExport = useCallback(
    async (fmt: StickerExportFormat) => {
      const canvas = outputCanvasRef.current;
      if (!canvas || !sourceImg) return;
      setIsExporting(true);
      try {
        const spec = getPlatformSpec(settings.platformId);
        const res =
          fmt === 'apng'
            ? await exportAnimatedStickerBlob(
                canvas,
                settings.platformId,
                settings.motionPreset,
                'apng',
                settings.autoFitBytes
              )
            : await autoFitStaticStickerBlob(
                canvas,
                settings.platformId,
                fmt,
                settings.autoFitBytes,
                settings.webpQuality
              );
        setMeasuredBytes(res.blob.size);
        const ext = fmt === 'apng' ? 'apng.png' : fmt;
        downloadBlob(res.blob, `${fileName}-${spec.width}x${spec.height}.${ext}`);
      } finally {
        setIsExporting(false);
      }
    },
    [downloadBlob, fileName, settings.autoFitBytes, settings.motionPreset, settings.platformId, settings.webpQuality, sourceImg]
  );

  const handleCopyClipboard = useCallback(async () => {
    const canvas = outputCanvasRef.current;
    if (!canvas || !sourceImg) return;
    const res = await autoFitStaticStickerBlob(
      canvas,
      settings.platformId,
      'png',
      false,
      1
    );
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': res.blob })]);
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 1800);
    } catch {
      // Clipboard API fallback gracefully ignored if unsupported
    }
  }, [settings.platformId, sourceImg]);

  const handleShareSticker = useCallback(async () => {
    const canvas = outputCanvasRef.current;
    if (!canvas || !sourceImg || typeof navigator.share !== 'function') return;
    const fmt = settings.exportFormat === 'png' ? 'png' : 'webp';
    const res = await autoFitStaticStickerBlob(
      canvas,
      settings.platformId,
      fmt,
      settings.autoFitBytes,
      settings.webpQuality
    );
    const file = new File([res.blob], `${fileName}.${fmt}`, { type: res.blob.type });
    try {
      await navigator.share({ files: [file], title: fileName });
    } catch {
      // Ignore user cancel
    }
  }, [fileName, settings.autoFitBytes, settings.exportFormat, settings.platformId, settings.webpQuality, sourceImg]);

  const handleAddToPack = useCallback(async () => {
    const canvas = outputCanvasRef.current;
    if (!canvas || !sourceImg || packItems.length >= STICKER_PACK_MAX_ITEMS) return;
    setIsExporting(true);
    try {
      const fmt = settings.exportFormat;
      const res =
        fmt === 'apng'
          ? await exportAnimatedStickerBlob(
              canvas,
              settings.platformId,
              settings.motionPreset,
              'apng',
              settings.autoFitBytes
            )
          : await autoFitStaticStickerBlob(
              canvas,
              settings.platformId,
              fmt,
              settings.autoFitBytes,
              settings.webpQuality
            );
      const bytes = new Uint8Array(await res.blob.arrayBuffer());
      const previewDataUrl = canvas.toDataURL('image/png');
      const newEntry: StickerPackEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: `${fileName}-${packItems.length + 1}`,
        previewDataUrl,
        bytes,
        format: fmt,
        width: res.width,
        height: res.height,
        isTrayIcon: packItems.length === 0,
      };
      setPackItems((prev) => [...prev, newEntry]);
    } finally {
      setIsExporting(false);
    }
  }, [
    fileName,
    packItems.length,
    settings.autoFitBytes,
    settings.exportFormat,
    settings.motionPreset,
    settings.platformId,
    settings.webpQuality,
    sourceImg,
  ]);

  const handleExportPackZip = useCallback(async () => {
    if (packItems.length === 0) return;
    setIsPackingZip(true);
    try {
      const trayEntry = packItems.find((p) => p.isTrayIcon) ?? packItems[0];
      const img = new Image();
      await new Promise<void>((resolve) => {
        img.onload = () => resolve();
        img.src = trayEntry.previewDataUrl;
      });
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = 512;
      tempCanvas.height = 512;
      tempCanvas.getContext('2d')?.drawImage(img, 0, 0, 512, 512);
      const trayBytes = await buildTrayIconBytes(tempCanvas);

      const built = await buildStickerPackZip({
        packName,
        publisher: packPublisher,
        platformId: settings.platformId,
        items: packItems,
        trayIconPngBytes: trayBytes,
      });

      const safeFile = packName.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-') || 'sticker-pack';
      downloadBlob(built.zipBlob, `${safeFile}.zip`);
    } finally {
      setIsPackingZip(false);
    }
  }, [downloadBlob, packItems, packName, packPublisher, settings.platformId]);

  const spec = getPlatformSpec(settings.platformId);
  const compliance = evaluatePlatformCompliance(measuredBytes, settings.platformId);

  const stageBgClass =
    backdrop === 'chat-light'
      ? 'bg-[#efeae2]'
      : backdrop === 'chat-dark'
      ? 'bg-[#0b141a]'
      : 'bg-[var(--bg-page)]';

  const stageCheckerStyle =
    backdrop === 'checkerboard' || backdrop === 'before-after'
      ? {
          backgroundImage:
            'linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.22) 75%)',
          backgroundSize: '20px 20px',
          backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
        }
      : undefined;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-5">
      {/* Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)]">
        <div className="flex items-center gap-2.5">
          <Sticker className="h-4 w-4 shrink-0 text-[var(--accent-text)]" />
          <span className="leading-relaxed">{ui.toolbarSummary}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadImageFromUrl(createSampleStickerDataUrl(), 'sample-sticker')}
            className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{ui.loadSample}</span>
          </button>
          {sourceImg && (
            <button
              type="button"
              onClick={() => {
                setSourceImg(null);
                setSourceDataUrl('');
                resetSettingsHistory(DEFAULT_STUDIO_SETTINGS);
                setMeasuredBytes(0);
                setRefineTool('view');
                setLassoPoints([]);
              }}
              className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{ui.resetAll}</span>
            </button>
          )}
        </div>
      </div>

      {!sourceImg ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
          }}
          className="cursor-pointer rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-16 text-center transition-colors hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)]"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
            <Upload className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[var(--text-primary)]">{ui.dropTitle}</h2>
          <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-[var(--text-secondary)]">
            {ui.dropSubtitle}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* LEFT: Live Stage Preview + Interactive Cutout Mask Surface + Compliance Metrics */}
          <div className="space-y-4 lg:sticky lg:top-[72px] lg:col-span-6 lg:self-start">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
              {/* Top stage header & backdrop segmented tabs */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-[var(--text-primary)]">{ui.previewStageTitle}</span>
                  {isWorkerBusy && (
                    <span className="text-[11px] text-[var(--accent-text)]">{ui.workerProcessing}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] hover:underline"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>{ui.changeImage}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                  }}
                />
              </div>

              {/* Backdrop Switcher */}
              <div className="mb-3 grid grid-cols-4 gap-1 rounded-lg bg-[var(--bg-page)] p-1 text-[11px] font-semibold">
                {(
                  [
                    ['checkerboard', ui.backdropChecker],
                    ['before-after', ui.backdropBeforeAfter],
                    ['chat-light', ui.backdropChatLight],
                    ['chat-dark', ui.backdropChatDark],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setBackdrop(id)}
                    className={`truncate rounded-md px-2 py-1.5 transition-colors ${
                      backdrop === id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Interactive Canvas Stage */}
              <div
                className={`relative mx-auto flex aspect-square w-full max-w-[460px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] ${stageBgClass}`}
                style={stageCheckerStyle}
              >
                {/* Chat Bubble Light / Dark Context */}
                {(backdrop === 'chat-light' || backdrop === 'chat-dark') && (
                  <div className="flex h-full w-full flex-col justify-between p-4">
                    <div
                      className={`max-w-[78%] self-start rounded-xl px-3 py-2 text-xs shadow-sm ${
                        backdrop === 'chat-light'
                          ? 'bg-white text-slate-800'
                          : 'bg-[#202c33] text-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-medium">
                        <MessageSquare className="h-3.5 w-3.5 opacity-60" />
                        <span>{ui.chatSampleIncoming}</span>
                      </div>
                    </div>

                    <div
                      ref={stageContainerRef}
                      onPointerDown={handleStagePointerDown}
                      onPointerMove={handleStagePointerMove}
                      onPointerUp={handleStagePointerUp}
                      onPointerLeave={handleStagePointerUp}
                      className={`relative my-auto self-end rounded-2xl p-2 ${
                        backdrop === 'chat-light' ? 'bg-[#d9fdd3]/70' : 'bg-[#005c4b]/45'
                      } ${refineTool !== 'view' ? 'cursor-crosshair touch-none' : ''}`}
                      style={{ width: '74%', aspectRatio: '1 / 1' }}
                    >
                      <canvas
                        ref={outputCanvasRef}
                        width={STICKER_CANVAS_SIZE}
                        height={STICKER_CANVAS_SIZE}
                        className="h-full w-full object-contain"
                      />
                      <span
                        className={`mt-1 block text-end text-[10px] tabular-nums ${
                          backdrop === 'chat-light' ? 'text-slate-600' : 'text-slate-300'
                        }`}
                      >
                        {ui.chatSampleReplyTime} ✓✓
                      </span>
                    </div>
                  </div>
                )}

                {/* Checkerboard or Before/After Split */}
                {(backdrop === 'checkerboard' || backdrop === 'before-after') && (
                  <div
                    ref={stageContainerRef}
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerLeave={handleStagePointerUp}
                    className={`relative h-full w-full ${
                      refineTool !== 'view' ? 'cursor-crosshair touch-none' : ''
                    }`}
                  >
                    {backdrop === 'before-after' && sourceDataUrl && (
                      <div
                        className="pointer-events-none absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 ${100 - compareRatio}% 0 0)` }}
                      >
                        <img
                          src={sourceDataUrl}
                          alt={ui.compareBeforeLabel}
                          className="h-full w-full object-contain p-4"
                        />
                        <span className="absolute top-2 start-2 bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white rounded">
                          {ui.compareBeforeLabel}
                        </span>
                      </div>
                    )}

                    <div
                      className="h-full w-full p-2"
                      style={
                        backdrop === 'before-after'
                          ? { clipPath: `inset(0 0 0 ${compareRatio}%)` }
                          : undefined
                      }
                    >
                      <canvas
                        ref={outputCanvasRef}
                        width={STICKER_CANVAS_SIZE}
                        height={STICKER_CANVAS_SIZE}
                        className="h-full w-full object-contain"
                      />
                    </div>

                    {backdrop === 'before-after' && (
                      <>
                        <div
                          className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--btn-primary)]"
                          style={{ left: `${compareRatio}%` }}
                        />
                        <span className="pointer-events-none absolute top-2 end-2 bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white rounded">
                          {ui.compareAfterLabel}
                        </span>
                      </>
                    )}

                    {/* Lasso polygon live overlay */}
                    {refineTool === 'lasso' && lassoPoints.length > 0 && (
                      <svg
                        viewBox={`0 0 ${STICKER_CANVAS_SIZE} ${STICKER_CANVAS_SIZE}`}
                        className="pointer-events-none absolute inset-0 h-full w-full"
                      >
                        <polyline
                          fill="rgba(99, 102, 241, 0.18)"
                          stroke="#6366f1"
                          strokeWidth="3"
                          strokeDasharray="6 4"
                          points={lassoPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                        />
                        {lassoPoints.map((p, idx) => (
                          <circle key={idx} cx={p.x} cy={p.y} r="5" fill="#6366f1" stroke="#ffffff" strokeWidth="2" />
                        ))}
                      </svg>
                    )}
                  </div>
                )}
              </div>

              {/* Before/After slider control when in Before/After mode */}
              {backdrop === 'before-after' && (
                <div className="mt-2.5 flex items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                  <span>{ui.compareBeforeLabel}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={compareRatio}
                    onChange={(e) => setCompareRatio(Number(e.target.value))}
                    className="flex-1 accent-[var(--btn-primary)]"
                  />
                  <span>{ui.compareAfterLabel}</span>
                </div>
              )}

              {/* Platform Size Compliance Readout (unboxed clean metadata + pass/fail icon) */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
                <div className="flex items-center gap-2 font-mono-tabular text-[var(--text-primary)]">
                  <span className="font-bold">
                    {spec.width}×{spec.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="uppercase">{settings.exportFormat}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold">{formatBytes(measuredBytes)}</span>
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 font-mono-tabular font-bold ${
                    compliance.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {compliance.passed ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>
                    {compliance.passed ? ui.passBadge : ui.failBadge} · ≤ {formatBytes(spec.maxBytes)}
                  </span>
                </div>
              </div>

              {/* History Undo / Redo Row */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                <HistoryControls
                  canUndo={canUndo}
                  canRedo={canRedo}
                  onUndo={undoSettings}
                  onRedo={redoSettings}
                  historyCount={historyCount}
                  futureCount={futureCount}
                  onReset={() => setSettingsHistory(DEFAULT_STUDIO_SETTINGS, { immediate: true })}
                  resetLabelAr="إعادة الضبط"
                  resetLabelEn="Reset"
                />
                <button
                  type="button"
                  onClick={() => void handleAddToPack()}
                  disabled={packItems.length >= STICKER_PACK_MAX_ITEMS || isExporting}
                  className="inline-flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-3 py-1.5 text-xs font-bold text-[var(--accent-text)] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span>
                    {ui.addToPackBtn} ({packItems.length}/{STICKER_PACK_MAX_ITEMS})
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT: 4-Tab Sticker Studio Controls + Whole-Pack Builder */}
          <div className="space-y-4 lg:col-span-6">
            {/* Segmented Tab Navigation */}
            <div className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-xs font-bold">
              {(
                [
                  ['cutout', Scissors, ui.tabCutout],
                  ['style', Layers, ui.tabStyle],
                  ['text', Type, ui.tabTextEmoji],
                  ['export', Download, ui.tabExportPack],
                ] as const
              ).map(([tabId, Icon, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 transition-colors ${
                    activeTab === tabId
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-page)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
              {/* TAB 1: AI Cutout, Manual Refine Tools & Shape */}
              {activeTab === 'cutout' && (
                <>
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-[var(--text-primary)]">
                      {ui.cutoutModeLabel}
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['ai-auto', ui.cutoutAi],
                          ['edge-flood', ui.cutoutEdge],
                          ['none', ui.cutoutNone],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => updateSetting('cutoutMode', mode, true)}
                          className={`min-h-[40px] rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                            settings.cutoutMode === mode
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {settings.cutoutMode === 'ai-auto' && (
                      <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                            <span>{ui.aiSensitivity}</span>
                            <span className="font-mono-tabular">{settings.aiSensitivity}</span>
                          </div>
                          <input
                            type="range"
                            min={15}
                            max={90}
                            value={settings.aiSensitivity}
                            onChange={(e) => updateSetting('aiSensitivity', Number(e.target.value))}
                            className="mt-1 w-full accent-[var(--btn-primary)]"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                            <span>{ui.aiSmoothness}</span>
                            <span className="font-mono-tabular">{settings.aiSmoothness}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={8}
                            value={settings.aiSmoothness}
                            onChange={(e) => updateSetting('aiSmoothness', Number(e.target.value))}
                            className="mt-1 w-full accent-[var(--btn-primary)]"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                            <span>{ui.aiDehalo}</span>
                            <span className="font-mono-tabular">{settings.aiDehalo}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={settings.aiDehalo}
                            onChange={(e) => updateSetting('aiDehalo', Number(e.target.value))}
                            className="mt-1 w-full accent-[var(--btn-primary)]"
                          />
                        </div>
                      </div>
                    )}

                    {settings.cutoutMode === 'edge-flood' && (
                      <div className="pt-2">
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{ui.edgeTolerance}</span>
                          <span className="font-mono-tabular">{settings.bgTolerance}</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={90}
                          value={settings.bgTolerance}
                          onChange={(e) => updateSetting('bgTolerance', Number(e.target.value))}
                          className="mt-1 w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Manual Magic Wand, Keep/Erase Brushes, and Lasso */}
                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-primary)]">{ui.refineToolsLabel}</span>
                      <button
                        type="button"
                        onClick={() => {
                          userMaskRef.current.fill(0);
                          setLassoPoints([]);
                          setMaskVersion((v) => v + 1);
                        }}
                        className="text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
                      >
                        {ui.clearManualMask}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                      {(
                        [
                          ['view', Sticker, ui.toolView],
                          ['magic-wand', Wand2, ui.toolMagicWand],
                          ['brush-keep', Brush, ui.toolKeepBrush],
                          ['brush-erase', Eraser, ui.toolEraseBrush],
                          ['lasso', Lasso, ui.toolLasso],
                        ] as const
                      ).map(([toolId, Icon, label]) => (
                        <button
                          key={toolId}
                          type="button"
                          onClick={() => {
                            setRefineTool(toolId);
                            if (toolId !== 'view' && (backdrop === 'chat-light' || backdrop === 'chat-dark')) {
                              setBackdrop('checkerboard');
                            }
                          }}
                          className={`flex min-h-[38px] items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                            refineTool === toolId
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{label}</span>
                        </button>
                      ))}
                    </div>

                    {(refineTool === 'brush-keep' || refineTool === 'brush-erase') && (
                      <div>
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{ui.brushSizeLabel}</span>
                          <span className="font-mono-tabular">{brushRadius}px</span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={48}
                          value={brushRadius}
                          onChange={(e) => setBrushRadius(Number(e.target.value))}
                          className="mt-1 w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    )}

                    {refineTool === 'magic-wand' && (
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => setWandAction(-1)}
                          className={`flex-1 rounded-lg border py-1.5 font-bold ${
                            wandAction === -1
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                          }`}
                        >
                          {ui.toolEraseBrush}
                        </button>
                        <button
                          type="button"
                          onClick={() => setWandAction(1)}
                          className={`flex-1 rounded-lg border py-1.5 font-bold ${
                            wandAction === 1
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                          }`}
                        >
                          {ui.toolKeepBrush}
                        </button>
                      </div>
                    )}

                    {refineTool === 'lasso' && (
                      <div className="space-y-2 rounded-lg bg-[var(--bg-page)] p-3 text-xs">
                        <p className="text-[11px] text-[var(--text-secondary)]">{ui.lassoHint}</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={lassoPoints.length < 3}
                            onClick={() => applyLasso(1)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
                          >
                            {ui.lassoFinishKeep}
                          </button>
                          <button
                            type="button"
                            disabled={lassoPoints.length < 3}
                            onClick={() => applyLasso(-1)}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-bold text-white disabled:opacity-40"
                          >
                            {ui.lassoFinishErase}
                          </button>
                          <button
                            type="button"
                            onClick={() => setLassoPoints([])}
                            className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-semibold"
                          >
                            {ui.lassoClear}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Sticker Shape & Padding */}
                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                    <label className="block text-xs font-bold text-[var(--text-primary)]">{ui.shapeLabel}</label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {(
                        [
                          ['original', ui.shapeOriginal],
                          ['rounded', ui.shapeRounded],
                          ['circle', ui.shapeCircle],
                          ['heart', ui.shapeHeart],
                          ['star', ui.shapeStar],
                        ] as const
                      ).map(([shapeId, label]) => (
                        <button
                          key={shapeId}
                          type="button"
                          onClick={() => updateSetting('shape', shapeId, true)}
                          className={`min-h-[38px] rounded-lg border px-1.5 py-2 text-[11px] font-bold ${
                            settings.shape === shapeId
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ['contain', ui.fitContain],
                            ['cover', ui.fitCover],
                          ] as const
                        ).map(([fm, lbl]) => (
                          <button
                            key={fm}
                            type="button"
                            onClick={() => updateSetting('fitMode', fm, true)}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                              settings.fitMode === fm
                                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-page)]'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                      <div>
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{ui.paddingLabel}</span>
                          <span className="font-mono-tabular">{settings.paddingPx}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={48}
                          value={settings.paddingPx}
                          onChange={(e) => updateSetting('paddingPx', Number(e.target.value))}
                          className="mt-1 w-full accent-[var(--btn-primary)]"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: Style Presets & Die-Cut Outline */}
              {activeTab === 'style' && (
                <>
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-[var(--text-primary)]">
                      {ui.stylePresetLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {(
                        [
                          ['white-die-cut', ui.styleWhiteDieCut],
                          ['holo-gradient', ui.styleHolo],
                          ['comic-halftone', ui.styleComic],
                          ['y2k-glossy', ui.styleY2k],
                          ['custom', ui.styleCustom],
                        ] as const
                      ).map(([presetId, label]) => (
                        <button
                          key={presetId}
                          type="button"
                          onClick={() => applyStylePreset(presetId)}
                          className={`min-h-[42px] rounded-lg border px-3 py-2 text-xs font-bold transition-colors ${
                            settings.stylePreset === presetId
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                    <label className="flex cursor-pointer items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span>{ui.outlineToggle}</span>
                      <input
                        type="checkbox"
                        checked={settings.outlineEnabled}
                        onChange={(e) => updateSetting('outlineEnabled', e.target.checked, true)}
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                    </label>

                    {settings.outlineEnabled && (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                            <span>{ui.outlineWidth}</span>
                            <span className="font-mono-tabular">{settings.outlineWidthPx}px</span>
                          </div>
                          <input
                            type="range"
                            min={2}
                            max={28}
                            value={settings.outlineWidthPx}
                            onChange={(e) => updateSetting('outlineWidthPx', Number(e.target.value))}
                            className="mt-1 w-full accent-[var(--btn-primary)]"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[var(--text-secondary)]">{ui.outlineColor}</span>
                          <div className="flex items-center gap-1.5">
                            {['#FFFFFF', '#FDE047', '#0F172A', '#EC4899', '#38BDF8'].map((hex) => (
                              <button
                                key={hex}
                                type="button"
                                onClick={() => {
                                  updateSetting('stylePreset', 'custom', true);
                                  updateSetting('outlineColor', hex, true);
                                }}
                                aria-label={hex}
                                className={`h-6 w-6 rounded-full border-2 ${
                                  settings.outlineColor.toUpperCase() === hex
                                    ? 'border-[var(--btn-primary)]'
                                    : 'border-[var(--border-subtle)]'
                                }`}
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                            <input
                              type="color"
                              value={settings.outlineColor}
                              onChange={(e) => {
                                updateSetting('stylePreset', 'custom', true);
                                updateSetting('outlineColor', e.target.value);
                              }}
                              className="h-6 w-7 cursor-pointer rounded border-0 bg-transparent"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={settings.shadowEnabled}
                        onChange={(e) => updateSetting('shadowEnabled', e.target.checked, true)}
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                      <span>{ui.dropShadowToggle}</span>
                    </label>
                  </div>
                </>
              )}

              {/* TAB 3: RTL-Safe Caption Text & Emoji Layer */}
              {activeTab === 'text' && (
                <>
                  <div className="space-y-3">
                    <label className="block text-xs font-bold text-[var(--text-primary)]">
                      {ui.captionTitle}
                    </label>
                    <input
                      type="text"
                      value={settings.captionText}
                      onChange={(e) => updateSetting('captionText', e.target.value)}
                      placeholder={ui.captionPlaceholder}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-sm text-[var(--text-primary)]"
                    />

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <select
                        value={settings.captionPosition}
                        onChange={(e) =>
                          updateSetting(
                            'captionPosition',
                            e.target.value as 'bottom' | 'top' | 'center',
                            true
                          )
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="bottom">{ui.posBottom}</option>
                        <option value="top">{ui.posTop}</option>
                        <option value="center">{ui.posCenter}</option>
                      </select>

                      <select
                        value={settings.captionDirection}
                        onChange={(e) =>
                          updateSetting(
                            'captionDirection',
                            e.target.value as 'auto' | 'rtl' | 'ltr',
                            true
                          )
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                      >
                        <option value="auto">{ui.dirAuto}</option>
                        <option value="rtl">{ui.dirRtl}</option>
                        <option value="ltr">{ui.dirLtr}</option>
                      </select>

                      <input
                        type="number"
                        min={20}
                        max={84}
                        value={settings.captionFontSize}
                        onChange={(e) => updateSetting('captionFontSize', Number(e.target.value) || 48)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 font-mono-tabular text-xs text-[var(--text-primary)]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-[var(--text-secondary)]">
                      <label className="flex items-center gap-2">
                        <span>{ui.textColor}</span>
                        <input
                          type="color"
                          value={settings.captionColor}
                          onChange={(e) => updateSetting('captionColor', e.target.value)}
                          className="h-6 w-8 cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-2">
                        <span>{ui.strokeColor}</span>
                        <input
                          type="color"
                          value={settings.captionStrokeColor}
                          onChange={(e) => updateSetting('captionStrokeColor', e.target.value)}
                          className="h-6 w-8 cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Quick Emoji Layer Picker */}
                  <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--text-primary)]">{ui.emojiTitle}</span>
                      {settings.emojiOverlay && (
                        <button
                          type="button"
                          onClick={() => updateSetting('emojiOverlay', null, true)}
                          className="text-[11px] font-semibold text-rose-500 hover:underline"
                        >
                          {ui.emojiClear}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {QUICK_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() =>
                            updateSetting(
                              'emojiOverlay',
                              {
                                emoji: em,
                                xRatio: settings.emojiOverlay?.xRatio ?? 0.8,
                                yRatio: settings.emojiOverlay?.yRatio ?? 0.22,
                                sizePx: settings.emojiOverlay?.sizePx ?? 78,
                              },
                              true
                            )
                          }
                          className={`flex h-10 items-center justify-center rounded-lg border text-xl transition-colors ${
                            settings.emojiOverlay?.emoji === em
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          {em}
                        </button>
                      ))}
                    </div>

                    {settings.emojiOverlay && (
                      <div className="grid grid-cols-3 gap-2 pt-2">
                        <input
                          type="range"
                          min={0.12}
                          max={0.88}
                          step={0.02}
                          value={settings.emojiOverlay.xRatio}
                          onChange={(e) =>
                            updateSetting('emojiOverlay', {
                              ...settings.emojiOverlay!,
                              xRatio: Number(e.target.value),
                            })
                          }
                          className="accent-[var(--btn-primary)]"
                        />
                        <input
                          type="range"
                          min={0.12}
                          max={0.88}
                          step={0.02}
                          value={settings.emojiOverlay.yRatio}
                          onChange={(e) =>
                            updateSetting('emojiOverlay', {
                              ...settings.emojiOverlay!,
                              yRatio: Number(e.target.value),
                            })
                          }
                          className="accent-[var(--btn-primary)]"
                        />
                        <input
                          type="range"
                          min={36}
                          max={120}
                          value={settings.emojiOverlay.sizePx}
                          onChange={(e) =>
                            updateSetting('emojiOverlay', {
                              ...settings.emojiOverlay!,
                              sizePx: Number(e.target.value),
                            })
                          }
                          className="accent-[var(--btn-primary)]"
                        />
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* TAB 4: Platform Presets, Auto-Fit Compression, Exports & Whole-Pack ZIP */}
              {activeTab === 'export' && (
                <>
                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold text-[var(--text-primary)]">
                      {ui.platformPresetLabel}
                    </label>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {(
                        [
                          ['whatsapp-static', ui.platformWaStatic],
                          ['whatsapp-animated', ui.platformWaAnimated],
                          ['telegram-sticker', ui.platformTelegram],
                          ['discord-sticker', ui.platformDiscordSticker],
                          ['discord-emoji', ui.platformDiscordEmoji],
                        ] as const
                      ).map(([pid, label]) => (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => selectPlatformPreset(pid)}
                          className={`min-h-[40px] rounded-lg border px-3 py-2 text-start text-xs font-bold transition-colors ${
                            settings.platformId === pid
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Auto-Fit & Quality */}
                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <span>{ui.autoFitLabel}</span>
                      <input
                        type="checkbox"
                        checked={settings.autoFitBytes}
                        onChange={(e) => updateSetting('autoFitBytes', e.target.checked, true)}
                        className="h-4 w-4 accent-[var(--btn-primary)]"
                      />
                    </label>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{ui.webpQualityLabel}</span>
                          <span className="font-mono-tabular">{Math.round(settings.webpQuality * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={0.96}
                          step={0.02}
                          value={settings.webpQuality}
                          onChange={(e) => updateSetting('webpQuality', Number(e.target.value))}
                          className="mt-1 w-full accent-[var(--btn-primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-[var(--text-secondary)]">
                          {ui.motionPresetLabel}
                        </label>
                        <select
                          value={settings.motionPreset}
                          onChange={(e) =>
                            updateSetting('motionPreset', e.target.value as StickerMotionPreset, true)
                          }
                          className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                        >
                          <option value="pulse">{ui.motionPulse}</option>
                          <option value="wiggle">{ui.motionWiggle}</option>
                          <option value="bounce">{ui.motionBounce}</option>
                          <option value="float">{ui.motionFloat}</option>
                          <option value="none">{ui.motionNone}</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Single-Sticker Export Buttons */}
                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => void handleSingleExport('webp')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl brand-gradient px-3 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{ui.exportWebp}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => void handleSingleExport('png')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{ui.exportPng}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => void handleSingleExport('apng')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-3 py-2 text-xs font-bold text-[var(--accent-text)] hover:opacity-90 disabled:opacity-50"
                    >
                      <Film className="h-3.5 w-3.5" />
                      <span>{ui.exportApng}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyClipboard()}
                      className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                    >
                      {copiedFlag ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <ClipboardCopy className="h-3.5 w-3.5" />}
                      <span>{copiedFlag ? ui.copiedToast : ui.copyClipboard}</span>
                    </button>
                    {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                      <button
                        type="button"
                        onClick={() => void handleShareSticker()}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>{ui.shareSticker}</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Whole-Pack Builder Panel (always accessible below active tab) */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">{ui.packBuilderTitle}</span>
                <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                  {packItems.length} / {STICKER_PACK_MAX_ITEMS}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  placeholder={ui.packNameLabel}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
                <input
                  type="text"
                  value={packPublisher}
                  onChange={(e) => setPackPublisher(e.target.value)}
                  placeholder={ui.packPublisherLabel}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>

              {packItems.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-4 text-center text-xs text-[var(--text-secondary)]">
                  {ui.packEmptyHint}
                </p>
              ) : (
                <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                  {packItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.previewDataUrl}
                          alt={item.name}
                          className="h-10 w-10 shrink-0 rounded-lg border border-[var(--border-subtle)] object-contain"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[var(--text-primary)]">
                            {idx + 1}. {item.name}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                            {item.width}×{item.height} · {item.format.toUpperCase()} · {formatBytes(item.bytes.byteLength)}
                            {item.isTrayIcon ? ` · ${ui.trayBadge}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!item.isTrayIcon && (
                          <button
                            type="button"
                            onClick={() =>
                              setPackItems((prev) =>
                                prev.map((p) => ({ ...p, isTrayIcon: p.id === item.id }))
                              )
                            }
                            className="rounded border border-[var(--border-subtle)] px-2 py-1 text-[10px] font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-surface)]"
                          >
                            {ui.setAsTrayBtn}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setPackItems((prev) => {
                              const next = [...prev];
                              const [moved] = next.splice(idx, 1);
                              next.splice(idx - 1, 0, moved);
                              return next;
                            })
                          }
                          aria-label="Move Up"
                          className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === packItems.length - 1}
                          onClick={() =>
                            setPackItems((prev) => {
                              const next = [...prev];
                              const [moved] = next.splice(idx, 1);
                              next.splice(idx + 1, 0, moved);
                              return next;
                            })
                          }
                          aria-label="Move Down"
                          className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPackItems((prev) => {
                              const next = prev.filter((p) => p.id !== item.id);
                              if (next.length > 0 && !next.some((p) => p.isTrayIcon)) {
                                next[0] = { ...next[0], isTrayIcon: true };
                              }
                              return next;
                            })
                          }
                          aria-label="Delete"
                          className="rounded p-1 text-rose-500 hover:bg-[var(--bg-surface)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={packItems.length === 0 || isPackingZip}
                onClick={() => void handleExportPackZip()}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--btn-primary)] bg-[var(--bg-page)] px-4 py-2 text-xs font-bold text-[var(--accent-text)] transition-colors hover:bg-[var(--purple-panel)] disabled:opacity-45"
              >
                <Download className="h-4 w-4" />
                <span>
                  {ui.exportPackZipBtn} ({packItems.length})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
