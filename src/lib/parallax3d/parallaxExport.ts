import { buildGif89aBytes, msToCentiseconds, type GifFrameInput } from '../gifEncoderEngine.ts';
import { depthToGrayscaleRgba, evaluateCameraAtTime } from './parallaxMath.ts';
import { ASPECT_DIMENSIONS } from './parallaxTypes.ts';
import type {
  DepthFxOptions,
  MotionOptions,
  ParallaxExportSettings,
} from './parallaxTypes.ts';
import { ParallaxRenderer } from './parallaxWebglRenderer.ts';

// ---------------------------------------------------------------------------
// Pure-TS Animated WebP (RIFF/WEBP VP8X + ANIM + ANMF) Container Muxer
// ---------------------------------------------------------------------------

function writeU32LE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
  buf[offset + 2] = (val >>> 16) & 0xff;
  buf[offset + 3] = (val >>> 24) & 0xff;
}

function writeU24LE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
  buf[offset + 2] = (val >>> 16) & 0xff;
}

function fourCC(str: string): [number, number, number, number] {
  return [str.charCodeAt(0), str.charCodeAt(1), str.charCodeAt(2), str.charCodeAt(3)];
}

/**
 * Extracts the raw VP8/VP8L (and optional ALPH) chunk bytes from a single-frame RIFF/WEBP image.
 */
function extractWebpFrameChunk(webpBytes: Uint8Array): Uint8Array {
  if (webpBytes.length < 16) {
    throw new Error('Invalid WebP frame bytes');
  }
  const parts: Uint8Array[] = [];
  let pos = 12; // skip RIFF + size + WEBP
  while (pos + 8 <= webpBytes.length) {
    const id = String.fromCharCode(
      webpBytes[pos],
      webpBytes[pos + 1],
      webpBytes[pos + 2],
      webpBytes[pos + 3]
    );
    const size =
      (webpBytes[pos + 4] |
        (webpBytes[pos + 5] << 8) |
        (webpBytes[pos + 6] << 16) |
        (webpBytes[pos + 7] << 24)) >>>
      0;
    const padded = size + (size & 1);
    const end = pos + 8 + padded;
    if (end > webpBytes.length) break;

    if (id === 'VP8 ' || id === 'VP8L' || id === 'ALPH') {
      parts.push(webpBytes.slice(pos, end));
    }
    pos = end;
  }

  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

/**
 * Packs static WebP frames into a standards-compliant looping Animated WebP (loopCount = 0 infinite).
 */
export function buildAnimatedWebpBytes(
  frames: ReadonlyArray<{ bytes: Uint8Array; durationMs: number }>,
  width: number,
  height: number,
  loopCount = 0
): Uint8Array {
  const w = Math.max(1, Math.min(16383, Math.round(width)));
  const h = Math.max(1, Math.min(16383, Math.round(height)));

  // VP8X chunk (10 bytes payload, animation bit 0x02)
  const vp8x = new Uint8Array(18);
  vp8x.set(fourCC('VP8X'), 0);
  writeU32LE(vp8x, 4, 10);
  vp8x[8] = 0x02;
  writeU24LE(vp8x, 12, w - 1);
  writeU24LE(vp8x, 15, h - 1);

  // ANIM chunk (6 bytes payload: BGRA bg=0 + loopCount uint16 LE)
  const anim = new Uint8Array(14);
  anim.set(fourCC('ANIM'), 0);
  writeU32LE(anim, 4, 6);
  anim[12] = loopCount & 0xff;
  anim[13] = (loopCount >>> 8) & 0xff;

  const anmfChunks: Uint8Array[] = [];
  for (const frame of frames) {
    const payload = extractWebpFrameChunk(frame.bytes);
    const framePayloadLen = 16 + payload.length;
    const chunk = new Uint8Array(8 + framePayloadLen);
    chunk.set(fourCC('ANMF'), 0);
    writeU32LE(chunk, 4, framePayloadLen);
    // frameX=0, frameY=0 (3 bytes each)
    writeU24LE(chunk, 14, w - 1);
    writeU24LE(chunk, 17, h - 1);
    writeU24LE(chunk, 20, Math.max(20, Math.round(frame.durationMs)));
    chunk[23] = 0x02; // dispose: none, blend: none
    chunk.set(payload, 24);
    anmfChunks.push(chunk);
  }

  const bodyLen =
    4 + vp8x.length + anim.length + anmfChunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Uint8Array(8 + bodyLen);
  out.set(fourCC('RIFF'), 0);
  writeU32LE(out, 4, bodyLen);
  out.set(fourCC('WEBP'), 8);
  let pos = 12;
  out.set(vp8x, pos);
  pos += vp8x.length;
  out.set(anim, pos);
  pos += anim.length;
  for (const c of anmfChunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

// ---------------------------------------------------------------------------
// PNG Depth Map & Layered 3D Photo Pack (ZIP)
// ---------------------------------------------------------------------------

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error(`Failed to encode ${mime}`));
      },
      mime,
      quality
    );
  });
}

