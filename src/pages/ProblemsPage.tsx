import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useAppData } from "../context/AppDataContext";
import { useResizableSidebar } from "../hooks/useResizableSidebar";
import {
  CONTEST_CATEGORIES,
  SolveStatus,
  type ContestCategory,
  type Problem,
} from "../types/atcoder";
import {
  compareProblemIndex,
  DIFFICULTY_COLOR_TIERS,
  DIFFICULTY_SELECT_OPTIONS,
  getContestUrl,
  getFilterColorId,
  getFilterTierMeta,
  getProblemUrl,
  normalizeProblemIndexForRange,
  POINT_SELECT_OPTIONS,
  PROBLEM_INDICES,
  USER_BADGE_COLORS,
  type FilterColorId,
} from "../utils/atcoder";
import { Path } from "../utils/routes";
import { readStorageJson, readStorageValue, STORAGE_KEYS, writeStorageJson } from "../utils/storage";
import { buildSubmissionIndex } from "../utils/submissionStats";
import { formatShortDate, formatTimestamp } from "../utils/time";
import {
  IconAlertCircle,
  IconArrowDown,
  IconArrowUp,
  IconBookmark,
  IconCalendar,
  IconCheck,
  IconCheckCircle,
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconExternalLink,
  IconEye,
  IconEyeOff,
  IconFilter,
  IconMenu,
  IconPlus,
  IconRefresh,
  IconRotateCcw,
  IconSearch,
  IconShuffle,
  IconTrash,
  IconX,
  IconXCircle,
} from "../components/common/Icons";

type SortField = "date" | "difficulty" | "points" | "solved" | "id";
type SortDirection = "asc" | "desc";
type StatusFilter = "all" | "solved" | "attempted" | "unsolved";

interface FilterState {
  divisions: ContestCategory[];
  indexFrom: string;
  indexTo: string;
  difficultyFrom: number | "";
  difficultyTo: number | "";
  difficultyColors: FilterColorId[];
  pointFrom: number | "";
  pointTo: number | "";
  solvedFrom: number | "";
  solvedTo: number | "";
  yearFrom: number | "";
  yearTo: number | "";
  status: StatusFilter;
  bookmarkedOnly: boolean;
  search: string;
  pageSize: number;
  sortField: SortField;
  sortDirection: SortDirection;
}

const DEFAULT_FILTERS: FilterState = {
  divisions: [],
  indexFrom: "",
  indexTo: "",
  difficultyFrom: "",
  difficultyTo: "",
  difficultyColors: [],
  pointFrom: "",
  pointTo: "",
  solvedFrom: "",
  solvedTo: "",
  yearFrom: "",
  yearTo: "",
  status: "all",
  bookmarkedOnly: false,
  search: "",
  pageSize: 25,
  sortField: "date",
  sortDirection: "desc",
};

function AccordionSection({
  id,
  title,
  icon,
  badge,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  icon?: ReactNode;
  badge?: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="af-card">
      <button
        type="button"
        className="af-card__header"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
          {icon}
          <span>{title}</span>
          {badge !== undefined && badge > 0 && (
            <span className="af-card__badge">{badge}</span>
          )}
        </span>
        <IconArrowDown
          size={15}
          className={`af-card__chevron${open ? " is-open" : ""}`}
        />
      </button>
      {open && (
        <div id={id} className="af-card__body">
          {children}
        </div>
      )}
    </div>
  );
}

function formatDiffOptionLabel(val: number): string {
  return val === -1 ? "Unrated" : String(val);
}

