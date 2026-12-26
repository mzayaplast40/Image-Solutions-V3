import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  Minimize2,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  CODE_SAMPLES,
  detectCodeLanguage,
  processCode,
  type CodeIndent,
  type CodeLang,
} from '../../lib/codeFormatterEngine.ts';

const LANG_OPTIONS: Array<{ id: CodeLang; label: string; ext: string; mime: string }> = [
  { id: 'json', label: 'JSON', ext: 'json', mime: 'application/json;charset=utf-8' },
  { id: 'html', label: 'HTML', ext: 'html', mime: 'text/html;charset=utf-8' },
  { id: 'css', label: 'CSS', ext: 'css', mime: 'text/css;charset=utf-8' },
  { id: 'xml', label: 'XML', ext: 'xml', mime: 'application/xml;charset=utf-8' },
];

export function CodeFormatterMinifierWorkbench() {
  const { t } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [codeLang, setCodeLang] = useState<CodeLang>('json');
  const [mode, setMode] = useState<'beautify' | 'minify'>('beautify');
  const [indent, setIndent] = useState<CodeIndent>('2');
  const [input, setInput] = useState<string>(CODE_SAMPLES.json);
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () => processCode(input, codeLang, mode, indent),
    [input, codeLang, mode, indent]
  );

  const langMeta = LANG_OPTIONS.find((l) => l.id === codeLang) ?? LANG_OPTIONS[0];
  const inputLines = input ? input.split(/\r?\n/).length : 0;
  const outputLines = result.output ? result.output.split(/\r?\n/).length : 0;

  const handleLoadSample = (nextLang = codeLang) => {
    setCodeLang(nextLang);
    setInput(CODE_SAMPLES[nextLang]);
  };

  const handleAutoDetect = () => {
    setCodeLang(detectCodeLanguage(input));
  };

  const handleFileUpload = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setInput(content);
      const ext = file.name.split('.').pop()?.toLowerCase();
      if (ext === 'json' || ext === 'html' || ext === 'css' || ext === 'xml') {
        setCodeLang(ext);
      } else {
        setCodeLang(detectCodeLanguage(content));
      }
    };
    reader.readAsText(file);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(result.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([result.output], { type: langMeta.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `formatted-${mode}.${langMeta.ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
            {LANG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCodeLang(opt.id)}
                className={`rounded-lg px-3 py-1.5 font-mono-tabular text-xs font-bold cursor-pointer ${
                  codeLang === opt.id ? 'brand-gradient text-white' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAutoDetect}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
          >
            <Wand2 className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t('كشف تلقائي', 'Auto Detect')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleLoadSample()}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-text)] cursor-pointer hover:bg-[var(--bg-elevated)]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t('مثال جاهز', 'Sample')}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
            <button
              type="button"
              onClick={() => setMode('beautify')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                mode === 'beautify' ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{t('تنسيق Beautify', 'Beautify')}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('minify')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                mode === 'minify' ? 'bg-[var(--purple-panel)] text-[var(--accent-text)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>{t('ضغط Minify', 'Minify')}</span>
            </button>
          </div>

          {mode === 'beautify' && (
            <select
              value={indent}
              onChange={(e) => setIndent(e.target.value as CodeIndent)}
              aria-label={t('المسافة البادئة', 'Indentation')}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="2">{t('مسافتان (2)', '2 Spaces')}</option>
              <option value="4">{t('4 مسافات', '4 Spaces')}</option>
              <option value="tab">Tab</option>
            </select>
          )}
        </div>
      </div>

      {/* Live Syntax Diagnostic & Byte Savings Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
        <div className="flex items-center gap-2">
          {result.diagnostic.valid ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <span className="font-bold text-emerald-500">
                {t(`الكود سليم (${langMeta.label})`, `Valid ${langMeta.label} Syntax`)}
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
              <span className="font-bold text-rose-500">
                {result.diagnostic.line
                  ? t(`خطأ في السطر ${result.diagnostic.line}: `, `Error on line ${result.diagnostic.line}: `)
                  : t('خطأ نحوي: ', 'Syntax Error: ')}
                <span className="font-normal text-[var(--text-primary)]">{result.diagnostic.message}</span>
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono-tabular">
          <span className="text-[var(--text-secondary)]">
            {t('المدخل:', 'In:')} <strong className="text-[var(--text-primary)]">{result.inputBytes} B</strong>
          </span>
          <span className="text-[var(--text-secondary)]">
            {t('المخرج:', 'Out:')} <strong className="text-[var(--text-primary)]">{result.outputBytes} B</strong>
          </span>
          <span
            className={`font-bold ${
              result.savedBytes > 0
                ? 'text-emerald-500'
                : result.savedBytes < 0
                  ? 'text-amber-500'
                  : 'text-[var(--text-secondary)]'
            }`}
          >
            {result.savedBytes >= 0
              ? t(
                  `توفير ${result.savedBytes} بايت (${result.savedPercent}%)`,
                  `Saved ${result.savedBytes} B (${result.savedPercent}%)`
                )
              : t(
                  `+${Math.abs(result.savedBytes)} بايت (${Math.abs(result.savedPercent)}% تنسيق)`,
                  `+${Math.abs(result.savedBytes)} B (${Math.abs(result.savedPercent)}% formatted)`
                )}
          </span>
        </div>
      </div>

      {/* Dual-Pane Editor */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Input Pane */}
        <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              {t('كود الإدخال', 'Input Code')} · <span className="font-mono-tabular text-[var(--text-secondary)]">{inputLines} lines</span>
            </span>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.html,.htm,.css,.xml,.txt"
                className="hidden"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
              >
                <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span>{t('رفع ملف', 'Upload')}</span>
              </button>
              <button
                type="button"
                onClick={() => setInput('')}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] p-1 text-rose-500 cursor-pointer hover:bg-rose-500/10"
                title={t('مسح', 'Clear')}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <textarea
            dir="ltr"
            spellCheck={false}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('الصق كود JSON أو HTML أو CSS أو XML هنا...', 'Paste JSON, HTML, CSS, or XML code here...')}
            className="min-h-[420px] w-full flex-1 resize-y bg-[#0b0d14] p-4 font-mono-tabular text-[12px] leading-relaxed text-slate-100 focus:outline-none"
          />
        </div>

        {/* Output Pane */}
        <div className="flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
            <span className="font-bold text-[var(--text-primary)]">
              {t('النتيجة', 'Output')} · <span className="font-mono-tabular text-[var(--text-secondary)]">{outputLines} lines</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setInput(result.output)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
                title={t('استخدام المخرج كمدخل', 'Move Output to Input')}
              >
                <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                <span className="hidden sm:inline">{t('إرجاع للإدخال', 'To Input')}</span>
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 text-[var(--accent-text)]" />}
                <span>{copied ? t('تم!', 'Copied!') : t('نسخ', 'Copy')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1 rounded-lg brand-gradient px-3 py-1 text-[11px] font-bold text-white cursor-pointer hover:opacity-95"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.{langMeta.ext}</span>
              </button>
            </div>
          </div>
          <textarea
            dir="ltr"
            readOnly
            spellCheck={false}
            value={result.output}
            className="min-h-[420px] w-full flex-1 resize-y bg-[#0b0d14] p-4 font-mono-tabular text-[12px] leading-relaxed text-emerald-300 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
