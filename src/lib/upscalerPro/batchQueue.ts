import { MAX_BATCH_UPSCALE_FILES, type BatchUpscaleItem, type UpscaleExportFormat } from './types';

export function createBatchUpscaleItems(
  files: FileList | File[],
  existingCount: number
): BatchUpscaleItem[] {
  const allowed = Math.max(0, MAX_BATCH_UPSCALE_FILES - existingCount);
  return Array.from(files)
    .filter((f) => f.type.startsWith('image/'))
    .slice(0, allowed)
    .map((file, idx) => ({
      id: `up-${Date.now()}-${existingCount + idx}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      name: file.name,
      status: 'queued',
      progress: 0,
      blob: null,
      previewUrl: URL.createObjectURL(file),
      resultUrl: null,
      error: null,
      outWidth: 0,
      outHeight: 0,
      outBytes: 0,
    }));
}

export function revokeBatchUpscaleUrls(item: BatchUpscaleItem): void {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
}

/**
 * Concurrency-bounded queue (1 for ONNX neural worker, 2 for Light engine).
 */
export async function runBatchUpscaleQueue(
  items: BatchUpscaleItem[],
  concurrency: number,
  processor: (
    item: BatchUpscaleItem,
    onProgress: (pct: number) => void
  ) => Promise<{ blob: Blob; width: number; height: number }>,
  onUpdate: (id: string, patch: Partial<BatchUpscaleItem>) => void,
  signal: AbortSignal
): Promise<void> {
  const pending = items.filter((i) => i.status === 'queued' || i.status === 'error');
  if (pending.length === 0) return;

  let cursor = 0;
  const maxWorkers = Math.max(1, Math.min(concurrency, pending.length));

  const worker = async (): Promise<void> => {
    while (cursor < pending.length && !signal.aborted) {
      const item = pending[cursor++];
      if (!item) break;
      onUpdate(item.id, { status: 'processing', progress: 8, error: null });
      try {
        const res = await processor(item, (pct) => {
          if (!signal.aborted) onUpdate(item.id, { progress: Math.max(8, Math.min(99, pct)) });
        });
        if (signal.aborted) break;
        const resultUrl = URL.createObjectURL(res.blob);
        onUpdate(item.id, {
          status: 'done',
          progress: 100,
          blob: res.blob,
          resultUrl,
          outWidth: res.width,
          outHeight: res.height,
          outBytes: res.blob.size,
          error: null,
        });
      } catch (err) {
        if (signal.aborted) break;
        onUpdate(item.id, {
          status: 'error',
          progress: 0,
          error: err instanceof Error ? err.message : 'Failed',
        });
      }
    }
  };

  await Promise.all(Array.from({ length: maxWorkers }, () => worker()));
}

function safeName(raw: string): string {
  return raw.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]+/g, '-').slice(0, 64) || 'image';
}

export function exportFormatToExt(fmt: UpscaleExportFormat): string {
  return fmt === 'jpeg' ? 'jpg' : fmt;
}

export async function buildBatchUpscaleZip(
  items: BatchUpscaleItem[],
  format: UpscaleExportFormat
): Promise<Blob> {
  const done = items.filter((i) => i.status === 'done' && i.blob);
  if (done.length === 0) throw new Error('No completed images.');

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const ext = exportFormatToExt(format);
  const used = new Map<string, number>();

  for (const item of done) {
    if (!item.blob) continue;
    const base = `${safeName(item.name)}-upscaled`;
    const c = used.get(base) ?? 0;
    used.set(base, c + 1);
    const filename = c === 0 ? `${base}.${ext}` : `${base}-${c + 1}.${ext}`;
    zip.file(filename, item.blob);
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

/**
 * Encodes a canvas into PNG, JPG, WebP, or AVIF (falls back cleanly to WebP if browser lacks AVIF encoder).
 */
export async function encodeCanvasBlob(
  canvas: HTMLCanvasElement,
  format: UpscaleExportFormat,
  qualityPct: number
): Promise<{ blob: Blob; actualFormat: UpscaleExportFormat }> {
  const q = format === 'png' ? undefined : Math.max(0.1, Math.min(1, qualityPct / 100));
  const mime =
    format === 'jpeg'
      ? 'image/jpeg'
      : format === 'webp'
      ? 'image/webp'
      : format === 'avif'
      ? 'image/avif'
      : 'image/png';

  let targetCanvas = canvas;
  let tempCanvas: HTMLCanvasElement | null = null;
  if (format === 'jpeg') {
    tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    const ctx = tempCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
      ctx.drawImage(canvas, 0, 0);
      targetCanvas = tempCanvas;
    }
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    targetCanvas.toBlob((b) => resolve(b), mime, q)
  );

  if (tempCanvas) {
    tempCanvas.width = 0;
    tempCanvas.height = 0;
  }

  // Some browsers silently return image/png when asked for image/avif
  if (blob && format === 'avif' && blob.type !== 'image/avif') {
    const webpBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', q)
    );
    if (webpBlob) return { blob: webpBlob, actualFormat: 'webp' };
  }

  if (!blob) {
    throw new Error(`Could not encode ${format}.`);
  }
  return { blob, actualFormat: format };
}
