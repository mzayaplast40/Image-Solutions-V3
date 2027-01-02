import type { BrandKitConfig, CaptionStylePreset, TranscriptWord } from './types.ts';

const DB_NAME = 'ai-caption-studio-db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'partial_runs';
const STORE_BRAND_KIT = 'brand_kits';
const STORE_PRESETS = 'custom_presets';

export interface PartialTranscriptionState {
  jobKey: string;
  fileName: string;
  modelId: string;
  language: string;
  completedChunkIndex: number;
  totalChunks: number;
  words: TranscriptWord[];
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'jobKey' });
        }
        if (!db.objectStoreNames.contains(STORE_BRAND_KIT)) {
          db.createObjectStore(STORE_BRAND_KIT, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PRESETS)) {
          db.createObjectStore(STORE_PRESETS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePartialTranscriptionState(
  state: PartialTranscriptionState
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(state);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function loadPartialTranscriptionState(
  jobKey: string
): Promise<PartialTranscriptionState | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).get(jobKey);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as PartialTranscriptionState | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function clearPartialTranscriptionState(jobKey: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(jobKey);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function saveBrandKit(brandKit: BrandKitConfig): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_BRAND_KIT, 'readwrite');
    tx.objectStore(STORE_BRAND_KIT).put({ id: 'default', ...brandKit });
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function loadBrandKit(): Promise<BrandKitConfig | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_BRAND_KIT, 'readonly');
    const req = tx.objectStore(STORE_BRAND_KIT).get('default');
    req.onsuccess = () => {
      db.close();
      resolve((req.result as (BrandKitConfig & { id: string }) | undefined) ?? null);
    };
    req.onerror = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function saveCustomPreset(preset: CaptionStylePreset): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PRESETS, 'readwrite');
    tx.objectStore(STORE_PRESETS).put(preset);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
}

export async function loadCustomPresets(): Promise<CaptionStylePreset[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_PRESETS, 'readonly');
    const req = tx.objectStore(STORE_PRESETS).getAll();
    req.onsuccess = () => {
      db.close();
      resolve((req.result as CaptionStylePreset[] | undefined) ?? []);
    };
    req.onerror = () => {
      db.close();
      resolve([]);
    };
  });
}
