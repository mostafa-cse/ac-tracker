import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { useAppData } from "../context/AppDataContext";
import {
  getContestUrl,
  getDifficultyAppearance,
  getProblemUrl,
  getSubmissionUrl,
  getUserProfileUrl,
} from "../utils/atcoder";
import { Path } from "../utils/routes";
import { readStorageJson, readStorageValue, STORAGE_KEYS, writeStorageJson } from "../utils/storage";
import {
  buildSubmissionIndex,
  computeJstStreakStats,
  computeSnapshotMetrics,
} from "../utils/submissionStats";
import { formatDateInput, formatShortDate, formatTimestamp, getLocalDateKey, parseDateInputValue } from "../utils/time";
import { ActivityStrip } from "../components/charts/SvgCharts";
import CheckList from "../components/common/CheckList";
import DifficultyCircle from "../components/common/DifficultyCircle";
import {
  IconChart,
  IconDice,
  IconGrid,
  IconListChecks,
  IconPlus,
  IconRefresh,
  IconTrophy,
  IconX,
} from "../components/common/Icons";

const PERIODS = ["Week", "Month", "Year", "Custom"] as const;
type SnapshotPeriod = (typeof PERIODS)[number];

interface CustomDateRange {
  minDate: string;
  maxDate: string;
}

const DIFFICULTY_TIERS = [
  { label: "Grey", min: 0, max: 399, color: "var(--circle-grey)", css: "diff-grey" },
  { label: "Brown", min: 400, max: 799, color: "var(--circle-brown)", css: "diff-brown" },
  { label: "Green", min: 800, max: 1199, color: "var(--circle-green)", css: "diff-green" },
  { label: "Cyan", min: 1200, max: 1599, color: "var(--circle-cyan)", css: "diff-cyan" },
  { label: "Blue", min: 1600, max: 1999, color: "var(--circle-blue)", css: "diff-blue" },
  { label: "Yellow", min: 2000, max: 2399, color: "var(--circle-yellow)", css: "diff-yellow" },
  { label: "Orange", min: 2400, max: 2799, color: "var(--circle-orange)", css: "diff-orange" },
  { label: "Red+", min: 2800, max: 99999, color: "var(--circle-red)", css: "diff-red" },
] as const;

function getDateRangeForPeriod(
  period: SnapshotPeriod,
  customRange: CustomDateRange,
): { startEpoch?: number; endEpoch?: number; label: string; dayCount?: number } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (period === "Custom") {
    const start = customRange.minDate ? parseDateInputValue(customRange.minDate) : undefined;
    const endRaw = customRange.maxDate ? parseDateInputValue(customRange.maxDate) : undefined;
    const end = endRaw ? new Date(endRaw.getTime()) : undefined;
    if (end) end.setDate(end.getDate() + 1);

    const label =
      start && endRaw
        ? `${formatShortDate(start)} to ${formatShortDate(endRaw)}`
        : start
          ? `Since ${formatShortDate(start)}`
          : endRaw
            ? `Through ${formatShortDate(endRaw)}`
            : "All time";

    const dayCount =
      start && end ? Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000)) : undefined;

    return {
      startEpoch: start ? Math.floor(start.getTime() / 1000) : undefined,
      endEpoch: end ? Math.floor(end.getTime() / 1000) : undefined,
      label,
      dayCount,
    };
  }

  const days = period === "Week" ? 7 : period === "Month" ? 30 : 365;
  const start = new Date(today);
  start.setDate(start.getDate() - (days - 1));

  return {
    startEpoch: Math.floor(start.getTime() / 1000),
    endEpoch: Math.floor(tomorrow.getTime() / 1000),
    label: `${formatShortDate(start)} to ${formatShortDate(today)}`,
    dayCount: days,
  };
}

