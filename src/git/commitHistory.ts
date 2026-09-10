import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const MAX_BUFFER = 128 * 1024 * 1024;

/** The empty tree object — used as the parent of a root commit. */
export const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

export interface DetailedCommit {
  hash: string;
  /** Parent hashes (0 for a root commit, ≥2 for a merge). */
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: string; // ISO 8601
}

export interface HistoryOptions {
  /** Newest N non-merge commits. 0 / undefined with no `since` → whole history. */
  maxCommits?: number;
  /** Any `git log --since` value. */
  since?: string;
}

const SEP = "\x1f";

/**
 * Non-merge commits in chronological order (oldest first) so the differential
 * engine can walk them forward.
 */
export async function listCommitsDetailed(
  cwd: string,
  opts: HistoryOptions = {}
): Promise<DetailedCommit[]> {
  const args = ["log", "--no-merges", `--format=%H${SEP}%P${SEP}%aN${SEP}%aE${SEP}%aI`];
  if (opts.since) args.push(`--since=${opts.since}`);
  if (opts.maxCommits && opts.maxCommits > 0) args.push(`-n`, String(opts.maxCommits));

  const { stdout } = await run("git", args, { cwd, maxBuffer: MAX_BUFFER });
  const commits = stdout
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash, parents, authorName, authorEmail, authorDate] = line.split(SEP);
      return {
        hash,
        parents: parents ? parents.split(" ").filter(Boolean) : [],
        authorName,
        authorEmail,
        authorDate,
      };
    });
  return commits.reverse();
}
