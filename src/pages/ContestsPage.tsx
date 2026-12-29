import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useSearchParams } from "react-router";
import { useAppData } from "../context/AppDataContext";
import {
  CONTEST_CATEGORIES,
  ContestColorMode,
  REGULAR_TABLE_CATEGORIES,
  SolveStatus,
  SubmissionMode,
  type Contest,
  type ContestCategory,
  type ContestProblemSlot,
  type Problem,
} from "../types/atcoder";
import {
  compareProblemIndex,
  getContestUrl,
  getDifficultyAppearance,
  getLikeCategory,
  getProblemRatingBadgeColor,
  getProblemUrl,
  isLikeCategory,
} from "../utils/atcoder";
import { readStorageJson, STORAGE_KEYS, writeStorageJson } from "../utils/storage";
import { buildSubmissionIndex, type ProblemSubmissionSummary } from "../utils/submissionStats";
import { formatContestElapsed, formatTimestamp } from "../utils/time";
import CheckList from "../components/common/CheckList";
import DialogModal from "../components/common/DialogModal";
import DifficultyCircle from "../components/common/DifficultyCircle";
import FilterToolbar from "../components/common/FilterToolbar";
import { IconCalendar, IconMultiSelect } from "../components/common/Icons";
import Pagination from "../components/common/Pagination";

interface ContestFilterSettings {
  perPage: number;
  search: string;
  selectedCategories: ContestCategory[];
  multiSelectCategories: boolean;
  mergeLikeContests: boolean;
  showDate: boolean;
  showDifficulty: boolean;
  showColor: boolean;
  showPoints: boolean;
  showShortName: boolean;
  hideCompleted: boolean;
  showPenalties: boolean;
  solveStatuses: SolveStatus[];
  submissionMode: SubmissionMode;
  colorMode: ContestColorMode;
  selectedLanguages: string[];
}

const DEFAULT_CONTEST_FILTER: ContestFilterSettings = {
  perPage: 50,
  search: "",
  selectedCategories: ["ABC"],
  multiSelectCategories: false,
  mergeLikeContests: false,
  showDate: true,
  showDifficulty: true,
  showColor: true,
  showPoints: false,
  showShortName: true,
  hideCompleted: false,
  showPenalties: false,
  solveStatuses: [SolveStatus.SOLVED, SolveStatus.ATTEMPTED, SolveStatus.UNSOLVED],
  submissionMode: SubmissionMode.ALL,
  colorMode: ContestColorMode.SOLVE_STATUS,
  selectedLanguages: [],
};

function formatCategoryLabel(cat: ContestCategory): string {
  if (cat === "Other Sponsored") return "Sponsored";
  if (cat === "Other Contests") return "Other";
  return cat;
}

const CONTEST_CATEGORY_GROUPS: ReadonlyArray<{
  id: string;
  label: string;
  categories: readonly ContestCategory[];
}> = [
  {
    id: "rated",
    label: "Rated",
    categories: ["ABC", "ARC", "AGC", "AHC", "ABC-Like", "ARC-Like", "AGC-Like"],
  },
  {
    id: "practice",
    label: "Practice",
    categories: ["AWC", "ADT", "Educational"],
  },
  {
    id: "archive",
    label: "Archive",
    categories: ["PAST", "JOI", "JAG", "Marathon", "Other Sponsored", "Other Contests"],
  },
];

