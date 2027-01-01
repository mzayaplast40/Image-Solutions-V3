import type { BatchItem, ExportFormat } from './types';

export const MAX_BATCH_FILES = 50;

export function createBatchItemsFromFiles(
  files: FileList | File[],
  existingCount: number
): BatchItem[] {
  const allowed = Math.max(0, MAX_BATCH_FILES - existingCount);
  const picked = Array.from(files)
    .filter((f) => f.type.startsWith('image/'))
    .slice(0, allowed);

  return picked.map((file, idx) => ({
    id: `batch-${Date.now()}-${existingCount + idx}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    name: file.name,
    status: 'queued',
    progress: 0,
    blob: null,
    previewUrl: URL.createObjectURL(file),
    resultUrl: null,
    error: null,
    fgRatio: 0,
    width: 0,
    height: 0,
  }));
}

export function revokeBatchItemUrls(item: BatchItem): void {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
}

/**
 * Concurrency-bounded parallel-safe queue processor.
 * Uses concurrency 1 for heavy ONNX GPU/WASM worker inference, 2 for Fast CPU engine.
 */
export async function runBatchQueue(
  items: BatchItem[],
  concurrency: number,
  workerFn: (item: BatchItem, onProgress: (pct: number) => void) => Promise<{
    blob: Blob;
    fgRatio: number;
    width: number;
    height: number;
  }>,
  onItemUpdate: (id: string, patch: Partial<BatchItem>) => void,
  signal: AbortSignal
): Promise<void> {
  const pending = items.filter((item) => item.status === 'queued' || item.status === 'error');
  if (pending.length === 0) return;

  let cursor = 0;
  const maxWorkers = Math.max(1, Math.min(concurrency, pending.length));

  const runner = async (): Promise<void> => {
    while (cursor < pending.length && !signal.aborted) {
      const idx = cursor++;
      const item = pending[idx];
      if (!item) break;

      onItemUpdate(item.id, { status: 'processing', progress: 12, error: null });
      try {
        const res = await workerFn(item, (pct) => {
          if (!signal.aborted) {
            onItemUpdate(item.id, { progress: Math.max(12, Math.min(99, pct)) });
          }
        });
        if (signal.aborted) break;
        const resultUrl = URL.createObjectURL(res.blob);
        onItemUpdate(item.id, {
          status: 'done',
          progress: 100,
          blob: res.blob,
          resultUrl,
          fgRatio: res.fgRatio,
          width: res.width,
          height: res.height,
          error: null,
        });
      } catch (err) {
        if (signal.aborted) break;
        onItemUpdate(item.id, {
          status: 'error',
          progress: 0,
          error: err instanceof Error ? err.message : 'Processing failed',
        });
      }
    }
  };

  await Promise.all(Array.from({ length: maxWorkers }, () => runner()));
}

function safeBaseName(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_\-\u0600-\u06FF]+/g, '-');
  return base.slice(0, 64) || 'image';
}

/**
 * Lazy-loads JSZip only when the user exports the batch ZIP archive.
 */
export async function buildBatchZipBlob(
  items: BatchItem[],
  format: ExportFormat
): Promise<Blob> {
  const doneItems = items.filter((item) => item.status === 'done' && item.blob);
  if (doneItems.length === 0) {
    throw new Error('No completed images to export.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const ext = format === 'mask' ? 'png' : format;
  const suffix = format === 'mask' ? 'mask' : 'cutout';
  const usedNames = new Map<string, number>();

  for (const item of doneItems) {
    if (!item.blob) continue;
    const base = `${safeBaseName(item.name)}-${suffix}`;
    const count = usedNames.get(base) ?? 0;
    usedNames.set(base, count + 1);
    const filename = count === 0 ? `${base}.${ext}` : `${base}-${count + 1}.${ext}`;
    zip.file(filename, item.blob);
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
