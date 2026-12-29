// Code Mode tokenizer & renderer, Redaction/Annotation layers, OCR secret detection,
// shared full-resolution Canvas composer, social platform packs, and preset URL hash encoding.

import {
  drawBlurredSourceBackdrop,
  drawCoverImage,
  drawGrainOverlay,
  drawMeshGradient,
  drawProceduralTexture,
  getCuratedBackdropById,
  getLinearGradPoints,
  hexToRgb,
  type ProceduralTextureMode,
} from './shadowBeautifierBackdrops.ts';
import {
  OCR_CORE_PATH,
  OCR_LOCAL_LANG_PATH,
  OCR_WORKER_PATH,
} from './ocrLanguages.ts';

// ==========================================
// Extended Types
// ==========================================
export type BeautifierFrameStyle =
  | 'none'
  | 'macos-dark'
  | 'macos-light'
  | 'browser-dark'
  | 'browser-light'
  | 'arc'
  | 'glass'
  | 'outline'
  | 'polaroid'
  | 'sticker';

export type SocialSizePresetId =
  | 'auto'
  | 'x-post'
  | 'og-image'
  | 'linkedin'
  | 'youtube'
  | 'product-hunt'
  | 'dribbble'
  | '1:1'
  | '4:5'
  | '9:16'
  | '4:3'
  | '16:9'
  | 'custom';

export interface SocialSizePreset {
  id: SocialSizePresetId;
  width: number;
  height: number;
  label: string;
  isRatioOnly?: boolean;
  defaultSelectedForPack?: boolean;
}

export const SOCIAL_SIZE_PRESETS: readonly SocialSizePreset[] = [
  { id: 'auto', width: 0, height: 0, label: 'Auto' },
  { id: 'x-post', width: 1200, height: 675, label: 'X / Twitter (1200×675)', defaultSelectedForPack: true },
  { id: 'og-image', width: 1200, height: 630, label: 'Open Graph (1200×630)', defaultSelectedForPack: true },
  { id: 'linkedin', width: 1200, height: 627, label: 'LinkedIn (1200×627)', defaultSelectedForPack: true },
  { id: 'youtube', width: 1280, height: 720, label: 'YouTube (1280×720)' },
  { id: 'product-hunt', width: 1270, height: 760, label: 'Product Hunt (1270×760)' },
  { id: 'dribbble', width: 1600, height: 1200, label: 'Dribbble (1600×1200)' },
  { id: '1:1', width: 1080, height: 1080, label: 'Instagram 1:1 (1080×1080)', defaultSelectedForPack: true },
  { id: '4:5', width: 1080, height: 1350, label: 'Portrait 4:5 (1080×1350)', defaultSelectedForPack: true },
  { id: '9:16', width: 1080, height: 1920, label: 'Story / Reels 9:16 (1080×1920)' },
  { id: '4:3', width: 1440, height: 1080, label: 'Classic 4:3 (1440×1080)' },
  { id: '16:9', width: 1920, height: 1080, label: 'Wide 16:9 (1920×1080)' },
  { id: 'custom', width: 1280, height: 720, label: 'Custom' },
] as const;

export type BackdropSourceMode = 'preset' | 'auto' | 'blurred-source' | 'uploaded-image';

export type RedactionStyle = 'black-bar' | 'pixelate' | 'blur';
export type RedactionKind = 'email' | 'phone' | 'api-key' | 'iban' | 'manual';

export interface RedactionBox {
  id: string;
  x: number; // normalized 0..1 on content
  y: number;
  w: number;
  h: number;
  style: RedactionStyle;
  kind: RedactionKind;
  label?: string;
}

export type AnnotationKind = 'arrow' | 'box' | 'step' | 'spotlight' | 'highlighter' | 'text';

export interface AnnotationItem {
  id: string;
  kind: AnnotationKind;
  x: number; // normalized 0..1 on content
  y: number;
  x2: number; // for arrow / box / spotlight / highlighter
  y2: number;
  color: string;
  strokeWidth: number;
  text?: string;
  stepNumber?: number;
  fontSize?: number;
}

export interface BeautifierState {
  padding: number;
  borderRadius: number;
  shadowSize: number;
  shadowOpacity: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  shadowColor: string;
  innerBorderWidth: number;
  innerBorderColor: string;
  glassBorder: boolean;
  tiltX: number; // degrees -12..12 affine skew
  tiltY: number;
  frameStyle: BeautifierFrameStyle;
  browserUrl: string;
  polaroidCaption: string;
  backdropMode: BackdropSourceMode;
  backgroundId: string;
  customColor1: string;
  customColor2: string;
  gradientAngle: number;
  meshSeed: number;
  autoColors: string[];
  autoLocks: (string | null)[];
  textureMode: ProceduralTextureMode;
  textureIntensity: number;
  grainAmount: number;
  blurStrength: number;
  sizePreset: SocialSizePresetId;
  customWidth: number;
  customHeight: number;
  watermarkEnabled: boolean;
  rtlChrome: boolean;
}

export const DEFAULT_BEAUTIFIER_STATE: BeautifierState = {
  padding: 72,
  borderRadius: 18,
  shadowSize: 48,
  shadowOpacity: 0.42,
  shadowOffsetX: 0,
  shadowOffsetY: 22,
  shadowColor: '#09090B',
  innerBorderWidth: 0,
  innerBorderColor: 'rgba(255,255,255,0.28)',
  glassBorder: true,
  tiltX: 0,
  tiltY: 0,
  frameStyle: 'macos-dark',
  browserUrl: 'https://imagesolutions.app/showcase',
  polaroidCaption: 'Image Solutions Showcase',
  backdropMode: 'preset',
  backgroundId: 'sunset-violet',
  customColor1: '#6366F1',
  customColor2: '#EC4899',
  gradientAngle: 135,
  meshSeed: 42,
  autoColors: ['#4F46E5', '#EC4899', '#0EA5E9', '#8B5CF6'],
  autoLocks: [null, null, null, null],
  textureMode: 'none',
  textureIntensity: 0.35,
  grainAmount: 0.12,
  blurStrength: 28,
  sizePreset: 'auto',
  customWidth: 1280,
  customHeight: 720,
  watermarkEnabled: true,
  rtlChrome: false,
};

