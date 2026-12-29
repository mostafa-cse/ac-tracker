import type {
  CatalogData,
  Contest,
  Problem,
  SolveStatus,
  Submission,
} from "../types/atcoder";
import { SubmissionMode } from "../types/atcoder";
import { getJstDateKey, getLocalDateKey, jstDateKeyToDayNumber } from "./time";

export interface ProblemSubmissionSummary {
  solved: boolean;
  attempted: boolean;
  firstAcEpoch?: number;
  lastAcEpoch?: number;
  acLanguages: Set<string>;
  allLanguages: Set<string>;
  rejectedBeforeFirstAc: number;
  rejectedTotal: number;
  latestResult?: string;
  latestEpoch?: number;
}

export interface SubmissionIndex {
  solvedIds: Set<string>;
  attemptedIds: Set<string>;
  byProblem: Map<string, ProblemSubmissionSummary>;
  languages: string[];
}

export function buildSubmissionIndex(
  submissions: readonly Submission[],
  contestById: ReadonlyMap<string, Contest> | undefined,
  mode: SubmissionMode = SubmissionMode.ALL,
  startEpoch?: number,
  endEpoch?: number,
): SubmissionIndex {
  const byProblem = new Map<string, ProblemSubmissionSummary>();
  const languageSet = new Set<string>();

  for (const sub of submissions) {
    if (startEpoch !== undefined && sub.epoch_second < startEpoch) continue;
    if (endEpoch !== undefined && sub.epoch_second >= endEpoch) continue;

    if (mode !== SubmissionMode.ALL && contestById) {
      const contest = contestById.get(sub.contest_id);
      if (contest) {
        const inContest =
          sub.epoch_second >= contest.startEpochSecond &&
          sub.epoch_second < contest.startEpochSecond + contest.durationSecond;
        if (mode === SubmissionMode.IN_CONTEST && !inContest) continue;
        if (mode === SubmissionMode.PRACTICE && inContest) continue;
      } else if (mode === SubmissionMode.IN_CONTEST) {
        continue;
      }
    }

    if (sub.language) languageSet.add(sub.language);

    let entry = byProblem.get(sub.problem_id);
    if (!entry) {
      entry = {
        solved: false,
        attempted: false,
        acLanguages: new Set(),
        allLanguages: new Set(),
        rejectedBeforeFirstAc: 0,
        rejectedTotal: 0,
      };
      byProblem.set(sub.problem_id, entry);
    }

    if (sub.language) entry.allLanguages.add(sub.language);

    if (entry.latestEpoch === undefined || sub.epoch_second >= entry.latestEpoch) {
      entry.latestEpoch = sub.epoch_second;
      entry.latestResult = sub.result;
    }

    if (sub.result === "AC") {
      entry.solved = true;
      entry.acLanguages.add(sub.language);
      if (entry.firstAcEpoch === undefined || sub.epoch_second < entry.firstAcEpoch) {
        entry.firstAcEpoch = sub.epoch_second;
      }
      if (entry.lastAcEpoch === undefined || sub.epoch_second > entry.lastAcEpoch) {
        entry.lastAcEpoch = sub.epoch_second;
      }
    } else {
      entry.attempted = true;
      if (sub.result !== "CE") {
        entry.rejectedTotal += 1;
      }
    }
  }

  // Recompute rejectedBeforeFirstAc accurately regardless of submission iteration order.
  const firstAcMap = new Map<string, number>();
  for (const [pid, summary] of byProblem) {
    if (summary.solved && summary.firstAcEpoch !== undefined) {
      firstAcMap.set(pid, summary.firstAcEpoch);
    }
  }
  if (firstAcMap.size > 0) {
    const beforeCounts = new Map<string, number>();
    for (const sub of submissions) {
      if (startEpoch !== undefined && sub.epoch_second < startEpoch) continue;
      if (endEpoch !== undefined && sub.epoch_second >= endEpoch) continue;
      if (sub.result === "AC" || sub.result === "CE") continue;
      const firstAc = firstAcMap.get(sub.problem_id);
      if (firstAc !== undefined && sub.epoch_second < firstAc) {
        beforeCounts.set(sub.problem_id, (beforeCounts.get(sub.problem_id) ?? 0) + 1);
      }
    }
    for (const [pid, count] of beforeCounts) {
      const entry = byProblem.get(pid);
      if (entry) entry.rejectedBeforeFirstAc = count;
    }
  }

  const solvedIds = new Set<string>();
  const attemptedIds = new Set<string>();
  for (const [pid, entry] of byProblem) {
    if (entry.solved) {
      solvedIds.add(pid);
    } else if (entry.attempted) {
      attemptedIds.add(pid);
    }
  }

  return {
    solvedIds,
    attemptedIds,
    byProblem,
    languages: [...languageSet].sort((a, b) => a.localeCompare(b)),
  };
}

