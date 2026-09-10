import type { RuleCategory } from "../configuration/types";
import type { Severity } from "../types";
import {
  CATEGORY_SCALE,
  PRIOR_KLOC,
  SEVERITY_WEIGHT,
  resolveScoring,
  type ResolvedScoring,
} from "./scoringConfig";

export { SEVERITY_WEIGHT, CATEGORY_SCALE, PRIOR_KLOC };

/** Σ severity weight of a {severity: count} map. */
export function weightedPoints(
  counts: Partial<Record<Severity, number>>,
  weights: Record<Severity, number> = SEVERITY_WEIGHT
): number {
  return (Object.keys(weights) as Severity[]).reduce(
    (sum, s) => sum + (counts[s] ?? 0) * weights[s],
    0
  );
}

/** Below this many analysed lines the score is published but flagged as weak. */
export const MIN_LINES_TO_SCORE = 1;

export interface CategoryScore {
  /** Adjusted weighted points per 1,000 analysed lines. */
  density: number;
  /** 0–100. */
  subScore: number;
}

/** Project-wide per-category densities (weighted points / KLOC) to shrink toward. */
export interface ScorePrior {
  duplicationDensity: number;
  structureDensity: number;
  hygieneDensity: number;
}

export interface DeveloperScoreInput {
  /** Lines the developer added or modified across analysed files. */
  analyzedLines: number;
  /** Σ severity weight of their `introduced` (high/medium) violations, per category. */
  weightedByCategory: Record<RuleCategory, number>;
  /** Project means to shrink toward. Omit for the raw, unshrunk density. */
  prior?: ScorePrior;
  scoring?: ResolvedScoring;
}

export interface DeveloperScore {
  /** null when the developer has no analysed lines (not the same as "perfect"). */
  score: number | null;
  scoreExact: number | null;
  duplication: CategoryScore;
  structure: CategoryScore;
  hygiene: CategoryScore;
}

const EPSILON = 1e-9;
const CATEGORIES: RuleCategory[] = ["duplication", "structure", "hygiene"];

function clamp(n: number): number {
  return Math.min(100, Math.max(0, n));
}

function priorDensity(prior: ScorePrior, category: RuleCategory): number {
  if (category === "duplication") return prior.duplicationDensity;
  if (category === "structure") return prior.structureDensity;
  return prior.hygieneDensity;
}

/**
 * Clean Code score = weighted mean of three per-category sub-scores.
 *
 *   density(cat)  = weighted[cat] / analyzedKLOC
 *   adjusted(cat) = (weighted[cat] + projectDensity[cat] · priorKLOC)
 *                   / (analyzedKLOC + priorKLOC)
 *   subScore(cat) = 100 · e^(−adjusted(cat) / scale(cat))
 *   score         = Σ subScore(cat) · weight(cat)
 *
 * The score is an indicative signal for improving project quality, not a
 * verdict on a developer. Always read it beside the per-category sub-scores,
 * the confidence level and the ruleset used.
 */
export function computeDeveloperScore(
  input: DeveloperScoreInput
): DeveloperScore {
  const scoring = input.scoring ?? resolveScoring();
  const none: CategoryScore = { density: 0, subScore: 100 };

  if (!(input.analyzedLines > 0)) {
    return {
      score: null,
      scoreExact: null,
      duplication: none,
      structure: none,
      hygiene: none,
    };
  }

  const kloc = input.analyzedLines / 1000;
  const perCategory = {} as Record<RuleCategory, CategoryScore>;
  let exact = 0;

  for (const cat of CATEGORIES) {
    const weighted = Math.max(0, input.weightedByCategory[cat] ?? 0);
    const adjusted = input.prior
      ? (weighted + priorDensity(input.prior, cat) * scoring.priorKLOC) /
        (kloc + scoring.priorKLOC)
      : weighted / Math.max(kloc, EPSILON);
    const sub = clamp(100 * Math.exp(-adjusted / scoring.categoryScale[cat]));
    perCategory[cat] = { density: adjusted, subScore: Math.round(sub) };
    exact += sub * scoring.categoryWeight[cat];
  }

  return {
    score: clamp(Math.round(exact)),
    scoreExact: clamp(exact),
    duplication: perCategory.duplication,
    structure: perCategory.structure,
    hygiene: perCategory.hygiene,
  };
}
