import { DEFAULT_BG_REMOVER_SETTINGS, segmentForegroundMask } from '../aiBgRemoverEngine.ts';
import type {
  CameraKeyframe,
  CameraPose,
  DepthRefineOptions,
  EasingMode,
  MotionOptions,
} from './parallaxTypes.ts';

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function hexToRgbNorm(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [0.78, 0.82, 0.99];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// ---------------------------------------------------------------------------
// Manual / Fallback Depth Map Generators (Float32Array [0..1], 1 = near)
// ---------------------------------------------------------------------------

export function generateGradientDepth(
  width: number,
  height: number,
  kind: 'linear' | 'radial' | 'vertical'
): Float32Array {
  const out = new Float32Array(width * height);
  const denomX = Math.max(1, width - 1);
  const denomY = Math.max(1, height - 1);

  for (let y = 0; y < height; y++) {
    const ny = y / denomY;
    for (let x = 0; x < width; x++) {
      const nx = x / denomX;
      let d = 0.5;
      if (kind === 'vertical') {
        // Bottom foreground is near (1), top sky is far (0)
        d = clamp(Math.pow(ny, 0.9), 0, 1);
      } else if (kind === 'linear') {
        d = clamp(nx * 0.72 + ny * 0.28, 0, 1);
      } else {
        const dx = (nx - 0.5) * 1.6;
        const dy = (ny - 0.46) * 1.6;
        d = clamp(1 - Math.sqrt(dx * dx + dy * dy) * 0.78, 0, 1);
      }
      out[y * width + x] = d;
    }
  }
  return out;
}

/**
 * Builds a smooth foreground/background depth map by calling the existing
 * read-only `segmentForegroundMask` engine from `aiBgRemoverEngine.ts`.
 */
export function generateSubjectMaskDepth(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Float32Array {
  const seg = segmentForegroundMask(rgba, width, height, {
    ...DEFAULT_BG_REMOVER_SETTINGS,
    sensitivity: 46,
    edgeSmoothness: 3,
    subjectFocus: 56,
  });

  const out = new Float32Array(width * height);
  const denomY = Math.max(1, height - 1);

  for (let y = 0; y < height; y++) {
    const groundPrior = clamp((y / denomY) * 0.36, 0, 0.36);
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const fg = seg.alpha[idx] / 255;
      // Foreground subject pops close (0.68..0.98); background recedes with slight ground ramp
      out[idx] = clamp(fg * 0.8 + (1 - fg) * groundPrior + (fg > 0.2 ? 0.14 : 0), 0, 1);
    }
  }
  return out;
}

export function applyDepthBrushStroke(
  depth: Float32Array,
  width: number,
  height: number,
  cxNorm: number,
  cyNorm: number,
  radiusNorm: number,
  target: 'near' | 'far',
  strength = 0.28
): void {
  const cx = cxNorm * width;
  const cy = cyNorm * height;
  const rPx = Math.max(4, radiusNorm * Math.min(width, height));
  const x0 = Math.max(0, Math.floor(cx - rPx));
  const x1 = Math.min(width - 1, Math.ceil(cx + rPx));
  const y0 = Math.max(0, Math.floor(cy - rPx));
  const y1 = Math.min(height - 1, Math.ceil(cy + rPx));
  const goal = target === 'near' ? 1 : 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist >= rPx) continue;
      const falloff = Math.pow(1 - dist / rPx, 1.5) * strength;
      const idx = y * width + x;
      depth[idx] = clamp(depth[idx] + (goal - depth[idx]) * falloff, 0, 1);
    }
  }
}

// ---------------------------------------------------------------------------
// Edge-Aware Bilateral Filtering & Levels Refinement
// ---------------------------------------------------------------------------

