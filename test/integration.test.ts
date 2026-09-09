import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir, devNull } from "node:os";
import * as path from "node:path";
import { analyzeProject } from "../src/analyzers/runAnalyzers";
import { attributeReport } from "../src/attribution/attributeReport";
import { GitService } from "../src/git/gitService";
import { aggregateContributors, toDevelopers } from "../src/git/contributors";
import { buildPreset } from "../src/configuration/presets";
import type { ProjectReport } from "../src/types";

function git(cwd: string, args: string[], author?: { name: string; email: string }): void {
  const env = { ...process.env, GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_SYSTEM: devNull };
  if (author) {
    Object.assign(env, {
      GIT_AUTHOR_NAME: author.name,
      GIT_AUTHOR_EMAIL: author.email,
      GIT_COMMITTER_NAME: author.name,
      GIT_COMMITTER_EMAIL: author.email,
    });
  }
  execFileSync("git", args, { cwd, env, stdio: "pipe" });
}

function commitFile(dir: string, rel: string, body: string, author: { name: string; email: string }): void {
  const abs = path.join(dir, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, body);
  git(dir, ["add", "-A"], author);
  git(dir, ["commit", "-m", `edit ${rel}`, "--date", "2026-02-01T10:00:00"], author);
}

async function buildReport(root: string): Promise<{ report: ProjectReport; files: string[] }> {
  const commits = await new GitService(root).listCommits();
  const developers = toDevelopers(aggregateContributors(commits));
  const { violations, analyzedFiles, files } = await analyzeProject(root, buildPreset("javascript"));
  const report: ProjectReport = {
    generatedAt: new Date().toISOString(),
    developerCount: developers.length,
    totalViolations: violations.length,
    unattributedViolations: 0,
    analyzedFiles,
    developers,
    violations,
  };
  await attributeReport(root, report, files);
  return { report, files };
}

const AYA = { name: "Aya", email: "aya@example.com" };
const BILAL = { name: "Bilal", email: "bilal@example.com" };

test("integration: two-developer project — attribution, determinism, exclusion", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cct-"));
  try {
    git(dir, ["init", "-q"]);
    git(dir, ["branch", "-m", "main"]);

    // Aya adds a clean file
    commitFile(dir, "src/util.js", "export function add(a, b) {\n  return a + b;\n}\n", AYA);

    // Bilal adds a function with clear violations (console.log + too many params)
    commitFile(
      dir,
      "src/bad.js",
      "export function handle(a, b, c, d, e, f) {\n  console.log(a);\n  return a + b + c + d + e + f;\n}\n",
      BILAL
    );

    // a file that should be excluded
    commitFile(dir, "vendor/huge.min.js", "console.log('x');\n".repeat(3), AYA);

    const { report } = await buildReport(dir);

    // only two developers
    assert.equal(report.developerCount, 2);

    // all violations are in src/bad.js (the excluded file was not analyzed)
    assert.ok(report.violations.length >= 2);
    assert.ok(report.violations.every((v) => v.filePath === "src/bad.js"));

    // all attributed to Bilal
    const bilal = report.developers.find((d) => d.emails.includes("bilal@example.com"))!;
    const aya = report.developers.find((d) => d.emails.includes("aya@example.com"))!;
    assert.equal(bilal.violationCount, report.violations.length);
    assert.equal(aya.violationCount, 0);
    assert.equal(report.unattributedViolations, 0);

    // weighted points = sum of severity weights
    const weights: Record<string, number> = { low: 1, medium: 3, high: 5, critical: 10 };
    const expected = report.violations.reduce((s, v) => s + weights[v.severity], 0);
    assert.equal(bilal.weightedViolationPoints, expected);

    // determinism: re-running gives the same count and scores
    const again = await buildReport(dir);
    assert.equal(again.report.totalViolations, report.totalViolations);
    assert.deepEqual(
      again.report.developers.map((d) => d.cleanCodeScore).sort(),
      report.developers.map((d) => d.cleanCodeScore).sort()
    );

    // no duplicated violation (unique ids)
    const ids = new Set(report.violations.map((v) => v.id));
    assert.equal(ids.size, report.violations.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("integration: a file not tracked in Git shows as Unattributed", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cct-"));
  try {
    git(dir, ["init", "-q"]);
    git(dir, ["branch", "-m", "main"]);
    commitFile(dir, "src/ok.js", "export const x = 1;\n", AYA);

    // a new file not added to Git, containing a violation
    const abs = path.join(dir, "src/untracked.js");
    writeFileSync(abs, "function f(a,b,c,d,e,g){ return a; }\n");

    const { report } = await buildReport(dir);
    const untracked = report.violations.filter((v) => v.filePath === "src/untracked.js");
    assert.ok(untracked.length >= 1);
    assert.ok(untracked.every((v) => v.developerId === undefined));
    assert.equal(report.unattributedViolations, untracked.length);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
