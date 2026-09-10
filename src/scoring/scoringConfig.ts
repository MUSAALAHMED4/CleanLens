import type { Severity } from "../types";
import type { RuleCategory } from "../configuration/types";

/**
 * Every tunable constant used by the Clean Code score lives here so that the
 * formula can be reasoned about (and calibrated) in one place instead of being
 * scattered across call sites.
 *
 * Bump ENGINE_VERSION whenever a change here (or in the attribution engine)
 * should invalidate every cached per-commit result.
 */
export const ENGINE_VERSION = "2.0.0";

/** Severity → weight. A `critical` smell counts as 8 `low` ones. */
export const SEVERITY_WEIGHT: Record<Severity, number> = {
  low: 1,
  medium: 3,
  high: 5,
  critical: 8,
};

/**
 * Density (weighted violation points per 1,000 analysed lines) at which a
 * category sub-score falls to ~37 (one e-fold). Calibrated on real repos
 * (CleanLens itself, a Django+React monorepo, two CLI tools) so a well-kept
 * codebase lands ~70–85 and one carrying real debt ~40–55 under the default
 * ruleset. Loosen these (or lower noisy rule severities) if the default rules
 * are stricter than your team wants; tighten them for a tougher bar.
 */
export const CATEGORY_SCALE: Record<RuleCategory, number> = {
  duplication: 15,
  structure: 45,
  hygiene: 38,
};

/** Weights of the three category sub-scores in the final Clean Code score. */
export const CATEGORY_WEIGHT: Record<RuleCategory, number> = {
  duplication: 0.3,
  structure: 0.45,
  hygiene: 0.25,
};

/**
 * Bayesian prior strength, in KLOC of pseudo-observations at the project's own
 * mean defect rate. A developer's density is blended with the project mean,
 * weighted by how much code they actually added/modified, so a 200-line sample
 * with zero violations cannot buy a free 100.
 */
export const PRIOR_KLOC = 1;

/** Minimum analysed lines for a developer to enter the ranking. Configurable. */
export const DEFAULT_MIN_LINES_FOR_RANKING = 1000;

export type ConfidenceLevel =
  | "insufficient"
  | "provisional"
  | "reliable"
  | "highly_reliable";

/** Reliability of a developer's score, from how much of their code was analysed. */
export function confidenceLevel(analyzedLines: number): ConfidenceLevel {
  if (analyzedLines < 300) return "insufficient";
  if (analyzedLines < 1000) return "provisional";
  if (analyzedLines < 5000) return "reliable";
  return "highly_reliable";
}

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  insufficient: "Insufficient",
  provisional: "Provisional",
  reliable: "Reliable",
  highly_reliable: "Highly reliable",
};

/** Only these attribution confidences move a developer's score. */
export type AttributionConfidence = "high" | "medium" | "low";
export const SCORING_CONFIDENCES: ReadonlySet<AttributionConfidence> = new Set([
  "high",
  "medium",
]);

export interface ScoringOverrides {
  severityWeights?: Partial<Record<Severity, number>>;
  categoryScales?: Partial<Record<RuleCategory, number>>;
  weights?: Partial<Record<RuleCategory, number>>;
  minLinesForRanking?: number;
}

export interface ResolvedScoring {
  severityWeight: Record<Severity, number>;
  categoryScale: Record<RuleCategory, number>;
  categoryWeight: Record<RuleCategory, number>;
  priorKLOC: number;
  minLinesForRanking: number;
}

/** Merge user overrides over the built-in defaults. */
export function resolveScoring(overrides?: ScoringOverrides): ResolvedScoring {
  return {
    severityWeight: { ...SEVERITY_WEIGHT, ...overrides?.severityWeights },
    categoryScale: { ...CATEGORY_SCALE, ...overrides?.categoryScales },
    categoryWeight: { ...CATEGORY_WEIGHT, ...overrides?.weights },
    priorKLOC: PRIOR_KLOC,
    minLinesForRanking:
      overrides?.minLinesForRanking ?? DEFAULT_MIN_LINES_FOR_RANKING,
  };
}

export function severityWeight(
  severity: Severity,
  scoring?: ResolvedScoring
): number {
  return (scoring?.severityWeight ?? SEVERITY_WEIGHT)[severity];
}
