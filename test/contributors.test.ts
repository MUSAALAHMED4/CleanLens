import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateContributors } from "../src/git/contributors";
import { weightedPoints } from "../src/scoring/cleanCodeScore";

test("counts an active day once per calendar day", () => {
  const [stat] = aggregateContributors([
    { authorName: "Musa", authorEmail: "m@x.com", authorDate: "2026-01-10T09:00:00Z" },
    { authorName: "Musa", authorEmail: "m@x.com", authorDate: "2026-01-10T18:00:00Z" },
    { authorName: "Musa", authorEmail: "m@x.com", authorDate: "2026-01-11T10:00:00Z" },
  ]);
  assert.equal(stat.activeDays, 2);
  assert.equal(stat.firstContribution, "2026-01-10T09:00:00Z");
  assert.equal(stat.lastContribution, "2026-01-11T10:00:00Z");
});

test("merges emails regardless of letter case", () => {
  const stats = aggregateContributors([
    { authorName: "A", authorEmail: "M@X.com", authorDate: "2026-01-10T09:00:00Z" },
    { authorName: "A", authorEmail: "m@x.com", authorDate: "2026-01-12T09:00:00Z" },
  ]);
  assert.equal(stats.length, 1);
});

test("weightedPoints applies severity weights", () => {
  assert.equal(weightedPoints({ low: 20, medium: 5, high: 2, critical: 0 }), 20 + 15 + 10);
});

test("merges contributors that share a display name (different emails)", () => {
  const stats = aggregateContributors([
    { authorName: "Ayman Khalil", authorEmail: "ayman@work.com", authorDate: "2026-01-10T09:00:00Z" },
    { authorName: "ayman khalil", authorEmail: "ayman@personal.com", authorDate: "2026-01-12T09:00:00Z" },
    { authorName: "Ayman Khalil", authorEmail: "ayman@work.com", authorDate: "2026-01-12T20:00:00Z" },
  ]);
  assert.equal(stats.length, 1);
  const [a] = stats;
  assert.equal(a.displayName, "Ayman Khalil"); // same name → no " - " suffix
  assert.deepEqual([...a.emails].sort(), ["ayman@personal.com", "ayman@work.com"]);
  assert.equal(a.activeDays, 2); // days unioned, not summed
  assert.equal(a.commitCount, 3);
  assert.equal(a.firstContribution, "2026-01-10T09:00:00Z");
});

test("does not merge different names by default", () => {
  const stats = aggregateContributors([
    { authorName: "Sara", authorEmail: "sara@x.com", authorDate: "2026-01-10T09:00:00Z" },
    { authorName: "Omar", authorEmail: "omar@x.com", authorDate: "2026-01-11T09:00:00Z" },
  ]);
  assert.equal(stats.length, 2);
});

test("mergeSameName:false keeps same-name contributors separate", () => {
  const stats = aggregateContributors(
    [
      { authorName: "Ali", authorEmail: "ali@a.com", authorDate: "2026-01-10T09:00:00Z" },
      { authorName: "Ali", authorEmail: "ali@b.com", authorDate: "2026-01-11T09:00:00Z" },
    ],
    { mergeSameName: false }
  );
  assert.equal(stats.length, 2);
});

test("explicit identities merge different names/emails and show a combined label", () => {
  const stats = aggregateContributors(
    [
      { authorName: "Musa", authorEmail: "musa@gmail.com", authorDate: "2026-01-10T09:00:00Z" },
      { authorName: "MUSAALAHMED4", authorEmail: "12345+musa@users.noreply.github.com", authorDate: "2026-02-01T09:00:00Z" },
      { authorName: "Layla", authorEmail: "layla@x.com", authorDate: "2026-01-15T09:00:00Z" },
    ],
    { identities: [{ displayName: "Musa Al Ahmed", emails: ["musa@gmail.com", "12345+musa@users.noreply.github.com"] }] }
  );
  assert.equal(stats.length, 2);
  const musa = stats.find((s) => s.emails.includes("musa@gmail.com"))!;
  assert.equal(musa.displayName, "Musa Al Ahmed");
  assert.equal(musa.commitCount, 2);
});

test("merges a username that differs by trailing digits or spacing (MUSAALAHMED4 / MUSAALAHMED / musa alahmed)", () => {
  const stats = aggregateContributors([
    { authorName: "MUSAALAHMED4", authorEmail: "a@x.com", authorDate: "2026-03-01T09:00:00Z" },
    { authorName: "MUSAALAHMED", authorEmail: "b@x.com", authorDate: "2026-04-01T09:00:00Z" },
    { authorName: "musa alahmed", authorEmail: "c@x.com", authorDate: "2026-05-01T09:00:00Z" },
  ]);
  assert.equal(stats.length, 1);
  assert.equal(stats[0].displayName, "MUSAALAHMED4 - MUSAALAHMED - musa alahmed");
  assert.equal(stats[0].emails.length, 3);
});

test("still does not merge short placeholder usernames (user1 / user2)", () => {
  const stats = aggregateContributors([
    { authorName: "user1", authorEmail: "one@x.com", authorDate: "2026-01-01T09:00:00Z" },
    { authorName: "user2", authorEmail: "two@x.com", authorDate: "2026-02-01T09:00:00Z" },
  ]);
  assert.equal(stats.length, 2);
});

test("merges identities that share an email handle across providers", () => {
  const stats = aggregateContributors([
    { authorName: "Ayman K", authorEmail: "ayman.khalil@work.com", authorDate: "2026-01-01T09:00:00Z" },
    { authorName: "aymankhalil", authorEmail: "9+ayman.khalil@users.noreply.github.com", authorDate: "2026-02-01T09:00:00Z" },
  ]);
  assert.equal(stats.length, 1);
});

test("does not merge distinct multi-word names that merely share a first name", () => {
  const stats = aggregateContributors([
    { authorName: "Anas", authorEmail: "anas@x.com", authorDate: "2026-01-01T09:00:00Z" },
    { authorName: "Anas Daas", authorEmail: "anas.daas@y.com", authorDate: "2026-02-01T09:00:00Z" },
  ]);
  assert.equal(stats.length, 2);
});

test("does not merge on a generic email handle", () => {
  const stats = aggregateContributors([
    { authorName: "Alice", authorEmail: "dev@a.com", authorDate: "2026-01-01T09:00:00Z" },
    { authorName: "Bob", authorEmail: "dev@b.com", authorDate: "2026-02-01T09:00:00Z" },
  ]);
  assert.equal(stats.length, 2);
});

test("a merge of two different names reads \"Primary - Other\" (earliest first)", () => {
  const stats = aggregateContributors(
    [
      { authorName: "Omar Nasser", authorEmail: "omar@x.com", authorDate: "2026-03-01T09:00:00Z" },
      { authorName: "onasser", authorEmail: "omar@x.com", authorDate: "2026-01-01T09:00:00Z" },
    ],
    // same email so they already merge; names differ → combined label
  );
  assert.equal(stats.length, 1);
  assert.equal(stats[0].displayName, "onasser - Omar Nasser");
});