// ==========================================
// Code Mode Tokenizer & Themes
// ==========================================
export type CodeLanguage = 'ts' | 'js' | 'python' | 'html' | 'css' | 'json';
export type CodeThemeId = 'dracula' | 'one-dark' | 'night-owl' | 'github-light' | 'nord' | 'monokai';

export interface CodeThemePalette {
  id: CodeThemeId;
  label: string;
  bg: string;
  gutterBg: string;
  gutterText: string;
  text: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  operator: string;
  tag: string;
  attr: string;
  accent: string;
  isLight?: boolean;
}

export const CODE_THEMES: readonly CodeThemePalette[] = [
  {
    id: 'dracula',
    label: 'Dracula',
    bg: '#282A36',
    gutterBg: '#232530',
    gutterText: '#6272A4',
    text: '#F8F8F2',
    keyword: '#FF79C6',
    string: '#F1FA8C',
    number: '#BD93F9',
    comment: '#6272A4',
    operator: '#8BE9FD',
    tag: '#FF79C6',
    attr: '#50FA7B',
    accent: '#BD93F9',
  },
  {
    id: 'one-dark',
    label: 'One Dark',
    bg: '#282C34',
    gutterBg: '#21252B',
    gutterText: '#5C6370',
    text: '#ABB2BF',
    keyword: '#C678DD',
    string: '#98C379',
    number: '#D19A66',
    comment: '#5C6370',
    operator: '#56B6C2',
    tag: '#E06C75',
    attr: '#D19A66',
    accent: '#61AFEF',
  },
  {
    id: 'night-owl',
    label: 'Night Owl',
    bg: '#011627',
    gutterBg: '#011221',
    gutterText: '#4B6479',
    text: '#D6DEEB',
    keyword: '#C792EA',
    string: '#ECC48D',
    number: '#F78C6C',
    comment: '#637777',
    operator: '#7FDBCA',
    tag: '#7FDBCA',
    attr: '#ADD8E6',
    accent: '#82AAFF',
  },
  {
    id: 'github-light',
    label: 'GitHub Light',
    bg: '#FFFFFF',
    gutterBg: '#F6F8FA',
    gutterText: '#8C959F',
    text: '#24292F',
    keyword: '#CF222E',
    string: '#0A3069',
    number: '#0550AE',
    comment: '#6E7781',
    operator: '#0550AE',
    tag: '#116329',
    attr: '#953800',
    accent: '#0969DA',
    isLight: true,
  },
  {
    id: 'nord',
    label: 'Nord',
    bg: '#2E3440',
    gutterBg: '#272C36',
    gutterText: '#616E88',
    text: '#D8DEE9',
    keyword: '#81A1C1',
    string: '#A3BE8C',
    number: '#B48EAD',
    comment: '#616E88',
    operator: '#88C0D0',
    tag: '#81A1C1',
    attr: '#8FBCBB',
    accent: '#88C0D0',
  },
  {
    id: 'monokai',
    label: 'Monokai',
    bg: '#272822',
    gutterBg: '#1F201B',
    gutterText: '#75715E',
    text: '#F8F8F2',
    keyword: '#F92672',
    string: '#E6DB74',
    number: '#AE81FF',
    comment: '#75715E',
    operator: '#66D9EF',
    tag: '#F92672',
    attr: '#A6E22E',
    accent: '#A6E22E',
  },
] as const;

export interface CodeSettings {
  language: CodeLanguage;
  themeId: CodeThemeId;
  code: string;
  showLineNumbers: boolean;
  showLanguageBadge: boolean;
  fontSize: number;
}

export const DEFAULT_CODE_SNIPPET = `// Local-first Screenshot Beautifier Pipeline
export async function beautifyFrame(input: ImageBitmap): Promise<Blob> {
  const palette = extractOklabPalette(input, { k: 6 });
  const canvas = renderMeshBackdrop(input.width, input.height, palette);
  return await canvasToBlob(canvas, 'image/png', 0.96);
}`;

export const DEFAULT_CODE_SETTINGS: CodeSettings = {
  language: 'ts',
  themeId: 'dracula',
  code: DEFAULT_CODE_SNIPPET,
  showLineNumbers: true,
  showLanguageBadge: true,
  fontSize: 20,
};

export interface CodeToken {
  type: 'plain' | 'keyword' | 'string' | 'number' | 'comment' | 'operator' | 'tag' | 'attr';
  value: string;
}

const JS_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'async', 'await', 'export', 'import', 'from',
  'type', 'interface', 'class', 'extends', 'new', 'if', 'else', 'for', 'while', 'switch',
  'case', 'break', 'default', 'try', 'catch', 'finally', 'throw', 'true', 'false', 'null',
  'undefined', 'void', 'string', 'number', 'boolean', 'Promise', 'readonly',
]);

const PY_KEYWORDS = new Set([
  'def', 'return', 'async', 'await', 'import', 'from', 'class', 'if', 'elif', 'else',
  'for', 'in', 'while', 'try', 'except', 'finally', 'with', 'as', 'pass', 'True', 'False',
  'None', 'and', 'or', 'not', 'lambda', 'yield',
]);

