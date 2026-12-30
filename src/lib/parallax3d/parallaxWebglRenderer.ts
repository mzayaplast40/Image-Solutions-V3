import { depthToGrayscaleRgba, hexToRgbNorm } from './parallaxMath.ts';
import type {
  CameraPose,
  CapabilityReport,
  DepthFxOptions,
  MotionOptions,
} from './parallaxTypes.ts';

export function detectParallaxCapabilities(): CapabilityReport {
  let webgl2 = false;
  if (typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      webgl2 = Boolean(c.getContext('webgl2'));
    } catch {
      webgl2 = false;
    }
  }

  const webgpu =
    typeof navigator !== 'undefined' &&
    'gpu' in navigator &&
    Boolean((navigator as unknown as { gpu?: unknown }).gpu);

  const webcodecs =
    typeof globalThis !== 'undefined' &&
    typeof (globalThis as unknown as { VideoEncoder?: unknown }).VideoEncoder === 'function' &&
    typeof (globalThis as unknown as { VideoFrame?: unknown }).VideoFrame === 'function';

  const gyroscope = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  const iosPermissionRequired =
    gyroscope &&
    typeof (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
      .requestPermission === 'function';

  const cacheApi = typeof caches !== 'undefined';

  return { webgl2, webgpu, webcodecs, gyroscope, iosPermissionRequired, cacheApi };
}

// ---------------------------------------------------------------------------
// WebGL2 Shaders (Subdivided Displaced Mesh + Disocclusion Fill + Depth FX)
// ---------------------------------------------------------------------------

const BG_VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.999, 1.0);
}
`;

const BG_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBgTex;
uniform vec2 uParallaxOffset;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform float uBgDim;
out vec4 fragColor;
void main() {
  vec2 uv = clamp(vUv * 0.94 + 0.03 - uParallaxOffset * 0.16, 0.002, 0.998);
  vec3 col = texture(uBgTex, uv).rgb;
  // Soften inpainted background slightly so it blends seamlessly behind foreground edges
  vec3 blur = (
    texture(uBgTex, clamp(uv + vec2(0.008, 0.0), 0.0, 1.0)).rgb +
    texture(uBgTex, clamp(uv - vec2(0.008, 0.0), 0.0, 1.0)).rgb +
    texture(uBgTex, clamp(uv + vec2(0.0, 0.008), 0.0, 1.0)).rgb +
    texture(uBgTex, clamp(uv - vec2(0.0, 0.008), 0.0, 1.0)).rgb
  ) * 0.25;
  vec3 mixed = mix(col, blur, 0.55) * uBgDim;
  mixed = mix(mixed, uFogColor, uFogDensity * 0.35);
  fragColor = vec4(mixed, 1.0);
}
`;

const MESH_VERT_SRC = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUv;

uniform sampler2D uDepthTex;
uniform float uDepthStrength;
uniform float uEdgeClamp;
uniform float uAspect;
uniform float uYaw;
uniform float uPitch;
uniform float uDolly;
uniform float uFovRad;
uniform float uFocusDepth;

out vec2 vUv;
out float vDepth;
out float vStretch;

