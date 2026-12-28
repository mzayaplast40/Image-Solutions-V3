import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Type, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { FONT_INSPECTOR_UI } from '../../i18n/stage4ToolsStrings.ts';
import {
  arrayBufferToBase64,
  buildFontFaceCss,
  parseFontMetadata,
  type FontMetadata,
} from '../../lib/fontInspectorEngine.ts';
import { textToDataFile } from '../../lib/workflowHandoff.ts';
import { WorkflowHandoffBar } from './WorkflowHandoffBar.tsx';
import { isRtlLanguage } from '../../i18n/languages.ts';

const PREVIEW_PRESETS = {
  arabic: 'حلول الصور — منصة أدوات سريعة واحترافية تعمل محلياً بالكامل ٢٠٢٦',
  english: 'Image Solutions — Fast, crisp, 100% browser-local web typography studio.',
  mixed: 'Font Studio خطوط الويب 2026 — TTF / OTF / WOFF / WOFF2 @font-face',
  numbers: '0123456789  ٠١٢٣٤٥٦٧٨٩  $€£¥ % & @ # + - = ( ) [ ] { }',
  pangram: 'The quick brown fox jumps over the lazy dog — أبجد هوز حطي كلمن سعفص قرشت',
} as const;

const GLYPH_SPECIMEN =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ\nabcdefghijklmnopqrstuvwxyz\n0123456789 !@#$%^&*()-+=?/\nأ ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي';

