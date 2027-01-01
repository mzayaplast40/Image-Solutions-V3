import { DEFAULT_BRAND_KIT, type BrandFontEntry, type BrandKit, type StudioDocument } from './types.ts';

const DB_NAME = 'design-studio-pro-db';
const DB_VERSION = 1;
const STORE_BRAND = 'brand-kit';
const STORE_PROJECTS = 'projects';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BRAND)) db.createObjectStore(STORE_BRAND, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function loadBrandKit(): Promise<BrandKit> {
  try {
    const db = await openDb();
    return await new Promise<BrandKit>((resolve) => {
      const tx = db.transaction(STORE_BRAND, 'readonly');
      const req = tx.objectStore(STORE_BRAND).get('default-brand');
      req.onsuccess = () => {
        const res = req.result as BrandKit | undefined;
        resolve(res ? { ...DEFAULT_BRAND_KIT, ...res } : { ...DEFAULT_BRAND_KIT });
      };
      req.onerror = () => resolve({ ...DEFAULT_BRAND_KIT });
    });
  } catch {
    return { ...DEFAULT_BRAND_KIT };
  }
}

export async function saveBrandKit(kit: BrandKit): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BRAND, 'readwrite');
      tx.objectStore(STORE_BRAND).put({ ...kit, id: 'default-brand', updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save Brand Kit'));
    });
  } catch {
    // Graceful silent fallback in private/restricted browsers
  }
}

export async function saveStudioProject(doc: StudioDocument): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put({ ...doc, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save project'));
    });
  } catch {
    // Ignore when storage quota or IndexedDB is unavailable
  }
}

export async function listStudioProjects(): Promise<StudioDocument[]> {
  try {
    const db = await openDb();
    return await new Promise<StudioDocument[]>((resolve) => {
      const tx = db.transaction(STORE_PROJECTS, 'readonly');
      const req = tx.objectStore(STORE_PROJECTS).getAll();
      req.onsuccess = () => {
        const list = (req.result as StudioDocument[] | undefined) ?? [];
        resolve(list.sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20));
      };
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Registers an uploaded local font file in the browser FontFace registry and returns
 * a persistable BrandFontEntry for IndexedDB offline reuse.
 */
export async function registerUploadedFont(file: File): Promise<BrandFontEntry> {
  const rawName = file.name.replace(/\.[^.]+$/, '').replace(/["'\\]/g, '').trim() || 'CustomBrandFont';
  const buffer = await file.arrayBuffer();
  const face = new FontFace(rawName, buffer);
  await face.load();
  document.fonts.add(face);
  return {
    id: `font-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    family: rawName,
    dataBase64: arrayBufferToBase64(buffer),
    mimeType: file.type || 'font/woff2',
  };
}

export async function hydrateBrandFonts(fonts: BrandFontEntry[]): Promise<void> {
  for (const entry of fonts) {
    try {
      const buf = base64ToArrayBuffer(entry.dataBase64);
      const face = new FontFace(entry.family, buf);
      await face.load();
      document.fonts.add(face);
    } catch {
      // Skip malformed cached font gracefully
    }
  }
}
