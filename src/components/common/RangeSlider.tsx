import { useId } from "react";

interface RangeSliderProps {
  label: string;
  min: number;
  max: number;
  step?: number;
  minValue: number;
  maxValue: number;
  onChange: (nextMin: number, nextMax: number) => void;
}

export default function RangeSlider({
  label,
  min,
  max,
  step = 100,
  minValue,
  maxValue,
  onChange,
}: RangeSliderProps) {
  const minId = useId();
  const maxId = useId();

  const span = Math.max(1, max - min);
  const leftPct = ((minValue - min) / span) * 100;
  const rightPct = ((maxValue - min) / span) * 100;

  return (
    <div className="range-slider-wrap">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.75rem",
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>{label}</span>
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <label htmlFor={minId} className="visually-hidden">
            Minimum {label}
          </label>
          <input
            id={minId}
            type="number"
            className="form-input"
            style={{ width: "5.5rem", minHeight: "1.85rem", padding: "0.2rem 0.45rem" }}
            min={min}
            max={maxValue}
            step={step}
            value={minValue}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(v)) {
                onChange(Math.max(min, Math.min(v, maxValue)), maxValue);
              }
            }}
          />
          <span style={{ color: "var(--text-muted)" }}>to</span>
          <label htmlFor={maxId} className="visually-hidden">
            Maximum {label}
          </label>
          <input
            id={maxId}
            type="number"
            className="form-input"
            style={{ width: "5.5rem", minHeight: "1.85rem", padding: "0.2rem 0.45rem" }}
            min={minValue}
            max={max}
            step={step}
            value={maxValue}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10);
              if (Number.isFinite(v)) {
                onChange(minValue, Math.min(max, Math.max(v, minValue)));
              }
            }}
          />
        </div>
      </div>

      <div className="range-slider-track-box">
        <div className="range-slider-rail" />
        <div
          className="range-slider-fill"
          style={{
            left: `${leftPct}%`,
            width: `${Math.max(0, rightPct - leftPct)}%`,
          }}
        />
        <input
          type="range"
          className="range-slider-input"
          aria-label={`Minimum ${label} slider`}
          min={min}
          max={max}
          step={step}
          value={minValue}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(Math.min(v, maxValue), maxValue);
          }}
        />
        <input
          type="range"
          className="range-slider-input"
          aria-label={`Maximum ${label} slider`}
          min={min}
          max={max}
          step={step}
          value={maxValue}
          onChange={(e) => {
            const v = Number(e.target.value);
            onChange(minValue, Math.max(v, minValue));
          }}
        />
      </div>
    </div>
  );
}
