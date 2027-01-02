import {
  SEO_TOOLS_LIST,
  getSeoToolByToolId,
  type SeoToolConfigEntry,
} from '../config/seo-tools-config.ts';
import { SECTIONS, TOOLS } from '../registry/tools.ts';
import {
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANG_CODES,
  UI_STRINGS,
  getLanguageMeta,
  getLocalizedSection,
  buildLocalizedToolFaqs,
  stripLangPrefix,
} from '../i18n/languages.ts';
import { getLocalizedTool } from '../i18n/toolCatalogTranslations.ts';
import { PHASE3_STRINGS } from '../i18n/phase3ViralAndSeoStrings.ts';
import { DIAGRAM_STUDIO_SEO_BY_LANG } from '../i18n/diagramStudioStrings.ts';
import { AI_CAPTION_STUDIO_SEO } from '../i18n/aiCaptionStudioStrings.ts';
import type { Language, SectionDefinition, ToolDefinition } from '../types/tools.ts';

export type HreflangPaths = Record<Language, string> & {
  xDefault: string;
};

export interface PageSeoPayload {
  title: string;
  description: string;
  keywords?: string[];
  canonicalPath: string;
  hreflangPaths?: HreflangPaths;
  lang: Language;
  robots?: string;
  ogImagePath?: string;
  structuredData?: Record<string, unknown>;
}

const DEFAULT_OG_IMAGE = '/og-image.jpg';

function normalizeOrigin(origin?: string): string {
  const raw = (origin ?? '').trim().replace(/\/+$/, '');
  if (!raw) return 'https://image-solutions.app';
  return raw;
}

export function buildAbsoluteUrl(origin: string, routePath: string): string {
  const cleanOrigin = normalizeOrigin(origin);
  const cleanPath = routePath.startsWith('/') ? routePath : `/${routePath}`;
  return `${cleanOrigin}${cleanPath}`;
}

export function buildHomeStructuredData(
  lang: Language,
  origin: string,
  langPrefix?: Language
): Record<string, unknown> {
  const baseUrl = normalizeOrigin(origin);
  const homeUrl = buildAbsoluteUrl(baseUrl, langPrefix ? `/${langPrefix}` : '/');
  const activeToolsCount = TOOLS.filter((tool) => tool.status === 'available').length;
  const ui = UI_STRINGS[lang];
  const siteName = ui.brandTitle;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${homeUrl}#website`,
        url: homeUrl,
        name: siteName,
        inLanguage: lang,
        description: `${ui.heroTitle} — ${ui.catalogTitle(activeToolsCount)}. ${ui.heroSubtitle}`,
        potentialAction: {
          '@type': 'SearchAction',
          target: `${baseUrl}/${lang}/search?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
      {
        '@type': 'WebApplication',
        '@id': `${homeUrl}#app`,
        name: siteName,
        url: homeUrl,
        inLanguage: lang,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'All',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
      },
    ],
  };
}

export function buildSectionStructuredData(
  section: SectionDefinition,
  sectionTools: ToolDefinition[],
  lang: Language,
  origin: string,
  langPrefix?: Language
): Record<string, unknown> {
  const baseUrl = normalizeOrigin(origin);
  const prefix = langPrefix ? `/${langPrefix}` : '';
  const sectionUrl = buildAbsoluteUrl(baseUrl, `${prefix}/sections/${section.id}`);
  const homeUrl = buildAbsoluteUrl(baseUrl, langPrefix ? `/${langPrefix}` : '/');
  const homeLabel = UI_STRINGS[lang].homeBreadcrumb;
  const locSection = getLocalizedSection(section, lang);
  const sectionName = locSection.name;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${sectionUrl}#collection`,
        url: sectionUrl,
        name: sectionName,
        description: locSection.description,
        inLanguage: lang,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: sectionTools.length,
          itemListElement: sectionTools.map((tool, index) => {
            const seo = getSeoToolByToolId(tool.id);
            const locTool = getLocalizedTool(tool, lang);
            return {
              '@type': 'ListItem',
              position: index + 1,
              name: locTool.name,
              url: buildAbsoluteUrl(
                baseUrl,
                seo ? `${prefix}/${seo.slug}` : `/tools/${tool.section}/${tool.slug}`
              ),
            };
          }),
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: homeLabel,
            item: homeUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: sectionName,
            item: sectionUrl,
          },
        ],
      },
    ],
  };
}

