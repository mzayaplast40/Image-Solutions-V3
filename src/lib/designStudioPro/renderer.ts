import type { CanvasBackgroundConfig } from '../designStudio.ts';
import { normalizeZIndices, resolveTextDirection } from './studioMath.ts';
import type {
  LayerMaskConfig,
  StudioDocument,
  StudioLayer,
  StudioShapeLayer,
  StudioStickerLayer,
  StudioTextLayer,
} from './types.ts';

function drawBackground(
  ctx: CanvasRenderingContext2D,
  bg: CanvasBackgroundConfig,
  width: number,
  height: number,
  transparentOverride: boolean
): void {
  if (transparentOverride || bg.mode === 'transparent') {
    ctx.clearRect(0, 0, width, height);
    return;
  }
  if (bg.mode === 'solid') {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if (bg.mode === 'radial-gradient') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.08,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.65
    );
    grad.addColorStop(0, bg.gradientStart);
    grad.addColorStop(1, bg.gradientEnd);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    return;
  }
  const rad = (bg.gradientAngle * Math.PI) / 180;
  const x0 = width / 2 - Math.cos(rad) * (width / 2);
  const y0 = height / 2 - Math.sin(rad) * (height / 2);
  const x1 = width / 2 + Math.cos(rad) * (width / 2);
  const y1 = height / 2 + Math.sin(rad) * (height / 2);
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, bg.gradientStart);
  grad.addColorStop(1, bg.gradientEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function traceMaskPath(ctx: CanvasRenderingContext2D, w: number, h: number, mask: LayerMaskConfig): void {
  const insetX = (w * mask.insetPct) / 100;
  const insetY = (h * mask.insetPct) / 100;
  const x = -w / 2 + insetX;
  const y = -h / 2 + insetY;
  const mw = Math.max(4, w - insetX * 2);
  const mh = Math.max(4, h - insetY * 2);

  if (mask.shape === 'rect') {
    ctx.rect(x, y, mw, mh);
  } else if (mask.shape === 'rounded') {
    const r = Math.min(mask.cornerRadius, mw / 2, mh / 2);
    ctx.roundRect(x, y, mw, mh, r);
  } else if (mask.shape === 'ellipse') {
    ctx.ellipse(0, 0, mw / 2, mh / 2, 0, 0, Math.PI * 2);
  } else if (mask.shape === 'circle') {
    ctx.arc(0, 0, Math.min(mw, mh) / 2, 0, Math.PI * 2);
  } else if (mask.shape === 'diamond') {
    ctx.moveTo(0, y);
    ctx.lineTo(x + mw, 0);
    ctx.lineTo(0, y + mh);
    ctx.lineTo(x, 0);
    ctx.closePath();
  }
}

function drawShapeLayer(ctx: CanvasRenderingContext2D, layer: StudioShapeLayer): void {
  const w = layer.width;
  const h = layer.height;
  const hw = w / 2;
  const hh = h / 2;

  ctx.beginPath();
  if (layer.shapeKind === 'rect') {
    ctx.rect(-hw, -hh, w, h);
  } else if (layer.shapeKind === 'rounded-rect' || layer.shapeKind === 'badge') {
    ctx.roundRect(-hw, -hh, w, h, Math.min(layer.cornerRadius || (layer.shapeKind === 'badge' ? hh : 18), hw, hh));
  } else if (layer.shapeKind === 'circle') {
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
  } else if (layer.shapeKind === 'triangle') {
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, hh);
    ctx.lineTo(-hw, hh);
    ctx.closePath();
  } else if (layer.shapeKind === 'hexagon') {
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i - Math.PI / 2;
      const px = Math.cos(ang) * hw;
      const py = Math.sin(ang) * hh;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (layer.shapeKind === 'star') {
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      const rScale = i % 2 === 0 ? 1 : 0.44;
      const px = Math.cos(ang) * hw * rScale;
      const py = Math.sin(ang) * hh * rScale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (layer.shapeKind === 'arrow') {
    ctx.moveTo(-hw, -hh * 0.4);
    ctx.lineTo(hw * 0.25, -hh * 0.4);
    ctx.lineTo(hw * 0.25, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(hw * 0.25, hh);
    ctx.lineTo(hw * 0.25, hh * 0.4);
    ctx.lineTo(-hw, hh * 0.4);
    ctx.closePath();
  } else if (layer.shapeKind === 'line') {
    ctx.rect(-hw, -Math.max(2, layer.strokeWidth || 4) / 2, w, Math.max(2, layer.strokeWidth || 4));
  }

  ctx.fillStyle = layer.fillColor;
  ctx.fill();
  if (layer.strokeWidth > 0 && layer.shapeKind !== 'line') {
    ctx.strokeStyle = layer.strokeColor;
    ctx.lineWidth = layer.strokeWidth;
    ctx.stroke();
  }
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: StudioTextLayer): void {
  const w = layer.width;
  const h = layer.height;
  const dir = resolveTextDirection(layer);

  if (layer.bgColor) {
    ctx.fillStyle = layer.bgColor;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(18, h / 4));
    ctx.fill();
  }

  // Native bidi direction preserves connected Arabic/Urdu ligatures accurately
  ctx.direction = dir;
  ctx.font = `${layer.fontWeight} ${layer.fontSize}px ${layer.fontFamily}`;
  ctx.textBaseline = 'middle';

  let drawX = 0;
  if (layer.textAlign === 'left' || (layer.textAlign === 'start' && dir === 'ltr')) {
    ctx.textAlign = 'left';
    drawX = -w / 2 + 12;
  } else if (layer.textAlign === 'right' || (layer.textAlign === 'start' && dir === 'rtl')) {
    ctx.textAlign = 'right';
    drawX = w / 2 - 12;
  } else {
    ctx.textAlign = 'center';
    drawX = 0;
  }

  const lines = (layer.text || '').split('\n');
  const stepY = layer.fontSize * layer.lineHeight;
  const startY = -((lines.length - 1) * stepY) / 2;

  if (layer.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = Math.max(6, Math.round(layer.fontSize * 0.16));
    ctx.shadowOffsetY = Math.max(2, Math.round(layer.fontSize * 0.06));
  }

  lines.forEach((line, idx) => {
    const py = startY + idx * stepY;
    if (layer.strokeColor && layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineWidth = layer.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeText(line, drawX, py, Math.max(20, w - 16));
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(line, drawX, py, Math.max(20, w - 16));
  });
}

function drawStickerLayer(ctx: CanvasRenderingContext2D, layer: StudioStickerLayer): void {
  const w = layer.width;
  const h = layer.height;
  if (layer.label && !layer.emoji) {
    ctx.fillStyle = layer.badgeColor ?? '#C209C1';
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(h / 2, 32));
    ctx.fill();
    ctx.fillStyle = layer.textColor ?? '#FFFFFF';
    ctx.font = `800 ${Math.max(14, Math.round(h * 0.48))}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(layer.label, 0, 0, w - 16);
    return;
  }
  ctx.font = `${Math.max(16, Math.round(Math.min(w, h) * 0.78))}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(layer.emoji || '✨', 0, 0);
}

/**
 * Renders the full StudioDocument onto a 2D canvas context with blend modes,
 * group opacity inheritance, clipping masks, and accurate Arabic/Urdu shaping.
 */
export function renderStudioDocument(
  ctx: CanvasRenderingContext2D,
  doc: StudioDocument,
  imageCache: Map<string, HTMLImageElement>,
  options: { scale?: number; transparent?: boolean } = {}
): void {
  const scale = options.scale ?? 1;
  ctx.save();
  ctx.scale(scale, scale);
  drawBackground(ctx, doc.background, doc.width, doc.height, Boolean(options.transparent));

  const groupMap = new Map<string, StudioLayer>();
  for (const l of doc.layers) {
    if (l.type === 'group') groupMap.set(l.id, l);
  }

  const ordered = normalizeZIndices(doc.layers);
  for (const layer of ordered) {
    if (layer.type === 'group' || !layer.visible) continue;

    let effOpacity = layer.opacity;
    if (layer.parentId) {
      const parent = groupMap.get(layer.parentId);
      if (parent && !parent.visible) continue;
      if (parent) effOpacity *= parent.opacity;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, effOpacity));
    ctx.globalCompositeOperation = layer.blendMode;
    ctx.translate(layer.x + layer.width / 2, layer.y + layer.height / 2);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.scale(layer.flipH ? -1 : 1, layer.flipV ? -1 : 1);

    if (layer.mask.shape !== 'none') {
      ctx.beginPath();
      if (layer.mask.invert) {
        ctx.rect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);
        traceMaskPath(ctx, layer.width, layer.height, layer.mask);
        ctx.clip('evenodd');
      } else {
        traceMaskPath(ctx, layer.width, layer.height, layer.mask);
        ctx.clip();
      }
    }

    if (layer.type === 'shape') {
      drawShapeLayer(ctx, layer);
    } else if (layer.type === 'text') {
      drawTextLayer(ctx, layer);
    } else if (layer.type === 'sticker') {
      drawStickerLayer(ctx, layer);
    } else if (layer.type === 'image') {
      const img = imageCache.get(layer.src);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -layer.width / 2, -layer.height / 2, layer.width, layer.height);
      }
    }

    ctx.restore();
  }

  ctx.restore();
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Exports vector-friendly layers (background, shapes, text, stickers, embedded images) to SVG.
 */
