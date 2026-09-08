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
    return { ok: false, errors: ["الجذر يجب أن يكون كائن JSON."] };
  }

  if (raw.version !== 1) {
    errors.push('الحقل "version" يجب أن يساوي 1.');
  }

  if (!isObject(raw.rules)) {
    errors.push('الحقل "rules" يجب أن يكون كائناً.');
  } else {
    for (const [name, value] of Object.entries(raw.rules)) {
      if (!KNOWN_RULES.has(name)) {
        errors.push(`قاعدة غير معروفة: "${name}". القواعد المدعومة: ${RULE_IDS.join("، ")}.`);
        continue;
      }
      if (!isObject(value)) {
        errors.push(`القاعدة "${name}" يجب أن تكون كائناً.`);
        continue;
      }
      if (typeof value.enabled !== "boolean") {
        errors.push(`القاعدة "${name}": "enabled" يجب أن يكون boolean.`);
      }
      if (!SEVERITIES.includes(value.severity as Severity)) {
        errors.push(`القاعدة "${name}": "severity" يجب أن تكون إحدى ${SEVERITIES.join(" | ")}.`);
      }
      if (value.limit !== undefined && (typeof value.limit !== "number" || value.limit <= 0)) {
        errors.push(`القاعدة "${name}": "limit" يجب أن يكون رقماً موجباً.`);
      }
      if (value.options !== undefined) {
        if (!isObject(value.options)) {
          errors.push(`القاعدة "${name}": "options" يجب أن يكون كائناً.`);
        } else {
          for (const [k, v] of Object.entries(value.options)) {
            if (typeof v !== "number" && typeof v !== "boolean") {
              errors.push(`القاعدة "${name}": الخيار "${k}" يجب أن يكون رقماً أو boolean.`);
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
    errors.push('الحقل "exclude" يجب أن يكون مصفوفة نصوص.');
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    config: {
      version: 1,
      rules: raw.rules as Record<RuleId, RuleConfig>,
      exclude: (raw.exclude as string[] | undefined) ?? [],
      developers: raw.developers as CleanCodeConfig["developers"],
    },
  };
}
