import { useId } from "react";

interface PaginationProps {
  totalCount: number;
  perPage: number;
  page: number;
  isRandomActive?: boolean;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
}

const BASE_SIZES = [25, 50, 100, 200];

export default function Pagination({
  totalCount,
  perPage,
  page,
  isRandomActive = false,
  onPageChange,
  onPerPageChange,
}: PaginationProps) {
  const gotoId = useId();
  const perPageId = useId();

  const effectiveTotal = isRandomActive ? Math.min(totalCount, 1) : totalCount;
  const effectivePerPage = perPage <= 0 ? Math.max(1, effectiveTotal) : perPage;
  const pageCount =
    effectiveTotal === 0 ? 0 : Math.ceil(effectiveTotal / effectivePerPage);
  const currentPage = pageCount === 0 ? 0 : Math.max(0, Math.min(page, pageCount - 1));

  const canPrev = !isRandomActive && currentPage > 0;
  const canNext = !isRandomActive && pageCount > 0 && currentPage < pageCount - 1;

  const sizeOptions = Array.from(new Set([...BASE_SIZES, ...(perPage > 0 ? [perPage] : [])])).sort(
    (a, b) => a - b,
  );

  return (
    <footer className="pagination-bar">
      <nav aria-label="Pagination" className="container-fluid pagination-bar__inner">
        <div className="pagination-group">
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onPageChange(0)}
            disabled={!canPrev}
            aria-label="First page"
          >
            &laquo;
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={!canPrev}
            aria-label="Previous page"
          >
            &lsaquo;
          </button>
          <span
            style={{
              fontSize: "0.875rem",
              fontVariantNumeric: "tabular-nums",
              paddingInline: "0.45rem",
            }}
          >
            Page {pageCount === 0 ? 0 : currentPage + 1} of {pageCount}
          </span>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={!canNext}
            aria-label="Next page"
          >
            &rsaquo;
          </button>
          <button
            type="button"
            className="btn btn--sm"
            onClick={() => onPageChange(pageCount - 1)}
            disabled={!canNext}
            aria-label="Last page"
          >
            &raquo;
          </button>
        </div>

        <div className="pagination-group">
          <label htmlFor={gotoId} style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Go to:
          </label>
          <input
            id={gotoId}
            type="number"
            className="form-input"
            style={{ width: "4.8rem", minHeight: "1.85rem", padding: "0.2rem 0.45rem" }}
            min={1}
            max={Math.max(1, pageCount)}
            value={pageCount === 0 ? 0 : currentPage + 1}
            disabled={isRandomActive || pageCount <= 1}
            onChange={(e) => {
              const val = Number.parseInt(e.target.value, 10);
              if (!Number.isFinite(val)) return;
              const clamped = Math.max(1, Math.min(pageCount, val));
              onPageChange(clamped - 1);
            }}
          />
        </div>

        <div className="pagination-group">
          <label htmlFor={perPageId} style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>
            Per Page:
          </label>
          <select
            id={perPageId}
            className="form-select"
            style={{ minHeight: "1.85rem", padding: "0.2rem 0.5rem" }}
            disabled={isRandomActive}
            value={perPage}
            onChange={(e) => {
              onPageChange(0);
              onPerPageChange(Number.parseInt(e.target.value, 10));
            }}
          >
            {sizeOptions.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
            <option value={0}>All ({totalCount.toLocaleString()})</option>
          </select>
        </div>
      </nav>
    </footer>
  );
}
