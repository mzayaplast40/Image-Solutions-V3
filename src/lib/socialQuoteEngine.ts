export type QuoteAspectPresetId = 'square' | 'story' | 'landscape';
export type QuoteBgMode = 'gradient' | 'glass' | 'image';
export type QuoteAlign = 'right' | 'center' | 'left';
export type QuoteDirection = 'auto' | 'rtl' | 'ltr';
export type QuoteMarkStyle = 'classic' | 'bar' | 'minimal' | 'none';
export type QuoteExportFormat = 'png' | 'webp';

export interface QuoteAspectPreset {
  id: QuoteAspectPresetId;
  labelAr: string;
  labelEn: string;
  sublabel: string;
  width: number;
  height: number;
}

export const QUOTE_ASPECT_PRESETS: QuoteAspectPreset[] = [
  {
    id: 'square',
    labelAr: 'مربع إنستجرام',
    labelEn: 'Instagram Square',
    sublabel: '1:1 · 1080×1080',
    width: 1080,
    height: 1080,
  },
  {
    id: 'story',
    labelAr: 'ستوري / ريلز',
    labelEn: 'Story / Reels',
    sublabel: '9:16 · 1080×1920',
    width: 1080,
    height: 1920,
  },
  {
    id: 'landscape',
    labelAr: 'X / لينكدإن',
    labelEn: 'X / LinkedIn',
    sublabel: '16:9 · 1200×675',
    width: 1200,
    height: 675,
  },
];

export interface LuxuryGradientPreset {
  id: string;
  nameAr: string;
  nameEn: string;
  stops: [string, string, string];
  angleDeg: number;
  defaultText: string;
  accent: string;
  orbs: [string, string];
}

export const LUXURY_GRADIENTS: LuxuryGradientPreset[] = [
  {
    id: 'midnight-violet',
    nameAr: 'بنفسجي ملكي',
    nameEn: 'Midnight Violet',
    stops: ['#1a0b2e', '#4c1d95', '#0f172a'],
    angleDeg: 135,
    defaultText: '#ffffff',
    accent: '#e879f9',
    orbs: ['rgba(217, 70, 239, 0.42)', 'rgba(56, 189, 248, 0.28)'],
  },
  {
    id: 'emerald-gold',
    nameAr: 'زمردي وذهبي',
    nameEn: 'Emerald Gold',
    stops: ['#042f2e', '#065f46', '#0f172a'],
    angleDeg: 145,
    defaultText: '#fefce8',
    accent: '#fbbf24',
    orbs: ['rgba(16, 185, 129, 0.4)', 'rgba(251, 191, 36, 0.26)'],
  },
  {
    id: 'sunset-amber',
    nameAr: 'غروب دافئ',
    nameEn: 'Sunset Amber',
    stops: ['#431407', '#be123c', '#f59e0b'],
    angleDeg: 135,
    defaultText: '#ffffff',
    accent: '#fde68a',
    orbs: ['rgba(251, 146, 60, 0.48)', 'rgba(244, 63, 94, 0.35)'],
  },
  {
    id: 'deep-ocean',
    nameAr: 'محيط عميق',
    nameEn: 'Deep Ocean',
    stops: ['#020617', '#0c4a6e', '#0891b2'],
    angleDeg: 130,
    defaultText: '#f0f9ff',
    accent: '#67e8f9',
    orbs: ['rgba(14, 165, 233, 0.44)', 'rgba(99, 102, 241, 0.28)'],
  },
  {
    id: 'charcoal-silk',
    nameAr: 'فحمي فاخر',
    nameEn: 'Charcoal Silk',
    stops: ['#09090b', '#18181b', '#27272a'],
    angleDeg: 160,
    defaultText: '#fafafa',
    accent: '#f43f5e',
    orbs: ['rgba(244, 63, 94, 0.26)', 'rgba(168, 85, 247, 0.22)'],
  },
  {
    id: 'rose-quartz',
    nameAr: 'وردي مخملي',
    nameEn: 'Rose Velvet',
    stops: ['#4a044e', '#831843', '#db2777'],
    angleDeg: 135,
    defaultText: '#fff1f2',
    accent: '#fbcfe8',
    orbs: ['rgba(244, 114, 182, 0.45)', 'rgba(192, 132, 252, 0.32)'],
  },
  {
    id: 'royal-indigo',
    nameAr: 'نيلي عصري',
    nameEn: 'Royal Indigo',
    stops: ['#0f172a', '#1e3a8a', '#6d28d9'],
    angleDeg: 125,
    defaultText: '#ffffff',
    accent: '#93c5fd',
    orbs: ['rgba(99, 102, 241, 0.46)', 'rgba(34, 211, 238, 0.26)'],
  },
  {
    id: 'warm-ivory',
    nameAr: 'عاجي كلاسيكي',
    nameEn: 'Warm Ivory',
    stops: ['#faf5ef', '#f3e8d8', '#e7d5be'],
    angleDeg: 145,
    defaultText: '#1c1917',
    accent: '#b45309',
    orbs: ['rgba(217, 119, 6, 0.2)', 'rgba(120, 53, 15, 0.14)'],
  },
];

