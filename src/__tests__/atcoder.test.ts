import { describe, expect, it } from "vitest";
import {
  classifyContest,
  clipDifficulty,
  compareProblemIndex,
  computeRatingInfo,
  getContestColumnKey,
  getDifficultyAppearance,
  getShortContestName,
  parseHandleList,
} from "../utils/atcoder";
import type { ContestParticipation, RawContest } from "../types/atcoder";

function makeContest(overrides: Partial<RawContest>): RawContest {
  return {
    id: "abc350",
    start_epoch_second: 1713614400,
    duration_second: 6000,
    title: "AtCoder Beginner Contest 350",
    rate_change: " ~ 1999",
    ...overrides,
  };
}

describe("atcoder domain utilities", () => {
  it("classifies standard and new AtCoder contest series accurately", () => {
    expect(classifyContest(makeContest({ id: "abc350" }))).toBe("ABC");
    expect(classifyContest(makeContest({ id: "arc180", rate_change: " ~ 2799" }))).toBe("ARC");
    expect(classifyContest(makeContest({ id: "agc068", rate_change: "All" }))).toBe("AGC");
    expect(classifyContest(makeContest({ id: "ahc040", rate_change: "-" }))).toBe("AHC");
    expect(classifyContest(makeContest({ id: "awc0232", rate_change: "-" }))).toBe("AWC");
    expect(classifyContest(makeContest({ id: "adt_all_20261229_2", rate_change: "-" }))).toBe("ADT");
    expect(classifyContest(makeContest({ id: "typical90", rate_change: "-" }))).toBe("Educational");
    expect(classifyContest(makeContest({ id: "dp", rate_change: "-" }))).toBe("Educational");
    expect(classifyContest(makeContest({ id: "past202303-open", rate_change: "-" }))).toBe("PAST");
    expect(classifyContest(makeContest({ id: "joi2024yo1a", rate_change: "-" }))).toBe("JOI");
    expect(classifyContest(makeContest({ id: "zone2021", rate_change: " ~ 1999" }), 6)).toBe("ABC-Like");
    expect(classifyContest(makeContest({ id: "keyence2021", rate_change: " ~ 2799" }), 6)).toBe("ARC-Like");
    expect(classifyContest(makeContest({ id: "code-festival-2016-qualb", rate_change: "All" }), 5)).toBe("AGC-Like");
  });

  it("clips negative raw IRT difficulties monotonically", () => {
    expect(clipDifficulty(-848)).toBe(18);
    expect(clipDifficulty(0)).toBe(147);
    expect(clipDifficulty(400)).toBe(400);
    expect(clipDifficulty(2400)).toBe(2400);
  });

  it("maps difficulties to proper AtCoder color tiers and fill ratios", () => {
    expect(getDifficultyAppearance(200).tier).toBe("grey");
    expect(getDifficultyAppearance(200).fillRatio).toBeCloseTo(0.5);
    expect(getDifficultyAppearance(600).tier).toBe("brown");
    expect(getDifficultyAppearance(1000).tier).toBe("green");
    expect(getDifficultyAppearance(1400).tier).toBe("cyan");
    expect(getDifficultyAppearance(1800).tier).toBe("blue");
    expect(getDifficultyAppearance(2200).tier).toBe("yellow");
    expect(getDifficultyAppearance(2600).tier).toBe("orange");
    expect(getDifficultyAppearance(3000).tier).toBe("red");
    expect(getDifficultyAppearance(3300).tier).toBe("bronze");
    expect(getDifficultyAppearance(3700).tier).toBe("silver");
    expect(getDifficultyAppearance(4200).tier).toBe("gold");
  });

  it("parses and deduplicates AtCoder handles safely", () => {
    expect(parseHandleList("@chokudai, tourist, CHOKUDAI, invalid handle!, user_1")).toEqual([
      "chokudai",
      "tourist",
      "user_1",
    ]);
  });

  it("normalizes ABC H/Ex columns, collapses split C1/C2 & F2 columns, and compares problem indexes naturally", () => {
    expect(getContestColumnKey("H", "ABC")).toBe("H/Ex");
    expect(getContestColumnKey("Ex", "ABC")).toBe("H/Ex");
    expect(getContestColumnKey("H", "PAST")).toBe("H");
    expect(getContestColumnKey("C1", "AGC-Like")).toBe("C");
    expect(getContestColumnKey("C2", "AGC-Like")).toBe("C");
    expect(getContestColumnKey("F2", "ARC")).toBe("F");

    const cols = ["H/Ex", "B", "A", "G", "C", "F", "D", "E"].sort(compareProblemIndex);
    expect(cols).toEqual(["A", "B", "C", "D", "E", "F", "G", "H/Ex"]);

    const numeric = ["010", "002", "001"].sort(compareProblemIndex);
    expect(numeric).toEqual(["001", "002", "010"]);
  });

  it("formats compact short names and computes rating info", () => {
    expect(getShortContestName({ id: "abc380", title: "AtCoder Beginner Contest 380" })).toBe("ABC 380");
    expect(getShortContestName({ id: "awc0232", title: "AtCoder Weekday Contest 0232" })).toBe("AWC 0232");
    expect(getShortContestName({ id: "adt_all_20261229_2", title: "ADT" })).toBe("ADT ALL 2026-12-29 #2");

    const history: ContestParticipation[] = [
      {
        IsRated: true,
        Place: 100,
        OldRating: 0,
        NewRating: 800,
        Performance: 1200,
        ContestScreenName: "abc300.contest.atcoder.jp",
        ContestName: "ABC 300",
        StartTime: "",
        EndTime: "",
      },
      {
        IsRated: true,
        Place: 50,
        OldRating: 800,
        NewRating: 1250,
        Performance: 1600,
        ContestScreenName: "abc301.contest.atcoder.jp",
        ContestName: "ABC 301",
        StartTime: "",
        EndTime: "",
      },
    ];
    const info = computeRatingInfo(history);
    expect(info.rating).toBe(1250);
    expect(info.maxRating).toBe(1250);
    expect(info.participationCount).toBe(2);
    expect(info.internalRating).toBeGreaterThan(1250);
  });
});
