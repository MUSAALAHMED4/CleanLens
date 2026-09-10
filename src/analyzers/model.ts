import type { CleanCodeConfig, RuleId } from "../configuration/types";
import { RULE_CATEGORY } from "../configuration/types";
import type { Severity, Violation } from "../types";
import { SEVERITY_WEIGHT } from "../scoring/scoringConfig";

export interface RawFinding {
  ruleId: RuleId;
  filePath: string;
  startLine: number;
  endLine?: number;
  message: string;
  /** Enclosing function / class name, when the analyzer knows it. */
  symbolName?: string;
}

export interface FileAnalyzer {
  /** Extensions this analyzer handles, e.g. [".ts", ".tsx"]. */
  extensions: string[];
  analyze(filePath: string, text: string, config: CleanCodeConfig): RawFinding[];
}

function hash(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i++) h = (h * 33) ^ input.charCodeAt(i);
  return (h >>> 0).toString(36);
}

export function toViolation(f: RawFinding, config: CleanCodeConfig): Violation {
  const severity: Severity = config.rules[f.ruleId]?.severity ?? "medium";
  return {
    id: hash(`${f.ruleId}|${f.filePath}|${f.startLine}|${f.message}`),
    ruleId: f.ruleId,
    message: f.message,
    severity,
    filePath: f.filePath,
    startLine: f.startLine,
    endLine: f.endLine,
    symbolName: f.symbolName,
    category: RULE_CATEGORY[f.ruleId],
    weight: SEVERITY_WEIGHT[severity],
    source: "internal",
  };
}

export function ruleEnabled(config: CleanCodeConfig, id: RuleId): boolean {
  return config.rules[id]?.enabled === true;
}

export function ruleLimit(config: CleanCodeConfig, id: RuleId, fallback: number): number {
  return config.rules[id]?.limit ?? fallback;
}

export function ruleOption(
  config: CleanCodeConfig,
  id: RuleId,
  key: string,
  fallback: number
): number {
  const v = config.rules[id]?.options?.[key];
  return typeof v === "number" ? v : fallback;
}
