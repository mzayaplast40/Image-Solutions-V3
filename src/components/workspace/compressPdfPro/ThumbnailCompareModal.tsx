import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { COMPRESS_PDF_PRO_UI } from '../../../i18n/stageI9Strings.ts';
import type { Language } from '../../../types/tools.ts';

interface ThumbnailCompareModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  beforeThumbs: Record<number, string>;
  afterThumbs: Record<number, string>;
  pageCount: number;
}

export const ThumbnailCompareModal: React.FC<ThumbnailCompareModalProps> = ({
  open,
  onClose,
  lang,
  beforeThumbs,
  afterThumbs,
  pageCount,
}) => {
  const s = COMPRESS_PDF_PRO_UI[lang] ?? COMPRESS_PDF_PRO_UI.en;
  const isRtl = lang === 'ar' || lang === 'ur';
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);

  if (!open) return null;

  const safeIdx = Math.max(0, Math.min(Math.max(0, pageCount - 1), pageIdx));
  const beforeUrl = beforeThumbs[safeIdx];
  const afterUrl = afterThumbs[safeIdx];

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">{s.compareTitle}</h3>

          <div className="flex flex-wrap items-center gap-2">
            {/* Page Navigation */}
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-1.5 py-1">
              <button
                type="button"
                disabled={safeIdx <= 0}
                onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                className="rounded p-1 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
              >
                {isRtl ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>
              <span dir="ltr" className="px-2 font-mono-tabular text-xs font-bold text-[var(--text-primary)]">
                {safeIdx + 1} / {Math.max(1, pageCount)}
              </span>
              <button
                type="button"
                disabled={safeIdx >= pageCount - 1}
                onClick={() => setPageIdx((p) => Math.min(pageCount - 1, p + 1))}
                className="rounded p-1 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-40"
              >
                {isRtl ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                className="rounded p-1 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span dir="ltr" className="px-1 font-mono-tabular text-xs font-bold text-[var(--accent-text)]">
                {zoom.toFixed(1)}×
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                className="rounded p-1 text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            >
              <X className="h-4 w-4" />
              <span>{s.closeBtn}</span>
            </button>
          </div>
        </div>

        {/* Side-by-Side Zoom View */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-auto p-4 md:grid-cols-2">
          <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]">
            <div className="border-b border-[var(--border-subtle)] px-3 py-2 text-xs font-bold text-[var(--text-secondary)]">
              {s.compareBefore}
            </div>
            <div className="flex min-h-[360px] flex-1 items-center justify-center overflow-auto bg-[#121216] p-3">
              {beforeUrl ? (
                <img
                  src={beforeUrl}
                  alt={s.compareBefore}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                  className="max-h-[420px] max-w-full rounded object-contain transition-transform duration-150"
                />
              ) : (
                <span className="text-xs text-[var(--text-secondary)]">—</span>
              )}
            </div>
          </div>

          <div className="flex flex-col overflow-hidden rounded-xl border border-emerald-500/40 bg-[var(--bg-page)]">
            <div className="border-b border-emerald-500/30 px-3 py-2 text-xs font-bold text-emerald-400">
              {s.compareAfter}
            </div>
            <div className="flex min-h-[360px] flex-1 items-center justify-center overflow-auto bg-[#121216] p-3">
              {afterUrl ? (
                <img
                  src={afterUrl}
                  alt={s.compareAfter}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                  className="max-h-[420px] max-w-full rounded object-contain transition-transform duration-150"
                />
              ) : (
                <span className="text-xs text-[var(--text-secondary)]">—</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
