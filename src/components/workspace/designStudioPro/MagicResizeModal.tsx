import React, { useEffect, useState } from 'react';
import { Archive, Check, Loader2, Sparkles, X } from 'lucide-react';
import { magicResizeDocument } from '../../../lib/designStudioPro/studioMath';
import { renderStudioDocument } from '../../../lib/designStudioPro/renderer';
import { MAGIC_RESIZE_PRESETS, type StudioDocument } from '../../../lib/designStudioPro/types';
import type { DesignStudioProUiStrings } from '../../../i18n/stageI9Strings';

interface MagicResizeModalProps {
  open: boolean;
  onClose: () => void;
  doc: StudioDocument;
  imageCache: Map<string, HTMLImageElement>;
  strings: DesignStudioProUiStrings;
  isRtl: boolean;
}

interface GalleryItem {
  presetId: string;
  label: string;
  width: number;
  height: number;
  dataUrl: string;
  resizedDoc: StudioDocument;
}

export const MagicResizeModal: React.FC<MagicResizeModalProps> = ({
  open,
  onClose,
  doc,
  imageCache,
  strings,
  isRtl,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    MAGIC_RESIZE_PRESETS.slice(0, 6).map((p) => p.id)
  );
  const [mirrorRtl, setMirrorRtl] = useState(isRtl);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const items: GalleryItem[] = MAGIC_RESIZE_PRESETS.map((preset) => {
      const resizedDoc = magicResizeDocument(doc, preset, mirrorRtl);
      const maxThumb = 220;
      const thumbScale = Math.min(maxThumb / preset.width, maxThumb / preset.height);
      const tw = Math.max(24, Math.round(preset.width * thumbScale));
      const th = Math.max(24, Math.round(preset.height * thumbScale));
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        renderStudioDocument(ctx, resizedDoc, imageCache, { scale: thumbScale });
      }
      return {
        presetId: preset.id,
        label: isRtl ? preset.labelAr : preset.labelEn,
        width: preset.width,
        height: preset.height,
        dataUrl: canvas.toDataURL('image/png'),
        resizedDoc,
      };
    });
    setGallery(items);
  }, [open, doc, imageCache, mirrorRtl, isRtl]);

  if (!open) return null;

  const togglePreset = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const exportZip = async () => {
    const targets = gallery.filter((g) => selectedIds.includes(g.presetId));
    if (targets.length === 0 || exporting) return;
    setExporting(true);
    try {
      const JSZip = (await import('jszip')).default;
      const zip = new JSZip();
      for (const item of targets) {
        const canvas = document.createElement('canvas');
        canvas.width = item.width;
        canvas.height = item.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        renderStudioDocument(ctx, item.resizedDoc, imageCache, { scale: 1 });
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (blob) {
          zip.file(`${item.presetId}-${item.width}x${item.height}.png`, blob);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `magic-resize-bundle-${targets.length}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={strings.magicTitle}
    >
      <div className="flex h-full max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-[var(--text-primary)]">
              <Sparkles className="h-4 w-4 text-[var(--accent-text)]" />
              {strings.magicTitle}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">{strings.magicSubtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={mirrorRtl}
                onChange={(e) => setMirrorRtl(e.target.checked)}
                className="h-4 w-4 accent-[#C209C1]"
              />
              {strings.mirrorRtlLabel}
            </label>
            <button
              type="button"
              disabled={selectedIds.length === 0 || exporting}
              onClick={exportZip}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-3.5 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Archive className="h-3.5 w-3.5" />}
              {exporting ? strings.magicGenerating : `${strings.magicExportZipBtn} (${selectedIds.length})`}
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

        <div className="grid flex-1 grid-cols-2 gap-3 overflow-y-auto p-4 sm:grid-cols-3 lg:grid-cols-4">
          {gallery.map((item) => {
            const selected = selectedIds.includes(item.presetId);
            return (
              <button
                key={item.presetId}
                type="button"
                onClick={() => togglePreset(item.presetId)}
                className={`group flex flex-col overflow-hidden rounded-xl border p-2.5 text-start transition ${
                  selected
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/30'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-page)]/70 hover:border-[var(--accent-text)]'
                }`}
              >
                <div className="relative flex h-36 w-full items-center justify-center overflow-hidden rounded-lg bg-black/25">
                  <img
                    src={item.dataUrl}
                    alt={item.label}
                    className="max-h-full max-w-full object-contain"
                  />
                  {selected && (
                    <span className="absolute end-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--btn-primary)] text-white">
                      <Check className="h-3 w-3" />
                    </span>
                  )}
                </div>
                <div className="mt-2 truncate text-xs font-bold text-[var(--text-primary)]">{item.label}</div>
                <div dir="ltr" className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                  {item.width}×{item.height}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
