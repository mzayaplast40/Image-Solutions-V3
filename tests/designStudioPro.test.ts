import assert from 'node:assert/strict';
import { DEFAULT_CANVAS_BACKGROUND } from '../src/lib/designStudio.ts';
import type { CanvasElement } from '../src/lib/transformMath.ts';
import { exportDocumentToSvg } from '../src/lib/designStudioPro/renderer.ts';
import {
  alignSelectedLayers,
  applyBrandToDocument,
  computeSmartSnap,
  distributeSelectedLayers,
  extractPaletteFromRgba,
  magicResizeDocument,
  migrateLegacyElementsToStudio,
  reorderLayerByDrag,
  validateAndMigrateDocument,
} from '../src/lib/designStudioPro/studioMath.ts';
import {
  DEFAULT_BRAND_KIT,
  DEFAULT_LAYER_MASK,
  MAGIC_RESIZE_PRESETS,
  type StudioDocument,
  type StudioShapeLayer,
  type StudioTextLayer,
} from '../src/lib/designStudioPro/types.ts';

function makeSampleDoc(): StudioDocument {
  const shape1: StudioShapeLayer = {
    id: 'l-1',
    name: 'Rect 1',
    type: 'shape',
    shapeKind: 'rect',
    x: 40,
    y: 40,
    width: 120,
    height: 80,
    rotation: 0,
    flipH: false,
    flipV: false,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    mask: { ...DEFAULT_LAYER_MASK },
    zIndex: 0,
    parentId: null,
    fillColor: '#112233',
    strokeColor: '#445566',
    strokeWidth: 2,
    cornerRadius: 8,
  };
  const shape2: StudioShapeLayer = {
    ...shape1,
    id: 'l-2',
    name: 'Rect 2',
    x: 180,
    y: 40,
    zIndex: 1,
  };
  const shape3: StudioShapeLayer = {
    ...shape1,
    id: 'l-3',
    name: 'Rect 3',
    x: 600,
    y: 40,
    zIndex: 2,
  };
  const textLayer: StudioTextLayer = {
    id: 't-1',
    name: 'Headline',
    type: 'text',
    text: 'عرض خاص <2026> & أكثر',
    fontFamily: 'IBM Plex Sans Arabic',
    fontSize: 64,
    fontWeight: 700,
    color: '#ffffff',
    bgColor: null,
    strokeColor: '#000000',
    strokeWidth: 0,
    shadow: false,
    textAlign: 'right',
    direction: 'auto',
    lineHeight: 1.25,
    letterSpacing: 0,
    x: 80,
    y: 220,
    width: 400,
    height: 120,
    rotation: 0,
    flipH: false,
    flipV: false,
    opacity: 1,
    visible: true,
    locked: false,
    blendMode: 'source-over',
    mask: { ...DEFAULT_LAYER_MASK },
    zIndex: 3,
    parentId: null,
  };

  return {
    schemaVersion: 2,
    id: 'doc-test',
    title: 'Test Design',
    width: 1080,
    height: 1080,
    background: { ...DEFAULT_CANVAS_BACKGROUND },
    layers: [shape1, shape2, shape3, textLayer],
    updatedAt: 1700000000000,
  };
}

let passed = 0;
function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test('migrateLegacyElementsToStudio preserves elements and assigns studio defaults', () => {
  const legacy: CanvasElement[] = [
    {
      id: 'el-text',
      type: 'text',
      nameAr: 'عنوان',
      nameEn: 'Headline',
      x: 100,
      y: 120,
      width: 300,
      height: 80,
      rotation: 0,
      flipH: false,
      flipV: false,
      aspectLocked: false,
      zIndex: 1,
      groupId: null,
      locked: false,
      visible: true,
      opacity: 0.9,
      text: 'مرحبا بالعالم',
      fontFamily: 'IBM Plex Sans Arabic',
      fontSize: 48,
      color: '#ffffff',
      bold: true,
      shadow: false,
      bgColor: null,
    },
    {
      id: 'el-sticker',
      type: 'sticker',
      stickerKind: 'badge-new',
      nameAr: 'ملصق',
      nameEn: 'Sticker',
      x: 200,
      y: 300,
      width: 140,
      height: 140,
      rotation: 15,
      flipH: false,
      flipV: false,
      aspectLocked: true,
      zIndex: 2,
      groupId: null,
      locked: false,
      visible: true,
      opacity: 1,
      primaryColor: '#ff5500',
      accentColor: '#ffffff',
      label: 'NEW',
    },
  ];

  const doc = migrateLegacyElementsToStudio(legacy, 1080, 1080, DEFAULT_CANVAS_BACKGROUND, 'Legacy');
  assert.equal(doc.schemaVersion, 2);
  assert.equal(doc.layers.length, 2);
  assert.equal(doc.layers[0].type, 'text');
  assert.equal(doc.layers[1].type, 'sticker');
  assert.equal(doc.layers[0].blendMode, 'source-over');
  assert.equal(doc.layers[0].opacity, 0.9);
  assert.equal(doc.layers[1].rotation, 15);
});

test('validateAndMigrateDocument validates v2 and rejects invalid input', () => {
  const sample = makeSampleDoc();
  const validated = validateAndMigrateDocument(sample);
  assert.ok(validated);
  assert.equal(validated.schemaVersion, 2);
  assert.equal(validated.layers.length, 4);

  assert.equal(validateAndMigrateDocument(null), null);
  assert.equal(validateAndMigrateDocument('bad-data'), null);
  assert.equal(validateAndMigrateDocument({}), null);
});