export async function exportDepthMapPng(
  depth: Float32Array,
  width: number,
  height: number
): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  const gray = new Uint8ClampedArray(depthToGrayscaleRgba(depth));
  ctx.putImageData(new ImageData(gray, width, height), 0, 0);
  return canvasToBlob(c, 'image/png');
}

export async function exportLayered3dPackZip(
  colorCanvas: HTMLCanvasElement,
  depth: Float32Array,
  width: number,
  height: number,
  motion: MotionOptions,
  fx: DepthFxOptions
): Promise<Blob> {
  const JSZipModule = await import('jszip');
  const JSZip = JSZipModule.default;
  const zip = new JSZip();

  const colorBlob = await canvasToBlob(colorCanvas, 'image/png');
  const depthBlob = await exportDepthMapPng(depth, width, height);

  zip.file('color.png', colorBlob);
  zip.file('depth.png', depthBlob);
  zip.file(
    'metadata.json',
    JSON.stringify(
      {
        format: 'image-solutions-3d-photo-pack-v1',
        width,
        height,
        createdAt: new Date().toISOString(),
        motion,
        fx,
      },
      null,
      2
    )
  );

  return zip.generateAsync({ type: 'blob' });
}

// ---------------------------------------------------------------------------
// Self-Contained Interactive HTML Embed (Mouse / Touch / Gyro Tilt, Zero CDN)
// ---------------------------------------------------------------------------

