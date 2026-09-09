import { test } from "node:test";
import assert from "node:assert/strict";
import { formatReport, formatMarkdown, hasFailingSeverity } from "../src/cli/format";
import type { ProjectReport } from "../src/types";

const REPORT: ProjectReport = {
  generatedAt: "2026-09-08T10:00:00Z",
  developerCount: 1,
  totalViolations: 2,
  unattributedViolations: 1,
  analyzedFiles: 10,
  developers: [
    {
      id: "dev-1",
      displayName: "Musa",
      emails: ["m@x.com"],
      cleanCodeScore: 73,
      scoreByCategory: {
        duplication: { density: 0.02, subScore: 88 },
        structure: { density: 4, subScore: 72 },
        hygiene: { density: 1.5, subScore: 78 },
      },
      violationCount: 1,
      weightedViolationPoints: 5,
      attributedCodeLines: 3140,
      activeDays: 24,
      firstContribution: "2026-01-10T09:00:00Z",
      lastContribution: "2026-09-07T18:00:00Z",
    },
  ],
  violations: [
    { id: "a", ruleId: "maxComplexity", message: "", severity: "high", filePath: "a.ts", startLine: 42, developerId: "dev-1", source: "internal" },
    { id: "b", ruleId: "forbidDebugStatements", message: "", severity: "low", filePath: "b.ts", startLine: 3, source: "internal" },
  ],
};

test("formatReport renders the header and a developer block", () => {
  const text = formatReport(REPORT);
  assert.match(text, /Developers: 1/);
  assert.match(text, /Unattributed: 1/);
  assert.match(text, /Musa/);
  assert.match(text, /Clean Code score: 73/);
  assert.match(text, /duplication 88 · structure 72 · hygiene 78/);
  assert.match(text, /Attributed lines: 3,140/);
  assert.match(text, /First contribution: 2026-01-10/);
});

test("formatReport --violations lists rows with the developer name", () => {
  const text = formatReport(REPORT, { showViolations: true });
  assert.match(text, /\[high] High complexity — a\.ts:42 \(Musa\)/);
  assert.match(text, /\[low] Debug statement — b\.ts:3 \(unattributed\)/);
});

test("formatMarkdown renders English tables incl. per-file line numbers", () => {
  const md = formatMarkdown({
    ...REPORT,
    violations: [
      ...REPORT.violations,
      { id: "c", ruleId: "maxComplexity", message: "", severity: "medium", filePath: "a.ts", startLine: 10, developerId: "dev-1", source: "internal" },
    ],
  });
  assert.match(md, /^# Clean Code Report/);
  assert.match(md, /## Severity breakdown/);
  assert.match(md, /## Files with violations/);
  // a.ts has violations on lines 10 and 42 — both listed, sorted
  assert.match(md, /\| `a\.ts` \| 2 \| .* \| 10, 42 \|/);
  assert.match(md, /## Developers/);
  assert.match(md, /Clean Code score \| 73 \/ 100/);
});

test("hasFailingSeverity", () => {
  assert.equal(hasFailingSeverity(REPORT, "high"), true);
  assert.equal(hasFailingSeverity(REPORT, "critical"), false);
  assert.equal(hasFailingSeverity(REPORT, "low"), true);
});
