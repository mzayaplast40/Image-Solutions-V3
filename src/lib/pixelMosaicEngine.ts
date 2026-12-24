export type MosaicTileStyle =
  | 'square'
  | 'rounded-tile'
  | 'ceramic-grout'
  | 'circle-beads'
  | 'diamond';

export type MosaicPaletteId =
  | 'full-color'
  | 'pico8-16'
  | 'gameboy-4'
  | 'pastel-12'
  | 'cyberpunk-8'
  | 'retro-arcade-12'
  | 'terracotta-8'
  | 'monochrome-6';

export interface MosaicPaletteDef {
  id: MosaicPaletteId;
  labelAr: string;
  labelEn: string;
  colors: string[]; // empty = full color
}

export const MOSAIC_PALETTES: readonly MosaicPaletteDef[] = [
  { id: 'full-color', labelAr: 'الألوان الأصلية', labelEn: 'Full Color', colors: [] },
  {
    id: 'pico8-16',
    labelAr: 'بيكسل PICO-8 (16)',
    labelEn: 'PICO-8 (16)',
    colors: ['#000000', '#1D2B53', '#7E2553', '#008751', '#AB5236', '#5F574F', '#C2C3C7', '#FFF1E8', '#FF004D', '#FFA300', '#FFEC27', '#00E436', '#29ADFF', '#83769C', '#FF77A8', '#FFCCAA'],
  },
  {
    id: 'gameboy-4',
    labelAr: 'جيم بوي (4)',
    labelEn: 'GameBoy (4)',
    colors: ['#0F380F', '#306230', '#8BAC0F', '#9BBC0F'],
  },
  {
    id: 'pastel-12',
    labelAr: 'باستيل ناعم (12)',
    labelEn: 'Pastel (12)',
    colors: ['#FFFFFF', '#FDE2E4', '#FAD2E1', '#E2ECE9', '#BEE1E6', '#DFE7FD', '#CDDAFD', '#FFF1C9', '#FCD5CE', '#B8E0D2', '#957DAD', '#5E548E'],
  },
  {
    id: 'cyberpunk-8',
    labelAr: 'سايبربانك (8)',
    labelEn: 'Cyberpunk (8)',
    colors: ['#090A1A', '#1B1464', '#6F0DC0', '#E541C9', '#FF2A85', '#00F5D4', '#38BDF8', '#FDE047'],
  },
  {
    id: 'retro-arcade-12',
    labelAr: 'أركيد كلاسيك (12)',
    labelEn: 'Retro Arcade (12)',
    colors: ['#1A1C2C', '#5D275D', '#B13E53', '#EF7D57', '#FFCD75', '#A7F070', '#38B764', '#257179', '#29366F', '#3B5DC9', '#41A6F6', '#F4F4F4'],
  },
  {
    id: 'terracotta-8',
    labelAr: 'فسيفساء طينية (8)',
    labelEn: 'Terracotta (8)',
    colors: ['#3D261C', '#6F3A26', '#A45232', '#CE7B4C', '#E6B89C', '#F4E4D4', '#4A6B69', '#2B3A42'],
  },
  {
    id: 'monochrome-6',
    labelAr: 'أحادي اللون (6)',
    labelEn: 'Monochrome (6)',
    colors: ['#0A0A0A', '#2E2E33', '#5C5C66', '#9494A0', '#CBCBD4', '#F8F8FA'],
  },
] as const;

