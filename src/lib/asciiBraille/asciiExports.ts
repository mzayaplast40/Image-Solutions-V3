import type {
  AsciiArtOutput,
  AsciiConversionSettings,
  AsciiTerminalLook,
  ChatFitPresetId,
} from './asciiTypes.ts';

export interface TerminalLookTheme {
  id: AsciiTerminalLook;
  nameAr: string;
  nameEn: string;
  bgHex: string;
  bgSecondaryHex: string;
  fgHex: string;
  glowHex: string;
  gradientEndHex?: string;
}

export const TERMINAL_LOOKS: Record<AsciiTerminalLook, TerminalLookTheme> = {
  'terminal-green': {
    id: 'terminal-green',
    nameAr: 'شاشة CRT خضراء كلاسيكية',
    nameEn: 'Classic Green CRT',
    bgHex: '#041008',
    bgSecondaryHex: '#081D10',
    fgHex: '#4ADE80',
    glowHex: 'rgba(74, 222, 128, 0.52)',
  },
  'amber-phosphor': {
    id: 'amber-phosphor',
    nameAr: 'فوسفور كهرماني دافئ',
    nameEn: 'Amber Phosphor',
    bgHex: '#130B02',
    bgSecondaryHex: '#1E1205',
    fgHex: '#FBBF24',
    glowHex: 'rgba(251, 191, 36, 0.48)',
  },
  gameboy: {
    id: 'gameboy',
    nameAr: 'جيم بوي كلاسيك',
    nameEn: 'Game Boy DMG',
    bgHex: '#9BBC0F',
    bgSecondaryHex: '#8BAC0F',
    fgHex: '#0F380F',
    glowHex: 'rgba(15, 56, 15, 0.18)',
  },
  'neon-cyber': {
    id: 'neon-cyber',
    nameAr: 'نيون سايبربانك',
    nameEn: 'Neon Cyber',
    bgHex: '#090514',
    bgSecondaryHex: '#160B2B',
    fgHex: '#38BDF8',
    gradientEndHex: '#E879F9',
    glowHex: 'rgba(232, 121, 249, 0.5)',
  },
  'sunset-gradient': {
    id: 'sunset-gradient',
    nameAr: 'تدرج غروب متوهج',
    nameEn: 'Sunset Gradient',
    bgHex: '#120816',
    bgSecondaryHex: '#1D0D21',
    fgHex: '#FDBA74',
    gradientEndHex: '#FB7185',
    glowHex: 'rgba(251, 113, 133, 0.42)',
  },
  'clean-dark': {
    id: 'clean-dark',
    nameAr: 'داكن نقي',
    nameEn: 'Clean Dark',
    bgHex: '#0B0F17',
    bgSecondaryHex: '#111827',
    fgHex: '#E2E8F0',
    glowHex: 'rgba(226, 232, 240, 0.25)',
  },
  'clean-light': {
    id: 'clean-light',
    nameAr: 'ورق أبيض ناصع',
    nameEn: 'Clean Light Paper',
    bgHex: '#F8FAFC',
    bgSecondaryHex: '#F1F5F9',
    fgHex: '#0F172A',
    glowHex: 'rgba(15, 23, 42, 0.12)',
  },
};

export interface ChatFitPresetSpec {
  id: ChatFitPresetId;
  labelAr: string;
  labelEn: string;
  maxChars: number | null;
  targetCols: number;
  recommendedMode?: AsciiConversionSettings['mode'];
  wrapCodeBlock?: boolean;
  squareCrop?: boolean;
}

