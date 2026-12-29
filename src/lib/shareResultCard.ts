export interface ShareResultCardOptions {
  /** Headline shown prominently (e.g., "5.2 MB → 98 KB"). */
  metricHeadline: string;
  /** Highlight pill/badge (e.g., "Saved 98%", "Upscaled 4×", "Removed 64%"). */
  highlightBadge: string;
  /** Optional subtitle / tool name. */
  toolTitle?: string;
  /** Localized privacy footer line. */
  privacyBadge: string;
  /** Subtle watermark text. */
  watermarkText: string;
  /** Toggle visibility of the subtle watermark. */
  showWatermark: boolean;
  /** Localized labels for Before/After thumbnails. */
  beforeLabel: string;
  afterLabel: string;
  /** RTL layout direction (Arabic / Urdu). */
  isRtl: boolean;
  /** Optional image data URLs or object URLs for visual comparison. */
  beforeSrc?: string | null;
  afterSrc?: string | null;
  /** Optional theme accent color hex. */
  accentHex?: string;
  /** Optional dark/transparent checkerboard behind after image (for cutouts). */
  checkerboardAfter?: boolean;
}

const CARD_W = 1200;
const CARD_H = 630;

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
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

function drawCheckerboard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const size = 14;
  ctx.save();
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#334155';
  for (let row = 0; row * size < h; row++) {
    for (let col = 0; col * size < w; col++) {
      if ((row + col) % 2 === 0) {
        ctx.fillRect(x + col * size, y + row * size, size, size);
      }
    }
  }
  ctx.restore();
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.min(boxW / iw, boxH / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = boxX + (boxW - dw) / 2;
  const dy = boxY + (boxH - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * Render a 1200×630 (OG social ratio) glassmorphic Before/After shareable result card
 * entirely client-side using HTML5 Canvas.
 */
export async function renderShareResultCardCanvas(
  opts: ShareResultCardOptions
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;

  const accent = opts.accentHex ?? '#C209C1';
  const dir: CanvasDirection = opts.isRtl ? 'rtl' : 'ltr';
  if ('direction' in ctx) {
    ctx.direction = dir;
  }

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#0B0F1A');
  bg.addColorStop(0.55, '#17112B');
  bg.addColorStop(1, '#0F172A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Subtle ambient glow blobs
  const glowA = ctx.createRadialGradient(220, 120, 10, 220, 120, 360);
  glowA.addColorStop(0, 'rgba(194, 9, 193, 0.28)');
  glowA.addColorStop(1, 'rgba(194, 9, 193, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const glowB = ctx.createRadialGradient(1020, 520, 10, 1020, 520, 400);
  glowB.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
  glowB.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Outer glass card frame
  drawRoundedRect(ctx, 40, 36, CARD_W - 80, CARD_H - 72, 28);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();

  // Top row: Tool label + Highlight pill
  const padX = 78;
  const topY = 92;

  ctx.textBaseline = 'middle';
  ctx.font = '700 22px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';
  if (opts.toolTitle) {
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.textAlign = opts.isRtl ? 'right' : 'left';
    ctx.fillText(opts.toolTitle, opts.isRtl ? CARD_W - padX : padX, topY);
  }

  // Highlight badge pill on opposite side
  ctx.font = '800 24px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';
  const badgeText = opts.highlightBadge;
  const badgeMetrics = ctx.measureText(badgeText);
  const badgeW = Math.min(460, badgeMetrics.width + 44);
  const badgeH = 48;
  const badgeX = opts.isRtl ? padX : CARD_W - padX - badgeW;
  const badgeY = topY - badgeH / 2;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 24);
  const pillGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
  pillGrad.addColorStop(0, '#10B981');
  pillGrad.addColorStop(1, '#059669');
  ctx.fillStyle = pillGrad;
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, badgeX + badgeW / 2, topY + 1, badgeW - 24);

  // Metric headline (centerpiece)
  const [beforeImg, afterImg] = await Promise.all([
    opts.beforeSrc ? loadImageSafe(opts.beforeSrc) : Promise.resolve(null),
    opts.afterSrc ? loadImageSafe(opts.afterSrc) : Promise.resolve(null),
  ]);
  const hasThumbs = Boolean(beforeImg || afterImg);

  const headlineY = hasThumbs ? 168 : 280;
  ctx.font = hasThumbs
    ? '900 54px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif'
    : '900 66px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText(opts.metricHeadline, CARD_W / 2, headlineY, CARD_W - 160);

  // Visual comparison thumbnails
  if (hasThumbs) {
    const thumbW = 470;
    const thumbH = 266;
    const gap = 84;
    const totalW = thumbW * 2 + gap;
    const startX = (CARD_W - totalW) / 2;
    const thumbY = 228;

    const leftX = opts.isRtl ? startX + thumbW + gap : startX;
    const rightX = opts.isRtl ? startX : startX + thumbW + gap;

    // Helper for drawing each frame
    const drawFrame = (
      x: number,
      img: HTMLImageElement | null,
      label: string,
      isAfter: boolean
    ) => {
      ctx.save();
      drawRoundedRect(ctx, x, thumbY, thumbW, thumbH, 18);
      ctx.clip();
      if (isAfter && opts.checkerboardAfter) {
        drawCheckerboard(ctx, x, thumbY, thumbW, thumbH);
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(x, thumbY, thumbW, thumbH);
      }
      if (img) {
        drawImageContain(ctx, img, x + 8, thumbY + 8, thumbW - 16, thumbH - 16);
      }
      ctx.restore();

      drawRoundedRect(ctx, x, thumbY, thumbW, thumbH, 18);
      ctx.lineWidth = isAfter ? 3 : 1.5;
      ctx.strokeStyle = isAfter ? '#10B981' : 'rgba(255, 255, 255, 0.2)';
      ctx.stroke();

      // Label tag inside corner
      ctx.font = '700 18px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';
      const lw = ctx.measureText(label).width + 26;
      const lx = x + 14;
      const ly = thumbY + 14;
      drawRoundedRect(ctx, lx, ly, lw, 32, 10);
      ctx.fillStyle = isAfter ? 'rgba(5, 150, 105, 0.92)' : 'rgba(15, 23, 42, 0.86)';
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(label, lx + lw / 2, ly + 17);
    };

    drawFrame(leftX, beforeImg ?? afterImg, opts.beforeLabel, false);
    drawFrame(rightX, afterImg ?? beforeImg, opts.afterLabel, true);

    // Center arrow badge
    const cx = CARD_W / 2;
    const cy = thumbY + thumbH / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    const arrowGrad = ctx.createLinearGradient(cx - 28, cy - 28, cx + 28, cy + 28);
    arrowGrad.addColorStop(0, accent);
    arrowGrad.addColorStop(1, '#7C3AED');
    ctx.fillStyle = arrowGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(opts.isRtl ? '←' : '→', cx, cy + 2);
  } else {
    // Sleek decorative divider line when no thumbnails are provided
    const divGrad = ctx.createLinearGradient(340, 355, 860, 355);
    divGrad.addColorStop(0, 'rgba(194,9,193,0)');
    divGrad.addColorStop(0.5, accent);
    divGrad.addColorStop(1, 'rgba(16,185,129,0)');
    ctx.fillStyle = divGrad;
    ctx.fillRect(340, 355, 520, 4);
  }

  // Bottom bar: Privacy badge + Optional subtle watermark
  const footerY = 550;
  ctx.font = '600 20px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';
  ctx.fillStyle = 'rgba(167, 243, 208, 0.95)';
  ctx.textAlign = opts.showWatermark ? (opts.isRtl ? 'right' : 'left') : 'center';
  const privacyX = opts.showWatermark ? (opts.isRtl ? CARD_W - padX : padX) : CARD_W / 2;
  ctx.fillText(`🔒  ${opts.privacyBadge}`, privacyX, footerY);

  if (opts.showWatermark) {
    ctx.font = '700 18px system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.textAlign = opts.isRtl ? 'left' : 'right';
    ctx.fillText(opts.watermarkText, opts.isRtl ? padX : CARD_W - padX, footerY);
  }

  return canvas;
}
