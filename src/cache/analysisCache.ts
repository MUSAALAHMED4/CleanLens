import { promises as fs } from "node:fs";
import * as path from "node:path";
import { fnv1a } from "../attribution/fingerprint";
import { ENGINE_VERSION } from "../scoring/scoringConfig";

/**
 * Per-commit analysis cache. Keyed by commit hash; the whole store is
 * invalidated when the engine version or the analysis-config hash changes, so
 * a rule / weight / exclude edit forces a clean re-analysis.
 */
export interface CommitCache<T> {
  get(hash: string): T | undefined;
  set(hash: string, value: T): void;
  /** Number of entries served from disk on open (for logging). */
  readonly hydratedCount: number;
  flush(): Promise<void>;
}

interface StoreFile<T> {
  engine: string;
  configHash: string;
  entries: Record<string, T>;
}

export class NullCache<T> implements CommitCache<T> {
  readonly hydratedCount = 0;
  get(): T | undefined {
    return undefined;
  }
  set(): void {}
  async flush(): Promise<void> {}
}

export class FileCommitCache<T> implements CommitCache<T> {
  private entries: Record<string, T> = {};
  private dirty = false;
  hydratedCount = 0;

  private constructor(
    private readonly file: string,
    private readonly configHash: string
  ) {}

  static async open<T>(
    dir: string,
    repoKey: string,
    configHash: string
  ): Promise<FileCommitCache<T>> {
    const file = path.join(dir, `commits-${fnv1a(repoKey)}.json`);
    const cache = new FileCommitCache<T>(file, configHash);
    try {
      const parsed = JSON.parse(await fs.readFile(file, "utf8")) as StoreFile<T>;
      if (parsed.engine === ENGINE_VERSION && parsed.configHash === configHash) {
        cache.entries = parsed.entries ?? {};
        cache.hydratedCount = Object.keys(cache.entries).length;
      }
    } catch {
      // Missing or unreadable / legacy cache → start empty. Never throws.
    }
    return cache;
  }

  get(hash: string): T | undefined {
    return this.entries[hash];
  }

  set(hash: string, value: T): void {
    this.entries[hash] = value;
    this.dirty = true;
  }

  async flush(): Promise<void> {
    if (!this.dirty) return;
    const payload: StoreFile<T> = {
      engine: ENGINE_VERSION,
      configHash: this.configHash,
      entries: this.entries,
    };
    try {
      await fs.mkdir(path.dirname(this.file), { recursive: true });
      await fs.writeFile(this.file, JSON.stringify(payload), "utf8");
      this.dirty = false;
    } catch {
      // A cache we cannot persist is not fatal.
    }
  }
}

/** Hash of everything that, if changed, should invalidate cached results. */
export function analysisConfigHash(parts: {
  rules: unknown;
  exclude: string[];
  scoring: unknown;
}): string {
  return fnv1a(
    JSON.stringify({
      engine: ENGINE_VERSION,
      rules: parts.rules,
      exclude: [...parts.exclude].sort(),
      scoring: parts.scoring ?? null,
    })
  );
}
