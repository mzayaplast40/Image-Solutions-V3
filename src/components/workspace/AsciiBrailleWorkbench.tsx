import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Palette,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { getAsciiBrailleStrings } from '../../i18n/asciiBrailleStrings.ts';
import {
  buildEmojiOklabPalette,
  convertRgbaToAsciiArt,
  sortCustomCharactersByDensity,
} from '../../lib/asciiBraille/asciiEngine.ts';
import {
  autoFitColsForCharLimit,
  buildAnimatedAsciiHtml,
  buildAsciiSvgExport,
  buildColoredHtmlExport,
  CHAT_FIT_PRESETS,
  renderAsciiArtToPngCanvas,
  renderTextBannerToImageData,
  sanitizeStrictLtrText,
  TERMINAL_LOOKS,
} from '../../lib/asciiBraille/asciiExports.ts';
import {
  DEFAULT_ASCII_SETTINGS,
  type AsciiArtMode,
  type AsciiArtOutput,
  type AsciiColorMode,
  type AsciiConversionSettings,
  type AsciiTerminalLook,
  type AsciiWorkerRequest,
  type AsciiWorkerResponse,
  type BrailleDitherMode,
  type ChatFitPresetId,
} from '../../lib/asciiBraille/asciiTypes.ts';

type ControlTab = 'modes' | 'presets' | 'looks' | 'export';
type SourceInputKind = 'image' | 'text' | 'webcam';

interface SourceBufferState {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  previewUrl: string | null;
  fileMime: string;
  gifFile: File | null;
}

function buildBuiltinSampleRgba(): SourceBufferState {
  const w = 360;
  const h = 360;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      rgba: new Uint8ClampedArray(w * h * 4),
      width: w,
      height: h,
      previewUrl: null,
      fileMime: 'image/png',
      gifFile: null,
    };
  }
  const grad = ctx.createRadialGradient(w * 0.45, h * 0.38, 18, w * 0.5, h * 0.5, w * 0.56);
  grad.addColorStop(0, '#FDE047');
  grad.addColorStop(0.35, '#EC4899');
  grad.addColorStop(0.75, '#6D28D9');
  grad.addColorStop(1, '#0F172A');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Clean high-contrast geometric portrait silhouette for immediate live Braille demo
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.4, 72, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.78, 118, 95, 0, Math.PI, 0);
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.4, 86, -0.4, Math.PI + 0.4);
  ctx.stroke();

  const imgData = ctx.getImageData(0, 0, w, h);
  return {
    rgba: imgData.data,
    width: w,
    height: h,
    previewUrl: canvas.toDataURL('image/png'),
    fileMime: 'image/png',
    gifFile: null,
  };
}

