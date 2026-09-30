// Sample findings for the demo. Rule ids and severities match the extension's default preset
// (src/configuration/presets.ts); the code is illustrative.
export type Severity = "critical" | "high" | "medium" | "low";
export type Finding = { id: string; rule: string; severity: Severity; file: string; line: number };

export const FILES: Record<string, string[]> = {
  "src/config.js": [
    'import { S3Client } from "@aws-sdk/client-s3";',
    "",
    "export const config = {",
    '  region: "eu-central-1",',
    "  retries: 3,",
    "  timeoutMs: 8000,",
    "};",
    "",
    "// generated: connect to storage",
    "export const s3 = new S3Client({",
    "  region: config.region,",
    '  credentials: { accessKeyId: "AKIAIOSFODNN7EXAMPLE",',
    '                 secretAccessKey: "wJalrXUtnFEMI/K7MDENG" },',
    "});",
  ],
  "src/api/orders.js": [
    'import { db } from "../db";',
    'import { notify } from "../mail";',
    "",
    "export async function listOrders(userId) {",
    "  const rows = await db.query(",
    '    "SELECT * FROM orders WHERE user_id = $1", [userId]);',
    "  return rows.map(toDto);",
    "}",
    "",
    "export async function createOrder(input) {",
    "  const order = await db.insert(\"orders\", input);",
    "  try {",
    "    await notify(order.email, \"Order received\");",
    "  } catch (err) {}",
    "  console.log(\"order created\", order);",
    "  return order;",
    "}",
    "",
    "function toDto(row) {",
    "  return { id: row.id, total: row.total };",
    "}",
  ],
};

export const FINDINGS: Finding[] = [
  { id: "secret", rule: "forbidHardcodedSecrets", severity: "critical", file: "src/config.js", line: 12 },
  { id: "emptyCatch", rule: "forbidEmptyCatchBlocks", severity: "high", file: "src/api/orders.js", line: 14 },
  { id: "noTry", rule: "requireErrorHandling", severity: "medium", file: "src/api/orders.js", line: 5 },
  { id: "debug", rule: "forbidDebugStatements", severity: "low", file: "src/api/orders.js", line: 15 },
];