export function buildToolStructuredData(
  tool: ToolDefinition,
  section: SectionDefinition,
  lang: Language,
  origin: string,
  seoConfig?: SeoToolConfigEntry,
  langPrefix?: Language
): Record<string, unknown> {
  const baseUrl = normalizeOrigin(origin);
  const prefix = langPrefix ? `/${langPrefix}` : '';
  const canonicalSlugPath = seoConfig ? `${prefix}/${seoConfig.slug}` : `/tools/${tool.section}/${tool.slug}`;
  const toolUrl = buildAbsoluteUrl(baseUrl, canonicalSlugPath);
  const sectionUrl = buildAbsoluteUrl(baseUrl, `${prefix}/sections/${section.id}`);
  const homeUrl = buildAbsoluteUrl(baseUrl, langPrefix ? `/${langPrefix}` : '/');
  const homeLabel = UI_STRINGS[lang].homeBreadcrumb;
  const sectionLabel = getLocalizedSection(section, lang).name;
  const seoLocale =
    seoConfig && (lang === 'ar' || lang === 'en')
      ? lang === 'ar'
        ? seoConfig.ar
        : seoConfig.en
      : null;
  const diagramSeo = tool.id === 'diagram-studio' ? DIAGRAM_STUDIO_SEO_BY_LANG[lang] : undefined;
  const captionSeo = tool.id === 'ai-caption-studio' ? AI_CAPTION_STUDIO_SEO[lang] : undefined;
  const locTool = getLocalizedTool(tool, lang);
  const toolLabel = captionSeo
    ? captionSeo.h1
    : diagramSeo
      ? diagramSeo.h1
      : seoLocale
        ? seoLocale.h1
        : locTool.name;
  const description = captionSeo
    ? captionSeo.metaDescription
    : diagramSeo
      ? diagramSeo.description
      : seoLocale
        ? seoLocale.description
        : lang === 'ar'
          ? tool.longDescAr
          : lang === 'en'
            ? tool.longDescEn
            : locTool.shortDesc;

  const localizedFaqs =
    seoLocale && seoLocale.faqs.length > 0
      ? seoLocale.faqs
      : buildLocalizedToolFaqs(tool, lang);

  const faqEntities = localizedFaqs.map((faq) => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: faq.answer,
    },
  }));

  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'SoftwareApplication',
      '@id': `${toolUrl}#app`,
      name: seoLocale ? seoLocale.name : toolLabel,
      headline: toolLabel,
      url: toolUrl,
      inLanguage: lang,
      applicationCategory:
        section.id === 'image'
          ? 'MultimediaApplication'
          : section.id === 'color-design'
          ? 'DesignApplication'
          : 'UtilitiesApplication',
      operatingSystem: 'Web, All',
      image: buildAbsoluteUrl(baseUrl, DEFAULT_OG_IMAGE),
      dateModified: tool.lastVerified || '2026-12-24',
      publisher: {
        '@type': 'Organization',
        name: UI_STRINGS[lang].brandTitle,
        url: `${baseUrl}/`,
      },
      browserRequirements:
        tool.engineLocation === 'browser'
          ? (PHASE3_STRINGS[lang]?.seo.browserRequirementLocal ?? PHASE3_STRINGS.en.seo.browserRequirementLocal)
          : tool.engineLocation === 'server'
            ? (PHASE3_STRINGS[lang]?.seo.browserRequirementServer ?? PHASE3_STRINGS.en.seo.browserRequirementServer)
            : (PHASE3_STRINGS[lang]?.seo.browserRequirementLocal ?? PHASE3_STRINGS.en.seo.browserRequirementLocal),
      description,
      ...(seoLocale ? { keywords: seoLocale.keywords.join(', ') } : {}),
      ...(lang === 'ar' || lang === 'en'
        ? { featureList: lang === 'ar' ? tool.featuresAr : tool.featuresEn }
        : {}),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: homeLabel,
          item: homeUrl,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: sectionLabel,
          item: sectionUrl,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: seoLocale ? seoLocale.name : toolLabel,
          item: toolUrl,
        },
      ],
    },
  ];

  // Emit FAQPage schema strictly matching the visible FAQ items rendered on the page.
  if (faqEntities.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${toolUrl}#faq`,
      inLanguage: lang,
      mainEntity: faqEntities,
    });
  }

  // Emit HowTo schema across all 16 languages matching the visible numbered steps.
  const howToSteps = diagramSeo
    ? diagramSeo.steps
    : seoLocale && seoLocale.steps.length > 0
      ? seoLocale.steps
      : lang === 'ar'
        ? tool.stepsAr
        : lang === 'en'
          ? tool.stepsEn
          : [];
  if (howToSteps.length > 0) {
    const howToTitle =
      PHASE3_STRINGS[lang]?.seo.howToName(seoLocale ? seoLocale.name : locTool.name) ??
      `How to use ${locTool.name}`;
    graph.push({
      '@type': 'HowTo',
      '@id': `${toolUrl}#howto`,
      name: howToTitle,
      description,
      inLanguage: lang,
      step: howToSteps.map((stepText, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        text: stepText,
      })),
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildSitemapXml(origin: string): string {
  const baseUrl = normalizeOrigin(origin);
  const latestToolDate = TOOLS.reduce((max, t) => {
    const d = t.lastVerified;
    return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > max ? d : max;
  }, '2026-12-24');
  const todayUtc = new Date().toISOString().slice(0, 10);
  const defaultLastmod = todayUtc > latestToolDate ? todayUtc : latestToolDate;
  const seen = new Set<string>();
  const urls: Array<{
    loc: string;
    lastmod: string;
    changefreq: 'daily' | 'weekly' | 'monthly';
    priority: string;
    alternates: Array<{ hreflang: string; href: string }>;
  }> = [];

  const buildAlternates = (cleanBasePath: string): Array<{ hreflang: string; href: string }> => {
    const base = cleanBasePath === '/' ? '/' : cleanBasePath.startsWith('/') ? cleanBasePath : `/${cleanBasePath}`;
    const links: Array<{ hreflang: string; href: string }> = SUPPORTED_LANG_CODES.map((code) => ({
      hreflang: code,
      href: buildAbsoluteUrl(baseUrl, base === '/' ? `/${code}` : `/${code}${base}`),
    }));
    links.push({
      hreflang: 'x-default',
      href: buildAbsoluteUrl(baseUrl, base),
    });
    return links;
  };

  const pushUrl = (
    routePath: string,
    lastmod: string,
    changefreq: 'daily' | 'weekly' | 'monthly',
    priority: string,
    alternates: Array<{ hreflang: string; href: string }> = []
  ) => {
    const loc = buildAbsoluteUrl(baseUrl, routePath);
    if (seen.has(loc)) return;
    seen.add(loc);
    urls.push({ loc, lastmod, changefreq, priority, alternates });
  };

  const pushMultilingualGroup = (
    cleanBasePath: string,
    lastmod: string,
    changefreq: 'daily' | 'weekly' | 'monthly',
    priority: string
  ) => {
    const alternates = buildAlternates(cleanBasePath);
    pushUrl(cleanBasePath, lastmod, changefreq, priority, alternates);
    for (const code of SUPPORTED_LANG_CODES) {
      const localizedPath = cleanBasePath === '/' ? `/${code}` : `/${code}${cleanBasePath}`;
      pushUrl(localizedPath, lastmod, changefreq, priority, alternates);
    }
  };

  // Home page (default + 16 languages)
  pushMultilingualGroup('/', defaultLastmod, 'daily', '1.0');

  // AI Governance & Legal / About pages (default + 16 languages)
  pushMultilingualGroup('/ai-governance', defaultLastmod, 'monthly', '0.7');
  for (const legalPath of ['/privacy-policy', '/terms-of-use', '/about-contact']) {
    pushMultilingualGroup(legalPath, defaultLastmod, 'monthly', '0.6');
  }

  // All 6 section hubs (default + 16 languages)
  for (const section of SECTIONS) {
    pushMultilingualGroup(`/sections/${section.id}`, defaultLastmod, 'weekly', '0.9');
  }

  // All active SEO tool routes & sub-routes (default + 16 languages)
  for (const seoEntry of SEO_TOOLS_LIST) {
    const tool = TOOLS.find((t) => t.id === seoEntry.toolId);
    if (tool && tool.status !== 'available') continue;
    const lastmod = tool?.lastVerified || defaultLastmod;
    pushMultilingualGroup(`/${seoEntry.slug}`, lastmod, 'weekly', '0.8');
  }

  // Any active tool without a dedicated SEO entry (never emit noindex upcoming tools)
  for (const tool of TOOLS) {
    if (tool.status === 'available' && !getSeoToolByToolId(tool.id)) {
      pushUrl(
        `/tools/${tool.section}/${tool.slug}`,
        tool.lastVerified || defaultLastmod,
        'weekly',
        '0.8'
      );
    }
  }

  const rows = urls
    .map((entry) => {
      const altXml = entry.alternates
        .map(
          (alt) =>
            `\n    <xhtml:link rel="alternate" hreflang="${escapeXml(alt.hreflang)}" href="${escapeXml(alt.href)}" />`
        )
        .join('');
      return `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${escapeXml(entry.lastmod)}</lastmod>
    <changefreq>${escapeXml(entry.changefreq)}</changefreq>
    <priority>${escapeXml(entry.priority)}</priority>${altXml}
  </url>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rows}
</urlset>
`;
}

export function buildRobotsTxt(origin: string): string {
  const baseUrl = normalizeOrigin(origin);
  const aiBots = [
    'GPTBot',
    'ChatGPT-User',
    'PerplexityBot',
    'ClaudeBot',
    'Google-Extended',
    'Applebot-Extended',
  ];
  const aiRules = aiBots
    .map(
      (bot) => `User-agent: ${bot}
Allow: /
Allow: /llms.txt
Disallow: /api/`
    )
    .join('\n\n');

  return `# Robots & AI Discovery Policy — Image Solutions (16 languages)
User-agent: *
Allow: /
Allow: /llms.txt
Disallow: /api/

${aiRules}

Sitemap: ${baseUrl}/sitemap.xml
# AI Discovery Index (Markdown): ${baseUrl}/llms.txt
`;
}

export function buildLlmsTxt(origin: string): string {
  const baseUrl = normalizeOrigin(origin);
  const activeTools = TOOLS.filter((t) => t.status === 'available');
  const localCount = activeTools.filter((t) => t.engineLocation === 'browser').length;
  const serverCount = activeTools.filter((t) => t.engineLocation === 'server').length;

  const lines: string[] = [
    '# Image Solutions — حلول الصور',
    '',
    `> Unified multilingual web utility platform providing ${activeTools.length} active tools (${localCount} 100% browser-local for maximum privacy + ${serverCount} server-assisted) across ${SECTIONS.length} specialized divisions and ${SUPPORTED_LANGUAGES.length} languages.`,
    '',
    '## Core Facts',
    `- Canonical Origin: ${baseUrl}/`,
    `- Active Tools: ${activeTools.length} (${localCount} client-side / browser-local, ${serverCount} server-assisted stateless)`,
    `- Divisions: ${SECTIONS.length}`,
    `- Supported Languages: ${SUPPORTED_LANGUAGES.length} (${SUPPORTED_LANG_CODES.join(', ')})`,
    `- Sitemap (with full hreflang alternates): ${baseUrl}/sitemap.xml`,
    `- Robots Policy: ${baseUrl}/robots.txt`,
    `- AI Governance Policy: ${baseUrl}/ai-governance`,
    `- Pricing: 100% Free to use (no account required for local tools)`,
    '',
    '## Supported Languages',
    ...SUPPORTED_LANGUAGES.map(
      (l) => `- [${l.englishName} (${l.nativeName})](${baseUrl}/${l.code}) — \`/${l.code}\` (${l.dir.toUpperCase()})`
    ),
    '',
    '## Divisions',
  ];

  for (const section of SECTIONS) {
    const secTools = activeTools.filter((t) => t.section === section.id);
    lines.push(
      `- [${section.nameEn} (${section.nameAr})](${baseUrl}/sections/${section.id}) — ${secTools.length} active tools: ${section.descriptionEn}`
    );
  }

  lines.push('', '## Complete Active Tool Directory');

  for (const section of SECTIONS) {
    const secTools = activeTools.filter((t) => t.section === section.id);
    lines.push('', `### ${section.nameEn} (${secTools.length} tools)`);
    for (const tool of secTools) {
      const seo = getSeoToolByToolId(tool.id);
      const url = buildAbsoluteUrl(
        baseUrl,
        seo ? `/${seo.slug}` : `/tools/${tool.section}/${tool.slug}`
      );
      const mode = tool.engineLocation === 'browser' ? '100% Local' : 'Server-Assisted';
      const formats = `${tool.supportedInputFormats.join('/')} -> ${tool.supportedOutputFormats.join('/')}`;
      lines.push(
        `- [${tool.nameEn}](${url}) — ${tool.shortDescEn} | Mode: ${mode} | Formats: ${formats}`
      );
    }
  }

  const subRoutes = SEO_TOOLS_LIST.filter((e) => e.isSubRoute);
  if (subRoutes.length > 0) {
    lines.push('', '## Dedicated Conversion Sub-Routes');
    for (const sub of subRoutes) {
      lines.push(`- [${sub.en.name}](${buildAbsoluteUrl(baseUrl, `/${sub.slug}`)}) — ${sub.en.intro}`);
    }
  }

  lines.push(
    '',
    '## Platform Information',
    `- [Privacy Policy](${baseUrl}/privacy-policy)`,
    `- [Terms of Use](${baseUrl}/terms-of-use)`,
    `- [About & Contact](${baseUrl}/about-contact)`,
    `- [AI Governance](${baseUrl}/ai-governance)`,
    ''
  );

  return lines.join('\n');
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  const matches = document.querySelectorAll(`meta[${attrName}="${attrValue}"]`);
  let el = matches[0] as HTMLMetaElement | undefined;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  } else {
    for (let i = 1; i < matches.length; i += 1) {
      matches[i].remove();
    }
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string) {
  if (typeof document === 'undefined') return;
  const matches = document.querySelectorAll(`link[rel="${rel}"]`);
  let el = matches[0] as HTMLLinkElement | undefined;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  } else {
    for (let i = 1; i < matches.length; i += 1) {
      matches[i].remove();
    }
  }
  el.setAttribute('href', href);
}

function upsertHreflangTag(hreflang: string, href: string) {
  if (typeof document === 'undefined') return;
  const matches = document.querySelectorAll(`link[rel="alternate"][hreflang="${hreflang}"]`);
  let el = matches[0] as HTMLLinkElement | undefined;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'alternate');
    el.setAttribute('hreflang', hreflang);
    el.setAttribute('data-managed-hreflang', 'true');
    document.head.appendChild(el);
  } else {
    el.setAttribute('data-managed-hreflang', 'true');
    for (let i = 1; i < matches.length; i += 1) {
      matches[i].remove();
    }
  }
  el.setAttribute('href', href);
}

function syncAlternateOgLocales(activeLocale: string) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll('meta[property="og:locale:alternate"]').forEach((node) => node.remove());
  for (const l of SUPPORTED_LANGUAGES) {
    if (l.ogLocale === activeLocale) continue;
    const meta = document.createElement('meta');
    meta.setAttribute('property', 'og:locale:alternate');
    meta.setAttribute('content', l.ogLocale);
    document.head.appendChild(meta);
  }
}

