import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brush,
  Compass,
  Download,
  Film,
  Layers,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { PARALLAX_3D_STRINGS } from '../../i18n/parallax3dStrings.ts';
import {
  buildInteractiveHtmlEmbed,
  exportDepthMapPng,
  exportLayered3dPackZip,
  exportParallaxMedia,
} from '../../lib/parallax3d/parallaxExport.ts';
import {
  applyDepthBrushStroke,
  depthToGrayscaleRgba,
  evaluateCameraAtTime,
  extractNormalizedLuma,
  generateGradientDepth,
  generateInpaintedBackground,
  generateSubjectMaskDepth,
  generateSyntheticParallaxScene,
  refineDepthMap,
} from '../../lib/parallax3d/parallaxMath.ts';
import {
  ASPECT_DIMENSIONS,
  DEFAULT_DEPTH_FX,
  DEFAULT_DEPTH_REFINE,
  DEFAULT_MOTION_OPTIONS,
  DEPTH_MODEL_BASE_URL,
  type AspectPreset,
  type BrushMode,
  type CameraKeyframe,
  type CapabilityReport,
  type DepthFxOptions,
  type DepthRefineOptions,
  type DepthSourceMode,
  type DepthWorkerRequest,
  type DepthWorkerResponse,
  type EasingMode,
  type ExportFormat,
  type MotionOptions,
  type MotionPreset,
  type ParallaxExportSettings,
  type PreviewViewMode,
} from '../../lib/parallax3d/parallaxTypes.ts';
import {
  ParallaxRenderer,
  detectParallaxCapabilities,
} from '../../lib/parallax3d/parallaxWebglRenderer.ts';

type ControlTab = 'depth' | 'motion' | 'fx' | 'export';

