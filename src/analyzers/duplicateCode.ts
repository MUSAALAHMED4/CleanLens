import type { CleanCodeConfig } from "../configuration/types";
import type { RawFinding } from "./model";
import { ruleEnabled, ruleOption } from "./model";

interface Doc {
  filePath: string;
  text: string;
}

function normalize(line: string): string | null {
  const t = line.trim().replace(/\s+/g, " ");
  if (t.length < 12) return null;
  if (/^[{}()[\];,]+$/.test(t)) return null;
  if (/^(\/\/|#|\*|import |from |export )/.test(t)) return null;
  return t;
}

/** Detects repeated blocks across all files. */
export function detectDuplicates(docs: Doc[], config: CleanCodeConfig): RawFinding[] {
  if (!ruleEnabled(config, "detectDuplicateCode")) return [];
  const windowSize = Math.max(3, ruleOption(config, "detectDuplicateCode", "minLines", 6));

  const seen = new Map<string, { filePath: string; line: number }>();
  const findings: RawFinding[] = [];
  const reported = new Set<string>();

  for (const doc of docs) {
    const rawLines = doc.text.split("\n");
    const kept: { line: number; norm: string }[] = [];
    rawLines.forEach((raw, i) => {
      const norm = normalize(raw);
      if (norm) kept.push({ line: i + 1, norm });
    });

    for (let i = 0; i + windowSize <= kept.length; i++) {
      const slice = kept.slice(i, i + windowSize);
      // The window must be roughly contiguous in the original file
      if (slice[slice.length - 1].line - slice[0].line > windowSize * 3) continue;
      const key = slice.map((s) => s.norm).join("\n");
      const first = seen.get(key);
      if (first) {
        const dedupe = `${doc.filePath}:${slice[0].line}`;
        if (!reported.has(dedupe)) {
          reported.add(dedupe);
          findings.push({
            ruleId: "detectDuplicateCode",
            filePath: doc.filePath,
            startLine: slice[0].line,
            endLine: slice[slice.length - 1].line,
            message: `Duplicate block (${windowSize} lines) matching ${first.filePath}:${first.line}.`,
          });
        }
      } else {
        seen.set(key, { filePath: doc.filePath, line: slice[0].line });
      }
    }
  }

  return findings;
}
