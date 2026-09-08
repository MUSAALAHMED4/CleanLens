import { test } from "node:test";
import assert from "node:assert/strict";
import { validateConfig } from "../src/configuration/configValidator";
import { buildPreset, detectPreset } from "../src/configuration/presets";

test("the default preset is valid", () => {
  const result = validateConfig(buildPreset("react"));
  assert.equal(result.ok, true);
});

test("rejects an unknown severity", () => {
  const result = validateConfig({ version: 1, rules: { r: { enabled: true, severity: "huge" } }, exclude: [] });
  assert.equal(result.ok, false);
});

test("rejects a wrong version", () => {
  const result = validateConfig({ version: 2, rules: {}, exclude: [] });
  assert.equal(result.ok, false);
});

test("detects Django from manage.py", () => {
  assert.equal(detectPreset(new Set(["manage.py", "requirements.txt"])), "django");
  assert.equal(detectPreset(new Set(["package.json"])), "javascript");
});
