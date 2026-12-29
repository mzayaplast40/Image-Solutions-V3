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
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  EyeOff,
  FolderArchive,
  Highlighter,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Lock,
  MousePointer2,
  Palette,
  RotateCcw,
  Save,
  ScanSearch,
  Share2,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { getShadowBeautifierStrings } from '../../i18n/shadowMockupUpgradeStrings.ts';
import { formatBytes, loadImageFromFile, loadImageFromSrc } from '../../lib/imageEngine.ts';
import { buildZipArchive } from '../../lib/zipArchive.ts';
import {
  CURATED_BACKDROP_PRESETS,
  extractMagicAutoBackdropFromImage,
  type BackdropCategory,
  type ProceduralTextureMode,
} from '../../lib/shadowBeautifierBackdrops.ts';
import {
  CODE_THEMES,
  DEFAULT_BEAUTIFIER_STATE,
  DEFAULT_CODE_SETTINGS,
  SOCIAL_SIZE_PRESETS,
  computeBeautifierLayout,
  decodeBeautifierPresetHash,
  encodeBeautifierPresetHash,
  loadSavedBeautifierPresets,
  renderBeautifiedCanvas,
  renderCodeToCanvas,
  runLocalOcrRedactionScan,
  saveBeautifierPresets,
  type AnnotationItem,
  type AnnotationKind,
  type BeautifierFrameStyle,
  type BeautifierState,
  type CodeLanguage,
  type CodeSettings,
  type CodeThemeId,
  type RedactionBox,
  type RedactionStyle,
  type SavedBeautifierPreset,
  type SocialSizePresetId,
} from '../../lib/shadowBeautifierCodeAndLayers.ts';
import { useHistory } from '../../hooks/useHistory.ts';
import { HistoryControls } from './HistoryControls.tsx';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';

type InputMode = 'image' | 'code';
type ControlTab = 'backdrop' | 'frame' | 'annotate' | 'export';
type ActiveTool = 'select' | 'redact' | AnnotationKind;

interface HistorySnapshot {
  style: BeautifierState;
  redactions: RedactionBox[];
  annotations: AnnotationItem[];
}

function createBuiltInScreenshotSampleUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="780" viewBox="0 0 1280 780">
    <defs>
      <linearGradient id="cardGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#7c3aed"/>
        <stop offset="100%" stop-color="#c209c1"/>
      </linearGradient>
    </defs>
    <rect width="1280" height="780" fill="#0f172a"/>
    <rect x="0" y="0" width="260" height="780" fill="#111827"/>
    <circle cx="52" cy="54" r="18" fill="url(#cardGrad)"/>
    <rect x="84" y="42" width="128" height="22" rx="6" fill="#f8fafc"/>
    <rect x="28" y="114" width="204" height="40" rx="10" fill="#1e293b"/>
    <rect x="28" y="170" width="170" height="16" rx="8" fill="#334155"/>
    <rect x="28" y="210" width="188" height="16" rx="8" fill="#334155"/>
    <rect x="28" y="250" width="150" height="16" rx="8" fill="#334155"/>
    <rect x="300" y="40" width="936" height="220" rx="22" fill="url(#cardGrad)"/>
    <rect x="344" y="84" width="380" height="32" rx="10" fill="#ffffff"/>
    <rect x="344" y="136" width="520" height="18" rx="9" fill="#f5d0fe" opacity="0.88"/>
    <rect x="344" y="180" width="170" height="44" rx="12" fill="#0f172a"/>
    <rect x="300" y="294" width="292" height="200" rx="18" fill="#1e293b" stroke="#334155" stroke-width="2"/>
    <rect x="622" y="294" width="292" height="200" rx="18" fill="#1e293b" stroke="#334155" stroke-width="2"/>
    <rect x="944" y="294" width="292" height="200" rx="18" fill="#1e293b" stroke="#334155" stroke-width="2"/>
    <circle cx="352" cy="348" r="24" fill="#38bdf8" opacity="0.22"/>
    <circle cx="674" cy="348" r="24" fill="#a855f7" opacity="0.25"/>
    <circle cx="996" cy="348" r="24" fill="#10b981" opacity="0.25"/>
    <rect x="330" y="394" width="180" height="24" rx="8" fill="#f8fafc"/>
    <rect x="652" y="394" width="195" height="24" rx="8" fill="#f8fafc"/>
    <rect x="974" y="394" width="175" height="24" rx="8" fill="#f8fafc"/>
    <rect x="300" y="528" width="936" height="212" rx="18" fill="#1e293b" stroke="#334155" stroke-width="2"/>
    <path d="M350 690 C440 610, 540 660, 640 590 C750 530, 860 630, 970 570 C1060 530, 1130 575, 1190 555" fill="none" stroke="#c084fc" stroke-width="8" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  quality: number
): Promise<Blob> {
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Export failed'));
      },
      mime,
      mime === 'image/png' ? undefined : quality
    );
  });
}

const FRAME_STYLE_LIST: ReadonlyArray<{ id: BeautifierFrameStyle; label: string }> = [
  { id: 'macos-dark', label: 'macOS Dark' },
  { id: 'macos-light', label: 'macOS Light' },
  { id: 'browser-dark', label: 'Browser Dark' },
  { id: 'browser-light', label: 'Browser Light' },
  { id: 'arc', label: 'Arc' },
  { id: 'glass', label: 'Glass' },
  { id: 'outline', label: 'Outline' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'sticker', label: 'Sticker' },
  { id: 'none', label: 'Clean' },
];

const BACKDROP_CATEGORIES: ReadonlyArray<BackdropCategory> = ['vivid', 'light', 'dark', 'mesh', 'utility'];
const CODE_LANGUAGES: ReadonlyArray<CodeLanguage> = ['ts', 'js', 'python', 'html', 'css', 'json'];

