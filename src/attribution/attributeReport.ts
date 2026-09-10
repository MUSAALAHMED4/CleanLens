import { promises as fs } from "node:fs";
import * as path from "node:path";
import type { CleanCodeConfig, RuleCategory } from "../configuration/types";
import { RULE_CATEGORY } from "../configuration/types";
import type { ProjectReport } from "../types";
import { buildIdentityMap } from "./ownership";
import { fingerprintFor } from "./fingerprint";
import {
  attributeCommits,
  type CommitContribution,
  type DeveloperAttribution,
} from "./commitAttribution";
import type { ExcludeMatcher } from "../analyzers/glob";
import type { HistoryOptions } from "../git/commitHistory";
import type { CommitCache } from "../cache/analysisCache";
import { computeDeveloperScore, weightedPoints } from "../scoring/cleanCodeScore";
import {
  confidenceLevel,
  severityWeight,
  type ResolvedScoring,
} from "../scoring/scoringConfig";

const CATEGORIES: RuleCategory[] = ["duplication", "structure", "hygiene"];

export interface AttributeContext {
  config: CleanCodeConfig;
  exclude: ExcludeMatcher;
  excludeGenerated: boolean;
  scoring: ResolvedScoring;
  history?: HistoryOptions;
  cache?: CommitCache<CommitContribution>;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

function emptyAttribution(): DeveloperAttribution {
  return {
    analyzedLines: 0,
    introducedWeighted: { duplication: 0, structure: 0, hygiene: 0 },
    fixedWeighted: 0,
    counts: { introduced: 0, introducedScored: 0, fixed: 0, existing: 0, unattributed: 0 },
  };
}

/**
 * Differential attribution: walk the analysed commits, work out which developer
 * actually introduced (or fixed) each violation, then score every developer on
 * the density of the smells they introduced per 1,000 lines they wrote — with
 * Bayesian shrinkage toward the project mean so a tiny sample cannot game it.
 * Mutates `report` in place.
 */
export async function attributeReport(
  root: string,
  report: ProjectReport,
  ctx: AttributeContext
): Promise<void> {
  const identities = buildIdentityMap(report.developers);

  const result = await attributeCommits(root, ctx.config, {
    identities,
    exclude: ctx.exclude,
    excludeGenerated: ctx.excludeGenerated,
    scoring: ctx.scoring,
    history: ctx.history,
    cache: ctx.cache,
    signal: ctx.signal,
    onProgress: ctx.onProgress,
  });

  report.engine = "commit-diff";
  report.schemaVersion = 2;
  report.analyzedCommits = result.analyzedCommits;

  // ---- Merge the HEAD snapshot with the attribution registry ----
  const fileText = new Map<string, string[] | null>();
  const linesOf = async (rel: string): Promise<string[] | null> => {
    if (fileText.has(rel)) return fileText.get(rel)!;
    let value: string[] | null;
    try {
      value = (await fs.readFile(path.join(root, rel), "utf8")).split("\n");
    } catch {
      value = null;
    }
    fileText.set(rel, value);
    return value;
  };

  let unattributed = 0;
  for (const v of report.violations) {
    v.category = v.category ?? RULE_CATEGORY[v.ruleId as keyof typeof RULE_CATEGORY];
    v.weight = v.weight ?? severityWeight(v.severity, ctx.scoring);

    if (ctx.exclude.matches(v.filePath)) {
      v.status = "excluded";
      v.developerId = undefined;
      continue;
    }

    const src = await linesOf(v.filePath);
    if (src === null) {
      v.status = "unattributed";
      v.confidence = "low";
      v.developerId = undefined;
      unattributed += 1;
      continue;
    }

    const fp = fingerprintFor(v, src);
    v.fingerprint = fp;
    const origin = result.origins.get(fp);
    if (origin && origin.status === "introduced") {
      v.status = "introduced";
      v.confidence = origin.confidence;
      v.introducedBy = origin.introducedBy;
      v.introducedCommit = origin.introducedCommit;
      v.introducedAt = origin.introducedAt;
      v.developerId =
        origin.confidence === "high" || origin.confidence === "medium"
          ? origin.introducedBy
          : undefined;
    } else {
      // Present in HEAD but never seen entering an analysed commit: it predates
      // the analysed range. Informational, never charged to anyone.
      v.status = "existing";
      v.confidence = "low";
      v.developerId = undefined;
    }
  }
  report.unattributedViolations = unattributed;

  // ---- Project-wide per-category densities for the shrinkage prior ----
  const projectKLoc = Math.max(result.totalAnalyzedLines, 1) / 1000;
  const projectWeighted = { duplication: 0, structure: 0, hygiene: 0 } as Record<RuleCategory, number>;
  for (const att of result.byDeveloper.values()) {
    for (const c of CATEGORIES) projectWeighted[c] += att.introducedWeighted[c];
  }
  const prior = {
    duplicationDensity: projectWeighted.duplication / projectKLoc,
    structureDensity: projectWeighted.structure / projectKLoc,
    hygieneDensity: projectWeighted.hygiene / projectKLoc,
  };

  // ---- Score every developer ----
  for (const dev of report.developers) {
    const att = result.byDeveloper.get(dev.id) ?? emptyAttribution();
    const analyzedLines = att.analyzedLines;
    const weightedPointsTotal =
      att.introducedWeighted.duplication +
      att.introducedWeighted.structure +
      att.introducedWeighted.hygiene;

    const scored = computeDeveloperScore({
      analyzedLines,
      weightedByCategory: att.introducedWeighted,
      prior,
      scoring: ctx.scoring,
    });

    const netQualityImpact = weightedPointsTotal - att.fixedWeighted;

    dev.cleanCodeScore = scored.score;
    dev.scoreExact = scored.scoreExact;
    dev.scoreByCategory = {
      duplication: scored.duplication,
      structure: scored.structure,
      hygiene: scored.hygiene,
    };
    dev.violationCount = att.counts.introducedScored;
    dev.weightedViolationPoints = weightedPointsTotal;
    dev.attributedCodeLines = analyzedLines;
    dev.analyzedLines = analyzedLines;
    dev.violationDensity =
      analyzedLines > 0 ? weightedPointsTotal / (analyzedLines / 1000) : 0;
    dev.confidenceLevel = confidenceLevel(analyzedLines);
    dev.rankable =
      scored.score !== null && analyzedLines >= ctx.scoring.minLinesForRanking;
    dev.contributionPercent =
      result.totalAnalyzedLines > 0
        ? analyzedLines / result.totalAnalyzedLines
        : 0;
    dev.breakdown = {
      introduced: att.counts.introducedScored,
      existing: att.counts.existing,
      fixed: att.counts.fixed,
      excluded: 0,
      unattributed: att.counts.unattributed,
      introducedWeighted: weightedPointsTotal,
      fixedWeighted: att.fixedWeighted,
      netQualityImpact,
    };
  }
}

/** Kept for callers/tests that still import it. */
export { weightedPoints };
