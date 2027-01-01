import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  FileJson,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Magnet,
  Redo2,
  Ruler,
  Shapes,
  Sparkles,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_CANVAS_BACKGROUND, type CanvasBackgroundConfig } from '../../../lib/designStudio';
import type { CanvasElement } from '../../../lib/transformMath';
import { hydrateBrandFonts, loadBrandKit, saveStudioProject } from '../../../lib/designStudioPro/brandStore';
import { exportDocumentToSvg, exportPngBlobToPdf, renderStudioDocument } from '../../../lib/designStudioPro/renderer';
import {
  alignSelectedLayers,
  applyBrandToDocument,
  computeSmartSnap,
  distributeSelectedLayers,
  migrateLegacyElementsToStudio,
  normalizeZIndices,
  reorderLayerByDrag,
  validateAndMigrateDocument,
} from '../../../lib/designStudioPro/studioMath';
import {
  ARABIC_TYPOGRAPHY_PRESETS,
  DEFAULT_BRAND_KIT,
  DEFAULT_LAYER_MASK,
  LOCAL_STICKER_ASSETS,
  type AlignMode,
  type BrandKit,
  type ExportFormat,
  type StudioDocument,
  type StudioGroupLayer,
  type StudioImageLayer,
  type StudioLayer,
  type StudioShapeKind,
  type StudioSnapGuide,
  type StudioTextLayer,
  type StudioWorkerInMessage,
  type StudioWorkerOutMessage,
  type TextDirectionMode,
} from '../../../lib/designStudioPro/types';
import { DESIGN_STUDIO_PRO_UI } from '../../../i18n/stageI9Strings';
import type { Language } from '../../../types/tools';
import { LayersPanel } from './LayersPanel';
import { BrandKitPanel } from './BrandKitPanel';
import { MagicResizeModal } from './MagicResizeModal';

interface DesignStudioProModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  initialElements: CanvasElement[];
  initialWidth: number;
  initialHeight: number;
  initialBackground: CanvasBackgroundConfig;
  initialTitle: string;
}

const SHAPE_LIST: ReadonlyArray<{ kind: StudioShapeKind; labelEn: string; labelAr: string }> = [
  { kind: 'rect', labelEn: 'Rect', labelAr: 'مستطيل' },
  { kind: 'rounded-rect', labelEn: 'Rounded', labelAr: 'دائري الحواف' },
  { kind: 'circle', labelEn: 'Circle', labelAr: 'دائرة' },
  { kind: 'triangle', labelEn: 'Triangle', labelAr: 'مثلث' },
  { kind: 'star', labelEn: 'Star', labelAr: 'نجمة' },
  { kind: 'hexagon', labelEn: 'Hexagon', labelAr: 'سداسي' },
  { kind: 'arrow', labelEn: 'Arrow', labelAr: 'سهم' },
  { kind: 'badge', labelEn: 'Badge', labelAr: 'شارة' },
];

