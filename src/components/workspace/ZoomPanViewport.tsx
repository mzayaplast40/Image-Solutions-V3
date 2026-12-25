import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, Maximize2, Minus, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';

export interface ZoomPanState {
  scale: number;
  x: number;
  y: number;
}

export interface UseCanvasPanZoomOptions {
  minScale?: number;
  maxScale?: number;
  zoomStep?: number;
  initialScale?: number;
  /** Disable direct 1-finger panning unless Hand Tool / Space / Middle-click is active. Default: true. */
  requireHandForSinglePointer?: boolean;
  /** Enable Ctrl/Cmd + (+ / - / 0 / 1) keyboard shortcuts globally while mounted. Default: true. */
  enableKeyboardShortcuts?: boolean;
  /** Callback when transform changes (throttled via rAF). */
  onChange?: (state: ZoomPanState) => void;
}

export const ZOOM_PRESET_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function clampScale(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(min, Math.min(max, value));
}

function getZoomUiLabels(lang: string) {
  if (lang === 'ar') {
    return {
      hand: 'أداة اليد (تحريك المساحة)',
      zoomOut: 'تصغير (Ctrl -)',
      zoomIn: 'تكبير (Ctrl +)',
      fit: 'ملائمة للشاشة (Ctrl 0)',
      actual: '100% (Ctrl 1)',
      toolbar: 'أدوات التكبير والتحريك',
      fitShort: 'ملائمة',
    };
  }
  return {
    hand: 'Hand Tool (Pan · Space)',
    zoomOut: 'Zoom Out (Ctrl -)',
    zoomIn: 'Zoom In (Ctrl +)',
    fit: 'Fit to Screen (Ctrl 0)',
    actual: '100% (Ctrl 1)',
    toolbar: 'Zoom & Pan Controls',
    fitShort: 'Fit',
  };
}

/**
 * Shared 60 FPS GPU-accelerated Pan & Zoom controller using requestAnimationFrame
 * and CSS transform: translate3d(x, y, 0) scale(s).
 * Keeps React re-renders out of the drag/wheel/pinch hot path.
 */
