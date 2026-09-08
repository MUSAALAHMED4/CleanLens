import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateContributors } from "../src/git/contributors";
import { cleanCodeScore, weightedPoints } from "../src/scoring/cleanCodeScore";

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

test("Clean Code score is clamped between 0 and 100", () => {
  assert.equal(cleanCodeScore(weightedPoints({ low: 20, medium: 5, high: 2, critical: 0 }), 3000), 85);
  assert.equal(cleanCodeScore(1000, 100), 0);
  assert.equal(cleanCodeScore(0, 0), 100);
});
