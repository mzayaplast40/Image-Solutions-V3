import type { PdfColorMode, PdfImageWorkerInMessage, PdfImageWorkerOutMessage } from './types.ts';

function applyColorTransform(
  imageData: ImageData,
  colorMode: PdfColorMode,
  monoThreshold: number
): void {
  if (colorMode === 'color') return;
  const data = imageData.data;
  const thresh = Math.max(40, Math.min(240, monoThreshold));

  if (colorMode === 'grayscale') {
    for (let i = 0; i < data.length; i += 4) {
      const lum = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
      data[i + 3] = 255;
    }
    return;
  }

  // JBIG2-like 1-bit adaptive threshold for crisp text scans
  for (let i = 0; i < data.length; i += 4) {
    const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    const val = lum >= thresh ? 255 : 0;
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = 255;
  }
}

async function handleReencode(msg: PdfImageWorkerInMessage): Promise<PdfImageWorkerOutMessage> {
  const { payload, requestId } = msg;
  const targetW = Math.max(8, Math.round(payload.targetWidth));
  const targetH = Math.max(8, Math.round(payload.targetHeight));

  if (typeof OffscreenCanvas === 'undefined') {
    return {
      type: 'error',
      requestId,
      message: 'OffscreenCanvas unavailable in worker',
    };
  }

  const canvas = new OffscreenCanvas(targetW, targetH);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      type: 'error',
      requestId,
      message: '2D context unavailable in worker',
    };
  }

  // White background so transparent images never turn black when encoded as JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);

  let bitmapToClose: ImageBitmap | null = null;
  try {
    if (payload.sourceKind === 'encoded') {
      const srcBlob = new Blob([payload.bytes], { type: payload.mimeType || 'image/jpeg' });
      const bmp = await createImageBitmap(srcBlob);
      bitmapToClose = bmp;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp, 0, 0, targetW, targetH);
    } else {
      const srcCanvas = new OffscreenCanvas(payload.origWidth, payload.origHeight);
      const sctx = srcCanvas.getContext('2d');
      if (!sctx) {
        return { type: 'error', requestId, message: 'Source 2D context unavailable' };
      }
      const clamped = new Uint8ClampedArray(payload.bytes);
      const imgData = new ImageData(clamped, payload.origWidth, payload.origHeight);
      sctx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(srcCanvas, 0, 0, targetW, targetH);
    }

    if (payload.colorMode !== 'color') {
      const scaled = ctx.getImageData(0, 0, targetW, targetH);
      applyColorTransform(scaled, payload.colorMode, payload.monoThreshold);
      ctx.putImageData(scaled, 0, 0);
    }

    const q = Math.max(0.2, Math.min(0.95, payload.quality));
    const jpgBlob = await canvas.convertToBlob({ type: 'image/jpeg', quality: q });

    if (payload.colorMode === 'mono-threshold') {
      const pngBlob = await canvas.convertToBlob({ type: 'image/png' });
      if (pngBlob.size < jpgBlob.size) {
        const pngBuf = await pngBlob.arrayBuffer();
        return {
          type: 'result',
          requestId,
          result: { bytes: pngBuf, width: targetW, height: targetH, mimeType: 'image/png' },
        };
      }
    }

    const jpgBuf = await jpgBlob.arrayBuffer();
    return {
      type: 'result',
      requestId,
      result: { bytes: jpgBuf, width: targetW, height: targetH, mimeType: 'image/jpeg' },
    };
  } finally {
    bitmapToClose?.close();
  }
}

self.addEventListener('message', (event: MessageEvent<PdfImageWorkerInMessage>) => {
  const data = event.data;
  if (!data || data.type !== 'reencode') return;

  void handleReencode(data)
    .then((out) => {
      if (out.type === 'result') {
        self.postMessage(out, [out.result.bytes]);
      } else {
        self.postMessage(out);
      }
    })
    .catch((err: unknown) => {
      const out: PdfImageWorkerOutMessage = {
        type: 'error',
        requestId: data.requestId,
        message: err instanceof Error ? err.message : 'Worker image encode failed',
      };
      self.postMessage(out);
    });
});
