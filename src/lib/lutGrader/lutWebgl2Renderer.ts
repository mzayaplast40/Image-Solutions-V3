import {
  compileCurves,
  gradeImageDataCpu,
} from './lutColorEngine.ts';
import type {
  FilmGradeSettings,
  HslBandKey,
  ParsedCubeLut,
  ReinhardLabTransfer,
} from './lutTypes.ts';

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uImage;
uniform sampler2D uLutTex;
uniform sampler2D uCurveTex;

uniform vec2 uTexelSize;
uniform vec2 uFullResolution;
uniform vec2 uTileOrigin;
uniform vec2 uTileSpan;

uniform int uHasLut;
uniform int uLutDim;
uniform float uLutSize;
uniform vec3 uLutDomainMin;
uniform vec3 uLutDomainMax;
uniform float uLutIntensity;

uniform float uExposure;
uniform float uContrast;
uniform float uTemperature;
uniform float uTint;
uniform float uSaturation;
uniform float uVibrance;
uniform float uVignette;
uniform float uFilmGrain;
uniform float uGrainSize;
uniform float uHalation;

uniform float uHslHue[6];
uniform float uHslSat[6];
uniform float uHslLum[6];

uniform float uShadowHue;
uniform float uShadowSat;
uniform float uHighlightHue;
uniform float uHighlightSat;
uniform float uSplitBalance;

uniform int uHasLab;
uniform vec3 uLabSrcMean;
uniform vec3 uLabSrcStd;
uniform vec3 uLabDstMean;
uniform vec3 uLabDstStd;
uniform float uLabStrength;

float srgbToLin(float c) {
  return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4);
}
float linToSrgb(float c) {
  float cl = max(0.0, c);
  return cl <= 0.0031308 ? 12.92 * cl : 1.055 * pow(cl, 1.0 / 2.4) - 0.055;
}

vec3 rgbToLab(vec3 c) {
  float r = srgbToLin(c.r);
  float g = srgbToLin(c.g);
  float b = srgbToLin(c.b);
  float x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  float y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  float z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  float fx = x > 0.008856 ? pow(x, 1.0 / 3.0) : (7.787 * x + 16.0 / 116.0);
  float fy = y > 0.008856 ? pow(y, 1.0 / 3.0) : (7.787 * y + 16.0 / 116.0);
  float fz = z > 0.008856 ? pow(z, 1.0 / 3.0) : (7.787 * z + 16.0 / 116.0);
  return vec3(116.0 * fy - 16.0, 500.0 * (fx - fy), 200.0 * (fy - fz));
}

vec3 labToRgb(vec3 lab) {
  float fy = (lab.x + 16.0) / 116.0;
  float fx = lab.y / 500.0 + fy;
  float fz = fy - lab.z / 200.0;
  float tx = fx > 0.206897 ? fx * fx * fx : (fx - 16.0 / 116.0) / 7.787;
  float ty = fy > 0.206897 ? fy * fy * fy : (fy - 16.0 / 116.0) / 7.787;
  float tz = fz > 0.206897 ? fz * fz * fz : (fz - 16.0 / 116.0) / 7.787;
  float x = 0.95047 * tx;
  float y = ty;
  float z = 1.08883 * tz;
  float r = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
  float g = -0.969266 * x + 1.8760108 * y + 0.041556 * z;
  float b = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;
  return clamp(vec3(linToSrgb(r), linToSrgb(g), linToSrgb(b)), 0.0, 1.0);
}

vec3 rgbToHsl(vec3 c) {
  float maxC = max(c.r, max(c.g, c.b));
  float minC = min(c.r, min(c.g, c.b));
  float l = 0.5 * (maxC + minC);
  float d = maxC - minC;
  if (d < 1e-6) return vec3(0.0, 0.0, l);
  float s = l > 0.5 ? d / (2.0 - maxC - minC) : d / (maxC + minC);
  float h = 0.0;
  if (maxC == c.r) h = ((c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0)) / 6.0;
  else if (maxC == c.g) h = ((c.b - c.r) / d + 2.0) / 6.0;
  else h = ((c.r - c.g) / d + 4.0) / 6.0;
  return vec3(h * 360.0, s, l);
}

float hue2rgb(float p, float q, float t) {
  float tt = fract(t);
  if (tt < 1.0 / 6.0) return p + (q - p) * 6.0 * tt;
  if (tt < 0.5) return q;
  if (tt < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - tt) * 6.0;
  return p;
}

