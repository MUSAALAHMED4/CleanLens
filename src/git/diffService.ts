import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const MAX_BUFFER = 512 * 1024 * 1024;
const ZERO_SHA = /^0+$/;

/**
 * `git <args>` with `stdin` piped in, resolving to raw stdout bytes. Uses
 * `execFile` (not `spawn`) so Windows resolves `git` → `git.exe` the same way
 * the rest of the module does.
 */
function gitWithInput(cwd: string, args: string[], input: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      "git",
      args,
      { cwd, maxBuffer: MAX_BUFFER, encoding: "buffer" },
      (err, stdout) => (err ? reject(err) : resolve(stdout as unknown as Buffer))
    );
    child.stdin?.on("error", () => {});
    child.stdin?.end(input);
  });
}

export type ChangeStatus = "added" | "modified" | "deleted" | "renamed" | "copied";

export interface LineRange {
  start: number;
  end: number;
}

export interface CommitFileChange {
  status: ChangeStatus;
  /** Path after the change. */
  path: string;
  /** Path before the change (renames / copies). */
  oldPath?: string;
  /** Blob sha of the "before" revision, or null when the file is new. */
  blobBefore: string | null;
  /** Blob sha of the "after" revision, or null when the file was deleted. */
  blobAfter: string | null;
  /** Line ranges the commit added/changed in the "after" revision. */
  added: LineRange[];
  /** Line ranges the commit removed/changed from the "before" revision. */
  removed: LineRange[];
  binary: boolean;
}

/**
 * All the diff information for a batch of commits, fetched with the fewest
 * possible `git` invocations: one `git diff` per commit for the change list and
 * hunks, and one `git cat-file --batch` per commit for every blob it needs.
 */
export class DiffService {
  constructor(private readonly cwd: string) {}

  private git(args: string[]): Promise<string> {
    return run("git", args, { cwd: this.cwd, maxBuffer: MAX_BUFFER }).then((r) => r.stdout);
  }

  /** One `git diff` spawn → the full change set for a commit, with blob shas and hunks. */
  async commitChanges(parent: string, commit: string): Promise<CommitFileChange[]> {
    let patch: string;
    try {
      patch = await this.git([
        "diff",
        "--no-color",
        "--unified=0",
        "-w",
        "-M",
        "-C",
        "--diff-filter=ACDMRT",
        parent,
        commit,
      ]);
    } catch {
      return [];
    }
    return parsePatch(patch);
  }

  /**
   * Content of several blobs in one `git cat-file --batch` spawn.
   * Keys are the sha strings passed in; a missing blob maps to `null`.
   */
  async blobs(shas: string[]): Promise<Map<string, string | null>> {
    const wanted = [...new Set(shas.filter((s) => s && !ZERO_SHA.test(s)))];
    const out = new Map<string, string | null>();
    if (wanted.length === 0) return out;

    let raw: Buffer | undefined;
    try {
      raw = await gitWithInput(this.cwd, ["cat-file", "--batch"], wanted.join("\n") + "\n");
    } catch {
      raw = undefined;
    }

    if (raw !== undefined) {
      let offset = 0;
      let ok = true;
      for (const sha of wanted) {
        const nl = raw.indexOf(0x0a, offset);
        if (nl === -1) {
          ok = false;
          break;
        }
        const parts = raw.toString("utf8", offset, nl).trim().split(" ");
        offset = nl + 1;
        if (parts[1] === "missing" || parts.length < 3) {
          out.set(sha, null);
          continue;
        }
        const size = Number(parts[2]);
        if (!Number.isFinite(size)) {
          ok = false;
          break;
        }
        out.set(sha, raw.toString("utf8", offset, offset + size));
        offset += size + 1; // content + trailing newline
      }
      if (ok && out.size === wanted.length) return out;
      out.clear();
    }

    // Fallback: fetch each blob individually. Slower, but never wrong.
    await Promise.all(
      wanted.map(async (sha) => {
        try {
          out.set(sha, await this.git(["show", sha]));
        } catch {
          out.set(sha, null);
        }
      })
    );
    return out;
  }

  /** Single blob / `<rev>:<path>` content, or null. Convenience for callers/tests. */
  async fileAt(rev: string, file: string): Promise<string | null> {
    try {
      return await this.git(["show", `${rev}:${file}`]);
    } catch {
      return null;
    }
  }
}

function parsePatch(patch: string): CommitFileChange[] {
  const files: CommitFileChange[] = [];
  let current: CommitFileChange | null = null;
  const push = (): void => {
    if (current) files.push(current);
  };

  for (const line of patch.split(/\r?\n/)) {
    if (line.startsWith("diff --git ")) {
      push();
      current = { status: "modified", path: "", blobBefore: null, blobAfter: null, added: [], removed: [], binary: false };
      const m = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
      if (m) {
        current.oldPath = m[1];
        current.path = m[2];
      }
      continue;
    }
    if (!current) continue;

    if (line.startsWith("new file mode")) current.status = "added";
    else if (line.startsWith("deleted file mode")) current.status = "deleted";
    else if (line.startsWith("rename from ")) {
      current.status = "renamed";
      current.oldPath = line.slice("rename from ".length);
    } else if (line.startsWith("rename to ")) current.path = line.slice("rename to ".length);
    else if (line.startsWith("copy from ")) {
      current.status = "copied";
      current.oldPath = line.slice("copy from ".length);
    } else if (line.startsWith("copy to ")) current.path = line.slice("copy to ".length);
    else if (line.startsWith("index ")) {
      const m = /^index ([0-9a-f]+)\.\.([0-9a-f]+)/.exec(line);
      if (m) {
        current.blobBefore = ZERO_SHA.test(m[1]) ? null : m[1];
        current.blobAfter = ZERO_SHA.test(m[2]) ? null : m[2];
      }
    } else if (line.startsWith("--- ")) {
      if (line === "--- /dev/null") current.blobBefore = null;
      else if (line.startsWith("--- a/")) current.oldPath = line.slice("--- a/".length);
    } else if (line.startsWith("+++ ")) {
      if (line === "+++ /dev/null") current.blobAfter = null;
      else if (line.startsWith("+++ b/")) current.path = line.slice("+++ b/".length);
    } else if (line.startsWith("Binary files ") || line.startsWith("GIT binary patch")) {
      current.binary = true;
    } else {
      const h = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
      if (h) {
        const oldStart = Number(h[1]);
        const oldCount = h[2] === undefined ? 1 : Number(h[2]);
        const newStart = Number(h[3]);
        const newCount = h[4] === undefined ? 1 : Number(h[4]);
        if (newCount > 0) current.added.push({ start: newStart, end: newStart + newCount - 1 });
        if (oldCount > 0) current.removed.push({ start: oldStart, end: oldStart + oldCount - 1 });
      }
    }
  }
  push();

  for (const f of files) {
    if (f.status === "modified" && f.oldPath && f.oldPath !== f.path) f.status = "renamed";
  }
  return files;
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
