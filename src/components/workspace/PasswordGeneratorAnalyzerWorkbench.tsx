import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  analyzePasswordDeep,
  computeLocalHashes,
  generateAdvancedPassphrase,
  generateAdvancedPassword,
  generateCryptoPin,
  generateRandomSaltHex,
  generateSecurityBatch,
  type AdvancedPassphraseOptions,
  type AdvancedPasswordOptions,
  type LocalHashBundle,
  type PassphraseCase,
  type PinOptions,
  type SecurityGenMode,
} from '../../lib/passwordSecurityEngine.ts';

function downloadTextFile(text: string, fileName: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1600);
}

const DEFAULT_PW_OPTS: AdvancedPasswordOptions = {
  length: 20,
  includeUppercase: true,
  includeLowercase: true,
  includeNumbers: true,
  includeSymbols: true,
  customSymbols: '!@#$%^&*()-_=+[]{}',
  excludeSimilar: true,
  avoidAmbiguousSymbols: false,
};

const DEFAULT_PP_OPTS: AdvancedPassphraseOptions = {
  wordCount: 5,
  separator: '-',
  wordCase: 'title',
  includeNumber: true,
  includeSymbol: true,
};

const DEFAULT_PIN_OPTS: PinOptions = {
  length: 6,
  avoidSequential: true,
};

export function PasswordGeneratorAnalyzerWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';

  const [mode, setMode] = useState<SecurityGenMode>('password');
  const [pwOpts, setPwOpts] = useState<AdvancedPasswordOptions>(DEFAULT_PW_OPTS);
  const [ppOpts, setPpOpts] = useState<AdvancedPassphraseOptions>(DEFAULT_PP_OPTS);
  const [pinOpts, setPinOpts] = useState<PinOptions>(DEFAULT_PIN_OPTS);
  const [batchCount, setBatchCount] = useState<number>(1);
  const [showPlain, setShowPlain] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [value, setValue] = useState<string>(() => generateAdvancedPassword(DEFAULT_PW_OPTS));
  const [batchList, setBatchList] = useState<string[]>([]);
  const [saltHex, setSaltHex] = useState<string>(() => generateRandomSaltHex(16));
  const [hashes, setHashes] = useState<LocalHashBundle | null>(null);

  const analysis = useMemo(() => analyzePasswordDeep(value), [value]);

  const regenerate = (
    nextMode = mode,
    nextPw = pwOpts,
    nextPp = ppOpts,
    nextPin = pinOpts,
    nextBatch = batchCount
  ) => {
    try {
      const first =
        nextMode === 'passphrase'
          ? generateAdvancedPassphrase(nextPp)
          : nextMode === 'pin'
            ? generateCryptoPin(nextPin)
            : generateAdvancedPassword(nextPw);
      setValue(first);
      if (nextBatch > 1) {
        setBatchList(generateSecurityBatch(nextBatch, nextMode, nextPw, nextPp, nextPin));
      } else {
        setBatchList([]);
      }
    } catch {
      // Keep last valid value if user disables all character sets
    }
  };

  useEffect(() => {
    let active = true;
    if (!value) {
      setHashes(null);
      return;
    }
    computeLocalHashes(value, saltHex)
      .then((bundle) => {
        if (active) setHashes(bundle);
      })
      .catch(() => {
        if (active) setHashes(null);
      });
    return () => {
      active = false;
    };
  }, [value, saltHex]);

  const handleCopy = async (key: string, text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const canUncheckType = (field: 'includeUppercase' | 'includeLowercase' | 'includeNumbers' | 'includeSymbols') => {
    const activeCount = [
      pwOpts.includeUppercase,
      pwOpts.includeLowercase,
      pwOpts.includeNumbers,
      pwOpts.includeSymbols,
    ].filter(Boolean).length;
    return !pwOpts[field] || activeCount > 1;
  };

  const strengthColor =
    analysis.tier === 'very-strong'
      ? 'bg-emerald-500'
      : analysis.tier === 'strong'
        ? 'bg-sky-500'
        : analysis.tier === 'medium'
          ? 'bg-amber-500'
          : 'bg-rose-500';

  const strengthTextColor =
    analysis.tier === 'very-strong'
      ? 'text-emerald-600 dark:text-emerald-400'
      : analysis.tier === 'strong'
        ? 'text-sky-600 dark:text-sky-400'
        : analysis.tier === 'medium'
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-rose-600 dark:text-rose-400';

  return (
    <div className="space-y-5">
      {/* Privacy Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            {t(
              'توليد وفحص وتشفير محلي 100% عبر Web Crypto API — لا يغادر أي حرف متصفحك أبداً.',
              '100% local generation, analysis & SHA hashing via Web Crypto API — nothing ever leaves your browser.'
            )}
          </span>
        </div>
        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold">
          CSPRNG
        </span>
      </div>

      {/* Main Output / Input Analyzer Card */}
      <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
            {(
              [
                ['password', t('كلمة مرور عشوائية', 'Random Password')],
                ['passphrase', t('عبارة مرور (Passphrase)', 'Passphrase')],
                ['pin', t('رمز PIN', 'Crypto PIN')],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  regenerate(m);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  mode === m
                    ? 'brand-gradient text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => regenerate()}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            <span>{t('توليد جديد', 'Regenerate')}</span>
          </button>
        </div>

        {/* Editable Field */}
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <input
              type={showPlain ? 'text' : 'password'}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              dir="ltr"
              placeholder={t('اكتب أو الصق أي كلمة مرور لفحص قوتها...', 'Type or paste any password to analyze...')}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] py-3 ps-4 pe-11 font-mono text-base font-bold tracking-wide text-[var(--text-primary)] outline-none focus:border-[var(--accent-text)]"
              autoComplete="off"
              spellCheck={false}
            />
            <button
              type="button"
              onClick={() => setShowPlain((v) => !v)}
              className="absolute top-1/2 -translate-y-1/2 end-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              title={showPlain ? t('إخفاء', 'Hide') : t('إظهار', 'Show')}
            >
              {showPlain ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleCopy('main', value)}
            className="brand-gradient inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-xs font-bold text-white cursor-pointer"
          >
            {copiedKey === 'main' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span>{copiedKey === 'main' ? t('تم النسخ!', 'Copied!') : t('نسخ', 'Copy')}</span>
          </button>
        </div>

        {/* Live Strength Meter */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className={`h-4 w-4 ${strengthTextColor}`} />
              <span className={`font-extrabold ${strengthTextColor}`}>
                {isAr ? analysis.labelAr : analysis.labelEn}
              </span>
              <span className="font-mono-tabular text-[var(--text-secondary)]">
                ({analysis.score}/100)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[11px] text-[var(--text-secondary)]">
              <span>
                {t('الإنتروبيا:', 'Entropy:')}{' '}
                <strong className="text-[var(--text-primary)]">{analysis.entropyBits} bits</strong>
              </span>
              <span>
                {t('شانون:', 'Shannon:')}{' '}
                <strong className="text-[var(--text-primary)]">{analysis.composition.shannonTotalBits} bits</strong>
              </span>
              <span>
                {t('الطول:', 'Len:')}{' '}
                <strong className="text-[var(--text-primary)]">{analysis.composition.length}</strong>
              </span>
            </div>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-page)]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${strengthColor}`}
              style={{ width: `${Math.max(4, analysis.score)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Controls + Crack Scenarios Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Options Panel */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h3 className="flex items-center gap-2 text-xs font-extrabold text-[var(--text-primary)]">
            <KeyRound className="h-4 w-4 text-[var(--accent-text)]" />
            <span>{t('إعدادات التوليد', 'Generator Options')}</span>
          </h3>

          {mode === 'password' && (
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">{t('طول كلمة المرور', 'Password Length')}</span>
                  <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{pwOpts.length}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={128}
                  value={pwOpts.length}
                  onChange={(e) => {
                    const next = { ...pwOpts, length: Number(e.target.value) };
                    setPwOpts(next);
                    regenerate('password', next);
                  }}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['includeUppercase', t('أحرف كبيرة (A–Z)', 'Uppercase (A–Z)')],
                    ['includeLowercase', t('أحرف صغيرة (a–z)', 'Lowercase (a–z)')],
                    ['includeNumbers', t('أرقام (0–9)', 'Numbers (0–9)')],
                    ['includeSymbols', t('رموز خاصة (!@#)', 'Symbols (!@#)')],
                  ] as const
                ).map(([field, label]) => (
                  <label
                    key={field}
                    className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={pwOpts[field]}
                      disabled={!canUncheckType(field)}
                      onChange={(e) => {
                        const next = { ...pwOpts, [field]: e.target.checked };
                        setPwOpts(next);
                        regenerate('password', next);
                      }}
                    />
                    <span className="font-medium text-[var(--text-primary)]">{label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                <label className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwOpts.excludeSimilar}
                    onChange={(e) => {
                      const next = { ...pwOpts, excludeSimilar: e.target.checked };
                      setPwOpts(next);
                      regenerate('password', next);
                    }}
                  />
                  <span className="text-[var(--text-primary)]">
                    {t('استبعاد المتشابهة (0O1lI)', 'Exclude similar (0O1lI)')}
                  </span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pwOpts.avoidAmbiguousSymbols}
                    onChange={(e) => {
                      const next = { ...pwOpts, avoidAmbiguousSymbols: e.target.checked };
                      setPwOpts(next);
                      regenerate('password', next);
                    }}
                  />
                  <span className="text-[var(--text-primary)]">
                    {t('رموز بسيطة فقط (!@#$%^&*)', 'Simple symbols only')}
                  </span>
                </label>
              </div>
            </div>
          )}

          {mode === 'passphrase' && (
            <div className="space-y-3 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-[var(--text-secondary)]">{t('عدد الكلمات', 'Word Count')}</span>
                  <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{ppOpts.wordCount}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={10}
                  value={ppOpts.wordCount}
                  onChange={(e) => {
                    const next = { ...ppOpts, wordCount: Number(e.target.value) };
                    setPpOpts(next);
                    regenerate('passphrase', pwOpts, next);
                  }}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{t('الفاصل', 'Separator')}</span>
                  <select
                    value={ppOpts.separator}
                    onChange={(e) => {
                      const next = { ...ppOpts, separator: e.target.value };
                      setPpOpts(next);
                      regenerate('passphrase', pwOpts, next);
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-[var(--text-primary)]"
                  >
                    <option value="-">- ({t('شرطة', 'Dash')})</option>
                    <option value="_">_ ({t('شرطة سفلية', 'Underscore')})</option>
                    <option value=".">. ({t('نقطة', 'Dot')})</option>
                    <option value=" ">({t('مسافة', 'Space')})</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">{t('حالة الأحرف', 'Word Case')}</span>
                  <select
                    value={ppOpts.wordCase}
                    onChange={(e) => {
                      const next = { ...ppOpts, wordCase: e.target.value as PassphraseCase };
                      setPpOpts(next);
                      regenerate('passphrase', pwOpts, next);
                    }}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-[var(--text-primary)]"
                  >
                    <option value="title">Title Case</option>
                    <option value="lower">lowercase</option>
                    <option value="upper">UPPERCASE</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ppOpts.includeNumber}
                    onChange={(e) => {
                      const next = { ...ppOpts, includeNumber: e.target.checked };
                      setPpOpts(next);
                      regenerate('passphrase', pwOpts, next);
                    }}
                  />
                  <span>{t('إضافة رقم', 'Append Number')}</span>
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ppOpts.includeSymbol}
                    onChange={(e) => {
                      const next = { ...ppOpts, includeSymbol: e.target.checked };
                      setPpOpts(next);
                      regenerate('passphrase', pwOpts, next);
                    }}
                  />
                  <span>{t('إضافة رمز', 'Append Symbol')}</span>
                </label>
              </div>
            </div>
          )}

          {mode === 'pin' && (
            <div className="space-y-3 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-[var(--text-secondary)]">{t('طول رمز PIN', 'PIN Digits')}</span>
                  <span className="font-mono-tabular font-bold text-[var(--accent-text)]">{pinOpts.length}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={12}
                  value={pinOpts.length}
                  onChange={(e) => {
                    const next = { ...pinOpts, length: Number(e.target.value) };
                    setPinOpts(next);
                    regenerate('pin', pwOpts, ppOpts, next);
                  }}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
              <label className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinOpts.avoidSequential}
                  onChange={(e) => {
                    const next = { ...pinOpts, avoidSequential: e.target.checked };
                    setPinOpts(next);
                    regenerate('pin', pwOpts, ppOpts, next);
                  }}
                />
                <span>{t('تجنّب الأرقام المتتابعة والمتكررة', 'Avoid sequential & repeated digits')}</span>
              </label>
            </div>
          )}

          {/* Batch Export */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 text-xs">
            <label className="flex items-center gap-2 text-[var(--text-secondary)]">
              <span>{t('توليد دفعة:', 'Batch count:')}</span>
              <select
                value={batchCount}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setBatchCount(n);
                  regenerate(mode, pwOpts, ppOpts, pinOpts, n);
                }}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2 py-1 text-[var(--text-primary)] font-mono-tabular"
              >
                <option value={1}>1</option>
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
              </select>
            </label>
            {batchList.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopy('batch', batchList.join('\n'))}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedKey === 'batch' ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  <span>{t('نسخ الدفعة', 'Copy All')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(batchList.join('\n'), `passwords-${batchList.length}.txt`, 'text/plain;charset=utf-8')
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 font-semibold text-[var(--text-primary)] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  <span>TXT</span>
                </button>
              </div>
            )}
          </div>

          {batchList.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2.5 space-y-1 font-mono text-[11px]" dir="ltr">
              {batchList.map((item, idx) => (
                <div key={`${item}-${idx}`} className="flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-[var(--bg-surface)]">
                  <span className="truncate text-[var(--text-primary)]">{item}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(`b-${idx}`, item)}
                    className="text-[var(--text-secondary)] hover:text-[var(--accent-text)] cursor-pointer"
                  >
                    {copiedKey === `b-${idx}` ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Crack Time Scenarios + Composition */}
        <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <h3 className="text-xs font-extrabold text-[var(--text-primary)]">
            {t('الوقت التقديري لكسر كلمة المرور (Crack Time)', 'Estimated Crack Time Scenarios')}
          </h3>
          <div className="space-y-2">
            {analysis.scenarios.map((sc) => (
              <div
                key={sc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2.5"
              >
                <div>
                  <p className="text-xs font-bold text-[var(--text-primary)]">
                    {isAr ? sc.titleAr : sc.titleEn}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-secondary)]">{sc.rateLabel}</p>
                </div>
                <span className={`font-mono-tabular text-xs font-extrabold ${strengthTextColor}`}>
                  {isAr ? sc.timeAr : sc.timeEn}
                </span>
              </div>
            ))}
          </div>

          {/* Composition Chips */}
          <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2">
              <p className="font-mono-tabular font-bold text-[var(--text-primary)]">{analysis.composition.uppercase}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">A–Z</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2">
              <p className="font-mono-tabular font-bold text-[var(--text-primary)]">{analysis.composition.lowercase}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">a–z</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2">
              <p className="font-mono-tabular font-bold text-[var(--text-primary)]">{analysis.composition.digits}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">0–9</p>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2">
              <p className="font-mono-tabular font-bold text-[var(--text-primary)]">{analysis.composition.symbols}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">!@#</p>
            </div>
          </div>

          {/* Findings */}
          <div className="space-y-1.5">
            {analysis.findings.map((f) => (
              <div
                key={f.id}
                className={`flex items-start gap-2 rounded-lg px-3 py-1.5 text-[11px] font-medium ${
                  f.severity === 'warn'
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {f.severity === 'warn' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{isAr ? f.labelAr : f.labelEn}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Local Cryptographic Hash Preview */}
      {hashes && (
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-extrabold text-[var(--text-primary)]">
              <Hash className="h-4 w-4 text-[var(--accent-text)]" />
              <span>{t('معاينة التشفير والتجزئة المحلية (SHA Hashing)', 'Local Cryptographic Hash Preview')}</span>
            </h3>
            <button
              type="button"
              onClick={() => setSaltHex(generateRandomSaltHex(16))}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{t('توليد Salt عشوائي جديد', 'New Random Salt')}</span>
            </button>
          </div>
          <div className="space-y-2">
            {(
              [
                ['SHA-256', hashes.sha256],
                ['Salted SHA-256 (salt:pw)', hashes.saltedSha256],
                ['SHA-512', hashes.sha512],
                ['Salt (16 bytes hex)', hashes.saltHex],
              ] as const
            ).map(([label, digest]) => (
              <div
                key={label}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold text-[var(--text-secondary)]">{label}</p>
                  <p className="truncate font-mono text-[11px] text-[var(--text-primary)]" dir="ltr">
                    {digest}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(label, digest)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedKey === label ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
