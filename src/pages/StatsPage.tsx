import { useMemo, useState } from "react";
import { useAppData } from "../context/AppDataContext";
import { CONTEST_CATEGORIES, type ContestCategory } from "../types/atcoder";
import { getDifficultyAppearance } from "../utils/atcoder";
import { readStorageValue, STORAGE_KEYS, writeStorageJson } from "../utils/storage";
import { computeJstStreakStats } from "../utils/submissionStats";
import { getLocalDateKey } from "../utils/time";
import {
  DonutChart,
  VerticalBarChart,
  YearHeatmapSvg,
  type BarBucket,
  type ChartSlice,
} from "../components/charts/SvgCharts";

const VERDICT_COLORS: Record<string, string> = {
  AC: "#22c55e",
  WA: "#ef4444",
  TLE: "#f59e0b",
  RE: "#a855f7",
  CE: "#64748b",
  MLE: "#ec4899",
  OLE: "#06b6d4",
  QLE: "#8b5cf6",
  IE: "#94a3b8",
};

const DIFFICULTY_BUCKETS = [
  { label: "<400", css: "diff-grey", min: 0, max: 399, color: "var(--circle-grey)" },
  { label: "400", css: "diff-brown", min: 400, max: 799, color: "var(--circle-brown)" },
  { label: "800", css: "diff-green", min: 800, max: 1199, color: "var(--circle-green)" },
  { label: "1200", css: "diff-cyan", min: 1200, max: 1599, color: "var(--circle-cyan)" },
  { label: "1600", css: "diff-blue", min: 1600, max: 1999, color: "var(--circle-blue)" },
  { label: "2000", css: "diff-yellow", min: 2000, max: 2399, color: "var(--circle-yellow)" },
  { label: "2400", css: "diff-orange", min: 2400, max: 2799, color: "var(--circle-orange)" },
  { label: "2800", css: "diff-red", min: 2800, max: 3199, color: "var(--circle-red)" },
  { label: "3200+", css: "diff-bronze", min: 3200, max: 99999, color: "#965c2c" },
] as const;

