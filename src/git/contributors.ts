import type { RawCommit } from "./gitService";
import type { Developer } from "../types";

/** An active day = a calendar day (UTC) with at least one commit. */
function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

/** Normalised key for "same display name" matching. */
function nameKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Email local-parts that are too generic to identify a person. */
const GENERIC_HANDLES = new Set([
  "noreply", "no-reply", "git", "github", "gitlab", "admin", "dev", "me",
  "hello", "info", "contact", "mail", "email", "user", "users", "name", "test",
]);

/** Minimum length of the collapsed-name key, to avoid merging `user1`/`test2` etc. */
const MIN_NAME_KEY = 5;

/**
 * Merge keys for one contributor group. Two groups that share any key are the
 * same person:
 * - `exact:` normalised full display name (covers "Ayman Khalil" ×2).
 * - `name:` the name with **all** whitespace/punctuation removed and trailing
 *   digits stripped (covers "MUSAALAHMED4" ↔ "MUSAALAHMED" ↔ "musa alahmed").
 *   Skipped for very short names so `user1`/`test2` don't collapse together;
 *   `Anas` (→`anas`, 4 chars) still won't merge with `Anas Daas` (→`anasdaas`).
 * - `mail:` the email handle — the part after the last "+", or the whole local
 *   part — when it is distinctive (covers `ayman@work` + `ayman@personal`, and
 *   `1234+ayman@users.noreply.github.com`).
 */
function mergeKeys(displayName: string, emails: Iterable<string>): string[] {
  const keys = [`exact:${nameKey(displayName)}`];

  const collapsed = displayName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .replace(/\d+$/, "");
  if (collapsed.length >= MIN_NAME_KEY) keys.push(`name:${collapsed}`);

  for (const email of emails) {
    const local = email.toLowerCase().split("@")[0];
    const handle = (local.includes("+") ? local.slice(local.lastIndexOf("+") + 1) : local)
      .replace(/[^a-z0-9._-]/g, "");
    if (handle.length >= 3 && !GENERIC_HANDLES.has(handle)) keys.push(`mail:${handle}`);
  }
  return keys;
}

export interface ContributorStats {
  displayName: string;
  emails: string[];
  activeDays: number;
  firstContribution: string;
  lastContribution: string;
  commitCount: number;
}

export interface AggregateOptions {
  /** Explicit identity merges: every listed email becomes one developer. */
  identities?: { displayName: string; emails: string[] }[];
  /** Also merge contributors that share a display name (case-insensitive). Default true. */
  mergeSameName?: boolean;
}

interface Group {
  /** Distinct display names seen, deduped case-insensitively. */
  names: string[];
  /** Name used by the earliest commit in the group — shown first in the label. */
  primaryName: string;
  /** Forced label from config, if any. */
  forcedName?: string;
  emails: Set<string>;
  days: Set<string>;
  first: string;
  last: string;
  count: number;
}

function newGroup(name: string, date: string): Group {
  return {
    names: [name.trim()],
    primaryName: name.trim(),
    emails: new Set(),
    days: new Set(),
    first: date,
    last: date,
    count: 0,
  };
}

function addName(group: Group, name: string): void {
  const trimmed = name.trim();
  if (!group.names.some((n) => nameKey(n) === nameKey(trimmed))) group.names.push(trimmed);
}

function absorb(primary: Group, other: Group): Group {
  const [a, b] = primary.first <= other.first ? [primary, other] : [other, primary];
  for (const n of b.names) addName(a, n);
  b.emails.forEach((e) => a.emails.add(e));
  b.days.forEach((d) => a.days.add(d));
  if (b.first < a.first) a.primaryName = b.primaryName;
  a.first = a.first <= b.first ? a.first : b.first;
  a.last = a.last >= b.last ? a.last : b.last;
  a.count += b.count;
  a.forcedName = a.forcedName ?? b.forcedName;
  return a;
}

/**
 * Merged display name. When a merge joined two different names it reads
 * `"Primary Name - Other Name"` (the name of the earliest contributor first) so
 * it is obvious the two identities are the same person; a forced name from
 * config wins.
 */
function label(group: Group): string {
  if (group.forcedName) return group.forcedName;
  if (group.names.length <= 1) return group.names[0];
  const rest = group.names.filter((n) => nameKey(n) !== nameKey(group.primaryName));
  return [group.primaryName, ...rest].join(" - ");
}

export function aggregateContributors(
  commits: RawCommit[],
  options: AggregateOptions = {}
): ContributorStats[] {
  // email (lowercased) -> group key. Explicit identities pin several emails to one key.
  const emailToKey = new Map<string, string>();
  const forcedName = new Map<string, string>();
  (options.identities ?? []).forEach((id, i) => {
    const key = `identity:${i}`;
    if (id.displayName) forcedName.set(key, id.displayName);
    for (const email of id.emails ?? []) emailToKey.set(email.toLowerCase(), key);
  });

  const groups = new Map<string, Group>();
  for (const c of commits) {
    const email = c.authorEmail.toLowerCase();
    const key = emailToKey.get(email) ?? `email:${email}`;
    const group = groups.get(key) ?? newGroup(c.authorName, c.authorDate);
    addName(group, c.authorName);
    group.emails.add(email);
    group.days.add(dayKey(c.authorDate));
    if (c.authorDate < group.first) {
      group.first = c.authorDate;
      group.primaryName = c.authorName.trim();
    }
    if (c.authorDate > group.last) group.last = c.authorDate;
    group.count += 1;
    group.forcedName = forcedName.get(key);
    groups.set(key, group);
  }

  let list = [...groups.values()];

  if (options.mergeSameName !== false) {
    list = mergeLikelyDuplicates(list);
  }

  return list
    .map((g) => ({
      displayName: label(g),
      emails: [...g.emails],
      activeDays: g.days.size,
      firstContribution: g.first,
      lastContribution: g.last,
      commitCount: g.count,
    }))
    .sort((a, b) => b.commitCount - a.commitCount);
}

/** Union groups that share any merge key, then collapse each set into one. */
function mergeLikelyDuplicates(groups: Group[]): Group[] {
  const parent = groups.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[ra] = rb;
  };

  const keyOwner = new Map<string, number>();
  groups.forEach((g, i) => {
    for (const key of mergeKeys(label(g), g.emails)) {
      const owner = keyOwner.get(key);
      if (owner === undefined) keyOwner.set(key, i);
      else union(owner, i);
    }
  });

  const bySet = new Map<number, Group>();
  groups.forEach((g, i) => {
    const root = find(i);
    const existing = bySet.get(root);
    bySet.set(root, existing ? absorb(existing, g) : g);
  });
  return [...bySet.values()];
}

export function toDevelopers(stats: ContributorStats[]): Developer[] {
  return stats.map((s, i) => ({
    id: `dev-${i + 1}`,
    displayName: s.displayName,
    emails: s.emails,
    cleanCodeScore: null,
    scoreByCategory: {
      duplication: { density: 0, subScore: 100 },
      structure: { density: 0, subScore: 100 },
      hygiene: { density: 0, subScore: 100 },
    },
    violationCount: 0,
    weightedViolationPoints: 0,
    attributedCodeLines: 0,
    activeDays: s.activeDays,
    firstContribution: s.firstContribution,
    lastContribution: s.lastContribution,
  }));
}