export function buildInteractiveHtmlEmbed(
  colorDataUrl: string,
  depthDataUrl: string,
  title: string,
  depthStrength: number
): string {
  const safeTitle = title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${safeTitle}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#070b14;color:#e2e8f0;font-family:system-ui,sans-serif;padding:16px;gap:12px}
  canvas{max-width:100%;max-height:80vh;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.6);touch-action:none;cursor:grab}
  button{background:#0d9488;color:#fff;border:0;border-radius:10px;padding:8px 14px;font-weight:600;cursor:pointer}
</style>
</head>
<body>
<canvas id="c" width="800" height="600"></canvas>
<button id="gyroBtn" hidden>Enable Gyroscope Tilt</button>
<script>
(function(){
  var COLOR_SRC = ${JSON.stringify(colorDataUrl)};
  var DEPTH_SRC = ${JSON.stringify(depthDataUrl)};
  var STRENGTH = ${Number(depthStrength.toFixed(4))};
  var c = document.getElementById('c');
  var gl = c.getContext('webgl2', { antialias: true });
  var tx = 0, ty = 0, cx = 0, cy = 0;

  var gyroBtn = document.getElementById('gyroBtn');
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    gyroBtn.hidden = false;
    gyroBtn.addEventListener('click', function(){
      DeviceOrientationEvent.requestPermission().then(function(state){
        if (state === 'granted') { gyroBtn.hidden = true; bindGyro(); }
      }).catch(function(){});
    });
  } else {
    bindGyro();
  }

  function bindGyro(){
    window.addEventListener('deviceorientation', function(e){
      if (e.gamma == null || e.beta == null) return;
      tx = Math.max(-1, Math.min(1, e.gamma / 28));
      ty = Math.max(-1, Math.min(1, (e.beta - 45) / 28));
    });
  }

  c.addEventListener('pointermove', function(e){
    var r = c.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  });
  c.addEventListener('pointerleave', function(){ tx = 0; ty = 0; });

  var colorImg = new Image();
  var depthImg = new Image();
  var loaded = 0;
  function onLoad(){
    loaded++;
    if (loaded < 2) return;
    c.width = colorImg.naturalWidth;
    c.height = colorImg.naturalHeight;
    if (!gl) {
      var ctx = c.getContext('2d');
      function loop2d(){
        cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
        ctx.clearRect(0,0,c.width,c.height);
        var s = 1.08;
        var dw = c.width * s, dh = c.height * s;
        ctx.drawImage(colorImg, (c.width-dw)/2 + cx*18, (c.height-dh)/2 + cy*14, dw, dh);
        requestAnimationFrame(loop2d);
      }
      return loop2d();
    }
    var vsSrc = '#version 300 es\\nconst vec2 P[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3));out vec2 vUv;void main(){vUv=P[gl_VertexID]*0.5+0.5;gl_Position=vec4(P[gl_VertexID],0,1);}';
    var fsSrc = '#version 300 es\\nprecision highp float;in vec2 vUv;uniform sampler2D uCol,uDep;uniform vec2 uTilt;uniform float uStr;out vec4 o;void main(){vec2 uv=vec2(vUv.x,1.0-vUv.y);float d=texture(uDep,uv).r;vec2 off=(uTilt*(d-0.5)*uStr*0.24);o=texture(uCol,clamp((uv-0.5)*0.94+0.5+off,0.002,0.998));}';
    function comp(t,s){var sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);return sh;}
    var p = gl.createProgram();
    gl.attachShader(p, comp(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, comp(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p); gl.useProgram(p);
    function mkTex(img){var t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);return t;}
    var tc = mkTex(colorImg), td = mkTex(depthImg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tc); gl.uniform1i(gl.getUniformLocation(p,'uCol'),0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, td); gl.uniform1i(gl.getUniformLocation(p,'uDep'),1);
    gl.uniform1f(gl.getUniformLocation(p,'uStr'), STRENGTH);
    var uTilt = gl.getUniformLocation(p,'uTilt');
    function draw(){
      cx += (tx - cx) * 0.09; cy += (ty - cy) * 0.09;
      gl.viewport(0,0,c.width,c.height);
      gl.uniform2f(uTilt, cx, cy);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      requestAnimationFrame(draw);
    }
    draw();
  }
  colorImg.onload = onLoad;
  depthImg.onload = onLoad;
  colorImg.src = COLOR_SRC;
  depthImg.src = DEPTH_SRC;
})();
</script>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// Video / GIF / Animated WebP Deterministic Exporter
// ---------------------------------------------------------------------------

export interface ExportParallaxVideoParams {
  colorCanvas: HTMLCanvasElement;
  bgRgba: Uint8ClampedArray;
  depth: Float32Array;
  srcWidth: number;
  srcHeight: number;
  motion: MotionOptions;
  fx: DepthFxOptions;
  settings: ParallaxExportSettings;
  signal: AbortSignal;
  onProgress: (percent: number) => void;
}

