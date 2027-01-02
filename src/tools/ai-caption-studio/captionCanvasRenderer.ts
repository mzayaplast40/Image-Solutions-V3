import { containsRtlScript } from './transcriptEngine.ts';
import type {
  BrandKitConfig,
  CaptionStyleConfig,
  SafeZonePlatform,
  TranscriptSegment,
  TranscriptWord,
} from './types.ts';

export type CanvasDrawContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CaptionRenderFrameOptions {
  width: number;
  height: number;
  currentTimeSec: number;
  totalDurationSec: number;
  segments: ReadonlyArray<TranscriptSegment>;
  style: CaptionStyleConfig;
  brandKit?: BrandKitConfig;
  logoImage?: CanvasImageSource | null;
  reducedMotion?: boolean;
  showSafeZones?: boolean;
}

interface PositionedWord {
  word: TranscriptWord;
  displayText: string;
  x: number;
  y: number;
  width: number;
  isRtlWord: boolean;
}

function formatWordDisplay(word: TranscriptWord, uppercaseLatin: boolean): string {
  const base = word.emoji ? `${word.emoji} ${word.text}` : word.text;
  if (!uppercaseLatin || containsRtlScript(base)) return base;
  return base.toUpperCase();
}

function drawRoundedRect(
  ctx: CanvasDrawContext,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function hexWithAlpha(hex: string, opacity: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, opacity))})`;
}

/**
 * Splits a list of words into lines and lays them out visually respecting whole-word
 * Arabic/Urdu RTL order (never splitting Arabic characters across spans!).
 */
function layoutCaptionLines(
  ctx: CanvasDrawContext,
  words: ReadonlyArray<TranscriptWord>,
  maxWidth: number,
  wordsPerLine: number,
  maxLines: number,
  lineHeightPx: number,
  centerX: number,
  anchorY: number,
  uppercaseLatin: boolean
): { positioned: PositionedWord[]; boundingBox: { x: number; y: number; w: number; h: number } } {
  const spaceW = ctx.measureText(' ').width;
  const lines: TranscriptWord[][] = [];
  let bucket: TranscriptWord[] = [];
  let bucketW = 0;

  for (const w of words) {
    const text = formatWordDisplay(w, uppercaseLatin);
    const wWidth = ctx.measureText(text).width;
    if (
      bucket.length > 0 &&
      (bucket.length >= wordsPerLine || bucketW + spaceW + wWidth > maxWidth)
    ) {
      lines.push(bucket);
      bucket = [];
      bucketW = 0;
      if (lines.length >= maxLines) break;
    }
    bucket.push(w);
    bucketW += (bucket.length > 1 ? spaceW : 0) + wWidth;
  }
  if (bucket.length > 0 && lines.length < maxLines) {
    lines.push(bucket);
  }

  const totalH = lines.length * lineHeightPx;
  const topY = anchorY - totalH / 2 + lineHeightPx / 2;
  const positioned: PositionedWord[] = [];

  let minX = centerX;
  let maxX = centerX;

  lines.forEach((lineWords, lineIdx) => {
    const lineText = lineWords.map((w) => w.text).join(' ');
    const isRtlLine = containsRtlScript(lineText);
    const orderedWords = isRtlLine ? [...lineWords].reverse() : lineWords;

    const measured = orderedWords.map((word) => {
      const displayText = formatWordDisplay(word, uppercaseLatin);
      return { word, displayText, width: ctx.measureText(displayText).width };
    });

    const totalLineW =
      measured.reduce((acc, m) => acc + m.width, 0) + Math.max(0, measured.length - 1) * spaceW;
    let cursorX = centerX - totalLineW / 2;
    const y = topY + lineIdx * lineHeightPx;

    minX = Math.min(minX, cursorX);
    maxX = Math.max(maxX, cursorX + totalLineW);

    for (const m of measured) {
      positioned.push({
        word: m.word,
        displayText: m.displayText,
        x: cursorX + m.width / 2,
        y,
        width: m.width,
        isRtlWord: containsRtlScript(m.displayText),
      });
      cursorX += m.width + spaceW;
    }
  });

  return {
    positioned,
    boundingBox: {
      x: minX - 24,
      y: topY - lineHeightPx / 2 - 10,
      w: Math.max(80, maxX - minX + 48),
      h: totalH + 20,
    },
  };
}

export function drawSafeZoneGuide(
  ctx: CanvasDrawContext,
  width: number,
  height: number,
  platform: SafeZonePlatform
): void {
  if (platform === 'none') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
  ctx.lineWidth = Math.max(1.5, width / 420);
  ctx.setLineDash([8, 6]);

  const topSafe = Math.round(height * (platform === 'shorts' ? 0.11 : 0.12));
  const bottomSafe = Math.round(height * (platform === 'tiktok' ? 0.24 : 0.2));
  const rightDanger = Math.round(width * 0.15);

  // Top UI bar danger zone
  ctx.fillRect(0, 0, width, topSafe);
  // Bottom description / audio bar danger zone
  ctx.fillRect(0, height - bottomSafe, width, bottomSafe);
  // Right engagement icons danger zone
  ctx.fillRect(width - rightDanger, Math.round(height * 0.42), rightDanger, height - Math.round(height * 0.42) - bottomSafe);

  // Inner safe box
  ctx.strokeRect(
    Math.round(width * 0.05),
    topSafe,
    width - Math.round(width * 0.05) - rightDanger,
    height - topSafe - bottomSafe
  );
  ctx.restore();
}

/**
 * Renders animated word-synced captions, optional Brand Kit intro/outro & watermark,
 * and safe-zone overlays onto either an HTMLCanvas or OffscreenCanvas context.
 */
export function renderAnimatedCaptionFrame(
  ctx: CanvasDrawContext,
  opts: CaptionRenderFrameOptions
): void {
  const { width, height, currentTimeSec, totalDurationSec, segments, style, brandKit } = opts;

  // Brand Kit Intro / Outro slate overlay
  if (brandKit) {
    if (brandKit.introText?.trim() && currentTimeSec < brandKit.introDurationSec) {
      drawSlate(ctx, width, height, brandKit.introText, brandKit);
      return;
    }
    if (
      brandKit.outroText?.trim() &&
      totalDurationSec > 0 &&
      currentTimeSec > totalDurationSec - brandKit.outroDurationSec
    ) {
      drawSlate(ctx, width, height, brandKit.outroText, brandKit);
      return;
    }
  }

  // Brand Kit Logo Watermark (top-right subtle pill)
  if (opts.logoImage) {
    ctx.save();
    ctx.globalAlpha = 0.88;
    const targetH = Math.round(Math.min(width, height) * 0.065);
    const targetW = targetH;
    ctx.drawImage(opts.logoImage, width - targetW - 28, 28, targetW, targetH);
    ctx.restore();
  }

  // Safe zone guide (preview only)
  if (opts.showSafeZones) {
    drawSafeZoneGuide(ctx, width, height, style.safeZone);
  }

  // Locate active caption segment
  const activeSeg = segments.find(
    (s) => currentTimeSec >= s.start - 0.04 && currentTimeSec <= s.end + 0.06
  );
  if (!activeSeg) return;

  const activeWords = activeSeg.words.filter((w) => !w.deleted);
  if (activeWords.length === 0) return;

  const scaleFactor = Math.min(width, height) / 1080;
  const fontSize = Math.max(20, Math.round(style.fontSizePx * scaleFactor));
  const lineHeight = Math.round(fontSize * 1.34);
  const strokeWidth = Math.max(1, style.strokeWidthPx * scaleFactor);
  const centerX = width / 2;
  const anchorY = (style.positionYPercent / 100) * height;
  const maxTextWidth = width * 0.84;
  const animKind = opts.reducedMotion ? 'minimal' : style.animationKind;

  ctx.save();
  ctx.font = `800 ${fontSize}px ${style.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Explicitly preserve Arabic/Urdu ligature shaping
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D).letterSpacing = '0px';
  }

  const { positioned, boundingBox } = layoutCaptionLines(
    ctx,
    activeWords,
    maxTextWidth,
    style.wordsPerLine,
    style.maxLines,
    lineHeight,
    centerX,
    anchorY,
    style.uppercaseLatin
  );

  // Background plate for subtitle-bar or non-zero bgOpacity
  if (style.bgOpacity > 0.02 || animKind === 'subtitle-bar') {
    const alpha = animKind === 'subtitle-bar' ? Math.max(0.76, style.bgOpacity) : style.bgOpacity;
    ctx.save();
    ctx.fillStyle = hexWithAlpha(style.bgColor, alpha);
    drawRoundedRect(ctx, boundingBox.x, boundingBox.y, boundingBox.w, boundingBox.h, 16 * scaleFactor);
    ctx.fill();
    ctx.restore();
  }

  // Render each whole word token
  const speed = Math.max(0.5, style.animationSpeed || 1);
  for (let idx = 0; idx < positioned.length; idx++) {
    const p = positioned[idx];
    const w = p.word;
    const isActive = currentTimeSec >= w.start && currentTimeSec <= w.end + 0.05;
    const isSpoken = currentTimeSec >= w.start;

    // Typewriter hides words before they are spoken
    if (animKind === 'typewriter' && !isSpoken) {
      continue;
    }

    const wordDur = Math.max(0.12, w.end - w.start);
    const localProgress = Math.max(
      0,
      Math.min(1, ((currentTimeSec - w.start) / wordDur) * speed)
    );

    let scale = 1;
    let offsetY = 0;

    if (!opts.reducedMotion) {
      if (animKind === 'pop-in' && isActive) {
        scale = 1 + 0.16 * Math.sin(localProgress * Math.PI);
      } else if (animKind === 'bounce' && isActive) {
        offsetY = -Math.round(12 * scaleFactor * Math.sin(localProgress * Math.PI));
        scale = 1.08;
      } else if (animKind === 'hormozi-punch' && isActive) {
        scale = 1.2;
        offsetY = -Math.round(4 * scaleFactor);
      }
    }

    ctx.save();
    ctx.direction = p.isRtlWord ? 'rtl' : 'ltr';
    ctx.translate(p.x, p.y + offsetY);
    ctx.scale(scale, scale);

    // Highlight box behind active word
    if (animKind === 'box-highlight' && isActive) {
      const padX = 12 * scaleFactor;
      const padY = 6 * scaleFactor;
      ctx.fillStyle = style.highlightColor;
      drawRoundedRect(
        ctx,
        -p.width / 2 - padX,
        -fontSize * 0.56 - padY,
        p.width + padX * 2,
        fontSize * 1.12 + padY * 2,
        12 * scaleFactor
      );
      ctx.fill();
    }

    // Underline sweep under active word
    if (animKind === 'underline-sweep' && isActive) {
      ctx.fillStyle = style.highlightColor;
      const barW = Math.max(8, p.width * Math.min(1, localProgress + 0.25));
      ctx.fillRect(-p.width / 2, fontSize * 0.5, barW, Math.max(4, 6 * scaleFactor));
    }

    // Choose fill color / gradient
    let fillColor: string | CanvasGradient = style.textColor;
    if (animKind === 'hormozi-punch') {
      fillColor = isActive
        ? idx % 2 === 0
          ? style.highlightColor
          : style.secondaryHighlightColor
        : style.textColor;
    } else if (animKind === 'karaoke-highlight') {
      fillColor = isSpoken ? style.highlightColor : style.textColor;
    } else if (animKind === 'gradient' && isSpoken) {
      const grad = ctx.createLinearGradient(-p.width / 2, -fontSize / 2, p.width / 2, fontSize / 2);
      grad.addColorStop(0, style.highlightColor);
      grad.addColorStop(1, style.secondaryHighlightColor);
      fillColor = grad;
    } else if (isActive && animKind !== 'box-highlight' && animKind !== 'minimal') {
      fillColor = style.highlightColor;
    }

    if (animKind === 'glow' || style.shadowBlurPx > 0) {
      ctx.shadowColor = isActive && animKind === 'glow' ? style.highlightColor : style.shadowColor;
      ctx.shadowBlur = Math.round(style.shadowBlurPx * scaleFactor * (isActive ? 1.35 : 0.9));
    }

    if (style.strokeWidthPx > 0) {
      ctx.lineJoin = 'round';
      ctx.miterLimit = 2;
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = style.strokeColor;
      ctx.strokeText(p.displayText, 0, 0);
    }

    ctx.fillStyle = fillColor;
    ctx.fillText(p.displayText, 0, 0);
    ctx.restore();
  }

  // Optional Secondary Bilingual Line below main caption
  if (activeSeg.secondaryText?.trim()) {
    const secSize = Math.max(15, Math.round(fontSize * 0.58));
    const secY = boundingBox.y + boundingBox.h + secSize * 0.85;
    const isSecRtl = containsRtlScript(activeSeg.secondaryText);
    ctx.save();
    ctx.font = `600 ${secSize}px ${style.fontFamily}`;
    ctx.direction = isSecRtl ? 'rtl' : 'ltr';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    const mW = Math.min(maxTextWidth, ctx.measureText(activeSeg.secondaryText).width + 28 * scaleFactor);
    drawRoundedRect(ctx, centerX - mW / 2, secY - secSize * 0.75, mW, secSize * 1.5, 10 * scaleFactor);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(activeSeg.secondaryText, centerX, secY, maxTextWidth);
    ctx.restore();
  }

  ctx.restore();
}

function drawSlate(
  ctx: CanvasDrawContext,
  width: number,
  height: number,
  text: string,
  brandKit: BrandKitConfig
): void {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, brandKit.primaryColor || '#09090B');
  grad.addColorStop(1, brandKit.accentColor || '#1E1B4B');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const fontSize = Math.round(Math.min(width, height) * 0.055);
  ctx.font = `800 ${fontSize}px ${brandKit.fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = containsRtlScript(text) ? 'rtl' : 'ltr';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(text, width / 2, height / 2, width * 0.82);
  ctx.restore();
}
