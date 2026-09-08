import type { FileBlame } from "../git/blameService";

/** Map of email -> developer id. */
export type IdentityMap = Map<string, string>;

export function buildIdentityMap(
  developers: { id: string; emails: string[] }[]
): IdentityMap {
  const map: IdentityMap = new Map();
  for (const dev of developers) {
    for (const email of dev.emails) map.set(email.toLowerCase(), dev.id);
  }
  return map;
}

/**
 * Owner of a violation within the line range [start, end]:
 * - single line: the author of that line.
 * - range: the author who owns the most current lines within the range.
 * Returns the developer id, or undefined when attribution is not possible.
 */
export function attributeRange(
  blame: FileBlame,
  identities: IdentityMap,
  startLine: number,
  endLine: number
): string | undefined {
  const tally = new Map<string, number>();
  for (let line = startLine; line <= endLine; line++) {
    const entry = blame.get(line);
    if (!entry?.email) continue;
    const devId = identities.get(entry.email);
    if (!devId) continue;
    tally.set(devId, (tally.get(devId) ?? 0) + 1);
  }
  let best: string | undefined;
  let bestCount = 0;
  for (const [devId, count] of tally) {
    if (count > bestCount) {
      best = devId;
      bestCount = count;
    }
  }
  return best;
}

/** Number of current lines attributed to each developer across a set of files. */
export function countAttributedLines(
  blames: FileBlame[],
  identities: IdentityMap
): Map<string, number> {
  const lines = new Map<string, number>();
  for (const blame of blames) {
    for (const entry of blame.values()) {
      if (!entry.email) continue;
      const devId = identities.get(entry.email);
      if (!devId) continue;
      lines.set(devId, (lines.get(devId) ?? 0) + 1);
    }
  }
  return lines;
}
