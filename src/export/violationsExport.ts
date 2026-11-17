import type { ProjectReport, Violation } from "../types";
import { RULE_TITLES, type RuleId } from "../configuration/types";
import { buildXlsx, type Cell } from "./xlsx";

/** The filters the dashboard's violations table shows. */
export interface ViolationFilter {
  /** Search text, matched like the table: file path, rule title and developer name. */
  term?: string;
  /** Severities ticked in the table; undefined = all. */
  severities?: string[];
}

export const VIOLATION_COLUMNS = [
  "Severity",
  "Rule",
  "Category",
  "Status",
  "Confidence",
  "Introduced by",
  "File",
  "Line",
  "End line",
  "Symbol",
  "Message",
  "Commit",
  "Introduced at",
];

const WIDTHS = [10, 26, 13, 13, 12, 24, 60, 7, 9, 24, 60, 12, 21];

const ruleTitle = (v: Violation): string => RULE_TITLES[v.ruleId as RuleId] ?? v.ruleId;

/** Same matching as the dashboard table, so the file holds exactly what the table lists. */
export function filterViolations(report: ProjectReport, filter: ViolationFilter = {}): Violation[] {
  const names = new Map(report.developers.map((d) => [d.id, d.displayName]));
  const term = (filter.term ?? "").trim().toLowerCase();
  const severities = filter.severities ? new Set(filter.severities) : undefined;
  return report.violations.filter((v) => {
    if (severities && !severities.has(v.severity)) return false;
    if (!term) return true;
    const text = `${v.filePath} ${ruleTitle(v)} ${names.get(v.developerId ?? "") ?? ""}`.toLowerCase();
    return text.includes(term);
  });
}

export function violationRow(report: ProjectReport, v: Violation, names?: Map<string, string>): Cell[] {
  const byId = names ?? new Map(report.developers.map((d) => [d.id, d.displayName]));
  return [
    v.severity,
    ruleTitle(v),
    v.category,
    v.status,
    v.confidence,
    byId.get(v.developerId ?? "") ?? "",
    v.filePath,
    v.startLine,
    v.endLine,
    v.symbolName,
    v.message,
    v.introducedCommit ? v.introducedCommit.slice(0, 10) : "",
    v.introducedAt,
  ];
}

/** The violations (filtered like the table) as an .xlsx file. */
export function violationsXlsx(report: ProjectReport, filter: ViolationFilter = {}): { data: Buffer; count: number } {
  const list = filterViolations(report, filter);
  const names = new Map(report.developers.map((d) => [d.id, d.displayName]));
  const data = buildXlsx({
    name: "Violations",
    headers: VIOLATION_COLUMNS,
    rows: list.map((v) => violationRow(report, v, names)),
    widths: WIDTHS,
  });
  return { data, count: list.length };
}
