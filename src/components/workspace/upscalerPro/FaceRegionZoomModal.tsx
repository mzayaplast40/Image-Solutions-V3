import { useEffect, useRef, useState } from 'react';
import { Focus, X } from 'lucide-react';
import type { ImageUpscalerProUiStrings } from '../../../i18n/stageI9Strings.ts';
import type { FaceRegionBox } from '../../../lib/upscalerPro/types.ts';

interface FaceRegionZoomModalProps {
  open: boolean;
  isRtl: boolean;
  ui: ImageUpscalerProUiStrings;
  beforeLabel: string;
  afterLabel: string;
  srcCanvas: HTMLCanvasElement | null;
  outCanvas: HTMLCanvasElement | null;
  region: FaceRegionBox | null;
  onClose: () => void;
}

export function FaceRegionZoomModal({
  open,
  isRtl,
  ui,
  beforeLabel,
  afterLabel,
  srcCanvas,
  outCanvas,
  region,
  onClose,
}: FaceRegionZoomModalProps) {
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoomMult, setZoomMult] = useState<2 | 4>(2);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !srcCanvas || !outCanvas || !region) return;
    const bCanvas = beforeCanvasRef.current;
    const aCanvas = afterCanvasRef.current;
    if (!bCanvas || !aCanvas) return;

    const previewSize = 360;
    bCanvas.width = previewSize;
    bCanvas.height = previewSize;
    aCanvas.width = previewSize;
    aCanvas.height = previewSize;

    const cropW = Math.max(24, region.w / (zoomMult / 2));
    const cropH = Math.max(24, region.h / (zoomMult / 2));
    const cx = region.x + region.w / 2;
    const cy = region.y + region.h / 2;
    const sx = Math.max(0, Math.min(srcCanvas.width - cropW, cx - cropW / 2));
    const sy = Math.max(0, Math.min(srcCanvas.height - cropH, cy - cropH / 2));

    const bCtx = bCanvas.getContext('2d');
    if (bCtx) {
      bCtx.imageSmoothingEnabled = false;
      bCtx.clearRect(0, 0, previewSize, previewSize);
      bCtx.drawImage(srcCanvas, sx, sy, cropW, cropH, 0, 0, previewSize, previewSize);
    }

    const scaleX = outCanvas.width / Math.max(1, srcCanvas.width);
    const scaleY = outCanvas.height / Math.max(1, srcCanvas.height);
    const aCtx = aCanvas.getContext('2d');
    if (aCtx) {
      aCtx.imageSmoothingEnabled = true;
      aCtx.imageSmoothingQuality = 'high';
      aCtx.clearRect(0, 0, previewSize, previewSize);
      aCtx.drawImage(
        outCanvas,
        sx * scaleX,
        sy * scaleY,
        cropW * scaleX,
        cropH * scaleY,
        0,
        0,
        previewSize,
        previewSize
      );
    }
  }, [open, srcCanvas, outCanvas, region, zoomMult]);

  if (!open || !region) return null;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={ui.faceZoomTitle}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-5 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--btn-primary)]/15 text-[var(--accent-text)]">
              <Focus className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">{ui.faceZoomTitle}</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {region.detected ? ui.faceDetectedNote : ui.faceFallbackNote}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {([2, 4] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomMult(z)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  zoomMult === z
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)]'
                }`}
              >
                {z}×
              </button>
            ))}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              aria-label={ui.closeBtn}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)]">
              <span>{beforeLabel}</span>
              <span>{srcCanvas ? `${srcCanvas.width}×${srcCanvas.height}` : ''}</span>
            </div>
            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0f172a]">
              <canvas ref={beforeCanvasRef} className="block aspect-square w-full" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--accent-text)]">
              <span>{afterLabel}</span>
              <span>{outCanvas ? `${outCanvas.width}×${outCanvas.height}` : ''}</span>
            </div>
            <div className="overflow-hidden rounded-xl border border-[var(--btn-primary)]/50 bg-[#0f172a]">
              <canvas ref={afterCanvasRef} className="block aspect-square w-full" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
