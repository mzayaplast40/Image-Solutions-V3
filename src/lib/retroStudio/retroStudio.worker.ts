import { processRetroCpuPipeline } from './retroCpuPipeline.ts';
import type { RetroWorkerRequest, RetroWorkerResponse } from './retroTypes.ts';

self.onmessage = (event: MessageEvent<RetroWorkerRequest>) => {
  const msg = event.data;
  if (msg.type !== 'PROCESS_FRAME') return;

  const t0 = performance.now();
  try {
    const srcRgba = new Uint8ClampedArray(msg.payload.rgbaBuffer);
    const maskAlpha = msg.payload.maskAlphaBuffer
      ? new Uint8ClampedArray(msg.payload.maskAlphaBuffer)
      : null;

    const out = processRetroCpuPipeline(
      srcRgba,
      msg.payload.width,
      msg.payload.height,
      msg.payload.settings,
      maskAlpha,
      msg.payload.timeSec
    );

    const response: RetroWorkerResponse = {
      id: msg.id,
      type: 'FRAME_RESULT',
      rgbaBuffer: out.buffer,
      elapsedMs: Math.max(1, Math.round(performance.now() - t0)),
    };
    self.postMessage(response, [out.buffer]);
  } catch (err) {
    const response: RetroWorkerResponse = {
      id: msg.id,
      type: 'FRAME_ERROR',
      error: err instanceof Error ? err.message : 'Retro Worker failure',
    };
    self.postMessage(response);
  }
};
