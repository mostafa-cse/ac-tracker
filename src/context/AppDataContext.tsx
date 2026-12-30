import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  fetchHandleRatingHistory,
  loadCatalogWithCache,
  syncHandleSubmissions,
} from "../services/atcoderApi";
import { idbCache } from "../services/idbCache";
import type {
  CatalogData,
  PracticeList,
  PracticeListItem,
  PracticeStatus,
  RatingInfo,
  Submission,
} from "../types/atcoder";
import { computeRatingInfo, normalizeHandle, parseHandleList } from "../utils/atcoder";
import { readStorageValue, STORAGE_KEYS, writeStorageJson } from "../utils/storage";

export interface ToastMessage {
  id: number;
  kind: "info" | "success" | "error";
  text: string;
}

interface AppDataContextValue {
  catalog: CatalogData | null;
  catalogLoading: boolean;
  catalogRefreshing: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;

  handles: string[];
  setHandlesFromInput: (raw: string) => void;
  addHandle: (raw: string) => void;
  removeHandle: (handle: string) => void;

  submissions: Submission[];
  submissionsLoading: boolean;
  syncProgressText: string | null;
  submissionsError: string | null;
  syncSubmissions: (forceFull?: boolean) => Promise<void>;

  primaryRatingInfo: RatingInfo | null;
  ratingByHandle: Record<string, RatingInfo>;

  lists: PracticeList[];
  createList: (name: string, description?: string) => Promise<PracticeList>;
  renameList: (id: string, name: string, description?: string) => Promise<void>;
  deleteList: (id: string) => Promise<void>;
  addProblemToList: (listId: string, problemId: string) => Promise<boolean>;
  removeProblemFromList: (listId: string, problemId: string) => Promise<void>;
  updateListItem: (
    listId: string,
    problemId: string,
    patch: Partial<Pick<PracticeListItem, "practiceStatus" | "personalDifficulty" | "note">>,
  ) => Promise<void>;
  reorderListItems: (listId: string, orderedProblemIds: string[]) => Promise<void>;
  importList: (list: Omit<PracticeList, "id" | "createdAt" | "updatedAt">) => Promise<PracticeList>;