export interface QuoteFontOption {
  id: string;
  label: string;
  family: string;
  group: 'ar' | 'en';
  weight: string;
}

export const QUOTE_FONT_OPTIONS: QuoteFontOption[] = [
  { id: 'cairo', label: 'Cairo (عربي عصري)', family: '"Cairo", sans-serif', group: 'ar', weight: '700' },
  { id: 'tajawal', label: 'Tajawal (عربي أنيق)', family: '"Tajawal", sans-serif', group: 'ar', weight: '700' },
  { id: 'almarai', label: 'Almarai (عربي واضح)', family: '"Almarai", sans-serif', group: 'ar', weight: '700' },
  { id: 'amiri', label: 'Amiri (نسخ أدبي)', family: '"Amiri", serif', group: 'ar', weight: '700' },
  { id: 'aref-ruqaa', label: 'Aref Ruqaa (رقعة فني)', family: '"Aref Ruqaa", serif', group: 'ar', weight: '700' },
  { id: 'changa', label: 'Changa (هندسي بارز)', family: '"Changa", sans-serif', group: 'ar', weight: '700' },
  { id: 'jakarta', label: 'Plus Jakarta Sans', family: '"Plus Jakarta Sans", sans-serif', group: 'en', weight: '700' },
  { id: 'inter', label: 'Inter Clean', family: '"Inter", sans-serif', group: 'en', weight: '700' },
  { id: 'playfair', label: 'Playfair Display', family: '"Playfair Display", serif', group: 'en', weight: '700' },
  { id: 'oswald', label: 'Oswald Bold', family: '"Oswald", sans-serif', group: 'en', weight: '600' },
  { id: 'caveat', label: 'Caveat Script', family: '"Caveat", cursive', group: 'en', weight: '700' },
  { id: 'dancing', label: 'Dancing Script', family: '"Dancing Script", cursive', group: 'en', weight: '700' },
];

export interface QuoteRenderState {
  presetId: QuoteAspectPresetId;
  bgMode: QuoteBgMode;
  gradientId: string;
  customOverlayOpacity: number; // 0 - 0.85
  customBgBlur: number; // 0 - 20
  glassBlurAlpha: number; // 0.08 - 0.45
  quoteText: string;
  fontId: string;
  fontSize: number; // relative base px at 1080 width
  lineHeight: number; // 1.2 - 2.1
  align: QuoteAlign;
  direction: QuoteDirection;
  textColor: string;
  accentColor: string;
  quoteMarkStyle: QuoteMarkStyle;
  showFrame: boolean;
  showVerified: boolean;
  authorName: string;
  authorHandle: string;
  footerNote: string;
  paddingScale: number; // 0.7 - 1.35
}

