import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePorcelain } from "../src/git/blameService";
import { attributeRange, countAttributedLines, buildIdentityMap } from "../src/attribution/ownership";

const PORCELAIN = [
  "1111111111111111111111111111111111111111 1 1 1",
  "author Aya",
  "author-mail <aya@x.com>",
  "author-time 1700000000",
  "summary a",
  "filename f.ts",
  "\tconst a = 1;",
  "2222222222222222222222222222222222222222 2 2 1",
  "author Bilal",
  "author-mail <BILAL@x.com>",
  "author-time 1700000100",
  "summary b",
  "filename f.ts",
  "\tconst b = 2;",
  "2222222222222222222222222222222222222222 3 3 1",
  "author Bilal",
  "author-mail <BILAL@x.com>",
  "author-time 1700000100",
  "\tconst c = 3;",
  "0000000000000000000000000000000000000000 4 4 1",
  "author Not Committed Yet",
  "author-mail <not.committed.yet>",
  "\tconst d = 4;",
].join("\n");

test("parsePorcelain: reads ownership and normalizes email", () => {
  const blame = parsePorcelain(PORCELAIN);
  assert.equal(blame.get(1)?.email, "aya@x.com");
  assert.equal(blame.get(2)?.email, "bilal@x.com");
  assert.equal(blame.get(3)?.email, "bilal@x.com");
  assert.equal(blame.get(4)?.email, null); // not committed
});

test("attributeRange: a range goes to the owner of the most lines", () => {
  const blame = parsePorcelain(PORCELAIN);
  const ids = buildIdentityMap([
    { id: "dev-1", emails: ["aya@x.com"] },
    { id: "dev-2", emails: ["bilal@x.com"] },
  ]);
  assert.equal(attributeRange(blame, ids, 1, 3), "dev-2");
  assert.equal(attributeRange(blame, ids, 1, 1), "dev-1");
  assert.equal(attributeRange(blame, ids, 4, 4), undefined);
});

test("countAttributedLines", () => {
  const blame = parsePorcelain(PORCELAIN);
  const ids = buildIdentityMap([
    { id: "dev-1", emails: ["aya@x.com"] },
    { id: "dev-2", emails: ["bilal@x.com"] },
  ]);
  const counts = countAttributedLines([blame], ids);
  assert.equal(counts.get("dev-1"), 1);
  assert.equal(counts.get("dev-2"), 2);
});