export function tokenizeCodeLine(line: string, language: CodeLanguage): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    // Comments
    if ((language === 'js' || language === 'ts') && line.startsWith('//', i)) {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }
    if (language === 'python' && line[i] === '#') {
      tokens.push({ type: 'comment', value: line.slice(i) });
      break;
    }
    if (language === 'css' && line.startsWith('/*', i)) {
      const end = line.indexOf('*/', i + 2);
      const val = end === -1 ? line.slice(i) : line.slice(i, end + 2);
      tokens.push({ type: 'comment', value: val });
      i += val.length;
      continue;
    }
    if (language === 'html' && line.startsWith('<!--', i)) {
      const end = line.indexOf('-->', i + 4);
      const val = end === -1 ? line.slice(i) : line.slice(i, end + 3);
      tokens.push({ type: 'comment', value: val });
      i += val.length;
      continue;
    }

    // Strings
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      const val = line.slice(i, j);
      if (language === 'json' && /^\s*:/.test(line.slice(j))) {
        tokens.push({ type: 'attr', value: val });
      } else {
        tokens.push({ type: 'string', value: val });
      }
      i = j;
      continue;
    }

    // HTML tags
    if (language === 'html' && ch === '<') {
      const tagMatch = line.slice(i).match(/^<\/?[A-Za-z][A-Za-z0-9-]*/);
      if (tagMatch) {
        tokens.push({ type: 'tag', value: tagMatch[0] });
        i += tagMatch[0].length;
        continue;
      }
    }

    // CSS properties
    if (language === 'css') {
      const propMatch = line.slice(i).match(/^([a-z-]+)(\s*:)/i);
      if (propMatch) {
        tokens.push({ type: 'attr', value: propMatch[1] });
        tokens.push({ type: 'operator', value: propMatch[2] });
        i += propMatch[0].length;
        continue;
      }
    }

    // Numbers
    const numMatch = line.slice(i).match(/^\d+(\.\d+)?/);
    if (numMatch && (i === 0 || !/[A-Za-z0-9_$]/.test(line[i - 1]))) {
      tokens.push({ type: 'number', value: numMatch[0] });
      i += numMatch[0].length;
      continue;
    }

    // Words / keywords
    const wordMatch = line.slice(i).match(/^[A-Za-z_$][A-Za-z0-9_$]*/);
    if (wordMatch) {
      const word = wordMatch[0];
      if (
        (language === 'js' || language === 'ts') && JS_KEYWORDS.has(word)
      ) {
        tokens.push({ type: 'keyword', value: word });
      } else if (language === 'python' && PY_KEYWORDS.has(word)) {
        tokens.push({ type: 'keyword', value: word });
      } else if (language === 'json' && (word === 'true' || word === 'false' || word === 'null')) {
        tokens.push({ type: 'keyword', value: word });
      } else if (language === 'html' && /^\s*=/.test(line.slice(i + word.length))) {
        tokens.push({ type: 'attr', value: word });
      } else {
        tokens.push({ type: 'plain', value: word });
      }
      i += word.length;
      continue;
    }

    // Operators / punctuation
    if ('{}[]().,:;+-*/=<>!&|?'.includes(ch)) {
      tokens.push({ type: 'operator', value: ch });
      i += 1;
      continue;
    }

    tokens.push({ type: 'plain', value: ch });
    i += 1;
  }
  return tokens;
}

export function renderCodeToCanvas(settings: CodeSettings): HTMLCanvasElement {
  const palette = CODE_THEMES.find((t) => t.id === settings.themeId) ?? CODE_THEMES[0];
  const rawLines = (settings.code || ' ').replace(/\t/g, '  ').split('\n');
  const lines = rawLines.length > 0 ? rawLines : [''];
  const fontSize = Math.max(14, Math.min(34, settings.fontSize || 20));
  const lineHeight = Math.round(fontSize * 1.62);
  const padX = Math.round(fontSize * 1.6);
  const padY = Math.round(fontSize * 1.35);
  const gutterWidth = settings.showLineNumbers
    ? Math.max(46, String(lines.length).length * Math.round(fontSize * 0.72) + Math.round(fontSize * 1.4))
    : 0;

  const fontSpec = `500 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  let maxLineW = 540;
  if (mctx) {
    mctx.font = fontSpec;
    for (const line of lines) {
      const w = mctx.measureText(line).width;
      if (w > maxLineW) maxLineW = w;
    }
  }

  const width = Math.min(2400, Math.max(760, Math.ceil(gutterWidth + padX * 2 + maxLineW + 40)));
  const height = Math.max(260, Math.ceil(padY * 2 + lines.length * lineHeight + (settings.showLanguageBadge ? 22 : 0)));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // Background
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, width, height);

  if (settings.showLineNumbers && gutterWidth > 0) {
    ctx.fillStyle = palette.gutterBg;
    ctx.fillRect(0, 0, gutterWidth, height);
    ctx.fillStyle = palette.isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(gutterWidth - 1, 0, 1, height);
  }

  // Always LTR for code
  ctx.direction = 'ltr';
  ctx.textBaseline = 'middle';
  ctx.font = fontSpec;

  const topOffset = padY + (settings.showLanguageBadge ? 10 : 0);

  lines.forEach((line, idx) => {
    const cy = topOffset + idx * lineHeight + lineHeight / 2;
    if (settings.showLineNumbers && gutterWidth > 0) {
      ctx.fillStyle = palette.gutterText;
      ctx.textAlign = 'right';
      ctx.fillText(String(idx + 1), gutterWidth - Math.round(fontSize * 0.7), cy);
    }

    ctx.textAlign = 'left';
    let cursorX = gutterWidth + padX;
    const tokens = tokenizeCodeLine(line, settings.language);
    for (const tok of tokens) {
      ctx.fillStyle =
        tok.type === 'keyword'
          ? palette.keyword
          : tok.type === 'string'
            ? palette.string
            : tok.type === 'number'
              ? palette.number
              : tok.type === 'comment'
                ? palette.comment
                : tok.type === 'operator'
                  ? palette.operator
                  : tok.type === 'tag'
                    ? palette.tag
                    : tok.type === 'attr'
                      ? palette.attr
                      : palette.text;
      ctx.fillText(tok.value, cursorX, cy);
      cursorX += ctx.measureText(tok.value).width;
    }
  });

  if (settings.showLanguageBadge) {
    const label = settings.language.toUpperCase();
    ctx.font = `700 ${Math.max(11, Math.round(fontSize * 0.62))}px ui-sans-serif, system-ui, sans-serif`;
    const tw = ctx.measureText(label).width;
    const bw = tw + 18;
    const bh = Math.round(fontSize * 1.15);
    const bx = width - bw - 18;
    const by = 14;
    ctx.fillStyle = palette.isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.1)';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 8);
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
  }

  return canvas;
}

// ==========================================
// Smart Sensitive Data Detection & Offline OCR
// ==========================================
export interface DetectedSensitiveMatch {
  kind: Exclude<RedactionKind, 'manual'>;
  text: string;
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const API_KEY_RE =
  /\b(?:sk_(?:live|test)_[A-Za-z0-9]{12,}|pk_(?:live|test)_[A-Za-z0-9]{12,}|ghp_[A-Za-z0-9]{16,}|gho_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[0-9A-Za-z-]{10,}|eyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,})\b/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,4})?\b/g;
const PHONE_RE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}\b/g;

export function detectSensitivePatterns(input: string): DetectedSensitiveMatch[] {
  const results: DetectedSensitiveMatch[] = [];
  const check = (re: RegExp, kind: Exclude<RedactionKind, 'manual'>) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(input)) !== null) {
      const value = m[0].trim();
      if (kind === 'phone') {
        const digits = value.replace(/\D/g, '');
        if (digits.length < 8 || digits.length > 15) continue;
      }
      if (value.length >= 6) {
        results.push({ kind, text: value });
      }
    }
  };
  check(EMAIL_RE, 'email');
  check(API_KEY_RE, 'api-key');
  check(IBAN_RE, 'iban');
  check(PHONE_RE, 'phone');
  return results;
}

interface TesseractWordLike {
  text?: string;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
}

interface TesseractLineLike {
  text?: string;
  bbox?: { x0: number; y0: number; x1: number; y1: number };
  words?: TesseractWordLike[];
}

export async function runLocalOcrRedactionScan(
  source: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number },
  defaultStyle: RedactionStyle = 'black-bar',
  onProgress?: (pct: number) => void
): Promise<RedactionBox[]> {
  const srcW = source.naturalWidth || source.width || 1000;
  const srcH = source.naturalHeight || source.height || 600;
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(16, Math.round(srcW * scale));
  const h = Math.max(16, Math.round(srcH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(source, 0, 0, w, h);

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker(['eng', 'ara'], 1, {
    workerPath: OCR_WORKER_PATH,
    corePath: OCR_CORE_PATH,
    langPath: OCR_LOCAL_LANG_PATH,
    gzip: true,
    cacheMethod: 'write',
    logger: (m: { status?: string; progress?: number }) => {
      if (onProgress && typeof m.progress === 'number') {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });

  try {
    const result = await worker.recognize(workCanvas);
    const data = result.data as unknown as {
      words?: TesseractWordLike[];
      lines?: TesseractLineLike[];
    };

    const boxes: RedactionBox[] = [];
    const seenKeys = new Set<string>();

    const addBox = (
      bbox: { x0: number; y0: number; x1: number; y1: number },
      kind: Exclude<RedactionKind, 'manual'>,
      label: string
    ) => {
      const padX = Math.max(4, (bbox.x1 - bbox.x0) * 0.06);
      const padY = Math.max(3, (bbox.y1 - bbox.y0) * 0.14);
      const nx = Math.max(0, (bbox.x0 - padX) / w);
      const ny = Math.max(0, (bbox.y0 - padY) / h);
      const nw = Math.min(1 - nx, (bbox.x1 - bbox.x0 + padX * 2) / w);
      const nh = Math.min(1 - ny, (bbox.y1 - bbox.y0 + padY * 2) / h);
      if (nw < 0.01 || nh < 0.008) return;
      const key = `${Math.round(nx * 50)}-${Math.round(ny * 50)}-${kind}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      boxes.push({
        id: `ocr-${Date.now()}-${boxes.length}-${Math.floor(Math.random() * 1000)}`,
        x: nx,
        y: ny,
        w: nw,
        h: nh,
        style: defaultStyle,
        kind,
        label: label.slice(0, 32),
      });
    };

    // Check individual words first for tight boxes
    const words = data.words ?? [];
    for (const word of words) {
      if (!word.text || !word.bbox) continue;
      const matches = detectSensitivePatterns(word.text);
      if (matches.length > 0) {
        addBox(word.bbox, matches[0].kind, matches[0].text);
      }
    }

    // Check full lines for spaced phone numbers or IBANs
    const lines = data.lines ?? [];
    for (const line of lines) {
      if (!line.text || !line.bbox) continue;
      const matches = detectSensitivePatterns(line.text);
      for (const m of matches) {
        if (m.kind === 'phone' || m.kind === 'iban') {
          // Only add line box if it wasn't already covered tightly
          addBox(line.bbox, m.kind, m.text);
        }
      }
    }

    return boxes;
  } finally {
    await worker.terminate();
  }
}

