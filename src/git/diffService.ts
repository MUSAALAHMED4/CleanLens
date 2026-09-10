import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const MAX_BUFFER = 256 * 1024 * 1024;

export type ChangeStatus = "added" | "modified" | "deleted" | "renamed" | "copied";

export interface FileChange {
  status: ChangeStatus;
  /** Path after the change (the current name). */
  path: string;
  /** Path before the change, for renames / copies. */
  oldPath?: string;
}

export interface LineRange {
  start: number;
  end: number;
}

export interface FileLineDelta {
  /** Line ranges present in the "after" revision that the commit added/changed. */
  added: LineRange[];
  /** Line ranges present in the "before" revision that the commit removed/changed. */
  removed: LineRange[];
}

const STATUS_MAP: Record<string, ChangeStatus> = {
  A: "added",
  M: "modified",
  D: "deleted",
  R: "renamed",
  C: "copied",
  T: "modified",
};

export class DiffService {
  private readonly blobCache = new Map<string, string | null>();

  constructor(private readonly cwd: string) {}

  private git(args: string[]): Promise<string> {
    return run("git", args, { cwd: this.cwd, maxBuffer: MAX_BUFFER }).then((r) => r.stdout);
  }

  /** Files changed between two revisions, rename/copy aware. */
  async changedFiles(parent: string, commit: string): Promise<FileChange[]> {
    let stdout: string;
    try {
      stdout = await this.git([
        "diff",
        "--name-status",
        "-M",
        "-C",
        parent,
        commit,
      ]);
    } catch {
      return [];
    }

    const changes: FileChange[] = [];
    for (const line of stdout.split("\n")) {
      if (!line.trim()) continue;
      const parts = line.split("\t");
      const code = parts[0][0];
      const status = STATUS_MAP[code] ?? "modified";
      if (status === "renamed" || status === "copied") {
        changes.push({ status, oldPath: parts[1], path: parts[2] });
      } else {
        changes.push({ status, path: parts[1] });
      }
    }
    return changes;
  }

  /** Added / removed line ranges for one file, ignoring whitespace-only changes. */
  async lineDelta(parent: string, commit: string, file: string, oldFile?: string): Promise<FileLineDelta> {
    let stdout: string;
    try {
      stdout = await this.git([
        "diff",
        "--unified=0",
        "-w",
        "-M",
        "-C",
        parent,
        commit,
        "--",
        ...(oldFile && oldFile !== file ? [oldFile, file] : [file]),
      ]);
    } catch {
      return { added: [], removed: [] };
    }

    const added: LineRange[] = [];
    const removed: LineRange[] = [];
    const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
    for (const line of stdout.split("\n")) {
      const m = hunk.exec(line);
      if (!m) continue;
      const oldStart = Number(m[1]);
      const oldCount = m[2] === undefined ? 1 : Number(m[2]);
      const newStart = Number(m[3]);
      const newCount = m[4] === undefined ? 1 : Number(m[4]);
      if (newCount > 0) added.push({ start: newStart, end: newStart + newCount - 1 });
      if (oldCount > 0) removed.push({ start: oldStart, end: oldStart + oldCount - 1 });
    }
    return { added, removed };
  }

  /** File content at a revision, or null when the path does not exist there. */
  async fileAt(rev: string, file: string): Promise<string | null> {
    const key = `${rev}:${file}`;
    const cached = this.blobCache.get(key);
    if (cached !== undefined) return cached;

    let result: string | null;
    try {
      result = await this.git(["show", `${rev}:${file}`]);
    } catch {
      result = null;
    }
    this.blobCache.set(key, result);
    return result;
  }
}

/** Total number of lines covered by a set of ranges. */
export function rangeLineCount(ranges: LineRange[]): number {
  return ranges.reduce((sum, r) => sum + (r.end - r.start + 1), 0);
}

/** Whether `line` falls inside any of the ranges. */
export function lineInRanges(line: number, ranges: LineRange[]): boolean {
  return ranges.some((r) => line >= r.start && line <= r.end);
}

/** Whether [start,end] overlaps any of the ranges. */
export function spanOverlapsRanges(start: number, end: number, ranges: LineRange[]): boolean {
  return ranges.some((r) => start <= r.end && end >= r.start);
}
