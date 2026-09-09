import type { Developer, ProjectReport, Severity, Violation } from "../types";
import { RULE_TITLES, type RuleId } from "../configuration/types";
import { SEVERITY_WEIGHT } from "../scoring/cleanCodeScore";

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

function num(n: number): string {
  return n.toLocaleString("en-US");
}

/** null score (no surviving code) sorts last. */
function byScore(a: Developer, b: Developer): number {
  return (a.cleanCodeScore ?? 101) - (b.cleanCodeScore ?? 101);
}

function scoreText(score: number | null): string {
  return score === null ? "— (no surviving code)" : `${score}`;
}

function subScores(d: Developer): string {
  const s = d.scoreByCategory;
  return `duplication ${s.duplication.subScore} · structure ${s.structure.subScore} · hygiene ${s.hygiene.subScore}`;
}

function ruleTitle(ruleId: string): string {
  return RULE_TITLES[ruleId as RuleId] ?? ruleId;
}

const MAX_LINES_SHOWN = 40;

/** "12, 45, 130, …" — sorted, de-duplicated start lines; overflow is summarised. */
function lineList(violations: Violation[]): string {
  const lines = [...new Set(violations.map((v) => v.startLine))].sort((a, b) => a - b);
  if (lines.length <= MAX_LINES_SHOWN) return lines.join(", ");
  return `${lines.slice(0, MAX_LINES_SHOWN).join(", ")} … (+${lines.length - MAX_LINES_SHOWN} more)`;
}