export default function StatsPage() {
  const { catalog, handles, submissions, submissionsLoading, primaryRatingInfo } = useAppData();

  const [selectedYear, setSelectedYear] = useState<string>(() =>
    readStorageValue<string>(STORAGE_KEYS.STATS_YEAR, "latest"),
  );

  const analytics = useMemo(() => {
    const verdictCounts = new Map<string, number>();
    const solvedIds = new Set<string>();
    const attemptedIds = new Set<string>();
    const subCountByDate = new Map<string, number>();
    const yearsSet = new Set<number>();
    const langAcIds = new Map<string, Set<string>>();
    const langTotalCount = new Map<string, number>();

    const diffTierSubTotal = new Array<number>(DIFFICULTY_BUCKETS.length).fill(0);
    const diffTierSubAc = new Array<number>(DIFFICULTY_BUCKETS.length).fill(0);
    const diffTierSolvedSet = DIFFICULTY_BUCKETS.map(() => new Set<string>());
    const diffTierAttemptedSet = DIFFICULTY_BUCKETS.map(() => new Set<string>());

    const catSubTotal = new Map<ContestCategory, number>();
    const catSubAc = new Map<ContestCategory, number>();
    const catSolvedIds = new Map<ContestCategory, Set<string>>();

    for (const sub of submissions) {
      verdictCounts.set(sub.result, (verdictCounts.get(sub.result) ?? 0) + 1);

      const d = new Date(sub.epoch_second * 1000);
      yearsSet.add(d.getFullYear());
      const dateKey = getLocalDateKey(sub.epoch_second);
      subCountByDate.set(dateKey, (subCountByDate.get(dateKey) ?? 0) + 1);

      if (sub.language) {
        langTotalCount.set(sub.language, (langTotalCount.get(sub.language) ?? 0) + 1);
        if (sub.result === "AC") {
          let set = langAcIds.get(sub.language);
          if (!set) {
            set = new Set();
            langAcIds.set(sub.language, set);
          }
          set.add(sub.problem_id);
        }
      }

      if (sub.result === "AC") solvedIds.add(sub.problem_id);
      else attemptedIds.add(sub.problem_id);

      const problem = catalog?.problemById.get(sub.problem_id);
      const contest = catalog?.contestById.get(sub.contest_id);
      const cat: ContestCategory = contest?.category ?? problem?.category ?? "Other Contests";

      catSubTotal.set(cat, (catSubTotal.get(cat) ?? 0) + 1);
      if (sub.result === "AC") {
        catSubAc.set(cat, (catSubAc.get(cat) ?? 0) + 1);
        let cSet = catSolvedIds.get(cat);
        if (!cSet) {
          cSet = new Set();
          catSolvedIds.set(cat, cSet);
        }
        cSet.add(sub.problem_id);
      }

      if (problem?.difficulty !== undefined) {
        const bIdx = DIFFICULTY_BUCKETS.findIndex(
          (b) => problem.difficulty! >= b.min && problem.difficulty! <= b.max,
        );
        if (bIdx >= 0) {
          diffTierSubTotal[bIdx] += 1;
          if (sub.result === "AC") {
            diffTierSubAc[bIdx] += 1;
            diffTierSolvedSet[bIdx].add(problem.id);
          } else {
            diffTierAttemptedSet[bIdx].add(problem.id);
          }
        }
      }
    }

    for (let i = 0; i < DIFFICULTY_BUCKETS.length; i++) {
      for (const pid of diffTierSolvedSet[i]) {
        diffTierAttemptedSet[i].delete(pid);
      }
    }

    let ratedSolvedSum = 0;
    let ratedSolvedCount = 0;
    if (catalog) {
      for (const pid of solvedIds) {
        const p = catalog.problemById.get(pid);
        if (p?.difficulty !== undefined) {
          ratedSolvedSum += p.difficulty;
          ratedSolvedCount += 1;
        }
      }
    }

    const totalByCat = new Map<ContestCategory, number>();
    const totalByDiffTier = new Array<number>(DIFFICULTY_BUCKETS.length).fill(0);
    if (catalog) {
      for (const p of catalog.problems) {
        totalByCat.set(p.category, (totalByCat.get(p.category) ?? 0) + 1);
        if (p.difficulty !== undefined) {
          const bIdx = DIFFICULTY_BUCKETS.findIndex(
            (b) => p.difficulty! >= b.min && p.difficulty! <= b.max,
          );
          if (bIdx >= 0) totalByDiffTier[bIdx] += 1;
        }
      }
    }

    const verdictSlices: ChartSlice[] = [...verdictCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([result, count]) => ({
        label: result,
        value: count,
        color: VERDICT_COLORS[result] ?? "#64748b",
      }));

    const solveByDiffBuckets: BarBucket[] = DIFFICULTY_BUCKETS.map((b, idx) => {
      const solved = diffTierSolvedSet[idx].size;
      const attempted = diffTierAttemptedSet[idx].size;
      return {
        label: b.label,
        primary: solved,
        secondary: attempted,
        color: b.color,
        secondaryColor: "light-dark(#fca5a5, #b91c1c)",
        tooltip: `${b.label}: ${solved} solved, ${attempted} attempted`,
      };
    });

    const acRateByDiffBuckets: BarBucket[] = DIFFICULTY_BUCKETS.map((b, idx) => {
      const tot = diffTierSubTotal[idx];
      const ac = diffTierSubAc[idx];
      const pct = tot > 0 ? (ac / tot) * 100 : 0;
      return {
        label: b.label,
        primary: Number(pct.toFixed(1)),
        color: b.color,
        tooltip: `${b.label}: ${pct.toFixed(1)}% AC (${ac}/${tot} submissions)`,
      };
    });

    const tierCoverage = DIFFICULTY_BUCKETS.map((b, idx) => ({
      ...b,
      solved: diffTierSolvedSet[idx].size,
      total: totalByDiffTier[idx],
    }));

    const categoryCards = CONTEST_CATEGORIES.filter((c) => (catSubTotal.get(c) ?? 0) > 0).map(
      (cat) => {
        const totalSubs = catSubTotal.get(cat) ?? 0;
        const acSubs = catSubAc.get(cat) ?? 0;
        const solvedUnique = catSolvedIds.get(cat)?.size ?? 0;
        const catTotalProblems = totalByCat.get(cat) ?? 0;
        return {
          category: cat,
          totalSubs,
          acSubs,
          acRate: totalSubs > 0 ? (acSubs / totalSubs) * 100 : 0,
          solvedUnique,
          catTotalProblems,
        };
      },
    );

    const topLanguages = [...langTotalCount.entries()]
      .map(([lang, total]) => ({
        lang,
        total,
        acUnique: langAcIds.get(lang)?.size ?? 0,
      }))
      .sort((a, b) => b.acUnique - a.acUnique || b.total - a.total)
      .slice(0, 8);

    const years = [...yearsSet].sort((a, b) => b - a);
    const streaks = computeJstStreakStats(submissions);

    return {
      verdictSlices,
      solveByDiffBuckets,
      acRateByDiffBuckets,
      tierCoverage,
      categoryCards,
      topLanguages,
      subCountByDate,
      years,
      streaks,
      uniqueSolvedCount: solvedIds.size,
      avgDifficulty: ratedSolvedCount > 0 ? Math.round(ratedSolvedSum / ratedSolvedCount) : undefined,
    };
  }, [submissions, catalog]);

  if (handles.length === 0) {
    return (
      <main className="page-workspace">
        <div className="status-banner">
          Add an AtCoder handle in the top navigation bar to view submission analytics and heatmaps.
        </div>
      </main>
    );
  }

  if (submissionsLoading && submissions.length === 0) {
    return (
      <main className="page-workspace">
        <div className="status-banner">Syncing submissions…</div>
      </main>
    );
  }

  if (submissions.length === 0) {
    return (
      <main className="page-workspace">
        <div className="status-banner">No submission data available for the active handle(s).</div>
      </main>
    );
  }

  const activeYears =
    selectedYear === "all"
      ? analytics.years
      : analytics.years.includes(Number(selectedYear))
        ? [Number(selectedYear)]
        : analytics.years.slice(0, 1);

  return (
    <main className="page-workspace">
      <header style={{ marginBlockEnd: "1rem" }}>
        <p className="section-kicker">Analytics</p>
        <h1 className="page-title">Stats</h1>
      </header>

      <div className="card-grid-4" style={{ marginBlockEnd: "1.1rem" }}>
        <div className="ac-card">
          <span className="ac-card__label">Unique AC Problems</span>
          <span className="ac-card__value">{analytics.uniqueSolvedCount.toLocaleString()}</span>
          <span className="ac-card__desc">
            Out of {submissions.length.toLocaleString()} total submissions
          </span>
        </div>

        <div className="ac-card">
          <span className="ac-card__label">Longest Streak (JST)</span>
          <span className="ac-card__value">
            {analytics.streaks.longestStreak}{" "}
            {analytics.streaks.longestStreak === 1 ? "day" : "days"}
          </span>
          <span className="ac-card__desc">
            Current streak: {analytics.streaks.currentStreak}d · {analytics.streaks.totalAcDays} AC{" "}
            {analytics.streaks.totalAcDays === 1 ? "day" : "days"}
          </span>
        </div>

        <div className="ac-card">
          <span className="ac-card__label">Average Solved Difficulty</span>
          <span
            className={`ac-card__value ${
              analytics.avgDifficulty !== undefined
                ? getDifficultyAppearance(analytics.avgDifficulty).cssClass
                : ""
            }`}
          >
            {analytics.avgDifficulty !== undefined ? analytics.avgDifficulty : "—"}
          </span>
          <span className="ac-card__desc">Across all rated problems solved</span>
        </div>

        <div className="ac-card">
          <span className="ac-card__label">AtCoder Rating</span>
          <span
            className={`ac-card__value ${
              primaryRatingInfo && primaryRatingInfo.participationCount > 0
                ? getDifficultyAppearance(primaryRatingInfo.rating).cssClass
                : ""
            }`}
          >
            {primaryRatingInfo && primaryRatingInfo.participationCount > 0
              ? primaryRatingInfo.rating
              : "—"}
          </span>
          <span className="ac-card__desc">
            {primaryRatingInfo && primaryRatingInfo.participationCount > 0
              ? `Max: ${primaryRatingInfo.maxRating} (${primaryRatingInfo.participationCount} rated)`
              : "No rated contest history"}
          </span>
        </div>
      </div>

      <div className="stats-bento">
        <section className="chart-panel chart-panel--third">
          <h2 className="chart-panel__title">Submissions by Verdict</h2>
          <DonutChart
            title="Submissions by Verdict"
            slices={analytics.verdictSlices}
            centerLabel={submissions.length.toLocaleString()}
            centerSublabel="Submissions"
          />
        </section>

        <section className="chart-panel chart-panel--third">
          <h2 className="chart-panel__title">Top Languages (Unique AC)</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.52rem" }}>
            {analytics.topLanguages.map((item) => {
              const maxAc = Math.max(1, analytics.topLanguages[0]?.acUnique ?? 1);
              const pct = (item.acUnique / maxAc) * 100;
              return (
                <div key={item.lang} style={{ display: "flex", flexDirection: "column", gap: "0.18rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
                    <span style={{ fontWeight: 500 }}>{item.lang}</span>
                    <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                      {item.acUnique.toLocaleString()} AC ({item.total.toLocaleString()})
                    </span>
                  </div>
                  <div
                    style={{
                      blockSize: "0.42rem",
                      borderRadius: "999px",
                      background: "var(--bg-surface-hover)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        inlineSize: `${pct}%`,
                        blockSize: "100%",
                        background: "var(--accent)",
                        borderRadius: "999px",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="chart-panel chart-panel--third">
          <h2 className="chart-panel__title">Catalog Coverage by Tier</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.46rem" }}>
            {analytics.tierCoverage.map((t) => {
              const pct = t.total > 0 ? Math.min(100, (t.solved / t.total) * 100) : 0;
              return (
                <div key={t.label} style={{ display: "flex", flexDirection: "column", gap: "0.14rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem" }}>
                    <span className={t.css} style={{ fontWeight: 600 }}>
                      {t.label}
                    </span>
                    <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                      {t.solved.toLocaleString()} / {t.total.toLocaleString()} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div
                    style={{
                      blockSize: "0.4rem",
                      borderRadius: "999px",
                      background: "var(--bg-surface-hover)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        inlineSize: `${pct}%`,
                        blockSize: "100%",
                        background: t.color,
                        borderRadius: "999px",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="chart-panel">
          <h2 className="chart-panel__title">Solve Count by Difficulty</h2>
          <VerticalBarChart
            title="Solve count by difficulty tier"
            buckets={analytics.solveByDiffBuckets}
          />
        </section>

        <section className="chart-panel">
          <h2 className="chart-panel__title">Difficulty by AC Percentage</h2>
          <VerticalBarChart
            title="Acceptance percentage by difficulty tier"
            buckets={analytics.acRateByDiffBuckets}
            maxValue={100}
            unit="%"
          />
        </section>

        <section className="chart-panel chart-panel--full">
          <h2 className="chart-panel__title">Contest Categories by AC Percentage</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(14rem, 1fr))",
              gap: "0.75rem",
            }}
          >
            {analytics.categoryCards.map((cat) => (
              <div
                key={cat.category}
                style={{
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "0.5rem",
                  padding: "0.75rem",
                  background: "var(--bg-page)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <strong>{cat.category}</strong>
                  <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--success-text)" }}>
                    {cat.acRate.toFixed(1)}% AC
                  </span>
                </div>
                <div
                  style={{
                    blockSize: "0.4rem",
                    borderRadius: "999px",
                    background: "var(--danger-bg)",
                    overflow: "hidden",
                    marginBlock: "0.45rem",
                  }}
                >
                  <div
                    style={{
                      inlineSize: `${cat.acRate}%`,
                      blockSize: "100%",
                      background: "#22c55e",
                    }}
                  />
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                  {cat.solvedUnique.toLocaleString()}
                  {cat.catTotalProblems > 0 ? ` / ${cat.catTotalProblems.toLocaleString()}` : ""} problems ·{" "}
                  {cat.acSubs.toLocaleString()}/{cat.totalSubs.toLocaleString()} subs
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="chart-panel chart-panel--full">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "0.75rem",
              marginBlockEnd: "0.9rem",
            }}
          >
            <h2 className="chart-panel__title" style={{ margin: 0 }}>
              Submissions HeatMap
            </h2>
            <select
              aria-label="Select heatmap year"
              className="form-select"
              value={selectedYear === "all" ? "all" : String(activeYears[0] ?? "all")}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                writeStorageJson(STORAGE_KEYS.STATS_YEAR, e.target.value);
              }}
            >
              <option value="all">All Years ({analytics.years.length})</option>
              {analytics.years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "1.1rem" }}>
            {activeYears.map((yr) => (
              <YearHeatmapSvg key={yr} year={yr} countsByDate={analytics.subCountByDate} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
