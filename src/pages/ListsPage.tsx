import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useAppData } from "../context/AppDataContext";
import type { PracticeListItem, PracticeStatus } from "../types/atcoder";
import { getDifficultyAppearance, getProblemUrl } from "../utils/atcoder";
import { Path } from "../utils/routes";
import { readStorageValue, STORAGE_KEYS, writeStorageJson } from "../utils/storage";
import { buildSubmissionIndex } from "../utils/submissionStats";
import DialogModal from "../components/common/DialogModal";
import DifficultyCircle from "../components/common/DifficultyCircle";
import {
  IconArrowDown,
  IconArrowUp,
  IconDownload,
  IconEdit,
  IconPlus,
  IconTrash,
  IconUpload,
} from "../components/common/Icons";

const PRACTICE_STATUS_OPTIONS: { value: PracticeStatus; label: string }[] = [
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "solved", label: "Solved" },
  { value: "review", label: "Needs Review" },
];

export default function ListsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    catalog,
    submissions,
    primaryRatingInfo,
    lists,
    createList,
    renameList,
    deleteList,
    addProblemToList,
    removeProblemFromList,
    updateListItem,
    reorderListItems,
    importList,
    pushToast,
  } = useAppData();

  const [selectedListId, setSelectedListId] = useState<string>(() => {
    return (
      searchParams.get("listId") ??
      readStorageValue<string>(STORAGE_KEYS.ACTIVE_LIST_ID, "")
    );
  });

  useEffect(() => {
    const fromUrl = searchParams.get("listId");
    if (fromUrl) setSelectedListId(fromUrl);
  }, [searchParams]);

  const activeList = useMemo(
    () => lists.find((l) => l.id === selectedListId) ?? lists[0],
    [lists, selectedListId],
  );

  useEffect(() => {
    if (activeList) {
      writeStorageJson(STORAGE_KEYS.ACTIVE_LIST_ID, activeList.id);
    }
  }, [activeList]);

  const submissionIndex = useMemo(
    () => buildSubmissionIndex(submissions, catalog?.contestById),
    [submissions, catalog?.contestById],
  );

  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<PracticeStatus | "all">("all");
  const [addProblemInput, setAddProblemInput] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [modalName, setModalName] = useState("");
  const [modalDesc, setModalDesc] = useState("");
  const [importText, setImportText] = useState("");
  const [importName, setImportName] = useState("Imported Practice List");

  const visibleItems = useMemo(() => {
    if (!activeList) return [];
    const q = searchText.trim().toLowerCase();
    return activeList.items.filter((item) => {
      if (statusFilter !== "all" && item.practiceStatus !== statusFilter) return false;
      if (!q) return true;
      const problem = catalog?.problemById.get(item.problemId);
      return (
        item.problemId.toLowerCase().includes(q) ||
        (problem?.name.toLowerCase().includes(q) ?? false) ||
        (item.note?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [activeList, searchText, statusFilter, catalog]);

  const handleSelectList = (id: string) => {
    setSelectedListId(id);
    setSearchParams({ listId: id });
  };

  const handleQuickAddProblem = async () => {
    if (!activeList) return;
    const pid = addProblemInput.trim();
    if (!pid) return;
    if (catalog && !catalog.problemById.has(pid)) {
      pushToast("error", `Problem ID "${pid}" was not found in the AtCoder catalog.`);
      return;
    }
    const added = await addProblemToList(activeList.id, pid);
    if (added) setAddProblemInput("");
  };

  const handleMoveItem = (problemId: string, delta: -1 | 1) => {
    if (!activeList) return;
    const ids = activeList.items.map((item) => item.problemId);
    const idx = ids.indexOf(problemId);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= ids.length) return;
    const copy = [...ids];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    void reorderListItems(activeList.id, copy);
  };

  const handleExportCsv = () => {
    if (!activeList) return;
    const rows = [
      ["problem_id", "name", "difficulty", "practice_status", "personal_difficulty", "note"].join(","),
      ...activeList.items.map((item) => {
        const p = catalog?.problemById.get(item.problemId);
        const safe = (v: string) => `"${v.replaceAll('"', '""')}"`;
        return [
          safe(item.problemId),
          safe(p?.name ?? ""),
          p?.difficulty ?? "",
          item.practiceStatus,
          item.personalDifficulty ?? "",
          safe(item.note ?? ""),
        ].join(",");
      }),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeList.name.replace(/[^a-z0-9_-]+/gi, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async () => {
    const raw = importText.trim();
    if (!raw) return;

    let items: PracticeListItem[] = [];
    if (raw.startsWith("{") || raw.startsWith("[")) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        const arr = Array.isArray(parsed)
          ? parsed
          : typeof parsed === "object" && parsed !== null && "items" in parsed
            ? ((parsed as { items: unknown[] }).items ?? [])
            : [];
        items = arr
          .map((entry): PracticeListItem | null => {
            if (typeof entry === "string") {
              return { problemId: entry.trim(), addedAt: Date.now(), practiceStatus: "todo" };
            }
            if (typeof entry === "object" && entry !== null && "problemId" in entry) {
              const obj = entry as Partial<PracticeListItem>;
              if (!obj.problemId) return null;
              return {
                problemId: String(obj.problemId).trim(),
                addedAt: obj.addedAt ?? Date.now(),
                practiceStatus: obj.practiceStatus ?? "todo",
                personalDifficulty: obj.personalDifficulty,
                note: obj.note,
              };
            }
            return null;
          })
          .filter((x): x is PracticeListItem => x !== null);
      } catch {
        pushToast("error", "Invalid JSON format.");
        return;
      }
    } else {
      const tokens = raw
        .split(/[\r\n,;]+/)
        .map((s) => s.trim().replace(/^"|"$/g, ""))
        .filter((s) => s && s !== "problem_id");
      const seen = new Set<string>();
      for (const tok of tokens) {
        const match = /[a-z0-9_]+/i.exec(tok);
        const pid = match?.[0];
        if (!pid || seen.has(pid)) continue;
        if (!catalog || catalog.problemById.has(pid)) {
          seen.add(pid);
          items.push({ problemId: pid, addedAt: Date.now(), practiceStatus: "todo" });
        }
      }
    }

    if (items.length === 0) {
      pushToast("error", "No valid AtCoder problem IDs detected.");
      return;
    }

    const created = await importList({
      name: importName.trim() || "Imported Practice List",
      description: "",
      items,
    });
    setImportOpen(false);
    setImportText("");
    handleSelectList(created.id);
  };

  const activeSolvedCount = activeList
    ? activeList.items.filter(
        (item) =>
          item.practiceStatus === "solved" || submissionIndex.solvedIds.has(item.problemId),
      ).length
    : 0;

  return (
    <main className="page-workspace">
      <header
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          justifyContent: "space-between",
          gap: "0.75rem",
          marginBlockEnd: "1rem",
        }}
      >
        <div>
          <p className="section-kicker">Local-First Workspace</p>
          <h1 className="page-title">Practice Lists</h1>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setModalName("");
              setModalDesc("");
              setCreateOpen(true);
            }}
          >
            <IconPlus size={15} />
            <span>New List</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setImportName("Imported Practice List");
              setImportText("");
              setImportOpen(true);
            }}
          >
            <IconUpload size={15} />
            <span>Import</span>
          </button>
        </div>
      </header>

      <div className="workspace-split">
        {/* Left List Directory Sidebar */}
        <aside className="workspace-sidebar" aria-label="Saved practice lists">
          <strong style={{ fontSize: "0.9rem" }}>Your Lists ({lists.length})</strong>
          {lists.length === 0 ? (
            <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--text-muted)" }}>
              Create a list to save problems, notes, and custom difficulty tags.
            </p>
          ) : (
            <nav aria-label="Saved practice lists" style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              {lists.map((list) => {
                const isSelected = activeList?.id === list.id;
                const doneCount = list.items.filter(
                  (it) =>
                    it.practiceStatus === "solved" || submissionIndex.solvedIds.has(it.problemId),
                ).length;
                const pct = list.items.length > 0 ? (doneCount / list.items.length) * 100 : 0;
                return (
                  <button
                    key={list.id}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => handleSelectList(list.id)}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.3rem",
                      textAlign: "start",
                      padding: "0.6rem 0.72rem",
                      borderRadius: "0.5rem",
                      border: `1px solid ${isSelected ? "var(--accent)" : "var(--border-subtle)"}`,
                      background: isSelected ? "var(--accent-soft)" : "var(--bg-page)",
                      color: "inherit",
                      cursor: "pointer",
                      font: "inherit",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                      <strong style={{ fontSize: "0.9rem" }}>{list.name}</strong>
                      <span style={{ fontSize: "0.78rem", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                        {doneCount}/{list.items.length}
                      </span>
                    </div>
                    <div
                      style={{
                        blockSize: "0.3rem",
                        borderRadius: "999px",
                        background: "var(--border-subtle)",
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          inlineSize: `${pct}%`,
                          blockSize: "100%",
                          background: "#22c55e",
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </nav>
          )}
        </aside>

        {/* Right Active List Detail Workspace */}
        <section style={{ minInlineSize: 0 }}>
          {!activeList ? (
            <div
              className="panel-surface"
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.85rem",
              }}
            >
              <div style={{ fontSize: "0.92rem" }}>
                <strong>No practice lists yet.</strong>{" "}
                <span style={{ color: "var(--text-muted)" }}>
                  Create a list to organize upsolving queues, topic drills, or DP collections—stored right in your browser.
                </span>
              </div>
              <button
                type="button"
                className="btn btn--sm btn--primary"
                onClick={() => {
                  setModalName("Upsolve Queue");
                  setModalDesc("Contests and problems to revisit");
                  setCreateOpen(true);
                }}
              >
                Create first list
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <div className="panel-surface">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.75rem",
                  }}
                >
                  <div>
                    <h2 className="section-title">{activeList.name}</h2>
                    <p style={{ margin: "0.15rem 0 0", fontSize: "0.84rem", color: "var(--text-muted)" }}>
                      {activeList.description || "Practice queue"} ·{" "}
                      <strong>
                        {activeSolvedCount}/{activeList.items.length}
                      </strong>{" "}
                      solved
                    </p>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.38rem" }}>
                    <button
                      type="button"
                      className="btn btn--sm"
                      onClick={() => {
                        setModalName(activeList.name);
                        setModalDesc(activeList.description);
                        setEditOpen(true);
                      }}
                    >
                      <IconEdit size={14} />
                      <span>Rename</span>
                    </button>
                    <button type="button" className="btn btn--sm" onClick={handleExportCsv}>
                      <IconDownload size={14} />
                      <span>Export CSV</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn--sm btn--danger-ghost"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <IconTrash size={14} />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.65rem",
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", flex: "1 1 20rem" }}>
                  <input
                    type="search"
                    className="form-input"
                    placeholder="Filter items by ID, name, or note…"
                    aria-label="Filter items in list"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    style={{ flex: "1 1 12rem" }}
                  />
                  <select
                    aria-label="Filter by practice status"
                    className="form-select"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as PracticeStatus | "all")}
                  >
                    <option value="all">All Statuses</option>
                    {PRACTICE_STATUS_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleQuickAddProblem();
                  }}
                  style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}
                >
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Add ID (e.g. abc350_d)"
                    aria-label="Add AtCoder problem ID"
                    value={addProblemInput}
                    onChange={(e) => setAddProblemInput(e.target.value)}
                    style={{ inlineSize: "12rem" }}
                  />
                  <button type="submit" className="btn btn--primary">
                    <IconPlus size={15} />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => navigate(`${Path.PROBLEMS}?listId=${encodeURIComponent(activeList.id)}`)}
                  >
                    Browse Problems
                  </button>
                </form>
              </div>

              {visibleItems.length === 0 ? (
                <div className="panel-surface" style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>
                  {activeList.items.length === 0
                    ? "This list is empty. Add a problem ID above or click Browse Problems."
                    : "No items match your current filter."}
                </div>
              ) : (
                <div className="table-scroll-region" tabIndex={0} role="region" aria-label="Practice list items">
                  <table className="ac-table">
                    <thead>
                      <tr>
                        <th scope="col" style={{ inlineSize: "4.6rem" }}>Order</th>
                        <th scope="col">Problem</th>
                        <th scope="col">Diff</th>
                        <th scope="col">AtCoder</th>
                        <th scope="col">Practice Status</th>
                        <th scope="col" style={{ inlineSize: "6.5rem" }}>My Diff</th>
                        <th scope="col">Notes</th>
                        <th scope="col" style={{ inlineSize: "3.5rem" }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleItems.map((item, idx) => {
                        const problem = catalog?.problemById.get(item.problemId);
                        const isSolved = submissionIndex.solvedIds.has(item.problemId);
                        const isAttempted = submissionIndex.attemptedIds.has(item.problemId);
                        const acStatus = isSolved ? "AC" : isAttempted ? "Attempted" : "Unsolved";
                        const rowBg = isSolved ? "cell-solved" : isAttempted ? "cell-attempted" : "";
                        const diffClass =
                          problem?.difficulty !== undefined
                            ? getDifficultyAppearance(problem.difficulty).cssClass
                            : "";

                        return (
                          <tr key={item.problemId}>
                            <td className={rowBg}>
                              <div style={{ display: "inline-flex", gap: "0.2rem", alignItems: "center" }}>
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  aria-label={`Move ${item.problemId} up`}
                                  disabled={idx === 0 || searchText !== "" || statusFilter !== "all"}
                                  onClick={() => handleMoveItem(item.problemId, -1)}
                                  style={{ padding: "0.15rem" }}
                                >
                                  <IconArrowUp size={13} />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  aria-label={`Move ${item.problemId} down`}
                                  disabled={
                                    idx === visibleItems.length - 1 ||
                                    searchText !== "" ||
                                    statusFilter !== "all"
                                  }
                                  onClick={() => handleMoveItem(item.problemId, 1)}
                                  style={{ padding: "0.15rem" }}
                                >
                                  <IconArrowDown size={13} />
                                </button>
                              </div>
                            </td>
                            <td className={rowBg}>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                {problem && (
                                  <DifficultyCircle problem={problem} ratingInfo={primaryRatingInfo} />
                                )}
                                <a
                                  href={
                                    problem
                                      ? getProblemUrl(problem.contestId, problem.id)
                                      : `https://atcoder.jp/contests/${item.problemId.split("_")[0]}/tasks/${item.problemId}`
                                  }
                                  target="_blank"
                                  rel="noreferrer"
                                  className={diffClass}
                                  style={{ fontWeight: 600, textDecoration: "none" }}
                                >
                                  {problem ? `${problem.id} · ${problem.name}` : item.problemId}
                                </a>
                              </div>
                            </td>
                            <td className={rowBg} style={{ fontVariantNumeric: "tabular-nums" }}>
                              {problem?.difficulty !== undefined ? (
                                <span className={diffClass}>{problem.difficulty}</span>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className={rowBg} style={{ fontWeight: 600, fontSize: "0.82rem" }}>
                              {acStatus}
                            </td>
                            <td className={rowBg}>
                              <select
                                aria-label={`Practice status for ${item.problemId}`}
                                className="form-select"
                                style={{ minBlockSize: "1.85rem", fontSize: "0.82rem" }}
                                value={item.practiceStatus}
                                onChange={(e) =>
                                  void updateListItem(activeList.id, item.problemId, {
                                    practiceStatus: e.target.value as PracticeStatus,
                                  })
                                }
                              >
                                {PRACTICE_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className={rowBg}>
                              <input
                                type="number"
                                aria-label={`Personal difficulty rating for ${item.problemId}`}
                                className="form-input"
                                style={{ inlineSize: "5.2rem", minBlockSize: "1.85rem", padding: "0.2rem 0.45rem" }}
                                value={item.personalDifficulty ?? ""}
                                placeholder="—"
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const val = raw === "" ? undefined : Number.parseInt(raw, 10);
                                  void updateListItem(activeList.id, item.problemId, {
                                    personalDifficulty: Number.isFinite(val) ? val : undefined,
                                  });
                                }}
                              />
                            </td>
                            <td className={rowBg}>
                              <input
                                type="text"
                                aria-label={`Notes for ${item.problemId}`}
                                className="form-input"
                                style={{ inlineSize: "100%", minInlineSize: "10rem", minBlockSize: "1.85rem", padding: "0.2rem 0.5rem" }}
                                value={item.note ?? ""}
                                placeholder="Key insight / tag…"
                                onChange={(e) =>
                                  void updateListItem(activeList.id, item.problemId, {
                                    note: e.target.value,
                                  })
                                }
                              />
                            </td>
                            <td className={rowBg} style={{ textAlign: "center" }}>
                              <button
                                type="button"
                                className="btn btn--danger-ghost btn--sm"
                                aria-label={`Remove ${item.problemId} from list`}
                                onClick={() => void removeProblemFromList(activeList.id, item.problemId)}
                              >
                                <IconTrash size={14} />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Create List Dialog */}
      <DialogModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Practice List"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!modalName.trim()}
              onClick={async () => {
                const created = await createList(modalName, modalDesc);
                setCreateOpen(false);
                handleSelectList(created.id);
              }}
            >
              Create
            </button>
          </>
        }
      >
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>List Name</span>
          <input
            type="text"
            autoFocus
            className="form-input"
            placeholder="e.g. DP Upsolve, Blue Grind"
            value={modalName}
            onChange={(e) => setModalName(e.target.value)}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Description (optional)</span>
          <input
            type="text"
            className="form-input"
            placeholder="Focus notes"
            value={modalDesc}
            onChange={(e) => setModalDesc(e.target.value)}
          />
        </label>
      </DialogModal>

      {/* Edit List Dialog */}
      <DialogModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Rename Practice List"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setEditOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!modalName.trim() || !activeList}
              onClick={async () => {
                if (activeList) {
                  await renameList(activeList.id, modalName, modalDesc);
                }
                setEditOpen(false);
              }}
            >
              Save
            </button>
          </>
        }
      >
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>List Name</span>
          <input
            type="text"
            autoFocus
            className="form-input"
            value={modalName}
            onChange={(e) => setModalName(e.target.value)}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>Description</span>
          <input
            type="text"
            className="form-input"
            value={modalDesc}
            onChange={(e) => setModalDesc(e.target.value)}
          />
        </label>
      </DialogModal>

      {/* Delete Confirmation Dialog */}
      <DialogModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Practice List?"
        footer={
          <>
            <button type="button" autoFocus className="btn" onClick={() => setDeleteOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn--primary"
              style={{ background: "#dc2626", borderColor: "#dc2626" }}
              onClick={async () => {
                if (activeList) await deleteList(activeList.id);
                setDeleteOpen(false);
              }}
            >
              Delete
            </button>
          </>
        }
      >
        <p style={{ margin: 0 }}>
          Delete <strong>{activeList?.name}</strong> and its {activeList?.items.length ?? 0} saved items? This cannot be undone.
        </p>
      </DialogModal>

      {/* Import Dialog */}
      <DialogModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Practice List"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setImportOpen(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void handleImportSubmit()}>
              Import
            </button>
          </>
        }
      >
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>List Name</span>
          <input
            type="text"
            className="form-input"
            value={importName}
            onChange={(e) => setImportName(e.target.value)}
          />
        </label>
        <label style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>
            Paste Problem IDs, CSV, or JSON
          </span>
          <textarea
            rows={6}
            className="form-input"
            placeholder={"abc350_d\narc180_a\ndp_a"}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
        </label>
      </DialogModal>
    </main>
  );
}