function removeManagedHreflangTags() {
  if (typeof document === 'undefined') return;
  const nodes = document.querySelectorAll('link[rel="alternate"][data-managed-hreflang="true"]');
  nodes.forEach((node) => node.remove());
}

export function applyPageSeo(payload: PageSeoPayload): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const origin = window.location.origin;
  const canonicalUrl = buildAbsoluteUrl(origin, payload.canonicalPath);
  const ogImageUrl = buildAbsoluteUrl(origin, payload.ogImagePath ?? DEFAULT_OG_IMAGE);
  const siteName = UI_STRINGS[payload.lang].brandTitle;

  document.title = payload.title;
  upsertMetaTag('name', 'description', payload.description);
  upsertMetaTag('name', 'robots', payload.robots ?? 'index, follow');

  if (payload.keywords && payload.keywords.length > 0) {
    upsertMetaTag('name', 'keywords', payload.keywords.join(', '));
  } else {
    const existingKw = document.querySelector('meta[name="keywords"]');
    if (existingKw) existingKw.remove();
  }

  // OpenGraph
  const langMeta = getLanguageMeta(payload.lang);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:site_name', siteName);
  upsertMetaTag('property', 'og:locale', langMeta.ogLocale);
  syncAlternateOgLocales(langMeta.ogLocale);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:title', payload.title);
  upsertMetaTag('property', 'og:description', payload.description);
  upsertMetaTag('property', 'og:image', ogImageUrl);
  upsertMetaTag('property', 'og:image:alt', payload.title);

  // Twitter / X
  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:url', canonicalUrl);
  upsertMetaTag('name', 'twitter:title', payload.title);
  upsertMetaTag('name', 'twitter:description', payload.description);
  upsertMetaTag('name', 'twitter:image', ogImageUrl);
  upsertMetaTag('name', 'twitter:image:alt', payload.title);

  // Canonical
  upsertLinkTag('canonical', canonicalUrl);

  // Hreflang alternate tags for all 16 supported global languages + x-default
  const cleanBase = stripLangPrefix(payload.canonicalPath);
  const buildDefaultHreflang = (): HreflangPaths => {
    const map = {} as HreflangPaths;
    for (const code of SUPPORTED_LANG_CODES) {
      map[code] = cleanBase === '/' ? `/${code}` : `/${code}${cleanBase}`;
    }
    map.xDefault = cleanBase;
    return map;
  };
  const hreflangPaths = payload.hreflangPaths ?? buildDefaultHreflang();
  if (payload.robots?.includes('noindex')) {
    removeManagedHreflangTags();
  } else {
    for (const code of SUPPORTED_LANG_CODES) {
      upsertHreflangTag(code, buildAbsoluteUrl(origin, hreflangPaths[code]));
    }
    upsertHreflangTag('x-default', buildAbsoluteUrl(origin, hreflangPaths.xDefault));
  }

  // Schema.org JSON-LD
  const scriptId = 'image-solutions-structured-data';
  let scriptEl = document.getElementById(scriptId) as HTMLScriptElement | null;
  if (payload.structuredData) {
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = scriptId;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(payload.structuredData);
  } else if (scriptEl) {
    scriptEl.remove();
  }
}