export default function ProblemsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    catalog,
    catalogLoading,
    catalogRefreshing,
    catalogError,
    refreshCatalog,
    handles,
    submissions,
    lists,
    addProblemToList,
    removeProblemFromList,
  } = useAppData();

  const {
    sidebarWidth,
    minWidth: minSidebarWidth,
    maxWidth: maxSidebarWidth,
    sidebarRef,
    startResizing,
    resizeBy,
    isResizing,
  } = useResizableSidebar(280, 620, 340);

  const [openSections, setOpenSections] = useState({
    ranges: true,
    categories: true,
    colors: true,
    status: true,
  });
  const allSectionsOpen = Object.values(openSections).every(Boolean);
  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const toggleAllSections = () => {
    const next = !allSectionsOpen;
    setOpenSections({
      ranges: next,
      categories: next,
      colors: next,
      status: next,
    });
  };

  const useStorage = searchParams.get("useStorage") !== "false";
  const urlAfter = searchParams.get("after");
  const urlBefore = searchParams.get("before");
  const urlStatus = searchParams.get("status");
  const urlUnrated = searchParams.get("unrated");
  const urlListId = searchParams.get("listId");

  const [filters, setFilters] = useState<FilterState>(() => {
    const base = useStorage
      ? readStorageJson(STORAGE_KEYS.PROBLEM_FILTER, DEFAULT_FILTERS)
      : { ...DEFAULT_FILTERS };
    if (urlStatus) {
      const upper = urlStatus.toUpperCase();
      if (upper === SolveStatus.SOLVED) base.status = "solved";
      else if (upper === SolveStatus.ATTEMPTED) base.status = "attempted";
      else if (upper === SolveStatus.UNSOLVED) base.status = "unsolved";
    }
    if (urlUnrated === "false") base.difficultyFrom = 0;
    return base;
  });

  useEffect(() => {
    if (urlStatus || urlUnrated) {
      setFilters((prev) => ({
        ...prev,
        ...(urlStatus
          ? {
              status:
                urlStatus.toUpperCase() === SolveStatus.SOLVED
                  ? "solved"
                  : urlStatus.toUpperCase() === SolveStatus.ATTEMPTED
                    ? "attempted"
                    : urlStatus.toUpperCase() === SolveStatus.UNSOLVED
                      ? "unsolved"
                      : "all",
            }
          : {}),
        ...(urlUnrated === "false" ? { difficultyFrom: 0 } : {}),
      }));
    }
  }, [urlStatus, urlUnrated]);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [randomProblemId, setRandomProblemId] = useState<string | null>(null);
  const [quickListId, setQuickListId] = useState<string>("");

  const [bookmarks, setBookmarks] = useState<Set<string>>(() => {
    const saved = readStorageValue<string[]>(STORAGE_KEYS.PROBLEM_BOOKMARKS, []);
    return new Set(Array.isArray(saved) ? saved : []);
  });

  const [hideDifficulty, setHideDifficulty] = useState<boolean>(() =>
    readStorageValue<boolean>(STORAGE_KEYS.PROBLEM_HIDE_DIFF, false),
  );
  const [hideDate, setHideDate] = useState<boolean>(() =>
    readStorageValue<boolean>(STORAGE_KEYS.PROBLEM_HIDE_DATE, false),
  );
  const [revealedDiffIds, setRevealedDiffIds] = useState<Set<string>>(() => new Set());
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!quickListId && lists.length > 0) setQuickListId(lists[0].id);
  }, [lists, quickListId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) {
        setMobileOpen(false);
        return;
      }
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const updateFilters = useCallback(
    (updater: Partial<FilterState> | ((prev: FilterState) => FilterState)) => {
      setCurrentPage(1);
      setRandomProblemId(null);
      setFilters((prev) => {
        const next = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
        if (useStorage) writeStorageJson(STORAGE_KEYS.PROBLEM_FILTER, next);
        return next;
      });
    },
    [useStorage],
  );

  const toggleBookmark = useCallback((problemId: string) => {
    setBookmarks((prev) => {
      const next = new Set(prev);
      if (next.has(problemId)) next.delete(problemId);
      else next.add(problemId);
      writeStorageJson(STORAGE_KEYS.PROBLEM_BOOKMARKS, [...next]);
      return next;
    });
  }, []);

  const toggleHideDifficulty = () => {
    const next = !hideDifficulty;
    setHideDifficulty(next);
    setRevealedDiffIds(new Set());
    writeStorageJson(STORAGE_KEYS.PROBLEM_HIDE_DIFF, next);
  };

  const toggleHideDate = () => {
    const next = !hideDate;
    setHideDate(next);
    writeStorageJson(STORAGE_KEYS.PROBLEM_HIDE_DATE, next);
  };

  const activeList = useMemo(
    () => (urlListId ? lists.find((l) => l.id === urlListId) : undefined),
    [lists, urlListId],
  );
  const activeListProblemIds = useMemo(
    () => new Set(activeList?.items.map((item) => item.problemId) ?? []),
    [activeList],
  );

  const afterEpoch = urlAfter ? Number.parseInt(urlAfter, 10) : undefined;
  const beforeEpoch = urlBefore ? Number.parseInt(urlBefore, 10) : undefined;

  const submissionIndex = useMemo(
    () =>
      buildSubmissionIndex(
        submissions,
        catalog?.contestById,
        undefined,
        Number.isFinite(afterEpoch) ? afterEpoch : undefined,
        Number.isFinite(beforeEpoch) ? beforeEpoch : undefined,
      ),
    [submissions, catalog?.contestById, afterEpoch, beforeEpoch],
  );

  // Per-handle solved map for multi-user initial badges
  const handleSolversMap = useMemo(() => {
    const map = new Map<string, { handle: string; color: string }[]>();
    if (handles.length === 0) return map;

    const colorByLower = new Map<string, { handle: string; color: string }>();
    handles.forEach((h, i) => {
      colorByLower.set(h.toLowerCase(), {
        handle: h,
        color: USER_BADGE_COLORS[i % USER_BADGE_COLORS.length],
      });
    });

    const seenPerProblem = new Map<string, Set<string>>();
    for (const sub of submissions) {
      if (sub.result !== "AC") continue;
      if (Number.isFinite(afterEpoch) && sub.epoch_second < afterEpoch!) continue;
      if (Number.isFinite(beforeEpoch) && sub.epoch_second >= beforeEpoch!) continue;
      const lower = sub.user_id.toLowerCase();
      const userMeta = colorByLower.get(lower);
      if (!userMeta) continue;

      let set = seenPerProblem.get(sub.problem_id);
      if (!set) {
        set = new Set();
        seenPerProblem.set(sub.problem_id, set);
      }
      if (!set.has(lower)) {
        set.add(lower);
        const list = map.get(sub.problem_id) ?? [];
        list.push(userMeta);
        map.set(sub.problem_id, list);
      }
    }
    return map;
  }, [handles, submissions, afterEpoch, beforeEpoch]);

  const filteredProblems = useMemo(() => {
    if (!catalog) return [];
    const divisionSet = new Set(filters.divisions);
    const colorSet = new Set(filters.difficultyColors);
    const idxFromPos = filters.indexFrom
      ? PROBLEM_INDICES.indexOf(filters.indexFrom as (typeof PROBLEM_INDICES)[number])
      : -1;
    const idxToPos = filters.indexTo
      ? PROBLEM_INDICES.indexOf(filters.indexTo as (typeof PROBLEM_INDICES)[number])
      : -1;
    const searchTrimmed = filters.search.trim().toLowerCase();
    const hasUsers = handles.length > 0;

    const matched = catalog.problems.filter((p) => {
      if (divisionSet.size > 0 && !divisionSet.has(p.category)) return false;

      if (idxFromPos !== -1 || idxToPos !== -1) {
        const norm = normalizeProblemIndexForRange(p.problemIndex);
        const pos = PROBLEM_INDICES.indexOf(norm as (typeof PROBLEM_INDICES)[number]);
        if (pos === -1) return false;
        if (idxFromPos !== -1 && pos < idxFromPos) return false;
        if (idxToPos !== -1 && pos > idxToPos) return false;
      }

      if (filters.difficultyFrom !== "" || filters.difficultyTo !== "") {
        const diffVal = p.difficulty ?? -1;
        if (filters.difficultyFrom !== "" && diffVal < filters.difficultyFrom) return false;
        if (filters.difficultyTo !== "" && diffVal > filters.difficultyTo) return false;
      }

      if (colorSet.size > 0 && !colorSet.has(getFilterColorId(p.difficulty))) {
        return false;
      }

      if (filters.pointFrom !== "" || filters.pointTo !== "") {
        if (p.point === undefined) return false;
        if (filters.pointFrom !== "" && p.point < filters.pointFrom) return false;
        if (filters.pointTo !== "" && p.point > filters.pointTo) return false;
      }

      if (filters.solvedFrom !== "" || filters.solvedTo !== "") {
        if (filters.solvedFrom !== "" && p.solverCount < filters.solvedFrom) return false;
        if (filters.solvedTo !== "" && p.solverCount > filters.solvedTo) return false;
      }

      if (filters.yearFrom !== "" || filters.yearTo !== "") {
        if (!p.contestStartEpoch) return false;
        const yr = new Date(p.contestStartEpoch * 1000).getFullYear();
        if (filters.yearFrom !== "" && yr < filters.yearFrom) return false;
        if (filters.yearTo !== "" && yr > filters.yearTo) return false;
      }

      if (filters.bookmarkedOnly && !bookmarks.has(p.id)) return false;

      if (filters.status !== "all" && hasUsers) {
        const solved = submissionIndex.solvedIds.has(p.id);
        const attempted = submissionIndex.attemptedIds.has(p.id);
        if (filters.status === "solved" && !solved) return false;
        if (filters.status === "attempted" && !attempted) return false;
        if (filters.status === "unsolved" && (solved || attempted)) return false;
      }

      if (searchTrimmed) {
        const contestTitle = catalog.contestById.get(p.contestId)?.title.toLowerCase() ?? "";
        const codeCompact = `${p.contestId}${p.problemIndex}`.toLowerCase();
        const codeHyphen = `${p.contestId}-${p.problemIndex}`.toLowerCase();
        const codeSpaced = `${p.contestId} ${p.problemIndex}`.toLowerCase();
        const matches =
          p.name.toLowerCase().includes(searchTrimmed) ||
          p.id.toLowerCase().includes(searchTrimmed) ||
          p.contestId.toLowerCase().includes(searchTrimmed) ||
          contestTitle.includes(searchTrimmed) ||
          codeCompact.includes(searchTrimmed) ||
          codeHyphen.includes(searchTrimmed) ||
          codeSpaced.includes(searchTrimmed);
        if (!matches) return false;
      }

      return true;
    });

    const dir = filters.sortDirection === "asc" ? 1 : -1;
    matched.sort((a: Problem, b: Problem) => {
      if (filters.sortField === "difficulty") {
        if (a.difficulty === undefined && b.difficulty === undefined) return 0;
        if (a.difficulty === undefined) return 1;
        if (b.difficulty === undefined) return -1;
        return dir * (a.difficulty - b.difficulty);
      }
      if (filters.sortField === "points") {
        if (a.point === undefined && b.point === undefined) return 0;
        if (a.point === undefined) return 1;
        if (b.point === undefined) return -1;
        return dir * (a.point - b.point);
      }
      if (filters.sortField === "date") {
        return dir * (a.contestStartEpoch - b.contestStartEpoch);
      }
      if (filters.sortField === "solved") {
        return dir * (a.solverCount - b.solverCount);
      }
      const cCmp = a.contestId.localeCompare(b.contestId);
      return dir * (cCmp !== 0 ? cCmp : compareProblemIndex(a.problemIndex, b.problemIndex));
    });

    return matched;
  }, [catalog, filters, bookmarks, handles.length, submissionIndex]);

  const userStats = useMemo(() => {
    if (handles.length === 0) return { solved: 0, attempted: 0, unsolved: 0 };
    let solved = 0;
    let attempted = 0;
    for (const p of filteredProblems) {
      if (submissionIndex.solvedIds.has(p.id)) solved += 1;
      else if (submissionIndex.attemptedIds.has(p.id)) attempted += 1;
    }
    return {
      solved,
      attempted,
      unsolved: filteredProblems.length - solved - attempted,
    };
  }, [handles.length, filteredProblems, submissionIndex]);

  const isRandomParam = searchParams.get("random") === "true";
  useEffect(() => {
    if (!isRandomParam) {
      setRandomProblemId(null);
      return;
    }
    if (filteredProblems.length > 0 && randomProblemId === null) {
      const idx = Math.floor(Math.random() * filteredProblems.length);
      setRandomProblemId(filteredProblems[idx].id);
    }
  }, [isRandomParam, filteredProblems, randomProblemId]);

  const pickRandomProblem = () => {
    if (filteredProblems.length === 0) return;
    const idx = Math.floor(Math.random() * filteredProblems.length);
    setRandomProblemId(filteredProblems[idx].id);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("random", "true");
      return next;
    });
  };

  const resetRandomProblem = () => {
    setRandomProblemId(null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("random");
      return next;
    });
  };

  const effectivePageSize = filters.pageSize <= 0 ? Math.max(1, filteredProblems.length) : filters.pageSize;
  const totalPages = randomProblemId !== null ? 1 : Math.ceil(filteredProblems.length / effectivePageSize);
  const safeCurrentPage = totalPages === 0 ? 1 : Math.min(currentPage, totalPages);

  const paginatedProblems = useMemo(() => {
    if (randomProblemId !== null) {
      const found = filteredProblems.find((p) => p.id === randomProblemId);
      return found ? [found] : filteredProblems.slice(0, 1);
    }
    if (filters.pageSize <= 0) return filteredProblems;
    const start = (safeCurrentPage - 1) * filters.pageSize;
    return filteredProblems.slice(start, start + filters.pageSize);
  }, [filteredProblems, randomProblemId, filters.pageSize, safeCurrentPage]);

  const handleSort = (field: SortField) => {
    updateFilters((prev) => {
      if (prev.sortField === field) {
        return { ...prev, sortDirection: prev.sortDirection === "asc" ? "desc" : "asc" };
      }
      return {
        ...prev,
        sortField: field,
        sortDirection: field === "difficulty" || field === "id" ? "asc" : "desc",
      };
    });
  };

  const handleExportCsv = () => {
    if (filteredProblems.length === 0) return;
    const headers = ["ID", "Contest", "Index", "Name", "Difficulty", "Points", "Solved", "Category", "Date", "URL"];
    const escapeCell = (cell: string | number) => `"${String(cell).replaceAll('"', '""')}"`;
    const rows = filteredProblems.map((p) => [
      p.id,
      p.contestId,
      p.problemIndex,
      p.name,
      p.difficulty ?? "Unrated",
      p.point ?? "-",
      p.solverCount,
      p.category,
      p.contestStartEpoch ? formatShortDate(new Date(p.contestStartEpoch * 1000)) : "-",
      getProblemUrl(p.contestId, p.id),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "atcoder-problems.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.divisions.length > 0) count++;
    if (filters.indexFrom || filters.indexTo) count++;
    if (filters.difficultyFrom !== "" || filters.difficultyTo !== "") count++;
    if (filters.difficultyColors.length > 0) count++;
    if (filters.pointFrom !== "" || filters.pointTo !== "") count++;
    if (filters.solvedFrom !== "" || filters.solvedTo !== "") count++;
    if (filters.yearFrom !== "" || filters.yearTo !== "") count++;
    if (filters.status !== "all" && handles.length > 0) count++;
    if (filters.bookmarkedOnly) count++;
    if (filters.search.trim()) count++;
    return count;
  }, [filters, handles.length]);

  const rangeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.yearFrom !== "" || filters.yearTo !== "") count++;
    if (filters.indexFrom || filters.indexTo) count++;
    if (filters.difficultyFrom !== "" || filters.difficultyTo !== "") count++;
    if (filters.pointFrom !== "" || filters.pointTo !== "") count++;
    if (filters.solvedFrom !== "" || filters.solvedTo !== "") count++;
    return count;
  }, [filters]);

  const startItem =
    filteredProblems.length === 0
      ? 0
      : randomProblemId !== null
        ? 1
        : (safeCurrentPage - 1) * effectivePageSize + 1;
  const endItem =
    randomProblemId !== null
      ? Math.min(1, filteredProblems.length)
      : Math.min(safeCurrentPage * effectivePageSize, filteredProblems.length);

  return (
    <div className="af-shell">
      <div className="af-body">
        {/* Mobile Backdrop */}
        <div
          className={`af-mobile-backdrop${mobileOpen ? " is-open" : ""}`}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />

        {/* Resizable Filter Sidebar (matching atcoder-filter.netlify.app) */}
        <aside
          id="filter-sidebar"
          ref={sidebarRef}
          aria-label="Problem filters"
          style={{ "--af-sidebar-width": `${sidebarWidth}px` } as CSSProperties}
          className={`af-sidebar${!sidebarOpen ? " is-hidden-desktop" : ""}${mobileOpen ? " is-open-mobile" : ""}`}
        >
          <div className="af-sidebar__top">
            <span className="af-sidebar__heading">Filters</span>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                aria-expanded={allSectionsOpen}
                onClick={toggleAllSections}
                style={{ minBlockSize: "1.7rem", padding: "0.15rem 0.45rem", fontSize: "0.75rem" }}
              >
                {allSectionsOpen ? "Collapse all" : "Expand all"}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm af-mobile-close"
                aria-label="Close filter sidebar"
                onClick={() => setMobileOpen(false)}
                style={{ minBlockSize: "1.7rem", minInlineSize: "1.7rem", padding: "0.15rem" }}
              >
                <IconX size={15} />
              </button>
            </div>
          </div>

          <div className="af-sidebar__scroll">
            {/* Search Input */}
            <div style={{ position: "relative" }}>
              <IconSearch
                size={15}
                style={{
                  position: "absolute",
                  insetInlineStart: "0.72rem",
                  insetBlockStart: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--text-muted)",
                  pointerEvents: "none",
                }}
              />
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Search problems"
                placeholder="Search name or ID (abc350_a)..."
                value={filters.search}
                onChange={(e) => updateFilters((prev) => ({ ...prev, search: e.target.value }))}
                className="form-input"
                style={{
                  inlineSize: "100%",
                  paddingInlineStart: "2.2rem",
                  paddingInlineEnd: filters.search ? "2rem" : undefined,
                }}
              />
              {filters.search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="btn btn--ghost btn--sm"
                  onClick={() => updateFilters((prev) => ({ ...prev, search: "" }))}
                  style={{
                    position: "absolute",
                    insetInlineEnd: "0.25rem",
                    insetBlockStart: "50%",
                    transform: "translateY(-50%)",
                    minBlockSize: "1.5rem",
                    padding: "0.15rem",
                  }}
                >
                  <IconX size={14} />
                </button>
              )}
            </div>

            {/* Active Filters Bar */}
            {activeFilterCount > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0.55rem 0.75rem",
                  borderRadius: "0.5rem",
                  background: "var(--accent-soft)",
                  border: "1px solid var(--accent-border)",
                }}
              >
                <span style={{ fontSize: "0.84rem", fontWeight: 600, color: "var(--accent)" }}>
                  {activeFilterCount} active
                </span>
                <button
                  type="button"
                  onClick={() => updateFilters(DEFAULT_FILTERS)}
                  className="btn btn--ghost btn--sm"
                  style={{ color: "var(--danger-text)", minBlockSize: "1.5rem", padding: "0.15rem 0.4rem" }}
                >
                  <IconRotateCcw size={13} />
                  <span>Reset</span>
                </button>
              </div>
            )}

            {/* Bookmarked Only */}
            <button
              type="button"
              aria-pressed={filters.bookmarkedOnly}
              onClick={() =>
                updateFilters((prev) => ({ ...prev, bookmarkedOnly: !prev.bookmarkedOnly }))
              }
              className="af-pill-btn"
              style={{
                inlineSize: "100%",
                padding: "0.55rem 0.8rem",
                background: filters.bookmarkedOnly ? "rgba(234, 179, 8, 0.14)" : undefined,
                borderColor: filters.bookmarkedOnly ? "rgba(234, 179, 8, 0.55)" : undefined,
                color: filters.bookmarkedOnly ? "var(--text-primary)" : undefined,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
                <IconBookmark
                  size={15}
                  style={{
                    color: filters.bookmarkedOnly ? "#eab308" : "var(--text-muted)",
                    fill: filters.bookmarkedOnly ? "#eab308" : "none",
                  }}
                />
                <span>Bookmarked Only</span>
              </span>
              <span
                style={{
                  padding: "0.08rem 0.48rem",
                  borderRadius: "999px",
                  fontSize: "0.75rem",
                  background: "var(--bg-page)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                {bookmarks.size}
              </span>
            </button>

            {/* Filter Problems Card */}
            <AccordionSection
              id="af-sec-ranges"
              title="Filter Problems"
              icon={<IconFilter size={15} style={{ color: "var(--accent)" }} />}
              badge={rangeFilterCount}
              open={openSections.ranges}
              onToggle={() => toggleSection("ranges")}
            >
                {/* Year */}
                <div>
                  <span className="af-field-label">Year</span>
                  <div className="af-range-row">
                    <input
                      type="number"
                      aria-label="Year from"
                      placeholder="from"
                      min={2006}
                      max={2099}
                      className="form-input"
                      style={{ textAlign: "center" }}
                      value={filters.yearFrom}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = Number(raw);
                        updateFilters((prev) => ({
                          ...prev,
                          yearFrom: raw === "" || Number.isNaN(num) ? "" : num,
                        }));
                      }}
                    />
                    <span style={{ color: "var(--text-muted)" }} aria-hidden="true">—</span>
                    <input
                      type="number"
                      aria-label="Year to"
                      placeholder="to"
                      min={2006}
                      max={2099}
                      className="form-input"
                      style={{ textAlign: "center" }}
                      value={filters.yearTo}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = Number(raw);
                        updateFilters((prev) => ({
                          ...prev,
                          yearTo: raw === "" || Number.isNaN(num) ? "" : num,
                        }));
                      }}
                    />
                  </div>
                </div>

                {/* Problem Index */}
                <div>
                  <span className="af-field-label">Problem Index</span>
                  <div className="af-range-row">
                    <select
                      aria-label="Problem Index from"
                      className="form-select"
                      value={filters.indexFrom}
                      onChange={(e) => updateFilters((prev) => ({ ...prev, indexFrom: e.target.value }))}
                    >
                      <option value="">from</option>
                      {PROBLEM_INDICES.map((idx) => (
                        <option key={idx} value={idx}>
                          {idx}
                        </option>
                      ))}
                    </select>
                    <span style={{ color: "var(--text-muted)" }} aria-hidden="true">—</span>
                    <select
                      aria-label="Problem Index to"
                      className="form-select"
                      value={filters.indexTo}
                      onChange={(e) => updateFilters((prev) => ({ ...prev, indexTo: e.target.value }))}
                    >
                      <option value="">to</option>
                      {PROBLEM_INDICES.map((idx) => (
                        <option key={idx} value={idx}>
                          {idx}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Difficulty */}
                <div>
                  <span className="af-field-label">Difficulty</span>
                  <div className="af-range-row">
                    <select
                      aria-label="Difficulty from"
                      className="form-select"
                      value={filters.difficultyFrom}
                      onChange={(e) =>
                        updateFilters((prev) => ({
                          ...prev,
                          difficultyFrom: e.target.value === "" ? "" : Number(e.target.value),
                        }))
                      }
                    >
                      <option value="">from</option>
                      {DIFFICULTY_SELECT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {formatDiffOptionLabel(opt)}
                        </option>
                      ))}
                    </select>
                    <span style={{ color: "var(--text-muted)" }} aria-hidden="true">—</span>
                    <select
                      aria-label="Difficulty to"
                      className="form-select"
                      value={filters.difficultyTo}
                      onChange={(e) =>
                        updateFilters((prev) => ({
                          ...prev,
                          difficultyTo: e.target.value === "" ? "" : Number(e.target.value),
                        }))
                      }
                    >
                      <option value="">to</option>
                      {DIFFICULTY_SELECT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {formatDiffOptionLabel(opt)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Points */}
                <div>
                  <span className="af-field-label">Points</span>
                  <div className="af-range-row">
                    <select
                      aria-label="Points from"
                      className="form-select"
                      value={filters.pointFrom}
                      onChange={(e) =>
                        updateFilters((prev) => ({
                          ...prev,
                          pointFrom: e.target.value === "" ? "" : Number(e.target.value),
                        }))
                      }
                    >
                      <option value="">from</option>
                      {POINT_SELECT_OPTIONS.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                    <span style={{ color: "var(--text-muted)" }} aria-hidden="true">—</span>
                    <select
                      aria-label="Points to"
                      className="form-select"
                      value={filters.pointTo}
                      onChange={(e) =>
                        updateFilters((prev) => ({
                          ...prev,
                          pointTo: e.target.value === "" ? "" : Number(e.target.value),
                        }))
                      }
                    >
                      <option value="">to</option>
                      {POINT_SELECT_OPTIONS.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Solved Count */}
                <div>
                  <span className="af-field-label">Solved Count</span>
                  <div className="af-range-row">
                    <input
                      type="number"
                      aria-label="Minimum solved count"
                      placeholder="min"
                      min={0}
                      className="form-input"
                      style={{ textAlign: "center" }}
                      value={filters.solvedFrom}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = Number(raw);
                        updateFilters((prev) => ({
                          ...prev,
                          solvedFrom: raw === "" || Number.isNaN(num) ? "" : num,
                        }));
                      }}
                    />
                    <span style={{ color: "var(--text-muted)" }} aria-hidden="true">—</span>
                    <input
                      type="number"
                      aria-label="Maximum solved count"
                      placeholder="max"
                      min={0}
                      className="form-input"
                      style={{ textAlign: "center" }}
                      value={filters.solvedTo}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const num = Number(raw);
                        updateFilters((prev) => ({
                          ...prev,
                          solvedTo: raw === "" || Number.isNaN(num) ? "" : num,
                        }));
                      }}
                    />
                  </div>
                </div>
            </AccordionSection>

            {/* Contest Category Accordion */}
            <AccordionSection
              id="af-sec-categories"
              title="Contest Category"
              badge={filters.divisions.length}
              open={openSections.categories}
              onToggle={() => toggleSection("categories")}
            >
              <div className="af-grid-2">
                {CONTEST_CATEGORIES.map((cat) => {
                  const active = filters.divisions.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateFilters((prev) => ({
                          ...prev,
                          divisions: prev.divisions.includes(cat)
                            ? prev.divisions.filter((d) => d !== cat)
                            : [...prev.divisions, cat],
                        }))
                      }
                      className={`af-pill-btn${active ? " is-active" : ""}`}
                      style={{ justifyContent: "center" }}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </AccordionSection>

            {/* Difficulty Color Accordion */}
            <AccordionSection
              id="af-sec-colors"
              title="Difficulty Color"
              badge={filters.difficultyColors.length}
              open={openSections.colors}
              onToggle={() => toggleSection("colors")}
            >
              <div className="af-grid-2">
                {DIFFICULTY_COLOR_TIERS.map((tier) => {
                  const active = filters.difficultyColors.includes(tier.id);
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateFilters((prev) => ({
                          ...prev,
                          difficultyColors: prev.difficultyColors.includes(tier.id)
                            ? prev.difficultyColors.filter((c) => c !== tier.id)
                            : [...prev.difficultyColors, tier.id],
                        }))
                      }
                      className={`af-pill-btn${active ? " is-active-soft" : ""}`}
                    >
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                        <span
                          style={{
                            inlineSize: "0.52rem",
                            blockSize: "0.52rem",
                            borderRadius: "50%",
                            background: tier.dotColor,
                            flex: "0 0 auto",
                          }}
                          aria-hidden="true"
                        />
                        <span>{tier.shortLabel}</span>
                      </span>
                      <span style={{ fontSize: "0.68rem", opacity: 0.78 }}>{tier.rangeLabel}</span>
                    </button>
                  );
                })}
              </div>
            </AccordionSection>

            {/* Status Accordion */}
            <AccordionSection
              id="af-sec-status"
              title="Status"
              badge={filters.status !== "all" && handles.length > 0 ? 1 : 0}
              open={openSections.status}
              onToggle={() => toggleSection("status")}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                {handles.length === 0 && (
                  <p style={{ margin: "0 0 0.2rem", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    Track at least 1 AtCoder handle in the navbar to filter by solved status.
                  </p>
                )}
                {(
                  [
                    { id: "all", label: "All Problems", icon: null },
                    { id: "solved", label: "Solved", icon: <IconCheckCircle size={15} style={{ color: "#22c55e" }} /> },
                    { id: "attempted", label: "Attempted", icon: <IconAlertCircle size={15} style={{ color: "#facc15" }} /> },
                    { id: "unsolved", label: "Unsolved", icon: <IconXCircle size={15} style={{ color: "#ef4444" }} /> },
                  ] as const
                ).map(({ id, label, icon }) => {
                  const disabled = id !== "all" && handles.length === 0;
                  const active = filters.status === id && !disabled;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={disabled}
                      aria-pressed={active}
                      onClick={() => updateFilters((prev) => ({ ...prev, status: id }))}
                      className={`af-pill-btn${active ? " is-active" : ""}`}
                      style={{ justifyContent: "flex-start", gap: "0.5rem" }}
                    >
                      {icon}
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </AccordionSection>
          </div>

          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Resize filter sidebar"
            aria-valuemin={minSidebarWidth}
            aria-valuemax={maxSidebarWidth}
            aria-valuenow={sidebarWidth}
            onMouseDown={startResizing}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") {
                e.preventDefault();
                resizeBy(-16);
              } else if (e.key === "ArrowRight") {
                e.preventDefault();
                resizeBy(16);
              }
            }}
            className={`af-resize-handle${isResizing ? " is-resizing" : ""}`}
          />
        </aside>

        {/* Main Content Area */}
        <main id="problems-main" className="af-main">
          {/* Toolbar */}
          <div className="af-toolbar">
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn btn--sm"
                aria-label="Toggle filter sidebar"
                aria-controls="filter-sidebar"
                aria-expanded={window.innerWidth <= 820 ? mobileOpen : sidebarOpen}
                title={sidebarOpen ? "Collapse filter sidebar" : "Expand filter sidebar"}
                onClick={() => {
                  if (window.innerWidth <= 820) setMobileOpen((v) => !v);
                  else setSidebarOpen((v) => !v);
                }}
              >
                <IconMenu size={16} />
              </button>

              <span style={{ fontSize: "0.86rem", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                {catalogLoading && !catalog ? (
                  "Loading AtCoder problems…"
                ) : (
                  <>
                    Showing{" "}
                    <strong style={{ color: "var(--text-primary)" }}>
                      {startItem}–{endItem}
                    </strong>{" "}
                    of{" "}
                    <strong style={{ color: "var(--text-primary)" }}>
                      {filteredProblems.length.toLocaleString()}
                    </strong>{" "}
                    problems
                  </>
                )}
              </span>

              {!catalogLoading && handles.length > 0 && (
                <div style={{ display: "inline-flex", alignItems: "center", gap: "0.7rem", fontSize: "0.78rem" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "var(--success-text)" }}>
                    <IconCheckCircle size={13} /> {userStats.solved.toLocaleString()} solved
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "var(--danger-text)" }}>
                    <IconXCircle size={13} /> {userStats.unsolved.toLocaleString()} unsolved
                  </span>
                  {userStats.attempted > 0 && (
                    <span style={{ color: "var(--warning-text)" }}>
                      {userStats.attempted.toLocaleString()} attempted
                    </span>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.42rem", flexWrap: "wrap" }}>
              <button
                type="button"
                className={`btn btn--sm${randomProblemId !== null ? " btn--active" : ""}`}
                disabled={filteredProblems.length === 0}
                onClick={pickRandomProblem}
                title="Pick a random matching problem"
              >
                <IconShuffle size={14} />
                <span>Random</span>
              </button>
              {randomProblemId !== null && (
                <button type="button" className="btn btn--sm" onClick={resetRandomProblem}>
                  Reset
                </button>
              )}

              <button
                type="button"
                className={`btn btn--sm${hideDifficulty ? " btn--active" : ""}`}
                aria-pressed={hideDifficulty}
                onClick={toggleHideDifficulty}
                title={hideDifficulty ? "Show problem difficulties" : "Hide problem difficulties"}
              >
                {hideDifficulty ? <IconEye size={14} /> : <IconEyeOff size={14} />}
                <span>{hideDifficulty ? "Show Diff" : "Hide Diff"}</span>
              </button>

              <button
                type="button"
                className={`btn btn--sm${hideDate ? " btn--active" : ""}`}
                aria-pressed={!hideDate}
                onClick={toggleHideDate}
                title={hideDate ? "Show date column" : "Hide date column"}
              >
                <IconCalendar size={14} />
                <span>{hideDate ? "Show Date" : "Hide Date"}</span>
              </button>

              <button
                type="button"
                className="btn btn--sm"
                disabled={catalogLoading || catalogRefreshing}
                onClick={() => void refreshCatalog()}
                aria-label="Refresh problem catalog"
                title="Refresh problems from kenkoooo API"
              >
                <IconRefresh size={14} className={catalogRefreshing || catalogLoading ? "spin" : undefined} />
              </button>

              <button
                type="button"
                className="btn btn--sm"
                style={{ background: "#15803d", borderColor: "#15803d", color: "#fff" }}
                disabled={filteredProblems.length === 0}
                onClick={handleExportCsv}
              >
                <IconDownload size={14} />
                <span>Export</span>
              </button>

              <select
                aria-label="Problems per page"
                className="form-select"
                style={{ minBlockSize: "1.9rem", fontSize: "0.82rem" }}
                value={filters.pageSize}
                onChange={(e) => updateFilters({ pageSize: Number.parseInt(e.target.value, 10) })}
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
                <option value={0}>All ({filteredProblems.length.toLocaleString()})</option>
              </select>
            </div>
          </div>

          {/* Contextual Banners */}
          {activeList && (
            <div className="status-banner" style={{ margin: "0.5rem 0.9rem 0" }}>
              <span>
                Adding problems to <strong>{activeList.name}</strong> ({activeList.items.length} items)
              </span>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => navigate(`${Path.LISTS}?listId=${encodeURIComponent(activeList.id)}`)}
              >
                Back to list
              </button>
            </div>
          )}

          {!useStorage && (afterEpoch || beforeEpoch || urlStatus) && (
            <div className="status-banner" style={{ margin: "0.5rem 0.9rem 0" }}>
              <span>
                Showing snapshot filter
                {afterEpoch ? ` from ${formatTimestamp(afterEpoch)}` : ""}
                {beforeEpoch ? ` to ${formatTimestamp(beforeEpoch)}` : ""}.
              </span>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setSearchParams({});
                  setFilters(readStorageJson(STORAGE_KEYS.PROBLEM_FILTER, DEFAULT_FILTERS));
                }}
              >
                Return to saved filters
              </button>
            </div>
          )}

          {/* Table Region */}
          {catalogError && !catalog ? (
            <div style={{ padding: "2rem", textAlign: "center" }}>
              <p style={{ color: "var(--danger-text)" }}>{catalogError}</p>
              <button type="button" className="btn btn--primary" onClick={() => void refreshCatalog()}>
                Retry
              </button>
            </div>
          ) : catalogLoading && !catalog ? (
            <div style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
              Loading AtCoder Problemset…
            </div>
          ) : (
            <div className="af-table-wrap" tabIndex={0} role="region" aria-labelledby="problems-table-caption">
              <table className="af-table">
                <caption id="problems-table-caption" className="visually-hidden">
                  AtCoder Problems
                </caption>
                <thead>
                  <tr>
                    <th scope="col" style={{ inlineSize: "2.6rem" }}>
                      <span className="visually-hidden">Bookmark</span>
                    </th>
                    <th
                      scope="col"
                      style={{ minInlineSize: "max(11rem, 20ch)" }}
                      aria-sort={
                        filters.sortField === "id"
                          ? filters.sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        className="af-th-btn"
                        onClick={() => handleSort("id")}
                      >
                        <span>Contest</span>
                        {filters.sortField === "id" &&
                          (filters.sortDirection === "asc" ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                      </button>
                    </th>
                    <th scope="col" style={{ inlineSize: "3.3rem" }}>Idx</th>
                    <th scope="col" style={{ minInlineSize: "max(12rem, 16ch)" }}>Problem</th>
                    <th
                      scope="col"
                      aria-sort={
                        filters.sortField === "difficulty"
                          ? filters.sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        className="af-th-btn"
                        onClick={() => handleSort("difficulty")}
                      >
                        <span>Diff</span>
                        {filters.sortField === "difficulty" &&
                          (filters.sortDirection === "asc" ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        filters.sortField === "points"
                          ? filters.sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        className="af-th-btn"
                        onClick={() => handleSort("points")}
                      >
                        <span>Pts</span>
                        {filters.sortField === "points" &&
                          (filters.sortDirection === "asc" ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                      </button>
                    </th>
                    <th
                      scope="col"
                      aria-sort={
                        filters.sortField === "solved"
                          ? filters.sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        aria-description="Sortable"
                        className="af-th-btn"
                        onClick={() => handleSort("solved")}
                      >
                        <span>Solved</span>
                        {filters.sortField === "solved" &&
                          (filters.sortDirection === "asc" ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                      </button>
                    </th>
                    <th scope="col">Category</th>
                    {!hideDate && (
                      <th
                        scope="col"
                        aria-sort={
                          filters.sortField === "date"
                            ? filters.sortDirection === "asc"
                              ? "ascending"
                              : "descending"
                            : undefined
                        }
                      >
                        <button
                          type="button"
                          aria-description="Sortable"
                          className="af-th-btn"
                          onClick={() => handleSort("date")}
                        >
                          <span>Date</span>
                          {filters.sortField === "date" &&
                            (filters.sortDirection === "asc" ? <IconArrowUp size={13} /> : <IconArrowDown size={13} />)}
                        </button>
                      </th>
                    )}
                    <th scope="col" style={{ inlineSize: "5.2rem" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedProblems.map((problem) => {
                    const isBookmarked = bookmarks.has(problem.id);
                    const isSolved = submissionIndex.solvedIds.has(problem.id);
                    const isAttempted = submissionIndex.attemptedIds.has(problem.id);
                    const solvers = handleSolversMap.get(problem.id) ?? [];
                    const tierMeta = getFilterTierMeta(problem.difficulty);
                    const isDiffHidden =
                      hideDifficulty &&
                      problem.difficulty !== undefined &&
                      !revealedDiffIds.has(problem.id);
                    const contestTitle = catalog?.contestById.get(problem.contestId)?.title ?? problem.contestId;
                    const inActiveList = activeListProblemIds.has(problem.id);

                    return (
                      <tr
                        key={problem.id}
                        className={filters.pageSize <= 0 || filters.pageSize > 100 ? "lazy-row" : undefined}
                      >
                        <td>
                          <button
                            type="button"
                            onClick={() => toggleBookmark(problem.id)}
                            aria-label={isBookmarked ? `Remove bookmark for ${problem.name}` : `Bookmark ${problem.name}`}
                            aria-pressed={isBookmarked}
                            className="btn btn--ghost btn--sm"
                            style={{
                              minBlockSize: "1.75rem",
                              minInlineSize: "1.75rem",
                              padding: "0.15rem",
                              color: isBookmarked ? "#eab308" : "var(--text-muted)",
                            }}
                          >
                            <IconBookmark
                              size={15}
                              style={{ fill: isBookmarked ? "#eab308" : "none" }}
                            />
                          </button>
                        </td>
                        <td>
                          <a
                            href={getContestUrl(problem.contestId)}
                            target="_blank"
                            rel="noreferrer"
                            title={contestTitle}
                            style={{
                              fontFamily: "monospace",
                              fontSize: "0.84rem",
                              color: "var(--text-muted)",
                              textDecoration: "none",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {problem.contestId}
                          </a>
                        </td>
                        <td style={{ fontFamily: "monospace", color: "var(--text-muted)" }}>
                          {problem.problemIndex}
                        </td>
                        <td>
                          <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                            {isSolved && <IconCheckCircle size={15} style={{ color: "#22c55e", flex: "0 0 auto" }} />}
                            {isAttempted && !isSolved && (
                              <IconXCircle size={15} style={{ color: "#ef4444", flex: "0 0 auto" }} />
                            )}
                            <a
                              href={getProblemUrl(problem.contestId, problem.id)}
                              target="_blank"
                              rel="noreferrer"
                              style={{
                                fontWeight: 500,
                                color: "var(--text-primary)",
                                textDecoration: "none",
                              }}
                              title={problem.name}
                            >
                              {problem.name}
                            </a>
                            {solvers.length > 0 && (
                              <span style={{ display: "inline-flex", gap: "2px" }}>
                                {solvers.map((u) => (
                                  <span
                                    key={u.handle}
                                    className="af-user-dot"
                                    style={{ background: u.color }}
                                    title={`Solved by ${u.handle}`}
                                  >
                                    {u.handle[0]?.toUpperCase()}
                                  </span>
                                ))}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          {problem.difficulty === undefined ? (
                            <span style={{ color: "var(--text-muted)" }}>-</span>
                          ) : isDiffHidden ? (
                            <button
                              type="button"
                              className="btn btn--sm"
                              style={{
                                minBlockSize: "1.5rem",
                                padding: "0.1rem 0.45rem",
                                fontSize: "0.75rem",
                                borderStyle: "dashed",
                              }}
                              onClick={() =>
                                setRevealedDiffIds((prev) => new Set(prev).add(problem.id))
                              }
                            >
                              <IconEye size={12} />
                              <span>Hidden</span>
                            </button>
                          ) : (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
                              <span
                                className="af-diff-badge"
                                style={{ background: tierMeta.bg, color: tierMeta.fg }}
                                title={`Difficulty: ${problem.difficulty} (${tierMeta.shortLabel})${
                                  problem.isExperimental ? " — experimental" : ""
                                }`}
                              >
                                {problem.difficulty}
                                {problem.isExperimental ? "*" : ""}
                              </span>
                              {hideDifficulty && (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  style={{ minBlockSize: "1.4rem", minInlineSize: "1.4rem", padding: "0.1rem" }}
                                  aria-label={`Hide difficulty for ${problem.name}`}
                                  onClick={() =>
                                    setRevealedDiffIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(problem.id);
                                      return next;
                                    })
                                  }
                                >
                                  <IconEyeOff size={13} />
                                </button>
                              )}
                            </span>
                          )}
                        </td>
                        <td style={{ fontFamily: "monospace", fontVariantNumeric: "tabular-nums" }}>
                          {problem.point !== undefined ? problem.point : "-"}
                        </td>
                        <td
                          style={{
                            fontFamily: "monospace",
                            color: "var(--text-muted)",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {problem.solverCount.toLocaleString()}
                        </td>
                        <td>
                          <span className="category-badge">{problem.category}</span>
                        </td>
                        {!hideDate && (
                          <td style={{ whiteSpace: "nowrap", color: "var(--text-muted)", fontSize: "0.82rem" }}>
                            {problem.contestStartEpoch
                              ? formatShortDate(new Date(problem.contestStartEpoch * 1000))
                              : "-"}
                          </td>
                        )}
                        <td>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "0.2rem" }}>
                            {activeList ? (
                              inActiveList ? (
                                <button
                                  type="button"
                                  className="btn btn--danger-ghost btn--sm"
                                  aria-label={`Remove ${problem.id} from ${activeList.name}`}
                                  onClick={() => void removeProblemFromList(activeList.id, problem.id)}
                                >
                                  <IconTrash size={14} />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  aria-label={`Add ${problem.id} to ${activeList.name}`}
                                  onClick={() => void addProblemToList(activeList.id, problem.id)}
                                >
                                  <IconPlus size={14} />
                                </button>
                              )
                            ) : lists.length > 0 ? (
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                aria-label={`Add ${problem.id} to practice list`}
                                title="Add to practice list"
                                onClick={() => {
                                  const lid = quickListId || lists[0]?.id;
                                  if (lid) void addProblemToList(lid, problem.id);
                                }}
                              >
                                {lists
                                  .find((l) => l.id === (quickListId || lists[0]?.id))
                                  ?.items.some((it) => it.problemId === problem.id) ? (
                                  <IconCheck size={14} />
                                ) : (
                                  <IconPlus size={14} />
                                )}
                              </button>
                            ) : null}

                            <a
                              href={getProblemUrl(problem.contestId, problem.id)}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={`Open ${problem.name} on AtCoder`}
                              className="btn btn--ghost btn--sm"
                              style={{ minBlockSize: "1.75rem", minInlineSize: "1.75rem", padding: "0.15rem" }}
                            >
                              <IconExternalLink size={14} />
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {paginatedProblems.length === 0 && (
                <div style={{ padding: "3.5rem 1rem", textAlign: "center", color: "var(--text-muted)" }}>
                  <p style={{ marginBlockEnd: "0.85rem" }}>No problems match your filters</p>
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => {
                      setSearchParams({});
                      updateFilters(DEFAULT_FILTERS);
                    }}
                  >
                    Clear Filters
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Numbered Pagination Footer */}
          <footer className="af-footer">
            <span style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              ACTracker Problems Filter · Powered by AtCoder Problems API
            </span>

            {totalPages > 1 && randomProblemId === null && (
              <nav aria-label="Pagination" style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem" }}>
                <button
                  type="button"
                  className="af-page-btn"
                  disabled={safeCurrentPage === 1}
                  onClick={() => setCurrentPage(Math.max(1, safeCurrentPage - 1))}
                  aria-label="Previous page"
                >
                  <IconChevronLeft size={15} />
                  <span>Prev</span>
                </button>

                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pageNum: number;
                  if (totalPages <= 5) pageNum = i + 1;
                  else if (safeCurrentPage <= 3) pageNum = i + 1;
                  else if (safeCurrentPage >= totalPages - 2) pageNum = totalPages - 4 + i;
                  else pageNum = safeCurrentPage - 2 + i;

                  return (
                    <button
                      key={pageNum}
                      type="button"
                      className={`af-page-btn${safeCurrentPage === pageNum ? " is-current" : ""}`}
                      aria-current={safeCurrentPage === pageNum ? "page" : undefined}
                      onClick={() => setCurrentPage(pageNum)}
                    >
                      {pageNum}
                    </button>
                  );
                })}

                <button
                  type="button"
                  className="af-page-btn"
                  disabled={safeCurrentPage === totalPages}
                  onClick={() => setCurrentPage(Math.min(totalPages, safeCurrentPage + 1))}
                  aria-label="Next page"
                >
                  <span>Next</span>
                  <IconChevronRight size={15} />
                </button>
              </nav>
            )}

            <a
              href="https://atcoder.jp/"
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: "0.78rem", color: "var(--text-muted)", textDecoration: "none" }}
            >
              AtCoder.jp
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}
