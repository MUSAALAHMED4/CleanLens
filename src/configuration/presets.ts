import type { CleanCodeConfig, RuleConfig, RuleId } from "./types";

/**
 * Default thresholds, set to what real, maintained codebases look like rather than
 * textbook ideals (close to SonarQube / Pylint defaults), so a finding means
 * "worth a look" and not noise. The analyzers fall back to these same values.
 */
export const DEFAULT_LIMITS = {
  maxFunctionLines: 60,
  maxFileLines: 700,
  /** Django models/views/admin files run longer. */
  maxFileLinesDjango: 900,
  maxParameters: 6,
  maxComplexity: 15,
  maxNestingDepth: 5,
  duplicateMinLines: 10,
  maxMethods: 20,
  /** Above maxComplexity, so it flags only the code that is hard to read without a comment. */
  docComplexityThreshold: 20,
} as const;

const BASE_RULES: Record<RuleId, RuleConfig> = {
  maxFunctionLines: { enabled: true, severity: "medium", limit: DEFAULT_LIMITS.maxFunctionLines },
  maxFileLines: { enabled: true, severity: "medium", limit: DEFAULT_LIMITS.maxFileLines },
  maxParameters: { enabled: true, severity: "medium", limit: DEFAULT_LIMITS.maxParameters },
  maxComplexity: { enabled: true, severity: "high", limit: DEFAULT_LIMITS.maxComplexity },
  maxNestingDepth: { enabled: true, severity: "high", limit: DEFAULT_LIMITS.maxNestingDepth },
  detectDuplicateCode: { enabled: true, severity: "medium", options: { minLines: DEFAULT_LIMITS.duplicateMinLines } },
  detectUnusedCode: { enabled: true, severity: "low" },
  requireClearVariableNames: { enabled: true, severity: "low" },
  requireErrorHandling: { enabled: true, severity: "medium" },
  forbidEmptyCatchBlocks: { enabled: true, severity: "high" },
  forbidHardcodedSecrets: { enabled: true, severity: "critical" },
  forbidDebugStatements: { enabled: true, severity: "low" },
  requireSingleResponsibility: { enabled: true, severity: "medium", options: { maxMethods: DEFAULT_LIMITS.maxMethods } },
  requireDocumentationForComplexCode: {
    enabled: true,
    severity: "low",
    options: { complexityThreshold: DEFAULT_LIMITS.docComplexityThreshold },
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
    config.rules.maxFileLines.limit = DEFAULT_LIMITS.maxFileLinesDjango;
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