export function AsciiBrailleWorkbench() {
  const { lang } = useApp();
  const s = getAsciiBrailleStrings(lang);
  const isRtlUi = lang === 'ar' || lang === 'ur';

  const [settings, setSettings] = useState<AsciiConversionSettings>(DEFAULT_ASCII_SETTINGS);
  const [sourceKind, setSourceKind] = useState<SourceInputKind>('image');
  const [bannerText, setBannerText] = useState<string>('HELLO');
  const [sourceBuf, setSourceBuf] = useState<SourceBufferState>(() => buildBuiltinSampleRgba());
  const [output, setOutput] = useState<AsciiArtOutput | null>(null);
  const [activeTab, setActiveTab] = useState<ControlTab>('modes');
  const [pngScale, setPngScale] = useState<number>(2);
  const [copiedId, setCopiedId] = useState<'plain' | 'discord' | null>(null);
  const [usingWorker, setUsingWorker] = useState(false);
  const [webcamActive, setWebcamActive] = useState(false);
  const [animatedFramesHtmlBusy, setAnimatedFramesHtmlBusy] = useState(false);

  const workerRef = useRef<Worker | null>(null);
  const jobCounterRef = useRef(0);
  const objectUrlsRef = useRef<string[]>([]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const emojiPalette = useMemo(() => buildEmojiOklabPalette(), []);
  const sortedCustomChars = useMemo(
    () => sortCustomCharactersByDensity(settings.customCharset),
    [settings.customCharset]
  );

  // Initialize and clean up Worker + Object URLs + MediaStream
  useEffect(() => {
    let worker: Worker | null = null;
    try {
      worker = new Worker(new URL('../../lib/asciiBraille/ascii.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (ev: MessageEvent<AsciiWorkerResponse>) => {
        const msg = ev.data;
        if (msg.jobId !== jobCounterRef.current) return;
        if (msg.type === 'result') {
          setOutput(msg.output);
        }
      };
      workerRef.current = worker;
    } catch {
      workerRef.current = null;
    }

    return () => {
      worker?.terminate();
      workerRef.current = null;
      for (const u of objectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  const loadImageFile = useCallback(async (file: File, squareCenterCrop = false) => {
    const objUrl = URL.createObjectURL(file);
    objectUrlsRef.current.push(objUrl);

    let bitmap: ImageBitmap | null = null;
    try {
      if (typeof createImageBitmap === 'function') {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      }
      if (bitmap) {
        const maxSide = 1600;
        const bw = bitmap.width;
        const bh = bitmap.height;
        const sx = squareCenterCrop ? Math.max(0, (bw - Math.min(bw, bh)) / 2) : 0;
        const sy = squareCenterCrop ? Math.max(0, (bh - Math.min(bw, bh)) / 2) : 0;
        const sw = squareCenterCrop ? Math.min(bw, bh) : bw;
        const sh = squareCenterCrop ? Math.min(bw, bh) : bh;

        const scale = Math.min(1, maxSide / Math.max(sw, sh));
        const dw = Math.max(16, Math.round(sw * scale));
        const dh = Math.max(16, Math.round(sh * scale));

        const c = document.createElement('canvas');
        c.width = dw;
        c.height = dh;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, dw, dh);
          const data = ctx.getImageData(0, 0, dw, dh).data;
          setSourceBuf({
            rgba: data,
            width: dw,
            height: dh,
            previewUrl: objUrl,
            fileMime: file.type,
            gifFile: file.type === 'image/gif' ? file : null,
          });
          setSourceKind('image');
        }
        return;
      }
    } catch {
      // Fallback to HTMLImageElement below
    } finally {
      bitmap?.close();
    }

    // Fallback image element decoding
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const sw = img.naturalWidth || img.width || 400;
      const sh = img.naturalHeight || img.height || 400;
      const scale = Math.min(1, 1600 / Math.max(sw, sh));
      const dw = Math.max(16, Math.round(sw * scale));
      const dh = Math.max(16, Math.round(sh * scale));
      c.width = dw;
      c.height = dh;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, dw, dh);
        setSourceBuf({
          rgba: ctx.getImageData(0, 0, dw, dh).data,
          width: dw,
          height: dh,
          previewUrl: objUrl,
          fileMime: file.type,
          gifFile: file.type === 'image/gif' ? file : null,
        });
        setSourceKind('image');
      }
    };
    img.src = objUrl;
  }, []);

  // Global Ctrl+V paste listener
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            void loadImageFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [loadImageFile]);

  // Live conversion pipeline with debounce + Worker offloading on heavy grids (>4 MP or high-col Braille)
  useEffect(() => {
    const nextJob = ++jobCounterRef.current;
    const isHeavy =
      sourceBuf.width * sourceBuf.height > 4_000_000 ||
      (settings.mode === 'braille' && settings.cols >= 90);

    const timer = window.setTimeout(() => {
      if (nextJob !== jobCounterRef.current) return;
      if (isHeavy && workerRef.current) {
        setUsingWorker(true);
        // Cancel previous job first
        const cancelMsg: AsciiWorkerRequest = { type: 'cancel', jobId: nextJob - 1 };
        workerRef.current.postMessage(cancelMsg);

        const copyBuf = new Uint8ClampedArray(sourceBuf.rgba).buffer;
        const req: AsciiWorkerRequest = {
          type: 'render',
          jobId: nextJob,
          width: sourceBuf.width,
          height: sourceBuf.height,
          rgbaBuffer: copyBuf,
          settings,
          emojiPalette,
          sortedCustomChars,
        };
        workerRef.current.postMessage(req, [copyBuf]);
      } else {
        setUsingWorker(false);
        const res = convertRgbaToAsciiArt(
          sourceBuf.rgba,
          sourceBuf.width,
          sourceBuf.height,
          settings,
          emojiPalette,
          sortedCustomChars
        );
        if (nextJob === jobCounterRef.current) {
          setOutput(res);
        }
      }
    }, 16);

    return () => window.clearTimeout(timer);
  }, [emojiPalette, settings, sortedCustomChars, sourceBuf]);

  const applyChatPreset = (presetId: ChatFitPresetId) => {
    const spec = CHAT_FIT_PRESETS.find((p) => p.id === presetId);
    if (!spec) return;

    setSettings((prev) => {
      const nextMode = spec.recommendedMode ?? prev.mode;
      const wrap = spec.wrapCodeBlock ?? prev.wrapCodeBlock;
      const fitCols = spec.maxChars
        ? autoFitColsForCharLimit(
            sourceBuf.width,
            sourceBuf.height,
            prev.cellAspect,
            spec.maxChars,
            wrap
          )
        : spec.targetCols;

      return {
        ...prev,
        chatPreset: presetId,
        mode: nextMode,
        cols: fitCols,
        wrapCodeBlock: wrap,
      };
    });
  };

  const handleRenderBannerText = () => {
    const banner = renderTextBannerToImageData(bannerText);
    setSourceKind('text');
    setSourceBuf({
      rgba: banner.rgba,
      width: banner.width,
      height: banner.height,
      previewUrl: null,
      fileMime: 'image/png',
      gifFile: null,
    });
  };

  const stopWebcam = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  const startWebcam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setSourceKind('webcam');
      setWebcamActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setWebcamActive(false);
    }
  };

  // Sample webcam frames into ASCII at ~12 fps while active
  useEffect(() => {
    if (!webcamActive) return;
    const capCanvas = document.createElement('canvas');
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.videoWidth === 0 || v.videoHeight === 0) return;
      capCanvas.width = 320;
      capCanvas.height = Math.round((320 * v.videoHeight) / v.videoWidth);
      const ctx = capCanvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, capCanvas.width, capCanvas.height);
      const imgData = ctx.getImageData(0, 0, capCanvas.width, capCanvas.height);
      setSourceBuf((prev) => ({
        ...prev,
        rgba: imgData.data,
        width: capCanvas.width,
        height: capCanvas.height,
      }));
    }, 90);
    return () => window.clearInterval(id);
  }, [webcamActive]);

  const triggerDownloadText = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleCopy = async (mode: 'plain' | 'discord') => {
    if (!output) return;
    const raw =
      mode === 'discord'
        ? `\`\`\`\n${sanitizeStrictLtrText(output.lines.join('\n'))}\n\`\`\``
        : sanitizeStrictLtrText(output.plainText);
    try {
      await navigator.clipboard.writeText(raw);
      setCopiedId(mode);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard denied
    }
  };

  const handleDownloadPng = async () => {
    if (!output) return;
    const canvas = renderAsciiArtToPngCanvas(output, settings, pngScale);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ascii-braille-art-${pngScale}x.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  };

  const handleShareTextOrPng = async () => {
    if (!output) return;
    const text = sanitizeStrictLtrText(output.plainText);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ASCII & Braille Art', text });
      } catch {
        // Canceled
      }
    } else {
      await handleCopy('plain');
    }
  };

  const handleExportAnimatedHtml = async () => {
    setAnimatedFramesHtmlBusy(true);
    try {
      const frames: string[] = [];
      let delayMs = 90;

      // Path A: Decode animated GIF via native ImageDecoder when available
      type ImageDecoderCtor = new (init: { data: BufferSource; type: string }) => {
        tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
        decode: (opts: { frameIndex: number }) => Promise<{
          image: CanvasImageSource & {
            displayWidth?: number;
            displayHeight?: number;
            close?: () => void;
          };
          duration?: number;
        }>;
        close: () => void;
      };
      const ImageDecoderGlobal = (
        globalThis as unknown as { ImageDecoder?: ImageDecoderCtor }
      ).ImageDecoder;

      if (sourceBuf.gifFile && typeof ImageDecoderGlobal === 'function') {
        const buf = await sourceBuf.gifFile.arrayBuffer();
        const decoder = new ImageDecoderGlobal({ data: buf, type: 'image/gif' });
        await decoder.tracks.ready;
        const count = Math.min(24, decoder.tracks.selectedTrack?.frameCount ?? 1);
        const work = document.createElement('canvas');
        const ctx = work.getContext('2d');
        for (let i = 0; i < count; i++) {
          const decoded = await decoder.decode({ frameIndex: i });
          const fw = decoded.image.displayWidth || sourceBuf.width;
          const fh = decoded.image.displayHeight || sourceBuf.height;
          work.width = fw;
          work.height = fh;
          if (ctx) {
            ctx.drawImage(decoded.image, 0, 0, fw, fh);
            const data = ctx.getImageData(0, 0, fw, fh).data;
            const res = convertRgbaToAsciiArt(
              data,
              fw,
              fh,
              { ...settings, wrapCodeBlock: false },
              emojiPalette,
              sortedCustomChars
            );
            frames.push(res.lines.join('\n'));
          }
          decoded.image.close?.();
        }
        decoder.close();
      } else if (webcamActive && videoRef.current) {
        const v = videoRef.current;
        const work = document.createElement('canvas');
        work.width = 240;
        work.height = Math.round((240 * (v.videoHeight || 180)) / Math.max(1, v.videoWidth || 240));
        const ctx = work.getContext('2d');
        for (let i = 0; i < 16; i++) {
          if (ctx && v.videoWidth > 0) {
            ctx.drawImage(v, 0, 0, work.width, work.height);
            const res = convertRgbaToAsciiArt(
              ctx.getImageData(0, 0, work.width, work.height).data,
              work.width,
              work.height,
              { ...settings, wrapCodeBlock: false },
              emojiPalette,
              sortedCustomChars
            );
            frames.push(res.lines.join('\n'));
          }
          await new Promise((r) => setTimeout(r, 75));
        }
        delayMs = 85;
      } else if (output) {
        frames.push(output.lines.join('\n'));
      }

      if (frames.length > 0) {
        const html = buildAnimatedAsciiHtml(frames, delayMs, settings);
        triggerDownloadText(html, 'animated-ascii-terminal.html', 'text/html;charset=utf-8');
      }
    } finally {
      setAnimatedFramesHtmlBusy(false);
    }
  };

  const activeLook = TERMINAL_LOOKS[settings.look];

  const renderTerminalLines = () => {
    if (!output) return null;
    if (settings.colorMode === 'mono') {
      return output.plainText;
    }

    const isBg = settings.colorMode === 'bg-color';
    return output.lines.map((line, r) => {
      const chars = Array.from(line);
      const runs: Array<{ text: string; rgb: string }> = [];
      for (let c = 0; c < chars.length; c++) {
        const idx = (r * output.cols + c) * 3;
        const rgb = `rgb(${output.cellRgb[idx]},${output.cellRgb[idx + 1]},${output.cellRgb[idx + 2]})`;
        if (runs.length > 0 && runs[runs.length - 1].rgb === rgb) {
          runs[runs.length - 1].text += chars[c];
        } else {
          runs.push({ text: chars[c], rgb });
        }
      }

      return (
        <div key={r}>
          {runs.map((run, idx) => (
            <span
              key={idx}
              style={
                isBg
                  ? { backgroundColor: run.rgb, color: '#05070B' }
                  : { color: run.rgb }
              }
            >
              {run.text}
            </span>
          ))}
        </div>
      );
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar: Source Switcher + Status + Discord Char Counter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white shadow-sm">
            <Upload className="h-4 w-4" />
            <span>{s.uploadBtn}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void loadImageFile(f);
              }}
            />
          </label>

          <button
            type="button"
            onClick={() => {
              stopWebcam();
              setSourceKind('text');
            }}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              sourceKind === 'text'
                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            <span>{s.sourceModeText}</span>
          </button>

          <button
            type="button"
            onClick={() => (webcamActive ? stopWebcam() : void startWebcam())}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer ${
              webcamActive
                ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
                : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{webcamActive ? s.webcamStop : s.webcamStart}</span>
          </button>

          <span className="hidden xl:inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            <span>{s.badgeLocal}</span>
          </span>
        </div>

        {/* Live Character Counter & Quick Copy */}
        <div className="flex flex-wrap items-center gap-2">
          {output && (
            <span
              className={`rounded-lg border px-2.5 py-1.5 font-mono-tabular text-xs font-bold ${
                output.charCount <= 2000
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400'
              }`}
            >
              {output.charCount.toLocaleString()} {s.charCounter} · {output.lineCount} {s.lineCounter}
            </span>
          )}

          <button
            type="button"
            onClick={() => void handleCopy('plain')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            {copiedId === 'plain' ? (
              <Check className="h-4 w-4 text-emerald-500" />
            ) : (
              <Copy className="h-4 w-4 text-[var(--accent-text)]" />
            )}
            <span>{copiedId === 'plain' ? s.copiedToast : s.copyPlain}</span>
          </button>
        </div>
      </div>

      {/* Text / Banner to Art input bar when Text mode is selected */}
      {sourceKind === 'text' && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <input
            type="text"
            dir="auto"
            value={bannerText}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder={s.textBannerPlaceholder}
            className="flex-1 min-w-[220px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-sm font-bold text-[var(--text-primary)]"
          />
          <button
            type="button"
            onClick={handleRenderBannerText}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            <span>{s.generateFromText}</span>
          </button>
        </div>
      )}

      {/* Workspace Split: Controls + Side-by-Side Original / Strict-LTR Terminal Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr]">
        {/* Control Sidebar */}
        <aside className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 h-fit">
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
            {(
              [
                { id: 'modes', label: s.tabModes, icon: SlidersHorizontal },
                { id: 'presets', label: s.tabPresets, icon: Code2 },
                { id: 'looks', label: s.tabLooks, icon: Palette },
                { id: 'export', label: s.tabExport, icon: Download },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11px] font-semibold cursor-pointer ${
                    active
                      ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate max-w-full">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {activeTab === 'modes' && (
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1.5 block font-bold text-[var(--text-primary)]">
                  {s.modeLabel}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['braille', 'Braille (U+2800)'],
                      ['detailed-ascii', 'Detailed ASCII (70)'],
                      ['compact-ascii', 'Compact ASCII'],
                      ['block-shades', 'Block Shades █▓▒░'],
                      ['cp437-ansi', 'CP437 Quadrants ▀▄'],
                      ['binary', 'Binary 0/1'],
                      ['emoji-mosaic', 'Emoji Mosaic OKLab'],
                      ['custom', 'Custom Charset'],
                    ] as Array<[AsciiArtMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSettings((p) => ({ ...p, mode: id }))}
                      className={`rounded-lg border px-2.5 py-2 text-start font-semibold cursor-pointer ${
                        settings.mode === id
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/75 text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {settings.mode === 'custom' && (
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                    {s.customCharsLabel}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.customCharset}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, customCharset: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>
              )}

              <div>
                <div className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>{s.colsLabel}</span>
                  <span className="font-mono-tabular">{settings.cols}</span>
                </div>
                <input
                  type="range"
                  min={12}
                  max={180}
                  step={1}
                  value={settings.cols}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, cols: Number(e.target.value), chatPreset: 'custom' }))
                  }
                  className="mt-1 w-full accent-[var(--btn-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between font-semibold text-[var(--text-primary)]">
                  <span>{s.cellAspectLabel}</span>
                  <span className="font-mono-tabular">{settings.cellAspect.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={0.8}
                  step={0.02}
                  value={settings.cellAspect}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, cellAspect: Number(e.target.value) }))
                  }
                  className="mt-1 w-full accent-[var(--btn-primary)]"
                />
              </div>

              {settings.mode === 'braille' && (
                <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5">
                  <label className="block font-bold text-[var(--text-primary)]">
                    {s.ditherLabel}
                  </label>
                  <select
                    value={settings.ditherMode}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        ditherMode: e.target.value as BrailleDitherMode,
                      }))
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)]"
                  >
                    <option value="floyd-steinberg">Floyd-Steinberg (7/3/5/1)</option>
                    <option value="atkinson">Atkinson Crisp Dither</option>
                    <option value="bayer-4x4">Bayer 4×4 Ordered</option>
                    <option value="blue-noise">Blue Noise 16×16</option>
                    <option value="none">None (Threshold Only)</option>
                  </select>

                  <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.useOtsuThreshold}
                      onChange={(e) =>
                        setSettings((p) => ({ ...p, useOtsuThreshold: e.target.checked }))
                      }
                      className="accent-[var(--btn-primary)]"
                    />
                    <span>{s.toggleOtsu}</span>
                  </label>

                  {!settings.useOtsuThreshold && (
                    <div>
                      <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{s.thresholdLabel}</span>
                        <span className="font-mono-tabular">{settings.manualThreshold}</span>
                      </div>
                      <input
                        type="range"
                        min={15}
                        max={240}
                        value={settings.manualThreshold}
                        onChange={(e) =>
                          setSettings((p) => ({
                            ...p,
                            manualThreshold: Number(e.target.value),
                          }))
                        }
                        className="mt-1 w-full accent-[var(--btn-primary)]"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.nonCollapsingBlank}
                      onChange={(e) =>
                        setSettings((p) => ({ ...p, nonCollapsingBlank: e.target.checked }))
                      }
                      className="accent-[var(--btn-primary)]"
                    />
                    <span>{s.toggleNonCollapsingBlank}</span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {s.brightnessLabel} ({settings.brightness})
                  </span>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    value={settings.brightness}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, brightness: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {s.contrastLabel} ({settings.contrast})
                  </span>
                  <input
                    type="range"
                    min={-60}
                    max={90}
                    value={settings.contrast}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, contrast: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {s.gammaLabel} ({settings.gamma.toFixed(1)})
                  </span>
                  <input
                    type="range"
                    min={0.4}
                    max={2.4}
                    step={0.1}
                    value={settings.gamma}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, gamma: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>
                <div>
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {s.edgeEmphasisLabel} ({settings.edgeEmphasis}%)
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={settings.edgeEmphasis}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, edgeEmphasis: Number(e.target.value) }))
                    }
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoLevels}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, autoLevels: e.target.checked }))
                    }
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.toggleAutoLevels}</span>
                </label>
                <label className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.invert}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, invert: e.target.checked }))
                    }
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.toggleInvert}</span>
                </label>
                <label className="col-span-2 flex items-center gap-1.5 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.useLinearLuminance}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, useLinearLuminance: e.target.checked }))
                    }
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.toggleLinearLum}</span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'presets' && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2">
                {CHAT_FIT_PRESETS.map((preset) => {
                  const active = settings.chatPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyChatPreset(preset.id)}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-xs font-bold cursor-pointer ${
                        active
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span>{isRtlUi ? preset.labelAr : preset.labelEn}</span>
                      {preset.maxChars && (
                        <span className="font-mono-tabular text-[11px] opacity-75">
                          ≤ {preset.maxChars}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.wrapCodeBlock}
                  onChange={(e) =>
                    setSettings((p) => ({ ...p, wrapCodeBlock: e.target.checked }))
                  }
                  className="accent-[var(--btn-primary)]"
                />
                <span>{s.toggleCodeBlock}</span>
              </label>
            </div>
          )}

          {activeTab === 'looks' && (
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="mb-1.5 block font-bold text-[var(--text-primary)]">
                  {s.colorModeLabel}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['mono', 'Mono / Look Tint'],
                      ['fg-color', 'True-Color Foreground'],
                      ['bg-color', 'True-Color Block BG'],
                      ['ansi-24bit', '24-Bit ANSI'],
                    ] as Array<[AsciiColorMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSettings((p) => ({ ...p, colorMode: id }))}
                      className={`rounded-lg border px-2.5 py-2 text-start font-semibold cursor-pointer ${
                        settings.colorMode === id
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-bold text-[var(--text-primary)]">
                  {s.lookLabel}
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  {(Object.keys(TERMINAL_LOOKS) as AsciiTerminalLook[]).map((lookId) => {
                    const theme = TERMINAL_LOOKS[lookId];
                    const active = settings.look === lookId;
                    return (
                      <button
                        key={lookId}
                        type="button"
                        onClick={() => setSettings((p) => ({ ...p, look: lookId }))}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 font-semibold cursor-pointer ${
                          active
                            ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                        }`}
                      >
                        <span>{isRtlUi ? theme.nameAr : theme.nameEn}</span>
                        <span
                          className="h-4 w-7 rounded border border-white/25"
                          style={{ background: theme.bgHex, boxShadow: `inset 0 0 0 2px ${theme.fgHex}` }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.crtScanlines}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, crtScanlines: e.target.checked }))
                    }
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.toggleScanlines}</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.crtGlow}
                    onChange={(e) =>
                      setSettings((p) => ({ ...p, crtGlow: e.target.checked }))
                    }
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.toggleGlow}</span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'export' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy('plain')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{copiedId === 'plain' ? s.copiedToast : s.copyPlain}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy('discord')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <Code2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{copiedId === 'discord' ? s.copiedToast : s.copyDiscordBlock}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    output &&
                    triggerDownloadText(
                      sanitizeStrictLtrText(output.plainText),
                      'ascii-braille-art.txt',
                      'text/plain;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{s.downloadTxt}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    output &&
                    triggerDownloadText(output.ansiText, 'ascii-art.ans', 'text/plain;charset=utf-8')
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{s.downloadAns}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    output &&
                    triggerDownloadText(
                      buildColoredHtmlExport(output, settings),
                      'ascii-terminal-art.html',
                      'text/html;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{s.downloadHtml}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    output &&
                    triggerDownloadText(
                      buildAsciiSvgExport(output, settings),
                      'ascii-terminal-art.svg',
                      'image/svg+xml;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{s.downloadSvg}</span>
                </button>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {s.pngScaleLabel}
                  </span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setPngScale(sc)}
                        className={`rounded-md px-2 py-0.5 font-mono-tabular font-bold cursor-pointer ${
                          pngScale === sc
                            ? 'brand-gradient text-white'
                            : 'border border-[var(--border-subtle)] text-[var(--text-primary)]'
                        }`}
                      >
                        {sc}x
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadPng()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl brand-gradient py-2.5 font-bold text-white cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>{s.downloadPng}</span>
                </button>
              </div>

              {(sourceBuf.gifFile || webcamActive) && (
                <button
                  type="button"
                  disabled={animatedFramesHtmlBusy}
                  onClick={() => void handleExportAnimatedHtml()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--btn-primary)] bg-[var(--purple-panel)] py-2.5 font-bold text-[var(--accent-text)] cursor-pointer"
                >
                  <Film className="h-4 w-4" />
                  <span>
                    {webcamActive ? s.webcamCaptureAnimated : s.exportAnimatedHtml}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleShareTextOrPng()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2.5 font-bold text-[var(--text-primary)] cursor-pointer"
              >
                <Share2 className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{s.shareBtn}</span>
              </button>
            </div>
          )}
        </aside>

        {/* Side-by-Side Original Source + Strict-LTR Terminal Preview */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[260px_1fr]">
            {/* Original Drop Zone / Webcam Feed */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f && f.type.startsWith('image/')) {
                  void loadImageFile(f);
                }
              }}
              className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                  <span>{s.originalTitle}</span>
                </span>
                <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                  {sourceBuf.width}×{sourceBuf.height}
                </span>
              </div>

              {sourceKind === 'webcam' ? (
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-black object-cover"
                />
              ) : sourceBuf.previewUrl ? (
                <img
                  src={sourceBuf.previewUrl}
                  alt={s.originalTitle}
                  className="max-h-[260px] w-full rounded-xl border border-[var(--border-subtle)] object-contain bg-[var(--bg-page)]"
                />
              ) : (
                <div className="flex h-[180px] items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-center text-xs font-semibold text-[var(--text-secondary)]">
                  {bannerText}
                </div>
              )}

              <p className="mt-2 text-[11px] text-[var(--text-secondary)]">{s.pasteHint}</p>
            </div>

            {/* STRICT LTR TERMINAL OUTPUT PANEL (even when UI is Arabic/Urdu RTL) */}
            <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[var(--text-primary)]">{s.resultTitle}</span>
                <div className="flex items-center gap-2">
                  {usingWorker && (
                    <span className="font-mono-tabular text-[11px] font-semibold text-[var(--accent-text)]">
                      {s.workerActive}
                    </span>
                  )}
                  {output && (
                    <span
                      className={`text-[11px] font-bold ${
                        output.charCount <= 2000
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {output.charCount <= 2000 ? s.discordOk : s.discordOver}
                    </span>
                  )}
                </div>
              </div>

              <div
                dir="ltr"
                className="relative overflow-auto rounded-xl border border-white/10 p-4 max-h-[65vh]"
                style={{
                  direction: 'ltr',
                  unicodeBidi: 'isolate',
                  backgroundColor: activeLook.bgHex,
                  backgroundImage: settings.crtScanlines
                    ? 'repeating-linear-gradient(0deg, rgba(0,0,0,0.24) 0px, rgba(0,0,0,0.24) 1px, transparent 1px, transparent 3px)'
                    : undefined,
                }}
              >
                <pre
                  dir="ltr"
                  style={{
                    direction: 'ltr',
                    unicodeBidi: 'isolate',
                    textAlign: 'left',
                    whiteSpace: 'pre',
                    fontVariantLigatures: 'none',
                    letterSpacing: '0px',
                    lineHeight: '1.18',
                    fontFamily:
                      '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
                    fontSize: settings.cols > 100 ? '8px' : settings.cols > 65 ? '10px' : '12px',
                    color: activeLook.fgHex,
                    textShadow: settings.crtGlow ? `0 0 8px ${activeLook.glowHex}` : undefined,
                  }}
                >
                  {renderTerminalLines()}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
