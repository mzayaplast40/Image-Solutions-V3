import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { PHASE3_STRINGS } from '../../i18n/phase3ViralAndSeoStrings.ts';
import { renderShareResultCardCanvas } from '../../lib/shareResultCard.ts';

export interface ShareResultCardPayload {
  /** Prominent metric text, e.g. "5.2 MB → 98 KB" or "600×400 → 2400×1600". */
  metricHeadline: string;
  /** Highlight pill text, e.g. "Saved 98%", "Upscaled 4×", "Removed 64%". */
  highlightBadge: string;
  /** Optional tool label displayed at the top corner of the card. */
  toolTitle?: string;
  /** Optional base filename for downloaded PNG card. */
  downloadName?: string;
  /** Optional before/after image data URLs (resolved lazily when modal opens). */
  getBeforeSrc?: () => string | null | Promise<string | null>;
  getAfterSrc?: () => string | null | Promise<string | null>;
  /** Optional direct URLs if already available. */
  beforeSrc?: string | null;
  afterSrc?: string | null;
  /** Show transparency checkerboard behind the after image (cutout tools). */
  checkerboardAfter?: boolean;
  /** Optional accent hex color. */
  accentHex?: string;
}

interface ShareResultCardModalProps {
  open: boolean;
  onClose: () => void;
  payload: ShareResultCardPayload;
}

export function ShareResultCardModal({ open, onClose, payload }: ShareResultCardModalProps) {
  const { lang } = useApp();
  const isRtl = isRtlLanguage(lang);
  const copy = PHASE3_STRINGS[lang]?.shareCard ?? PHASE3_STRINGS.en.shareCard;

  const [hideWatermark, setHideWatermark] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return window.location.href;
  }, [open]);

  const generate = useCallback(async () => {
    setIsGenerating(true);
    try {
      const beforeSrc = payload.getBeforeSrc
        ? await payload.getBeforeSrc()
        : (payload.beforeSrc ?? null);
      const afterSrc = payload.getAfterSrc
        ? await payload.getAfterSrc()
        : (payload.afterSrc ?? null);

      const canvas = await renderShareResultCardCanvas({
        metricHeadline: payload.metricHeadline,
        highlightBadge: payload.highlightBadge,
        toolTitle: payload.toolTitle,
        privacyBadge: copy.privacyBadge,
        watermarkText: copy.watermarkText,
        showWatermark: !hideWatermark,
        beforeLabel: copy.beforeLabel,
        afterLabel: copy.afterLabel,
        isRtl,
        beforeSrc,
        afterSrc,
        checkerboardAfter: payload.checkerboardAfter,
        accentHex: payload.accentHex,
      });
      canvasRef.current = canvas;
      setPreviewDataUrl(canvas.toDataURL('image/png'));
    } finally {
      setIsGenerating(false);
    }
  }, [copy, hideWatermark, isRtl, payload]);

  useEffect(() => {
    if (!open) return;
    void generate();
  }, [open, generate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const caption = copy.shareCaption(`${payload.metricHeadline} · ${payload.highlightBadge}`, shareUrl);
  const encodedCaption = encodeURIComponent(caption);
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedTextOnly = encodeURIComponent(`${payload.metricHeadline} · ${payload.highlightBadge}`);

  const whatsAppHref = `https://wa.me/?text=${encodedCaption}`;
  const xHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    `${payload.metricHeadline} · ${payload.highlightBadge} — ${copy.privacyBadge}`
  )}&url=${encodedUrl}`;
  const telegramHref = `https://t.me/share/url?url=${encodedUrl}&text=${encodedTextOnly}`;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const stem = (payload.downloadName || 'image-solutions-result').replace(/[^a-zA-Z0-9_-]+/g, '-');
      a.download = `${stem}-card.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return;
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(caption);
      }
      setCopiedImg(true);
      window.setTimeout(() => setCopiedImg(false), 1800);
    } catch {
      // Fallback: copy caption text silently
      try {
        await navigator.clipboard?.writeText(caption);
        setCopiedImg(true);
        window.setTimeout(() => setCopiedImg(false), 1800);
      } catch {
        // Ignore clipboard errors in restricted frames
      }
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={copy.modalTitle}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">{copy.modalTitle}</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{copy.modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeLabel}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preview Stage */}
        <div className="space-y-4 p-5">
          <div className="relative aspect-[1200/630] w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0B0F1A]">
            {isGenerating && (
              <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-black/45 text-xs font-semibold text-white">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{copy.generatingLabel}</span>
              </div>
            )}
            {previewDataUrl && (
              <img
                src={previewDataUrl}
                alt={payload.metricHeadline}
                className="h-full w-full object-contain"
              />
            )}
          </div>

          {/* Watermark Toggle */}
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={hideWatermark}
              onChange={(e) => setHideWatermark(e.target.checked)}
              className="h-4 w-4 accent-[#C209C1]"
            />
            <span>{copy.hideWatermark}</span>
          </label>

          {/* Primary Actions */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={!previewDataUrl || isGenerating}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl brand-gradient px-4 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              <span>{copy.downloadCard}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              disabled={!previewDataUrl || isGenerating}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 cursor-pointer"
            >
              {copiedImg ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              <span>{copiedImg ? copy.copied : copy.copyImage}</span>
            </button>
          </div>

          {/* One-tap Social Share Links (<a> avoids window.open restrictions) */}
          <div className="grid grid-cols-3 gap-2">
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{copy.shareWhatsApp}</span>
            </a>
            <a
              href={xHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 text-xs font-bold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{copy.shareX}</span>
            </a>
            <a
              href={telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-2 text-xs font-bold text-sky-700 transition hover:bg-sky-500/20 dark:text-sky-300"
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{copy.shareTelegram}</span>
            </a>
          </div>

          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{copy.shareNote}</p>
        </div>
      </div>
    </div>
  );
}

interface ShareResultCardButtonProps {
  buildPayload: () => ShareResultCardPayload;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

export function ShareResultCardButton({
  buildPayload,
  disabled = false,
  compact = false,
  className = '',
}: ShareResultCardButtonProps) {
  const { lang } = useApp();
  const copy = PHASE3_STRINGS[lang]?.shareCard ?? PHASE3_STRINGS.en.shareCard;
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<ShareResultCardPayload | null>(null);

  const handleOpen = () => {
    setPayload(buildPayload());
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] font-bold text-[var(--text-primary)] transition hover:border-[var(--btn-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-45 cursor-pointer ${
          compact ? 'min-h-[34px] px-2.5 text-xs' : 'min-h-[38px] w-full px-3 text-xs'
        } ${className}`}
      >
        <Share2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
        <span className={compact ? 'hidden sm:inline' : ''}>{copy.buttonLabel}</span>
      </button>
      {payload && (
        <ShareResultCardModal open={open} onClose={() => setOpen(false)} payload={payload} />
      )}
    </>
  );
}
