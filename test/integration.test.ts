import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { analyzeRepository } from "../src/core/analyzeRepository";
import { buildPreset } from "../src/configuration/presets";
import type { ProjectReport } from "../src/types";

let clock = Date.parse("2026-02-01T10:00:00Z");

// An empty real file to isolate git from the machine's config. `os.devNull`
// (`\\.\nul` on Windows) is rejected by recent git as a config path.
const EMPTY_GITCONFIG = path.join(mkdtempSync(path.join(tmpdir(), "cleanlens-gitcfg-")), "config");
writeFileSync(EMPTY_GITCONFIG, "");

function git(cwd: string, args: string[], author?: { name: string; email: string }): void {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    GIT_CONFIG_GLOBAL: EMPTY_GITCONFIG,
    GIT_CONFIG_SYSTEM: EMPTY_GITCONFIG,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
  };
  if (author) {
    const iso = new Date((clock += 60_000)).toISOString();
    Object.assign(env, {
      GIT_AUTHOR_NAME: author.name,
      GIT_AUTHOR_EMAIL: author.email,
      GIT_COMMITTER_NAME: author.name,
      GIT_COMMITTER_EMAIL: author.email,
      GIT_AUTHOR_DATE: iso,
      GIT_COMMITTER_DATE: iso,
    });
  }
  execFileSync("git", args, { cwd, env, stdio: "pipe" });
}

function commit(dir: string, files: Record<string, string | null>, author: { name: string; email: string }, msg = "change"): void {
  for (const [rel, body] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    if (body === null) {
      rmSync(abs, { force: true });
    } else {
      mkdirSync(path.dirname(abs), { recursive: true });
      writeFileSync(abs, body);
    }
  }
  git(dir, ["add", "-A"], author);
  git(dir, ["commit", "-m", msg], author);
}

function newRepo(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "cleanlens-"));
  git(dir, ["init", "-q", "-b", "main"]);
  return dir;
}

function run(dir: string, extra: Record<string, unknown> = {}): Promise<ProjectReport> {
  return analyzeRepository(dir, {
    config: buildPreset("javascript"),
    cache: false,
    ...extra,
  });
}

const AYA = { name: "Aya", email: "aya@example.com" };
const BILAL = { name: "Bilal", email: "bilal@example.com" };

// Seven parameters: one over the default maxParameters (6), plus a console.log.
const BAD_FN =
  "export function handle(a, b, c, d, e, f, g) {\n" +
  "  console.log(a);\n" +
  "  return a + b + c + d + e + f + g;\n" +
  "}\n";

