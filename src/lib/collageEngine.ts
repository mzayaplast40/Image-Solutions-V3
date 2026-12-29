export type CollageLayoutId =
  | 'split-v'
  | 'split-h'
  | 'hero-left-2'
  | 'hero-top-2'
  | 'three-cols'
  | 'grid-2x2'
  | 'bento-4-mag'
  | 'bento-5'
  | 'bento-5-focus'
  | 'bento-6-mosaic'
  | 'bento-7-showcase'
  | 'grid-3x2'
  | 'grid-3x3';

export type CollageLayoutCategory = 'classic' | 'bento';

export interface CollageLayoutDef {
  id: CollageLayoutId;
  nameAr: string;
  nameEn: string;
  slotCount: number;
  category: CollageLayoutCategory;
  isBento12Col?: boolean;
}

export const COLLAGE_LAYOUTS: CollageLayoutDef[] = [
  { id: 'split-v', nameAr: '2 عمودي', nameEn: '2 Columns', slotCount: 2, category: 'classic' },
  { id: 'split-h', nameAr: '2 أفقي', nameEn: '2 Rows', slotCount: 2, category: 'classic' },
  { id: 'hero-left-2', nameAr: 'رئيسية + 2', nameEn: 'Hero + 2', slotCount: 3, category: 'classic' },
  { id: 'hero-top-2', nameAr: 'عريضة + 2', nameEn: 'Banner + 2', slotCount: 3, category: 'classic' },
  { id: 'three-cols', nameAr: '3 أعمدة', nameEn: '3 Columns', slotCount: 3, category: 'classic' },
  { id: 'grid-2x2', nameAr: 'شبكة 2×2', nameEn: '2×2 Grid', slotCount: 4, category: 'classic' },
  { id: 'bento-4-mag', nameAr: 'مجلة بنتو 4', nameEn: 'Bento Mag 4', slotCount: 4, category: 'bento', isBento12Col: true },
  { id: 'bento-5', nameAr: 'بنتو 5 صور', nameEn: 'Bento 5', slotCount: 5, category: 'bento', isBento12Col: true },
  { id: 'bento-5-focus', nameAr: 'تركيز بنتو 5', nameEn: 'Bento Focus 5', slotCount: 5, category: 'bento', isBento12Col: true },
  { id: 'bento-6-mosaic', nameAr: 'فسيفساء بنتو 6', nameEn: 'Bento Mosaic 6', slotCount: 6, category: 'bento', isBento12Col: true },
  { id: 'bento-7-showcase', nameAr: 'عرض بنتو 7', nameEn: 'Bento Showcase 7', slotCount: 7, category: 'bento', isBento12Col: true },
  { id: 'grid-3x2', nameAr: 'شبكة 3×2', nameEn: '3×2 Grid', slotCount: 6, category: 'classic' },
  { id: 'grid-3x3', nameAr: 'شبكة 3×3', nameEn: '3×3 Grid', slotCount: 9, category: 'classic' },
];

