import type { EditorAutosavePayload } from './types.ts';

const DB_NAME = 'image-solutions-pdf-editor-v1';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';

const memoryFallback = new Map<string, EditorAutosavePayload>();

function canUseIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'docKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

export function buildEditorDocKey(fileName: string, sizeBytes: number): string {
  return `${fileName.trim().toLowerCase()}::${sizeBytes}`;
}

export async function saveEditorDraft(payload: EditorAutosavePayload): Promise<void> {
  if (!canUseIndexedDb()) {
    memoryFallback.set(payload.docKey, payload);
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB save failed'));
    });
  } finally {
    db.close();
  }
}

export async function loadEditorDraft(docKey: string): Promise<EditorAutosavePayload | null> {
  if (!canUseIndexedDb()) {
    return memoryFallback.get(docKey) ?? null;
  }
  const db = await openDb();
  try {
    return await new Promise<EditorAutosavePayload | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(docKey);
      req.onsuccess = () => resolve((req.result as EditorAutosavePayload | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
    });
  } finally {
    db.close();
  }
}

export async function deleteEditorDraft(docKey: string): Promise<void> {
  if (!canUseIndexedDb()) {
    memoryFallback.delete(docKey);
    return;
  }
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(docKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
    });
  } finally {
    db.close();
  }
}
