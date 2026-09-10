import type { CleanCodeConfig, RuleCategory } from "../configuration/types";
import { RULE_CATEGORY } from "../configuration/types";
import type { AttributionConfidence, AttributionStatus, Severity } from "../types";
import { analyzerFor } from "../analyzers/runAnalyzers";
import { analyzeRevision, type RevisionViolation } from "../analyzers/analyzeRevision";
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

/** How many commits to analyse in parallel (each is mostly `git` I/O). */
const COMMIT_CONCURRENCY = 12;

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
  // Analysis of a blob is content-addressed, so the same file version shared by
  // consecutive commits (as "after" then "before") is only parsed once.
  const blobCache = new Map<string, RevisionViolation[] | null>();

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

  // Compute per-commit contributions with bounded concurrency (the work is
  // mostly `git` I/O), then apply them strictly oldest-first so the origins
  // registry stays correct.
  const contributions = new Array<CommitContribution | undefined>(commits.length);
  let next = 0;
  let done = 0;

  const worker = async (): Promise<void> => {
    for (;;) {
      if (opts.signal?.aborted) return;
      const i = next++;
      if (i >= commits.length) return;
      const commit = commits[i];
      const cached = opts.cache?.get(commit.hash);
      const contrib = cached ?? (await computeCommit(diff, config, commit, opts, blobCache));
      if (!cached) opts.cache?.set(commit.hash, contrib);
      contributions[i] = contrib;
      opts.onProgress?.(++done, commits.length);
    }
  };

  await Promise.all(Array.from({ length: COMMIT_CONCURRENCY }, worker));

  for (let i = 0; i < commits.length; i++) {
    const contrib = contributions[i];
    if (!contrib) {
      aborted = true;
      break;
    }
    applyContribution(commits[i], contrib);
    analyzedCommits += 1;
  }

  return { byDeveloper, origins, analyzedCommits, totalAnalyzedLines, aborted };
}

async function computeCommit(
  diff: DiffService,
  config: CleanCodeConfig,
  commit: DetailedCommit,
  opts: CommitAttributionOptions,
  blobCache: Map<string, RevisionViolation[] | null>
): Promise<CommitContribution> {
  const parent = commit.parents[0] ?? EMPTY_TREE;
  const rootParent = parent === EMPTY_TREE;
  const contrib: CommitContribution = {
    authorEmail: commit.authorEmail,
    authorDate: commit.authorDate,
    analyzedLines: 0,
    introduced: [],
    fixed: [],
    counts: { existing: 0, unattributed: 0 },
  };

  const changes = (await diff.commitChanges(parent, commit.hash)).filter(
    (c) =>
      !c.binary &&
      !!analyzerFor(c.path) &&
      !opts.exclude.matches(c.path) &&
      // whitespace-only edit (under -w): nothing semantic changed
      !(c.status === "modified" && c.added.length === 0 && c.removed.length === 0)
  );
  if (changes.length === 0) return contrib;

  // One `git cat-file --batch` spawn for every blob this commit touches.
  const shas: string[] = [];
  for (const c of changes) {
    if (c.blobBefore) shas.push(c.blobBefore);
    if (c.blobAfter) shas.push(c.blobAfter);
  }
  const blobText = await diff.blobs(shas);

  const analyzeBlob = (sha: string | null, path: string): RevisionViolation[] | null => {
    if (sha === null) return []; // the file does not exist on this side
    const cached = blobCache.get(sha);
    if (cached !== undefined) return cached;
    const res = analyzeRevision(path, blobText.get(sha) ?? null, config);
    blobCache.set(sha, res);
    return res;
  };

  for (const change of changes) {
    const relPath = change.path;
    const beforePath = change.oldPath ?? relPath;

    const afterText = change.blobAfter ? blobText.get(change.blobAfter) ?? null : null;
    const beforeTextForHeader = change.blobBefore ? blobText.get(change.blobBefore) ?? null : null;
    if (
      opts.excludeGenerated &&
      ((afterText && hasGeneratedHeader(afterText)) ||
        (!afterText && beforeTextForHeader && hasGeneratedHeader(beforeTextForHeader)))
    ) {
      continue;
    }

    contrib.analyzedLines += rangeLineCount(change.added);

    const before = analyzeBlob(change.blobBefore, beforePath);
    const after = analyzeBlob(change.blobAfter, relPath);
    const delta = { added: change.added };

    // "No prior version" (a new file, or a root commit) is certainty, not doubt —
    // every line is genuinely added. `before === null` only means real
    // uncertainty when a pre-existing file's parent blob could not be read.
    const isNewFile =
      rootParent ||
      change.status === "added" ||
      change.status === "copied" ||
      change.blobBefore === null;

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
