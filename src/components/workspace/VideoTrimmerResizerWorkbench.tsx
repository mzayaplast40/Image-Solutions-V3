import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Crop,
  Download,
  Eye,
  EyeOff,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Gauge,
  Layers,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { VIDEO_TRIMMER_UI } from '../../i18n/videoTrimmerStrings.ts';
import { VIDEO_TRIMMER_PRO_UI } from '../../i18n/videoTrimmerProStrings.ts';
import { extractLangPrefix } from '../../i18n/languages.ts';
import { TOOLS } from '../../registry/tools.ts';
import { getToolSeoHref } from '../../config/seo-tools-config.ts';
import { consumeWorkflowHandoff, setWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import {
  AUDIO_FADE_OPTIONS,
  FPS_OPTIONS,
  GRADIENT_PRESETS,
  SPEED_OPTIONS,
  buildTrimmedFilename,
  clampPanOffset,
  clampTrimRange,
  clampZoom,
  computeTargetDimensions,
  computeVideoBitrateForExport,
  estimateExportBytesPro,
  extractVideoFilmstrip,
  formatFileSize,
  formatTimecode,
  generateSyntheticFilmstrip,
  getEffectiveSourceDims,
  getResolutionLongEdge,
  nextRotationCcw,
  nextRotationCw,
  paintStudioVideoFrame,
  pickVideoExportMime,
  type AspectPresetId,
  type ExportFps,
  type ExportResolution,
  type FitMode,
  type RotationDeg,
  type SpeedOption,
  type VideoOutputFormat,
} from '../../lib/videoTrimmerResizerEngine.ts';

const BG_COLOR_SWATCHES = ['#09090b', '#1e1b4b', '#0f172a', '#ffffff', '#7c3aed', '#e11d48'];

type SocialPresetKey = 'youtube' | 'tiktok' | 'ig-feed' | 'square' | 'x-linkedin' | 'original' | 'custom';

interface SocialPresetOption {
  key: SocialPresetKey;
  aspectId: AspectPresetId;
  ratioTag: string;
}

const SOCIAL_PRESETS: readonly SocialPresetOption[] = [
  { key: 'youtube', aspectId: '16:9', ratioTag: '16:9' },
  { key: 'tiktok', aspectId: '9:16', ratioTag: '9:16' },
  { key: 'ig-feed', aspectId: '4:5', ratioTag: '4:5' },
  { key: 'square', aspectId: '1:1', ratioTag: '1:1' },
  { key: 'x-linkedin', aspectId: '16:9', ratioTag: '16:9' },
  { key: 'original', aspectId: 'original', ratioTag: 'Source' },
  { key: 'custom', aspectId: 'custom', ratioTag: 'W×H' },
];

interface ExportedVideoInfo {
  blob: Blob;
  url: string;
  filename: string;
  extension: 'webm' | 'mp4';
  sizeBytes: number;
  width: number;
  height: number;
  durationSec: number;
}

export function VideoTrimmerResizerWorkbench() {
  const { lang } = useApp();
  const ui = VIDEO_TRIMMER_UI[lang] || VIDEO_TRIMMER_UI.en;
  const pro = VIDEO_TRIMMER_PRO_UI[lang] || VIDEO_TRIMMER_PRO_UI.en;
  const navigate = useNavigate();
  const location = useLocation();
  const langPrefix = extractLangPrefix(location.pathname);
  const toolById = useMemo(() => new Map(TOOLS.map((t) => [t.id, t])), []);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('demo-clip.webm');
  const [srcDims, setSrcDims] = useState<{ width: number; height: number }>({ width: 1280, height: 720 });
  const [durationSec, setDurationSec] = useState<number>(0);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [filmstrip, setFilmstrip] = useState<string[]>([]);
  const [isLoadingFilmstrip, setIsLoadingFilmstrip] = useState<boolean>(false);

  const [activePresetKey, setActivePresetKey] = useState<SocialPresetKey>('tiktok');
  const [preset, setPreset] = useState<AspectPresetId>('9:16');
  const [customW, setCustomW] = useState<number>(1080);
  const [customH, setCustomH] = useState<number>(1350);

  const [fitMode, setFitMode] = useState<FitMode>('blur');
  const [blurPx, setBlurPx] = useState<number>(22);
  const [bgColor, setBgColor] = useState<string>('#09090b');
  const [gradColor1, setGradColor1] = useState<string>(GRADIENT_PRESETS[0].color1);
  const [gradColor2, setGradColor2] = useState<string>(GRADIENT_PRESETS[0].color2);
  const [gradAngle, setGradAngle] = useState<number>(GRADIENT_PRESETS[0].angle);

  const [rotation, setRotation] = useState<RotationDeg>(0);
  const [flipX, setFlipX] = useState<boolean>(false);
  const [flipY, setFlipY] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [panX, setPanX] = useState<number>(0);
  const [panY, setPanY] = useState<number>(0);
  const [showSafeZone, setShowSafeZone] = useState<boolean>(true);
  const [isPanning, setIsPanning] = useState<boolean>(false);

  const [speed, setSpeed] = useState<SpeedOption>(1);
  const [keepAudio, setKeepAudio] = useState<boolean>(true);
  const [audioFadeSec, setAudioFadeSec] = useState<number>(0);

  const [resolution, setResolution] = useState<ExportResolution>('720p');
  const [fps, setFps] = useState<ExportFps>(30);
  const [outputFormat, setOutputFormat] = useState<VideoOutputFormat>('webm');

  const [isGeneratingDemo, setIsGeneratingDemo] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportPct, setExportPct] = useState<number>(0);
  const [exported, setExported] = useState<ExportedVideoInfo | null>(null);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn'; text: string } | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const exportCancelRef = useRef<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const sourceUrlRef = useRef<string | null>(null);
  const exportedUrlRef = useRef<string | null>(null);
  const fallbackDurationRef = useRef<number>(0);
  const syntheticDemoRef = useRef<boolean>(false);
  const syntheticTimeRef = useRef<number>(0);
  const syntheticPlayingRef = useRef<boolean>(false);
  const lastTickMsRef = useRef<number>(0);
  const demoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filmstripTokenRef = useRef<number>(0);
  const panDragRef = useRef<{ startX: number; startY: number; origPanX: number; origPanY: number } | null>(null);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const isExportingRef = useRef<boolean>(false);
  isExportingRef.current = isExporting;

  const paintSyntheticSourceFrame = useCallback((t: number) => {
    if (!demoCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 960;
      c.height = 540;
      demoCanvasRef.current = c;
    }
    const dc = demoCanvasRef.current;
    const ctx = dc.getContext('2d');
    if (!ctx) return dc;
    const grad = ctx.createLinearGradient(0, 0, dc.width, dc.height);
    grad.addColorStop(0, '#4c1d95');
    grad.addColorStop(0.5, '#0284c7');
    grad.addColorStop(1, '#be185d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dc.width, dc.height);
    for (let i = 0; i < 3; i++) {
      const cx = 480 + Math.cos(t * (1.2 + i * 0.4) + i * 2) * 260;
      const cy = 270 + Math.sin(t * (1.1 + i * 0.3) + i * 1.6) * 120;
      ctx.beginPath();
      ctx.arc(cx, cy, 70 + i * 16, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.16 + i * 0.06})`;
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Image Solutions Demo', 480, 240);
    ctx.font = '600 28px monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(`16:9 → 9:16 / 1:1 / 4:5  ·  ${t.toFixed(1)}s`, 480, 315);
    return dc;
  }, []);

  sourceUrlRef.current = sourceUrl;
  exportedUrlRef.current = exported?.url ?? null;

  const effectiveSrcDims = useMemo(
    () => getEffectiveSourceDims(srcDims.width, srcDims.height, rotation),
    [srcDims.width, srcDims.height, rotation]
  );

  const targetDims = useMemo(
    () =>
      computeTargetDimensions(
        effectiveSrcDims.width,
        effectiveSrcDims.height,
        preset,
        customW,
        customH,
        getResolutionLongEdge(resolution)
      ),
    [effectiveSrcDims.width, effectiveSrcDims.height, preset, customW, customH, resolution]
  );

  const trimDuration = Math.max(0, Number((trimEnd - trimStart).toFixed(2)));
  const outputDuration = speed > 0 ? trimDuration / speed : trimDuration;
  const estBytes = useMemo(
    () =>
      estimateExportBytesPro(
        trimDuration,
        speed,
        targetDims.width,
        targetDims.height,
        fps,
        keepAudio
      ),
    [trimDuration, speed, targetDims.width, targetDims.height, fps, keepAudio]
  );

  const drawOptsRef = useRef({
    targetDims,
    fitMode,
    blurPx,
    bgColor,
    gradColor1,
    gradColor2,
    gradAngle,
    rotation,
    flipX,
    flipY,
    zoom,
    panX,
    panY,
    trimStart,
    trimEnd,
    speed,
    isExporting,
  });
  drawOptsRef.current = {
    targetDims,
    fitMode,
    blurPx,
    bgColor,
    gradColor1,
    gradColor2,
    gradAngle,
    rotation,
    flipX,
    flipY,
    zoom,
    panX,
    panY,
    trimStart,
    trimEnd,
    speed,
    isExporting,
  };

  const renderCanvasFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const opts = drawOptsRef.current;
    const dims = opts.targetDims;

    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let sourceEl: HTMLVideoElement | HTMLCanvasElement | null = null;
    let sw = 0;
    let sh = 0;

    if (syntheticDemoRef.current) {
      const dc = paintSyntheticSourceFrame(syntheticTimeRef.current);
      sourceEl = dc;
      sw = dc.width;
      sh = dc.height;
    } else {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth <= 0) return;
      sourceEl = video;
      sw = video.videoWidth;
      sh = video.videoHeight;
    }

    paintStudioVideoFrame(ctx, sourceEl, sw, sh, dims.width, dims.height, {
      mode: opts.fitMode,
      blurPx: opts.blurPx,
      bgColor: opts.bgColor,
      gradColor1: opts.gradColor1,
      gradColor2: opts.gradColor2,
      gradAngle: opts.gradAngle,
      rotation: opts.rotation,
      flipX: opts.flipX,
      flipY: opts.flipY,
      zoom: opts.zoom,
      panX: opts.panX,
      panY: opts.panY,
    });
  }, [paintSyntheticSourceFrame]);

  // Sync live playback speed on the HTMLVideoElement
  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      try {
        v.playbackRate = speed;
      } catch {
        // Ignore unsupported playbackRate
      }
    }
  }, [speed, sourceUrl]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      filmstripTokenRef.current += 1;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore teardown
        }
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
      }
      if (sourceUrlRef.current && !sourceUrlRef.current.startsWith('synthetic:')) {
        URL.revokeObjectURL(sourceUrlRef.current);
      }
      if (exportedUrlRef.current) URL.revokeObjectURL(exportedUrlRef.current);
    };
  }, []);

  // Re-render preview frame whenever layout/transform settings change while paused
  useEffect(() => {
    if (!sourceUrl) return;
    renderCanvasFrame();
  }, [
    sourceUrl,
    targetDims,
    fitMode,
    blurPx,
    bgColor,
    gradColor1,
    gradColor2,
    gradAngle,
    rotation,
    flipX,
    flipY,
    zoom,
    panX,
    panY,
    currentTime,
    renderCanvasFrame,
  ]);

  // Smooth rAF preview draw loop
  useEffect(() => {
    if (!sourceUrl) return;
    lastTickMsRef.current = performance.now();
    const tick = (now: number) => {
      if (syntheticDemoRef.current && syntheticPlayingRef.current) {
        const dt = Math.min(0.1, Math.max(0, (now - lastTickMsRef.current) / 1000)) * drawOptsRef.current.speed;
        let nextT = syntheticTimeRef.current + dt;
        if (nextT >= drawOptsRef.current.trimEnd && !drawOptsRef.current.isExporting) {
          nextT = drawOptsRef.current.trimStart;
        }
        syntheticTimeRef.current = nextT;
        setCurrentTime(Math.min(drawOptsRef.current.trimEnd, nextT));
      } else {
        const v = videoRef.current;
        if (v && !v.paused) {
          setCurrentTime(v.currentTime);
          if (!drawOptsRef.current.isExporting && v.currentTime >= drawOptsRef.current.trimEnd) {
            v.currentTime = drawOptsRef.current.trimStart;
          }
        }
      }
      lastTickMsRef.current = now;
      renderCanvasFrame();
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [sourceUrl, renderCanvasFrame]);

  const buildRealFilmstrip = useCallback(async (dur: number) => {
    const v = videoRef.current;
    if (!v || dur <= 0 || syntheticDemoRef.current) return;
    const token = ++filmstripTokenRef.current;
    setIsLoadingFilmstrip(true);
    try {
      const thumbs = await extractVideoFilmstrip(v, dur, 10);
      if (filmstripTokenRef.current === token) {
        setFilmstrip(thumbs);
      }
    } finally {
      if (filmstripTokenRef.current === token) {
        setIsLoadingFilmstrip(false);
      }
    }
  }, []);

  const loadVideoBlob = useCallback((blob: Blob, name: string, knownDurationSec = 0) => {
    setNotice(null);
    filmstripTokenRef.current += 1;
    syntheticDemoRef.current = false;
    syntheticPlayingRef.current = false;
    fallbackDurationRef.current = knownDurationSec;
    setFilmstrip([]);
    setIsLoadingFilmstrip(false);
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setExported((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setSourceUrl((prev) => {
      if (prev && !prev.startsWith('synthetic:')) URL.revokeObjectURL(prev);
      return URL.createObjectURL(blob);
    });
    setSourceName(name);
    setIsPlaying(false);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(knownDurationSec > 0 ? Number(knownDurationSec.toFixed(2)) : 0);
    setDurationSec(knownDurationSec);
  }, []);

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('video', 'video-trimmer-aspect-resizer');
    const incoming = handoff?.files?.[0];
    if (incoming) {
      loadVideoBlob(incoming, incoming.name);
    }
  }, [loadVideoBlob]);

  const loadSyntheticDemo = useCallback(() => {
    setNotice(null);
    filmstripTokenRef.current += 1;
    syntheticDemoRef.current = true;
    syntheticTimeRef.current = 0.8;
    syntheticPlayingRef.current = false;
    fallbackDurationRef.current = 4.0;
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setExported((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
    setSourceUrl((prev) => {
      if (prev && !prev.startsWith('synthetic:')) URL.revokeObjectURL(prev);
      return 'synthetic://demo-clip';
    });
    setSourceName('image-solutions-demo.webm');
    setSrcDims({ width: 960, height: 540 });
    setDurationSec(4.0);
    setTrimStart(0);
    setTrimEnd(4.0);
    setCurrentTime(0.8);
    setIsPlaying(false);
    setFilmstrip(generateSyntheticFilmstrip(paintSyntheticSourceFrame, 4.0, 10));
    setTimeout(renderCanvasFrame, 20);
  }, [paintSyntheticSourceFrame, renderCanvasFrame]);

  const handleFileSelected = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|ogg|m4v)$/i.test(file.name)) {
      setNotice({ tone: 'warn', text: ui.invalidFileNotice });
      return;
    }
    loadVideoBlob(file, file.name);
  };

  const handleGenerateDemoClip = useCallback(async () => {
    if (typeof MediaRecorder === 'undefined') {
      loadSyntheticDemo();
      return;
    }
    setNotice(null);
    setIsGeneratingDemo(true);
    try {
      const demoCanvas = document.createElement('canvas');
      demoCanvas.width = 960;
      demoCanvas.height = 540;
      const ctx = demoCanvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const stream = demoCanvas.captureStream(30);
      const mimeInfo = pickVideoExportMime('webm', undefined, false);
      const recorder = mimeInfo.mimeType
        ? new MediaRecorder(stream, { mimeType: mimeInfo.mimeType, videoBitsPerSecond: 2_200_000 })
        : new MediaRecorder(stream);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: chunks[0]?.type || 'video/webm' }));
      });

      const drawFrame = (t: number) => {
        const grad = ctx.createLinearGradient(0, 0, demoCanvas.width, demoCanvas.height);
        grad.addColorStop(0, '#4c1d95');
        grad.addColorStop(0.5, '#0284c7');
        grad.addColorStop(1, '#be185d');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, demoCanvas.width, demoCanvas.height);

        for (let i = 0; i < 3; i++) {
          const cx = 480 + Math.cos(t * (1.2 + i * 0.4) + i * 2) * 260;
          const cy = 270 + Math.sin(t * (1.1 + i * 0.3) + i * 1.6) * 120;
          ctx.beginPath();
          ctx.arc(cx, cy, 70 + i * 16, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,255,255,${0.14 + i * 0.05})`;
          ctx.fill();
        }

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 54px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Image Solutions Demo', 480, 240);
        ctx.font = '600 28px monospace';
        ctx.fillStyle = 'rgba(255,255,255,0.88)';
        ctx.fillText(`16:9 → 9:16 / 1:1 / 4:5  ·  ${t.toFixed(1)}s`, 480, 315);
      };

      drawFrame(0);
      recorder.start(100);
      const totalMs = 3000;
      const startAt = performance.now();

      await new Promise<void>((resolve) => {
        const timer = window.setInterval(() => {
          const elapsed = performance.now() - startAt;
          drawFrame(elapsed / 1000);
          if (elapsed >= totalMs) {
            window.clearInterval(timer);
            resolve();
          }
        }, 33);
      });

      const recordedSec = Math.max(1, (performance.now() - startAt) / 1000);
      if (recorder.state === 'recording') {
        try {
          recorder.requestData();
        } catch {
          // Ignore requestData errors
        }
        recorder.stop();
      }
      const blob = await donePromise;
      stream.getTracks().forEach((t) => t.stop());
      if (blob.size < 2048) {
        loadSyntheticDemo();
        return;
      }
      loadVideoBlob(blob, 'image-solutions-demo.webm', recordedSec);
    } catch {
      loadSyntheticDemo();
    } finally {
      setIsGeneratingDemo(false);
    }
  }, [loadVideoBlob, loadSyntheticDemo]);

  const applyDetectedDuration = useCallback(
    (rawDur: number) => {
      const valid = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : fallbackDurationRef.current;
      if (valid > 0) {
        setDurationSec(valid);
        setTrimEnd((prev) => (prev <= 0 || prev > valid ? Number(valid.toFixed(2)) : prev));
      }
    },
    []
  );

  const handleLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    const vw = v.videoWidth || 1280;
    const vh = v.videoHeight || 720;
    setSrcDims({ width: vw, height: vh });
    setCurrentTime(0);
    try {
      v.playbackRate = speed;
    } catch {
      // Ignore
    }

    if (Number.isFinite(v.duration) && v.duration > 0) {
      const dur = v.duration;
      setDurationSec(dur);
      setTrimStart(0);
      setTrimEnd(Number(dur.toFixed(2)));
      try {
        v.currentTime = Math.min(0.05, dur / 2);
      } catch {
        // Ignore initial seek error
      }
      setTimeout(() => {
        renderCanvasFrame();
        buildRealFilmstrip(dur).catch(() => undefined);
      }, 60);
    } else if (fallbackDurationRef.current > 0) {
      const dur = fallbackDurationRef.current;
      setDurationSec(dur);
      setTrimStart(0);
      setTrimEnd(Number(dur.toFixed(2)));
      try {
        v.currentTime = 0.05;
      } catch {
        // Ignore initial seek error
      }
      setTimeout(() => {
        renderCanvasFrame();
        buildRealFilmstrip(dur).catch(() => undefined);
      }, 60);
    } else {
      // Chromium workaround for uploaded WebM blobs lacking duration metadata
      const onProbeUpdate = () => {
        v.removeEventListener('timeupdate', onProbeUpdate);
        if (Number.isFinite(v.duration) && v.duration > 0) {
          const dur = v.duration;
          applyDetectedDuration(dur);
          buildRealFilmstrip(dur).catch(() => undefined);
        }
        try {
          v.currentTime = 0.01;
        } catch {
          // Ignore reset seek error
        }
        setTimeout(renderCanvasFrame, 60);
      };
      v.addEventListener('timeupdate', onProbeUpdate);
      try {
        v.currentTime = 1e101;
      } catch {
        v.removeEventListener('timeupdate', onProbeUpdate);
      }
    }
  };

  const togglePlay = () => {
    if (isExporting) return;
    if (syntheticDemoRef.current) {
      const next = !syntheticPlayingRef.current;
      syntheticPlayingRef.current = next;
      if (next && (syntheticTimeRef.current < trimStart || syntheticTimeRef.current >= trimEnd - 0.05)) {
        syntheticTimeRef.current = trimStart;
        setCurrentTime(trimStart);
      }
      lastTickMsRef.current = performance.now();
      setIsPlaying(next);
      return;
    }
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime < trimStart || v.currentTime >= trimEnd - 0.05) {
        v.currentTime = trimStart;
      }
      v.muted = !keepAudio;
      v.playbackRate = speed;
      v.play().then(() => setIsPlaying(true)).catch(() => undefined);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleStepFrame = (direction: -1 | 1) => {
    if (isExporting || durationSec <= 0) return;
    const step = 1 / Math.max(24, fps);
    const next = Math.max(0, Math.min(durationSec, currentTime + direction * step));
    if (syntheticDemoRef.current) {
      syntheticPlayingRef.current = false;
      setIsPlaying(false);
      syntheticTimeRef.current = next;
      setCurrentTime(next);
      renderCanvasFrame();
      return;
    }
    const v = videoRef.current;
    if (!v) return;
    if (!v.paused) {
      v.pause();
      setIsPlaying(false);
    }
    v.currentTime = next;
    setCurrentTime(next);
  };

  const updateStart = (next: number) => {
    const clamped = clampTrimRange(next, trimEnd, durationSec);
    setTrimStart(clamped.start);
    setTrimEnd(clamped.end);
    setCurrentTime(clamped.start);
    if (syntheticDemoRef.current) {
      syntheticTimeRef.current = clamped.start;
      renderCanvasFrame();
    } else if (videoRef.current) {
      videoRef.current.currentTime = clamped.start;
    }
  };

  const updateEnd = (next: number) => {
    const clamped = clampTrimRange(trimStart, next, durationSec);
    setTrimStart(clamped.start);
    setTrimEnd(clamped.end);
    setCurrentTime(clamped.end);
    if (syntheticDemoRef.current) {
      syntheticTimeRef.current = clamped.end;
      renderCanvasFrame();
    } else if (videoRef.current) {
      videoRef.current.currentTime = clamped.end;
    }
  };

  const handleSeek = (next: number) => {
    const clamped = Math.max(0, Math.min(durationSec, next));
    setCurrentTime(clamped);
    if (syntheticDemoRef.current) {
      syntheticTimeRef.current = clamped;
      renderCanvasFrame();
    } else if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const handleSelectSocialPreset = (opt: SocialPresetOption) => {
    setActivePresetKey(opt.key);
    setPreset(opt.aspectId);
    setPanX(0);
    setPanY(0);
  };

  const handleResetTransform = () => {
    setRotation(0);
    setFlipX(false);
    setFlipY(false);
  };

  const handleResetPanZoom = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
  };

  // Pointer drag to pan video frame directly inside preview
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isExporting || !sourceUrl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origPanX: panX,
      origPanY: panY,
    };
    setIsPanning(true);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    if (!drag) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dxNorm = (e.clientX - drag.startX) / Math.max(80, rect.width * 0.45);
    const dyNorm = (e.clientY - drag.startY) / Math.max(80, rect.height * 0.45);
    setPanX(clampPanOffset(drag.origPanX + dxNorm));
    setPanY(clampPanOffset(drag.origPanY + dyNorm));
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panDragRef.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
    panDragRef.current = null;
    setIsPanning(false);
  };

  useEffect(() => {
    const el = previewStageRef.current;
    if (!el || !sourceUrl) return;
    const onWheel = (e: WheelEvent) => {
      if (isExportingRef.current || Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom((prev) => clampZoom(Number((prev + step).toFixed(2))));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [sourceUrl]);

  const handleCancelExport = () => {
    exportCancelRef.current = true;
    const r = mediaRecorderRef.current;
    if (r && r.state !== 'inactive') {
      try {
        r.stop();
      } catch {
        // Ignore stop error
      }
    }
    if (videoRef.current) {
      videoRef.current.pause();
    }
    syntheticPlayingRef.current = false;
    setIsExporting(false);
    setExportPct(0);
    setIsPlaying(false);
  };

  const handleExport = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !sourceUrl || trimDuration <= 0.1) return;
    const isSynthetic = syntheticDemoRef.current;
    const video = videoRef.current;
    if (!isSynthetic && !video) return;

    setNotice(null);
    exportCancelRef.current = false;
    setExported((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });

    if (video) video.pause();
    syntheticPlayingRef.current = false;
    setIsPlaying(false);
    setIsExporting(true);
    setExportPct(0);

    try {
      canvas.width = targetDims.width;
      canvas.height = targetDims.height;

      if (isSynthetic) {
        syntheticTimeRef.current = trimStart;
      } else if (video) {
        video.playbackRate = speed;
        video.currentTime = trimStart;
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked);
            resolve();
          };
          video.addEventListener('seeked', onSeeked);
          window.setTimeout(resolve, 600);
        });
      }

      renderCanvasFrame();

      const canvasStream = canvas.captureStream(fps);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      const effectiveExportDurationSec = Math.max(0.15, trimDuration / speed);
      if (!isSynthetic && video) {
        video.muted = !keepAudio;
        if (keepAudio) {
          try {
            if (!audioCtxRef.current) {
              audioCtxRef.current = new AudioContext();
            }
            const ctx = audioCtxRef.current;
            if (ctx.state === 'suspended') {
              await ctx.resume();
            }
            if (!audioSourceRef.current) {
              audioSourceRef.current = ctx.createMediaElementSource(video);
            }
            if (!audioGainRef.current) {
              audioGainRef.current = ctx.createGain();
            }
            if (!audioDestRef.current) {
              audioDestRef.current = ctx.createMediaStreamDestination();
            }
            audioSourceRef.current.disconnect();
            audioGainRef.current.disconnect();
            audioSourceRef.current.connect(audioGainRef.current);
            audioGainRef.current.connect(audioDestRef.current);

            const gainParam = audioGainRef.current.gain;
            const nowAudio = ctx.currentTime;
            gainParam.cancelScheduledValues(nowAudio);
            if (audioFadeSec > 0) {
              const effFade = Math.min(audioFadeSec, effectiveExportDurationSec / 2);
              gainParam.setValueAtTime(0.001, nowAudio);
              gainParam.linearRampToValueAtTime(1, nowAudio + effFade);
              const fadeOutStart = Math.max(nowAudio + effFade, nowAudio + effectiveExportDurationSec - effFade);
              gainParam.setValueAtTime(1, fadeOutStart);
              gainParam.linearRampToValueAtTime(0.001, nowAudio + effectiveExportDurationSec);
            } else {
              gainParam.setValueAtTime(1, nowAudio);
            }

            const audioTrack = audioDestRef.current.stream.getAudioTracks()[0];
            if (audioTrack) tracks.push(audioTrack);
          } catch {
            // Graceful fallback when source has no audio track or browser blocks routing
          }
        }
      }

      const finalStream = new MediaStream(tracks);
      const mimeInfo = pickVideoExportMime(outputFormat, undefined, finalStream.getAudioTracks().length > 0);
      const options: MediaRecorderOptions = {
        videoBitsPerSecond: computeVideoBitrateForExport(targetDims.width, targetDims.height, fps),
      };
      if (mimeInfo.mimeType) options.mimeType = mimeInfo.mimeType;

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(finalStream, options);
      } catch {
        recorder = new MediaRecorder(finalStream);
      }
      mediaRecorderRef.current = recorder;

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      const stopPromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start(200);
      if (isSynthetic) {
        syntheticPlayingRef.current = true;
        lastTickMsRef.current = performance.now();
        setIsPlaying(true);
      } else if (video) {
        await video.play();
        setIsPlaying(true);
      }

      await new Promise<void>((resolve) => {
        const watcher = window.setInterval(() => {
          if (exportCancelRef.current) {
            window.clearInterval(watcher);
            resolve();
            return;
          }
          const tNow = isSynthetic ? syntheticTimeRef.current : video?.currentTime ?? trimStart;
          const progress = Math.min(
            100,
            Math.max(0, Math.round(((tNow - trimStart) / trimDuration) * 100))
          );
          setExportPct(progress);
          setCurrentTime(Math.min(trimEnd, tNow));

          if (tNow >= trimEnd || (!isSynthetic && video?.ended)) {
            window.clearInterval(watcher);
            resolve();
          }
        }, 70);
      });

      if (video) video.pause();
      syntheticPlayingRef.current = false;
      setIsPlaying(false);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await stopPromise;
      canvasStream.getTracks().forEach((t) => t.stop());

      if (exportCancelRef.current) return;

      const blobType = chunks[0]?.type || mimeInfo.mimeType || 'video/webm';
      const blob = new Blob(chunks, { type: blobType });
      const actualExt: 'webm' | 'mp4' = blobType.includes('mp4') ? 'mp4' : 'webm';
      const url = URL.createObjectURL(blob);

      setExported({
        blob,
        url,
        filename: buildTrimmedFilename(sourceName, preset, actualExt),
        extension: actualExt,
        sizeBytes: blob.size,
        width: targetDims.width,
        height: targetDims.height,
        durationSec: effectiveExportDurationSec,
      });
      setExportPct(100);

      if (outputFormat === 'mp4' && actualExt !== 'mp4') {
        setNotice({ tone: 'info', text: ui.mp4FallbackNotice });
      }
    } catch {
      setNotice({ tone: 'warn', text: ui.invalidFileNotice });
    } finally {
      if (audioGainRef.current && audioCtxRef.current) {
        try {
          audioGainRef.current.gain.cancelScheduledValues(audioCtxRef.current.currentTime);
          audioGainRef.current.gain.setValueAtTime(1, audioCtxRef.current.currentTime);
        } catch {
          // Ignore
        }
      }
      if (audioSourceRef.current && audioCtxRef.current) {
        try {
          audioSourceRef.current.disconnect();
          audioSourceRef.current.connect(audioCtxRef.current.destination);
        } catch {
          // Ignore reconnect errors
        }
      }
      setIsExporting(false);
    }
  }, [
    sourceUrl,
    trimStart,
    trimEnd,
    trimDuration,
    speed,
    fps,
    targetDims,
    keepAudio,
    audioFadeSec,
    outputFormat,
    preset,
    sourceName,
    renderCanvasFrame,
    ui.mp4FallbackNotice,
    ui.invalidFileNotice,
  ]);

  const handleHandoff = (targetId: 'video-to-audio' | 'video-merger-joiner') => {
    if (!exported) return;
    const file = new File([exported.blob], exported.filename, {
      type: exported.blob.type || (exported.extension === 'mp4' ? 'video/mp4' : 'video/webm'),
    });
    setWorkflowHandoff(targetId, 'video', [file], 'video-trimmer-aspect-resizer');
    const targetTool = toolById.get(targetId);
    const href = targetTool ? getToolSeoHref(targetTool, langPrefix) : `${langPrefix}/${targetId}`;
    navigate(href);
  };

  const getPresetLabel = (opt: SocialPresetOption) => {
    switch (opt.key) {
      case 'youtube':
        return pro.presetYoutube;
      case 'tiktok':
        return pro.presetTiktok;
      case 'ig-feed':
        return pro.presetIgFeed;
      case 'square':
        return pro.presetSquare;
      case 'x-linkedin':
        return pro.presetXLinkedin;
      case 'original':
        return ui.presetOriginal;
      case 'custom':
        return ui.presetCustom;
    }
  };

  const startPct = durationSec > 0 ? (trimStart / durationSec) * 100 : 0;
  const endPct = durationSec > 0 ? (trimEnd / durationSec) * 100 : 100;
  const playPct = durationSec > 0 ? (currentTime / durationSec) * 100 : 0;
  const isVerticalFrame = targetDims.height > targetDims.width * 1.15;

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.ogg,.m4v"
        className="hidden"
        onChange={(e) => {
          handleFileSelected(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {/* Hidden source video driving canvas rendering & audio extraction */}
      {sourceUrl && !sourceUrl.startsWith('synthetic:') && (
        <video
          ref={videoRef}
          src={sourceUrl}
          playsInline
          muted
          preload="auto"
          onLoadedMetadata={handleLoadedMetadata}
          onDurationChange={(e) => applyDetectedDuration(e.currentTarget.duration)}
          onLoadedData={() => renderCanvasFrame()}
          onCanPlay={() => renderCanvasFrame()}
          onSeeked={() => renderCanvasFrame()}
          onEnded={() => setIsPlaying(false)}
          className="hidden"
        />
      )}

      {/* Sticky Action Toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3 shadow-sm backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{ui.badgeLocal}</span>
          </span>
          {sourceUrl && (
            <span
              dir="ltr"
              className="font-mono-tabular rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)]"
            >
              {targetDims.width}×{targetDims.height} · {fps}fps · {speed}x · {formatTimecode(outputDuration)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sourceUrl && (
            <button
              type="button"
              onClick={() => setShowSafeZone((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                showSafeZone
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {showSafeZone ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              <span>{showSafeZone ? pro.safeZoneOn : pro.safeZoneOff}</span>
            </button>
          )}

          <button
            type="button"
            disabled={isExporting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            <span>{ui.uploadVideo}</span>
          </button>

          <button
            type="button"
            disabled={isExporting || isGeneratingDemo}
            onClick={handleGenerateDemoClip}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{isGeneratingDemo ? ui.generatingDemo : ui.loadDemo}</span>
          </button>

          {sourceUrl && !isExporting && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--btn-primary-hover)]"
            >
              <Scissors className="h-4 w-4" />
              <span>{ui.exportVideo}</span>
            </button>
          )}

          {isExporting && (
            <button
              type="button"
              onClick={handleCancelExport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-rose-700"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>{ui.cancelExport}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Notice */}
      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            notice.tone === 'warn'
              ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
              : 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Desktop Split View */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls Column */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Social Aspect Ratio Presets */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Crop className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.aspectHeading}</span>
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {SOCIAL_PRESETS.map((opt) => {
                const selected = activePresetKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={isExporting}
                    onClick={() => handleSelectSocialPreset(opt)}
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-start transition disabled:opacity-50 ${
                      selected
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="truncate text-xs font-bold">{getPresetLabel(opt)}</span>
                    <span dir="ltr" className="font-mono-tabular text-[11px] opacity-80">
                      {opt.ratioTag}
                    </span>
                  </button>
                );
              })}
            </div>

            {preset === 'custom' && (
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  <span>{ui.widthLabel}</span>
                  <input
                    type="number"
                    min={128}
                    max={3840}
                    step={2}
                    value={customW}
                    onChange={(e) => setCustomW(Number(e.target.value) || 1080)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  <span>{ui.heightLabel}</span>
                  <input
                    type="number"
                    min={128}
                    max={3840}
                    step={2}
                    value={customH}
                    onChange={(e) => setCustomH(Number(e.target.value) || 1080)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 font-mono-tabular text-xs text-[var(--text-primary)]"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Background & Fit Mode */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Maximize2 className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.fitModeHeading}</span>
            </h3>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['blur', ui.fitBlur],
                  ['cover', ui.fitCover],
                  ['color', ui.fitColor],
                  ['gradient', pro.fitGradient],
                ] as const
              ).map(([mId, label]) => (
                <button
                  key={mId}
                  type="button"
                  disabled={isExporting}
                  onClick={() => setFitMode(mId)}
                  className={`rounded-lg border px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition disabled:opacity-50 ${
                    fitMode === mId
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {fitMode === 'blur' && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                  <span>{ui.blurStrengthLabel}</span>
                  <span className="font-mono-tabular font-bold text-[var(--text-primary)]">{blurPx}px</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={48}
                  step={2}
                  value={blurPx}
                  onChange={(e) => setBlurPx(Number(e.target.value))}
                  className="w-full accent-[var(--btn-primary)]"
                />
              </div>
            )}

            {fitMode === 'color' && (
              <div className="space-y-2">
                <span className="block text-xs text-[var(--text-secondary)]">{ui.bgColorLabel}</span>
                <div className="flex flex-wrap items-center gap-2">
                  {BG_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBgColor(hex)}
                      aria-label={hex}
                      className={`h-7 w-7 rounded-md border-2 transition ${
                        bgColor.toLowerCase() === hex ? 'scale-105 border-[var(--btn-primary)]' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    className="h-7 w-10 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0"
                  />
                </div>
              </div>
            )}

            {fitMode === 'gradient' && (
              <div className="space-y-2.5">
                <span className="block text-xs text-[var(--text-secondary)]">{pro.gradientPresetLabel}</span>
                <div className="grid grid-cols-6 gap-1.5">
                  {GRADIENT_PRESETS.map((gp) => {
                    const active = gradColor1 === gp.color1 && gradColor2 === gp.color2;
                    return (
                      <button
                        key={gp.id}
                        type="button"
                        aria-label={gp.id}
                        onClick={() => {
                          setGradColor1(gp.color1);
                          setGradColor2(gp.color2);
                          setGradAngle(gp.angle);
                        }}
                        className={`h-8 rounded-md border-2 transition ${
                          active ? 'scale-105 border-[var(--btn-primary)]' : 'border-white/20'
                        }`}
                        style={{
                          background: `linear-gradient(${gp.angle}deg, ${gp.color1}, ${gp.color2})`,
                        }}
                      />
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span>{pro.gradientColorA}</span>
                    <input
                      type="color"
                      value={gradColor1}
                      onChange={(e) => setGradColor1(e.target.value)}
                      className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5 text-[11px] text-[var(--text-secondary)]">
                    <span>{pro.gradientColorB}</span>
                    <input
                      type="color"
                      value={gradColor2}
                      onChange={(e) => setGradColor2(e.target.value)}
                      className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Transform (Rotate & Flip) */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                <RotateCw className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{pro.transformHeading}</span>
              </h3>
              <span dir="ltr" className="font-mono-tabular text-[11px] font-bold text-[var(--accent-text)]">
                {rotation}°
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                disabled={isExporting}
                title={pro.rotateLeft}
                onClick={() => setRotation((r) => nextRotationCcw(r))}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1 py-2 text-[10px] font-semibold text-[var(--text-secondary)] hover:border-[var(--btn-primary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span dir="ltr">{pro.rotateLeft}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                title={pro.rotateRight}
                onClick={() => setRotation((r) => nextRotationCw(r))}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1 py-2 text-[10px] font-semibold text-[var(--text-secondary)] hover:border-[var(--btn-primary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                <RotateCw className="h-3.5 w-3.5" />
                <span dir="ltr">{pro.rotateRight}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                title={pro.flipH}
                onClick={() => setFlipX((v) => !v)}
                className={`flex flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold transition disabled:opacity-50 ${
                  flipX
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FlipHorizontal2 className="h-3.5 w-3.5" />
                <span>{pro.flipH}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                title={pro.flipV}
                onClick={() => setFlipY((v) => !v)}
                className={`flex flex-col items-center justify-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold transition disabled:opacity-50 ${
                  flipY
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <FlipVertical2 className="h-3.5 w-3.5" />
                <span>{pro.flipV}</span>
              </button>
              <button
                type="button"
                disabled={isExporting || (rotation === 0 && !flipX && !flipY)}
                onClick={handleResetTransform}
                className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1 py-2 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                <X className="h-3.5 w-3.5" />
                <span>{pro.resetTransform}</span>
              </button>
            </div>
          </div>

          {/* Speed, Audio & Export Settings */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
              <Gauge className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{ui.audioExportHeading}</span>
            </h3>

            {/* Speed selector */}
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {pro.speedLabel}
              </span>
              <div className="mt-1 grid grid-cols-5 gap-1">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setSpeed(sp)}
                    className={`font-mono-tabular rounded-lg border py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                      speed === sp
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
            </div>

            {/* Audio keep / mute */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setKeepAudio(true)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                  keepAudio
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                <Volume2 className="h-4 w-4" />
                <span>{ui.keepAudioLabel}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setKeepAudio(false)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                  !keepAudio
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                }`}
              >
                <VolumeX className="h-4 w-4" />
                <span>{ui.muteAudioLabel}</span>
              </button>
            </div>

            {/* Audio Fade In / Out */}
            {keepAudio && (
              <div>
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {pro.audioFadeLabel}
                </span>
                <div className="mt-1 grid grid-cols-4 gap-1.5">
                  {AUDIO_FADE_OPTIONS.map((fSec) => (
                    <button
                      key={fSec}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setAudioFadeSec(fSec)}
                      className={`font-mono-tabular rounded-lg border py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                        audioFadeSec === fSec
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {fSec === 0 ? pro.fadeOff : `${fSec}s`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Resolution & FPS */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {pro.resolutionLabel}
                </span>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  {(['720p', '1080p'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      disabled={isExporting || preset === 'custom'}
                      onClick={() => setResolution(res)}
                      className={`font-mono-tabular rounded-lg border py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                        resolution === res
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {pro.fpsLabel}
                </span>
                <div className="mt-1 grid grid-cols-3 gap-1">
                  {FPS_OPTIONS.map((fVal) => (
                    <button
                      key={fVal}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setFps(fVal)}
                      className={`font-mono-tabular rounded-lg border py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                        fps === fVal
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {fVal}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Format */}
            <div>
              <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {ui.formatLabel}
              </span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {(['webm', 'mp4'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setOutputFormat(fmt)}
                    className={`rounded-lg border px-3 py-2 text-xs font-bold uppercase transition disabled:opacity-50 ${
                      outputFormat === fmt
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {sourceUrl && (
              <div className="grid grid-cols-2 gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 text-[11px]">
                <div>
                  <span className="text-[var(--text-secondary)]">{ui.sourceLabel}</span>
                  <p dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {srcDims.width}×{srcDims.height}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">{ui.outputLabel}</span>
                  <p dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                    {targetDims.width}×{targetDims.height}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">{pro.outputDurationLabel}</span>
                  <p dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                    {formatTimecode(outputDuration)}
                  </p>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)]">{ui.estimatedSizeLabel}</span>
                  <p dir="ltr" className="font-mono-tabular font-bold text-emerald-500">
                    ~{formatFileSize(estBytes)}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <span>{ui.privacyNote}</span>
          </div>
        </aside>

        {/* Preview Stage & Interactive Filmstrip Timeline */}
        <section className="space-y-4 lg:col-span-8">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              handleFileSelected(e.dataTransfer.files?.[0]);
            }}
            className={`overflow-hidden rounded-xl border bg-[var(--bg-surface)] transition ${
              isDraggingOver ? 'border-[var(--btn-primary)] ring-2 ring-[var(--btn-primary)]/30' : 'border-[var(--border-subtle)]'
            }`}
          >
            {!sourceUrl ? (
              <div className="flex aspect-video w-full flex-col items-center justify-center bg-zinc-950 p-6 text-center text-zinc-200">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/5">
                  <Film className="h-8 w-8 text-sky-400" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-white">{ui.dropTitle}</h3>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {ui.dropDesc}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[var(--btn-primary-hover)]"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{ui.uploadVideo}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isGeneratingDemo}
                    onClick={handleGenerateDemoClip}
                    className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4 text-sky-300" />
                    <span>{isGeneratingDemo ? ui.generatingDemo : ui.loadDemo}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Preview Stage with Pan/Zoom & Non-Exported Safe Zone Overlay */}
                <div className="relative flex min-h-[320px] w-full flex-col items-center justify-center overflow-hidden bg-zinc-950 p-4 sm:min-h-[420px]">
                  <div
                    ref={previewStageRef}
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerCancel={handleStagePointerUp}
                    className={`relative flex max-h-[500px] max-w-full select-none items-center justify-center overflow-hidden rounded-md shadow-2xl touch-none ${
                      isPanning ? 'cursor-grabbing' : 'cursor-grab'
                    }`}
                    style={{
                      aspectRatio: `${targetDims.width} / ${targetDims.height}`,
                      height: targetDims.height >= targetDims.width ? '460px' : undefined,
                      width: targetDims.height < targetDims.width ? '100%' : undefined,
                    }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="block h-full w-full"
                    />

                    {/* Non-exported Safe Zone Overlay (pure HTML/CSS above canvas) */}
                    {showSafeZone && (
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        {isVerticalFrame ? (
                          <>
                            {/* Top header/search safe band */}
                            <div className="absolute inset-x-0 top-0 flex h-[12%] items-center justify-center border-b border-dashed border-amber-300/75 bg-amber-500/15">
                              <span className="rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                                {pro.safeZoneTopLabel}
                              </span>
                            </div>
                            {/* Right action buttons safe stack (TikTok / Reels / Shorts) */}
                            <div
                              dir="ltr"
                              className="absolute bottom-[20%] right-0 flex h-[38%] w-[16%] flex-col items-center justify-around rounded-s-lg border-s border-y border-dashed border-rose-300/80 bg-rose-500/20 py-1.5"
                            >
                              <div className="h-5 w-5 rounded-full border border-white/70 bg-white/20" />
                              <div className="h-5 w-5 rounded-full border border-white/70 bg-white/20" />
                              <div className="h-5 w-5 rounded-full border border-white/70 bg-white/20" />
                              <span className="px-0.5 text-center text-[8px] font-bold leading-tight text-rose-100">
                                {pro.safeZoneRightLabel}
                              </span>
                            </div>
                            {/* Bottom caption / music safe band */}
                            <div className="absolute inset-x-0 bottom-0 flex h-[19%] flex-col items-start justify-end border-t border-dashed border-amber-300/75 bg-amber-500/15 p-2.5">
                              <div className="h-2 w-2/3 rounded bg-white/30" />
                              <div className="mt-1.5 h-2 w-1/2 rounded bg-white/25" />
                              <span className="mt-1.5 rounded bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                                {pro.safeZoneBottomLabel}
                              </span>
                            </div>
                          </>
                        ) : (
                          <div className="absolute inset-[7%] rounded-sm border border-dashed border-amber-300/80">
                            <div className="absolute inset-[6%] rounded-sm border border-dashed border-sky-300/70">
                              <span className="absolute start-2 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                                {pro.safeZoneTitleLabel}
                              </span>
                            </div>
                            <div className="absolute left-1/2 top-1/2 h-4 w-px -translate-x-1/2 -translate-y-1/2 bg-white/40" />
                            <div className="absolute left-1/2 top-1/2 h-px w-4 -translate-x-1/2 -translate-y-1/2 bg-white/40" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Export Progress Overlay */}
                  {isExporting && (
                    <div className="absolute inset-x-4 bottom-4 rounded-xl border border-white/15 bg-black/85 px-4 py-3 text-white backdrop-blur-md">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span>{ui.exportingProgress(exportPct)}</span>
                        <span className="font-mono-tabular">{exportPct}%</span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-purple-500 transition-all duration-150"
                          style={{ width: `${exportPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Zoom & Pan Control Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-4 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                    <Move className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{pro.panZoomHint}</span>
                    {showSafeZone && (
                      <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-300">
                        {pro.safeZoneNote}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                      <span>{pro.zoomLabel}</span>
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={0.05}
                        disabled={isExporting}
                        value={zoom}
                        onChange={(e) => setZoom(clampZoom(Number(e.target.value)))}
                        className="w-24 accent-[var(--btn-primary)]"
                      />
                      <span dir="ltr" className="font-mono-tabular w-9 text-end font-bold text-[var(--text-primary)]">
                        {Math.round(zoom * 100)}%
                      </span>
                    </label>
                    <button
                      type="button"
                      disabled={isExporting || (zoom === 1 && panX === 0 && panY === 0)}
                      onClick={handleResetPanZoom}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                    >
                      {pro.resetPanZoom}
                    </button>
                  </div>
                </div>

                {/* Interactive Filmstrip Trim Timeline */}
                <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={togglePlay}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--btn-primary-hover)] disabled:opacity-50"
                      >
                        {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        <span>{isPlaying ? ui.pausePreview : ui.playSelection}</span>
                      </button>

                      {/* Frame-by-Frame +/- */}
                      <button
                        type="button"
                        disabled={isExporting}
                        title={pro.prevFrame}
                        aria-label={pro.prevFrame}
                        onClick={() => handleStepFrame(-1)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-50"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">{pro.prevFrame}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        title={pro.nextFrame}
                        aria-label={pro.nextFrame}
                        onClick={() => handleStepFrame(1)}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-50"
                      >
                        <span className="hidden sm:inline">{pro.nextFrame}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => updateStart(currentTime)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-50"
                      >
                        {ui.setStartNow}
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => updateEnd(currentTime)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] disabled:opacity-50"
                      >
                        {ui.setEndNow}
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => {
                          setTrimStart(0);
                          setTrimEnd(Number(durationSec.toFixed(2)));
                          handleSeek(0);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>{ui.resetTrim}</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)]">
                      <span>
                        {ui.selectedDurationLabel}:{' '}
                        <strong dir="ltr" className="font-mono-tabular text-[var(--accent-text)]">
                          {formatTimecode(trimDuration)}
                        </strong>
                      </span>
                      <span dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                        {formatTimecode(currentTime)} / {formatTimecode(durationSec)}
                      </span>
                    </div>
                  </div>

                  {/* Visual Filmstrip Timeline Track */}
                  <div className="relative h-14 w-full select-none overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-zinc-950">
                    {/* Filmstrip thumbnail row */}
                    {filmstrip.length > 0 ? (
                      <div className="flex h-full w-full">
                        {filmstrip.map((src, idx) => (
                          <img
                            key={idx}
                            src={src}
                            alt=""
                            draggable={false}
                            className="h-full flex-1 object-cover opacity-90"
                          />
                        ))}
                      </div>
                    ) : isLoadingFilmstrip ? (
                      <div className="flex h-full w-full items-center justify-center text-[11px] text-zinc-400">
                        {pro.filmstripLoading}
                      </div>
                    ) : null}

                    {/* Shaded excluded start/end regions */}
                    <div
                      className="pointer-events-none absolute inset-y-0 start-0 bg-black/65"
                      style={{ width: `${startPct}%` }}
                    />
                    <div
                      className="pointer-events-none absolute inset-y-0 end-0 bg-black/65"
                      style={{ width: `${Math.max(0, 100 - endPct)}%` }}
                    />
                    {/* Active selection frame */}
                    <div
                      className="pointer-events-none absolute inset-y-0 border-x-4 border-[var(--btn-primary)] bg-[var(--btn-primary)]/10"
                      style={{ insetInlineStart: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
                    />
                    {/* Live playhead */}
                    <div
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]"
                      style={{ insetInlineStart: `${playPct}%` }}
                    />
                    {/* Interactive seek scrubber */}
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.1, durationSec)}
                      step={0.03}
                      value={currentTime}
                      disabled={isExporting}
                      aria-label={ui.timelineHeading}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>

                  {/* Exact Start / End Precision Sliders */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span className="font-semibold">{ui.startLabel}</span>
                        <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                          {formatTimecode(trimStart)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.1, durationSec)}
                        step={0.03}
                        disabled={isExporting}
                        value={trimStart}
                        onChange={(e) => updateStart(Number(e.target.value))}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </label>
                    <label className="space-y-1 text-xs">
                      <div className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span className="font-semibold">{ui.endLabel}</span>
                        <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                          {formatTimecode(trimEnd)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0.1, durationSec)}
                        step={0.03}
                        disabled={isExporting}
                        value={trimEnd}
                        onChange={(e) => updateEnd(Number(e.target.value))}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </label>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Exported Output Card + Smart Workflow Handoff */}
          {exported && (
            <div className="overflow-hidden rounded-xl border border-emerald-500/35 bg-[var(--bg-surface)]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">{ui.exportDoneTitle}</h4>
                  <p dir="ltr" className="mt-0.5 font-mono-tabular text-xs text-[var(--text-secondary)]">
                    {exported.width}×{exported.height} · {formatTimecode(exported.durationSec)} ·{' '}
                    {formatFileSize(exported.sizeBytes)} · {exported.extension.toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={exported.url}
                    download={exported.filename}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[var(--btn-primary-hover)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{ui.downloadVideo}</span>
                  </a>
                  <button
                    type="button"
                    aria-label={ui.discardExport}
                    onClick={() => {
                      URL.revokeObjectURL(exported.url);
                      setExported(null);
                    }}
                    className="rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex aspect-video w-full items-center justify-center bg-black p-2">
                <video
                  src={exported.url}
                  controls
                  playsInline
                  className="max-h-full max-w-full rounded object-contain"
                />
              </div>
              {/* Workflow Handoff Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-page)]/60 px-4 py-3">
                <span className="text-xs font-bold text-[var(--text-secondary)]">{pro.handoffLabel}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleHandoff('video-to-audio')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--btn-primary)]/40 bg-[var(--purple-panel)] px-3 py-1.5 text-xs font-bold text-[var(--accent-text)] transition hover:border-[var(--btn-primary)]"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>{pro.handoffCompress}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleHandoff('video-merger-joiner')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)]"
                  >
                    <Layers className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    <span>{pro.handoffMerge}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