export const CHAT_FIT_PRESETS: ChatFitPresetSpec[] = [
  {
    id: 'discord',
    labelAr: 'ديسكورد (≤ 2000 حرف)',
    labelEn: 'Discord (< 2000 chars)',
    maxChars: 1990,
    targetCols: 44,
    recommendedMode: 'braille',
    wrapCodeBlock: true,
  },
  {
    id: 'x-post',
    labelAr: 'منشور X / تويتر (280)',
    labelEn: 'X Post (280 chars)',
    maxChars: 280,
    targetCols: 22,
    recommendedMode: 'braille',
    wrapCodeBlock: false,
  },
  {
    id: 'bio',
    labelAr: 'بايو / سيرة (150)',
    labelEn: 'Social Bio (150)',
    maxChars: 150,
    targetCols: 16,
    recommendedMode: 'braille',
    wrapCodeBlock: false,
  },
  {
    id: 'twitch',
    labelAr: 'شات تويتش (500)',
    labelEn: 'Twitch Chat (500)',
    maxChars: 495,
    targetCols: 28,
    recommendedMode: 'braille',
    wrapCodeBlock: false,
  },
  {
    id: 'readme',
    labelAr: 'ملف README (80 عمود)',
    labelEn: 'README (80 cols)',
    maxChars: null,
    targetCols: 80,
    recommendedMode: 'detailed-ascii',
    wrapCodeBlock: true,
  },
  {
    id: 'github',
    labelAr: 'تعليق GitHub (72 عمود)',
    labelEn: 'GitHub Comment (72 cols)',
    maxChars: null,
    targetCols: 72,
    recommendedMode: 'braille',
    wrapCodeBlock: true,
  },
  {
    id: 'hd-terminal',
    labelAr: 'طرفية عالية الدقة (120)',
    labelEn: 'HD Terminal (120 cols)',
    maxChars: null,
    targetCols: 120,
    recommendedMode: 'detailed-ascii',
    wrapCodeBlock: false,
  },
  {
    id: 'profile-braille',
    labelAr: 'صورة شخصية لبرايل (مربع)',
    labelEn: 'Profile Photo to Braille',
    maxChars: 1990,
    targetCols: 36,
    recommendedMode: 'braille',
    wrapCodeBlock: false,
    squareCrop: true,
  },
];

/**
 * Solves exact column count so (cols + 1) * rows + fenceChars <= maxChars while preserving aspect.
 */
export function autoFitColsForCharLimit(
  srcWidth: number,
  srcHeight: number,
  cellAspect: number,
  maxChars: number,
  wrapCodeBlock: boolean
): number {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const safeAspect = Math.max(0.3, Math.min(0.8, cellAspect));
  const overhead = wrapCodeBlock ? 8 : 0; // ```\n ... \n```

  let bestCols = 10;
  for (let cols = 10; cols <= 160; cols++) {
    const rows = Math.max(1, Math.round(cols * (safeH / safeW) * safeAspect));
    const totalChars = rows * cols + Math.max(0, rows - 1) + overhead;
    if (totalChars <= maxChars) {
      bestCols = cols;
    } else {
      break;
    }
  }
  return bestCols;
}

/**
 * Strips any accidental RTL directional formatting characters so copied output stays pure LTR ASCII/Unicode.
 */
