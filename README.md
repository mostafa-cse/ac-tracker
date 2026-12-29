# ACTracker (`ac-tracker.netlify.app`)

A fast, high-efficiency AtCoder companion web application modeled after **CFTracker** (`cftracker.netlify.app`) and powered by the [kenkoooo AtCoder Problems API](https://github.com/kenkoooo/AtCoderProblems/blob/main/doc/api.md).

## Key Features

- **Home Dashboard (`/`)**
  - Multi-handle AtCoder tracking (`@handle1, @handle2`) with rating-colored badges and live incremental submission sync.
  - **Snapshot** period selector (`Week`, `Month`, `Year`, `Custom` date range) with clickable KPI cards: Solved count, Active days (+ inline activity strip), Average solved difficulty, and Attempted-but-unsolved count.
  - **Quick Actions** for Contest Matrix, Random Problem, Random Contest, Attempted Problems queue, Stats, and Practice Lists.
- **Contest Matrix (`/contests`)**
  - Replaces the single-page `kenkoooo.com/atcoder/#/table/` layout with fast paginated rendering and separate categories (`ABC`, `ARC`, `AGC`, `ABC-Like`, `ARC-Like`, `AGC-Like`, `AHC`, `AWC`, `ADT`, `PAST`, `JOI`, `JAG`, `Marathon`, `Other Sponsored`, `Other Contests`).
  - Supports multi-category selection, `Merge "-Like" Contests`, `Hide Completed Contests`, `Solve Status` / `Contest Result` (in-contest solve times + penalties) / `Language` cell coloring modes, `In-Contest` vs `Practice` timing filters, difficulty circles with solve probability & estimated time, and random contest selection.
- **Problem Browser (`/problems`)**
  - Fast client-side filtering across 10,000+ AtCoder problems by search query (`/` keyboard shortcut), difficulty slider (`0–4000+`), unrated toggle, point values, contest category, solve status, and contest dates.
  - Accessible sortable columns (`ID`, `Contest`, `Difficulty`, `Points`, `Solvers`), random problem picker, and quick-add to local practice lists.
- **Stats & Analytics (`/stats`)**
  - Summary metrics (Unique AC, Longest/Current JST Streak, Average Solved Difficulty, AtCoder Rating).
  - Interactive SVG charts: Submissions by Verdict donut, Top Languages, Solve Count by Difficulty tier, Difficulty by AC%, Contest Categories by AC%, and multi-year Submissions Calendar HeatMap.
- **Local Practice Lists (`/lists`)**
  - Zero-login local-first IndexedDB practice lists: create, rename, delete, reorder, track practice status (`To Do`, `In Progress`, `Solved`, `Needs Review`), set personal difficulty/notes, and import/export CSV or JSON.

## Performance Design

- **IndexedDB Caching**: Static catalogs (`contests.json`, `merged-problems.json`, `contest-problem.json`, `problem-models.json`) and per-handle submission histories are cached in IndexedDB (`ac-tracker-db`), enabling near-instant repeat loads and delta-only submission syncs via `v3/user/submission_count` + `v3/user/submissions`.
- **Responsive Main Thread**: Heavy catalog indexing yields periodically (`scheduler.yield()` with `setTimeout` fallback) to keep Interaction to Next Paint (INP) snappy.
- **Zero Heavy UI Dependencies**: Native `<dialog>`, native Popover API (with fallback), `light-dark()` + `<meta name="color-scheme">` theme switching without FOUC, and crisp inline SVG charts.

## Scripts

```bash
pnpm install
pnpm dev
pnpm typecheck
pnpm test
pnpm build
```

## Netlify Deployment

Configured via [`netlify.toml`](./netlify.toml) (`pnpm run build` publishing `dist/`, with a same-origin `/api/kenkoooo/*` proxy to `https://kenkoooo.com/atcoder/:splat` and SPA fallback routing to `/index.html`). Local Vite dev and preview also proxy `/api/kenkoooo/*` via [`vite.config.ts`](./vite.config.ts) to prevent browser CORS cache issues.
