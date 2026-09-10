import { test } from "node:test";
import assert from "node:assert/strict";
import { formatReport, formatMarkdown, hasFailingSeverity } from "../src/cli/format";
import type { Developer, ProjectReport } from "../src/types";

const MUSA: Developer = {
  id: "dev-1",
  displayName: "Musa",
  emails: ["m@x.com"],
  cleanCodeScore: 73,
  scoreExact: 73.2,
  scoreByCategory: {
    duplication: { density: 0.02, subScore: 88 },
    structure: { density: 4, subScore: 72 },
    hygiene: { density: 1.5, subScore: 78 },
  },
  violationCount: 1,
  weightedViolationPoints: 5,
  attributedCodeLines: 3140,
  analyzedLines: 3140,
  violationDensity: 1.59,
  confidenceLevel: "reliable",
  rankable: true,
  contributionPercent: 0.42,
  breakdown: {
    introduced: 1,
    existing: 4,
    fixed: 2,
    excluded: 0,
    unattributed: 1,
    introducedWeighted: 5,
    fixedWeighted: 8,
    netQualityImpact: -3,
  },
  activeDays: 24,
  firstContribution: "2026-01-10T09:00:00Z",
  lastContribution: "2026-09-07T18:00:00Z",
};

const REPORT: ProjectReport = {
  schemaVersion: 2,
  generatedAt: "2026-09-08T10:00:00Z",
  engine: "commit-diff",
  developerCount: 1,
  totalViolations: 2,
  unattributedViolations: 1,
  analyzedFiles: 10,
  analyzedCommits: 30,
  developers: [MUSA],
  violations: [
    { id: "a", ruleId: "maxComplexity", message: "", severity: "high", filePath: "a.ts", startLine: 42, developerId: "dev-1", introducedBy: "dev-1", status: "introduced", confidence: "high", source: "internal" },
    { id: "b", ruleId: "forbidDebugStatements", message: "", severity: "low", filePath: "b.ts", startLine: 3, status: "existing", confidence: "low", source: "internal" },
  ],
};

test("formatReport renders the header and a developer block", () => {
  const text = formatReport(REPORT);
  assert.match(text, /Developers: 1/);
  assert.match(text, /Analyzed commits: 30/);
  assert.match(text, /Musa/);
  assert.match(text, /Clean Code Score: 73\/100/);
  assert.match(text, /duplication 88 · structure 72 · hygiene 78/);
  assert.match(text, /Analyzed Lines: 3,140/);
  assert.match(text, /Confidence: Reliable/);
  assert.match(text, /Contribution: 42%/);
  assert.match(text, /New Violations: 1/);
  assert.match(text, /Fixed Violations: 2/);
  assert.match(text, /Net Quality Impact: -3/);
});

test("formatReport shows a not-ranked section for weak developers", () => {
  const weak: Developer = {
    ...MUSA,
    id: "dev-2",
    displayName: "Lina",
    cleanCodeScore: 91,
    rankable: false,
    confidenceLevel: "insufficient",
    analyzedLines: 120,
    contributionPercent: 0.02,
  };
  const text = formatReport({ ...REPORT, developerCount: 2, developers: [MUSA, weak] });
  assert.match(text, /Not ranked \(insufficient analysed code\)/);
  assert.match(text, /Lina/);
});

test("formatReport --violations lists rows with status and confidence", () => {
  const text = formatReport(REPORT, { showViolations: true });
  assert.match(text, /\[high] High complexity — a\.ts:42 \(introduced\/high; Musa\)/);
  assert.match(text, /\[low] Debug statement — b\.ts:3 \(existing\/low; existing\)/);
});

test("formatMarkdown renders English tables incl. per-file line numbers", () => {
  const md = formatMarkdown({
    ...REPORT,
    violations: [
      ...REPORT.violations,
      { id: "c", ruleId: "maxComplexity", message: "", severity: "medium", filePath: "a.ts", startLine: 10, developerId: "dev-1", introducedBy: "dev-1", status: "introduced", confidence: "medium", source: "internal" },
    ],
  });
  assert.match(md, /^# Clean Code Report/);
  assert.match(md, /## Severity breakdown/);
  assert.match(md, /## Attribution status/);
  assert.match(md, /## Files with violations/);
  assert.match(md, /\| `a\.ts` \| 2 \| .* \| 10, 42 \|/);
  assert.match(md, /## Developers/);
  assert.match(md, /Clean Code Score: 73\/100 · Analyzed Lines: 3,140 · Confidence: Reliable/);
});

test("hasFailingSeverity", () => {
  assert.equal(hasFailingSeverity(REPORT, "high"), true);
  assert.equal(hasFailingSeverity(REPORT, "critical"), false);
  assert.equal(hasFailingSeverity(REPORT, "low"), true);
});
