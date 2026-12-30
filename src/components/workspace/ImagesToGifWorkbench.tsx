import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  CopyPlus,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { useHistory } from '../../hooks/useHistory.ts';
import { formatBytes, loadImageFromFile, loadImageFromSrc } from '../../lib/imageEngine.ts';
import { getGifStudioStrings } from '../../i18n/gifStudioStrings.ts';
import {
  downsampleRgbaTo64,
  findBestSeamlessLoop,
  renderDitherComparisonRgba,
} from '../../lib/gifStudio/gifCodecCore.ts';
import {
  composeFrameToCanvas,
  extractVideoTimelineFrames,
  runGifStudioWorkerEncode,
  type EncodeJobResult,
  type TimelineFrame,
} from '../../lib/gifStudio/gifCaptionAndVideo.ts';
import {
  DEFAULT_GIF_STUDIO_SETTINGS,
  PLATFORM_PRESETS,
  type AnimatedOutputFormat,
  type CaptionLayer,
  type CaptionStyleKind,
  type GifFitMode,
  type GifStudioSettings,
  type LoopSuggestion,
  type PlatformPresetId,
  type SpeedRampMode,
} from '../../lib/gifStudio/gifStudioTypes.ts';
import { HistoryControls } from './HistoryControls.tsx';

type InputSourceTab = 'images' | 'video';
type StudioPanelTab = 'output' | 'motion' | 'captions' | 'palette';

function buildBuiltInSampleFrames(): Array<{ name: string; dataUrl: string }> {
  const frames: Array<{ name: string; dataUrl: string }> = [];
  const palette = ['#4C1D95', '#6D28D9', '#7C3AED', '#9333EA', '#C026D3', '#4F46E5'];
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 360;
    const ctx = c.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = palette[i];
    ctx.fillRect(0, 0, 480, 360);

    const t = (i / 6) * Math.PI * 2;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.arc(240 + Math.cos(t) * 110, 180 + Math.sin(t) * 55, 86, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 54px "Inter", "IBM Plex Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`0${i + 1}`, 240, 158);

    ctx.font = '700 22px "Inter", "IBM Plex Sans Arabic", sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('LOCAL GIF / WEBP / APNG', 240, 224);

    for (let d = 0; d < 6; d++) {
      ctx.fillStyle = d === i ? '#FFFFFF' : 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(170 + d * 28, 290, d === i ? 8 : 5, 0, Math.PI * 2);
      ctx.fill();
    }

    frames.push({ name: `sample-${i + 1}.png`, dataUrl: c.toDataURL('image/png') });
  }
  return frames;
}

function computeImageSig64(source: HTMLImageElement | HTMLCanvasElement): Uint8Array {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return new Uint8Array(64 * 64 * 3);
  ctx.drawImage(source, 0, 0, 64, 64);
  return downsampleRgbaTo64(ctx.getImageData(0, 0, 64, 64).data, 64, 64);
}

function makeThumbFromSource(source: HTMLImageElement | HTMLCanvasElement): string {
  const c = document.createElement('canvas');
  c.width = 120;
  c.height = 84;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, 120, 84);
  return c.toDataURL('image/jpeg', 0.72);
}

