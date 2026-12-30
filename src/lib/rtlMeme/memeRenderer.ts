import type {
  HitBoxGeometry,
  MemeAspectPreset,
  MemeDocumentState,
  MemePanelSlot,
  MemeRenderResult,
  MemeStickerLayer,
  MemeTextLayer,
} from './memeTypes.ts';
import {
  binarySearchFitFontSize,
  detectTextScript,
  resolveCanvasTextAlign,
  resolveEffectiveDirection,
  resolveMemeFontFamily,
  wrapTextWithSegmenter,
} from './memeTypography.ts';

export type MemeImageAssetMap = Record<string, CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }>;

export interface MemeRenderOptions {
  showSelectionOverlays: boolean;
  showSafeZones: boolean;
  panelDropHintLabel?: string;
}

function getSourceDims(img: CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }): {
  w: number;
  h: number;
} {
  const w = img.naturalWidth || img.width || 1080;
  const h = img.naturalHeight || img.height || 1080;
  return { w: Math.max(1, w), h: Math.max(1, h) };
}

export function resolveCanvasDimensions(
  preset: MemeAspectPreset,
  primaryImage: (CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }) | undefined,
  blankW: number,
  blankH: number
): { width: number; height: number } {
  switch (preset) {
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 1080, height: 1350 };
    case '9:16':
      return { width: 1080, height: 1920 };
    case 'auto':
    default: {
      if (primaryImage) {
        const { w, h } = getSourceDims(primaryImage);
        const targetLong = Math.min(1440, Math.max(900, Math.max(w, h)));
        const scale = targetLong / Math.max(w, h);
        return {
          width: Math.max(480, Math.round(w * scale)),
          height: Math.max(480, Math.round(h * scale)),
        };
      }
      return { width: Math.max(480, blankW), height: Math.max(480, blankH) };
    }
  }
}

function drawRoundedRectPath(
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

function drawImageInRect(
  ctx: CanvasRenderingContext2D,
  slot: MemePanelSlot | undefined,
  img: (CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }) | undefined,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  placeholderHint: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, rw, rh);
  ctx.clip();

  if (!img) {
    // Clean studio placeholder for empty drop-zone
    const grad = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
    grad.addColorStop(0, '#1E1B2E');
    grad.addColorStop(1, '#2E1A3B');
    ctx.fillStyle = grad;
    ctx.fillRect(rx, ry, rw, rh);

    ctx.strokeStyle = 'rgba(217, 70, 239, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 8]);
    ctx.strokeRect(rx + 14, ry + 14, Math.max(20, rw - 28), Math.max(20, rh - 28));
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.font = '600 22px "IBM Plex Sans Arabic", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(placeholderHint, rx + rw / 2, ry + rh / 2);
    ctx.restore();
    return;
  }

  const { w: sw, h: sh } = getSourceDims(img);
  const fit = slot?.fit ?? 'cover';
  const zoom = slot?.zoom ?? 1;
  const offX = slot?.offsetX ?? 0;
  const offY = slot?.offsetY ?? 0;

  const baseScale = fit === 'contain' ? Math.min(rw / sw, rh / sh) : Math.max(rw / sw, rh / sh);
  const drawW = sw * baseScale * zoom;
  const drawH = sh * baseScale * zoom;
  const drawX = rx + (rw - drawW) / 2 + offX * rw * 0.4;
  const drawY = ry + (rh - drawH) / 2 + offY * rh * 0.4;

  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function setSafeLetterSpacing(ctx: CanvasRenderingContext2D, value: string) {
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ('letterSpacing' in c) {
    c.letterSpacing = value;
  }
}