export async function exportParallaxMedia(params: ExportParallaxVideoParams): Promise<{
  blob: Blob;
  extension: string;
}> {
  const {
    colorCanvas,
    bgRgba,
    depth,
    srcWidth,
    srcHeight,
    motion,
    fx,
    settings,
    signal,
    onProgress,
  } = params;

  const targetDims = ASPECT_DIMENSIONS[settings.aspect];
  const isAnimatedImage = settings.format === 'gif' || settings.format === 'webp';
  const outW = isAnimatedImage ? Math.min(540, targetDims.w) : targetDims.w;
  const outH = isAnimatedImage
    ? Math.max(2, Math.round((outW * targetDims.h) / targetDims.w))
    : targetDims.h;
  const safeW = outW % 2 === 0 ? outW : outW + 1;
  const safeH = outH % 2 === 0 ? outH : outH + 1;

  const renderCanvas = document.createElement('canvas');
  renderCanvas.width = safeW;
  renderCanvas.height = safeH;
  const renderer = new ParallaxRenderer(renderCanvas);
  renderer.uploadTextures(colorCanvas, bgRgba, depth, srcWidth, srcHeight);

  try {
    // 1) Animated GIF via existing read-only gifEncoderEngine
    if (settings.format === 'gif') {
      const gifFps = 15;
      const totalFrames = Math.max(12, Math.min(60, Math.round(motion.durationSec * gifFps)));
      const readCanvas = document.createElement('canvas');
      readCanvas.width = safeW;
      readCanvas.height = safeH;
      const rCtx = readCanvas.getContext('2d', { willReadFrequently: true });
      if (!rCtx) throw new Error('Canvas 2D context unavailable');

      const frames: GifFrameInput[] = [];
      const delayCs = msToCentiseconds(1000 / gifFps);

      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new Error('Export cancelled');
        const tNorm = totalFrames === 1 ? 0 : i / totalFrames;
        const pose = evaluateCameraAtTime(motion, tNorm, fx.focusDepth);
        renderer.renderFrame(pose, motion, fx, false);
        rCtx.drawImage(renderCanvas, 0, 0, safeW, safeH);
        const imgData = rCtx.getImageData(0, 0, safeW, safeH);
        frames.push({ rgba: new Uint8ClampedArray(imgData.data), width: safeW, height: safeH, delayCs });
        onProgress(Math.round(((i + 1) / totalFrames) * 80));
        await new Promise((r) => window.setTimeout(r, 0));
      }

      onProgress(92);
      const gifBytes = buildGif89aBytes(frames, {
        width: safeW,
        height: safeH,
        loopCount: 0,
        maxColors: 192,
      });
      onProgress(100);
      return { blob: new Blob([new Uint8Array(gifBytes)], { type: 'image/gif' }), extension: 'gif' };
    }

    // 2) Looping Animated WebP (RIFF VP8X + ANIM + ANMF)
    if (settings.format === 'webp') {
      const webpFps = 16;
      const totalFrames = Math.max(12, Math.min(64, Math.round(motion.durationSec * webpFps)));
      const durationMs = Math.round(1000 / webpFps);
      const frames: Array<{ bytes: Uint8Array; durationMs: number }> = [];

      for (let i = 0; i < totalFrames; i++) {
        if (signal.aborted) throw new Error('Export cancelled');
        const tNorm = totalFrames === 1 ? 0 : i / totalFrames;
        const pose = evaluateCameraAtTime(motion, tNorm, fx.focusDepth);
        renderer.renderFrame(pose, motion, fx, false);
        const frameBlob = await canvasToBlob(renderCanvas, 'image/webp', settings.quality === 'high' ? 0.9 : 0.78);
        const buf = new Uint8Array(await frameBlob.arrayBuffer());
        frames.push({ bytes: buf, durationMs });
        onProgress(Math.round(((i + 1) / totalFrames) * 90));
      }

      const animatedBytes = buildAnimatedWebpBytes(frames, safeW, safeH, 0);
      onProgress(100);
      return {
        blob: new Blob([new Uint8Array(animatedBytes)], { type: 'image/webp' }),
        extension: 'webp',
      };
    }

    // 3) MP4 (H.264) / WebM (VP9) via WebCodecs + dynamically imported mediabunny
    const fps = settings.fps;
    const totalFrames = Math.max(24, Math.round(motion.durationSec * fps));
    const isMp4 = settings.format === 'mp4';
    const hasWebCodecs =
      typeof VideoEncoder === 'function' && typeof VideoFrame === 'function';

    if (hasWebCodecs) {
      const codecCandidate = isMp4 ? 'avc1.42001f' : 'vp09.00.10.08';
      const supported = await VideoEncoder.isConfigSupported({
        codec: codecCandidate,
        width: safeW,
        height: safeH,
        bitrate: settings.quality === 'high' ? 6_000_000 : 3_500_000,
        framerate: fps,
      }).catch(() => ({ supported: false }));

      if (supported.supported) {
        const mediabunny = await import('mediabunny');
        const {
          Output,
          Mp4OutputFormat,
          WebMOutputFormat,
          BufferTarget,
          EncodedVideoPacketSource,
          EncodedPacket,
        } = mediabunny;

        const target = new BufferTarget();
        const output = new Output({
          format: isMp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
          target,
        });
        const videoSource = new EncodedVideoPacketSource(isMp4 ? 'avc' : 'vp9');
        output.addVideoTrack(videoSource, { frameRate: fps });
        await output.start();

        const writes: Promise<void>[] = [];
        let encodeError: Error | null = null;

        const encoder = new VideoEncoder({
          output: (chunk, meta) => {
            const packet = EncodedPacket.fromEncodedChunk(chunk);
            writes.push(videoSource.add(packet, meta));
          },
          error: (err) => {
            encodeError = err instanceof Error ? err : new Error(String(err));
          },
        });

        encoder.configure({
          codec: codecCandidate,
          width: safeW,
          height: safeH,
          bitrate: settings.quality === 'high' ? 6_000_000 : 3_500_000,
          framerate: fps,
          latencyMode: 'quality',
        });

        const frameDurationUs = Math.round(1_000_000 / fps);
        for (let i = 0; i < totalFrames; i++) {
          if (signal.aborted) {
            encoder.close();
            throw new Error('Export cancelled');
          }
          if (encodeError) {
            encoder.close();
            throw encodeError;
          }
          const tNorm = totalFrames === 1 ? 0 : i / totalFrames;
          const pose = evaluateCameraAtTime(motion, tNorm, fx.focusDepth);
          renderer.renderFrame(pose, motion, fx, false);

          const vf = new VideoFrame(renderCanvas, {
            timestamp: i * frameDurationUs,
            duration: frameDurationUs,
          });
          encoder.encode(vf, { keyFrame: i % fps === 0 });
          vf.close();

          if (encoder.encodeQueueSize > 8) {
            await new Promise((r) => window.setTimeout(r, 4));
          }
          if (i % 2 === 0 || i === totalFrames - 1) {
            onProgress(Math.round(((i + 1) / totalFrames) * 92));
          }
        }

        await encoder.flush();
        encoder.close();
        await Promise.all(writes);
        await output.finalize();

        const buffer = target.buffer;
        if (!buffer) throw new Error('Muxer returned empty buffer');
        onProgress(100);
        return {
          blob: new Blob([buffer], { type: isMp4 ? 'video/mp4' : 'video/webm' }),
          extension: isMp4 ? 'mp4' : 'webm',
        };
      }
    }

    // 4) Fallback: captureStream + MediaRecorder (WebM/MP4 where supported)
    if (typeof MediaRecorder === 'undefined' || typeof renderCanvas.captureStream !== 'function') {
      throw new Error('Neither WebCodecs nor MediaRecorder is available in this browser');
    }

    const stream = renderCanvas.captureStream(fps);
    const mime = isMp4 && MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: settings.quality === 'high' ? 5_000_000 : 3_000_000,
    });

    const recorded = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = () => resolve(new Blob(chunks, { type: mime }));
      recorder.onerror = () => reject(new Error('MediaRecorder failed'));
    });

    recorder.start();
    const startTs = performance.now();
    const durMs = motion.durationSec * 1000;

    await new Promise<void>((resolve, reject) => {
      const step = () => {
        if (signal.aborted) {
          recorder.stop();
          reject(new Error('Export cancelled'));
          return;
        }
        const elapsed = performance.now() - startTs;
        const tNorm = Math.min(1, elapsed / durMs);
        const pose = evaluateCameraAtTime(motion, tNorm, fx.focusDepth);
        renderer.renderFrame(pose, motion, fx, false);
        onProgress(Math.round(tNorm * 95));
        if (tNorm >= 1) {
          recorder.stop();
          resolve();
        } else {
          window.requestAnimationFrame(step);
        }
      };
      window.requestAnimationFrame(step);
    });

    const finalBlob = await recorded;
    onProgress(100);
    return {
      blob: finalBlob,
      extension: mime.includes('mp4') ? 'mp4' : 'webm',
    };
  } finally {
    renderer.dispose();
  }
}
