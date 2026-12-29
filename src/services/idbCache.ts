import type { ContestParticipation, PracticeList, RawContest, RawContestProblem, RawMergedProblem, RawProblemModel, Submission } from "../types/atcoder";

const DB_NAME = "ac-tracker-db";
const DB_VERSION = 1;

export const STORE_CATALOG = "catalog";
export const STORE_SUBMISSIONS = "submissions";
export const STORE_RATINGS = "ratingHistory";
export const STORE_LISTS = "practiceLists";

export interface CachedCatalogPayload {
  key: "v1";
  contests: RawContest[];
  mergedProblems: RawMergedProblem[];
  contestProblems: RawContestProblem[];
  problemModels: Record<string, RawProblemModel>;
  updatedAt: number;
}

export interface CachedSubmissionsPayload {
  handleKey: string;
  handle: string;
  submissions: Submission[];
  lastSyncedSecond: number;
  updatedAt: number;
}

export interface CachedRatingPayload {
  handleKey: string;
  handle: string;
  history: ContestParticipation[];
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_CATALOG)) {
          db.createObjectStore(STORE_CATALOG, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(STORE_SUBMISSIONS)) {
          db.createObjectStore(STORE_SUBMISSIONS, { keyPath: "handleKey" });
        }
        if (!db.objectStoreNames.contains(STORE_RATINGS)) {
          db.createObjectStore(STORE_RATINGS, { keyPath: "handleKey" });
        }
        if (!db.objectStoreNames.contains(STORE_LISTS)) {
          db.createObjectStore(STORE_LISTS, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

async function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

async function idbPut<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) ?? []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbDelete(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export const idbCache = {
  getCatalog: () => idbGet<CachedCatalogPayload>(STORE_CATALOG, "v1"),
  saveCatalog: (payload: CachedCatalogPayload) => idbPut(STORE_CATALOG, payload),

  getSubmissions: (handle: string) =>
    idbGet<CachedSubmissionsPayload>(STORE_SUBMISSIONS, handle.toLowerCase()),
  saveSubmissions: (payload: CachedSubmissionsPayload) =>
    idbPut(STORE_SUBMISSIONS, payload),
  clearSubmissions: (handle: string) =>
    idbDelete(STORE_SUBMISSIONS, handle.toLowerCase()),

  getRatingHistory: (handle: string) =>
    idbGet<CachedRatingPayload>(STORE_RATINGS, handle.toLowerCase()),
  saveRatingHistory: (payload: CachedRatingPayload) =>
    idbPut(STORE_RATINGS, payload),

  getLists: () => idbGetAll<PracticeList>(STORE_LISTS),
  saveList: (list: PracticeList) => idbPut(STORE_LISTS, list),
  deleteList: (id: string) => idbDelete(STORE_LISTS, id),
};