export function bilateralFilterDepth(
  depth: Float32Array,
  guideLuma: Float32Array,
  width: number,
  height: number,
  radius: number,
  edgeSigma: number
): Float32Array {
  const r = Math.max(0, Math.min(4, Math.round(radius)));
  if (r === 0) return new Float32Array(depth);

  const out = new Float32Array(width * height);
  const spatialDenom = 2 * Math.max(0.8, r * 0.65) ** 2;
  const rangeDenom = 2 * Math.max(0.02, edgeSigma) ** 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const centerIdx = y * width + x;
      const centerLuma = guideLuma[centerIdx];
      let wSum = 0;
      let vSum = 0;

      for (let dy = -r; dy <= r; dy++) {
        const ny = clamp(y + dy, 0, height - 1);
        for (let dx = -r; dx <= r; dx++) {
          const nx = clamp(x + dx, 0, width - 1);
          const nIdx = ny * width + nx;
          const spatial = (dx * dx + dy * dy) / spatialDenom;
          const dl = guideLuma[nIdx] - centerLuma;
          const range = (dl * dl) / rangeDenom;
          const w = Math.exp(-(spatial + range));
          wSum += w;
          vSum += depth[nIdx] * w;
        }
      }
      out[centerIdx] = wSum > 0 ? vSum / wSum : depth[centerIdx];
    }
  }
  return out;
}

export function extractNormalizedLuma(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const n = width * height;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    out[i] = (0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]) / 255;
  }
  return out;
}

export function refineDepthMap(
  rawDepth: Float32Array,
  guideLuma: Float32Array,
  width: number,
  height: number,
  opts: DepthRefineOptions
): Float32Array {
  const filtered =
    opts.bilateralRadius > 0
      ? bilateralFilterDepth(rawDepth, guideLuma, width, height, opts.bilateralRadius, opts.edgeSigma)
      : new Float32Array(rawDepth);

  const far = clamp(opts.farClip, 0, 0.9);
  const near = clamp(opts.nearClip, far + 0.05, 1.0);
  const span = Math.max(0.05, near - far);
  const gammaInv = 1 / clamp(opts.gamma, 0.35, 2.6);
  const contrast = clamp(opts.contrast, 0.25, 2.8);

  for (let i = 0; i < filtered.length; i++) {
    let v = filtered[i];
    if (opts.invert) v = 1 - v;
    v = clamp((v - far) / span, 0, 1);
    v = Math.pow(v, gammaInv);
    v = clamp((v - 0.5) * contrast + 0.5, 0, 1);
    filtered[i] = v;
  }
  return filtered;
}