export function sanitizeStrictLtrText(input: string): string {
  return input.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Builds self-contained HTML with a strict LTR <pre> and contiguous color-run <span> elements.
 */
export function buildColoredHtmlExport(
  output: AsciiArtOutput,
  settings: AsciiConversionSettings
): string {
  const look = TERMINAL_LOOKS[settings.look];
  const isMono = settings.colorMode === 'mono';
  const isBg = settings.colorMode === 'bg-color';

  const bodyLines = output.lines.map((line, r) => {
    if (isMono) {
      return escapeHtml(line);
    }
    const chars = Array.from(line);
    let htmlRow = '';
    let runColor = '';
    let runChars = '';

    const flush = () => {
      if (!runChars) return;
      if (isBg) {
        htmlRow += `<span style="background:${runColor};color:#05070b">${escapeHtml(runChars)}</span>`;
      } else {
        htmlRow += `<span style="color:${runColor}">${escapeHtml(runChars)}</span>`;
      }
      runChars = '';
    };

    for (let c = 0; c < chars.length; c++) {
      const idx = (r * output.cols + c) * 3;
      const hex = `rgb(${output.cellRgb[idx]},${output.cellRgb[idx + 1]},${output.cellRgb[idx + 2]})`;
      if (hex !== runColor) {
        flush();
        runColor = hex;
      }
      runChars += chars[c];
    }
    flush();
    return htmlRow;
  });

  const scanlineCss = settings.crtScanlines
    ? 'background-image:repeating-linear-gradient(0deg,rgba(0,0,0,0.22) 0px,rgba(0,0,0,0.22) 1px,transparent 1px,transparent 3px);'
    : '';
  const glowCss = settings.crtGlow ? `text-shadow:0 0 8px ${look.glowHex};` : '';

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8" />
<title>ASCII & Braille Terminal Art</title>
<style>
  body { margin:0; padding:24px; background:${look.bgHex}; color:${look.fgHex}; display:flex; justify-content:center; align-items:flex-start; min-height:100vh; }
  pre { margin:0; padding:24px; border-radius:12px; background:${look.bgSecondaryHex}; ${scanlineCss} ${glowCss}
        direction:ltr; unicode-bidi:isolate; text-align:left; white-space:pre;
        font-family:"JetBrains Mono","IBM Plex Sans Arabic",ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
        font-size:13px; line-height:1.18; font-variant-ligatures:none; letter-spacing:0; overflow-x:auto; }
</style>
</head>
<body>
<pre dir="ltr">${bodyLines.join('\n')}</pre>
</body>
</html>`;
}

/**
 * Renders crisp terminal PNG onto an HTMLCanvasElement at 1x-4x resolution scale
 * strictly honoring LTR text direction, Look palette, CRT scanlines/glow, and per-cell colors.
 */
export function renderAsciiArtToPngCanvas(
  output: AsciiArtOutput,
  settings: AsciiConversionSettings,
  scaleMultiplier = 2
): HTMLCanvasElement {
  const look = TERMINAL_LOOKS[settings.look];
  const scale = Math.max(1, Math.min(4, Math.round(scaleMultiplier)));
  const fontSize = 14 * scale;
  const lineStep = Math.round(fontSize * 1.18);
  const padX = 24 * scale;
  const padY = 22 * scale;
  const fontSpec = `600 ${fontSize}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  let lineMaxWidth = output.cols * fontSize * 0.62;
  if (mCtx) {
    mCtx.font = fontSpec;
    mCtx.direction = 'ltr';
    mCtx.textAlign = 'left';
    const mC = mCtx as CanvasRenderingContext2D & { letterSpacing?: string };
    if ('letterSpacing' in mC) mC.letterSpacing = '0px';
    lineMaxWidth = 0;
    for (const ln of output.lines) {
      const w = mCtx.measureText(ln).width;
      if (w > lineMaxWidth) lineMaxWidth = w;
    }
    lineMaxWidth = Math.max(120 * scale, lineMaxWidth);
  }

  const width = Math.ceil(lineMaxWidth + padX * 2);
  const height = Math.ceil(Math.max(1, output.rows) * lineStep + padY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, look.bgHex);
  bgGrad.addColorStop(1, look.bgSecondaryHex);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.font = fontSpec;
  ctx.direction = 'ltr';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const cExt = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in cExt) cExt.letterSpacing = '0px';

  if (settings.crtGlow) {
    ctx.shadowBlur = Math.round(7 * scale);
    ctx.shadowColor = look.glowHex;
  }

  const isMono = settings.colorMode === 'mono';
  const isBg = settings.colorMode === 'bg-color';

  if (isMono) {
    if (look.gradientEndHex) {
      const tGrad = ctx.createLinearGradient(padX, 0, width - padX, height);
      tGrad.addColorStop(0, look.fgHex);
      tGrad.addColorStop(1, look.gradientEndHex);
      ctx.fillStyle = tGrad;
    } else {
      ctx.fillStyle = look.fgHex;
    }
    for (let r = 0; r < output.lines.length; r++) {
      ctx.fillText(output.lines[r], padX, padY + r * lineStep);
    }
  } else {
    const charW = lineMaxWidth / Math.max(1, output.cols);
    for (let r = 0; r < output.lines.length; r++) {
      const chars = Array.from(output.lines[r]);
      const y = padY + r * lineStep;
      for (let c = 0; c < chars.length; c++) {
        const idx = (r * output.cols + c) * 3;
        const rgbStr = `rgb(${output.cellRgb[idx]},${output.cellRgb[idx + 1]},${output.cellRgb[idx + 2]})`;
        const x = padX + c * charW;
        if (isBg) {
          ctx.fillStyle = rgbStr;
          ctx.fillRect(x, y, Math.ceil(charW + 0.5), lineStep);
          ctx.fillStyle = '#05070b';
        } else {
          ctx.fillStyle = rgbStr;
        }
        ctx.fillText(chars[c], x, y);
      }
    }
  }

  if (settings.crtScanlines) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    const step = Math.max(2, Math.round(3 * scale));
    const bar = Math.max(1, Math.round(scale));
    for (let y = 0; y < height; y += step) {
      ctx.fillRect(0, y, width, bar);
    }
    ctx.restore();
  }

  return canvas;
}

