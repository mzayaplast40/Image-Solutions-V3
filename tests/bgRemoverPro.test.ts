import assert from 'node:assert/strict';
import {
  buildMaskOnlyImageData,
  computeSubjectFootBounds,
  computeTrimap,
  featherAlphaBuffer,
  harmonizeForegroundRgba,
  refineAlphaGuidedFilter,
  runHairAndEdgePipeline,
  shiftEdgeAlpha,
} from '../src/lib/bgRemoverPro/mattingEngine.ts';
import { DEFAULT_HAIR_REFINE_OPTIONS } from '../src/lib/bgRemoverPro/types.ts';

// 1. Shift edge: dilate grows, erode shrinks
{
  const w = 9;
  const h = 9;
  const alpha = new Uint8ClampedArray(w * h);
  alpha[4 * w + 4] = 255;

  const dilated = shiftEdgeAlpha(alpha, w, h, 1);
  assert.equal(dilated[4 * w + 3], 255);
  assert.equal(dilated[3 * w + 4], 255);
  assert.equal(dilated[0], 0);

  const eroded = shiftEdgeAlpha(dilated, w, h, -1);
  assert.equal(eroded[4 * w + 3], 0);
  assert.equal(eroded[4 * w + 4], 255);
}

// 2. Trimap generates 0, 128, 255 regions
{
  const w = 20;
  const h = 20;
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 5; y < 15; y++) {
    for (let x = 5; x < 15; x++) {
      alpha[y * w + x] = 255;
    }
  }
  const tri = computeTrimap(alpha, w, h, 2);
  assert.equal(tri[0], 0);
  assert.equal(tri[10 * w + 10], 255);
  assert.equal(tri[5 * w + 10], 128);
}

// 3. Guided filter alpha matting preserves bounds and stays clean
{
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const rough = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = x >= 4 && x <= 11 && y >= 4 && y <= 11;
      const i = y * w + x;
      const idx = i * 4;
      rgba[idx] = inside ? 220 : 20;
      rgba[idx + 1] = inside ? 180 : 30;
      rgba[idx + 2] = inside ? 150 : 40;
      rgba[idx + 3] = 255;
      rough[i] = inside ? 255 : 0;
    }
  }
  const refined = refineAlphaGuidedFilter(rgba, rough, w, h, 2, 0.002);
  assert.equal(refined.length, w * h);
  assert.equal(refined[0], 0);
  assert.equal(refined[8 * w + 8], 255);
}

// 4. Feather softens alpha transition
{
  const w = 12;
  const h = 12;
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 6; x < w; x++) alpha[y * w + x] = 255;
  }
  const feathered = featherAlphaBuffer(alpha, w, h, 2);
  assert.ok(feathered[6 * w + 6] > 0 && feathered[6 * w + 6] < 255);
}

// 5. Full hair & edge pipeline
{
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(200);
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 8; x++) alpha[y * w + x] = 255;
  }
  const out = runHairAndEdgePipeline(rgba, alpha, w, h, DEFAULT_HAIR_REFINE_OPTIONS);
  assert.equal(out.alpha.length, w * h);
  assert.equal(out.rgba.length, w * h * 4);
}

// 6. Color harmonization shifts foreground RGB toward backdrop tint & keeps alpha
{
  const rgba = new Uint8ClampedArray([100, 100, 100, 255, 100, 100, 100, 128]);
  const alpha = new Uint8ClampedArray([255, 128]);
  const out = harmonizeForegroundRgba(rgba, alpha, { r: 240, g: 120, b: 60 }, 80);
  assert.ok(out[0] > out[2]);
  assert.equal(out[3], 255);
  assert.equal(out[7], 128);
}

// 7. Subject foot bounds calculation
{
  const w = 20;
  const h = 20;
  const alpha = new Uint8ClampedArray(w * h);
  for (let y = 4; y <= 18; y++) {
    for (let x = 6; x <= 14; x++) alpha[y * w + x] = 255;
  }
  const bounds = computeSubjectFootBounds(alpha, w, h);
  assert.equal(bounds.found, true);
  assert.equal(bounds.minX, 6);
  assert.equal(bounds.maxX, 14);
  assert.equal(bounds.maxY, 18);
  assert.ok(bounds.footCenterX >= 9 && bounds.footCenterX <= 11);
}

// 8. Mask-only ImageData export
if (typeof ImageData !== 'undefined') {
  const mask = buildMaskOnlyImageData(new Uint8ClampedArray([0, 128, 255, 64]), 2, 2);
  assert.equal(mask.data[0], 0);
  assert.equal(mask.data[3], 255);
  assert.equal(mask.data[8], 255);
  assert.equal(mask.data[9], 255);
  assert.equal(mask.data[10], 255);
}

console.log('bgRemoverPro unit tests passed.');