export function ImagesToGifWorkbench() {
  const { lang: language } = useApp();
  const isRtl = language === 'ar' || language === 'ur';
  const dir: 'rtl' | 'ltr' = isRtl ? 'rtl' : 'ltr';
  const ui = useMemo(() => getGifStudioStrings(language), [language]);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ditherCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElemRef = useRef<HTMLVideoElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const encodeAbortRef = useRef<AbortController | null>(null);
  const extractAbortRef = useRef<AbortController | null>(null);
  const videoUrlRef = useRef<string | null>(null);
  const outputUrlRef = useRef<string | null>(null);
  const imageObjUrlsRef = useRef<string[]>([]);

  const [sourceTab, setSourceTab] = useState<InputSourceTab>('images');
  const [panelTab, setPanelTab] = useState<StudioPanelTab>('output');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [frames, setFrames] = useState<TimelineFrame[]>([]);
  const [sourceTotalBytes, setSourceTotalBytes] = useState<number>(0);

  // Video trim state
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);
  const [videoStartSec, setVideoStartSec] = useState<number>(0);
  const [videoEndSec, setVideoEndSec] = useState<number>(6);
  const [videoFps, setVideoFps] = useState<number>(12);
  const [isExtractingVideo, setIsExtractingVideo] = useState(false);
  const [extractProgress, setExtractProgress] = useState<{ done: number; total: number } | null>(null);

  // Settings & Captions History
  const settingsHistory = useHistory<{
    settings: GifStudioSettings;
    captions: CaptionLayer[];
  }>(
    {
      settings: DEFAULT_GIF_STUDIO_SETTINGS,
      captions: [],
    },
    { maxSteps: 25, debounceMs: 200 }
  );
  const { settings, captions } = settingsHistory.state;

  const updateSettings = useCallback(
    (patch: Partial<GifStudioSettings>) => {
      settingsHistory.set((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [settingsHistory]
  );

  // Playback state
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [currentFrameIdx, setCurrentFrameIdx] = useState(0);
  const [dragFrameIdx, setDragFrameIdx] = useState<number | null>(null);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string | null>(null);
  const dragCaptionRef = useRef<{ id: string } | null>(null);

  // Loop finder
  const [loopSuggestion, setLoopSuggestion] = useState<LoopSuggestion | null>(null);

  // Dither split preview position 0..100
  const [ditherSplitPct, setDitherSplitPct] = useState(50);

  // Encode / Output state
  const [isEncoding, setIsEncoding] = useState(false);
  const [encodeProgress, setEncodeProgress] = useState(0);
  const [encodeEtaSec, setEncodeEtaSec] = useState<number | null>(null);
  const [encodePhase, setEncodePhase] = useState<'collecting' | 'palette' | 'encoding' | 'optimizing'>('encoding');
  const [outputResult, setOutputResult] = useState<{
    result: EncodeJobResult;
    url: string;
  } | null>(null);
  const [copiedOut, setCopiedOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Initialize Web Worker cleanly and terminate on unmount
  useEffect(() => {
    const worker = new Worker(
      new URL('../../lib/gifStudio/gifStudio.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;
    return () => {
      encodeAbortRef.current?.abort();
      extractAbortRef.current?.abort();
      worker.terminate();
      workerRef.current = null;
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
      imageObjUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  // Load built-in sample frames on mount
  const loadSampleFrames = useCallback(async () => {
    const samples = buildBuiltInSampleFrames();
    const loaded: TimelineFrame[] = [];
    for (let i = 0; i < samples.length; i++) {
      const img = await loadImageFromSrc(samples[i].dataUrl);
      loaded.push({
        id: `sample-${Date.now()}-${i}`,
        name: samples[i].name,
        delayMs: 280,
        width: img.naturalWidth,
        height: img.naturalHeight,
        thumbUrl: makeThumbFromSource(img),
        source: img,
        sig64: computeImageSig64(img),
      });
    }
    setFrames(loaded);
    setSourceTotalBytes(loaded.length * 42 * 1024);
    setCurrentFrameIdx(0);
    setLoopSuggestion(null);
  }, []);

  useEffect(() => {
    void loadSampleFrames();
  }, [loadSampleFrames]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const activeFrame = frames[currentFrameIdx % frames.length];
    const delay = Math.max(20, Math.round((activeFrame?.delayMs ?? 150) / playbackSpeed));
    const timer = window.setTimeout(() => {
      setCurrentFrameIdx((prev) => (prev + 1) % frames.length);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isPlaying, frames, currentFrameIdx, playbackSpeed]);

  // Live Preview Canvas render (including captions, progress bar, watermark)
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || frames.length === 0) return;
    const idx = Math.max(0, Math.min(frames.length - 1, currentFrameIdx));
    composeFrameToCanvas(
      canvas,
      frames[idx],
      idx,
      frames.length,
      settings,
      captions,
      ui.watermarkLabel,
      isRtl
    );
  }, [frames, currentFrameIdx, settings, captions, ui.watermarkLabel, isRtl]);

  // Smart Palette Dither Before/After Canvas render when Palette tab is open
  useEffect(() => {
    if (panelTab !== 'palette' || frames.length === 0) return;
    const canvas = ditherCanvasRef.current;
    if (!canvas) return;

    const sampleFrame = frames[Math.min(currentFrameIdx, frames.length - 1)];
    const w = 240;
    const h = Math.max(120, Math.round((settings.height / Math.max(1, settings.width)) * 240));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(sampleFrame.source, 0, 0, w, h);
    const srcRgba = ctx.getImageData(0, 0, w, h).data;
    const compared = renderDitherComparisonRgba(
      srcRgba,
      w,
      h,
      settings.maxColors,
      settings.dither ? settings.ditherStrength : 0.85
    );
    const splitX = Math.round((ditherSplitPct / 100) * w);
    // Recombine with draggable split line
    const leftData = renderDitherComparisonRgba(srcRgba, w, h, settings.maxColors, 0);
    const combined = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const srcBuf = x < splitX ? leftData : compared;
        combined[p] = srcBuf[p];
        combined[p + 1] = srcBuf[p + 1];
        combined[p + 2] = srcBuf[p + 2];
        combined[p + 3] = 255;
      }
    }
    ctx.putImageData(new ImageData(combined, w, h), 0, 0);

    // Split divider line
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(splitX - 1, 0, 2, h);
  }, [panelTab, frames, currentFrameIdx, settings.maxColors, settings.dither, settings.ditherStrength, settings.width, settings.height, ditherSplitPct]);

  // Extracted sample palette swatches for Palette tab
  const livePaletteSwatches = useMemo(() => {
    if (outputResult?.result.paletteColors && outputResult.result.paletteColors.length > 0) {
      return outputResult.result.paletteColors;
    }
    return ['#4F46E5', '#7C3AED', '#EC4899', '#0EA5E9', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'];
  }, [outputResult]);

  // Handle Images upload
  const handleAddImageFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    const newFrames: TimelineFrame[] = [];
    let addedBytes = 0;
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      if (!f.type.startsWith('image/')) continue;
      addedBytes += f.size;
      try {
        const { image, objectUrl } = await loadImageFromFile(f);
        imageObjUrlsRef.current.push(objectUrl);
        newFrames.push({
          id: `img-${Date.now()}-${i}-${Math.random().toString(16).slice(2, 6)}`,
          name: f.name,
          delayMs: 220,
          width: image.naturalWidth,
          height: image.naturalHeight,
          thumbUrl: makeThumbFromSource(image),
          source: image,
          sig64: computeImageSig64(image),
        });
      } catch {
        // skip corrupt image
      }
    }
    if (newFrames.length > 0) {
      setFrames((prev) => (prev.some((p) => p.id.startsWith('sample-')) ? newFrames : [...prev, ...newFrames]));
      setSourceTotalBytes((prev) => prev + addedBytes);
      setCurrentFrameIdx(0);
      setLoopSuggestion(null);
    }
  };

  // Handle Video upload
  const handleSelectVideoFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSourceTab('video');
    if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setSourceTotalBytes(file.size);
    e.target.value = '';
  };

  const handleExtractVideoFrames = async () => {
    const video = videoElemRef.current;
    if (!video || !videoUrlRef.current || isExtractingVideo) return;
    extractAbortRef.current?.abort();
    const ac = new AbortController();
    extractAbortRef.current = ac;

    setIsExtractingVideo(true);
    setExtractProgress({ done: 0, total: 1 });
    setErrorMsg(null);

    try {
      const extracted = await extractVideoTimelineFrames({
        video,
        startSec: videoStartSec,
        endSec: videoEndSec,
        fps: videoFps,
        targetWidth: settings.width,
        targetHeight: settings.height,
        signal: ac.signal,
        onProgress: (done, total) => setExtractProgress({ done, total }),
      });
      if (extracted.length > 0) {
        setFrames(extracted);
        setCurrentFrameIdx(0);
        setLoopSuggestion(null);
      }
    } catch (err) {
      if ((err as Error).message !== 'Aborted') {
        setErrorMsg(isRtl ? 'تعذّر استخراج إطارات الفيديو.' : 'Could not extract video frames.');
      }
    } finally {
      setIsExtractingVideo(false);
      setExtractProgress(null);
    }
  };

  // Platform preset selection
  const handleSelectPreset = (presetId: PlatformPresetId) => {
    const spec = PLATFORM_PRESETS.find((p) => p.id === presetId) ?? PLATFORM_PRESETS[0];
    updateSettings({
      presetId: spec.id,
      format: spec.format,
      width: spec.width,
      height: spec.height,
      maxColors: spec.maxColors,
      transparentBg: spec.transparentSquare || settings.transparentBg,
      transparentSquarePad: spec.transparentSquare,
      targetMaxBytes: spec.maxBytes,
    });
  };

  // Apply Seamless Loop Finder
  const handleRunLoopFinder = () => {
    if (frames.length < 4) return;
    const suggestion = findBestSeamlessLoop(frames.map((f) => f.sig64));
    setLoopSuggestion(suggestion);
  };

  // Encode in dedicated Web Worker
  const handleStartEncode = async () => {
    const worker = workerRef.current;
    if (!worker || frames.length === 0 || isEncoding) return;

    encodeAbortRef.current?.abort();
    const ac = new AbortController();
    encodeAbortRef.current = ac;

    setIsEncoding(true);
    setEncodeProgress(0);
    setEncodeEtaSec(null);
    setEncodePhase('collecting');
    setErrorMsg(null);

    const spec = PLATFORM_PRESETS.find((p) => p.id === settings.presetId);
    const minDelay = spec?.minFrameDelayMs ?? (settings.format === 'webp' ? 8 : 20);
    const jobFrames =
      settings.presetId === 'whatsapp-static' || settings.presetId === 'telegram-static'
        ? [frames[Math.min(currentFrameIdx, frames.length - 1)]]
        : frames;

    try {
      const result = await runGifStudioWorkerEncode({
        worker,
        jobId: Date.now(),
        frames: jobFrames,
        settings,
        captions,
        minFrameDelayMs: minDelay,
        watermarkLabel: ui.watermarkLabel,
        isRtlUi: isRtl,
        signal: ac.signal,
        onProgress: (p) => {
          setEncodePhase(p.phase);
          setEncodeProgress(p.progress);
          setEncodeEtaSec(p.etaSec);
        },
      });

      if (outputUrlRef.current) URL.revokeObjectURL(outputUrlRef.current);
      const safeBuf = new Uint8Array(result.bytes.byteLength);
      safeBuf.set(result.bytes);
      const blob = new Blob([safeBuf], { type: result.mime });
      const url = URL.createObjectURL(blob);
      outputUrlRef.current = url;
      setOutputResult({ result, url });
    } catch (err) {
      if ((err as Error).message !== 'Aborted') {
        setErrorMsg(
          err instanceof Error ? err.message : isRtl ? 'حدث خطأ أثناء الترميز.' : 'Encoding failed.'
        );
      }
    } finally {
      setIsEncoding(false);
    }
  };

  // Drag Caption Position directly on Live Preview Canvas
  const handlePreviewPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (captions.length === 0) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);

    // Find nearest visible caption
    let bestId: string | null = null;
    let bestDist = 0.16;
    for (const c of captions) {
      if (currentFrameIdx < c.startFrame || currentFrameIdx > c.endFrame) continue;
      const d = Math.hypot(nx - c.x, ny - c.y);
      if (d < bestDist) {
        bestDist = d;
        bestId = c.id;
      }
    }
    if (bestId) {
      setSelectedCaptionId(bestId);
      dragCaptionRef.current = { id: bestId };
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePreviewPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragCaptionRef.current;
    const canvas = previewCanvasRef.current;
    if (!drag || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / Math.max(1, rect.height)));
    settingsHistory.set((prev) => ({
      ...prev,
      captions: prev.captions.map((c) => (c.id === drag.id ? { ...c, x: nx, y: ny } : c)),
    }));
  };

  const handlePreviewPointerUp = () => {
    dragCaptionRef.current = null;
  };

  // Drag-to-reorder Frame Strip
  const handleDropReorderFrame = (targetIdx: number) => {
    if (dragFrameIdx === null || dragFrameIdx === targetIdx) {
      setDragFrameIdx(null);
      return;
    }
    setFrames((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragFrameIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setCurrentFrameIdx(targetIdx);
    setDragFrameIdx(null);
  };

  const handleDownloadOutput = () => {
    if (!outputResult) return;
    const ext =
      outputResult.result.format === 'webp'
        ? 'webp'
        : outputResult.result.format === 'apng'
          ? 'png'
          : 'gif';
    const a = document.createElement('a');
    a.href = outputResult.url;
    a.download = `animated-${settings.presetId}-${outputResult.result.width}x${outputResult.result.height}.${ext}`;
    a.click();
  };

  const handleCopyOutput = async () => {
    if (!outputResult) return;
    try {
      const copyBytes = new Uint8Array(outputResult.result.bytes.byteLength);
      copyBytes.set(outputResult.result.bytes);
      const blob = new Blob([copyBytes], { type: outputResult.result.mime });
      await navigator.clipboard.write([new ClipboardItem({ [outputResult.result.mime]: blob })]);
      setCopiedOut(true);
      window.setTimeout(() => setCopiedOut(false), 2000);
    } catch {
      setErrorMsg(
        isRtl
          ? 'نسخ الصور المتحركة غير مدعوم في هذا المتصفح، استخدم التنزيل أو المشاركة.'
          : 'Clipboard copy for this animated format is unsupported here — please Download or Share.'
      );
    }
  };

  const handleShareOutput = async () => {
    if (!outputResult) return;
    try {
      const ext =
        outputResult.result.format === 'webp'
          ? 'webp'
          : outputResult.result.format === 'apng'
            ? 'png'
            : 'gif';
      const copyBytes = new Uint8Array(outputResult.result.bytes.byteLength);
      copyBytes.set(outputResult.result.bytes);
      const file = new File([copyBytes], `animated.${ext}`, { type: outputResult.result.mime });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Animated Studio' });
      } else {
        handleDownloadOutput();
      }
    } catch {
      // user cancelled share
    }
  };

  const renderPanelContent = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
        {(
          [
            { id: 'output', label: ui.tabOutput, Icon: SlidersHorizontal },
            { id: 'motion', label: ui.tabMotion, Icon: Repeat },
            { id: 'captions', label: ui.tabCaptions, Icon: Type },
            { id: 'palette', label: ui.tabPalette, Icon: Palette },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setPanelTab(id)}
            className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[10px] font-semibold transition ${
              panelTab === id
                ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* OUTPUT & TARGET-SIZE TAB */}
      {panelTab === 'output' && (
        <div className="space-y-3.5">
          <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>{ui.platformPreset}</span>
            <select
              value={settings.presetId}
              onChange={(e) => handleSelectPreset(e.target.value as PlatformPresetId)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            >
              {PLATFORM_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {isRtl ? p.labelAr : p.labelEn}
                </option>
              ))}
            </select>
          </label>

          {/* Format selector */}
          <div className="space-y-1">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.formatLabel}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'gif', label: 'GIF89a' },
                  { id: 'webp', label: 'Animated WebP' },
                  { id: 'apng', label: 'APNG' },
                ] as Array<{ id: AnimatedOutputFormat; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateSettings({ format: f.id })}
                  className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                    settings.format === f.id
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Width / Height / Fit */}
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {ui.widthLabel}
              <input
                type="number"
                dir="ltr"
                min={64}
                max={1280}
                value={settings.width}
                onChange={(e) => updateSettings({ width: Math.max(64, Math.min(1280, Number(e.target.value) || 480)) })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {ui.heightLabel}
              <input
                type="number"
                dir="ltr"
                min={64}
                max={1280}
                value={settings.height}
                onChange={(e) => updateSettings({ height: Math.max(64, Math.min(1280, Number(e.target.value) || 360)) })}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(['cover', 'contain'] as GifFitMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => updateSettings({ fitMode: m })}
                className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                  settings.fitMode === m
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {m === 'cover' ? ui.fitCover : ui.fitContain}
              </button>
            ))}
          </div>

          {/* Transparent & Sticker Pad */}
          <div className="space-y-2 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.transparentBg}
                onChange={(e) => updateSettings({ transparentBg: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.transparentBg}
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.transparentSquarePad}
                onChange={(e) => updateSettings({ transparentSquarePad: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.transparentSquare}
            </label>
            {!settings.transparentBg && !settings.transparentSquarePad && (
              <label className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{ui.bgColor}</span>
                <input
                  type="color"
                  value={settings.bgColor}
                  onChange={(e) => updateSettings({ bgColor: e.target.value })}
                  className="h-7 w-10 cursor-pointer rounded border border-slate-300 bg-transparent"
                />
              </label>
            )}
          </div>

          {/* Target-Size Engine */}
          <div className="space-y-2 rounded-xl border border-violet-200/80 bg-violet-50/70 p-3 dark:border-violet-800/60 dark:bg-violet-950/30">
            <div className="text-xs font-bold text-violet-800 dark:text-violet-200">{ui.targetSizeEngine}</div>
            <label className="block space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
              <div className="flex justify-between">
                <span>{ui.targetLimitLabel}</span>
                <span dir="ltr" className="font-mono font-semibold">
                  {settings.targetMaxBytes > 0 ? formatBytes(settings.targetMaxBytes) : 'Off'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={20 * 1024 * 1024}
                step={50 * 1024}
                value={settings.targetMaxBytes}
                onChange={(e) => updateSettings({ targetMaxBytes: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </label>
            <label className="block space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
              <div className="flex justify-between">
                <span>{ui.qualityVsSize}</span>
                <span dir="ltr" className="font-mono">{settings.qualityVsSize}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.qualityVsSize}
                onChange={(e) => updateSettings({ qualityVsSize: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </label>
          </div>
        </div>
      )}

      {/* LOOP & SPEED TAB */}
      {panelTab === 'motion' && (
        <div className="space-y-3.5">
          {/* Seamless Loop Finder */}
          <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <button
              type="button"
              onClick={handleRunLoopFinder}
              disabled={frames.length < 4}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {ui.loopFinderBtn}
            </button>
            {loopSuggestion && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-900 dark:text-emerald-200">
                <span>
                  {ui.loopSuggestionText}:{' '}
                  <span dir="ltr" className="font-mono font-bold">
                    #{loopSuggestion.startIdx + 1}→#{loopSuggestion.endIdx + 1} ({loopSuggestion.similarityScore}%)
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setFrames((prev) => prev.slice(loopSuggestion.startIdx, loopSuggestion.endIdx + 1));
                    setCurrentFrameIdx(0);
                    setLoopSuggestion(null);
                  }}
                  className="rounded-md bg-emerald-700 px-2 py-1 text-[10px] font-bold text-white"
                >
                  {ui.applyLoopRange}
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.makeSeamless}
                onChange={(e) => updateSettings({ makeSeamless: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.makeSeamless}
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.boomerang}
                onChange={(e) => updateSettings({ boomerang: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.boomerangLabel}
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.reverse}
                onChange={(e) => updateSettings({ reverse: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.reverseLabel}
            </label>
          </div>

          <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>{ui.speedRampLabel}</span>
            <select
              value={settings.speedRamp}
              onChange={(e) => updateSettings({ speedRamp: e.target.value as SpeedRampMode })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="normal">{ui.rampNormal}</option>
              <option value="slow-middle">{ui.rampSlowMid}</option>
              <option value="fast-middle">{ui.rampFastMid}</option>
              <option value="ease-in-out">{ui.rampEase}</option>
            </select>
          </label>

          <label className="block space-y-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <div className="flex justify-between">
              <span>{ui.loopCountLabel}</span>
              <span dir="ltr" className="font-mono">
                {settings.loopCount === 0 ? ui.loopInfinite : settings.loopCount}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              value={settings.loopCount}
              onChange={(e) => updateSettings({ loopCount: Number(e.target.value) })}
              className="w-full accent-violet-600"
            />
          </label>
        </div>
      )}

      {/* CAPTIONS & MEMES TAB */}
      {panelTab === 'captions' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              const newCap: CaptionLayer = {
                id: `cap-${Date.now()}`,
                text: isRtl ? 'لقطة رهيبة!' : 'TOP MEME CAPTION',
                style: 'impact',
                x: 0.5,
                y: captions.length % 2 === 0 ? 0.16 : 0.84,
                widthRatio: 0.88,
                fontSize: 34,
                color: '#FFFFFF',
                strokeColor: '#000000',
                bgColor: 'rgba(15, 23, 42, 0.84)',
                startFrame: 0,
                endFrame: Math.max(0, frames.length - 1),
                direction: 'auto',
              };
              settingsHistory.set((prev) => ({
                ...prev,
                captions: [...prev.captions, newCap],
              }));
              setSelectedCaptionId(newCap.id);
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-bold text-white hover:bg-violet-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {ui.addCaptionBtn}
          </button>

          <p className="text-[10px] text-slate-500 dark:text-slate-400">{ui.dragCaptionHint}</p>

          <div className="max-h-64 space-y-2.5 overflow-y-auto pe-1">
            {captions.map((cap) => {
              const updateCap = (patch: Partial<CaptionLayer>) =>
                settingsHistory.set((prev) => ({
                  ...prev,
                  captions: prev.captions.map((item) => (item.id === cap.id ? { ...item, ...patch } : item)),
                }));

              return (
                <div
                  key={cap.id}
                  onClick={() => setSelectedCaptionId(cap.id)}
                  className={`space-y-2 rounded-xl border p-2.5 transition ${
                    selectedCaptionId === cap.id
                      ? 'border-violet-500 bg-violet-50/40 dark:bg-violet-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={cap.text}
                      onChange={(e) => updateCap({ text: e.target.value })}
                      placeholder={ui.captionTextPlaceholder}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        settingsHistory.set((prev) => ({
                          ...prev,
                          captions: prev.captions.filter((c) => c.id !== cap.id),
                        }))
                      }
                      className="rounded-lg p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'impact', label: ui.captionStyleImpact },
                        { id: 'modern-bar', label: ui.captionStyleModern },
                        { id: 'floating', label: ui.captionStyleFloat },
                      ] as Array<{ id: CaptionStyleKind; label: string }>
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => updateCap({ style: st.id })}
                        className={`rounded-md py-1 text-[10px] font-semibold ${
                          cap.style === st.id
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'auto', label: ui.captionDirAuto },
                        { id: 'rtl', label: ui.captionDirRtl },
                        { id: 'ltr', label: ui.captionDirLtr },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => updateCap({ direction: d.id })}
                        className={`rounded-md py-1 text-[10px] font-semibold ${
                          cap.direction === d.id
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[10px] text-slate-600 dark:text-slate-300">
                    <label>
                      {ui.captionFontSize}
                      <input
                        type="number"
                        dir="ltr"
                        min={14}
                        max={72}
                        value={cap.fontSize}
                        onChange={(e) => updateCap({ fontSize: Number(e.target.value) || 28 })}
                        className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                    <label>
                      {ui.captionStartFrame}
                      <input
                        type="number"
                        dir="ltr"
                        min={0}
                        max={Math.max(0, frames.length - 1)}
                        value={cap.startFrame}
                        onChange={(e) => updateCap({ startFrame: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                    <label>
                      {ui.captionEndFrame}
                      <input
                        type="number"
                        dir="ltr"
                        min={0}
                        max={Math.max(0, frames.length - 1)}
                        value={cap.endFrame}
                        onChange={(e) => updateCap({ endFrame: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
            <label className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={settings.showProgressBar}
                  onChange={(e) => updateSettings({ showProgressBar: e.target.checked })}
                  className="accent-violet-600"
                />
                {ui.progressBarOverlay}
              </span>
              {settings.showProgressBar && (
                <input
                  type="color"
                  value={settings.progressBarColor}
                  onChange={(e) => updateSettings({ progressBarColor: e.target.value })}
                  className="h-6 w-8 cursor-pointer rounded border border-slate-300 bg-transparent"
                />
              )}
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={settings.watermarkEnabled}
                onChange={(e) => updateSettings({ watermarkEnabled: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.watermarkToggle}
            </label>
          </div>
        </div>
      )}

      {/* SMART PALETTE & DITHER TAB */}
      {panelTab === 'palette' && (
        <div className="space-y-3">
          <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{ui.paletteTitle}</div>

          {settings.format === 'gif' && (
            <>
              <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <div className="flex justify-between">
                  <span>{ui.maxColorsLabel}</span>
                  <span dir="ltr" className="font-mono font-bold">{settings.maxColors}</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={256}
                  step={16}
                  value={settings.maxColors}
                  onChange={(e) => updateSettings({ maxColors: Number(e.target.value) })}
                  className="w-full accent-violet-600"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={settings.localPalettes}
                  onChange={(e) => updateSettings({ localPalettes: e.target.checked })}
                  className="accent-violet-600"
                />
                {ui.localPalettes}
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={settings.dither}
                  onChange={(e) => updateSettings({ dither: e.target.checked })}
                  className="accent-violet-600"
                />
                {ui.ditherToggle}
              </label>

              {settings.dither && (
                <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span>{ui.ditherStrength}</span>
                    <span dir="ltr" className="font-mono">{Math.round(settings.ditherStrength * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={settings.ditherStrength}
                    onChange={(e) => updateSettings({ ditherStrength: Number(e.target.value) })}
                    className="w-full accent-violet-600"
                  />
                </label>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={settings.frameDiffTransparency}
                  onChange={(e) => updateSettings({ frameDiffTransparency: e.target.checked })}
                  className="accent-violet-600"
                />
                {ui.frameDiffLabel}
              </label>
            </>
          )}

          {settings.format === 'webp' && (
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <span>{ui.webpQuality}</span>
                <span dir="ltr" className="font-mono">{Math.round(settings.webpQuality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.02}
                value={settings.webpQuality}
                onChange={(e) => updateSettings({ webpQuality: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </label>
          )}

          {(settings.maxColors <= 32 || outputResult?.result.bandingWarning) && settings.format === 'gif' && (
            <div className="flex items-start gap-1.5 rounded-lg bg-amber-100/90 p-2 text-[10px] text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{ui.bandingWarning}</span>
            </div>
          )}

          {/* Extracted Swatches */}
          <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 p-2 dark:border-slate-700">
            {livePaletteSwatches.slice(0, 24).map((hex, i) => (
              <span
                key={`${hex}-${i}`}
                title={hex}
                className="h-4 w-4 rounded border border-black/15"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>

          {/* Interactive Before/After Dithering Comparison */}
          {settings.format === 'gif' && frames.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-slate-200 p-2.5 dark:border-slate-700">
              <div className="flex justify-between text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                <span>{ui.ditherOff}</span>
                <span>{ui.ditherCompareTitle}</span>
                <span>{ui.ditherOn}</span>
              </div>
              <canvas
                ref={ditherCanvasRef}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700"
              />
              <input
                type="range"
                min={5}
                max={95}
                value={ditherSplitPct}
                onChange={(e) => setDitherSplitPct(Number(e.target.value))}
                className="w-full accent-violet-600"
              />
            </div>
          )}
        </div>
      )}

      {/* Primary Worker Encode / Cancel Action */}
      <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
        {!isEncoding ? (
          <button
            type="button"
            disabled={frames.length === 0}
            onClick={() => void handleStartEncode()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-bold text-white shadow-md hover:from-violet-700 hover:to-fuchsia-700 disabled:opacity-50"
          >
            <Layers className="h-4 w-4" />
            {ui.encodeBtn}
          </button>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span className="flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
                {ui.encodingPhase} ({encodePhase})
              </span>
              <span dir="ltr" className="font-mono">
                {Math.round(encodeProgress * 100)}%
                {encodeEtaSec !== null ? ` • ${ui.etaLabel} ${encodeEtaSec}s` : ''}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full bg-violet-600 transition-all"
                style={{ width: `${Math.max(4, Math.round(encodeProgress * 100))}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => encodeAbortRef.current?.abort()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-300 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
              {ui.cancelBtn}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div dir={dir} className="space-y-4">
      {/* Top Source & History Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/85 p-3 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSourceTab('images')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                sourceTab === 'images'
                  ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {ui.modeImages}
            </button>
            <button
              type="button"
              onClick={() => setSourceTab('video')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                sourceTab === 'video'
                  ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              {ui.modeVideo}
            </button>
          </div>

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
          >
            <Upload className="h-3.5 w-3.5" />
            {ui.addImagesBtn}
          </button>
          <input
            ref={imageInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => {
              void handleAddImageFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Film className="h-3.5 w-3.5 text-fuchsia-600" />
            {ui.uploadVideoBtn}
          </button>
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            onChange={handleSelectVideoFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => void loadSampleFrames()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-500" />
            {ui.sampleBtn}
          </button>
        </div>

        <HistoryControls
          canUndo={settingsHistory.canUndo}
          canRedo={settingsHistory.canRedo}
          onUndo={settingsHistory.undo}
          onRedo={settingsHistory.redo}
        />
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Video Trim & Extraction Bar (when Video selected) */}
      {sourceTab === 'video' && videoUrlRef.current && (
        <div className="space-y-3 rounded-2xl border border-fuchsia-200/80 bg-fuchsia-50/50 p-4 dark:border-fuchsia-900/50 dark:bg-fuchsia-950/20">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-[280px_1fr]">
            <video
              ref={videoElemRef}
              src={videoUrlRef.current}
              controls
              muted
              playsInline
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration || 6;
                setVideoDurationSec(dur);
                setVideoStartSec(0);
                setVideoEndSec(Math.min(6, Math.min(30, dur)));
              }}
              className="aspect-video w-full rounded-xl bg-black object-contain"
            />
            <div className="flex flex-col justify-between gap-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {ui.trimRange} (Start)
                  <input
                    type="number"
                    dir="ltr"
                    min={0}
                    max={Math.max(0, videoDurationSec - 0.5)}
                    step={0.2}
                    value={Number(videoStartSec.toFixed(1))}
                    onChange={(e) => {
                      const s = Math.max(0, Number(e.target.value) || 0);
                      setVideoStartSec(s);
                      if (videoEndSec - s > 30) setVideoEndSec(s + 30);
                      if (videoEndSec <= s) setVideoEndSec(Math.min(videoDurationSec || 6, s + 2));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  End (≤ +30s)
                  <input
                    type="number"
                    dir="ltr"
                    min={videoStartSec + 0.2}
                    max={Math.min(videoDurationSec || 30, videoStartSec + 30)}
                    step={0.2}
                    value={Number(videoEndSec.toFixed(1))}
                    onChange={(e) =>
                      setVideoEndSec(
                        Math.min(videoStartSec + 30, Math.max(videoStartSec + 0.2, Number(e.target.value) || 6))
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {ui.fpsLabel}: <span dir="ltr" className="font-mono">{videoFps}</span>
                  <input
                    type="range"
                    min={4}
                    max={24}
                    value={videoFps}
                    onChange={(e) => setVideoFps(Number(e.target.value))}
                    className="mt-2.5 w-full accent-fuchsia-600"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExtractingVideo}
                  onClick={() => void handleExtractVideoFrames()}
                  className="inline-flex items-center gap-2 rounded-xl bg-fuchsia-600 px-4 py-2 text-xs font-bold text-white hover:bg-fuchsia-700 disabled:opacity-60"
                >
                  {isExtractingVideo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Scissors className="h-3.5 w-3.5" />}
                  {isExtractingVideo && extractProgress
                    ? `${ui.extractingVideo} ${extractProgress.done}/${extractProgress.total}`
                    : ui.extractVideoBtn}
                </button>
                {isExtractingVideo && (
                  <button
                    type="button"
                    onClick={() => extractAbortRef.current?.abort()}
                    className="rounded-xl border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700"
                  >
                    {ui.cancelBtn}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          {/* Live Preview Player */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px] bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-[radial-gradient(#334155_1px,transparent_1px)] dark:bg-slate-950/70">
            {frames.length === 0 ? (
              <p className="py-20 text-xs text-slate-500">{ui.emptyPrompt}</p>
            ) : (
              <canvas
                ref={previewCanvasRef}
                onPointerDown={handlePreviewPointerDown}
                onPointerMove={handlePreviewPointerMove}
                onPointerUp={handlePreviewPointerUp}
                onPointerCancel={handlePreviewPointerUp}
                className="max-h-[54vh] w-auto max-w-full cursor-move rounded-xl shadow-lg"
              />
            )}

            {/* Playback & Speed Controls */}
            {frames.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-slate-900"
                >
                  {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isPlaying ? ui.pauseBtn : ui.playBtn}
                </button>
                <div className="flex items-center gap-1 rounded-xl bg-white/80 p-1 dark:bg-slate-900/80">
                  {[0.5, 1, 1.5, 2].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setPlaybackSpeed(sp)}
                      dir="ltr"
                      className={`rounded-lg px-2 py-1 font-mono text-[11px] font-bold ${
                        playbackSpeed === sp
                          ? 'bg-violet-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
                <span dir="ltr" className="font-mono text-xs text-slate-600 dark:text-slate-300">
                  {currentFrameIdx + 1} / {frames.length}
                </span>
              </div>
            )}
          </div>

          {/* Frame-by-Frame Timeline Strip (RTL mirrored automatically via dir={dir}) */}
          {frames.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>
                  {ui.timelineTitle} ({frames.length})
                </span>
                <span className="text-[11px] font-normal text-slate-500">{ui.dragReorderHint}</span>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-2">
                {frames.map((frame, idx) => (
                  <div
                    key={frame.id}
                    draggable
                    onDragStart={() => setDragFrameIdx(idx)}
                    onDragOver={(e: DragEvent<HTMLDivElement>) => e.preventDefault()}
                    onDrop={() => handleDropReorderFrame(idx)}
                    onClick={() => {
                      setIsPlaying(false);
                      setCurrentFrameIdx(idx);
                    }}
                    className={`w-28 shrink-0 cursor-pointer rounded-xl border p-1.5 transition ${
                      currentFrameIdx === idx
                        ? 'border-violet-600 bg-violet-50/70 ring-2 ring-violet-400/30 dark:bg-violet-950/40'
                        : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/70'
                    }`}
                  >
                    <img
                      src={frame.thumbUrl}
                      alt={frame.name}
                      className="h-16 w-full rounded-lg object-cover"
                    />
                    <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                      <span dir="ltr" className="font-mono font-bold text-slate-600 dark:text-slate-300">
                        #{idx + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          title={ui.duplicateFrame}
                          onClick={(e) => {
                            e.stopPropagation();
                            setFrames((prev) => {
                              const copy: TimelineFrame = {
                                ...frame,
                                id: `${frame.id}-dup-${Date.now()}`,
                              };
                              const next = [...prev];
                              next.splice(idx + 1, 0, copy);
                              return next;
                            });
                          }}
                          className="rounded p-0.5 text-slate-500 hover:text-violet-600"
                        >
                          <CopyPlus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={ui.deleteFrame}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (frames.length <= 1) return;
                            setFrames((prev) => prev.filter((_, i) => i !== idx));
                            setCurrentFrameIdx((c) => Math.max(0, Math.min(c, frames.length - 2)));
                          }}
                          className="rounded p-0.5 text-slate-500 hover:text-rose-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="number"
                      dir="ltr"
                      min={10}
                      max={5000}
                      step={10}
                      title={ui.frameDelayMs}
                      value={frame.delayMs}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const val = Math.max(10, Math.min(5000, Number(e.target.value) || 100));
                        setFrames((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, delayMs: val } : f))
                        );
                      }}
                      className="mt-1 w-full rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-center font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Encoded Output & Export Comparison Card */}
          {outputResult && (
            <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-white/95 p-4 shadow-md dark:border-emerald-900/60 dark:bg-slate-900/95">
              <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[200px_1fr]">
                <img
                  src={outputResult.url}
                  alt="Encoded animated output"
                  className="max-h-44 w-full rounded-xl border border-slate-200 bg-[repeating-conic-gradient(#cbd5e1_0%25%,#f8fafc_0%50%)] [background-size:12px_12px] object-contain dark:border-slate-700"
                />
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono font-bold uppercase dark:bg-slate-800">
                      {outputResult.result.format} • {outputResult.result.width}×{outputResult.result.height}
                    </span>
                    {settings.targetMaxBytes > 0 && (
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                          outputResult.result.fitsTarget
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                        }`}
                      >
                        {outputResult.result.fitsTarget ? ui.fitsTarget : ui.exceedsTarget}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                    <div>
                      {ui.sizeBefore}:{' '}
                      <span dir="ltr" className="font-mono font-semibold">
                        {formatBytes(sourceTotalBytes)}
                      </span>
                    </div>
                    <div>
                      {ui.sizeAfter}:{' '}
                      <span dir="ltr" className="font-mono font-bold text-violet-700 dark:text-violet-300">
                        {formatBytes(outputResult.result.bytes.byteLength)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadOutput}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-bold text-white hover:bg-violet-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {ui.downloadBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyOutput()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {copiedOut ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedOut ? ui.copiedBtn : ui.copyBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareOutput()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      {ui.shareBtn}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">{ui.privacyNote}</p>
        </div>

        {/* Desktop Glassmorphic Controls Sidebar */}
        <aside className="hidden rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md lg:block dark:border-slate-800 dark:bg-slate-900/90">
          <div className="max-h-[78vh] overflow-y-auto pe-1">{renderPanelContent()}</div>
        </aside>
      </div>

      {/* Mobile Floating Controls Trigger & Bottom Sheet */}
      <button
        type="button"
        onClick={() => setMobileSheetOpen(true)}
        className="fixed bottom-4 end-4 z-30 inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-3 text-sm font-bold text-white shadow-xl lg:hidden"
      >
        <SlidersHorizontal className="h-4 w-4" />
        {ui.controlsToggle}
      </button>

      {mobileSheetOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/45 backdrop-blur-xs lg:hidden">
          <div className="max-h-[82vh] overflow-y-auto rounded-t-3xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <SlidersHorizontal className="h-4 w-4 text-violet-600" />
                {ui.controlsToggle}
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {ui.closePanel}
              </button>
            </div>
            {renderPanelContent()}
          </div>
        </div>
      )}
    </div>
  );
}
