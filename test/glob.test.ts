import { test } from "node:test";
import assert from "node:assert/strict";
import { ExcludeMatcher, globToRegExp } from "../src/analyzers/glob";

test("globToRegExp: *, ** and ?", () => {
  assert.ok(globToRegExp("*.js").test("a.js"));
  assert.ok(!globToRegExp("*.js").test("a/b.js"));
  assert.ok(globToRegExp("src/**/*.ts").test("src/a/b/c.ts"));
  assert.ok(globToRegExp("f?o.js").test("foo.js"));
});

test("ExcludeMatcher: unrooted directory pattern matches at any depth", () => {
  const m = new ExcludeMatcher(["venv/**", "node_modules/**"]);
  assert.ok(m.matches("backend/venv/lib/site.py"));
  assert.ok(m.matches("venv/lib/site.py"));
  assert.ok(m.matches("frontend/node_modules/react/index.js"));
  assert.ok(!m.matches("backend/app/venvy.py"));
});

test("ExcludeMatcher: rooted pattern matches only from the top", () => {
  const m = new ExcludeMatcher(["/build/**"]);
  assert.ok(m.matches("build/x.js"));
  assert.ok(!m.matches("packages/ui/build/x.js"));
});

test("ExcludeMatcher: **/ prefix and bare filename patterns", () => {
  assert.ok(new ExcludeMatcher(["**/migrations/**"]).matches("app/api/migrations/0001.py"));
  const bare = new ExcludeMatcher(["manage.py"]);
  assert.ok(bare.matches("manage.py"));
  assert.ok(bare.matches("backend/manage.py"));
});
