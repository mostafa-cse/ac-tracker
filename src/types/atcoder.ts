export const CONTEST_CATEGORIES = [
  "ABC",
  "ARC",
  "AGC",
  "ABC-Like",
  "ARC-Like",
  "AGC-Like",
  "AHC",
  "AWC",
  "ADT",
  "Educational",
  "PAST",
  "JOI",
  "JAG",
  "Marathon",
  "Other Sponsored",
  "Other Contests",
] as const;

export type ContestCategory = (typeof CONTEST_CATEGORIES)[number];

export const REGULAR_TABLE_CATEGORIES: ReadonlySet<ContestCategory> = new Set([
  "ABC",
  "ARC",
  "AGC",
  "ABC-Like",
  "ARC-Like",
  "AGC-Like",
  "AWC",
  "ADT",
  "PAST",
]);

export interface RawContest {
  id: string;
  start_epoch_second: number;
  duration_second: number;
  title: string;
  rate_change: string;
}

export interface RawMergedProblem {
  id: string;
  contest_id: string;
  problem_index: string;
  name: string;
  title: string;
  shortest_submission_id: number | null;
  shortest_contest_id: string | null;
  shortest_user_id: string | null;
  fastest_submission_id: number | null;
  fastest_contest_id: string | null;
  fastest_user_id: string | null;
  first_submission_id: number | null;
  first_contest_id: string | null;
  first_user_id: string | null;
  source_code_length: number | null;
  execution_time: number | null;
  point: number | null;
  solver_count: number;
}

export interface RawContestProblem {
  contest_id: string;
  problem_id: string;
  problem_index: string;
}

export interface RawProblemModel {
  slope?: number;
  intercept?: number;
  variance?: number;
  difficulty?: number;
  discrimination?: number;
  irt_loglikelihood?: number;
  irt_users?: number;
  is_experimental?: boolean;
}

export interface RawSubmission {
  id: number;
  epoch_second: number;
  problem_id: string;
  contest_id: string;
  user_id: string;
  language: string;
  point: number;
  length: number;
  result: string;
  execution_time: number | null;
}

export interface ContestParticipation {
  IsRated: boolean;
  Place: number;
  OldRating: number;
  NewRating: number;
  Performance: number;
  InnerPerformance?: number;
  ContestScreenName: string;
  ContestName: string;
  StartTime: string;
  EndTime: string;
}

export interface Contest {
  id: string;
  title: string;
  shortName: string;
  startEpochSecond: number;
  durationSecond: number;
  rateChange: string;
  category: ContestCategory;
  ratedUpperBound: number | "All" | "Unrated";
  problemIds: string[];
}

export interface ContestProblemSlot {
  contestId: string;
  problemId: string;
  problemIndex: string;
  columnKey: string;
}

export interface Problem {
  id: string;
  contestId: string;
  problemIndex: string;
  name: string;
  title: string;
  point: number | undefined;
  solverCount: number;
  difficulty: number | undefined;
  rawDifficulty: number | undefined;
  isExperimental: boolean;
  discrimination: number | undefined;
  slope: number | undefined;
  intercept: number | undefined;
  contestStartEpoch: number;
  category: ContestCategory;
  shortestSubmissionId: number | null;
  shortestContestId: string | null;
  shortestUserId: string | null;
  fastestSubmissionId: number | null;
  fastestContestId: string | null;
  fastestUserId: string | null;
  sourceCodeLength: number | null;
  executionTime: number | null;
}

export type Submission = RawSubmission;

export enum SolveStatus {
  SOLVED = "SOLVED",
  ATTEMPTED = "ATTEMPTED",
  UNSOLVED = "UNSOLVED",
}

export enum SubmissionMode {
  ALL = "All",
  IN_CONTEST = "In-Contest",
  PRACTICE = "Practice",
}

export enum ContestColorMode {
  SOLVE_STATUS = "Solve Status",
  CONTEST_RESULT = "Contest Result",
  LANGUAGE = "Language",
}

export interface RatingInfo {
  rating: number;
  maxRating: number;
  participationCount: number;
  internalRating: number | null;
}

export interface CatalogData {
  contests: Contest[];
  contestById: Map<string, Contest>;
  problems: Problem[];
  problemById: Map<string, Problem>;
  contestProblemSlots: Map<string, ContestProblemSlot[]>;
  pointsOptions: number[];
  updatedAt: number;
}

export type PracticeStatus = "todo" | "in_progress" | "solved" | "review";

export interface PracticeListItem {
  problemId: string;
  addedAt: number;
  practiceStatus: PracticeStatus;
  personalDifficulty?: number;
  note?: string;
}

export interface PracticeList {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  items: PracticeListItem[];
}
