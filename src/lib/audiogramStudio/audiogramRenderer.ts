import { isRtlCaptionText } from './audiogramDspAndCaptions.ts';
import type {
  AudiogramSettings,
  CaptionCue,
  CaptionWordToken,
  DeterministicFftFrame,
} from './audiogramTypes.ts';

export type DrawableImageSource =
  | HTMLImageElement
  | HTMLCanvasElement
  | ImageBitmap
  | OffscreenCanvas;

export type AnyCanvas2DContext =
  | CanvasRenderingContext2D
  | OffscreenCanvasRenderingContext2D;

export interface AudiogramRenderAssets {
  coverImage: DrawableImageSource | null;
  logoImage: DrawableImageSource | null;
  cues: readonly CaptionCue[];
}

function drawRoundedRect(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function getSourceDims(src: DrawableImageSource): { w: number; h: number } {
  if ('naturalWidth' in src) {
    return { w: src.naturalWidth || src.width, h: src.naturalHeight || src.height };
  }
  return { w: src.width, h: src.height };
}

function drawCoverImageCropped(
  ctx: AnyCanvas2DContext,
  img: DrawableImageSource,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const { w: sw0, h: sh0 } = getSourceDims(img);
  if (sw0 <= 0 || sh0 <= 0) return;
  const srcAspect = sw0 / sh0;
  const dstAspect = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = sw0;
  let sh = sh0;
  if (srcAspect > dstAspect) {
    sw = sh0 * dstAspect;
    sx = (sw0 - sw) * 0.5;
  } else {
    sh = sw0 / dstAspect;
    sy = (sh0 - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

/**
 * Wraps words into centered lines preserving full RTL or LTR word ordering cleanly on Canvas 2D.
 */
function wrapCaptionLines(
  ctx: AnyCanvas2DContext,
  words: readonly CaptionWordToken[],
  maxWidth: number
): CaptionWordToken[][] {
  const lines: CaptionWordToken[][] = [];
  let current: CaptionWordToken[] = [];
  for (const w of words) {
    const testStr = [...current, w].map((t) => t.text).join(' ');
    if (current.length > 0 && ctx.measureText(testStr).width > maxWidth) {
      lines.push(current);
      current = [w];
    } else {
      current.push(w);
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function drawVisualizerLayer(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  centerX: number,
  vizCenterY: number,
  coverRadius: number,
  frame: DeterministicFftFrame,
  settings: AudiogramSettings,
  timeSec: number
): void {
  const grad = ctx.createLinearGradient(0, vizCenterY - height * 0.2, width, vizCenterY + height * 0.2);
  grad.addColorStop(0, settings.paletteStartHex);
  grad.addColorStop(1, settings.paletteEndHex);

  const bins = frame.bins;
  const count = bins.length;
  const minDim = Math.min(width, height);

  if (settings.visualizer === 'bars') {
    const areaW = width * 0.78;
    const baseY = vizCenterY + minDim * 0.08;
    const maxBarH = minDim * 0.24;
    const barStep = areaW / count;
    const barW = Math.max(2, barStep * 0.68);
    const startX = centerX - areaW / 2;

    ctx.fillStyle = grad;
    for (let i = 0; i < count; i++) {
      const h = Math.max(4, bins[i] * maxBarH);
      const bx = startX + i * barStep;
      drawRoundedRect(ctx, bx, baseY - h, barW, h, barW * 0.5);
      ctx.fill();
    }
    return;
  }

  if (settings.visualizer === 'mirrored-bars') {
    const areaW = width * 0.8;
    const maxHalfH = minDim * 0.16;
    const barStep = areaW / count;
    const barW = Math.max(2, barStep * 0.66);
    const startX = centerX - areaW / 2;

    ctx.fillStyle = grad;
    for (let i = 0; i < count; i++) {
      const halfH = Math.max(3, bins[i] * maxHalfH);
      const bx = startX + i * barStep;
      drawRoundedRect(ctx, bx, vizCenterY - halfH, barW, halfH * 2, barW * 0.5);
      ctx.fill();
    }
    return;
  }

  if (settings.visualizer === 'circular') {
    const baseR = coverRadius + minDim * 0.032;
    const maxSpike = minDim * 0.14;
    ctx.strokeStyle = grad;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2.5, minDim * 0.0065);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      const amp = bins[i] * maxSpike + 4;
      const r0 = baseR;
      const r1 = baseR + amp;
      ctx.beginPath();
      ctx.moveTo(centerX + Math.cos(angle) * r0, vizCenterY + Math.sin(angle) * r0);
      ctx.lineTo(centerX + Math.cos(angle) * r1, vizCenterY + Math.sin(angle) * r1);
      ctx.stroke();
    }
    return;
  }

  if (settings.visualizer === 'waveform') {
    const wave = frame.waveform;
    const areaW = width * 0.82;
    const startX = centerX - areaW / 2;
    const ampScale = minDim * 0.15;

    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(3, minDim * 0.007);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < wave.length; i++) {
      const x = startX + (i / (wave.length - 1)) * areaW;
      const y = vizCenterY + wave[i] * ampScale;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    return;
  }

  // 'particles' beat-reactive visualizer + soft center wave
  const pCount = 56;
  const beatBoost = 1 + frame.bassEnergy * 1.45 * settings.beatPulseStrength;
  for (let i = 0; i < pCount; i++) {
    const seedAngle = ((i * 137.5) % 360) * (Math.PI / 180);
    const orbitSpeed = 0.25 + (i % 7) * 0.08;
    const angle = seedAngle + timeSec * orbitSpeed;
    const radialPhase = ((i * 0.19 + timeSec * (0.28 + frame.bassEnergy * 0.35)) % 1);
    const dist = coverRadius * 0.9 + radialPhase * minDim * 0.36 * beatBoost;
    const px = centerX + Math.cos(angle) * dist;
    const py = vizCenterY + Math.sin(angle) * dist;
    const radius = Math.max(2, (minDim * 0.0075) * (0.5 + bins[i % count] * 1.8));
    ctx.globalAlpha = Math.max(0.15, (1 - radialPhase) * 0.9);
    ctx.fillStyle = i % 2 === 0 ? settings.paletteStartHex : settings.paletteEndHex;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/**
 * Pure deterministic Canvas 2D renderer shared cleanly by main preview, PNG poster export, and Worker video export.
 */
export function renderAudiogramFrame(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  frame: DeterministicFftFrame,
  settings: AudiogramSettings,
  assets: AudiogramRenderAssets,
  localTimeSec: number,
  clipDurationSec: number,
  isExportPass: boolean
): void {
  const minDim = Math.min(width, height);
  const centerX = width * 0.5;
  const isPortrait = height >= width;

  // 1. Background gradient + subtle beat-reactive ambient glow
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, settings.bgHex);
  bg.addColorStop(1, settings.bgSecondaryHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  if (assets.coverImage && isExportPass === false) {
    // Optional blurred/subtle atmospheric backdrop handled cleanly for both export & preview
  }
  const glowRadius = minDim * (0.48 + frame.bassEnergy * 0.14 * settings.beatPulseStrength);
  const glowY = isPortrait ? height * 0.35 : height * 0.44;
  const radial = ctx.createRadialGradient(centerX, glowY, minDim * 0.04, centerX, glowY, glowRadius);
  radial.addColorStop(0, `${settings.paletteStartHex}44`);
  radial.addColorStop(0.55, `${settings.paletteEndHex}1C`);
  radial.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // 2. Layout anchors adapted cleanly for 9:16, 4:5, 1:1, and 16:9
  const pulseScale = 1 + frame.bassEnergy * 0.075 * settings.beatPulseStrength;
  const baseCoverRadius =
    settings.visualizer === 'circular'
      ? minDim * (isPortrait ? 0.185 : 0.175)
      : minDim * (isPortrait ? 0.19 : 0.165);
  const pulsedRadius = baseCoverRadius * pulseScale;

  const coverCenterY =
    settings.visualizer === 'circular'
      ? isPortrait
        ? height * 0.36
        : height * 0.42
      : isPortrait
      ? height * 0.3
      : height * 0.33;

  const vizCenterY =
    settings.visualizer === 'circular' || settings.visualizer === 'particles'
      ? coverCenterY
      : isPortrait
      ? height * 0.61
      : height * 0.67;

  // Draw particles/circular behind or around cover art
  if (settings.visualizer === 'circular' || settings.visualizer === 'particles') {
    drawVisualizerLayer(ctx, width, height, centerX, coverCenterY, pulsedRadius, frame, settings, localTimeSec);
  }

  // 3. Cover artwork card / disc with beat-reactive pulse
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = minDim * 0.04;
  ctx.shadowOffsetY = minDim * 0.014;
  ctx.beginPath();
  if (settings.visualizer === 'circular') {
    ctx.arc(centerX, coverCenterY, pulsedRadius, 0, Math.PI * 2);
  } else {
    drawRoundedRect(
      ctx,
      centerX - pulsedRadius,
      coverCenterY - pulsedRadius,
      pulsedRadius * 2,
      pulsedRadius * 2,
      pulsedRadius * 0.16
    );
  }
  ctx.clip();

  if (assets.coverImage) {
    drawCoverImageCropped(
      ctx,
      assets.coverImage,
      centerX - pulsedRadius,
      coverCenterY - pulsedRadius,
      pulsedRadius * 2,
      pulsedRadius * 2
    );
  } else {
    const fallbackArt = ctx.createLinearGradient(
      centerX - pulsedRadius,
      coverCenterY - pulsedRadius,
      centerX + pulsedRadius,
      coverCenterY + pulsedRadius
    );
    fallbackArt.addColorStop(0, settings.paletteStartHex);
    fallbackArt.addColorStop(1, settings.paletteEndHex);
    ctx.fillStyle = fallbackArt;
    ctx.fillRect(
      centerX - pulsedRadius,
      coverCenterY - pulsedRadius,
      pulsedRadius * 2,
      pulsedRadius * 2
    );
  }
  ctx.restore();

  // Subtle rim ring around cover art
  ctx.strokeStyle = `${settings.accentHex}88`;
  ctx.lineWidth = Math.max(2, minDim * 0.004);
  if (settings.visualizer === 'circular') {
    ctx.beginPath();
    ctx.arc(centerX, coverCenterY, pulsedRadius, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    drawRoundedRect(
      ctx,
      centerX - pulsedRadius,
      coverCenterY - pulsedRadius,
      pulsedRadius * 2,
      pulsedRadius * 2,
      pulsedRadius * 0.16
    );
    ctx.stroke();
  }

  // Draw linear visualizers cleanly in lower stage area
  if (settings.visualizer !== 'circular' && settings.visualizer !== 'particles') {
    drawVisualizerLayer(ctx, width, height, centerX, vizCenterY, pulsedRadius, frame, settings, localTimeSec);
  }

  // 4. Brand Pack: Optional Logo + Episode Title Card + Show Subtitle
  const topY = height * 0.065;
  if (assets.logoImage) {
    const logoSize = minDim * 0.085;
    ctx.save();
    drawRoundedRect(ctx, width * 0.06, topY, logoSize, logoSize, logoSize * 0.25);
    ctx.clip();
    drawCoverImageCropped(ctx, assets.logoImage, width * 0.06, topY, logoSize, logoSize);
    ctx.restore();
  }

  const titleX = centerX;
  const titleFontPx = Math.round(minDim * 0.041);
  const subFontPx = Math.round(minDim * 0.025);
  const isTitleRtl = isRtlCaptionText(settings.episodeTitle || settings.showName);

  ctx.save();
  ctx.direction = isTitleRtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'center';
  if (settings.showName.trim()) {
    ctx.fillStyle = settings.accentHex;
    ctx.font = `700 ${subFontPx}px "IBM Plex Sans Arabic", "Cairo", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(settings.showName.trim(), titleX, topY + subFontPx, width * 0.72);
  }
  if (settings.episodeTitle.trim()) {
    ctx.fillStyle = settings.textHex;
    ctx.font = `800 ${titleFontPx}px "IBM Plex Sans Arabic", "Cairo", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(settings.episodeTitle.trim(), titleX, topY + subFontPx + titleFontPx * 1.18, width * 0.84);
  }
  ctx.restore();

  // 5. Animated Word-by-Word RTL-safe Captions
  const activeCue = assets.cues.find(
    (c) => localTimeSec >= c.startSec && localTimeSec <= c.endSec
  );
  if (activeCue && activeCue.words.length > 0) {
    const captionY = isPortrait ? height * 0.785 : height * 0.82;
    const capFontPx = Math.round(minDim * 0.046);
    const lineHeight = capFontPx * 1.38;
    const rtlCue = isRtlCaptionText(activeCue.text);

    ctx.save();
    ctx.font = `700 ${capFontPx}px "IBM Plex Sans Arabic", "Cairo", "Tajawal", "Plus Jakarta Sans", sans-serif`;
    ctx.direction = rtlCue ? 'rtl' : 'ltr';
    ctx.textBaseline = 'middle';

    const lines = wrapCaptionLines(ctx, activeCue.words, width * 0.82);
    const startBlockY = captionY - ((lines.length - 1) * lineHeight) * 0.5;

    for (let li = 0; li < lines.length; li++) {
      const lineWords = lines[li];
      const ly = startBlockY + li * lineHeight;
      const spaceW = ctx.measureText(' ').width;
      const totalLineW =
        lineWords.reduce((acc, w) => acc + ctx.measureText(w.text).width, 0) +
        spaceW * Math.max(0, lineWords.length - 1);

      let cursorX = rtlCue ? centerX + totalLineW / 2 : centerX - totalLineW / 2;
      ctx.textAlign = rtlCue ? 'right' : 'left';

      for (const word of lineWords) {
        const wWidth = ctx.measureText(word.text).width;
        const isCurrentWord = localTimeSec >= word.startSec && localTimeSec <= word.endSec;
        const isPastWord = localTimeSec > word.endSec;

        if (isCurrentWord) {
          ctx.fillStyle = `${settings.accentHex}33`;
          const boxX = rtlCue ? cursorX - wWidth - 6 : cursorX - 6;
          drawRoundedRect(ctx, boxX, ly - capFontPx * 0.62, wWidth + 12, capFontPx * 1.24, 10);
          ctx.fill();
          ctx.fillStyle = settings.accentHex;
        } else {
          ctx.fillStyle = isPastWord ? settings.textHex : `${settings.textHex}99`;
        }

        ctx.fillText(word.text, cursorX, ly);
        cursorX = rtlCue ? cursorX - wWidth - spaceW : cursorX + wWidth + spaceW;
      }
    }
    ctx.restore();
  }

  // 6. Clip Progress Bar
  if (settings.showProgressBar && clipDurationSec > 0) {
    const barW = width * 0.8;
    const barH = Math.max(5, minDim * 0.009);
    const barX = centerX - barW / 2;
    const barY = height * 0.915;
    const progress = Math.max(0, Math.min(1, localTimeSec / clipDurationSec));

    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    drawRoundedRect(ctx, barX, barY, barW, barH, barH * 0.5);
    ctx.fill();

    if (progress > 0.005) {
      const pGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      pGrad.addColorStop(0, settings.paletteStartHex);
      pGrad.addColorStop(1, settings.paletteEndHex);
      ctx.fillStyle = pGrad;
      drawRoundedRect(ctx, barX, barY, Math.max(barH, barW * progress), barH, barH * 0.5);
      ctx.fill();
    }
  }

  // 7. Safe-Zone Overlay Guides (Preview Only — never rendered into exported videos/posters)
  if (!isExportPass && settings.showSafeZones) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    const safeTop = isPortrait ? height * 0.12 : height * 0.08;
    const safeBottom = isPortrait ? height * 0.22 : height * 0.1;
    const safeRight = isPortrait ? width * 0.14 : width * 0.05;
    const safeLeft = width * 0.05;
    ctx.strokeRect(
      safeLeft,
      safeTop,
      width - safeLeft - safeRight,
      height - safeTop - safeBottom
    );
    ctx.restore();
  }
}