export function detectIsRtl(text: string, dir: QuoteDirection): boolean {
  if (dir === 'rtl') return true;
  if (dir === 'ltr') return false;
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
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function wrapParagraphLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.replace(/\r/g, '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

export function renderSocialQuoteCanvas(
  canvas: HTMLCanvasElement,
  state: QuoteRenderState,
  bgImage?: HTMLImageElement | null,
  avatarImage?: HTMLImageElement | null
): void {
  const preset = QUOTE_ASPECT_PRESETS.find((p) => p.id === state.presetId) ?? QUOTE_ASPECT_PRESETS[0];
  const gradient = LUXURY_GRADIENTS.find((g) => g.id === state.gradientId) ?? LUXURY_GRADIENTS[0];
  const font = QUOTE_FONT_OPTIONS.find((f) => f.id === state.fontId) ?? QUOTE_FONT_OPTIONS[0];

  const W = preset.width;
  const H = preset.height;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // 1) Draw background base
  const rad = (gradient.angleDeg * Math.PI) / 180;
  const cx = W / 2;
  const cy = H / 2;
  const diag = Math.sqrt(W * W + H * H) / 2;
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * diag,
    cy - Math.sin(rad) * diag,
    cx + Math.cos(rad) * diag,
    cy + Math.sin(rad) * diag
  );
  grad.addColorStop(0, gradient.stops[0]);
  grad.addColorStop(0.5, gradient.stops[1]);
  grad.addColorStop(1, gradient.stops[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (state.bgMode === 'image' && bgImage && bgImage.naturalWidth > 0) {
    ctx.save();
    if (state.customBgBlur > 0) {
      ctx.filter = `blur(${state.customBgBlur}px)`;
      const bleed = state.customBgBlur * 2.5;
      drawCoverImage(ctx, bgImage, -bleed, -bleed, W + bleed * 2, H + bleed * 2);
    } else {
      drawCoverImage(ctx, bgImage, 0, 0, W, H);
    }
    ctx.restore();

    ctx.fillStyle = `rgba(9, 9, 11, ${state.customOverlayOpacity})`;
    ctx.fillRect(0, 0, W, H);
  } else {
    // Ambient glowing orbs for luxury depth
    const orb1 = ctx.createRadialGradient(W * 0.18, H * 0.18, 10, W * 0.18, H * 0.18, Math.max(W, H) * 0.52);
    orb1.addColorStop(0, gradient.orbs[0]);
    orb1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, W, H);

    const orb2 = ctx.createRadialGradient(W * 0.84, H * 0.82, 10, W * 0.84, H * 0.82, Math.max(W, H) * 0.5);
    orb2.addColorStop(0, gradient.orbs[1]);
    orb2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, W, H);

    // Subtle film-grain style dots texture
    ctx.save();
    ctx.globalAlpha = gradient.id === 'warm-ivory' ? 0.03 : 0.04;
    ctx.fillStyle = '#ffffff';
    const step = 36;
    for (let y = 18; y < H; y += step) {
      for (let x = 18; x < W; x += step) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  }

  // 2) Optional glassmorphism floating card
  const isLandscape = preset.id === 'landscape';
  const baseOuter = isLandscape ? 58 : 76;
  const outerPad = Math.round(baseOuter * state.paddingScale);
  const isLightTheme = state.bgMode !== 'image' && gradient.id === 'warm-ivory';

  let cardX = outerPad;
  let cardY = outerPad;
  let cardW = W - outerPad * 2;
  let cardH = H - outerPad * 2;

  if (state.bgMode === 'glass') {
    const glassMarginX = Math.round((isLandscape ? 72 : 84) * Math.min(1.2, state.paddingScale));
    const glassMarginY = Math.round((isLandscape ? 56 : preset.id === 'story' ? 190 : 96) * Math.min(1.2, state.paddingScale));
    cardX = glassMarginX;
    cardY = glassMarginY;
    cardW = W - glassMarginX * 2;
    cardH = H - glassMarginY * 2;

    // Soft glass shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 64;
    ctx.shadowOffsetY = 24;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 42);
    ctx.fillStyle = isLightTheme
      ? `rgba(255, 255, 255, ${Math.min(0.82, state.glassBlurAlpha + 0.35)})`
      : `rgba(255, 255, 255, ${state.glassBlurAlpha})`;
    ctx.fill();
    ctx.restore();

    // Inner specular sheen
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 42);
    const sheen = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    sheen.addColorStop(0, isLightTheme ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.18)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = sheen;
    ctx.fill();

    // Frosted border
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = isLightTheme ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.28)';
    ctx.stroke();
    ctx.restore();
  } else if (state.showFrame) {
    ctx.save();
    drawRoundedRect(ctx, cardX - 18, cardY - 18, cardW + 36, cardH + 36, 30);
    ctx.lineWidth = 2;
    ctx.strokeStyle = isLightTheme ? 'rgba(28,25,23,0.16)' : 'rgba(255,255,255,0.22)';
    ctx.stroke();
    ctx.restore();
  }

  // Inner content box
  const innerPadX = state.bgMode === 'glass' ? (isLandscape ? 64 : 68) : isLandscape ? 54 : 52;
  const innerPadY = state.bgMode === 'glass' ? (isLandscape ? 50 : 72) : isLandscape ? 42 : 58;
  const contentX = cardX + innerPadX;
  const contentY = cardY + innerPadY;
  const contentW = Math.max(200, cardW - innerPadX * 2);
  const contentH = Math.max(180, cardH - innerPadY * 2);

  const isRtl = detectIsRtl(state.quoteText || state.authorName, state.direction);
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  const alignX =
    state.align === 'center'
      ? contentX + contentW / 2
      : state.align === 'right'
        ? contentX + contentW
        : contentX;
  ctx.textAlign = state.align;

  // 3) Quote typography measurement
  const scaleRatio = isLandscape ? 0.86 : preset.id === 'story' ? 1.05 : 1;
  const computedFontSize = Math.round(state.fontSize * scaleRatio);
  const linePx = computedFontSize * state.lineHeight;
  ctx.font = `${font.weight} ${computedFontSize}px ${font.family}`;

  const textToRender = state.quoteText.trim() || (isRtl ? 'اكتب اقتباسك الملهم هنا...' : 'Write your inspiring quote here...');
  const lines = wrapParagraphLines(ctx, textToRender, state.quoteMarkStyle === 'bar' ? contentW - 36 : contentW);
  const textBlockH = lines.length * linePx;

  const hasAuthor = Boolean(state.authorName.trim() || state.authorHandle.trim() || (avatarImage && avatarImage.naturalWidth > 0));
  const authorBlockH = hasAuthor ? (isLandscape ? 74 : 96) : 0;
  const quoteMarkH = state.quoteMarkStyle === 'classic' ? (isLandscape ? 62 : 90) : 0;
  const totalStackH = quoteMarkH + textBlockH + (hasAuthor ? authorBlockH + 34 : 0);

  let cursorY = contentY + Math.max(0, (contentH - totalStackH) / 2);

  // 4) Optional classic decorative quote mark
  if (state.quoteMarkStyle === 'classic') {
    ctx.save();
    ctx.fillStyle = state.accentColor;
    ctx.globalAlpha = 0.92;
    ctx.font = `700 ${isLandscape ? 116 : 164}px Georgia, "Playfair Display", serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(isRtl ? '”' : '“', alignX, cursorY - (isLandscape ? 24 : 38));
    ctx.restore();
    cursorY += quoteMarkH;
  } else if (state.quoteMarkStyle === 'minimal') {
    ctx.save();
    const pillW = 86;
    const pillH = 7;
    const pillX =
      state.align === 'center'
        ? contentX + (contentW - pillW) / 2
        : state.align === 'right'
          ? contentX + contentW - pillW
          : contentX;
    drawRoundedRect(ctx, pillX, cursorY - 28, pillW, pillH, 4);
    ctx.fillStyle = state.accentColor;
    ctx.fill();
    ctx.restore();
  }

  // 5) Draw accent side bar if chosen
  const textOffsetX =
    state.quoteMarkStyle === 'bar'
      ? state.align === 'right'
        ? -26
        : state.align === 'left'
          ? 26
          : 0
      : 0;

  if (state.quoteMarkStyle === 'bar') {
    ctx.save();
    ctx.fillStyle = state.accentColor;
    const barW = 8;
    const barX =
      state.align === 'right'
        ? contentX + contentW - barW
        : contentX;
    drawRoundedRect(ctx, barX, cursorY + 8, barW, Math.max(40, textBlockH - 12), 4);
    ctx.fill();
    ctx.restore();
  }

  // 6) Render Quote Lines
  ctx.save();
  ctx.font = `${font.weight} ${computedFontSize}px ${font.family}`;
  ctx.fillStyle = state.textColor;
  ctx.textBaseline = 'top';
  ctx.textAlign = state.align;
  if (!isLightTheme) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 4;
  }
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], alignX + textOffsetX, cursorY + i * linePx);
  }
  ctx.restore();

  cursorY += textBlockH + 34;

  // 7) Render Author Footer (Avatar + Name + Handle + Verified Badge)
  if (hasAuthor) {
    const avatarSize = isLandscape ? 60 : 76;
    ctx.save();
    ctx.font = `700 ${isLandscape ? 25 : 30}px "Cairo", "Plus Jakarta Sans", sans-serif`;
    const nameWidth = ctx.measureText(state.authorName.trim()).width;
    ctx.font = `500 ${isLandscape ? 19 : 23}px "Plus Jakarta Sans", "Cairo", sans-serif`;
    const handleWidth = ctx.measureText(state.authorHandle.trim()).width;
    const badgeSpace = state.showVerified && state.authorName.trim() ? 32 : 0;
    const textGroupW = Math.max(nameWidth + badgeSpace, handleWidth);
    const gap = avatarImage && avatarImage.naturalWidth > 0 ? 18 : 0;
    const totalAuthorW = (avatarImage && avatarImage.naturalWidth > 0 ? avatarSize : 0) + gap + textGroupW;

    let groupLeftX = contentX;
    if (state.align === 'center') {
      groupLeftX = contentX + (contentW - totalAuthorW) / 2;
    } else if (state.align === 'right') {
      groupLeftX = contentX + contentW - totalAuthorW;
    }

    const rowCenterY = cursorY + avatarSize / 2;
    let textStartX = groupLeftX;

    if (avatarImage && avatarImage.naturalWidth > 0) {
      const avX = isRtl ? groupLeftX + totalAuthorW - avatarSize : groupLeftX;
      ctx.save();
      ctx.beginPath();
      ctx.arc(avX + avatarSize / 2, rowCenterY, avatarSize / 2 + 3, 0, Math.PI * 2);
      ctx.fillStyle = state.accentColor;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(avX + avatarSize / 2, rowCenterY, avatarSize / 2, 0, Math.PI * 2);
      ctx.clip();
      drawCoverImage(ctx, avatarImage, avX, cursorY, avatarSize, avatarSize);
      ctx.restore();

      textStartX = isRtl ? avX - gap : avX + avatarSize + gap;
    } else if (isRtl) {
      textStartX = groupLeftX + totalAuthorW;
    }

    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = isRtl ? 'right' : 'left';
    ctx.textBaseline = 'middle';

    const nameY = state.authorHandle.trim() ? rowCenterY - (isLandscape ? 12 : 14) : rowCenterY;
    if (state.authorName.trim()) {
      ctx.font = `700 ${isLandscape ? 25 : 30}px "Cairo", "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = state.textColor;
      ctx.fillText(state.authorName.trim(), textStartX, nameY);

      if (state.showVerified) {
        const measured = ctx.measureText(state.authorName.trim()).width;
        const bx = isRtl ? textStartX - measured - 18 : textStartX + measured + 18;
        ctx.beginPath();
        ctx.arc(bx, nameY, 11, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - 4.5, nameY + 0.5);
        ctx.lineTo(bx - 1.2, nameY + 3.8);
        ctx.lineTo(bx + 5, nameY - 3.5);
        ctx.stroke();
      }
    }

    if (state.authorHandle.trim()) {
      ctx.font = `500 ${isLandscape ? 19 : 23}px "Plus Jakarta Sans", "Cairo", sans-serif`;
      ctx.fillStyle = state.textColor;
      ctx.globalAlpha = 0.72;
      ctx.fillText(
        state.authorHandle.trim(),
        textStartX,
        state.authorName.trim() ? rowCenterY + (isLandscape ? 14 : 16) : rowCenterY
      );
    }
    ctx.restore();
  }

  // 8) Footer subtle watermark / date note
  if (state.footerNote.trim()) {
    ctx.save();
    ctx.font = `600 ${isLandscape ? 17 : 20}px "Plus Jakarta Sans", "Cairo", sans-serif`;
    ctx.fillStyle = state.textColor;
    ctx.globalAlpha = 0.52;
    ctx.direction = detectIsRtl(state.footerNote, 'auto') ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.footerNote.trim(), cardX + cardW / 2, cardY + cardH - (isLandscape ? 18 : 26));
    ctx.restore();
  }

  ctx.restore();
}

export async function exportCanvasToBlob(
  canvas: HTMLCanvasElement,
  format: QuoteExportFormat,
  quality = 0.94
): Promise<Blob> {
  const mime = format === 'webp' ? 'image/webp' : 'image/png';
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to export image blob'));
      },
      mime,
      format === 'webp' ? quality : undefined
    );
  });
}
