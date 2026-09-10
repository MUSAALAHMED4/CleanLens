import { GitService } from "../git/gitService";
import { aggregateContributors, toDevelopers } from "../git/contributors";
import { loadConfig } from "../configuration/configLoader";
import type { CleanCodeConfig } from "../configuration/types";
import { analyzeProject } from "../analyzers/runAnalyzers";
import { attributeReport } from "../attribution/attributeReport";
import {
  mergedExcludeGlobs,
  buildExcludeMatcher,
  readRepoAttributes,
} from "../configuration/excludes";
import { resolveScoring } from "../scoring/scoringConfig";
import type { HistoryOptions } from "../git/commitHistory";
import {
  analysisConfigHash,
  FileCommitCache,
  NullCache,
  type CommitCache,
} from "../cache/analysisCache";
import type { CommitContribution } from "../attribution/commitAttribution";
import type { ProjectReport } from "../types";

export class AnalysisError extends Error {}

const DEFAULT_MAX_COMMITS = 500;

export interface AnalyzeStage {
  stage: "git" | "config" | "scan" | "attribute";
  message: string;
  done?: number;
  total?: number;
}

/** Extra settings the VS Code extension layers on top of the on-disk config. */
export type ExtensionSettings = Partial<
  Pick<
    CleanCodeConfig,
    | "exclude"
    | "excludeGenerated"
    | "excludeMigrations"
    | "excludeLockFiles"
    | "mergeSameNameAuthors"
    | "analysis"
    | "scoring"
  >
>;

export interface AnalyzeOptions {
  /** Explicit config; when omitted it is loaded from the repository. */
  config?: CleanCodeConfig;
  /** VS Code settings merged over the config (exclude is concatenated). */
  settings?: ExtensionSettings;
  /** Directory for the per-commit cache. Omit or set cache:false to disable. */
  cacheDir?: string;
  cache?: boolean;
  /** Cancels the commit walk between commits. */
  signal?: AbortSignal;
  onStage?: (s: AnalyzeStage) => void;
  onWarning?: (message: string) => void;
}

function applySettings(config: CleanCodeConfig, settings?: ExtensionSettings): CleanCodeConfig {
  if (!settings) return config;
  return {
    ...config,
    exclude: [...config.exclude, ...(settings.exclude ?? [])],
    excludeGenerated: settings.excludeGenerated ?? config.excludeGenerated,
    excludeMigrations: settings.excludeMigrations ?? config.excludeMigrations,
    excludeLockFiles: settings.excludeLockFiles ?? config.excludeLockFiles,
    mergeSameNameAuthors: settings.mergeSameNameAuthors ?? config.mergeSameNameAuthors,
    analysis: { ...config.analysis, ...settings.analysis },
    scoring: { ...config.scoring, ...settings.scoring },
  };
}

function historyOptions(config: CleanCodeConfig): HistoryOptions {
  const maxCommits = config.analysis?.maxCommits;
  return {
    maxCommits: maxCommits === undefined ? DEFAULT_MAX_COMMITS : maxCommits,
    since: config.analysis?.since,
  };
}

/**
 * Full pipeline: Git checks → config → developers → file scan → differential
 * commit attribution + scoring. Shared by the VS Code extension and the CLI.
 * Throws AnalysisError for expected failures (not a repo, no commits, bad config).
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
  config = applySettings(config, opts.settings);

  const attrs = await readRepoAttributes(root);
  const excludeGlobs = mergedExcludeGlobs(config, attrs);
  const excludeMatcher = buildExcludeMatcher(config, attrs);
  const scoring = resolveScoring(config.scoring);
  const configHash = analysisConfigHash({
    rules: config.rules,
    exclude: excludeGlobs,
    scoring: config.scoring,
  });

  opts.onStage?.({ stage: "git", message: "Reading Git history" });
  const commits = await git.listCommits();
  const developers = toDevelopers(
    aggregateContributors(commits, {
      identities: config.developers,
      mergeSameName: config.mergeSameNameAuthors !== false,
    })
  );

  opts.onStage?.({ stage: "scan", message: "Scanning code files" });
  const { violations, analyzedFiles, files } = await analyzeProject(
    root,
    config,
    excludeGlobs,
    (done, total) => opts.onStage?.({ stage: "scan", message: "Scanning files", done, total })
  );

  const report: ProjectReport = {
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    developerCount: developers.length,
    totalViolations: violations.length,
    unattributedViolations: 0,
    analyzedFiles,
    developers,
    violations,
    engine: "commit-diff",
    analysisConfigHash: configHash,
  };

  const useCache = opts.cache !== false && !!opts.cacheDir;
  let cache: CommitCache<CommitContribution> = new NullCache();
  if (useCache) {
    cache = await FileCommitCache.open<CommitContribution>(opts.cacheDir!, root, configHash);
  }

  opts.onStage?.({ stage: "attribute", message: "Attributing commits" });
  await attributeReport(root, report, {
    config,
    exclude: excludeMatcher,
    excludeGenerated: config.excludeGenerated !== false,
    scoring,
    history: historyOptions(config),
    cache,
    signal: opts.signal,
    onProgress: (done, total) =>
      opts.onStage?.({ stage: "attribute", message: "Analyzing commits", done, total }),
  });

  await cache.flush();
  void files;
  return report;
}