vec3 hslToRgb(float hDeg, float s, float l) {
  if (s <= 1e-5) return vec3(l);
  float h = mod(hDeg, 360.0) / 360.0;
  if (h < 0.0) h += 1.0;
  float q = l < 0.5 ? l * (1.0 + s) : l + s - l * s;
  float p = 2.0 * l - q;
  return clamp(vec3(
    hue2rgb(p, q, h + 1.0 / 3.0),
    hue2rgb(p, q, h),
    hue2rgb(p, q, h - 1.0 / 3.0)
  ), 0.0, 1.0);
}

vec3 sampleCurve(vec3 c) {
  float r1 = texture(uCurveTex, vec2(clamp(c.r, 0.0, 1.0), 0.375)).r;
  float g1 = texture(uCurveTex, vec2(clamp(c.g, 0.0, 1.0), 0.625)).g;
  float b1 = texture(uCurveTex, vec2(clamp(c.b, 0.0, 1.0), 0.875)).b;
  float r2 = texture(uCurveTex, vec2(clamp(r1, 0.0, 1.0), 0.125)).r;
  float g2 = texture(uCurveTex, vec2(clamp(g1, 0.0, 1.0), 0.125)).g;
  float b2 = texture(uCurveTex, vec2(clamp(b1, 0.0, 1.0), 0.125)).b;
  return vec3(r2, g2, b2);
}

vec3 sampleLut2DStrip(vec3 rgb) {
  vec3 norm = clamp((rgb - uLutDomainMin) / max(vec3(1e-5), uLutDomainMax - uLutDomainMin), 0.0, 1.0);
  if (uLutDim == 1) {
    float r = texture(uLutTex, vec2(norm.r, 0.5)).r;
    float g = texture(uLutTex, vec2(norm.g, 0.5)).g;
    float b = texture(uLutTex, vec2(norm.b, 0.5)).b;
    return clamp(vec3(r, g, b), 0.0, 1.0);
  }
  float N = uLutSize;
  float maxI = N - 1.0;
  float bPos = norm.b * maxI;
  float b0 = floor(bPos);
  float b1 = min(maxI, b0 + 1.0);
  float fb = bPos - b0;

  float sliceW = N * N;
  float u0 = (b0 * N + norm.r * maxI + 0.5) / sliceW;
  float u1 = (b1 * N + norm.r * maxI + 0.5) / sliceW;
  float v = (norm.g * maxI + 0.5) / N;

  vec3 s0 = texture(uLutTex, vec2(u0, v)).rgb;
  vec3 s1 = texture(uLutTex, vec2(u1, v)).rgb;
  return mix(s0, s1, fb);
}

