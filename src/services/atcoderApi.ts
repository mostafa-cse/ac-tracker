import type {
  CatalogData,
  Contest,
  ContestParticipation,
  ContestProblemSlot,
  Problem,
  RawContest,
  RawContestProblem,
  RawMergedProblem,
  RawProblemModel,
  Submission,
} from "../types/atcoder";
import {
  classifyContest,
  clipDifficulty,
  compareProblemIndex,
  getContestColumnKey,
  getRatedTarget,
  getShortContestName,
} from "../utils/atcoder";
import { idbCache, type CachedCatalogPayload } from "./idbCache";

const PROXY_BASE = "/api/kenkoooo";
const DIRECT_BASE = "https://kenkoooo.com/atcoder";

const CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const ALWAYS_REFETCH_OVERLAP_SECONDS = 48 * 3600;
const MAX_PAGE_SIZE = 500;
const PAGE_DELAY_MS = 320;
const MAX_FETCH_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 1000;

let inFlightCatalogFetch: Promise<CatalogData> | null = null;

function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === "AbortError";
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

async function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return;
  if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
  await new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function getRetryDelayMs(res: Response | null, attempt: number): number {
  const retryAfter = res?.headers?.get("retry-after");
  if (retryAfter) {
    const sec = Number.parseFloat(retryAfter);
    if (Number.isFinite(sec) && sec > 0) {
      return Math.min(15000, Math.round(sec * 1000));
    }
  }
  return Math.min(10000, RETRY_BASE_DELAY_MS * 2 ** attempt);
}

/** Yields to the browser between chunks so large dataset indexing stays responsive (low INP). */
async function yieldToMain(): Promise<void> {
  const navScheduler = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (navScheduler && typeof navScheduler.yield === "function") {
    await navScheduler.yield();
    return;
  }
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

async function fetchJson<T>(relativePath: string, signal?: AbortSignal): Promise<T> {
  const isDynamicUserApi =
    relativePath.startsWith("/atcoder-api/") || relativePath.startsWith("/proxy/");
  const fetchInit: RequestInit = isDynamicUserApi
    ? { signal, cache: "no-store" }
    : { signal };

  let lastError: Error | null = null;
  let proxyExhaustedError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_FETCH_RETRIES; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    try {
      const proxyRes = await fetch(`${PROXY_BASE}${relativePath}`, fetchInit);
      const contentType = (proxyRes.headers.get("content-type") ?? "").toLowerCase();
      if (proxyRes.ok && !contentType.includes("text/html")) {
        return (await proxyRes.json()) as T;
      }

      if (isRetryableStatus(proxyRes.status)) {
        lastError = new Error(`Request failed (${proxyRes.status}) for ${relativePath}`);
        if (attempt < MAX_FETCH_RETRIES) {
          await sleepWithAbort(getRetryDelayMs(proxyRes, attempt), signal);
          continue;
        }
        proxyExhaustedError = lastError;
        break;
      }

      // Proxy route missing / SPA HTML fallback -> break out to direct CORS fallback.
      break;
    } catch (err) {
      if (isAbortError(err)) throw err;
      lastError = err instanceof Error ? err : new Error(`Proxy request failed for ${relativePath}`);
      if (attempt < MAX_FETCH_RETRIES) {
        await sleepWithAbort(getRetryDelayMs(null, attempt), signal);
        continue;
      }
    }
  }

  if (proxyExhaustedError) {
    throw proxyExhaustedError;
  }

  // Fallback for static hosts without proxy rules; bypass stale non-CORS browser cache.
  for (let attempt = 0; attempt <= 1; attempt++) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const directRes = await fetch(`${DIRECT_BASE}${relativePath}`, {
      signal,
      mode: "cors",
      cache: "no-store",
    });
    if (directRes.ok) {
      return (await directRes.json()) as T;
    }
    if (isRetryableStatus(directRes.status) && attempt === 0) {
      await sleepWithAbort(getRetryDelayMs(directRes, attempt), signal);
      continue;
    }
    throw new Error(`Request failed (${directRes.status}) for ${relativePath}`);
  }

  throw lastError ?? new Error(`Failed to fetch ${relativePath}`);
}

