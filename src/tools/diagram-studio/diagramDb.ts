import { type DiagramDocument, migrateDiagramDocument } from './types.ts';

export interface SavedDiagramProject {
  id: string;
  title: string;
  updatedAt: number;
  nodeCount: number;
  document: DiagramDocument;
}

export interface DiagramSnapshot {
  snapshotId: string;
  projectId: string;
  label: string;
  createdAt: number;
  document: DiagramDocument;
}

const DB_NAME = 'diagram_studio_db_v1';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_SNAPSHOTS = 'snapshots';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          const store = db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'snapshotId' });
          store.createIndex('projectId', 'projectId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveProjectToDb(doc: DiagramDocument): Promise<void> {
  const db = await openDb();
  const entry: SavedDiagramProject = {
    id: doc.id,
    title: doc.title,
    updatedAt: doc.updatedAt,
    nodeCount: doc.nodes.length,
    document: doc,
  };
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).put(entry);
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

export async function listProjectsFromDb(): Promise<SavedDiagramProject[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readonly');
    const req = tx.objectStore(STORE_PROJECTS).getAll();
    req.onsuccess = () => {
      db.close();
      const rows = (Array.isArray(req.result) ? req.result : []) as SavedDiagramProject[];
      rows.sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows.map((r) => ({ ...r, document: migrateDiagramDocument(r.document) })));
    };
    req.onerror = () => {
      db.close();
      resolve([]);
    };
  });
}

export async function deleteProjectFromDb(projectId: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_PROJECTS, 'readwrite');
    tx.objectStore(STORE_PROJECTS).delete(projectId);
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

export async function saveSnapshotToDb(doc: DiagramDocument, label: string): Promise<DiagramSnapshot> {
  const snapshot: DiagramSnapshot = {
    snapshotId: `snap-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    projectId: doc.id,
    label,
    createdAt: Date.now(),
    document: doc,
  };
  const db = await openDb();
  if (!db) return snapshot;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).put(snapshot);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      resolve();
    };
  });
  return snapshot;
}

export async function listSnapshotsFromDb(projectId: string): Promise<DiagramSnapshot[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
    const idx = tx.objectStore(STORE_SNAPSHOTS).index('projectId');
    const req = idx.getAll(projectId);
    req.onsuccess = () => {
      db.close();
      const rows = (Array.isArray(req.result) ? req.result : []) as DiagramSnapshot[];
      rows.sort((a, b) => b.createdAt - a.createdAt);
      resolve(rows.map((r) => ({ ...r, document: migrateDiagramDocument(r.document) })));
    };
    req.onerror = () => {
      db.close();
      resolve([]);
    };
  });
}