test("a pre-existing violation is not charged to a later editor of the file", async () => {
  const dir = newRepo();
  try {
    commit(dir, { "src/bad.js": BAD_FN, "src/main.js": "export const v = 1;\n" }, AYA);
    // Bilal touches an unrelated line in the same file.
    commit(dir, { "src/bad.js": BAD_FN + "\nexport const note = 2;\n" }, BILAL);

    const report = await run(dir);
    const aya = report.developers.find((d) => d.emails.includes(AYA.email))!;
    const bilal = report.developers.find((d) => d.emails.includes(BILAL.email))!;

    assert.ok(report.violations.length >= 2);
    for (const v of report.violations.filter((x) => x.filePath === "src/bad.js")) {
      assert.equal(v.status, "introduced");
      assert.equal(v.introducedBy, aya.id, `${v.ruleId} should stay Aya's`);
    }
    assert.equal(bilal.breakdown!.introduced, 0, "Bilal introduced nothing");
    assert.ok(bilal.cleanCodeScore === null || bilal.cleanCodeScore >= 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a violation added in the modified lines is charged to that commit's author", async () => {
  const dir = newRepo();
  try {
    commit(dir, { "src/a.js": "export const x = 1;\n" }, AYA);
    commit(dir, { "src/a.js": "export const x = 1;\n" + BAD_FN }, BILAL);

    const report = await run(dir);
    const bilal = report.developers.find((d) => d.emails.includes(BILAL.email))!;
    const own = report.violations.filter((v) => v.introducedBy === bilal.id);
    assert.ok(own.length >= 2, "Bilal owns the new violations");
    assert.ok(own.some((v) => v.confidence === "high"));
    assert.ok(bilal.breakdown!.introducedWeighted > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a violation that disappears is recorded as fixed for the commit author", async () => {
  const dir = newRepo();
  try {
    commit(dir, { "src/a.js": BAD_FN }, AYA);
    const CLEAN = "export function handle(a, b) {\n  return a + b;\n}\n";
    commit(dir, { "src/a.js": CLEAN }, BILAL);

    const report = await run(dir);
    const bilal = report.developers.find((d) => d.emails.includes(BILAL.email))!;
    assert.ok(bilal.breakdown!.fixed >= 2, `Bilal fixed the smells, got ${bilal.breakdown!.fixed}`);
    assert.ok(bilal.breakdown!.netQualityImpact < 0, "net impact is negative (more fixed than introduced)");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a whitespace-only reformat does not transfer ownership", async () => {
  const dir = newRepo();
  try {
    commit(dir, { "src/a.js": BAD_FN }, AYA);
    // Re-indent every line — content identical ignoring whitespace.
    const reindented = BAD_FN.split("\n").map((l) => (l ? "    " + l : l)).join("\n");
    commit(dir, { "src/a.js": reindented }, BILAL);

    const report = await run(dir);
    const aya = report.developers.find((d) => d.emails.includes(AYA.email))!;
    const bilal = report.developers.find((d) => d.emails.includes(BILAL.email))!;
    for (const v of report.violations) assert.equal(v.introducedBy, aya.id);
    assert.equal(bilal.breakdown!.introduced, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("generated and custom-excluded files are not analysed or attributed", async () => {
  const dir = newRepo();
  try {
    commit(
      dir,
      {
        "src/keep.js": "export const y = 2;\n",
        "src/gen.js": "// @generated\n" + BAD_FN,
        "build/out.js": BAD_FN,
        "src/skip/thing.js": BAD_FN,
      },
      AYA
    );

    const report = await analyzeRepository(dir, {
      config: { ...buildPreset("javascript"), exclude: [...buildPreset("javascript").exclude, "src/skip/**"] },
      cache: false,
    });

    const files = new Set(report.violations.map((v) => v.filePath));
    assert.ok(!files.has("src/gen.js"), "generated header excluded");
    assert.ok(!files.has("build/out.js"), "build/ excluded by default");
    assert.ok(!files.has("src/skip/thing.js"), "custom exclude honoured");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a root commit with no parent is analysed safely and scores stay in 0..100", async () => {
  const dir = newRepo();
  try {
    commit(dir, { "src/a.js": BAD_FN }, AYA); // first commit = root
    const report = await run(dir);
    const aya = report.developers.find((d) => d.emails.includes(AYA.email))!;
    assert.ok(aya.breakdown!.introduced >= 2, "root commit violations attributed");
    for (const d of report.developers) {
      assert.ok(d.cleanCodeScore === null || (d.cleanCodeScore >= 0 && d.cleanCodeScore <= 100));
    }
    assert.equal(report.analyzedCommits, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a tiny clean contributor does not automatically get 100 and is not ranked", async () => {
  const dir = newRepo();
  try {
    // Aya writes a lot of (violating) code — sets the project mean.
    let big = "";
    for (let i = 0; i < 40; i++) big += BAD_FN.replace(/handle/g, `handle${i}`);
    commit(dir, { "src/big.js": big }, AYA);
    // Bilal adds 3 clean lines.
    commit(dir, { "src/tiny.js": "export const a = 1;\nexport const b = 2;\nexport const c = 3;\n" }, BILAL);

    const report = await run(dir);
    const bilal = report.developers.find((d) => d.emails.includes(BILAL.email))!;
    assert.equal(bilal.rankable, false, "below the ranking threshold");
    assert.equal(bilal.confidenceLevel, "insufficient");
    assert.ok(bilal.cleanCodeScore === null || bilal.cleanCodeScore < 100, `got ${bilal.cleanCodeScore}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
