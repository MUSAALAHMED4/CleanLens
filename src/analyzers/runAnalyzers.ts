import { promises as fs } from "node:fs";
import type { CleanCodeConfig } from "../configuration/types";
import type { Violation } from "../types";
import { toViolation, type RawFinding } from "./model";
import { scanFiles } from "./fileScanner";
import { analyzeJs, JS_EXTENSIONS } from "./jsAnalyzer";
import { analyzePy, PY_EXTENSIONS } from "./pyAnalyzer";
import { detectDuplicates } from "./duplicateCode";
import { hasGeneratedHeader } from "../configuration/excludes";

const ALL_EXTENSIONS = new Set([...JS_EXTENSIONS, ...PY_EXTENSIONS]);

export type SingleFileAnalyzer = (relPath: string, text: string, config: CleanCodeConfig) => RawFinding[];

/** Returns the file-scoped analyzer for a path, or null when the extension is unsupported. */
export function analyzerFor(relPath: string): SingleFileAnalyzer | null {
  const dot = relPath.lastIndexOf(".");
  const ext = dot >= 0 ? relPath.slice(dot) : "";
  if (JS_EXTENSIONS.includes(ext)) return analyzeJs;
  if (PY_EXTENSIONS.includes(ext)) return analyzePy;
  return null;
}

export interface AnalysisOutput {
  violations: Violation[];
  analyzedFiles: number;
  /** Relative paths of the files that were analyzed. */
  files: string[];
  excludedFiles: number;
}

export async function analyzeProject(
  root: string,
  config: CleanCodeConfig,
  excludeGlobs: string[],
  onProgress?: (done: number, total: number) => void
): Promise<AnalysisOutput> {
  const files = await scanFiles(root, ALL_EXTENSIONS, excludeGlobs);
  const findings: RawFinding[] = [];
  const docs: { filePath: string; text: string }[] = [];
  const skipGenerated = config.excludeGenerated !== false;
  let excludedFiles = 0;

  let done = 0;
  for (const file of files) {
    const analyzer = analyzerFor(file.relPath);
    if (!analyzer) continue;
    let text: string;
    try {
      text = await fs.readFile(file.absPath, "utf8");
    } catch {
      continue;
    }
    if (skipGenerated && hasGeneratedHeader(text)) {
      excludedFiles++;
      continue;
    }
    docs.push({ filePath: file.relPath, text });
    try {
      findings.push(...analyzer(file.relPath, text, config));
    } catch {
      // Skip files that fail to parse instead of aborting the whole analysis
    }
    done++;
    onProgress?.(done, files.length);
  }

  findings.push(...detectDuplicates(docs, config));

  const violations = findings
    .map((f) => toViolation(f, config))
    .sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 };
      return order[a.severity] - order[b.severity] || a.filePath.localeCompare(b.filePath) || a.startLine - b.startLine;
    });

  return { violations, analyzedFiles: docs.length, files: docs.map((d) => d.filePath), excludedFiles };
}