export function getSolveStatusForProblem(
  problemId: string,
  index: SubmissionIndex,
): SolveStatus {
  if (index.solvedIds.has(problemId)) return "SOLVED" as SolveStatus;
  if (index.attemptedIds.has(problemId)) return "ATTEMPTED" as SolveStatus;
  return "UNSOLVED" as SolveStatus;
}

export interface SnapshotMetrics {
  solvedCount: number;
  activeDays: number;
  averageSolvedDifficulty: number | undefined;
  attemptedUnsolvedCount: number;
  solvedProblems: Problem[];
  attemptedProblems: Problem[];
}

export function computeSnapshotMetrics(
  submissions: readonly Submission[],
  catalog: CatalogData | null,
  startEpoch?: number,
  endEpoch?: number,
): SnapshotMetrics {
  const solvedIds = new Set<string>();
  const attemptedIds = new Set<string>();
  const activeDateKeys = new Set<string>();

  for (const sub of submissions) {
    if (startEpoch !== undefined && sub.epoch_second < startEpoch) continue;
    if (endEpoch !== undefined && sub.epoch_second >= endEpoch) continue;

    activeDateKeys.add(getLocalDateKey(sub.epoch_second));
    if (sub.result === "AC") {
      solvedIds.add(sub.problem_id);
    } else {
      attemptedIds.add(sub.problem_id);
    }
  }

  for (const pid of solvedIds) {
    attemptedIds.delete(pid);
  }

  const solvedProblems: Problem[] = [];
  const attemptedProblems: Problem[] = [];
  let diffSum = 0;
  let diffCount = 0;

  if (catalog) {
    for (const pid of solvedIds) {
      const p = catalog.problemById.get(pid);
      if (p) {
        solvedProblems.push(p);
        if (p.difficulty !== undefined) {
          diffSum += p.difficulty;
          diffCount += 1;
        }
      }
    }
    for (const pid of attemptedIds) {
      const p = catalog.problemById.get(pid);
      if (p) attemptedProblems.push(p);
    }
  }

  return {
    solvedCount: solvedIds.size,
    activeDays: activeDateKeys.size,
    averageSolvedDifficulty: diffCount > 0 ? diffSum / diffCount : undefined,
    attemptedUnsolvedCount: attemptedIds.size,
    solvedProblems,
    attemptedProblems,
  };
}

export function computeJstStreakStats(submissions: readonly Submission[]): {
  longestStreak: number;
  currentStreak: number;
  totalAcDays: number;
} {
  const acDayNumbers = new Set<number>();
  for (const sub of submissions) {
    if (sub.result === "AC") {
      acDayNumbers.add(jstDateKeyToDayNumber(getJstDateKey(sub.epoch_second)));
    }
  }
  if (acDayNumbers.size === 0) {
    return { longestStreak: 0, currentStreak: 0, totalAcDays: 0 };
  }

  const sorted = [...acDayNumbers].sort((a, b) => a - b);
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const todayJstDay = jstDateKeyToDayNumber(getJstDateKey(Math.floor(Date.now() / 1000)));
  const lastAcDay = sorted[sorted.length - 1];
  let current = 0;
  if (lastAcDay === todayJstDay || lastAcDay === todayJstDay - 1) {
    current = 1;
    for (let i = sorted.length - 2; i >= 0; i--) {
      if (sorted[i] === sorted[i + 1] - 1) {
        current += 1;
      } else {
        break;
      }
    }
  }

  return {
    longestStreak: longest,
    currentStreak: current,
    totalAcDays: acDayNumbers.size,
  };
}