export const DesignStudioProModal: React.FC<DesignStudioProModalProps> = ({
  open,
  onClose,
  lang,
  initialElements,
  initialWidth,
  initialHeight,
  initialBackground,
  initialTitle,
}) => {
  const strings = DESIGN_STUDIO_PRO_UI[lang] ?? DESIGN_STUDIO_PRO_UI.en;
  const isRtl = lang === 'ar' || lang === 'ur';

  const [tab, setTab] = useState<'layers' | 'assets' | 'brand' | 'export'>('layers');
  const [doc, setDoc] = useState<StudioDocument>(() => ({
    schemaVersion: 2,
    id: 'init',
    title: initialTitle || 'Design',
    width: Math.max(200, initialWidth || 1080),
    height: Math.max(200, initialHeight || 1080),
    background: { ...DEFAULT_CANVAS_BACKGROUND, ...initialBackground },
    layers: [],
    updatedAt: Date.now(),
  }));
  const [historyPast, setHistoryPast] = useState<StudioDocument[]>([]);
  const [historyFuture, setHistoryFuture] = useState<StudioDocument[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [guides, setGuides] = useState<StudioSnapGuide[]>([]);
  const [showRulers, setShowRulers] = useState(true);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [magicOpen, setMagicOpen] = useState(false);

  const [brand, setBrand] = useState<BrandKit>({ ...DEFAULT_BRAND_KIT });
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');
  const [exportScale, setExportScale] = useState(2);
  const [exportTransparent, setExportTransparent] = useState(false);
  const [exporting, setExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const imgInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const seededRef = useRef(false);
  const dragStateRef = useRef<{
    active: boolean;
    layerId: string;
    startClientX: number;
    startClientY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  const [imageTick, setImageTick] = useState(0);

  const ensureImageLoaded = useCallback((src: string) => {
    if (!src || imageCacheRef.current.has(src)) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setImageTick((v) => v + 1);
    img.src = src;
    imageCacheRef.current.set(src, img);
  }, []);

  // Seed document once per open session + load IndexedDB Brand Kit & local fonts
  useEffect(() => {
    if (!open) {
      seededRef.current = false;
      return;
    }
    if (seededRef.current) return;
    seededRef.current = true;
    const migrated = migrateLegacyElementsToStudio(
      initialElements,
      initialWidth,
      initialHeight,
      initialBackground,
      initialTitle || 'Design Project'
    );
    setDoc(migrated);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedIds(migrated.layers[0] ? [migrated.layers[0].id] : []);
    migrated.layers.forEach((l) => {
      if (l.type === 'image') ensureImageLoaded(l.src);
    });
    loadBrandKit().then((kit) => {
      setBrand(kit);
      if (kit.logoDataUrl) ensureImageLoaded(kit.logoDataUrl);
      if (kit.fonts.length > 0) void hydrateBrandFonts(kit.fonts);
    });
  }, [open, initialElements, initialWidth, initialHeight, initialBackground, initialTitle, ensureImageLoaded]);

  const commitDoc = useCallback((next: StudioDocument) => {
    setDoc((prev) => {
      setHistoryPast((p) => [...p, prev]);
      setHistoryFuture([]);
      return next;
    });
    void saveStudioProject(next);
  }, []);

  const undo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [doc, ...f]);
    setDoc(previous);
  };

  const redo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p, doc]);
    setDoc(next);
  };

  // Paint preview canvas whenever doc/images update
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = doc.width;
    canvas.height = doc.height;
    renderStudioDocument(ctx, doc, imageCacheRef.current, { scale: 1 });
  }, [open, doc, imageTick]);

  const updateLayer = (id: string, patch: Partial<StudioLayer>) => {
    commitDoc({
      ...doc,
      layers: doc.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as StudioLayer) : l)),
      updatedAt: Date.now(),
    });
  };

  const addTextLayer = (presetId?: string) => {
    const preset = ARABIC_TYPOGRAPHY_PRESETS.find((p) => p.id === presetId) ?? ARABIC_TYPOGRAPHY_PRESETS[0];
    const id = `text-${Date.now()}`;
    const layer: StudioTextLayer = {
      id,
      type: 'text',
      name: isRtl ? preset.labelAr : preset.labelEn,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: Math.round(doc.width * 0.12),
      y: Math.round(doc.height * 0.4),
      width: Math.round(doc.width * 0.76),
      height: Math.max(90, Math.round(doc.height * 0.16)),
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: doc.layers.length,
      parentId: null,
      mask: { ...DEFAULT_LAYER_MASK },
      text: isRtl ? preset.sampleAr : 'Headline Text',
      fontSize: Math.max(36, Math.round(Math.min(doc.width, doc.height) * 0.068)),
      fontFamily: preset.fontFamily,
      fontWeight: preset.fontWeight,
      color: '#FFFFFF',
      bgColor: null,
      strokeColor: null,
      strokeWidth: 0,
      shadow: true,
      direction: isRtl ? 'rtl' : 'auto',
      textAlign: 'center',
      lineHeight: preset.lineHeight,
      letterSpacing: preset.letterSpacing,
      typographyPresetId: preset.id,
    };
    commitDoc({ ...doc, layers: [...doc.layers, layer], updatedAt: Date.now() });
    setSelectedIds([id]);
  };

  const addShapeLayer = (shapeKind: StudioShapeKind) => {
    const id = `shape-${Date.now()}`;
    const size = Math.round(Math.min(doc.width, doc.height) * 0.28);
    const layer: StudioLayer = {
      id,
      type: 'shape',
      name: `Shape (${shapeKind})`,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: Math.round((doc.width - size) / 2),
      y: Math.round((doc.height - size) / 2),
      width: shapeKind === 'badge' ? Math.round(size * 1.35) : size,
      height: shapeKind === 'badge' ? Math.round(size * 0.46) : shapeKind === 'line' ? 12 : size,
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: doc.layers.length,
      parentId: null,
      mask: { ...DEFAULT_LAYER_MASK },
      shapeKind,
      fillColor: brand.palette[1] ?? '#C209C1',
      strokeColor: '#FFFFFF',
      strokeWidth: 0,
      cornerRadius: 20,
    };
    commitDoc({ ...doc, layers: [...doc.layers, layer], updatedAt: Date.now() });
    setSelectedIds([id]);
  };

  const addStickerLayer = (asset: (typeof LOCAL_STICKER_ASSETS)[number]) => {
    const id = `sticker-${Date.now()}`;
    const size = Math.round(Math.min(doc.width, doc.height) * 0.16);
    const layer: StudioLayer = {
      id,
      type: 'sticker',
      name: isRtl ? asset.labelAr : asset.labelEn,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: Math.round((doc.width - size) / 2),
      y: Math.round((doc.height - size) / 2),
      width: asset.label ? Math.round(size * 1.3) : size,
      height: asset.label ? Math.round(size * 0.56) : size,
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: doc.layers.length,
      parentId: null,
      mask: { ...DEFAULT_LAYER_MASK },
      emoji: asset.emoji,
      label: asset.label,
      badgeColor: asset.badgeColor,
      textColor: asset.textColor,
    };
    commitDoc({ ...doc, layers: [...doc.layers, layer], updatedAt: Date.now() });
    setSelectedIds([id]);
  };

  const addImageLayer = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const src = typeof reader.result === 'string' ? reader.result : null;
      if (!src) return;
      ensureImageLoaded(src);
      const bmp = await createImageBitmap(file);
      try {
        const fit = Math.min((doc.width * 0.55) / bmp.width, (doc.height * 0.55) / bmp.height, 1);
        const w = Math.max(40, Math.round(bmp.width * fit));
        const h = Math.max(40, Math.round(bmp.height * fit));
        const id = `img-${Date.now()}`;
        const layer: StudioImageLayer = {
          id,
          type: 'image',
          name: file.name,
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'source-over',
          x: Math.round((doc.width - w) / 2),
          y: Math.round((doc.height - h) / 2),
          width: w,
          height: h,
          rotation: 0,
          flipH: false,
          flipV: false,
          zIndex: doc.layers.length,
          parentId: null,
          mask: { ...DEFAULT_LAYER_MASK },
          src,
          naturalWidth: bmp.width,
          naturalHeight: bmp.height,
        };
        commitDoc({ ...doc, layers: [...doc.layers, layer], updatedAt: Date.now() });
        setSelectedIds([id]);
      } finally {
        bmp.close();
      }
    };
    reader.readAsDataURL(file);
  };

  const groupSelected = () => {
    if (selectedIds.length < 2) return;
    const groupId = `group-${Date.now()}`;
    const groupLayer: StudioGroupLayer = {
      id: groupId,
      type: 'group',
      name: `${strings.addGroupBtn} (${selectedIds.length})`,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      x: 0,
      y: 0,
      width: doc.width,
      height: doc.height,
      rotation: 0,
      flipH: false,
      flipV: false,
      zIndex: doc.layers.length,
      parentId: null,
      mask: { ...DEFAULT_LAYER_MASK },
      expanded: true,
    };
    const idSet = new Set(selectedIds);
    const updated = doc.layers.map((l) => (idSet.has(l.id) ? { ...l, parentId: groupId } : l));
    commitDoc({ ...doc, layers: normalizeZIndices([...updated, groupLayer]), updatedAt: Date.now() });
  };

  const duplicateSelected = () => {
    if (selectedIds.length === 0) return;
    const copies: StudioLayer[] = [];
    for (const id of selectedIds) {
      const target = doc.layers.find((l) => l.id === id);
      if (!target) continue;
      copies.push({
        ...target,
        id: `${target.type}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        x: target.x + 24,
        y: target.y + 24,
        zIndex: doc.layers.length + copies.length,
      });
    }
    commitDoc({ ...doc, layers: normalizeZIndices([...doc.layers, ...copies]), updatedAt: Date.now() });
    setSelectedIds(copies.map((c) => c.id));
  };

  const deleteSelected = () => {
    if (selectedIds.length === 0) return;
    const idSet = new Set(selectedIds);
    commitDoc({
      ...doc,
      layers: normalizeZIndices(doc.layers.filter((l) => !idSet.has(l.id) && !idSet.has(l.parentId ?? ''))),
      updatedAt: Date.now(),
    });
    setSelectedIds([]);
  };

  const handleCanvasPointerDown: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * doc.width;
    const py = ((e.clientY - rect.top) / rect.height) * doc.height;

    const hit = normalizeZIndices(doc.layers)
      .reverse()
      .find(
        (l) =>
          l.type !== 'group' &&
          l.visible &&
          !l.locked &&
          px >= l.x &&
          px <= l.x + l.width &&
          py >= l.y &&
          py <= l.y + l.height
      );

    if (!hit) {
      setSelectedIds([]);
      setGuides([]);
      return;
    }

    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    setSelectedIds((prev) =>
      additive ? (prev.includes(hit.id) ? prev.filter((x) => x !== hit.id) : [...prev, hit.id]) : [hit.id]
    );

    dragStateRef.current = {
      active: true,
      layerId: hit.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      baseX: hit.x,
      baseY: hit.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove: React.PointerEventHandler<HTMLCanvasElement> = (e) => {
    const ds = dragStateRef.current;
    const canvas = canvasRef.current;
    if (!ds || !ds.active || !canvas) return;

    const rect = canvas.getBoundingClientRect();
    const dx = ((e.clientX - ds.startClientX) / rect.width) * doc.width;
    const dy = ((e.clientY - ds.startClientY) / rect.height) * doc.height;

    const layer = doc.layers.find((l) => l.id === ds.layerId);
    if (!layer) return;

    let nx = ds.baseX + dx;
    let ny = ds.baseY + dy;

    if (snapEnabled) {
      const siblings = doc.layers.filter((l) => l.id !== ds.layerId && l.type !== 'group');
      const snapped = computeSmartSnap(
        { x: nx, y: ny, width: layer.width, height: layer.height },
        siblings,
        doc.width,
        doc.height,
        10
      );
      nx = snapped.x;
      ny = snapped.y;
      setGuides(snapped.guides);
    } else {
      setGuides([]);
    }

    setDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === ds.layerId ? { ...l, x: Math.round(nx), y: Math.round(ny) } : l)),
    }));
  };

  const handleCanvasPointerUp: React.PointerEventHandler<HTMLCanvasElement> = () => {
    if (dragStateRef.current?.active) {
      setHistoryPast((p) => [...p, doc]);
      setHistoryFuture([]);
      void saveStudioProject(doc);
    }
    dragStateRef.current = null;
    setGuides([]);
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const baseName = (doc.title || 'design').replace(/\s+/g, '-').toLowerCase();
      if (exportFormat === 'json') {
        const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
        triggerDownload(blob, `${baseName}.json`);
        return;
      }
      if (exportFormat === 'svg') {
        const svg = exportDocumentToSvg(doc, exportTransparent);
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        triggerDownload(blob, `${baseName}.svg`);
        return;
      }

      const hiCanvas = document.createElement('canvas');
      hiCanvas.width = Math.round(doc.width * exportScale);
      hiCanvas.height = Math.round(doc.height * exportScale);
      const hiCtx = hiCanvas.getContext('2d');
      if (!hiCtx) return;
      renderStudioDocument(hiCtx, doc, imageCacheRef.current, {
        scale: exportScale,
        transparent: exportTransparent,
      });

      if (exportFormat === 'pdf') {
        const pngBlob = await new Promise<Blob | null>((r) => hiCanvas.toBlob(r, 'image/png'));
        if (pngBlob) {
          const pdfBlob = await exportPngBlobToPdf(pngBlob, doc.width, doc.height);
          triggerDownload(pdfBlob, `${baseName}.pdf`);
        }
        return;
      }

      // OffscreenCanvas Web Worker export for 1x-4x raster formats (with clean fallback)
      if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
        try {
          const bitmap = await createImageBitmap(hiCanvas);
          const worker = new Worker(new URL('../../../lib/designStudioPro/exportWorker.ts', import.meta.url), {
            type: 'module',
          });
          const blob = await new Promise<Blob>((resolve, reject) => {
            worker.onmessage = (ev: MessageEvent<StudioWorkerOutMessage>) => {
              worker.terminate();
              if (ev.data.type === 'raster-result') {
                resolve(new Blob([ev.data.buffer], { type: ev.data.mimeType }));
              } else {
                reject(new Error(ev.data.message));
              }
            };
            worker.onerror = () => {
              worker.terminate();
              reject(new Error('Worker export unavailable'));
            };
            const msg: StudioWorkerInMessage = {
              type: 'raster-export',
              requestId: 1,
              width: doc.width,
              height: doc.height,
              scale: exportScale,
              format: exportFormat,
              quality: 0.92,
              transparent: exportTransparent,
              bitmap,
            };
            worker.postMessage(msg, [bitmap]);
          });
          triggerDownload(blob, `${baseName}-${exportScale}x.${exportFormat}`);
          return;
        } catch {
          // Fall through cleanly to main-thread canvas.toBlob
        }
      }

      const mime =
        exportFormat === 'png' ? 'image/png' : exportFormat === 'webp' ? 'image/webp' : 'image/jpeg';
      const fallbackBlob = await new Promise<Blob | null>((r) => hiCanvas.toBlob(r, mime, 0.92));
      if (fallbackBlob) triggerDownload(fallbackBlob, `${baseName}-${exportScale}x.${exportFormat}`);
    } finally {
      setExporting(false);
    }
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed: unknown = JSON.parse(text);
    const next = validateAndMigrateDocument(parsed);
    if (!next) return;
    next.layers.forEach((l) => {
      if (l.type === 'image') ensureImageLoaded(l.src);
    });
    commitDoc(next);
    setSelectedIds(next.layers[0] ? [next.layers[0].id] : []);
  };

  if (!open) return null;

  const selectedText = doc.layers.find((l) => l.id === selectedIds[0] && l.type === 'text') as
    | StudioTextLayer
    | undefined;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/80 p-2 backdrop-blur-md md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={strings.modalTitle}
    >
      <div className="flex h-full max-h-[95vh] w-full max-w-[1440px] flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-[var(--accent-text)]" />
            <div>
              <h2 className="text-sm font-bold text-[var(--text-primary)]">{strings.modalTitle}</h2>
              <p className="text-[10px] text-[var(--text-secondary)]">{strings.modalSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={undo}
              disabled={historyPast.length === 0}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-xs text-[var(--text-primary)] disabled:opacity-40"
              aria-label={strings.undoBtn}
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={historyFuture.length === 0}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-xs text-[var(--text-primary)] disabled:opacity-40"
              aria-label={strings.redoBtn}
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShowRulers((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold ${
                showRulers
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              <Ruler className="h-3.5 w-3.5" />
              {strings.rulersToggle}
            </button>
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold ${
                snapEnabled
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/40 text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
              }`}
            >
              <Magnet className="h-3.5 w-3.5" />
              {strings.snapToggle}
            </button>
            <button
              type="button"
              onClick={() => setMagicOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {strings.magicResizeBtn}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]"
              aria-label={strings.closeBtn}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Main Workspace Grid */}
        <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Inspector Sidebar */}
          <div className="flex flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-4 lg:border-b-0 lg:border-e xl:col-span-3">
            {/* Quick Add Row */}
            <div className="grid grid-cols-4 gap-1 border-b border-[var(--border-subtle)] p-2">
              <button
                type="button"
                onClick={() => addTextLayer()}
                className="flex flex-col items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] py-1.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
              >
                <Type className="h-3.5 w-3.5 text-sky-400" />
                {strings.addTextBtn}
              </button>
              <button
                type="button"
                onClick={() => imgInputRef.current?.click()}
                className="flex flex-col items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] py-1.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                {strings.addImageBtn}
              </button>
              <button
                type="button"
                onClick={() => addShapeLayer('rounded-rect')}
                className="flex flex-col items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] py-1.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
              >
                <Shapes className="h-3.5 w-3.5 text-amber-400" />
                {strings.addShapeBtn}
              </button>
              <button
                type="button"
                onClick={groupSelected}
                className="flex flex-col items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] py-1.5 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
              >
                <FolderPlus className="h-3.5 w-3.5 text-violet-400" />
                {strings.addGroupBtn}
              </button>
            </div>

            <input
              ref={imgInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                addImageLayer(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <input
              ref={jsonInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                void handleImportJson(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            {/* Sidebar Tabs */}
            <div className="grid grid-cols-4 border-b border-[var(--border-subtle)] text-[11px] font-bold">
              {([
                { id: 'layers', label: strings.tabLayers },
                { id: 'assets', label: strings.tabAssets },
                { id: 'brand', label: strings.tabBrand },
                { id: 'export', label: strings.tabExport },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`border-b-2 py-2 transition ${
                    tab === item.id
                      ? 'border-[var(--accent-text)] text-[var(--accent-text)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Sidebar Body */}
            <div className="flex-1 overflow-y-auto p-3">
              {tab === 'layers' && (
                <div className="space-y-3">
                  {selectedText && (
                    <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-2.5 text-xs">
                      <textarea
                        rows={2}
                        value={selectedText.text}
                        onChange={(e) => updateLayer(selectedText.id, { text: e.target.value })}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-[var(--text-secondary)]">{strings.directionLabel}</span>
                        <div className="flex gap-1">
                          {(['auto', 'rtl', 'ltr'] as TextDirectionMode[]).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => updateLayer(selectedText.id, { direction: d })}
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                selectedText.direction === d
                                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {d}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={selectedText.color}
                          onChange={(e) => updateLayer(selectedText.id, { color: e.target.value })}
                          className="h-7 w-7 cursor-pointer rounded border border-[var(--border-subtle)]"
                        />
                        <input
                          type="range"
                          min={16}
                          max={220}
                          value={selectedText.fontSize}
                          onChange={(e) => updateLayer(selectedText.id, { fontSize: Number(e.target.value) })}
                          className="flex-1 accent-[#C209C1]"
                        />
                        <span dir="ltr" className="font-mono-tabular text-[11px] font-bold text-[var(--accent-text)]">
                          {selectedText.fontSize}px
                        </span>
                      </div>
                    </div>
                  )}

                  <LayersPanel
                    layers={doc.layers}
                    selectedIds={selectedIds}
                    onSelect={(id, additive) =>
                      setSelectedIds((prev) =>
                        additive ? (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]) : [id]
                      )
                    }
                    onUpdateLayer={updateLayer}
                    onReorderDrag={(draggedId, targetId, position) =>
                      commitDoc({
                        ...doc,
                        layers: reorderLayerByDrag(doc.layers, draggedId, targetId, position),
                        updatedAt: Date.now(),
                      })
                    }
                    onAlign={(mode: AlignMode) =>
                      commitDoc({
                        ...doc,
                        layers: alignSelectedLayers(doc.layers, selectedIds, mode, doc.width, doc.height),
                        updatedAt: Date.now(),
                      })
                    }
                    onDistribute={(axis) =>
                      commitDoc({
                        ...doc,
                        layers: distributeSelectedLayers(doc.layers, selectedIds, axis),
                        updatedAt: Date.now(),
                      })
                    }
                    onGroupSelected={groupSelected}
                    onDuplicateSelected={duplicateSelected}
                    onDeleteSelected={deleteSelected}
                    strings={strings}
                    isRtl={isRtl}
                  />
                </div>
              )}

              {tab === 'assets' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[var(--text-primary)]">{strings.arabicPresetsTitle}</div>
                    <div className="space-y-1.5">
                      {ARABIC_TYPOGRAPHY_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => addTextLayer(preset.id)}
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/75 p-2.5 text-start hover:border-[var(--accent-text)]"
                        >
                          <div className="text-[11px] font-bold text-[var(--accent-text)]">
                            {isRtl ? preset.labelAr : preset.labelEn}
                          </div>
                          <div
                            dir="rtl"
                            style={{ fontFamily: preset.fontFamily, fontWeight: preset.fontWeight }}
                            className="mt-0.5 text-sm text-[var(--text-primary)]"
                          >
                            {preset.sampleAr}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[var(--text-primary)]">{strings.stickersTitle}</div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {SHAPE_LIST.map((s) => (
                        <button
                          key={s.kind}
                          type="button"
                          onClick={() => addShapeLayer(s.kind)}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] py-2 text-[10px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
                        >
                          {isRtl ? s.labelAr : s.labelEn}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                      {LOCAL_STICKER_ASSETS.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          onClick={() => addStickerLayer(asset)}
                          className="flex h-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-lg hover:border-[var(--accent-text)]"
                          title={isRtl ? asset.labelAr : asset.labelEn}
                        >
                          {asset.emoji || (
                            <span className="rounded px-1 text-[10px] font-bold text-white" style={{ background: asset.badgeColor }}>
                              {asset.label}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'brand' && (
                <BrandKitPanel
                  brand={brand}
                  onChangeBrand={setBrand}
                  onApplyBrand={(kit) => {
                    if (kit.logoDataUrl) ensureImageLoaded(kit.logoDataUrl);
                    commitDoc(applyBrandToDocument(doc, kit));
                  }}
                  strings={strings}
                  isRtl={isRtl}
                />
              )}

              {tab === 'export' && (
                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3 space-y-3">
                    <div className="font-bold text-[var(--text-primary)]">{strings.exportTitle}</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['png', 'jpg', 'webp', 'svg', 'pdf', 'json'] as ExportFormat[]).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setExportFormat(fmt)}
                          className={`rounded-lg border py-1.5 text-[11px] font-bold uppercase ${
                            exportFormat === fmt
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/55 text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>

                    {(exportFormat === 'png' || exportFormat === 'jpg' || exportFormat === 'webp') && (
                      <div>
                        <div className="mb-1 flex justify-between text-[11px]">
                          <span className="text-[var(--text-secondary)]">{strings.exportScaleLabel}</span>
                          <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                            {exportScale}× ({Math.round(doc.width * exportScale)}×{Math.round(doc.height * exportScale)})
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {[1, 2, 3, 4].map((s) => (
                            <button
                              key={s}
                              type="button"
                              dir="ltr"
                              onClick={() => setExportScale(s)}
                              className={`font-mono-tabular rounded border py-1 text-[11px] font-bold ${
                                exportScale === s
                                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {s}×
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {(exportFormat === 'png' || exportFormat === 'webp' || exportFormat === 'svg') && (
                      <label className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{strings.exportTransparent}</span>
                        <input
                          type="checkbox"
                          checked={exportTransparent}
                          onChange={(e) => setExportTransparent(e.target.checked)}
                          className="h-4 w-4 accent-[#C209C1]"
                        />
                      </label>
                    )}

                    <button
                      type="button"
                      disabled={exporting}
                      onClick={handleExport}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <Download className="h-4 w-4" />
                      {strings.exportDownloadBtn} ({exportFormat.toUpperCase()})
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
                        triggerDownload(blob, `${(doc.title || 'design').replace(/\s+/g, '-')}.json`);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-[11px] font-semibold text-[var(--text-primary)]"
                    >
                      <FileJson className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      {strings.saveJsonBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => jsonInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-[11px] font-semibold text-[var(--text-primary)]"
                    >
                      <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                      {strings.importJsonBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Canvas Stage with RTL-aware Rulers & Smart Guides */}
          <div className="relative flex flex-1 flex-col items-center justify-center overflow-auto bg-[var(--bg-page)] p-4 lg:col-span-8 xl:col-span-9">
            <div className="relative inline-block">
              {showRulers && (
                <div
                  dir={isRtl ? 'rtl' : 'ltr'}
                  className="mb-1 flex items-center justify-between text-[10px] text-[var(--text-secondary)]"
                >
                  <span dir="ltr" className="font-mono-tabular">
                    {isRtl ? `${doc.width} px → 0` : `0 → ${doc.width} px`}
                  </span>
                  <span dir="ltr" className="font-mono-tabular">
                    {doc.width} × {doc.height}
                  </span>
                </div>
              )}
              <div className="relative overflow-hidden rounded-lg border border-[var(--border-subtle)] shadow-2xl">
                <canvas
                  ref={canvasRef}
                  onPointerDown={handleCanvasPointerDown}
                  onPointerMove={handleCanvasPointerMove}
                  onPointerUp={handleCanvasPointerUp}
                  onPointerCancel={handleCanvasPointerUp}
                  className="block max-h-[72vh] max-w-full cursor-move touch-none bg-[repeating-conic-gradient(#1f2029_0%_25%,#16171f_0%_50%)] bg-[length:20px_20px]"
                />
                {/* Smart Snapping Guides Overlay */}
                {guides.map((g, idx) => (
                  <div
                    key={`${g.axis}-${idx}`}
                    className={`pointer-events-none absolute ${
                      g.axis === 'x' ? 'inset-y-0 w-px' : 'inset-x-0 h-px'
                    } ${g.kind === 'center' ? 'bg-[var(--accent-text)]' : 'bg-emerald-400'}`}
                    style={
                      g.axis === 'x'
                        ? { left: `${(g.position / doc.width) * 100}%` }
                        : { top: `${(g.position / doc.height) * 100}%` }
                    }
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <MagicResizeModal
        open={magicOpen}
        onClose={() => setMagicOpen(false)}
        doc={doc}
        imageCache={imageCacheRef.current}
        strings={strings}
        isRtl={isRtl}
      />
    </div>
  );
};
