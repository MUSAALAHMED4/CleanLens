import type { CleanCodeConfig } from "../configuration/types";
import type { Violation } from "../types";
import { analyzerFor } from "./runAnalyzers";
import { toViolation } from "./model";
import { detectDuplicates } from "./duplicateCode";
import { fingerprintFor } from "../attribution/fingerprint";

export interface RevisionViolation extends Violation {
  fingerprint: string;
}

/**
 * Runs the file-scoped analyzers on one revision of one file and returns its
 * violations, each carrying a stable fingerprint. Cross-file duplicate
 * detection is intentionally not run here — the differential engine compares a
 * single file before/after, so a project-wide pass would be meaningless.
 *
 * Returns `null` when the file cannot be analysed (unsupported type, parse
 * error) so the caller can mark affected violations `unattributed` rather than
 * silently losing them.
 */
export function analyzeRevision(
  relPath: string,
  text: string | null,
  config: CleanCodeConfig
): RevisionViolation[] | null {
  if (text === null) return null;
  const analyzer = analyzerFor(relPath);
  if (!analyzer) return [];

  let raw;
  try {
    raw = analyzer(relPath, text, config);
    // Self-duplication within this one file is fairly attributable; cross-file
    // clone detection needs a project-wide pass and is left to the HEAD scan.
    raw = raw.concat(detectDuplicates([{ filePath: relPath, text }], config));
  } catch {
    return null;
  }

  const lines = text.split("\n");
  return raw.map((finding) => {
    const violation = toViolation(finding, config);
    return { ...violation, fingerprint: fingerprintFor(violation, lines) };
  });
}
