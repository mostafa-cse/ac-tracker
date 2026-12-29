export const STORAGE_KEYS = {
  COLOR_SCHEME: "ac-tracker:color-scheme",
  HANDLES: "ac-tracker:handles",
  HOME_PERIOD: "ac-tracker:home-period",
  HOME_CUSTOM_RANGE: "ac-tracker:home-custom-range",
  CONTEST_FILTER: "ac-tracker:contest-filter",
  PROBLEM_FILTER: "ac-tracker:problem-filter-v2",
  PROBLEM_BOOKMARKS: "ac-tracker:problem-bookmarks",
  PROBLEM_HIDE_DIFF: "ac-tracker:problem-hide-diff",
  PROBLEM_HIDE_DATE: "ac-tracker:problem-hide-date",
  PROBLEM_SIDEBAR_WIDTH: "ac-tracker:problem-sidebar-width",
  STATS_YEAR: "ac-tracker:stats-heatmap-year",
  ACTIVE_LIST_ID: "ac-tracker:active-list-id",
} as const;

export function readStorageJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

export function readStorageValue<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorageJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}
