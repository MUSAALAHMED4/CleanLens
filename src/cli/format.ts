import type { ProjectReport, Severity } from "../types";
import { RULE_TITLES, type RuleId } from "../configuration/types";

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function num(n: number): string {
  return n.toLocaleString("en-US");
}

/** Human-readable report, matching the layout shown in the README. */
export function formatReport(report: ProjectReport, opts: { showViolations?: boolean } = {}): string {
  const out: string[] = [];
  out.push(`Developers: ${report.developerCount}`);
  out.push(`Total violations: ${report.totalViolations}`);
  out.push(`Unattributed: ${report.unattributedViolations}`);
  out.push(`Analyzed files: ${report.analyzedFiles}`);

  for (const d of [...report.developers].sort((a, b) => a.cleanCodeScore - b.cleanCodeScore)) {
    out.push("");
    out.push(d.displayName);
    out.push(`  Clean Code score: ${d.cleanCodeScore}%`);
    out.push(`  Violations: ${d.violationCount}`);
    out.push(`  Weighted points: ${d.weightedViolationPoints}`);
    out.push(`  Attributed lines: ${num(d.attributedCodeLines)}`);
    out.push(`  Active days: ${d.activeDays}`);
    out.push(`  First contribution: ${d.firstContribution.slice(0, 10)}`);
    out.push(`  Last contribution:  ${d.lastContribution.slice(0, 10)}`);
  }

  if (opts.showViolations && report.violations.length > 0) {
    out.push("");
    out.push("Violations");
    const byDev = new Map<string, string>(report.developers.map((d) => [d.id, d.displayName]));
    for (const v of [...report.violations].sort(
      (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
    )) {
      const rule = RULE_TITLES[v.ruleId as RuleId] ?? v.ruleId;
      const who = v.developerId ? byDev.get(v.developerId) ?? v.developerId : "unattributed";
      out.push(`  [${v.severity}] ${rule} — ${v.filePath}:${v.startLine} (${who})`);
    }
  }

  return out.join("\n");
}

/** True when any violation is at or above `threshold` severity. */
export function hasFailingSeverity(report: ProjectReport, threshold: Severity): boolean {
  const limit = SEVERITY_ORDER[threshold];
  return report.violations.some((v) => SEVERITY_ORDER[v.severity] <= limit);
}
