export type OgCardType = 'summary_large_image' | 'summary';
export type OgPlatformId = 'all' | 'whatsapp' | 'facebook' | 'x' | 'linkedin' | 'telegram';
export type OgPreviewTheme = 'dark' | 'light';
export type OgImageMode = 'generate' | 'upload';

export interface OgMetaState {
  url: string;
  siteName: string;
  title: string;
  description: string;
  imageUrl: string;
  twitterHandle: string;
  cardType: OgCardType;
  locale: string;
  badgeText: string;
  themeId: string;
}

export interface OgGradientTheme {
  id: string;
  labelAr: string;
  labelEn: string;
  stops: [string, string, string];
  accent: string;
  textColor: string;
  mutedColor: string;
  isLight?: boolean;
}

export const OG_GRADIENT_THEMES: OgGradientTheme[] = [
  {
    id: 'obsidian-violet',
    labelAr: 'بنفسجي احترافي',
    labelEn: 'Obsidian Violet',
    stops: ['#090414', '#3b0764', '#0f172a'],
    accent: '#e879f9',
    textColor: '#ffffff',
    mutedColor: 'rgba(241, 245, 249, 0.78)',
  },
  {
    id: 'midnight-cyan',
    labelAr: 'تقني سيان',
    labelEn: 'Midnight Cyan',
    stops: ['#020617', '#0e7490', '#1e1b4b'],
    accent: '#38bdf8',
    textColor: '#ffffff',
    mutedColor: 'rgba(224, 242, 254, 0.8)',
  },
  {
    id: 'emerald-carbon',
    labelAr: 'زمردي داكن',
    labelEn: 'Emerald Carbon',
    stops: ['#052e16', '#047857', '#09090b'],
    accent: '#34d399',
    textColor: '#ffffff',
    mutedColor: 'rgba(236, 253, 245, 0.8)',
  },
  {
    id: 'crimson-sunset',
    labelAr: 'أحمر ناري',
    labelEn: 'Crimson Pulse',
    stops: ['#450a0a', '#9f1239', '#1e1b4b'],
    accent: '#fb7185',
    textColor: '#ffffff',
    mutedColor: 'rgba(255, 241, 242, 0.82)',
  },
  {
    id: 'royal-blue',
    labelAr: 'أزرق مؤسسي',
    labelEn: 'Corporate Blue',
    stops: ['#0f172a', '#1d4ed8', '#312e81'],
    accent: '#93c5fd',
    textColor: '#ffffff',
    mutedColor: 'rgba(239, 246, 255, 0.82)',
  },
  {
    id: 'clean-pearl',
    labelAr: 'أبيض تحريري',
    labelEn: 'Clean Editorial',
    stops: ['#ffffff', '#f1f5f9', '#e2e8f0'],
    accent: '#7c3aed',
    textColor: '#0f172a',
    mutedColor: '#475569',
    isLight: true,
  },
];

export function extractHostname(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'example.com';
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return new URL(normalized).hostname.replace(/^www\./i, '');
  } catch {
    return trimmed.replace(/^https?:\/\//i, '').split('/')[0] || 'example.com';
  }
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function buildOgMetaHtml(state: OgMetaState): string {
  const safeTitle = escapeHtmlAttr(state.title.trim() || 'Page Title');
  const safeDesc = escapeHtmlAttr(state.description.trim() || 'Page description');
  const safeUrl = escapeHtmlAttr(
    state.url.trim()
      ? /^https?:\/\//i.test(state.url.trim())
        ? state.url.trim()
        : `https://${state.url.trim()}`
      : 'https://example.com/'
  );
  const safeSite = escapeHtmlAttr(state.siteName.trim() || extractHostname(state.url));
  const safeImage = escapeHtmlAttr(state.imageUrl.trim() || 'https://example.com/og-image.png');
  const safeLocale = escapeHtmlAttr(state.locale.trim() || 'ar_AR');
  const lines = [
    '<!-- Primary Meta Tags -->',
    `<title>${safeTitle}</title>`,
    `<meta name="title" content="${safeTitle}" />`,
    `<meta name="description" content="${safeDesc}" />`,
    `<link rel="canonical" href="${safeUrl}" />`,
    '',
    '<!-- Open Graph / Facebook / WhatsApp / LinkedIn / Telegram -->',
    '<meta property="og:type" content="website" />',
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta property="og:site_name" content="${safeSite}" />`,
    `<meta property="og:locale" content="${safeLocale}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDesc}" />`,
    `<meta property="og:image" content="${safeImage}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<meta property="og:image:alt" content="${safeTitle}" />`,
    '',
    '<!-- X (Twitter) -->',
    `<meta name="twitter:card" content="${state.cardType}" />`,
    `<meta name="twitter:url" content="${safeUrl}" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<meta name="twitter:image" content="${safeImage}" />`,
  ];

  const handle = state.twitterHandle.trim();
  if (handle) {
    const normalizedHandle = handle.startsWith('@') ? handle : `@${handle}`;
    lines.push(`<meta name="twitter:site" content="${escapeHtmlAttr(normalizedHandle)}" />`);
  }

  return lines.join('\n');
}

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/.test(text);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth || !current) {
      current = next;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  const usedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(usedWords).join(' ');
  if (remaining) {
    let last = remaining;
    while (ctx.measureText(last).width > maxWidth && last.length > 4) {
      last = `${last.slice(0, -2)}…`;
    }
    lines.push(last);
  }
  return lines.slice(0, maxLines);
}

