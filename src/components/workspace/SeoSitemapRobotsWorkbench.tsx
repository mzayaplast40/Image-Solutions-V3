import { useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Download,
  FileCode2,
  Globe,
  Plus,
  ShieldBan,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  INITIAL_BOT_RULES,
  ROBOTS_PRESETS,
  buildRobotsTxt,
  buildSitemapXmlOutput,
  normalizeUrlInput,
  todayIsoDate,
  type RobotsConfig,
  type RobotsPresetId,
  type SitemapChangeFreq,
  type SitemapUrlEntry,
} from '../../lib/seoFilesEngine.ts';

const CHANGE_FREQS: SitemapChangeFreq[] = [
  'always',
  'hourly',
  'daily',
  'weekly',
  'monthly',
  'yearly',
  'never',
];

const PRIORITIES = ['1.0', '0.9', '0.8', '0.7', '0.6', '0.5', '0.4', '0.3', '0.2', '0.1'];

export function SeoSitemapRobotsWorkbench() {
  const { lang, t } = useApp();
  const isAr = lang === 'ar';
  const [activeMode, setActiveMode] = useState<'robots' | 'sitemap'>('robots');

  const [robots, setRobots] = useState<RobotsConfig>({
    presetId: 'standard',
    sitemapUrl: 'https://example.com/sitemap.xml',
    host: '',
    crawlDelay: '',
    allowPaths: ROBOTS_PRESETS.standard.allowPaths,
    disallowPaths: ROBOTS_PRESETS.standard.disallowPaths,
    bots: INITIAL_BOT_RULES,
  });

  const [baseDomain, setBaseDomain] = useState('https://example.com');
  const [bulkUrlsText, setBulkUrlsText] = useState(
    '/\n/about\n/services\n/blog\n/contact\n/pricing'
  );
  const [defaultFreq, setDefaultFreq] = useState<SitemapChangeFreq>('weekly');
  const [defaultPriority, setDefaultPriority] = useState('0.8');
  const [defaultLastmod, setDefaultLastmod] = useState(todayIsoDate());

  const [entries, setEntries] = useState<SitemapUrlEntry[]>(() =>
    normalizeUrlInput(
      '/\n/about\n/services\n/blog\n/contact\n/pricing',
      'https://example.com',
      'weekly',
      '0.8',
      todayIsoDate()
    )
  );

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const robotsOutput = useMemo(() => buildRobotsTxt(robots), [robots]);
  const sitemapOutput = useMemo(() => buildSitemapXmlOutput(entries), [entries]);

  const applyPreset = (presetId: RobotsPresetId) => {
    const p = ROBOTS_PRESETS[presetId];
    setRobots((prev) => ({
      ...prev,
      presetId,
      allowPaths: p.allowPaths,
      disallowPaths: p.disallowPaths,
      crawlDelay: p.crawlDelay,
    }));
  };

  const toggleBot = (botId: string) => {
    setRobots((prev) => ({
      ...prev,
      bots: prev.bots.map((b) => (b.id === botId ? { ...b, allowed: !b.allowed } : b)),
    }));
  };

  const setAllAiBots = (allowed: boolean) => {
    setRobots((prev) => ({
      ...prev,
      bots: prev.bots.map((b) => (b.group === 'ai' ? { ...b, allowed } : b)),
    }));
  };

  const handleImportBulkUrls = () => {
    const parsed = normalizeUrlInput(
      bulkUrlsText,
      baseDomain,
      defaultFreq,
      defaultPriority,
      defaultLastmod
    );
    setEntries(parsed);
    const cleanedBase = baseDomain.trim().replace(/\/$/, '');
    if (cleanedBase) {
      const sm = `${/^https?:\/\//i.test(cleanedBase) ? cleanedBase : `https://${cleanedBase}`}/sitemap.xml`;
      setRobots((prev) => ({ ...prev, sitemapUrl: sm }));
    }
  };

  const handleAddEmptyRow = () => {
    const cleanedBase = baseDomain.trim().replace(/\/$/, '') || 'https://example.com';
    setEntries((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}`,
        loc: `${cleanedBase}/new-page`,
        lastmod: defaultLastmod,
        changefreq: defaultFreq,
        priority: defaultPriority,
      },
    ]);
  };

  const handleApplyDefaultsToAll = () => {
    setEntries((prev) =>
      prev.map((e) => ({
        ...e,
        lastmod: defaultLastmod,
        changefreq: defaultFreq,
        priority: defaultPriority,
      }))
    );
  };

  const handleCopy = async (content: string, key: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-1">
          <button
            type="button"
            onClick={() => setActiveMode('robots')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
              activeMode === 'robots' ? 'brand-gradient text-white shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Bot className="h-4 w-4" />
            <span>robots.txt</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('sitemap')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold cursor-pointer ${
              activeMode === 'sitemap' ? 'brand-gradient text-white shadow-sm' : 'text-[var(--text-secondary)]'
            }`}
          >
            <Globe className="h-4 w-4" />
            <span>sitemap.xml</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              handleCopy(
                activeMode === 'robots' ? robotsOutput : sitemapOutput,
                activeMode
              )
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
          >
            {copiedKey === activeMode ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4 text-[var(--accent-text)]" />}
            <span>{copiedKey === activeMode ? t('تم النسخ!', 'Copied!') : t('نسخ الملف', 'Copy Output')}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              activeMode === 'robots'
                ? handleDownload(robotsOutput, 'robots.txt', 'text/plain;charset=utf-8')
                : handleDownload(sitemapOutput, 'sitemap.xml', 'application/xml;charset=utf-8')
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white cursor-pointer hover:opacity-95"
          >
            <Download className="h-4 w-4" />
            <span>{activeMode === 'robots' ? t('تحميل robots.txt', 'Download robots.txt') : t('تحميل sitemap.xml', 'Download sitemap.xml')}</span>
          </button>
        </div>
      </div>

      {activeMode === 'robots' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            {/* Presets */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {t('قوالب robots.txt الجاهزة', 'Ready-to-Use Platform Presets')}
              </span>
              <div className="flex flex-wrap gap-2">
                {(Object.entries(ROBOTS_PRESETS) as Array<[RobotsPresetId, (typeof ROBOTS_PRESETS)['standard']]>).map(
                  ([id, preset]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => applyPreset(id)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                        robots.presetId === id
                          ? 'border-[var(--btn-primary)] bg-[var(--purple-panel)]/70 text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {isAr ? preset.labelAr : preset.labelEn}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Paths & Sitemap URL */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('رابط خريطة الموقع (Sitemap URL)', 'Sitemap URL')}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={robots.sitemapUrl}
                    onChange={(e) => setRobots((p) => ({ ...p, sitemapUrl: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('تأخير الزحف بالثواني (Crawl-delay اختياري)', 'Crawl-delay (seconds, optional)')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    dir="ltr"
                    value={robots.crawlDelay}
                    onChange={(e) => setRobots((p) => ({ ...p, crawlDelay: e.target.value }))}
                    placeholder="e.g. 10"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-emerald-500">
                    {t('المسارات المسموحة (Allow — سطر لكل مسار)', 'Allow Paths (one per line)')}
                  </span>
                  <textarea
                    rows={4}
                    dir="ltr"
                    value={robots.allowPaths}
                    onChange={(e) => setRobots((p) => ({ ...p, allowPaths: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-rose-500">
                    {t('المسارات المحظورة (Disallow — سطر لكل مسار)', 'Disallow Paths (one per line)')}
                  </span>
                  <textarea
                    rows={4}
                    dir="ltr"
                    value={robots.disallowPaths}
                    onChange={(e) => setRobots((p) => ({ ...p, disallowPaths: e.target.value }))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)]"
                  />
                </label>
              </div>
            </div>

            {/* AI & Search Bot Controls */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  {t('التحكم في بوتات الذكاء الاصطناعي ومحركات البحث', 'AI Crawlers & Search Bot Policies')}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllAiBots(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-500 cursor-pointer"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>{t('السماح لكل بوتات AI', 'Allow All AI')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllAiBots(false)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-500 cursor-pointer"
                  >
                    <ShieldBan className="h-3.5 w-3.5" />
                    <span>{t('حظر كل بوتات AI', 'Block All AI')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {robots.bots.map((bot) => (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => toggleBot(bot.id)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-start transition-colors cursor-pointer ${
                      bot.allowed
                        ? 'border-emerald-500/30 bg-emerald-500/5 text-[var(--text-primary)]'
                        : 'border-rose-500/40 bg-rose-500/10 text-rose-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{bot.userAgent}</div>
                      <div className="truncate text-[10px] opacity-75">{bot.label}</div>
                    </div>
                    <span className="ms-2 shrink-0 text-[10px] font-bold uppercase">
                      {bot.allowed ? t('مسموح', 'Allow') : t('محظور', 'Block')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live robots.txt Output */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 h-full flex flex-col">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                  <FileCode2 className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>robots.txt</span>
                </span>
                <span className="font-mono-tabular text-[var(--text-secondary)]">
                  {new TextEncoder().encode(robotsOutput).length} bytes
                </span>
              </div>
              <pre
                dir="ltr"
                className="flex-1 min-h-[420px] max-h-[600px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[#0b0d14] p-4 font-mono-tabular text-[12px] leading-relaxed text-emerald-300"
              >
                <code>{robotsOutput}</code>
              </pre>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            {/* Bulk Import */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1 sm:col-span-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    {t('الدومين الأساسي', 'Base Domain')}
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    value={baseDomain}
                    onChange={(e) => setBaseDomain(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-mono-tabular text-[var(--text-primary)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('تكرار التحديث الافتراضي', 'Default Changefreq')}</span>
                  <select
                    value={defaultFreq}
                    onChange={(e) => setDefaultFreq(e.target.value as SitemapChangeFreq)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {CHANGE_FREQS.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">{t('الأولوية الافتراضية', 'Default Priority')}</span>
                  <select
                    value={defaultPriority}
                    onChange={(e) => setDefaultPriority(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-2 text-xs font-mono-tabular font-semibold text-[var(--text-primary)]"
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  {t('قائمة الروابط أو المسارات (رابط في كل سطر)', 'Paste URLs or Relative Paths (one per line)')}
                </span>
                <textarea
                  rows={4}
                  dir="ltr"
                  value={bulkUrlsText}
                  onChange={(e) => setBulkUrlsText(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono-tabular text-xs text-[var(--text-primary)]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImportBulkUrls}
                  className="inline-flex items-center gap-1.5 rounded-xl brand-gradient px-3.5 py-2 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('توليد وتحديث القائمة', 'Parse & Generate URLs')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleApplyDefaultsToAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs font-bold text-[var(--text-primary)] cursor-pointer hover:bg-[var(--bg-elevated)]"
                >
                  <span>{t('تطبيق القيم الافتراضية على الكل', 'Apply Defaults to All')}</span>
                </button>
                <input
                  type="date"
                  value={defaultLastmod}
                  onChange={(e) => setDefaultLastmod(e.target.value)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-2.5 py-1.5 text-xs font-mono-tabular text-[var(--text-primary)]"
                />
              </div>
            </div>

            {/* Editable Table */}
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-primary)]">
                  {t(`الروابط المدرجة (${entries.length})`, `Sitemap Entries (${entries.length})`)}
                </span>
                <button
                  type="button"
                  onClick={handleAddEmptyRow}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[var(--accent-text)] hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t('إضافة رابط', 'Add URL')}</span>
                </button>
              </div>

              <div className="max-h-[340px] space-y-2 overflow-y-auto pe-1">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] p-2"
                  >
                    <input
                      type="text"
                      dir="ltr"
                      value={entry.loc}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((x) => (x.id === entry.id ? { ...x, loc: e.target.value } : x))
                        )
                      }
                      className="col-span-12 sm:col-span-6 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 font-mono-tabular text-[11px] text-[var(--text-primary)]"
                    />
                    <select
                      value={entry.changefreq}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((x) =>
                            x.id === entry.id
                              ? { ...x, changefreq: e.target.value as SitemapChangeFreq }
                              : x
                          )
                        )
                      }
                      className="col-span-5 sm:col-span-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1.5 text-[11px] text-[var(--text-primary)]"
                    >
                      {CHANGE_FREQS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                    <select
                      value={entry.priority}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((x) =>
                            x.id === entry.id ? { ...x, priority: e.target.value } : x
                          )
                        )
                      }
                      className="col-span-5 sm:col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1.5 font-mono-tabular text-[11px] text-[var(--text-primary)]"
                    >
                      {PRIORITIES.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setEntries((prev) => prev.filter((x) => x.id !== entry.id))}
                      className="col-span-2 sm:col-span-1 flex items-center justify-center rounded-lg p-1.5 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live sitemap.xml Output */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 h-full flex flex-col">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                  <FileCode2 className="h-4 w-4 text-[var(--accent-text)]" />
                  <span>sitemap.xml</span>
                </span>
                <span className="font-mono-tabular text-[var(--text-secondary)]">
                  {entries.length} URLs · {new TextEncoder().encode(sitemapOutput).length} bytes
                </span>
              </div>
              <pre
                dir="ltr"
                className="flex-1 min-h-[420px] max-h-[600px] overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[#0b0d14] p-4 font-mono-tabular text-[12px] leading-relaxed text-sky-300"
              >
                <code>{sitemapOutput}</code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
