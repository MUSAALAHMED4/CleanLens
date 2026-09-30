import type { CodeWindow } from "./sceneTextures";

// Snippets shown in the floating editor windows. They mirror what CleanLens looks at:
// diffs, the smells its rules catch, and the CLI output.
export const CODE_WINDOWS: CodeWindow[] = [
  {
    file: "src/orders.js",
    lang: "js",
    lines: [
      { text: "export async function handle(req, a, b, c, d, e) {", mark: "warn" },
      { text: "  const data1 = await db.query(req.q)" },
      { text: "  try { save(data1) } catch (err) {}", mark: "warn" },
      { text: "  return fromatTotal(data1)", mark: "del" },
      { text: "  return formatTotal(data1)", mark: "add" },
      { text: "}" },
    ],
  },
  {
    file: "src/auth.ts",
    lang: "js",
    lines: [
      { text: "import { sign } from 'jsonwebtoken'" },
      { text: "const API_KEY = 'sk_live_4f9a2c81'", mark: "warn" },
      { text: "export function login(user) {" },
      { text: "  if (!user) return null" },
      { text: "  if (!user.active) throw new AuthError()", mark: "add" },
      { text: "  return sign({ id: user.id }, API_KEY)" },
      { text: "}" },
    ],
  },
  {
    file: "reports/build.py",
    lang: "py",
    lines: [
      { text: "def build_report(rows):" },
      { text: "    total = 0" },
      { text: "    for r in rows:" },
      { text: "        if r.ok:" },
      { text: "            for item in r.items:" },
      { text: "                if item.price > 0:", mark: "warn" },
      { text: "                    total += item.price" },
      { text: "    print(total)", mark: "warn" },
    ],
  },
  {
    file: "zsh — cleanlens",
    lang: "sh",
    lines: [
      { text: "$ git log --oneline -3" },
      { text: "a41f9c fix: formatTotal typo" },
      { text: "7c2e10 feat: add AuthError" },
      { text: "e93b4d refactor: split report" },
      { text: "$ cleanlens --fail-on high" },
      { text: "✓ 0 new violations · 4 existing" },
    ],
  },
  {
    file: "src/Dashboard.tsx",
    lang: "js",
    lines: [
      { text: "export function Dashboard({ report }) {" },
      { text: "  const [tab, setTab] = useState('devs')" },
      { text: "  console.log(report)", mark: "del" },
      { text: "  return <ScoreRing value={report.score} />" },
      { text: "}" },
    ],
  },
];

export type Tag = { text: string; kind: "introduced" | "fixed" };

// Rule hits that appear next to commits when the diff scanner reaches them.
export const TAGS: Tag[] = [
  { text: "⚠ maxParameters", kind: "introduced" },
  { text: "✓ fixed", kind: "fixed" },
  { text: "⚠ emptyCatch", kind: "introduced" },
  { text: "⚠ hardcodedSecret", kind: "introduced" },
  { text: "✓ fixed", kind: "fixed" },
  { text: "⚠ maxNestingDepth", kind: "introduced" },
  { text: "⚠ debugStatement", kind: "introduced" },
  { text: "⚠ maxComplexity", kind: "introduced" },
  { text: "✓ fixed", kind: "fixed" },
  { text: "⚠ duplicateCode", kind: "introduced" },
];

export const GLYPHS = ["{ }", "=>", "</>", ";", "( )", "#", "[ ]", "&&"];
