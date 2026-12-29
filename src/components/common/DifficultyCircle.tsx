import { memo, type CSSProperties } from "react";
import type { Problem, RatingInfo } from "../../types/atcoder";
import {
  formatSolveProbability,
  formatSolveTime,
  getDifficultyAppearance,
  predictSolveProbability,
  predictSolveTimeSeconds,
} from "../../utils/atcoder";

interface DifficultyCircleProps {
  problem: Pick<
    Problem,
    "difficulty" | "rawDifficulty" | "discrimination" | "slope" | "intercept" | "isExperimental"
  >;
  ratingInfo?: RatingInfo | null;
  showUnavailable?: boolean;
}

const METAL_BG: Record<"bronze" | "silver" | "gold", { border: string; bg: string }> = {
  bronze: { border: "#965c2c", bg: "linear-gradient(to right, #965c2c, #ffdabd, #965c2c)" },
  silver: { border: "#808080", bg: "linear-gradient(to right, #808080, #ffffff, #808080)" },
  gold: { border: "#c7a600", bg: "linear-gradient(to right, #ffd700, #ffffff, #ffd700)" },
};

function DifficultyCircle({
  problem,
  ratingInfo,
  showUnavailable = false,
}: DifficultyCircleProps) {
  const { difficulty } = problem;
  if (difficulty === undefined) {
    if (!showUnavailable) return null;
    return (
      <span
        className="diff-circle--unavailable"
        title="Difficulty is unavailable"
        aria-label="Difficulty unavailable"
      >
        ?
      </span>
    );
  }

  const appearance = getDifficultyAppearance(difficulty);
  let style: CSSProperties;

  if (appearance.isMetal && (appearance.tier === "bronze" || appearance.tier === "silver" || appearance.tier === "gold")) {
    const metal = METAL_BG[appearance.tier];
    style = {
      borderColor: metal.border,
      background: metal.bg,
    };
  } else {
    const varName = `var(--circle-${appearance.tier})`;
    const pct = (appearance.fillRatio * 100).toFixed(1);
    style = {
      "--circle-color": varName,
      background: `border-box linear-gradient(to top, ${varName} ${pct}%, transparent ${pct}%)`,
    } as CSSProperties;
  }

  const internal = ratingInfo?.internalRating ?? null;
  const probText =
    internal !== null ? formatSolveProbability(predictSolveProbability(problem, internal)) : "—";
  const timeText =
    internal !== null ? formatSolveTime(predictSolveTimeSeconds(problem, internal)) : "—";

  const tooltip = [
    `Difficulty: ${difficulty}${problem.isExperimental ? " (Experimental)" : ""}`,
    internal !== null ? `Solve Prob: ${probText}` : null,
    internal !== null ? `Est. Time: ${timeText}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <span
        className="diff-circle"
        style={style}
        title={tooltip}
        aria-label={tooltip}
      />
      {problem.isExperimental && (
        <span
          title="Experimental difficulty estimate"
          aria-label="Experimental difficulty estimate"
          style={{ fontSize: "0.75rem", lineHeight: 1 }}
        >
          🧪
        </span>
      )}
    </>
  );
}

export default memo(DifficultyCircle);
