import { useEffect, useId, useRef, type ReactNode } from "react";
import { IconFilter, IconRefresh, IconSearch, IconShuffle, IconX } from "./Icons";

interface FilterToolbarProps {
  search: string;
  searchPlaceholder: string;
  searchLabel: string;
  onSearchChange: (value: string) => void;
  visibleCount: number;
  totalCount: number;
  itemLabel: string;
  isRandomActive: boolean;
  onRandomPick: () => void;
  onResetRandom: () => void;
  onOpenFilter?: () => void;
  filterActiveCount?: number;
  middleContent?: ReactNode;
  inlineActions?: ReactNode;
  extraActions?: ReactNode;
}

export default function FilterToolbar({
  search,
  searchPlaceholder,
  searchLabel,
  onSearchChange,
  visibleCount,
  totalCount,
  itemLabel,
  isRandomActive,
  onRandomPick,
  onResetRandom,
  onOpenFilter,
  filterActiveCount = 0,
  middleContent,
  inlineActions,
  extraActions,
}: FilterToolbarProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const fullCountTitle =
    totalCount > 0 && visibleCount !== totalCount
      ? `Showing ${visibleCount.toLocaleString()} of ${totalCount.toLocaleString()} ${itemLabel}`
      : `${totalCount.toLocaleString()} ${itemLabel}`;

  const compactCountText = middleContent
    ? totalCount > 0 && visibleCount !== totalCount
      ? `${visibleCount.toLocaleString()}/${totalCount.toLocaleString()}`
      : `${totalCount.toLocaleString()}`
    : fullCountTitle;

  const searchNode = (
    <div className="toolbar-search">
      <label htmlFor={inputId} className="visually-hidden">
        {searchLabel}
      </label>
      <div className="toolbar-search-box">
        <IconSearch size={14} className="toolbar-search-box__icon" />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          className="toolbar-search-box__input"
          placeholder={searchPlaceholder}
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
        {search && (
          <button
            type="button"
            className="toolbar-search-box__clear"
            aria-label="Clear search"
            onClick={() => onSearchChange("")}
          >
            <IconX size={13} />
          </button>
        )}
        {middleContent && (
          <span
            className="toolbar-search-box__count"
            aria-live="polite"
            aria-label={fullCountTitle}
            title={fullCountTitle}
          >
            {compactCountText}
          </span>
        )}
      </div>
    </div>
  );

  const actionsNode = (
    <div className="toolbar-actions">
      {inlineActions}
      {extraActions}
      <button
        type="button"
        className={`btn${isRandomActive ? " btn--active" : ""}`}
        disabled={totalCount === 0}
        onClick={onRandomPick}
        title={`Pick a random ${itemLabel}`}
      >
        <IconShuffle size={14} />
        <span>Random</span>
      </button>
      {isRandomActive && (
        <button
          type="button"
          className="btn"
          onClick={onResetRandom}
          title="Show all matching items"
        >
          <IconRefresh size={14} />
          <span>Reset</span>
        </button>
      )}
      {onOpenFilter && (
        <button
          type="button"
          className={`btn${filterActiveCount > 0 ? " btn--active" : ""}`}
          onClick={onOpenFilter}
        >
          <IconFilter size={14} />
          <span>Filter{filterActiveCount > 0 ? ` (${filterActiveCount})` : ""}</span>
        </button>
      )}
    </div>
  );

  if (middleContent) {
    return (
      <div className="toolbar-row toolbar-row--inline">
        {searchNode}
        <div className="toolbar-middle">{middleContent}</div>
        <div className="toolbar-end">{actionsNode}</div>
      </div>
    );
  }

  return (
    <div className="toolbar-row">
      <div className="toolbar-lead">
        {searchNode}
        <span className="toolbar-count-pill" aria-live="polite">
          {compactCountText}
        </span>
      </div>
      {actionsNode}
    </div>
  );
}
