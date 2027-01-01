import assert from 'node:assert/strict';
import {
  applyDenoiseFirstFilter,
  applyTextDocumentPreprocess,
  buildFeatherWeightMap,
  buildOverlappingTilePlan,
  chooseAdaptiveTileSize,
  computeTargetDimensions,
  detectSkinRegionHeuristic,
} from '../src/lib/upscalerPro/tilingMath.ts';

// 1. Adaptive tile size
assert.equal(chooseAdaptiveTileSize(512, 512, 2, false), 64, 'Low memory should use 64px tiles');
assert.equal(chooseAdaptiveTileSize(512, 512, 8, true), 192, 'High memory WebGPU should use 192px tiles');
assert.equal(chooseAdaptiveTileSize(3000, 2000, 8, false), 96, 'Huge CPU image should step down to 96px tiles');

// 2. Overlapping tile plan covers every pixel with zero gaps
{
  const w = 310;
  const h = 250;
  const tiles = buildOverlappingTilePlan(w, h, 128, 16);
  assert.ok(tiles.length >= 4, 'Expected multiple tiles');
  const hit = new Uint8Array(w * h);
  for (const t of tiles) {
    assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.w <= w && t.y + t.h <= h, 'Tile out of bounds');
    for (let y = t.y; y < t.y + t.h; y++) {
      for (let x = t.x; x < t.x + t.w; x++) {
        hit[y * w + x]++;
      }
    }
  }
  let uncovered = 0;
  for (let i = 0; i < hit.length; i++) {
    if (hit[i] === 0) uncovered++;
  }
  assert.equal(uncovered, 0, 'Every pixel must be covered by at least one tile');
}

// 3. Feather weight map preserves outer borders at 1.0 and ramps smoothly on inner seams
{
  const w = 64;
  const h = 64;
  const weights = buildFeatherWeightMap(w, h, 16, {
    isLeft: true,
    isRight: false,
    isTop: true,
    isBottom: false,
  });
  assert.equal(weights[0], 1, 'Outer top-left corner stays at 1.0');
  assert.ok(weights[w - 1] < 0.1, 'Inner right seam tapers down');
  assert.ok(weights[(h - 1) * w] < 0.1, 'Inner bottom seam tapers down');
  assert.ok(weights[Math.floor(h / 2) * w + 10] === 1, 'Interior safe region stays at 1.0');
}

// 4. Target dimensions & 16 MP memory guard
{
  const d2 = computeTargetDimensions(1000, 500, '2x');
  assert.equal(d2.width, 2000);
  assert.equal(d2.height, 1000);
  assert.equal(d2.exceeds16Mp, false);

  const d3 = computeTargetDimensions(1000, 500, '3x');
  assert.equal(d3.width, 3000);
  assert.equal(d3.height, 1500);

  const d4 = computeTargetDimensions(1200, 1200, '4x');
  assert.equal(d4.width, 4800);
  assert.equal(d4.height, 4800);
  assert.equal(d4.exceeds16Mp, true, '4800x4800 = 23 MP must trigger memory guard');

  const d4k = computeTargetDimensions(1920, 1080, 'custom', 3840);
  assert.equal(d4k.width, 3840);
  assert.equal(d4k.height, 2160);
}

// 5. Denoise-first suppresses isolated JPEG-style spike while keeping alpha
{
  const w = 5;
  const h = 5;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    src[i * 4] = 100;
    src[i * 4 + 1] = 100;
    src[i * 4 + 2] = 100;
    src[i * 4 + 3] = 211;
  }
  const mid = (2 * w + 2) * 4;
  src[mid] = 128;
  src[mid + 1] = 128;
  src[mid + 2] = 128;
  const out = applyDenoiseFirstFilter(src, w, h, 0.9);
  assert.ok(out[mid] < 128 && out[mid] >= 100, 'Denoise should smooth minor spike toward neighbors');
  assert.equal(out[mid + 3], 211, 'Alpha must be preserved');
}

// 6. Text/document binarize-aware preprocess increases ink/paper separation
{
  const w = 8;
  const h = 8;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const v = x === 4 ? 70 : 210;
      src[idx] = v;
      src[idx + 1] = v;
      src[idx + 2] = v;
      src[idx + 3] = 255;
    }
  }
  const out = applyTextDocumentPreprocess(src, w, h);
  const paper = out[0];
  const ink = out[4 * 4];
  assert.ok(paper > 210, `Paper should brighten toward white (got ${paper})`);
  assert.ok(ink < 70, `Ink should darken toward black (got ${ink})`);
}

// 7. Face skin-region heuristic detects painted warm skin cluster
{
  const w = 120;
  const h = 120;
  const rgba = new Uint8ClampedArray(w * h * 4);
  rgba.fill(30);
  for (let y = 10; y < 40; y++) {
    for (let x = 40; x < 75; x++) {
      const idx = (y * w + x) * 4;
      rgba[idx] = 210;
      rgba[idx + 1] = 155;
      rgba[idx + 2] = 125;
      rgba[idx + 3] = 255;
    }
  }
  const box = detectSkinRegionHeuristic(rgba, w, h);
  assert.equal(box.detected, true, 'Should detect synthetic warm skin region');
  assert.ok(box.y < 30 && box.x < 60 && box.x + box.w > 50, 'Crop should enclose skin cluster');
}

console.log('upscalerPro unit tests passed (7/7)');
