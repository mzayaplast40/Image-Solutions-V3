import { segmentObjectFromPrompts } from './segmentMath';
import type { SegmentWorkerInMessage, SegmentWorkerOutMessage } from './types';

function post(msg: SegmentWorkerOutMessage, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    (self as unknown as Worker).postMessage(msg, transfer);
  } else {
    (self as unknown as Worker).postMessage(msg);
  }
}

self.onmessage = (ev: MessageEvent<SegmentWorkerInMessage>) => {
  const msg = ev.data;
  if (msg.type !== 'segment') return;
  try {
    const rgba = new Uint8ClampedArray(msg.rgbaBuffer);
    const mask = segmentObjectFromPrompts(rgba, msg.width, msg.height, msg.points, msg.tolerance);
    let pixelCount = 0;
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] > 127) pixelCount++;
    }
    post(
      {
        type: 'result',
        requestId: msg.requestId,
        maskBuffer: mask.buffer,
        width: msg.width,
        height: msg.height,
        pixelCount,
      },
      [mask.buffer]
    );
  } catch (err) {
    post({
      type: 'error',
      requestId: msg.requestId,
      message: err instanceof Error ? err.message : 'Segmentation failed.',
    });
  }
};
