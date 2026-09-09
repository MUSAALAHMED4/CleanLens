import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateContributors } from "../src/git/contributors";
import { computeDeveloperScore, weightedPoints } from "../src/scoring/cleanCodeScore";

test("counts an active day once per calendar day", () => {
  const [stat] = aggregateContributors([
    { authorName: "Musa", authorEmail: "m@x.com", authorDate: "2026-01-10T09:00:00Z" },
    { authorName: "Musa", authorEmail: "m@x.com", authorDate: "2026-01-10T18:00:00Z" },
    { authorName: "Musa", authorEmail: "m@x.com", authorDate: "2026-01-11T10:00:00Z" },
  ]);
  assert.equal(stat.activeDays, 2);
  assert.equal(stat.firstContribution, "2026-01-10T09:00:00Z");
  assert.equal(stat.lastContribution, "2026-01-11T10:00:00Z");
});

test("merges emails regardless of letter case", () => {
  const stats = aggregateContributors([
    { authorName: "A", authorEmail: "M@X.com", authorDate: "2026-01-10T09:00:00Z" },
    { authorName: "A", authorEmail: "m@x.com", authorDate: "2026-01-12T09:00:00Z" },
  ]);
  assert.equal(stats.length, 1);
});

test("weightedPoints applies severity weights", () => {
  assert.equal(weightedPoints({ low: 20, medium: 5, high: 2, critical: 0 }), 20 + 15 + 10);
});

test("computeDeveloperScore: no surviving code scores null, not 100", () => {
  const s = computeDeveloperScore({ ownedLines: 0, duplicatedLines: 0, structureWeight: 0, hygieneWeight: 0 });
  assert.equal(s.score, null);
});

test("computeDeveloperScore: a tiny clean sample is shrunk toward the project mean, a large one is not", () => {
  const prior = { duplicationRatio: 0.05, structureDensity: 20, hygieneDensity: 12 };

  // 150 owned lines, zero findings — without a prior this is a free 100.
  const tinyRaw = computeDeveloperScore({
    ownedLines: 150, duplicatedLines: 0, structureWeight: 0, hygieneWeight: 0,
  });
  assert.equal(tinyRaw.score, 100);
  const tiny = computeDeveloperScore({
    ownedLines: 150, duplicatedLines: 0, structureWeight: 0, hygieneWeight: 0, prior,
  });
  assert.ok(
    tiny.score !== null && tiny.score < tinyRaw.score - 20,
    `tiny clean sample should be pulled well below its raw 100, got ${tiny.score}`
  );

  // 25 KLOC at the same (zero) rate is barely moved off 100.
  const large = computeDeveloperScore({
    ownedLines: 25000, duplicatedLines: 0, structureWeight: 0, hygieneWeight: 0, prior,
  });
  assert.ok(large.score !== null && large.score > 90, `large clean sample keeps its number, got ${large.score}`);
  assert.ok(tiny.score! < large.score!, "the tiny sample must not outscore the large one");

  // Under the floor: no score at all.
  const tooSmall = computeDeveloperScore({
    ownedLines: 40, duplicatedLines: 0, structureWeight: 0, hygieneWeight: 0, prior,
  });
  assert.equal(tooSmall.score, null);
});

test("computeDeveloperScore: clean code scores near 100, debt pulls each category down independently", () => {
  const clean = computeDeveloperScore({ ownedLines: 5000, duplicatedLines: 0, structureWeight: 0, hygieneWeight: 0 });
  assert.equal(clean.score, 100);

  // 25% duplicated lines, otherwise clean → only the duplication sub-score drops
  const dup = computeDeveloperScore({ ownedLines: 4000, duplicatedLines: 1000, structureWeight: 0, hygieneWeight: 0 });
  assert.ok(dup.duplication.subScore < 30);
  assert.equal(dup.structure.subScore, 100);
  assert.equal(dup.hygiene.subScore, 100);
  assert.ok(dup.score !== null && dup.score > 60 && dup.score < 80);
});
