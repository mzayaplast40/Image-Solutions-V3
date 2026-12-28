import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Boxes,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FolderArchive,
  Gavel,
  Gem,
  Globe,
  Handshake,
  ImagePlus,
  Instagram,
  Layers,
  Lock,
  Megaphone,
  MessageSquare,
  Package,
  RotateCcw,
  Send,
  Shirt,
  ShoppingBag,
  ShoppingBasket,
  ShoppingCart,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Store,
  Sun,
  Tag,
  Trash2,
  Unlock,
  Upload,
  Youtube,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ECOMMERCE_STUDIO_UI } from '../../i18n/ecommerceStudioStrings.ts';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import {
  MARKETPLACE_PRESETS,
  buildCatalogCsvManifest,
  buildCatalogJsonManifest,
  buildEmbedSnippets,
  buildSkuFileName,
  clampDimension,
  exportProductResult,
  formatBytesCompact,
  generateDemoProductPack,
  getPresetById,
  loadImageElement,
  matchesPresetFilter,
  renderProductFrame,
  type BackgroundMode,
  type CatalogManifestRow,
  type MarketplacePresetId,
  type OutputFormat,
  type PresetFilterCategory,
  type RenderedProductResult,
  type ShadowStyle,
  type StudioRenderSettings,
} from '../../lib/ecommerceStudioEngine.ts';
import { isRtlLanguage } from '../../i18n/languages.ts';

const PRESET_ICONS: Record<MarketplacePresetId, { icon: LucideIcon; colorClass: string }> = {
  shopify: { icon: ShoppingBag, colorClass: 'text-emerald-600 dark:text-emerald-400' },
  woocommerce: { icon: ShoppingCart, colorClass: 'text-violet-600 dark:text-violet-400' },
  amazon: { icon: Package, colorClass: 'text-amber-600 dark:text-amber-400' },
  noon: { icon: Sun, colorClass: 'text-yellow-500 dark:text-yellow-400' },
  walmart: { icon: Store, colorClass: 'text-blue-600 dark:text-blue-400' },
  tiktok_shop: { icon: Clapperboard, colorClass: 'text-slate-900 dark:text-slate-100' },
  temu_shein: { icon: Shirt, colorClass: 'text-orange-600 dark:text-orange-400' },
  target_zalando: { icon: Tag, colorClass: 'text-rose-600 dark:text-rose-400' },
  etsy: { icon: Gem, colorClass: 'text-orange-500 dark:text-orange-400' },
  ebay: { icon: Gavel, colorClass: 'text-sky-600 dark:text-sky-400' },
  aliexpress: { icon: Globe, colorClass: 'text-red-600 dark:text-red-400' },
  mercado_libre: { icon: Handshake, colorClass: 'text-amber-500 dark:text-amber-400' },
  rakuten: { icon: Building2, colorClass: 'text-rose-700 dark:text-rose-400' },
  salla_zid: { icon: ShoppingBasket, colorClass: 'text-teal-600 dark:text-teal-400' },
  magento_opencart: { icon: Boxes, colorClass: 'text-indigo-600 dark:text-indigo-400' },
  instagram_post: { icon: Instagram, colorClass: 'text-pink-600 dark:text-pink-400' },
  instagram_tiktok_story: { icon: Smartphone, colorClass: 'text-fuchsia-600 dark:text-fuchsia-400' },
  facebook_linkedin_ad: { icon: Megaphone, colorClass: 'text-blue-600 dark:text-blue-400' },
  pinterest_pin: { icon: Bookmark, colorClass: 'text-red-600 dark:text-red-400' },
  youtube_thumbnail: { icon: Youtube, colorClass: 'text-red-600 dark:text-red-500' },
  x_product_card: { icon: MessageSquare, colorClass: 'text-slate-800 dark:text-slate-200' },
  snapchat_whatsapp_status: { icon: Send, colorClass: 'text-emerald-600 dark:text-emerald-400' },
  custom: { icon: SlidersHorizontal, colorClass: 'text-[var(--btn-primary)]' },
};

const PRESET_FILTER_ORDER: PresetFilterCategory[] = ['all', 'stores', 'social', 'custom'];

interface BatchItem {
  id: string;
  label: string;
  variantLabel: string;
  altText: string;
  originalBytes: number;
  sourceUrl: string;
  isObjectUrl: boolean;
  naturalWidth: number;
  naturalHeight: number;
  result?: RenderedProductResult;
}

type ControlTab = 'frame' | 'enhance' | 'export';
type EmbedTab = 'htmlImg' | 'markdown' | 'cssRule' | 'dataUri';

const INITIAL_PRESET = getPresetById('shopify');

