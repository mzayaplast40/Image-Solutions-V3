import type { StudioWorkerInMessage, StudioWorkerOutMessage } from './types';

function postOut(msg: StudioWorkerOutMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
  } else {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);
  }
}

self.onmessage = async (ev: MessageEvent<StudioWorkerInMessage>) => {
  const msg = ev.data;
  if (msg.type !== 'raster-export') return;

  try {
    const outW = Math.max(1, Math.round(msg.width * msg.scale));
    const outH = Math.max(1, Math.round(msg.height * msg.scale));
    const canvas = new OffscreenCanvas(outW, outH);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2D context unavailable.');

    if (!msg.transparent && msg.format === 'jpg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.drawImage(msg.bitmap, 0, 0, outW, outH);
    msg.bitmap.close();

    const mimeType =
      msg.format === 'png' ? 'image/png' : msg.format === 'webp' ? 'image/webp' : 'image/jpeg';
    const blob = await canvas.convertToBlob({
      type: mimeType,
      quality: msg.format === 'png' ? undefined : Math.max(0.1, Math.min(1, msg.quality)),
    });
    const buffer = await blob.arrayBuffer();
    postOut({ type: 'raster-result', requestId: msg.requestId, buffer, mimeType }, [buffer]);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OffscreenCanvas export failed.';
    postOut({ type: 'error', requestId: msg.requestId, message });
  }
};