// ==========================================
// Layout & Shared Pure Canvas Composer
// ==========================================
export interface ComposeLayout {
  canvasWidth: number;
  canvasHeight: number;
  cardX: number;
  cardY: number;
  cardWidth: number;
  cardHeight: number;
  titleBarHeight: number;
  footerHeight: number;
  imageX: number;
  imageY: number;
  imageWidth: number;
  imageHeight: number;
  effectiveRadius: number;
  scaleFactor: number;
}

function getTitleBarHeightForFrame(cardW: number, frameStyle: BeautifierFrameStyle): number {
  if (frameStyle === 'none' || frameStyle === 'outline' || frameStyle === 'polaroid' || frameStyle === 'sticker') {
    return 0;
  }
  const base = Math.max(360, cardW);
  if (frameStyle === 'browser-light' || frameStyle === 'browser-dark' || frameStyle === 'arc') {
    return Math.round(Math.max(40, Math.min(76, base * 0.056)));
  }
  return Math.round(Math.max(32, Math.min(60, base * 0.044)));
}

export function computeBeautifierLayout(
  srcW: number,
  srcH: number,
  state: BeautifierState
): ComposeLayout {
  const safeW = Math.max(16, Math.round(srcW));
  const safeH = Math.max(16, Math.round(srcH));

  const preset = SOCIAL_SIZE_PRESETS.find((p) => p.id === state.sizePreset) ?? SOCIAL_SIZE_PRESETS[0];
  const isFixedCanvas = preset.id !== 'auto';
  const targetW = preset.id === 'custom' ? Math.max(320, Math.min(4096, state.customWidth || 1280)) : preset.width;
  const targetH = preset.id === 'custom' ? Math.max(320, Math.min(4096, state.customHeight || 720)) : preset.height;

  if (!isFixedCanvas) {
    const scaleFactor = Math.max(0.65, Math.min(2.5, Math.max(safeW, safeH) / 1000));
    const pad = Math.max(0, Math.round(state.padding * scaleFactor));
    const sidePad = state.frameStyle === 'polaroid' ? Math.round(22 * scaleFactor) : 0;
    const footerH = state.frameStyle === 'polaroid' ? Math.round(68 * scaleFactor) : 0;
    const titleH = getTitleBarHeightForFrame(safeW + sidePad * 2, state.frameStyle);

    const cardWidth = safeW + sidePad * 2;
    const cardHeight = safeH + titleH + sidePad + footerH;
    const canvasWidth = cardWidth + pad * 2;
    const canvasHeight = cardHeight + pad * 2;
    const cardX = pad;
    const cardY = pad;
    const maxR = Math.floor(Math.min(cardWidth, cardHeight) / 2);
    const effectiveRadius =
      state.frameStyle === 'polaroid'
        ? Math.round(8 * scaleFactor)
        : Math.max(0, Math.min(maxR, Math.round(state.borderRadius * scaleFactor)));

    return {
      canvasWidth,
      canvasHeight,
      cardX,
      cardY,
      cardWidth,
      cardHeight,
      titleBarHeight: titleH,
      footerHeight: footerH,
      imageX: cardX + sidePad,
      imageY: cardY + titleH + sidePad,
      imageWidth: safeW,
      imageHeight: safeH,
      effectiveRadius,
      scaleFactor,
    };
  }

  // Fixed social canvas with auto-balanced card scaling inside padding
  const scaleFactor = Math.max(0.6, Math.min(2.4, Math.max(targetW, targetH) / 1000));
  const pad = Math.max(16, Math.round(Math.min(targetW * 0.34, targetH * 0.34, state.padding * scaleFactor)));
  const availW = Math.max(64, targetW - pad * 2);
  const availH = Math.max(64, targetH - pad * 2);

  const sidePad = state.frameStyle === 'polaroid' ? Math.round(18 * scaleFactor) : 0;
  const footerH = state.frameStyle === 'polaroid' ? Math.round(58 * scaleFactor) : 0;
  const estTitleH = getTitleBarHeightForFrame(Math.min(availW, safeW), state.frameStyle);

  const innerAvailW = Math.max(32, availW - sidePad * 2);
  const innerAvailH = Math.max(32, availH - estTitleH - sidePad - footerH);
  const fit = Math.min(innerAvailW / safeW, innerAvailH / safeH);

  const imageWidth = Math.max(16, Math.round(safeW * fit));
  const imageHeight = Math.max(16, Math.round(safeH * fit));
  const titleH = getTitleBarHeightForFrame(imageWidth + sidePad * 2, state.frameStyle);
  const cardWidth = imageWidth + sidePad * 2;
  const cardHeight = imageHeight + titleH + sidePad + footerH;
  const cardX = Math.round((targetW - cardWidth) / 2);
  const cardY = Math.round((targetH - cardHeight) / 2);
  const maxR = Math.floor(Math.min(cardWidth, cardHeight) / 2);
  const effectiveRadius =
    state.frameStyle === 'polaroid'
      ? Math.round(8 * scaleFactor)
      : Math.max(0, Math.min(maxR, Math.round(state.borderRadius * scaleFactor)));

  return {
    canvasWidth: targetW,
    canvasHeight: targetH,
    cardX,
    cardY,
    cardWidth,
    cardHeight,
    titleBarHeight: titleH,
    footerHeight: footerH,
    imageX: cardX + sidePad,
    imageY: cardY + titleH + sidePad,
    imageWidth,
    imageHeight,
    effectiveRadius,
    scaleFactor,
  };
}

