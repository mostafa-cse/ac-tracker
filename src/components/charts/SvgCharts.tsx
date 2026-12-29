import { memo, useMemo, useState } from "react";
import { getLocalDateKey } from "../../utils/time";

export interface ChartSlice {
  label: string;
  value: number;
  color: string;
}

export const DonutChart = memo(function DonutChart({
  title,
  slices,
  size = 210,
  centerLabel,
  centerSublabel,
}: {
  title?: string;
  slices: ChartSlice[];
  size?: number;
  centerLabel?: string;
  centerSublabel?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);

  const segments = useMemo(() => {
    if (total === 0) return [];
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.36;
    const circumference = 2 * Math.PI * r;
    let offset = 0;

    return slices
      .filter((s) => s.value > 0)
      .map((slice, idx) => {
        const frac = slice.value / total;
        const dash = frac * circumference;
        const seg = {
          ...slice,
          idx,
          pct: (frac * 100).toFixed(1),
          cx,
          cy,
          r,
          strokeDasharray: `${dash} ${circumference - dash}`,
          strokeDashoffset: -offset,
        };
        offset += dash;
        return seg;
      });
  }, [slices, size, total]);

  const activeSlice = hovered !== null ? segments[hovered] : null;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "1rem", justifyContent: "center" }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={title ?? "Chart"}
        style={{ flex: "0 0 auto" }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={size * 0.36}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={size * 0.14}
        />
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          {segments.map((seg, idx) => (
            <circle
              key={seg.label}
              cx={seg.cx}
              cy={seg.cy}
              r={seg.r}
              fill="none"
              stroke={seg.color}
              strokeWidth={hovered === idx ? size * 0.165 : size * 0.14}
              strokeDasharray={seg.strokeDasharray}
              strokeDashoffset={seg.strokeDashoffset}
              style={{ cursor: "pointer", transition: "stroke-width 120ms ease" }}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
            >
              <title>{`${seg.label}: ${seg.value.toLocaleString()} (${seg.pct}%)`}</title>
            </circle>
          ))}
        </g>
        <text
          x={size / 2}
          y={size / 2 - 4}
          textAnchor="middle"
          fill="var(--text-primary)"
          style={{ fontSize: "1.05rem", fontWeight: 700 }}
        >
          {activeSlice ? activeSlice.value.toLocaleString() : (centerLabel ?? total.toLocaleString())}
        </text>
        <text
          x={size / 2}
          y={size / 2 + 16}
          textAnchor="middle"
          fill="var(--text-muted)"
          style={{ fontSize: "0.72rem" }}
        >
          {activeSlice ? `${activeSlice.label} (${activeSlice.pct}%)` : (centerSublabel ?? "Total")}
        </text>
      </svg>

      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(7.5rem, 1fr))",
          gap: "0.35rem 0.75rem",
          flex: "1 1 11rem",
          maxWidth: "20rem",
          fontSize: "0.82rem",
        }}
      >
        {segments.map((seg, idx) => (
          <li
            key={seg.label}
            onMouseEnter={() => setHovered(idx)}
            onMouseLeave={() => setHovered(null)}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.4rem",
              padding: "0.15rem 0.3rem",
              borderRadius: "0.3rem",
              background: hovered === idx ? "var(--bg-surface-hover)" : undefined,
              cursor: "default",
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.38rem", minWidth: 0 }}>
              <span
                style={{
                  width: "0.65rem",
                  height: "0.65rem",
                  borderRadius: "2px",
                  background: seg.color,
                  flex: "0 0 auto",
                }}
              />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {seg.label}
              </span>
            </span>
            <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
              {seg.value.toLocaleString()}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
});

export interface BarBucket {
  label: string;
  primary: number;
  secondary?: number;
  color: string;
  secondaryColor?: string;
  tooltip: string;
}

export const VerticalBarChart = memo(function VerticalBarChart({
  title,
  buckets,
  maxValue,
  unit = "",
  height = 240,
}: {
  title: string;
  buckets: BarBucket[];
  maxValue?: number;
  unit?: string;
  height?: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const peak = useMemo(() => {
    if (maxValue !== undefined) return maxValue;
    let m = 1;
    for (const b of buckets) {
      const total = b.primary + (b.secondary ?? 0);
      if (total > m) m = total;
    }
    return m;
  }, [buckets, maxValue]);

  const width = Math.max(460, buckets.length * 36);
  const padLeft = 40;
  const padBottom = 38;
  const padTop = 14;
  const chartH = height - padTop - padBottom;
  const barStep = (width - padLeft - 12) / Math.max(1, buckets.length);
  const barW = Math.max(8, Math.min(26, barStep * 0.72));

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
      <div style={{ minHeight: "1.25rem", fontSize: "0.82rem", color: "var(--text-muted)" }}>
        {hoveredIdx !== null && buckets[hoveredIdx]
          ? buckets[hoveredIdx].tooltip
          : "Hover or focus bars for exact values."}
      </div>
      <div style={{ overflowX: "auto" }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: "100%", minWidth: "26rem", height: `${height}px`, display: "block" }}
          role="img"
          aria-label={title}
        >
          {ticks.map((t) => {
            const y = padTop + chartH * (1 - t);
            const labelVal = Math.round(peak * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - 8}
                  y2={y}
                  stroke="var(--border-subtle)"
                  strokeDasharray={t === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 6}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--text-muted)"
                  style={{ fontSize: "10px", fontVariantNumeric: "tabular-nums" }}
                >
                  {labelVal}
                  {unit}
                </text>
              </g>
            );
          })}

          {buckets.map((b, idx) => {
            const x = padLeft + idx * barStep + (barStep - barW) / 2;
            const h1 = (b.primary / peak) * chartH;
            const h2 = ((b.secondary ?? 0) / peak) * chartH;
            const y1 = padTop + chartH - h1;
            const y2 = y1 - h2;
            const isHot = hoveredIdx === idx;
            return (
              <g
                key={b.label}
                tabIndex={0}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                style={{ cursor: "pointer", outline: "none" }}
              >
                <title>{b.tooltip}</title>
                <rect
                  x={x - 2}
                  y={padTop}
                  width={barW + 4}
                  height={chartH}
                  fill={isHot ? "var(--accent-soft)" : "transparent"}
                  rx={3}
                />
                {b.primary > 0 && (
                  <rect
                    x={x}
                    y={y1}
                    width={barW}
                    height={Math.max(1.5, h1)}
                    fill={b.color}
                    rx={2}
                  />
                )}
                {b.secondary && b.secondary > 0 ? (
                  <rect
                    x={x}
                    y={y2}
                    width={barW}
                    height={Math.max(1.5, h2)}
                    fill={b.secondaryColor ?? "#fca5a5"}
                    rx={2}
                  />
                ) : null}
                {(buckets.length <= 16 || idx % 2 === 0) && (
                  <text
                    x={x + barW / 2}
                    y={height - 14}
                    textAnchor="middle"
                    fill="var(--text-muted)"
                    style={{ fontSize: "10px", fontVariantNumeric: "tabular-nums" }}
                  >
                    {b.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
});

export const ActivityStrip = memo(function ActivityStrip({
  countsByDate,
  startEpoch,
  endEpoch,
}: {
  countsByDate: ReadonlyMap<string, number>;
  startEpoch?: number;
  endEpoch?: number;
}) {
  const days = useMemo(() => {
    const end = endEpoch ? new Date(endEpoch * 1000) : new Date();
    const start = startEpoch
      ? new Date(startEpoch * 1000)
      : new Date(end.getTime() - 29 * 86400 * 1000);
    const totalDays = Math.min(60, Math.max(7, Math.round((end.getTime() - start.getTime()) / 86400000)));
    const result: { key: string; count: number }[] = [];
    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(end.getTime() - (i + 1) * 86400000);
      const key = getLocalDateKey(Math.floor(d.getTime() / 1000));
      result.push({ key, count: countsByDate.get(key) ?? 0 });
    }
    return result;
  }, [countsByDate, startEpoch, endEpoch]);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "2px",
        marginTop: "0.45rem",
        flexWrap: "wrap",
      }}
      aria-label="Activity sparkline"
    >
      {days.map((d) => {
        const bg =
          d.count === 0
            ? "var(--border-subtle)"
            : d.count >= 5
              ? "#15803d"
              : d.count >= 2
                ? "#22c55e"
                : "#86efac";
        return (
          <span
            key={d.key}
            title={`${d.key}: ${d.count} submission${d.count === 1 ? "" : "s"}`}
            style={{
              width: "7px",
              height: "7px",
              borderRadius: "2px",
              background: bg,
              display: "inline-block",
            }}
          />
        );
      })}
    </div>
  );
});

export const YearHeatmapSvg = memo(function YearHeatmapSvg({
  year,
  countsByDate,
}: {
  year: number;
  countsByDate: ReadonlyMap<string, number>;
}) {
  const [hovered, setHovered] = useState<{ date: string; count: number } | null>(null);

  const cells = useMemo(() => {
    const start = new Date(year, 0, 1);
    const end = new Date(year, 11, 31);
    const startDayOffset = start.getDay(); // 0 = Sun
    const items: { week: number; day: number; key: string; count: number }[] = [];
    const monthLabels: { week: number; name: string }[] = [];
    let lastMonth = -1;

    const cursor = new Date(start);
    let index = 0;
    while (cursor <= end) {
      const m = cursor.getMonth();
      const totalIndex = startDayOffset + index;
      const week = Math.floor(totalIndex / 7);
      const day = totalIndex % 7;

      if (m !== lastMonth) {
        lastMonth = m;
        monthLabels.push({
          week,
          name: cursor.toLocaleString(undefined, { month: "short" }),
        });
      }

      const key = `${year}-${String(m + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
      items.push({
        week,
        day,
        key,
        count: countsByDate.get(key) ?? 0,
      });

      cursor.setDate(cursor.getDate() + 1);
      index += 1;
    }

    const totalWeeks = items.length > 0 ? items[items.length - 1].week + 1 : 53;
    return { items, monthLabels, totalWeeks };
  }, [year, countsByDate]);

  const cellSize = 12;
  const gap = 3;
  const leftPad = 28;
  const topPad = 20;
  const svgW = leftPad + cells.totalWeeks * (cellSize + gap) + 8;
  const svgH = topPad + 7 * (cellSize + gap) + 6;

  const getColor = (count: number) => {
    if (count === 0) return "var(--bg-surface-hover)";
    if (count === 1) return "light-dark(#bbf7d0, #14532d)";
    if (count <= 3) return "light-dark(#4ade80, #166534)";
    if (count <= 6) return "light-dark(#16a34a, #22c55e)";
    return "light-dark(#14532d, #4ade80)";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.82rem" }}>
        <strong>{year}</strong>
        <span style={{ color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
          {hovered ? `${hovered.date}: ${hovered.count} submission${hovered.count === 1 ? "" : "s"}` : "Hover a square"}
        </span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <svg
          width={svgW}
          height={svgH}
          viewBox={`0 0 ${svgW} ${svgH}`}
          role="img"
          aria-label={`Submission calendar heatmap for ${year}`}
          style={{ display: "block" }}
        >
          {cells.monthLabels.map((m) => (
            <text
              key={`${m.name}-${m.week}`}
              x={leftPad + m.week * (cellSize + gap)}
              y={12}
              fill="var(--text-muted)"
              style={{ fontSize: "10px" }}
            >
              {m.name}
            </text>
          ))}

          {["Mon", "Wed", "Fri"].map((dLabel, idx) => (
            <text
              key={dLabel}
              x={0}
              y={topPad + (idx * 2 + 1) * (cellSize + gap) + 10}
              fill="var(--text-muted)"
              style={{ fontSize: "9.5px" }}
            >
              {dLabel}
            </text>
          ))}

          {cells.items.map((cell) => (
            <rect
              key={cell.key}
              x={leftPad + cell.week * (cellSize + gap)}
              y={topPad + cell.day * (cellSize + gap)}
              width={cellSize}
              height={cellSize}
              rx={2.5}
              fill={getColor(cell.count)}
              stroke={hovered?.date === cell.key ? "var(--text-primary)" : "transparent"}
              strokeWidth={1}
              onMouseEnter={() => setHovered({ date: cell.key, count: cell.count })}
              onMouseLeave={() => setHovered(null)}
            >
              <title>{`${cell.key}: ${cell.count} submissions`}</title>
            </rect>
          ))}
        </svg>
      </div>
    </div>
  );
});