export function FontInspectorWorkbench() {
  const { lang } = useApp();
  const ui = FONT_INSPECTOR_UI[lang] ?? FONT_INSPECTOR_UI.en;
  const isRtl = isRtlLanguage(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [meta, setMeta] = useState<FontMetadata | null>(null);
  const [loadedFamily, setLoadedFamily] = useState<string | null>(null);
  const [rawBuffer, setRawBuffer] = useState<ArrayBuffer | null>(null);
  const [previewText, setPreviewText] = useState<string>(
    isRtl ? PREVIEW_PRESETS.arabic : PREVIEW_PRESETS.english
  );
  const [fontSize, setFontSize] = useState<number>(36);
  const [lineHeight, setLineHeight] = useState<number>(1.45);
  const [letterSpacing, setLetterSpacing] = useState<number>(0);
  const [fontWeight, setFontWeight] = useState<number>(400);
  const [isItalic, setIsItalic] = useState<boolean>(false);
  const [previewRtl, setPreviewRtl] = useState<boolean>(isRtl);
  const [baseUrl, setBaseUrl] = useState<string>('/fonts/');
  const [inlineBase64, setInlineBase64] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const loadedFaceRef = useRef<FontFace | null>(null);

  useEffect(() => {
    return () => {
      if (loadedFaceRef.current) {
        try {
          document.fonts.delete(loadedFaceRef.current);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const handleFontFile = async (file?: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseFontMetadata(file.name, buffer);
      const uniqueFamily = `InspectedFont_${Date.now()}`;
      const face = new FontFace(uniqueFamily, buffer.slice(0));
      const loaded = await face.load();

      if (loadedFaceRef.current) {
        try {
          document.fonts.delete(loadedFaceRef.current);
        } catch {
          // ignore
        }
      }
      document.fonts.add(loaded);
      loadedFaceRef.current = loaded;

      setMeta(parsed);
      setRawBuffer(buffer);
      setLoadedFamily(uniqueFamily);
      if (parsed.weightClass && parsed.weightClass >= 100 && parsed.weightClass <= 900) {
        setFontWeight(Math.round(parsed.weightClass / 100) * 100);
      }
      setIsItalic(parsed.isItalic);
    } catch (err) {
      setErrorMsg(`${ui.errorPrefix}${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const cssSnippet = useMemo(() => {
    if (!meta) return '';
    let dataUri: string | undefined;
    if (inlineBase64 && rawBuffer) {
      const mimeMap: Record<FontMetadata['format'], string> = {
        WOFF2: 'font/woff2',
        WOFF: 'font/woff',
        OTF: 'font/otf',
        TTF: 'font/ttf',
        Unknown: 'font/ttf',
      };
      dataUri = `data:${mimeMap[meta.format]};base64,${arrayBufferToBase64(rawBuffer)}`;
    }
    return buildFontFaceCss({
      familyName: meta.familyName,
      fileName: meta.fileName,
      cssFormatHint: meta.cssFormatHint,
      weight: fontWeight,
      style: isItalic ? 'italic' : 'normal',
      display: 'swap',
      baseUrl,
      dataUri,
    });
  }, [meta, rawBuffer, inlineBase64, fontWeight, isItalic, baseUrl]);

  const copyCss = async () => {
    if (!cssSnippet) return;
    await navigator.clipboard.writeText(cssSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const downloadCss = () => {
    if (!cssSnippet || !meta) return;
    const blob = new Blob([cssSnippet], { type: 'text/css;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.familyName.replace(/\s+/g, '-').toLowerCase()}.css`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatBytes = (bytes: number) =>
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
      : `${(bytes / 1024).toFixed(1)} KB`;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFontFile(e.dataTransfer.files?.[0]);
        }}
        className="rounded-2xl border-2 border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-3"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          className="hidden"
          onChange={(e) => void handleFontFile(e.target.files?.[0])}
        />
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--purple-panel)] text-[var(--accent-text)]">
          <Type className="h-6 w-6" />
        </div>
        <h3 className="text-base font-extrabold text-[var(--text-primary)]">{ui.heading}</h3>
        <p className="mx-auto max-w-xl text-xs sm:text-sm text-[var(--text-secondary)]">
          {ui.subheading}
        </p>
        <div className="pt-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--btn-primary)] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:opacity-95 transition cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            <span>{ui.uploadBtn}</span>
          </button>
        </div>
        <p className="text-[11px] text-[var(--text-secondary)]">{ui.dropHint}</p>
        {meta && (
          <p className="text-xs font-bold text-emerald-500">
            {ui.loadedStatus} {meta.fullName} ({meta.format} · {formatBytes(meta.fileSizeBytes)})
          </p>
        )}
        {errorMsg && <p className="text-xs font-bold text-rose-500">{errorMsg}</p>}
      </div>

      {/* Live Preview Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div>
            <div className="flex justify-between text-xs font-bold text-[var(--text-secondary)] mb-1">
              <span>{ui.fontSize}</span>
              <span className="font-mono text-[var(--text-primary)]">{fontSize}px</span>
            </div>
            <input
              type="range"
              min={14}
              max={96}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-bold text-[var(--text-secondary)] mb-1">
              <span>{ui.lineHeight}</span>
              <span className="font-mono text-[var(--text-primary)]">{lineHeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.9}
              max={2.4}
              step={0.05}
              value={lineHeight}
              onChange={(e) => setLineHeight(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </div>
          <div>
            <div className="flex justify-between text-xs font-bold text-[var(--text-secondary)] mb-1">
              <span>{ui.letterSpacing}</span>
              <span className="font-mono text-[var(--text-primary)]">{letterSpacing}px</span>
            </div>
            <input
              type="range"
              min={-3}
              max={12}
              step={0.5}
              value={letterSpacing}
              onChange={(e) => setLetterSpacing(Number(e.target.value))}
              className="w-full accent-[var(--btn-primary)]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1.5">
              {ui.fontWeight}
            </label>
            <select
              value={fontWeight}
              onChange={(e) => setFontWeight(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              {[100, 200, 300, 400, 500, 600, 700, 800, 900].map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isItalic}
                onChange={(e) => setIsItalic(e.target.checked)}
                className="accent-[var(--btn-primary)]"
              />
              <span>{ui.italicToggle}</span>
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={previewRtl}
                onChange={(e) => setPreviewRtl(e.target.checked)}
                className="accent-[var(--btn-primary)]"
              />
              <span>{ui.rtlToggle}</span>
            </label>
          </div>

          {/* Metadata Card */}
          {meta && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 space-y-2 text-xs">
              <h4 className="font-bold text-[var(--accent-text)]">{ui.metadataTitle}</h4>
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-2">
                <span className="text-[var(--text-secondary)]">Family</span>
                <span className="font-semibold text-[var(--text-primary)] truncate">{meta.familyName}</span>
                <span className="text-[var(--text-secondary)]">Subfamily</span>
                <span className="font-semibold text-[var(--text-primary)]">{meta.subfamily}</span>
                <span className="text-[var(--text-secondary)]">Format</span>
                <span className="font-mono font-bold text-[var(--text-primary)]">{meta.format}</span>
                <span className="text-[var(--text-secondary)]">Size</span>
                <span className="font-mono text-[var(--text-primary)]">{formatBytes(meta.fileSizeBytes)}</span>
                {meta.numGlyphs !== null && (
                  <>
                    <span className="text-[var(--text-secondary)]">Glyphs</span>
                    <span className="font-mono text-[var(--text-primary)]">{meta.numGlyphs}</span>
                  </>
                )}
                {meta.unitsPerEm !== null && (
                  <>
                    <span className="text-[var(--text-secondary)]">Units/Em</span>
                    <span className="font-mono text-[var(--text-primary)]">{meta.unitsPerEm}</span>
                  </>
                )}
                <span className="text-[var(--text-secondary)]">Version</span>
                <span className="truncate text-[var(--text-primary)]">{meta.version}</span>
              </div>
              {meta.tables.length > 0 && (
                <div className="pt-1 border-t border-[var(--border-subtle)] text-[10px] font-mono text-[var(--text-secondary)]">
                  SFNT: {meta.tables.join(', ')}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[var(--text-secondary)]">
                {ui.previewTextLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(PREVIEW_PRESETS) as Array<keyof typeof PREVIEW_PRESETS>).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setPreviewText(PREVIEW_PRESETS[key]);
                      setPreviewRtl(key === 'arabic');
                    }}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--btn-primary)] cursor-pointer"
                  >
                    {ui.presets[key]}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              dir={previewRtl ? 'rtl' : 'ltr'}
              rows={4}
              value={previewText}
              onChange={(e) => setPreviewText(e.target.value)}
              style={{
                fontFamily: loadedFamily ? `'${loadedFamily}', sans-serif` : undefined,
                fontSize: `${fontSize}px`,
                lineHeight,
                letterSpacing: `${letterSpacing}px`,
                fontWeight,
                fontStyle: isItalic ? 'italic' : 'normal',
              }}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-[var(--text-primary)] focus:border-[var(--btn-primary)] focus:outline-none"
            />
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2.5">
            <h4 className="text-xs font-bold text-[var(--text-secondary)]">
              {ui.glyphSampleTitle}
            </h4>
            <pre
              style={{
                fontFamily: loadedFamily ? `'${loadedFamily}', sans-serif` : undefined,
                fontWeight,
                fontStyle: isItalic ? 'italic' : 'normal',
              }}
              className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-4 text-lg leading-relaxed text-[var(--text-primary)] whitespace-pre-wrap"
            >
              {GLYPH_SPECIMEN}
            </pre>
          </div>

          {meta && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[var(--accent-text)]">{ui.cssTitle}</h4>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyCss()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--btn-primary)] px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? ui.copied : ui.copyCss}</span>
                  </button>
                  <button
                    type="button"
                    onClick={downloadCss}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{ui.downloadCss}</span>
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] flex-1 min-w-[200px]">
                  <span className="shrink-0">{ui.baseUrlLabel}</span>
                  <input
                    type="text"
                    value={baseUrl}
                    disabled={inlineBase64}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-mono text-[var(--text-primary)] disabled:opacity-50"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inlineBase64}
                    onChange={(e) => setInlineBase64(e.target.checked)}
                    className="accent-[var(--btn-primary)]"
                  />
                  <span>{ui.inlineBase64}</span>
                </label>
              </div>

              <pre
                dir="ltr"
                className="max-h-56 overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3.5 text-[11px] font-mono text-[var(--text-primary)]"
              >
                {cssSnippet}
              </pre>

              <WorkflowHandoffBar
                kind="data"
                getFiles={() => [
                  textToDataFile(
                    cssSnippet,
                    `${meta.familyName.replace(/\s+/g, '-').toLowerCase()}.css`,
                    'text/css;charset=utf-8'
                  ),
                ]}
                sourceLabel={ui.heading}
              />
            </div>
          )}

          <p className="text-[11px] text-[var(--text-secondary)]">{ui.localNote}</p>
        </div>
      </div>
    </div>
  );
}