function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: MemeTextLayer,
  canvasW: number,
  canvasH: number,
  contentTopY: number,
  contentH: number
): { hitBox: HitBoxGeometry; resolvedFontSize: number } {
  const cx = layer.x * canvasW;
  const cy = contentTopY + layer.y * contentH;
  const boxW = Math.max(80, layer.widthRatio * canvasW);
  const boxH = Math.max(40, layer.heightRatio * contentH);

  const scriptInfo = detectTextScript(layer.text);
  const effectiveDir = resolveEffectiveDirection(layer.direction, layer.text);
  const displayText =
    layer.uppercaseLatin && !scriptInfo.skipUppercase
      ? layer.text.toUpperCase()
      : layer.text;

  const fontFamily = resolveMemeFontFamily(layer.fontKey, scriptInfo.script, false);
  const lineHeightMult = scriptInfo.script === 'urdu' || layer.fontKey === 'nastaliq' ? 1.68 : 1.24;

  const fit = layer.autoFit
    ? binarySearchFitFontSize(
        ctx,
        displayText,
        boxW,
        boxH,
        layer.fontSizeMin,
        layer.fontSizeMax,
        layer.fontWeight,
        fontFamily,
        lineHeightMult,
        scriptInfo.langTag
      )
    : (() => {
        const wrapped = wrapTextWithSegmenter(
          ctx,
          displayText,
          boxW,
          `${layer.fontWeight} ${layer.fontSizeMax}px ${fontFamily}`,
          scriptInfo.langTag
        );
        const lh = layer.fontSizeMax * lineHeightMult;
        return {
          fontSize: layer.fontSizeMax,
          lines: wrapped.lines,
          lineHeightPx: lh,
          widestLinePx: wrapped.widestLinePx,
          totalHeightPx: Math.max(1, wrapped.lines.length) * lh,
          fitsBox: true,
        };
      })();

  const rotRad = (layer.rotationDeg * Math.PI) / 180;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotRad);

  if (layer.boxBgEnabled) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, layer.boxBgOpacity));
    ctx.fillStyle = layer.boxBgColor;
    drawRoundedRectPath(ctx, -boxW / 2 - 10, -boxH / 2 - 6, boxW + 20, boxH + 12, 12);
    ctx.fill();
    ctx.restore();
  }

  ctx.font = `${layer.fontWeight} ${fit.fontSize}px ${fontFamily}`;
  ctx.direction = effectiveDir;
  ctx.textAlign = resolveCanvasTextAlign(layer.align);
  ctx.textBaseline = 'middle';
  // Force zero letter-spacing on connected scripts (Arabic/Urdu) so ligatures never break
  setSafeLetterSpacing(ctx, '0px');

  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  const startY = -((fit.lines.length - 1) * fit.lineHeightPx) / 2;
  const xAnchor =
    layer.align === 'center'
      ? 0
      : (layer.align === 'start' && effectiveDir === 'rtl') ||
          (layer.align === 'end' && effectiveDir === 'ltr')
        ? boxW / 2
        : -boxW / 2;

  for (let i = 0; i < fit.lines.length; i++) {
    const line = fit.lines[i];
    if (!line) continue;
    const ly = startY + i * fit.lineHeightPx;

    // 1) Stroke FIRST at ~2x width so outer half forms clean outline without eating inner joins
    if (layer.strokeWidth > 0) {
      ctx.save();
      ctx.lineWidth = layer.strokeWidth * 2;
      ctx.strokeStyle = layer.strokeColor;
      if (layer.shadowBlur > 0) {
        ctx.shadowBlur = layer.shadowBlur;
        ctx.shadowColor = layer.shadowColor;
      }
      ctx.strokeText(line, xAnchor, ly);
      ctx.restore();
    }

    // 2) Fill SECOND (gradient or solid) + optional glow
    ctx.save();
    if (layer.glowEnabled) {
      ctx.shadowBlur = Math.max(12, fit.fontSize * 0.35);
      ctx.shadowColor = layer.glowColor;
    } else if (layer.strokeWidth === 0 && layer.shadowBlur > 0) {
      ctx.shadowBlur = layer.shadowBlur;
      ctx.shadowColor = layer.shadowColor;
    }

    if (layer.fillGradientEnabled) {
      const grad = ctx.createLinearGradient(0, ly - fit.fontSize * 0.5, 0, ly + fit.fontSize * 0.5);
      grad.addColorStop(0, layer.fillColor);
      grad.addColorStop(1, layer.fillGradientEnd);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = layer.fillColor;
    }

    // Whole connected text run drawn in one call
    ctx.fillText(line, xAnchor, ly);
    ctx.restore();
  }

  ctx.restore();

  const halfW = boxW / 2;
  const halfH = Math.max(boxH, fit.totalHeightPx) / 2;
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const rotatePt = (lx: number, ly: number) => ({
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
  });

  return {
    resolvedFontSize: fit.fontSize,
    hitBox: {
      layerId: layer.id,
      layerKind: 'text',
      cx,
      cy,
      width: boxW,
      height: halfH * 2,
      rotationRad: rotRad,
      resizeHandle: rotatePt(halfW, halfH),
      rotateHandle: rotatePt(0, -halfH - 26),
    },
  };
}

