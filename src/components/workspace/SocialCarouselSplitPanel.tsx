import { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import { FolderArchive, Grid3x3, LayoutPanelLeft, Loader2, ArrowLeftRight } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';
import { COLLAGE_AND_CAROUSEL_UPGRADE_UI } from '../../i18n/collageAndCarouselUpgradeStrings.ts';

type SplitKind = 'carousel' | 'grid';
type SlideAspect = '1:1' | '4:5';
type GridPreset = '3x1' | '3x3';
type SliceFormat = 'png' | 'jpg' | 'webp';

interface SocialCarouselSplitPanelProps {
  sourceEl: HTMLImageElement | HTMLCanvasElement;
  sourceName?: string;
}

function getSourceDims(el: HTMLImageElement | HTMLCanvasElement): { w: number; h: number } {
  if (el instanceof HTMLImageElement) {
    return { w: el.naturalWidth || el.width || 1080, h: el.naturalHeight || el.height || 1080 };
  }
  return { w: el.width || 1080, h: el.height || 1080 };
}

/**
 * Computes centered crop bounds inside sourceW x sourceH matching the target cols x rows aspect.
 */
function computeCropBounds(
  sourceW: number,
  sourceH: number,
  cols: number,
  rows: number,
  tileRatio: number
): { sx: number; sy: number; sw: number; sh: number } {
  const targetRatio = (cols * tileRatio) / rows;
  const srcRatio = sourceW / Math.max(1, sourceH);
  if (srcRatio > targetRatio) {
    const sh = sourceH;
    const sw = Math.max(cols, Math.round(sh * targetRatio));
    return { sx: Math.max(0, Math.round((sourceW - sw) / 2)), sy: 0, sw, sh };
  }
  const sw = sourceW;
  const sh = Math.max(rows, Math.round(sw / targetRatio));
  return { sx: 0, sy: Math.max(0, Math.round((sourceH - sh) / 2)), sw, sh };
}

export function SocialCarouselSplitPanel({
  sourceEl,
  sourceName = 'social-split',
}: SocialCarouselSplitPanelProps) {
  const { lang } = useApp();
  const ui = (COLLAGE_AND_CAROUSEL_UPGRADE_UI[lang] ?? COLLAGE_AND_CAROUSEL_UPGRADE_UI.en).carouselGrid;

  const [kind, setKind] = useState<SplitKind>('carousel');
  const [aspect, setAspect] = useState<SlideAspect>('4:5');
  const [slideCount, setSlideCount] = useState<number>(3);
  const [gridPreset, setGridPreset] = useState<GridPreset>('3x3');
  const [rtlOrder, setRtlOrder] = useState<boolean>(() => isRtlLanguage(lang));
  const [format, setFormat] = useState<SliceFormat>('png');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setRtlOrder(isRtlLanguage(lang));
  }, [lang]);

  const cols = kind === 'carousel' ? slideCount : 3;
  const rows = kind === 'carousel' ? 1 : gridPreset === '3x1' ? 1 : 3;
  const totalSlices = cols * rows;
  const tileRatio = aspect === '4:5' ? 4 / 5 : 1;

  const sliceOrderNumber = useMemo(() => {
    return (r: number, c: number): number => {
      if (kind === 'carousel') {
        return rtlOrder ? cols - c : c + 1;
      }
      // Grid mode: when RTL is active, upload bottom-right (#1) moving left then up.
      // When LTR is active, standard reading order top-left (#1) moving right then down.
      if (rtlOrder) {
        return totalSlices - (r * cols + c);
      }
      return r * cols + c + 1;
    };
  }, [cols, kind, rtlOrder, totalSlices]);

  // Draw live cut-line overlay preview with RTL-aware numbering badges
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceEl) return;
    const { w: srcW, h: srcH } = getSourceDims(sourceEl);
    const bounds = computeCropBounds(srcW, srcH, cols, rows, tileRatio);

    const maxW = 460;
    const scale = Math.min(1, maxW / Math.max(1, bounds.sw));
    canvas.width = Math.max(120, Math.round(bounds.sw * scale));
    canvas.height = Math.max(80, Math.round(bounds.sh * scale));

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      sourceEl,
      bounds.sx,
      bounds.sy,
      bounds.sw,
      bounds.sh,
      0,
      0,
      canvas.width,
      canvas.height
    );

    // Cut lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    for (let c = 1; c < cols; c++) {
      const x = (canvas.width * c) / cols;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = (canvas.height * r) / rows;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    ctx.restore();

    // Order badges
    const cellW = canvas.width / cols;
    const cellH = canvas.height / rows;
    const badgeR = Math.max(10, Math.min(18, Math.min(cellW, cellH) * 0.22));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const orderNum = sliceOrderNumber(r, c);
        const cx = c * cellW + cellW / 2;
        const cy = r * cellH + cellH / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
        ctx.fillStyle = orderNum === 1 ? '#C209C1' : 'rgba(15, 23, 42, 0.85)';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.round(badgeR * 0.92)}px ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(orderNum), cx, cy + 0.5);
        ctx.restore();
      }
    }
  }, [cols, rows, sliceOrderNumber, sourceEl, tileRatio]);

  const handleExportZip = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const { w: srcW, h: srcH } = getSourceDims(sourceEl);
      const bounds = computeCropBounds(srcW, srcH, cols, rows, tileRatio);

      // High-res target per slice (1080x1080 for 1:1, 1080x1350 for 4:5 when possible)
      const natTileW = bounds.sw / cols;
      const outTileW = kind === 'carousel' ? Math.max(540, Math.min(1080, Math.round(natTileW))) : Math.max(1, Math.round(natTileW));
      const outTileH = Math.max(1, Math.round(outTileW / tileRatio));

      const mime =
        format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
      const quality = format === 'png' ? undefined : 0.93;
      const stem =
        (sourceName || 'social')
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '-')
          .replace(/^-|-$/g, '') || 'social';

      const zip = new JSZip();
      const guideLines = [
        `${stem} — ${kind === 'carousel' ? `Carousel (${cols} slides, ${aspect})` : `Profile Grid (${cols}x${rows}, ${aspect})`}`,
        `Order: ${rtlOrder ? 'RTL (Right-to-Left / #01 starts on right)' : 'LTR (Left-to-Right / #01 starts on left)'}`,
        '',
      ];

      const tileCanvas = document.createElement('canvas');
      tileCanvas.width = outTileW;
      tileCanvas.height = outTileH;
      const ctx = tileCanvas.getContext('2d');
      if (!ctx) return;

      const sliceSw = bounds.sw / cols;
      const sliceSh = bounds.sh / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const orderNum = sliceOrderNumber(r, c);
          const padNum = String(orderNum).padStart(2, '0');
          const filename = `${stem}-${kind === 'carousel' ? 'slide' : 'tile'}-${padNum}.${format}`;

          ctx.clearRect(0, 0, outTileW, outTileH);
          if (format === 'jpg') {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, outTileW, outTileH);
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(
            sourceEl,
            bounds.sx + c * sliceSw,
            bounds.sy + r * sliceSh,
            sliceSw,
            sliceSh,
            0,
            0,
            outTileW,
            outTileH
          );

          const blob = await new Promise<Blob | null>((resolve) =>
            tileCanvas.toBlob(resolve, mime, quality)
          );
          if (blob) {
            zip.file(filename, blob);
            guideLines.push(`#${padNum} -> ${filename} (row ${r + 1}, col ${c + 1})`);
          }
        }
      }

      zip.file('order-guide.txt', guideLines.join('\n'));
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${stem}-${kind === 'carousel' ? `${cols}slides` : `${cols}x${rows}`}${rtlOrder ? '-rtl' : ''}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5">
      <div>
        <h4 className="text-xs font-bold text-[var(--text-primary)]">{ui.panelTitle}</h4>
        <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">
          {ui.panelSubtitle}
        </p>
      </div>

      {/* Mode: Carousel Slides vs Profile Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setKind('carousel')}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-bold transition cursor-pointer ${
            kind === 'carousel'
              ? 'border-transparent brand-gradient text-white shadow-sm'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]'
          }`}
        >
          <LayoutPanelLeft className="h-3.5 w-3.5" />
          <span>{ui.kindCarousel}</span>
        </button>
        <button
          type="button"
          onClick={() => setKind('grid')}
          className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-bold transition cursor-pointer ${
            kind === 'grid'
              ? 'border-transparent brand-gradient text-white shadow-sm'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--btn-primary)]'
          }`}
        >
          <Grid3x3 className="h-3.5 w-3.5" />
          <span>{ui.kindGrid}</span>
        </button>
      </div>

      {/* Aspect Ratio */}
      <div>
        <span className="mb-1.5 block text-[11px] font-semibold text-[var(--text-secondary)]">
          {ui.aspectLabel}
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: '1:1', label: ui.aspect1x1 },
              { id: '4:5', label: ui.aspect4x5 },
            ] as const
          ).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAspect(a.id)}
              className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${
                aspect === a.id
                  ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      {/* Slide Count or Grid Preset */}
      {kind === 'carousel' ? (
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
            <span>{ui.slideCountLabel}</span>
            <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{slideCount}</span>
          </div>
          <input
            type="range"
            min={2}
            max={10}
            step={1}
            value={slideCount}
            onChange={(e) => setSlideCount(Number(e.target.value))}
            className="w-full accent-[#C209C1]"
          />
        </div>
      ) : (
        <div>
          <span className="mb-1.5 block text-[11px] font-semibold text-[var(--text-secondary)]">
            {ui.gridPresetLabel}
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: '3x1', label: ui.grid3x1 },
                { id: '3x3', label: ui.grid3x3 },
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGridPreset(g.id)}
                className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold cursor-pointer ${
                  gridPreset === g.id
                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)] text-[var(--accent-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* RTL Slide-Order Toggle */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
        <button
          type="button"
          onClick={() => setRtlOrder((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
        >
          <span className="inline-flex items-center gap-1.5">
            <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{ui.rtlToggleLabel}</span>
          </span>
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
              rtlOrder
                ? 'bg-[var(--btn-primary)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
            }`}
          >
            {rtlOrder ? ui.rtlOnLabel : ui.rtlOffLabel}
          </span>
        </button>
        <p className="mt-1 text-[10px] leading-snug text-[var(--text-secondary)]">{ui.rtlHint}</p>
      </div>

      {/* Live Cut Preview */}
      <div>
        <div className="mb-1 flex items-center justify-between text-[11px] font-semibold text-[var(--text-secondary)]">
          <span>{ui.previewLabel}</span>
          {rtlOrder && (
            <span className="text-[10px] font-bold text-[var(--accent-text)]">{ui.rtlBadge}</span>
          )}
        </div>
        <div className="flex items-center justify-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-black/80 p-2">
          <canvas
            ref={previewCanvasRef}
            className="max-h-[210px] max-w-full rounded object-contain"
          />
        </div>
      </div>

      {/* Format + ZIP Export */}
      <div className="grid grid-cols-3 gap-1.5">
        {(['png', 'jpg', 'webp'] as SliceFormat[]).map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => setFormat(fmt)}
            className={`min-h-[32px] rounded-md text-[11px] font-bold uppercase cursor-pointer ${
              format === fmt
                ? 'bg-[var(--btn-primary)] text-white'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
            }`}
          >
            {fmt}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={isExporting}
        onClick={() => void handleExportZip()}
        className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg brand-gradient px-4 py-2 text-xs font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-55 cursor-pointer"
      >
        {isExporting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <FolderArchive className="h-4 w-4" />
        )}
        <span>{isExporting ? ui.exportingZip : ui.exportZipBtn(totalSlices)}</span>
      </button>
    </div>
  );
}
