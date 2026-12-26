export type RobotsPresetId = 'standard' | 'wordpress' | 'nextjs' | 'ecommerce' | 'block-all';
export type SitemapChangeFreq =
  | 'always'
  | 'hourly'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'never';

export interface AiBotRule {
  id: string;
  userAgent: string;
  label: string;
  group: 'ai' | 'search';
  allowed: boolean;
}

export interface RobotsConfig {
  presetId: RobotsPresetId;
  sitemapUrl: string;
  host: string;
  crawlDelay: string; // empty or number string
  allowPaths: string;
  disallowPaths: string;
  bots: AiBotRule[];
}

export interface SitemapUrlEntry {
  id: string;
  loc: string;
  lastmod: string;
  changefreq: SitemapChangeFreq;
  priority: string;
}

export const INITIAL_BOT_RULES: AiBotRule[] = [
  { id: 'googlebot', userAgent: 'Googlebot', label: 'Google Search', group: 'search', allowed: true },
  { id: 'bingbot', userAgent: 'Bingbot', label: 'Bing Search', group: 'search', allowed: true },
  { id: 'gptbot', userAgent: 'GPTBot', label: 'OpenAI GPTBot', group: 'ai', allowed: true },
  { id: 'chatgpt', userAgent: 'ChatGPT-User', label: 'ChatGPT-User', group: 'ai', allowed: true },
  { id: 'claudebot', userAgent: 'ClaudeBot', label: 'Anthropic ClaudeBot', group: 'ai', allowed: true },
  { id: 'perplexity', userAgent: 'PerplexityBot', label: 'PerplexityBot', group: 'ai', allowed: true },
  { id: 'google-ext', userAgent: 'Google-Extended', label: 'Google-Extended (AI)', group: 'ai', allowed: true },
  { id: 'ccbot', userAgent: 'CCBot', label: 'Common Crawl (CCBot)', group: 'ai', allowed: false },
  { id: 'bytespider', userAgent: 'Bytespider', label: 'ByteDance Bytespider', group: 'ai', allowed: false },
];

export const ROBOTS_PRESETS: Record<
  RobotsPresetId,
  {
    labelAr: string;
    labelEn: string;
    allowPaths: string;
    disallowPaths: string;
    crawlDelay: string;
  }
> = {
  standard: {
    labelAr: 'موقع عام قياسي',
    labelEn: 'Standard Website',
    allowPaths: '/',
    disallowPaths: '/admin/\n/private/',
    crawlDelay: '',
  },
  wordpress: {
    labelAr: 'WordPress',
    labelEn: 'WordPress',
    allowPaths: '/wp-admin/admin-ajax.php',
    disallowPaths: '/wp-admin/\n/wp-includes/\n/readme.html\n/xmlrpc.php\n/?s=\n/search/',
    crawlDelay: '',
  },
  nextjs: {
    labelAr: 'Next.js / React',
    labelEn: 'Next.js / React',
    allowPaths: '/',
    disallowPaths: '/api/\n/_next/data/\n/preview/',
    crawlDelay: '',
  },
  ecommerce: {
    labelAr: 'متجر إلكتروني',
    labelEn: 'E-Commerce Store',
    allowPaths: '/',
    disallowPaths: '/cart\n/checkout\n/account\n/orders\n/wishlist\n/search?\n/*?sort=\n/*?filter=',
    crawlDelay: '',
  },
  'block-all': {
    labelAr: 'حظر كامل (تجريبي/Staging)',
    labelEn: 'Block All (Staging)',
    allowPaths: '',
    disallowPaths: '/',
    crawlDelay: '',
  },
};

export function buildRobotsTxt(config: RobotsConfig): string {
  const lines: string[] = [
    '# Generated locally by Image Solutions — robots.txt',
    '',
    'User-agent: *',
  ];

  const allows = config.allowPaths
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const disallows = config.disallowPaths
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (config.presetId === 'block-all') {
    lines.push('Disallow: /');
  } else {
    for (const p of allows) lines.push(`Allow: ${p}`);
    for (const p of disallows) lines.push(`Disallow: ${p}`);
    if (allows.length === 0 && disallows.length === 0) {
      lines.push('Allow: /');
    }
  }

  const delayNum = Number(config.crawlDelay);
  if (config.crawlDelay.trim() && Number.isFinite(delayNum) && delayNum > 0) {
    lines.push(`Crawl-delay: ${Math.min(120, Math.round(delayNum))}`);
  }

  // Specific Crawler Overrides
  const overrides =
    config.presetId === 'block-all'
      ? []
      : config.bots.filter((b) => !b.allowed || (b.group === 'search' && b.allowed === true && false));

  // Emit explicit rules for any blocked bot (or if user flipped search bot off)
  const blockedBots = config.presetId === 'block-all' ? [] : config.bots.filter((b) => !b.allowed);
  if (blockedBots.length > 0) {
    lines.push('');
    lines.push('# Crawler & AI Bot Restrictions');
    for (const bot of blockedBots) {
      lines.push(`User-agent: ${bot.userAgent}`);
      lines.push('Disallow: /');
      lines.push('');
    }
  }

  void overrides;

  if (config.host.trim()) {
    lines.push('');
    lines.push(`Host: ${config.host.trim().replace(/^https?:\/\//i, '').replace(/\/$/, '')}`);
  }

  if (config.sitemapUrl.trim() && config.presetId !== 'block-all') {
    const sm = /^https?:\/\//i.test(config.sitemapUrl.trim())
      ? config.sitemapUrl.trim()
      : `https://${config.sitemapUrl.trim()}`;
    lines.push('');
    lines.push(`Sitemap: ${sm}`);
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function normalizeUrlInput(
  rawLines: string,
  baseDomain: string,
  defaultFreq: SitemapChangeFreq,
  defaultPriority: string,
  defaultLastmod: string
): SitemapUrlEntry[] {
  const base = baseDomain.trim().replace(/\/$/, '');
  const normalizedBase = base
    ? /^https?:\/\//i.test(base)
      ? base
      : `https://${base}`
    : 'https://example.com';

  const seen = new Set<string>();
  const entries: SitemapUrlEntry[] = [];

  for (const raw of rawLines.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    let fullUrl = trimmed;
    if (!/^https?:\/\//i.test(trimmed)) {
      fullUrl = `${normalizedBase}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    }
    if (seen.has(fullUrl)) continue;
    seen.add(fullUrl);
    entries.push({
      id: `u-${entries.length}-${Math.random().toString(36).slice(2, 7)}`,
      loc: fullUrl,
      lastmod: defaultLastmod,
      changefreq: defaultFreq,
      priority: defaultPriority,
    });
  }
  return entries;
}

export function buildSitemapXmlOutput(entries: SitemapUrlEntry[]): string {
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const entry of entries) {
    lines.push('  <url>');
    lines.push(`    <loc>${xmlEscape(entry.loc.trim())}</loc>`);
    if (entry.lastmod.trim()) {
      lines.push(`    <lastmod>${xmlEscape(entry.lastmod.trim())}</lastmod>`);
    }
    if (entry.changefreq) {
      lines.push(`    <changefreq>${entry.changefreq}</changefreq>`);
    }
    if (entry.priority) {
      lines.push(`    <priority>${entry.priority}</priority>`);
    }
    lines.push('  </url>');
  }

  lines.push('</urlset>');
  return lines.join('\n') + '\n';
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
