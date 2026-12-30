import type { RetroPipelineSettings } from './retroTypes.ts';

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uRes;
uniform float uTime;
uniform float uRgbShift;
uniform float uScanline;
uniform float uBlockShift;
uniform float uVhsTracking;
uniform float uCrtCurvature;
uniform float uBloom;
uniform float uGrain;
uniform float uIntensity;
uniform float uSeed;
in vec2 vUv;
out vec4 outColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 uv = vUv;
  vec4 orig = texture(uTex, uv);

  // CRT barrel curvature
  if (uCrtCurvature > 0.005) {
    vec2 cc = uv * 2.0 - 1.0;
    float r2 = dot(cc, cc);
    cc *= 1.0 + (uCrtCurvature * 0.25) * r2;
    if (abs(cc.x) > 1.0 || abs(cc.y) > 1.0) {
      outColor = vec4(0.024, 0.031, 0.055, 1.0);
      return;
    }
    uv = cc * 0.5 + 0.5;
  }

  // Scanline + datamosh horizontal displacement
  float rowRand = hash12(vec2(floor(uv.y * uRes.y * 0.25), floor(uTime * 14.0) + uSeed));
  if (uScanline > 0.0 && rowRand > 0.86) {
    uv.x += (rowRand - 0.93) * (uScanline / uRes.x) * 20.0;
  }
  float blkRand = hash12(vec2(floor(uv.y * 12.0), floor(uTime * 8.0) + uSeed * 1.3));
  if (uBlockShift > 0.0 && blkRand > 0.84) {
    uv.x += (blkRand - 0.92) * (uBlockShift / uRes.x) * 24.0;
  }

  // VHS tracking wave & tear band
  if (uVhsTracking > 0.0) {
    float bandPos = fract(uTime * 0.28 + fract(uSeed * 0.013));
    float distBand = abs(uv.y - bandPos);
    if (distBand < 0.06) {
      uv.x += sin(uv.y * 120.0 + uTime * 22.0) * 0.025 * uVhsTracking;
    }
    uv.x += sin(uv.y * 45.0 + uTime * 10.0) * 0.004 * uVhsTracking;
  }

  float shiftUv = uRgbShift / max(1.0, uRes.x);
  float r = texture(uTex, clamp(uv + vec2(shiftUv, 0.0), 0.0, 1.0)).r;
  float g = texture(uTex, clamp(uv, 0.0, 1.0)).g;
  float b = texture(uTex, clamp(uv - vec2(shiftUv, 0.0), 0.0, 1.0)).b;
  float a = texture(uTex, clamp(uv, 0.0, 1.0)).a;
  vec3 col = vec3(r, g, b);

  // Phosphor bloom
  if (uBloom > 0.0) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    if (lum > 0.62) {
      col += (lum - 0.62) * 0.65 * uBloom;
    }
  }

  // Aperture grille scanlines
  if (uCrtCurvature > 0.01) {
    float sl = 1.0 - min(0.26, uCrtCurvature * 0.28) * step(0.5, fract(uv.y * uRes.y * 0.5));
    col *= sl;
  }

  // Film grain / VHS snow
  float gNoise = hash12(uv * uRes + vec2(uTime * 131.0, uSeed)) - 0.5;
  col += gNoise * (uGrain * 0.24 + uVhsTracking * 0.14);

  vec3 blended = mix(orig.rgb, clamp(col, 0.0, 1.0), uIntensity);
  outColor = vec4(blended, a);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('WebGL2 shader creation failed');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'Compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

export class RetroWebgl2Runner {
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private contextLost = false;
  private canvas: HTMLCanvasElement;
  private onContextChange?: (lost: boolean) => void;

  private readonly handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextChange?.(true);
  };

  private readonly handleContextRestored = () => {
    this.contextLost = false;
    this.initGl();
    this.onContextChange?.(false);
  };

  constructor(canvas: HTMLCanvasElement, onContextChange?: (lost: boolean) => void) {
    this.canvas = canvas;
    this.onContextChange = onContextChange;
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.initGl();
  }

  private initGl(): void {
    const gl = this.canvas.getContext('webgl2', { preserveDrawingBuffer: true, alpha: true });
    if (!gl) {
      this.gl = null;
      return;
    }

    try {
      const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      const prog = gl.createProgram();
      if (!prog) throw new Error('Failed to create WebGL2 program');
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(prog) ?? 'Link error');
      }

      const vao = gl.createVertexArray();
      const vbo = gl.createBuffer();
      const quad = new Float32Array([
        -1, -1, 0, 1,
        1, -1, 1, 1,
        -1, 1, 0, 0,
        1, 1, 1, 0,
      ]);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

      const posLoc = gl.getAttribLocation(prog, 'aPos');
      const uvLoc = gl.getAttribLocation(prog, 'aUv');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 16, 0);
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 16, 8);

      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      this.gl = gl;
      this.program = prog;
      this.texture = tex;
      this.vao = vao;
      this.vbo = vbo;
    } catch {
      this.gl = null;
    }
  }

  public isAvailable(): boolean {
    return this.gl !== null && !this.contextLost;
  }

  public renderRgbaFrame(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    settings: RetroPipelineSettings,
    timeSec: number,
    applyGpuGlitchOverlay: boolean
  ): boolean {
    if (!this.gl || !this.program || !this.texture || this.contextLost) return false;
    const gl = this.gl;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba);

    const g = settings.glitch;
    const active = applyGpuGlitchOverlay && g.enabled;
    gl.uniform1i(gl.getUniformLocation(this.program, 'uTex'), 0);
    gl.uniform2f(gl.getUniformLocation(this.program, 'uRes'), width, height);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uTime'), timeSec);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uRgbShift'), active ? g.rgbShiftPx : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uScanline'), active ? g.scanlineDisplacement : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uBlockShift'), active ? g.blockShift : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uVhsTracking'), active ? g.vhsTracking / 100 : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uCrtCurvature'), active ? g.crtCurvature / 100 : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uBloom'), active ? g.bloom / 100 : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uGrain'), active ? g.grain / 100 : 0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uIntensity'), settings.intensity / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'uSeed'), settings.seed % 10000);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  public dispose(): void {
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    if (this.gl) {
      if (this.texture) this.gl.deleteTexture(this.texture);
      if (this.vbo) this.gl.deleteBuffer(this.vbo);
      if (this.vao) this.gl.deleteVertexArray(this.vao);
      if (this.program) this.gl.deleteProgram(this.program);
    }
    this.gl = null;
  }
}