export function renderOgCardCanvas(
  canvas: HTMLCanvasElement,
  state: OgMetaState,
  logoImg?: HTMLImageElement | null
): void {
  const W = 1200;
  const H = 630;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = OG_GRADIENT_THEMES.find((t) => t.id === state.themeId) ?? OG_GRADIENT_THEMES[0];
  const rtl = isArabicText(`${state.title} ${state.description}`);
  const domain = extractHostname(state.url);

  ctx.save();
  // Gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, theme.stops[0]);
  bgGrad.addColorStop(0.55, theme.stops[1]);
  bgGrad.addColorStop(1, theme.stops[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative grid
  ctx.save();
  ctx.strokeStyle = theme.isLight ? 'rgba(15, 23, 42, 0.05)' : 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 60; x < W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 60; y < H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  ctx.restore();

  // Accent radial glow
  const glowX = rtl ? W * 0.16 : W * 0.84;
  const glow = ctx.createRadialGradient(glowX, H * 0.25, 20, glowX, H * 0.25, 480);
  glow.addColorStop(0, `${theme.accent}44`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Inner floating border card
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 32);
  ctx.fillStyle = theme.isLight ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.16)';
  ctx.stroke();

  const padX = 96;
  const anchorX = rtl ? W - padX : padX;
  const textMaxW = W - padX * 2 - (logoImg ? 180 : 0);

  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';

  // Top badge pill
  const badgeLabel = state.badgeText.trim() || state.siteName.trim() || domain;
  ctx.font = '700 22px "Cairo", "Plus Jakarta Sans", sans-serif';
  const badgeW = Math.min(460, ctx.measureText(badgeLabel).width + 46);
  const badgeX = rtl ? anchorX - badgeW : anchorX;
  drawRoundedRect(ctx, badgeX, 98, badgeW, 48, 24);
  ctx.fillStyle = theme.isLight ? `${theme.accent}1a` : 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeLabel, rtl ? badgeX + badgeW - 23 : badgeX + 23, 122);

  // Optional logo emblem on opposite side
  if (logoImg && logoImg.naturalWidth > 0) {
    const size = 128;
    const lx = rtl ? padX : W - padX - size;
    const ly = 98;
    ctx.save();
    drawRoundedRect(ctx, lx, ly, size, size, 28);
    ctx.fillStyle = theme.isLight ? '#ffffff' : 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.clip();
    const imgR = logoImg.naturalWidth / Math.max(1, logoImg.naturalHeight);
    let dw = size - 20;
    let dh = size - 20;
    if (imgR > 1) dh = dw / imgR;
    else dw = dh * imgR;
    ctx.drawImage(logoImg, lx + (size - dw) / 2, ly + (size - dh) / 2, dw, dh);
    ctx.restore();
  }

  // Title
  const titleFont = rtl
    ? '800 54px "Cairo", "Tajawal", sans-serif'
    : '800 54px "Plus Jakarta Sans", "Inter", sans-serif';
  ctx.font = titleFont;
  ctx.fillStyle = theme.textColor;
  ctx.textBaseline = 'top';
  const titleLines = wrapLines(
    ctx,
    state.title.trim() || (rtl ? 'عنوان صفحتك الجذاب يظهر هنا' : 'Your High-Impact Page Headline'),
    textMaxW,
    2
  );
  let y = 186;
  for (const line of titleLines) {
    ctx.fillText(line, anchorX, y);
    y += rtl ? 76 : 68;
  }

  // Description
  ctx.font = rtl
    ? '500 28px "Cairo", "Tajawal", sans-serif'
    : '500 27px "Plus Jakarta Sans", "Inter", sans-serif';
  ctx.fillStyle = theme.mutedColor;
  const descLines = wrapLines(
    ctx,
    state.description.trim() ||
      (rtl ? 'وصف مختصر وواضح يظهر في واتساب وإكس وفيسبوك ولينكدإن وتليجرام.' : 'Clear, engaging summary rendered inside social share previews.'),
    textMaxW,
    2
  );
  y += 16;
  for (const line of descLines) {
    ctx.fillText(line, anchorX, y);
    y += rtl ? 46 : 40;
  }

  // Bottom bar
  ctx.fillStyle = theme.accent;
  drawRoundedRect(ctx, padX, H - 122, W - padX * 2, 2, 1);
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.textBaseline = 'middle';
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.font = '700 24px "JetBrains Mono", "Inter", monospace';
  ctx.fillStyle = theme.textColor;
  ctx.fillText(domain, padX, H - 84);

  ctx.textAlign = 'right';
  ctx.font = '600 22px "Plus Jakarta Sans", "Cairo", sans-serif';
  ctx.fillStyle = theme.accent;
  ctx.fillText('1200 × 630 · Open Graph', W - padX, H - 84);

  ctx.restore();
}