function drawStickerLayer(
  ctx: CanvasRenderingContext2D,
  sticker: MemeStickerLayer,
  canvasW: number,
  contentTopY: number,
  contentH: number,
  assets: MemeImageAssetMap
): HitBoxGeometry {
  const cx = sticker.x * canvasW;
  const cy = contentTopY + sticker.y * contentH;
  const boxW = Math.max(54, sticker.widthRatio * canvasW);
  const boxH = Math.max(54, sticker.heightRatio * contentH);
  const rotRad = (sticker.rotationDeg * Math.PI) / 180;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotRad);

  if (sticker.kind === 'emoji' && sticker.emoji) {
    const size = Math.min(boxW, boxH) * 0.85;
    ctx.font = `${Math.round(size)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sticker.emoji, 0, 0);
  } else if (sticker.kind === 'speech-bubble') {
    const bg = sticker.bubbleBgColor || '#FFFFFF';
    const fg = sticker.bubbleTextColor || '#0F172A';
    const border = sticker.bubbleBorderColor || '#0F172A';
    const tail = sticker.tailDir || 'bottom-right';
    const bw = boxW;
    const bh = boxH * 0.82;
    const topY = -boxH / 2;

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    drawRoundedRectPath(ctx, -bw / 2, topY, bw, bh, 22);
    ctx.fill();
    ctx.stroke();

    if (tail !== 'none') {
      const tx =
        tail === 'bottom-left' ? -bw * 0.22 : tail === 'bottom-right' ? bw * 0.22 : 0;
      const tipX =
        tail === 'bottom-left' ? -bw * 0.34 : tail === 'bottom-right' ? bw * 0.34 : 0;
      ctx.beginPath();
      ctx.moveTo(tx - 16, topY + bh - 2);
      ctx.lineTo(tipX, topY + boxH);
      ctx.lineTo(tx + 16, topY + bh - 2);
      ctx.closePath();
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(tx - 16, topY + bh);
      ctx.lineTo(tipX, topY + boxH);
      ctx.lineTo(tx + 16, topY + bh);
      ctx.stroke();
    }

    const bText = sticker.bubbleText || '';
    const script = detectTextScript(bText);
    const bFamily = resolveMemeFontFamily('auto', script.script, true);
    const fit = binarySearchFitFontSize(
      ctx,
      bText,
      bw - 28,
      bh - 20,
      14,
      36,
      700,
      bFamily,
      script.script === 'urdu' ? 1.6 : 1.25,
      script.langTag
    );

    ctx.font = `700 ${fit.fontSize}px ${bFamily}`;
    ctx.direction = script.direction;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    setSafeLetterSpacing(ctx, '0px');
    ctx.fillStyle = fg;
    const midY = topY + bh / 2;
    const startY = midY - ((fit.lines.length - 1) * fit.lineHeightPx) / 2;
    fit.lines.forEach((line, i) => {
      ctx.fillText(line, 0, startY + i * fit.lineHeightPx);
    });
  } else if (sticker.kind === 'cutout' && sticker.cutoutId && assets[sticker.cutoutId]) {
    const img = assets[sticker.cutoutId];
    const { w: iw, h: ih } = getSourceDims(img);
    const scale = Math.min(boxW / iw, boxH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  }

  ctx.restore();

  const halfW = boxW / 2;
  const halfH = boxH / 2;
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);
  const rotatePt = (lx: number, ly: number) => ({
    x: cx + lx * cos - ly * sin,
    y: cy + lx * sin + ly * cos,
  });

  return {
    layerId: sticker.id,
    layerKind: 'sticker',
    cx,
    cy,
    width: boxW,
    height: boxH,
    rotationRad: rotRad,
    resizeHandle: rotatePt(halfW, halfH),
    rotateHandle: rotatePt(0, -halfH - 26),
  };
}

function drawFakeSocialCard(
  ctx: CanvasRenderingContext2D,
  state: MemeDocumentState,
  assets: MemeImageAssetMap,
  canvasW: number,
  canvasH: number
) {
  const cfg = state.fakeSocial;
  const isRtl = cfg.rtlMirror;
  const isDark = cfg.darkCard;

  ctx.fillStyle = state.canvasBgColor;
  ctx.fillRect(0, 0, canvasW, canvasH);

  const padX = Math.round(canvasW * 0.065);
  const cardW = canvasW - padX * 2;
  const innerPad = Math.round(cardW * 0.06);
  const script = detectTextScript(cfg.body);
  const bodyFamily = resolveMemeFontFamily(
    script.script === 'urdu' ? 'nastaliq' : 'cairo',
    script.script,
    true
  );
  const bodyFontSize = Math.round(Math.max(26, canvasW * 0.036));
  const bodyLineH = Math.round(bodyFontSize * (script.script === 'urdu' ? 1.7 : 1.38));

  const wrapped = wrapTextWithSegmenter(
    ctx,
    cfg.body,
    cardW - innerPad * 2,
    `600 ${bodyFontSize}px ${bodyFamily}`,
    script.langTag
  );

  const headerH = Math.round(canvasW * 0.11);
  const footerH = cfg.kind === 'tweet' ? Math.round(canvasW * 0.09) : Math.round(canvasW * 0.05);
  const mediaSlot = state.panels[0]?.imageId ? assets[state.panels[0].imageId] : undefined;
  const mediaH = mediaSlot ? Math.round(cardW * 0.44) : 0;

  const totalCardH = Math.min(
    canvasH - Math.round(canvasH * 0.08),
    innerPad * 2 + headerH + wrapped.lines.length * bodyLineH + (mediaH ? mediaH + 22 : 0) + footerH
  );
  const cardX = padX;
  const cardY = Math.round((canvasH - totalCardH) / 2);

  ctx.save();
  ctx.shadowBlur = 32;
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.fillStyle = cfg.kind === 'chat'
    ? isDark
      ? '#005C4B'
      : '#D9FDD3'
    : isDark
      ? '#15202B'
      : '#FFFFFF';
  drawRoundedRectPath(ctx, cardX, cardY, cardW, totalCardH, cfg.kind === 'chat' ? 28 : 26);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.1)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, totalCardH, cfg.kind === 'chat' ? 28 : 26);
  ctx.stroke();
  ctx.restore();

  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';

  // Avatar & Name header
  const avatarR = Math.round(headerH * 0.42);
  const avatarCx = isRtl ? cardX + cardW - innerPad - avatarR : cardX + innerPad + avatarR;
  const avatarCy = cardY + innerPad + avatarR;

  const avatarImg = cfg.avatarImageId ? assets[cfg.avatarImageId] : undefined;
  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarR, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  if (avatarImg) {
    const { w: aw, h: ah } = getSourceDims(avatarImg);
    const s = Math.max((avatarR * 2) / aw, (avatarR * 2) / ah);
    ctx.drawImage(avatarImg, avatarCx - (aw * s) / 2, avatarCy - (ah * s) / 2, aw * s, ah * s);
  } else {
    ctx.fillStyle = cfg.avatarBgColor || '#9333EA';
    ctx.fillRect(avatarCx - avatarR, avatarCy - avatarR, avatarR * 2, avatarR * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(avatarR * 0.82)}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cfg.avatarInitials || 'IM', avatarCx, avatarCy);
  }
  ctx.restore();

  const metaX = isRtl ? avatarCx - avatarR - 18 : avatarCx + avatarR + 18;
  ctx.save();
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  setSafeLetterSpacing(ctx, '0px');

  const nameFontSize = Math.round(canvasW * 0.028);
  ctx.font = `700 ${nameFontSize}px "Cairo", "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillStyle = textPrimary;
  ctx.fillText(cfg.displayName, metaX, avatarCy - nameFontSize * 0.45);

  if (cfg.verified) {
    const nameW = ctx.measureText(cfg.displayName).width;
    const badgeX = isRtl ? metaX - nameW - 18 : metaX + nameW + 18;
    const badgeY = avatarCy - nameFontSize * 0.45;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#1D9BF0';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(badgeX - 5, badgeY);
    ctx.lineTo(badgeX - 1, badgeY + 4);
    ctx.lineTo(badgeX + 5, badgeY - 4);
    ctx.stroke();
  }

  ctx.font = `400 ${Math.round(canvasW * 0.022)}px "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillStyle = textSecondary;
  const subMeta = cfg.kind === 'tweet' ? cfg.handle : cfg.chatSenderLabel;
  ctx.fillText(subMeta, metaX, avatarCy + nameFontSize * 0.55);
  ctx.restore();

  // Message Body
  const bodyStartY = cardY + innerPad + headerH + 22;
  const bodyX = isRtl ? cardX + cardW - innerPad : cardX + innerPad;
  ctx.save();
  ctx.font = `600 ${bodyFontSize}px ${bodyFamily}`;
  ctx.direction = script.direction;
  ctx.textAlign = script.direction === 'rtl' ? 'right' : 'left';
  ctx.textBaseline = 'top';
  setSafeLetterSpacing(ctx, '0px');
  ctx.fillStyle = textPrimary;

  wrapped.lines.forEach((line, idx) => {
    const lineAnchorX =
      script.direction === 'rtl' ? cardX + cardW - innerPad : cardX + innerPad;
    ctx.fillText(line, lineAnchorX, bodyStartY + idx * bodyLineH);
  });
  ctx.restore();

  // Optional embedded meme photo inside tweet/chat card
  if (mediaSlot && mediaH > 0) {
    const imgY = bodyStartY + wrapped.lines.length * bodyLineH + 16;
    ctx.save();
    drawRoundedRectPath(ctx, cardX + innerPad, imgY, cardW - innerPad * 2, mediaH, 16);
    ctx.clip();
    drawImageInRect(
      ctx,
      state.panels[0],
      mediaSlot,
      cardX + innerPad,
      imgY,
      cardW - innerPad * 2,
      mediaH,
      ''
    );
    ctx.restore();
  }

  // Footer timestamps / stats
  const footerY = cardY + totalCardH - innerPad * 0.65;
  ctx.save();
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textSecondary;
  ctx.font = `600 ${Math.round(canvasW * 0.021)}px "IBM Plex Sans Arabic", sans-serif`;
  const footerText =
    cfg.kind === 'tweet'
      ? `${cfg.timestamp}   ·   🔁 ${cfg.repostsCount}   ❤️ ${cfg.likesCount}`
      : `${cfg.timestamp}  ✓✓`;
  ctx.fillText(footerText, bodyX, footerY);
  ctx.restore();
}

/**
 * Pure Canvas 2D rendering pipeline shared 100% identically between interactive preview
 * and full-resolution PNG/JPG/WebP export.
 */
export function renderMemeFrame(
  ctx: CanvasRenderingContext2D,
  state: MemeDocumentState,
  assets: MemeImageAssetMap,
  options: MemeRenderOptions
): MemeRenderResult {
  const primaryImg = state.panels[0]?.imageId ? assets[state.panels[0].imageId] : undefined;
  const { width: canvasW, height: canvasH } = resolveCanvasDimensions(
    state.aspectPreset,
    primaryImg,
    state.blankWidth,
    state.blankHeight
  );

  let captionBarHeight = 0;
  let captionLines: string[] = [];
  let captionFontSize = 36;
  let captionLineHeight = 46;
  let captionFontFamily = resolveMemeFontFamily('caption-sans', 'arabic', true);
  let captionDir: 'rtl' | 'ltr' = 'rtl';

  if (state.layoutMode === 'caption-bar' && state.captionBar.text.trim()) {
    const script = detectTextScript(state.captionBar.text);
    captionDir = script.direction;
    captionFontFamily = resolveMemeFontFamily(state.captionBar.fontKey, script.script, true);
    captionFontSize = Math.round(Math.max(24, canvasW * 0.04));
    captionLineHeight = Math.round(captionFontSize * (script.script === 'urdu' ? 1.65 : 1.32));
    const wrapped = wrapTextWithSegmenter(
      ctx,
      state.captionBar.text,
      canvasW - Math.round(canvasW * 0.1),
      `700 ${captionFontSize}px ${captionFontFamily}`,
      script.langTag
    );
    captionLines = wrapped.lines;
    const padY = Math.round(canvasW * 0.042);
    captionBarHeight = padY * 2 + Math.max(1, captionLines.length) * captionLineHeight;
  }

  const totalH = canvasH + captionBarHeight;
  if (ctx.canvas.width !== canvasW || ctx.canvas.height !== totalH) {
    ctx.canvas.width = canvasW;
    ctx.canvas.height = totalH;
  }

  ctx.clearRect(0, 0, canvasW, totalH);
  ctx.fillStyle = state.canvasBgColor;
  ctx.fillRect(0, 0, canvasW, totalH);

  // 1) Draw auto-sized Caption Bar above image when active
  if (captionBarHeight > 0) {
    ctx.fillStyle = state.captionBar.bgColor;
    ctx.fillRect(0, 0, canvasW, captionBarHeight);

    ctx.save();
    ctx.font = `700 ${captionFontSize}px ${captionFontFamily}`;
    ctx.direction = captionDir;
    ctx.textAlign = resolveCanvasTextAlign(state.captionBar.align);
    ctx.textBaseline = 'middle';
    setSafeLetterSpacing(ctx, '0px');
    ctx.fillStyle = state.captionBar.textColor;

    const xAnchor =
      state.captionBar.align === 'center'
        ? canvasW / 2
        : (state.captionBar.align === 'start' && captionDir === 'rtl') ||
            (state.captionBar.align === 'end' && captionDir === 'ltr')
          ? canvasW - Math.round(canvasW * 0.05)
          : Math.round(canvasW * 0.05);
    const startY =
      captionBarHeight / 2 - ((captionLines.length - 1) * captionLineHeight) / 2;
    captionLines.forEach((line, idx) => {
      ctx.fillText(line, xAnchor, startY + idx * captionLineHeight);
    });
    ctx.restore();
  }

  const hint = options.panelDropHintLabel || 'Drop or Upload Image';

  // 2) Draw main image / panel layouts / fake tweet / lower-third background
  if (state.layoutMode === 'fake-tweet' || state.layoutMode === 'fake-chat') {
    drawFakeSocialCard(ctx, state, assets, canvasW, canvasH);
  } else if (state.layoutMode === 'two-panel') {
    const gap = state.panelGapPx;
    const halfW = Math.round((canvasW - gap) / 2);
    ctx.fillStyle = state.panelDividerColor;
    ctx.fillRect(0, captionBarHeight, canvasW, canvasH);
    drawImageInRect(
      ctx,
      state.panels[0],
      state.panels[0]?.imageId ? assets[state.panels[0].imageId] : undefined,
      0,
      captionBarHeight,
      halfW,
      canvasH,
      `${hint} #1`
    );
    drawImageInRect(
      ctx,
      state.panels[1],
      state.panels[1]?.imageId ? assets[state.panels[1].imageId] : undefined,
      halfW + gap,
      captionBarHeight,
      canvasW - halfW - gap,
      canvasH,
      `${hint} #2`
    );
  } else if (state.layoutMode === 'three-reaction' || state.layoutMode === 'four-tier') {
    const rows = state.layoutMode === 'three-reaction' ? 3 : 4;
    const gap = Math.max(4, state.panelGapPx);
    const halfW = Math.round((canvasW - gap) / 2);
    const rowH = Math.round((canvasH - gap * (rows - 1)) / rows);

    ctx.fillStyle = state.panelDividerColor;
    ctx.fillRect(0, captionBarHeight, canvasW, canvasH);

    for (let r = 0; r < rows; r++) {
      const ry = captionBarHeight + r * (rowH + gap);
      const rh = r === rows - 1 ? canvasH - r * (rowH + gap) : rowH;
      // Left white card for meme text
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, ry, halfW, rh);
      // Right panel image drop-zone
      const slot = state.panels[r];
      drawImageInRect(
        ctx,
        slot,
        slot?.imageId ? assets[slot.imageId] : undefined,
        halfW + gap,
        ry,
        canvasW - halfW - gap,
        rh,
        `${hint} #${r + 1}`
      );
    }
  } else {
    drawImageInRect(
      ctx,
      state.panels[0],
      primaryImg,
      0,
      captionBarHeight,
      canvasW,
      canvasH,
      hint
    );
  }

  // Lower-third broadcast band if active
  if (state.layoutMode === 'lower-third') {
    const bandH = Math.round(canvasH * 0.22);
    const bandY = captionBarHeight + canvasH - bandH;
    const grad = ctx.createLinearGradient(0, bandY, canvasW, bandY + bandH);
    grad.addColorStop(0, 'rgba(185, 28, 28, 0.94)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.96)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, bandY, canvasW, bandH);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(0, bandY, canvasW, 6);
  }

  // 3) Render Text Layers & Stickers and collect hit boxes
  const hitBoxes: HitBoxGeometry[] = [];
  const resolvedFontSizes: Record<string, number> = {};

  for (const layer of state.textLayers) {
    const res = drawTextLayer(ctx, layer, canvasW, totalH, captionBarHeight, canvasH);
    hitBoxes.push(res.hitBox);
    resolvedFontSizes[layer.id] = res.resolvedFontSize;
  }

  for (const sticker of state.stickerLayers) {
    const hb = drawStickerLayer(ctx, sticker, canvasW, captionBarHeight, canvasH, assets);
    hitBoxes.push(hb);
  }

  // 4) Optional removable small watermark
  if (state.showWatermark) {
    ctx.save();
    ctx.font = `600 ${Math.max(14, Math.round(canvasW * 0.017))}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.lineWidth = 3;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const wm = 'Image Solutions · حلول الصور';
    ctx.strokeText(wm, canvasW - 16, totalH - 12);
    ctx.fillText(wm, canvasW - 16, totalH - 12);
    ctx.restore();
  }

  // 5) Preview-only overlays (Safe Zones & Active Selection Handles — NEVER exported)
  if (options.showSafeZones) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    const topSafe = Math.round(totalH * 0.13);
    const botSafe = Math.round(totalH * 0.2);
    const sideSafe = Math.round(canvasW * 0.11);
    ctx.strokeRect(
      sideSafe,
      topSafe,
      canvasW - sideSafe * 2,
      Math.max(60, totalH - topSafe - botSafe)
    );
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(14, 165, 233, 0.85)';
    ctx.font = '700 16px "IBM Plex Sans Arabic", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SAFE ZONE', sideSafe + 10, topSafe + 22);
    ctx.restore();
  }

  if (options.showSelectionOverlays && state.selectedLayerId) {
    const selected = hitBoxes.find((h) => h.layerId === state.selectedLayerId);
    if (selected) {
      ctx.save();
      ctx.translate(selected.cx, selected.cy);
      ctx.rotate(selected.rotationRad);
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(
        -selected.width / 2,
        -selected.height / 2,
        selected.width,
        selected.height
      );
      ctx.setLineDash([]);

      // Rotate stem + handle
      ctx.beginPath();
      ctx.moveTo(0, -selected.height / 2);
      ctx.lineTo(0, -selected.height / 2 - 26);
      ctx.strokeStyle = '#E879F9';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Draw handles in canvas space
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#C026D3';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(selected.resizeHandle.x, selected.resizeHandle.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(selected.rotateHandle.x, selected.rotateHandle.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  return {
    width: canvasW,
    height: totalH,
    captionBarHeight,
    hitBoxes,
    resolvedFontSizes,
  };
}

export type HitTargetResult =
  | { type: 'resize'; hitBox: HitBoxGeometry }
  | { type: 'rotate'; hitBox: HitBoxGeometry }
  | { type: 'body'; hitBox: HitBoxGeometry }
  | null;

export function hitTestMemeLayers(
  px: number,
  py: number,
  hitBoxes: HitBoxGeometry[],
  selectedLayerId: string | null
): HitTargetResult {
  if (selectedLayerId) {
    const sel = hitBoxes.find((h) => h.layerId === selectedLayerId);
    if (sel) {
      const distRes = Math.hypot(px - sel.resizeHandle.x, py - sel.resizeHandle.y);
      if (distRes <= 20) return { type: 'resize', hitBox: sel };
      const distRot = Math.hypot(px - sel.rotateHandle.x, py - sel.rotateHandle.y);
      if (distRot <= 20) return { type: 'rotate', hitBox: sel };
    }
  }

  // Test topmost layers in reverse render order
  for (let i = hitBoxes.length - 1; i >= 0; i--) {
    const hb = hitBoxes[i];
    const dx = px - hb.cx;
    const dy = py - hb.cy;
    const cos = Math.cos(-hb.rotationRad);
    const sin = Math.sin(-hb.rotationRad);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    if (Math.abs(lx) <= hb.width / 2 + 8 && Math.abs(ly) <= hb.height / 2 + 8) {
      return { type: 'body', hitBox: hb };
    }
  }
  return null;
}