export async function buildCatalogIndex(payload: CachedCatalogPayload): Promise<CatalogData> {
  const { contests: rawContests, mergedProblems, contestProblems, problemModels, updatedAt } = payload;

  const contestProblemCount = new Map<string, number>();
  for (const cp of contestProblems) {
    contestProblemCount.set(cp.contest_id, (contestProblemCount.get(cp.contest_id) ?? 0) + 1);
  }

  const contestById = new Map<string, Contest>();
  const contests: Contest[] = new Array(rawContests.length);

  let deadline = performance.now() + 35;
  for (let i = 0; i < rawContests.length; i++) {
    const raw = rawContests[i];
    const pCount = contestProblemCount.get(raw.id) ?? 0;
    const category = classifyContest(raw, pCount);
    const contest: Contest = {
      id: raw.id,
      title: raw.title,
      shortName: getShortContestName(raw),
      startEpochSecond: raw.start_epoch_second,
      durationSecond: raw.duration_second,
      rateChange: raw.rate_change,
      category,
      ratedUpperBound: getRatedTarget(raw),
      problemIds: [],
    };
    contests[i] = contest;
    contestById.set(contest.id, contest);

    if ((i & 511) === 511 && performance.now() >= deadline) {
      await yieldToMain();
      deadline = performance.now() + 35;
    }
  }

  contests.sort((a, b) => b.startEpochSecond - a.startEpochSecond);

  const contestProblemSlots = new Map<string, ContestProblemSlot[]>();
  for (let i = 0; i < contestProblems.length; i++) {
    const cp = contestProblems[i];
    const contest = contestById.get(cp.contest_id);
    if (!contest) continue;
    let slots = contestProblemSlots.get(cp.contest_id);
    if (!slots) {
      slots = [];
      contestProblemSlots.set(cp.contest_id, slots);
    }
    slots.push({
      contestId: cp.contest_id,
      problemId: cp.problem_id,
      problemIndex: cp.problem_index,
      columnKey: getContestColumnKey(cp.problem_index, contest.category),
    });

    if ((i & 2047) === 2047 && performance.now() >= deadline) {
      await yieldToMain();
      deadline = performance.now() + 35;
    }
  }

  for (const [contestId, slots] of contestProblemSlots) {
    slots.sort((a, b) => compareProblemIndex(a.problemIndex, b.problemIndex));
    const contest = contestById.get(contestId);
    if (contest) {
      contest.problemIds = slots.map((s) => s.problemId);
    }
  }

  const problemById = new Map<string, Problem>();
  const problems: Problem[] = [];
  const pointsSet = new Set<number>();

  for (let i = 0; i < mergedProblems.length; i++) {
    const mp = mergedProblems[i];
    const contest = contestById.get(mp.contest_id);
    const category = contest?.category ?? "Other Contests";
    const isHeuristic = category === "AHC" || category === "Marathon";
    const model = isHeuristic ? undefined : problemModels[mp.id];
    const rawDiff = model?.difficulty;
    const difficulty = rawDiff !== undefined ? clipDifficulty(rawDiff) : undefined;
    const point = isHeuristic || mp.point === null ? undefined : mp.point;
    if (point !== undefined) pointsSet.add(point);

    const problem: Problem = {
      id: mp.id,
      contestId: mp.contest_id,
      problemIndex: mp.problem_index,
      name: mp.name,
      title: mp.title,
      point,
      solverCount: mp.solver_count ?? 0,
      difficulty,
      rawDifficulty: rawDiff,
      isExperimental: Boolean(model?.is_experimental),
      discrimination: model?.discrimination,
      slope: model?.slope,
      intercept: model?.intercept,
      contestStartEpoch: contest?.startEpochSecond ?? 0,
      category,
      shortestSubmissionId: mp.shortest_submission_id,
      shortestContestId: mp.shortest_contest_id,
      shortestUserId: mp.shortest_user_id,
      fastestSubmissionId: mp.fastest_submission_id,
      fastestContestId: mp.fastest_contest_id,
      fastestUserId: mp.fastest_user_id,
      sourceCodeLength: mp.source_code_length,
      executionTime: mp.execution_time,
    };
    problems.push(problem);
    problemById.set(problem.id, problem);

    if ((i & 1023) === 1023 && performance.now() >= deadline) {
      await yieldToMain();
      deadline = performance.now() + 35;
    }
  }

  return {
    contests,
    contestById,
    problems,
    problemById,
    contestProblemSlots,
    pointsOptions: [...pointsSet].sort((a, b) => a - b),
    updatedAt,
  };
}

