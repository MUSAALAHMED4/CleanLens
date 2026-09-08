export type Severity = "critical" | "high" | "medium" | "low";

export interface Developer {
  id: string;
  displayName: string;
  emails: string[];
  cleanCodeScore: number;
  violationCount: number;
  weightedViolationPoints: number;
  attributedCodeLines: number;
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
  developerId?: string;
  source: "eslint" | "ruff" | "pylint" | "internal";
}

export interface ProjectReport {
  generatedAt: string;
  developerCount: number;
  totalViolations: number;
  /** Violations that could not be attributed to a developer (files not tracked in Git). */
  unattributedViolations: number;
  analyzedFiles: number;
  developers: Developer[];
  violations: Violation[];
}
