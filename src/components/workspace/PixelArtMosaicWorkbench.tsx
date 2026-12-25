import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, FileCode2, ShieldCheck, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { ZoomPanViewport } from './ZoomPanViewport.tsx';
import { PIXEL_MOSAIC_UI } from '../../i18n/stage3ToolsStrings.ts';
import {
  MOSAIC_PALETTES,
  buildMosaicSvg,
  extractMosaicGrid,
  renderMosaicToCanvas,
  type MosaicGridData,
  type MosaicPaletteId,
  type MosaicTileStyle,
} from '../../lib/pixelMosaicEngine.ts';
import { consumeWorkflowHandoff } from '../../lib/workflowHandoff.ts';
import { UploadSourceMenu } from '../upload/UploadSourceMenu.tsx';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';

function buildSampleArtSvgUrl(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="480" viewBox="0 0 600 480">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#1e1b4b"/>
        <stop offset="55%" stop-color="#9333ea"/>
        <stop offset="100%" stop-color="#fb923c"/>
      </linearGradient>
    </defs>
    <rect width="600" height="480" fill="url(#sky)"/>
    <circle cx="300" cy="210" r="88" fill="#fde047"/>
    <circle cx="300" cy="210" r="115" fill="#facc15" opacity="0.22"/>
    <path d="M0 320 L130 220 L260 310 L390 190 L520 295 L600 250 L600 480 L0 480 Z" fill="#312e81"/>
    <path d="M0 370 Q150 325 300 370 T600 370 L600 480 L0 480 Z" fill="#0f172a"/>
    <ellipse cx="300" cy="400" rx="95" ry="12" fill="#facc15" opacity="0.65"/>
    <ellipse cx="300" cy="428" rx="60" ry="8" fill="#fb923c" opacity="0.55"/>
    <circle cx="110" cy="88" r="5" fill="#ffffff"/>
    <circle cx="480" cy="70" r="4" fill="#ffffff"/>
    <circle cx="425" cy="115" r="3" fill="#fef08a"/>
    <circle cx="185" cy="130" r="3" fill="#e9d5ff"/>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

export function PixelArtMosaicWorkbench() {
  const { lang } = useApp();
  const s = PIXEL_MOSAIC_UI[lang] ?? PIXEL_MOSAIC_UI.en;

  const [imageSrc, setImageSrc] = useState<string>(() => buildSampleArtSvgUrl());
  const [sourceName, setSourceName] = useState('mosaic-art');
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [pixelSize, setPixelSize] = useState(14);
  const [tileStyle, setTileStyle] = useState<MosaicTileStyle>('ceramic-grout');
  const [paletteId, setPaletteId] = useState<MosaicPaletteId>('full-color');
  const [groutColor, setGroutColor] = useState('#0f172a');
  const [dithering, setDithering] = useState(false);
  const [grid, setGrid] = useState<MosaicGridData | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const objectUrlRef = useRef<string | null>(null);

  const handleFilesSelected = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setSourceName(file.name.replace(/\.[^.]+$/, '') || 'mosaic-art');
    setImageSrc(url);
  }, []);

  useEffect(() => {
    const handoff = consumeWorkflowHandoff('image', 'pixel-art-mosaic-studio');
    if (handoff && handoff.files.length > 0) {
      handleFilesSelected(handoff.files);
    }
  }, [handleFilesSelected]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    loadImg(imageSrc)
      .then((img) => {
        if (active) setLoadedImg(img);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [imageSrc]);

  useEffect(() => {
    if (!loadedImg) return;
    const nextGrid = extractMosaicGrid(loadedImg, { pixelSize, paletteId, dithering });
    setGrid(nextGrid);
    if (canvasRef.current) {
      renderMosaicToCanvas(canvasRef.current, nextGrid, tileStyle, groutColor, 18);
    }
  }, [loadedImg, pixelSize, paletteId, dithering, tileStyle, groutColor]);

  const handleDownloadPng = () => {
    if (!grid) return;
    const out = document.createElement('canvas');
    renderMosaicToCanvas(out, grid, tileStyle, groutColor, 28);
    out.toBlob(
      (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${sourceName}-mosaic.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      'image/png',
      1
    );
  };

  const handleDownloadSvg = () => {
    if (!grid) return;
    const svg = buildMosaicSvg(grid, tileStyle, groutColor, 16);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName}-mosaic.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const getExportFiles = async (): Promise<File[]> => {
    if (!grid) return [];
    const out = document.createElement('canvas');
    renderMosaicToCanvas(out, grid, tileStyle, groutColor, 24);
    return new Promise((resolve) => {
      out.toBlob(
        (blob) => {
          resolve(blob ? [new File([blob], `${sourceName}-mosaic.png`, { type: 'image/png' })] : []);
        },
        'image/png',
        1
      );
    });
  };

  const handleCopyHex = async (hex: string) => {
    await navigator.clipboard.writeText(hex).catch(() => {});
    setCopiedHex(hex);
    setTimeout(() => setCopiedHex(null), 1400);
  };

  const tileStyleList: MosaicTileStyle[] = [
    'square',
    'rounded-tile',
    'ceramic-grout',
    'circle-beads',
    'diamond',
  ];

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-[var(--text-primary)]">{s.heading}</h2>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{s.subheading}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UploadSourceMenu
            onFilesSelected={handleFilesSelected}
            primaryLabelAr={s.uploadBtn}
            primaryLabelEn={s.uploadBtn}
          />
          <button
            type="button"
            onClick={() => {
              if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = null;
              }
              setSourceName('sample-mosaic');
              setImageSrc(buildSampleArtSvgUrl());
            }}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{s.loadSample}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Controls */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:col-span-4">
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-bold text-[var(--text-primary)]">{s.pixelSize}</span>
              <span className="font-mono font-bold text-[var(--accent-text)]">{pixelSize}px</span>
            </div>
            <input
              type="range"
              min={6}
              max={42}
              value={pixelSize}
              onChange={(e) => setPixelSize(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
            {grid && (
              <p className="mt-1 text-[11px] font-mono text-[var(--text-secondary)]">
                {s.dimensions}: {grid.cols} × {grid.rows}
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.tileStyle}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {tileStyleList.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTileStyle(st)}
                  className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold cursor-pointer ${
                    tileStyle === st
                      ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s.styles[st]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-[var(--text-primary)]">{s.paletteLabel}</p>
            <div className="space-y-1.5">
              {MOSAIC_PALETTES.map((p) => {
                const active = paletteId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaletteId(p.id)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer ${
                      active
                        ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/60 text-[var(--accent-text)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <span className="truncate">{lang === 'ar' ? p.labelAr : p.labelEn}</span>
                    {p.colors.length > 0 && (
                      <span className="flex shrink-0 items-center gap-0.5">
                        {p.colors.slice(0, 6).map((c) => (
                          <span
                            key={c}
                            className="h-3 w-3 rounded-sm border border-black/15"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-3">
            {tileStyle !== 'square' && (
              <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]">
                <span>{s.groutColor}</span>
                <input
                  type="color"
                  value={groutColor}
                  onChange={(e) => setGroutColor(e.target.value)}
                  className="h-6 w-10 cursor-pointer rounded border-0 bg-transparent"
                />
              </label>
            )}
            <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
              <span>{s.dithering}</span>
              <input
                type="checkbox"
                checked={dithering}
                onChange={(e) => setDithering(e.target.checked)}
                className="h-4 w-4 accent-[var(--btn-primary)]"
              />
            </label>
          </div>
        </div>

        {/* Live Canvas + Color Usage + Export */}
        <div className="flex flex-col gap-4 lg:col-span-8">
          <ZoomPanViewport
            className="min-h-[380px] flex-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)]"
            contentClassName="p-4 pb-12"
            requireHandForSinglePointer={false}
          >
            <canvas
              ref={canvasRef}
              className="max-h-[520px] w-auto max-w-full rounded-xl shadow-xl"
            />
          </ZoomPanViewport>

          {grid && grid.colorUsage.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <p className="mb-2.5 text-xs font-bold text-[var(--text-primary)]">{s.colorBreakdown}</p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {grid.colorUsage.map((item) => (
                  <button
                    key={item.hex}
                    type="button"
                    onClick={() => void handleCopyHex(item.hex)}
                    className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1.5 text-start hover:border-[var(--btn-primary)] cursor-pointer"
                  >
                    <span
                      className="h-6 w-6 shrink-0 rounded border border-black/15"
                      style={{ backgroundColor: item.hex }}
                    />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 text-[10px] font-mono font-bold text-[var(--text-primary)]">
                        {copiedHex === item.hex ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-500" />
                            <span>{s.copiedHex}</span>
                          </>
                        ) : (
                          item.hex
                        )}
                      </span>
                      <span className="block text-[9px] text-[var(--text-secondary)]">
                        {item.percent}%
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500" />
              <span>{s.localNote}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!grid}
                onClick={handleDownloadSvg}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50 cursor-pointer"
              >
                <FileCode2 className="h-4 w-4 text-[var(--accent-text)]" />
                <span>{s.downloadSvg}</span>
              </button>
              <button
                type="button"
                disabled={!grid}
                onClick={handleDownloadPng}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg brand-gradient px-5 text-xs font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>{s.downloadPng}</span>
              </button>
            </div>
          </div>

          <WorkflowHandoffBar kind="image" getFiles={getExportFiles} sourceLabel={s.heading} />
        </div>
      </div>
    </div>
  );
}