function burnRedactionsOntoContext(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number },
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  redactions: readonly RedactionBox[]
): void {
  if (redactions.length === 0) return;
  const srcW = source.naturalWidth || source.width || destW;
  const srcH = source.naturalHeight || source.height || destH;

  for (const box of redactions) {
    const rx = destX + box.x * destW;
    const ry = destY + box.y * destH;
    const rw = Math.max(2, box.w * destW);
    const rh = Math.max(2, box.h * destH);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, 4);
    ctx.clip();

    if (box.style === 'black-bar') {
      ctx.fillStyle = '#09090B';
      ctx.fillRect(rx, ry, rw, rh);
    } else if (box.style === 'pixelate') {
      const blocks = Math.max(4, Math.min(18, Math.round(Math.min(rw, rh) / 6)));
      const pCanvas = document.createElement('canvas');
      const pw = Math.max(3, Math.round((rw / Math.max(1, rh)) * blocks));
      const ph = Math.max(3, blocks);
      pCanvas.width = pw;
      pCanvas.height = ph;
      const pctx = pCanvas.getContext('2d');
      if (pctx) {
        pctx.drawImage(
          source,
          box.x * srcW,
          box.y * srcH,
          Math.max(1, box.w * srcW),
          Math.max(1, box.h * srcH),
          0,
          0,
          pw,
          ph
        );
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(pCanvas, 0, 0, pw, ph, rx, ry, rw, rh);
      }
    } else {
      // blur — visual obfuscation
      ctx.filter = `blur(${Math.max(6, Math.round(Math.min(rw, rh) * 0.42))}px)`;
      ctx.drawImage(
        source,
        box.x * srcW,
        box.y * srcH,
        Math.max(1, box.w * srcW),
        Math.max(1, box.h * srcH),
        rx - 8,
        ry - 8,
        rw + 16,
        rh + 16
      );
      ctx.filter = 'none';
    }
    ctx.restore();
  }
}

