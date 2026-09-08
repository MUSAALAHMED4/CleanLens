import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export interface RawCommit {
  authorName: string;
  authorEmail: string;
  authorDate: string; // ISO 8601
}

export class GitService {
  constructor(private readonly cwd: string) {}

  async isRepository(): Promise<boolean> {
    try {
      const { stdout } = await run("git", ["rev-parse", "--is-inside-work-tree"], { cwd: this.cwd });
      return stdout.trim() === "true";
    } catch {
      return false;
    }
  }

  async hasCommits(): Promise<boolean> {
    try {
      await run("git", ["rev-parse", "HEAD"], { cwd: this.cwd });
      return true;
    } catch {
      return false;
    }
  }

  async listCommits(): Promise<RawCommit[]> {
    const { stdout } = await run(
      "git",
      ["log", "--no-merges", "--format=%aN|%aE|%aI"],
      { cwd: this.cwd, maxBuffer: 64 * 1024 * 1024 }
    );
    return stdout
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [authorName, authorEmail, authorDate] = line.split("|");
        return { authorName, authorEmail, authorDate };
      });
  }
}
