import React, { useRef, useState } from 'react';
import { Palette, Sparkles, Type, Upload } from 'lucide-react';
import { registerUploadedFont, saveBrandKit } from '../../../lib/designStudioPro/brandStore';
import { extractPaletteFromRgba } from '../../../lib/designStudioPro/studioMath';
import type { BrandKit } from '../../../lib/designStudioPro/types';
import type { DesignStudioProUiStrings } from '../../../i18n/stageI9Strings';

interface BrandKitPanelProps {
  brand: BrandKit;
  onChangeBrand: (next: BrandKit) => void;
  onApplyBrand: (kit: BrandKit) => void;
  strings: DesignStudioProUiStrings;
  isRtl: boolean;
}

export const BrandKitPanel: React.FC<BrandKitPanelProps> = ({
  brand,
  onChangeBrand,
  onApplyBrand,
  strings,
  isRtl,
}) => {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const [savedToast, setSavedToast] = useState(false);

  const persist = async (next: BrandKit) => {
    onChangeBrand(next);
    await saveBrandKit(next);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 1800);
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : null;
      if (!dataUrl) return;
      const bitmap = await createImageBitmap(file);
      try {
        const canvas = document.createElement('canvas');
        const size = 96;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        let palette = brand.palette;
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size);
          palette = extractPaletteFromRgba(data.data, size, size, 5);
        }
        await persist({ ...brand, logoDataUrl: dataUrl, palette });
      } finally {
        bitmap.close();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExtractAgain = async () => {
    if (!brand.logoDataUrl) return;
    const img = new Image();
    img.src = brand.logoDataUrl;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, 96, 96);
    const palette = extractPaletteFromRgba(ctx.getImageData(0, 0, 96, 96).data, 96, 96, 5);
    await persist({ ...brand, palette });
  };

  const handleFontUpload = async (file: File | undefined) => {
    if (!file) return;
    const entry = await registerUploadedFont(file);
    await persist({
      ...brand,
      fonts: [...brand.fonts, entry],
      primaryFont: `"${entry.family}", "IBM Plex Sans Arabic", sans-serif`,
    });
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-3 text-xs">
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleLogoUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fontInputRef}
        type="file"
        accept=".woff2,.woff,.ttf,.otf"
        className="hidden"
        onChange={(e) => {
          void handleFontUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3 space-y-2.5">
        <div className="font-bold text-[var(--text-primary)]">{strings.brandTitle}</div>
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {brand.logoDataUrl ? (
              <img src={brand.logoDataUrl} alt="Brand Logo" className="h-full w-full object-contain p-1" />
            ) : (
              <Palette className="h-5 w-5 text-[var(--text-secondary)]" />
            )}
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
              {strings.brandUploadLogo}
            </button>
            {brand.logoDataUrl && (
              <button
                type="button"
                onClick={handleExtractAgain}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {strings.brandExtractColors}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Color Palette */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3 space-y-2">
        <div className="flex flex-wrap gap-2">
          {brand.palette.map((hex, idx) => (
            <label key={`${idx}-${hex}`} className="flex flex-col items-center gap-1">
              <input
                type="color"
                value={hex}
                onChange={(e) => {
                  const next = [...brand.palette];
                  next[idx] = e.target.value.toUpperCase();
                  void persist({ ...brand, palette: next });
                }}
                className="h-8 w-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0"
              />
              <span dir="ltr" className="font-mono-tabular text-[9px] text-[var(--text-secondary)]">
                {hex}
              </span>
            </label>
          ))}
        </div>
      </div>

      {/* Local Fonts */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/70 p-3 space-y-2">
        <button
          type="button"
          onClick={() => fontInputRef.current?.click()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
        >
          <Type className="h-3.5 w-3.5 text-[var(--accent-text)]" />
          {strings.brandUploadFont}
        </button>
        {brand.fonts.length > 0 && (
          <ul className="space-y-1 text-[11px] text-[var(--text-secondary)]">
            {brand.fonts.map((f) => (
              <li
                key={f.id}
                className="truncate rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
              >
                {f.family}
              </li>
            ))}
          </ul>
        )}
      </div>

      <button
        type="button"
        onClick={() => onApplyBrand(brand)}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
      >
        <Sparkles className="h-4 w-4" />
        {strings.brandApplyBtn}
      </button>

      {savedToast && (
        <p className="text-center text-[11px] font-semibold text-emerald-400">{strings.brandSavedNotice}</p>
      )}
    </div>
  );
};