export function depthToGrayscaleRgba(depth: Float32Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(depth.length * 4);
  for (let i = 0; i < depth.length; i++) {
    const g = Math.round(clamp(depth[i], 0, 1) * 255);
    const p = i * 4;
    out[p] = g;
    out[p + 1] = g;
    out[p + 2] = g;
    out[p + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Disocclusion Background Inpainting (Depth-Dilated Push-Pull Fill)
// ---------------------------------------------------------------------------

/**
 * Replaces foreground pixels with propagated background colors from deeper neighbors
 * so moving the virtual camera exposes realistic filled backdrop instead of stretched smears.
 */
export function generateInpaintedBackground(
  rgba: Uint8ClampedArray,
  depth: Float32Array,
  width: number,
  height: number
): Uint8ClampedArray {
  const n = width * height;
  const out = new Uint8ClampedArray(rgba);
  const workR = new Float32Array(n);
  const workG = new Float32Array(n);
  const workB = new Float32Array(n);
  const valid = new Uint8Array(n);

  // Estimate foreground split from median/upper quantile depth
  let sumD = 0;
  for (let i = 0; i < n; i++) sumD += depth[i];
  const meanD = sumD / Math.max(1, n);
  const bgThreshold = clamp(meanD + 0.08, 0.25, 0.85);

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    workR[i] = rgba[p];
    workG[i] = rgba[p + 1];
    workB[i] = rgba[p + 2];
    if (depth[i] <= bgThreshold) {
      valid[i] = 1;
    }
  }

  const nextR = new Float32Array(workR);
  const nextG = new Float32Array(workG);
  const nextB = new Float32Array(workB);
  const nextValid = new Uint8Array(valid);

  // Multi-pass dilation from deeper valid pixels into foreground silhouettes
  const passes = Math.min(22, Math.max(8, Math.round(Math.min(width, height) * 0.055)));
  for (let pass = 0; pass < passes; pass++) {
    let filledAny = false;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (valid[idx] === 1) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sw = 0;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (valid[nIdx] === 1) {
              const w = dx === 0 || dy === 0 ? 1.2 : 0.7;
              sr += workR[nIdx] * w;
              sg += workG[nIdx] * w;
              sb += workB[nIdx] * w;
              sw += w;
            }
          }
        }
        if (sw > 0) {
          nextR[idx] = sr / sw;
          nextG[idx] = sg / sw;
          nextB[idx] = sb / sw;
          nextValid[idx] = 1;
          filledAny = true;
        }
      }
    }
    workR.set(nextR);
    workG.set(nextG);
    workB.set(nextB);
    valid.set(nextValid);
    if (!filledAny) break;
  }

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    out[p] = Math.round(clamp(workR[i], 0, 255));
    out[p + 1] = Math.round(clamp(workG[i], 0, 255));
    out[p + 2] = Math.round(clamp(workB[i], 0, 255));
    out[p + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Easing, Motion Presets, Dolly-Zoom (Vertigo), Loop-Perfect & Keyframes
// ---------------------------------------------------------------------------

export function applyEasing(t: number, mode: EasingMode): number {
  const x = clamp(t, 0, 1);
  if (mode === 'ease-in-out') {
    return x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
  }
  if (mode === 'cubic') {
    return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
  }
  if (mode === 'sine') {
    return -(Math.cos(Math.PI * x) - 1) / 2;
  }
  return x;
}

function interpolateKeyframes(keyframes: readonly CameraKeyframe[], tNorm: number): CameraPose {
  if (keyframes.length === 0) {
    return { yaw: 0, pitch: 0, dolly: 0, fov: 44, focusDepth: 0.72 };
  }
  const sorted = [...keyframes].sort((a, b) => a.timeNorm - b.timeNorm);
  if (tNorm <= sorted[0].timeNorm) {
    const k = sorted[0];
    return { yaw: k.yaw, pitch: k.pitch, dolly: k.dolly, fov: k.fov, focusDepth: k.focusDepth };
  }
  const last = sorted[sorted.length - 1];
  if (tNorm >= last.timeNorm) {
    return { yaw: last.yaw, pitch: last.pitch, dolly: last.dolly, fov: last.fov, focusDepth: last.focusDepth };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (tNorm >= a.timeNorm && tNorm <= b.timeNorm) {
      const span = Math.max(1e-5, b.timeNorm - a.timeNorm);
      const u = applyEasing((tNorm - a.timeNorm) / span, 'sine');
      return {
        yaw: a.yaw + (b.yaw - a.yaw) * u,
        pitch: a.pitch + (b.pitch - a.pitch) * u,
        dolly: a.dolly + (b.dolly - a.dolly) * u,
        fov: a.fov + (b.fov - a.fov) * u,
        focusDepth: a.focusDepth + (b.focusDepth - a.focusDepth) * u,
      };
    }
  }
  return { yaw: 0, pitch: 0, dolly: 0, fov: 44, focusDepth: 0.72 };
}

/**
 * Evaluates virtual camera pose at normalized time `tNorm ∈ [0, 1]`.
 * Guarantees exact closed-path continuity (`pose(0) ≈ pose(1)`) when `loopPerfect` is enabled.
 */
export function evaluateCameraAtTime(
  options: MotionOptions,
  tNorm: number,
  baseFocusDepth: number
): CameraPose {
  const t = clamp(tNorm, 0, 1);
  const k = clamp(options.intensity, 0.1, 2.2);
  const angle = t * Math.PI * 2;
  const eased = applyEasing(t, options.easing);
  const pingPong = 0.5 - 0.5 * Math.cos(angle); // 0 -> 1 -> 0 seamlessly

  if (options.preset === 'custom') {
    const pose = interpolateKeyframes(options.keyframes, t);
    return {
      ...pose,
      yaw: pose.yaw * k,
      pitch: pose.pitch * k,
      dolly: pose.dolly * k,
    };
  }

  if (options.preset === 'orbit') {
    return {
      yaw: Math.sin(angle) * 0.65 * k,
      pitch: Math.sin(angle * 2) * 0.14 * k,
      dolly: Math.cos(angle) * 0.16 * k,
      fov: 44,
      focusDepth: baseFocusDepth,
    };
  }

  if (options.preset === 'push-in') {
    const prog = options.loopPerfect ? pingPong : eased;
    return {
      yaw: 0,
      pitch: 0,
      dolly: (prog * 0.85 - 0.25) * k,
      fov: 44 - prog * 6 * k,
      focusDepth: baseFocusDepth,
    };
  }

  if (options.preset === 'pull-out') {
    const prog = options.loopPerfect ? 1 - pingPong : 1 - eased;
    return {
      yaw: 0,
      pitch: 0,
      dolly: (prog * 0.85 - 0.25) * k,
      fov: 44 - prog * 6 * k,
      focusDepth: baseFocusDepth,
    };
  }

  if (options.preset === 'dolly-zoom') {
    // Vertigo effect: push camera forward while widening FOV to keep focal plane scale locked
    const prog = options.loopPerfect ? pingPong : eased;
    const dollyOffset = (prog - 0.5) * 0.82 * k;
    const baseDist = 2.6;
    const curDist = Math.max(1.2, baseDist - dollyOffset * 1.15);
    const baseFovRad = (44 * Math.PI) / 180;
    const halfWidth = Math.tan(baseFovRad / 2) * baseDist;
    const vertigoFovDeg = clamp((2 * Math.atan(halfWidth / curDist) * 180) / Math.PI, 24, 78);

    return {
      yaw: Math.sin(angle) * 0.08 * k,
      pitch: 0,
      dolly: dollyOffset,
      fov: vertigoFovDeg,
      focusDepth: baseFocusDepth,
    };
  }

  if (options.preset === 'handheld') {
    return {
      yaw: (Math.sin(angle) * 0.34 + Math.sin(angle * 3) * 0.09) * k,
      pitch: (Math.cos(angle * 2) * 0.16 + Math.sin(angle * 5) * 0.04) * k,
      dolly: Math.sin(angle) * 0.12 * k,
      fov: 44,
      focusDepth: baseFocusDepth,
    };
  }

  // Wigglegram: discrete 2–4 virtual camera positions ping-ponging briskly
  const views = clamp(Math.round(options.wiggleViews), 2, 4);
  const cycles = options.loopPerfect ? 3 : 2;
  const phase = (t * cycles) % 1;
  const idx = Math.floor(phase * views * 2 - 1e-6);
  const pingIdx = idx < views ? idx : Math.max(0, views * 2 - 1 - idx);
  const normPos = views <= 1 ? 0 : (pingIdx / (views - 1)) * 2 - 1;

  return {
    yaw: normPos * 0.72 * k,
    pitch: Math.abs(normPos) * 0.06 * k,
    dolly: 0.05 * k,
    fov: 43,
    focusDepth: baseFocusDepth,
  };
}

// ---------------------------------------------------------------------------
// Synthetic Multi-Depth Demo Scene (Loads Instantly With Crisp 3D Separation)
// ---------------------------------------------------------------------------

export function generateSyntheticParallaxScene(
  colorCanvas: HTMLCanvasElement
): { depth: Float32Array; width: number; height: number } {
  const W = 640;
  const H = 480;
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const depth = new Float32Array(W * H);

  if (!ctx) return { depth, width: W, height: H };

  // Rich twilight sky gradient (depth 0.05..0.15)
  const sky = ctx.createLinearGradient(0, 0, 0, H * 0.65);
  sky.addColorStop(0, '#0f172a');
  sky.addColorStop(0.45, '#312e81');
  sky.addColorStop(0.82, '#c026d3');
  sky.addColorStop(1, '#fb923c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Glowing sunset orb (depth 0.10)
  const sun = ctx.createRadialGradient(W * 0.62, H * 0.34, 8, W * 0.62, H * 0.34, 118);
  sun.addColorStop(0, '#fef9c3');
  sun.addColorStop(0.28, '#fbbf24');
  sun.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);

  // Initialize sky depth
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      depth[y * W + x] = clamp(0.06 + (y / H) * 0.14, 0, 1);
    }
  }

  const paintMountain = (points: Array<[number, number]>, fill: string, dVal: number) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();

    // Update depth buffer analytically for mountain polygon
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const xi = points[i][0], yi = points[i][1];
          const xj = points[j][0], yj = points[j][1];
          const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-6) + xi;
          if (intersect) inside = !inside;
        }
        if (inside) depth[y * W + x] = Math.max(depth[y * W + x], dVal);
      }
    }
  };

  // Far mountain ridge
  paintMountain(
    [[0, H], [0, 290], [115, 200], [240, 265], [380, 185], [510, 250], [640, 210], [640, H]],
    '#3b0764',
    0.28
  );

  // Mid canyon silhouette
  paintMountain(
    [[0, H], [0, 325], [160, 260], [295, 315], [450, 240], [580, 300], [640, 285], [640, H]],
    '#1e1b4b',
    0.48
  );

  // Foreground reflective terrace
  const ground = ctx.createLinearGradient(0, 345, 0, H);
  ground.addColorStop(0, '#0f172a');
  ground.addColorStop(1, '#020617');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 348, W, H - 348);
  for (let y = 348; y < H; y++) {
    const gd = 0.56 + ((y - 348) / (H - 348)) * 0.28;
    for (let x = 0; x < W; x++) depth[y * W + x] = Math.max(depth[y * W + x], gd);
  }

  // Hero foreground geometric arch / monolith + hovering glowing ring
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(245, 130, 150, 250);
  ctx.strokeStyle = '#2dd4bf';
  ctx.lineWidth = 4;
  ctx.strokeRect(253, 138, 134, 234);

  const portal = ctx.createLinearGradient(255, 140, 385, 370);
  portal.addColorStop(0, '#0ea5e9');
  portal.addColorStop(0.5, '#14b8a6');
  portal.addColorStop(1, '#f59e0b');
  ctx.fillStyle = portal;
  ctx.fillRect(263, 148, 114, 214);

  // Foreground floating sphere (nearest focal hero!)
  const orbX = 320;
  const orbY = 230;
  const orbR = 54;
  const orbGrad = ctx.createRadialGradient(orbX - 18, orbY - 18, 6, orbX, orbY, orbR);
  orbGrad.addColorStop(0, '#f0fdfa');
  orbGrad.addColorStop(0.35, '#2dd4bf');
  orbGrad.addColorStop(0.85, '#0f766e');
  orbGrad.addColorStop(1, '#042f2e');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();

  for (let y = 130; y <= 380; y++) {
    for (let x = 245; x <= 395; x++) {
      depth[y * W + x] = Math.max(depth[y * W + x], 0.72);
    }
  }
  for (let y = orbY - orbR; y <= orbY + orbR; y++) {
    for (let x = orbX - orbR; x <= orbX + orbR; x++) {
      const dist = Math.hypot(x - orbX, y - orbY);
      if (dist <= orbR) {
        const dome = Math.sqrt(Math.max(0, 1 - (dist / orbR) ** 2));
        depth[y * W + x] = 0.84 + dome * 0.16;
      }
    }
  }

  return { depth, width: W, height: H };
}
