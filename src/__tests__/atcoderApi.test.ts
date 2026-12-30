import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncHandleSubmissions } from "../services/atcoderApi";
import { idbCache, type CachedSubmissionsPayload } from "../services/idbCache";
import type { Submission } from "../types/atcoder";

function makeSubmission(id: number, epochSecond: number): Submission {
  return {
    id,
    epoch_second: epochSecond,
    problem_id: `abc350_${String.fromCharCode(97 + (id % 6))}`,
    contest_id: "abc350",
    user_id: "alice",
    language: "C++23 (GCC 15.2.0)",
    point: 100,
    length: 512,
    result: "AC",
    execution_time: 12,
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
  });
}

describe("syncHandleSubmissions", () => {
  let memoryCache = new Map<string, CachedSubmissionsPayload>();

  beforeEach(() => {
    vi.useFakeTimers();
    memoryCache = new Map();

    vi.spyOn(idbCache, "getSubmissions").mockImplementation(async (handle: string) => {
      return memoryCache.get(handle.toLowerCase());
    });
    vi.spyOn(idbCache, "saveSubmissions").mockImplementation(async (payload: CachedSubmissionsPayload) => {
      memoryCache.set(payload.handleKey, payload);
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("paginates across >500 submissions with cache: no-store and preserves boundary ties", async () => {
    const page1: Submission[] = [];
    for (let i = 1; i <= 498; i += 1) {
      page1.push(makeSubmission(i, 1000 + i));
    }
    page1.push(makeSubmission(499, 2000));
    page1.push(makeSubmission(500, 2000));

    const page2: Submission[] = [
      makeSubmission(499, 2000),
      makeSubmission(500, 2000),
      makeSubmission(501, 2000),
      makeSubmission(502, 2500),
    ];

    const calls: Array<{ url: string; cache?: RequestCache }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, cache: init?.cache });
        const parsed = new URL(url, "http://127.0.0.1");
        const fromSecond = Number(parsed.searchParams.get("from_second"));
        if (fromSecond === 0) return jsonResponse(page1);
        if (fromSecond === 2000) return jsonResponse(page2);
        return jsonResponse([]);
      }),
    );

    const progressUpdates: number[] = [];
    const syncPromise = syncHandleSubmissions("alice", {
      onProgress: (count) => progressUpdates.push(count),
    });
    await vi.runAllTimersAsync();
    const result = await syncPromise;

    expect(result).toHaveLength(502);
    expect(result.some((s) => s.id === 501 && s.epoch_second === 2000)).toBe(true);
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toContain("/api/kenkoooo/atcoder-api/v3/user/submissions?");
    expect(calls[0].url).toContain("from_second=0");
    expect(calls[1].url).toContain("from_second=2000");
    expect(calls.every((call) => call.cache === "no-store")).toBe(true);
    expect(progressUpdates).toEqual([500, 502]);
  });

  it("retries transient 429 and 503 proxy responses without falling back to cross-origin URL", async () => {
    const requestedUrls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        requestedUrls.push(url);
        if (requestedUrls.length === 1) {
          return jsonResponse({ error: "rate limited" }, 429, { "Retry-After": "1" });
        }
        if (requestedUrls.length === 2) {
          return jsonResponse({ error: "upstream busy" }, 503);
        }
        return jsonResponse([makeSubmission(1, 1700000000), makeSubmission(2, 1700000100)]);
      }),
    );

    const syncPromise = syncHandleSubmissions("alice");
    await vi.runAllTimersAsync();
    const result = await syncPromise;

    expect(result).toHaveLength(2);
    expect(requestedUrls).toHaveLength(3);
    expect(requestedUrls.every((url) => url.startsWith("/api/kenkoooo/"))).toBe(true);
  });

  it("checkpoints partial pages on mid-sync failure and resumes incrementally next run", async () => {
    const page1: Submission[] = [];
    for (let i = 1; i <= 300; i += 1) {
      page1.push(makeSubmission(i, 1_700_000_000 + i));
    }
    for (let i = 301; i <= 500; i += 1) {
      page1.push(makeSubmission(i, 1_700_500_000 + i));
    }
    const page2Tail: Submission[] = [];
    for (let i = 301; i <= 550; i += 1) {
      page2Tail.push(makeSubmission(i, 1_700_500_000 + i));
    }

    let failBoundaryPage = true;
    const allUrls: string[] = [];
    const secondRunUrls: string[] = [];

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        allUrls.push(url);
        const parsed = new URL(url, "http://127.0.0.1");

        if (!failBoundaryPage) {
          secondRunUrls.push(url);
        }

        if (url.includes("submission_count")) {
          const toSecond = Number(parsed.searchParams.get("to_second"));
          // Items 1..300 are at 1_700_000_001..300, strictly below 1_700_327_700
          return jsonResponse({ count: toSecond === 1_700_327_700 ? 300 : 0 });
        }

        const fromSecond = Number(parsed.searchParams.get("from_second"));
        if (fromSecond === 0) {
          return jsonResponse(page1);
        }
        if (fromSecond === 1_700_500_500 && failBoundaryPage) {
          return jsonResponse({ error: "temporary upstream outage" }, 503);
        }
        if (fromSecond === 1_700_327_700 && !failBoundaryPage) {
          return jsonResponse(page2Tail);
        }
        return jsonResponse([]);
      }),
    );

    const partialSnapshots: number[] = [];
    const firstAttempt = syncHandleSubmissions("alice", {
      onCachedReady: (subs) => partialSnapshots.push(subs.length),
    });
    const rejectionAssertion = expect(firstAttempt).rejects.toThrow(/503/);
    await vi.runAllTimersAsync();
    await rejectionAssertion;

    // Page 1 was checkpointed to IndexedDB despite page 2 failing after proxy retries.
    expect(partialSnapshots).toEqual([500]);
    expect(allUrls.every((url) => url.startsWith("/api/kenkoooo/"))).toBe(true);
    expect(memoryCache.get("alice")?.submissions).toHaveLength(500);
    expect(memoryCache.get("alice")?.lastSyncedSecond).toBe(1_700_500_500);

    // Second run recovers from candidateFrom = 1_700_500_500 - 48h = 1_700_327_700 instead of from_second=0.
    failBoundaryPage = false;
    const secondAttempt = syncHandleSubmissions("alice");
    await vi.runAllTimersAsync();
    const finalResult = await secondAttempt;

    expect(finalResult).toHaveLength(550);
    expect(secondRunUrls.some((url) => url.includes("from_second=1700327700"))).toBe(true);
    expect(
      secondRunUrls.some(
        (url) => url.includes("user/submissions") && url.includes("from_second=0"),
      ),
    ).toBe(false);
  });

  it("reconciles from_second=0 when remote submission_count disagrees with local cache", async () => {
    memoryCache.set("alice", {
      handleKey: "alice",
      handle: "alice",
      submissions: [makeSubmission(10, 1_700_500_000)],
      lastSyncedSecond: 1_700_500_000,
      updatedAt: Date.now(),
    });

    const requestedSubmissionFrom: number[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        const parsed = new URL(url, "http://127.0.0.1");
        if (url.includes("submission_count")) {
          // Local has 0 items older than candidateFrom, remote says 1 exists.
          return jsonResponse({ count: 1 });
        }
        requestedSubmissionFrom.push(Number(parsed.searchParams.get("from_second")));
        return jsonResponse([
          makeSubmission(1, 1_699_000_000),
          makeSubmission(10, 1_700_500_000),
        ]);
      }),
    );

    const syncPromise = syncHandleSubmissions("alice");
    await vi.runAllTimersAsync();
    const result = await syncPromise;

    expect(requestedSubmissionFrom).toEqual([0]);
    expect(result.map((s) => s.id)).toEqual([1, 10]);
  });
});