  toasts: ToastMessage[];
  pushToast: (kind: ToastMessage["kind"], text: string) => void;
  dismissToast: (id: number) => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

export function AppDataProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<CatalogData | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogRefreshing, setCatalogRefreshing] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [handles, setHandles] = useState<string[]>(() => {
    const saved = readStorageValue<string[]>(STORAGE_KEYS.HANDLES, []);
    return Array.isArray(saved) ? parseHandleList(saved.join(",")) : [];
  });

  const [submissionsByHandle, setSubmissionsByHandle] = useState<Record<string, Submission[]>>({});
  const [ratingByHandle, setRatingByHandle] = useState<Record<string, RatingInfo>>({});
  const [submissionsLoading, setSubmissionsLoading] = useState(() => handles.length > 0);
  const [syncProgressText, setSyncProgressText] = useState<string | null>(null);
  const [submissionsError, setSubmissionsError] = useState<string | null>(null);

  const [lists, setLists] = useState<PracticeList[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextToastId = useRef(1);
  const syncAbortRef = useRef<AbortController | null>(null);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((kind: ToastMessage["kind"], text: string) => {
    const id = nextToastId.current++;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Load catalog on mount with IndexedDB cache-first + stale background refresh.
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    loadCatalogWithCache({
      signal: controller.signal,
      onCacheLoaded: (cachedCatalog, isStale) => {
        if (!mounted) return;
        setCatalog(cachedCatalog);
        setCatalogLoading(false);
        if (isStale) setCatalogRefreshing(true);
      },
    })
      .then((fresh) => {
        if (!mounted) return;
        setCatalog(fresh);
        setCatalogError(null);
      })
      .catch((err: unknown) => {
        if (!mounted || (err instanceof DOMException && err.name === "AbortError")) return;
        setCatalogError(err instanceof Error ? err.message : "Failed to load AtCoder catalog.");
      })
      .finally(() => {
        if (!mounted) return;
        setCatalogLoading(false);
        setCatalogRefreshing(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  // Load local practice lists from IndexedDB.
  useEffect(() => {
    idbCache.getLists().then((loaded) => {
      loaded.sort((a, b) => b.updatedAt - a.updatedAt);
      setLists(loaded);
    });
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogRefreshing(true);
    setCatalogError(null);
    try {
      const fresh = await loadCatalogWithCache({ forceRefresh: true });
      setCatalog(fresh);
      pushToast("success", `Catalog refreshed (${fresh.contests.length.toLocaleString()} contests).`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Catalog refresh failed.";
      setCatalogError(message);
      pushToast("error", message);
    } finally {
      setCatalogRefreshing(false);
    }
  }, [pushToast]);

  const syncSubmissions = useCallback(
    async (forceFull = false) => {
      syncAbortRef.current?.abort();

      if (handles.length === 0) {
        setSubmissionsByHandle({});
        setRatingByHandle({});
        setSubmissionsLoading(false);
        setSyncProgressText(null);
        setSubmissionsError(null);
        return;
      }

      const controller = new AbortController();
      syncAbortRef.current = controller;
      setSubmissionsLoading(true);
      setSubmissionsError(null);
      setSyncProgressText(`Syncing ${handles.map((h) => `@${h}`).join(", ")}…`);

      try {
        const results: { key: string; subs: Submission[]; ratingInfo: RatingInfo }[] = [];
        // Sync handles sequentially so AtCoder Problems API rate limits don't collide across multi-handle bursts.
        for (const handle of handles) {
          if (controller.signal.aborted) return;
          const key = handle.toLowerCase();
          const subs = await syncHandleSubmissions(handle, {
            forceFull,
            signal: controller.signal,
            onCachedReady: (cachedSubs) => {
              if (controller.signal.aborted) return;
              setSubmissionsByHandle((prev) => ({ ...prev, [key]: cachedSubs }));
            },
            onProgress: (count) => {
              if (controller.signal.aborted) return;
              setSyncProgressText(`Syncing @${handle}: ${count.toLocaleString()} submissions…`);
            },
          });
          const history = await fetchHandleRatingHistory(handle, {
            forceRefresh: forceFull,
            signal: controller.signal,
          });
          const ratingInfo = computeRatingInfo(history);
          if (controller.signal.aborted) return;
          setRatingByHandle((prev) => ({ ...prev, [key]: ratingInfo }));
          results.push({ key, subs, ratingInfo });
        }

        if (controller.signal.aborted) return;

        const nextSubs: Record<string, Submission[]> = {};
        const nextRatings: Record<string, RatingInfo> = {};
        for (const res of results) {
          nextSubs[res.key] = res.subs;
          nextRatings[res.key] = res.ratingInfo;
        }
        setSubmissionsByHandle(nextSubs);
        setRatingByHandle(nextRatings);

        if (forceFull) {
          const total = results.reduce((sum, r) => sum + r.subs.length, 0);
          pushToast("success", `Synced ${total.toLocaleString()} submissions.`);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Failed to fetch submissions from kenkoooo API.";
        setSubmissionsError(msg);
        pushToast("error", msg);
      } finally {
        if (!controller.signal.aborted) {
          setSubmissionsLoading(false);
          setSyncProgressText(null);
        }
      }
    },
    [handles, pushToast],
  );

  useEffect(() => {
    void syncSubmissions(false);
    return () => {
      syncAbortRef.current?.abort();
    };
  }, [syncSubmissions]);

  const persistHandles = useCallback((next: string[]) => {
    setHandles(next);
    writeStorageJson(STORAGE_KEYS.HANDLES, next);
  }, []);

  const setHandlesFromInput = useCallback(
    (raw: string) => {
      const parsed = parseHandleList(raw);
      persistHandles(parsed);
      if (parsed.length > 0) {
        pushToast("info", `Tracking ${parsed.map((h) => `@${h}`).join(", ")}`);
      } else {
        pushToast("info", "Cleared tracked handles.");
      }
    },
    [persistHandles, pushToast],
  );

  const addHandle = useCallback(
    (raw: string) => {
      const cleaned = normalizeHandle(raw);
      if (!cleaned) return;
      const parsed = parseHandleList(cleaned);
      if (parsed.length === 0) {
        pushToast("error", "AtCoder handles may only contain letters, numbers, and underscores.");
        return;
      }
      const nextHandle = parsed[0];
      if (handles.some((h) => h.toLowerCase() === nextHandle.toLowerCase())) {
        pushToast("info", `@${nextHandle} is already tracked.`);
        return;
      }
      persistHandles([...handles, nextHandle]);
      pushToast("success", `Added @${nextHandle}`);
    },
    [handles, persistHandles, pushToast],
  );

  const removeHandle = useCallback(
    (handle: string) => {
      const targetKey = handle.toLowerCase();
      persistHandles(handles.filter((h) => h.toLowerCase() !== targetKey));
    },
    [handles, persistHandles],
  );

  const submissions = useMemo(() => {
    const merged: Submission[] = [];
    for (const h of handles) {
      const arr = submissionsByHandle[h.toLowerCase()];
      if (arr) merged.push(...arr);
    }
    if (handles.length > 1) {
      merged.sort((a, b) => a.epoch_second - b.epoch_second || a.id - b.id);
    }
    return merged;
  }, [handles, submissionsByHandle]);

  const primaryRatingInfo = useMemo(() => {
    if (handles.length === 0) return null;
    return ratingByHandle[handles[0].toLowerCase()] ?? null;
  }, [handles, ratingByHandle]);

  // Local-first Practice Lists CRUD.
  const saveAndSetList = useCallback(async (updated: PracticeList) => {
    await idbCache.saveList(updated);
    setLists((prev) => {
      const exists = prev.some((l) => l.id === updated.id);
      const next = exists ? prev.map((l) => (l.id === updated.id ? updated : l)) : [updated, ...prev];
      return [...next].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }, []);

  const createList = useCallback(
    async (name: string, description = "") => {
      const now = Date.now();
      const newList: PracticeList = {
        id: crypto.randomUUID ? crypto.randomUUID() : `list-${now}-${Math.random().toString(36).slice(2, 8)}`,
        name: name.trim(),
        description: description.trim(),
        createdAt: now,
        updatedAt: now,
        items: [],
      };
      await saveAndSetList(newList);
      pushToast("success", `Created list "${newList.name}".`);
      return newList;
    },
    [pushToast, saveAndSetList],
  );

  const renameList = useCallback(
    async (id: string, name: string, description?: string) => {
      const target = lists.find((l) => l.id === id);
      if (!target) return;
      await saveAndSetList({
        ...target,
        name: name.trim(),
        description: description !== undefined ? description.trim() : target.description,
        updatedAt: Date.now(),
      });
    },
    [lists, saveAndSetList],
  );

  const deleteList = useCallback(
    async (id: string) => {
      await idbCache.deleteList(id);
      setLists((prev) => prev.filter((l) => l.id !== id));
      pushToast("info", "List deleted.");
    },
    [pushToast],
  );

  const addProblemToList = useCallback(
    async (listId: string, problemId: string) => {
      const target = lists.find((l) => l.id === listId);
      if (!target) return false;
      if (target.items.some((item) => item.problemId === problemId)) {
        pushToast("info", `${problemId} is already in "${target.name}".`);
        return false;
      }
      const nextItem: PracticeListItem = {
        problemId,
        addedAt: Date.now(),
        practiceStatus: "todo" as PracticeStatus,
      };
      await saveAndSetList({
        ...target,
        updatedAt: Date.now(),
        items: [...target.items, nextItem],
      });
      pushToast("success", `Added ${problemId} to "${target.name}".`);
      return true;
    },
    [lists, pushToast, saveAndSetList],
  );

  const removeProblemFromList = useCallback(
    async (listId: string, problemId: string) => {
      const target = lists.find((l) => l.id === listId);
      if (!target) return;
      await saveAndSetList({
        ...target,
        updatedAt: Date.now(),
        items: target.items.filter((item) => item.problemId !== problemId),
      });
    },
    [lists, saveAndSetList],
  );

  const updateListItem = useCallback(
    async (
      listId: string,
      problemId: string,
      patch: Partial<Pick<PracticeListItem, "practiceStatus" | "personalDifficulty" | "note">>,
    ) => {
      const target = lists.find((l) => l.id === listId);
      if (!target) return;
      await saveAndSetList({
        ...target,
        updatedAt: Date.now(),
        items: target.items.map((item) =>
          item.problemId === problemId ? { ...item, ...patch } : item,
        ),
      });
    },
    [lists, saveAndSetList],
  );

  const reorderListItems = useCallback(
    async (listId: string, orderedProblemIds: string[]) => {
      const target = lists.find((l) => l.id === listId);
      if (!target) return;
      const byId = new Map(target.items.map((item) => [item.problemId, item]));
      const nextItems: PracticeListItem[] = [];
      for (const pid of orderedProblemIds) {
        const found = byId.get(pid);
        if (found) {
          nextItems.push(found);
          byId.delete(pid);
        }
      }
      for (const remaining of byId.values()) nextItems.push(remaining);
      await saveAndSetList({
        ...target,
        updatedAt: Date.now(),
        items: nextItems,
      });
    },
    [lists, saveAndSetList],
  );

  const importList = useCallback(
    async (incoming: Omit<PracticeList, "id" | "createdAt" | "updatedAt">) => {
      const now = Date.now();
      const created: PracticeList = {
        ...incoming,
        id: crypto.randomUUID ? crypto.randomUUID() : `list-${now}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: now,
        updatedAt: now,
      };
      await saveAndSetList(created);
      pushToast("success", `Imported list "${created.name}" (${created.items.length} problems).`);
      return created;
    },
    [pushToast, saveAndSetList],
  );

  const value = useMemo<AppDataContextValue>(
    () => ({
      catalog,
      catalogLoading,
      catalogRefreshing,
      catalogError,
      refreshCatalog,
      handles,
      setHandlesFromInput,
      addHandle,
      removeHandle,
      submissions,
      submissionsLoading,
      syncProgressText,
      submissionsError,
      syncSubmissions,
      primaryRatingInfo,
      ratingByHandle,
      lists,
      createList,
      renameList,
      deleteList,
      addProblemToList,
      removeProblemFromList,
      updateListItem,
      reorderListItems,
      importList,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      catalog,
      catalogLoading,
      catalogRefreshing,
      catalogError,
      refreshCatalog,
      handles,
      setHandlesFromInput,
      addHandle,
      removeHandle,
      submissions,
      submissionsLoading,
      syncProgressText,
      submissionsError,
      syncSubmissions,
      primaryRatingInfo,
      ratingByHandle,
      lists,
      createList,
      renameList,
      deleteList,
      addProblemToList,
      removeProblemFromList,
      updateListItem,
      reorderListItems,
      importList,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error("useAppData must be used inside AppDataProvider");
  return ctx;
}
