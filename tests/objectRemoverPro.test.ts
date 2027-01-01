import assert from 'node:assert/strict';
import {
  applyCloneStampDab,
  blendPatchWithGrainMatch,
  buildPersonMaskFromFaceBox,
  computeContextCropBounds,
  computeFeatheredBlendWeights,
  measureBoundaryNoiseStd,
} from '../src/lib/objectRemoverPro/patchMath.ts';
import { segmentObjectFromPrompts } from '../src/lib/objectRemoverPro/segmentMath.ts';

// 1. Context crop around small mask keeps context padding inside image bounds
{
  const crop = computeContextCropBounds({ minX: 180, minY: 160, maxX: 220, maxY: 200 }, 1000, 800, 0.75, 256);
  assert.ok(crop.x >= 0 && crop.y >= 0);
  assert.ok(crop.x + crop.w <= 1000 && crop.y + crop.h <= 800);
  assert.ok(crop.w >= 256 && crop.h >= 256);
  assert.ok(crop.x < 180 && crop.x + crop.w > 220);
  assert.ok(crop.y < 160 && crop.y + crop.h > 200);
}

// 2. Feathered blend weights keep untouched pixels strictly at 0.0
{
  const w = 64;
  const h = 64;
  const mask = new Uint8Array(w * h);
  for (let y = 26; y <= 36; y++) {
    for (let x = 26; x <= 36; x++) mask[y * w + x] = 255;
  }
  const weights = computeFeatheredBlendWeights(mask, w, h, 2, 4);
  assert.equal(weights[0], 0, 'Corner outside mask must be strictly 0');
  assert.equal(weights[30 * w + 30], 1, 'Mask center must be 1');
}

// 3. Grain-matched patch blend leaves untouched pixels bit-for-bit identical
{
  const w = 40;
  const h = 40;
  const full = new Uint8ClampedArray(w * h * 4);
  const patch = new Uint8ClampedArray(w * h * 4);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    full[p] = 100 + (i % 13);
    full[p + 1] = 120 + (i % 7);
    full[p + 2] = 140 + (i % 5);
    full[p + 3] = 255;
    patch[p] = 200;
    patch[p + 1] = 210;
    patch[p + 2] = 220;
    patch[p + 3] = 255;
  }
  for (let y = 16; y <= 24; y++) {
    for (let x = 16; x <= 24; x++) mask[y * w + x] = 255;
  }
  const blended = blendPatchWithGrainMatch(full, patch, mask, w, h, 1, 3, true, 42);
  // Check untouched corner pixels bit-for-bit
  for (let i = 0; i < 4; i++) {
    assert.equal(blended[i], full[i], `Untouched pixel byte ${i} changed`);
  }
  // Check center replaced toward patch
  const c = (20 * w + 20) * 4;
  assert.ok(blended[c] > 180, `Masked center should blend toward patch (got ${blended[c]})`);
}

// 4. Boundary noise estimator detects added grain
{
  const w = 48;
  const h = 48;
  const noisy = new Uint8ClampedArray(w * h * 4);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const g = ((x + y) % 2 === 0 ? 5 : -5);
      noisy[p] = 120 + g;
      noisy[p + 1] = 120 + g;
      noisy[p + 2] = 120 + g;
      noisy[p + 3] = 255;
      if (x >= 18 && x <= 30 && y >= 18 && y <= 30) mask[y * w + x] = 255;
    }
  }
  const std = measureBoundaryNoiseStd(noisy, mask, w, h);
  assert.ok(std > 1, `Expected measurable grain std (got ${std})`);
}

// 5. Clone-stamp dab copies source pixels smoothly
{
  const w = 32;
  const h = 32;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      rgba[p] = x < 16 ? 250 : 20;
      rgba[p + 1] = 50;
      rgba[p + 2] = 50;
      rgba[p + 3] = 255;
    }
  }
  applyCloneStampDab(rgba, w, h, 24, 16, 6, 16, 5, 0.8, false);
  const dst = (16 * w + 24) * 4;
  assert.equal(rgba[dst], 250, 'Clone dab should copy exact source red channel when heal=false');
}

// 6. Person mask expands face box downward into torso
{
  const mask = buildPersonMaskFromFaceBox({ x: 80, y: 40, width: 40, height: 48 }, 200, 300);
  assert.equal(mask[50 * 200 + 100], 255, 'Head region should be masked');
  assert.equal(mask[140 * 200 + 100], 255, 'Torso region below face should be masked');
  assert.equal(mask[5 * 200 + 5], 0, 'Far background corner must remain unmasked');
}

// 7. Click-to-select segmentation captures red object and respects negative point
{
  const w = 100;
  const h = 100;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const inObj = x >= 30 && x <= 70 && y >= 30 && y <= 70;
      rgba[p] = inObj ? 220 : 40;
      rgba[p + 1] = inObj ? 45 : 130;
      rgba[p + 2] = inObj ? 45 : 210;
      rgba[p + 3] = 255;
    }
  }
  const mask = segmentObjectFromPrompts(rgba, w, h, [
    { x: 50, y: 50, label: 1 },
    { x: 10, y: 10, label: 0 },
  ]);
  assert.equal(mask[50 * w + 50], 255, 'Clicked object center must be selected');
  assert.equal(mask[10 * w + 10], 0, 'Excluded background point must stay 0');
}

console.log('objectRemoverPro unit tests passed (7/7)');