test('reorderLayerByDrag reorders layer above and below target', () => {
  const doc = makeSampleDoc();
  const movedAbove = reorderLayerByDrag(doc.layers, 'l-1', 't-1', 'above');
  assert.equal(movedAbove[movedAbove.length - 1].id, 'l-1');

  const movedBelow = reorderLayerByDrag(doc.layers, 't-1', 'l-1', 'below');
  assert.equal(movedBelow[0].id, 't-1');
});

test('computeSmartSnap snaps moving layer to canvas center with guides', () => {
  const doc = makeSampleDoc();
  const moving = { x: 483, y: 497, width: 120, height: 80 };
  const result = computeSmartSnap(moving, [], doc.width, doc.height, 8);
  assert.equal(result.x, 480);
  assert.equal(result.y, 500);
  assert.ok(result.guides.some((g) => g.axis === 'x' && g.position === 540));
  assert.ok(result.guides.some((g) => g.axis === 'y' && g.position === 540));
});

test('alignSelectedLayers and distributeSelectedLayers space 3 layers evenly', () => {
  const doc = makeSampleDoc();
  const selectedIds = ['l-1', 'l-2', 'l-3'];
  const aligned = alignSelectedLayers(doc.layers, selectedIds, 'center-h', doc.width, doc.height);
  const centers = selectedIds.map((id) => {
    const layer = aligned.find((l) => l.id === id);
    assert.ok(layer);
    return layer.x + layer.width / 2;
  });
  assert.equal(centers[0], centers[1]);
  assert.equal(centers[1], centers[2]);

  const distributed = distributeSelectedLayers(doc.layers, selectedIds, 'horizontal');
  const d1 = distributed.find((l) => l.id === 'l-1');
  const d2 = distributed.find((l) => l.id === 'l-2');
  const d3 = distributed.find((l) => l.id === 'l-3');
  assert.ok(d1 && d2 && d3);
  const gap1 = d2.x - (d1.x + d1.width);
  const gap2 = d3.x - (d2.x + d2.width);
  assert.ok(Math.abs(gap1 - gap2) <= 1);
});

test('magicResizeDocument resizes to ig-story, re-fits text, and mirrors RTL', () => {
  const doc = makeSampleDoc();
  const preset = MAGIC_RESIZE_PRESETS.find((p) => p.id === 'ig-story');
  assert.ok(preset);

  const nonMirrored = magicResizeDocument(doc, preset, false);
  assert.equal(nonMirrored.width, preset.width);
  assert.equal(nonMirrored.height, preset.height);

  const mirrored = magicResizeDocument(doc, preset, true);
  const tOrig = nonMirrored.layers.find((l) => l.id === 't-1') as StudioTextLayer;
  const tMir = mirrored.layers.find((l) => l.id === 't-1') as StudioTextLayer;
  assert.ok(tOrig && tMir);
  const origCenter = tOrig.x + tOrig.width / 2;
  const mirCenter = tMir.x + tMir.width / 2;
  assert.ok(Math.abs(origCenter + mirCenter - preset.width) <= 2);
  assert.equal(tMir.textAlign, 'left');
  assert.equal(tMir.direction, 'rtl');
  assert.ok(tMir.fontSize >= 14);
});

test('extractPaletteFromRgba returns dominant hex color', () => {
  const pixels = new Uint8ClampedArray(4 * 4 * 4);
  for (let i = 0; i < 16; i += 1) {
    pixels[i * 4] = 220;
    pixels[i * 4 + 1] = 40;
    pixels[i * 4 + 2] = 60;
    pixels[i * 4 + 3] = 255;
  }
  const palette = extractPaletteFromRgba(pixels, 4, 4);
  assert.ok(palette.length >= 1);
  assert.match(palette[0], /^#[0-9A-F]{6}$/);
});

test('applyBrandToDocument applies brand palette and primary font', () => {
  const doc = makeSampleDoc();
  const brand = {
    ...DEFAULT_BRAND_KIT,
    palette: ['#AA00FF', '#00CC88', '#111111'],
    primaryFont: 'Cairo',
  };
  const styled = applyBrandToDocument(doc, brand);
  const textLayer = styled.layers.find((l) => l.id === 't-1') as StudioTextLayer;
  const shapeLayer = styled.layers.find((l) => l.id === 'l-1') as StudioShapeLayer;
  assert.equal(textLayer.fontFamily, 'Cairo');
  assert.ok(brand.palette.includes(shapeLayer.fillColor));
});

test('exportDocumentToSvg outputs valid SVG with XML-escaped text', () => {
  const doc = makeSampleDoc();
  const svg = exportDocumentToSvg(doc);
  assert.ok(svg.startsWith('<?xml') || svg.startsWith('<svg'));
  assert.ok(svg.includes('<svg'));
  assert.ok(svg.includes('viewBox="0 0 1080 1080"'));
  assert.ok(svg.includes('&lt;2026&gt;'));
  assert.ok(svg.includes('&amp;'));
  assert.ok(!svg.includes('<2026>'));
});

console.log(`ALL ${passed} DESIGN STUDIO PRO TESTS PASSED`);
