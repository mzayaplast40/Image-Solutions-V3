import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Maximize2,
  Sparkles,
  Target,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILTIN_COMPRESS_PRESETS,
  calcSavingsPct,
  decodePresetString,
  encodePresetString,
  formatBytesLtr,
} from '../../../lib/compressPro/presets';
import {
  ALL_CODECS,
  CODEC_SPECS,
  DEFAULT_CODEC_OPTIONS,
  type ChromaSubsampling,
  type CodecId,
  type CodecOptions,
  type EncodeOutcome,
  type SmartBestResult,
  type TargetSearchResult,
} from '../../../lib/compressPro/types';
import { CompressWorkerPool, probeAllLocalCodecs } from '../../../lib/compressPro/workerPool';
import { COMPRESS_PRO_UI } from '../../../i18n/stageI9Strings';
import type { Language } from '../../../types/tools';
import { CodecMissingNotice } from './CodecMissingNotice';
import { SyncedCompareModal } from './SyncedCompareModal';
import { CompressBatchPanel } from './CompressBatchPanel';

interface CompressProLabProps {
  open: boolean;
  initialTab?: 'single' | 'batch';
  onClose: () => void;
  lang: Language;
  sourceName: string;
  originalBytes: number;
  getSourceCanvas: (() => HTMLCanvasElement | null) | null;
}

interface LoadedSource {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  bytes: number;
  name: string;
  previewUrl: string;
}

