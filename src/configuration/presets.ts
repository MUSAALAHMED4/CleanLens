import type { CleanCodeConfig } from "./types";

const BASE_RULES: CleanCodeConfig["rules"] = {
  maxFunctionLines: { enabled: true, limit: 40, severity: "medium" },
  maxFileLines: { enabled: true, limit: 400, severity: "medium" },
  maxParameters: { enabled: true, limit: 5, severity: "medium" },
  maxComplexity: { enabled: true, limit: 10, severity: "high" },
  maxNestingDepth: { enabled: true, limit: 4, severity: "high" },
  duplicateCode: { enabled: true, severity: "medium" },
  unusedCode: { enabled: true, severity: "low" },
  unclearNames: { enabled: true, severity: "low" },
  emptyCatchBlocks: { enabled: true, severity: "high" },
  hardcodedSecrets: { enabled: true, severity: "critical" },
  debugStatements: { enabled: true, severity: "low" },
  missingErrorHandling: { enabled: true, severity: "high" },
};

const BASE_EXCLUDE = [
  "node_modules/**",
  ".venv/**",
  "venv/**",
  "migrations/**",
  "dist/**",
  "build/**",
  "coverage/**",
  "staticfiles/**",
  "*.min.js",
  "*.generated.*",
];

export type PresetName = "javascript" | "react" | "python" | "django";

export function buildPreset(preset: PresetName): CleanCodeConfig {
  const config: CleanCodeConfig = {
    version: 1,
    rules: structuredClone(BASE_RULES),
    exclude: [...BASE_EXCLUDE],
  };

  if (preset === "react") {
    config.exclude.push("*.stories.*", "storybook-static/**");
  }
  if (preset === "python" || preset === "django") {
    config.exclude.push("__pycache__/**", "*.pyc", ".mypy_cache/**", ".pytest_cache/**");
  }
  if (preset === "django") {
    config.exclude.push("**/migrations/**", "manage.py");
    config.rules.maxFileLines.limit = 500;
  }
  return config;
}

/** تخمين القالب من محتويات المشروع. */
export function detectPreset(files: Set<string>): PresetName {
  if (files.has("manage.py")) return "django";
  if (files.has("pyproject.toml") || files.has("requirements.txt") || files.has("setup.py")) {
    return "python";
  }
  if (files.has("package.json")) return "javascript";
  return "javascript";
}
