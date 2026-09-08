import type { FileBlame } from "../git/blameService";

/** خريطة بريد -> معرّف المطوّر. */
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
 * صاحب المخالفة ضمن نطاق أسطر [start, end]:
 * - سطر واحد: مؤلف ذلك السطر.
 * - نطاق: المؤلف صاحب أكبر عدد من الأسطر الحالية داخل النطاق.
 * يعيد معرّف المطوّر أو undefined إذا تعذّر الإسناد.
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

/** عدد الأسطر الحالية المنسوبة لكل مطوّر عبر مجموعة ملفات. */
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