export function useCanvasPanZoom(options: UseCanvasPanZoomOptions = {}) {
  const {
    minScale = 0.25,
    maxScale = 6,
    initialScale = 1,
    requireHandForSinglePointer = true,
    enableKeyboardShortcuts = true,
    onChange,
  } = options;

  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<ZoomPanState>({ scale: initialScale, x: 0, y: 0 });
  const rafIdRef = useRef<number | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [handTool, setHandTool] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [zoomPct, setZoomPct] = useState<number>(Math.round(initialScale * 100));
  const [hasOffset, setHasOffset] = useState(false);
  const lastReportedPctRef = useRef<number>(Math.round(initialScale * 100));
  const lastReportedOffsetRef = useRef<boolean>(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const touchPinchRef = useRef<{
    startDist: number;
    startScale: number;
    startMidX: number;
    startMidY: number;
    startX: number;
    startY: number;
  } | null>(null);

  const applyTransformNow = useCallback(() => {
    rafIdRef.current = null;
    const { scale, x, y } = stateRef.current;
    const el = contentRef.current;
    if (el) {
      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    }
    const nextPct = Math.round(scale * 100);
    if (nextPct !== lastReportedPctRef.current) {
      lastReportedPctRef.current = nextPct;
      setZoomPct(nextPct);
    }
    const nextHasOffset = Math.abs(x) > 0.5 || Math.abs(y) > 0.5;
    if (nextHasOffset !== lastReportedOffsetRef.current) {
      lastReportedOffsetRef.current = nextHasOffset;
      setHasOffset(nextHasOffset);
    }
    onChangeRef.current?.({ scale, x, y });
  }, []);

  const scheduleApply = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(applyTransformNow);
  }, [applyTransformNow]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  const setTransform = useCallback(
    (next: Partial<ZoomPanState>) => {
      const prev = stateRef.current;
      const scale =
        next.scale !== undefined ? clampScale(next.scale, minScale, maxScale) : prev.scale;
      const x = next.x !== undefined ? next.x : prev.x;
      const y = next.y !== undefined ? next.y : prev.y;
      stateRef.current = { scale, x, y };
      scheduleApply();
    },
    [maxScale, minScale, scheduleApply]
  );

  const zoomAtPoint = useCallback(
    (targetScale: number, clientX?: number, clientY?: number) => {
      const prev = stateRef.current;
      const nextScale = clampScale(targetScale, minScale, maxScale);
      if (Math.abs(nextScale - prev.scale) < 0.0005) return;

      const viewport = viewportRef.current;
      if (viewport && clientX !== undefined && clientY !== undefined) {
        const rect = viewport.getBoundingClientRect();
        const cx = clientX - (rect.left + rect.width / 2);
        const cy = clientY - (rect.top + rect.height / 2);
        const ratio = nextScale / prev.scale;
        const nextX = cx - (cx - prev.x) * ratio;
        const nextY = cy - (cy - prev.y) * ratio;
        stateRef.current = { scale: nextScale, x: nextX, y: nextY };
      } else {
        const ratio = nextScale / prev.scale;
        stateRef.current = {
          scale: nextScale,
          x: prev.x * ratio,
          y: prev.y * ratio,
        };
      }
      scheduleApply();
    },
    [maxScale, minScale, scheduleApply]
  );

  const zoomIn = useCallback(() => {
    const cur = stateRef.current.scale;
    const next = ZOOM_PRESET_STEPS.find((s) => s > cur + 0.02) ?? Math.min(maxScale, cur * 1.25);
    zoomAtPoint(next);
  }, [maxScale, zoomAtPoint]);

  const zoomOut = useCallback(() => {
    const cur = stateRef.current.scale;
    const next =
      [...ZOOM_PRESET_STEPS].reverse().find((s) => s < cur - 0.02) ?? Math.max(minScale, cur / 1.25);
    zoomAtPoint(next);
  }, [minScale, zoomAtPoint]);

  const fitToScreen = useCallback(() => {
    stateRef.current = { scale: 1, x: 0, y: 0 };
    scheduleApply();
  }, [scheduleApply]);

  const setActualSize = useCallback(() => {
    stateRef.current = { scale: 1, x: 0, y: 0 };
    scheduleApply();
  }, [scheduleApply]);

  const resetView = fitToScreen;

  const effectivePanMode = handTool || spaceHeld;

  // Keyboard shortcuts: Spacebar hold + Ctrl/Cmd (+ / - / 0 / 1)
  useEffect(() => {
    if (!enableKeyboardShortcuts) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Avoid hijacking Space when focused directly on a button or link
        const activeTag = document.activeElement?.tagName;
        if (activeTag === 'BUTTON' || activeTag === 'A') return;
        e.preventDefault();
        setSpaceHeld(true);
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
          e.preventDefault();
          zoomIn();
        } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          zoomOut();
        } else if (e.key === '0' || e.code === 'Numpad0') {
          e.preventDefault();
          fitToScreen();
        } else if (e.key === '1' || e.code === 'Numpad1') {
          e.preventDefault();
          setActualSize();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpaceHeld(false);
        setIsDragging(false);
        dragRef.current = null;
      }
    };

    const onBlur = () => {
      setSpaceHeld(false);
      setIsDragging(false);
      dragRef.current = null;
      touchPinchRef.current = null;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [enableKeyboardShortcuts, fitToScreen, setActualSize, zoomIn, zoomOut]);

  // Scoped non-passive Wheel + Two-Finger Touch listeners strictly on the viewport element
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      // Only handle inside the viewport; prevent page scroll while smoothly zooming toward cursor
      e.preventDefault();
      e.stopPropagation();
      const prev = stateRef.current.scale;
      // Smooth proportional zoom factor (works gracefully for both trackpad pinch and mouse wheel)
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.008 : 0.0018));
      zoomAtPoint(prev * factor, e.clientX, e.clientY);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        // Two-finger pinch-to-zoom & pan: suppress default browser pinch & scroll ONLY inside viewport
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        touchPinchRef.current = {
          startDist: dist,
          startScale: stateRef.current.scale,
          startMidX: midX,
          startMidY: midY,
          startX: stateRef.current.x,
          startY: stateRef.current.y,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && touchPinchRef.current) {
        e.preventDefault();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
        const midX = (t0.clientX + t1.clientX) / 2;
        const midY = (t0.clientY + t1.clientY) / 2;
        const pinch = touchPinchRef.current;
        const nextScale = clampScale(pinch.startScale * (dist / pinch.startDist), minScale, maxScale);
        const dx = midX - pinch.startMidX;
        const dy = midY - pinch.startMidY;
        stateRef.current = {
          scale: nextScale,
          x: pinch.startX + dx,
          y: pinch.startY + dy,
        };
        scheduleApply();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        touchPinchRef.current = null;
      }
    };

    const onAuxClick = (e: MouseEvent) => {
      if (e.button === 1) {
        e.preventDefault();
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    el.addEventListener('auxclick', onAuxClick);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
      el.removeEventListener('auxclick', onAuxClick);
    };
  }, [maxScale, minScale, scheduleApply, zoomAtPoint]);

  const handlePointerDownCapture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      // Never hijack clicks inside the floating zoom bar itself
      if ((e.target as HTMLElement | null)?.closest('[data-zoom-controls="true"]')) return;

      const isMiddleButton = e.button === 1;
      const shouldPan =
        isMiddleButton ||
        (e.button === 0 &&
          (effectivePanMode ||
            (!requireHandForSinglePointer && stateRef.current.scale > 1.01 && e.pointerType === 'mouse')));

      if (!shouldPan) return;

      e.preventDefault();
      e.stopPropagation();
      dragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: stateRef.current.x,
        origY: stateRef.current.y,
      };
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore if unsupported
      }
    },
    [effectivePanMode, requireHandForSinglePointer]
  );

  const handlePointerMoveCapture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      stateRef.current = {
        scale: stateRef.current.scale,
        x: drag.origX + (e.clientX - drag.startX),
        y: drag.origY + (e.clientY - drag.startY),
      };
      scheduleApply();
    },
    [scheduleApply]
  );

  const handlePointerUpCapture = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  return {
    viewportRef,
    contentRef,
    stateRef,
    handTool,
    setHandTool,
    toggleHandTool: useCallback(() => setHandTool((v) => !v), []),
    spaceHeld,
    effectivePanMode,
    isDragging,
    zoomPct,
    hasOffset,
    zoomIn,
    zoomOut,
    fitToScreen,
    setActualSize,
    resetView,
    setTransform,
    zoomAtPoint,
    handlers: {
      onPointerDownCapture: handlePointerDownCapture,
      onPointerMoveCapture: handlePointerMoveCapture,
      onPointerUpCapture: handlePointerUpCapture,
      onPointerCancelCapture: handlePointerUpCapture,
    },
  };
}

