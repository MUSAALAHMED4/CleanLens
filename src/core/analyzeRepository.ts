import { GitService } from "../git/gitService";
import { aggregateContributors, toDevelopers } from "../git/contributors";
import { loadConfig } from "../configuration/configLoader";
import type { CleanCodeConfig } from "../configuration/types";
import { analyzeProject } from "../analyzers/runAnalyzers";
import { attributeReport } from "../attribution/attributeReport";
import type { ProjectReport } from "../types";

export class AnalysisError extends Error {}

export interface AnalyzeStage {
  stage: "git" | "config" | "scan" | "blame";
  message: string;
  done?: number;
  total?: number;
}

export interface AnalyzeOptions {
  /** Explicit config; when omitted it is loaded from the repository. */
  config?: CleanCodeConfig;
  onStage?: (s: AnalyzeStage) => void;
  onWarning?: (message: string) => void;
}

/**
 * Runs the full pipeline (Git checks → config → developers → scan → blame attribution)
 * and returns the report. Shared by the VS Code extension and the CLI.
 * Throws AnalysisError for expected failures (not a repo, no commits, invalid config).
 */
export async function analyzeRepository(
  root: string,
  opts: AnalyzeOptions = {}
): Promise<ProjectReport> {
  const git = new GitService(root);
  if (!(await git.isRepository())) {
    throw new AnalysisError("This project is not a Git repository.");
  }
  if (!(await git.hasCommits())) {
    throw new AnalysisError("The repository has no commits.");
  }

  let config = opts.config;
  if (!config) {
    opts.onStage?.({ stage: "config", message: "Reading rules" });
    try {
      const loaded = await loadConfig(root);
      loaded.warnings.forEach((w) => opts.onWarning?.(w));
      config = loaded.config;
    } catch (err) {
      throw new AnalysisError((err as Error).message);
    }
  }

  opts.onStage?.({ stage: "git", message: "Reading Git history" });
  const commits = await git.listCommits();
  const developers = toDevelopers(aggregateContributors(commits));

  opts.onStage?.({ stage: "scan", message: "Scanning code files" });
  const { violations, analyzedFiles, files } = await analyzeProject(root, config, (done, total) =>
    opts.onStage?.({ stage: "scan", message: "Scanning files", done, total })
  );

  const report: ProjectReport = {
    generatedAt: new Date().toISOString(),
    developerCount: developers.length,
    totalViolations: violations.length,
    unattributedViolations: 0,
    analyzedFiles,
    developers,
    violations,
  };

  opts.onStage?.({ stage: "blame", message: "Attributing violations (git blame)" });
  await attributeReport(root, report, files, (done, total) =>
    opts.onStage?.({ stage: "blame", message: "git blame", done, total })
  );

  return report;
}
