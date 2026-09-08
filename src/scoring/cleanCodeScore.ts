import type { Severity } from "../types";

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  low: 1,
  medium: 3,
  high: 5,
  critical: 10,
};

export function weightedPoints(counts: Record<Severity, number>): number {
  return (Object.keys(SEVERITY_WEIGHT) as Severity[]).reduce(
    (sum, s) => sum + (counts[s] ?? 0) * SEVERITY_WEIGHT[s],
    0
  );
}

/** نسبة Clean Code = 100 - (نقاط المخالفات ÷ الأسطر المنسوبة) × 1000، محصورة بين 0 و100. */
export function cleanCodeScore(points: number, attributedLines: number): number {
  if (attributedLines <= 0) return 100;
  const per1000 = (points / attributedLines) * 1000;
  return Math.max(0, Math.min(100, Math.round(100 - per1000)));
}
