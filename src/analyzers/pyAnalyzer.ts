import type { CleanCodeConfig } from "../configuration/types";
import type { RawFinding } from "./model";
import { ruleEnabled, ruleLimit, ruleOption } from "./model";
import { DEFAULT_LIMITS } from "../configuration/presets";
import { secretAssignment, secretInString } from "./secrets";
import { isVagueName } from "./names";

export const PY_EXTENSIONS = [".py"];

interface Line {
  n: number; // 1-based
  raw: string;
  indent: number; // in spaces (tab = 4)
  code: string; // without comment or surrounding whitespace
}

function prepare(text: string): Line[] {
  return text.split("\n").map((raw, i) => {
    const expanded = raw.replace(/\t/g, "    ");
    const trimmedStart = expanded.replace(/^ */, "");
    const indent = expanded.length - trimmedStart.length;
    const code = stripComment(trimmedStart).trimEnd();
    return { n: i + 1, raw, indent, code };
  });
}

function stripComment(s: string): string {
  let inStr: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === inStr) inStr = null;
    } else if (c === '"' || c === "'") {
      inStr = c;
    } else if (c === "#") {
      return s.slice(0, i);
    }
  }
  return s;
}

/** Last line belonging to a block that started at startIdx with indent headerIndent. */
function blockEnd(lines: Line[], startIdx: number, headerIndent: number): number {
  let end = startIdx;
  for (let i = startIdx + 1; i < lines.length; i++) {
    if (lines[i].code === "") continue;
    if (lines[i].indent <= headerIndent) break;
    end = i;
  }
  return end;
}

