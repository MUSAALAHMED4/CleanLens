import type { Severity } from "../types";

export interface RuleConfig {
  enabled: boolean;
  severity: Severity;
  /** Maximum allowed value (for numeric rules). */
  limit?: number;
  /** Extra rule-specific options. */
  options?: Record<string, number | boolean>;
}

export interface ScoringConfig {
  severityWeights?: Partial<Record<Severity, number>>;
  categoryScales?: Partial<Record<RuleCategory, number>>;
  weights?: Partial<Record<RuleCategory, number>>;
  /** Minimum analysed lines for a developer to enter the ranking (default 1000). */
  minLinesForRanking?: number;
}

export interface AnalysisConfig {
  /** Newest N non-merge commits to walk (default 500). 0 = whole history. */
  maxCommits?: number;
  /** Only walk commits after this date (ISO date or any `git log --since` value). */
  since?: string;
}

export interface CleanCodeConfig {
  version: number;
  rules: Record<RuleId, RuleConfig>;
  /** User exclude globs. Merged with the built-in defaults, never replacing them. */
  exclude: string[];
  /** Skip files marked generated (linguist-generated / header markers). Default true. */
  excludeGenerated?: boolean;
  /** Skip database migration files. Default true. */
  excludeMigrations?: boolean;
  /** Skip lock files (package-lock.json, yarn.lock, …). Default true. */
  excludeLockFiles?: boolean;
  scoring?: ScoringConfig;
  analysis?: AnalysisConfig;
  /** Merge contributors that share a display name (case-insensitive). Default true. */
  mergeSameNameAuthors?: boolean;
  /**
   * Explicit developer identity merges: every email listed under one entry is
   * treated as the same person, shown under `displayName`.
   */
  developers?: { displayName: string; emails: string[] }[];
}

export const CONFIG_FILENAME = ".clean-code-tracker.json";
export const LOCAL_CONFIG_FILENAME = ".clean-code-tracker.local.json";

export const RULE_IDS = [
  "maxFunctionLines",
  "maxFileLines",
  "maxParameters",
  "maxComplexity",
  "maxNestingDepth",
  "detectDuplicateCode",
  "detectUnusedCode",
  "requireClearVariableNames",
  "requireErrorHandling",
  "forbidEmptyCatchBlocks",
  "forbidHardcodedSecrets",
  "forbidDebugStatements",
  "requireSingleResponsibility",
  "requireDocumentationForComplexCode",
] as const;

export type RuleId = (typeof RULE_IDS)[number];

export const RULE_TITLES: Record<RuleId, string> = {
  maxFunctionLines: "Long function",
  maxFileLines: "Large file",
  maxParameters: "Too many parameters",
  maxComplexity: "High complexity",
  maxNestingDepth: "Deep nesting",
  detectDuplicateCode: "Duplicate code",
  detectUnusedCode: "Unused code",
  requireClearVariableNames: "Unclear name",
  requireErrorHandling: "Missing error handling",
  forbidEmptyCatchBlocks: "Empty catch block",
  forbidHardcodedSecrets: "Hardcoded secret",
  forbidDebugStatements: "Debug statement",
  requireSingleResponsibility: "Multiple responsibilities",
  requireDocumentationForComplexCode: "Complex code without docs",
};

/**
 * Scoring category for each rule. The Clean Code score is the mean of three
 * per-category sub-scores so that a problem in one dimension (e.g. duplication)
 * does not masquerade as an across-the-board failure.
 * - `duplication`: measured as the share of the developer's own lines that sit
 *   inside a flagged duplicate block.
 * - `structure`: shape/size problems, measured as weighted points per 1,000
 *   owned lines.
 * - `hygiene`: correctness/safety smells, measured the same way.
 */
export type RuleCategory = "duplication" | "structure" | "hygiene";

export const RULE_CATEGORY: Record<RuleId, RuleCategory> = {
  detectDuplicateCode: "duplication",
  maxFunctionLines: "structure",
  maxFileLines: "structure",
  maxParameters: "structure",
  maxComplexity: "structure",
  maxNestingDepth: "structure",
  requireSingleResponsibility: "structure",
  requireDocumentationForComplexCode: "structure",
  detectUnusedCode: "hygiene",
  requireClearVariableNames: "hygiene",
  requireErrorHandling: "hygiene",
  forbidEmptyCatchBlocks: "hygiene",
  forbidHardcodedSecrets: "hygiene",
  forbidDebugStatements: "hygiene",
};
