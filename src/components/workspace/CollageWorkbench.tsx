import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Download,
  GripVertical,
  ImagePlus,
  LayoutGrid,
  Shuffle,
  Sparkles,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { COLLAGE_AND_CAROUSEL_UPGRADE_UI } from '../../i18n/collageAndCarouselUpgradeStrings.ts';
import {
  COLLAGE_LAYOUTS,
  computeCollageCells,
  renderCollageToCanvas,
  type CollageLayoutCategory,
  type CollageLayoutId,
  type CollageSlotItem,
} from '../../lib/collageEngine.ts';
import {
  canvasToBlob,
  formatBytes,
  loadImageFromFile,
  loadImageFromSrc,
  type ExportFormat,
} from '../../lib/imageEngine.ts';
import {
  createBaseManifestMeta,
  type BinaryAssetEntry,
  type CollageProjectPayload,
  type CollageSlotSerialized,
  type MadyAssetRef,
  type MadyProjectManifest,
} from '../../lib/madyProject.ts';
import {
  bytesToLoadedImage,
  consumePendingMadyProject,
  serializeImageElementOrCanvas,
} from '../../lib/projectBrowserBridge.ts';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';
import { ExportResultModal, type AdvancedExportFormat } from './ExportResultModal.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { HistoryControls } from './HistoryControls.tsx';
import { ProjectSaveOpenBar } from './ProjectSaveOpenBar.tsx';
import { useHistory } from '../../hooks/useHistory.ts';

interface CollageStyleState {
  layoutId: CollageLayoutId;
  canvasW: number;
  canvasH: number;
  gap: number;
  padding: number;
  cornerRadius: number;
  bgColor: string;
  useGradient: boolean;
  bgGradientEnd: string;
  exportFormat: ExportFormat;
  exportQuality: number;
}

const DEFAULT_COLLAGE_STYLE: CollageStyleState = {
  layoutId: 'grid-2x2',
  canvasW: 1200,
  canvasH: 1200,
  gap: 16,
  padding: 20,
  cornerRadius: 18,
  bgColor: '#12101A',
  useGradient: true,
  bgGradientEnd: '#3C054F',
  exportFormat: 'image/png',
  exportQuality: 0.9,
};

const SAMPLE_SET = [
  { src: '/src/assets/images/sample_architecture_photo_1797357888687.jpg', name: 'Architecture' },
  { src: '/src/assets/images/sample_product_studio_1797357890560.jpg', name: 'Product Studio' },
];

const CANVAS_SIZE_PRESETS = [
  { id: 'sq', ar: 'مربع 1:1', en: '1:1 Square', w: 1200, h: 1200 },
  { id: 'pt', ar: 'طولي 4:5', en: '4:5 Portrait', w: 1080, h: 1350 },
  { id: 'st', ar: 'ستوري 9:16', en: '9:16 Story', w: 1080, h: 1920 },
  { id: 'hd', ar: 'أفقي 16:9', en: '16:9 Wide', w: 1600, h: 900 },
];

function LayoutMiniSvg({ layoutId }: { layoutId: CollageLayoutId }) {
  const cells = computeCollageCells(layoutId, 48, 36, 3, 2);
  return (
    <svg viewBox="0 0 48 36" className="h-7 w-9 shrink-0">
      {cells.map((c) => (
        <rect
          key={c.index}
          x={c.x}
          y={c.y}
          width={c.width}
          height={c.height}
          rx={2}
          fill="currentColor"
          opacity={0.78}
        />
      ))}
    </svg>
  );
}

