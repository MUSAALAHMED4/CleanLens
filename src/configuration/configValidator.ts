import type { CleanCodeConfig, RuleConfig, RuleId } from "./types";
import { RULE_IDS } from "./types";
import type { Severity } from "../types";

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];
const KNOWN_RULES = new Set<string>(RULE_IDS);

export type ValidationResult =
  | { ok: true; config: CleanCodeConfig }
  | { ok: false; errors: string[] };

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function validateConfig(raw: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isObject(raw)) {
    return { ok: false, errors: ["The root must be a JSON object."] };
  }

  if (raw.version !== 1) {
    errors.push('The "version" field must equal 1.');
  }

  if (!isObject(raw.rules)) {
    errors.push('The "rules" field must be an object.');
  } else {
    for (const [name, value] of Object.entries(raw.rules)) {
      if (!KNOWN_RULES.has(name)) {
        errors.push(`Unknown rule: "${name}". Supported rules: ${RULE_IDS.join(", ")}.`);
        continue;
      }
      if (!isObject(value)) {
        errors.push(`Rule "${name}" must be an object.`);
        continue;
      }
      if (typeof value.enabled !== "boolean") {
        errors.push(`Rule "${name}": "enabled" must be a boolean.`);
      }
      if (!SEVERITIES.includes(value.severity as Severity)) {
        errors.push(`Rule "${name}": "severity" must be one of ${SEVERITIES.join(" | ")}.`);
      }
      if (value.limit !== undefined && (typeof value.limit !== "number" || value.limit <= 0)) {
        errors.push(`Rule "${name}": "limit" must be a positive number.`);
      }
      if (value.options !== undefined) {
        if (!isObject(value.options)) {
          errors.push(`Rule "${name}": "options" must be an object.`);
        } else {
          for (const [k, v] of Object.entries(value.options)) {
            if (typeof v !== "number" && typeof v !== "boolean") {
              errors.push(`Rule "${name}": option "${k}" must be a number or boolean.`);
            }
          }
        }
      }
    }
  }

  if (
    raw.exclude !== undefined &&
    !(Array.isArray(raw.exclude) && raw.exclude.every((e) => typeof e === "string"))
  ) {
    errors.push('The "exclude" field must be an array of strings.');
  }

  for (const flag of ["excludeGenerated", "excludeMigrations", "excludeLockFiles", "mergeSameNameAuthors"] as const) {
    if (raw[flag] !== undefined && typeof raw[flag] !== "boolean") {
      errors.push(`The "${flag}" field must be a boolean.`);
    }
  }
  if (raw.developers !== undefined) {
    const ok =
      Array.isArray(raw.developers) &&
      raw.developers.every(
        (d) =>
          isObject(d) &&
          typeof d.displayName === "string" &&
          Array.isArray(d.emails) &&
          d.emails.every((e) => typeof e === "string")
      );
    if (!ok) {
      errors.push('The "developers" field must be an array of { displayName: string, emails: string[] }.');
    }
  }
  if (raw.scoring !== undefined && !isObject(raw.scoring)) {
    errors.push('The "scoring" field must be an object.');
  }
  if (raw.analysis !== undefined && !isObject(raw.analysis)) {
    errors.push('The "analysis" field must be an object.');
  } else if (isObject(raw.analysis)) {
    const mc = raw.analysis.maxCommits;
    if (mc !== undefined && (typeof mc !== "number" || mc < 0)) {
      errors.push('"analysis.maxCommits" must be a non-negative number.');
    }
    if (raw.analysis.since !== undefined && typeof raw.analysis.since !== "string") {
      errors.push('"analysis.since" must be a string.');
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    config: {
      version: 1,
      rules: raw.rules as Record<RuleId, RuleConfig>,
      exclude: (raw.exclude as string[] | undefined) ?? [],
      excludeGenerated: raw.excludeGenerated as boolean | undefined,
      excludeMigrations: raw.excludeMigrations as boolean | undefined,
      excludeLockFiles: raw.excludeLockFiles as boolean | undefined,
      mergeSameNameAuthors: raw.mergeSameNameAuthors as boolean | undefined,
      scoring: raw.scoring as CleanCodeConfig["scoring"],
      analysis: raw.analysis as CleanCodeConfig["analysis"],
      developers: raw.developers as CleanCodeConfig["developers"],
    },
  };
}