function drawAnnotationsOnContent(
  ctx: CanvasRenderingContext2D,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  annotations: readonly AnnotationItem[],
  scaleFactor: number,
  isRtl: boolean
): void {
  if (annotations.length === 0) return;

  // 1) Spotlight overlays first so other annotations stay crisp above them
  const spotlights = annotations.filter((a) => a.kind === 'spotlight');
  if (spotlights.length > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(destX, destY, destW, destH);
    for (const sp of spotlights) {
      const sx = destX + Math.min(sp.x, sp.x2) * destW;
      const sy = destY + Math.min(sp.y, sp.y2) * destH;
      const sw = Math.max(8, Math.abs(sp.x2 - sp.x) * destW);
      const sh = Math.max(8, Math.abs(sp.y2 - sp.y) * destH);
      ctx.roundRect(sx, sy, sw, sh, 10 * scaleFactor);
    }
    ctx.fillStyle = 'rgba(2, 6, 23, 0.56)';
    ctx.fill('evenodd');
    ctx.restore();
  }

  for (const ann of annotations) {
    const x1 = destX + ann.x * destW;
    const y1 = destY + ann.y * destH;
    const x2 = destX + ann.x2 * destW;
    const y2 = destY + ann.y2 * destH;
    const lw = Math.max(2, ann.strokeWidth * scaleFactor);

    ctx.save();
    if (ann.kind === 'highlighter') {
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.max(6, Math.abs(x2 - x1));
      const rh = Math.max(6, Math.abs(y2 - y1));
      const rgb = hexToRgb(ann.color || '#FACC15');
      ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.36)`;
      ctx.fillRect(rx, ry, rw, rh);
    } else if (ann.kind === 'box') {
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.max(6, Math.abs(x2 - x1));
      const rh = Math.max(6, Math.abs(y2 - y1));
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 8 * scaleFactor);
      ctx.stroke();
    } else if (ann.kind === 'spotlight') {
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.max(8, Math.abs(x2 - x1));
      const rh = Math.max(8, Math.abs(y2 - y1));
      ctx.strokeStyle = ann.color || '#38BDF8';
      ctx.lineWidth = Math.max(2, lw * 0.8);
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, 10 * scaleFactor);
      ctx.stroke();
    } else if (ann.kind === 'arrow') {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len > 4) {
        const headLen = Math.max(12 * scaleFactor, lw * 3.8);
        const angle = Math.atan2(dy, dx);
        ctx.strokeStyle = ann.color;
        ctx.fillStyle = ann.color;
        ctx.lineWidth = lw;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2 - Math.cos(angle) * headLen * 0.65, y2 - Math.sin(angle) * headLen * 0.65);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
        ctx.closePath();
        ctx.fill();
      }
    } else if (ann.kind === 'step') {
      const r = Math.max(14, 18 * scaleFactor);
      ctx.shadowColor = 'rgba(0,0,0,0.32)';
      ctx.shadowBlur = 10 * scaleFactor;
      ctx.beginPath();
      ctx.arc(x1, y1, r, 0, Math.PI * 2);
      ctx.fillStyle = ann.color;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(2, 2.5 * scaleFactor);
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.round(r * 1.05)}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(ann.stepNumber ?? 1), x1, y1 + 0.5);
    } else if (ann.kind === 'text' && ann.text) {
      const fontSize = Math.max(14, (ann.fontSize ?? 26) * scaleFactor);
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      ctx.font = `700 ${Math.round(fontSize)}px "IBM Plex Sans Arabic", "Cairo", "Tajawal", ui-sans-serif, system-ui, sans-serif`;
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.textBaseline = 'top';
      ctx.lineWidth = Math.max(3, fontSize * 0.16);
      ctx.strokeStyle = 'rgba(9, 9, 11, 0.72)';
      ctx.lineJoin = 'round';
      ctx.strokeText(ann.text, x1, y1);
      ctx.fillStyle = ann.color || '#FFFFFF';
      ctx.fillText(ann.text, x1, y1);
    }
    ctx.restore();
  }
}

export interface RenderBeautifiedOptions {
  source: CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number };
  uploadedBackdrop?: (CanvasImageSource & { naturalWidth?: number; naturalHeight?: number; width: number; height: number }) | null;
  state: BeautifierState;
  redactions: readonly RedactionBox[];
  annotations: readonly AnnotationItem[];
  maxPreviewDimension?: number;
  exportScale?: number;
  watermarkLabel?: string;
  isRtl?: boolean;
  selectionOverlay?: {
    kind: 'redaction' | 'annotation';
    id: string;
  } | null;
}

export function renderBeautifiedCanvas(
  canvas: HTMLCanvasElement,
  opts: RenderBeautifiedOptions
): ComposeLayout {
  const {
    source,
    uploadedBackdrop,
    state,
    redactions,
    annotations,
    maxPreviewDimension,
    exportScale = 1,
    watermarkLabel,
    isRtl = false,
    selectionOverlay,
  } = opts;

  const srcW = source.naturalWidth || source.width || 1280;
  const srcH = source.naturalHeight || source.height || 720;
  const layout = computeBeautifierLayout(srcW, srcH, state);

  let scale = Math.max(0.25, Math.min(4, exportScale));
  if (maxPreviewDimension) {
    const maxDim = Math.max(layout.canvasWidth, layout.canvasHeight) * scale;
    if (maxDim > maxPreviewDimension) {
      scale = maxPreviewDimension / Math.max(layout.canvasWidth, layout.canvasHeight);
    }
  }

  const outW = Math.max(1, Math.round(layout.canvasWidth * scale));
  const outH = Math.max(1, Math.round(layout.canvasHeight * scale));
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return layout;

  ctx.save();
  ctx.clearRect(0, 0, outW, outH);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const { canvasWidth, canvasHeight } = layout;

  // 1. Backdrop
  if (state.backdropMode === 'uploaded-image' && uploadedBackdrop) {
    drawCoverImage(ctx, canvasWidth, canvasHeight, uploadedBackdrop);
  } else if (state.backdropMode === 'blurred-source') {
    drawBlurredSourceBackdrop(ctx, canvasWidth, canvasHeight, source, state.blurStrength);
  } else if (state.backdropMode === 'auto') {
    drawMeshGradient(ctx, canvasWidth, canvasHeight, state.autoColors, state.meshSeed);
  } else {
    const preset = getCuratedBackdropById(state.backgroundId);
    if (preset.kind === 'transparent') {
      // keep transparent
    } else if (preset.kind === 'solid') {
      ctx.fillStyle = preset.colors[0];
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    } else if (preset.kind === 'custom-solid') {
      ctx.fillStyle = state.customColor1;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    } else if (preset.kind === 'custom-gradient') {
      const pts = getLinearGradPoints(canvasWidth, canvasHeight, state.gradientAngle);
      const grad = ctx.createLinearGradient(pts.x0, pts.y0, pts.x1, pts.y1);
      grad.addColorStop(0, state.customColor1);
      grad.addColorStop(1, state.customColor2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    } else if (preset.kind === 'radial') {
      const rg = ctx.createRadialGradient(
        canvasWidth * 0.5,
        canvasHeight * 0.42,
        Math.min(canvasWidth, canvasHeight) * 0.05,
        canvasWidth * 0.5,
        canvasHeight * 0.5,
        Math.max(canvasWidth, canvasHeight) * 0.72
      );
      preset.colors.forEach((c, idx) => {
        rg.addColorStop(idx / Math.max(1, preset.colors.length - 1), c);
      });
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    } else if (preset.kind === 'mesh') {
      drawMeshGradient(ctx, canvasWidth, canvasHeight, preset.colors, state.meshSeed || preset.seed || 17);
    } else {
      const pts = getLinearGradPoints(canvasWidth, canvasHeight, preset.angleDeg ?? 135);
      const grad = ctx.createLinearGradient(pts.x0, pts.y0, pts.x1, pts.y1);
      preset.colors.forEach((c, idx) => {
        grad.addColorStop(idx / Math.max(1, preset.colors.length - 1), c);
      });
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }
  }

  // Texture & Grain (skip when transparent unless user chose grain/texture intentionally)
  const isTransparent =
    state.backdropMode === 'preset' && getCuratedBackdropById(state.backgroundId).kind === 'transparent';
  if (!isTransparent) {
    drawProceduralTexture(ctx, canvasWidth, canvasHeight, state.textureMode, state.textureIntensity);
    drawGrainOverlay(ctx, canvasWidth, canvasHeight, state.grainAmount);
  }

  // Optional 2D Affine Tilt (no 3D engine)
  const cx = layout.cardX + layout.cardWidth / 2;
  const cy = layout.cardY + layout.cardHeight / 2;
  const hasTilt = Math.abs(state.tiltX) > 0.05 || Math.abs(state.tiltY) > 0.05;
  ctx.save();
  if (hasTilt) {
    const sx = Math.tan((Math.max(-12, Math.min(12, state.tiltX)) * Math.PI) / 180) * 0.55;
    const sy = Math.tan((Math.max(-12, Math.min(12, state.tiltY)) * Math.PI) / 180) * 0.55;
    ctx.translate(cx, cy);
    ctx.transform(0.95, sy, sx, 0.95, 0, 0);
    ctx.translate(-cx, -cy);
  }

  const {
    cardX,
    cardY,
    cardWidth,
    cardHeight,
    titleBarHeight,
    footerHeight,
    imageX,
    imageY,
    imageWidth,
    imageHeight,
    effectiveRadius,
    scaleFactor,
  } = layout;

  // 2. Multi-layer Soft Shadow
  if (state.shadowSize > 0 && state.shadowOpacity > 0) {
    const sRgb = hexToRgb(state.shadowColor || '#09090B');
    const baseBlur = state.shadowSize * 1.35 * scaleFactor;
    const baseOx = state.shadowOffsetX * scaleFactor;
    const baseOy = state.shadowOffsetY * scaleFactor;

    const layers = [
      { blur: baseBlur * 0.25, oy: baseOy * 0.25, ox: baseOx * 0.25, alpha: state.shadowOpacity * 0.55 },
      { blur: baseBlur * 0.72, oy: baseOy * 0.65, ox: baseOx * 0.65, alpha: state.shadowOpacity * 0.45 },
      { blur: baseBlur * 1.35, oy: baseOy * 1.15, ox: baseOx, alpha: state.shadowOpacity * 0.35 },
    ];
    for (const layer of layers) {
      ctx.save();
      ctx.shadowColor = `rgba(${sRgb.r}, ${sRgb.g}, ${sRgb.b}, ${Math.min(0.95, layer.alpha)})`;
      ctx.shadowBlur = layer.blur;
      ctx.shadowOffsetX = layer.ox;
      ctx.shadowOffsetY = layer.oy;
      ctx.fillStyle = state.frameStyle === 'polaroid' ? '#FFFFFF' : '#09090B';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardWidth, cardHeight, effectiveRadius);
      ctx.fill();
      ctx.restore();
    }
  }

  // Optional Sticker Outer White Rim
  if (state.frameStyle === 'sticker') {
    const border = Math.round(14 * scaleFactor);
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(cardX - border, cardY - border, cardWidth + border * 2, cardHeight + border * 2, effectiveRadius + border);
    ctx.fill();
    ctx.restore();
  }

  // Optional Glassmorphic Outer Rim
  if (state.glassBorder || state.frameStyle === 'glass') {
    const rim = state.frameStyle === 'glass' ? Math.round(14 * scaleFactor) : Math.round(8 * scaleFactor);
    ctx.save();
    ctx.fillStyle = state.frameStyle === 'glass' ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(cardX - rim, cardY - rim, cardWidth + rim * 2, cardHeight + rim * 2, effectiveRadius + rim);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = Math.max(1, 1.5 * scaleFactor);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Clipped Card Body + Chrome
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardWidth, cardHeight, effectiveRadius);
  ctx.clip();

  if (state.frameStyle === 'polaroid') {
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(cardX, cardY, cardWidth, cardHeight);
  }

  const mirrorChrome = state.rtlChrome;

  if (titleBarHeight > 0) {
    const isDark =
      state.frameStyle === 'macos-dark' || state.frameStyle === 'browser-dark' || state.frameStyle === 'arc';
    const isBrowser = state.frameStyle === 'browser-light' || state.frameStyle === 'browser-dark' || state.frameStyle === 'arc';

    if (state.frameStyle === 'arc') {
      const barGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardWidth, cardY);
      barGrad.addColorStop(0, '#1E1B4B');
      barGrad.addColorStop(0.5, '#18181B');
      barGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = barGrad;
    } else if (state.frameStyle === 'glass') {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
    } else {
      ctx.fillStyle = isDark ? '#18181B' : '#F4F4F5';
    }
    ctx.fillRect(cardX, cardY, cardWidth, titleBarHeight);

    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)';
    ctx.fillRect(cardX, cardY + titleBarHeight - 1, cardWidth, 1);

    // Traffic lights (RTL mirrored!)
    const dotRadius = Math.max(4, Math.round(titleBarHeight * 0.145));
    const dotY = cardY + titleBarHeight / 2;
    const dotSpacing = Math.round(dotRadius * 3.1);
    const edgePad = Math.round(titleBarHeight * 0.52);
    const colors = ['#FF5F56', '#FFBD2E', '#27C93F'];

    colors.forEach((col, i) => {
      const dx = mirrorChrome
        ? cardX + cardWidth - edgePad - i * dotSpacing
        : cardX + edgePad + i * dotSpacing;
      ctx.beginPath();
      ctx.arc(dx, dotY, dotRadius, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    if (isBrowser && cardWidth > 260) {
      const barW = Math.min(Math.round(cardWidth * 0.48), 540);
      const barH = Math.round(titleBarHeight * 0.56);
      const barX = cardX + Math.round((cardWidth - barW) / 2);
      const barY = cardY + Math.round((titleBarHeight - barH) / 2);

      ctx.fillStyle = state.frameStyle === 'arc' ? 'rgba(255,255,255,0.1)' : isDark ? '#27272A' : '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, Math.round(barH / 2));
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // URL always LTR inside bar, aligned nicely for mirrored chrome
      const label = (state.browserUrl || 'https://imagesolutions.app').trim();
      ctx.fillStyle = isDark ? '#CBD5E1' : '#52525B';
      const fs = Math.max(10, Math.round(barH * 0.44));
      ctx.font = `500 ${fs}px ui-sans-serif, system-ui, sans-serif`;
      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label.slice(0, 52), barX + barW / 2, barY + barH / 2 + 0.5, barW - 24);
    }
  }

  // Draw Screenshot / Code Canvas
  ctx.drawImage(source, imageX, imageY, imageWidth, imageHeight);

  // Burn Redactions directly into exported pixels
  burnRedactionsOntoContext(ctx, source, imageX, imageY, imageWidth, imageHeight, redactions);

  // Draw Vector Annotations on top
  drawAnnotationsOnContent(ctx, imageX, imageY, imageWidth, imageHeight, annotations, scaleFactor, isRtl);

  // Polaroid footer caption
  if (state.frameStyle === 'polaroid' && footerHeight > 0 && state.polaroidCaption) {
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.fillStyle = '#334155';
    ctx.font = `600 ${Math.max(14, Math.round(footerHeight * 0.34))}px "IBM Plex Sans Arabic", "Cairo", ui-sans-serif, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(state.polaroidCaption.slice(0, 64), cardX + cardWidth / 2, cardY + cardHeight - footerHeight / 2);
  }

  // Selection outline (preview only, never passed on export)
  if (selectionOverlay) {
    if (selectionOverlay.kind === 'redaction') {
      const box = redactions.find((r) => r.id === selectionOverlay.id);
      if (box) {
        ctx.save();
        ctx.strokeStyle = '#38BDF8';
        ctx.setLineDash([6 * scaleFactor, 4 * scaleFactor]);
        ctx.lineWidth = Math.max(2, 2.5 * scaleFactor);
        ctx.strokeRect(
          imageX + box.x * imageWidth,
          imageY + box.y * imageHeight,
          box.w * imageWidth,
          box.h * imageHeight
        );
        ctx.restore();
      }
    } else {
      const ann = annotations.find((a) => a.id === selectionOverlay.id);
      if (ann) {
        ctx.save();
        ctx.strokeStyle = '#FACC15';
        ctx.setLineDash([6 * scaleFactor, 4 * scaleFactor]);
        ctx.lineWidth = Math.max(2, 2.5 * scaleFactor);
        if (ann.kind === 'step' || ann.kind === 'text') {
          ctx.beginPath();
          ctx.arc(imageX + ann.x * imageWidth, imageY + ann.y * imageHeight, 26 * scaleFactor, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          const rx = imageX + Math.min(ann.x, ann.x2) * imageWidth;
          const ry = imageY + Math.min(ann.y, ann.y2) * imageHeight;
          const rw = Math.max(12, Math.abs(ann.x2 - ann.x) * imageWidth);
          const rh = Math.max(12, Math.abs(ann.y2 - ann.y) * imageHeight);
          ctx.strokeRect(rx - 4, ry - 4, rw + 8, rh + 8);
        }
        ctx.restore();
      }
    }
  }

  ctx.restore(); // end card clip

  // 4. Inner / Outline Border Ring
  if (state.innerBorderWidth > 0 || state.frameStyle === 'outline') {
    ctx.save();
    ctx.strokeStyle =
      state.frameStyle === 'outline'
        ? 'rgba(255,255,255,0.68)'
        : state.innerBorderColor || 'rgba(255,255,255,0.28)';
    ctx.lineWidth =
      state.frameStyle === 'outline'
        ? Math.max(3, 4 * scaleFactor)
        : Math.max(1, state.innerBorderWidth * scaleFactor);
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardWidth, cardHeight, effectiveRadius);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // end tilt transform

  // 5. Optional Small Watermark
  if (state.watermarkEnabled && watermarkLabel) {
    ctx.save();
    const wfs = Math.max(11, Math.round(13 * layout.scaleFactor));
    ctx.font = `600 ${wfs}px "IBM Plex Sans Arabic", "Cairo", ui-sans-serif, system-ui, sans-serif`;
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    const textW = ctx.measureText(watermarkLabel).width;
    const padX = Math.round(10 * layout.scaleFactor);
    const padY = Math.round(5 * layout.scaleFactor);
    const margin = Math.round(16 * layout.scaleFactor);
    const bx = isRtl ? margin : canvasWidth - textW - padX * 2 - margin;
    const by = canvasHeight - wfs - padY * 2 - margin;

    ctx.fillStyle = isTransparent ? 'rgba(15,23,42,0.58)' : 'rgba(15,23,42,0.34)';
    ctx.beginPath();
    ctx.roundRect(bx, by, textW + padX * 2, wfs + padY * 2, 999);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(watermarkLabel, bx + (textW + padX * 2) / 2, by + (wfs + padY * 2) / 2 + 0.5);
    ctx.restore();
  }

  ctx.restore();
  return layout;
}

// ==========================================
// Preset Persistence (localStorage) & URL Hash
// ==========================================
export interface SavedBeautifierPreset {
  id: string;
  name: string;
  createdAt: number;
  state: BeautifierState;
}

const STORAGE_KEY = 'imagesolutions_beautifier_presets_v1';

export function loadSavedBeautifierPresets(): SavedBeautifierPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SavedBeautifierPreset =>
        Boolean(p && typeof p === 'object' && 'id' in p && 'name' in p && 'state' in p)
    );
  } catch {
    return [];
  }
}

export function saveBeautifierPresets(presets: SavedBeautifierPreset[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(presets.slice(0, 24)));
  } catch {
    // ignore quota errors
  }
}

export function encodeBeautifierPresetHash(state: BeautifierState): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#preset=${b64}`;
}

export function decodeBeautifierPresetHash(hash: string): Partial<BeautifierState> | null {
  try {
    const match = hash.match(/preset=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    const b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '==='.slice((b64.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as Partial<BeautifierState>;
  } catch {
    return null;
  }
}