const MAX_WORK_DIM = 720;

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const Parallax3dWorkbench: React.FC = () => {
  const { lang } = useApp();
  const s = PARALLAX_3D_STRINGS[lang];
  const isRTL = lang === 'ar' || lang === 'ur';

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const depthPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ParallaxRenderer | null>(null);
  const depthWorkerRef = useRef<Worker | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const rawDepthRef = useRef<Float32Array | null>(null);
  const refinedDepthRef = useRef<Float32Array | null>(null);
  const guideLumaRef = useRef<Float32Array | null>(null);
  const bgInpaintedRef = useRef<Uint8ClampedArray | null>(null);
  const sceneSizeRef = useRef<{ w: number; h: number }>({ w: 640, h: 480 });
  const pointerTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const gyroTiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isPaintingRef = useRef(false);
  const animTimeRef = useRef(0);

  const [caps, setCaps] = useState<CapabilityReport>(() => detectParallaxCapabilities());
  const [contextLost, setContextLost] = useState(false);

  const [activeTab, setActiveTab] = useState<ControlTab>('motion');
  const [viewMode, setViewMode] = useState<PreviewViewMode>('parallax');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [sourceName, setSourceName] = useState('parallax-scene');

  const [depthSource, setDepthSource] = useState<DepthSourceMode>('gradient-radial');
  const [refine, setRefine] = useState<DepthRefineOptions>(DEFAULT_DEPTH_REFINE);
  const [motion, setMotion] = useState<MotionOptions>(DEFAULT_MOTION_OPTIONS);
  const [fx, setFx] = useState<DepthFxOptions>(DEFAULT_DEPTH_FX);
  const [exportCfg, setExportCfg] = useState<ParallaxExportSettings>({
    format: 'mp4',
    aspect: '9:16',
    fps: 30,
    quality: 'high',
  });

  const [brushMode, setBrushMode] = useState<BrushMode>('off');
  const [brushSize, setBrushSize] = useState(0.08);
  const [gyroEnabled, setGyroEnabled] = useState(false);
  const [timelineProgress, setTimelineProgress] = useState(0);

  // Auto-Depth consent + progress + missing-model guide
  const [showConsentModal, setShowConsentModal] = useState(false);
  const [autoDepthStatus, setAutoDepthStatus] = useState<{
    running: boolean;
    stage: keyof typeof s.depthStages;
    percent: number;
    backend?: 'webgpu' | 'wasm';
  } | null>(null);
  const [missingModelFiles, setMissingModelFiles] = useState<string[] | null>(null);

  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const motionRef = useRef(motion);
  const fxRef = useRef(fx);
  const viewModeRef = useRef(viewMode);
  const isPlayingRef = useRef(isPlaying);
  const gyroEnabledRef = useRef(gyroEnabled);

  useEffect(() => {
    motionRef.current = motion;
  }, [motion]);
  useEffect(() => {
    fxRef.current = fx;
  }, [fx]);
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    gyroEnabledRef.current = gyroEnabled;
  }, [gyroEnabled]);

  const drawDepthCanvas = useCallback((depth: Float32Array, w: number, h: number) => {
    const dc = depthPreviewCanvasRef.current;
    if (!dc) return;
    dc.width = w;
    dc.height = h;
    const ctx = dc.getContext('2d');
    if (!ctx) return;
    const gray = new Uint8ClampedArray(depthToGrayscaleRgba(depth));
    ctx.putImageData(new ImageData(gray, w, h), 0, 0);
  }, []);

  const syncDepthToRenderer = useCallback(
    (rebuildInpaint: boolean) => {
      const colorC = colorCanvasRef.current;
      const rawD = rawDepthRef.current;
      const luma = guideLumaRef.current;
      if (!colorC || !rawD || !luma) return;
      const { w, h } = sceneSizeRef.current;

      const refined = refineDepthMap(rawD, luma, w, h, refine);
      refinedDepthRef.current = refined;
      drawDepthCanvas(refined, w, h);

      if (rebuildInpaint || !bgInpaintedRef.current) {
        const ctx = colorC.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          const rgba = ctx.getImageData(0, 0, w, h).data;
          bgInpaintedRef.current = generateInpaintedBackground(rgba, refined, w, h);
        }
      }

      if (rendererRef.current && bgInpaintedRef.current) {
        rendererRef.current.uploadTextures(colorC, bgInpaintedRef.current, refined, w, h);
      }
    },
    [drawDepthCanvas, refine]
  );

  // Re-refine & re-upload when refinement sliders change
  useEffect(() => {
    if (!rawDepthRef.current) return;
    const t = window.setTimeout(() => syncDepthToRenderer(true), 60);
    return () => window.clearTimeout(t);
  }, [refine, syncDepthToRenderer]);

  // Ensure depth side preview canvas updates when switching view modes
  useEffect(() => {
    if (viewMode === 'depth-side' && refinedDepthRef.current) {
      const { w, h } = sceneSizeRef.current;
      drawDepthCanvas(refinedDepthRef.current, w, h);
    }
  }, [drawDepthCanvas, viewMode]);

  const applyProceduralDepth = useCallback(
    (mode: DepthSourceMode) => {
      const colorC = colorCanvasRef.current;
      if (!colorC) return;
      const { w, h } = sceneSizeRef.current;
      const ctx = colorC.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      if (mode === 'subject-mask') {
        const rgba = ctx.getImageData(0, 0, w, h).data;
        rawDepthRef.current = generateSubjectMaskDepth(rgba, w, h);
      } else if (mode === 'gradient-linear' || mode === 'gradient-radial' || mode === 'gradient-vertical') {
        const kind = mode.replace('gradient-', '') as 'linear' | 'radial' | 'vertical';
        rawDepthRef.current = generateGradientDepth(w, h, kind);
      }
      setDepthSource(mode);
      syncDepthToRenderer(true);
    },
    [syncDepthToRenderer]
  );

  const loadDemoScene = useCallback(() => {
    const colorC = colorCanvasRef.current ?? document.createElement('canvas');
    colorCanvasRef.current = colorC;
    const { depth, width, height } = generateSyntheticParallaxScene(colorC);
    const ctx = colorC.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      guideLumaRef.current = extractNormalizedLuma(ctx.getImageData(0, 0, width, height).data, width, height);
    }
    sceneSizeRef.current = { w: width, h: height };
    rawDepthRef.current = depth;
    bgInpaintedRef.current = null;
    setSourceName('parallax-demo');
    setMissingModelFiles(null);
    setErrorMsg(null);
    syncDepthToRenderer(true);
  }, [syncDepthToRenderer]);

  const loadImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith('image/')) return;
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Failed to load image'));
          el.src = url;
        });

        const scale = Math.min(1, MAX_WORK_DIM / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(2, Math.round(img.naturalWidth * scale));
        const h = Math.max(2, Math.round(img.naturalHeight * scale));
        const safeW = w % 2 === 0 ? w : w - 1;
        const safeH = h % 2 === 0 ? h : h - 1;

        const colorC = colorCanvasRef.current ?? document.createElement('canvas');
        colorCanvasRef.current = colorC;
        colorC.width = safeW;
        colorC.height = safeH;
        const ctx = colorC.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, safeW, safeH);

        const rgba = ctx.getImageData(0, 0, safeW, safeH).data;
        guideLumaRef.current = extractNormalizedLuma(rgba, safeW, safeH);
        sceneSizeRef.current = { w: safeW, h: safeH };
        rawDepthRef.current = generateSubjectMaskDepth(rgba, safeW, safeH);
        bgInpaintedRef.current = null;
        setDepthSource('subject-mask');
        setSourceName(file.name.replace(/\.[^.]+$/, '') || 'parallax-3d');
        setErrorMsg(null);
        syncDepthToRenderer(true);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Image load error');
      } finally {
        URL.revokeObjectURL(url);
      }
    },
    [syncDepthToRenderer]
  );

  // Initialize WebGL2 renderer + demo scene + animation loop
  useEffect(() => {
    setCaps(detectParallaxCapabilities());
    const glC = glCanvasRef.current;
    if (!glC) return;

    const renderer = new ParallaxRenderer(glC, () => setContextLost(true));
    rendererRef.current = renderer;

    const colorC = document.createElement('canvas');
    colorCanvasRef.current = colorC;
    const { depth, width, height } = generateSyntheticParallaxScene(colorC);
    const ctx = colorC.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      guideLumaRef.current = extractNormalizedLuma(ctx.getImageData(0, 0, width, height).data, width, height);
    }
    sceneSizeRef.current = { w: width, h: height };
    rawDepthRef.current = depth;
    const refined = refineDepthMap(depth, guideLumaRef.current ?? new Float32Array(width * height), width, height, DEFAULT_DEPTH_REFINE);
    refinedDepthRef.current = refined;
    if (ctx) {
      bgInpaintedRef.current = generateInpaintedBackground(ctx.getImageData(0, 0, width, height).data, refined, width, height);
      renderer.uploadTextures(colorC, bgInpaintedRef.current, refined, width, height);
    }

    let rafId = 0;
    let lastTs = performance.now();
    let uiTick = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const m = motionRef.current;
      const f = fxRef.current;

      if (isPlayingRef.current) {
        animTimeRef.current = (animTimeRef.current + dt / Math.max(1, m.durationSec)) % 1;
        if (now - uiTick > 80) {
          setTimelineProgress(animTimeRef.current);
          uiTick = now;
        }
      }

      const basePose = evaluateCameraAtTime(m, animTimeRef.current, f.focusDepth);
      const userX = gyroEnabledRef.current ? gyroTiltRef.current.x : pointerTiltRef.current.x;
      const userY = gyroEnabledRef.current ? gyroTiltRef.current.y : pointerTiltRef.current.y;

      renderer.renderFrame(
        {
          ...basePose,
          yaw: basePose.yaw + userX * 0.45,
          pitch: basePose.pitch + userY * 0.32,
        },
        m,
        f,
        viewModeRef.current === 'flat'
      );

      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      renderer.dispose();
      rendererRef.current = null;
      if (depthWorkerRef.current) {
        depthWorkerRef.current.terminate();
        depthWorkerRef.current = null;
      }
      if (exportAbortRef.current) {
        exportAbortRef.current.abort();
      }
    };
  }, []);

  // Global clipboard paste (Ctrl+V)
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

  // Gyroscope orientation listener
  useEffect(() => {
    if (!gyroEnabled) return;
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      gyroTiltRef.current.x = Math.max(-1, Math.min(1, e.gamma / 28));
      gyroTiltRef.current.y = Math.max(-1, Math.min(1, (e.beta - 45) / 28));
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [gyroEnabled]);

  const handleEnableGyro = async () => {
    if (gyroEnabled) {
      setGyroEnabled(false);
      return;
    }
    if (caps.iosPermissionRequired) {
      try {
        const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
          .requestPermission;
        const perm = req ? await req() : 'denied';
        if (perm === 'granted') setGyroEnabled(true);
      } catch {
        setErrorMsg('Gyroscope permission denied');
      }
      return;
    }
    setGyroEnabled(true);
  };

  const startAutoDepthInference = () => {
    setShowConsentModal(false);
    setMissingModelFiles(null);
    setErrorMsg(null);

    const colorC = colorCanvasRef.current;
    if (!colorC) return;
    const { w, h } = sceneSizeRef.current;
    const ctx = colorC.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const rgbaCopy = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);

    if (!depthWorkerRef.current) {
      depthWorkerRef.current = new Worker(new URL('../../lib/parallax3d/depthWorker.ts', import.meta.url), {
        type: 'module',
      });
    }
    const worker = depthWorkerRef.current;
    const requestId = Date.now();

    setAutoDepthStatus({ running: true, stage: 'checking', percent: 5 });

    worker.onmessage = (ev: MessageEvent<DepthWorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'cache-cleared') return;
      if (msg.requestId !== requestId) return;

      if (msg.type === 'progress') {
        setAutoDepthStatus({
          running: true,
          stage: msg.stage,
          percent: msg.percent,
          backend: msg.backend,
        });
      } else if (msg.type === 'missing-model') {
        setAutoDepthStatus(null);
        setMissingModelFiles(msg.missingFiles);
      } else if (msg.type === 'result') {
        rawDepthRef.current = new Float32Array(msg.depthBuffer);
        setDepthSource('auto');
        setAutoDepthStatus(null);
        syncDepthToRenderer(true);
      } else if (msg.type === 'error') {
        setAutoDepthStatus(null);
        setErrorMsg(msg.message);
      }
    };

    const req: DepthWorkerRequest = {
      type: 'run-depth',
      requestId,
      width: w,
      height: h,
      rgbaBuffer: rgbaCopy.buffer,
      modelBaseUrl: DEPTH_MODEL_BASE_URL,
      preferWebGpu: caps.webgpu,
    };
    worker.postMessage(req, [rgbaCopy.buffer]);
  };

  const handleStagePointerClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!fx.rackFocusEnabled || !refinedDepthRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const { w, h } = sceneSizeRef.current;
    const px = Math.min(w - 1, Math.floor(nx * w));
    const py = Math.min(h - 1, Math.floor(ny * h));
    const sampledDepth = refinedDepthRef.current[py * w + px] ?? 0.65;
    setFx((prev) => ({
      ...prev,
      focusPointX: nx,
      focusPointY: ny,
      focusDepth: sampledDepth,
    }));
  };

  const handleBrushPaint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (brushMode === 'off' || !rawDepthRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const { w, h } = sceneSizeRef.current;
    applyDepthBrushStroke(rawDepthRef.current, w, h, nx, ny, brushSize, brushMode, 0.34);
    syncDepthToRenderer(false);
  };

  const handleAddKeyframe = () => {
    const newKf: CameraKeyframe = {
      id: `kf-${Date.now()}`,
      timeNorm: Number(timelineProgress.toFixed(2)),
      yaw: Number((Math.sin(timelineProgress * Math.PI * 2) * 0.5).toFixed(2)),
      pitch: 0,
      dolly: 0.2,
      fov: 44,
      focusDepth: fx.focusDepth,
    };
    setMotion((prev) => ({
      ...prev,
      preset: 'custom',
      keyframes: [...prev.keyframes, newKf].sort((a, b) => a.timeNorm - b.timeNorm),
    }));
  };

  const handleExport = async () => {
    const colorC = colorCanvasRef.current;
    const depth = refinedDepthRef.current;
    const bg = bgInpaintedRef.current;
    if (!colorC || !depth || !bg) return;

    const { w, h } = sceneSizeRef.current;
    setErrorMsg(null);

    try {
      if (exportCfg.format === 'depth-png') {
        const blob = await exportDepthMapPng(depth, w, h);
        downloadBlob(blob, `${sourceName}-depth.png`);
        return;
      }

      if (exportCfg.format === 'pack-zip') {
        const zipBlob = await exportLayered3dPackZip(colorC, depth, w, h, motion, fx);
        downloadBlob(zipBlob, `${sourceName}-3d-pack.zip`);
        return;
      }

      if (exportCfg.format === 'html-embed') {
        const dc = document.createElement('canvas');
        dc.width = w;
        dc.height = h;
        const dCtx = dc.getContext('2d');
        if (dCtx) {
          dCtx.putImageData(new ImageData(new Uint8ClampedArray(depthToGrayscaleRgba(depth)), w, h), 0, 0);
        }
        const html = buildInteractiveHtmlEmbed(
          colorC.toDataURL('image/webp', 0.9),
          dc.toDataURL('image/png'),
          s.title,
          motion.depthStrength
        );
        downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${sourceName}-3d.html`);
        return;
      }

      const controller = new AbortController();
      exportAbortRef.current = controller;
      setExportProgress(0);
      const { blob, extension } = await exportParallaxMedia({
        colorCanvas: colorC,
        bgRgba: bg,
        depth,
        srcWidth: w,
        srcHeight: h,
        motion,
        fx,
        settings: exportCfg,
        signal: controller.signal,
        onProgress: (p) => setExportProgress(p),
      });
      downloadBlob(blob, `${sourceName}-parallax.${extension}`);
    } catch (err) {
      if (err instanceof Error && err.message === 'Export cancelled') return;
      setErrorMsg(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExportProgress(null);
      exportAbortRef.current = null;
    }
  };

  const presetList: MotionPreset[] = [
    'orbit',
    'push-in',
    'pull-out',
    'dolly-zoom',
    'handheld',
    'wigglegram',
    'custom',
  ];
  const easingList: EasingMode[] = ['sine', 'ease-in-out', 'cubic', 'linear'];
  const aspectList: AspectPreset[] = ['9:16', '4:5', '1:1', '16:9'];
  const exportFormatList: ExportFormat[] = [
    'mp4',
    'webm',
    'gif',
    'webp',
    'depth-png',
    'pack-zip',
    'html-embed',
  ];
  const viewModes: PreviewViewMode[] = ['parallax', 'flat', 'depth-side'];

  const tabs: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = useMemo(
    () => [
      { id: 'depth', label: s.tabs.depth, icon: <Layers className="w-4 h-4 shrink-0" /> },
      { id: 'motion', label: s.tabs.motion, icon: <Film className="w-4 h-4 shrink-0" /> },
      { id: 'fx', label: s.tabs.fx, icon: <Sparkles className="w-4 h-4 shrink-0" /> },
      { id: 'export', label: s.tabs.export, icon: <Download className="w-4 h-4 shrink-0" /> },
    ],
    [s.tabs]
  );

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
      {/* Header Toolbar */}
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
            accept="image/png,image/jpeg,image/webp,image/bmp"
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
            onClick={() => setShowConsentModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            <Wand2 className="w-4 h-4 shrink-0" />
            <span>{s.autoDepthBtn}</span>
          </button>

          <button
            type="button"
            onClick={loadDemoScene}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 bg-slate-100/90 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 px-3.5 py-2 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0 text-amber-500" />
            <span>{s.sampleBtn}</span>
          </button>

          {caps.gyroscope && (
            <button
              type="button"
              onClick={() => void handleEnableGyro()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                gyroEnabled
                  ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                  : 'border-slate-200 dark:border-white/15 bg-slate-100/80 dark:bg-white/5 text-slate-700 dark:text-slate-200'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>{gyroEnabled ? s.gyroActive : s.gyroBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Capability Fallback Notices */}
      {(!caps.webgl2 || contextLost || !caps.webgpu) && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            {(!caps.webgl2 || contextLost) && <p>{s.webglFallbackNotice}</p>}
            {!caps.webgpu && <p>{s.webgpuNotice}</p>}
          </div>
        </div>
      )}

      {/* Missing Local Model Guide */}
      {missingModelFiles && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-50/95 dark:bg-amber-950/40 p-4 text-xs text-amber-950 dark:text-amber-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <strong className="text-sm font-bold">{s.missingModelTitle}</strong>
            <button
              type="button"
              onClick={() => setMissingModelFiles(null)}
              className="p-1 rounded-lg hover:bg-amber-200/50 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p>{s.missingModelBody}</p>
          <ul className="list-disc ps-5 font-mono text-[11px] space-y-0.5" dir="ltr">
            {missingModelFiles.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Auto-Depth Progress Bar */}
      {autoDepthStatus && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/90 dark:bg-indigo-950/40 px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-indigo-800 dark:text-indigo-200">
            <span>
              {s.depthStages[autoDepthStatus.stage]}
              {autoDepthStatus.backend ? ` · ${autoDepthStatus.backend.toUpperCase()}` : ''}
            </span>
            <span className="tabular-nums" dir="ltr">
              {autoDepthStatus.percent}%
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-indigo-200/70 dark:bg-indigo-900/60 overflow-hidden">
            <div
              className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all"
              style={{ width: `${autoDepthStatus.percent}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Layout: 3D Stage + Mobile-First Controls Sheet */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <section
          className={`xl:col-span-8 rounded-2xl border bg-white/85 dark:bg-slate-900/75 backdrop-blur-xl overflow-hidden shadow-sm transition-colors ${
            isDragging
              ? 'border-teal-500 ring-2 ring-teal-500/30'
              : 'border-slate-200/80 dark:border-white/10'
          }`}
        >
          {/* View Mode Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/10 px-4 py-2.5">
            <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 overflow-x-auto">
              {viewModes.map((vm) => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => setViewMode(vm)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    viewMode === vm
                      ? 'bg-white dark:bg-slate-950 text-teal-700 dark:text-teal-300 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {s.viewModes[vm]}
                </button>
              ))}
            </div>

            <div className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums" dir="ltr">
              {caps.webgl2 && !contextLost ? 'WebGL2' : 'Canvas2D'} · {motion.durationSec}s · {motion.preset}
            </div>
          </div>

          {/* Interactive 3D Viewport */}
          <div className="relative bg-slate-950 p-4 sm:p-5 flex items-center justify-center min-h-[360px] sm:min-h-[460px]">
            <div
              className={`grid gap-4 w-full max-w-[780px] ${
                viewMode === 'depth-side' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
              }`}
            >
              <div className="relative mx-auto w-full flex items-center justify-center">
                <canvas
                  ref={glCanvasRef}
                  width={640}
                  height={480}
                  onPointerMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    pointerTiltRef.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                    pointerTiltRef.current.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
                  }}
                  onPointerLeave={() => {
                    pointerTiltRef.current.x = 0;
                    pointerTiltRef.current.y = 0;
                  }}
                  onClick={handleStagePointerClick}
                  className="w-full max-h-[460px] rounded-xl shadow-2xl border border-white/10 object-contain cursor-crosshair touch-none"
                />
                {fx.rackFocusEnabled && viewMode !== 'flat' && (
                  <div
                    className="absolute w-5 h-5 rounded-full border-2 border-teal-300 shadow-[0_0_12px_rgba(45,212,191,0.9)] pointer-events-none -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${fx.focusPointX * 100}%`,
                      top: `${fx.focusPointY * 100}%`,
                    }}
                  />
                )}
              </div>

              {viewMode === 'depth-side' && (
                <div className="relative flex flex-col items-center justify-center gap-2">
                  <canvas
                    ref={depthPreviewCanvasRef}
                    width={640}
                    height={480}
                    onPointerDown={(e) => {
                      if (brushMode === 'off') return;
                      isPaintingRef.current = true;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      handleBrushPaint(e);
                    }}
                    onPointerMove={(e) => {
                      if (isPaintingRef.current) handleBrushPaint(e);
                    }}
                    onPointerUp={() => {
                      if (isPaintingRef.current) {
                        isPaintingRef.current = false;
                        syncDepthToRenderer(true);
                      }
                    }}
                    className={`w-full max-h-[460px] rounded-xl shadow-xl border border-white/15 object-contain touch-none ${
                      brushMode !== 'off' ? 'cursor-crosshair' : 'cursor-default'
                    }`}
                  />
                  {brushMode !== 'off' && (
                    <span className="text-[11px] font-semibold text-teal-300 inline-flex items-center gap-1">
                      <Brush className="w-3.5 h-3.5" />
                      {brushMode === 'near' ? s.brushNear : s.brushFar}
                    </span>
                  )}
                </div>
              )}
            </div>

            {isDragging && (
              <div className="absolute inset-0 bg-teal-950/70 backdrop-blur-sm flex items-center justify-center text-white text-sm font-semibold">
                {s.dropHint}
              </div>
            )}
          </div>

          {/* Playback Timeline Bar */}
          <div className="border-t border-slate-200/80 dark:border-white/10 px-4 py-3 flex items-center gap-3 bg-slate-50/75 dark:bg-slate-950/45">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-teal-600 hover:bg-teal-500 text-white shrink-0 transition-colors cursor-pointer"
              aria-label={isPlaying ? s.pauseBtn : s.playBtn}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.005}
              value={timelineProgress}
              onChange={(e) => {
                const v = Number(e.target.value);
                animTimeRef.current = v;
                setTimelineProgress(v);
              }}
              className="flex-1 accent-teal-600 cursor-pointer"
            />

            <span className="text-xs font-semibold tabular-nums w-14 text-end" dir="ltr">
              {(timelineProgress * motion.durationSec).toFixed(1)}s
            </span>
          </div>

          {errorMsg && (
            <div className="px-4 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border-t border-rose-200/70 dark:border-rose-500/30">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Controls Panel (Stacks cleanly as mobile bottom sheet) */}
        <aside className="xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-slate-900/75 backdrop-blur-xl shadow-sm overflow-hidden">
          <div className="grid grid-cols-4 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-slate-950/45">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  activeTab === t.id
                    ? 'text-teal-700 dark:text-teal-300 border-b-2 border-teal-600 bg-white/85 dark:bg-slate-900/85'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span className="truncate max-w-full">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="p-4 space-y-4 max-h-[540px] overflow-y-auto">
            {activeTab === 'depth' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 gap-1.5">
                  {(['subject-mask', 'gradient-radial', 'gradient-vertical', 'gradient-linear'] as DepthSourceMode[]).map((dm) => (
                    <button
                      key={dm}
                      type="button"
                      onClick={() => applyProceduralDepth(dm)}
                      className={`text-start px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        depthSource === dm
                          ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {s.depthSources[dm]}
                    </button>
                  ))}
                </div>

                {/* Interactive Depth Brush */}
                <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                  <div className="text-xs font-semibold">{s.brushHeading}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['off', 'near', 'far'] as BrushMode[]).map((bm) => (
                      <button
                        key={bm}
                        type="button"
                        onClick={() => {
                          setBrushMode(bm);
                          if (bm !== 'off') setViewMode('depth-side');
                        }}
                        className={`px-2 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                          brushMode === bm
                            ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {bm === 'off' ? s.brushOff : bm === 'near' ? s.brushNear : s.brushFar}
                      </button>
                    ))}
                  </div>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>{s.brushSize}</span>
                      <span className="tabular-nums" dir="ltr">{Math.round(brushSize * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.03}
                      max={0.22}
                      step={0.01}
                      value={brushSize}
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                      className="w-full accent-teal-600 cursor-pointer"
                    />
                  </label>
                </div>

                {/* Depth Refinement Controls */}
                <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-2.5 text-xs">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="font-medium">{s.invertLabel}</span>
                    <input
                      type="checkbox"
                      checked={refine.invert}
                      onChange={(e) => setRefine((r) => ({ ...r, invert: e.target.checked }))}
                      className="w-4 h-4 accent-teal-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>{s.contrastLabel}</span>
                      <span className="tabular-nums" dir="ltr">{refine.contrast.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.4}
                      step={0.05}
                      value={refine.contrast}
                      onChange={(e) => setRefine((r) => ({ ...r, contrast: Number(e.target.value) }))}
                      className="w-full accent-teal-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>{s.gammaLabel}</span>
                      <span className="tabular-nums" dir="ltr">{refine.gamma.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={2.2}
                      step={0.05}
                      value={refine.gamma}
                      onChange={(e) => setRefine((r) => ({ ...r, gamma: Number(e.target.value) }))}
                      className="w-full accent-teal-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>{s.bilateralLabel}</span>
                      <span className="tabular-nums" dir="ltr">{refine.bilateralRadius}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={4}
                      step={1}
                      value={refine.bilateralRadius}
                      onChange={(e) => setRefine((r) => ({ ...r, bilateralRadius: Number(e.target.value) }))}
                      className="w-full accent-teal-600"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>{s.edgeSigmaLabel}</span>
                      <span className="tabular-nums" dir="ltr">{refine.edgeSigma.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.5}
                      step={0.01}
                      value={refine.edgeSigma}
                      onChange={(e) => setRefine((r) => ({ ...r, edgeSigma: Number(e.target.value) }))}
                      className="w-full accent-teal-600"
                    />
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'motion' && (
              <div className="space-y-3.5 text-xs">
                <div className="grid grid-cols-2 gap-1.5">
                  {presetList.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setMotion((m) => ({ ...m, preset: p }))}
                      className={`px-2.5 py-2 rounded-xl font-semibold border transition-colors text-start cursor-pointer ${
                        motion.preset === p
                          ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5'
                      }`}
                    >
                      {s.presets[p]}
                    </button>
                  ))}
                </div>

                <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
                  <span className="font-medium">{s.loopPerfectLabel}</span>
                  <input
                    type="checkbox"
                    checked={motion.loopPerfect}
                    onChange={(e) => setMotion((m) => ({ ...m, loopPerfect: e.target.checked }))}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.durationLabel}</span>
                    <span className="tabular-nums font-semibold" dir="ltr">{motion.durationSec}s</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    step={0.5}
                    value={motion.durationSec}
                    onChange={(e) => setMotion((m) => ({ ...m, durationSec: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.intensityLabel}</span>
                    <span className="tabular-nums font-semibold" dir="ltr">{motion.intensity.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.05}
                    value={motion.intensity}
                    onChange={(e) => setMotion((m) => ({ ...m, intensity: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.depthStrengthLabel}</span>
                    <span className="tabular-nums font-semibold" dir="ltr">{Math.round(motion.depthStrength * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.02}
                    max={0.28}
                    step={0.01}
                    value={motion.depthStrength}
                    onChange={(e) => setMotion((m) => ({ ...m, depthStrength: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.disocclusionLabel}</span>
                    <span className="tabular-nums" dir="ltr">{Math.round(motion.disocclusionFill * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={motion.disocclusionFill}
                    onChange={(e) => setMotion((m) => ({ ...m, disocclusionFill: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.edgeClampLabel}</span>
                    <span className="tabular-nums" dir="ltr">{Math.round(motion.edgeClamp * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={motion.edgeClamp}
                    onChange={(e) => setMotion((m) => ({ ...m, edgeClamp: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                {motion.preset === 'wigglegram' && (
                  <label className="block space-y-1">
                    <div className="flex justify-between">
                      <span>{s.wiggleViewsLabel}</span>
                      <span className="tabular-nums" dir="ltr">{motion.wiggleViews}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={4}
                      step={1}
                      value={motion.wiggleViews}
                      onChange={(e) => setMotion((m) => ({ ...m, wiggleViews: Number(e.target.value) }))}
                      className="w-full accent-teal-600"
                    />
                  </label>
                )}

                <div>
                  <div className="font-medium mb-1">{s.easingLabel}</div>
                  <div className="grid grid-cols-4 gap-1">
                    {easingList.map((es) => (
                      <button
                        key={es}
                        type="button"
                        onClick={() => setMotion((m) => ({ ...m, easing: es }))}
                        className={`py-1 rounded-lg border font-semibold cursor-pointer ${
                          motion.easing === es
                            ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                            : 'border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {s.easings[es]}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom Keyframe Editor */}
                <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{s.keyframesHeading} ({motion.keyframes.length})</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleAddKeyframe}
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 text-white px-2 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{s.addKeyframe}</span>
                      </button>
                      {motion.keyframes.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMotion((m) => ({ ...m, keyframes: m.keyframes.slice(0, -1) }))
                          }
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-white/15 p-1 text-rose-500 cursor-pointer"
                          title={s.removeKeyframe}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5" dir="ltr">
                    {motion.keyframes.map((kf) => (
                      <span
                        key={kf.id}
                        className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-[11px] tabular-nums font-mono"
                      >
                        {Math.round(kf.timeNorm * 100)}%
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'fx' && (
              <div className="space-y-3.5 text-xs">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="font-semibold">{s.rackFocusLabel}</span>
                  <input
                    type="checkbox"
                    checked={fx.rackFocusEnabled}
                    onChange={(e) => setFx((prev) => ({ ...prev, rackFocusEnabled: e.target.checked }))}
                    className="w-4 h-4 accent-teal-600"
                  />
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{s.clickToFocusHint}</p>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.apertureLabel}</span>
                    <span className="tabular-nums" dir="ltr">{Math.round(fx.aperture * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.aperture}
                    onChange={(e) => setFx((prev) => ({ ...prev, aperture: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.fogLabel}</span>
                    <span className="tabular-nums" dir="ltr">{Math.round(fx.fogDensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.fogDensity}
                    onChange={(e) => setFx((prev) => ({ ...prev, fogDensity: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="flex items-center justify-between gap-2">
                  <span>{s.fogColorLabel}</span>
                  <input
                    type="color"
                    value={fx.fogColorHex}
                    onChange={(e) => setFx((prev) => ({ ...prev, fogColorHex: e.target.value }))}
                    className="w-10 h-7 rounded cursor-pointer border-0"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.gradeLabel}</span>
                    <span className="tabular-nums" dir="ltr">{fx.depthGrade.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={fx.depthGrade}
                    onChange={(e) => setFx((prev) => ({ ...prev, depthGrade: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between">
                    <span>{s.lightRaysLabel}</span>
                    <span className="tabular-nums" dir="ltr">{Math.round(fx.lightRays * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={fx.lightRays}
                    onChange={(e) => setFx((prev) => ({ ...prev, lightRays: Number(e.target.value) }))}
                    className="w-full accent-teal-600"
                  />
                </label>
              </div>
            )}

            {activeTab === 'export' && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-1.5">
                  {exportFormatList.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setExportCfg((c) => ({ ...c, format: fmt }))}
                      className={`text-start px-3 py-2 rounded-xl font-semibold border transition-colors cursor-pointer ${
                        exportCfg.format === fmt
                          ? 'border-teal-500 bg-teal-500/15 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5'
                      }`}
                    >
                      {s.exportFormats[fmt]}
                    </button>
                  ))}
                </div>

                {(exportCfg.format === 'mp4' ||
                  exportCfg.format === 'webm' ||
                  exportCfg.format === 'gif' ||
                  exportCfg.format === 'webp') && (
                  <>
                    <div>
                      <div className="font-medium mb-1">{s.aspectLabel}</div>
                      <div className="grid grid-cols-4 gap-1.5" dir="ltr">
                        {aspectList.map((ar) => (
                          <button
                            key={ar}
                            type="button"
                            onClick={() => setExportCfg((c) => ({ ...c, aspect: ar }))}
                            className={`py-1.5 rounded-lg border font-semibold tabular-nums cursor-pointer ${
                              exportCfg.aspect === ar
                                ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                : 'border-slate-200 dark:border-white/10'
                            }`}
                          >
                            {ASPECT_DIMENSIONS[ar].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(exportCfg.format === 'mp4' || exportCfg.format === 'webm') && (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="space-y-1">
                          <span className="font-medium">{s.fpsLabel}</span>
                          <div className="grid grid-cols-2 gap-1" dir="ltr">
                            {([30, 60] as const).map((fps) => (
                              <button
                                key={fps}
                                type="button"
                                onClick={() => setExportCfg((c) => ({ ...c, fps }))}
                                className={`py-1.5 rounded-lg border font-semibold tabular-nums cursor-pointer ${
                                  exportCfg.fps === fps
                                    ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                    : 'border-slate-200 dark:border-white/10'
                                }`}
                              >
                                {fps}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <span className="font-medium">&nbsp;</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(['standard', 'high'] as const).map((q) => (
                              <button
                                key={q}
                                type="button"
                                onClick={() => setExportCfg((c) => ({ ...c, quality: q }))}
                                className={`py-1.5 rounded-lg border font-semibold cursor-pointer ${
                                  exportCfg.quality === q
                                    ? 'border-teal-500 bg-teal-500/15 text-teal-700 dark:text-teal-300'
                                    : 'border-slate-200 dark:border-white/10'
                                }`}
                              >
                                {q === 'standard' ? s.qualityStandard : s.qualityHigh}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {exportProgress !== null ? (
                  <div className="space-y-2 pt-2">
                    <div className="flex justify-between font-semibold">
                      <span>{s.exporting}</span>
                      <span className="tabular-nums" dir="ltr">{exportProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 transition-all"
                        style={{ width: `${exportProgress}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => exportAbortRef.current?.abort()}
                      className="w-full py-2 rounded-xl border border-rose-500/40 text-rose-600 dark:text-rose-300 font-semibold cursor-pointer"
                    >
                      {s.cancelBtn}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleExport()}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white py-2.5 px-4 text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{s.exportBtn}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Auto-Depth Local Model (~100 MB) Consent Dialog */}
      {showConsentModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            dir={isRTL ? 'rtl' : 'ltr'}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {s.consentTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {s.consentBody}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowConsentModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-sm font-medium cursor-pointer"
              >
                {s.consentCancel}
              </button>
              <button
                type="button"
                onClick={startAutoDepthInference}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold cursor-pointer"
              >
                {s.consentAccept}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