export interface FloatingZoomBarProps {
  zoomPct: number;
  handTool: boolean;
  onToggleHand: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onActual?: () => void;
  isActualDisabled?: boolean;
  className?: string;
}

/**
 * Compact, touch-friendly Floating Mini Zoom Bar anchored inside preview viewports.
 */
export function FloatingZoomBar({
  zoomPct,
  handTool,
  onToggleHand,
  onZoomIn,
  onZoomOut,
  onFit,
  onActual,
  className = '',
}: FloatingZoomBarProps) {
  const { lang } = useApp();
  const labels = getZoomUiLabels(lang);

  return (
    <div
      data-zoom-controls="true"
      role="toolbar"
      aria-label={labels.toolbar}
      className={`pointer-events-auto inline-flex items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/92 p-1 shadow-md backdrop-blur-md ${className}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={onToggleHand}
        title={labels.hand}
        aria-label={labels.hand}
        aria-pressed={handTool}
        className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-md transition-colors sm:h-7 sm:w-7 ${
          handTool
            ? 'bg-[var(--btn-primary)] text-white'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
        }`}
      >
        <Hand className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

      <button
        type="button"
        onClick={onZoomOut}
        title={labels.zoomOut}
        aria-label={labels.zoomOut}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
      >
        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onActual ?? onFit}
        title={labels.actual}
        aria-label={labels.actual}
        className="min-w-[46px] cursor-pointer rounded-md px-1.5 py-1 text-center font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
      >
        {zoomPct}%
      </button>

      <button
        type="button"
        onClick={onZoomIn}
        title={labels.zoomIn}
        aria-label={labels.zoomIn}
        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

      <button
        type="button"
        onClick={onFit}
        title={labels.fit}
        aria-label={labels.fit}
        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md px-2 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] sm:h-7"
      >
        <Maximize2 className="h-3 w-3" aria-hidden="true" />
        <span className="hidden sm:inline">{labels.fitShort}</span>
      </button>

      {onActual && (
        <button
          type="button"
          onClick={onActual}
          title={labels.actual}
          aria-label={labels.actual}
          className="hidden h-7 cursor-pointer items-center rounded-md px-1.5 text-[10px] font-semibold tabular-nums text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] md:inline-flex"
        >
          100%
        </button>
      )}
    </div>
  );
}

