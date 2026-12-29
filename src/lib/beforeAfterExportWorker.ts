import { renderFrame, type RevealRenderState } from './beforeAfterRevealEngine.ts';

interface InitMessage {
  type: 'init';
  canvas: OffscreenCanvas;
  imgBefore: ImageBitmap;
  imgAfter: ImageBitmap;
  width: number;
  height: number;
  state: RevealRenderState;
}

interface RenderMessage {
  type: 'render';
  frameIndex: number;
  timeSec: number;
}

interface DisposeMessage {
  type: 'dispose';
}

type WorkerInMessage = InitMessage | RenderMessage | DisposeMessage;

interface WorkerScopeLike {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((ev: MessageEvent<WorkerInMessage>) => void) | null;
}

const workerScope = self as unknown as WorkerScopeLike;

let offscreen: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let bitmapBefore: ImageBitmap | null = null;
let bitmapAfter: ImageBitmap | null = null;
let renderState: RevealRenderState | null = null;
let frameWidth = 1080;
let frameHeight = 1920;

function cleanupResources(): void {
  if (bitmapBefore) {
    bitmapBefore.close();
    bitmapBefore = null;
  }
  if (bitmapAfter) {
    bitmapAfter.close();
    bitmapAfter = null;
  }
  ctx = null;
  offscreen = null;
  renderState = null;
}

workerScope.onmessage = (ev: MessageEvent<WorkerInMessage>) => {
  const msg = ev.data;
  if (msg.type === 'init') {
    cleanupResources();
    offscreen = msg.canvas;
    frameWidth = msg.width;
    frameHeight = msg.height;
    offscreen.width = frameWidth;
    offscreen.height = frameHeight;
    const context = offscreen.getContext('2d');
    if (!context) {
      workerScope.postMessage({ type: 'error', message: 'OffscreenCanvas 2D unavailable' });
      return;
    }
    ctx = context;
    bitmapBefore = msg.imgBefore;
    bitmapAfter = msg.imgAfter;
    renderState = msg.state;
    workerScope.postMessage({ type: 'ready' });
    return;
  }

  if (msg.type === 'render') {
    if (!ctx || !offscreen || !bitmapBefore || !bitmapAfter || !renderState) {
      workerScope.postMessage({ type: 'error', message: 'Worker not initialized' });
      return;
    }
    renderFrame(ctx, frameWidth, frameHeight, bitmapBefore, bitmapAfter, msg.timeSec, renderState);
    const frameBitmap = offscreen.transferToImageBitmap();
    workerScope.postMessage(
      { type: 'frame', frameIndex: msg.frameIndex, bitmap: frameBitmap },
      [frameBitmap]
    );
    return;
  }

  if (msg.type === 'dispose') {
    cleanupResources();
  }
};