export default function HomePage() {
  const navigate = useNavigate();
  const {
    catalog,
    catalogLoading,
    handles,
    addHandle,
    removeHandle,
    submissions,
    submissionsLoading,
    syncProgressText,
    submissionsError,
    syncSubmissions,
    primaryRatingInfo,
    ratingByHandle,
    lists,
    addProblemToList,
    pushToast,
  } = useAppData();

  const [period, setPeriod] = useState<SnapshotPeriod>(() =>
    readStorageValue<SnapshotPeriod>(STORAGE_KEYS.HOME_PERIOD, "Week"),
  );
  const [customRange, setCustomRange] = useState<CustomDateRange>(() =>
    readStorageJson<CustomDateRange>(STORAGE_KEYS.HOME_CUSTOM_RANGE, {
      minDate: "",
      maxDate: "",
    }),
  );
  const [showAddInput, setShowAddInput] = useState(false);
  const [handleDraft, setHandleDraft] = useState("");

  const activeRange = useMemo(
    () => getDateRangeForPeriod(period, customRange),
    [period, customRange],
  );

  const metrics = useMemo(
    () =>
      computeSnapshotMetrics(
        submissions,
        catalog,
        activeRange.startEpoch,
        activeRange.endEpoch,
      ),
    [submissions, catalog, activeRange.startEpoch, activeRange.endEpoch],
  );

  const allTimeIndex = useMemo(
    () => buildSubmissionIndex(submissions, catalog?.contestById),
    [submissions, catalog?.contestById],
  );

  const jstStreaks = useMemo(() => computeJstStreakStats(submissions), [submissions]);

  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const sub of submissions) {
      if (activeRange.startEpoch !== undefined && sub.epoch_second < activeRange.startEpoch) continue;
      if (activeRange.endEpoch !== undefined && sub.epoch_second >= activeRange.endEpoch) continue;
      const key = getLocalDateKey(sub.epoch_second);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [submissions, activeRange.startEpoch, activeRange.endEpoch]);

  // All-time difficulty tier progress across the catalog
  const tierProgress = useMemo(() => {
    const solved = new Array<number>(DIFFICULTY_TIERS.length).fill(0);
    const total = new Array<number>(DIFFICULTY_TIERS.length).fill(0);

    if (catalog) {
      for (const p of catalog.problems) {
        if (p.difficulty === undefined) continue;
        const idx = DIFFICULTY_TIERS.findIndex((t) => p.difficulty! >= t.min && p.difficulty! <= t.max);
        if (idx >= 0) {
          total[idx] += 1;
          if (allTimeIndex.solvedIds.has(p.id)) solved[idx] += 1;
        }
      }
    }

    return DIFFICULTY_TIERS.map((t, idx) => ({
      ...t,
      solved: solved[idx],
      total: total[idx],
    }));
  }, [catalog, allTimeIndex.solvedIds]);

  const recentSubmissions = useMemo(() => {
    if (submissions.length === 0) return [];
    return [...submissions].slice(-8).reverse();
  }, [submissions]);

  // Smart next upsolve recommendations calibrated to user's rating or average solved diff
  const recommendedProblems = useMemo(() => {
    if (!catalog) return [];
    const target =
      primaryRatingInfo && primaryRatingInfo.participationCount > 0
        ? primaryRatingInfo.rating + 100
        : metrics.averageSolvedDifficulty !== undefined
          ? metrics.averageSolvedDifficulty + 100
          : 400;
    const minDiff = Math.max(0, target - 250);
    const maxDiff = target + 250;

    // Prefer attempted problems first, then recent unsolved problems in target window.
    const candidates = catalog.problems
      .filter((p) => {
        if (allTimeIndex.solvedIds.has(p.id)) return false;
        if (p.difficulty === undefined) return false;
        return p.difficulty >= minDiff && p.difficulty <= maxDiff;
      })
      .sort((a, b) => {
        const aAtt = allTimeIndex.attemptedIds.has(a.id) ? 1 : 0;
        const bAtt = allTimeIndex.attemptedIds.has(b.id) ? 1 : 0;
        if (aAtt !== bAtt) return bAtt - aAtt;
        return b.contestStartEpoch - a.contestStartEpoch;
      });

    return candidates.slice(0, 6);
  }, [catalog, primaryRatingInfo, metrics.averageSolvedDifficulty, allTimeIndex]);

  const handlePeriodChange = (next: SnapshotPeriod) => {
    setPeriod(next);
    writeStorageJson(STORAGE_KEYS.HOME_PERIOD, next);
  };

  const updateCustomRange = (patch: Partial<CustomDateRange>) => {
    const next = { ...customRange, ...patch };
    setCustomRange(next);
    writeStorageJson(STORAGE_KEYS.HOME_CUSTOM_RANGE, next);
  };

  const periodText =
    period === "Week"
      ? "in the past week"
      : period === "Month"
        ? "in the past month"
        : period === "Year"
          ? "in the past year"
          : "in the selected range";

  const hasHandles = handles.length > 0;
  const canShowStats = hasHandles && (!submissionsError || submissions.length > 0);
  const avgDiffRounded =
    metrics.averageSolvedDifficulty !== undefined
      ? Math.round(metrics.averageSolvedDifficulty)
      : undefined;
  const avgDiffClass =
    avgDiffRounded !== undefined ? getDifficultyAppearance(avgDiffRounded).cssClass : "";

  const goProblemsWithQuery = (params: Record<string, string>) => {
    const sp = new URLSearchParams(params);
    navigate(`${Path.PROBLEMS}?${sp.toString()}`);
  };

  const quickActions = [
    {
      title: "Contest Matrix",
      description: "Browse ABC, ARC, AGC, AHC, AWC & ADT tables.",
      icon: <IconGrid size={20} />,
      onClick: () => navigate(Path.CONTESTS),
    },
    {
      title: "Random problem",
      description: "Pick a random problem with saved filters.",
      icon: <IconDice size={20} />,
      onClick: () => navigate(`${Path.PROBLEMS}?random=true`),
    },
    {
      title: "Random contest",
      description: "Pick a random contest in your category.",
      icon: <IconTrophy size={20} />,
      onClick: () => navigate(`${Path.CONTESTS}?random=true`),
    },
    {
      title: "Attempted queue",
      description: "Focus on unresolved problems you tried.",
      icon: <IconListChecks size={20} />,
      onClick: () => goProblemsWithQuery({ status: "ATTEMPTED", useStorage: "false" }),
    },
    {
      title: "Performance stats",
      description: "Verdicts, difficulty AC%, and heatmaps.",
      icon: <IconChart size={20} />,
      onClick: () => navigate(Path.STATS),
    },
    {
      title: `Practice lists (${lists.length})`,
      description: "Manage study lists, notes, and CSV exports.",
      icon: <IconPlus size={20} />,
      onClick: () => navigate(Path.LISTS),
    },
  ];

  return (
    <main className="page-workspace">
      <header className="home-header">
        <div>
          <p className="section-kicker">AtCoder Companion</p>
          <h1 className="page-title">Home</h1>

          <div className="handle-bar">
            {hasHandles ? (
              <>
                <span style={{ color: "var(--text-muted)", fontSize: "0.875rem", fontWeight: 600 }}>
                  Tracking
                </span>
                {handles.map((handle) => {
                  const rInfo = ratingByHandle[handle.toLowerCase()];
                  const ratingClass =
                    rInfo && rInfo.participationCount > 0
                      ? getDifficultyAppearance(rInfo.rating).cssClass
                      : "";
                  return (
                    <span key={handle} className="handle-chip">
                      <a
                        href={getUserProfileUrl(handle)}
                        target="_blank"
                        rel="noreferrer"
                        className={ratingClass}
                        style={{ textDecoration: "none", fontWeight: 600 }}
                        title={
                          rInfo && rInfo.participationCount > 0
                            ? `Rating: ${rInfo.rating} (Max: ${rInfo.maxRating})`
                            : "Unrated or no rated contests"
                        }
                      >
                        @{handle}
                        {rInfo && rInfo.participationCount > 0 ? ` (${rInfo.rating})` : ""}
                      </a>
                      <button
                        type="button"
                        className="handle-chip__remove"
                        aria-label={`Remove @${handle}`}
                        onClick={() => removeHandle(handle)}
                      >
                        <IconX size={13} />
                      </button>
                    </span>
                  );
                })}
              </>
            ) : (
              <span className="handle-chip" style={{ color: "var(--text-muted)" }}>
                No AtCoder handle selected
              </span>
            )}

            {showAddInput && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (handleDraft.trim()) {
                    addHandle(handleDraft);
                    setHandleDraft("");
                  }
                  setShowAddInput(false);
                }}
                style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}
              >
                <label htmlFor="home-add-handle" className="visually-hidden">
                  Add AtCoder handle
                </label>
                <input
                  id="home-add-handle"
                  type="text"
                  autoFocus
                  className="form-input"
                  style={{ inlineSize: "11.5rem", minBlockSize: "1.9rem", padding: "0.2rem 0.6rem" }}
                  placeholder="e.g. tourist"
                  value={handleDraft}
                  onChange={(e) => setHandleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setHandleDraft("");
                      setShowAddInput(false);
                    }
                  }}
                  onBlur={() => {
                    if (!handleDraft.trim()) setShowAddInput(false);
                  }}
                />
                <button type="submit" className="btn btn--sm btn--primary">
                  Add
                </button>
              </form>
            )}

            <button
              type="button"
              className="btn btn--sm"
              aria-label="Add AtCoder handle"
              onClick={() => setShowAddInput((v) => !v)}
            >
              <IconPlus size={14} />
              <span>Add handle</span>
            </button>
          </div>
        </div>

        <div className="home-telemetry">
          {catalog && (
            <span className="telemetry-pill">
              Catalog: {catalog.contests.length.toLocaleString()} contests ·{" "}
              {catalog.problems.length.toLocaleString()} problems
            </span>
          )}
          {canShowStats && (
            <>
              <span className="telemetry-pill">
                All-Time AC: <strong style={{ color: "var(--text-primary)" }}>{allTimeIndex.solvedIds.size.toLocaleString()}</strong>
              </span>
              <span className="telemetry-pill">
                JST Streak: <strong style={{ color: "var(--text-primary)" }}>{jstStreaks.currentStreak}d</strong> (Best {jstStreaks.longestStreak}d)
              </span>
            </>
          )}
        </div>
      </header>

      {!hasHandles ? (
        <div className="status-banner" role="status">
          <div>
            <strong>Add an AtCoder handle to unlock your snapshot.</strong>{" "}
            <span style={{ color: "var(--text-muted)" }}>
              Enter a handle above (for example <code>tourist</code> or <code>chokudai</code>), or jump straight into the Contest Matrix.
            </span>
          </div>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setShowAddInput(true)}>
            Add handle
          </button>
        </div>
      ) : submissionsError ? (
        <div className="status-banner status-banner--error" role="alert">
          <div>
            <strong>Could not sync all submissions.</strong> {submissionsError}
          </div>
          <button type="button" className="btn btn--sm" onClick={() => void syncSubmissions(false)}>
            <IconRefresh size={14} />
            <span>Retry</span>
          </button>
        </div>
      ) : submissionsLoading ? (
        <div className="status-banner" role="status" aria-live="polite">
          <div style={{ display: "flex", alignItems: "center", gap: "0.55rem" }}>
            <IconRefresh size={16} className="spin" />
            <span>{syncProgressText ?? "Syncing AtCoder submissions…"}</span>
          </div>
        </div>
      ) : submissions.length === 0 ? (
        <div className="status-banner" role="status">
          <div>
            <strong>No submissions found</strong> for {handles.map((h) => `@${h}`).join(", ")}. Check the handle spelling or refresh.
          </div>
          <button type="button" className="btn btn--sm" onClick={() => void syncSubmissions(false)}>
            <IconRefresh size={14} />
            <span>Refresh</span>
          </button>
        </div>
      ) : null}

      {/* Snapshot KPI Row */}
      <section aria-labelledby="snapshot-heading" style={{ marginBlockEnd: "1.35rem" }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "0.75rem",
            marginBlockEnd: "0.75rem",
          }}
        >
          <div>
            <p className="section-kicker">Progress</p>
            <h2 id="snapshot-heading" className="section-title">
              Snapshot{" "}
              <span style={{ fontSize: "0.85rem", fontWeight: 400, color: "var(--text-muted)" }}>
                · {activeRange.label}
                {catalogLoading ? " · Loading catalog…" : ""}
              </span>
            </h2>
          </div>

          <CheckList
            label="Snapshot period"
            items={PERIODS}
            active={new Set([period])}
            singleSelect
            onSelectSingle={handlePeriodChange}
          />
        </div>

        {period === "Custom" && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "0.75rem",
              marginBlockEnd: "0.9rem",
              padding: "0.75rem",
              borderRadius: "0.55rem",
              background: "var(--bg-surface)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.875rem" }}>
              <span>From</span>
              <input
                type="date"
                className="form-input"
                max={customRange.maxDate || formatDateInput(new Date())}
                value={customRange.minDate}
                onChange={(e) => updateCustomRange({ minDate: e.target.value })}
              />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.875rem" }}>
              <span>To</span>
              <input
                type="date"
                className="form-input"
                min={customRange.minDate || undefined}
                max={formatDateInput(new Date())}
                value={customRange.maxDate}
                onChange={(e) => updateCustomRange({ maxDate: e.target.value })}
              />
            </label>
          </div>
        )}

        <div className="card-grid-4">
          <button
            type="button"
            className="ac-card ac-card--interactive"
            disabled={!canShowStats}
            onClick={() =>
              goProblemsWithQuery({
                status: "SOLVED",
                useStorage: "false",
                ...(activeRange.startEpoch !== undefined ? { after: String(activeRange.startEpoch) } : {}),
                ...(activeRange.endEpoch !== undefined ? { before: String(activeRange.endEpoch) } : {}),
              })
            }
          >
            <span className="ac-card__label">Solved {periodText}</span>
            <span className="ac-card__value">
              {canShowStats ? metrics.solvedCount.toLocaleString() : "—"}
            </span>
            <span className="ac-card__desc">Unique accepted problems {periodText}.</span>
          </button>

          <button
            type="button"
            className="ac-card ac-card--interactive"
            disabled={!canShowStats}
            onClick={() =>
              goProblemsWithQuery({
                status: "SOLVED,ATTEMPTED",
                useStorage: "false",
                ...(activeRange.startEpoch !== undefined ? { after: String(activeRange.startEpoch) } : {}),
                ...(activeRange.endEpoch !== undefined ? { before: String(activeRange.endEpoch) } : {}),
              })
            }
          >
            <span className="ac-card__label">Active days</span>
            <span className="ac-card__value">
              {canShowStats
                ? `${metrics.activeDays.toLocaleString()}${activeRange.dayCount ? ` / ${activeRange.dayCount}` : ""}`
                : "—"}
            </span>
            {canShowStats && (
              <ActivityStrip
                countsByDate={countsByDate}
                startEpoch={activeRange.startEpoch}
                endEpoch={activeRange.endEpoch}
              />
            )}
            <span className="ac-card__desc" style={{ marginBlockStart: "0.35rem" }}>
              Days with at least one submission {periodText}.
            </span>
          </button>

          <button
            type="button"
            className="ac-card ac-card--interactive"
            disabled={!canShowStats}
            onClick={() =>
              goProblemsWithQuery({
                status: "SOLVED",
                unrated: "false",
                useStorage: "false",
                ...(activeRange.startEpoch !== undefined ? { after: String(activeRange.startEpoch) } : {}),
                ...(activeRange.endEpoch !== undefined ? { before: String(activeRange.endEpoch) } : {}),
              })
            }
          >
            <span className="ac-card__label">Average solved difficulty</span>
            <span className={`ac-card__value ${avgDiffClass}`}>
              {canShowStats && avgDiffRounded !== undefined ? avgDiffRounded.toLocaleString() : "—"}
            </span>
            <span className="ac-card__desc">Average difficulty of rated problems solved {periodText}.</span>
          </button>

          <button
            type="button"
            className="ac-card ac-card--interactive"
            disabled={!canShowStats}
            onClick={() =>
              goProblemsWithQuery({
                status: "ATTEMPTED",
                useStorage: "false",
                ...(activeRange.startEpoch !== undefined ? { after: String(activeRange.startEpoch) } : {}),
                ...(activeRange.endEpoch !== undefined ? { before: String(activeRange.endEpoch) } : {}),
              })
            }
          >
            <span className="ac-card__label">Attempted, not solved</span>
            <span className="ac-card__value">
              {canShowStats ? metrics.attemptedUnsolvedCount.toLocaleString() : "—"}
            </span>
            <span className="ac-card__desc">Problems attempted without AC {periodText}.</span>
          </button>
        </div>
      </section>

      {/* Full-Width 2-Column Workspace Below Snapshot */}
      <div className="home-split-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1.15rem", minInlineSize: 0 }}>
          {/* Quick Actions */}
          <section aria-labelledby="quick-actions-heading">
            <div style={{ marginBlockEnd: "0.7rem" }}>
              <p className="section-kicker">Navigate</p>
              <h2 id="quick-actions-heading" className="section-title">
                Quick actions
              </h2>
            </div>

            <div className="card-grid-3">
              {quickActions.map((action) => (
                <button
                  key={action.title}
                  type="button"
                  className="ac-card ac-card--inline ac-card--interactive"
                  onClick={action.onClick}
                >
                  <span className="ac-card__icon" aria-hidden="true">
                    {action.icon}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: "0.18rem", minInlineSize: 0 }}>
                    <strong style={{ fontSize: "0.96rem" }}>{action.title}</strong>
                    <span style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>
                      {action.description}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Recent Submissions Feed */}
          {recentSubmissions.length > 0 && (
            <section className="panel-surface" aria-labelledby="recent-subs-heading">
              <div className="panel-surface__header">
                <div>
                  <p className="section-kicker">Activity</p>
                  <h2 id="recent-subs-heading" className="section-title">
                    Recent submissions
                  </h2>
                </div>
                <button type="button" className="btn btn--sm" onClick={() => navigate(Path.STATS)}>
                  Full Analytics
                </button>
              </div>
              <div className="table-scroll-region" tabIndex={0} role="region" aria-label="Recent submissions">
                <table className="ac-table">
                  <thead>
                    <tr>
                      <th scope="col">Time</th>
                      <th scope="col">Problem</th>
                      <th scope="col">Contest</th>
                      <th scope="col">Result</th>
                      <th scope="col">Language</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentSubmissions.map((sub) => {
                      const problem = catalog?.problemById.get(sub.problem_id);
                      const contest = catalog?.contestById.get(sub.contest_id);
                      const isAc = sub.result === "AC";
                      const diffClass =
                        problem?.difficulty !== undefined
                          ? getDifficultyAppearance(problem.difficulty).cssClass
                          : "";
                      return (
                        <tr key={sub.id}>
                          <td style={{ whiteSpace: "nowrap", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                            <a
                              href={getSubmissionUrl(sub.contest_id, sub.id)}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "inherit", textDecoration: "none" }}
                            >
                              {formatTimestamp(sub.epoch_second)}
                            </a>
                          </td>
                          <td>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                              {problem && <DifficultyCircle problem={problem} ratingInfo={primaryRatingInfo} />}
                              <a
                                href={getProblemUrl(sub.contest_id, sub.problem_id)}
                                target="_blank"
                                rel="noreferrer"
                                className={diffClass}
                                style={{ textDecoration: "none", fontWeight: 500 }}
                              >
                                {problem ? `${problem.problemIndex}. ${problem.name}` : sub.problem_id}
                              </a>
                            </div>
                          </td>
                          <td>
                            <a
                              href={getContestUrl(sub.contest_id)}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "var(--text-muted)", textDecoration: "none", fontSize: "0.82rem" }}
                            >
                              {contest?.shortName ?? sub.contest_id}
                            </a>
                          </td>
                          <td>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "0.1rem 0.45rem",
                                borderRadius: "0.3rem",
                                fontSize: "0.76rem",
                                fontWeight: 700,
                                background: isAc ? "var(--success-bg)" : "var(--danger-bg)",
                                color: isAc ? "var(--success-text)" : "var(--danger-text)",
                              }}
                            >
                              {sub.result}
                            </span>
                          </td>
                          <td style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{sub.language}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Tier Coverage + Recommended Upsolves */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.15rem", minInlineSize: 0 }}>
          <section className="panel-surface" aria-labelledby="tier-progress-heading">
            <div className="panel-surface__header">
              <div>
                <p className="section-kicker">Coverage</p>
                <h2 id="tier-progress-heading" className="section-title">
                  Solved by tier
                </h2>
              </div>
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>All-time</span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.52rem" }}>
              {tierProgress.map((tier) => {
                const pct = tier.total > 0 ? Math.min(100, (tier.solved / tier.total) * 100) : 0;
                return (
                  <div key={tier.label} style={{ display: "flex", flexDirection: "column", gap: "0.18rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.83rem" }}>
                      <span className={tier.css} style={{ fontWeight: 600 }}>
                        {tier.label}
                      </span>
                      <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                        {tier.solved.toLocaleString()} / {tier.total.toLocaleString()}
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
                          background: tier.color,
                          borderRadius: "999px",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {recommendedProblems.length > 0 && (
            <section className="panel-surface" aria-labelledby="recommended-heading">
              <div className="panel-surface__header">
                <div>
                  <p className="section-kicker">Next Upsolves</p>
                  <h2 id="recommended-heading" className="section-title">
                    Recommended practice
                  </h2>
                </div>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => navigate(Path.PROBLEMS)}
                >
                  Browse all
                </button>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                {recommendedProblems.map((p) => {
                  const isAttempted = allTimeIndex.attemptedIds.has(p.id);
                  const diffClass =
                    p.difficulty !== undefined ? getDifficultyAppearance(p.difficulty).cssClass : "";
                  return (
                    <div
                      key={p.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "0.6rem",
                        padding: "0.48rem 0.65rem",
                        borderRadius: "0.45rem",
                        border: "1px solid var(--border-subtle)",
                        background: isAttempted ? "var(--danger-bg)" : "var(--bg-page)",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", minInlineSize: 0 }}>
                        <DifficultyCircle problem={p} ratingInfo={primaryRatingInfo} />
                        <a
                          href={getProblemUrl(p.contestId, p.id)}
                          target="_blank"
                          rel="noreferrer"
                          className={diffClass}
                          style={{
                            textDecoration: "none",
                            fontWeight: 600,
                            fontSize: "0.86rem",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {p.contestId.toUpperCase()} {p.problemIndex} · {p.name}
                        </a>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flex: "0 0 auto" }}>
                        <span
                          className={diffClass}
                          style={{ fontSize: "0.8rem", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
                        >
                          {p.difficulty}
                        </span>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          style={{ minBlockSize: "1.6rem", padding: "0.1rem 0.35rem" }}
                          title="Add to first practice list"
                          aria-label={`Add ${p.id} to practice list`}
                          onClick={() => {
                            if (lists[0]) void addProblemToList(lists[0].id, p.id);
                            else pushToast("info", "Create a list on the Lists page first.");
                          }}
                        >
                          <IconPlus size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
