export type MockupDeviceType = 'iphone' | 'macbook' | 'ipad' | 'browser';
export type MockupBgPresetId =
  | 'aurora-violet'
  | 'ocean-cyan'
  | 'sunset-peach'
  | 'midnight-slate'
  | 'emerald-mint'
  | 'rose-gold'
  | 'clean-light'
  | 'transparent';

export interface MockupBgPreset {
  id: MockupBgPresetId;
  labelAr: string;
  labelEn: string;
  stops: string[];
  angleDeg: number;
  isTransparent?: boolean;
}

export const MOCKUP_BG_PRESETS: readonly MockupBgPreset[] = [
  {
    id: 'aurora-violet',
    labelAr: 'شفق أرجواني',
    labelEn: 'Aurora Violet',
    stops: ['#3b0764', '#7e22ce', '#ec4899'],
    angleDeg: 135,
  },
  {
    id: 'ocean-cyan',
    labelAr: 'محيط سماوي',
    labelEn: 'Ocean Cyan',
    stops: ['#0f172a', '#0284c7', '#22d3ee'],
    angleDeg: 135,
  },
  {
    id: 'sunset-peach',
    labelAr: 'غروب دافئ',
    labelEn: 'Warm Sunset',
    stops: ['#f97316', '#ec4899', '#8b5cf6'],
    angleDeg: 125,
  },
  {
    id: 'midnight-slate',
    labelAr: 'رمادي ليلي',
    labelEn: 'Midnight Slate',
    stops: ['#020617', '#1e293b', '#334155'],
    angleDeg: 160,
  },
  {
    id: 'emerald-mint',
    labelAr: 'زمردي ناعم',
    labelEn: 'Emerald Mint',
    stops: ['#064e3b', '#059669', '#6ee7b7'],
    angleDeg: 135,
  },
  {
    id: 'rose-gold',
    labelAr: 'ذهبي وردي',
    labelEn: 'Rose Gold',
    stops: ['#fdf2f8', '#fbcfe8', '#fde68a'],
    angleDeg: 135,
  },
  {
    id: 'clean-light',
    labelAr: 'فاتح نقي',
    labelEn: 'Clean Light',
    stops: ['#f8fafc', '#e2e8f0'],
    angleDeg: 160,
  },
  {
    id: 'transparent',
    labelAr: 'شفاف PNG',
    labelEn: 'Transparent',
    stops: [],
    angleDeg: 0,
    isTransparent: true,
  },
] as const;

export interface DeviceMockupSettings {
  device: MockupDeviceType;
  bgPreset: MockupBgPresetId;
  tiltX: number; // -24..24 deg
  tiltY: number; // -24..24 deg
  rotateZ: number; // -15..15 deg
  scale: number; // 65..105 %
  shadowStrength: number; // 0..100
  glare: boolean;
  frameColor: 'space-black' | 'titanium-silver' | 'midnight-blue';
  browserUrl: string;
  canvasWidth: number;
  canvasHeight: number;
}

export const DEFAULT_DEVICE_MOCKUP_SETTINGS: DeviceMockupSettings = {
  device: 'iphone',
  bgPreset: 'aurora-violet',
  tiltX: 6,
  tiltY: -12,
  rotateZ: -2,
  scale: 88,
  shadowStrength: 68,
  glare: true,
  frameColor: 'space-black',
  browserUrl: 'https://your-product.com',
  canvasWidth: 1600,
  canvasHeight: 1200,
};

export interface FramePalette {
  outer: string;
  inner: string;
  stroke: string;
  accent: string;
}

export function getFramePalette(color: DeviceMockupSettings['frameColor']): FramePalette {
  if (color === 'titanium-silver') {
    return { outer: '#d4d4d8', inner: '#18181b', stroke: '#f4f4f5', accent: '#a1a1aa' };
  }
  if (color === 'midnight-blue') {
    return { outer: '#1e293b', inner: '#020617', stroke: '#475569', accent: '#334155' };
  }
  return { outer: '#27272a', inner: '#09090b', stroke: '#52525b', accent: '#3f3f46' };
}

