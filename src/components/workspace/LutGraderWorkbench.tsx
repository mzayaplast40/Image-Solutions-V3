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
  Columns,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  Film,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { LUT_GRADER_STRINGS } from '../../i18n/lutGraderStrings.ts';
import {
  buildCurveLut256,
  computeImageScopes,
  computeLabMoments,
  createDefaultGradeSettings,
  decodeGradeFromHash,
  encodeGradeToHash,
} from '../../lib/lutGrader/lutColorEngine.ts';
import {
  bakeGradeSettingsToCube3D,
  parseCubeLut,
  parseHaldClutPixels,
  resolveActiveLut,
} from '../../lib/lutGrader/lutCubeAndHald.ts';
import { Webgl2FilmGrader } from '../../lib/lutGrader/lutWebgl2Renderer.ts';
import type {
  CurveChannel,
  CurvePoint,
  FilmGradeSettings,
  HslBandKey,
  LabMoments,
  LutExportFormat,
  ParsedCubeLut,
  ProceduralLookId,
  ReinhardLabTransfer,
  ScopeHistograms,
} from '../../lib/lutGrader/lutTypes.ts';

type ControlTab = 'basic' | 'curves' | 'hsl' | 'splitFx' | 'matchBatch';
type ComparisonExportStyle = 'split' | 'side-by-side';

const PROCEDURAL_LOOK_IDS: readonly ProceduralLookId[] = [
  'none',
  'teal-orange',
  'kodak-warm',
  'fuji-green',
  'bw-film',
  'cinematic-night',
  'matte',
  'golden-hour',
];

const HSL_BANDS: ReadonlyArray<{ key: HslBandKey; swatch: string }> = [
  { key: 'reds', swatch: '#EF4444' },
  { key: 'oranges', swatch: '#F97316' },
  { key: 'yellows', swatch: '#EAB308' },
  { key: 'greens', swatch: '#22C55E' },
  { key: 'cyans', swatch: '#06B6D4' },
  { key: 'blues', swatch: '#3B82F6' },
];

const MAX_PREVIEW_DIM = 1280;
const MAX_BATCH_FILES = 100;

function createCalibrationPhotoCanvas(): HTMLCanvasElement {
  const w = 1080;
  const h = 720;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Rich atmospheric twilight sunset sky + teal shadows + warm highlights + skin/neutral sphere
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
  sky.addColorStop(0, '#0F2537');
  sky.addColorStop(0.45, '#2A5470');
  sky.addColorStop(0.8, '#D97B43');
  sky.addColorStop(1, '#F6C677');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Glowing sun disc for halation & highlight rolloff testing
  const sun = ctx.createRadialGradient(w * 0.66, h * 0.37, 10, w * 0.66, h * 0.37, 230);
  sun.addColorStop(0, '#FFFDF5');
  sun.addColorStop(0.18, '#FFD289');
  sun.addColorStop(0.55, 'rgba(234, 114, 54, 0.35)');
  sun.addColorStop(1, 'rgba(234, 114, 54, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Distant mountain ridges
  ctx.fillStyle = '#1D3342';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  ctx.lineTo(w * 0.18, h * 0.46);
  ctx.lineTo(w * 0.39, h * 0.57);
  ctx.lineTo(w * 0.58, h * 0.43);
  ctx.lineTo(w * 0.82, h * 0.55);
  ctx.lineTo(w, h * 0.48);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Foreground emerald pine silhouette + dark floor
  const fg = ctx.createLinearGradient(0, h * 0.58, 0, h);
  fg.addColorStop(0, '#162D2A');
  fg.addColorStop(0.5, '#102022');
  fg.addColorStop(1, '#091115');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.66);
  ctx.quadraticCurveTo(w * 0.35, h * 0.58, w * 0.68, h * 0.68);
  ctx.quadraticCurveTo(w * 0.86, h * 0.72, w, h * 0.63);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Reference color calibration swatches (skin tone, crimson, foliage, cyan, neutral gray ramp)
  const patches = ['#E5B89B', '#C9423E', '#E39D3B', '#3E9C66', '#2C8EA8', '#3F5FC4'];
  const patchW = 46;
  const startX = 44;
  const patchY = h - 78;
  patches.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(startX + i * (patchW + 8), patchY, patchW, 34);
  });

  // Neutral gray step wedge on bottom right
  const steps = 6;
  for (let i = 0; i < steps; i++) {
    const v = Math.round((i / (steps - 1)) * 240 + 8);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(w - 44 - (steps - i) * 38, patchY, 34, 34);
  }

  return canvas;
}

async function decodeImageFromFile(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to decode image file'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function imageToCanvas(img: HTMLImageElement, maxDim?: number): HTMLCanvasElement {
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;
  let dstW = srcW;
  let dstH = srcH;
  if (maxDim && Math.max(srcW, srcH) > maxDim) {
    const scale = maxDim / Math.max(srcW, srcH);
    dstW = Math.max(1, Math.round(srcW * scale));
    dstH = Math.max(1, Math.round(srcH * scale));
  }
  const c = document.createElement('canvas');
  c.width = dstW;
  c.height = dstH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.drawImage(img, 0, 0, dstW, dstH);
  }
  return c;
}

function canvasToBlobPromise(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas encoding returned empty blob'));
      },
      mime,
      quality
    );
  });
}

