import type { Severity } from "../types";

export interface RuleConfig {
  enabled: boolean;
  severity: Severity;
  /** Maximum allowed value (for numeric rules). */
  limit?: number;
  /** Extra rule-specific options. */
  options?: Record<string, number | boolean>;
}

export interface CleanCodeConfig {
  version: number;
  rules: Record<RuleId, RuleConfig>;
  exclude: string[];
  /** Developer identity merges (optional). */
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
