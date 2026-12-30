import { buildStylizedStickerBuffers } from './stickerOutlineEngine.ts';
import type { OutlineWorkerRequest, OutlineWorkerResponse } from './stickerTypes.ts';

self.onmessage = (event: MessageEvent<OutlineWorkerRequest>) => {
  const msg = event.data;
  if (msg.type !== 'COMPUTE_OUTLINE') return;

  try {
    const rgba = new Uint8ClampedArray(msg.payload.rgbaBuffer);
    const { outlineRgba, glossRgba } = buildStylizedStickerBuffers({
      width: msg.payload.width,
      height: msg.payload.height,
      rgba,
      outlineWidthPx: msg.payload.outlineWidthPx,
      outlineColor: msg.payload.outlineColor,
      stylePreset: msg.payload.stylePreset,
      shadowEnabled: msg.payload.shadowEnabled,
    });

    const response: OutlineWorkerResponse = {
      id: msg.id,
      type: 'OUTLINE_RESULT',
      outlineBuffer: outlineRgba.buffer,
      glossBuffer: glossRgba.buffer,
    };
    self.postMessage(response, [outlineRgba.buffer, glossRgba.buffer]);
  } catch (err) {
    const response: OutlineWorkerResponse = {
      id: msg.id,
      type: 'OUTLINE_ERROR',
      error: err instanceof Error ? err.message : 'Outline worker error',
    };
    self.postMessage(response);
  }
};