export const CompressProLab: React.FC<CompressProLabProps> = ({
  open,
  initialTab = 'single',
  onClose,
  lang,
  sourceName,
  originalBytes,
  getSourceCanvas,
}) => {
  const strings = COMPRESS_PRO_UI[lang] ?? COMPRESS_PRO_UI.en;
  const isRtl = lang === 'ar' || lang === 'ur';

  const [tab, setTab] = useState<'single' | 'batch'>(initialTab);
  const [availability, setAvailability] = useState<Record<CodecId, boolean> | null>(null);
  const [options, setOptions] = useState<CodecOptions>({ ...DEFAULT_CODEC_OPTIONS });
  const [source, setSource] = useState<LoadedSource | null>(null);

  const [busy, setBusy] = useState<'encode' | 'smart' | 'target' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<EncodeOutcome | null>(null);
  const [afterUrl, setAfterUrl] = useState<string | null>(null);
  const [smartResult, setSmartResult] = useState<SmartBestResult | null>(null);
  const [ssimFloor, setSsimFloor] = useState(0.94);

  const [targetKbInput, setTargetKbInput] = useState('200');
  const [allowDownscale, setAllowDownscale] = useState(true);
  const [targetResult, setTargetResult] = useState<TargetSearchResult | null>(null);

  const [presetInput, setPresetInput] = useState('');
  const [presetCopied, setPresetCopied] = useState(false);
  const [presetError, setPresetError] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  const poolRef = useRef<CompressWorkerPool | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const afterUrlRef = useRef<string | null>(null);
  const sourcePreviewRef = useRef<string | null>(null);

  const getPool = useCallback(() => {
    if (!poolRef.current) poolRef.current = new CompressWorkerPool();
    return poolRef.current;
  }, []);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    let cancelled = false;
    probeAllLocalCodecs().then((res) => {
      if (!cancelled) setAvailability(res);
    });
    return () => {
      cancelled = true;
    };
  }, [open, initialTab]);

  const seededOpenRef = useRef(false);

  // Seed from editor canvas once per open session
  useEffect(() => {
    if (!open) {
      seededOpenRef.current = false;
      return;
    }
    if (seededOpenRef.current || !getSourceCanvas) return;
    seededOpenRef.current = true;
    const canvas = getSourceCanvas();
    if (!canvas || canvas.width < 1 || canvas.height < 1) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let cancelled = false;
    canvas.toBlob((blob) => {
      if (cancelled) return;
      const previewUrl = blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png');
      if (sourcePreviewRef.current && sourcePreviewRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(sourcePreviewRef.current);
      }
      sourcePreviewRef.current = previewUrl;
      setSource({
        rgba: imgData.data,
        width: canvas.width,
        height: canvas.height,
        bytes: originalBytes > 0 ? originalBytes : blob?.size ?? imgData.data.byteLength,
        name: sourceName || 'image',
        previewUrl,
      });
      setOutcome(null);
      setSmartResult(null);
      setTargetResult(null);
    }, 'image/png');

    return () => {
      cancelled = true;
    };
  }, [open, getSourceCanvas, originalBytes, sourceName]);

  useEffect(() => {
    return () => {
      poolRef.current?.dispose();
      poolRef.current = null;
      if (afterUrlRef.current) URL.revokeObjectURL(afterUrlRef.current);
      if (sourcePreviewRef.current && sourcePreviewRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(sourcePreviewRef.current);
      }
    };
  }, []);

  const setResultOutcome = (next: EncodeOutcome) => {
    if (afterUrlRef.current) URL.revokeObjectURL(afterUrlRef.current);
    const url = URL.createObjectURL(next.blob);
    afterUrlRef.current = url;
    setAfterUrl(url);
    setOutcome(next);
  };

  const handleLoadLocalFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(bitmap, 0, 0);
      const data = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
      if (sourcePreviewRef.current && sourcePreviewRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(sourcePreviewRef.current);
      }
      const previewUrl = URL.createObjectURL(file);
      sourcePreviewRef.current = previewUrl;
      setSource({
        rgba: data.data,
        width: bitmap.width,
        height: bitmap.height,
        bytes: file.size,
        name: file.name,
        previewUrl,
      });
      setOutcome(null);
      setSmartResult(null);
      setTargetResult(null);
      setErrorMsg(null);
    } finally {
      bitmap.close();
    }
  };

  const parsedTargetKb = useMemo(() => {
    const n = Number(targetKbInput);
    return Number.isFinite(n) && n >= 5 ? n : null;
  }, [targetKbInput]);

  const currentPresetString = useMemo(
    () => encodePresetString(options, parsedTargetKb),
    [options, parsedTargetKb]
  );

  const runEncode = async () => {
    if (!source || busy) return;
    setBusy('encode');
    setErrorMsg(null);
    setTargetResult(null);
    try {
      const res = await getPool().encode(source.rgba, source.width, source.height, options, true);
      setResultOutcome(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Encode failed.');
    } finally {
      setBusy(null);
    }
  };

  const runSmartBest = async () => {
    if (!source || busy) return;
    setBusy('smart');
    setErrorMsg(null);
    setTargetResult(null);
    try {
      const res = await getPool().findSmartBestFormat(
        source.rgba,
        source.width,
        source.height,
        options,
        ssimFloor
      );
      setSmartResult(res);
      setResultOutcome(res.best);
      setOptions((prev) => ({ ...prev, codec: res.bestCodec }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Smart format search failed.');
    } finally {
      setBusy(null);
    }
  };

  const runTargetSearch = async () => {
    if (!source || !parsedTargetKb || busy) return;
    setBusy('target');
    setErrorMsg(null);
    try {
      const res = await getPool().searchTargetSize(
        source.rgba,
        source.width,
        source.height,
        options,
        parsedTargetKb,
        allowDownscale
      );
      setTargetResult(res);
      setResultOutcome(res.outcome);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Target search failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleCopyPreset = async () => {
    try {
      await navigator.clipboard.writeText(currentPresetString);
      setPresetCopied(true);
      setTimeout(() => setPresetCopied(false), 1800);
    } catch {
      setPresetInput(currentPresetString);
    }
  };

  const handleApplyPresetString = () => {
    const decoded = decodePresetString(presetInput);
    if (!decoded) {
      setPresetError(true);
      return;
    }
    setPresetError(false);
    setOptions(decoded.options);
    if (decoded.targetKb) setTargetKbInput(String(decoded.targetKb));
  };

  const downloadOutcome = () => {
    if (!outcome || !source) return;
    const base = source.name.replace(/\.[^.]+$/, '') || 'image';
    const url = URL.createObjectURL(outcome.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${base}-pro.${outcome.ext}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  if (!open) return null;

  const activeSpec = CODEC_SPECS[options.codec];
  const savingsPct = source && outcome ? calcSavingsPct(source.bytes, outcome.bytes) : 0;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/75 p-2 backdrop-blur-md md:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={strings.modalTitle}
    >
      <div className="flex h-full max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--purple-panel)]/60 text-[var(--accent-text)]">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">{strings.modalTitle}</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">{strings.modalSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-0.5">
              <button
                type="button"
                onClick={() => setTab('single')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === 'single'
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {strings.tabSingle}
              </button>
              <button
                type="button"
                onClick={() => setTab('batch')}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  tab === 'batch'
                    ? 'bg-[var(--btn-primary)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {strings.tabBatch}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
              aria-label={strings.closeBtn}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-5">
          <div className="space-y-4">
            <CodecMissingNotice availability={availability} strings={strings} isRtl={isRtl} />

            {/* Shareable Presets Strip */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/65 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">{strings.presetsTitle}</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {BUILTIN_COMPRESS_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setOptions((prev) => ({ ...prev, ...preset.options }));
                        if (preset.targetKb) setTargetKbInput(String(preset.targetKb));
                      }}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
                    >
                      {strings[preset.labelKey]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  dir="ltr"
                  type="text"
                  value={presetInput}
                  onChange={(e) => {
                    setPresetInput(e.target.value);
                    setPresetError(false);
                  }}
                  placeholder={currentPresetString}
                  className="font-mono-tabular min-w-[200px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)]"
                />
                <button
                  type="button"
                  onClick={handleApplyPresetString}
                  disabled={!presetInput.trim()}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  {strings.presetApplyBtn}
                </button>
                <button
                  type="button"
                  onClick={handleCopyPreset}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--btn-primary)]/60 bg-[var(--purple-panel)]/35 px-2.5 py-1.5 text-[11px] font-semibold text-[var(--accent-text)]"
                >
                  {presetCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {presetCopied ? strings.presetCopied : strings.presetCopyBtn}
                </button>
              </div>
              {presetError && <p className="mt-1 text-[11px] text-rose-400">{strings.presetInvalid}</p>}
            </div>

            {tab === 'batch' ? (
              <CompressBatchPanel
                pool={getPool()}
                baseOptions={options}
                defaultTargetKb={parsedTargetKb}
                allowDownscale={allowDownscale}
                strings={strings}
                isRtl={isRtl}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Controls Column */}
                <div className="space-y-4 lg:col-span-5">
                  {/* Codec selector */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/65 p-3.5">
                    <label className="mb-2 block text-xs font-bold text-[var(--text-primary)]">
                      {strings.codecLabel}
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3">
                      {ALL_CODECS.map((id) => {
                        const spec = CODEC_SPECS[id];
                        const active = options.codec === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setOptions((prev) => ({ ...prev, codec: id }))}
                            className={`rounded-lg border px-2 py-2 text-center text-xs font-bold transition ${
                              active
                                ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/55 text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <div>{spec.label}</div>
                            <div dir="ltr" className="font-mono-tabular mt-0.5 text-[10px] font-normal opacity-80">
                              .{spec.ext}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Quality + Effort */}
                    <div className="mt-4 space-y-3">
                      {!options.lossless && (
                        <div>
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="text-[var(--text-secondary)]">{strings.qualityLabel}</span>
                            <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                              {options.quality}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={5}
                            max={100}
                            value={options.quality}
                            onChange={(e) => setOptions((prev) => ({ ...prev, quality: Number(e.target.value) }))}
                            className="w-full accent-[#C209C1]"
                          />
                        </div>
                      )}

                      <div>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="text-[var(--text-secondary)]">{strings.effortLabel}</span>
                          <span dir="ltr" className="font-mono-tabular font-bold text-[var(--text-primary)]">
                            {options.effort}/9
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={9}
                          value={options.effort}
                          onChange={(e) => setOptions((prev) => ({ ...prev, effort: Number(e.target.value) }))}
                          className="w-full accent-[#C209C1]"
                        />
                      </div>

                      {activeSpec.supportsSubsampling && (
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--text-secondary)]">{strings.chromaLabel}</span>
                          <div className="flex gap-1">
                            {(['4:4:4', '4:2:2', '4:2:0'] as ChromaSubsampling[]).map((c) => (
                              <button
                                key={c}
                                type="button"
                                dir="ltr"
                                onClick={() => setOptions((prev) => ({ ...prev, chromaSubsampling: c }))}
                                className={`font-mono-tabular rounded border px-2 py-0.5 text-[11px] font-semibold ${
                                  options.chromaSubsampling === c
                                    ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                                }`}
                              >
                                {c}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2 pt-1 text-xs">
                        {activeSpec.supportsProgressive && (
                          <label className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">{strings.progressiveLabel}</span>
                            <input
                              type="checkbox"
                              checked={options.progressive}
                              onChange={(e) => setOptions((prev) => ({ ...prev, progressive: e.target.checked }))}
                              className="h-4 w-4 accent-[#C209C1]"
                            />
                          </label>
                        )}
                        {activeSpec.supportsLossless && (
                          <label className="flex items-center justify-between gap-2">
                            <span className="text-[var(--text-secondary)]">{strings.losslessLabel}</span>
                            <input
                              type="checkbox"
                              checked={options.lossless}
                              onChange={(e) => setOptions((prev) => ({ ...prev, lossless: e.target.checked }))}
                              className="h-4 w-4 accent-[#C209C1]"
                            />
                          </label>
                        )}
                        {activeSpec.supportsPalette && (
                          <>
                            <label className="flex items-center justify-between gap-2">
                              <span className="text-[var(--text-secondary)]">{strings.pngPaletteLabel}</span>
                              <input
                                type="checkbox"
                                checked={options.pngPalette}
                                onChange={(e) => setOptions((prev) => ({ ...prev, pngPalette: e.target.checked }))}
                                className="h-4 w-4 accent-[#C209C1]"
                              />
                            </label>
                            {options.pngPalette && (
                              <div>
                                <div className="mb-1 flex justify-between text-[11px]">
                                  <span className="text-[var(--text-secondary)]">{strings.pngColorsLabel}</span>
                                  <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                                    {options.pngColors}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={8}
                                  max={256}
                                  step={8}
                                  value={options.pngColors}
                                  onChange={(e) =>
                                    setOptions((prev) => ({ ...prev, pngColors: Number(e.target.value) }))
                                  }
                                  className="w-full accent-[#C209C1]"
                                />
                              </div>
                            )}
                          </>
                        )}
                        <label className="flex items-center justify-between gap-2">
                          <span className="text-[var(--text-secondary)]">{strings.stripMetadataLabel}</span>
                          <input
                            type="checkbox"
                            checked={options.stripMetadata}
                            onChange={(e) => setOptions((prev) => ({ ...prev, stripMetadata: e.target.checked }))}
                            className="h-4 w-4 accent-[#C209C1]"
                          />
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Resize while compressing */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/65 p-3.5">
                    <span className="mb-2 block text-xs font-bold text-[var(--text-primary)]">
                      {strings.resizeTitle}
                    </span>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">{strings.maxWidthLabel}</span>
                        <input
                          dir="ltr"
                          type="number"
                          min={0}
                          max={8192}
                          placeholder={strings.keepOriginalPlaceholder}
                          value={options.maxWidth > 0 ? options.maxWidth : ''}
                          onChange={(e) =>
                            setOptions((prev) => ({
                              ...prev,
                              maxWidth: e.target.value ? Math.max(0, Number(e.target.value)) : 0,
                            }))
                          }
                          className="font-mono-tabular w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--text-secondary)]">{strings.maxHeightLabel}</span>
                        <input
                          dir="ltr"
                          type="number"
                          min={0}
                          max={8192}
                          placeholder={strings.keepOriginalPlaceholder}
                          value={options.maxHeight > 0 ? options.maxHeight : ''}
                          onChange={(e) =>
                            setOptions((prev) => ({
                              ...prev,
                              maxHeight: e.target.value ? Math.max(0, Number(e.target.value)) : 0,
                            }))
                          }
                          className="font-mono-tabular w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                        />
                      </label>
                    </div>
                  </div>

                  {/* Target Size Search */}
                  <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/65 p-3.5">
                    <div className="flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <Target className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                        {strings.targetTitle}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[100, 200, 1024].map((kb) => (
                        <button
                          key={kb}
                          type="button"
                          dir="ltr"
                          onClick={() => setTargetKbInput(String(kb))}
                          className={`font-mono-tabular rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                            targetKbInput === String(kb)
                              ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/50 text-[var(--text-primary)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {kb >= 1024 ? '1 MB' : `${kb} KB`}
                        </button>
                      ))}
                      <input
                        dir="ltr"
                        type="number"
                        min={5}
                        max={20000}
                        placeholder={strings.targetCustomPlaceholder}
                        value={targetKbInput}
                        onChange={(e) => setTargetKbInput(e.target.value)}
                        className="font-mono-tabular w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                    <label className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                      <span>{strings.allowDownscaleLabel}</span>
                      <input
                        type="checkbox"
                        checked={allowDownscale}
                        onChange={(e) => setAllowDownscale(e.target.checked)}
                        className="h-4 w-4 accent-[#C209C1]"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={runTargetSearch}
                      disabled={!source || !parsedTargetKb || Boolean(busy)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--btn-primary)] bg-[var(--purple-panel)]/45 px-3 py-2 text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--purple-panel)] disabled:opacity-50"
                    >
                      {busy === 'target' ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Target className="h-3.5 w-3.5" />
                      )}
                      {strings.targetSearchBtn}
                    </button>
                  </div>
                </div>

                {/* Preview & Results Column */}
                <div className="space-y-4 lg:col-span-7">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleLoadLocalFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/65 p-3.5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                      >
                        <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                        {strings.uploadSingleBtn}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={runEncode}
                          disabled={!source || Boolean(busy)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-4 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          {busy === 'encode' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          {busy === 'encode' ? strings.compressing : strings.compressBtn}
                        </button>
                        <button
                          type="button"
                          onClick={runSmartBest}
                          disabled={!source || Boolean(busy)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-50"
                        >
                          {busy === 'smart' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {strings.smartBestBtn}
                        </button>
                      </div>
                    </div>

                    {/* SSIM floor slider */}
                    <div className="mb-3 flex items-center gap-3 text-[11px]">
                      <span className="text-[var(--text-secondary)]">{strings.ssimFloorLabel}:</span>
                      <input
                        type="range"
                        min={0.8}
                        max={0.99}
                        step={0.01}
                        value={ssimFloor}
                        onChange={(e) => setSsimFloor(Number(e.target.value))}
                        className="w-32 accent-[#C209C1]"
                      />
                      <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                        {ssimFloor.toFixed(2)}
                      </span>
                    </div>

                    {errorMsg && (
                      <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                        {errorMsg}
                      </div>
                    )}

                    {/* Preview stage */}
                    {!source ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--border-subtle)] py-14 text-center">
                        <Upload className="h-8 w-8 text-[var(--accent-text)]" />
                        <p className="mt-2 text-xs text-[var(--text-secondary)]">{strings.dropHint}</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/20 p-2">
                            <div className="mb-1.5 flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-[var(--text-primary)]">{strings.beforeLabel}</span>
                              <span dir="ltr" className="font-mono-tabular text-[var(--text-secondary)]">
                                {formatBytesLtr(source.bytes)} · {source.width}×{source.height}
                              </span>
                            </div>
                            <img
                              src={source.previewUrl}
                              alt={strings.beforeLabel}
                              className="mx-auto max-h-56 w-full rounded-lg object-contain"
                            />
                          </div>

                          <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-black/20 p-2">
                            <div className="mb-1.5 flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-[var(--text-primary)]">{strings.afterLabel}</span>
                              {outcome ? (
                                <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                                  {formatBytesLtr(outcome.bytes)} · {outcome.width}×{outcome.height}
                                </span>
                              ) : (
                                <span className="text-[var(--text-secondary)]">—</span>
                              )}
                            </div>
                            {afterUrl ? (
                              <img
                                src={afterUrl}
                                alt={strings.afterLabel}
                                className="mx-auto max-h-56 w-full rounded-lg object-contain"
                              />
                            ) : (
                              <div className="flex h-44 items-center justify-center text-xs text-[var(--text-secondary)]">
                                {strings.compressBtn}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Outcome KPI strip */}
                        {outcome && (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-center">
                                <div className="text-[10px] text-[var(--text-secondary)]">{strings.savingsLabel}</div>
                                <div
                                  dir="ltr"
                                  className={`font-mono-tabular mt-0.5 text-sm font-bold ${
                                    savingsPct >= 0 ? 'text-emerald-400' : 'text-amber-400'
                                  }`}
                                >
                                  {savingsPct >= 0 ? `-${savingsPct}%` : `+${Math.abs(savingsPct)}%`}
                                </div>
                              </div>
                              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-center">
                                <div className="text-[10px] text-[var(--text-secondary)]">SSIM</div>
                                <div dir="ltr" className="font-mono-tabular mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                                  {outcome.metrics ? outcome.metrics.ssim.toFixed(4) : '—'}
                                </div>
                              </div>
                              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-center">
                                <div className="text-[10px] text-[var(--text-secondary)]">PSNR</div>
                                <div dir="ltr" className="font-mono-tabular mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                                  {outcome.metrics ? `${outcome.metrics.psnrDb.toFixed(1)} dB` : '—'}
                                </div>
                              </div>
                              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-center">
                                <div className="text-[10px] text-[var(--text-secondary)]">{strings.codecLabel}</div>
                                <div className="mt-0.5 text-xs font-bold text-[var(--accent-text)]">
                                  {CODEC_SPECS[outcome.codec].label}
                                </div>
                              </div>
                            </div>

                            {targetResult && (
                              <div
                                className={`rounded-lg border px-3 py-2 text-xs ${
                                  targetResult.metTarget
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                                }`}
                              >
                                <strong>{targetResult.metTarget ? strings.targetMet : strings.targetClosest}:</strong>{' '}
                                <span dir="ltr" className="font-mono-tabular">
                                  {formatBytesLtr(targetResult.achievedBytes)} / {formatBytesLtr(targetResult.targetBytes)} · Q{targetResult.qualityUsed}
                                </span>{' '}
                                ({targetResult.iterations} {strings.targetIterations})
                              </div>
                            )}

                            {outcome.warning && (
                              <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
                                {outcome.warning}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={downloadOutcome}
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--btn-primary)] px-4 py-2 text-xs font-bold text-white hover:opacity-90"
                              >
                                <Download className="h-4 w-4" />
                                {strings.downloadBtn}{' '}
                                <span dir="ltr" className="font-mono-tabular opacity-90">
                                  ({formatBytesLtr(outcome.bytes)})
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setCompareOpen(true)}
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent-text)]"
                              >
                                <Maximize2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                                {strings.compareBtn}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Smart Best Format table */}
                  {smartResult && (
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)]/65 p-3.5">
                      <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--text-primary)]">
                        <span>{strings.smartBestTitle}</span>
                        <span dir="ltr" className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                          SSIM ≥ {smartResult.qualityFloor.toFixed(2)}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {smartResult.candidates.map((cand) => {
                          const isBest = cand.codec === smartResult.bestCodec;
                          const candPct = source ? calcSavingsPct(source.bytes, cand.bytes) : 0;
                          return (
                            <button
                              key={cand.codec}
                              type="button"
                              onClick={() => {
                                setResultOutcome(cand.outcome);
                                setOptions((prev) => ({ ...prev, codec: cand.codec }));
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                                isBest
                                  ? 'border-emerald-500/50 bg-emerald-500/10'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-text)]'
                              }`}
                            >
                              <span className="flex items-center gap-2 font-bold text-[var(--text-primary)]">
                                {CODEC_SPECS[cand.codec].label}
                                {isBest && (
                                  <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[10px] text-emerald-300">
                                    {strings.bestPickBadge}
                                  </span>
                                )}
                              </span>
                              <span className="flex items-center gap-3 text-[11px]">
                                <span dir="ltr" className="font-mono-tabular font-bold text-[var(--accent-text)]">
                                  {formatBytesLtr(cand.bytes)}
                                </span>
                                <span dir="ltr" className="font-mono-tabular text-[var(--text-secondary)]">
                                  {candPct >= 0 ? `-${candPct}%` : `+${Math.abs(candPct)}%`}
                                </span>
                                <span dir="ltr" className="font-mono-tabular text-[var(--text-primary)]">
                                  SSIM {cand.ssim.toFixed(4)}
                                </span>
                                <span className={cand.passedFloor ? 'text-emerald-400' : 'text-amber-400'}>
                                  {cand.passedFloor ? strings.passedFloor : strings.belowFloor}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {source && outcome && afterUrl && (
        <SyncedCompareModal
          open={compareOpen}
          onClose={() => setCompareOpen(false)}
          beforeUrl={source.previewUrl}
          afterUrl={afterUrl}
          originalBytes={source.bytes}
          outcome={outcome}
          strings={strings}
          isRtl={isRtl}
        />
      )}
    </div>
  );
};