export interface ZoomPanViewportProps {
  children: React.ReactNode;
  className?: string;
  /** Alias for className on the outer viewport element. */
  viewportClassName?: string;
  contentClassName?: string;
  style?: React.CSSProperties;
  minScale?: number;
  maxScale?: number;
  /** Automatically resets pan & zoom to Fit whenever this key changes. */
  resetKey?: string | number | boolean;
  /** Disable 1-finger pan unless Hand Tool/Space/Middle-click is active (safe for drawing/brush tools). Default: true. */
  requireHandForSinglePointer?: boolean;
  /** Show the Floating Mini Zoom Bar inside the viewport. Default: true. */
  showControls?: boolean;
  /** Optional class override for positioning the floating mini bar. */
  controlsClassName?: string;
  /** Enable keyboard shortcuts (Spacebar, Ctrl/Cmd +, -, 0, 1). Default: true. */
  enableKeyboardShortcuts?: boolean;
}

/**
 * Drop-in GPU-accelerated Pan & Zoom viewport wrapping any image, canvas, or SVG preview.
 * Preserves natural mobile page scroll (touch-action: pan-y) while enabling smooth
 * 2-finger pinch-to-zoom & pan, middle-click / Space+drag / Hand Tool, and mouse-wheel zoom.
 */
export function ZoomPanViewport({
  children,
  className = '',
  viewportClassName = '',
  contentClassName = '',
  style,
  minScale = 0.25,
  maxScale = 6,
  resetKey,
  requireHandForSinglePointer = true,
  showControls = true,
  controlsClassName = '',
  enableKeyboardShortcuts = true,
}: ZoomPanViewportProps) {
  const zp = useCanvasPanZoom({
    minScale,
    maxScale,
    requireHandForSinglePointer,
    enableKeyboardShortcuts,
  });

  const prevResetKeyRef = useRef(resetKey);
  useEffect(() => {
    if (resetKey !== undefined && prevResetKeyRef.current !== resetKey) {
      prevResetKeyRef.current = resetKey;
      zp.fitToScreen();
    }
  }, [resetKey, zp.fitToScreen]);

  const cursorClass = zp.isDragging
    ? 'cursor-grabbing'
    : zp.effectivePanMode
      ? 'cursor-grab'
      : '';

  return (
    <div
      ref={zp.viewportRef}
      {...zp.handlers}
      className={`relative overflow-hidden ${cursorClass} ${className} ${viewportClassName}`}
      style={{
        ...style,
        touchAction: zp.handTool ? 'none' : 'pan-y',
      }}
    >
      <div
        ref={zp.contentRef}
        className={`flex h-full w-full origin-center items-center justify-center will-change-transform ${contentClassName}`}
        style={{
          transform: 'translate3d(0px, 0px, 0px) scale(1)',
        }}
      >
        {children}
      </div>

      {showControls && (
        <FloatingZoomBar
          zoomPct={zp.zoomPct}
          handTool={zp.handTool}
          onToggleHand={zp.toggleHandTool}
          onZoomIn={zp.zoomIn}
          onZoomOut={zp.zoomOut}
          onFit={zp.fitToScreen}
          onActual={zp.setActualSize}
          className={`absolute bottom-2.5 end-2.5 z-20 ${controlsClassName}`}
        />
      )}
    </div>
  );
}
