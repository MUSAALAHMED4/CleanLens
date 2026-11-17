import { DEFAULT_LIMITS } from "../configuration/presets";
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
  const windowSize = Math.max(3, ruleOption(config, "detectDuplicateCode", "minLines", DEFAULT_LIMITS.duplicateMinLines));

  const seen = new Map<string, { filePath: string; line: number }>();
  const findings: RawFinding[] = [];

  for (const doc of docs) {
    const rawLines = doc.text.split("\n");
    const kept: { line: number; norm: string }[] = [];
    rawLines.forEach((raw, i) => {
      const norm = normalize(raw);
      if (norm) kept.push({ line: i + 1, norm });
    });

    // Every window offset that matches an earlier block, as a raw line span.
    const hits: { startLine: number; endLine: number; matches: { filePath: string; line: number } }[] = [];

    for (let i = 0; i + windowSize <= kept.length; i++) {
      const slice = kept.slice(i, i + windowSize);
      // The window must be roughly contiguous in the original file
      if (slice[slice.length - 1].line - slice[0].line > windowSize * 3) continue;
      const key = slice.map((s) => s.norm).join("\n");
      const first = seen.get(key);
      if (first) {
        hits.push({
          startLine: slice[0].line,
          endLine: slice[slice.length - 1].line,
          matches: first,
        });
      } else {
        seen.set(key, { filePath: doc.filePath, line: slice[0].line });
      }
    }

    // Collapse overlapping / adjacent window hits into one finding per duplicated
    // block, so a 40-line clone is one violation, not ~35.
    for (const block of mergeSpans(hits)) {
      const lines = block.endLine - block.startLine + 1;
      const targets = [...new Set(block.matches.map((m) => `${m.filePath}:${m.line}`))];
      const where =
        targets.length === 1 ? targets[0] : `${targets[0]} and ${targets.length - 1} other location(s)`;
      findings.push({
        ruleId: "detectDuplicateCode",
        filePath: doc.filePath,
        startLine: block.startLine,
        endLine: block.endLine,
        message: `Duplicate block (${lines} lines) matching ${where}.`,
      });
    }
  }

  return findings;
}

interface Span {
  startLine: number;
  endLine: number;
  matches: { filePath: string; line: number };
}

/** Merges spans that overlap or are within one line of each other. */
function mergeSpans(
  spans: Span[]
): { startLine: number; endLine: number; matches: { filePath: string; line: number }[] }[] {
  const sorted = [...spans].sort((a, b) => a.startLine - b.startLine);
  const merged: { startLine: number; endLine: number; matches: { filePath: string; line: number }[] }[] = [];
  for (const s of sorted) {
    const last = merged[merged.length - 1];
    if (last && s.startLine <= last.endLine + 1) {
      last.endLine = Math.max(last.endLine, s.endLine);
      last.matches.push(s.matches);
    } else {
      merged.push({ startLine: s.startLine, endLine: s.endLine, matches: [s.matches] });
    }
  }
  return merged;
}
