import { TOOLS } from '../registry/tools.ts';
import type { ToolDefinition } from '../types/tools.ts';

export interface ChainedToolOutput {
  id: string;
  file: File;
  fileName: string;
  mimeType: string;
  size: number;
  sourceToolId: string;
  createdAt: number;
}

const DB_NAME = 'image_solutions_chain_v1';
const DB_VERSION = 1;
const STORE_NAME = 'entries';
const KEY_LATEST_OUTPUT = 'latest_output';
const KEY_PENDING_INPUT = 'pending_input';
const ENTRY_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_IDB_FILE_BYTES = 80 * 1024 * 1024; // 80 MB safety cap for IndexedDB

let memoryLatestOutput: ChainedToolOutput | null = null;
let memoryPendingInput: ChainedToolOutput | null = null;

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  json: 'application/json;charset=utf-8',
  xml: 'application/xml;charset=utf-8',
  html: 'text/html;charset=utf-8',
  css: 'text/css;charset=utf-8',
  js: 'text/javascript;charset=utf-8',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
};

function getExtension(name: string): string {
  const clean = name.split('?')[0].split('#')[0];
  const dot = clean.lastIndexOf('.');
  if (dot < 0 || dot === clean.length - 1) return '';
  return clean.slice(dot + 1).toLowerCase();
}

function inferMimeType(fileName: string, rawType?: string): string {
  if (rawType && rawType !== 'application/octet-stream') return rawType;
  const ext = getExtension(fileName);
  return EXT_TO_MIME[ext] ?? rawType ?? 'application/octet-stream';
}

function openChainDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbPut(key: string, value: ChainedToolOutput): Promise<void> {
  if (value.size > MAX_IDB_FILE_BYTES) return;
  const db = await openChainDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbGet(key: string): Promise<ChainedToolOutput | null> {
  const db = await openChainDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        const result = req.result as ChainedToolOutput | undefined;
        if (!result || !result.file || Date.now() - result.createdAt > ENTRY_TTL_MS) {
          resolve(null);
          return;
        }
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openChainDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function makeChainOutput(file: File, sourceToolId: string): ChainedToolOutput {
  const mimeType = inferMimeType(file.name, file.type);
  const normalizedFile =
    file.type && file.type !== 'application/octet-stream'
      ? file
      : new File([file], file.name, { type: mimeType, lastModified: Date.now() });
  return {
    id: `${sourceToolId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    file: normalizedFile,
    fileName: normalizedFile.name,
    mimeType,
    size: normalizedFile.size,
    sourceToolId,
    createdAt: Date.now(),
  };
}

export async function saveChainOutput(file: File, sourceToolId: string): Promise<ChainedToolOutput> {
  const entry = makeChainOutput(file, sourceToolId);
  memoryLatestOutput = entry;
  await idbPut(KEY_LATEST_OUTPUT, entry);
  return entry;
}

export async function getLatestChainOutput(): Promise<ChainedToolOutput | null> {
  if (memoryLatestOutput && Date.now() - memoryLatestOutput.createdAt <= ENTRY_TTL_MS) {
    return memoryLatestOutput;
  }
  const stored = await idbGet(KEY_LATEST_OUTPUT);
  if (stored) {
    memoryLatestOutput = stored;
    return stored;
  }
  memoryLatestOutput = null;
  return null;
}

export async function clearChainOutput(): Promise<void> {
  memoryLatestOutput = null;
  await idbDelete(KEY_LATEST_OUTPUT);
}

export async function savePendingChainFile(file: File, sourceToolId: string): Promise<ChainedToolOutput> {
  const entry = makeChainOutput(file, sourceToolId);
  memoryPendingInput = entry;
  await idbPut(KEY_PENDING_INPUT, entry);
  return entry;
}

export async function getPendingChainFile(): Promise<ChainedToolOutput | null> {
  if (memoryPendingInput && Date.now() - memoryPendingInput.createdAt <= ENTRY_TTL_MS) {
    return memoryPendingInput;
  }
  const stored = await idbGet(KEY_PENDING_INPUT);
  if (stored) {
    memoryPendingInput = stored;
    return stored;
  }
  memoryPendingInput = null;
  return null;
}

export async function clearPendingChainFile(): Promise<void> {
  memoryPendingInput = null;
  await idbDelete(KEY_PENDING_INPUT);
}

/**
 * Checks whether a candidate tool genuinely accepts the produced file format.
 */
export function toolAcceptsOutputFile(tool: ToolDefinition, fileName: string, mimeType: string): boolean {
  if (tool.status !== 'available') return false;
  const ext = getExtension(fileName).toUpperCase();
  const mime = mimeType.toLowerCase();
  const supported = tool.supportedInputFormats.map((f) => f.toUpperCase());

  if (supported.length === 0) return false;
  if (ext && supported.some((s) => s === ext || s.includes(ext))) return true;
  if (ext === 'JPEG' && supported.includes('JPG')) return true;
  if (ext === 'JPG' && supported.includes('JPEG')) return true;
  if (mime.startsWith('image/') && supported.some((s) => ['PNG', 'JPG', 'JPEG', 'WEBP', 'IMAGE'].includes(s))) {
    return true;
  }
  if (mime === 'application/pdf' && supported.includes('PDF')) return true;
  if (
    (mime.includes('spreadsheet') || mime.includes('excel') || ext === 'XLSX' || ext === 'XLS') &&
    supported.some((s) => s === 'XLSX' || s === 'XLS' || s === 'EXCEL')
  ) {
    return true;
  }
  if ((mime.startsWith('text/csv') || ext === 'CSV') && supported.includes('CSV')) return true;
  if (
    (mime.startsWith('text/') || mime.includes('json') || mime.includes('xml')) &&
    supported.some((s) => ['TXT', 'TEXT', 'MD', 'JSON', 'XML', 'HTML', 'CSS'].includes(s))
  ) {
    return true;
  }
  if (mime.startsWith('video/') && supported.some((s) => ['MP4', 'WEBM', 'MOV', 'VIDEO'].includes(s))) {
    return true;
  }
  if (mime.startsWith('audio/') && supported.some((s) => ['MP3', 'WAV', 'OGG', 'AUDIO'].includes(s))) {
    return true;
  }
  return false;
}

/**
 * Selects 2 to 3 complementary tools that accept the generated output file.
 * Prioritizes explicit relatedToolIds first, then popular compatible tools.
 */
export function getSuggestedNextTools(
  sourceTool: ToolDefinition,
  fileName: string,
  mimeType: string,
  maxCount = 3
): ToolDefinition[] {
  const picked: ToolDefinition[] = [];
  const seen = new Set<string>([sourceTool.id]);

  const tryPick = (candidate: ToolDefinition | undefined) => {
    if (!candidate || seen.has(candidate.id) || candidate.status !== 'available') return;
    if (!toolAcceptsOutputFile(candidate, fileName, mimeType)) return;
    seen.add(candidate.id);
    picked.push(candidate);
  };

  for (const relId of sourceTool.relatedToolIds) {
    if (picked.length >= maxCount) break;
    tryPick(TOOLS.find((t) => t.id === relId));
  }

  if (picked.length < maxCount) {
    const ext = getExtension(fileName).toLowerCase();
    const mime = mimeType.toLowerCase();
    const fallbackPriorityIds =
      mime === 'application/pdf' || ext === 'pdf'
        ? ['compress-pdf', 'merge-pdf', 'pdf-to-images', 'protect-pdf', 'sign-pdf', 'pdf-assets-extractor']
        : mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'bmp'].includes(ext)
        ? ['compress-image', 'resize-image', 'image-converter', 'crop-image', 'watermark-image', 'color-blindness-simulator']
        : ext === 'xlsx' || ext === 'xls' || ext === 'csv'
        ? ['excel-to-charts-dashboard', 'excel-table-studio', 'excel-cleaner-deduper']
        : ['code-formatter-minifier', 'word-character-counter', 'smart-text-diff-similarity'];

    for (const id of fallbackPriorityIds) {
      if (picked.length >= maxCount) break;
      tryPick(TOOLS.find((t) => t.id === id));
    }
  }

  if (picked.length < maxCount) {
    for (const candidate of TOOLS) {
      if (picked.length >= maxCount) break;
      tryPick(candidate);
    }
  }

  return picked;
}

function dataUrlToFile(dataUrl: string, fileName: string): File | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(5, commaIdx);
    const body = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^([^;,]+)/);
    const mime = inferMimeType(fileName, mimeMatch ? mimeMatch[1] : undefined);
    if (header.includes(';base64')) {
      const binary = atob(body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new File([bytes], fileName, { type: mime, lastModified: Date.now() });
    }
    const decoded = decodeURIComponent(body);
    return new File([decoded], fileName, { type: mime, lastModified: Date.now() });
  } catch {
    return null;
  }
}

export function formatChainFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Installs a lightweight, reversible observer that captures files exported via
 * <a download href="blob:..."> or <a download href="data:..."> inside active tools
 * so Smart Tool Chaining works seamlessly across all tools without duplicating boilerplate.
 */
export function installDownloadOutputObserver(
  getActiveToolId: () => string | null,
  onOutputCaptured: (file: File, sourceToolId: string) => void
): () => void {
  if (typeof window === 'undefined' || typeof URL === 'undefined') {
    return () => {};
  }

  const blobRegistry = new Map<string, Blob>();
  const origCreateObjectURL = URL.createObjectURL.bind(URL);
  const origRevokeObjectURL = URL.revokeObjectURL.bind(URL);
  const origAnchorClick = HTMLAnchorElement.prototype.click;

  let lastSignature = '';
  let lastCaptureTs = 0;

  const emitCapture = (blob: Blob, rawFileName: string) => {
    const toolId = getActiveToolId();
    if (!toolId || blob.size <= 0) return;

    const cleanName = (rawFileName || 'output').trim() || 'output';
    const signature = `${toolId}:${cleanName}:${blob.size}`;
    const now = Date.now();
    if (signature === lastSignature && now - lastCaptureTs < 1500) return;
    lastSignature = signature;
    lastCaptureTs = now;

    const mime = inferMimeType(cleanName, blob.type);
    const file =
      blob instanceof File && blob.name === cleanName && blob.type
        ? blob
        : new File([blob], cleanName, { type: mime, lastModified: now });
    onOutputCaptured(file, toolId);
  };

  const inspectAnchor = (anchor: HTMLAnchorElement) => {
    const toolId = getActiveToolId();
    if (!toolId || !anchor.hasAttribute('download')) return;
    const href = anchor.getAttribute('href') || '';
    if (!href) return;
    const downloadName = anchor.getAttribute('download') || 'output';

    if (href.startsWith('blob:')) {
      const registered = blobRegistry.get(href);
      if (registered) {
        emitCapture(registered, downloadName);
        return;
      }
      void fetch(href)
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => {
          if (blob) emitCapture(blob, downloadName);
        })
        .catch(() => {
          // Ignore revoked or unreachable blob URLs
        });
    } else if (href.startsWith('data:')) {
      const file = dataUrlToFile(href, downloadName);
      if (file) emitCapture(file, downloadName);
    }
  };

  URL.createObjectURL = (obj: Blob | MediaSource): string => {
    const url = origCreateObjectURL(obj);
    if (obj instanceof Blob) {
      blobRegistry.set(url, obj);
      if (blobRegistry.size > 24) {
        const oldestKey = blobRegistry.keys().next().value;
        if (oldestKey) blobRegistry.delete(oldestKey);
      }
    }
    return url;
  };

  URL.revokeObjectURL = (url: string): void => {
    origRevokeObjectURL(url);
    window.setTimeout(() => {
      blobRegistry.delete(url);
    }, 3000);
  };

  HTMLAnchorElement.prototype.click = function patchedAnchorClick() {
    inspectAnchor(this);
    return origAnchorClick.call(this);
  };

  const handleDocumentClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest?.('a[download]') as HTMLAnchorElement | null;
    if (anchor) inspectAnchor(anchor);
  };

  document.addEventListener('click', handleDocumentClick, true);

  return () => {
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    HTMLAnchorElement.prototype.click = origAnchorClick;
    document.removeEventListener('click', handleDocumentClick, true);
    blobRegistry.clear();
  };
}
