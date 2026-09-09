import type { RawCommit } from "./gitService";
import type { Developer } from "../types";

/** An active day = a calendar day (UTC) with at least one commit. */
function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

export interface ContributorStats {
  displayName: string;
  emails: string[];
  activeDays: number;
  firstContribution: string;
  lastContribution: string;
  commitCount: number;
}

export function aggregateContributors(commits: RawCommit[]): ContributorStats[] {
  const byEmail = new Map<
    string,
    { name: string; days: Set<string>; first: string; last: string; count: number }
  >();

  for (const c of commits) {
    const email = c.authorEmail.toLowerCase();
    const entry = byEmail.get(email) ?? {
      name: c.authorName,
      days: new Set<string>(),
      first: c.authorDate,
      last: c.authorDate,
      count: 0,
    };
    entry.days.add(dayKey(c.authorDate));
    if (c.authorDate < entry.first) entry.first = c.authorDate;
    if (c.authorDate > entry.last) entry.last = c.authorDate;
    entry.count += 1;
    byEmail.set(email, entry);
  }

  return [...byEmail.entries()]
    .map(([email, e]) => ({
      displayName: e.name,
      emails: [email],
      activeDays: e.days.size,
      firstContribution: e.first,
      lastContribution: e.last,
      commitCount: e.count,
    }))
    .sort((a, b) => b.commitCount - a.commitCount);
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