export interface MosaicGridData {
  cols: number;
  rows: number;
  pixels: string[]; // hex strings length cols * rows
  colorUsage: Array<{ hex: string; count: number; percent: number }>;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`.toUpperCase();
}

function findNearestColor(
  r: number,
  g: number,
  b: number,
  paletteRgb: Array<{ hex: string; rgb: [number, number, number] }>
): { hex: string; rgb: [number, number, number] } {
  let best = paletteRgb[0];
  let bestDist = Infinity;
  for (const p of paletteRgb) {
    const dr = r - p.rgb[0];
    const dg = g - p.rgb[1];
    const db = b - p.rgb[2];
    const d = dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function extractMosaicGrid(
  img: HTMLImageElement,
  options: { pixelSize: number; paletteId: MosaicPaletteId; dithering: boolean }
): MosaicGridData {
  const natW = img.naturalWidth || 400;
  const natH = img.naturalHeight || 400;
  const cell = Math.max(4, Math.min(64, Math.round(options.pixelSize)));
  const cols = Math.max(8, Math.min(120, Math.round(natW / cell)));
  const rows = Math.max(8, Math.min(120, Math.round((natH / natW) * cols)));

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sctx = sampleCanvas.getContext('2d')!;
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(img, 0, 0, cols, rows);
  const raw = sctx.getImageData(0, 0, cols, rows).data;

  const paletteDef = MOSAIC_PALETTES.find((p) => p.id === options.paletteId) ?? MOSAIC_PALETTES[0];
  const usePalette = paletteDef.colors.length > 0;
  const paletteRgb = paletteDef.colors.map((hex) => ({
    hex: hex.toUpperCase(),
    rgb: hexToRgb(hex),
  }));

  const work = new Float32Array(cols * rows * 3);
  for (let i = 0; i < cols * rows; i++) {
    work[i * 3] = raw[i * 4];
    work[i * 3 + 1] = raw[i * 4 + 1];
    work[i * 3 + 2] = raw[i * 4 + 2];
  }

  const pixels: string[] = new Array(cols * rows);
  const usageMap = new Map<string, number>();

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      const r = work[idx * 3];
      const g = work[idx * 3 + 1];
      const b = work[idx * 3 + 2];

      let chosenHex: string;
      let chosenRgb: [number, number, number];

      if (usePalette) {
        const match = findNearestColor(r, g, b, paletteRgb);
        chosenHex = match.hex;
        chosenRgb = match.rgb;
      } else {
        // Gentle quantization to 16 steps for crisp mosaic feel
        const qr = Math.max(0, Math.min(255, Math.round(r / 8) * 8));
        const qg = Math.max(0, Math.min(255, Math.round(g / 8) * 8));
        const qb = Math.max(0, Math.min(255, Math.round(b / 8) * 8));
        chosenRgb = [qr, qg, qb];
        chosenHex = rgbToHex(qr, qg, qb);
      }

      pixels[idx] = chosenHex;
      usageMap.set(chosenHex, (usageMap.get(chosenHex) ?? 0) + 1);

      if (options.dithering && usePalette) {
        const er = r - chosenRgb[0];
        const eg = g - chosenRgb[1];
        const eb = b - chosenRgb[2];
        const spread = (nx: number, ny: number, factor: number) => {
          if (nx < 0 || nx >= cols || ny >= rows) return;
          const nIdx = (ny * cols + nx) * 3;
          work[nIdx] += er * factor;
          work[nIdx + 1] += eg * factor;
          work[nIdx + 2] += eb * factor;
        };
        spread(x + 1, y, 7 / 16);
        spread(x - 1, y + 1, 3 / 16);
        spread(x, y + 1, 5 / 16);
        spread(x + 1, y + 1, 1 / 16);
      }
    }
  }

  const total = cols * rows;
  const colorUsage = Array.from(usageMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([hex, count]) => ({
      hex,
      count,
      percent: Number(((count / total) * 100).toFixed(1)),
    }));

  return { cols, rows, pixels, colorUsage };
}

export function renderMosaicToCanvas(
  canvas: HTMLCanvasElement,
  grid: MosaicGridData,
  tileStyle: MosaicTileStyle,
  groutColor: string,
  tilePx = 20
): void {
  const width = grid.cols * tilePx;
  const height = grid.rows * tilePx;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = tileStyle === 'square' ? '#000000' : groutColor;
  ctx.fillRect(0, 0, width, height);

  const gap = tileStyle === 'ceramic-grout' ? Math.max(1.5, tilePx * 0.14) : tileStyle === 'rounded-tile' ? Math.max(1, tilePx * 0.08) : 0;

  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const hex = grid.pixels[y * grid.cols + x];
      const px = x * tilePx;
      const py = y * tilePx;
      ctx.fillStyle = hex;

      if (tileStyle === 'circle-beads') {
        ctx.beginPath();
        ctx.arc(px + tilePx / 2, py + tilePx / 2, tilePx * 0.43, 0, Math.PI * 2);
        ctx.fill();
        // Tiny bead hole highlight
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(px + tilePx * 0.42, py + tilePx * 0.38, tilePx * 0.11, 0, Math.PI * 2);
        ctx.fill();
      } else if (tileStyle === 'diamond') {
        const cx = px + tilePx / 2;
        const cy = py + tilePx / 2;
        const r = tilePx * 0.48;
        ctx.beginPath();
        ctx.moveTo(cx, cy - r);
        ctx.lineTo(cx + r, cy);
        ctx.lineTo(cx, cy + r);
        ctx.lineTo(cx - r, cy);
        ctx.closePath();
        ctx.fill();
      } else if (tileStyle === 'rounded-tile' || tileStyle === 'ceramic-grout') {
        const rad = tileStyle === 'ceramic-grout' ? tilePx * 0.14 : tilePx * 0.24;
        ctx.beginPath();
        ctx.roundRect(px + gap / 2, py + gap / 2, tilePx - gap, tilePx - gap, rad);
        ctx.fill();
      } else {
        ctx.fillRect(px, py, tilePx, tilePx);
      }
    }
  }
}

export function buildMosaicSvg(
  grid: MosaicGridData,
  tileStyle: MosaicTileStyle,
  groutColor: string,
  tilePx = 16
): string {
  const width = grid.cols * tilePx;
  const height = grid.rows * tilePx;
  const gap = tileStyle === 'ceramic-grout' ? Number((tilePx * 0.14).toFixed(2)) : tileStyle === 'rounded-tile' ? Number((tilePx * 0.08).toFixed(2)) : 0;
  const shapes: string[] = [];

  for (let y = 0; y < grid.rows; y++) {
    for (let x = 0; x < grid.cols; x++) {
      const hex = grid.pixels[y * grid.cols + x];
      const px = x * tilePx;
      const py = y * tilePx;

      if (tileStyle === 'circle-beads') {
        const cx = (px + tilePx / 2).toFixed(1);
        const cy = (py + tilePx / 2).toFixed(1);
        const r = (tilePx * 0.43).toFixed(2);
        shapes.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${hex}"/>`);
      } else if (tileStyle === 'diamond') {
        const cx = px + tilePx / 2;
        const cy = py + tilePx / 2;
        const r = tilePx * 0.48;
        shapes.push(`<polygon points="${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}" fill="${hex}"/>`);
      } else if (tileStyle === 'rounded-tile' || tileStyle === 'ceramic-grout') {
        const rx = tileStyle === 'ceramic-grout' ? (tilePx * 0.14).toFixed(2) : (tilePx * 0.24).toFixed(2);
        const size = (tilePx - gap).toFixed(2);
        shapes.push(`<rect x="${(px + gap / 2).toFixed(2)}" y="${(py + gap / 2).toFixed(2)}" width="${size}" height="${size}" rx="${rx}" fill="${hex}"/>`);
      } else {
        shapes.push(`<rect x="${px}" y="${py}" width="${tilePx}" height="${tilePx}" fill="${hex}"/>`);
      }
    }
  }

  const bg = tileStyle === 'square' ? '' : `<rect width="${width}" height="${height}" fill="${groutColor}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="${tileStyle === 'square' ? 'crispEdges' : 'geometricPrecision'}">${bg}${shapes.join('')}</svg>`;
}
