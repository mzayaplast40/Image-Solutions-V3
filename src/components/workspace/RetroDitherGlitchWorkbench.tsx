import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eraser,
  Film,
  Image as ImageIcon,
  Layers,
  Paintbrush,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  Sliders,
  Sparkles,
  SplitSquareHorizontal,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { getRetroStudioStrings } from '../../i18n/retroStudioStrings.ts';
import {
  generateHalftoneSvg,
  processRetroCpuPipeline,
} from '../../lib/retroStudio/retroCpuPipeline.ts';
import {
  applyLookPreset,
  decodeRetroSettingsHash,
  DEFAULT_RETRO_SETTINGS,
  encodeRetroSettingsHash,
  randomizeRetroSettings,
  resolvePaletteColors,
  RETRO_LOOKS,
  RETRO_PALETTES,
} from '../../lib/retroStudio/retroLooksAndHash.ts';
import {
  computeSubjectEffectMask,
  paintRetroBrushMask,
  resolveAspectCanvasDimensions,
} from '../../lib/retroStudio/retroMaskUtils.ts';
import type {
  DitherAlgorithm,
  DitherPaletteId,
  HalftoneScreenMode,
  RetroAspectPreset,
  RetroLookId,
  RetroMaskTarget,
  RetroPipelineSettings,
  RetroWorkerRequest,
  RetroWorkerResponse,
} from '../../lib/retroStudio/retroTypes.ts';
import { RetroWebgl2Runner } from '../../lib/retroStudio/retroWebglPipeline.ts';

type ControlTab = 'dither' | 'halftone' | 'glitch' | 'riso';

interface LoadedImageSource {
  img: HTMLImageElement;
  objectUrl: string | null;
  naturalWidth: number;
  naturalHeight: number;
}

interface WorkingFrameBuffer {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

function buildBuiltinSampleDataUrl(): string {
  const w = 720;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Rich sunset synth-portrait backdrop with high dynamic contrast for dither/halftone/VHS
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#1E1B4B');
  bg.addColorStop(0.42, '#BE185D');
  bg.addColorStop(0.72, '#F97316');
  bg.addColorStop(1, '#FDE047');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Retro sun horizon lines
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  for (let y = 420; y < h; y += 22) {
    ctx.fillRect(0, y, w, 6);
  }

  // Stylized geometric subject bust
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.37, 118, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.82, 210, 175, 0, Math.PI, 0);
  ctx.fill();

  // Rim light halo & highlight visor
  ctx.strokeStyle = '#38BDF8';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.37, 134, -0.5, Math.PI + 0.5);
  ctx.stroke();

  const visorGrad = ctx.createLinearGradient(w * 0.36, h * 0.33, w * 0.64, h * 0.39);
  visorGrad.addColorStop(0, '#22D3EE');
  visorGrad.addColorStop(0.5, '#F8FAFC');
  visorGrad.addColorStop(1, '#EC4899');
  ctx.fillStyle = visorGrad;
  ctx.fillRect(w * 0.35, h * 0.33, w * 0.3, 42);

  return canvas.toDataURL('image/png');
}

function drawCoverImageToBuffer(
  img: HTMLImageElement,
  natW: number,
  natH: number,
  aspectPreset: RetroAspectPreset
): WorkingFrameBuffer {
  const { width, height } = resolveAspectCanvasDimensions(natW, natH, aspectPreset, 960);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      rgba: new Uint8ClampedArray(width * height * 4),
      width,
      height,
    };
  }

  const srcAspect = natW / Math.max(1, natH);
  const dstAspect = width / Math.max(1, height);
  let sx = 0;
  let sy = 0;
  let sw = natW;
  let sh = natH;
  if (srcAspect > dstAspect) {
    sw = natH * dstAspect;
    sx = (natW - sw) * 0.5;
  } else {
    sh = natW / dstAspect;
    sy = (natH - sh) * 0.5;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height);
  return {
    rgba: data.data,
    width,
    height,
  };
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const SAMPLE_HEX_INPUT_FALLBACK = '#22D3EE';