export interface CollageCellRect {
  index: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CollageSlotItem {
  id: string;
  src: string;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  zoom: number; // 1..3
  panX: number; // -1..1
  panY: number; // -1..1
}

/**
 * Pure normalized layout specification (nx, ny, nw, nh in 0..1) mapped cleanly with exact pixel gaps.
 */
interface NormBox {
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  colSpanWeight?: boolean;
}

function getLayoutNormBoxes(layoutId: CollageLayoutId): NormBox[] {
  switch (layoutId) {
    case 'split-v':
      return [
        { nx: 0, ny: 0, nw: 0.5, nh: 1 },
        { nx: 0.5, ny: 0, nw: 0.5, nh: 1 },
      ];
    case 'split-h':
      return [
        { nx: 0, ny: 0, nw: 1, nh: 0.5 },
        { nx: 0, ny: 0.5, nw: 1, nh: 0.5 },
      ];
    case 'hero-left-2':
      return [
        { nx: 0, ny: 0, nw: 0.58, nh: 1 },
        { nx: 0.58, ny: 0, nw: 0.42, nh: 0.5 },
        { nx: 0.58, ny: 0.5, nw: 0.42, nh: 0.5 },
      ];
    case 'hero-top-2':
      return [
        { nx: 0, ny: 0, nw: 1, nh: 0.56 },
        { nx: 0, ny: 0.56, nw: 0.5, nh: 0.44 },
        { nx: 0.5, ny: 0.56, nw: 0.5, nh: 0.44 },
      ];
    case 'three-cols':
      return [
        { nx: 0, ny: 0, nw: 1 / 3, nh: 1 },
        { nx: 1 / 3, ny: 0, nw: 1 / 3, nh: 1 },
        { nx: 2 / 3, ny: 0, nw: 1 / 3, nh: 1 },
      ];
    case 'grid-2x2':
      return [
        { nx: 0, ny: 0, nw: 0.5, nh: 0.5 },
        { nx: 0.5, ny: 0, nw: 0.5, nh: 0.5 },
        { nx: 0, ny: 0.5, nw: 0.5, nh: 0.5 },
        { nx: 0.5, ny: 0.5, nw: 0.5, nh: 0.5 },
      ];
    case 'bento-4-mag':
      // Asymmetric 12-column Bento Magazine: 7-col tall hero + 5-col top-right + two 2.5-col bottom-right cards
      return [
        { nx: 0, ny: 0, nw: 7 / 12, nh: 1 },
        { nx: 7 / 12, ny: 0, nw: 5 / 12, nh: 0.52 },
        { nx: 7 / 12, ny: 0.52, nw: 2.5 / 12, nh: 0.48 },
        { nx: 9.5 / 12, ny: 0.52, nw: 2.5 / 12, nh: 0.48 },
      ];
    case 'bento-5':
      return [
        { nx: 0, ny: 0, nw: 0.5, nh: 0.56 },
        { nx: 0.5, ny: 0, nw: 0.5, nh: 0.56 },
        { nx: 0, ny: 0.56, nw: 1 / 3, nh: 0.44 },
        { nx: 1 / 3, ny: 0.56, nw: 1 / 3, nh: 0.44 },
        { nx: 2 / 3, ny: 0.56, nw: 1 / 3, nh: 0.44 },
      ];
    case 'bento-5-focus':
      // Asymmetric 12-column Bento Focus: 8-col hero + 4-col side + three 4-col bottom cards
      return [
        { nx: 0, ny: 0, nw: 8 / 12, nh: 0.58 },
        { nx: 8 / 12, ny: 0, nw: 4 / 12, nh: 0.58 },
        { nx: 0, ny: 0.58, nw: 4 / 12, nh: 0.42 },
        { nx: 4 / 12, ny: 0.58, nw: 4 / 12, nh: 0.42 },
        { nx: 8 / 12, ny: 0.58, nw: 4 / 12, nh: 0.42 },
      ];
    case 'bento-6-mosaic':
      // Asymmetric 12-column Bento Mosaic: 6+3+3 top row + 3+6+3 bottom row
      return [
        { nx: 0, ny: 0, nw: 6 / 12, nh: 0.54 },
        { nx: 6 / 12, ny: 0, nw: 3 / 12, nh: 0.54 },
        { nx: 9 / 12, ny: 0, nw: 3 / 12, nh: 0.54 },
        { nx: 0, ny: 0.54, nw: 3 / 12, nh: 0.46 },
        { nx: 3 / 12, ny: 0.54, nw: 6 / 12, nh: 0.46 },
        { nx: 9 / 12, ny: 0.54, nw: 3 / 12, nh: 0.46 },
      ];
    case 'bento-7-showcase':
      // Asymmetric 12-column Bento Showcase: 5-col tall + 4+3 top-right + 7 mid-right + three 4-col bottom cards
      return [
        { nx: 0, ny: 0, nw: 5 / 12, nh: 0.6 },
        { nx: 5 / 12, ny: 0, nw: 4 / 12, nh: 0.3 },
        { nx: 9 / 12, ny: 0, nw: 3 / 12, nh: 0.3 },
        { nx: 5 / 12, ny: 0.3, nw: 7 / 12, nh: 0.3 },
        { nx: 0, ny: 0.6, nw: 4 / 12, nh: 0.4 },
        { nx: 4 / 12, ny: 0.6, nw: 4 / 12, nh: 0.4 },
        { nx: 8 / 12, ny: 0.6, nw: 4 / 12, nh: 0.4 },
      ];
    case 'grid-3x2':
      return [
        { nx: 0, ny: 0, nw: 1 / 3, nh: 0.5 },
        { nx: 1 / 3, ny: 0, nw: 1 / 3, nh: 0.5 },
        { nx: 2 / 3, ny: 0, nw: 1 / 3, nh: 0.5 },
        { nx: 0, ny: 0.5, nw: 1 / 3, nh: 0.5 },
        { nx: 1 / 3, ny: 0.5, nw: 1 / 3, nh: 0.5 },
        { nx: 2 / 3, ny: 0.5, nw: 1 / 3, nh: 0.5 },
      ];
    case 'grid-3x3':
      return [
        { nx: 0, ny: 0, nw: 1 / 3, nh: 1 / 3 },
        { nx: 1 / 3, ny: 0, nw: 1 / 3, nh: 1 / 3 },
        { nx: 2 / 3, ny: 0, nw: 1 / 3, nh: 1 / 3 },
        { nx: 0, ny: 1 / 3, nw: 1 / 3, nh: 1 / 3 },
        { nx: 1 / 3, ny: 1 / 3, nw: 1 / 3, nh: 1 / 3 },
        { nx: 2 / 3, ny: 1 / 3, nw: 1 / 3, nh: 1 / 3 },
        { nx: 0, ny: 2 / 3, nw: 1 / 3, nh: 1 / 3 },
        { nx: 1 / 3, ny: 2 / 3, nw: 1 / 3, nh: 1 / 3 },
        { nx: 2 / 3, ny: 2 / 3, nw: 1 / 3, nh: 1 / 3 },
      ];
  }
}

/**
 * Computes exact non-overlapping cell rectangles inside canvasW × canvasH accounting for outer padding and inner spacing.
 */
export function computeCollageCells(
  layoutId: CollageLayoutId,
  canvasW: number,
  canvasH: number,
  gap: number,
  padding: number
): CollageCellRect[] {
  const safePad = Math.max(0, Math.min(Math.min(canvasW, canvasH) * 0.2, padding));
  const safeGap = Math.max(0, Math.min(80, gap));
  const innerW = Math.max(20, canvasW - safePad * 2);
  const innerH = Math.max(20, canvasH - safePad * 2);

  const boxes = getLayoutNormBoxes(layoutId);
  return boxes.map((b, index) => {
    const leftEdge = b.nx > 0.001 ? safeGap / 2 : 0;
    const rightEdge = b.nx + b.nw < 0.999 ? safeGap / 2 : 0;
    const topEdge = b.ny > 0.001 ? safeGap / 2 : 0;
    const bottomEdge = b.ny + b.nh < 0.999 ? safeGap / 2 : 0;

    const x = Math.round((safePad + b.nx * innerW + leftEdge) * 10) / 10;
    const y = Math.round((safePad + b.ny * innerH + topEdge) * 10) / 10;
    const width = Math.max(8, Math.round((b.nw * innerW - leftEdge - rightEdge) * 10) / 10);
    const height = Math.max(8, Math.round((b.nh * innerH - topEdge - bottomEdge) * 10) / 10);

    return { index, x, y, width, height };
  });
}

/**
 * Calculates destination draw rectangle (object-cover behavior) for placing a photo cleanly inside a cell
 * with interactive zoom (>=1) and normalized pan (-1..1).
 */
export function computeCoverCropDrawRect(
  srcW: number,
  srcH: number,
  cellW: number,
  cellH: number,
  zoom = 1,
  panX = 0,
  panY = 0
): { dx: number; dy: number; dw: number; dh: number } {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeZoom = Math.max(1, Math.min(3, zoom));
  const coverScale = Math.max(cellW / safeSrcW, cellH / safeSrcH) * safeZoom;
  const dw = safeSrcW * coverScale;
  const dh = safeSrcH * coverScale;
  const extraX = Math.max(0, dw - cellW);
  const extraY = Math.max(0, dh - cellH);
  const clampedPanX = Math.max(-1, Math.min(1, panX));
  const clampedPanY = Math.max(-1, Math.min(1, panY));
  const dx = -extraX * ((clampedPanX + 1) / 2);
  const dy = -extraY * ((clampedPanY + 1) / 2);
  return {
    dx: Math.round(dx * 10) / 10,
    dy: Math.round(dy * 10) / 10,
    dw: Math.round(dw * 10) / 10,
    dh: Math.round(dh * 10) / 10,
  };
}

export interface CollageRenderOptions {
  layoutId: CollageLayoutId;
  width: number;
  height: number;
  gap: number;
  padding: number;
  cornerRadius: number;
  bgColor: string;
  bgGradientEnd?: string | null;
  slots: Array<CollageSlotItem | null>;
  loadedImages: Map<string, HTMLImageElement>;
}

export function renderCollageToCanvas(
  opts: CollageRenderOptions,
  targetCanvas?: HTMLCanvasElement
): HTMLCanvasElement {
  const canvas = targetCanvas ?? document.createElement('canvas');
  canvas.width = Math.max(64, Math.round(opts.width));
  canvas.height = Math.max(64, Math.round(opts.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (opts.bgGradientEnd) {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, opts.bgColor);
    grad.addColorStop(1, opts.bgGradientEnd);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = opts.bgColor || '#111116';
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cells = computeCollageCells(opts.layoutId, canvas.width, canvas.height, opts.gap, opts.padding);
  const maxR = Math.max(0, opts.cornerRadius);

  for (const cell of cells) {
    const r = Math.min(maxR, cell.width / 2, cell.height / 2);
    ctx.save();
    ctx.beginPath();
    if (r > 0) {
      ctx.moveTo(cell.x + r, cell.y);
      ctx.lineTo(cell.x + cell.width - r, cell.y);
      ctx.quadraticCurveTo(cell.x + cell.width, cell.y, cell.x + cell.width, cell.y + r);
      ctx.lineTo(cell.x + cell.width, cell.y + cell.height - r);
      ctx.quadraticCurveTo(cell.x + cell.width, cell.y + cell.height, cell.x + cell.width - r, cell.y + cell.height);
      ctx.lineTo(cell.x + r, cell.y + cell.height);
      ctx.quadraticCurveTo(cell.x, cell.y + cell.height, cell.x, cell.y + cell.height - r);
      ctx.lineTo(cell.x, cell.y + r);
      ctx.quadraticCurveTo(cell.x, cell.y, cell.x + r, cell.y);
    } else {
      ctx.rect(cell.x, cell.y, cell.width, cell.height);
    }
    ctx.closePath();
    ctx.clip();

    const slot = opts.slots[cell.index];
    const img = slot ? opts.loadedImages.get(slot.src) : undefined;
    if (slot && img) {
      const rect = computeCoverCropDrawRect(
        slot.naturalWidth || img.naturalWidth,
        slot.naturalHeight || img.naturalHeight,
        cell.width,
        cell.height,
        slot.zoom,
        slot.panX,
        slot.panY
      );
      ctx.drawImage(img, cell.x + rect.dx, cell.y + rect.dy, rect.dw, rect.dh);
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
    }
    ctx.restore();
  }

  return canvas;
}
