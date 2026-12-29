export const Path = {
  HOME: "/",
  CONTESTS: "/contests",
  PROBLEMS: "/problems",
  STATS: "/stats",
  LISTS: "/lists",
} as const;

export type AppPath = (typeof Path)[keyof typeof Path];