const BRANCH_KW = /^(if|elif|for|while|except|and |or |case )/;
const RISKY = /\b(open|requests\.\w+|urllib|json\.loads|json\.load|socket\.|subprocess\.|os\.remove|shutil\.|int|float)\s*\(/;

export function analyzePy(filePath: string, text: string, config: CleanCodeConfig): RawFinding[] {
  const findings: RawFinding[] = [];
  const lines = prepare(text);
  const on = (id: Parameters<typeof ruleEnabled>[1]) => ruleEnabled(config, id);
  const lim = (id: Parameters<typeof ruleLimit>[1], d: number) => ruleLimit(config, id, d);
  const add = (
    ruleId: RawFinding["ruleId"],
    startLine: number,
    message: string,
    endLine?: number,
    symbolName?: string
  ) => findings.push({ ruleId, filePath, startLine, endLine, message, symbolName });

  const totalLines = lines.length;
  const fileMax = lim("maxFileLines", DEFAULT_LIMITS.maxFileLines);
  if (on("maxFileLines") && totalLines > fileMax) {
    add("maxFileLines", 1, `File has ${totalLines} lines (limit ${fileMax}).`, totalLines);
  }

  // Duplication is handled at project level; here we run the structural rules.
  const importNames = new Map<string, number>();
  const identUse = new Map<string, number>();
  for (const l of lines) {
    for (const m of l.code.matchAll(/[A-Za-z_][A-Za-z0-9_]*/g)) {
      identUse.set(m[0], (identUse.get(m[0]) ?? 0) + 1);
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.code === "") continue;

    // imports
    let m = l.code.match(/^import\s+([A-Za-z_][\w.]*)(?:\s+as\s+([A-Za-z_]\w*))?/);
    if (m) importNames.set(m[2] ?? m[1].split(".")[0], l.n);
    m = l.code.match(/^from\s+[\w.]+\s+import\s+(.+)$/);
    if (m) {
      for (const part of m[1].split(",")) {
        const name = part.trim().split(/\s+as\s+/).pop()!.trim().replace(/[()]/g, "");
        if (name && name !== "*") importNames.set(name, l.n);
      }
    }

    // def / class
    const defMatch = l.code.match(/^(async\s+def|def|class)\s+([A-Za-z_]\w*)/);
    if (defMatch) {
      const isClass = defMatch[1] === "class";
      const name = defMatch[2];
      const end = blockEnd(lines, i, l.indent);
      const span = lines[end].n - l.n + 1;

      if (on("requireClearVariableNames") && isVagueName(name)) {
        add("requireClearVariableNames", l.n, `Unclear ${isClass ? "class" : "function"} name: "${name}".`, undefined, name);
      }

      if (!isClass) {
        const fnMax = lim("maxFunctionLines", DEFAULT_LIMITS.maxFunctionLines);
        if (on("maxFunctionLines") && span > fnMax) {
          add("maxFunctionLines", l.n, `Function ${name} has ${span} lines (limit ${fnMax}).`, lines[end].n, name);
        }

        // parameters: gather until the closing paren
        let sig = l.code;
        for (let j = i + 1; j <= end && !sig.includes(")"); j++) sig += " " + lines[j].code;
        const params = sig.slice(sig.indexOf("(") + 1, sig.lastIndexOf(")"));
        const paramList = params
          .split(",")
          .map((p) => p.trim().split(/[:=]/)[0].trim())
          .filter((p) => p && p !== "self" && p !== "cls" && !p.startsWith("*"));
        const paramMax = lim("maxParameters", DEFAULT_LIMITS.maxParameters);
        if (on("maxParameters") && paramList.length > paramMax) {
          add("maxParameters", l.n, `Function ${name} takes ${paramList.length} parameters (limit ${paramMax}).`, undefined, name);
        }
        for (const p of paramList) {
          if (on("requireClearVariableNames") && isVagueName(p)) {
            add("requireClearVariableNames", l.n, `Unclear parameter name: "${p}".`, undefined, name);
          }
        }

        // approximate complexity = number of branches in the body + 1
        let branches = 1;
        for (let j = i + 1; j <= end; j++) {
          if (BRANCH_KW.test(lines[j].code)) branches++;
          branches += (lines[j].code.match(/\b(and|or)\b/g) ?? []).length;
        }
        const cxMax = lim("maxComplexity", DEFAULT_LIMITS.maxComplexity);
        if (on("maxComplexity") && branches > cxMax) {
          add("maxComplexity", l.n, `Function ${name} has complexity ${branches} (limit ${cxMax}).`, lines[end].n, name);
        }

        const cxThreshold = ruleOption(config, "requireDocumentationForComplexCode", "complexityThreshold", DEFAULT_LIMITS.docComplexityThreshold);
        const firstBody = lines[i + 1];
        const hasDocstring = firstBody && /^(["']{3}|r?["']{3})/.test(firstBody.code);
        if (on("requireDocumentationForComplexCode") && branches >= cxThreshold && !hasDocstring) {
          add("requireDocumentationForComplexCode", l.n, `Function ${name} has complexity ${branches} with no docstring.`, lines[end].n, name);
        }

        if (
          on("requireSingleResponsibility") &&
          span > fnMax * 1.5 &&
          branches > cxMax * 1.5
        ) {
          add("requireSingleResponsibility", l.n, `Function ${name} is long (${span}) and complex (${branches}) — likely multiple responsibilities.`, lines[end].n, name);
        }
      } else {
        const methodMax = ruleOption(config, "requireSingleResponsibility", "maxMethods", DEFAULT_LIMITS.maxMethods);
        let methods = 0;
        for (let j = i + 1; j <= end; j++) {
          if (lines[j].indent === l.indent + 4 && /^(async\s+def|def)\s/.test(lines[j].code)) methods++;
        }
        if (on("requireSingleResponsibility") && methods > methodMax) {
          add("requireSingleResponsibility", l.n, `Class ${name} has ${methods} methods (limit ${methodMax}).`, undefined, name);
        }
      }
      continue;
    }

    // nesting depth (indent / 4, ignoring the enclosing def/class level)
    if (on("maxNestingDepth") && /^(if|elif|else|for|while|with|try|except)\b/.test(l.code)) {
      const depth = Math.floor(l.indent / 4);
      const nestMax = lim("maxNestingDepth", DEFAULT_LIMITS.maxNestingDepth);
      if (depth > nestMax) {
        add("maxNestingDepth", l.n, `Nesting depth ${depth} (limit ${nestMax}).`);
      }
    }

    // empty except
    if (on("forbidEmptyCatchBlocks") && /^except\b.*:$/.test(l.code)) {
      const body = lines.slice(i + 1).find((x) => x.code !== "");
      if (body && /^(pass|\.\.\.)$/.test(body.code) && body.indent > l.indent) {
        add("forbidEmptyCatchBlocks", l.n, "Empty except block (pass).");
      }
    }

    // print
    if (on("forbidDebugStatements") && /^print\s*\(/.test(l.code)) {
      add("forbidDebugStatements", l.n, "Debug statement: print().");
    }
    if (on("forbidDebugStatements") && /\bbreakpoint\s*\(/.test(l.code)) {
      add("forbidDebugStatements", l.n, "breakpoint() statement.");
    }

    // secrets
    if (on("forbidHardcodedSecrets")) {
      const asg = l.code.match(/^([A-Za-z_]\w*)\s*=\s*(['"])(.*?)\2\s*$/);
      if (asg) {
        const hit = secretAssignment(asg[1], asg[3]);
        if (hit) add("forbidHardcodedSecrets", l.n, `${hit}.`);
      } else {
        const anyStr = secretInString(l.code);
        if (anyStr) add("forbidHardcodedSecrets", l.n, `${anyStr}.`);
      }
    }

    // requireErrorHandling: a failure-prone call outside try
    if (on("requireErrorHandling") && RISKY.test(l.code) && !/^\s*(try\b|except\b)/.test(l.raw)) {
      const inTry = enclosingTry(lines, i);
      if (!inTry && !l.code.includes("try:")) {
        add("requireErrorHandling", l.n, "Failure-prone operation without error handling (try/except).");
      }
    }
  }

  // unused imports
  if (on("detectUnusedCode")) {
    for (const [name, ln] of importNames) {
      if ((identUse.get(name) ?? 0) <= 1) {
        add("detectUnusedCode", ln, `Unused import: "${name}".`);
      }
    }
  }

  return findings;
}

function enclosingTry(lines: Line[], idx: number): boolean {
  const myIndent = lines[idx].indent;
  for (let i = idx - 1; i >= 0; i--) {
    const l = lines[i];
    if (l.code === "") continue;
    if (l.indent < myIndent) {
      if (/^try\s*:/.test(l.code)) return true;
      if (/^(def|class|async\s+def)\b/.test(l.code)) return false;
    }
  }
  return false;
}