void main() {
  vec4 srcPx = texture(uImage, vUv);
  vec3 c = srcPx.rgb;

  // 1. Reinhard Lab transfer
  if (uHasLab == 1 && uLabStrength > 0.001) {
    vec3 lab = rgbToLab(c);
    float lScale = clamp(uLabDstStd.x / max(2.0, uLabSrcStd.x), 0.55, 1.65);
    float aScale = clamp(uLabDstStd.y / max(2.0, uLabSrcStd.y), 0.45, 2.0);
    float bScale = clamp(uLabDstStd.z / max(2.0, uLabSrcStd.z), 0.45, 2.0);
    vec3 mappedLab = vec3(
      (lab.x - uLabSrcMean.x) * lScale + uLabDstMean.x,
      (lab.y - uLabSrcMean.y) * aScale + uLabDstMean.y,
      (lab.z - uLabSrcMean.z) * bScale + uLabDstMean.z
    );
    c = mix(c, labToRgb(mappedLab), uLabStrength);
  }

  // 2. Exposure & White Balance
  float expMul = pow(2.0, uExposure);
  float temp = (uTemperature / 100.0) * 0.22;
  float tint = (uTint / 100.0) * 0.16;
  c.r = clamp(c.r * expMul * (1.0 + temp + tint * 0.35), 0.0, 1.0);
  c.g = clamp(c.g * expMul * (1.0 - tint * 0.7), 0.0, 1.0);
  c.b = clamp(c.b * expMul * (1.0 - temp + tint * 0.35), 0.0, 1.0);

  // 3. Contrast
  if (uContrast != 0.0) {
    float adj = uContrast >= 0.0 ? 1.0 + (uContrast / 100.0) * 1.35 : 1.0 + (uContrast / 100.0) * 0.65;
    c = clamp((c - 0.5) * max(0.25, min(3.5, adj)) + 0.5, 0.0, 1.0);
  }

  // 4. Saturation & Vibrance
  if (uSaturation != 0.0 || uVibrance != 0.0) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float chroma = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    float vibBoost = (uVibrance / 100.0) * (1.0 - chroma) * 0.85;
    float scale = max(0.0, 1.0 + uSaturation / 100.0 + vibBoost);
    c = clamp(vec3(luma) + (c - vec3(luma)) * scale, 0.0, 1.0);
  }

  // 5. Tone Curves
  c = sampleCurve(c);

  // 6. HSL 6-band Mixer
  vec3 hsl = rgbToHsl(c);
  if (hsl.y >= 0.015) {
    float centers[6] = float[6](0.0, 30.0, 60.0, 120.0, 185.0, 245.0);
    float widths[6] = float[6](32.0, 28.0, 30.0, 48.0, 42.0, 50.0);
    float dH = 0.0;
    float dS = 0.0;
    float dL = 0.0;
    for (int i = 0; i < 6; i++) {
      float dist = abs(hsl.x - centers[i]);
      if (dist > 180.0) dist = 360.0 - dist;
      if (dist < widths[i]) {
        float w = 0.5 * (1.0 + cos(3.14159265 * dist / widths[i]));
        dH += uHslHue[i] * w;
        dS += (uHslSat[i] / 100.0) * w;
        dL += (uHslLum[i] / 100.0) * 0.35 * w;
      }
    }
    if (abs(dH) > 1e-4 || abs(dS) > 1e-4 || abs(dL) > 1e-4) {
      c = hslToRgb(hsl.x + dH, clamp(hsl.y * (1.0 + dS), 0.0, 1.0), clamp(hsl.z + dL * min(1.0, hsl.y * 2.5), 0.0, 1.0));
    }
  }

  // 7. Split Toning
  if (uShadowSat > 0.0 || uHighlightSat > 0.0) {
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float pivot = clamp(0.5 + (uSplitBalance / 100.0) * 0.35, 0.0, 1.0);
    float shW = max(0.0, (pivot - luma) / max(0.05, pivot));
    float hiW = max(0.0, (luma - pivot) / max(0.05, 1.0 - pivot));
    if (uShadowSat > 0.0 && shW > 0.0) {
      vec3 shRgb = hslToRgb(uShadowHue, 1.0, 0.5);
      float amt = (uShadowSat / 100.0) * 0.35 * shW;
      c = clamp(mix(c, c + (shRgb - 0.5) * 0.65, amt), 0.0, 1.0);
    }
    if (uHighlightSat > 0.0 && hiW > 0.0) {
      vec3 hiRgb = hslToRgb(uHighlightHue, 1.0, 0.5);
      float amt = (uHighlightSat / 100.0) * 0.35 * hiW;
      c = clamp(mix(c, c + (hiRgb - 0.5) * 0.65, amt), 0.0, 1.0);
    }
  }

  // 8. 3D/1D LUT Blend
  if (uHasLut == 1 && uLutIntensity > 0.0) {
    vec3 lutRgb = sampleLut2DStrip(c);
    c = mix(c, lutRgb, clamp(uLutIntensity / 100.0, 0.0, 1.0));
  }

  // 9. Multi-tap Halation / Highlight Bloom
  if (uHalation > 0.0) {
    float haloAccum = 0.0;
    vec2 offsets[8] = vec2[8](
      vec2(-3.0, 0.0), vec2(3.0, 0.0), vec2(0.0, -3.0), vec2(0.0, 3.0),
      vec2(-6.0, -6.0), vec2(6.0, -6.0), vec2(-6.0, 6.0), vec2(6.0, 6.0)
    );
    for (int i = 0; i < 8; i++) {
      vec3 n = texture(uImage, clamp(vUv + offsets[i] * uTexelSize, 0.0, 1.0)).rgb;
      float nl = dot(n, vec3(0.2126, 0.7152, 0.0722));
      if (nl > 0.72) haloAccum += (nl - 0.72) / 0.28;
    }
    float selfLuma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    if (selfLuma > 0.72) haloAccum += ((selfLuma - 0.72) / 0.28) * 2.0;
    float halo = (haloAccum / 10.0) * (uHalation / 100.0) * 0.42;
    c = clamp(c + vec3(halo * 1.2, halo * 0.45, halo * 0.14), 0.0, 1.0);
  }

  // 10. Tile-safe Global Vignette
  vec2 globalPx = uTileOrigin + vUv * uTileSpan;
  if (uVignette > 0.0) {
    vec2 normPos = (globalPx / max(vec2(1.0), uFullResolution)) - vec2(0.5);
    float dist = length(normPos * 2.0) * 0.70710678;
    float falloff = max(0.18, 1.0 - pow(dist, 2.15) * (uVignette / 100.0) * 0.85);
    c *= falloff;
  }

  // 11. Luminance-weighted Film Grain
  if (uFilmGrain > 0.0) {
    float gStep = max(1.0, floor(uGrainSize + 0.5));
    vec2 cell = floor(globalPx / gStep);
    float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
    float noise = h * 2.0 - 1.0;
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float lumaWeight = max(0.25, 1.0 - abs(luma - 0.5) * 1.3);
    c = clamp(c + vec3(noise * (uFilmGrain / 100.0) * 0.13 * lumaWeight), 0.0, 1.0);
  }

  outColor = vec4(c, srcPx.a);
}
`;

interface TypedUniforms {
  uImage: WebGLUniformLocation | null;
  uLutTex: WebGLUniformLocation | null;
  uCurveTex: WebGLUniformLocation | null;
  uTexelSize: WebGLUniformLocation | null;
  uFullResolution: WebGLUniformLocation | null;
  uTileOrigin: WebGLUniformLocation | null;
  uTileSpan: WebGLUniformLocation | null;
  uHasLut: WebGLUniformLocation | null;
  uLutDim: WebGLUniformLocation | null;
  uLutSize: WebGLUniformLocation | null;
  uLutDomainMin: WebGLUniformLocation | null;
  uLutDomainMax: WebGLUniformLocation | null;
  uLutIntensity: WebGLUniformLocation | null;
  uExposure: WebGLUniformLocation | null;
  uContrast: WebGLUniformLocation | null;
  uTemperature: WebGLUniformLocation | null;
  uTint: WebGLUniformLocation | null;
  uSaturation: WebGLUniformLocation | null;
  uVibrance: WebGLUniformLocation | null;
  uVignette: WebGLUniformLocation | null;
  uFilmGrain: WebGLUniformLocation | null;
  uGrainSize: WebGLUniformLocation | null;
  uHalation: WebGLUniformLocation | null;
  uHslHue: WebGLUniformLocation | null;
  uHslSat: WebGLUniformLocation | null;
  uHslLum: WebGLUniformLocation | null;
  uShadowHue: WebGLUniformLocation | null;
  uShadowSat: WebGLUniformLocation | null;
  uHighlightHue: WebGLUniformLocation | null;
  uHighlightSat: WebGLUniformLocation | null;
  uSplitBalance: WebGLUniformLocation | null;
  uHasLab: WebGLUniformLocation | null;
  uLabSrcMean: WebGLUniformLocation | null;
  uLabSrcStd: WebGLUniformLocation | null;
  uLabDstMean: WebGLUniformLocation | null;
  uLabDstStd: WebGLUniformLocation | null;
  uLabStrength: WebGLUniformLocation | null;
}

const HSL_ORDER: readonly HslBandKey[] = [
  'reds',
  'oranges',
  'yellows',
  'greens',
  'cyans',
  'blues',
];

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Unable to allocate WebGL2 shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile failure';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

export class Webgl2FilmGrader {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private imageTex: WebGLTexture | null = null;
  private lutTex: WebGLTexture | null = null;
  private curveTex: WebGLTexture | null = null;
  private uniforms: TypedUniforms | null = null;
  private maxTextureSize = 2048;
  public contextLost = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.initContext();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.gl = null;
    this.program = null;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
    this.initContext();
  };

  private initContext(): void {
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) {
      this.gl = null;
      return;
    }

    try {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      const prog = gl.createProgram();
      if (!prog) throw new Error('Program creation failed');
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(prog) || 'Program link failed';
        gl.deleteProgram(prog);
        throw new Error(log);
      }

      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      // Quad positions + UV (flipped vertically when reading canvas / uploading pixels cleanly)
      const quad = new Float32Array([
        -1, -1, 0, 1,
        1, -1, 1, 1,
        -1, 1, 0, 0,
        1, 1, 1, 0,
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(prog, 'aPos');
      const uvLoc = gl.getAttribLocation(prog, 'aUv');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);
      gl.bindVertexArray(null);

      this.imageTex = gl.createTexture();
      this.lutTex = gl.createTexture();
      this.curveTex = gl.createTexture();

      this.gl = gl;
      this.program = prog;
      this.vao = vao;
      this.vbo = vbo;
      this.maxTextureSize = Math.min(2048, Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048);

      const u = (name: string) => gl.getUniformLocation(prog, name);
      this.uniforms = {
        uImage: u('uImage'),
        uLutTex: u('uLutTex'),
        uCurveTex: u('uCurveTex'),
        uTexelSize: u('uTexelSize'),
        uFullResolution: u('uFullResolution'),
        uTileOrigin: u('uTileOrigin'),
        uTileSpan: u('uTileSpan'),
        uHasLut: u('uHasLut'),
        uLutDim: u('uLutDim'),
        uLutSize: u('uLutSize'),
        uLutDomainMin: u('uLutDomainMin'),
        uLutDomainMax: u('uLutDomainMax'),
        uLutIntensity: u('uLutIntensity'),
        uExposure: u('uExposure'),
        uContrast: u('uContrast'),
        uTemperature: u('uTemperature'),
        uTint: u('uTint'),
        uSaturation: u('uSaturation'),
        uVibrance: u('uVibrance'),
        uVignette: u('uVignette'),
        uFilmGrain: u('uFilmGrain'),
        uGrainSize: u('uGrainSize'),
        uHalation: u('uHalation'),
        uHslHue: u('uHslHue'),
        uHslSat: u('uHslSat'),
        uHslLum: u('uHslLum'),
        uShadowHue: u('uShadowHue'),
        uShadowSat: u('uShadowSat'),
        uHighlightHue: u('uHighlightHue'),
        uHighlightSat: u('uHighlightSat'),
        uSplitBalance: u('uSplitBalance'),
        uHasLab: u('uHasLab'),
        uLabSrcMean: u('uLabSrcMean'),
        uLabSrcStd: u('uLabSrcStd'),
        uLabDstMean: u('uLabDstMean'),
        uLabDstStd: u('uLabDstStd'),
        uLabStrength: u('uLabStrength'),
      };
    } catch {
      this.gl = null;
    }
  }

  public isAvailable(): boolean {
    return !this.contextLost && this.gl !== null && !this.gl.isContextLost();
  }

  private uploadLutTexture(gl: WebGL2RenderingContext, lut: ParsedCubeLut | null): void {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    if (!lut) {
      const dummy = new Uint8Array([0, 0, 0, 255]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, dummy);
      return;
    }

    if (lut.dimension === 1) {
      const pixels = new Uint8Array(lut.size * 4);
      for (let i = 0; i < lut.size; i++) {
        pixels[i * 4] = Math.round(Math.max(0, Math.min(1, lut.data[i * 3])) * 255);
        pixels[i * 4 + 1] = Math.round(Math.max(0, Math.min(1, lut.data[i * 3 + 1])) * 255);
        pixels[i * 4 + 2] = Math.round(Math.max(0, Math.min(1, lut.data[i * 3 + 2])) * 255);
        pixels[i * 4 + 3] = 255;
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, lut.size, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return;
    }

    // Pack N^3 3D LUT into a crisp (N*N) x N RGBA8 strip:
    // Row = g (0..N-1), Col = b * N + r
    const N = lut.size;
    const stripW = N * N;
    const pixels = new Uint8Array(stripW * N * 4);
    for (let b = 0; b < N; b++) {
      for (let g = 0; g < N; g++) {
        for (let r = 0; r < N; r++) {
          const srcIdx = ((b * N + g) * N + r) * 3;
          const dstIdx = (g * stripW + (b * N + r)) * 4;
          pixels[dstIdx] = Math.round(Math.max(0, Math.min(1, lut.data[srcIdx])) * 255);
          pixels[dstIdx + 1] = Math.round(Math.max(0, Math.min(1, lut.data[srcIdx + 1])) * 255);
          pixels[dstIdx + 2] = Math.round(Math.max(0, Math.min(1, lut.data[srcIdx + 2])) * 255);
          pixels[dstIdx + 3] = 255;
        }
      }
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, stripW, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  }

  private uploadCurvesTexture(gl: WebGL2RenderingContext, settings: FilmGradeSettings): void {
    const compiled = compileCurves(settings);
    const data = new Uint8Array(256 * 4 * 4);
    const writeRow = (row: number, arr: Float32Array) => {
      const offset = row * 256 * 4;
      for (let i = 0; i < 256; i++) {
        const v = Math.round(Math.max(0, Math.min(1, arr[i])) * 255);
        data[offset + i * 4] = v;
        data[offset + i * 4 + 1] = v;
        data[offset + i * 4 + 2] = v;
        data[offset + i * 4 + 3] = 255;
      }
    };
    writeRow(0, compiled.rgb);
    writeRow(1, compiled.r);
    writeRow(2, compiled.g);
    writeRow(3, compiled.b);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.curveTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }

  private renderSingleTile(
    sourceCanvas: HTMLCanvasElement,
    tx: number,
    ty: number,
    tw: number,
    th: number,
    fullW: number,
    fullH: number,
    settings: FilmGradeSettings,
    activeLut: ParsedCubeLut | null,
    labTransfer: ReinhardLabTransfer | null
  ): void {
    const gl = this.gl;
    const prog = this.program;
    const u = this.uniforms;
    if (!gl || !prog || !u) throw new Error('WebGL2 unavailable');

    this.canvas.width = tw;
    this.canvas.height = th;
    gl.viewport(0, 0, tw, th);

    const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) throw new Error('Source canvas 2D unavailable');
    const tileImg = srcCtx.getImageData(tx, ty, tw, th);

    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, tileImg.data);

    gl.uniform1i(u.uImage, 0);
    gl.uniform1i(u.uLutTex, 1);
    gl.uniform1i(u.uCurveTex, 2);

    gl.uniform2f(u.uTexelSize, 1 / Math.max(1, tw), 1 / Math.max(1, th));
    gl.uniform2f(u.uFullResolution, fullW, fullH);
    gl.uniform2f(u.uTileOrigin, tx, ty);
    gl.uniform2f(u.uTileSpan, tw, th);

    gl.uniform1i(u.uHasLut, activeLut ? 1 : 0);
    gl.uniform1i(u.uLutDim, activeLut ? activeLut.dimension : 3);
    gl.uniform1f(u.uLutSize, activeLut ? activeLut.size : 33);
    gl.uniform3fv(u.uLutDomainMin, activeLut ? activeLut.domainMin : [0, 0, 0]);
    gl.uniform3fv(u.uLutDomainMax, activeLut ? activeLut.domainMax : [1, 1, 1]);
    gl.uniform1f(u.uLutIntensity, settings.lutIntensity);

    gl.uniform1f(u.uExposure, settings.exposure);
    gl.uniform1f(u.uContrast, settings.contrast);
    gl.uniform1f(u.uTemperature, settings.temperature);
    gl.uniform1f(u.uTint, settings.tint);
    gl.uniform1f(u.uSaturation, settings.saturation);
    gl.uniform1f(u.uVibrance, settings.vibrance);
    gl.uniform1f(u.uVignette, settings.vignette);
    gl.uniform1f(u.uFilmGrain, settings.filmGrain);
    gl.uniform1f(u.uGrainSize, settings.grainSize);
    gl.uniform1f(u.uHalation, settings.halation);

    const hues = new Float32Array(6);
    const sats = new Float32Array(6);
    const lums = new Float32Array(6);
    HSL_ORDER.forEach((key, idx) => {
      hues[idx] = settings.hsl[key].hue;
      sats[idx] = settings.hsl[key].sat;
      lums[idx] = settings.hsl[key].lum;
    });
    gl.uniform1fv(u.uHslHue, hues);
    gl.uniform1fv(u.uHslSat, sats);
    gl.uniform1fv(u.uHslLum, lums);

    gl.uniform1f(u.uShadowHue, settings.splitToning.shadowHue);
    gl.uniform1f(u.uShadowSat, settings.splitToning.shadowSat);
    gl.uniform1f(u.uHighlightHue, settings.splitToning.highlightHue);
    gl.uniform1f(u.uHighlightSat, settings.splitToning.highlightSat);
    gl.uniform1f(u.uSplitBalance, settings.splitToning.balance);

    if (labTransfer && labTransfer.strength > 0) {
      gl.uniform1i(u.uHasLab, 1);
      gl.uniform3f(
        u.uLabSrcMean,
        labTransfer.source.meanL,
        labTransfer.source.meanA,
        labTransfer.source.meanB
      );
      gl.uniform3f(
        u.uLabSrcStd,
        labTransfer.source.stdL,
        labTransfer.source.stdA,
        labTransfer.source.stdB
      );
      gl.uniform3f(
        u.uLabDstMean,
        labTransfer.target.meanL,
        labTransfer.target.meanA,
        labTransfer.target.meanB
      );
      gl.uniform3f(
        u.uLabDstStd,
        labTransfer.target.stdL,
        labTransfer.target.stdA,
        labTransfer.target.stdB
      );
      gl.uniform1f(u.uLabStrength, labTransfer.strength);
    } else {
      gl.uniform1i(u.uHasLab, 0);
      gl.uniform1f(u.uLabStrength, 0);
    }

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  /**
   * Renders full sourceCanvas into destinationCanvas using WebGL2 (automatically tiled for large images)
   * with automatic Canvas 2D CPU fallback if WebGL2 context is unavailable or lost.
   */
  public renderToCanvas(
    sourceCanvas: HTMLCanvasElement,
    destCanvas: HTMLCanvasElement,
    settings: FilmGradeSettings,
    activeLut: ParsedCubeLut | null,
    labTransfer: ReinhardLabTransfer | null
  ): 'webgl2' | 'canvas2d-fallback' {
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    destCanvas.width = w;
    destCanvas.height = h;
    const destCtx = destCanvas.getContext('2d', { willReadFrequently: true });
    if (!destCtx) return 'canvas2d-fallback';

    if (this.isAvailable() && this.gl) {
      try {
        const gl = this.gl;
        this.uploadLutTexture(gl, activeLut);
        this.uploadCurvesTexture(gl, settings);

        const tileLimit = Math.min(1280, this.maxTextureSize);
        if (w <= tileLimit && h <= tileLimit) {
          this.renderSingleTile(sourceCanvas, 0, 0, w, h, w, h, settings, activeLut, labTransfer);
          destCtx.clearRect(0, 0, w, h);
          destCtx.drawImage(this.canvas, 0, 0);
          return 'webgl2';
        }

        // Large image tiled rendering with seamless overlap margin
        const step = tileLimit - 24;
        destCtx.clearRect(0, 0, w, h);
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const padX = Math.max(0, x - 8);
            const padY = Math.max(0, y - 8);
            const endX = Math.min(w, x + step + 8);
            const endY = Math.min(h, y + step + 8);
            const tw = endX - padX;
            const th = endY - padY;

            this.renderSingleTile(
              sourceCanvas,
              padX,
              padY,
              tw,
              th,
              w,
              h,
              settings,
              activeLut,
              labTransfer
            );

            const copyX = x - padX;
            const copyY = y - padY;
            const copyW = Math.min(step, w - x);
            const copyH = Math.min(step, h - y);
            destCtx.drawImage(this.canvas, copyX, copyY, copyW, copyH, x, y, copyW, copyH);
          }
        }
        return 'webgl2';
      } catch {
        // Fall through cleanly to Canvas 2D CPU pipeline on GPU/context error
      }
    }

    const srcCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    if (!srcCtx) return 'canvas2d-fallback';
    const srcImg = srcCtx.getImageData(0, 0, w, h);
    const graded = gradeImageDataCpu(srcImg.data, w, h, settings, activeLut, labTransfer);
    const outImg = destCtx.createImageData(w, h);
    outImg.data.set(graded);
    destCtx.putImageData(outImg, 0, 0);
    return 'canvas2d-fallback';
  }

  public dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      if (this.imageTex) gl.deleteTexture(this.imageTex);
      if (this.lutTex) gl.deleteTexture(this.lutTex);
      if (this.curveTex) gl.deleteTexture(this.curveTex);
      if (this.vbo) gl.deleteBuffer(this.vbo);
      if (this.vao) gl.deleteVertexArray(this.vao);
      if (this.program) gl.deleteProgram(this.program);
    }
    this.gl = null;
    this.program = null;
    this.vao = null;
    this.vbo = null;
    this.imageTex = null;
    this.lutTex = null;
    this.curveTex = null;
    this.uniforms = null;
  }
}