function getCellColorClass(
  summary: ProblemSubmissionSummary | undefined,
  contest: Contest,
  colorMode: ContestColorMode,
  selectedLanguages: ReadonlySet<string>,
): string {
  if (!summary) return "";

  if (colorMode === ContestColorMode.LANGUAGE) {
    if (!summary.solved) return summary.attempted ? "cell-attempted" : "";
    if (selectedLanguages.size === 0) return "cell-solved";
    for (const lang of summary.acLanguages) {
      if (selectedLanguages.has(lang)) return "cell-solved-intime";
    }
    return "cell-solved";
  }

  if (colorMode === ContestColorMode.CONTEST_RESULT) {
    const start = contest.startEpochSecond;
    const end = start + contest.durationSecond;
    if (summary.solved && summary.firstAcEpoch !== undefined) {
      if (summary.firstAcEpoch < start) return "cell-solved-before";
      if (summary.firstAcEpoch < end) return "cell-solved-intime";
      return "cell-solved";
    }
    if (summary.attempted) {
      if (summary.latestEpoch !== undefined && summary.latestEpoch >= start && summary.latestEpoch < end) {
        return "cell-warning";
      }
      return "cell-attempted";
    }
    return "";
  }

  if (summary.solved) return "cell-solved";
  if (summary.attempted) return "cell-attempted";
  return "";
}

