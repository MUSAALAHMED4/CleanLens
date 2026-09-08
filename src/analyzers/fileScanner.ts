import { promises as fs } from "node:fs";
import * as path from "node:path";
import { ExcludeMatcher } from "./glob";

const ALWAYS_SKIP = new Set([".git", "node_modules", ".hg", ".svn"]);
const MAX_FILE_BYTES = 1_000_000;

export interface ScannedFile {
  absPath: string;
  relPath: string;
}

export async function scanFiles(
  root: string,
  extensions: Set<string>,
  exclude: string[]
): Promise<ScannedFile[]> {
  const matcher = new ExcludeMatcher(exclude);
  const out: ScannedFile[] = [];

  async function walk(dir: string): Promise<void> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).split(path.sep).join("/");
      if (entry.isDirectory()) {
        if (ALWAYS_SKIP.has(entry.name)) continue;
        if (matcher.matches(rel) || matcher.matches(rel + "/")) continue;
        await walk(abs);
      } else if (entry.isFile()) {
        if (!extensions.has(path.extname(entry.name))) continue;
        if (matcher.matches(rel)) continue;
        try {
          const stat = await fs.stat(abs);
          if (stat.size > MAX_FILE_BYTES) continue;
        } catch {
          continue;
        }
        out.push({ absPath: abs, relPath: rel });
      }
    }
  }

  await walk(root);
  return out;
}
