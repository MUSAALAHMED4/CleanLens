import type { CleanCodeConfig, RuleConfig, RuleId } from "./types";

const BASE_RULES: Record<RuleId, RuleConfig> = {
  maxFunctionLines: { enabled: true, severity: "medium", limit: 40 },
  maxFileLines: { enabled: true, severity: "medium", limit: 400 },
  maxParameters: { enabled: true, severity: "medium", limit: 5 },
  maxComplexity: { enabled: true, severity: "high", limit: 10 },
  maxNestingDepth: { enabled: true, severity: "high", limit: 4 },
  detectDuplicateCode: { enabled: true, severity: "medium", options: { minLines: 6 } },
  detectUnusedCode: { enabled: true, severity: "low" },
  requireClearVariableNames: { enabled: true, severity: "low" },
  requireErrorHandling: { enabled: true, severity: "medium" },
  forbidEmptyCatchBlocks: { enabled: true, severity: "high" },
  forbidHardcodedSecrets: { enabled: true, severity: "critical" },
  forbidDebugStatements: { enabled: true, severity: "low" },
  requireSingleResponsibility: { enabled: true, severity: "medium", options: { maxMethods: 10 } },
  requireDocumentationForComplexCode: {
    enabled: true,
    severity: "low",
    options: { complexityThreshold: 15 },
  },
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
    config.exclude.push(
      "*.stories.*",
      "storybook-static/**",
      "**/__tests__/**",
      "*.test.*",
      "*.spec.*"
    );
  }
  if (preset === "python" || preset === "django") {
    config.exclude.push(
      "__pycache__/**",
      "*.pyc",
      ".mypy_cache/**",
      ".pytest_cache/**",
      "**/tests/**",
      "test_*.py",
      "conftest.py"
    );
  }
  if (preset === "django") {
    config.exclude.push("**/migrations/**", "manage.py");
    config.rules.maxFileLines.limit = 500;
  }
  return config;
}

/** Guess the preset from the project's contents. */
export function detectPreset(files: Set<string>): PresetName {
  if (files.has("manage.py")) return "django";
  if (files.has("pyproject.toml") || files.has("requirements.txt") || files.has("setup.py")) {
    return "python";
  }
  if (files.has("package.json")) return "javascript";
  return "javascript";
}