function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function drawScopesToCanvases(
  scopes: ScopeHistograms,
  histCanvas: HTMLCanvasElement | null,
  waveCanvas: HTMLCanvasElement | null
): void {
  if (histCanvas) {
    const ctx = histCanvas.getContext('2d');
    if (ctx) {
      const w = histCanvas.width;
      const h = histCanvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#090D14';
      ctx.fillRect(0, 0, w, h);

      // Subtle vertical grid lines
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (let g = 1; g < 4; g++) {
        const gx = Math.round((w * g) / 4) + 0.5;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }

      const maxLog = Math.log1p(scopes.maxBinCount);
      ctx.globalCompositeOperation = 'screen';

      const plotChannel = (bins: Uint32Array, stroke: string, fill: string) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < 256; i++) {
          const x = (i / 255) * w;
          const norm = maxLog > 0 ? Math.log1p(bins[i]) / maxLog : 0;
          const y = h - norm * (h - 6);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      };

      plotChannel(scopes.luma, 'rgba(226,232,240,0.6)', 'rgba(226,232,240,0.12)');
      plotChannel(scopes.r, 'rgba(248,113,113,0.9)', 'rgba(248,113,113,0.22)');
      plotChannel(scopes.g, 'rgba(74,222,128,0.9)', 'rgba(74,222,128,0.22)');
      plotChannel(scopes.b, 'rgba(96,165,250,0.9)', 'rgba(96,165,250,0.22)');
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  if (waveCanvas) {
    const ctx = waveCanvas.getContext('2d');
    if (ctx) {
      const w = waveCanvas.width;
      const h = waveCanvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#090D14';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1;
      for (let r = 1; r < 4; r++) {
        const gy = Math.round((h * r) / 4) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const img = ctx.createImageData(w, h);
      const px = img.data;
      const cols = scopes.waveformCols;
      const rows = scopes.waveformRows;
      for (let py = 0; py < h; py++) {
        const rIdx = Math.min(rows - 1, Math.floor((py / h) * rows));
        for (let pxX = 0; pxX < w; pxX++) {
          const cIdx = Math.min(cols - 1, Math.floor((pxX / w) * cols));
          const cell = rIdx * cols + cIdx;
          const rVal = Math.min(255, scopes.waveformR[cell] * 26);
          const gVal = Math.min(255, scopes.waveformG[cell] * 26);
          const bVal = Math.min(255, scopes.waveformB[cell] * 26);
          const off = (py * w + pxX) * 4;
          px[off] = Math.min(255, 9 + rVal);
          px[off + 1] = Math.min(255, 13 + gVal);
          px[off + 2] = Math.min(255, 20 + bVal);
          px[off + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
  }
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  onChange: (val: number) => void;
  onDoubleClickReset?: () => void;
  gradientTrack?: string;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  onChange,
  onDoubleClickReset,
  gradientTrack,
}: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className="font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none"
          onDoubleClick={onDoubleClickReset}
          title={label}
        >
          {label}
        </span>
        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400" dir="ltr">
          {Number.isInteger(step) ? value : value.toFixed(2)}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        dir="ltr"
        onChange={(e) => onChange(Number(e.target.value))}
        style={gradientTrack ? { background: gradientTrack } : undefined}
        className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-amber-500 ${
          gradientTrack ? '' : 'bg-slate-200 dark:bg-slate-700/80'
        }`}
      />
    </div>
  );
}

export function LutGraderWorkbench() {
  const { lang } = useApp();
  const isRTL = lang === 'ar' || lang === 'ur';
  const str = LUT_GRADER_STRINGS[lang];

  const [settings, setSettings] = useState<FilmGradeSettings>(() => {
    if (typeof window !== 'undefined' && window.location.hash.includes('lut=')) {
      const decoded = decodeGradeFromHash(window.location.hash);
      if (decoded) return decoded;
    }
    return createDefaultGradeSettings();
  });

  const [importedLut, setImportedLut] = useState<ParsedCubeLut | null>(null);
  const [imageName, setImageName] = useState<string>('calibration-film.png');
  const [imageDims, setImageDims] = useState<{ w: number; h: number }>({ w: 1080, h: 720 });
  const [renderBackend, setRenderBackend] = useState<'webgl2' | 'canvas2d-fallback'>('webgl2');

  const [activeTab, setActiveTab] = useState<ControlTab>('basic');
  const [curveChannel, setCurveChannel] = useState<CurveChannel>('rgb');
  const [activeHslBand, setActiveHslBand] = useState<HslBandKey>('reds');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [exportFormat, setExportFormat] = useState<LutExportFormat>('png');
  const [comparisonExportStyle, setComparisonExportStyle] = useState<ComparisonExportStyle>('split');
  const [statusNotice, setStatusNotice] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  // Match this look (CIE L*a*b* Reinhard Transfer)
  const [refImageName, setRefImageName] = useState<string | null>(null);
  const [refMoments, setRefMoments] = useState<LabMoments | null>(null);
  const [sourceMoments, setSourceMoments] = useState<LabMoments | null>(null);
  const [matchStrength, setMatchStrength] = useState<number>(80);

  // Batch processing state
  const [batchFiles, setBatchFiles] = useState<File[]>([]);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);

  // Curve dragging ref
  const draggingCurveIdxRef = useRef<number | null>(null);
  const curveSvgRef = useRef<SVGSVGElement | null>(null);

  // Offscreen source canvases + live preview graded canvas
  const fullSourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewSourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gradedPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const graderRef = useRef<Webgl2FilmGrader | null>(null);
  const isDraggingWipeRef = useRef<boolean>(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const lutInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);

  const activeLut = useMemo(() => resolveActiveLut(settings, importedLut), [settings, importedLut]);

  const labTransfer = useMemo<ReinhardLabTransfer | null>(() => {
    if (!sourceMoments || !refMoments || matchStrength <= 0) return null;
    return {
      source: sourceMoments,
      target: refMoments,
      strength: matchStrength / 100,
    };
  }, [sourceMoments, refMoments, matchStrength]);

  const refreshSourceMoments = useCallback((previewCanvas: HTMLCanvasElement) => {
    const ctx = previewCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, previewCanvas.width, previewCanvas.height);
    setSourceMoments(computeLabMoments(img.data));
  }, []);

  const drawSplitDisplay = useCallback((wipePct: number) => {
    const display = displayCanvasRef.current;
    const src = previewSourceCanvasRef.current;
    const graded = gradedPreviewCanvasRef.current;
    if (!display || !src || !graded) return;

    const w = graded.width;
    const h = graded.height;
    if (display.width !== w || display.height !== h) {
      display.width = w;
      display.height = h;
    }
    const ctx = display.getContext('2d');
    if (!ctx) return;

    const splitX = Math.round((wipePct / 100) * w);
    ctx.clearRect(0, 0, w, h);

    // Draw original on left side of wipe
    if (splitX > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, splitX, h);
      ctx.clip();
      ctx.drawImage(src, 0, 0, w, h);
      ctx.restore();
    }

    // Draw graded on right side of wipe
    if (splitX < w) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, 0, w - splitX, h);
      ctx.clip();
      ctx.drawImage(graded, 0, 0, w, h);
      ctx.restore();
    }
  }, []);

  const renderLivePreview = useCallback(() => {
    const grader = graderRef.current;
    const previewSrc = previewSourceCanvasRef.current;
    if (!grader || !previewSrc) return;

    if (!gradedPreviewCanvasRef.current) {
      gradedPreviewCanvasRef.current = document.createElement('canvas');
    }
    const graded = gradedPreviewCanvasRef.current;
    const backend = grader.renderToCanvas(previewSrc, graded, settings, activeLut, labTransfer);
    setRenderBackend(backend);

    drawSplitDisplay(splitPercent);

    // Update live RGB Histogram & Waveform Scopes
    const gCtx = graded.getContext('2d', { willReadFrequently: true });
    if (gCtx) {
      const gData = gCtx.getImageData(0, 0, graded.width, graded.height);
      const scopes = computeImageScopes(gData.data, graded.width, graded.height);
      drawScopesToCanvases(scopes, histCanvasRef.current, waveCanvasRef.current);
    }
  }, [settings, activeLut, labTransfer, splitPercent, drawSplitDisplay]);

  // Initialize WebGL2 grader & calibration photo on mount
  useEffect(() => {
    graderRef.current = new Webgl2FilmGrader();
    const calib = createCalibrationPhotoCanvas();
    fullSourceCanvasRef.current = calib;
    previewSourceCanvasRef.current = calib;
    gradedPreviewCanvasRef.current = document.createElement('canvas');
    setImageDims({ w: calib.width, h: calib.height });
    refreshSourceMoments(calib);

    return () => {
      graderRef.current?.dispose();
      graderRef.current = null;
    };
  }, [refreshSourceMoments]);

  // Re-render whenever grading parameters or source changes
  useEffect(() => {
    renderLivePreview();
  }, [renderLivePreview]);

  // Repaint split wipe cheaply when only wipe slider moves
  useEffect(() => {
    drawSplitDisplay(splitPercent);
  }, [splitPercent, drawSplitDisplay]);

  const loadPhotoFile = useCallback(
    async (file: File) => {
      try {
        const img = await decodeImageFromFile(file);
        const fullC = imageToCanvas(img);
        const prevC = Math.max(fullC.width, fullC.height) > MAX_PREVIEW_DIM
          ? imageToCanvas(img, MAX_PREVIEW_DIM)
          : fullC;
        fullSourceCanvasRef.current = fullC;
        previewSourceCanvasRef.current = prevC;
        setImageName(file.name);
        setImageDims({ w: fullC.width, h: fullC.height });
        refreshSourceMoments(prevC);
        setStatusNotice(null);
      } catch (err) {
        setStatusNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'Unable to load image',
        });
      }
    },
    [refreshSourceMoments]
  );

  const loadLutOrHaldFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.cube') || lower.endsWith('.txt')) {
        try {
          const text = await file.text();
          const parsed = parseCubeLut(text);
          if (!parsed.title || parsed.title === 'Custom .cube LUT') {
            parsed.title = file.name.replace(/\.[^.]+$/, '');
          }
          setImportedLut(parsed);
          setStatusNotice({ kind: 'info', text: `${str.lutLoadedMsg} ${parsed.title} (${parsed.dimension}D ${parsed.size})` });
        } catch {
          setStatusNotice({ kind: 'error', text: str.invalidLutError });
        }
        return;
      }

      if (lower.endsWith('.png') || file.type.startsWith('image/')) {
        try {
          const img = await decodeImageFromFile(file);
          const canvas = imageToCanvas(img);
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) throw new Error(str.invalidHaldError);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const parsed = parseHaldClutPixels(
            imgData.data,
            canvas.width,
            canvas.height,
            file.name.replace(/\.[^.]+$/, '')
          );
          setImportedLut(parsed);
          setStatusNotice({ kind: 'info', text: `${str.lutLoadedMsg} ${parsed.title} (Hald ${parsed.size}³)` });
        } catch {
          setStatusNotice({ kind: 'error', text: str.invalidHaldError });
        }
      }
    },
    [str.invalidHaldError, str.invalidLutError, str.lutLoadedMsg]
  );

  // Global Ctrl+V paste support
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            void loadPhotoFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [loadPhotoFile]);

  const handleDropZone = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    if (!files.length) return;
    const cubeFile = files.find((f) => f.name.toLowerCase().endsWith('.cube'));
    const imgFile = files.find((f) => f.type.startsWith('image/'));
    if (cubeFile) void loadLutOrHaldFile(cubeFile);
    if (imgFile) void loadPhotoFile(imgFile);
  };

  const handleReferenceFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const img = await decodeImageFromFile(f);
      const refCanvas = imageToCanvas(img, 512);
      const ctx = refCanvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const px = ctx.getImageData(0, 0, refCanvas.width, refCanvas.height);
      setRefMoments(computeLabMoments(px.data));
      setRefImageName(f.name);
      setStatusNotice({ kind: 'info', text: `${str.matchTitle}: ${f.name}` });
    } catch {
      setStatusNotice({ kind: 'error', text: str.invalidHaldError });
    }
  };

  const updateWipeFromPointer = (clientX: number, rect: DOMRect) => {
    const pct = Math.max(0, Math.min(100, ((clientX - rect.left) / Math.max(1, rect.width)) * 100));
    setSplitPercent(Math.round(pct));
  };

  // Interactive SVG Tone Curve handlers
  const curveSvgPath = useMemo(() => {
    const lut = buildCurveLut256(settings.curves[curveChannel]);
    const parts: string[] = [];
    for (let i = 0; i < 256; i += 4) {
      const x = (i / 255) * 200;
      const y = (1 - lut[i]) * 200;
      parts.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    parts.push(`L 200 ${(1 - lut[255]) * 200}`);
    return parts.join(' ');
  }, [settings.curves, curveChannel]);

  const toCurveCoords = (e: ReactPointerEvent<SVGSVGElement>): CurvePoint => {
    const svg = curveSvgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    const rect = svg.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const handleCurvePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const pt = toCurveCoords(e);
    const current = settings.curves[curveChannel];
    const hitIdx = current.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 0.065);
    if (hitIdx >= 0) {
      draggingCurveIdxRef.current = hitIdx;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const next = [...current, pt].sort((a, b) => a.x - b.x);
    const insertedIdx = next.findIndex((p) => p.x === pt.x && p.y === pt.y);
    draggingCurveIdxRef.current = insertedIdx >= 0 ? insertedIdx : null;
    setSettings((prev) => ({
      ...prev,
      curves: { ...prev.curves, [curveChannel]: next },
    }));
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCurvePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const idx = draggingCurveIdxRef.current;
    if (idx === null) return;
    const pt = toCurveCoords(e);
    setSettings((prev) => {
      const list = [...prev.curves[curveChannel]];
      if (!list[idx]) return prev;
      if (idx === 0) {
        list[idx] = { x: 0, y: pt.y };
      } else if (idx === list.length - 1) {
        list[idx] = { x: 1, y: pt.y };
      } else {
        const minX = list[idx - 1].x + 0.02;
        const maxX = list[idx + 1].x - 0.02;
        list[idx] = { x: Math.max(minX, Math.min(maxX, pt.x)), y: pt.y };
      }
      return {
        ...prev,
        curves: { ...prev.curves, [curveChannel]: list },
      };
    });
  };

  const handleCurveDoubleClickPoint = (idx: number) => {
    const current = settings.curves[curveChannel];
    if (idx <= 0 || idx >= current.length - 1 || current.length <= 2) return;
    const filtered = current.filter((_, i) => i !== idx);
    setSettings((prev) => ({
      ...prev,
      curves: { ...prev.curves, [curveChannel]: filtered },
    }));
  };

  const renderFullResCanvas = (): HTMLCanvasElement | null => {
    const fullSrc = fullSourceCanvasRef.current;
    const grader = graderRef.current;
    if (!fullSrc || !grader) return null;
    const outCanvas = document.createElement('canvas');
    grader.renderToCanvas(fullSrc, outCanvas, settings, activeLut, labTransfer);
    return outCanvas;
  };

  const handleDownloadFullImage = async () => {
    const out = renderFullResCanvas();
    if (!out) return;
    const mime =
      exportFormat === 'png'
        ? 'image/png'
        : exportFormat === 'jpeg'
        ? 'image/jpeg'
        : 'image/webp';
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;
    const blob = await canvasToBlobPromise(out, mime, 0.94);
    const stem = imageName.replace(/\.[^.]+$/, '') || 'graded';
    triggerDownloadBlob(blob, `${stem}-film-grade.${ext}`);
  };

  const handleDownloadComparison = async () => {
    const fullSrc = fullSourceCanvasRef.current;
    const graded = renderFullResCanvas();
    if (!fullSrc || !graded) return;
    const w = fullSrc.width;
    const h = fullSrc.height;
    const comp = document.createElement('canvas');
    const ctx = comp.getContext('2d');
    if (!ctx) return;

    if (comparisonExportStyle === 'side-by-side') {
      comp.width = w * 2;
      comp.height = h;
      ctx.drawImage(fullSrc, 0, 0);
      ctx.drawImage(graded, w, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(w - 2, 0, 4, h);
    } else {
      comp.width = w;
      comp.height = h;
      const sx = Math.round((splitPercent / 100) * w);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, sx, h);
      ctx.clip();
      ctx.drawImage(fullSrc, 0, 0);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, 0, w - sx, h);
      ctx.clip();
      ctx.drawImage(graded, 0, 0);
      ctx.restore();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(sx - 2, 0, 4, h);
    }

    const blob = await canvasToBlobPromise(comp, 'image/png', 1);
    const stem = imageName.replace(/\.[^.]+$/, '') || 'graded';
    triggerDownloadBlob(blob, `${stem}-before-after.png`);
  };

  const handleDownloadCube = () => {
    const title = importedLut ? `${importedLut.title}-grade` : `film-${settings.lookId}`;
    const cubeText = bakeGradeSettingsToCube3D(settings, activeLut, labTransfer, 33, title);
    const blob = new Blob([cubeText], { type: 'text/plain;charset=utf-8' });
    triggerDownloadBlob(blob, `${title.replace(/[^a-z0-9_-]/gi, '_')}.cube`);
  };

  const handleCopyShareUrl = async () => {
    const encoded = encodeGradeToHash(settings);
    const nextHash = `#lut=${encoded}`;
    window.history.replaceState(null, '', nextHash);
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // Clipboard may be blocked in restricted iframes; URL bar is already updated cleanly
    }
    setStatusNotice({ kind: 'info', text: str.shareCopied });
  };

  const handleBatchPick = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    setBatchFiles(picked.slice(0, MAX_BATCH_FILES));
  };

  const handleRunBatchZip = async () => {
    const grader = graderRef.current;
    if (!grader || batchFiles.length === 0) return;

    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const mime =
      exportFormat === 'png'
        ? 'image/png'
        : exportFormat === 'jpeg'
        ? 'image/jpeg'
        : 'image/webp';
    const ext = exportFormat === 'jpeg' ? 'jpg' : exportFormat;

    const total = Math.min(MAX_BATCH_FILES, batchFiles.length);
    setBatchProgress({ done: 0, total });

    const scratchOut = document.createElement('canvas');
    for (let i = 0; i < total; i++) {
      const f = batchFiles[i];
      try {
        const img = await decodeImageFromFile(f);
        const srcCanvas = imageToCanvas(img);
        // Recompute source moments per image when Reference Match is active so each batch image transfers cleanly
        let perImageTransfer = labTransfer;
        if (refMoments && matchStrength > 0) {
          const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
          if (sCtx) {
            const sampleW = Math.min(320, srcCanvas.width);
            const sampleH = Math.max(1, Math.round((srcCanvas.height / srcCanvas.width) * sampleW));
            const mini = document.createElement('canvas');
            mini.width = sampleW;
            mini.height = sampleH;
            mini.getContext('2d')?.drawImage(srcCanvas, 0, 0, sampleW, sampleH);
            const mCtx = mini.getContext('2d', { willReadFrequently: true });
            if (mCtx) {
              const sMom = computeLabMoments(mCtx.getImageData(0, 0, sampleW, sampleH).data);
              perImageTransfer = {
                source: sMom,
                target: refMoments,
                strength: matchStrength / 100,
              };
            }
          }
        }
        grader.renderToCanvas(srcCanvas, scratchOut, settings, activeLut, perImageTransfer);
        const blob = await canvasToBlobPromise(scratchOut, mime, 0.92);
        const stem = f.name.replace(/\.[^.]+$/, '');
        zip.file(`${String(i + 1).padStart(2, '0')}-${stem}.${ext}`, blob);
      } catch {
        // Skip unreadable image cleanly
      }
      setBatchProgress({ done: i + 1, total });
      await new Promise((r) => window.setTimeout(r, 8));
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownloadBlob(zipBlob, `graded-film-batch-${total}.zip`);
    setBatchProgress(null);
    setStatusNotice({ kind: 'info', text: str.batchDone });
  };

  const resetAllSettings = () => {
    setSettings(createDefaultGradeSettings());
    setImportedLut(null);
    setRefMoments(null);
    setRefImageName(null);
    setStatusNotice(null);
    if (window.location.hash.includes('lut=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  const currentHsl = settings.hsl[activeHslBand];
  const currentCurvePoints = settings.curves[curveChannel];

  return (
    <div
      dir={isRTL ? 'rtl' : 'ltr'}
      className="space-y-4 text-slate-900 dark:text-slate-100"
    >
      {/* Hidden file pickers */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void loadPhotoFile(f);
        }}
      />
      <input
        ref={lutInputRef}
        type="file"
        accept=".cube,.png,image/png,text/plain"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void loadLutOrHaldFile(f);
        }}
      />
      <input
        ref={refInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => void handleReferenceFile(e)}
      />
      <input
        ref={batchInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleBatchPick}
      />

      {/* Top Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/75 px-4 py-3 backdrop-blur-md">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Film className="w-5 h-5 text-amber-500 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
              {str.title}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{str.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
            <Shield className="w-3.5 h-3.5" />
            {str.badgeOffline}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5" />
            {renderBackend === 'webgl2' ? str.badgeWebgl2 : str.badgeCpuFallback}
          </span>
          <button
            type="button"
            onClick={handleCopyShareUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
            {str.copyShareUrl}
          </button>
          <button
            type="button"
            onClick={resetAllSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-500/10 hover:text-rose-500 px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {str.resetAll}
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          className={`rounded-xl border px-3.5 py-2 text-xs font-medium ${
            statusNotice.kind === 'error'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      {/* Main Split Darkroom Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Center Viewport + Presets + Live Scopes (7 cols) */}
        <div className="xl:col-span-7 space-y-4">
          {/* Quick Upload + LUT Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white/75 dark:bg-slate-900/75 px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs px-3 py-2 whitespace-nowrap transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                {str.uploadImage}
              </button>
              <button
                type="button"
                onClick={() => lutInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold text-xs px-3 py-2 whitespace-nowrap transition-colors"
              >
                <FileCode2 className="w-3.5 h-3.5 text-amber-500" />
                {str.uploadLut}
              </button>
              <button
                type="button"
                onClick={() => {
                  const calib = createCalibrationPhotoCanvas();
                  fullSourceCanvasRef.current = calib;
                  previewSourceCanvasRef.current = calib;
                  setImageName('calibration-film.png');
                  setImageDims({ w: calib.width, h: calib.height });
                  refreshSourceMoments(calib);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium px-2.5 py-2 whitespace-nowrap transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                {str.sampleImage}
              </button>
            </div>
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums" dir="ltr">
              {imageName} • {imageDims.w}×{imageDims.h}
            </span>
          </div>

          {/* Interactive Before / After Canvas Viewport */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDropZone}
            className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-[#0B0F17] shadow-inner select-none"
          >
            <div
              dir="ltr"
              className="relative w-full flex items-center justify-center min-h-[280px] sm:min-h-[380px] cursor-ew-resize"
              onPointerDown={(e) => {
                isDraggingWipeRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateWipeFromPointer(e.clientX, e.currentTarget.getBoundingClientRect());
              }}
              onPointerMove={(e) => {
                if (!isDraggingWipeRef.current) return;
                updateWipeFromPointer(e.clientX, e.currentTarget.getBoundingClientRect());
              }}
              onPointerUp={() => {
                isDraggingWipeRef.current = false;
              }}
            >
              <canvas
                ref={displayCanvasRef}
                className="max-w-full max-h-[520px] w-auto h-auto object-contain block"
              />

              {/* Split Handle Line */}
              <div
                style={{ left: `${splitPercent}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-amber-400/90 shadow-[0_0_10px_rgba(245,158,11,0.7)]"
              >
                <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg border border-white/60">
                  <Columns className="w-3.5 h-3.5" />
                </div>
              </div>

              {/* Crisp Corner Labels */}
              <span className="pointer-events-none absolute top-3 left-3 rounded bg-black/65 px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                {str.beforeTag}
              </span>
              <span className="pointer-events-none absolute top-3 right-3 rounded bg-amber-500/85 px-2 py-0.5 text-[11px] font-semibold text-slate-950">
                {str.afterTag}
              </span>
            </div>

            {/* Bottom Wipe Control Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#0E131D] px-3.5 py-2 text-xs text-slate-300">
              <span className="font-medium whitespace-nowrap">{str.beforeAfterLabel}</span>
              <div className="flex items-center gap-2 flex-1 max-w-xs" dir="ltr">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPercent}
                  onChange={(e) => setSplitPercent(Number(e.target.value))}
                  className="w-full h-1.5 accent-amber-500 cursor-pointer"
                />
                <span className="font-mono text-[11px] tabular-nums w-9 text-right">
                  {splitPercent}%
                </span>
              </div>
              <span className="text-[11px] text-slate-400 truncate">{str.dropPasteHint}</span>
            </div>
          </div>

          {/* Built-in Procedural Looks Strip */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/75 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {str.looksHeading}
              </span>
              {importedLut && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-mono text-amber-500 truncate max-w-[180px]">
                    {str.activeLut}: {importedLut.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => setImportedLut(null)}
                    className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] text-rose-500 hover:bg-rose-500/10 whitespace-nowrap"
                  >
                    <Trash2 className="w-3 h-3" />
                    {str.clearLut}
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PROCEDURAL_LOOK_IDS.map((lookId) => {
                const selected = !importedLut && settings.lookId === lookId;
                return (
                  <button
                    key={lookId}
                    type="button"
                    onClick={() => {
                      setImportedLut(null);
                      setSettings((prev) => ({ ...prev, lookId }));
                    }}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition-all truncate ${
                      selected
                        ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700/80 hover:border-amber-500/40 bg-slate-50 dark:bg-slate-800/60'
                    }`}
                  >
                    {str.looks[lookId]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Scopes Panel (RGB+Luma Histogram + RGB Parade Waveform) */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/75 p-3.5 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {str.scopesTitle}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" dir="ltr">
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {str.histogramLabel}
                </div>
                <canvas
                  ref={histCanvasRef}
                  width={256}
                  height={92}
                  className="w-full h-24 rounded-lg border border-slate-800 bg-[#090D14] block"
                />
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {str.waveformLabel}
                </div>
                <canvas
                  ref={waveCanvasRef}
                  width={240}
                  height={92}
                  className="w-full h-24 rounded-lg border border-slate-800 bg-[#090D14] block"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Controls Deck & Export Studio (5 cols) */}
        <div className="xl:col-span-5 space-y-4">
          {/* Tab Navigation */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 p-3 space-y-4">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-2.5">
              {(
                [
                  { id: 'basic', label: str.tabs.basic, Icon: Sliders },
                  { id: 'curves', label: str.tabs.curves, Icon: Layers },
                  { id: 'hsl', label: str.tabs.hsl, Icon: Sparkles },
                  { id: 'splitFx', label: str.tabs.splitFx, Icon: Film },
                  { id: 'matchBatch', label: str.tabs.matchBatch, Icon: Wand2 },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    activeTab === id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {label}
                </button>
              ))}
            </div>

            {/* TAB 1: Basic & LUT */}
            {activeTab === 'basic' && (
              <div className="space-y-3.5">
                <SliderRow
                  label={str.lutIntensity}
                  value={settings.lutIntensity}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(v) => setSettings((p) => ({ ...p, lutIntensity: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, lutIntensity: 85 }))}
                />
                <SliderRow
                  label={str.sliders.exposure}
                  value={settings.exposure}
                  min={-2.5}
                  max={2.5}
                  step={0.05}
                  onChange={(v) => setSettings((p) => ({ ...p, exposure: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, exposure: 0 }))}
                />
                <SliderRow
                  label={str.sliders.contrast}
                  value={settings.contrast}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(v) => setSettings((p) => ({ ...p, contrast: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, contrast: 0 }))}
                />
                <SliderRow
                  label={str.sliders.temperature}
                  value={settings.temperature}
                  min={-100}
                  max={100}
                  step={1}
                  gradientTrack="linear-gradient(90deg, #3b82f6 0%, #e2e8f0 50%, #f59e0b 100%)"
                  onChange={(v) => setSettings((p) => ({ ...p, temperature: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, temperature: 0 }))}
                />
                <SliderRow
                  label={str.sliders.tint}
                  value={settings.tint}
                  min={-100}
                  max={100}
                  step={1}
                  gradientTrack="linear-gradient(90deg, #22c55e 0%, #e2e8f0 50%, #ec4899 100%)"
                  onChange={(v) => setSettings((p) => ({ ...p, tint: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, tint: 0 }))}
                />
                <SliderRow
                  label={str.sliders.saturation}
                  value={settings.saturation}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(v) => setSettings((p) => ({ ...p, saturation: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, saturation: 0 }))}
                />
                <SliderRow
                  label={str.sliders.vibrance}
                  value={settings.vibrance}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(v) => setSettings((p) => ({ ...p, vibrance: v }))}
                  onDoubleClickReset={() => setSettings((p) => ({ ...p, vibrance: 0 }))}
                />
              </div>
            )}

            {/* TAB 2: Interactive SVG Tone Curves */}
            {activeTab === 'curves' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(['rgb', 'r', 'g', 'b'] as const).map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => setCurveChannel(ch)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap border ${
                          curveChannel === ch
                            ? 'border-amber-500 bg-amber-500/20 text-amber-600 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {str.curvesChannels[ch]}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        curves: {
                          ...prev.curves,
                          [curveChannel]: [
                            { x: 0, y: 0 },
                            { x: 1, y: 1 },
                          ],
                        },
                      }))
                    }
                    className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline whitespace-nowrap"
                  >
                    {str.resetCurve}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-800 bg-[#090D14] p-2" dir="ltr">
                  <svg
                    ref={curveSvgRef}
                    viewBox="0 0 200 200"
                    className="w-full h-56 touch-none cursor-crosshair block"
                    onPointerDown={handleCurvePointerDown}
                    onPointerMove={handleCurvePointerMove}
                    onPointerUp={() => {
                      draggingCurveIdxRef.current = null;
                    }}
                  >
                    {/* Grid */}
                    {[50, 100, 150].map((v) => (
                      <g key={v}>
                        <line x1={v} y1={0} x2={v} y2={200} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                        <line x1={0} y1={v} x2={200} y2={v} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
                      </g>
                    ))}
                    <line x1={0} y1={200} x2={200} y2={0} stroke="rgba(255,255,255,0.14)" strokeDasharray="3 3" />

                    <path
                      d={curveSvgPath}
                      fill="none"
                      stroke={
                        curveChannel === 'r'
                          ? '#F87171'
                          : curveChannel === 'g'
                          ? '#4ADE80'
                          : curveChannel === 'b'
                          ? '#60A5FA'
                          : '#F8FAFC'
                      }
                      strokeWidth="2.5"
                    />

                    {currentCurvePoints.map((pt, idx) => (
                      <circle
                        key={`${idx}-${pt.x.toFixed(3)}`}
                        cx={pt.x * 200}
                        cy={(1 - pt.y) * 200}
                        r={5}
                        fill="#F59E0B"
                        stroke="#0F172A"
                        strokeWidth={1.5}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          handleCurveDoubleClickPoint(idx);
                        }}
                      />
                    ))}
                  </svg>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{str.curvesHint}</p>
              </div>
            )}

            {/* TAB 3: 6-Band HSL Mixer */}
            {activeTab === 'hsl' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {HSL_BANDS.map(({ key, swatch }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveHslBand(key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                        activeHslBand === key
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: swatch }}
                      />
                      {str.hslBands[key]}
                    </button>
                  ))}
                </div>

                <SliderRow
                  label={str.hslHue}
                  value={currentHsl.hue}
                  min={-45}
                  max={45}
                  step={1}
                  suffix="°"
                  onChange={(v) =>
                    setSettings((p) => ({
                      ...p,
                      hsl: { ...p.hsl, [activeHslBand]: { ...p.hsl[activeHslBand], hue: v } },
                    }))
                  }
                  onDoubleClickReset={() =>
                    setSettings((p) => ({
                      ...p,
                      hsl: { ...p.hsl, [activeHslBand]: { ...p.hsl[activeHslBand], hue: 0 } },
                    }))
                  }
                />
                <SliderRow
                  label={str.hslSat}
                  value={currentHsl.sat}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(v) =>
                    setSettings((p) => ({
                      ...p,
                      hsl: { ...p.hsl, [activeHslBand]: { ...p.hsl[activeHslBand], sat: v } },
                    }))
                  }
                  onDoubleClickReset={() =>
                    setSettings((p) => ({
                      ...p,
                      hsl: { ...p.hsl, [activeHslBand]: { ...p.hsl[activeHslBand], sat: 0 } },
                    }))
                  }
                />
                <SliderRow
                  label={str.hslLum}
                  value={currentHsl.lum}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(v) =>
                    setSettings((p) => ({
                      ...p,
                      hsl: { ...p.hsl, [activeHslBand]: { ...p.hsl[activeHslBand], lum: v } },
                    }))
                  }
                  onDoubleClickReset={() =>
                    setSettings((p) => ({
                      ...p,
                      hsl: { ...p.hsl, [activeHslBand]: { ...p.hsl[activeHslBand], lum: 0 } },
                    }))
                  }
                />
              </div>
            )}

            {/* TAB 4: Split Toning & Film FX */}
            {activeTab === 'splitFx' && (
              <div className="space-y-3">
                <SliderRow
                  label={str.sliders.shadowHue}
                  value={settings.splitToning.shadowHue}
                  min={0}
                  max={360}
                  step={1}
                  suffix="°"
                  gradientTrack="linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)"
                  onChange={(v) =>
                    setSettings((p) => ({ ...p, splitToning: { ...p.splitToning, shadowHue: v } }))
                  }
                />
                <SliderRow
                  label={str.sliders.shadowSat}
                  value={settings.splitToning.shadowSat}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(v) =>
                    setSettings((p) => ({ ...p, splitToning: { ...p.splitToning, shadowSat: v } }))
                  }
                />
                <SliderRow
                  label={str.sliders.highlightHue}
                  value={settings.splitToning.highlightHue}
                  min={0}
                  max={360}
                  step={1}
                  suffix="°"
                  gradientTrack="linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)"
                  onChange={(v) =>
                    setSettings((p) => ({ ...p, splitToning: { ...p.splitToning, highlightHue: v } }))
                  }
                />
                <SliderRow
                  label={str.sliders.highlightSat}
                  value={settings.splitToning.highlightSat}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(v) =>
                    setSettings((p) => ({ ...p, splitToning: { ...p.splitToning, highlightSat: v } }))
                  }
                />
                <SliderRow
                  label={str.sliders.splitBalance}
                  value={settings.splitToning.balance}
                  min={-100}
                  max={100}
                  step={1}
                  onChange={(v) =>
                    setSettings((p) => ({ ...p, splitToning: { ...p.splitToning, balance: v } }))
                  }
                />
                <hr className="border-slate-200 dark:border-slate-800" />
                <SliderRow
                  label={str.sliders.vignette}
                  value={settings.vignette}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(v) => setSettings((p) => ({ ...p, vignette: v }))}
                />
                <SliderRow
                  label={str.sliders.halation}
                  value={settings.halation}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(v) => setSettings((p) => ({ ...p, halation: v }))}
                />
                <SliderRow
                  label={str.sliders.filmGrain}
                  value={settings.filmGrain}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(v) => setSettings((p) => ({ ...p, filmGrain: v }))}
                />
                <SliderRow
                  label={str.sliders.grainSize}
                  value={settings.grainSize}
                  min={1}
                  max={3}
                  step={0.5}
                  onChange={(v) => setSettings((p) => ({ ...p, grainSize: v }))}
                />
              </div>
            )}

            {/* TAB 5: Match This Look + Batch ZIP */}
            {activeTab === 'matchBatch' && (
              <div className="space-y-4">
                {/* Match This Look */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
                  <div className="text-xs font-bold">{str.matchTitle}</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{str.matchSubtitle}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => refInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      {str.uploadRefImage}
                    </button>
                    {refImageName && (
                      <button
                        type="button"
                        onClick={() => {
                          setRefMoments(null);
                          setRefImageName(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 text-rose-500 text-xs px-2.5 py-1.5 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {str.clearRef}
                      </button>
                    )}
                  </div>
                  {refImageName && (
                    <div className="space-y-2 pt-1">
                      <div className="text-[11px] font-mono text-amber-500 truncate">{refImageName}</div>
                      <SliderRow
                        label={str.matchStrength}
                        value={matchStrength}
                        min={0}
                        max={100}
                        step={1}
                        suffix="%"
                        onChange={setMatchStrength}
                      />
                    </div>
                  )}
                </div>

                {/* Batch Grade ZIP */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 space-y-2.5">
                  <div className="text-xs font-bold">{str.batchTitle}</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{str.batchSubtitle}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => batchInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {str.pickBatchFiles} ({batchFiles.length})
                    </button>
                    <button
                      type="button"
                      disabled={batchFiles.length === 0 || batchProgress !== null}
                      onClick={() => void handleRunBatchZip()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white font-semibold text-xs px-3 py-1.5 whitespace-nowrap"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      {str.exportBatchZip}
                    </button>
                  </div>
                  {batchProgress && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-mono tabular-nums">
                        <span>{str.batchProgress}</span>
                        <span>
                          {batchProgress.done}/{batchProgress.total}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${(batchProgress.done / Math.max(1, batchProgress.total)) * 100}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Export Studio Card */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {str.exportTitle}
              </span>
              <div className="flex items-center gap-1" dir="ltr">
                {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExportFormat(fmt)}
                    className={`rounded-md px-2 py-1 text-[11px] font-bold uppercase border ${
                      exportFormat === fmt
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {fmt === 'jpeg' ? 'JPG' : fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleDownloadFullImage()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2.5 px-4 whitespace-nowrap transition-colors"
            >
              <Download className="w-4 h-4" />
              {str.downloadImage} ({exportFormat === 'jpeg' ? 'JPG' : exportFormat.toUpperCase()})
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDownloadCube}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold text-xs py-2 px-3 whitespace-nowrap"
              >
                <FileCode2 className="w-3.5 h-3.5 text-amber-500" />
                {str.downloadCube}
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadComparison()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold text-xs py-2 px-3 whitespace-nowrap"
              >
                <Columns className="w-3.5 h-3.5 text-amber-500" />
                {str.downloadBeforeAfter}
              </button>
            </div>

            <div className="flex items-center justify-end gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => setComparisonExportStyle('split')}
                className={`rounded px-2 py-0.5 font-medium ${
                  comparisonExportStyle === 'split'
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                {str.comparisonSplit}
              </button>
              <button
                type="button"
                onClick={() => setComparisonExportStyle('side-by-side')}
                className={`rounded px-2 py-0.5 font-medium ${
                  comparisonExportStyle === 'side-by-side'
                    ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300'
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                {str.comparisonSideBySide}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
