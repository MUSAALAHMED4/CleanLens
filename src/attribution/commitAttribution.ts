import type { CleanCodeConfig, RuleCategory } from "../configuration/types";
import { RULE_CATEGORY } from "../configuration/types";
import type { AttributionConfidence, AttributionStatus, Severity } from "../types";
import { analyzerFor } from "../analyzers/runAnalyzers";
import { analyzeRevision } from "../analyzers/analyzeRevision";
import { hasGeneratedHeader } from "../configuration/excludes";
import type { ExcludeMatcher } from "../analyzers/glob";
import {
  DiffService,
  lineInRanges,
  rangeLineCount,
  spanOverlapsRanges,
} from "../git/diffService";
import {
  EMPTY_TREE,
  listCommitsDetailed,
  type DetailedCommit,
  type HistoryOptions,
} from "../git/commitHistory";
import { severityWeight, type ResolvedScoring, SCORING_CONFIDENCES } from "../scoring/scoringConfig";
import type { CommitCache } from "../cache/analysisCache";

const ZERO_CATEGORY = (): Record<RuleCategory, number> => ({
  duplication: 0,
  structure: 0,
  hygiene: 0,
});

/** What a single introduced violation contributes; also the cache row shape. */
export interface IntroducedRecord {
  fingerprint: string;
  ruleId: string;
  category: RuleCategory;
  severity: Severity;
  weight: number;
  confidence: AttributionConfidence;
  filePath: string;
  symbolName?: string;
  startLine: number;
  message: string;
}

export interface CommitContribution {
  authorEmail: string;
  authorDate: string;
  analyzedLines: number;
  introduced: IntroducedRecord[];
  /** fingerprints removed by this commit. */
  fixed: { fingerprint: string; weight: number }[];
  counts: { existing: number; unattributed: number };
}

export interface DeveloperAttribution {
  analyzedLines: number;
  introducedWeighted: Record<RuleCategory, number>;
  fixedWeighted: number;
  counts: {
    introduced: number;
    /** introduced with high/medium confidence — the ones that move the score. */
    introducedScored: number;
    fixed: number;
    existing: number;
    unattributed: number;
  };
}

export interface ViolationOrigin {
  introducedBy?: string; // developerId
  introducedCommit: string;
  introducedAt: string;
  confidence: AttributionConfidence;
  status: Extract<AttributionStatus, "introduced" | "fixed">;
}

export interface CommitAttributionResult {
  byDeveloper: Map<string, DeveloperAttribution>;
  /** fingerprint → where it came from (latest state as of the walk). */
  origins: Map<string, ViolationOrigin>;
  analyzedCommits: number;
  totalAnalyzedLines: number;
  aborted: boolean;
}

