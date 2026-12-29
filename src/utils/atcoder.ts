import type {
  Contest,
  ContestCategory,
  ContestParticipation,
  Problem,
  RatingInfo,
  RawContest,
} from "../types/atcoder";

export const AGC_001_START = 1468670400;
export const ATCODER_HANDLE_REGEX = /^[0-9a-zA-Z_]+$/;

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, "");
}

export function parseHandleList(raw: string): string[] {
  const seen = new Set<string>();
  const handles: string[] = [];
  for (const part of raw.split(",")) {
    const cleaned = normalizeHandle(part);
    if (!cleaned || !ATCODER_HANDLE_REGEX.test(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    handles.push(cleaned);
  }
  return handles;
}

export function getContestUrl(contestId: string): string {
  return `https://atcoder.jp/contests/${encodeURIComponent(contestId)}`;
}

export function getProblemUrl(contestId: string, problemId: string): string {
  return `https://atcoder.jp/contests/${encodeURIComponent(contestId)}/tasks/${encodeURIComponent(problemId)}`;
}

export function getSubmissionUrl(contestId: string, submissionId: number): string {
  return `https://atcoder.jp/contests/${encodeURIComponent(contestId)}/submissions/${submissionId}`;
}

export function getUserProfileUrl(handle: string): string {
  return `https://atcoder.jp/users/${encodeURIComponent(handle)}`;
}

/**
 * Clips raw IRT difficulty onto the non-negative AtCoder scale matching kenkoooo/AtCoderProblems.
 */
export function clipDifficulty(rawDifficulty: number): number {
  return Math.round(
    rawDifficulty >= 400
      ? rawDifficulty
      : 400 / Math.exp(1.0 - rawDifficulty / 400),
  );
}

export type DifficultyTierKey =
  | "grey"
  | "brown"
  | "green"
  | "cyan"
  | "blue"
  | "yellow"
  | "orange"
  | "red"
  | "bronze"
  | "silver"
  | "gold";

export interface DifficultyAppearance {
  tier: DifficultyTierKey;
  label: string;
  cssClass: string;
  fillRatio: number;
  isMetal: boolean;
}

export function getDifficultyAppearance(difficulty: number): DifficultyAppearance {
  const fillRatio = difficulty >= 3200 ? 1 : Math.max(0, Math.min(1, (difficulty % 400) / 400));
  if (difficulty < 400) {
    return { tier: "grey", label: "Grey (<400)", cssClass: "diff-grey", fillRatio, isMetal: false };
  }
  if (difficulty < 800) {
    return { tier: "brown", label: "Brown (400-799)", cssClass: "diff-brown", fillRatio, isMetal: false };
  }
  if (difficulty < 1200) {
    return { tier: "green", label: "Green (800-1199)", cssClass: "diff-green", fillRatio, isMetal: false };
  }
  if (difficulty < 1600) {
    return { tier: "cyan", label: "Cyan (1200-1599)", cssClass: "diff-cyan", fillRatio, isMetal: false };
  }
  if (difficulty < 2000) {
    return { tier: "blue", label: "Blue (1600-1999)", cssClass: "diff-blue", fillRatio, isMetal: false };
  }
  if (difficulty < 2400) {
    return { tier: "yellow", label: "Yellow (2000-2399)", cssClass: "diff-yellow", fillRatio, isMetal: false };
  }
  if (difficulty < 2800) {
    return { tier: "orange", label: "Orange (2400-2799)", cssClass: "diff-orange", fillRatio, isMetal: false };
  }
  if (difficulty < 3200) {
    return { tier: "red", label: "Red (2800-3199)", cssClass: "diff-red", fillRatio, isMetal: false };
  }
  if (difficulty < 3600) {
    return { tier: "bronze", label: "Bronze (3200-3599)", cssClass: "diff-bronze", fillRatio: 1, isMetal: true };
  }
  if (difficulty < 4000) {
    return { tier: "silver", label: "Silver (3600-3999)", cssClass: "diff-silver", fillRatio: 1, isMetal: true };
  }
  return { tier: "gold", label: "Gold (4000+)", cssClass: "diff-gold", fillRatio: 1, isMetal: true };
}

export function getRatedTarget(contest: Pick<RawContest, "start_epoch_second" | "rate_change">): number | "All" | "Unrated" {
  if (contest.start_epoch_second < AGC_001_START) return "Unrated";
  if (!contest.rate_change || contest.rate_change === "-") return "Unrated";
  if (contest.rate_change === "All") return "All";
  const parts = contest.rate_change.split("~").map((p) => p.trim());
  if (parts.length !== 2) return "Unrated";
  const upper = Number.parseInt(parts[1], 10);
  if (Number.isFinite(upper) && upper > 0) return upper;
  const lower = Number.parseInt(parts[0], 10);
  if (Number.isFinite(lower) && lower >= 0) return "All";
  return "Unrated";
}

const EDUCATIONAL_CONTESTS = new Set([
  "dp",
  "tdpc",
  "typical90",
  "tessoku-book",
  "math-and-algorithm",
  "practice2",
  "APG4b",
  "APG4bPython",
  "atc001",
  "atc002",
]);

export function classifyContest(contest: RawContest, problemCount = 100): ContestCategory {
  if (/^abc\d{3,}$/.test(contest.id)) return "ABC";
  if (/^arc\d{3,}$/.test(contest.id)) return "ARC";
  if (/^agc\d{3,}$/.test(contest.id)) return "AGC";
  if (/^ahc\d{3,}$/.test(contest.id) || contest.id === "toyota2023summer-final") return "AHC";
  if (/^awc\d{3,}$/.test(contest.id)) return "AWC";
  if (contest.id.startsWith("adt_")) return "ADT";
  if (EDUCATIONAL_CONTESTS.has(contest.id)) return "Educational";

  const isRated =
    contest.rate_change !== "-" &&
    contest.start_epoch_second >= AGC_001_START &&
    problemCount >= 2;

  if (isRated) {
    const ratedTarget = getRatedTarget(contest);
    if (ratedTarget === "All") return "AGC-Like";
    if (typeof ratedTarget === "number" && ratedTarget < 2000) return "ABC-Like";
    return "ARC-Like";
  }

  if (contest.id.startsWith("past")) return "PAST";
  if (contest.id.startsWith("joi")) return "JOI";
  if (/^(jag|JAG)/.test(contest.id)) return "JAG";

  if (
    /(^Chokudai Contest|ハーフマラソン|^HACK TO THE FUTURE|Asprova|Heuristics Contest)/.test(contest.title) ||
    /(^future-meets-you-contest|^hokudai-hitachi|^toyota-hc)/.test(contest.id) ||
    [
      "toyota2023summer-final-open",
      "genocon2021",
      "stage0-2021",
      "caddi2019",
      "pakencamp-2019-day2",
      "kuronekoyamato-contest2019",
      "wn2017_1",
    ].includes(contest.id)
  ) {
    return "Marathon";
  }

  if (
    /(ドワンゴ|^Mujin|SoundHound|^codeFlyer|^COLOCON|みんなのプロコン|CODE THANKS FESTIVAL)/.test(contest.title) ||
    /(CODE FESTIVAL|^DISCO|日本最強プログラマー学生選手権|全国統一プログラミング王|Indeed)/.test(contest.title) ||
    /(^Donuts|^dwango|^DigitalArts|^Code Formula|天下一プログラマーコンテスト|^Toyota)/.test(contest.title)
  ) {
    return "Other Sponsored";
  }

  return "Other Contests";
}

export function getShortContestName(contest: Pick<RawContest, "id" | "title">): string {
  const abcMatch = /^abc(\d+)$/.exec(contest.id);
  if (abcMatch) return `ABC ${abcMatch[1]}`;
  const arcMatch = /^arc(\d+)$/.exec(contest.id);
  if (arcMatch) return `ARC ${arcMatch[1]}`;
  const agcMatch = /^agc(\d+)$/.exec(contest.id);
  if (agcMatch) return `AGC ${agcMatch[1]}`;
  const ahcMatch = /^ahc(\d+)$/.exec(contest.id);
  if (ahcMatch) return `AHC ${ahcMatch[1]}`;
  const awcMatch = /^awc(\d+)$/.exec(contest.id);
  if (awcMatch) return `AWC ${awcMatch[1]}`;
  const adtMatch = /^adt_(all|easy|medium|hard)_(\d{4})(\d{2})(\d{2})_(\d+)$/.exec(contest.id);
  if (adtMatch) {
    return `ADT ${adtMatch[1].toUpperCase()} ${adtMatch[2]}-${adtMatch[3]}-${adtMatch[4]} #${adtMatch[5]}`;
  }
  const pastMatch = /^past(\d+)/.exec(contest.id);
  if (pastMatch) return `PAST ${pastMatch[1]}`;
  return contest.id.toUpperCase();
}

export function getLikeCategory(category: ContestCategory): ContestCategory | undefined {
  switch (category) {
    case "ABC":
      return "ABC-Like";
    case "ARC":
      return "ARC-Like";
    case "AGC":
      return "AGC-Like";
    default:
      return undefined;
  }
}

export function isLikeCategory(category: ContestCategory): boolean {
  return category === "ABC-Like" || category === "ARC-Like" || category === "AGC-Like";
}

export function getContestColumnKey(problemIndex: string, category: ContestCategory): string {
  if (problemIndex === "Ex") return "H/Ex";
  if (problemIndex === "H" && (category === "ABC" || category === "ABC-Like")) {
    return "H/Ex";
  }
  const splitMatch = /^([A-Za-z])\d+$/.exec(problemIndex.trim());
  if (splitMatch) {
    return splitMatch[1].toUpperCase();
  }
  return problemIndex;
}

export function compareProblemIndex(a: string, b: string): number {
  if (a === b) return 0;
  if (a === "H/Ex" || a === "Ex") {
    if (b === "H/Ex" || b === "Ex") return a.localeCompare(b);
    return b.length === 1 && b <= "G" ? 1 : a.localeCompare(b);
  }
  if (b === "H/Ex" || b === "Ex") {
    return a.length === 1 && a <= "G" ? -1 : a.localeCompare(b);
  }

  const aMatch = /^([a-zA-Z]*)(\d*)([a-zA-Z]*)$/.exec(a);
  const bMatch = /^([a-zA-Z]*)(\d*)([a-zA-Z]*)$/.exec(b);
  if (aMatch && bMatch) {
    const prefixCmp = aMatch[1].localeCompare(bMatch[1]);
    if (prefixCmp !== 0) return prefixCmp;
    const aNum = aMatch[2] ? Number.parseInt(aMatch[2], 10) : -1;
    const bNum = bMatch[2] ? Number.parseInt(bMatch[2], 10) : -1;
    if (aNum !== bNum) return aNum - bNum;
    return aMatch[3].localeCompare(bMatch[3]);
  }
  return a.localeCompare(b);
}

export function computeRatingInfo(history: readonly ContestParticipation[]): RatingInfo {
  if (history.length === 0) {
    return { rating: 0, maxRating: 0, participationCount: 0, internalRating: null };
  }
  const latest = history[history.length - 1];
  const rating = latest.NewRating;
  let maxRating = 0;
  let ratedCount = 0;
  for (const entry of history) {
    if (entry.NewRating > maxRating) maxRating = entry.NewRating;
    if (entry.IsRated) ratedCount += 1;
  }

  if (ratedCount === 0) {
    return { rating, maxRating, participationCount: 0, internalRating: null };
  }

  const safeRating = Math.max(1, rating);
  const beforeLowerAdj =
    safeRating <= 400 ? 400 * (1 - Math.log(400 / safeRating)) : safeRating;
  const participationAdj =
    ((Math.sqrt(1 - 0.9 ** (2 * ratedCount)) / (1 - 0.9 ** ratedCount) - 1) /
      (Math.sqrt(19) - 1)) *
    1200;

  return {
    rating,
    maxRating,
    participationCount: ratedCount,
    internalRating: beforeLowerAdj + participationAdj,
  };
}

export function predictSolveProbability(
  problem: Pick<Problem, "rawDifficulty" | "discrimination">,
  internalRating: number,
): number | null {
  if (problem.rawDifficulty === undefined || problem.discrimination === undefined) return null;
  return 1 / (1 + Math.exp(-problem.discrimination * (internalRating - problem.rawDifficulty)));
}

export function predictSolveTimeSeconds(
  problem: Pick<Problem, "slope" | "intercept">,
  internalRating: number,
): number | null {
  if (problem.slope === undefined || problem.intercept === undefined) return null;
  return Math.exp(problem.slope * internalRating + problem.intercept);
}

export function formatSolveProbability(prob: number | null): string {
  if (prob === null || !Number.isFinite(prob)) return "—";
  if (prob < 0.005) return "<1%";
  if (prob > 0.995) return ">99%";
  return `${Math.round(prob * 100)}%`;
}

export function formatSolveTime(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return "—";
  if (seconds < 30) return "<1 min";
  const minutes = Math.round(seconds / 60);
  return minutes === 1 ? "1 min" : `${minutes} mins`;
}

export function getProblemRatingBadgeColor(contest: Pick<Contest, "ratedUpperBound">): DifficultyTierKey | null {
  if (contest.ratedUpperBound === "Unrated") return null;
  if (contest.ratedUpperBound === "All") return "red";
  return getDifficultyAppearance(contest.ratedUpperBound - 1).tier;
}

export type FilterColorId =
  | "gray"
  | "brown"
  | "green"
  | "cyan"
  | "blue"
  | "yellow"
  | "orange"
  | "red"
  | "unrated";

export const DIFFICULTY_COLOR_TIERS: readonly {
  id: FilterColorId;
  shortLabel: string;
  rangeLabel: string;
  dotColor: string;
  bg: string;
  fg: string;
}[] = [
  { id: "gray", shortLabel: "Gray", rangeLabel: "<400", dotColor: "#9ca3af", bg: "#9ca3af", fg: "#0b0f14" },
  { id: "brown", shortLabel: "Brown", rangeLabel: "400–799", dotColor: "#c07a4b", bg: "#c07a4b", fg: "#0b0f14" },
  { id: "green", shortLabel: "Green", rangeLabel: "800–1199", dotColor: "#4ade80", bg: "#4ade80", fg: "#0b0f14" },
  { id: "cyan", shortLabel: "Cyan", rangeLabel: "1200–1599", dotColor: "#22d3ee", bg: "#22d3ee", fg: "#0b0f14" },
  { id: "blue", shortLabel: "Blue", rangeLabel: "1600–1999", dotColor: "#60a5fa", bg: "#60a5fa", fg: "#0b0f14" },
  { id: "yellow", shortLabel: "Yellow", rangeLabel: "2000–2399", dotColor: "#facc15", bg: "#facc15", fg: "#0b0f14" },
  { id: "orange", shortLabel: "Orange", rangeLabel: "2400–2799", dotColor: "#fb923c", bg: "#fb923c", fg: "#0b0f14" },
  { id: "red", shortLabel: "Red", rangeLabel: "2800+", dotColor: "#f87171", bg: "#f87171", fg: "#0b0f14" },
  { id: "unrated", shortLabel: "Unrated", rangeLabel: "N/A", dotColor: "#6b7280", bg: "#475569", fg: "#f8fafc" },
];

export function getFilterColorId(difficulty: number | undefined): FilterColorId {
  if (difficulty === undefined) return "unrated";
  if (difficulty < 400) return "gray";
  if (difficulty < 800) return "brown";
  if (difficulty < 1200) return "green";
  if (difficulty < 1600) return "cyan";
  if (difficulty < 2000) return "blue";
  if (difficulty < 2400) return "yellow";
  if (difficulty < 2800) return "orange";
  return "red";
}

export function getFilterTierMeta(difficulty: number | undefined) {
  const id = getFilterColorId(difficulty);
  return DIFFICULTY_COLOR_TIERS.find((t) => t.id === id) ?? DIFFICULTY_COLOR_TIERS[8];
}

export const PROBLEM_INDICES = ["A", "B", "C", "D", "E", "F", "G", "H/Ex", "I", "J", "K", "L"] as const;

export const DIFFICULTY_SELECT_OPTIONS = [
  -1, 0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600,
  1700, 1800, 1900, 2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 3000, 3200, 3400, 3600,
  4000, 4400,
] as const;

export const POINT_SELECT_OPTIONS = [
  100, 150, 200, 250, 300, 350, 400, 425, 450, 475, 500, 525, 550, 575, 600, 625, 650, 675, 700,
  800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900, 2000, 2200, 2400, 2500,
  3000,
] as const;

export const USER_BADGE_COLORS = [
  "#58a6ff",
  "#34d399",
  "#d29922",
  "#f778ba",
  "#a78bfa",
  "#4ade80",
  "#79c0ff",
] as const;

export function normalizeProblemIndexForRange(index: string): string {
  const upper = index.trim().toUpperCase();
  if (upper === "H" || upper === "EX") return "H/Ex";
  return index.trim();
}
