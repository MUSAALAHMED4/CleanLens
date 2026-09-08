import { promises as fs } from "node:fs";
import * as path from "node:path";
import type { CleanCodeConfig } from "./types";
import { CONFIG_FILENAME, LOCAL_CONFIG_FILENAME } from "./types";
import { validateConfig } from "./configValidator";
import { buildPreset } from "./presets";

export interface LoadResult {
  config: CleanCodeConfig;
  source: "project" | "default";
  usedLocalOverride: boolean;
  warnings: string[];
}

async function readJson(file: string): Promise<unknown | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new Error(`Could not read ${path.basename(file)}: ${(err as Error).message}`);
  }
}

/** Merges only the rules from the local file on top of the official rules. */
function mergeLocal(base: CleanCodeConfig, local: Partial<CleanCodeConfig>): CleanCodeConfig {
  const merged = structuredClone(base);
  for (const [key, rule] of Object.entries(local.rules ?? {})) {
    const id = key as keyof typeof merged.rules;
    merged.rules[id] = { ...merged.rules[id], ...rule };
  }
  if (local.exclude) merged.exclude = [...merged.exclude, ...local.exclude];
  return merged;
}

export async function loadConfig(root: string): Promise<LoadResult> {
  const warnings: string[] = [];
  const raw = await readJson(path.join(root, CONFIG_FILENAME));

  let config: CleanCodeConfig;
  let source: LoadResult["source"];
  if (raw === undefined) {
    config = buildPreset("javascript");
    source = "default";
    warnings.push(`No ${CONFIG_FILENAME} found; using default rules.`);
  } else {
    const result = validateConfig(raw);
    if (!result.ok) {
      throw new Error(`${CONFIG_FILENAME} is invalid:\n- ${result.errors.join("\n- ")}`);
    }
    config = result.config;
    source = "project";
  }

  const localRaw = await readJson(path.join(root, LOCAL_CONFIG_FILENAME));
  let usedLocalOverride = false;
  if (localRaw && typeof localRaw === "object") {
    config = mergeLocal(config, localRaw as Partial<CleanCodeConfig>);
    usedLocalOverride = true;
  }

  return { config, source, usedLocalOverride, warnings };
}

export async function writeConfig(root: string, config: CleanCodeConfig): Promise<string> {
  const target = path.join(root, CONFIG_FILENAME);
  try {
    await fs.access(target);
    throw new Error(`${CONFIG_FILENAME} already exists.`);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
  }
  await fs.writeFile(target, JSON.stringify(config, null, 2) + "\n", "utf8");
  return target;
}
