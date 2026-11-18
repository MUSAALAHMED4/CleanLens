import { test } from "node:test";
import assert from "node:assert/strict";
import { alertFor, type JobState } from "../src/performance/stressAlertText";

const base: JobState = { id: "a1", status: "done", ended: 1, report: "url_1_ar.html" };

test("no alert while running, idle, or stopped by the user", () => {
  assert.equal(alertFor({ ...base, status: "running" }, "en"), undefined);
  assert.equal(alertFor({ ...base, status: "idle" }, "en"), undefined);
  assert.equal(alertFor({ ...base, status: "stopped" }, "en"), undefined);
});

test("a refused login says so, with the status and the request, and no report", () => {
  const a = alertFor({ ...base, status: "failed", report: null,
    abort: { why: "auth", code: "401", what: "GET api.example.com/me" } }, "en")!;
  assert.equal(a.level, "warning");
  assert.match(a.text, /refused the login \(401\) on GET api\.example\.com\/me/);
  assert.match(a.text, /No load was sent/);
  assert.equal(a.report, undefined);
  assert.match(alertFor({ ...base, status: "failed", abort: { why: "auth", code: "403", what: "x" } }, "ar")!.text,
    /رفض تسجيل الدخول \(403\)/);
});

test("a site that does not answer", () => {
  const a = alertFor({ ...base, status: "failed", abort: { why: "unreachable", code: "", what: "" } }, "tr")!;
  assert.equal(a.level, "warning");
  assert.match(a.text, /yanıt vermedi/);
});

test("a failed level names where it stopped, adds the verdict and keeps the report", () => {
  const a = alertFor({ ...base, stopped: { at: 200, auth: false },
    readiness: { status: "not_ready", target: 500, tested: 200, healthy: 100 } }, "en")!;
  assert.equal(a.level, "warning");
  assert.match(a.text, /stopped at 200 users: the site failed there/);
  assert.match(a.text, /Verdict for 500 users: not ready to publish/);
  assert.equal(a.report, "url_1_ar.html");
});

test("a login refused mid-test is not a capacity result", () => {
  const a = alertFor({ ...base, stopped: { at: 50, auth: true } }, "en")!;
  assert.match(a.text, /started refusing the login/);
  assert.match(a.text, /not a capacity result/);
  const b = alertFor({ ...base, readiness: { status: "auth", target: 500, tested: 50, healthy: 0 } }, "en")!;
  assert.match(b.text, /stopped at 50 users/);
});

test("an error and a normal finish", () => {
  assert.equal(alertFor({ ...base, status: "failed" }, "en")!.level, "error");
  const ok = alertFor({ ...base, readiness: { status: "ready", target: 100, tested: 150, healthy: 150 } }, "en")!;
  assert.equal(ok.level, "info");
  assert.match(ok.text, /finished\. Verdict for 100 users: ready to publish/);
  assert.equal(alertFor({ ...base, readiness: { status: "risky", target: 100, tested: 100, healthy: 50 } }, "en")!.level,
    "warning");
});

test("a refused login quotes what the server said", () => {
  const a = alertFor({ ...base, status: "failed",
    abort: { why: "auth", code: "401", what: "GET /me", reason: "Given token not valid for any token type" } }, "en")!;
  assert.match(a.text, /The server said: .Given token not valid for any token type./);
});

test("a page that went to its login screen, and a page with nothing to replay", () => {
  assert.match(alertFor({ ...base, status: "failed", abort: { why: "loginpage", code: "", what: "" } }, "en")!.text,
    /went to its login screen/);
  assert.match(alertFor({ ...base, status: "failed", abort: { why: "norequests", code: "", what: "" } }, "ar")!.text,
    /لم تطلب أي بيانات/);
});