export async function fetchFreshCatalog(_signal?: AbortSignal): Promise<CatalogData> {
  if (inFlightCatalogFetch) {
    return inFlightCatalogFetch;
  }

  const task = (async () => {
    const [contests, mergedProblems, contestProblems, problemModels] = await Promise.all([
      fetchJson<RawContest[]>("/resources/contests.json"),
      fetchJson<RawMergedProblem[]>("/resources/merged-problems.json"),
      fetchJson<RawContestProblem[]>("/resources/contest-problem.json"),
      fetchJson<Record<string, RawProblemModel>>("/resources/problem-models.json"),
    ]);

    const payload: CachedCatalogPayload = {
      key: "v1",
      contests,
      mergedProblems,
      contestProblems,
      problemModels,
      updatedAt: Date.now(),
    };

    await idbCache.saveCatalog(payload);
    return buildCatalogIndex(payload);
  })();

  const wrapped = task.finally(() => {
    if (inFlightCatalogFetch === wrapped) {
      inFlightCatalogFetch = null;
    }
  });
  inFlightCatalogFetch = wrapped;

  return wrapped;
}

export async function loadCatalogWithCache(
  options: {
    forceRefresh?: boolean;
    onCacheLoaded?: (catalog: CatalogData, isStale: boolean) => void;
    signal?: AbortSignal;
  } = {},
): Promise<CatalogData> {
  const { forceRefresh = false, onCacheLoaded, signal } = options;

  if (!forceRefresh) {
    const cached = await idbCache.getCatalog();
    if (cached && cached.contests.length > 0 && cached.mergedProblems.length > 0) {
      const catalog = await buildCatalogIndex(cached);
      const isStale = Date.now() - cached.updatedAt > CATALOG_TTL_MS;
      onCacheLoaded?.(catalog, isStale);
      if (!isStale) {
        return catalog;
      }
      try {
        return await fetchFreshCatalog(signal);
      } catch {
        return catalog;
      }
    }
  }

  return fetchFreshCatalog(signal);
}

async function fetchSubmissionCount(
  handle: string,
  fromSecond: number,
  toSecond: number,
  signal?: AbortSignal,
): Promise<number | null> {
  try {
    const path = `/atcoder-api/v3/user/submission_count?user=${encodeURIComponent(handle)}&from_second=${fromSecond}&to_second=${toSecond}`;
    const data = await fetchJson<{ count?: number }>(path, signal);
    return typeof data.count === "number" ? data.count : null;
  } catch {
    return null;
  }
}

function mergeSubmissions(existing: Submission[], incoming: Submission[]): Submission[] {
  const byId = new Map<number, Submission>();
  for (const s of existing) byId.set(s.id, s);
  for (const s of incoming) byId.set(s.id, s);
  const merged = [...byId.values()];
  merged.sort((a, b) => a.epoch_second - b.epoch_second || a.id - b.id);
  return merged;
}

