import type { RuleCategory } from "../configuration/types";
import type { ConfidenceLevel } from "../scoring/scoringConfig";

export type Severity = "critical" | "high" | "medium" | "low";

/**
 * How a violation relates to the commits that were analysed:
 * - `introduced`: first appeared in an analysed commit; attributed to its author.
 * - `existing`: was already there before the analysed range (or before the
 *   commit that touched its file) — never counted against a developer.
 * - `fixed`: was present before an analysed commit and gone after it — credited
 *   to that commit's author.
 * - `excluded`: lives in a generated / vendored / ignored file.
 * - `unattributed`: could not be tied to a commit (file not in Git, blob or
 *   parse failure). Informational only.
 */
export type AttributionStatus =
  | "introduced"
  | "existing"
  | "fixed"
  | "excluded"
  | "unattributed";

/**
 * Confidence that the attributed developer is actually responsible:
 * - `high`: the line that triggers the rule sits inside the lines they changed.
 * - `medium`: the rule fires on a symbol (function / class) they modified.
 * - `low`: no solid evidence the edit caused it. Never scored.
 */
export type AttributionConfidence = "high" | "medium" | "low";

export interface DeveloperCategoryScore {
  /** Weighted violation points per 1,000 analysed lines (after Bayesian shrinkage). */
  density: number;
  /** 0–100. */
  subScore: number;
}

export interface DeveloperViolationBreakdown {
  introduced: number;
  existing: number;
  fixed: number;
  excluded: number;
  unattributed: number;
  /** Σ severity weight of `introduced` violations with high/medium confidence. */
  introducedWeighted: number;
  /** Σ severity weight of violations the developer removed. */
  fixedWeighted: number;
  /** introducedWeighted − fixedWeighted. Display only; the score stays 0–100. */
  netQualityImpact: number;
}

export interface Developer {
  id: string;
  displayName: string;
  emails: string[];
  /** Weighted mean of the three category sub-scores, rounded. null = no analysed code. */
  cleanCodeScore: number | null;
  /** Unrounded score, kept for downstream precision. */
  scoreExact?: number | null;
  scoreByCategory: {
    duplication: DeveloperCategoryScore;
    structure: DeveloperCategoryScore;
    hygiene: DeveloperCategoryScore;
  };
  /** Count of `introduced` violations scored against the developer (high/medium). */
  violationCount: number;
  /** Σ severity weight of those violations. */
  weightedViolationPoints: number;
  /**
   * Lines the developer actually added or modified across analysed files.
   * (Kept under the historical name; no longer "current lines they own".)
   */
  attributedCodeLines: number;
  /** Same number, explicit name. */
  analyzedLines?: number;
  /** weightedViolationPoints per 1,000 analysed lines (raw, pre-shrinkage). */
  violationDensity?: number;
  confidenceLevel?: ConfidenceLevel;
  /** Whether the developer has enough analysed code to enter the ranking. */
  rankable?: boolean;
  /** Share of all analysed lines this developer contributed, 0–1. Separate from the score. */
  contributionPercent?: number;
  breakdown?: DeveloperViolationBreakdown;
  activeDays: number;
  firstContribution: string;
  lastContribution: string;
}

export interface Violation {
  id: string;
  ruleId: string;
  message: string;
  severity: Severity;
  filePath: string;
  startLine: number;
  endLine?: number;
  /** Developer the violation is scored against (introducedBy at high/medium confidence). */
  developerId?: string;
  source: "eslint" | "ruff" | "pylint" | "internal";
  category?: RuleCategory;
  /** Severity weight, denormalised for display. */
  weight?: number;
  /** Enclosing function / class name when known. */
  symbolName?: string;
  /** Stable identity across line-number churn: hash(rule + path + symbol + context). */
  fingerprint?: string;
  status?: AttributionStatus;
  confidence?: AttributionConfidence;
  /** developerId of whoever introduced it. */
  introducedBy?: string;
  introducedCommit?: string;
  introducedAt?: string;
}

export interface ProjectReport {
  /** Bumped to 2 for the commit-diff attribution engine. */
  schemaVersion?: number;
  generatedAt: string;
  developerCount: number;
  totalViolations: number;
  /** Violations that could not be attributed to a commit. Informational. */
  unattributedViolations: number;
  analyzedFiles: number;
  /** Number of commits walked by the attribution engine. */
  analyzedCommits?: number;
  engine?: "head-blame" | "commit-diff";
  analysisConfigHash?: string;
  developers: Developer[];
  violations: Violation[];
}
