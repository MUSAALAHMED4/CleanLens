import { BlameService, type FileBlame } from "../git/blameService";
import { SEVERITY_WEIGHT, computeDeveloperScore, type ScorePrior } from "../scoring/cleanCodeScore";
import { RULE_CATEGORY, type RuleId } from "../configuration/types";
import type { ProjectReport, Violation } from "../types";
import { buildIdentityMap, attributeRange, countAttributedLines } from "./ownership";

interface CategoryAggregate {
  structureWeight: number;
  hygieneWeight: number;
  /** "path:line" keys, de-duplicated. */
  duplicatedLines: Set<string>;
}

function aggregateByCategory(violations: Violation[]): CategoryAggregate {
  const agg: CategoryAggregate = { structureWeight: 0, hygieneWeight: 0, duplicatedLines: new Set() };
  for (const v of violations) {
    const category = RULE_CATEGORY[v.ruleId as RuleId];
    if (category === "structure") agg.structureWeight += SEVERITY_WEIGHT[v.severity];
    else if (category === "hygiene") agg.hygieneWeight += SEVERITY_WEIGHT[v.severity];
    else if (category === "duplication") {
      for (let line = v.startLine; line <= (v.endLine ?? v.startLine); line++) {
        agg.duplicatedLines.add(`${v.filePath}:${line}`);
      }
    }
  }
  return agg;
}

/**
 * Attributes every violation to a developer via git blame, then recomputes
 * the violation count, weighted points and Clean Code score for each developer.
 * Mutates `report` in place.
 */
export async function attributeReport(
  root: string,
  report: ProjectReport,
  analyzedFiles: string[],
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const blameService = new BlameService(root);
  const identities = buildIdentityMap(report.developers);

  const blameByFile = new Map<string, FileBlame | null>();
  let done = 0;
  for (const relPath of analyzedFiles) {
    blameByFile.set(relPath, await blameService.blameFile(relPath));
    onProgress?.(++done, analyzedFiles.length);
  }

  // Attribute violations
  let unattributed = 0;
  for (const violation of report.violations) {
    const blame = blameByFile.get(violation.filePath);
    if (!blame) {
      violation.developerId = undefined;
      unattributed++;
      continue;
    }
    const devId = attributeRange(
      blame,
      identities,
      violation.startLine,
      violation.endLine ?? violation.startLine
    );
    violation.developerId = devId;
    if (!devId) unattributed++;
  }
  report.unattributedViolations = unattributed;

  const blames = [...blameByFile.values()].filter((b): b is FileBlame => b !== null);

  // Lines attributed per developer, and the project total (all committed lines).
  const attributedLines = countAttributedLines(blames, identities);
  const totalCommittedLines = blames.reduce(
    (sum, b) => sum + [...b.values()].filter((e) => e.email !== null).length,
    0
  );

  // Project-wide rates each developer's score is shrunk toward, so a tiny clean
  // sample cannot outscore a large honest one on unearned confidence.
  const projectAgg = aggregateByCategory(report.violations);
  const projectKLoc = Math.max(totalCommittedLines, 1) / 1000;
  const prior: ScorePrior = {
    duplicationRatio: Math.min(1, projectAgg.duplicatedLines.size / Math.max(totalCommittedLines, 1)),
    structureDensity: projectAgg.structureWeight / projectKLoc,
    hygieneDensity: projectAgg.hygieneWeight / projectKLoc,
  };

  // Recompute each developer's metrics
  for (const dev of report.developers) {
    const own = report.violations.filter((v) => v.developerId === dev.id);
    const points = own.reduce((sum, v) => sum + SEVERITY_WEIGHT[v.severity], 0);
    const ownedLines = attributedLines.get(dev.id) ?? 0;
    const agg = aggregateByCategory(own);

    const scored = computeDeveloperScore({
      ownedLines,
      duplicatedLines: agg.duplicatedLines.size,
      structureWeight: agg.structureWeight,
      hygieneWeight: agg.hygieneWeight,
      prior,
    });

    dev.violationCount = own.length;
    dev.weightedViolationPoints = points;
    dev.attributedCodeLines = ownedLines;
    dev.cleanCodeScore = scored.score;
    dev.scoreByCategory = {
      duplication: scored.duplication,
      structure: scored.structure,
      hygiene: scored.hygiene,
    };
  }
}