export function drawSampleScreenSvgDataUrl(device: MockupDeviceType): string {
  const isPortrait = device === 'iphone';
  const w = isPortrait ? 540 : 1280;
  const h = isPortrait ? 1168 : 800;
  const svg = isPortrait
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#1e1b4b"/>
        </linearGradient>
        <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#7c3aed"/>
          <stop offset="100%" stop-color="#ec4899"/>
        </linearGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#bg)"/>
      <rect x="36" y="106" width="170" height="22" rx="11" fill="#e2e8f0" opacity="0.9"/>
      <circle cx="480" cy="117" r="24" fill="url(#card)"/>
      <rect x="36" y="170" width="468" height="220" rx="28" fill="url(#card)"/>
      <rect x="68" y="216" width="220" height="28" rx="10" fill="#ffffff"/>
      <rect x="68" y="264" width="320" height="18" rx="9" fill="#fbcfe8" opacity="0.85"/>
      <rect x="68" y="314" width="150" height="44" rx="14" fill="#0f172a" opacity="0.72"/>
      <rect x="36" y="424" width="222" height="170" rx="22" fill="#1e293b"/>
      <rect x="282" y="424" width="222" height="170" rx="22" fill="#1e293b"/>
      <circle cx="88" cy="476" r="24" fill="#22d3ee" opacity="0.35"/>
      <circle cx="334" cy="476" r="24" fill="#a855f7" opacity="0.35"/>
      <rect x="64" y="526" width="140" height="16" rx="8" fill="#f8fafc"/>
      <rect x="310" y="526" width="140" height="16" rx="8" fill="#f8fafc"/>
      <rect x="36" y="628" width="468" height="390" rx="26" fill="#1e293b"/>
      <path d="M72 910 C150 820, 220 880, 290 770 C350 690, 410 740, 468 690" fill="none" stroke="#38bdf8" stroke-width="10" stroke-linecap="round"/>
      <rect x="68" y="668" width="210" height="20" rx="10" fill="#f8fafc"/>
      <rect x="68" y="704" width="130" height="14" rx="7" fill="#94a3b8"/>
    </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f172a"/>
          <stop offset="100%" stop-color="#1e1b4b"/>
        </linearGradient>
        <linearGradient id="card" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#7c3aed"/>
          <stop offset="100%" stop-color="#06b6d4"/>
        </linearGradient>
      </defs>
      <rect width="${w}" height="${h}" fill="url(#bg)"/>
      <rect x="0" y="0" width="250" height="${h}" fill="#020617" opacity="0.6"/>
      <circle cx="48" cy="48" r="18" fill="url(#card)"/>
      <rect x="82" y="38" width="120" height="20" rx="8" fill="#f8fafc"/>
      <rect x="28" y="106" width="194" height="38" rx="10" fill="#1e293b"/>
      <rect x="28" y="164" width="160" height="16" rx="8" fill="#334155"/>
      <rect x="28" y="200" width="176" height="16" rx="8" fill="#334155"/>
      <rect x="292" y="42" width="944" height="240" rx="26" fill="url(#card)"/>
      <rect x="338" y="96" width="420" height="34" rx="12" fill="#ffffff"/>
      <rect x="338" y="150" width="540" height="18" rx="9" fill="#e0e7ff" opacity="0.88"/>
      <rect x="338" y="198" width="180" height="44" rx="14" fill="#0f172a" opacity="0.72"/>
      <rect x="292" y="318" width="296" height="190" rx="22" fill="#1e293b"/>
      <rect x="616" y="318" width="296" height="190" rx="22" fill="#1e293b"/>
      <rect x="940" y="318" width="296" height="190" rx="22" fill="#1e293b"/>
      <rect x="292" y="542" width="944" height="218" rx="24" fill="#1e293b"/>
      <path d="M336 690 C440 600, 560 660, 680 590 C800 520, 940 620, 1190 570" fill="none" stroke="#c084fc" stroke-width="9" stroke-linecap="round"/>
    </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || w;
  const ih = img.naturalHeight || h;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Renders the device mockup including 2.5D/3D affine tilt projection,
 * multi-layer realistic shadows, glass glare sheen, and gradient background.
 */
export function renderDeviceMockupCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  settings: DeviceMockupSettings,
  maxPreviewDim?: number
): { width: number; height: number } {
  const targetW = settings.canvasWidth;
  const targetH = settings.canvasHeight;
  const ratio =
    maxPreviewDim && Math.max(targetW, targetH) > maxPreviewDim
      ? maxPreviewDim / Math.max(targetW, targetH)
      : 1;
  const outW = Math.max(1, Math.round(targetW * ratio));
  const outH = Math.max(1, Math.round(targetH * ratio));
  canvas.width = outW;
  canvas.height = outH;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: targetW, height: targetH };
  ctx.save();
  ctx.clearRect(0, 0, outW, outH);
  ctx.scale(ratio, ratio);

  // 1. Background
  const bgPreset =
    MOCKUP_BG_PRESETS.find((p) => p.id === settings.bgPreset) ?? MOCKUP_BG_PRESETS[0];
  if (!bgPreset.isTransparent && bgPreset.stops.length > 0) {
    const rad = ((bgPreset.angleDeg - 90) * Math.PI) / 180;
    const cx = targetW / 2;
    const cy = targetH / 2;
    const half = Math.max(targetW, targetH) * 0.72;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * half,
      cy - Math.sin(rad) * half,
      cx + Math.cos(rad) * half,
      cy + Math.sin(rad) * half
    );
    bgPreset.stops.forEach((stop, i) => {
      grad.addColorStop(i / Math.max(1, bgPreset.stops.length - 1), stop);
    });
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, targetW, targetH);

    // Subtle soft ambient highlights on backdrop
    const glow = ctx.createRadialGradient(
      targetW * 0.25,
      targetH * 0.2,
      10,
      targetW * 0.25,
      targetH * 0.2,
      targetW * 0.65
    );
    glow.addColorStop(0, 'rgba(255,255,255,0.14)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, targetW, targetH);
  }

  // 2. Render device onto offscreen crisp buffer
  const devCanvas = document.createElement('canvas');
  let dw = 560;
  let dh = 1120;
  if (settings.device === 'macbook') {
    dw = 1240;
    dh = 780;
  } else if (settings.device === 'ipad') {
    dw = 980;
    dh = 740;
  } else if (settings.device === 'browser') {
    dw = 1180;
    dh = 760;
  }
  const pad = 120;
  devCanvas.width = dw + pad * 2;
  devCanvas.height = dh + pad * 2;
  const dctx = devCanvas.getContext('2d')!;
  const palette = getFramePalette(settings.frameColor);

  const ox = pad;
  const oy = pad;

  dctx.save();
  // Drop shadow on offscreen device
  if (settings.shadowStrength > 0) {
    const s = settings.shadowStrength / 100;
    dctx.shadowColor = `rgba(2, 6, 23, ${(0.28 + s * 0.36).toFixed(2)})`;
    dctx.shadowBlur = 24 + s * 58;
    dctx.shadowOffsetX = -settings.tiltY * 1.4;
    dctx.shadowOffsetY = 18 + s * 32 + settings.tiltX * 0.7;
  }

  if (settings.device === 'iphone') {
    // Titanium outer frame
    dctx.fillStyle = palette.outer;
    dctx.beginPath();
    dctx.roundRect(ox, oy, dw, dh, 86);
    dctx.fill();
    dctx.shadowColor = 'transparent';

    dctx.strokeStyle = palette.stroke;
    dctx.lineWidth = 4;
    dctx.stroke();

    // Inner black bezel
    dctx.fillStyle = palette.inner;
    dctx.beginPath();
    dctx.roundRect(ox + 12, oy + 12, dw - 24, dh - 24, 76);
    dctx.fill();

    // Screen area
    const sx = ox + 28;
    const sy = oy + 28;
    const sw = dw - 56;
    const sh = dh - 56;
    dctx.save();
    dctx.beginPath();
    dctx.roundRect(sx, sy, sw, sh, 62);
    dctx.clip();
    drawCoverImage(dctx, img, sx, sy, sw, sh);
    if (settings.glare) {
      const sheen = dctx.createLinearGradient(sx, sy, sx + sw * 0.85, sy + sh * 0.65);
      sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
      sheen.addColorStop(0.35, 'rgba(255,255,255,0.03)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      dctx.fillStyle = sheen;
      dctx.fillRect(sx, sy, sw, sh);
    }
    dctx.restore();

    // Dynamic Island
    dctx.fillStyle = '#09090b';
    dctx.beginPath();
    dctx.roundRect(ox + dw / 2 - 76, oy + 44, 152, 42, 21);
    dctx.fill();
    dctx.fillStyle = '#1e293b';
    dctx.beginPath();
    dctx.arc(ox + dw / 2 + 44, oy + 65, 8, 0, Math.PI * 2);
    dctx.fill();

    // Side buttons
    dctx.fillStyle = palette.stroke;
    dctx.fillRect(ox - 5, oy + 210, 5, 64);
    dctx.fillRect(ox - 5, oy + 300, 5, 96);
    dctx.fillRect(ox + dw, oy + 260, 5, 118);
  } else if (settings.device === 'ipad') {
    dctx.fillStyle = palette.outer;
    dctx.beginPath();
    dctx.roundRect(ox, oy, dw, dh, 54);
    dctx.fill();
    dctx.shadowColor = 'transparent';
    dctx.strokeStyle = palette.stroke;
    dctx.lineWidth = 4;
    dctx.stroke();

    dctx.fillStyle = palette.inner;
    dctx.beginPath();
    dctx.roundRect(ox + 10, oy + 10, dw - 20, dh - 20, 46);
    dctx.fill();

    const sx = ox + 36;
    const sy = oy + 36;
    const sw = dw - 72;
    const sh = dh - 72;
    dctx.save();
    dctx.beginPath();
    dctx.roundRect(sx, sy, sw, sh, 24);
    dctx.clip();
    drawCoverImage(dctx, img, sx, sy, sw, sh);
    if (settings.glare) {
      const sheen = dctx.createLinearGradient(sx, sy, sx + sw * 0.7, sy + sh * 0.7);
      sheen.addColorStop(0, 'rgba(255,255,255,0.18)');
      sheen.addColorStop(0.4, 'rgba(255,255,255,0)');
      dctx.fillStyle = sheen;
      dctx.fillRect(sx, sy, sw, sh);
    }
    dctx.restore();

    // Front camera dot
    dctx.fillStyle = '#27272a';
    dctx.beginPath();
    dctx.arc(ox + dw / 2, oy + 22, 6, 0, Math.PI * 2);
    dctx.fill();
  } else if (settings.device === 'macbook') {
    const lidW = dw - 140;
    const lidH = dh - 74;
    const lidX = ox + 70;
    const lidY = oy;

    // Lid outer
    dctx.fillStyle = palette.outer;
    dctx.beginPath();
    dctx.roundRect(lidX, lidY, lidW, lidH, [34, 34, 8, 8]);
    dctx.fill();
    dctx.shadowColor = 'transparent';
    dctx.strokeStyle = palette.stroke;
    dctx.lineWidth = 3;
    dctx.stroke();

    // Black bezel
    dctx.fillStyle = palette.inner;
    dctx.beginPath();
    dctx.roundRect(lidX + 8, lidY + 8, lidW - 16, lidH - 16, [28, 28, 4, 4]);
    dctx.fill();

    // Screen
    const sx = lidX + 26;
    const sy = lidY + 26;
    const sw = lidW - 52;
    const sh = lidH - 64;
    dctx.save();
    dctx.beginPath();
    dctx.roundRect(sx, sy, sw, sh, 10);
    dctx.clip();
    drawCoverImage(dctx, img, sx, sy, sw, sh);
    if (settings.glare) {
      const sheen = dctx.createLinearGradient(sx, sy, sx + sw * 0.65, sy + sh * 0.75);
      sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
      sheen.addColorStop(0.38, 'rgba(255,255,255,0)');
      dctx.fillStyle = sheen;
      dctx.fillRect(sx, sy, sw, sh);
    }
    dctx.restore();

    // Camera notch
    dctx.fillStyle = '#09090b';
    dctx.beginPath();
    dctx.roundRect(lidX + lidW / 2 - 58, lidY + 24, 116, 22, [0, 0, 10, 10]);
    dctx.fill();
    dctx.fillStyle = '#334155';
    dctx.beginPath();
    dctx.arc(lidX + lidW / 2, lidY + 34, 4, 0, Math.PI * 2);
    dctx.fill();

    // Aluminum base deck
    const baseY = lidY + lidH - 4;
    const baseGrad = dctx.createLinearGradient(ox, baseY, ox, baseY + 48);
    baseGrad.addColorStop(0, palette.stroke);
    baseGrad.addColorStop(0.55, palette.outer);
    baseGrad.addColorStop(1, palette.inner);
    dctx.fillStyle = baseGrad;
    dctx.beginPath();
    dctx.roundRect(ox, baseY, dw, 36, [4, 4, 24, 24]);
    dctx.fill();

    // Thumb indentation notch
    dctx.fillStyle = 'rgba(0,0,0,0.35)';
    dctx.beginPath();
    dctx.roundRect(ox + dw / 2 - 84, baseY, 168, 12, [0, 0, 8, 8]);
    dctx.fill();
  } else {
    // Modern Browser Window
    const barH = 58;
    dctx.fillStyle = '#0f172a';
    dctx.beginPath();
    dctx.roundRect(ox, oy, dw, dh, 26);
    dctx.fill();
    dctx.shadowColor = 'transparent';
    dctx.strokeStyle = 'rgba(255,255,255,0.16)';
    dctx.lineWidth = 2.5;
    dctx.stroke();

    // Clip whole window
    dctx.save();
    dctx.beginPath();
    dctx.roundRect(ox, oy, dw, dh, 26);
    dctx.clip();

    // Chrome toolbar
    dctx.fillStyle = '#1e293b';
    dctx.fillRect(ox, oy, dw, barH);
    dctx.fillStyle = 'rgba(255,255,255,0.08)';
    dctx.fillRect(ox, oy + barH - 1, dw, 1);

    // Traffic lights
    const dots = ['#ef4444', '#f59e0b', '#10b981'];
    dots.forEach((c, idx) => {
      dctx.fillStyle = c;
      dctx.beginPath();
      dctx.arc(ox + 34 + idx * 24, oy + barH / 2, 7.5, 0, Math.PI * 2);
      dctx.fill();
    });

    // Address bar pill
    const addrW = Math.min(540, dw * 0.5);
    const addrX = ox + dw / 2 - addrW / 2;
    dctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    dctx.beginPath();
    dctx.roundRect(addrX, oy + 14, addrW, 30, 9);
    dctx.fill();
    dctx.fillStyle = '#cbd5e1';
    dctx.font = '500 15px "JetBrains Mono", monospace';
    dctx.textAlign = 'center';
    dctx.textBaseline = 'middle';
    const label = (settings.browserUrl || 'https://example.com').slice(0, 48);
    dctx.fillText(label, ox + dw / 2, oy + 29);

    // Content image
    drawCoverImage(dctx, img, ox, oy + barH, dw, dh - barH);
    if (settings.glare) {
      const sheen = dctx.createLinearGradient(ox, oy + barH, ox + dw * 0.7, oy + dh * 0.7);
      sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
      sheen.addColorStop(0.4, 'rgba(255,255,255,0)');
      dctx.fillStyle = sheen;
      dctx.fillRect(ox, oy + barH, dw, dh - barH);
    }
    dctx.restore();
  }
  dctx.restore();

  // 3. Draw device onto target canvas with perspective-like 3D tilt transform
  const maxFitW = targetW * (settings.scale / 100);
  const maxFitH = targetH * (settings.scale / 100);
  const fitScale = Math.min(maxFitW / dw, maxFitH / dh);

  const txRad = (settings.tiltX * Math.PI) / 180;
  const tyRad = (settings.tiltY * Math.PI) / 180;
  const rzRad = (settings.rotateZ * Math.PI) / 180;

  // Approximate crisp 3D orientation via scale foreshortening + shear skew
  const scaleX = Math.max(0.6, Math.cos(tyRad)) * fitScale;
  const scaleY = Math.max(0.6, Math.cos(txRad)) * fitScale;
  const skewX = Math.sin(tyRad) * 0.14;
  const skewY = Math.sin(txRad) * 0.16;

  ctx.save();
  ctx.translate(targetW / 2, targetH / 2);
  ctx.rotate(rzRad);
  ctx.transform(1, skewY, skewX, 1, 0, 0);
  ctx.scale(scaleX, scaleY);
  ctx.drawImage(devCanvas, -devCanvas.width / 2, -devCanvas.height / 2);
  ctx.restore();

  ctx.restore();
  return { width: targetW, height: targetH };
}
