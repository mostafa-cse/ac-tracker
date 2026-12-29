import { describe, expect, it } from "vitest";
import {
  buildSubmissionIndex,
  computeJstStreakStats,
  computeSnapshotMetrics,
} from "../utils/submissionStats";
import { SubmissionMode, type CatalogData, type Contest, type Problem, type Submission } from "../types/atcoder";

const sampleContest: Contest = {
  id: "abc350",
  title: "AtCoder Beginner Contest 350",
  shortName: "ABC 350",
  startEpochSecond: 1000,
  durationSecond: 6000,
  rateChange: " ~ 1999",
  category: "ABC",
  ratedUpperBound: 1999,
  problemIds: ["abc350_a", "abc350_b", "abc350_c"],
};

const sampleProblems: Problem[] = [
  {
    id: "abc350_a",
    contestId: "abc350",
    problemIndex: "A",
    name: "Past ABCs",
    title: "A. Past ABCs",
    point: 100,
    solverCount: 9000,
    difficulty: 20,
    rawDifficulty: -800,
    isExperimental: false,
    discrimination: undefined,
    slope: undefined,
    intercept: undefined,
    contestStartEpoch: 1000,
    category: "ABC",
    shortestSubmissionId: null,
    shortestContestId: null,
    shortestUserId: null,
    fastestSubmissionId: null,
    fastestContestId: null,
    fastestUserId: null,
    sourceCodeLength: null,
    executionTime: null,
  },
  {
    id: "abc350_b",
    contestId: "abc350",
    problemIndex: "B",
    name: "Dentist Aoki",
    title: "B. Dentist Aoki",
    point: 200,
    solverCount: 8000,
    difficulty: 120,
    rawDifficulty: -100,
    isExperimental: false,
    discrimination: undefined,
    slope: undefined,
    intercept: undefined,
    contestStartEpoch: 1000,
    category: "ABC",
    shortestSubmissionId: null,
    shortestContestId: null,
    shortestUserId: null,
    fastestSubmissionId: null,
    fastestContestId: null,
    fastestUserId: null,
    sourceCodeLength: null,
    executionTime: null,
  },
  {
    id: "abc350_c",
    contestId: "abc350",
    problemIndex: "C",
    name: "Sort",
    title: "C. Sort",
    point: 300,
    solverCount: 6000,
    difficulty: 450,
    rawDifficulty: 450,
    isExperimental: false,
    discrimination: undefined,
    slope: undefined,
    intercept: undefined,
    contestStartEpoch: 1000,
    category: "ABC",
    shortestSubmissionId: null,
    shortestContestId: null,
    shortestUserId: null,
    fastestSubmissionId: null,
    fastestContestId: null,
    fastestUserId: null,
    sourceCodeLength: null,
    executionTime: null,
  },
];

const catalog: CatalogData = {
  contests: [sampleContest],
  contestById: new Map([[sampleContest.id, sampleContest]]),
  problems: sampleProblems,
  problemById: new Map(sampleProblems.map((p) => [p.id, p])),
  contestProblemSlots: new Map(),
  pointsOptions: [100, 200, 300],
  updatedAt: 0,
};

const submissions: Submission[] = [
  {
    id: 1,
    epoch_second: 1500, // in contest
    problem_id: "abc350_a",
    contest_id: "abc350",
    user_id: "u1",
    language: "C++",
    point: 0,
    length: 100,
    result: "WA",
    execution_time: 10,
  },
  {
    id: 2,
    epoch_second: 1800, // in contest
    problem_id: "abc350_a",
    contest_id: "abc350",
    user_id: "u1",
    language: "C++",
    point: 100,
    length: 120,
    result: "AC",
    execution_time: 8,
  },
  {
    id: 3,
    epoch_second: 9000, // practice (after contest)
    problem_id: "abc350_b",
    contest_id: "abc350",
    user_id: "u1",
    language: "Python",
    point: 200,
    length: 80,
    result: "AC",
    execution_time: 30,
  },
  {
    id: 4,
    epoch_second: 9500, // practice WA
    problem_id: "abc350_c",
    contest_id: "abc350",
    user_id: "u1",
    language: "Python",
    point: 0,
    length: 90,
    result: "TLE",
    execution_time: 2000,
  },
];

describe("submission stats & indexing", () => {
  it("indexes solved, attempted, penalties, and submission modes accurately", () => {
    const allIdx = buildSubmissionIndex(submissions, catalog.contestById, SubmissionMode.ALL);
    expect([...allIdx.solvedIds]).toEqual(["abc350_a", "abc350_b"]);
    expect([...allIdx.attemptedIds]).toEqual(["abc350_c"]);
    expect(allIdx.byProblem.get("abc350_a")?.rejectedBeforeFirstAc).toBe(1);

    const contestIdx = buildSubmissionIndex(submissions, catalog.contestById, SubmissionMode.IN_CONTEST);
    expect([...contestIdx.solvedIds]).toEqual(["abc350_a"]);
    expect([...contestIdx.attemptedIds]).toEqual([]);

    const practiceIdx = buildSubmissionIndex(submissions, catalog.contestById, SubmissionMode.PRACTICE);
    expect([...practiceIdx.solvedIds]).toEqual(["abc350_b"]);
    expect([...practiceIdx.attemptedIds]).toEqual(["abc350_c"]);
  });

  it("computes snapshot metrics cleanly", () => {
    const metrics = computeSnapshotMetrics(submissions, catalog);
    expect(metrics.solvedCount).toBe(2);
    expect(metrics.attemptedUnsolvedCount).toBe(1);
    expect(metrics.averageSolvedDifficulty).toBe(70); // (20 + 120) / 2
  });

  it("computes JST AC streaks across consecutive JST calendar days", () => {
    const day1 = Math.floor(Date.parse("2026-01-01T15:00:00Z") / 1000); // Jan 2 00:00 JST
    const day2 = Math.floor(Date.parse("2026-01-02T15:00:00Z") / 1000); // Jan 3 00:00 JST
    const day3 = Math.floor(Date.parse("2026-01-04T16:00:00Z") / 1000); // Jan 5 01:00 JST (gap on Jan 4)
    const streakSubs: Submission[] = [
      { ...submissions[1], id: 10, epoch_second: day1 },
      { ...submissions[1], id: 11, epoch_second: day2 },
      { ...submissions[1], id: 12, epoch_second: day3 },
    ];
    const stats = computeJstStreakStats(streakSubs);
    expect(stats.longestStreak).toBe(2);
    expect(stats.totalAcDays).toBe(3);
  });
});
