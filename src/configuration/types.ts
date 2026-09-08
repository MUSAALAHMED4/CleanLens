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