export function CollageWorkbench() {
  const { lang, t } = useApp();
  const cUi = (COLLAGE_AND_CAROUSEL_UPGRADE_UI[lang] ?? COLLAGE_AND_CAROUSEL_UPGRADE_UI.en).collage;
  const navigate = useNavigate();
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragSlotRef = useRef<{
    slotIdx: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const styleHistory = useHistory<CollageStyleState>(DEFAULT_COLLAGE_STYLE, {
    maxSteps: 20,
    debounceMs: 220,
  });
  const {
    layoutId,
    canvasW,
    canvasH,
    gap,
    padding,
    cornerRadius,
    bgColor,
    useGradient,
    bgGradientEnd,
    exportFormat,
    exportQuality,
  } = styleHistory.state;

  const setLayoutId = (v: CollageLayoutId) =>
    styleHistory.set((p) => ({ ...p, layoutId: v }), { immediate: true });
  const setCanvasW = (v: number) =>
    styleHistory.set((p) => ({ ...p, canvasW: v }), { immediate: true });
  const setCanvasH = (v: number) =>
    styleHistory.set((p) => ({ ...p, canvasH: v }), { immediate: true });
  const setGap = (v: number) => styleHistory.set((p) => ({ ...p, gap: v }));
  const setPadding = (v: number) => styleHistory.set((p) => ({ ...p, padding: v }));
  const setCornerRadius = (v: number) => styleHistory.set((p) => ({ ...p, cornerRadius: v }));
  const setBgColor = (v: string) => styleHistory.set((p) => ({ ...p, bgColor: v }));
  const setUseGradient = (v: boolean) =>
    styleHistory.set((p) => ({ ...p, useGradient: v }), { immediate: true });
  const setBgGradientEnd = (v: string) => styleHistory.set((p) => ({ ...p, bgGradientEnd: v }));
  const setExportFormat = (v: ExportFormat) =>
    styleHistory.set((p) => ({ ...p, exportFormat: v }), { immediate: true });
  const setExportQuality = (v: number) => styleHistory.set((p) => ({ ...p, exportQuality: v }));

  const [slots, setSlots] = useState<Array<CollageSlotItem | null>>([null, null, null, null]);
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number | null>(null);
  const [swapSourceIdx, setSwapSourceIdx] = useState<number | null>(null);
  const [layoutFilter, setLayoutFilter] = useState<'all' | CollageLayoutCategory>('all');
  const [dragSwapFromIdx, setDragSwapFromIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [estimatedBytes, setEstimatedBytes] = useState<number>(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const visibleLayouts = useMemo(
    () =>
      layoutFilter === 'all'
        ? COLLAGE_LAYOUTS
        : COLLAGE_LAYOUTS.filter((l) => l.category === layoutFilter),
    [layoutFilter]
  );

  const activeLayout = useMemo(
    () => COLLAGE_LAYOUTS.find((l) => l.id === layoutId) ?? COLLAGE_LAYOUTS[0],
    [layoutId]
  );

  // Sync slots length with active layout without losing already-uploaded photos
  useEffect(() => {
    setSlots((prev) => {
      if (prev.length >= activeLayout.slotCount) return prev;
      return [...prev, ...Array(activeLayout.slotCount - prev.length).fill(null)];
    });
  }, [activeLayout.slotCount]);

  useEffect(() => {
    const imgs = loadedImagesRef.current;
    return () => {
      for (const url of imgs.keys()) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      }
      imgs.clear();
    };
  }, []);

  const addFilesToSlots = useCallback(
    async (files: File[], targetSlotIdx?: number) => {
      setErrorMsg(null);
      const newItems: CollageSlotItem[] = [];
      for (const file of files) {
        try {
          const loaded = await loadImageFromFile(file);
          loadedImagesRef.current.set(loaded.objectUrl, loaded.image);
          newItems.push({
            id: `slot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            src: loaded.objectUrl,
            name: file.name,
            naturalWidth: loaded.width,
            naturalHeight: loaded.height,
            zoom: 1,
            panX: 0,
            panY: 0,
          });
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : t('تعذر قراءة أحد الملفات', 'Failed to read image'));
        }
      }

      if (newItems.length === 0) return;

      setSlots((prev) => {
        const next = [...prev];
        if (typeof targetSlotIdx === 'number' && newItems.length === 1) {
          next[targetSlotIdx] = newItems[0];
          setSelectedSlotIdx(targetSlotIdx);
          return next;
        }
        let cursor = 0;
        for (let i = 0; i < next.length && cursor < newItems.length; i++) {
          if (!next[i]) {
            next[i] = newItems[cursor++];
          }
        }
        // If still remaining files exceed empty slots, expand up to 9 or replace tail
        while (cursor < newItems.length && next.length < 9) {
          next.push(newItems[cursor++]);
        }
        return next;
      });
    },
    [t]
  );

  const loadSampleCollageSet = async () => {
    setErrorMsg(null);
    const items: CollageSlotItem[] = [];
    for (let i = 0; i < Math.max(4, activeLayout.slotCount); i++) {
      const s = SAMPLE_SET[i % SAMPLE_SET.length];
      try {
        const img = loadedImagesRef.current.get(s.src) ?? (await loadImageFromSrc(s.src));
        loadedImagesRef.current.set(s.src, img);
        items.push({
          id: `sample-${i}-${Date.now()}`,
          src: s.src,
          name: `${s.name} ${i + 1}`,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
          zoom: i % 2 === 0 ? 1 : 1.18,
          panX: 0,
          panY: 0,
        });
      } catch {
        // ignore missing asset
      }
    }
    if (items.length > 0) {
      setSlots(items);
      setSelectedSlotIdx(0);
    }
  };

  // Render collage preview & estimate size
  useEffect(() => {
    if (!previewCanvasRef.current) return;
    renderCollageToCanvas(
      {
        layoutId,
        width: canvasW,
        height: canvasH,
        gap,
        padding,
        cornerRadius,
        bgColor,
        bgGradientEnd: useGradient ? bgGradientEnd : null,
        slots,
        loadedImages: loadedImagesRef.current,
      },
      previewCanvasRef.current
    );

    const timer = window.setTimeout(async () => {
      if (!previewCanvasRef.current) return;
      try {
        const blob = await canvasToBlob(previewCanvasRef.current, exportFormat, exportQuality);
        setEstimatedBytes(blob.size);
      } catch {
        setEstimatedBytes(0);
      }
    }, 220);

    return () => window.clearTimeout(timer);
  }, [layoutId, canvasW, canvasH, gap, padding, cornerRadius, bgColor, useGradient, bgGradientEnd, slots, exportFormat, exportQuality]);

  // Global drag to pan inside active collage cell
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const d = dragSlotRef.current;
      if (!d) return;
      const dx = (e.clientX - d.startX) / 140;
      const dy = (e.clientY - d.startY) / 140;
      setSlots((prev) =>
        prev.map((s, idx) =>
          idx === d.slotIdx && s
            ? {
                ...s,
                panX: Math.max(-1, Math.min(1, Math.round((d.origPanX - dx) * 100) / 100)),
                panY: Math.max(-1, Math.min(1, Math.round((d.origPanY - dy) * 100) / 100)),
              }
            : s
        )
      );
    };
    const onUp = () => {
      dragSlotRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  const cells = useMemo(
    () => computeCollageCells(layoutId, canvasW, canvasH, gap, padding),
    [layoutId, canvasW, canvasH, gap, padding]
  );

  const selectedSlot = selectedSlotIdx !== null ? slots[selectedSlotIdx] ?? null : null;
  const filledCount = slots.slice(0, activeLayout.slotCount).filter(Boolean).length;

  const swapSlots = useCallback((a: number, b: number) => {
    if (a === b || a < 0 || b < 0) return;
    setSlots((prev) => {
      const next = [...prev];
      const tmp = next[a];
      next[a] = next[b];
      next[b] = tmp;
      return next;
    });
    setSelectedSlotIdx(b);
  }, []);

  const handleCellClick = (index: number) => {
    if (swapSourceIdx !== null && swapSourceIdx !== index) {
      swapSlots(swapSourceIdx, index);
      setSwapSourceIdx(null);
      return;
    }
    setSelectedSlotIdx(index);
  };

  const shuffleFilledSlots = () => {
    setSlots((prev) => {
      const next = [...prev];
      const occupiedIndices = next
        .slice(0, activeLayout.slotCount)
        .map((s, idx) => (s ? idx : -1))
        .filter((idx) => idx >= 0);
      for (let i = occupiedIndices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const a = occupiedIndices[i];
        const b = occupiedIndices[j];
        const tmp = next[a];
        next[a] = next[b];
        next[b] = tmp;
      }
      return next;
    });
  };

  const buildCollageProject = useCallback(
    async ({
      projectName,
      includeOriginalAssets,
    }: {
      projectName: string;
      includeOriginalAssets: boolean;
    }) => {
      const assets: MadyAssetRef[] = [];
      const binaryAssets: BinaryAssetEntry[] = [];
      const serializedSlots: Array<CollageSlotSerialized | null> = [];

      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (!s) {
          serializedSlots.push(null);
          continue;
        }
        let assetId: string | undefined;
        if (includeOriginalAssets) {
          const img = loadedImagesRef.current.get(s.src);
          if (img) {
            const encoded = await serializeImageElementOrCanvas(img);
            const ext = encoded.mimeType.includes('jpeg')
              ? 'jpg'
              : encoded.mimeType.includes('webp')
                ? 'webp'
                : 'png';
            assetId = `slot-${i + 1}`;
            const zipPath = `assets/${assetId}.${ext}`;
            assets.push({
              id: assetId,
              role: 'collage-slot',
              zipPath,
              fileName: s.name || `photo-${i + 1}.${ext}`,
              mimeType: encoded.mimeType,
              width: encoded.width,
              height: encoded.height,
              byteLength: encoded.bytes.length,
            });
            binaryAssets.push({ zipPath, bytes: encoded.bytes });
          }
        }
        serializedSlots.push({
          name: s.name,
          naturalWidth: s.naturalWidth,
          naturalHeight: s.naturalHeight,
          zoom: s.zoom,
          panX: s.panX,
          panY: s.panY,
          assetId,
          sampleSrc: s.src.startsWith('/src/assets/') ? s.src : undefined,
        });
      }

      const payload: CollageProjectPayload = {
        kind: 'collage',
        layoutId,
        canvasW,
        canvasH,
        gap,
        padding,
        cornerRadius,
        bgColor,
        useGradient,
        bgGradientEnd,
        slots: serializedSlots,
      };

      const manifest = createBaseManifestMeta({
        projectName,
        workbench: 'collage',
        toolSlug: 'collage-maker',
        includeOriginalAssets,
        requiresSourceRebind: !includeOriginalAssets && filledCount > 0,
        fonts: [],
        assets,
        exportSettings: {
          format: exportFormat,
          quality: exportQuality,
          width: canvasW,
          height: canvasH,
          fileName: `collage-${layoutId}`,
        },
        payload,
      });

      return { manifest, binaryAssets };
    },
    [bgColor, bgGradientEnd, canvasH, canvasW, cornerRadius, exportFormat, exportQuality, filledCount, gap, layoutId, padding, slots, useGradient]
  );

  const restoreCollageProject = useCallback(
    async (decoded: { manifest: MadyProjectManifest; assetMap: Map<string, Uint8Array> }) => {
      const payload = decoded.manifest.payload as CollageProjectPayload;
      setErrorMsg(null);
      for (const url of loadedImagesRef.current.keys()) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      }
      loadedImagesRef.current.clear();

      const restoredSlots: Array<CollageSlotItem | null> = [];
      for (let i = 0; i < payload.slots.length; i++) {
        const s = payload.slots[i];
        if (!s) {
          restoredSlots.push(null);
          continue;
        }
        const ref = s.assetId ? decoded.manifest.assets.find((a) => a.id === s.assetId) : undefined;
        const bytes = ref ? decoded.assetMap.get(ref.zipPath) : undefined;
        if (ref && bytes) {
          const loaded = await bytesToLoadedImage(bytes, ref.mimeType);
          loadedImagesRef.current.set(loaded.objectUrl, loaded.image);
          restoredSlots.push({
            id: `restored-slot-${i}-${Date.now()}`,
            src: loaded.objectUrl,
            name: s.name,
            naturalWidth: loaded.width,
            naturalHeight: loaded.height,
            zoom: s.zoom,
            panX: s.panX,
            panY: s.panY,
          });
        } else if (s.sampleSrc) {
          try {
            const img = await loadImageFromSrc(s.sampleSrc);
            loadedImagesRef.current.set(s.sampleSrc, img);
            restoredSlots.push({
              id: `restored-sample-${i}-${Date.now()}`,
              src: s.sampleSrc,
              name: s.name,
              naturalWidth: img.naturalWidth,
              naturalHeight: img.naturalHeight,
              zoom: s.zoom,
              panX: s.panX,
              panY: s.panY,
            });
          } catch {
            restoredSlots.push(null);
          }
        } else {
          restoredSlots.push(null);
        }
      }

      styleHistory.reset({
        layoutId: payload.layoutId,
        canvasW: payload.canvasW,
        canvasH: payload.canvasH,
        gap: payload.gap,
        padding: payload.padding,
        cornerRadius: payload.cornerRadius,
        bgColor: payload.bgColor,
        useGradient: payload.useGradient,
        bgGradientEnd: payload.bgGradientEnd,
        exportFormat: 'image/png',
        exportQuality: 0.9,
      });
      setSlots(restoredSlots);
      setSelectedSlotIdx(null);
      setSwapSourceIdx(null);
    },
    [styleHistory.reset]
  );

  useEffect(() => {
    const pending = consumePendingMadyProject('collage');
    if (pending) {
      restoreCollageProject(pending).catch((err) => {
        setErrorMsg(err instanceof Error ? err.message : t('تعذر استكمال مشروع الكولاج', 'Failed to restore collage project'));
      });
    }
  }, [restoreCollageProject, t]);

  const handleSendToEditor = () => {
    const outCanvas = renderCollageToCanvas({
      layoutId,
      width: canvasW,
      height: canvasH,
      gap,
      padding,
      cornerRadius,
      bgColor,
      bgGradientEnd: useGradient ? bgGradientEnd : null,
      slots,
      loadedImages: loadedImagesRef.current,
    });
    const dataUrl = outCanvas.toDataURL('image/png');
    window.sessionStorage.setItem('image_solutions_handoff_image', dataUrl);
    navigate('/design-studio');
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length > 0) addFilesToSlots(files);
      }}
      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <UploadSourceMenu
            multiple
            primaryLabelAr="إضافة صور للكولاج"
            primaryLabelEn="Add Collage Photos"
            onFilesSelected={(files) => addFilesToSlots(files)}
            onError={(msg) => setErrorMsg(msg)}
          />
          <button
            type="button"
            onClick={loadSampleCollageSet}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            {t('تعبئة بعينات جاهزة', 'Load Sample Photos')}
          </button>
          {filledCount >= 2 && (
            <button
              type="button"
              onClick={shuffleFilledSlots}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <Shuffle className="h-3.5 w-3.5" />
              {t('خلط الأماكن', 'Shuffle')}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ProjectSaveOpenBar
            workbench="collage"
            defaultProjectName={`collage-${layoutId}`}
            canSave={true}
            onBuildProject={buildCollageProject}
            onRestoreProject={restoreCollageProject}
            onError={(msg) => setErrorMsg(msg)}
          />
          <button
            type="button"
            disabled={filledCount === 0}
            onClick={handleSendToEditor}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--btn-primary)] bg-[var(--purple-panel)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:opacity-90 disabled:opacity-40"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {t('إضافة نصوص وملصقات في الاستوديو', 'Open in Design Studio')}
          </button>
          <button
            type="button"
            disabled={filledCount === 0}
            onClick={() => setExportModalOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 py-2 text-sm font-bold text-white hover:opacity-90 disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            {t('تنزيل الكولاج', 'Download Collage')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mx-4 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-400">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-start">
        {/* Interactive Collage Canvas Viewport */}
        <div className="flex flex-col justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-card-contrast)] p-4 lg:sticky lg:top-[72px] lg:col-span-8 lg:self-start lg:border-b-0 lg:border-e">
          <ZoomPanViewport
            requireHandForSinglePointer={true}
            resetKey={`${activeLayout.id}-${canvasW}x${canvasH}`}
            viewportClassName="flex min-h-[460px] flex-1 items-center justify-center rounded-xl bg-[var(--bg-page)]/40"
            contentClassName="flex items-center justify-center p-2"
          >
            <div dir="ltr" className="relative inline-block max-w-full select-none">
              <canvas
                ref={previewCanvasRef}
                className="block max-h-[540px] w-auto max-w-full rounded shadow-md"
              />
              {/* Interactive Slot Hitboxes Overlay */}
              <div className="absolute inset-0">
                {cells.map((cell) => {
                  const slotData = slots[cell.index];
                  const hasImg = Boolean(slotData);
                  const isSel = selectedSlotIdx === cell.index;
                  const isSwapSource = swapSourceIdx === cell.index;
                  const isDropTarget =
                    dragOverIdx === cell.index &&
                    dragSwapFromIdx !== null &&
                    dragSwapFromIdx !== cell.index;
                  return (
                    <div
                      key={cell.index}
                      onClick={() => handleCellClick(cell.index)}
                      onDragOver={(e) => {
                        if (dragSwapFromIdx === null || dragSwapFromIdx === cell.index) return;
                        e.preventDefault();
                        e.stopPropagation();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverIdx !== cell.index) setDragOverIdx(cell.index);
                      }}
                      onDragLeave={() => {
                        if (dragOverIdx === cell.index) setDragOverIdx(null);
                      }}
                      onDrop={(e) => {
                        if (dragSwapFromIdx === null) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (dragSwapFromIdx !== cell.index) {
                          swapSlots(dragSwapFromIdx, cell.index);
                        }
                        setDragSwapFromIdx(null);
                        setDragOverIdx(null);
                      }}
                      onPointerDown={(e) => {
                        const s = slots[cell.index];
                        if (!s || swapSourceIdx !== null) return;
                        if ((e.target as HTMLElement).closest('[data-drag-handle="true"]')) return;
                        setSelectedSlotIdx(cell.index);
                        dragSlotRef.current = {
                          slotIdx: cell.index,
                          startX: e.clientX,
                          startY: e.clientY,
                          origPanX: s.panX,
                          origPanY: s.panY,
                        };
                      }}
                      style={{
                        left: `${(cell.x / Math.max(1, canvasW)) * 100}%`,
                        top: `${(cell.y / Math.max(1, canvasH)) * 100}%`,
                        width: `${(cell.width / Math.max(1, canvasW)) * 100}%`,
                        height: `${(cell.height / Math.max(1, canvasH)) * 100}%`,
                        borderRadius: `${cornerRadius}px`,
                      }}
                      className={`absolute flex touch-none items-center justify-center transition-all ${
                        hasImg ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                      } ${
                        isDropTarget
                          ? 'border-2 border-emerald-400 bg-emerald-400/20 shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                          : isSwapSource
                            ? 'border-2 border-dashed border-amber-400 bg-amber-400/15'
                            : isSel
                              ? 'border-2 border-[#FF47FF] shadow-[0_0_0_1px_rgba(0,0,0,0.5)]'
                              : 'border border-white/10 hover:border-[#E541C9]/70'
                      }`}
                    >
                      {hasImg && (
                        <button
                          type="button"
                          draggable
                          data-drag-handle="true"
                          title={cUi.dragToSwapHint}
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragSwapFromIdx(cell.index);
                            dragSlotRef.current = null;
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(cell.index));
                          }}
                          onDragEnd={() => {
                            setDragSwapFromIdx(null);
                            setDragOverIdx(null);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="absolute start-1.5 top-1.5 z-10 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-white backdrop-blur-xs transition hover:bg-[#C209C1] cursor-grab active:cursor-grabbing"
                        >
                          <GripVertical className="h-3 w-3 opacity-85" />
                          <span>{cell.index + 1}</span>
                        </button>
                      )}
                      {isDropTarget && (
                        <span className="pointer-events-none rounded-lg bg-emerald-600/90 px-2.5 py-1 text-[11px] font-bold text-white shadow">
                          {cUi.dropToSwapLabel}
                        </span>
                      )}
                      {!hasImg && !isDropTarget && (
                        <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg bg-black/55 px-3 py-2 text-center text-[11px] font-semibold text-white hover:bg-black/75">
                          <ImagePlus className="h-4 w-4 text-[#FF47FF]" />
                          <span>{cUi.emptySlotLabel(cell.index + 1)}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) addFilesToSlots([f], cell.index);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </ZoomPanViewport>

          {/* Draggable Cell-Order Strip (Drag-to-Swap across all layout slots) */}
          <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className="font-semibold text-[var(--text-primary)]">{cUi.slotOrderStripLabel}</span>
              <span>{cUi.dragToSwapHint}</span>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {cells.map((cell) => {
                const s = slots[cell.index];
                const isSel = selectedSlotIdx === cell.index;
                const isTarget =
                  dragOverIdx === cell.index &&
                  dragSwapFromIdx !== null &&
                  dragSwapFromIdx !== cell.index;
                return (
                  <div
                    key={cell.index}
                    draggable
                    onDragStart={(e) => {
                      setDragSwapFromIdx(cell.index);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(cell.index));
                    }}
                    onDragOver={(e) => {
                      if (dragSwapFromIdx === null || dragSwapFromIdx === cell.index) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverIdx !== cell.index) setDragOverIdx(cell.index);
                    }}
                    onDragLeave={() => {
                      if (dragOverIdx === cell.index) setDragOverIdx(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragSwapFromIdx !== null && dragSwapFromIdx !== cell.index) {
                        swapSlots(dragSwapFromIdx, cell.index);
                      }
                      setDragSwapFromIdx(null);
                      setDragOverIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragSwapFromIdx(null);
                      setDragOverIdx(null);
                    }}
                    onClick={() => handleCellClick(cell.index)}
                    className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 transition cursor-grab active:cursor-grabbing ${
                      isTarget
                        ? 'scale-105 border-emerald-400 ring-2 ring-emerald-400/50'
                        : isSel
                          ? 'border-[#FF47FF]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--btn-primary)]'
                    }`}
                  >
                    {s ? (
                      <img src={s.src} alt={s.name} draggable={false} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[var(--text-secondary)]">
                        {cell.index + 1}
                      </div>
                    )}
                    <span className="absolute start-0.5 top-0.5 rounded bg-black/75 px-1 font-mono-tabular text-[9px] font-bold text-white">
                      {cell.index + 1}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Metrics & Undo/Redo Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-secondary)]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular">
              <span>
                {t('الخلايا الممتلئة:', 'Filled Slots:')} {filledCount}/{activeLayout.slotCount}
              </span>
              <span>
                {canvasW}×{canvasH} px · {exportFormat.replace('image/', '').toUpperCase()}
                {estimatedBytes > 0 ? ` · ~${formatBytes(estimatedBytes)}` : ''}
              </span>
            </div>
            <HistoryControls
              canUndo={styleHistory.canUndo}
              canRedo={styleHistory.canRedo}
              onUndo={styleHistory.undo}
              onRedo={styleHistory.redo}
              historyCount={styleHistory.historyCount}
              futureCount={styleHistory.futureCount}
              onReset={() => styleHistory.set(DEFAULT_COLLAGE_STYLE, { immediate: true })}
              compact
            />
          </div>
        </div>

        {/* Right Controls Inspector */}
        <div className="space-y-5 p-4 md:p-5 lg:col-span-4">
          {/* Layout Selector with Classic / Bento 12-Col Filter Tabs */}
          <div>
            <h3 className="mb-2 text-sm font-bold text-[var(--text-primary)]">
              {cUi.layoutSectionTitle}
            </h3>
            <div className="mb-2.5 grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
              {(
                [
                  { id: 'all', label: cUi.filterAll },
                  { id: 'classic', label: cUi.filterClassic },
                  { id: 'bento', label: cUi.filterBento },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLayoutFilter(tab.id)}
                  className={`rounded-md px-1.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                    layoutFilter === tab.id
                      ? 'brand-gradient text-white shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {visibleLayouts.map((def) => (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => setLayoutId(def.id)}
                  className={`relative flex flex-col items-center justify-center gap-1 rounded-lg border p-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                    layoutId === def.id
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {def.isBento12Col && (
                    <span className="absolute end-1 top-1 rounded bg-[#C209C1]/15 px-1 text-[8px] font-bold text-[#C209C1] dark:text-[#FF77FF]">
                      {cUi.bentoBadge}
                    </span>
                  )}
                  <LayoutMiniSvg layoutId={def.id} />
                  <span className="w-full truncate text-center">{cUi.layoutNames[def.id]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Selected Cell Controls */}
          {selectedSlotIdx !== null && (
            <div className="space-y-3 rounded-lg border border-[var(--btn-primary)]/50 bg-[var(--bg-page)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {t(`الخلية #${selectedSlotIdx + 1}`, `Cell #${selectedSlotIdx + 1}`)}
                </span>
                <div className="flex items-center gap-1.5">
                  {selectedSlot && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setSwapSourceIdx((prev) => (prev === selectedSlotIdx ? null : selectedSlotIdx))
                        }
                        className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold ${
                          swapSourceIdx === selectedSlotIdx
                            ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                        }`}
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        {swapSourceIdx === selectedSlotIdx
                          ? t('اختر خلية أخرى...', 'Pick target cell...')
                          : t('تبديل', 'Swap')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setSlots((prev) => prev.map((s, idx) => (idx === selectedSlotIdx ? null : s)))
                        }
                        className="rounded p-1 text-red-400 hover:bg-red-500/10"
                        aria-label={t('تفريغ الخلية', 'Clear cell')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {selectedSlot ? (
                <div className="space-y-2.5">
                  <div>
                    <div className="mb-1 flex justify-between text-xs">
                      <span className="inline-flex items-center gap-1">
                        <ZoomIn className="h-3.5 w-3.5" />
                        {t('تقريب داخل الخلية', 'Cell Zoom')}
                      </span>
                      <span className="font-mono-tabular text-[var(--accent-text)]">{selectedSlot.zoom.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={3}
                      step={0.05}
                      value={selectedSlot.zoom}
                      onChange={(e) => {
                        const z = Number(e.target.value);
                        setSlots((prev) =>
                          prev.map((s, idx) => (idx === selectedSlotIdx && s ? { ...s, zoom: z } : s))
                        );
                      }}
                      className="w-full accent-[#C209C1]"
                    />
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {t('اسحب الصورة مباشرة داخل الخلية لضبط موضعها.', 'Drag directly inside the cell to pan framing.')}
                  </p>
                </div>
              ) : (
                <label className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-dashed border-[var(--border-subtle)] text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-surface)]">
                  <ImagePlus className="h-3.5 w-3.5" />
                  {t('اختيار صورة لهذه الخلية', 'Upload image into cell')}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) addFilesToSlots([f], selectedSlotIdx);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </div>
          )}

          {/* Spacing, Aspect & Background */}
          <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
                {t('نسبة وأبعاد الكولاج', 'Collage Aspect & Size')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {CANVAS_SIZE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setCanvasW(p.w);
                      setCanvasH(p.h);
                    }}
                    className={`min-h-[34px] rounded border px-2 text-xs font-semibold ${
                      canvasW === p.w && canvasH === p.h
                        ? 'border-[var(--btn-primary)] bg-[var(--btn-primary)] text-white'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                    }`}
                  >
                    {t(p.ar, p.en)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span>{t('المسافة بين الصور (Gap)', 'Spacing Gap')}</span>
                <span className="font-mono-tabular">{gap} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                value={gap}
                onChange={(e) => setGap(Number(e.target.value))}
                className="w-full accent-[#C209C1]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span>{t('الهامش الخارجي (Padding)', 'Outer Padding')}</span>
                <span className="font-mono-tabular">{padding} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={64}
                value={padding}
                onChange={(e) => setPadding(Number(e.target.value))}
                className="w-full accent-[#C209C1]"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span>{t('تدوير زوايا الخلايا', 'Cell Corner Radius')}</span>
                <span className="font-mono-tabular">{cornerRadius} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={64}
                value={cornerRadius}
                onChange={(e) => setCornerRadius(Number(e.target.value))}
                className="w-full accent-[#C209C1]"
              />
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">{t('خلفية متدرجة', 'Gradient Backdrop')}</span>
                <input
                  type="checkbox"
                  checked={useGradient}
                  onChange={(e) => setUseGradient(e.target.checked)}
                  className="h-4 w-4 accent-[#C209C1]"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-1.5">
                  <span>{useGradient ? t('لون البداية', 'Start') : t('اللون', 'Color')}</span>
                  <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
                </label>
                {useGradient && (
                  <label className="flex items-center gap-1.5">
                    <span>{t('لون النهاية', 'End')}</span>
                    <input type="color" value={bgGradientEnd} onChange={(e) => setBgGradientEnd(e.target.value)} />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Export Format */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
            <div className="grid grid-cols-3 gap-2">
              {(['image/png', 'image/jpeg', 'image/webp'] as ExportFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setExportFormat(fmt)}
                  className={`min-h-[36px] rounded-md text-xs font-bold ${
                    exportFormat === fmt
                      ? 'brand-gradient text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                  }`}
                >
                  {fmt.replace('image/', '').toUpperCase()}
                </button>
              ))}
            </div>
            {exportFormat !== 'image/png' && (
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span>{t('جودة التصدير', 'Quality')}</span>
                  <span className="font-mono-tabular">{Math.round(exportQuality * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.05}
                  value={exportQuality}
                  onChange={(e) => setExportQuality(Number(e.target.value))}
                  className="w-full accent-[#C209C1]"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <ExportResultModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        defaultFileName={`collage-${layoutId}-image-solutions`}
        initialFormat={
          (exportFormat === 'image/jpeg'
            ? 'jpg'
            : exportFormat === 'image/webp'
              ? 'webp'
              : 'png') as AdvancedExportFormat
        }
        initialQuality={exportQuality}
        baseWidth={canvasW}
        baseHeight={canvasH}
        renderSourceCanvas={() =>
          renderCollageToCanvas({
            layoutId,
            width: canvasW,
            height: canvasH,
            gap,
            padding,
            cornerRadius,
            bgColor,
            bgGradientEnd: useGradient ? bgGradientEnd : null,
            slots,
            loadedImages: loadedImagesRef.current,
          })
        }
      />
    </div>
  );
}