export function RetroDitherGlitchWorkbench() {
  const { lang } = useApp();
  const s = getRetroStudioStrings(lang);
  const isRtl = lang === 'ar' || lang === 'ur';

  const [settings, setSettings] = useState<RetroPipelineSettings>(() => {
    if (typeof window !== 'undefined' && window.location.hash) {
      const decoded = decodeRetroSettingsHash(window.location.hash);
      if (decoded) return decoded;
    }
    return DEFAULT_RETRO_SETTINGS;
  });

  const [activeTab, setActiveTab] = useState<ControlTab>('dither');
  const [animateLoop, setAnimateLoop] = useState<boolean>(true);
  const [compareSplitPct, setCompareSplitPct] = useState<number>(0); // 0 = full After; >0 shows Before left | After right
  const [brushMode, setBrushMode] = useState<'apply' | 'erase'>('apply');
  const [brushRadius, setBrushRadius] = useState<number>(28);
  const [newCustomHex, setNewCustomHex] = useState<string>(SAMPLE_HEX_INPUT_FALLBACK);
  const [urlCopied, setUrlCopied] = useState<boolean>(false);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [isRecordingWebm, setIsRecordingWebm] = useState<boolean>(false);
  const [webglActive, setWebglActive] = useState<boolean>(false);
  const [workerMs, setWorkerMs] = useState<number | null>(null);
  const [brushVersion, setBrushVersion] = useState<number>(0);

  const [sourceImg, setSourceImg] = useState<LoadedImageSource | null>(null);
  const [workingBuf, setWorkingBuf] = useState<WorkingFrameBuffer | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cpuCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const glRunnerRef = useRef<RetroWebgl2Runner | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const workerReqIdRef = useRef<number>(0);

  // Holds the latest CPU-processed RGBA frame fed into WebGL2 or 2D fallback
  const cpuProcessedRef = useRef<{
    rgba: Uint8ClampedArray;
    width: number;
    height: number;
  } | null>(null);

  const subjectMaskCacheRef = useRef<{
    key: string;
    alpha: Uint8ClampedArray;
  } | null>(null);
  const brushMaskRef = useRef<{
    width: number;
    height: number;
    alpha: Uint8ClampedArray;
  } | null>(null);
  const isPaintingRef = useRef<boolean>(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  // Load an image file or dataURL safely
  const loadImageUrl = useCallback((src: string, isObjectUrl: boolean) => {
    const img = new Image();
    img.onload = () => {
      setSourceImg((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return {
          img,
          objectUrl: isObjectUrl ? src : null,
          naturalWidth: img.naturalWidth || 720,
          naturalHeight: img.naturalHeight || 720,
        };
      });
    };
    img.src = src;
  }, []);

  const loadSampleImage = useCallback(() => {
    const url = buildBuiltinSampleDataUrl();
    if (url) loadImageUrl(url, false);
  }, [loadImageUrl]);

  // Load built-in sample immediately on mount for zero-friction preview
  useEffect(() => {
    loadSampleImage();
    return () => {
      setSourceImg((prev) => {
        if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
        return null;
      });
    };
  }, [loadSampleImage]);

  const handleFilePicked = useCallback(
    (file: File | null | undefined) => {
      if (!file || !file.type.startsWith('image/')) return;
      const objUrl = URL.createObjectURL(file);
      loadImageUrl(objUrl, true);
    },
    [loadImageUrl]
  );

  // Global paste support (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            handleFilePicked(blob);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFilePicked]);

  // Rebuild working buffer whenever sourceImg or aspectPreset changes
  useEffect(() => {
    if (!sourceImg) return;
    const buf = drawCoverImageToBuffer(
      sourceImg.img,
      sourceImg.naturalWidth,
      sourceImg.naturalHeight,
      settings.aspectPreset
    );
    subjectMaskCacheRef.current = null;
    // Reset or resize brush mask cleanly to match canvas dimensions
    const freshMask = new Uint8ClampedArray(buf.width * buf.height);
    freshMask.fill(255);
    brushMaskRef.current = { width: buf.width, height: buf.height, alpha: freshMask };
    setWorkingBuf(buf);

    // Draw "Before" reference canvas
    const origCanvas = origCanvasRef.current;
    if (origCanvas) {
      origCanvas.width = buf.width;
      origCanvas.height = buf.height;
      const ctx = origCanvas.getContext('2d');
      if (ctx) {
        const imgData = new ImageData(
          new Uint8ClampedArray(buf.rgba),
          buf.width,
          buf.height
        );
        ctx.putImageData(imgData, 0, 0);
      }
    }
  }, [sourceImg, settings.aspectPreset]);

  // Compute active mask buffer (full = null, AI subject/bg, or brush)
  const getActiveMaskAlpha = useCallback(
    (buf: WorkingFrameBuffer, target: RetroMaskTarget): Uint8ClampedArray | null => {
      if (target === 'full') return null;
      if (target === 'brush-mask') {
        if (
          brushMaskRef.current &&
          brushMaskRef.current.width === buf.width &&
          brushMaskRef.current.height === buf.height
        ) {
          return brushMaskRef.current.alpha;
        }
        return null;
      }
      const key = `${buf.width}x${buf.height}:${target}`;
      if (subjectMaskCacheRef.current && subjectMaskCacheRef.current.key === key) {
        return subjectMaskCacheRef.current.alpha;
      }
      const alpha = computeSubjectEffectMask(
        buf.rgba,
        buf.width,
        buf.height,
        target === 'background-only'
      );
      subjectMaskCacheRef.current = { key, alpha };
      return alpha;
    },
    []
  );

  // Initialize WebGL2 runner + Web Worker cleanly with full disposal on unmount
  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    let runner: RetroWebgl2Runner | null = null;
    if (glCanvas) {
      runner = new RetroWebgl2Runner(glCanvas, (lost) => {
        setWebglActive(!lost && Boolean(runner?.isAvailable()));
      });
      glRunnerRef.current = runner;
      setWebglActive(runner.isAvailable());
    }

    const worker = new Worker(
      new URL('../../lib/retroStudio/retroStudio.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    return () => {
      worker.terminate();
      workerRef.current = null;
      runner?.dispose();
      glRunnerRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  // Effective settings passed to CPU worker vs WebGL2 GPU shader
  const shouldUseGpuOverlay = useMemo(
    () => webglActive && settings.maskTarget === 'full' && settings.glitch.enabled,
    [webglActive, settings.maskTarget, settings.glitch.enabled]
  );

  // Dispatch CPU pipeline to Worker whenever workingBuf, settings, or brush mask changes
  useEffect(() => {
    if (!workingBuf || !workerRef.current) return;
    const worker = workerRef.current;
    const reqId = ++workerReqIdRef.current;

    // When WebGL2 handles real-time animated glitch/CRT/VHS shaders, let CPU only run JPEG 8x8 artifact
    // from the glitch block (if > 0) so shader effects aren't doubled or flattened statically.
    const cpuSettings: RetroPipelineSettings = shouldUseGpuOverlay
      ? {
          ...settings,
          intensity: settings.intensity,
          glitch: {
            ...settings.glitch,
            enabled: settings.glitch.jpegArtifact > 0,
            rgbShiftPx: 0,
            scanlineDisplacement: 0,
            blockShift: 0,
            vhsTracking: 0,
            crtCurvature: 0,
            bloom: 0,
            grain: 0,
          },
        }
      : settings;

    const rgbaCopy = new Uint8ClampedArray(workingBuf.rgba);
    const maskAlpha = getActiveMaskAlpha(workingBuf, settings.maskTarget);
    const maskCopy = maskAlpha ? new Uint8ClampedArray(maskAlpha) : null;

    const handleMsg = (event: MessageEvent<RetroWorkerResponse>) => {
      const msg = event.data;
      if (msg.id !== workerReqIdRef.current) return;
      if (msg.type === 'FRAME_RESULT') {
        const outRgba = new Uint8ClampedArray(msg.rgbaBuffer);
        cpuProcessedRef.current = {
          rgba: outRgba,
          width: workingBuf.width,
          height: workingBuf.height,
        };
        setWorkerMs(msg.elapsedMs);

        // Always update 2D canvas immediately if WebGL2 isn't driving display
        if (!webglActive) {
          const c2d = cpuCanvasRef.current;
          if (c2d) {
            if (c2d.width !== workingBuf.width || c2d.height !== workingBuf.height) {
              c2d.width = workingBuf.width;
              c2d.height = workingBuf.height;
            }
            const ctx = c2d.getContext('2d');
            if (ctx) {
              ctx.putImageData(
                new ImageData(outRgba, workingBuf.width, workingBuf.height),
                0,
                0
              );
            }
          }
        } else if (glRunnerRef.current) {
          glRunnerRef.current.renderRgbaFrame(
            outRgba,
            workingBuf.width,
            workingBuf.height,
            settings,
            0,
            shouldUseGpuOverlay
          );
        }
      }
    };

    worker.onmessage = handleMsg;
    const req: RetroWorkerRequest = {
      id: reqId,
      type: 'PROCESS_FRAME',
      payload: {
        width: workingBuf.width,
        height: workingBuf.height,
        rgbaBuffer: rgbaCopy.buffer,
        maskAlphaBuffer: maskCopy ? maskCopy.buffer : null,
        settings: cpuSettings,
        timeSec: 0,
      },
    };
    const transfers: Transferable[] = [rgbaCopy.buffer];
    if (maskCopy) transfers.push(maskCopy.buffer);
    worker.postMessage(req, transfers);
  }, [workingBuf, settings, brushVersion, shouldUseGpuOverlay, webglActive, getActiveMaskAlpha]);

  // 60fps rAF loop for WebGL2 animated glitch / VHS / CRT preview
  useEffect(() => {
    if (!animateLoop || !webglActive) return;
    let rafId = 0;
    const startMs = performance.now();

    const tick = (now: number) => {
      const runner = glRunnerRef.current;
      const frame = cpuProcessedRef.current;
      if (runner && frame && runner.isAvailable()) {
        const timeSec = (now - startMs) / 1000;
        runner.renderRgbaFrame(
          frame.rgba,
          frame.width,
          frame.height,
          settings,
          timeSec,
          shouldUseGpuOverlay
        );
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animateLoop, webglActive, settings, shouldUseGpuOverlay]);

  // Paint brush mask handler
  const handleCanvasPointerPaint = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (settings.maskTarget !== 'brush-mask' || !workingBuf || !brushMaskRef.current) return;
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const cx = ((e.clientX - rect.left) / rect.width) * workingBuf.width;
      const cy = ((e.clientY - rect.top) / rect.height) * workingBuf.height;
      paintRetroBrushMask(
        brushMaskRef.current.alpha,
        workingBuf.width,
        workingBuf.height,
        cx,
        cy,
        brushRadius,
        brushMode === 'apply'
      );
      setBrushVersion((v) => v + 1);
    },
    [settings.maskTarget, workingBuf, brushRadius, brushMode]
  );

  // One-click Looks, Randomize seed, URL Share
  const handleSelectLook = (lookId: Exclude<RetroLookId, 'custom'>) => {
    setSettings((prev) => applyLookPreset(lookId, prev.seed, prev));
  };

  const handleRandomize = () => {
    const nextSeed = Math.floor(Math.random() * 999999) + 1;
    setSettings((prev) => randomizeRetroSettings(nextSeed, prev));
  };

  const handleCopyShareUrl = async () => {
    const hash = `#${encodeRetroSettingsHash(settings)}`;
    window.history.replaceState(null, '', hash);
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // Clipboard fallback ignored silently if disallowed
    }
    setUrlCopied(true);
    setTimeout(() => setUrlCopied(false), 1800);
  };

  const updateSettings = (updater: (prev: RetroPipelineSettings) => RetroPipelineSettings) => {
    setSettings((prev) => ({
      ...updater(prev),
      lookId: 'custom',
    }));
  };

  // Export helpers
  const renderExportCanvas = useCallback(
    (forceTransparentPaper: boolean): HTMLCanvasElement | null => {
      if (!workingBuf) return null;

      // Fast pixel-accurate path if WebGL2 holds the exact rendered frame and we don't need forced transparent halftone paper
      if (
        !forceTransparentPaper &&
        webglActive &&
        glCanvasRef.current &&
        settings.maskTarget === 'full'
      ) {
        const out = document.createElement('canvas');
        out.width = workingBuf.width;
        out.height = workingBuf.height;
        const ctx = out.getContext('2d');
        if (ctx) {
          ctx.drawImage(glCanvasRef.current, 0, 0);
          return out;
        }
      }

      const exportSettings: RetroPipelineSettings = forceTransparentPaper
        ? {
            ...settings,
            halftone: {
              ...settings.halftone,
              transparentPaper: true,
            },
          }
        : settings;

      const maskAlpha = getActiveMaskAlpha(workingBuf, exportSettings.maskTarget);
      const rgba = processRetroCpuPipeline(
        workingBuf.rgba,
        workingBuf.width,
        workingBuf.height,
        exportSettings,
        maskAlpha,
        0
      );

      const out = document.createElement('canvas');
      out.width = workingBuf.width;
      out.height = workingBuf.height;
      const ctx = out.getContext('2d');
      if (!ctx) return null;
      ctx.putImageData(new ImageData(rgba, workingBuf.width, workingBuf.height), 0, 0);
      return out;
    },
    [workingBuf, webglActive, settings, getActiveMaskAlpha]
  );

  const handleExportRaster = (mime: 'image/png' | 'image/jpeg' | 'image/webp', transparent: boolean) => {
    const canvas = renderExportCanvas(transparent);
    if (!canvas) return;
    const ext = mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp';
    canvas.toBlob(
      (blob) => {
        if (blob) downloadBlob(blob, `retro-studio-${settings.seed}.${ext}`);
      },
      mime,
      mime === 'image/png' ? undefined : 0.92
    );
  };

  const handleExportSvgHalftone = () => {
    if (!workingBuf) return;
    const svg = generateHalftoneSvg(
      workingBuf.rgba,
      workingBuf.width,
      workingBuf.height,
      settings.halftone
    );
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, `retro-halftone-${settings.seed}.svg`);
  };

  const handleExportWebmLoop = () => {
    const sourceCanvas = webglActive ? glCanvasRef.current : cpuCanvasRef.current;
    if (!sourceCanvas || isRecordingWebm) return;
    if (typeof sourceCanvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      return;
    }

    const wasAnimating = animateLoop;
    setAnimateLoop(true);
    setIsRecordingWebm(true);

    const stream = sourceCanvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 4_500_000,
    });
    mediaRecorderRef.current = recorder;

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      downloadBlob(blob, `retro-loop-${settings.seed}.webm`);
      setIsRecordingWebm(false);
      if (!wasAnimating) setAnimateLoop(false);
      stream.getTracks().forEach((t) => t.stop());
    };

    recorder.start(100);
    setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, 3000);
  };

  const activePaletteColors = useMemo(
    () => resolvePaletteColors(settings.dither.paletteId, settings.dither.customPalette),
    [settings.dither.paletteId, settings.dither.customPalette]
  );

  const canvasAspectStyle = useMemo(() => {
    if (!workingBuf) return { aspectRatio: '1 / 1' };
    return { aspectRatio: `${workingBuf.width} / ${workingBuf.height}` };
  }, [workingBuf]);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex flex-col gap-4 w-full text-[var(--text-primary)]"
    >
      {/* Top Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-fuchsia-500 to-cyan-500 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--text-secondary)] truncate">
              {s.toolbarSummary}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] tabular-nums">
              <span>{webglActive ? s.gpuActiveLabel : s.workerActiveLabel}</span>
              {workingBuf && (
                <span>
                  {workingBuf.width}×{workingBuf.height}px
                </span>
              )}
              {workerMs !== null && <span>{workerMs} ms</span>}
              <span>#{settings.seed}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleFilePicked(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{s.changeImage}</span>
          </button>
          <button
            type="button"
            onClick={loadSampleImage}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] transition"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>{s.loadSample}</span>
          </button>
          <button
            type="button"
            onClick={handleRandomize}
            className="inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300 px-3 py-2 text-xs font-semibold hover:bg-fuchsia-500/20 transition"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>{s.randomizeBtn}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyShareUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold hover:bg-[var(--bg-hover)] transition"
          >
            {urlCopied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Share2 className="h-3.5 w-3.5" />}
            <span>{urlCopied ? s.urlCopied : s.copyShareUrl}</span>
          </button>
        </div>
      </div>

      {/* Main Split Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Center: Live Canvas Stage + Looks Gallery */}
        <div className="xl:col-span-7 flex flex-col gap-4">
          {/* Interactive Preview Canvas Stage */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingOver(true);
            }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              handleFilePicked(e.dataTransfer.files?.[0]);
            }}
            className={`relative flex flex-col items-center justify-center rounded-2xl border p-4 transition ${
              isDraggingOver
                ? 'border-fuchsia-500 bg-fuchsia-500/10'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            {/* Stage Top Micro-Toolbar: Aspect Ratios & Loop Play/Pause */}
            <div className="mb-3 flex flex-wrap w-full items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-[var(--text-muted)] me-1">
                  {s.aspectLabel}:
                </span>
                {(['original', '1:1', '4:5', '9:16'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({ ...prev, aspectPreset: preset }))
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                      settings.aspectPreset === preset
                        ? 'bg-[var(--accent-primary)] text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {preset === 'original' ? s.aspectOriginal : preset}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setAnimateLoop((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  animateLoop
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {animateLoop ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{s.animateLoopToggle}</span>
              </button>
            </div>

            {/* Dual-Canvas Stacked Viewport + Before/After Wipe + Brush Painting */}
            <div
              onPointerDown={(e) => {
                if (settings.maskTarget === 'brush-mask') {
                  isPaintingRef.current = true;
                  handleCanvasPointerPaint(e);
                }
              }}
              onPointerMove={(e) => {
                if (isPaintingRef.current && settings.maskTarget === 'brush-mask') {
                  handleCanvasPointerPaint(e);
                }
              }}
              onPointerUp={() => {
                isPaintingRef.current = false;
              }}
              onPointerLeave={() => {
                isPaintingRef.current = false;
              }}
              style={canvasAspectStyle}
              className={`relative w-full max-h-[62vh] max-w-[780px] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0B0F1A] select-none ${
                settings.maskTarget === 'brush-mask' ? 'cursor-crosshair' : ''
              }`}
            >
              {/* Checkerboard under-layer for Transparent Halftone Paper previews */}
              <div
                aria-hidden="true"
                className="absolute inset-0 opacity-20"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #334155 25%, transparent 25%), linear-gradient(-45deg, #334155 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #334155 75%), linear-gradient(-45deg, transparent 75%, #334155 75%)',
                  backgroundSize: '16px 16px',
                  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
                }}
              />

              {/* Original ("Before") Canvas */}
              <canvas
                ref={origCanvasRef}
                className="absolute inset-0 h-full w-full object-contain"
              />

              {/* WebGL2 Processed Canvas */}
              <canvas
                ref={glCanvasRef}
                style={{
                  clipPath: `inset(0 0 0 ${compareSplitPct}%)`,
                }}
                className={`absolute inset-0 h-full w-full object-contain ${
                  webglActive ? 'block' : 'hidden'
                }`}
              />

              {/* CPU 2D Fallback Canvas */}
              <canvas
                ref={cpuCanvasRef}
                style={{
                  clipPath: `inset(0 0 0 ${compareSplitPct}%)`,
                }}
                className={`absolute inset-0 h-full w-full object-contain ${
                  webglActive ? 'hidden' : 'block'
                }`}
              />

              {/* Before / After Wipe Divider */}
              {compareSplitPct > 0 && compareSplitPct < 100 && (
                <div
                  style={{ left: `${compareSplitPct}%` }}
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.85)]"
                >
                  <span className="absolute top-3 right-2 rounded bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {s.compareBefore}
                  </span>
                  <span className="absolute top-3 left-2 rounded bg-fuchsia-600/90 px-2 py-0.5 text-[11px] font-semibold text-white">
                    {s.compareAfter}
                  </span>
                </div>
              )}
            </div>

            {/* Stage Bottom Controls: Before/After Split & Master Intensity */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                <SplitSquareHorizontal className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <span className="text-xs font-medium whitespace-nowrap">
                  {s.compareBefore} / {s.compareAfter}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={compareSplitPct}
                  onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                  className="w-full accent-fuchsia-500"
                />
                <span className="w-9 text-end text-xs tabular-nums text-[var(--text-muted)]">
                  {compareSplitPct}%
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                <Sliders className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                <span className="text-xs font-medium whitespace-nowrap">
                  {s.intensityLabel}
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.intensity}
                  onChange={(e) =>
                    setSettings((prev) => ({ ...prev, intensity: Number(e.target.value) }))
                  }
                  className="w-full accent-cyan-500"
                />
                <span className="w-9 text-end text-xs tabular-nums text-[var(--text-muted)]">
                  {settings.intensity}%
                </span>
              </div>
            </div>

            <p className="mt-2 text-[11px] text-[var(--text-muted)] text-center">
              {s.dropTitle} — {s.dropSubtitle}
            </p>
          </div>

          {/* One-Click Looks Gallery */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-fuchsia-500" />
                <span>{s.looksTitle}</span>
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {RETRO_LOOKS.map((look) => {
                const isSelected = settings.lookId === look.id;
                return (
                  <button
                    key={look.id}
                    type="button"
                    onClick={() => handleSelectLook(look.id)}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-start transition ${
                      isSelected
                        ? 'border-fuchsia-500 bg-fuchsia-500/15 shadow-sm'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span
                      className="h-2.5 w-full rounded-full"
                      style={{ backgroundColor: look.accentHex }}
                    />
                    <span className="text-xs font-bold leading-tight">
                      {isRtl ? look.nameAr : look.nameEn}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Layer Masks Bar (Full / Subject AI / Background AI / Paint Brush) */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-sm font-bold flex items-center gap-2">
                <Layers className="h-4 w-4 text-cyan-500" />
                <span>{s.maskTitle}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['full', s.maskFull],
                    ['subject-only', s.maskSubject],
                    ['background-only', s.maskBg],
                    ['brush-mask', s.maskBrush],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({ ...prev, maskTarget: id }))
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      settings.maskTarget === id
                        ? 'bg-cyan-600 text-white'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {settings.maskTarget === 'brush-mask' && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setBrushMode('apply')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    brushMode === 'apply'
                      ? 'bg-fuchsia-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <Paintbrush className="h-3.5 w-3.5" />
                  <span>{s.brushApply}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBrushMode('erase')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                    brushMode === 'erase'
                      ? 'bg-amber-600 text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                  }`}
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>{s.brushClear}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (brushMaskRef.current) {
                      brushMaskRef.current.alpha.fill(0);
                      setBrushVersion((v) => v + 1);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--bg-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{s.brushReset}</span>
                </button>

                <div className="flex items-center gap-2 ms-auto">
                  <span className="text-xs text-[var(--text-muted)]">{s.brushSize}</span>
                  <input
                    type="range"
                    min={8}
                    max={90}
                    value={brushRadius}
                    onChange={(e) => setBrushRadius(Number(e.target.value))}
                    className="w-24 accent-cyan-500"
                  />
                  <span className="text-xs tabular-nums w-8">{brushRadius}px</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: 4-Tab Stackable Pipeline Controls + Instant Exports */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
            {/* 4 Control Tabs */}
            <div className="grid grid-cols-4 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 gap-1">
              {(
                [
                  ['dither', s.tabDither],
                  ['halftone', s.tabHalftone],
                  ['glitch', s.tabGlitch],
                  ['riso', s.tabRisoExport],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setActiveTab(tabId)}
                  className={`rounded-xl py-2 px-2 text-xs font-bold transition truncate ${
                    activeTab === tabId
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="p-4 flex flex-col gap-4">
              {/* TAB 1: DITHER & PALETTES */}
              {activeTab === 'dither' && (
                <>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-sm font-bold">{s.ditherEnable}</span>
                    <input
                      type="checkbox"
                      checked={settings.dither.enabled}
                      onChange={(e) =>
                        updateSettings((p) => ({
                          ...p,
                          dither: { ...p.dither, enabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>

                  <div>
                    <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                      {s.ditherAlgorithm}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          ['floyd-steinberg', 'Floyd-Steinberg'],
                          ['atkinson', 'Atkinson'],
                          ['bayer-2', 'Bayer 2×2'],
                          ['bayer-4', 'Bayer 4×4'],
                          ['bayer-8', 'Bayer 8×8'],
                          ['blue-noise', 'Blue Noise'],
                        ] as ReadonlyArray<[DitherAlgorithm, string]>
                      ).map(([alg, label]) => (
                        <button
                          key={alg}
                          type="button"
                          onClick={() =>
                            updateSettings((p) => ({
                              ...p,
                              dither: { ...p.dither, enabled: true, algorithm: alg },
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                            settings.dither.algorithm === alg
                              ? 'border-fuchsia-500 bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                      {s.ditherPalette}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {RETRO_PALETTES.map((pal) => (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={() =>
                            updateSettings((p) => ({
                              ...p,
                              dither: {
                                ...p.dither,
                                enabled: true,
                                paletteId: pal.id,
                              },
                            }))
                          }
                          className={`flex flex-col gap-1 rounded-lg border p-2 text-start transition ${
                            settings.dither.paletteId === pal.id
                              ? 'border-cyan-500 bg-cyan-500/15'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          <span className="text-xs font-semibold truncate">
                            {isRtl ? pal.nameAr : pal.nameEn}
                          </span>
                          <div className="flex gap-0.5">
                            {pal.colors.slice(0, 8).map((hex) => (
                              <span
                                key={hex}
                                className="h-2.5 flex-1 rounded-sm"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSettings((p) => ({
                            ...p,
                            dither: {
                              ...p.dither,
                              enabled: true,
                              paletteId: 'custom' as DitherPaletteId,
                            },
                          }))
                        }
                        className={`flex flex-col justify-center rounded-lg border p-2 text-start transition ${
                          settings.dither.paletteId === 'custom'
                            ? 'border-cyan-500 bg-cyan-500/15'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <span className="text-xs font-semibold">Custom (≤16)</span>
                      </button>
                    </div>
                  </div>

                  {settings.dither.paletteId === 'custom' && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 flex flex-col gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {activePaletteColors.map((hex, i) => (
                          <button
                            key={`${hex}-${i}`}
                            type="button"
                            title={hex}
                            onClick={() => {
                              if (activePaletteColors.length <= 2) return;
                              updateSettings((p) => ({
                                ...p,
                                dither: {
                                  ...p.dither,
                                  customPalette: p.dither.customPalette.filter(
                                    (_, idx) => idx !== i
                                  ),
                                },
                              }));
                            }}
                            className="h-6 w-6 rounded-md border border-white/25 shadow-sm"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {settings.dither.customPalette.length < 16 && (
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={newCustomHex}
                            onChange={(e) => setNewCustomHex(e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSettings((p) => ({
                                ...p,
                                dither: {
                                  ...p.dither,
                                  customPalette: [
                                    ...p.dither.customPalette,
                                    newCustomHex,
                                  ].slice(0, 16),
                                },
                              }))
                            }
                            className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            + {s.customPaletteAdd}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <SliderRow
                    label={s.ditherStrength}
                    value={settings.dither.strength}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        dither: { ...p.dither, strength: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.ditherContrast}
                    value={settings.dither.contrast}
                    min={-50}
                    max={50}
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        dither: { ...p.dither, contrast: v },
                      }))
                    }
                  />
                </>
              )}

              {/* TAB 2: HALFTONE + SVG */}
              {activeTab === 'halftone' && (
                <>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-sm font-bold">{s.halftoneEnable}</span>
                    <input
                      type="checkbox"
                      checked={settings.halftone.enabled}
                      onChange={(e) =>
                        updateSettings((p) => ({
                          ...p,
                          halftone: { ...p.halftone, enabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>

                  <div>
                    <div className="text-xs font-semibold text-[var(--text-muted)] mb-1.5">
                      {s.halftoneMode}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          ['newspaper-dots', s.modeNewspaper],
                          ['line-screen', s.modeLine],
                          ['cmyk-dots', s.modeCmyk],
                          ['diamond-dots', s.modeDiamond],
                        ] as ReadonlyArray<[HalftoneScreenMode, string]>
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() =>
                            updateSettings((p) => ({
                              ...p,
                              halftone: { ...p.halftone, enabled: true, screenMode: mode },
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition ${
                            settings.halftone.screenMode === mode
                              ? 'border-fuchsia-500 bg-fuchsia-500/15'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label={s.halftoneFreq}
                    value={settings.halftone.frequency}
                    min={4}
                    max={28}
                    unit="px"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        halftone: { ...p.halftone, enabled: true, frequency: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.halftoneAngle}
                    value={settings.halftone.angleDeg}
                    min={0}
                    max={90}
                    unit="°"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        halftone: { ...p.halftone, enabled: true, angleDeg: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.halftoneGain}
                    value={Math.round(settings.halftone.dotGain * 100)}
                    min={40}
                    max={140}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        halftone: { ...p.halftone, enabled: true, dotGain: v / 100 },
                      }))
                    }
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold">
                      <span>{s.inkColor}</span>
                      <input
                        type="color"
                        value={settings.halftone.inkColor}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            halftone: { ...p.halftone, inkColor: e.target.value },
                          }))
                        }
                        className="h-6 w-8 cursor-pointer bg-transparent"
                      />
                    </label>
                    <label className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold">
                      <span>{s.paperColor}</span>
                      <input
                        type="color"
                        value={settings.halftone.paperColor}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            halftone: { ...p.halftone, paperColor: e.target.value },
                          }))
                        }
                        className="h-6 w-8 cursor-pointer bg-transparent"
                      />
                    </label>
                  </div>

                  <label className="flex items-center justify-between cursor-pointer rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                    <span className="text-xs font-semibold">{s.halftoneTransparent}</span>
                    <input
                      type="checkbox"
                      checked={settings.halftone.transparentPaper}
                      onChange={(e) =>
                        updateSettings((p) => ({
                          ...p,
                          halftone: {
                            ...p.halftone,
                            transparentPaper: e.target.checked,
                          },
                        }))
                      }
                      className="h-4 w-4 accent-cyan-500"
                    />
                  </label>
                </>
              )}

              {/* TAB 3: GLITCH / VHS / CRT */}
              {activeTab === 'glitch' && (
                <>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-sm font-bold">{s.glitchEnable}</span>
                    <input
                      type="checkbox"
                      checked={settings.glitch.enabled}
                      onChange={(e) =>
                        updateSettings((p) => ({
                          ...p,
                          glitch: { ...p.glitch, enabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>

                  <SliderRow
                    label={s.rgbShift}
                    value={settings.glitch.rgbShiftPx}
                    min={0}
                    max={40}
                    unit="px"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, rgbShiftPx: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.scanlineDisp}
                    value={settings.glitch.scanlineDisplacement}
                    min={0}
                    max={40}
                    unit="px"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, scanlineDisplacement: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.blockShift}
                    value={settings.glitch.blockShift}
                    min={0}
                    max={40}
                    unit="px"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, blockShift: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.jpegArtifact}
                    value={settings.glitch.jpegArtifact}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, jpegArtifact: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.vhsTracking}
                    value={settings.glitch.vhsTracking}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, vhsTracking: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.crtCurvature}
                    value={settings.glitch.crtCurvature}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, crtCurvature: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.bloomLabel}
                    value={settings.glitch.bloom}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, bloom: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.grainLabel}
                    value={settings.glitch.grain}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        glitch: { ...p.glitch, enabled: true, grain: v },
                      }))
                    }
                  />
                </>
              )}

              {/* TAB 4: RISOGRAPH + EXPORTS */}
              {activeTab === 'riso' && (
                <>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-sm font-bold">{s.risoEnable}</span>
                    <input
                      type="checkbox"
                      checked={settings.riso.enabled}
                      onChange={(e) =>
                        updateSettings((p) => ({
                          ...p,
                          riso: { ...p.riso, enabled: e.target.checked },
                        }))
                      }
                      className="h-4 w-4 accent-fuchsia-500"
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="flex flex-col gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[11px] font-semibold">
                      <span className="truncate">{s.risoInk1}</span>
                      <input
                        type="color"
                        value={settings.riso.ink1Hex}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            riso: { ...p.riso, enabled: true, ink1Hex: e.target.value },
                          }))
                        }
                        className="h-7 w-full cursor-pointer bg-transparent"
                      />
                    </label>
                    <label className="flex flex-col gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[11px] font-semibold">
                      <span className="truncate">{s.risoInk2}</span>
                      <input
                        type="color"
                        value={settings.riso.ink2Hex}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            riso: { ...p.riso, enabled: true, ink2Hex: e.target.value },
                          }))
                        }
                        className="h-7 w-full cursor-pointer bg-transparent"
                      />
                    </label>
                    <label className="flex flex-col gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[11px] font-semibold">
                      <span className="truncate">{s.paperColor}</span>
                      <input
                        type="color"
                        value={settings.riso.paperHex}
                        onChange={(e) =>
                          updateSettings((p) => ({
                            ...p,
                            riso: { ...p.riso, enabled: true, paperHex: e.target.value },
                          }))
                        }
                        className="h-7 w-full cursor-pointer bg-transparent"
                      />
                    </label>
                  </div>

                  <SliderRow
                    label={s.risoMisreg}
                    value={settings.riso.misregistrationPx}
                    min={0}
                    max={16}
                    unit="px"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        riso: { ...p.riso, enabled: true, misregistrationPx: v },
                      }))
                    }
                  />
                  <SliderRow
                    label={s.risoGrain}
                    value={settings.riso.risoGrain}
                    min={0}
                    max={100}
                    unit="%"
                    onChange={(v) =>
                      updateSettings((p) => ({
                        ...p,
                        riso: { ...p.riso, enabled: true, risoGrain: v },
                      }))
                    }
                  />
                </>
              )}
            </div>
          </div>

          {/* Dedicated Export Action Deck (Always 1-click accessible) */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleExportRaster('image/png', false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 py-2.5 text-xs font-bold text-white hover:opacity-95 transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{s.exportPng}</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportRaster('image/png', true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-bold hover:bg-[var(--bg-hover)] transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{s.exportTransparentPng}</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportRaster('image/jpeg', false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-bold hover:bg-[var(--bg-hover)] transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{s.exportJpg}</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportRaster('image/webp', false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-bold hover:bg-[var(--bg-hover)] transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{s.exportWebp}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportSvgHalftone}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300 px-3 py-2.5 text-xs font-bold hover:bg-fuchsia-500/20 transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{s.exportSvgHalftone}</span>
              </button>
              <button
                type="button"
                disabled={isRecordingWebm}
                onClick={handleExportWebmLoop}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300 px-3 py-2.5 text-xs font-bold hover:bg-cyan-500/20 disabled:opacity-60 transition"
              >
                <Film className="h-3.5 w-3.5" />
                <span>{isRecordingWebm ? s.recordingWebm : s.exportWebmLoop}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
}

function SliderRow({ label, value, min, max, unit = '', onChange }: SliderRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--text-secondary)]">{label}</span>
        <span className="tabular-nums font-mono text-[var(--text-muted)]">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-fuchsia-500"
      />
    </div>
  );
}