export interface CommitAttributionOptions {
  identities: Map<string, string>; // email(lowercase) → developerId
  exclude: ExcludeMatcher;
  excludeGenerated: boolean;
  scoring: ResolvedScoring;
  history?: HistoryOptions;
  cache?: CommitCache<CommitContribution>;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

function emptyDev(): DeveloperAttribution {
  return {
    analyzedLines: 0,
    introducedWeighted: ZERO_CATEGORY(),
    fixedWeighted: 0,
    counts: { introduced: 0, introducedScored: 0, fixed: 0, existing: 0, unattributed: 0 },
  };
}

function classifyConfidence(
  startLine: number,
  endLine: number,
  addedRanges: { start: number; end: number }[],
  symbolName: string | undefined
): AttributionConfidence {
  if (lineInRanges(startLine, addedRanges)) return "high";
  if (spanOverlapsRanges(startLine, endLine, addedRanges)) return "high";
  if (symbolName && addedRanges.length > 0) return "medium";
  return "low";
}

/**
 * Walks each analysed commit, compares the file's violations before and after,
 * and attributes only the ones the commit actually introduced (or fixed) to its
 * author. This is what stops the last person to touch a file from inheriting
 * every pre-existing smell in it.
 */
export async function attributeCommits(
  root: string,
  config: CleanCodeConfig,
  opts: CommitAttributionOptions
): Promise<CommitAttributionResult> {
  const diff = new DiffService(root);
  const commits = await listCommitsDetailed(root, opts.history);

  const byDeveloper = new Map<string, DeveloperAttribution>();
  const origins = new Map<string, ViolationOrigin>();
  let analyzedCommits = 0;
  let totalAnalyzedLines = 0;
  let aborted = false;

  const devFor = (email: string): string | undefined =>
    opts.identities.get(email.toLowerCase());

  const applyContribution = (commit: DetailedCommit, contrib: CommitContribution): void => {
    const devId = devFor(contrib.authorEmail);
    totalAnalyzedLines += contrib.analyzedLines;
    if (devId) {
      const agg = byDeveloper.get(devId) ?? emptyDev();
      agg.analyzedLines += contrib.analyzedLines;
      agg.counts.existing += contrib.counts.existing;
      agg.counts.unattributed += contrib.counts.unattributed;
      for (const rec of contrib.introduced) {
        agg.counts.introduced += 1;
        if (SCORING_CONFIDENCES.has(rec.confidence)) {
          agg.counts.introducedScored += 1;
          agg.introducedWeighted[rec.category] += rec.weight;
        }
      }
      for (const fx of contrib.fixed) {
        agg.counts.fixed += 1;
        agg.fixedWeighted += fx.weight;
      }
      byDeveloper.set(devId, agg);
    }
    for (const rec of contrib.introduced) {
      origins.set(rec.fingerprint, {
        introducedBy: devId,
        introducedCommit: commit.hash,
        introducedAt: commit.authorDate,
        confidence: rec.confidence,
        status: "introduced",
      });
    }
    for (const fx of contrib.fixed) {
      const prev = origins.get(fx.fingerprint);
      if (prev) origins.set(fx.fingerprint, { ...prev, status: "fixed" });
    }
  };

  for (let i = 0; i < commits.length; i++) {
    if (opts.signal?.aborted) {
      aborted = true;
      break;
    }
    const commit = commits[i];
    opts.onProgress?.(i + 1, commits.length);

    const cached = opts.cache?.get(commit.hash);
    if (cached) {
      applyContribution(commit, cached);
      analyzedCommits += 1;
      continue;
    }

    const contrib = await computeCommit(diff, config, commit, opts);
    opts.cache?.set(commit.hash, contrib);
    applyContribution(commit, contrib);
    analyzedCommits += 1;
  }

  return { byDeveloper, origins, analyzedCommits, totalAnalyzedLines, aborted };
}

async function computeCommit(
  diff: DiffService,
  config: CleanCodeConfig,
  commit: DetailedCommit,
  opts: CommitAttributionOptions
): Promise<CommitContribution> {
  const parent = commit.parents[0] ?? EMPTY_TREE;
  const contrib: CommitContribution = {
    authorEmail: commit.authorEmail,
    authorDate: commit.authorDate,
    analyzedLines: 0,
    introduced: [],
    fixed: [],
    counts: { existing: 0, unattributed: 0 },
  };

  const rootParent = parent === EMPTY_TREE;
  const changes = await diff.changedFiles(parent, commit.hash);
  for (const change of changes) {
    const relPath = change.path;
    if (!analyzerFor(relPath)) continue;
    if (opts.exclude.matches(relPath)) continue;

    const beforePath = change.oldPath ?? relPath;
    const [beforeText, afterText] = await Promise.all([
      diff.fileAt(parent, beforePath),
      diff.fileAt(commit.hash, relPath),
    ]);

    if (opts.excludeGenerated && ((afterText && hasGeneratedHeader(afterText)) || (!afterText && beforeText && hasGeneratedHeader(beforeText)))) {
      continue;
    }

    const delta = await diff.lineDelta(parent, commit.hash, relPath, change.oldPath);
    contrib.analyzedLines += rangeLineCount(delta.added);

    const before = analyzeRevision(beforePath, beforeText, config);
    const after = analyzeRevision(relPath, afterText, config);

    // "No prior version" (a new file, or a root commit) is certainty, not doubt —
    // every line is genuinely added. `before === null` only means real
    // uncertainty when a pre-existing file's parent blob could not be read.
    const isNewFile = rootParent || change.status === "added" || change.status === "copied";

    // A rename with no content change: treat "before" fingerprints as carried over.
    const beforeByFp = new Map((before ?? []).map((v) => [v.fingerprint, v]));
    const afterByFp = new Map((after ?? []).map((v) => [v.fingerprint, v]));

    if (after === null) {
      // Could not analyse the new revision — every smell there is unattributable.
      contrib.counts.unattributed += beforeByFp.size;
      continue;
    }

    for (const v of afterByFp.values()) {
      if (beforeByFp.has(v.fingerprint)) {
        contrib.counts.existing += 1;
        continue;
      }
      const confidence =
        before === null && !isNewFile
          ? "low"
          : isNewFile
            ? "high"
            : classifyConfidence(
                v.startLine,
                v.endLine ?? v.startLine,
                delta.added,
                v.symbolName
              );
      contrib.introduced.push({
        fingerprint: v.fingerprint,
        ruleId: v.ruleId,
        category: v.category ?? RULE_CATEGORY[v.ruleId as keyof typeof RULE_CATEGORY] ?? "hygiene",
        severity: v.severity,
        weight: v.weight ?? severityWeight(v.severity, opts.scoring),
        confidence,
        filePath: relPath,
        symbolName: v.symbolName,
        startLine: v.startLine,
        message: v.message,
      });
    }

    if (before !== null) {
      for (const v of beforeByFp.values()) {
        if (!afterByFp.has(v.fingerprint)) {
          contrib.fixed.push({
            fingerprint: v.fingerprint,
            weight: v.weight ?? severityWeight(v.severity, opts.scoring),
          });
        }
      }
    }
  }

  return contrib;
}