/** Human-readable report, matching the layout shown in the README. */
export function formatReport(report: ProjectReport, opts: { showViolations?: boolean } = {}): string {
  const out: string[] = [];
  out.push(`Developers: ${report.developerCount}`);
  out.push(`Total violations: ${report.totalViolations}`);
  out.push(`Unattributed: ${report.unattributedViolations}`);
  out.push(`Analyzed files: ${report.analyzedFiles}`);

  for (const d of [...report.developers].sort(byScore)) {
    out.push("");
    out.push(d.displayName);
    out.push(`  Clean Code score: ${scoreText(d.cleanCodeScore)}`);
    if (d.cleanCodeScore !== null) out.push(`    ${subScores(d)}`);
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

/** Full English report in Markdown, with a per-file table that lists the violating line numbers. */
export function formatMarkdown(report: ProjectReport): string {
  const out: string[] = [];
  const devName = new Map<string, string>(report.developers.map((d) => [d.id, d.displayName]));

  out.push("# Clean Code Report");
  out.push("");
  out.push("| | |");
  out.push("|---|---|");
  out.push(`| Generated | ${report.generatedAt} |`);
  out.push(`| Analyzed files | ${num(report.analyzedFiles)} |`);
  out.push(`| Total violations | ${num(report.totalViolations)} |`);
  out.push(`| Unattributed | ${num(report.unattributedViolations)} |`);
  out.push(`| Developers | ${report.developerCount} |`);
  out.push("");
  out.push("**Clean Code score** = mean of three per-category sub-scores, each a density mapped through");
  out.push("`100 · e^(−density / scale)`:");
  out.push("");
  out.push("| Category | Density | Scale (≈37) |");
  out.push("|---|---|--:|");
  out.push("| duplication | share of the developer's owned lines inside a flagged duplicate block | 0.15 |");
  out.push("| structure | weighted points of shape/size violations per 1,000 owned lines | 12 |");
  out.push("| hygiene | weighted points of correctness/safety smells per 1,000 owned lines | 6 |");
  out.push("");
  out.push("Severity weights: critical ×10, high ×5, medium ×3, low ×1.");
  out.push("A developer with no surviving code in HEAD scores `—`, not 100.");
  out.push("The score is an indicative signal for improving project quality, not a judgement of a developer.");

  // Severity breakdown
  const sevCount: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const v of report.violations) sevCount[v.severity]++;
  out.push("");
  out.push("## Severity breakdown");
  out.push("");
  out.push("| Severity | Count | Weight | Weighted points |");
  out.push("|---|--:|--:|--:|");
  for (const s of SEVERITIES) {
    out.push(`| ${s} | ${sevCount[s]} | ×${SEVERITY_WEIGHT[s]} | ${sevCount[s] * SEVERITY_WEIGHT[s]} |`);
  }

  // Rule breakdown
  const ruleCount = new Map<string, number>();
  for (const v of report.violations) ruleCount.set(v.ruleId, (ruleCount.get(v.ruleId) ?? 0) + 1);
  out.push("");
  out.push("## Rule breakdown");
  out.push("");
  out.push("| Rule | Count |");
  out.push("|---|--:|");
  for (const [ruleId, count] of [...ruleCount.entries()].sort((a, b) => b[1] - a[1])) {
    out.push(`| ${ruleTitle(ruleId)} (\`${ruleId}\`) | ${count} |`);
  }

  // Developers
  out.push("");
  out.push("## Developers");
  for (const d of [...report.developers].sort(byScore)) {
    const own = report.violations.filter((v) => v.developerId === d.id);
    const dSev: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const v of own) dSev[v.severity]++;
    const sc = d.scoreByCategory;
    out.push("");
    out.push(`### ${d.displayName}`);
    out.push("");
    out.push("| Metric | Value |");
    out.push("|---|--:|");
    out.push(`| Clean Code score | ${d.cleanCodeScore === null ? "— (no surviving code)" : `${d.cleanCodeScore} / 100`} |`);
    if (d.cleanCodeScore !== null) {
      out.push(`| — duplication | ${sc.duplication.subScore} (${(sc.duplication.density * 100).toFixed(1)}% of lines) |`);
      out.push(`| — structure | ${sc.structure.subScore} (${sc.structure.density.toFixed(1)} pts / KLOC) |`);
      out.push(`| — hygiene | ${sc.hygiene.subScore} (${sc.hygiene.density.toFixed(1)} pts / KLOC) |`);
    }
    out.push(`| Emails | ${d.emails.join(", ")} |`);
    out.push(`| Violations | ${d.violationCount} |`);
    out.push(`| Weighted points | ${d.weightedViolationPoints} |`);
    out.push(`| By severity | critical ${dSev.critical} · high ${dSev.high} · medium ${dSev.medium} · low ${dSev.low} |`);
    out.push(`| Attributed lines (git blame) | ${num(d.attributedCodeLines)} |`);
    out.push(`| Active days | ${d.activeDays} |`);
    out.push(`| First contribution | ${d.firstContribution.slice(0, 10)} |`);
    out.push(`| Last contribution | ${d.lastContribution.slice(0, 10)} |`);
  }

  // Files with violations — includes the violating line numbers
  const byFile = new Map<string, Violation[]>();
  for (const v of report.violations) {
    const list = byFile.get(v.filePath) ?? [];
    list.push(v);
    byFile.set(v.filePath, list);
  }
  out.push("");
  out.push("## Files with violations");
  out.push("");
  out.push("| File | Violations | Severity | Lines |");
  out.push("|---|--:|---|---|");
  for (const [file, list] of [...byFile.entries()].sort((a, b) => b[1].length - a[1].length)) {
    const fSev: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const v of list) fSev[v.severity]++;
    const sevText = SEVERITIES.filter((s) => fSev[s] > 0).map((s) => `${s} ${fSev[s]}`).join(", ");
    out.push(`| \`${file}\` | ${list.length} | ${sevText} | ${lineList(list)} |`);
  }

  // Full violation list
  out.push("");
  out.push("## All violations");
  out.push("");
  out.push("| Severity | Rule | File:Line | Developer | Message |");
  out.push("|---|---|---|---|---|");
  for (const v of [...report.violations].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.filePath.localeCompare(b.filePath) ||
      a.startLine - b.startLine
  )) {
    const who = v.developerId ? devName.get(v.developerId) ?? v.developerId : "unattributed";
    out.push(
      `| ${v.severity} | ${ruleTitle(v.ruleId)} | \`${v.filePath}:${v.startLine}\` | ${who} | ${v.message} |`
    );
  }

  return out.join("\n") + "\n";
}

/** True when any violation is at or above `threshold` severity. */
export function hasFailingSeverity(report: ProjectReport, threshold: Severity): boolean {
  const limit = SEVERITY_ORDER[threshold];
  return report.violations.some((v) => SEVERITY_ORDER[v.severity] <= limit);
}
