import type { Developer, ProjectReport, Severity, Violation } from "../types";
import { RULE_TITLES, type RuleId } from "../configuration/types";
import { SEVERITY_WEIGHT } from "../scoring/cleanCodeScore";
import { CONFIDENCE_LABEL } from "../scoring/scoringConfig";

const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };
const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];

function num(n: number): string {
  return n.toLocaleString("en-US");
}

function pct(v: number | undefined): string {
  return v === undefined ? "—" : `${Math.round(v * 100)}%`;
}

/** null score (no analysed code) and non-rankable devs sort last. */
function byScore(a: Developer, b: Developer): number {
  const av = a.rankable === false ? 201 : a.cleanCodeScore ?? 202;
  const bv = b.rankable === false ? 201 : b.cleanCodeScore ?? 202;
  return av - bv;
}

function scoreText(score: number | null): string {
  return score === null ? "— (no analysed code)" : `${score}/100`;
}

function subScores(d: Developer): string {
  const s = d.scoreByCategory;
  return `duplication ${s.duplication.subScore} · structure ${s.structure.subScore} · hygiene ${s.hygiene.subScore}`;
}

function confidenceText(d: Developer): string {
  return d.confidenceLevel ? CONFIDENCE_LABEL[d.confidenceLevel] : "—";
}

function ruleTitle(ruleId: string): string {
  return RULE_TITLES[ruleId as RuleId] ?? ruleId;
}

const MAX_LINES_SHOWN = 40;

function lineList(violations: Violation[]): string {
  const lines = [...new Set(violations.map((v) => v.startLine))].sort((a, b) => a - b);
  if (lines.length <= MAX_LINES_SHOWN) return lines.join(", ");
  return `${lines.slice(0, MAX_LINES_SHOWN).join(", ")} … (+${lines.length - MAX_LINES_SHOWN} more)`;
}

function developerLines(d: Developer, indent = "  "): string[] {
  const b = d.breakdown;
  const out: string[] = [];
  out.push(`${indent}Clean Code Score: ${scoreText(d.cleanCodeScore)}`);
  if (d.cleanCodeScore !== null) out.push(`${indent}  ${subScores(d)}`);
  out.push(`${indent}Analyzed Lines: ${num(d.analyzedLines ?? d.attributedCodeLines)}`);
  out.push(`${indent}Confidence: ${confidenceText(d)}${d.rankable === false ? " (not ranked — insufficient data)" : ""}`);
  out.push(`${indent}Contribution: ${pct(d.contributionPercent)}`);
  if (b) {
    out.push(`${indent}New Violations: ${b.introduced}`);
    out.push(`${indent}Fixed Violations: ${b.fixed}`);
    out.push(`${indent}Existing Violations: ${b.existing} (informational)`);
    out.push(`${indent}Unattributed Violations: ${b.unattributed} (informational)`);
    out.push(`${indent}Weighted Violations: ${b.introducedWeighted}`);
    out.push(`${indent}Net Quality Impact: ${b.netQualityImpact > 0 ? "+" : ""}${b.netQualityImpact}`);
  }
  out.push(`${indent}Violation Density: ${(d.violationDensity ?? 0).toFixed(2)} / KLOC`);
  out.push(`${indent}Active days: ${d.activeDays}`);
  return out;
}

