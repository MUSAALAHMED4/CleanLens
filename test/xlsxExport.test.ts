import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import type { Developer, ProjectReport, Violation } from "../src/types";
import { buildXlsx, columnName, crc32 } from "../src/export/xlsx";
import { filterViolations, violationsXlsx, VIOLATION_COLUMNS } from "../src/export/violationsExport";

/** Reads every file of a zip produced by buildXlsx (deflate entries, central directory at the end). */
function unzip(buf: Buffer): Map<string, string> {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    assert.equal(buf.readUInt32LE(at), 0x02014b50, "central directory entry");
    const crc = buf.readUInt32LE(at + 16);
    const size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28);
    const offset = buf.readUInt32LE(at + 42);
    const name = buf.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    const localNameLen = buf.readUInt16LE(offset + 26);
    const dataStart = offset + 30 + localNameLen;
    const raw = inflateRawSync(buf.subarray(dataStart, dataStart + size));
    assert.equal(crc32(raw), crc, `crc of ${name}`);
    files.set(name, raw.toString("utf8"));
    at += 46 + nameLen;
  }
  return files;
}

const dev = (id: string, displayName: string): Developer => ({ id, displayName } as unknown as Developer);

const violation = (over: Partial<Violation>): Violation => ({
  id: over.id ?? Math.random().toString(36),
  ruleId: "hardcoded-secret",
  message: "Hardcoded secret",
  severity: "critical",
  filePath: "backend/settings.py",
  startLine: 1,
  source: "internal",
  ...over,
});

const report = (violations: Violation[]): ProjectReport => ({
  generatedAt: "2026-11-17T00:00:00Z",
  developerCount: 2,
  totalViolations: violations.length,
  unattributedViolations: 0,
  analyzedFiles: 3,
  developers: [dev("a", "Anas"), dev("m", "Musa")],
  violations,
});

test("columnName counts like Excel", () => {
  assert.deepEqual([0, 25, 26, 27, 701, 702].map(columnName), ["A", "Z", "AA", "AB", "ZZ", "AAA"]);
});

test("buildXlsx writes a valid workbook with escaped text and numbers", () => {
  const files = unzip(
    buildXlsx({ name: "Violations", headers: ["Name", "Line"], rows: [["a < b & \"c\"\u0001", 42], [null, 7]] })
  );
  for (const name of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml", "xl/worksheets/sheet1.xml"]) {
    assert.ok(files.has(name), `${name} is in the package`);
  }
  const sheet = files.get("xl/worksheets/sheet1.xml")!;
  assert.match(sheet, /<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Name<\/t>/);
  assert.match(sheet, /a &lt; b &amp; &quot;c&quot;<\/t>/, "special characters escaped, control character dropped");
  assert.match(sheet, /<c r="B2"><v>42<\/v><\/c>/, "numbers stay numbers");
  assert.ok(!sheet.includes('r="A3"'), "empty cells are left out");
  assert.match(sheet, /<autoFilter ref="A1:B3"\/>/);
  assert.match(sheet, /state="frozen"/);
});

test("filterViolations matches the dashboard table's search and severities", () => {
  const r = report([
    violation({ severity: "critical", developerId: "a", filePath: "backend/models.py" }),
    violation({ severity: "high", ruleId: "empty-catch", developerId: "m", filePath: "backend/admin.py" }),
    violation({ severity: "low", developerId: "m", filePath: "web/app.ts" }),
  ]);
  assert.equal(filterViolations(r).length, 3);
  assert.equal(filterViolations(r, { severities: ["critical", "high"] }).length, 2);
  assert.equal(filterViolations(r, { term: "ANAS" }).length, 1, "developer name, case-insensitive");
  assert.equal(filterViolations(r, { term: "backend/" }).length, 2, "file path");
  assert.equal(filterViolations(r, { term: "musa", severities: ["low"] }).length, 1);
  assert.equal(filterViolations(r, { severities: [] }).length, 0, "no severity ticked = nothing");
});

test("violationsXlsx exports every matching violation with its columns", () => {
  const many = Array.from({ length: 25 }, (_, i) =>
    violation({ startLine: i + 1, developerId: "a", status: "introduced", confidence: "high", introducedCommit: "abcdef1234567890" })
  );
  const { data, count } = violationsXlsx(report(many), { severities: ["critical"] });
  assert.equal(count, 25, "all pages, not only the 10 rows on screen");
  const sheet = unzip(data).get("xl/worksheets/sheet1.xml")!;
  for (const header of VIOLATION_COLUMNS) assert.ok(sheet.includes(`>${header}</t>`), `header ${header}`);
  assert.equal((sheet.match(/<row /g) ?? []).length, 26, "header + 25 rows");
  assert.ok(sheet.includes(">Anas</t>"));
  assert.ok(sheet.includes(">abcdef1234</t>"), "short commit hash");
});
