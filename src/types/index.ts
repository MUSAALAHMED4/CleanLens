export type Severity = "critical" | "high" | "medium" | "low";

export interface DeveloperCategoryScore {
  /** duplication: ratio 0–1 of owned lines inside a flagged duplicate block.
   *  structure / hygiene: weighted violation points per 1,000 owned lines. */
  density: number;
  /** 0–100. */
  subScore: number;
}

export interface Developer {
  id: string;
  displayName: string;
  emails: string[];
  /** Mean of the three category sub-scores, or null when no code survives in HEAD. */
  cleanCodeScore: number | null;
  scoreByCategory: {
    duplication: DeveloperCategoryScore;
    structure: DeveloperCategoryScore;
    hygiene: DeveloperCategoryScore;
  };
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
