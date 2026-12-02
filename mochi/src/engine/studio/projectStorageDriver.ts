// Low-level persistence driver for Studio project files:
// Native Rust Tauri disk -> Browser IndexedDB -> localStorage fallback.

import { isTauri } from '../../native/tauriBridge';
import {
  deleteNativeProject,
  listNativeProjects,
  readNativeProject,
  writeNativeProject
} from '../../native/tauriProjectBridge';
import type { LocalStudioProject } from './projectFileStore';

const IDB_NAME = 'mochi_studio_projects_db';
const IDB_STORE = 'projects';
const LS_KEY = 'mochi.studio.projects.v1';

export function byteLengthOf(text: string): number {
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).byteLength : text.length * 2;
}

export function getProjectStorageLabel(): string {
  if (isTauri()) return 'Native Disk (.mochi)';
  if (typeof indexedDB !== 'undefined') return 'Browser IndexedDB';
  return 'Local Storage';
}

let memoryFallback: Record<string, LocalStudioProject> = {};

function readLsMap(): Record<string, LocalStudioProject> {
  if (typeof window === 'undefined' || !window.localStorage) return { ...memoryFallback };
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalStudioProject>) : {};
  } catch {
    return { ...memoryFallback };
  }
}

function writeLsMap(map: Record<string, LocalStudioProject>): void {
  memoryFallback = { ...map };
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(LS_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota errors when IndexedDB is primary */
  }
}

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll(): Promise<LocalStudioProject[] | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as LocalStudioProject[]) : []);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet(id: string): Promise<LocalStudioProject | null | undefined> {
  const db = await openIdb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as LocalStudioProject | undefined) ?? null);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

async function idbPut(project: LocalStudioProject): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(project);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function idbDelete(id: string): Promise<boolean> {
  const db = await openIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function driverListProjects(): Promise<LocalStudioProject[]> {
  if (isTauri()) {
    const summaries = await listNativeProjects().catch(() => null);
    if (summaries) {
      const out: LocalStudioProject[] = [];
      for (const s of summaries) {
        const raw = await readNativeProject(s.id).catch(() => null);
        if (!raw) continue;
        try {
          const parsed = JSON.parse(raw) as LocalStudioProject;
          if (parsed?.archive) out.push({ ...parsed, filePath: s.filePath, sizeBytes: s.sizeBytes });
        } catch {
          /* skip malformed file */
        }
      }
      return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
  }
  const idbList = await idbGetAll();
  const list = idbList ?? Object.values(readLsMap());
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function driverGetProject(id: string): Promise<LocalStudioProject | null> {
  if (isTauri()) {
    const raw = await readNativeProject(id).catch(() => null);
    if (raw) {
      try {
        return JSON.parse(raw) as LocalStudioProject;
      } catch {
        return null;
      }
    }
  }
  const fromIdb = await idbGet(id);
  if (fromIdb !== undefined) return fromIdb;
  return readLsMap()[id] ?? null;
}

export async function driverPutProject(record: LocalStudioProject): Promise<LocalStudioProject> {
  if (isTauri()) {
    const savedPath = await writeNativeProject(record.id, JSON.stringify(record)).catch(() => null);
    if (savedPath) {
      record.filePath = savedPath;
      return record;
    }
  }
  const storedInIdb = await idbPut(record);
  if (!storedInIdb) {
    const map = readLsMap();
    map[record.id] = record;
    writeLsMap(map);
  }
  return record;
}

export async function driverDeleteProject(id: string): Promise<boolean> {
  if (isTauri()) {
    const ok = await deleteNativeProject(id).catch(() => null);
    if (ok !== null) return ok;
  }
  const okIdb = await idbDelete(id);
  const map = readLsMap();
  const existed = Boolean(map[id]);
  if (existed) {
    delete map[id];
    writeLsMap(map);
  }
  return okIdb || existed;
}