/** Human-readable report. */
export function formatReport(report: ProjectReport, opts: { showViolations?: boolean } = {}): string {
  const out: string[] = [];
  out.push(`Developers: ${report.developerCount}`);
  out.push(`Analyzed files: ${report.analyzedFiles}`);
  out.push(`Analyzed commits: ${report.analyzedCommits ?? 0}`);
  out.push(`Total violations: ${report.totalViolations}`);
  out.push(`Unattributed: ${report.unattributedViolations}`);

  const ranked = report.developers.filter((d) => d.rankable !== false).sort(byScore);
  const unranked = report.developers.filter((d) => d.rankable === false).sort(byScore);

  for (const d of ranked) {
    out.push("");
    out.push(d.displayName);
    out.push(...developerLines(d));
  }

  if (unranked.length) {
    out.push("");
    out.push("Not ranked (insufficient analysed code)");
    for (const d of unranked) {
      out.push("");
      out.push(`  ${d.displayName}`);
      out.push(...developerLines(d, "    "));
    }
  }

  if (opts.showViolations && report.violations.length > 0) {
    out.push("");
    out.push("Violations");
    const byDev = new Map<string, string>(report.developers.map((d) => [d.id, d.displayName]));
    for (const v of [...report.violations].sort(
      (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
    )) {
      const who = v.developerId ? byDev.get(v.developerId) ?? v.developerId : v.status ?? "unattributed";
      out.push(
        `  [${v.severity}] ${ruleTitle(v.ruleId)} — ${v.filePath}:${v.startLine} (${v.status ?? "?"}${
          v.confidence ? `/${v.confidence}` : ""
        }; ${who})`
      );
    }
  }

  return out.join("\n");
}

/** Full English report in Markdown. */
export function formatMarkdown(report: ProjectReport): string {
  const out: string[] = [];
  const devName = new Map<string, string>(report.developers.map((d) => [d.id, d.displayName]));

  out.push("# Clean Code Report");
  out.push("");
  out.push("| | |");
  out.push("|---|---|");
  out.push(`| Generated | ${report.generatedAt} |`);
  out.push(`| Engine | ${report.engine ?? "commit-diff"} |`);
  out.push(`| Analyzed files | ${num(report.analyzedFiles)} |`);
  out.push(`| Analyzed commits | ${num(report.analyzedCommits ?? 0)} |`);
  out.push(`| Total violations | ${num(report.totalViolations)} |`);
  out.push(`| Unattributed | ${num(report.unattributedViolations)} |`);
  out.push(`| Developers | ${report.developerCount} |`);
  out.push("");
  out.push("**Clean Code Score** — each developer is scored on the density of the");
  out.push("violations *they introduced* per 1,000 lines *they wrote*, with Bayesian");
  out.push("shrinkage toward the project mean:");
  out.push("");
  out.push("```");
  out.push("adjustedDensity(cat) = (weighted(cat) + projectDensity(cat) · 1) / (analyzedKLOC + 1)");
  out.push("categoryScore(cat)   = 100 · e^(−adjustedDensity(cat) / scale(cat))   scale: dup 15, structure 45, hygiene 38");
  out.push("CleanCodeScore       = dup·0.30 + structure·0.45 + hygiene·0.25");
  out.push("```");
  out.push("");
  out.push("Severity weights: critical ×8, high ×5, medium ×3, low ×1. Only violations");
  out.push("`introduced` with `high`/`medium` confidence affect a score. `existing`,");
  out.push("`excluded` and `unattributed` violations are informational only.");
  out.push("Clean Code Score (0–100) is a quality signal, not a contribution share.");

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

  const statusCount: Record<string, number> = {};
  for (const v of report.violations) {
    const k = v.status ?? "unknown";
    statusCount[k] = (statusCount[k] ?? 0) + 1;
  }
  out.push("");
  out.push("## Attribution status");
  out.push("");
  out.push("| Status | Count |");
  out.push("|---|--:|");
  for (const [k, n] of Object.entries(statusCount)) out.push(`| ${k} | ${n} |`);

  out.push("");
  out.push("## Developers");
  const sorted = [...report.developers].sort(byScore);
  for (const d of sorted) {
    const b = d.breakdown;
    out.push("");
    out.push(`### ${d.displayName}${d.rankable === false ? " _(not ranked)_" : ""}`);
    out.push("");
    out.push(`Clean Code Score: ${scoreText(d.cleanCodeScore)} · Analyzed Lines: ${num(d.analyzedLines ?? d.attributedCodeLines)} · Confidence: ${confidenceText(d)}`);
    out.push("");
    out.push("| Metric | Value |");
    out.push("|---|--:|");
    if (d.cleanCodeScore !== null) {
      const sc = d.scoreByCategory;
      out.push(`| — duplication | ${sc.duplication.subScore} (${sc.duplication.density.toFixed(2)} / KLOC) |`);
      out.push(`| — structure | ${sc.structure.subScore} (${sc.structure.density.toFixed(2)} / KLOC) |`);
      out.push(`| — hygiene | ${sc.hygiene.subScore} (${sc.hygiene.density.toFixed(2)} / KLOC) |`);
    }
    out.push(`| Contribution | ${pct(d.contributionPercent)} |`);
    out.push(`| New violations | ${b?.introduced ?? 0} |`);
    out.push(`| Fixed violations | ${b?.fixed ?? 0} |`);
    out.push(`| Existing violations (info) | ${b?.existing ?? 0} |`);
    out.push(`| Unattributed violations (info) | ${b?.unattributed ?? 0} |`);
    out.push(`| Weighted violations | ${b?.introducedWeighted ?? 0} |`);
    out.push(`| Net Quality Impact | ${b ? (b.netQualityImpact > 0 ? "+" : "") + b.netQualityImpact : 0} |`);
    out.push(`| Violation density | ${(d.violationDensity ?? 0).toFixed(2)} / KLOC |`);
    out.push(`| Emails | ${d.emails.join(", ")} |`);
    out.push(`| Active days | ${d.activeDays} |`);
    out.push(`| First contribution | ${d.firstContribution.slice(0, 10)} |`);
    out.push(`| Last contribution | ${d.lastContribution.slice(0, 10)} |`);
  }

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

  out.push("");
  out.push("## All violations");
  out.push("");
  out.push("| Severity | Rule | File:Line | Status | Confidence | Introduced by | Message |");
  out.push("|---|---|---|---|---|---|---|");
  for (const v of [...report.violations].sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.filePath.localeCompare(b.filePath) ||
      a.startLine - b.startLine
  )) {
    const who = v.introducedBy ? devName.get(v.introducedBy) ?? v.introducedBy : "—";
    out.push(
      `| ${v.severity} | ${ruleTitle(v.ruleId)} | \`${v.filePath}:${v.startLine}\` | ${v.status ?? "?"} | ${
        v.confidence ?? "—"
      } | ${who} | ${v.message} |`
    );
  }

  return out.join("\n") + "\n";
}

/** True when any violation is at or above `threshold` severity. */
export function hasFailingSeverity(report: ProjectReport, threshold: Severity): boolean {
  const limit = SEVERITY_ORDER[threshold];
  return report.violations.some((v) => SEVERITY_ORDER[v.severity] <= limit);
}