void main() {
  vUv = aUv;
  float d = texture(uDepthTex, vec2(aUv.x, 1.0 - aUv.y)).r;
  vDepth = d;

  // Estimate local depth discontinuity to clamp extreme rubber-sheet stretching
  vec2 eps = vec2(0.008, 0.008);
  float dR = texture(uDepthTex, vec2(clamp(aUv.x + eps.x, 0.0, 1.0), 1.0 - aUv.y)).r;
  float dL = texture(uDepthTex, vec2(clamp(aUv.x - eps.x, 0.0, 1.0), 1.0 - aUv.y)).r;
  float dU = texture(uDepthTex, vec2(aUv.x, 1.0 - clamp(aUv.y + eps.y, 0.0, 1.0))).r;
  float dD = texture(uDepthTex, vec2(aUv.x, 1.0 - clamp(aUv.y - eps.y, 0.0, 1.0))).r;
  float grad = max(abs(dR - dL), abs(dU - dD));
  vStretch = smoothstep(0.06, 0.34, grad);

  float clampedDisp = mix(d, (dR + dL + dU + dD) * 0.25, vStretch * uEdgeClamp * 0.55);

  // Subtle overscan so edges stay framed during orbit/wigglegram
  float overscan = 1.08 + max(0.0, uDolly * 0.14);
  vec2 ndcXY = (aUv * 2.0 - 1.0) * overscan;
  vec3 pos = vec3(ndcXY.x * uAspect, ndcXY.y, (clampedDisp - uFocusDepth) * uDepthStrength * 4.4);

  // Virtual camera rotation around focal plane
  float cy = cos(uYaw);
  float sy = sin(uYaw);
  float cp = cos(uPitch);
  float sp = sin(uPitch);

  vec3 rotY = vec3(pos.x * cy + pos.z * sy, pos.y, -pos.x * sy + pos.z * cy);
  vec3 rot = vec3(rotY.x, rotY.y * cp - rotY.z * sp, rotY.y * sp + rotY.z * cp);

  float camDist = max(1.05, 2.55 - uDolly * 0.85);
  float zCam = camDist - rot.z;
  float f = 1.0 / tan(uFovRad * 0.5);

  gl_Position = vec4(
    (rot.x * f) / (uAspect * max(0.35, zCam)),
    (rot.y * f) / max(0.35, zCam),
    clamp((zCam - 0.5) / 5.0, -1.0, 1.0),
    1.0
  );
}
`;

const MESH_FRAG_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
in float vDepth;
in float vStretch;

uniform sampler2D uColorTex;
uniform sampler2D uBgTex;
uniform sampler2D uDepthTex;
uniform vec2 uTexelSize;
uniform float uDisocclusionFill;
uniform float uEdgeClamp;
uniform float uFocusDepth;
uniform float uAperture;
uniform float uFogDensity;
uniform vec3 uFogColor;
uniform float uDepthGrade;
uniform float uLightRays;
uniform vec2 uSunPos;

out vec4 fragColor;

void main() {
  vec2 texUv = vec2(vUv.x, 1.0 - vUv.y);
  vec3 baseCol = texture(uColorTex, texUv).rgb;

  // Depth-of-field rack focus blur driven by |depth - focusDepth|
  float coc = clamp(abs(vDepth - uFocusDepth) * uAperture * 9.5, 0.0, 5.5);
  if (coc > 0.25 || vStretch > 0.35) {
    float r = max(coc, vStretch * uEdgeClamp * 2.2);
    vec2 stepUv = uTexelSize * r;
    vec3 sum = baseCol * 0.26;
    sum += texture(uColorTex, clamp(texUv + vec2( stepUv.x, 0.0), 0.0, 1.0)).rgb * 0.12;
    sum += texture(uColorTex, clamp(texUv + vec2(-stepUv.x, 0.0), 0.0, 1.0)).rgb * 0.12;
    sum += texture(uColorTex, clamp(texUv + vec2(0.0,  stepUv.y), 0.0, 1.0)).rgb * 0.12;
    sum += texture(uColorTex, clamp(texUv + vec2(0.0, -stepUv.y), 0.0, 1.0)).rgb * 0.12;
    sum += texture(uColorTex, clamp(texUv + stepUv * 0.72, 0.0, 1.0)).rgb * 0.065;
    sum += texture(uColorTex, clamp(texUv - stepUv * 0.72, 0.0, 1.0)).rgb * 0.065;
    sum += texture(uColorTex, clamp(texUv + vec2(stepUv.x, -stepUv.y) * 0.72, 0.0, 1.0)).rgb * 0.065;
    sum += texture(uColorTex, clamp(texUv + vec2(-stepUv.x, stepUv.y) * 0.72, 0.0, 1.0)).rgb * 0.065;
    baseCol = sum;
  }

  // Blend inpainted background at steep stretched depth edges (disocclusion fill)
  vec3 bgCol = texture(uBgTex, texUv).rgb;
  float edgeMask = smoothstep(0.28, 0.92, vStretch) * uDisocclusionFill * 0.72;
  baseCol = mix(baseCol, bgCol, edgeMask);

  // Depth-based color grading (warm near vs cool far, or inverted)
  float gradeWeight = (vDepth - 0.5) * uDepthGrade;
  vec3 warmShift = vec3(0.09, 0.03, -0.08);
  baseCol = clamp(baseCol + warmShift * gradeWeight, 0.0, 1.0);

  // Atmospheric depth fog / haze (stronger on distant pixels)
  float farMask = pow(clamp(1.0 - vDepth, 0.0, 1.0), 1.45);
  baseCol = mix(baseCol, uFogColor, farMask * uFogDensity * 0.75);

  // Volumetric light rays / atmospheric glow radiating from focal highlight
  if (uLightRays > 0.01) {
    vec2 toSun = vUv - uSunPos;
    float ray = 0.0;
    for (int i = 1; i <= 6; i++) {
      float t = float(i) / 6.0;
      vec2 sampleUv = clamp(vec2(texUv.x, texUv.y) - toSun * t * 0.14 * vec2(1.0, -1.0), 0.0, 1.0);
      float lum = dot(texture(uColorTex, sampleUv).rgb, vec3(0.299, 0.587, 0.114));
      float dSample = texture(uDepthTex, sampleUv).r;
      ray += max(0.0, lum - 0.58) * (1.0 - dSample * 0.55) * (1.0 - t * 0.6);
    }
    baseCol = clamp(baseCol + vec3(1.0, 0.93, 0.78) * ray * uLightRays * 0.28, 0.0, 1.0);
  }

  fragColor = vec4(baseCol, 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function linkProgram(gl: WebGL2RenderingContext, vertSrc: string, fragSrc: string): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    throw new Error('Failed to create WebGL2 program');
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) ?? 'Program link error';
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

function buildGridGeometry(segs: number): { vertices: Float32Array; indices: Uint32Array } {
  const cols = segs + 1;
  const vertices = new Float32Array(cols * cols * 2);
  let vp = 0;
  for (let y = 0; y <= segs; y++) {
    const v = y / segs;
    for (let x = 0; x <= segs; x++) {
      const u = x / segs;
      vertices[vp++] = u;
      vertices[vp++] = v;
    }
  }

  const indices = new Uint32Array(segs * segs * 6);
  let ip = 0;
  for (let y = 0; y < segs; y++) {
    for (let x = 0; x < segs; x++) {
      const i0 = y * cols + x;
      const i1 = i0 + 1;
      const i2 = i0 + cols;
      const i3 = i2 + 1;
      indices[ip++] = i0;
      indices[ip++] = i2;
      indices[ip++] = i1;
      indices[ip++] = i1;
      indices[ip++] = i2;
      indices[ip++] = i3;
    }
  }
  return { vertices, indices };
}

export class ParallaxRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private bgProgram: WebGLProgram | null = null;
  private meshProgram: WebGLProgram | null = null;
  private bgVao: WebGLVertexArrayObject | null = null;
  private meshVao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private ibo: WebGLBuffer | null = null;
  private indexCount = 0;

  private colorTex: WebGLTexture | null = null;
  private bgTex: WebGLTexture | null = null;
  private depthTex: WebGLTexture | null = null;

  private colorSource: HTMLCanvasElement | null = null;
  private bgCanvas: HTMLCanvasElement | null = null;
  private imgWidth = 640;
  private imgHeight = 480;
  private isContextLost = false;
  private onContextLost?: () => void;

  public readonly mode: 'webgl2' | 'canvas2d';

  constructor(canvas: HTMLCanvasElement, onContextLost?: () => void) {
    this.canvas = canvas;
    this.onContextLost = onContextLost;

    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });

    if (gl) {
      try {
        this.gl = gl;
        this.initWebgl2(gl);
        this.mode = 'webgl2';
        canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
        return;
      } catch {
        this.disposeWebgl2();
        this.gl = null;
      }
    }

    this.mode = 'canvas2d';
    this.ctx2d = canvas.getContext('2d');
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.isContextLost = true;
    this.onContextLost?.();
  };

  private initWebgl2(gl: WebGL2RenderingContext): void {
    this.bgProgram = linkProgram(gl, BG_VERT_SRC, BG_FRAG_SRC);
    this.meshProgram = linkProgram(gl, MESH_VERT_SRC, MESH_FRAG_SRC);

    this.bgVao = gl.createVertexArray();
    this.meshVao = gl.createVertexArray();
    gl.bindVertexArray(this.meshVao);

    const { vertices, indices } = buildGridGeometry(112);
    this.indexCount = indices.length;

    this.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);

    gl.bindVertexArray(null);

    const makeTex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return t;
    };

    this.colorTex = makeTex();
    this.bgTex = makeTex();
    this.depthTex = makeTex();
    gl.enable(gl.DEPTH_TEST);
  }

  public uploadTextures(
    colorCanvas: HTMLCanvasElement,
    bgRgba: Uint8ClampedArray,
    depth: Float32Array,
    width: number,
    height: number
  ): void {
    this.imgWidth = width;
    this.imgHeight = height;
    this.colorSource = colorCanvas;

    const bgC = this.bgCanvas ?? document.createElement('canvas');
    this.bgCanvas = bgC;
    bgC.width = width;
    bgC.height = height;
    const bgCtx = bgC.getContext('2d');
    if (bgCtx) {
      const copy = new Uint8ClampedArray(bgRgba);
      bgCtx.putImageData(new ImageData(copy, width, height), 0, 0);
    }

    if (!this.gl || this.isContextLost) return;
    const gl = this.gl;

    gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, colorCanvas);

    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bgC);

    const gray = depthToGrayscaleRgba(depth);
    gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      gray
    );
  }

  public renderFrame(
    pose: CameraPose,
    motion: MotionOptions,
    fx: DepthFxOptions,
    flatMode = false
  ): void {
    const outW = this.canvas.width;
    const outH = this.canvas.height;
    if (outW <= 0 || outH <= 0) return;

    if (this.gl && !this.isContextLost && this.bgProgram && this.meshProgram) {
      const gl = this.gl;
      gl.viewport(0, 0, outW, outH);
      gl.clearColor(0.03, 0.04, 0.08, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const fogRgb = hexToRgbNorm(fx.fogColorHex);

      // 1) Inpainted disocclusion background pass
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.bgProgram);
      gl.bindVertexArray(this.bgVao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
      gl.uniform1i(gl.getUniformLocation(this.bgProgram, 'uBgTex'), 0);
      gl.uniform2f(
        gl.getUniformLocation(this.bgProgram, 'uParallaxOffset'),
        flatMode ? 0 : pose.yaw * 0.25,
        flatMode ? 0 : pose.pitch * 0.25
      );
      gl.uniform1f(gl.getUniformLocation(this.bgProgram, 'uFogDensity'), flatMode ? 0 : fx.fogDensity);
      gl.uniform3f(gl.getUniformLocation(this.bgProgram, 'uFogColor'), fogRgb[0], fogRgb[1], fogRgb[2]);
      gl.uniform1f(gl.getUniformLocation(this.bgProgram, 'uBgDim'), 0.94);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // 2) Subdivided depth-displaced mesh pass
      gl.enable(gl.DEPTH_TEST);
      gl.useProgram(this.meshProgram);
      gl.bindVertexArray(this.meshVao);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.colorTex);
      gl.uniform1i(gl.getUniformLocation(this.meshProgram, 'uColorTex'), 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
      gl.uniform1i(gl.getUniformLocation(this.meshProgram, 'uBgTex'), 1);

      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.depthTex);
      gl.uniform1i(gl.getUniformLocation(this.meshProgram, 'uDepthTex'), 2);

      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uDepthStrength'), flatMode ? 0 : motion.depthStrength);
      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uEdgeClamp'), motion.edgeClamp);
      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uAspect'), outW / outH);
      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uYaw'), flatMode ? 0 : pose.yaw * 0.36);
      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uPitch'), flatMode ? 0 : pose.pitch * 0.28);
      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uDolly'), flatMode ? 0 : pose.dolly);
      gl.uniform1f(
        gl.getUniformLocation(this.meshProgram, 'uFovRad'),
        ((flatMode ? 44 : pose.fov) * Math.PI) / 180
      );
      gl.uniform1f(gl.getUniformLocation(this.meshProgram, 'uFocusDepth'), pose.focusDepth);

      gl.uniform2f(
        gl.getUniformLocation(this.meshProgram, 'uTexelSize'),
        1 / Math.max(1, this.imgWidth),
        1 / Math.max(1, this.imgHeight)
      );
      gl.uniform1f(
        gl.getUniformLocation(this.meshProgram, 'uDisocclusionFill'),
        flatMode ? 0 : motion.disocclusionFill
      );
      gl.uniform1f(
        gl.getUniformLocation(this.meshProgram, 'uAperture'),
        flatMode || !fx.rackFocusEnabled ? 0 : fx.aperture
      );
      gl.uniform1f(
        gl.getUniformLocation(this.meshProgram, 'uFogDensity'),
        flatMode ? 0 : fx.fogDensity
      );
      gl.uniform3f(gl.getUniformLocation(this.meshProgram, 'uFogColor'), fogRgb[0], fogRgb[1], fogRgb[2]);
      gl.uniform1f(
        gl.getUniformLocation(this.meshProgram, 'uDepthGrade'),
        flatMode ? 0 : fx.depthGrade
      );
      gl.uniform1f(
        gl.getUniformLocation(this.meshProgram, 'uLightRays'),
        flatMode ? 0 : fx.lightRays
      );
      gl.uniform2f(
        gl.getUniformLocation(this.meshProgram, 'uSunPos'),
        fx.focusPointX,
        1 - fx.focusPointY
      );

      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      return;
    }

    // Canvas 2D fallback (smooth parallax zoom/pan + tint when WebGL2 is unavailable)
    const ctx = this.ctx2d;
    const src = this.colorSource;
    if (!ctx || !src) return;

    ctx.fillStyle = '#090d16';
    ctx.fillRect(0, 0, outW, outH);

    const scale = flatMode ? 1 : 1.09 + Math.max(0, pose.dolly * 0.14);
    const ox = flatMode ? 0 : pose.yaw * outW * 0.045;
    const oy = flatMode ? 0 : pose.pitch * outH * 0.035;
    const dw = outW * scale;
    const dh = outH * scale;
    ctx.drawImage(src, (outW - dw) / 2 + ox, (outH - dh) / 2 + oy, dw, dh);

    if (!flatMode && fx.fogDensity > 0.01) {
      ctx.fillStyle = fx.fogColorHex;
      ctx.globalAlpha = fx.fogDensity * 0.18;
      ctx.fillRect(0, 0, outW, outH);
      ctx.globalAlpha = 1;
    }
  }

  private disposeWebgl2(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.colorTex) gl.deleteTexture(this.colorTex);
    if (this.bgTex) gl.deleteTexture(this.bgTex);
    if (this.depthTex) gl.deleteTexture(this.depthTex);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.ibo) gl.deleteBuffer(this.ibo);
    if (this.bgVao) gl.deleteVertexArray(this.bgVao);
    if (this.meshVao) gl.deleteVertexArray(this.meshVao);
    if (this.bgProgram) gl.deleteProgram(this.bgProgram);
    if (this.meshProgram) gl.deleteProgram(this.meshProgram);
    this.colorTex = null;
    this.bgTex = null;
    this.depthTex = null;
    this.vbo = null;
    this.ibo = null;
    this.bgVao = null;
    this.meshVao = null;
    this.bgProgram = null;
    this.meshProgram = null;
  }

  public dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.disposeWebgl2();
    this.gl = null;
    this.ctx2d = null;
    this.colorSource = null;
    this.bgCanvas = null;
  }
}
