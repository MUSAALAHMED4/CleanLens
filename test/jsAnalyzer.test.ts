import { test } from "node:test";
import assert from "node:assert/strict";
import { analyzeJs } from "../src/analyzers/jsAnalyzer";
import { analyzePy } from "../src/analyzers/pyAnalyzer";
import { buildPreset, DEFAULT_LIMITS } from "../src/configuration/presets";
import { detectDuplicates } from "../src/analyzers/duplicateCode";

const config = buildPreset("javascript");
const ids = (src: string) => analyzeJs("a.ts", src, config).map((f) => f.ruleId);

test("forbidDebugStatements: console.log", () => {
  assert.ok(ids("function f(){ console.log('x'); }").includes("forbidDebugStatements"));
});

test("forbidEmptyCatchBlocks", () => {
  assert.ok(ids("try { go(); } catch (e) {}").includes("forbidEmptyCatchBlocks"));
});

test("maxParameters", () => {
  // One parameter over the default limit.
  const params = Array.from({ length: DEFAULT_LIMITS.maxParameters + 1 }, (_, i) => `p${i}`).join(",");
  assert.ok(ids(`function f(${params}){ return p0; }`).includes("maxParameters"));
  const atLimit = Array.from({ length: DEFAULT_LIMITS.maxParameters }, (_, i) => `p${i}`).join(",");
  assert.ok(!ids(`function f(${atLimit}){ return p0; }`).includes("maxParameters"), "the limit itself is allowed");
});

test("forbidHardcodedSecrets: name + value", () => {
  assert.ok(ids('const apiKey = "sk-abcdefghij1234567890abcd";').includes("forbidHardcodedSecrets"));
});

test("requireErrorHandling: await outside try", () => {
  assert.ok(ids("async function f(){ const x = await fetch('/a'); return x; }").includes("requireErrorHandling"));
});

test("await inside try is not reported", () => {
  assert.ok(!ids("async function f(){ try { return await fetch('/a'); } catch(e){ throw e; } }").includes("requireErrorHandling"));
});

test("requireClearVariableNames: data1", () => {
  assert.ok(ids("function f(){ const data1 = 5; return data1 + data1; }").includes("requireClearVariableNames"));
});

test("maxComplexity", () => {
  const body = Array.from({ length: DEFAULT_LIMITS.maxComplexity + 2 }, (_, i) => `if (x === ${i}) return ${i};`).join("\n");
  assert.ok(ids(`function f(x){ ${body} return -1; }`).includes("maxComplexity"));
});

test("Python: print + empty except", () => {
  const src = "def f():\n    try:\n        g()\n    except Exception:\n        pass\n    print('done')\n";
  const found = analyzePy("a.py", src, buildPreset("python")).map((f) => f.ruleId);
  assert.ok(found.includes("forbidDebugStatements"));
  assert.ok(found.includes("forbidEmptyCatchBlocks"));
});

test("detectDuplicateCode across two files", () => {
  const block = Array.from({ length: DEFAULT_LIMITS.duplicateMinLines + 1 }, (_, i) => `  const value${i} = compute(${i}) + offset;`).join("\n");
  const docs = [
    { filePath: "a.ts", text: `function a(){\n${block}\n}` },
    { filePath: "b.ts", text: `function b(){\n${block}\n}` },
  ];
  const found = detectDuplicates(docs, config);
  assert.ok(found.length >= 1);
  assert.equal(found[0].ruleId, "detectDuplicateCode");
});