/**
 * Generates crisp vector SVG export honoring LTR layout, monospace font metrics, and terminal Look.
 */
export function buildAsciiSvgExport(
  output: AsciiArtOutput,
  settings: AsciiConversionSettings
): string {
  const look = TERMINAL_LOOKS[settings.look];
  const fontSize = 14;
  const lineStep = 17;
  const padX = 24;
  const padY = 24;
  const width = Math.ceil(output.cols * fontSize * 0.62 + padX * 2);
  const height = Math.ceil(Math.max(1, output.rows) * lineStep + padY * 2);

  const tspans = output.lines
    .map(
      (line, idx) =>
        `<text x="${padX}" y="${padY + (idx + 1) * lineStep - 3}" xml:space="preserve" direction="ltr" text-anchor="start">${escapeHtml(line)}</text>`
    )
    .join('\n  ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="${look.bgHex}" rx="12" />
  <g fill="${look.fgHex}" font-family="'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace" font-size="${fontSize}" font-weight="600" style="font-variant-ligatures:none;letter-spacing:0">
  ${tspans}
  </g>
</svg>`;
}

/**
 * Renders user-typed text into an offscreen high-contrast banner canvas for text/logo-to-ASCII/Braille conversion.
 */
export function renderTextBannerToImageData(bannerText: string): {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const clean = bannerText.trim() || 'ASCII';
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { rgba: new Uint8ClampedArray(960 * 320 * 4), width: 960, height: 320 };
  }
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 960, 320);

  let size = 150;
  ctx.font = `800 ${size}px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif`;
  while (size > 36 && ctx.measureText(clean).width > 880) {
    size -= 8;
    ctx.font = `800 ${size}px "IBM Plex Sans Arabic", "Plus Jakarta Sans", sans-serif`;
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 480, 160);

  const imgData = ctx.getImageData(0, 0, 960, 320);
  return { rgba: imgData.data, width: 960, height: 320 };
}

/**
 * Generates a self-contained animated terminal HTML player from multiple rendered ASCII frames
 * (used by the optional GIF / Webcam local capture mode).
 */
export function buildAnimatedAsciiHtml(
  frames: string[],
  delayMs: number,
  settings: AsciiConversionSettings
): string {
  const look = TERMINAL_LOOKS[settings.look];
  const safeDelay = Math.max(40, Math.min(2000, Math.round(delayMs)));
  const encodedFrames = JSON.stringify(frames.map(sanitizeStrictLtrText));

  return `<!DOCTYPE html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8" />
<title>Animated ASCII / Braille Terminal</title>
<style>
  body { margin:0; padding:24px; background:${look.bgHex}; color:${look.fgHex}; display:flex; justify-content:center; align-items:center; min-height:100vh; }
  pre { margin:0; padding:24px; border-radius:12px; background:${look.bgSecondaryHex}; direction:ltr; unicode-bidi:isolate; text-align:left; white-space:pre; font-family:"JetBrains Mono",ui-monospace,monospace; font-size:12px; line-height:1.15; font-variant-ligatures:none; letter-spacing:0; }
</style>
</head>
<body>
<pre id="stage" dir="ltr"></pre>
<script>
const frames = ${encodedFrames};
const stage = document.getElementById('stage');
let i = 0;
function tick() {
  if (frames.length) {
    stage.textContent = frames[i];
    i = (i + 1) % frames.length;
  }
}
tick();
setInterval(tick, ${safeDelay});
</script>
</body>
</html>`;
}