export function ShadowMockupWorkbench() {
  const { lang: language } = useApp();
  const isRtl = language === 'ar' || language === 'ur';
  const dir: 'rtl' | 'ltr' = isRtl ? 'rtl' : 'ltr';
  const ui = useMemo(() => getShadowBeautifierStrings(language), [language]);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImageRef = useRef<HTMLImageElement | null>(null);
  const uploadedBackdropRef = useRef<HTMLImageElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const bgObjectUrlRef = useRef<string | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const initialHistory = useMemo<HistorySnapshot>(() => {
    const hashPatch =
      typeof window !== 'undefined' ? decodeBeautifierPresetHash(window.location.hash) : null;
    return {
      style: {
        ...DEFAULT_BEAUTIFIER_STATE,
        rtlChrome: isRtl,
        ...(hashPatch ?? {}),
      },
      redactions: [],
      annotations: [],
    };
  }, [isRtl]);

  const history = useHistory<HistorySnapshot>(initialHistory, { maxSteps: 30, debounceMs: 180 });
  const { style, redactions, annotations } = history.state;

  const updateStyle = useCallback(
    (patch: Partial<BeautifierState>) => {
      history.set((prev) => ({ ...prev, style: { ...prev.style, ...patch } }));
    },
    [history]
  );

  const [inputMode, setInputMode] = useState<InputMode>('image');
  const [codeSettings, setCodeSettings] = useState<CodeSettings>(DEFAULT_CODE_SETTINGS);
  const [sourceName, setSourceName] = useState('');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number } | null>(null);
  const [outputDims, setOutputDims] = useState<{ w: number; h: number } | null>(null);
  const [activeTab, setActiveTab] = useState<ControlTab>('backdrop');
  const [backdropCat, setBackdropCat] = useState<BackdropCategory>('vivid');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [activeTool, setActiveTool] = useState<ActiveTool>('select');
  const [redactionStyle, setRedactionStyle] = useState<RedactionStyle>('black-bar');
  const [annColor, setAnnColor] = useState('#F43F5E');
  const [annStroke, setAnnStroke] = useState(5);
  const [annText, setAnnText] = useState(isRtl ? 'ملاحظة مهمة' : 'Key Highlight');
  const [selectedItem, setSelectedItem] = useState<{ kind: 'redaction' | 'annotation'; id: string } | null>(null);

  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);

  const [exportFormat, setExportFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [exportScale, setExportScale] = useState<number>(1);
  const [exportQuality, setExportQuality] = useState<number>(0.94);
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [copiedImg, setCopiedImg] = useState(false);
  const [hashCopied, setHashCopied] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  const [selectedPackIds, setSelectedPackIds] = useState<SocialSizePresetId[]>(
    SOCIAL_SIZE_PRESETS.filter((p) => p.defaultSelectedForPack).map((p) => p.id)
  );
  const [isPackingZip, setIsPackingZip] = useState(false);

  const [savedPresets, setSavedPresets] = useState<SavedBeautifierPreset[]>(() =>
    loadSavedBeautifierPresets()
  );
  const [presetNameInput, setPresetNameInput] = useState('');

  const dragRef = useRef<{
    mode: 'draw' | 'move';
    tool: ActiveTool;
    startNx: number;
    startNy: number;
    targetKind?: 'redaction' | 'annotation';
    targetId?: string;
    origX?: number;
    origY?: number;
    origX2?: number;
    origY2?: number;
  } | null>(null);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      if (bgObjectUrlRef.current) URL.revokeObjectURL(bgObjectUrlRef.current);
    };
  }, []);

  // Build active source canvas/image
  const getActiveSource = useCallback((): (CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number }) | null => {
    if (inputMode === 'code') {
      return renderCodeToCanvas(codeSettings);
    }
    return sourceImageRef.current;
  }, [inputMode, codeSettings]);

  const codePreviewCanvas = useMemo(() => {
    if (inputMode !== 'code' || typeof document === 'undefined') return null;
    return renderCodeToCanvas(codeSettings);
  }, [inputMode, codeSettings]);

  const activeSourceForEffect = inputMode === 'code' ? codePreviewCanvas : sourceImageRef.current;

  const runMagicAutoBackdrop = useCallback(
    (
      src?: (CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number }) | null,
      seedOverride?: number
    ) => {
      const target = src ?? getActiveSource();
      if (!target) return;
      const seed = seedOverride ?? Math.floor(Math.random() * 99999) + 1;
      const result = extractMagicAutoBackdropFromImage(target, seed, style.autoLocks);
      updateStyle({
        backdropMode: 'auto',
        autoColors: result.colors,
        meshSeed: result.seed,
      });
    },
    [getActiveSource, style.autoLocks, updateStyle]
  );

  const loadImageFile = useCallback(
    async (file: File, triggerAutoBackdrop = false) => {
      try {
        setErrorMsg(null);
        const { image, objectUrl } = await loadImageFromFile(file);
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = objectUrl;
        sourceImageRef.current = image;
        setInputMode('image');
        setSourceName(file.name || 'screenshot.png');
        setSourceDims({ w: image.naturalWidth, h: image.naturalHeight });
        setSelectedItem(null);
        setOcrStatus(null);
        if (triggerAutoBackdrop) {
          const seed = Math.floor(Math.random() * 99999) + 1;
          const result = extractMagicAutoBackdropFromImage(image, seed, style.autoLocks);
          updateStyle({
            backdropMode: 'auto',
            autoColors: result.colors,
            meshSeed: result.seed,
          });
        }
        setRenderTick((t) => t + 1);
      } catch {
        setErrorMsg(isRtl ? 'تعذّر قراءة الصورة المحددة.' : 'Could not decode the selected image.');
      }
    },
    [isRtl, style.autoLocks, updateStyle]
  );

  const loadSampleScreenshot = useCallback(async () => {
    try {
      setErrorMsg(null);
      const img = await loadImageFromSrc(createBuiltInScreenshotSampleUrl());
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      sourceImageRef.current = img;
      setInputMode('image');
      setSourceName('sample-ui-dashboard.png');
      setSourceDims({ w: img.naturalWidth, h: img.naturalHeight });
      setRenderTick((t) => t + 1);
    } catch {
      setErrorMsg(isRtl ? 'تعذّر تحميل العينة.' : 'Could not load sample screenshot.');
    }
  }, [isRtl]);

  // Load sample on first mount so preview is alive immediately
  useEffect(() => {
    void loadSampleScreenshot();
  }, [loadSampleScreenshot]);

  // Global Ctrl+V / Cmd+V paste + keyboard shortcuts (Undo/Redo/Delete)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            e.preventDefault();
            void loadImageFile(blob, true); // Run Magic Auto-Backdrop automatically on paste!
            return;
          }
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField = target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.tagName === 'SELECT');
      if (inField) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedItem) {
        e.preventDefault();
        history.set((prev) => ({
          ...prev,
          redactions:
            selectedItem.kind === 'redaction'
              ? prev.redactions.filter((r) => r.id !== selectedItem.id)
              : prev.redactions,
          annotations:
            selectedItem.kind === 'annotation'
              ? prev.annotations.filter((a) => a.id !== selectedItem.id)
              : prev.annotations,
        }));
        setSelectedItem(null);
      }
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [history, loadImageFile, selectedItem]);

  // Live Preview Render
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const src = activeSourceForEffect;
    if (!canvas || !src) return;

    const layout = renderBeautifiedCanvas(canvas, {
      source: src,
      uploadedBackdrop: uploadedBackdropRef.current,
      state: style,
      redactions,
      annotations,
      maxPreviewDimension: 1500,
      exportScale: 1,
      watermarkLabel: ui.watermarkLabel,
      isRtl,
      selectionOverlay: selectedItem,
    });
    setOutputDims({
      w: Math.round(layout.canvasWidth * exportScale),
      h: Math.round(layout.canvasHeight * exportScale),
    });

    // Estimate export size lazily via small preview canvas
    const timer = window.setTimeout(() => {
      canvas.toBlob(
        (b) => {
          if (b) {
            const areaFactor =
              (layout.canvasWidth * layout.canvasHeight * exportScale * exportScale) /
              Math.max(1, canvas.width * canvas.height);
            setEstimatedBytes(Math.round(b.size * Math.sqrt(Math.max(0.5, areaFactor))));
          }
        },
        exportFormat,
        exportFormat === 'image/png' ? undefined : exportQuality
      );
    }, 180);

    return () => window.clearTimeout(timer);
  }, [
    activeSourceForEffect,
    style,
    redactions,
    annotations,
    selectedItem,
    exportFormat,
    exportQuality,
    exportScale,
    ui.watermarkLabel,
    isRtl,
    renderTick,
  ]);

  // Map pointer event on preview canvas to normalized [0..1] content coords
  const pointerToContentNorm = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>): { nx: number; ny: number; inside: boolean } | null => {
      const canvas = previewCanvasRef.current;
      const src = activeSourceForEffect;
      if (!canvas || !src) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;

      const srcW = src instanceof HTMLImageElement ? src.naturalWidth || 1280 : src.width || 1280;
      const srcH = src instanceof HTMLImageElement ? src.naturalHeight || 720 : src.height || 720;
      const layout = computeBeautifierLayout(srcW, srcH, style);
      const canvasX = ((e.clientX - rect.left) / rect.width) * layout.canvasWidth;
      const canvasY = ((e.clientY - rect.top) / rect.height) * layout.canvasHeight;

      const nx = (canvasX - layout.imageX) / Math.max(1, layout.imageWidth);
      const ny = (canvasY - layout.imageY) / Math.max(1, layout.imageHeight);
      return {
        nx: Math.max(0, Math.min(1, nx)),
        ny: Math.max(0, Math.min(1, ny)),
        inside: nx >= -0.02 && nx <= 1.02 && ny >= -0.02 && ny <= 1.02,
      };
    },
    [activeSourceForEffect, style]
  );

  const handleCanvasPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const pt = pointerToContentNorm(e);
      if (!pt || !pt.inside) return;

      e.currentTarget.setPointerCapture(e.pointerId);

      if (activeTool === 'select') {
        // Hit test annotations (reverse order)
        for (let i = annotations.length - 1; i >= 0; i--) {
          const a = annotations[i];
          const minX = Math.min(a.x, a.x2) - 0.04;
          const maxX = Math.max(a.x, a.x2) + 0.04;
          const minY = Math.min(a.y, a.y2) - 0.04;
          const maxY = Math.max(a.y, a.y2) + 0.04;
          if (pt.nx >= minX && pt.nx <= maxX && pt.ny >= minY && pt.ny <= maxY) {
            setSelectedItem({ kind: 'annotation', id: a.id });
            dragRef.current = {
              mode: 'move',
              tool: 'select',
              startNx: pt.nx,
              startNy: pt.ny,
              targetKind: 'annotation',
              targetId: a.id,
              origX: a.x,
              origY: a.y,
              origX2: a.x2,
              origY2: a.y2,
            };
            return;
          }
        }
        // Hit test redactions
        for (let i = redactions.length - 1; i >= 0; i--) {
          const r = redactions[i];
          if (pt.nx >= r.x && pt.nx <= r.x + r.w && pt.ny >= r.y && pt.ny <= r.y + r.h) {
            setSelectedItem({ kind: 'redaction', id: r.id });
            dragRef.current = {
              mode: 'move',
              tool: 'select',
              startNx: pt.nx,
              startNy: pt.ny,
              targetKind: 'redaction',
              targetId: r.id,
              origX: r.x,
              origY: r.y,
            };
            return;
          }
        }
        setSelectedItem(null);
        return;
      }

      if (activeTool === 'step') {
        const nextNum = annotations.filter((a) => a.kind === 'step').length + 1;
        const item: AnnotationItem = {
          id: `ann-${Date.now()}`,
          kind: 'step',
          x: pt.nx,
          y: pt.ny,
          x2: pt.nx,
          y2: pt.ny,
          color: annColor,
          strokeWidth: annStroke,
          stepNumber: nextNum,
        };
        history.set((prev) => ({ ...prev, annotations: [...prev.annotations, item] }));
        setSelectedItem({ kind: 'annotation', id: item.id });
        return;
      }

      if (activeTool === 'text') {
        const item: AnnotationItem = {
          id: `ann-${Date.now()}`,
          kind: 'text',
          x: pt.nx,
          y: pt.ny,
          x2: pt.nx,
          y2: pt.ny,
          color: annColor,
          strokeWidth: annStroke,
          text: annText || (isRtl ? 'نص' : 'Note'),
          fontSize: 28,
        };
        history.set((prev) => ({ ...prev, annotations: [...prev.annotations, item] }));
        setSelectedItem({ kind: 'annotation', id: item.id });
        return;
      }

      // Draw modes: redact, arrow, box, spotlight, highlighter
      const id = `${activeTool === 'redact' ? 'red' : 'ann'}-${Date.now()}`;
      if (activeTool === 'redact') {
        const newRed: RedactionBox = {
          id,
          x: pt.nx,
          y: pt.ny,
          w: 0.01,
          h: 0.01,
          style: redactionStyle,
          kind: 'manual',
        };
        history.set((prev) => ({ ...prev, redactions: [...prev.redactions, newRed] }));
        setSelectedItem({ kind: 'redaction', id });
        dragRef.current = { mode: 'draw', tool: 'redact', startNx: pt.nx, startNy: pt.ny, targetKind: 'redaction', targetId: id };
      } else {
        const newAnn: AnnotationItem = {
          id,
          kind: activeTool,
          x: pt.nx,
          y: pt.ny,
          x2: pt.nx + 0.01,
          y2: pt.ny + 0.01,
          color: activeTool === 'highlighter' ? '#FACC15' : annColor,
          strokeWidth: annStroke,
        };
        history.set((prev) => ({ ...prev, annotations: [...prev.annotations, newAnn] }));
        setSelectedItem({ kind: 'annotation', id });
        dragRef.current = { mode: 'draw', tool: activeTool, startNx: pt.nx, startNy: pt.ny, targetKind: 'annotation', targetId: id };
      }
    },
    [activeTool, annotations, redactions, pointerToContentNorm, annColor, annStroke, annText, redactionStyle, history, isRtl]
  );

  const handleCanvasPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      if (!drag) return;
      const pt = pointerToContentNorm(e);
      if (!pt) return;

      if (drag.mode === 'move' && drag.targetId) {
        const dx = pt.nx - drag.startNx;
        const dy = pt.ny - drag.startNy;
        if (drag.targetKind === 'redaction') {
          history.set((prev) => ({
            ...prev,
            redactions: prev.redactions.map((r) =>
              r.id === drag.targetId
                ? {
                    ...r,
                    x: Math.max(0, Math.min(1 - r.w, (drag.origX ?? r.x) + dx)),
                    y: Math.max(0, Math.min(1 - r.h, (drag.origY ?? r.y) + dy)),
                  }
                : r
            ),
          }));
        } else {
          history.set((prev) => ({
            ...prev,
            annotations: prev.annotations.map((a) =>
              a.id === drag.targetId
                ? {
                    ...a,
                    x: Math.max(0, Math.min(1, (drag.origX ?? a.x) + dx)),
                    y: Math.max(0, Math.min(1, (drag.origY ?? a.y) + dy)),
                    x2: Math.max(0, Math.min(1, (drag.origX2 ?? a.x2) + dx)),
                    y2: Math.max(0, Math.min(1, (drag.origY2 ?? a.y2) + dy)),
                  }
                : a
            ),
          }));
        }
        return;
      }

      if (drag.mode === 'draw' && drag.targetId) {
        if (drag.targetKind === 'redaction') {
          const x = Math.min(drag.startNx, pt.nx);
          const y = Math.min(drag.startNy, pt.ny);
          const w = Math.max(0.01, Math.abs(pt.nx - drag.startNx));
          const h = Math.max(0.01, Math.abs(pt.ny - drag.startNy));
          history.set((prev) => ({
            ...prev,
            redactions: prev.redactions.map((r) => (r.id === drag.targetId ? { ...r, x, y, w, h } : r)),
          }));
        } else {
          history.set((prev) => ({
            ...prev,
            annotations: prev.annotations.map((a) =>
              a.id === drag.targetId ? { ...a, x2: pt.nx, y2: pt.ny } : a
            ),
          }));
        }
      }
    },
    [pointerToContentNorm, history]
  );

  const handleCanvasPointerUp = useCallback(() => {
    dragRef.current = null;
  }, []);

  // Offline OCR Secret Detection
  const handleRunOcrScan = useCallback(async () => {
    const src = getActiveSource();
    if (!src || isScanningOcr) return;
    setIsScanningOcr(true);
    setOcrProgress(0);
    setOcrStatus(null);
    setErrorMsg(null);
    try {
      const hits = await runLocalOcrRedactionScan(src, redactionStyle, setOcrProgress);
      if (hits.length === 0) {
        setOcrStatus(ui.ocrNoHits);
      } else {
        history.set((prev) => ({ ...prev, redactions: [...prev.redactions, ...hits] }));
        setOcrStatus(`${hits.length} — ${ui.ocrFoundHits}`);
      }
    } catch {
      setErrorMsg(isRtl ? 'تعذّر تشغيل الفحص المحلي OCR.' : 'Local OCR scan failed.');
    } finally {
      setIsScanningOcr(false);
    }
  }, [getActiveSource, isScanningOcr, redactionStyle, history, ui.ocrNoHits, ui.ocrFoundHits, isRtl]);

  const handleUploadBackdrop = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { image, objectUrl } = await loadImageFromFile(file);
      if (bgObjectUrlRef.current) URL.revokeObjectURL(bgObjectUrlRef.current);
      bgObjectUrlRef.current = objectUrl;
      uploadedBackdropRef.current = image;
      updateStyle({ backdropMode: 'uploaded-image' });
      setRenderTick((t) => t + 1);
    } catch {
      setErrorMsg(isRtl ? 'تعذّر تحميل صورة الخلفية.' : 'Failed to load backdrop image.');
    } finally {
      e.target.value = '';
    }
  };

  // Full-resolution export helper
  const renderExportBlob = useCallback(
    async (sizeOverride?: SocialSizePresetId): Promise<{ blob: Blob; ext: string }> => {
      const src = getActiveSource();
      if (!src) throw new Error('No source');
      const off = document.createElement('canvas');
      renderBeautifiedCanvas(off, {
        source: src,
        uploadedBackdrop: uploadedBackdropRef.current,
        state: sizeOverride ? { ...style, sizePreset: sizeOverride } : style,
        redactions,
        annotations,
        exportScale: sizeOverride ? 1 : exportScale,
        watermarkLabel: ui.watermarkLabel,
        isRtl,
        selectionOverlay: null, // Never export selection boxes
      });
      const blob = await canvasToBlob(off, exportFormat, exportQuality);
      const ext = exportFormat === 'image/jpeg' ? 'jpg' : exportFormat === 'image/webp' ? 'webp' : 'png';
      return { blob, ext };
    },
    [getActiveSource, style, redactions, annotations, exportScale, exportFormat, exportQuality, ui.watermarkLabel, isRtl]
  );

  const handleDownload = async () => {
    try {
      const { blob, ext } = await renderExportBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const base = (inputMode === 'code' ? `code-${codeSettings.language}` : sourceName || 'screenshot').replace(/\.[^.]+$/, '');
      a.href = url;
      a.download = `${base}-beautified-${exportScale}x.${ext}`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setErrorMsg(isRtl ? 'تعذّر تصدير الصورة.' : 'Could not export image.');
    }
  };

  const handleCopyImage = async () => {
    try {
      const src = getActiveSource();
      if (!src) return;
      const off = document.createElement('canvas');
      renderBeautifiedCanvas(off, {
        source: src,
        uploadedBackdrop: uploadedBackdropRef.current,
        state: style,
        redactions,
        annotations,
        exportScale: Math.min(2, exportScale),
        watermarkLabel: ui.watermarkLabel,
        isRtl,
      });
      const pngBlob = await canvasToBlob(off, 'image/png', 1);
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      setCopiedImg(true);
      window.setTimeout(() => setCopiedImg(false), 2000);
    } catch {
      setErrorMsg(isRtl ? 'النسخ غير متاح في هذا المتصفح.' : 'Clipboard image copy is unavailable here.');
    }
  };

  const handleShare = async () => {
    try {
      const { blob, ext } = await renderExportBlob();
      const file = new File([blob], `beautified.${ext}`, { type: blob.type });
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Screenshot Beautifier' });
      } else {
        await handleDownload();
      }
    } catch {
      // ignore cancel
    }
  };

  const handleExportPackZip = async () => {
    if (selectedPackIds.length === 0 || isPackingZip) return;
    setIsPackingZip(true);
    try {
      const entries: { name: string; data: Uint8Array }[] = [];
      for (const presetId of selectedPackIds) {
        const { blob, ext } = await renderExportBlob(presetId);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        entries.push({ name: `screenshot-${presetId}.${ext}`, data: bytes });
      }
      const zipBytes = buildZipArchive(entries);
      const copyBuf = new Uint8Array(zipBytes.byteLength);
      copyBuf.set(zipBytes);
      const zipBlob = new Blob([copyBuf], { type: 'application/zip' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `social-frame-pack-${selectedPackIds.length}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setErrorMsg(isRtl ? 'تعذّر إنشاء ملف ZIP.' : 'Could not create ZIP archive.');
    } finally {
      setIsPackingZip(false);
    }
  };

  const handleSavePreset = () => {
    const name = presetNameInput.trim() || `Style ${savedPresets.length + 1}`;
    const item: SavedBeautifierPreset = {
      id: `preset-${Date.now()}`,
      name,
      createdAt: Date.now(),
      state: style,
    };
    const next = [item, ...savedPresets].slice(0, 24);
    setSavedPresets(next);
    saveBeautifierPresets(next);
    setPresetNameInput('');
  };

  const handleCopyPresetHash = async () => {
    const hash = encodeBeautifierPresetHash(style);
    const fullUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setHashCopied(true);
      window.setTimeout(() => setHashCopied(false), 2000);
    } catch {
      window.location.hash = hash;
    }
  };

  const handleDropFile = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void loadImageFile(file, false);
    }
  };

  const filteredBackdrops = useMemo(
    () => CURATED_BACKDROP_PRESETS.filter((p) => p.category === backdropCat),
    [backdropCat]
  );

  const renderControlsBody = () => (
    <div className="space-y-4">
      {/* Tab Bar */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
        {(
          [
            { id: 'backdrop', label: ui.tabBackdrop, Icon: Palette },
            { id: 'frame', label: ui.tabFrame, Icon: Layers },
            { id: 'annotate', label: ui.tabAnnotate, Icon: EyeOff },
            { id: 'export', label: ui.tabExport, Icon: Download },
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition ${
              activeTab === id
                ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {/* BACKDROP TAB */}
      {activeTab === 'backdrop' && (
        <div className="space-y-4">
          {/* Magic Auto-Backdrop */}
          <div className="rounded-xl border border-violet-200/70 bg-gradient-to-br from-violet-50 to-fuchsia-50/70 p-3 dark:border-violet-800/60 dark:from-violet-950/40 dark:to-fuchsia-950/30">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-violet-800 dark:text-violet-200">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{ui.magicBackdrop}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => runMagicAutoBackdrop(undefined, Math.floor(Math.random() * 99999) + 1)}
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-700"
                >
                  <Shuffle className="h-3 w-3" />
                  {ui.shuffleBtn}
                </button>
              </div>
            </div>
            <p className="mt-1 text-[10px] text-violet-700/80 dark:text-violet-300/80">{ui.magicAutoHint}</p>
            <div className="mt-2.5 grid grid-cols-4 gap-2">
              {style.autoColors.slice(0, 4).map((hex, idx) => {
                const locked = Boolean(style.autoLocks[idx]);
                return (
                  <div key={idx} className="flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const nextLocks = [...style.autoLocks];
                        nextLocks[idx] = locked ? null : hex;
                        updateStyle({ autoLocks: nextLocks, backdropMode: 'auto' });
                      }}
                      title={locked ? ui.unlockColor : ui.lockColor}
                      className={`group relative h-8 w-full rounded-lg border-2 transition ${
                        locked ? 'border-slate-900 dark:border-white' : 'border-white/70 dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: hex }}
                    >
                      <span className="absolute inset-0 flex items-center justify-center rounded-md bg-black/25 text-white opacity-90">
                        {locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3 opacity-60" />}
                      </span>
                    </button>
                    <span dir="ltr" className="font-mono text-[9px] text-slate-600 dark:text-slate-400">
                      {hex}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Special Backdrop Modes */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateStyle({ backdropMode: 'blurred-source' })}
              className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                style.backdropMode === 'blurred-source'
                  ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {ui.backdropBlurred}
            </button>
            <button
              type="button"
              onClick={() => bgFileInputRef.current?.click()}
              className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition ${
                style.backdropMode === 'uploaded-image'
                  ? 'border-violet-500 bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300'
                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {ui.backdropUpload}
            </button>
            <input ref={bgFileInputRef} type="file" accept="image/*" onChange={handleUploadBackdrop} className="hidden" />
          </div>

          {style.backdropMode === 'blurred-source' && (
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{ui.blurStrength}</span>
                <span dir="ltr" className="font-mono">{style.blurStrength}px</span>
              </div>
              <input
                type="range"
                min={6}
                max={60}
                value={style.blurStrength}
                onChange={(e) => updateStyle({ blurStrength: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </label>
          )}

          {/* Category Filter for 60+ Curated Swatches */}
          <div className="flex flex-wrap gap-1">
            {BACKDROP_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setBackdropCat(cat)}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                  backdropCat === cat
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {cat === 'vivid'
                  ? ui.catVivid
                  : cat === 'light'
                    ? ui.catLight
                    : cat === 'dark'
                      ? ui.catDark
                      : cat === 'mesh'
                        ? ui.catMesh
                        : ui.catUtility}
              </button>
            ))}
          </div>

          <div className="grid max-h-52 grid-cols-4 gap-2 overflow-y-auto pe-1">
            {filteredBackdrops.map((preset) => {
              const selected = style.backdropMode === 'preset' && style.backgroundId === preset.id;
              const bgCss =
                preset.kind === 'transparent'
                  ? 'repeating-conic-gradient(#cbd5e1 0% 25%, #f8fafc 0% 50%) 50% / 12px 12px'
                  : preset.kind === 'solid'
                    ? preset.colors[0]
                    : preset.kind === 'custom-solid'
                      ? style.customColor1
                      : preset.kind === 'custom-gradient'
                        ? `linear-gradient(${style.gradientAngle}deg, ${style.customColor1}, ${style.customColor2})`
                        : preset.kind === 'radial'
                          ? `radial-gradient(circle, ${preset.colors.join(', ')})`
                          : `linear-gradient(${preset.angleDeg ?? 135}deg, ${preset.colors.join(', ')})`;
              return (
                <button
                  key={preset.id}
                  type="button"
                  title={isRtl ? preset.labelAr : preset.labelEn}
                  onClick={() =>
                    updateStyle({
                      backdropMode: 'preset',
                      backgroundId: preset.id,
                      meshSeed: preset.seed ?? style.meshSeed,
                    })
                  }
                  className={`h-10 rounded-lg border-2 transition ${
                    selected
                      ? 'scale-[1.03] border-violet-600 ring-2 ring-violet-400/40'
                      : 'border-white/70 hover:scale-[1.02] dark:border-slate-700'
                  }`}
                  style={{ background: bgCss }}
                />
              );
            })}
          </div>

          {(style.backgroundId === 'custom-gradient' || style.backgroundId === 'custom-solid') &&
            style.backdropMode === 'preset' && (
              <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <span>{ui.customColor1}</span>
                    <input
                      type="color"
                      value={style.customColor1}
                      onChange={(e) => updateStyle({ customColor1: e.target.value })}
                      className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-transparent"
                    />
                  </label>
                  {style.backgroundId === 'custom-gradient' && (
                    <label className="space-y-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      <span>{ui.customColor2}</span>
                      <input
                        type="color"
                        value={style.customColor2}
                        onChange={(e) => updateStyle({ customColor2: e.target.value })}
                        className="h-8 w-full cursor-pointer rounded border border-slate-300 bg-transparent"
                      />
                    </label>
                  )}
                </div>
                {style.backgroundId === 'custom-gradient' && (
                  <label className="block space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="flex justify-between">
                      <span>{ui.angle}</span>
                      <span dir="ltr" className="font-mono">{style.gradientAngle}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={360}
                      value={style.gradientAngle}
                      onChange={(e) => updateStyle({ gradientAngle: Number(e.target.value) })}
                      className="w-full accent-violet-600"
                    />
                  </label>
                )}
              </div>
            )}

          {/* Texture & Grain */}
          <div className="space-y-2.5 border-t border-slate-200 pt-3 dark:border-slate-700/70">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.texture}</div>
            <div className="grid grid-cols-5 gap-1">
              {(['none', 'paper', 'marble', 'dots', 'grid'] as ProceduralTextureMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => updateStyle({ textureMode: mode })}
                  className={`rounded-lg py-1.5 text-[10px] font-semibold transition ${
                    style.textureMode === mode
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {mode === 'none'
                    ? ui.texNone
                    : mode === 'paper'
                      ? ui.texPaper
                      : mode === 'marble'
                        ? ui.texMarble
                        : mode === 'dots'
                          ? ui.texDots
                          : ui.texGrid}
                </button>
              ))}
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>{ui.grain}</span>
                <span dir="ltr" className="font-mono">{Math.round(style.grainAmount * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.02}
                value={style.grainAmount}
                onChange={(e) => updateStyle({ grainAmount: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </label>
          </div>
        </div>
      )}

      {/* FRAME & LAYOUT TAB */}
      {activeTab === 'frame' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.frameStyle}</div>
            <div className="grid grid-cols-2 gap-1.5">
              {FRAME_STYLE_LIST.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateStyle({ frameStyle: f.id })}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                    style.frameStyle === f.id
                      ? 'border-violet-600 bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                      : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {(style.frameStyle === 'browser-dark' || style.frameStyle === 'browser-light' || style.frameStyle === 'arc') && (
            <input
              type="text"
              dir="ltr"
              value={style.browserUrl}
              onChange={(e) => updateStyle({ browserUrl: e.target.value })}
              placeholder={ui.urlPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          )}

          {style.frameStyle === 'polaroid' && (
            <input
              type="text"
              value={style.polaroidCaption}
              onChange={(e) => updateStyle({ polaroidCaption: e.target.value })}
              placeholder={ui.polaroidPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            />
          )}

          <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={style.rtlChrome}
                onChange={(e) => updateStyle({ rtlChrome: e.target.checked })}
                className="accent-violet-600"
              />
              {ui.rtlChrome}
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={style.glassBorder}
              onChange={(e) => updateStyle({ glassBorder: e.target.checked })}
              className="accent-violet-600"
            />
            {ui.glassBorder}
          </label>

          {/* Sliders */}
          <div className="space-y-2.5">
            {(
              [
                { label: ui.padding, key: 'padding', min: 0, max: 180, step: 2, suffix: 'px' },
                { label: ui.radius, key: 'borderRadius', min: 0, max: 56, step: 1, suffix: 'px' },
                { label: ui.shadowSize, key: 'shadowSize', min: 0, max: 100, step: 1, suffix: '' },
                { label: ui.shadowOffsetX, key: 'shadowOffsetX', min: -60, max: 60, step: 1, suffix: 'px' },
                { label: ui.shadowOffsetY, key: 'shadowOffsetY', min: -20, max: 80, step: 1, suffix: 'px' },
                { label: ui.innerBorder, key: 'innerBorderWidth', min: 0, max: 14, step: 1, suffix: 'px' },
                { label: ui.tiltX, key: 'tiltX', min: -12, max: 12, step: 0.5, suffix: '°' },
                { label: ui.tiltY, key: 'tiltY', min: -12, max: 12, step: 0.5, suffix: '°' },
              ] as const
            ).map(({ label, key, min, max, step, suffix }) => (
              <label key={key} className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                  <span>{label}</span>
                  <span dir="ltr" className="font-mono">
                    {style[key]}
                    {suffix}
                  </span>
                </div>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={style[key]}
                  onChange={(e) => updateStyle({ [key]: Number(e.target.value) })}
                  className="w-full accent-violet-600"
                />
              </label>
            ))}

            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <span>{ui.shadowOpacity}</span>
                <span dir="ltr" className="font-mono">{Math.round(style.shadowOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={style.shadowOpacity}
                onChange={(e) => updateStyle({ shadowOpacity: Number(e.target.value) })}
                className="w-full accent-violet-600"
              />
            </label>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-600 dark:text-slate-300">{ui.shadowColor}</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={style.shadowColor}
                  onChange={(e) => updateStyle({ shadowColor: e.target.value })}
                  className="h-7 w-10 cursor-pointer rounded border border-slate-300 bg-transparent"
                />
                {(style.tiltX !== 0 || style.tiltY !== 0) && (
                  <button
                    type="button"
                    onClick={() => updateStyle({ tiltX: 0, tiltY: 0 })}
                    className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {ui.resetTilt}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Canvas / Social Size Presets */}
          <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-700/70">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.canvasSize}</div>
            <select
              value={style.sizePreset}
              onChange={(e) => updateStyle({ sizePreset: e.target.value as SocialSizePresetId })}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {SOCIAL_SIZE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            {style.sizePreset === 'custom' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="text-[11px] text-slate-600 dark:text-slate-300">
                  {ui.customW}
                  <input
                    type="number"
                    min={320}
                    max={4096}
                    value={style.customWidth}
                    onChange={(e) => updateStyle({ customWidth: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="text-[11px] text-slate-600 dark:text-slate-300">
                  {ui.customH}
                  <input
                    type="number"
                    min={320}
                    max={4096}
                    value={style.customHeight}
                    onChange={(e) => updateStyle({ customHeight: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>
            )}
          </div>
        </div>
      )}

      {/* REDACT & ANNOTATE TAB */}
      {activeTab === 'annotate' && (
        <div className="space-y-4">
          {/* Smart Redaction via Local OCR */}
          <div className="space-y-2 rounded-xl border border-rose-200/70 bg-rose-50/70 p-3 dark:border-rose-900/50 dark:bg-rose-950/30">
            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-200">
              <ScanSearch className="h-3.5 w-3.5" />
              <span>{ui.smartRedact}</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(['black-bar', 'pixelate', 'blur'] as RedactionStyle[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setRedactionStyle(st);
                    if (selectedItem?.kind === 'redaction') {
                      history.set((prev) => ({
                        ...prev,
                        redactions: prev.redactions.map((r) =>
                          r.id === selectedItem.id ? { ...r, style: st } : r
                        ),
                      }));
                    }
                  }}
                  className={`rounded-lg py-1 text-[10px] font-semibold transition ${
                    redactionStyle === st
                      ? 'bg-rose-600 text-white'
                      : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {st === 'black-bar' ? ui.styleBlackBar : st === 'pixelate' ? ui.stylePixelate : ui.styleBlur}
                </button>
              ))}
            </div>
            {redactionStyle === 'blur' && (
              <div className="flex items-start gap-1.5 rounded-lg bg-amber-100/90 p-2 text-[10px] text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{ui.blurWarning}</span>
              </div>
            )}
            <button
              type="button"
              onClick={() => void handleRunOcrScan()}
              disabled={isScanningOcr}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {isScanningOcr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanSearch className="h-3.5 w-3.5" />}
              {isScanningOcr ? `${ui.ocrScanning} ${ocrProgress}%` : ui.ocrScanBtn}
            </button>
            {ocrStatus && <p className="text-[11px] font-medium text-rose-800 dark:text-rose-200">{ocrStatus}</p>}
            {redactions.length > 0 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    history.set((prev) => ({
                      ...prev,
                      redactions: prev.redactions.map((r) => ({ ...r, style: 'black-bar' })),
                    }))
                  }
                  className="flex-1 rounded-lg bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-900"
                >
                  {ui.redactAllBtn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    history.set((prev) => ({ ...prev, redactions: [] }));
                    if (selectedItem?.kind === 'redaction') setSelectedItem(null);
                  }}
                  className="rounded-lg border border-rose-300 px-2 py-1.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800 dark:text-rose-300"
                >
                  {ui.clearRedactions}
                </button>
              </div>
            )}
          </div>

          {/* Drawing Tools */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">{ui.drawMode}</div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'select', label: ui.toolSelect, Icon: MousePointer2 },
                  { id: 'redact', label: ui.toolRedact, Icon: EyeOff },
                  { id: 'arrow', label: ui.toolArrow, Icon: ArrowUpRight },
                  { id: 'box', label: ui.toolBox, Icon: Square },
                  { id: 'step', label: ui.toolStep, Icon: Sparkles },
                  { id: 'spotlight', label: ui.toolSpotlight, Icon: Sun },
                  { id: 'highlighter', label: ui.toolHighlighter, Icon: Highlighter },
                  { id: 'text', label: ui.toolText, Icon: Type },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTool(id)}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-[10px] font-semibold transition ${
                    activeTool === id
                      ? 'border-violet-600 bg-violet-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="text-[11px] text-slate-600 dark:text-slate-300">
                {ui.annColor}
                <input
                  type="color"
                  value={annColor}
                  onChange={(e) => setAnnColor(e.target.value)}
                  className="mt-1 h-8 w-full cursor-pointer rounded border border-slate-300 bg-transparent"
                />
              </label>
              <label className="text-[11px] text-slate-600 dark:text-slate-300">
                {ui.annStroke}: <span dir="ltr" className="font-mono">{annStroke}</span>
                <input
                  type="range"
                  min={2}
                  max={14}
                  value={annStroke}
                  onChange={(e) => setAnnStroke(Number(e.target.value))}
                  className="mt-2 w-full accent-violet-600"
                />
              </label>
            </div>

            {activeTool === 'text' && (
              <input
                type="text"
                value={annText}
                onChange={(e) => setAnnText(e.target.value)}
                placeholder={ui.annTextPlaceholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            )}

            <p className="text-[10px] text-slate-500 dark:text-slate-400">{ui.dragHint}</p>

            <div className="flex gap-2">
              {selectedItem && (
                <button
                  type="button"
                  onClick={() => {
                    history.set((prev) => ({
                      ...prev,
                      redactions:
                        selectedItem.kind === 'redaction'
                          ? prev.redactions.filter((r) => r.id !== selectedItem.id)
                          : prev.redactions,
                      annotations:
                        selectedItem.kind === 'annotation'
                          ? prev.annotations.filter((a) => a.id !== selectedItem.id)
                          : prev.annotations,
                    }));
                    setSelectedItem(null);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {ui.deleteSelected}
                </button>
              )}
              {annotations.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    history.set((prev) => ({ ...prev, annotations: [] }));
                    if (selectedItem?.kind === 'annotation') setSelectedItem(null);
                  }}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-300"
                >
                  {ui.clearAnnotations}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EXPORT & PACKS TAB */}
      {activeTab === 'export' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { mime: 'image/png', label: 'PNG' },
                { mime: 'image/jpeg', label: 'JPG' },
                { mime: 'image/webp', label: 'WebP' },
              ] as const
            ).map(({ mime, label }) => (
              <button
                key={mime}
                type="button"
                onClick={() => setExportFormat(mime)}
                className={`rounded-lg py-1.5 text-xs font-bold transition ${
                  exportFormat === mime
                    ? 'bg-violet-600 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => setExportScale(sc)}
                className={`rounded-lg py-1.5 font-mono text-xs font-bold transition ${
                  exportScale === sc
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {sc}x
              </button>
            ))}
          </div>

          {exportFormat !== 'image/png' && (
            <label className="block space-y-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <span>{ui.quality}</span>
                <span dir="ltr" className="font-mono">{Math.round(exportQuality * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1}
                step={0.02}
                value={exportQuality}
                onChange={(e) => setExportQuality(Number(e.target.value))}
                className="w-full accent-violet-600"
              />
            </label>
          )}

          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={style.watermarkEnabled}
              onChange={(e) => updateStyle({ watermarkEnabled: e.target.checked })}
              className="accent-violet-600"
            />
            {ui.watermarkToggle}
          </label>

          {outputDims && (
            <div dir="ltr" className="flex items-center justify-between rounded-lg bg-slate-100 px-3 py-2 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <span>
                {outputDims.w} × {outputDims.h} px
              </span>
              {estimatedBytes !== null && <span>~{formatBytes(estimatedBytes)}</span>}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-violet-700"
            >
              <Download className="h-4 w-4" />
              {ui.downloadBtn}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void handleCopyImage()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {copiedImg ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedImg ? ui.copiedBtn : ui.copyBtn}
              </button>
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Share2 className="h-3.5 w-3.5" />
                {ui.shareBtn}
              </button>
            </div>
          </div>

          {/* Social Platform Pack ZIP */}
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <FolderArchive className="h-3.5 w-3.5 text-violet-600" />
              {ui.packTitle}
            </div>
            <div className="grid max-h-36 grid-cols-1 gap-1 overflow-y-auto text-[11px]">
              {SOCIAL_SIZE_PRESETS.filter((p) => p.id !== 'auto' && p.id !== 'custom').map((preset) => {
                const checked = selectedPackIds.includes(preset.id);
                return (
                  <label key={preset.id} className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedPackIds((prev) =>
                          checked ? prev.filter((id) => id !== preset.id) : [...prev, preset.id]
                        )
                      }
                      className="accent-violet-600"
                    />
                    <span dir="ltr">{preset.label}</span>
                  </label>
                );
              })}
            </div>
            <button
              type="button"
              disabled={isPackingZip || selectedPackIds.length === 0}
              onClick={() => void handleExportPackZip()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900"
            >
              {isPackingZip ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderArchive className="h-3.5 w-3.5" />}
              {isPackingZip ? ui.packGenerating : `${ui.packDownloadBtn} (${selectedPackIds.length})`}
            </button>
          </div>

          {/* Saved Presets & URL Hash Sharing */}
          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200">{ui.presetsTitle}</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                placeholder={ui.presetNamePlaceholder}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
              <button
                type="button"
                onClick={handleSavePreset}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                {ui.savePresetBtn}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyPresetHash()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300"
            >
              {hashCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
              {hashCopied ? ui.hashCopied : ui.copyHashBtn}
            </button>
            {savedPresets.length > 0 && (
              <div className="max-h-28 space-y-1 overflow-y-auto pt-1">
                {savedPresets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-100 px-2 py-1 text-[11px] dark:bg-slate-800"
                  >
                    <button
                      type="button"
                      onClick={() => updateStyle(p.state)}
                      className="truncate font-medium text-slate-800 hover:text-violet-600 dark:text-slate-200"
                    >
                      {p.name}
                    </button>
                    <button
                      type="button"
                      title={ui.deletePreset}
                      onClick={() => {
                        const next = savedPresets.filter((item) => item.id !== p.id);
                        setSavedPresets(next);
                        saveBeautifierPresets(next);
                      }}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div dir={dir} className="space-y-4">
      {/* Top Toolbar: Input Mode + Upload + History */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setInputMode('image')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                inputMode === 'image'
                  ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {ui.modeImage}
            </button>
            <button
              type="button"
              onClick={() => setInputMode('code')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                inputMode === 'code'
                  ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-900 dark:text-violet-300'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              {ui.modeCode}
            </button>
          </div>

          {inputMode === 'image' && (
            <>
              <UploadSourceMenu
                onFilesSelected={(files) => {
                  const first = files[0];
                  if (first) void loadImageFile(first, false);
                }}
              />
              <button
                type="button"
                onClick={() => void loadSampleScreenshot()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                {ui.sampleBtn}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <HistoryControls
            canUndo={history.canUndo}
            canRedo={history.canRedo}
            onUndo={history.undo}
            onRedo={history.redo}
          />
          <button
            type="button"
            onClick={() =>
              history.set({
                style: { ...DEFAULT_BEAUTIFIER_STATE, rtlChrome: isRtl },
                redactions: [],
                annotations: [],
              })
            }
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {ui.resetAll}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_350px]">
        {/* Preview + Optional Code Editor */}
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={handleDropFile}
            className={`relative flex min-h-[380px] flex-col items-center justify-center overflow-hidden rounded-2xl border p-4 transition ${
              isDraggingFile
                ? 'border-violet-500 bg-violet-50/70 dark:bg-violet-950/40'
                : 'border-slate-200/80 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:18px_18px] bg-slate-50/80 dark:border-slate-800 dark:bg-[radial-gradient(#334155_1px,transparent_1px)] dark:bg-slate-950/70'
            }`}
          >
            {isDraggingFile && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-violet-600/15 text-sm font-bold text-violet-700 backdrop-blur-[2px] dark:text-violet-200">
                {ui.dropHere}
              </div>
            )}

            <canvas
              ref={previewCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className={`max-h-[68vh] w-auto max-w-full touch-none rounded-lg shadow-md ${
                activeTool === 'select' ? 'cursor-default' : 'cursor-crosshair'
              }`}
            />

            <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{ui.pasteHint}</span>
              {sourceDims && inputMode === 'image' && (
                <span dir="ltr" className="font-mono text-slate-600 dark:text-slate-300">
                  {sourceDims.w}×{sourceDims.h}
                </span>
              )}
              <span>• {ui.privacyNote}</span>
            </div>
          </div>

          {/* Code Mode Editor Panel */}
          {inputMode === 'code' && (
            <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {ui.codeLang}
                  <select
                    value={codeSettings.language}
                    onChange={(e) => setCodeSettings((p) => ({ ...p, language: e.target.value as CodeLanguage }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {CODE_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {ui.codeTheme}
                  <select
                    value={codeSettings.themeId}
                    onChange={(e) => setCodeSettings((p) => ({ ...p, themeId: e.target.value as CodeThemeId }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {CODE_THEMES.map((th) => (
                      <option key={th.id} value={th.id}>
                        {th.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {ui.codeFontSize}: <span dir="ltr" className="font-mono">{codeSettings.fontSize}px</span>
                  <input
                    type="range"
                    min={14}
                    max={30}
                    value={codeSettings.fontSize}
                    onChange={(e) => setCodeSettings((p) => ({ ...p, fontSize: Number(e.target.value) }))}
                    className="mt-2 w-full accent-violet-600"
                  />
                </label>
                <div className="flex flex-col justify-end gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={codeSettings.showLineNumbers}
                      onChange={(e) => setCodeSettings((p) => ({ ...p, showLineNumbers: e.target.checked }))}
                      className="accent-violet-600"
                    />
                    {ui.codeLineNums}
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={codeSettings.showLanguageBadge}
                      onChange={(e) => setCodeSettings((p) => ({ ...p, showLanguageBadge: e.target.checked }))}
                      className="accent-violet-600"
                    />
                    {ui.codeBadge}
                  </label>
                </div>
              </div>
              <textarea
                dir="ltr"
                rows={7}
                spellCheck={false}
                value={codeSettings.code}
                onChange={(e) => setCodeSettings((p) => ({ ...p, code: e.target.value }))}
                placeholder={ui.codePlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 focus:border-violet-500 focus:outline-none dark:border-slate-700"
              />
            </div>
          )}
        </div>

        {/* Desktop Sidebar Controls */}
        <aside className="hidden rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-sm backdrop-blur-md lg:block dark:border-slate-800 dark:bg-slate-900/90">
          <div className="max-h-[76vh] overflow-y-auto pe-1">{renderControlsBody()}</div>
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
            {renderControlsBody()}
          </div>
        </div>
      )}
    </div>
  );
}
