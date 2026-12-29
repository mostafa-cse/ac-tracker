interface CheckListProps<T extends string> {
  label?: string;
  items: readonly T[];
  active: ReadonlySet<T>;
  singleSelect?: boolean;
  onToggle?: (item: T) => void;
  onSelectSingle?: (item: T) => void;
  onSelectAll?: () => void;
  onClearAll?: () => void;
  formatLabel?: (item: T) => string;
}

export default function CheckList<T extends string>({
  label,
  items,
  active,
  singleSelect = false,
  onToggle,
  onSelectSingle,
  onSelectAll,
  onClearAll,
  formatLabel,
}: CheckListProps<T>) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
      {(label || onSelectAll || onClearAll) && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem" }}>
          {label && <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>{label}</span>}
          <div style={{ display: "flex", gap: "0.35rem" }}>
            {onSelectAll && (
              <button type="button" className="btn btn--sm" onClick={onSelectAll}>
                All
              </button>
            )}
            {onClearAll && (
              <button type="button" className="btn btn--sm" onClick={onClearAll}>
                None
              </button>
            )}
          </div>
        </div>
      )}
      <div className="checklist" role="group" aria-label={label}>
        {items.map((item) => {
          const isActive = active.has(item);
          return (
            <button
              key={item}
              type="button"
              className={`chip-btn${isActive ? " is-active" : ""}`}
              aria-pressed={isActive}
              onClick={() => {
                if (singleSelect) onSelectSingle?.(item);
                else onToggle?.(item);
              }}
            >
              {formatLabel ? formatLabel(item) : item}
            </button>
          );
        })}
      </div>
    </div>
  );
}
