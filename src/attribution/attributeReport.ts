import { BlameService, type FileBlame } from "../git/blameService";
import { SEVERITY_WEIGHT, cleanCodeScore } from "../scoring/cleanCodeScore";
import type { ProjectReport } from "../types";
import { buildIdentityMap, attributeRange, countAttributedLines } from "./ownership";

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

  // Lines attributed per developer
  const attributedLines = countAttributedLines(
    [...blameByFile.values()].filter((b): b is FileBlame => b !== null),
    identities
  );

  // Recompute each developer's metrics
  for (const dev of report.developers) {
    const own = report.violations.filter((v) => v.developerId === dev.id);
    const points = own.reduce((sum, v) => sum + SEVERITY_WEIGHT[v.severity], 0);
    dev.violationCount = own.length;
    dev.weightedViolationPoints = points;
    dev.attributedCodeLines = attributedLines.get(dev.id) ?? 0;
    dev.cleanCodeScore = cleanCodeScore(points, dev.attributedCodeLines);
  }
}