export function exportDocumentToSvg(doc: StudioDocument, transparent = false): string {
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">`
  );
  parts.push('<defs>');
  if (!transparent && doc.background.mode === 'linear-gradient') {
    const rad = (doc.background.gradientAngle * Math.PI) / 180;
    const x1 = Math.round(50 - Math.cos(rad) * 50);
    const y1 = Math.round(50 - Math.sin(rad) * 50);
    const x2 = Math.round(50 + Math.cos(rad) * 50);
    const y2 = Math.round(50 + Math.sin(rad) * 50);
    parts.push(
      `<linearGradient id="bg-grad" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%"><stop offset="0%" stop-color="${escapeXml(doc.background.gradientStart)}"/><stop offset="100%" stop-color="${escapeXml(doc.background.gradientEnd)}"/></linearGradient>`
    );
  } else if (!transparent && doc.background.mode === 'radial-gradient') {
    parts.push(
      `<radialGradient id="bg-grad" cx="50%" cy="50%" r="65%"><stop offset="0%" stop-color="${escapeXml(doc.background.gradientStart)}"/><stop offset="100%" stop-color="${escapeXml(doc.background.gradientEnd)}"/></radialGradient>`
    );
  }
  parts.push('</defs>');

  if (!transparent && doc.background.mode !== 'transparent') {
    const fill = doc.background.mode === 'solid' ? escapeXml(doc.background.color) : 'url(#bg-grad)';
    parts.push(`<rect width="${doc.width}" height="${doc.height}" fill="${fill}"/>`);
  }

  for (const layer of normalizeZIndices(doc.layers)) {
    if (layer.type === 'group' || !layer.visible) continue;
    const cx = layer.x + layer.width / 2;
    const cy = layer.y + layer.height / 2;
    const sx = layer.flipH ? -1 : 1;
    const sy = layer.flipV ? -1 : 1;
    const transform = `translate(${cx} ${cy}) rotate(${layer.rotation}) scale(${sx} ${sy})`;
    const opacityAttr = `opacity="${layer.opacity.toFixed(3)}"`;

    if (layer.type === 'shape') {
      const hw = layer.width / 2;
      const hh = layer.height / 2;
      const fill = escapeXml(layer.fillColor);
      const stroke = layer.strokeWidth > 0 ? `stroke="${escapeXml(layer.strokeColor)}" stroke-width="${layer.strokeWidth}"` : '';
      if (layer.shapeKind === 'circle') {
        parts.push(`<ellipse cx="0" cy="0" rx="${hw}" ry="${hh}" fill="${fill}" ${stroke} ${opacityAttr} transform="${transform}"/>`);
      } else if (layer.shapeKind === 'triangle') {
        parts.push(`<polygon points="0,${-hh} ${hw},${hh} ${-hw},${hh}" fill="${fill}" ${stroke} ${opacityAttr} transform="${transform}"/>`);
      } else {
        const rx = layer.shapeKind === 'rounded-rect' || layer.shapeKind === 'badge' ? Math.min(layer.cornerRadius || 16, hw, hh) : 0;
        parts.push(`<rect x="${-hw}" y="${-hh}" width="${layer.width}" height="${layer.height}" rx="${rx}" fill="${fill}" ${stroke} ${opacityAttr} transform="${transform}"/>`);
      }
    } else if (layer.type === 'text') {
      const dir = resolveTextDirection(layer);
      const anchor = layer.textAlign === 'left' ? 'start' : layer.textAlign === 'right' ? 'end' : 'middle';
      const tx = layer.textAlign === 'left' ? -layer.width / 2 + 12 : layer.textAlign === 'right' ? layer.width / 2 - 12 : 0;
      const lines = (layer.text || '').split('\n');
      const stepY = layer.fontSize * layer.lineHeight;
      const startY = -((lines.length - 1) * stepY) / 2;
      parts.push(`<g ${opacityAttr} transform="${transform}">`);
      if (layer.bgColor) {
        parts.push(`<rect x="${-layer.width / 2}" y="${-layer.height / 2}" width="${layer.width}" height="${layer.height}" rx="14" fill="${escapeXml(layer.bgColor)}"/>`);
      }
      lines.forEach((line, idx) => {
        parts.push(
          `<text x="${tx}" y="${startY + idx * stepY}" fill="${escapeXml(layer.color)}" font-family="${escapeXml(layer.fontFamily)}" font-size="${layer.fontSize}" font-weight="${layer.fontWeight}" text-anchor="${anchor}" dominant-baseline="central" direction="${dir}">${escapeXml(line)}</text>`
        );
      });
      parts.push('</g>');
    } else if (layer.type === 'image' && /^data:image\/(png|jpeg|webp);base64,/i.test(layer.src)) {
      parts.push(
        `<image href="${layer.src}" x="${-layer.width / 2}" y="${-layer.height / 2}" width="${layer.width}" height="${layer.height}" ${opacityAttr} transform="${transform}"/>`
      );
    }
  }

  parts.push('</svg>');
  return parts.join('\n');
}

/**
 * Exports a rendered canvas PNG blob into a crisp single-page PDF using lazy-loaded pdf-lib.
 */
export async function exportPngBlobToPdf(pngBlob: Blob, width: number, height: number): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([width, height]);
  const bytes = new Uint8Array(await pngBlob.arrayBuffer());
  const img = await pdfDoc.embedPng(bytes);
  page.drawImage(img, { x: 0, y: 0, width, height });
  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' });
}