export default function ContestsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    catalog,
    catalogLoading,
    catalogError,
    refreshCatalog,
    submissions,
    primaryRatingInfo,
  } = useAppData();

  const [filter, setFilter] = useState<ContestFilterSettings>(() => {
    const saved = readStorageJson(STORAGE_KEYS.CONTEST_FILTER, DEFAULT_CONTEST_FILTER);
    const urlSearch = searchParams.get("search");
    return urlSearch !== null ? { ...saved, search: urlSearch } : saved;
  });
  const [page, setPage] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [randomContestId, setRandomContestId] = useState<string | null>(null);

  const updateFilter = useCallback((patch: Partial<ContestFilterSettings>) => {
    setFilter((prev) => {
      const next = { ...prev, ...patch };
      writeStorageJson(STORAGE_KEYS.CONTEST_FILTER, next);
      return next;
    });
  }, []);

  const submissionIndex = useMemo(
    () => buildSubmissionIndex(submissions, catalog?.contestById, filter.submissionMode),
    [submissions, catalog?.contestById, filter.submissionMode],
  );

  const visibleCategories = useMemo(
    () =>
      CONTEST_CATEGORIES.filter(
        (cat) => !filter.mergeLikeContests || !isLikeCategory(cat),
      ),
    [filter.mergeLikeContests],
  );

  const effectiveCategories = useMemo(() => {
    const set = new Set<ContestCategory>(filter.selectedCategories);
    if (filter.mergeLikeContests) {
      for (const cat of filter.selectedCategories) {
        const like = getLikeCategory(cat);
        if (like) set.add(like);
      }
    }
    return set;
  }, [filter.selectedCategories, filter.mergeLikeContests]);

  const solveStatusSet = useMemo(() => new Set(filter.solveStatuses), [filter.solveStatuses]);
  const selectedLanguagesSet = useMemo(
    () => new Set(filter.selectedLanguages),
    [filter.selectedLanguages],
  );

  const filteredContests = useMemo(() => {
    if (!catalog) return [];
    const query = filter.search.trim().toLowerCase();

    return catalog.contests.filter((contest) => {
      if (contest.problemIds.length === 0) return false;
      if (!effectiveCategories.has(contest.category)) return false;

      if (query) {
        const matches =
          contest.id.toLowerCase().includes(query) ||
          contest.title.toLowerCase().includes(query) ||
          contest.shortName.toLowerCase().includes(query);
        if (!matches) return false;
      }

      let solvedInContest = 0;
      let attemptedInContest = 0;
      for (const pid of contest.problemIds) {
        if (submissionIndex.solvedIds.has(pid)) solvedInContest += 1;
        else if (submissionIndex.attemptedIds.has(pid)) attemptedInContest += 1;
      }

      const isFullySolved = solvedInContest === contest.problemIds.length;
      if (filter.hideCompleted && isFullySolved) return false;

      const contestStatus =
        solvedInContest > 0
          ? SolveStatus.SOLVED
          : attemptedInContest > 0
            ? SolveStatus.ATTEMPTED
            : SolveStatus.UNSOLVED;

      return solveStatusSet.has(contestStatus);
    });
  }, [catalog, effectiveCategories, filter.search, filter.hideCompleted, solveStatusSet, submissionIndex]);

  const isRandomParam = searchParams.get("random") === "true";
  useEffect(() => {
    if (!isRandomParam) {
      setRandomContestId(null);
      return;
    }
    if (filteredContests.length > 0 && randomContestId === null) {
      const idx = Math.floor(Math.random() * filteredContests.length);
      setRandomContestId(filteredContests[idx].id);
    }
  }, [isRandomParam, filteredContests, randomContestId]);

  const pickRandomContest = () => {
    if (filteredContests.length === 0) return;
    const idx = Math.floor(Math.random() * filteredContests.length);
    setRandomContestId(filteredContests[idx].id);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("random", "true");
      return next;
    });
  };

  const resetRandomContest = () => {
    setRandomContestId(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("random");
      return next;
    });
  };

  const safePage = useMemo(() => {
    if (filter.perPage <= 0 || filteredContests.length === 0) return 0;
    const pageCount = Math.ceil(filteredContests.length / filter.perPage);
    return Math.max(0, Math.min(page, pageCount - 1));
  }, [page, filter.perPage, filteredContests.length]);

  const pageContests = useMemo(() => {
    if (randomContestId !== null) {
      const found = filteredContests.find((c) => c.id === randomContestId);
      return found ? [found] : filteredContests.slice(0, 1);
    }
    if (filter.perPage <= 0) return filteredContests;
    const start = safePage * filter.perPage;
    return filteredContests.slice(start, start + filter.perPage);
  }, [filteredContests, randomContestId, safePage, filter.perPage]);

  const useMatrixLayout = useMemo(() => {
    if (filter.selectedCategories.length === 0) return false;
    return filter.selectedCategories.every((cat) => REGULAR_TABLE_CATEGORIES.has(cat));
  }, [filter.selectedCategories]);

  const matrixColumns = useMemo(() => {
    if (!useMatrixLayout || !catalog) return [];
    const colSet = new Set<string>();
    if (filter.selectedCategories.includes("ABC")) {
      for (const ch of ["A", "B", "C", "D", "E", "F", "G"]) {
        colSet.add(ch);
      }
    }
    for (const contest of pageContests) {
      const slots = catalog.contestProblemSlots.get(contest.id) ?? [];
      for (const s of slots) colSet.add(s.columnKey);
    }
    return [...colSet].sort(compareProblemIndex);
  }, [useMatrixLayout, catalog, pageContests, filter.selectedCategories]);

  const handleToggleCategory = (cat: ContestCategory) => {
    setPage(0);
    if (!filter.multiSelectCategories) {
      updateFilter({ selectedCategories: [cat] });
      return;
    }
    const exists = filter.selectedCategories.includes(cat);
    const next = exists
      ? filter.selectedCategories.filter((c) => c !== cat)
      : [...filter.selectedCategories, cat];
    updateFilter({ selectedCategories: next.length > 0 ? next : [cat] });
  };

  const activeFilterCount =
    (filter.hideCompleted ? 1 : 0) +
    (filter.solveStatuses.length < 3 ? 1 : 0) +
    (filter.submissionMode !== SubmissionMode.ALL ? 1 : 0) +
    (filter.colorMode !== ContestColorMode.SOLVE_STATUS ? 1 : 0);

  const renderProblemCellContent = (
    contest: Contest,
    slot: ContestProblemSlot,
    problem: Problem | undefined,
  ) => {
    const summary = submissionIndex.byProblem.get(slot.problemId);
    const title = problem ? problem.name : slot.problemId;
    const diffClass =
      filter.showColor && problem?.difficulty !== undefined
        ? getDifficultyAppearance(problem.difficulty).cssClass
        : "";

    let contestTimingText: string | null = null;
    if (
      filter.colorMode === ContestColorMode.CONTEST_RESULT &&
      summary?.solved &&
      summary.firstAcEpoch !== undefined
    ) {
      const elapsed = summary.firstAcEpoch - contest.startEpochSecond;
      const inContest = elapsed >= 0 && elapsed < contest.durationSecond;
      if (inContest) {
        contestTimingText = formatContestElapsed(elapsed);
        if (filter.showPenalties && summary.rejectedBeforeFirstAc > 0) {
          contestTimingText += ` (+${summary.rejectedBeforeFirstAc})`;
        }
      }
    }

    return (
      <div className="problem-cell-inner">
        <div className="problem-cell-main">
          {filter.showDifficulty && problem && (
            <DifficultyCircle
              problem={problem}
              ratingInfo={primaryRatingInfo}
              showUnavailable={contest.ratedUpperBound !== "Unrated"}
            />
          )}
          <a
            href={getProblemUrl(contest.id, slot.problemId)}
            target="_blank"
            rel="noreferrer"
            className={`problem-cell-link ${diffClass}`}
            title={`${slot.problemIndex}. ${title}${
              problem?.difficulty !== undefined ? ` (Diff: ${problem.difficulty})` : ""
            }${problem?.point !== undefined ? ` [${problem.point} pts]` : ""}`}
          >
            {slot.problemIndex}. {title}
          </a>
        </div>

        {(filter.showDifficulty || filter.showPoints || contestTimingText) && (
          <div className="problem-cell-meta">
            <span>
              {filter.showDifficulty && problem?.difficulty !== undefined
                ? `Diff ${problem.difficulty}`
                : ""}
            </span>
            <span>
              {contestTimingText ??
                (filter.showPoints && problem?.point !== undefined ? `${problem.point}pt` : "")}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="ct-shell">
      <div className="ct-top">
        <FilterToolbar
          search={filter.search}
          searchLabel="Search by Contest Name or ID"
          searchPlaceholder="Search..."
          onSearchChange={(value) => {
            setPage(0);
            setRandomContestId(null);
            updateFilter({ search: value });
          }}
          visibleCount={pageContests.length}
          totalCount={randomContestId ? Math.min(1, filteredContests.length) : filteredContests.length}
          itemLabel="contests"
          isRandomActive={randomContestId !== null}
          onRandomPick={pickRandomContest}
          onResetRandom={resetRandomContest}
          onOpenFilter={() => setFilterOpen(true)}
          filterActiveCount={activeFilterCount}
          middleContent={
            <div className="ct-cat-scroller" role="group" aria-label="Contest categories">
              <div className="ct-cat-track">
                {CONTEST_CATEGORY_GROUPS.map((group) => {
                  const items = group.categories.filter((cat) => visibleCategories.includes(cat));
                  if (items.length === 0) return null;
                  return (
                    <div
                      key={group.id}
                      className="ct-cat-group"
                      role="group"
                      aria-label={`${group.label} contests`}
                      title={`${group.label} contests`}
                    >
                      {items.map((cat) => {
                        const isActive = filter.selectedCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            className={`ct-cat-btn${isActive ? " is-active" : ""}`}
                            aria-pressed={isActive}
                            onClick={() => handleToggleCategory(cat)}
                          >
                            {formatCategoryLabel(cat)}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          }
          inlineActions={
            <>
              {filter.multiSelectCategories && (
                <button
                  type="button"
                  className={`btn${
                    filter.selectedCategories.length === visibleCategories.length ? " btn--active" : ""
                  }`}
                  onClick={() => {
                    setPage(0);
                    const allSelected = filter.selectedCategories.length === visibleCategories.length;
                    updateFilter({
                      selectedCategories: allSelected ? [visibleCategories[0]] : [...visibleCategories],
                    });
                  }}
                >
                  All
                </button>
              )}
              <button
                type="button"
                className={`btn${filter.multiSelectCategories ? " btn--active" : ""}`}
                aria-pressed={filter.multiSelectCategories}
                onClick={() => {
                  const nextMulti = !filter.multiSelectCategories;
                  updateFilter({
                    multiSelectCategories: nextMulti,
                    selectedCategories:
                      !nextMulti && filter.selectedCategories.length > 1
                        ? [filter.selectedCategories[0]]
                        : filter.selectedCategories,
                  });
                }}
                title={filter.multiSelectCategories ? "Switch to single category" : "Select multiple categories"}
              >
                <IconMultiSelect size={14} multi={filter.multiSelectCategories} />
                <span>{filter.multiSelectCategories ? "Done" : "Multi"}</span>
              </button>
            </>
          }
          extraActions={
            <button
              type="button"
              className={`btn${filter.showDate ? " btn--active" : ""}`}
              aria-pressed={filter.showDate}
              onClick={() => updateFilter({ showDate: !filter.showDate })}
              title={filter.showDate ? "Hide contest dates" : "Show contest dates"}
            >
              <IconCalendar size={14} />
              <span>Date</span>
            </button>
          }
        />
      </div>

      <main className="ct-body">
        {catalogError && !catalog && (
          <div className="status-banner status-banner--error" role="alert">
            <div>
              <strong>Failed to load AtCoder contest catalog.</strong> {catalogError}
            </div>
            <button type="button" className="btn btn--sm" onClick={() => void refreshCatalog()}>
              Retry
            </button>
          </div>
        )}

        {catalogLoading && !catalog ? (
          <div className="status-banner" role="status">
            Loading AtCoder contests &amp; difficulty models…
          </div>
        ) : pageContests.length === 0 ? (
          <div className="status-banner" role="status">
            <span>No contests match your current filters.</span>
            <button
              type="button"
              className="btn btn--sm"
              onClick={() => {
                setPage(0);
                updateFilter({
                  search: "",
                  hideCompleted: false,
                  solveStatuses: [SolveStatus.SOLVED, SolveStatus.ATTEMPTED, SolveStatus.UNSOLVED],
                });
              }}
            >
              Reset filters
            </button>
          </div>
        ) : useMatrixLayout ? (
          <div
            tabIndex={0}
            role="region"
            aria-label="AtCoder contest matrix"
            className="ct-scroll-area"
          >
            <table
              className={`ac-table matrix-table${filter.showShortName ? " is-short-contest" : ""}`}
              style={{ "--matrix-cols": Math.max(1, matrixColumns.length) } as CSSProperties}
            >
              <thead>
                <tr>
                  <th scope="col" className="col-index">
                    #
                  </th>
                  <th
                    scope="col"
                    className={`col-contest${filter.showShortName ? " is-short" : ""}`}
                  >
                    Contest
                  </th>
                  {matrixColumns.map((colKey) => (
                    <th key={colKey} scope="col" className="col-problem">
                      {colKey}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageContests.map((contest, idx) => {
                  const slots = catalog?.contestProblemSlots.get(contest.id) ?? [];
                  const slotsByCol = new Map<string, ContestProblemSlot[]>();
                  for (const s of slots) {
                    const arr = slotsByCol.get(s.columnKey);
                    if (arr) arr.push(s);
                    else slotsByCol.set(s.columnKey, [s]);
                  }

                  const solvedCount = slots.filter((s) =>
                    submissionIndex.solvedIds.has(s.problemId),
                  ).length;
                  const allSolved = slots.length > 0 && solvedCount === slots.length;
                  const ratedTier = getProblemRatingBadgeColor(contest);
                  const rowNum =
                    randomContestId !== null
                      ? 1
                      : (filter.perPage > 0 ? safePage * filter.perPage : 0) + idx + 1;

                  return (
                    <tr
                      key={contest.id}
                      className={filter.perPage <= 0 || filter.perPage > 100 ? "lazy-row" : undefined}
                    >
                      <td className={`col-index${allSolved ? " cell-solved" : ""}`}>{rowNum}</td>
                      <td
                        className={`col-contest${filter.showShortName ? " is-short" : ""}${
                          allSolved ? " cell-solved" : ""
                        }`}
                      >
                        <div className="contest-cell-main">
                          {ratedTier && (
                            <span
                              className={`diff-${ratedTier}`}
                              aria-hidden="true"
                              title={`Rated target: ${contest.rateChange}`}
                            >
                              ◉
                            </span>
                          )}
                          <a
                            href={getContestUrl(contest.id)}
                            target="_blank"
                            rel="noreferrer"
                            className="contest-cell-link"
                            title={`${contest.title} (${contest.id})`}
                          >
                            {filter.showShortName ? contest.shortName : contest.title}
                          </a>
                        </div>
                        {(filter.showDate || filter.selectedCategories.length > 1) && (
                          <div className="contest-cell-sub">
                            {filter.selectedCategories.length > 1 && (
                              <span className="category-badge">{contest.category}</span>
                            )}
                            {filter.showDate && <span>{formatTimestamp(contest.startEpochSecond)}</span>}
                          </div>
                        )}
                      </td>
                      {matrixColumns.map((colKey) => {
                        const cellSlots = slotsByCol.get(colKey);
                        if (!cellSlots || cellSlots.length === 0) {
                          return <td key={colKey} className="col-problem cell-empty" />;
                        }
                        if (cellSlots.length === 1) {
                          const slot = cellSlots[0];
                          const problem = catalog?.problemById.get(slot.problemId);
                          const summary = submissionIndex.byProblem.get(slot.problemId);
                          const cellBg = getCellColorClass(
                            summary,
                            contest,
                            filter.colorMode,
                            selectedLanguagesSet,
                          );
                          return (
                            <td key={colKey} className={`col-problem ${cellBg}`}>
                              {renderProblemCellContent(contest, slot, problem)}
                            </td>
                          );
                        }
                        return (
                          <td key={colKey} className="col-problem is-split">
                            <div className="problem-split-grid">
                              {cellSlots.map((slot) => {
                                const problem = catalog?.problemById.get(slot.problemId);
                                const summary = submissionIndex.byProblem.get(slot.problemId);
                                const cellBg = getCellColorClass(
                                  summary,
                                  contest,
                                  filter.colorMode,
                                  selectedLanguagesSet,
                                );
                                return (
                                  <div
                                    key={`${slot.contestId}-${slot.problemId}-${slot.problemIndex}`}
                                    className={`problem-split-item ${cellBg}`}
                                  >
                                    {renderProblemCellContent(contest, slot, problem)}
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="ct-scroll-area" style={{ padding: "0.75rem" }}>
            <div className="variable-contest-list">
              {pageContests.map((contest) => {
                const slots = catalog?.contestProblemSlots.get(contest.id) ?? [];
                const solvedCount = slots.filter((s) =>
                  submissionIndex.solvedIds.has(s.problemId),
                ).length;
                const allSolved = slots.length > 0 && solvedCount === slots.length;
                const ratedTier = getProblemRatingBadgeColor(contest);

                return (
                  <section key={contest.id} className="variable-contest-card">
                    <header
                      className={`variable-contest-card__header${allSolved ? " cell-solved" : ""}`}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "0.45rem", flexWrap: "wrap" }}>
                        {ratedTier && (
                          <span className={`diff-${ratedTier}`} aria-hidden="true">
                            ◉
                          </span>
                        )}
                        <a
                          href={getContestUrl(contest.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="contest-cell-link"
                        >
                          {filter.showShortName ? `${contest.shortName} — ${contest.title}` : contest.title}
                        </a>
                        <span className="category-badge">{contest.category}</span>
                      </div>
                      <div style={{ display: "flex", gap: "0.75rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        <span>
                          {solvedCount}/{slots.length} AC
                        </span>
                        {filter.showDate && <span>{formatTimestamp(contest.startEpochSecond)}</span>}
                      </div>
                    </header>
                    <div className="variable-contest-card__grid">
                      {slots.map((slot) => {
                        const problem = catalog?.problemById.get(slot.problemId);
                        const summary = submissionIndex.byProblem.get(slot.problemId);
                        const cellBg = getCellColorClass(
                          summary,
                          contest,
                          filter.colorMode,
                          selectedLanguagesSet,
                        );
                        return (
                          <div
                            key={`${slot.contestId}-${slot.problemId}-${slot.problemIndex}`}
                            className={`variable-contest-card__cell ${cellBg}`}
                          >
                            {renderProblemCellContent(contest, slot, problem)}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <Pagination
        totalCount={filteredContests.length}
        perPage={filter.perPage}
        page={safePage}
        isRandomActive={randomContestId !== null}
        onPageChange={setPage}
        onPerPageChange={(perPage) => updateFilter({ perPage })}
      />

      <DialogModal
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Contest Filters & Display"
        size="lg"
        footer={
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setPage(0);
                updateFilter(DEFAULT_CONTEST_FILTER);
              }}
            >
              Reset
            </button>
            <button type="button" className="btn btn--primary" onClick={() => setFilterOpen(false)}>
              Done
            </button>
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Display Options</span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(11.5rem, 1fr))", gap: "0.55rem" }}>
            {[
              { key: "showDifficulty", label: "Show Difficulty" },
              { key: "showDate", label: "Show Date" },
              { key: "showColor", label: "Color Problem Titles" },
              { key: "showPoints", label: "Show Points" },
              { key: "showShortName", label: "Short Contest Names" },
              { key: "hideCompleted", label: "Hide Completed Contests" },
              { key: "mergeLikeContests", label: 'Merge "-Like" Contests' },
              { key: "showPenalties", label: "Show In-Contest Penalties" },
            ].map((opt) => {
              const k = opt.key as keyof ContestFilterSettings;
              return (
                <label
                  key={opt.key}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.45rem",
                    fontSize: "0.9rem",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(filter[k])}
                    onChange={(e) => {
                      setPage(0);
                      updateFilter({ [k]: e.target.checked } as Partial<ContestFilterSettings>);
                    }}
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <CheckList
          label="Solve Status"
          items={[SolveStatus.SOLVED, SolveStatus.ATTEMPTED, SolveStatus.UNSOLVED]}
          active={solveStatusSet}
          onToggle={(status) => {
            setPage(0);
            const next = new Set(solveStatusSet);
            if (next.has(status)) next.delete(status);
            else next.add(status);
            updateFilter({ solveStatuses: [...next] });
          }}
        />

        <CheckList
          label="Submission Timing"
          items={[SubmissionMode.ALL, SubmissionMode.IN_CONTEST, SubmissionMode.PRACTICE]}
          active={new Set([filter.submissionMode])}
          singleSelect
          onSelectSingle={(mode) => {
            setPage(0);
            updateFilter({ submissionMode: mode });
          }}
        />

        <CheckList
          label="Cell Coloring Mode"
          items={[
            ContestColorMode.SOLVE_STATUS,
            ContestColorMode.CONTEST_RESULT,
            ContestColorMode.LANGUAGE,
          ]}
          active={new Set([filter.colorMode])}
          singleSelect
          onSelectSingle={(mode) => updateFilter({ colorMode: mode })}
        />

        {filter.colorMode === ContestColorMode.LANGUAGE && submissionIndex.languages.length > 0 && (
          <CheckList
            label="Highlight Accepted Languages"
            items={submissionIndex.languages}
            active={selectedLanguagesSet}
            onToggle={(lang) => {
              const next = new Set(selectedLanguagesSet);
              if (next.has(lang)) next.delete(lang);
              else next.add(lang);
              updateFilter({ selectedLanguages: [...next] });
            }}
            onClearAll={() => updateFilter({ selectedLanguages: [] })}
          />
        )}
      </DialogModal>
    </div>
  );
}
