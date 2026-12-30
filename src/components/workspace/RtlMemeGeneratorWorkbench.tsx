import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ImagePlus,
  Layers,
  LayoutTemplate,
  MessageCircle,
  Plus,
  Redo2,
  Scissors,
  Share2,
  ShieldCheck,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { useHistory } from '../../hooks/useHistory.ts';
import { getRtlMemeStrings } from '../../i18n/rtlMemeStrings.ts';
import {
  hitTestMemeLayers,
  renderMemeFrame,
  type MemeImageAssetMap,
} from '../../lib/rtlMeme/memeRenderer.ts';
import {
  createInitialMemeState,
  extractSubjectStickerCutout,
  MEME_CAPTION_IDEAS,
  MEME_STYLE_PALETTES,
  MEME_TRENDING_TEMPLATES,
  shuffleMemeStyle,
} from '../../lib/rtlMeme/memeTemplatesAndCutout.ts';
import {
  CONNECTED_SAMPLE_STRING,
  detectTextScript,
  ensureMemeFontsLoaded,
  evaluateConnectedGlyphHealth,
  type ConnectedGlyphDiagnostic,
} from '../../lib/rtlMeme/memeTypography.ts';
import type {
  HitBoxGeometry,
  MemeAspectPreset,
  MemeDocumentState,
  MemeFontKey,
  MemeStickerLayer,
  MemeTextAlign,
  MemeTextDirection,
  MemeTextLayer,
  SpeechTailDirection,
} from '../../lib/rtlMeme/memeTypes.ts';

type InspectorTab = 'templates' | 'layers' | 'stickers' | 'social' | 'export';

const QUICK_EMOJIS = ['😂', '💀', '🔥', '😭', '🤯', '🫡', '👀', '💯', '☕', '👏', '🤡', '✨'];

type DragSession = {
  mode: 'body' | 'resize' | 'rotate';
  layerId: string;
  layerKind: 'text' | 'sticker';
  startCanvasX: number;
  startCanvasY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  origRotDeg: number;
  canvasW: number;
  contentH: number;
  cx: number;
  cy: number;
};

function loadHtmlImageFromUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function RtlMemeGeneratorWorkbench() {
  const { lang, t } = useApp();
  const s = getRtlMemeStrings(lang);
  const isRtlUi = lang === 'ar' || lang === 'ur';

  const {
    state,
    set: setState,
    undo,
    redo,
    canUndo,
    canRedo,
  } = useHistory<MemeDocumentState>(createInitialMemeState(lang), {
    maxSteps: 30,
    debounceMs: 180,
  });

  const [assets, setAssets] = useState<MemeImageAssetMap>({});
  const objectUrlsRef = useRef<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const checkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitBoxesRef = useRef<HitBoxGeometry[]>([]);
  const contentHeightRef = useRef<number>(1080);
  const canvasWidthRef = useRef<number>(1080);
  const dragRef = useRef<DragSession | null>(null);

  const [activeTab, setActiveTab] = useState<InspectorTab>('layers');
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [fontsLoadedTick, setFontsLoadedTick] = useState(0);
  const [glyphDiag, setGlyphDiag] = useState<ConnectedGlyphDiagnostic | null>(null);
  const [ideaLang, setIdeaLang] = useState<'ar' | 'en' | 'ur'>(
    lang === 'ur' ? 'ur' : lang === 'ar' ? 'ar' : 'en'
  );
  const [copied, setCopied] = useState(false);
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [cutoutMsg, setCutoutMsg] = useState<string | null>(null);
  const [resolvedFontSizes, setResolvedFontSizes] = useState<Record<string, number>>({});

  useEffect(() => {
    let alive = true;
    void ensureMemeFontsLoaded().then(() => {
      if (alive) setFontsLoadedTick((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      for (const u of objectUrlsRef.current) {
        URL.revokeObjectURL(u);
      }
    };
  }, []);

  const registerImageFileForSlot = useCallback(
    async (file: File, target: { type: 'slot'; slotIndex: number } | { type: 'avatar' }) => {
      const url = URL.createObjectURL(file);
      objectUrlsRef.current.push(url);
      try {
        const img = await loadHtmlImageFromUrl(url);
        const assetId = `${target.type}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        setAssets((prev) => ({ ...prev, [assetId]: img }));
        setState(
          (prev) => {
            if (target.type === 'avatar') {
              return {
                ...prev,
                fakeSocial: { ...prev.fakeSocial, avatarImageId: assetId },
              };
            }
            return {
              ...prev,
              panels: prev.panels.map((p) =>
                p.slotIndex === target.slotIndex ? { ...p, imageId: assetId } : p
              ),
            };
          },
          { immediate: true }
        );
      } catch {
        // Invalid image ignored gracefully
      }
    },
    [setState]
  );

  // Global Ctrl+V paste support + Delete/Backspace selected layer shortcut
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void registerImageFileForSlot(file, { type: 'slot', slotIndex: 0 });
            break;
          }
        }
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedLayerId) {
        e.preventDefault();
        setState(
          (prev) => ({
            ...prev,
            textLayers: prev.textLayers.filter((l) => l.id !== prev.selectedLayerId),
            stickerLayers: prev.stickerLayers.filter((l) => l.id !== prev.selectedLayerId),
            selectedLayerId: null,
            selectedLayerKind: null,
          }),
          { immediate: true }
        );
      }
    };

    window.addEventListener('paste', onPaste);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [registerImageFileForSlot, setState, state.selectedLayerId]);

  // Render live Canvas preview whenever state, assets, or loaded fonts change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const result = renderMemeFrame(ctx, state, assets, {
      showSelectionOverlays: true,
      showSafeZones: state.showSafeZones,
      panelDropHintLabel: s.dropHint,
    });
    hitBoxesRef.current = result.hitBoxes;
    canvasWidthRef.current = result.width;
    contentHeightRef.current = Math.max(1, result.height - result.captionBarHeight);
    setResolvedFontSizes(result.resolvedFontSizes);
  }, [assets, fontsLoadedTick, s.dropHint, state]);

  // Render Live "Connected Letters Check" Canvas strip
  useEffect(() => {
    const checkCanvas = checkCanvasRef.current;
    if (!checkCanvas) return;
    const ctx = checkCanvas.getContext('2d');
    if (!ctx) return;

    const diag = evaluateConnectedGlyphHealth(ctx);
    setGlyphDiag(diag);

    const w = checkCanvas.width;
    const h = checkCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.font = '700 22px "Cairo", "IBM Plex Sans Arabic", sans-serif';
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(CONNECTED_SAMPLE_STRING, w / 2, h / 2);
    ctx.restore();
  }, [fontsLoadedTick, state]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const hit = hitTestMemeLayers(pt.x, pt.y, hitBoxesRef.current, state.selectedLayerId);

    if (!hit) {
      if (state.selectedLayerId) {
        setState(
          (prev) => ({ ...prev, selectedLayerId: null, selectedLayerKind: null }),
          { immediate: true }
        );
      }
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    const hb = hit.hitBox;

    let origX = 0.5;
    let origY = 0.5;
    let origW = 0.5;
    let origH = 0.2;
    let origRotDeg = 0;

    if (hb.layerKind === 'text') {
      const layer = state.textLayers.find((l) => l.id === hb.layerId);
      if (layer) {
        origX = layer.x;
        origY = layer.y;
        origW = layer.widthRatio;
        origH = layer.heightRatio;
        origRotDeg = layer.rotationDeg;
      }
    } else {
      const st = state.stickerLayers.find((l) => l.id === hb.layerId);
      if (st) {
        origX = st.x;
        origY = st.y;
        origW = st.widthRatio;
        origH = st.heightRatio;
        origRotDeg = st.rotationDeg;
      }
    }

    dragRef.current = {
      mode: hit.type,
      layerId: hb.layerId,
      layerKind: hb.layerKind,
      startCanvasX: pt.x,
      startCanvasY: pt.y,
      origX,
      origY,
      origW,
      origH,
      origRotDeg,
      canvasW: canvasWidthRef.current,
      contentH: contentHeightRef.current,
      cx: hb.cx,
      cy: hb.cy,
    };

    if (state.selectedLayerId !== hb.layerId) {
      setState(
        (prev) => ({
          ...prev,
          selectedLayerId: hb.layerId,
          selectedLayerKind: hb.layerKind,
        }),
        { immediate: true }
      );
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const dx = pt.x - drag.startCanvasX;
    const dy = pt.y - drag.startCanvasY;

    setState((prev) => {
      const updateBox = <
        T extends {
          id: string;
          x: number;
          y: number;
          widthRatio: number;
          heightRatio: number;
          rotationDeg: number;
        },
      >(
        item: T
      ): T => {
        if (item.id !== drag.layerId) return item;
        if (drag.mode === 'body') {
          return {
            ...item,
            x: Math.max(0.05, Math.min(0.95, drag.origX + dx / drag.canvasW)),
            y: Math.max(0.05, Math.min(0.95, drag.origY + dy / drag.contentH)),
          };
        }
        if (drag.mode === 'resize') {
          return {
            ...item,
            widthRatio: Math.max(0.14, Math.min(0.96, drag.origW + (dx * 2) / drag.canvasW)),
            heightRatio: Math.max(0.06, Math.min(0.8, drag.origH + (dy * 2) / drag.contentH)),
          };
        }
        // Rotate handle around layer center
        const angleRad = Math.atan2(pt.y - drag.cy, pt.x - drag.cx);
        const deg = Math.round(((angleRad + Math.PI / 2) * 180) / Math.PI);
        return { ...item, rotationDeg: ((deg + 180) % 360) - 180 };
      };

      return {
        ...prev,
        textLayers:
          drag.layerKind === 'text' ? prev.textLayers.map(updateBox) : prev.textLayers,
        stickerLayers:
          drag.layerKind === 'sticker'
            ? prev.stickerLayers.map(updateBox)
            : prev.stickerLayers,
      };
    });
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const activeTextLayer = useMemo(
    () =>
      state.selectedLayerKind === 'text'
        ? state.textLayers.find((l) => l.id === state.selectedLayerId) ?? state.textLayers[0]
        : state.textLayers[0],
    [state.selectedLayerId, state.selectedLayerKind, state.textLayers]
  );

  const activeStickerLayer = useMemo(
    () =>
      state.selectedLayerKind === 'sticker'
        ? state.stickerLayers.find((l) => l.id === state.selectedLayerId)
        : undefined,
    [state.selectedLayerId, state.selectedLayerKind, state.stickerLayers]
  );

  const updateSelectedText = (patch: Partial<MemeTextLayer>) => {
    if (!activeTextLayer) return;
    setState((prev) => ({
      ...prev,
      textLayers: prev.textLayers.map((l) =>
        l.id === activeTextLayer.id ? { ...l, ...patch } : l
      ),
    }));
  };

  const updateSelectedSticker = (patch: Partial<MemeStickerLayer>) => {
    if (!activeStickerLayer) return;
    setState((prev) => ({
      ...prev,
      stickerLayers: prev.stickerLayers.map((l) =>
        l.id === activeStickerLayer.id ? { ...l, ...patch } : l
      ),
    }));
  };

  const addNewTextLayer = () => {
    const id = `text-${Date.now()}`;
    const nextLayer: MemeTextLayer = {
      id,
      label: `${lang === 'ar' ? 'نص' : 'Text'} #${state.textLayers.length + 1}`,
      text:
        lang === 'ar'
          ? 'نص ميم جديد متصل'
          : lang === 'ur'
            ? 'نیا اردو متن'
            : 'NEW MEME CAPTION',
      x: 0.5,
      y: 0.5,
      widthRatio: 0.78,
      heightRatio: 0.18,
      rotationDeg: 0,
      fontSizeMin: 18,
      fontSizeMax: 64,
      fontKey: 'auto',
      fontWeight: 800,
      direction: 'auto',
      align: 'center',
      uppercaseLatin: true,
      fillColor: '#FFFFFF',
      fillGradientEnabled: false,
      fillGradientEnd: '#FACC15',
      strokeColor: '#000000',
      strokeWidth: 4,
      shadowBlur: 4,
      shadowColor: 'rgba(0,0,0,0.65)',
      glowEnabled: false,
      glowColor: '#D946EF',
      boxBgEnabled: false,
      boxBgColor: '#000000',
      boxBgOpacity: 0.55,
      autoFit: true,
    };
    setState(
      (prev) => ({
        ...prev,
        textLayers: [...prev.textLayers, nextLayer],
        selectedLayerId: id,
        selectedLayerKind: 'text',
      }),
      { immediate: true }
    );
    setActiveTab('layers');
  };

  const addEmojiSticker = (emoji: string) => {
    const id = `emoji-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const st: MemeStickerLayer = {
      id,
      kind: 'emoji',
      x: 0.5,
      y: 0.48,
      widthRatio: 0.18,
      heightRatio: 0.18,
      rotationDeg: 0,
      emoji,
    };
    setState(
      (prev) => ({
        ...prev,
        stickerLayers: [...prev.stickerLayers, st],
        selectedLayerId: id,
        selectedLayerKind: 'sticker',
      }),
      { immediate: true }
    );
  };

  const addSpeechBubbleSticker = () => {
    const id = `bubble-${Date.now()}`;
    const st: MemeStickerLayer = {
      id,
      kind: 'speech-bubble',
      x: 0.5,
      y: 0.35,
      widthRatio: 0.46,
      heightRatio: 0.22,
      rotationDeg: 0,
      bubbleText:
        lang === 'ar'
          ? 'معقول هذا الكلام؟!'
          : lang === 'ur'
            ? 'کیا واقعی ایسا ہوا؟'
            : 'Wait… seriously?!',
      bubbleBgColor: '#FFFFFF',
      bubbleTextColor: '#0F172A',
      bubbleBorderColor: '#0F172A',
      tailDir: isRtlUi ? 'bottom-left' : 'bottom-right',
    };
    setState(
      (prev) => ({
        ...prev,
        stickerLayers: [...prev.stickerLayers, st],
        selectedLayerId: id,
        selectedLayerKind: 'sticker',
      }),
      { immediate: true }
    );
  };

  const handleCutoutSubjectSticker = async () => {
    const primaryId = state.panels[0]?.imageId;
    const primaryImg = primaryId ? assets[primaryId] : undefined;
    if (!(primaryImg instanceof HTMLImageElement)) {
      setCutoutMsg(s.cutoutNeedImage);
      return;
    }
    setCutoutMsg(null);
    const cutout = extractSubjectStickerCutout(primaryImg, 10);
    const cutoutId = `cutout-${Date.now()}`;
    setAssets((prev) => ({ ...prev, [cutoutId]: cutout.canvas }));

    const id = `sticker-${cutoutId}`;
    const st: MemeStickerLayer = {
      id,
      kind: 'cutout',
      x: 0.5,
      y: 0.52,
      widthRatio: 0.36,
      heightRatio: 0.36,
      rotationDeg: 0,
      cutoutId,
    };
    setState(
      (prev) => ({
        ...prev,
        stickerLayers: [...prev.stickerLayers, st],
        selectedLayerId: id,
        selectedLayerKind: 'sticker',
      }),
      { immediate: true }
    );
  };

  const applyRandomCaptionIdea = () => {
    const pool = MEME_CAPTION_IDEAS[ideaLang];
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setState(
      (prev) => {
        if (prev.layoutMode === 'caption-bar') {
          return { ...prev, captionBar: { ...prev.captionBar, text: picked } };
        }
        if (prev.layoutMode === 'fake-tweet' || prev.layoutMode === 'fake-chat') {
          return { ...prev, fakeSocial: { ...prev.fakeSocial, body: picked } };
        }
        if (prev.textLayers.length > 0) {
          const targetId = prev.selectedLayerId || prev.textLayers[0].id;
          return {
            ...prev,
            textLayers: prev.textLayers.map((l) =>
              l.id === targetId ? { ...l, text: picked } : l
            ),
          };
        }
        return prev;
      },
      { immediate: true }
    );
  };

  const renderCleanExportBlob = async (format: 'png' | 'jpeg' | 'webp'): Promise<Blob | null> => {
    await ensureMemeFontsLoaded();
    const offscreen = document.createElement('canvas');
    const ctx = offscreen.getContext('2d');
    if (!ctx) return null;

    renderMemeFrame(ctx, state, assets, {
      showSelectionOverlays: false,
      showSafeZones: false,
      panelDropHintLabel: s.dropHint,
    });

    const mime =
      format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    return new Promise((resolve) => {
      offscreen.toBlob((blob) => resolve(blob), mime, format === 'png' ? undefined : 0.92);
    });
  };

  const handleDownload = async (format: 'png' | 'jpeg' | 'webp') => {
    setExportBusy(format);
    try {
      const blob = await renderCleanExportBlob(format);
      if (!blob) return;
      const ext = format === 'jpeg' ? 'jpg' : format;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rtl-meme-${Date.now()}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setExportBusy(null);
    }
  };

  const handleCopyClipboard = async () => {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return;
    const blob = await renderCleanExportBlob('png');
    if (!blob) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const handleWebShare = async () => {
    const blob = await renderCleanExportBlob('png');
    if (!blob) return;
    const file = new File([blob], `rtl-meme-${Date.now()}.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          files: [file],
          title: 'RTL Meme',
        });
        return;
      } catch {
        // User canceled share; fallback ignored
      }
    } else {
      await handleDownload('png');
    }
  };

  const visiblePanelCount =
    state.layoutMode === 'two-panel'
      ? 2
      : state.layoutMode === 'three-reaction'
        ? 3
        : state.layoutMode === 'four-tier'
          ? 4
          : 1;

  const inspectorControls = (
    <div className="space-y-4">
      {/* Tab bar */}
      <div className="grid grid-cols-5 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
        {(
          [
            { id: 'templates', label: s.tabTemplates, icon: LayoutTemplate },
            { id: 'layers', label: s.tabLayers, icon: Type },
            { id: 'stickers', label: s.tabStickers, icon: Sticker },
            { id: 'social', label: s.tabSocialCard, icon: MessageCircle },
            { id: 'export', label: s.tabExport, icon: Share2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${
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

      {/* TAB 1: TEMPLATES & MULTI-PANEL DROP SLOTS */}
      {activeTab === 'templates' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {MEME_TRENDING_TEMPLATES.map((tpl) => {
              const active = state.layoutMode === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() =>
                    setState((prev) => tpl.buildState(lang, prev.panels), { immediate: true })
                  }
                  className={`rounded-xl border px-3 py-2.5 text-start text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]/40'
                  }`}
                >
                  {isRtlUi ? tpl.badgeAr : tpl.badgeEn}
                </button>
              );
            })}
          </div>

          {/* Caption Bar dedicated editor */}
          {state.layoutMode === 'caption-bar' && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                {s.captionBarText}
              </label>
              <textarea
                rows={3}
                dir="auto"
                value={state.captionBar.text}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    captionBar: { ...prev.captionBar, text: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.captionBarBg}
                  </span>
                  <input
                    type="color"
                    value={state.captionBar.bgColor}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        captionBar: { ...prev.captionBar, bgColor: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)]"
                  />
                </div>
                <div>
                  <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.captionBarTextColor}
                  </span>
                  <input
                    type="color"
                    value={state.captionBar.textColor}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        captionBar: { ...prev.captionBar, textColor: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)]"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Panel Image Slots */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
            <h4 className="text-xs font-bold text-[var(--text-primary)]">{s.panelSlotLabel}</h4>
            <div className="grid grid-cols-1 gap-2">
              {Array.from({ length: visiblePanelCount }, (_, idx) => {
                const slot = state.panels[idx];
                const hasImg = Boolean(slot?.imageId && assets[slot.imageId]);
                return (
                  <div
                    key={idx}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file && file.type.startsWith('image/')) {
                        void registerImageFileForSlot(file, { type: 'slot', slotIndex: idx });
                      }
                    }}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <span className="text-xs font-bold text-[var(--text-primary)]">
                      #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--bg-elevated)]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>{s.uploadSlot}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void registerImageFileForSlot(f, { type: 'slot', slotIndex: idx });
                          }}
                        />
                      </label>
                      {hasImg && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setState(
                                (prev) => ({
                                  ...prev,
                                  panels: prev.panels.map((p) =>
                                    p.slotIndex === idx
                                      ? { ...p, fit: p.fit === 'cover' ? 'contain' : 'cover' }
                                      : p
                                  ),
                                }),
                                { immediate: true }
                              )
                            }
                            className="rounded-lg border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)] cursor-pointer"
                          >
                            {slot?.fit === 'contain' ? s.fitContain : s.fitCover}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setState(
                                (prev) => ({
                                  ...prev,
                                  panels: prev.panels.map((p) =>
                                    p.slotIndex === idx ? { ...p, imageId: undefined } : p
                                  ),
                                }),
                                { immediate: true }
                              )
                            }
                            className="rounded-lg border border-rose-500/30 px-2 py-1 text-[11px] font-semibold text-rose-500 cursor-pointer"
                          >
                            {s.clearSlot}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEXT LAYERS & RTL TYPOGRAPHY */}
      {activeTab === 'layers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={addNewTextLayer}
              className="inline-flex items-center gap-1.5 rounded-xl brand-gradient px-3.5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>{s.addTextLayer}</span>
            </button>

            {state.selectedLayerId && (
              <button
                type="button"
                onClick={() =>
                  setState(
                    (prev) => ({
                      ...prev,
                      textLayers: prev.textLayers.filter((l) => l.id !== prev.selectedLayerId),
                      stickerLayers: prev.stickerLayers.filter(
                        (l) => l.id !== prev.selectedLayerId
                      ),
                      selectedLayerId: null,
                      selectedLayerKind: null,
                    }),
                    { immediate: true }
                  )
                }
                className="inline-flex items-center gap-1 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{s.deleteLayer}</span>
              </button>
            )}
          </div>

          {/* Layer Selector Strip */}
          {state.textLayers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {state.textLayers.map((layer) => {
                const selected = activeTextLayer?.id === layer.id;
                const scriptBadge = detectTextScript(layer.text).script.toUpperCase();
                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() =>
                      setState(
                        (prev) => ({
                          ...prev,
                          selectedLayerId: layer.id,
                          selectedLayerKind: 'text',
                        }),
                        { immediate: true }
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      selected
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{layer.label}</span>
                    <span className="font-mono-tabular text-[10px] opacity-75">
                      {scriptBadge}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTextLayer && (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[var(--text-primary)]">
                  {s.layerText}
                </label>
                {resolvedFontSizes[activeTextLayer.id] && (
                  <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                    {resolvedFontSizes[activeTextLayer.id]}px
                  </span>
                )}
              </div>
              <textarea
                rows={3}
                dir="auto"
                value={activeTextLayer.text}
                onChange={(e) => updateSelectedText({ text: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)]"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.fontFamily}
                  </label>
                  <select
                    value={activeTextLayer.fontKey}
                    onChange={(e) =>
                      updateSelectedText({ fontKey: e.target.value as MemeFontKey })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="auto">{s.fontAuto}</option>
                    <option value="cairo">Cairo Bold (Arabic)</option>
                    <option value="tajawal">Tajawal Bold (Arabic)</option>
                    <option value="nastaliq">Noto Nastaliq Urdu</option>
                    <option value="anton">Anton / Impact (Latin)</option>
                    <option value="caption-sans">IBM Plex Sans Arabic</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.directionLabel}
                  </label>
                  <select
                    value={activeTextLayer.direction}
                    onChange={(e) =>
                      updateSelectedText({ direction: e.target.value as MemeTextDirection })
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    <option value="auto">{s.dirAuto}</option>
                    <option value="rtl">{s.dirRtl}</option>
                    <option value="ltr">{s.dirLtr}</option>
                  </select>
                </div>
              </div>

              {/* Alignment */}
              <div>
                <span className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                  {s.alignLabel}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['start', 'center', 'end'] as MemeTextAlign[]).map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => updateSelectedText({ align: a })}
                      className={`rounded-lg border py-1.5 text-xs font-bold uppercase cursor-pointer ${
                        activeTextLayer.align === a
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>

              {/* Colors & Outline */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.fillColor}
                  </span>
                  <input
                    type="color"
                    value={activeTextLayer.fillColor}
                    onChange={(e) => updateSelectedText({ fillColor: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)]"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.strokeColor}
                  </span>
                  <input
                    type="color"
                    value={activeTextLayer.strokeColor}
                    onChange={(e) => updateSelectedText({ strokeColor: e.target.value })}
                    className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-[var(--border-subtle)]"
                  />
                </div>
                <div>
                  <span className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                    {s.strokeWidth} ({activeTextLayer.strokeWidth})
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={activeTextLayer.strokeWidth}
                    onChange={(e) =>
                      updateSelectedText({ strokeWidth: Number(e.target.value) })
                    }
                    className="mt-2.5 w-full accent-[var(--btn-primary)]"
                  />
                </div>
              </div>

              {/* Max font size slider */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
                  <span>{s.autoFitSize}</span>
                  <span className="font-mono-tabular">
                    {activeTextLayer.fontSizeMin}–{activeTextLayer.fontSizeMax}px
                  </span>
                </div>
                <input
                  type="range"
                  min={22}
                  max={120}
                  step={2}
                  value={activeTextLayer.fontSizeMax}
                  onChange={(e) =>
                    updateSelectedText({ fontSizeMax: Number(e.target.value) })
                  }
                  className="mt-1 w-full accent-[var(--btn-primary)]"
                />
              </div>

              {/* Effect checkboxes */}
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeTextLayer.fillGradientEnabled}
                    onChange={(e) =>
                      updateSelectedText({ fillGradientEnabled: e.target.checked })
                    }
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.gradientFill}</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeTextLayer.glowEnabled}
                    onChange={(e) => updateSelectedText({ glowEnabled: e.target.checked })}
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.glowEffect}</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeTextLayer.boxBgEnabled}
                    onChange={(e) => updateSelectedText({ boxBgEnabled: e.target.checked })}
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.boxBg}</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeTextLayer.uppercaseLatin}
                    onChange={(e) => updateSelectedText({ uppercaseLatin: e.target.checked })}
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{s.uppercaseLatin}</span>
                </label>
              </div>
            </div>
          )}

          {/* Quick Palettes Shelf */}
          <div className="flex flex-wrap gap-1.5">
            {MEME_STYLE_PALETTES.map((pal) => (
              <button
                key={pal.id}
                type="button"
                onClick={() => updateSelectedText({
                  fillColor: pal.fillColor,
                  fillGradientEnabled: pal.fillGradientEnabled,
                  fillGradientEnd: pal.fillGradientEnd,
                  strokeColor: pal.strokeColor,
                  strokeWidth: pal.strokeWidth,
                })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
              >
                <span
                  className="h-3 w-3 rounded-full border border-black/30"
                  style={{ background: pal.fillColor }}
                />
                <span>{isRtlUi ? pal.nameAr : pal.nameEn}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: STICKERS, SPEECH BUBBLES & WHITE-OUTLINED SUBJECT CUTOUT */}
      {activeTab === 'stickers' && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
            <button
              type="button"
              onClick={handleCutoutSubjectSticker}
              className="flex w-full items-center justify-center gap-2 rounded-xl brand-gradient px-3.5 py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer"
            >
              <Scissors className="h-4 w-4" />
              <span>{s.cutoutStickerBtn}</span>
            </button>
            {cutoutMsg && (
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                {cutoutMsg}
              </p>
            )}

            <button
              type="button"
              onClick={addSpeechBubbleSticker}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
            >
              <MessageCircle className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{s.addSpeechBubble}</span>
            </button>
          </div>

          {activeStickerLayer?.kind === 'speech-bubble' && (
            <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
              <label className="block text-xs font-bold text-[var(--text-primary)]">
                {s.bubbleTextLabel}
              </label>
              <textarea
                rows={2}
                dir="auto"
                value={activeStickerLayer.bubbleText ?? ''}
                onChange={(e) => updateSelectedSticker({ bubbleText: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                {s.bubbleTailLabel}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['bottom-right', s.tailRight],
                    ['bottom-left', s.tailLeft],
                    ['bottom-center', s.tailCenter],
                    ['none', s.tailNone],
                  ] as Array<[SpeechTailDirection, string]>
                ).map(([dir, label]) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => updateSelectedSticker({ tailDir: dir })}
                    className={`rounded-lg border py-1.5 text-[11px] font-bold cursor-pointer ${
                      activeStickerLayer.tailDir === dir
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
            <h4 className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.emojiTitle}</h4>
            <div className="grid grid-cols-6 gap-1.5">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => addEmojiSticker(em)}
                  className="flex h-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xl hover:scale-105 cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FAKE TWEET / FAKE CHAT CARD BUILDER */}
      {activeTab === 'social' && (
        <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                setState(
                  (prev) => ({
                    ...prev,
                    layoutMode: 'fake-tweet',
                    fakeSocial: { ...prev.fakeSocial, kind: 'tweet' },
                  }),
                  { immediate: true }
                )
              }
              className={`rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                state.layoutMode === 'fake-tweet'
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              {s.tweetCard}
            </button>
            <button
              type="button"
              onClick={() =>
                setState(
                  (prev) => ({
                    ...prev,
                    layoutMode: 'fake-chat',
                    fakeSocial: { ...prev.fakeSocial, kind: 'chat' },
                  }),
                  { immediate: true }
                )
              }
              className={`rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                state.layoutMode === 'fake-chat'
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              {s.chatCard}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                {s.displayName}
              </label>
              <input
                type="text"
                dir="auto"
                value={state.fakeSocial.displayName}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    fakeSocial: { ...prev.fakeSocial, displayName: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
                {s.handleLabel}
              </label>
              <input
                type="text"
                dir="ltr"
                value={state.fakeSocial.handle}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    fakeSocial: { ...prev.fakeSocial, handle: e.target.value },
                  }))
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-secondary)]">
              {s.cardBodyLabel}
            </label>
            <textarea
              rows={3}
              dir="auto"
              value={state.fakeSocial.body}
              onChange={(e) =>
                setState((prev) => ({
                  ...prev,
                  fakeSocial: { ...prev.fakeSocial, body: e.target.value },
                }))
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)]">
              <ImagePlus className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.avatarUpload}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void registerImageFileForSlot(f, { type: 'avatar' });
                }}
              />
            </label>

            <label className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={state.fakeSocial.verified}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    fakeSocial: { ...prev.fakeSocial, verified: e.target.checked },
                  }))
                }
                className="accent-[var(--btn-primary)]"
              />
              <span>{s.verifiedBadge}</span>
            </label>

            <label className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={state.fakeSocial.darkCard}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    fakeSocial: { ...prev.fakeSocial, darkCard: e.target.checked },
                  }))
                }
                className="accent-[var(--btn-primary)]"
              />
              <span>{s.darkCardMode}</span>
            </label>

            <label className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={state.fakeSocial.rtlMirror}
                onChange={(e) =>
                  setState((prev) => ({
                    ...prev,
                    fakeSocial: { ...prev.fakeSocial, rtlMirror: e.target.checked },
                  }))
                }
                className="accent-[var(--btn-primary)]"
              />
              <span>{s.rtlMirrorCard}</span>
            </label>
          </div>
        </div>
      )}

      {/* TAB 5: ONE-TAP SHARE KIT */}
      {activeTab === 'export' && (
        <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['auto', s.aspectAuto],
                ['1:1', s.aspectSquare],
                ['4:5', s.aspectPortrait],
                ['9:16', s.aspectReels],
              ] as Array<[MemeAspectPreset, string]>
            ).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                onClick={() =>
                  setState((prev) => ({ ...prev, aspectPreset: preset }), { immediate: true })
                }
                className={`rounded-lg border px-3 py-2 text-xs font-bold cursor-pointer ${
                  state.aspectPreset === preset
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={state.showSafeZones}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, showSafeZones: e.target.checked }))
                }
                className="accent-[var(--btn-primary)]"
              />
              <span>{s.safeZones}</span>
            </label>
            <label className="flex items-center gap-2 font-semibold text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={state.showWatermark}
                onChange={(e) =>
                  setState((prev) => ({ ...prev, showWatermark: e.target.checked }))
                }
                className="accent-[var(--btn-primary)]"
              />
              <span>{s.watermark}</span>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={exportBusy !== null}
                onClick={() => void handleDownload(fmt)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl brand-gradient py-2.5 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{fmt === 'png' ? s.downloadPng : fmt === 'jpeg' ? s.downloadJpg : s.downloadWebp}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyClipboard()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? s.copiedImage : s.copyImage}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleWebShare()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
            >
              <Share2 className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{s.shareImage}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Top Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white shadow-sm">
            <Upload className="h-4 w-4" />
            <span>{s.uploadOrPaste}</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void registerImageFileForSlot(f, { type: 'slot', slotIndex: 0 });
              }}
            />
          </label>

          <button
            type="button"
            onClick={() =>
              setState(
                (prev) => ({
                  ...prev,
                  panels: prev.panels.map((p) =>
                    p.slotIndex === 0 ? { ...p, imageId: undefined } : p
                  ),
                }),
                { immediate: true }
              )
            }
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <span>{s.blankCanvas}</span>
          </button>

          <button
            type="button"
            onClick={() => setState((prev) => shuffleMemeStyle(prev), { immediate: true })}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Shuffle className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.shuffleStyle}</span>
          </button>

          <div className="inline-flex items-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
            <button
              type="button"
              onClick={applyRandomCaptionIdea}
              className="inline-flex min-h-[40px] items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              <span>{s.randomIdea}</span>
            </button>
            <select
              aria-label="Idea Language"
              value={ideaLang}
              onChange={(e) => setIdeaLang(e.target.value as 'ar' | 'en' | 'ur')}
              className="border-s border-[var(--border-subtle)] bg-transparent px-2 py-2 text-[11px] font-bold text-[var(--accent-text)]"
            >
              <option value="ar">{s.ideaLangAr}</option>
              <option value="en">{s.ideaLangEn}</option>
              <option value="ur">{s.ideaLangUr}</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!canUndo}
            onClick={undo}
            title={s.undo}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!canRedo}
            onClick={redo}
            title={s.redo}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void handleDownload('png')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white shadow-sm cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>{s.downloadPng}</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Studio */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_400px]">
        {/* Interactive Canvas Preview + Connected Letters Check */}
        <div className="space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f && f.type.startsWith('image/')) {
                void registerImageFileForSlot(f, { type: 'slot', slotIndex: 0 });
              }
            }}
            className="flex flex-col items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-sm"
          >
            <div className="mb-3 flex w-full flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>{s.badgeLocal}</span>
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {s.uploadPrompt}
              </span>
            </div>

            <canvas
              ref={canvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              className="max-h-[68vh] w-auto max-w-full touch-none rounded-xl border border-[var(--border-subtle)] shadow-lg cursor-grab active:cursor-grabbing"
            />
          </div>

          {/* Live "Connected Letters Check" Canvas Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <span>{s.connectedCheckTitle}</span>
                {glyphDiag && (
                  <span
                    className={`font-mono-tabular text-[11px] ${
                      glyphDiag.isConnectedShapingOk
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    ({Math.round(glyphDiag.compressionRatio * 100)}%)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {glyphDiag?.statusLevel === 'optimal'
                  ? s.connectedOk
                  : s.connectedFallback}
              </p>
            </div>
            <canvas
              ref={checkCanvasRef}
              width={320}
              height={46}
              className="rounded-lg border border-[var(--border-subtle)]"
            />
          </div>
        </div>

        {/* Desktop Inspector Sidebar */}
        <aside className="hidden lg:block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 h-fit">
          {inspectorControls}
        </aside>
      </div>

      {/* Mobile Floating Controls Trigger + Bottom Sheet */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="fixed bottom-4 inset-x-4 z-40 flex items-center justify-center gap-2 rounded-2xl brand-gradient py-3.5 text-sm font-bold text-white shadow-xl cursor-pointer"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>{s.mobileControlsOpen}</span>
        </button>

        {mobileSheetOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55 backdrop-blur-xs">
            <div className="max-h-[82vh] overflow-y-auto rounded-t-3xl border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 pb-8 shadow-2xl">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-[var(--text-primary)]">
                  {t('تخصيص الميم', 'Meme Studio Controls')}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                  <span>{s.mobileControlsClose}</span>
                </button>
              </div>
              {inspectorControls}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
