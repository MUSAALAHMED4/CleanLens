import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

const ZERO_SHA = "0000000000000000000000000000000000000000";

export interface BlameLine {
  sha: string;
  /** Author email, lowercased, or null when the line is not committed yet. */
  email: string | null;
  name: string | null;
}

export type FileBlame = Map<number, BlameLine>;

export class BlameService {
  private readonly cache = new Map<string, FileBlame | null>();

  constructor(private readonly cwd: string) {}

  /** Returns per-line ownership for the file, or null when it fails (file not tracked in Git). */
  async blameFile(relPath: string): Promise<FileBlame | null> {
    const cached = this.cache.get(relPath);
    if (cached !== undefined) return cached;

    let result: FileBlame | null;
    try {
      const { stdout } = await run(
        "git",
        ["blame", "--line-porcelain", "-w", "-M", "--", relPath],
        { cwd: this.cwd, maxBuffer: 128 * 1024 * 1024 }
      );
      result = parsePorcelain(stdout);
    } catch {
      result = null;
    }
    this.cache.set(relPath, result);
    return result;
  }
}

export function parsePorcelain(stdout: string): FileBlame {
  const map: FileBlame = new Map();
  let sha = "";
  let finalLine = 0;
  let name: string | null = null;
  let email: string | null = null;

  for (const line of stdout.split("\n")) {
    const header = /^([0-9a-f]{40}) \d+ (\d+)(?: \d+)?$/.exec(line);
    if (header) {
      sha = header[1];
      finalLine = Number(header[2]);
      name = null;
      email = null;
      continue;
    }
    if (line.startsWith("author-mail ")) {
      email = line.slice("author-mail ".length).trim().replace(/^<|>$/g, "").toLowerCase() || null;
    } else if (line.startsWith("author ")) {
      name = line.slice("author ".length).trim() || null;
    } else if (line.startsWith("\t")) {
      const uncommitted = sha === ZERO_SHA;
      map.set(finalLine, {
        sha,
        email: uncommitted ? null : email,
        name: uncommitted ? null : name,
      });
    }
  }
  return map;
}
