import type { Severity } from "../types";
import type { RuleCategory } from "../configuration/types";

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  low: 1,
  medium: 3,
  high: 5,
  critical: 10,
};

export function weightedPoints(counts: Record<Severity, number>): number {
  return (Object.keys(SEVERITY_WEIGHT) as Severity[]).reduce(
    (sum, s) => sum + (counts[s] ?? 0) * SEVERITY_WEIGHT[s],
    0
  );
}

/**
 * Density at which a category sub-score drops to ~37 (one e-fold). Chosen so the
 * scores land in a familiar 0–100 band for real projects; tune here, not in the
 * call sites.
 * - duplication: fraction of the developer's lines inside a flagged duplicate
 *   block (0.18 = 18% duplicated → ~37).
 * - structure / hygiene: weighted violation points per 1,000 owned lines.
 *
 * Calibrated so a well-maintained repo lands ~65–80 and one with real debt
 * ~40–55; measured on CleanLens itself, imaar-app, and a Django + React monorepo.
 */
export const CATEGORY_SCALE: Record<RuleCategory, number> = {
  duplication: 0.18,
  structure: 24,
  hygiene: 22,
};

/**
 * Bayesian prior strength, in KLOC of "pseudo-observations" at the project's
 * own defect rate. A developer's density is blended with the project mean,
 * weighted by how much code they actually own:
 *
 *   adjusted = (devPoints + PRIOR_KLOC × projectDensity) / (devKLoc + PRIOR_KLOC)
 *
 * So 200 lines of flawless code no longer buys a free 100 (there is not enough
 * evidence — a 200-line dev is diluted ~6×), while 20 KLOC is moved by ~5% and
 * keeps its real number. This is what stops a large, honest contributor from
 * looking worse than a tiny one.
 */
export const PRIOR_KLOC = 1;

/** Below this many owned lines there is too little signal to publish a score. */
export const MIN_LINES_TO_SCORE = 100;

/** Smooth 100 → 0 curve. No hard clamp, so worse code keeps moving the number. */
function subScore(density: number, scale: number): number {
  return Math.round(100 * Math.exp(-Math.max(0, density) / scale));
}

/** Blend a raw rate with the project mean, weighted by the developer's volume. */
function shrink(devNumerator: number, devKLoc: number, projectDensity: number): number {
  return (devNumerator + PRIOR_KLOC * projectDensity) / (devKLoc + PRIOR_KLOC);
}

export interface CategoryScore {
  /** duplication: ratio 0–1. structure / hygiene: weighted points per 1,000 lines. */
  density: number;
  /** 0–100. */
  subScore: number;
}

/** Project-wide rates the individual scores are shrunk toward. */
export interface ScorePrior {
  /** duplicated lines ÷ total analyzed lines, 0–1. */
  duplicationRatio: number;
  /** Σ structure weight ÷ total KLOC. */
  structureDensity: number;
  /** Σ hygiene weight ÷ total KLOC. */
  hygieneDensity: number;
}

export interface DeveloperScoreInput {
  /** Current lines in HEAD attributed to the developer across analyzed files. */
  ownedLines: number;
  /** De-duplicated count of the developer's own lines inside a flagged duplicate block. */
  duplicatedLines: number;
  /** Σ severity weight of the developer's `structure` violations. */
  structureWeight: number;
  /** Σ severity weight of the developer's `hygiene` violations. */
  hygieneWeight: number;
  /** Project means to shrink toward. Omit for the raw, unshrunk density. */
  prior?: ScorePrior;
}

export interface DeveloperScore {
  /** null when the developer has no surviving attributed code (not the same as "perfect"). */
  score: number | null;
  duplication: CategoryScore;
  structure: CategoryScore;
  hygiene: CategoryScore;
}

/**
 * Clean Code score = mean of three per-category sub-scores, each a density
 * measured against a category-appropriate denominator (owned lines, or the
 * developer's share of duplicated lines) rather than one global ratio.
 *
 * The score is an indicative signal for improving project quality, not a
 * judgement of a developer. Always read it next to the per-category sub-scores
 * and the ruleset used.
 */
export function computeDeveloperScore(input: DeveloperScoreInput): DeveloperScore {
  if (input.ownedLines < MIN_LINES_TO_SCORE) {
    const none: CategoryScore = { density: 0, subScore: 100 };
    return { score: null, duplication: none, structure: none, hygiene: none };
  }

  const kloc = input.ownedLines / 1000;
  const prior = input.prior;

  // Duplication is a ratio, so its prior is expressed in pseudo-lines.
  const priorLines = PRIOR_KLOC * 1000;
  const dupRatio = prior
    ? Math.min(
        1,
        (input.duplicatedLines + priorLines * prior.duplicationRatio) / (input.ownedLines + priorLines)
      )
    : Math.min(1, input.duplicatedLines / input.ownedLines);

  const structureDensity = prior
    ? shrink(input.structureWeight, kloc, prior.structureDensity)
    : input.structureWeight / kloc;
  const hygieneDensity = prior
    ? shrink(input.hygieneWeight, kloc, prior.hygieneDensity)
    : input.hygieneWeight / kloc;

  const duplication: CategoryScore = {
    density: dupRatio,
    subScore: subScore(dupRatio, CATEGORY_SCALE.duplication),
  };
  const structure: CategoryScore = {
    density: structureDensity,
    subScore: subScore(structureDensity, CATEGORY_SCALE.structure),
  };
  const hygiene: CategoryScore = {
    density: hygieneDensity,
    subScore: subScore(hygieneDensity, CATEGORY_SCALE.hygiene),
  };

  return {
    score: Math.round((duplication.subScore + structure.subScore + hygiene.subScore) / 3),
    duplication,
    structure,
    hygiene,
  };
}