export async function syncHandleSubmissions(
  handle: string,
  options: {
    forceFull?: boolean;
    onCachedReady?: (submissions: Submission[]) => void;
    onProgress?: (fetchedTotal: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<Submission[]> {
  const { forceFull = false, onCachedReady, onProgress, signal } = options;
  const cached = forceFull ? undefined : await idbCache.getSubmissions(handle);

  if (cached && cached.submissions.length > 0) {
    onCachedReady?.(cached.submissions);
  }

  let baseSubmissions: Submission[] = cached?.submissions ?? [];
  let fromSecond = 0;

  if (baseSubmissions.length > 0) {
    const lastSecond = baseSubmissions[baseSubmissions.length - 1].epoch_second;
    const candidateFrom = Math.max(0, lastSecond - ALWAYS_REFETCH_OVERLAP_SECONDS);
    if (candidateFrom > 0) {
      const localOlderCount = baseSubmissions.filter((s) => s.epoch_second < candidateFrom).length;
      const remoteOlderCount = await fetchSubmissionCount(handle, 0, candidateFrom, signal);
      if (remoteOlderCount !== null && remoteOlderCount === localOlderCount) {
        fromSecond = candidateFrom;
      } else if (remoteOlderCount !== null) {
        baseSubmissions = [];
        fromSecond = 0;
      } else {
        fromSecond = candidateFrom;
      }
    }
  }

  const fetchedNew: Submission[] = [];
  let cursor = fromSecond;
  let pageCount = 0;
  let latestMerged: Submission[] | null = null;

  const persistCheckpoint = async (): Promise<Submission[]> => {
    const merged = mergeSubmissions(baseSubmissions, fetchedNew);
    const lastSyncedSecond =
      merged.length > 0 ? merged[merged.length - 1].epoch_second : 0;

    await idbCache.saveSubmissions({
      handleKey: handle.toLowerCase(),
      handle,
      submissions: merged,
      lastSyncedSecond,
      updatedAt: Date.now(),
    });
    return merged;
  };

  while (true) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (pageCount > 0) {
      await sleepWithAbort(PAGE_DELAY_MS, signal);
    }

    const path = `/atcoder-api/v3/user/submissions?user=${encodeURIComponent(handle)}&from_second=${cursor}`;
    const page = await fetchJson<Submission[]>(path, signal);
    pageCount += 1;

    if (page.length === 0) break;

    fetchedNew.push(...page);
    latestMerged = await persistCheckpoint();
    onCachedReady?.(latestMerged);
    onProgress?.(latestMerged.length);

    if (page.length < MAX_PAGE_SIZE) break;

    let maxEpoch = page[0].epoch_second;
    let hasEarlierThanMax = false;
    for (const s of page) {
      if (s.epoch_second > maxEpoch) {
        maxEpoch = s.epoch_second;
        hasEarlierThanMax = true;
      } else if (s.epoch_second < maxEpoch) {
        hasEarlierThanMax = true;
      }
    }
    // Step onto maxEpoch (overlap-deduped) so multiple submissions at the boundary second are never skipped.
    const nextCursor = hasEarlierThanMax && maxEpoch > cursor ? maxEpoch : maxEpoch + 1;
    if (nextCursor <= cursor) break;
    cursor = nextCursor;
  }

  return latestMerged ?? persistCheckpoint();
}

export async function fetchHandleRatingHistory(
  handle: string,
  options: { forceRefresh?: boolean; signal?: AbortSignal } = {},
): Promise<ContestParticipation[]> {
  const { forceRefresh = false, signal } = options;
  const cached = forceRefresh ? undefined : await idbCache.getRatingHistory(handle);
  if (cached && Date.now() - cached.updatedAt < CATALOG_TTL_MS) {
    return cached.history;
  }

  try {
    const path = `/proxy/users/${encodeURIComponent(handle)}/history/json`;
    const history = await fetchJson<ContestParticipation[]>(path, signal);
    await idbCache.saveRatingHistory({
      handleKey: handle.toLowerCase(),
      handle,
      history,
      updatedAt: Date.now(),
    });
    return history;
  } catch {
    return cached?.history ?? [];
  }
}