const DEFAULT_SETTINGS: StudioRenderSettings = {
  presetId: INITIAL_PRESET.id,
  width: INITIAL_PRESET.width,
  height: INITIAL_PRESET.height,
  paddingPct: INITIAL_PRESET.paddingPct,
  autoTrim: true,
  bgMode: INITIAL_PRESET.bgMode,
  bgColor: INITIAL_PRESET.bgColor,
  enforcePureWhite: INITIAL_PRESET.lockPureWhite,
  shadowStyle: INITIAL_PRESET.shadowStyle,
  shadowStrength: INITIAL_PRESET.shadowStrength,
  brightness: 0,
  contrast: 4,
  saturation: 4,
  sharpen: 18,
  outputFormat: INITIAL_PRESET.recommendedFormat,
  quality: INITIAL_PRESET.recommendedQuality,
  skuPrefix: 'SKU-101',
  separator: '-',
};

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function EcommerceProductStudioWorkbench() {
  const { lang } = useApp();
  const ui = ECOMMERCE_STUDIO_UI[lang] ?? ECOMMERCE_STUDIO_UI.en;
  const isRtl = isRtlLanguage(lang);

  const [items, setItems] = useState<BatchItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<StudioRenderSettings>(DEFAULT_SETTINGS);
  const [controlTab, setControlTab] = useState<ControlTab>('frame');
  const [embedTab, setEmbedTab] = useState<EmbedTab>('htmlImg');
  const [presetFilter, setPresetFilter] = useState<PresetFilterCategory>('all');
  const [canScrollStart, setCanScrollStart] = useState(false);
  const [canScrollEnd, setCanScrollEnd] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [previewTrimmed, setPreviewTrimmed] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const studioTopRef = useRef<HTMLDivElement>(null);
  const presetStripRef = useRef<HTMLDivElement>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const filteredPresets = useMemo(
    () => MARKETPLACE_PRESETS.filter((preset) => matchesPresetFilter(preset, presetFilter)),
    [presetFilter]
  );

  const presetFilterCounts = useMemo<Record<PresetFilterCategory, number>>(
    () => ({
      all: MARKETPLACE_PRESETS.length,
      stores: MARKETPLACE_PRESETS.filter((p) => matchesPresetFilter(p, 'stores')).length,
      social: MARKETPLACE_PRESETS.filter((p) => matchesPresetFilter(p, 'social')).length,
      custom: MARKETPLACE_PRESETS.filter((p) => matchesPresetFilter(p, 'custom')).length,
    }),
    []
  );

  const updatePresetScrollState = useCallback(() => {
    const el = presetStripRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const absScroll = Math.abs(el.scrollLeft);
    setCanScrollStart(absScroll > 3);
    setCanScrollEnd(maxScroll - absScroll > 3);
  }, []);

  useEffect(() => {
    const el = presetStripRef.current;
    if (!el) return;
    updatePresetScrollState();
    const onResize = () => updatePresetScrollState();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updatePresetScrollState);
      observer.observe(el);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [filteredPresets.length, isRtl, updatePresetScrollState]);

  const handleFilterChange = useCallback(
    (nextFilter: PresetFilterCategory) => {
      setPresetFilter(nextFilter);
      window.requestAnimationFrame(() => {
        if (presetStripRef.current) {
          presetStripRef.current.scrollTo({ left: 0, behavior: 'smooth' });
        }
        window.setTimeout(updatePresetScrollState, 180);
      });
    },
    [updatePresetScrollState]
  );

  const scrollPresetsBy = useCallback(
    (direction: 'prev' | 'next') => {
      const el = presetStripRef.current;
      if (!el) return;
      const step = Math.max(240, Math.round(el.clientWidth * 0.65));
      const delta = direction === 'next' ? (isRtl ? -step : step) : isRtl ? step : -step;
      el.scrollBy({ left: delta, behavior: 'smooth' });
    },
    [isRtl]
  );

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) ?? items[0] ?? null,
    [items, activeId]
  );

  // Cleanup any created object URLs on unmount
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const invalidateResults = useCallback(() => {
    setItems((prev) =>
      prev.some((item) => item.result) ? prev.map((item) => ({ ...item, result: undefined })) : prev
    );
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<StudioRenderSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      invalidateResults();
    },
    [invalidateResults]
  );

  const applyPreset = useCallback(
    (presetId: MarketplacePresetId, scrollToStudio = false) => {
      const preset = getPresetById(presetId);
      setSettings((prev) => ({
        ...prev,
        presetId: preset.id,
        width: preset.width,
        height: preset.height,
        paddingPct: preset.paddingPct,
        bgMode: preset.lockPureWhite ? 'white' : preset.bgMode,
        bgColor: preset.bgColor,
        enforcePureWhite: preset.lockPureWhite,
        shadowStyle: preset.shadowStyle,
        shadowStrength: preset.shadowStrength,
        outputFormat: preset.recommendedFormat,
        quality: preset.recommendedQuality,
      }));
      invalidateResults();
      if (scrollToStudio) {
        if (!matchesPresetFilter(preset, presetFilter)) {
          setPresetFilter('all');
        }
        studioTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.requestAnimationFrame(() => {
          const btn = presetStripRef.current?.querySelector<HTMLButtonElement>(
            `[data-preset-id="${preset.id}"]`
          );
          btn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        });
      }
    },
    [invalidateResults, presetFilter]
  );

  const addFiles = useCallback(
    async (fileList: FileList | File[]) => {
      setErrorMsg(null);
      const validFiles = Array.from(fileList).filter((f) =>
        /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(f.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)
      );
      if (validFiles.length === 0) return;

      const added: BatchItem[] = [];
      const baseCount = items.length;
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        const url = URL.createObjectURL(file);
        objectUrlsRef.current.add(url);
        try {
          const img = await loadImageElement(url);
          const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          imgCacheRef.current.set(id, img);
          const cleanLabel = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          const idx = baseCount + added.length;
          added.push({
            id,
            label: cleanLabel || `Product ${idx + 1}`,
            variantLabel: idx === 0 ? 'main' : `variant-${idx + 1}`,
            altText: cleanLabel || `${settings.skuPrefix} product view ${idx + 1}`,
            originalBytes: file.size,
            sourceUrl: url,
            isObjectUrl: true,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
          });
        } catch {
          URL.revokeObjectURL(url);
          objectUrlsRef.current.delete(url);
        }
      }

      if (added.length > 0) {
        setItems((prev) => [...prev, ...added]);
        setActiveId((prev) => prev ?? added[0].id);
        setShowOriginal(false);
      } else {
        setErrorMsg(isRtl ? 'تعذّر قراءة الصور المحددة.' : 'Could not decode the selected images.');
      }
    },
    [isRtl, items.length, settings.skuPrefix]
  );

  const loadDemoPack = useCallback(async () => {
    setErrorMsg(null);
    const pack = generateDemoProductPack();
    const loaded: BatchItem[] = [];
    for (const seed of pack) {
      try {
        const img = await loadImageElement(seed.dataUrl);
        imgCacheRef.current.set(seed.id, img);
        loaded.push({
          id: seed.id,
          label: seed.label,
          variantLabel: seed.variantLabel,
          altText: seed.altText,
          originalBytes: seed.originalBytes,
          sourceUrl: seed.dataUrl,
          isObjectUrl: false,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        });
      } catch {
        // skip
      }
    }
    if (loaded.length > 0) {
      setItems(loaded);
      setActiveId(loaded[0].id);
      setShowOriginal(false);
    }
  }, []);

  const clearBatch = useCallback(() => {
    items.forEach((item) => {
      if (item.isObjectUrl) {
        URL.revokeObjectURL(item.sourceUrl);
        objectUrlsRef.current.delete(item.sourceUrl);
      }
      imgCacheRef.current.delete(item.id);
    });
    setItems([]);
    setActiveId(null);
    setPreviewDataUrl('');
    setProgress({ done: 0, total: 0 });
  }, [items]);

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => {
        const target = prev.find((i) => i.id === id);
        if (target?.isObjectUrl) {
          URL.revokeObjectURL(target.sourceUrl);
          objectUrlsRef.current.delete(target.sourceUrl);
        }
        imgCacheRef.current.delete(id);
        const next = prev.filter((i) => i.id !== id);
        if (activeId === id) {
          setActiveId(next[0]?.id ?? null);
        }
        return next;
      });
    },
    [activeId]
  );

  const moveItem = useCallback((id: string, delta: -1 | 1) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === id);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }, []);

  const updateItemField = useCallback((id: string, field: 'variantLabel' | 'altText', value: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  }, []);

  // Live preview render for the active product
  useEffect(() => {
    let cancelled = false;
    if (!activeItem) {
      setPreviewDataUrl('');
      return;
    }

    const timer = window.setTimeout(async () => {
      try {
        let img = imgCacheRef.current.get(activeItem.id);
        if (!img) {
          img = await loadImageElement(activeItem.sourceUrl);
          imgCacheRef.current.set(activeItem.id, img);
        }
        const { canvas, trimmed } = await renderProductFrame(img, settings, 760);
        if (!cancelled) {
          setPreviewTrimmed(trimmed);
          setPreviewDataUrl(canvas.toDataURL('image/png'));
        }
      } catch {
        // leave previous preview intact
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeItem, settings]);

  const processAllBatch = useCallback(async (): Promise<BatchItem[]> => {
    if (items.length === 0) return [];
    setIsProcessing(true);
    setErrorMsg(null);
    setProgress({ done: 0, total: items.length });

    const updated: BatchItem[] = [];
    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        let img = imgCacheRef.current.get(item.id);
        if (!img) {
          img = await loadImageElement(item.sourceUrl);
          imgCacheRef.current.set(item.id, img);
        }
        const res = await exportProductResult(img, settings);
        updated.push({ ...item, result: res });
        setProgress({ done: i + 1, total: items.length });
      }
      setItems(updated);
      return updated;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch processing failed');
      return items;
    } finally {
      setIsProcessing(false);
    }
  }, [items, settings]);

  const getManifestRows = useCallback(
    (sourceItems: BatchItem[]): CatalogManifestRow[] =>
      sourceItems.map((item, idx) => {
        const fileName = buildSkuFileName(
          settings.skuPrefix,
          item.variantLabel,
          idx,
          settings.separator,
          settings.outputFormat
        );
        const optBytes = item.result?.byteSize ?? 0;
        const savingsPct =
          item.originalBytes > 0 && optBytes > 0
            ? ((item.originalBytes - optBytes) / item.originalBytes) * 100
            : 0;
        const bgValue =
          settings.enforcePureWhite || settings.outputFormat === 'image/jpeg'
            ? '#FFFFFF'
            : settings.bgMode === 'transparent'
              ? 'transparent'
              : settings.bgColor;
        return {
          index: idx + 1,
          sku: settings.skuPrefix || 'SKU-101',
          variantLabel: item.variantLabel || (idx === 0 ? 'main' : `variant-${idx + 1}`),
          fileName,
          altText: item.altText || item.label,
          preset: settings.presetId,
          width: clampDimension(settings.width),
          height: clampDimension(settings.height),
          format: settings.outputFormat,
          originalBytes: item.originalBytes,
          optimizedBytes: optBytes,
          savingsPct,
          background: bgValue,
        };
      }),
    [settings]
  );

  const handleDownloadSingle = useCallback(
    async (item: BatchItem, idx: number) => {
      try {
        let img = imgCacheRef.current.get(item.id);
        if (!img) {
          img = await loadImageElement(item.sourceUrl);
          imgCacheRef.current.set(item.id, img);
        }
        const res = item.result ?? (await exportProductResult(img, settings));
        if (!item.result) {
          setItems((prev) => prev.map((entry) => (entry.id === item.id ? { ...entry, result: res } : entry)));
        }
        const fileName = buildSkuFileName(
          settings.skuPrefix,
          item.variantLabel,
          idx,
          settings.separator,
          settings.outputFormat
        );
        triggerBlobDownload(res.blob, fileName);
      } catch {
        setErrorMsg(isRtl ? 'تعذّر تصدير هذه الصورة.' : 'Could not export this image.');
      }
    },
    [isRtl, settings]
  );

  const handleDownloadZip = useCallback(async () => {
    const readyItems = items.every((i) => i.result) ? items : await processAllBatch();
    if (readyItems.length === 0) return;

    const zip = new JSZip();
    const imgFolder = zip.folder('images');
    const rows = getManifestRows(readyItems);

    readyItems.forEach((item, idx) => {
      if (item.result && imgFolder) {
        imgFolder.file(rows[idx].fileName, item.result.blob);
      }
    });

    zip.file('catalog-manifest.csv', buildCatalogCsvManifest(rows));
    zip.file('catalog-manifest.json', buildCatalogJsonManifest(rows, settings));

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const baseName = (settings.skuPrefix || 'catalog').replace(/[^a-zA-Z0-9_-]/g, '-');
    triggerBlobDownload(zipBlob, `${baseName}-catalog.zip`);
  }, [getManifestRows, items, processAllBatch, settings]);

  const handleExportCsv = useCallback(async () => {
    const readyItems = items.every((i) => i.result) ? items : await processAllBatch();
    const rows = getManifestRows(readyItems);
    const csv = buildCatalogCsvManifest(rows);
    triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'catalog-manifest.csv');
  }, [getManifestRows, items, processAllBatch]);

  const handleExportJson = useCallback(async () => {
    const readyItems = items.every((i) => i.result) ? items : await processAllBatch();
    const rows = getManifestRows(readyItems);
    const json = buildCatalogJsonManifest(rows, settings);
    triggerBlobDownload(new Blob([json], { type: 'application/json;charset=utf-8' }), 'catalog-manifest.json');
  }, [getManifestRows, items, processAllBatch, settings]);

  const activeIndex = useMemo(
    () => (activeItem ? items.findIndex((i) => i.id === activeItem.id) : 0),
    [activeItem, items]
  );

  const activeFileName = useMemo(() => {
    if (!activeItem) return 'SKU-101-main.webp';
    return buildSkuFileName(
      settings.skuPrefix,
      activeItem.variantLabel,
      Math.max(0, activeIndex),
      settings.separator,
      settings.outputFormat
    );
  }, [activeIndex, activeItem, settings.outputFormat, settings.separator, settings.skuPrefix]);

  const activeSnippets = useMemo(() => {
    const dataUrl = activeItem?.result?.dataUrl || previewDataUrl;
    if (!activeItem || !dataUrl) return null;
    return buildEmbedSnippets({
      dataUrl,
      fileName: activeFileName,
      altText: activeItem.altText || activeItem.label,
      width: clampDimension(settings.width),
      height: clampDimension(settings.height),
      bgColor: settings.enforcePureWhite ? '#FFFFFF' : settings.bgColor,
      bgTransparent:
        !settings.enforcePureWhite &&
        settings.outputFormat !== 'image/jpeg' &&
        settings.bgMode === 'transparent',
    });
  }, [activeFileName, activeItem, previewDataUrl, settings]);

  const handleCopy = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  }, []);

  const totals = useMemo(() => {
    const orig = items.reduce((s, i) => s + i.originalBytes, 0);
    const ready = items.filter((i) => i.result);
    const opt = ready.reduce((s, i) => s + (i.result?.byteSize ?? 0), 0);
    const readyOrig = ready.reduce((s, i) => s + i.originalBytes, 0);
    const savedPct = readyOrig > 0 ? ((readyOrig - opt) / readyOrig) * 100 : 0;
    return { orig, opt, savedPct, readyCount: ready.length };
  }, [items]);

  const activePreset = getPresetById(settings.presetId);
  const PrevIcon = isRtl ? ArrowRight : ArrowLeft;
  const NextIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <div ref={studioTopRef} className="w-full space-y-8" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Single-Row Compact Preset Bar with Category Filter Tabs */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3 md:px-4 md:py-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <Layers className="h-4 w-4 shrink-0 text-[var(--btn-primary)]" aria-hidden="true" />
            <span className="truncate">{ui.presetsHeading}</span>
          </div>

          <div
            role="tablist"
            aria-label={ui.presetsHeading}
            className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {PRESET_FILTER_ORDER.map((category) => {
              const isActive = presetFilter === category;
              return (
                <button
                  key={category}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => handleFilterChange(category)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{ui.presetFilters[category]}</span>
                  <span className="text-[10px] tabular-nums opacity-70">
                    {presetFilterCounts[category]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Single Horizontal Row with Edge Fades & Nav Arrows */}
        <div className="relative h-[54px] w-full">
          {/* Start Edge Fade */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 start-0 z-10 w-10 transition-opacity duration-200 ${
              canScrollStart ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background: isRtl
                ? 'linear-gradient(to left, var(--bg-surface), transparent)'
                : 'linear-gradient(to right, var(--bg-surface), transparent)',
            }}
          />

          {/* End Edge Fade */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 end-0 z-10 w-10 transition-opacity duration-200 ${
              canScrollEnd ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background: isRtl
                ? 'linear-gradient(to right, var(--bg-surface), transparent)'
                : 'linear-gradient(to left, var(--bg-surface), transparent)',
            }}
          />

          {/* Prev Arrow */}
          {canScrollStart && (
            <button
              type="button"
              onClick={() => scrollPresetsBy('prev')}
              aria-label={ui.presetScrollPrev}
              className="absolute start-1 top-1/2 z-20 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-sm transition-colors hover:border-[var(--btn-primary)]"
            >
              {isRtl ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          {/* Next Arrow */}
          {canScrollEnd && (
            <button
              type="button"
              onClick={() => scrollPresetsBy('next')}
              aria-label={ui.presetScrollNext}
              className="absolute end-1 top-1/2 z-20 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 text-[var(--text-primary)] shadow-sm transition-colors hover:border-[var(--btn-primary)]"
            >
              {isRtl ? (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}

          {/* Single-Row Scroll Container */}
          <div
            ref={presetStripRef}
            onScroll={updatePresetScrollState}
            className="flex h-full flex-nowrap items-center gap-2 overflow-x-auto scroll-smooth px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {filteredPresets.map((preset) => {
              const isSelected = settings.presetId === preset.id;
              const { icon: PresetIcon, colorClass } = PRESET_ICONS[preset.id];
              const dimsLabel =
                preset.id === 'custom'
                  ? `${clampDimension(settings.width)}×${clampDimension(settings.height)} px`
                  : `${preset.width}×${preset.height}`;
              return (
                <button
                  key={preset.id}
                  data-preset-id={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  title={`${ui.presetNames[preset.id]} — ${ui.presetSub[preset.id]}`}
                  className={`flex h-[48px] shrink-0 items-center gap-2.5 rounded-lg border px-3 text-start transition-colors ${
                    isSelected
                      ? 'border-[var(--btn-primary)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                      isSelected
                        ? 'border-[var(--btn-primary)]/30 bg-[var(--bg-surface)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <PresetIcon className={`h-3.5 w-3.5 ${colorClass}`} aria-hidden="true" />
                  </span>
                  <span className="flex flex-col leading-tight">
                    <span className="flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--text-primary)]">
                      <span>{ui.presetNames[preset.id]}</span>
                      {preset.lockPureWhite && (
                        <Lock
                          className="h-2.5 w-2.5 shrink-0 text-amber-600 dark:text-amber-400"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span className="mt-0.5 whitespace-nowrap text-[10px] tabular-nums text-[var(--text-secondary)]">
                      {dimsLabel}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fixed-Height Micro Info Row (prevents height jump when toggling presets) */}
        <div className="mt-2 flex min-h-[18px] items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span className="truncate">{ui.badgeLocal}</span>
          {activePreset.lockPureWhite && settings.enforcePureWhite ? (
            <span className="inline-flex shrink-0 items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">{ui.presetHintPureWhite}</span>
              <span className="sm:hidden">#FFFFFF</span>
            </span>
          ) : (
            <span className="shrink-0 tabular-nums opacity-75">
              {ui.presetNames[activePreset.id]} · {clampDimension(settings.width)}×{clampDimension(settings.height)} px
            </span>
          )}
        </div>
      </section>

      {/* Main Studio Area */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left/Center Live Stage */}
        <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files?.length) {
                void addFiles(e.dataTransfer.files);
              }
            }}
            className={`relative flex min-h-[420px] flex-1 flex-col items-center justify-center overflow-hidden rounded-xl border p-4 transition-colors md:p-6 ${
              isDragging
                ? 'border-[var(--btn-primary)] bg-[var(--bg-card)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void addFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />

            {!activeItem ? (
              <div className="flex max-w-md flex-col items-center text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
                  <Upload className="h-5 w-5 text-[var(--btn-primary)]" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">{ui.uploadTitle}</h3>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)]">{ui.uploadSubtitle}</p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                  >
                    <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    <span>{ui.uploadBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadDemoPack()}
                    className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--text-secondary)] whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-4 w-4 text-[var(--btn-primary)]" aria-hidden="true" />
                    <span>{ui.demoBtn}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full w-full flex-col gap-3">
                {/* Preview Header Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="font-semibold text-[var(--text-primary)]">{activeFileName}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {clampDimension(settings.width)}×{clampDimension(settings.height)} px
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytesCompact(activeItem.originalBytes)}</span>
                    {activeItem.result && (
                      <>
                        <span aria-hidden="true">→</span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatBytesCompact(activeItem.result.byteSize)}
                        </span>
                      </>
                    )}
                    {previewTrimmed && settings.autoTrim && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Auto-trimmed</span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setShowOriginal(true)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        showOriginal
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {ui.compareBefore}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOriginal(false)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        !showOriginal
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {ui.compareAfter}
                    </button>
                  </div>
                </div>

                {/* Live Checkerboard / Canvas Preview Frame with 60fps Pan & Zoom */}
                <ZoomPanViewport
                  className="flex flex-1 rounded-lg border border-[var(--border-subtle)]"
                  contentClassName="p-4 pb-12"
                  style={{
                    minHeight: '360px',
                    backgroundImage:
                      !showOriginal &&
                      !settings.enforcePureWhite &&
                      settings.outputFormat !== 'image/jpeg' &&
                      settings.bgMode === 'transparent'
                        ? 'linear-gradient(45deg, rgba(148,163,184,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.18) 75%)'
                        : undefined,
                    backgroundSize: '20px 20px',
                    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0',
                  }}
                  requireHandForSinglePointer={false}
                >
                  <img
                    src={showOriginal ? activeItem.sourceUrl : previewDataUrl || activeItem.sourceUrl}
                    alt={activeItem.altText || activeItem.label}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="max-h-[380px] w-auto max-w-full select-none rounded border border-[var(--border-subtle)] object-contain"
                  />
                </ZoomPanViewport>

                {/* Stage Action Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--text-secondary)] whitespace-nowrap"
                    >
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{ui.addMoreBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void loadDemoPack()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{ui.demoBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={clearBatch}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-rose-600 whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{ui.clearBtn}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDownloadSingle(activeItem, Math.max(0, activeIndex))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--btn-primary)] whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{ui.downloadSingleBtn}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Batch Thumbnail Strip */}
          {items.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="mb-2 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">
                  {ui.batchHeading} · <span className="tabular-nums">{items.length}</span>
                </span>
                {totals.readyCount > 0 && (
                  <span className="tabular-nums">
                    {totals.readyCount} {ui.readySummary} · {ui.savedLabel}{' '}
                    <strong className="text-emerald-600 dark:text-emerald-400">
                      {totals.savedPct.toFixed(1)}%
                    </strong>
                  </span>
                )}
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {items.map((item, idx) => {
                  const selected = item.id === activeItem?.id;
                  const fname = buildSkuFileName(
                    settings.skuPrefix,
                    item.variantLabel,
                    idx,
                    settings.separator,
                    settings.outputFormat
                  );
                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveId(item.id)}
                      className={`group flex w-36 shrink-0 cursor-pointer flex-col rounded-lg border p-2 transition-colors ${
                        selected
                          ? 'border-[var(--btn-primary)] bg-[var(--bg-card)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] hover:border-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="flex h-20 items-center justify-center overflow-hidden rounded bg-white p-1">
                        <img
                          src={item.result?.dataUrl || item.sourceUrl}
                          alt={item.label}
                          referrerPolicy="no-referrer"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <span className="mt-1.5 truncate text-[11px] font-medium text-[var(--text-primary)] tabular-nums">
                        {fname}
                      </span>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title={ui.moveUpTitle}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveItem(item.id, -1);
                            }}
                            disabled={idx === 0}
                            className="rounded p-0.5 hover:bg-[var(--bg-surface)] disabled:opacity-30"
                          >
                            <PrevIcon className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title={ui.moveDownTitle}
                            onClick={(e) => {
                              e.stopPropagation();
                              moveItem(item.id, 1);
                            }}
                            disabled={idx === items.length - 1}
                            className="rounded p-0.5 hover:bg-[var(--bg-surface)] disabled:opacity-30"
                          >
                            <NextIcon className="h-3 w-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          title={ui.removeItemTitle}
                          onClick={(e) => {
                            e.stopPropagation();
                            removeItem(item.id);
                          }}
                          className="rounded p-0.5 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Control Inspector */}
        <aside className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-5 xl:col-span-4">
          <div className="space-y-4">
            {/* Control Tabs */}
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
              {(
                [
                  ['frame', ui.tabFrame],
                  ['enhance', ui.tabEnhance],
                  ['export', ui.tabExport],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setControlTab(tabKey)}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap truncate ${
                    controlTab === tabKey
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {controlTab === 'frame' && (
              <div className="space-y-4">
                {/* Dimensions */}
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.widthLabel}</span>
                    <input
                      type="number"
                      min={200}
                      max={4096}
                      value={settings.width}
                      onChange={(e) =>
                        updateSettings({
                          presetId: 'custom',
                          width: clampDimension(Number(e.target.value), settings.width),
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.heightLabel}</span>
                    <input
                      type="number"
                      min={200}
                      max={4096}
                      value={settings.height}
                      onChange={(e) =>
                        updateSettings({
                          presetId: 'custom',
                          height: clampDimension(Number(e.target.value), settings.height),
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-sm tabular-nums text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                    />
                  </label>
                </div>

                {/* Padding */}
                <label className="block space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">{ui.paddingLabel}</span>
                    <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                      {settings.paddingPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={0.5}
                    value={settings.paddingPct}
                    onChange={(e) => updateSettings({ paddingPct: Number(e.target.value) })}
                    className="w-full accent-[var(--btn-primary)]"
                  />
                </label>

                {/* Auto Trim */}
                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 text-xs">
                  <input
                    type="checkbox"
                    checked={settings.autoTrim}
                    onChange={(e) => updateSettings({ autoTrim: e.target.checked })}
                    className="mt-0.5 accent-[var(--btn-primary)]"
                  />
                  <span>
                    <span className="block font-medium text-[var(--text-primary)]">{ui.autoTrimLabel}</span>
                    <span className="mt-0.5 block text-[11px] text-[var(--text-secondary)]">
                      {ui.autoTrimHint}
                    </span>
                  </span>
                </label>

                {/* Pure White Marketplace Lock */}
                {(settings.presetId === 'amazon' || settings.presetId === 'noon') && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        enforcePureWhite: !settings.enforcePureWhite,
                        bgMode: !settings.enforcePureWhite ? 'white' : settings.bgMode,
                      })
                    }
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-start text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                      {settings.enforcePureWhite ? (
                        <Lock className="h-3.5 w-3.5 text-[var(--btn-primary)]" />
                      ) : (
                        <Unlock className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      )}
                      {ui.pureWhiteLockLabel}
                    </span>
                  </button>
                )}

                {/* Background selector */}
                <div className="space-y-2 text-xs">
                  <span className="block text-[var(--text-secondary)]">{ui.bgLabel}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['white', ui.bgWhite],
                        ['transparent', ui.bgTransparent],
                        ['custom', ui.bgCustom],
                      ] as [BackgroundMode, string][]
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        disabled={settings.enforcePureWhite && mode !== 'white'}
                        onClick={() => updateSettings({ bgMode: mode })}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap truncate disabled:opacity-40 ${
                          (settings.enforcePureWhite ? 'white' : settings.bgMode) === mode
                            ? 'border-[var(--btn-primary)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {!settings.enforcePureWhite && settings.bgMode === 'custom' && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="color"
                        value={settings.bgColor}
                        onChange={(e) => updateSettings({ bgColor: e.target.value })}
                        className="h-9 w-12 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0.5"
                      />
                      <input
                        type="text"
                        value={settings.bgColor}
                        onChange={(e) => updateSettings({ bgColor: e.target.value })}
                        className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                      />
                    </div>
                  )}
                  {settings.outputFormat === 'image/jpeg' && settings.bgMode === 'transparent' && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">{ui.jpegAlphaNote}</p>
                  )}
                </div>
              </div>
            )}

            {controlTab === 'enhance' && (
              <div className="space-y-4">
                <div className="space-y-2 text-xs">
                  <span className="block text-[var(--text-secondary)]">{ui.shadowLabel}</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        ['none', ui.shadowNone],
                        ['soft', ui.shadowSoft],
                        ['studio', ui.shadowStudio],
                        ['elevated', ui.shadowElevated],
                      ] as [ShadowStyle, string][]
                    ).map(([styleKey, label]) => (
                      <button
                        key={styleKey}
                        type="button"
                        onClick={() => updateSettings({ shadowStyle: styleKey })}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap truncate ${
                          settings.shadowStyle === styleKey
                            ? 'border-[var(--btn-primary)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {settings.shadowStyle !== 'none' && (
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">{ui.shadowStrengthLabel}</span>
                      <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                        {settings.shadowStrength}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={settings.shadowStrength}
                      onChange={(e) => updateSettings({ shadowStrength: Number(e.target.value) })}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </label>
                )}

                <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                  {(
                    [
                      ['brightness', ui.brightnessLabel, -40, 40],
                      ['contrast', ui.contrastLabel, -40, 40],
                      ['saturation', ui.saturationLabel, -40, 40],
                      ['sharpen', ui.sharpenLabel, 0, 100],
                    ] as const
                  ).map(([key, label, min, max]) => (
                    <label key={key} className="block space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-secondary)]">{label}</span>
                        <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                          {settings[key]}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={settings[key]}
                        onChange={(e) => updateSettings({ [key]: Number(e.target.value) })}
                        className="w-full accent-[var(--btn-primary)]"
                      />
                    </label>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      updateSettings({
                        brightness: 0,
                        contrast: 0,
                        saturation: 0,
                        sharpen: 0,
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{ui.resetAdjustBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {controlTab === 'export' && (
              <div className="space-y-4">
                <div className="space-y-2 text-xs">
                  <span className="block text-[var(--text-secondary)]">{ui.formatLabel}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['image/webp', 'WebP'],
                        ['image/jpeg', 'JPG'],
                        ['image/png', 'PNG'],
                      ] as [OutputFormat, string][]
                    ).map(([fmt, label]) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => updateSettings({ outputFormat: fmt })}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium ${
                          settings.outputFormat === fmt
                            ? 'border-[var(--btn-primary)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {settings.outputFormat !== 'image/png' && (
                  <label className="block space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">{ui.qualityLabel}</span>
                      <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                        {settings.quality}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={45}
                      max={100}
                      value={settings.quality}
                      onChange={(e) => updateSettings({ quality: Number(e.target.value) })}
                      className="w-full accent-[var(--btn-primary)]"
                    />
                  </label>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.skuPrefixLabel}</span>
                    <input
                      type="text"
                      value={settings.skuPrefix}
                      onChange={(e) => updateSettings({ skuPrefix: e.target.value })}
                      placeholder="SKU-101"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1 text-xs">
                    <span className="text-[var(--text-secondary)]">{ui.separatorLabel}</span>
                    <select
                      value={settings.separator}
                      onChange={(e) => updateSettings({ separator: e.target.value === '_' ? '_' : '-' })}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-2 font-mono text-xs text-[var(--text-primary)]"
                    >
                      <option value="-">-</option>
                      <option value="_">_</option>
                    </select>
                  </label>
                </div>

                {activeItem && (
                  <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.variantLabel}</span>
                      <input
                        type="text"
                        value={activeItem.variantLabel}
                        onChange={(e) => updateItemField(activeItem.id, 'variantLabel', e.target.value)}
                        placeholder="main"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--text-secondary)]">{ui.altLabel}</span>
                      <input
                        type="text"
                        value={activeItem.altText}
                        onChange={(e) => updateItemField(activeItem.id, 'altText', e.target.value)}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Primary Batch Export Actions */}
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
            {errorMsg && <p className="text-xs text-rose-600 dark:text-rose-400">{errorMsg}</p>}
            <button
              type="button"
              disabled={items.length === 0 || isProcessing}
              onClick={() => void processAllBatch()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--btn-primary)] px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
            >
              <span>
                {isProcessing
                  ? `${ui.processingLabel} (${progress.done}/${progress.total})`
                  : ui.processAllBtn}
              </span>
            </button>
            <button
              type="button"
              disabled={items.length === 0 || isProcessing}
              onClick={() => void handleDownloadZip()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--btn-primary)] disabled:opacity-40 whitespace-nowrap"
            >
              <FolderArchive className="h-4 w-4 text-[var(--btn-primary)]" aria-hidden="true" />
              <span>{ui.downloadZipBtn}</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={items.length === 0 || isProcessing}
                onClick={() => void handleExportCsv()}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 whitespace-nowrap truncate"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{ui.exportCsvBtn}</span>
              </button>
              <button
                type="button"
                disabled={items.length === 0 || isProcessing}
                onClick={() => void handleExportJson()}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 whitespace-nowrap truncate"
              >
                <FileJson className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{ui.exportJsonBtn}</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Catalog Summary Table & Store Embeds */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Batch Manifest Table */}
          <section className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-7">
            <div className="border-b border-[var(--border-subtle)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]">
              {ui.batchHeading}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 text-start font-medium">{ui.fileNameCol}</th>
                    <th className="px-3 py-2 text-start font-medium">{ui.dimsCol}</th>
                    <th className="px-3 py-2 text-start font-medium">{ui.sizeCol}</th>
                    <th className="px-3 py-2 text-end font-medium">{ui.actionCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {items.map((item, idx) => {
                    const fname = buildSkuFileName(
                      settings.skuPrefix,
                      item.variantLabel,
                      idx,
                      settings.separator,
                      settings.outputFormat
                    );
                    const pct =
                      item.result && item.originalBytes > 0
                        ? ((item.originalBytes - item.result.byteSize) / item.originalBytes) * 100
                        : null;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setActiveId(item.id)}
                        className={`cursor-pointer transition-colors hover:bg-[var(--bg-page)] ${
                          item.id === activeItem?.id ? 'bg-[var(--bg-card)]' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[var(--text-primary)]">
                          {fname}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-[var(--text-secondary)]">
                          {clampDimension(settings.width)}×{clampDimension(settings.height)}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums text-[var(--text-secondary)]">
                          {formatBytesCompact(item.originalBytes)}
                          {item.result ? (
                            <>
                              {' '}→{' '}
                              <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                {formatBytesCompact(item.result.byteSize)}
                              </span>
                              {pct !== null && (
                                <span className="ms-1 text-[10px]">({pct >= 0 ? '-' : '+'}{Math.abs(pct).toFixed(0)}%)</span>
                              )}
                            </>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDownloadSingle(item, idx);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[11px] text-[var(--text-primary)] hover:border-[var(--btn-primary)]"
                          >
                            <Download className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Copyable Store Embed Snippets */}
          <section className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
              <span className="text-sm font-semibold text-[var(--text-primary)]">{ui.embedsHeading}</span>
              {activeSnippets && (
                <button
                  type="button"
                  onClick={() => void handleCopy(embedTab, activeSnippets[embedTab])}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--btn-primary)] whitespace-nowrap"
                >
                  {copiedKey === embedTab ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span>{ui.copiedBtn}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{ui.copyBtn}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2">
              {(
                [
                  ['htmlImg', ui.embedHtml],
                  ['markdown', ui.embedMarkdown],
                  ['cssRule', ui.embedCss],
                  ['dataUri', ui.embedDataUri],
                ] as [EmbedTab, string][]
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setEmbedTab(tabKey)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                    embedTab === tabKey
                      ? 'bg-[var(--btn-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 p-3">
              <pre
                dir="ltr"
                className="max-h-48 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-primary)]"
              >
                {activeSnippets
                  ? embedTab === 'dataUri'
                    ? `${activeSnippets.dataUri.slice(0, 260)}… (${activeSnippets.dataUri.length.toLocaleString()} chars)`
                    : activeSnippets[embedTab]
                  : ui.batchEmpty}
              </pre>
            </div>
          </section>
        </div>
      )}

      {/* SEO Commercial Use Cases Grid (9 Cards) */}
      <section className="space-y-4 border-t border-[var(--border-subtle)] pt-8">
        <div>
          <h2 className="text-xl font-semibold text-[var(--text-primary)]">{ui.useCasesHeading}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{ui.useCasesSub}</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ui.useCases.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => applyPreset(card.presetId, true)}
              className="flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-start transition-colors hover:border-[var(--btn-primary)]"
            >
              <span className="text-sm font-semibold text-[var(--text-primary)]">{card.title}</span>
              <span className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{card.desc}</span>
              <span className="mt-3 text-xs font-medium text-[var(--btn-primary)]">
                {ui.applyPresetCta} · {ui.presetNames[card.presetId]}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* SEO Commercial Categories Grid (6 Cards) */}
      <section className="space-y-4 border-t border-[var(--border-subtle)] pt-8">
        <div>
          <h2 className="text-xl font-semibold text-[var(--text-primary)]">{ui.categoriesHeading}</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{ui.categoriesSub}</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ui.categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => applyPreset(cat.presetId, true)}
              className="flex flex-col items-start rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-start transition-colors hover:border-[var(--btn-primary)]"
            >
              <span className="text-sm font-semibold text-[var(--text-primary)]">{cat.title}</span>
              <span className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">{cat.desc}</span>
              <span className="mt-3 text-xs font-medium text-[var(--btn-primary)]">
                {ui.applyPresetCta} · {ui.presetNames[cat.presetId]}
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
