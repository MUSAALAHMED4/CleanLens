import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDeveloperScore } from "../src/scoring/cleanCodeScore";
import {
  confidenceLevel,
  resolveScoring,
  CATEGORY_WEIGHT,
} from "../src/scoring/scoringConfig";
import { fingerprintFor } from "../src/attribution/fingerprint";

const zero = { duplication: 0, structure: 0, hygiene: 0 };
const prior = { duplicationDensity: 4, structureDensity: 8, hygieneDensity: 6 };

test("no analysed lines → score is null, not 100", () => {
  const s = computeDeveloperScore({ analyzedLines: 0, weightedByCategory: zero });
  assert.equal(s.score, null);
  assert.equal(s.scoreExact, null);
});

test("a tiny clean sample is shrunk below a large clean one", () => {
  const tiny = computeDeveloperScore({ analyzedLines: 150, weightedByCategory: zero, prior });
  const large = computeDeveloperScore({ analyzedLines: 25000, weightedByCategory: zero, prior });
  assert.ok(tiny.score !== null && large.score !== null);
  assert.ok(tiny.score! < 90, `tiny sample should not reach ~100, got ${tiny.score}`);
  assert.ok(large.score! > 92, `large clean sample keeps its number, got ${large.score}`);
  assert.ok(tiny.score! < large.score!);
});

test("a large, clean, high-volume contributor is not punished by raw counts", () => {
  // 40 KLOC, 60 weighted structure points ≈ 1.5/KLOC — should still score well.
  const dev = computeDeveloperScore({
    analyzedLines: 40000,
    weightedByCategory: { duplication: 0, structure: 60, hygiene: 20 },
    prior,
  });
  assert.ok(dev.score !== null && dev.score > 70, `got ${dev.score}`);
});

test("debt pulls one category down independently", () => {
  const dev = computeDeveloperScore({
    analyzedLines: 4000,
    weightedByCategory: { duplication: 120, structure: 0, hygiene: 0 },
  });
  assert.ok(dev.duplication.subScore < 30);
  assert.equal(dev.structure.subScore, 100);
  assert.equal(dev.hygiene.subScore, 100);
});

test("scores always land within 0..100", () => {
  for (const w of [0, 10, 1000, 100000]) {
    const dev = computeDeveloperScore({
      analyzedLines: 500,
      weightedByCategory: { duplication: w, structure: w, hygiene: w },
      prior,
    });
    assert.ok(dev.score === null || (dev.score >= 0 && dev.score <= 100));
  }
});

test("no division by zero when the whole project is clean", () => {
  const dev = computeDeveloperScore({
    analyzedLines: 2000,
    weightedByCategory: zero,
    prior: { duplicationDensity: 0, structureDensity: 0, hygieneDensity: 0 },
  });
  assert.equal(dev.score, 100);
});

test("category weights are 0.30 / 0.45 / 0.25", () => {
  assert.equal(CATEGORY_WEIGHT.duplication, 0.3);
  assert.equal(CATEGORY_WEIGHT.structure, 0.45);
  assert.equal(CATEGORY_WEIGHT.hygiene, 0.25);
});

test("confidence levels follow the analysed-line thresholds", () => {
  assert.equal(confidenceLevel(299), "insufficient");
  assert.equal(confidenceLevel(300), "provisional");
  assert.equal(confidenceLevel(1000), "reliable");
  assert.equal(confidenceLevel(5000), "highly_reliable");
});

test("minLinesForRanking is configurable, default 1000", () => {
  assert.equal(resolveScoring().minLinesForRanking, 1000);
  assert.equal(resolveScoring({ minLinesForRanking: 250 }).minLinesForRanking, 250);
});

test("fingerprint is stable across line shifts but changes with the symbol", () => {
  const base = { ruleId: "maxComplexity", filePath: "src/a.ts", symbolName: "load", startLine: 3, endLine: 3 };
  const src1 = ["", "", "  return doWork(x)", ""];
  const src2 = ["// header", "", "", "", "  return doWork(x)", ""];
  assert.equal(
    fingerprintFor(base, src1),
    fingerprintFor({ ...base, startLine: 5, endLine: 5 }, src2)
  );
  assert.notEqual(
    fingerprintFor(base, src1),
    fingerprintFor({ ...base, symbolName: "save" }, src1)
  );
});
