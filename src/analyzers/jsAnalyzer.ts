import * as ts from "typescript";
import * as path from "node:path";
import type { CleanCodeConfig } from "../configuration/types";
import type { RawFinding } from "./model";
import { ruleEnabled, ruleLimit, ruleOption } from "./model";
import { DEFAULT_LIMITS } from "../configuration/presets";
import { secretAssignment, secretInString } from "./secrets";
import { isUnclearName, isVagueName } from "./names";

export const JS_EXTENSIONS = [".js", ".jsx", ".mjs", ".cjs", ".ts", ".tsx"];

function scriptKind(filePath: string): ts.ScriptKind {
  switch (path.extname(filePath)) {
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".ts":
      return ts.ScriptKind.TS;
    case ".jsx":
      return ts.ScriptKind.JSX;
    default:
      return ts.ScriptKind.JS;
  }
}

const FN_KINDS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.FunctionDeclaration,
  ts.SyntaxKind.FunctionExpression,
  ts.SyntaxKind.ArrowFunction,
  ts.SyntaxKind.MethodDeclaration,
  ts.SyntaxKind.Constructor,
  ts.SyntaxKind.GetAccessor,
  ts.SyntaxKind.SetAccessor,
]);

function isFunctionLike(node: ts.Node): node is ts.FunctionLikeDeclarationBase {
  return FN_KINDS.has(node.kind);
}

/** Cyclomatic complexity within the function body, without descending into nested functions. */
function complexity(fn: ts.FunctionLikeDeclarationBase): number {
  let score = 1;
  const walk = (node: ts.Node): void => {
    switch (node.kind) {
      case ts.SyntaxKind.IfStatement:
      case ts.SyntaxKind.ConditionalExpression:
      case ts.SyntaxKind.ForStatement:
      case ts.SyntaxKind.ForInStatement:
      case ts.SyntaxKind.ForOfStatement:
      case ts.SyntaxKind.WhileStatement:
      case ts.SyntaxKind.DoStatement:
      case ts.SyntaxKind.CatchClause:
        score++;
        break;
      case ts.SyntaxKind.CaseClause:
        if ((node as ts.CaseClause).statements.length > 0) score++;
        break;
      case ts.SyntaxKind.BinaryExpression: {
        const op = (node as ts.BinaryExpression).operatorToken.kind;
        if (
          op === ts.SyntaxKind.AmpersandAmpersandToken ||
          op === ts.SyntaxKind.BarBarToken ||
          op === ts.SyntaxKind.QuestionQuestionToken
        ) {
          score++;
        }
        break;
      }
    }
    if (node !== fn && isFunctionLike(node)) return;
    ts.forEachChild(node, walk);
  };
  if (fn.body) walk(fn.body);
  return score;
}

function withinTry(node: ts.Node): boolean {
  let cur: ts.Node | undefined = node.parent;
  let child: ts.Node = node;
  while (cur) {
    if (ts.isTryStatement(cur) && cur.tryBlock === child) return true;
    if (isFunctionLike(cur)) return false;
    child = cur;
    cur = cur.parent;
  }
  return false;
}

function hasCatchChain(node: ts.Node): boolean {
  let cur: ts.Node | undefined = node.parent;
  while (cur && !isFunctionLike(cur)) {
    if (
      ts.isCallExpression(cur) &&
      ts.isPropertyAccessExpression(cur.expression) &&
      (cur.expression.name.text === "catch" || cur.expression.name.text === "then")
    ) {
      return true;
    }
    cur = cur.parent;
  }
  return false;
}

export function analyzeJs(filePath: string, text: string, config: CleanCodeConfig): RawFinding[] {
  const findings: RawFinding[] = [];
  const sf = ts.createSourceFile(
    filePath,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKind(filePath)
  );

  const on = (id: Parameters<typeof ruleEnabled>[1]) => ruleEnabled(config, id);
  const lim = (id: Parameters<typeof ruleLimit>[1], d: number) => ruleLimit(config, id, d);
  const lineOf = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  const add = (
    ruleId: RawFinding["ruleId"],
    startLine: number,
    message: string,
    endLine?: number,
    symbolName?: string
  ) => findings.push({ ruleId, filePath, startLine, endLine, message, symbolName });

  const totalLines = text.length === 0 ? 0 : sf.getLineAndCharacterOfPosition(text.length).line + 1;
  const fileMax = lim("maxFileLines", DEFAULT_LIMITS.maxFileLines);
  if (on("maxFileLines") && totalLines > fileMax) {
    add("maxFileLines", 1, `File has ${totalLines} lines (limit ${fileMax}).`, totalLines);
  }

  // ---- detectUnusedCode: count identifier usages at file scope ----
  const identUse = new Map<string, number>();
  const countIdents = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) identUse.set(node.text, (identUse.get(node.text) ?? 0) + 1);
    ts.forEachChild(node, countIdents);
  };
  countIdents(sf);
  const isExported = (node: ts.Node): boolean =>
    (ts.getCombinedModifierFlags(node as ts.Declaration) & ts.ModifierFlags.Export) !== 0;
  const flagUnused = (name: ts.Identifier, kind: string): void => {
    if (!on("detectUnusedCode")) return;
    if ((identUse.get(name.text) ?? 0) <= 1 && !name.text.startsWith("_")) {
      add("detectUnusedCode", lineOf(name.getStart(sf)), `Unused ${kind}: "${name.text}".`);
    }
  };

  const analyzeFunction = (fn: ts.FunctionLikeDeclarationBase): void => {
    const start = lineOf(fn.getStart(sf));
    const end = lineOf(fn.getEnd());
    const lines = end - start + 1;
    const fnMax = lim("maxFunctionLines", DEFAULT_LIMITS.maxFunctionLines);
    const name =
      fn.name && ts.isIdentifier(fn.name) ? fn.name.text : "(anonymous function)";

    if (on("maxFunctionLines") && lines > fnMax) {
      add("maxFunctionLines", start, `Function ${name} has ${lines} lines (limit ${fnMax}).`, end, name);
    }

    const paramMax = lim("maxParameters", DEFAULT_LIMITS.maxParameters);
    if (on("maxParameters") && fn.parameters.length > paramMax) {
      add("maxParameters", start, `Function ${name} takes ${fn.parameters.length} parameters (limit ${paramMax}).`, undefined, name);
    }

    const cx = complexity(fn);
    const cxMax = lim("maxComplexity", DEFAULT_LIMITS.maxComplexity);
    if (on("maxComplexity") && cx > cxMax) {
      add("maxComplexity", start, `Function ${name} has complexity ${cx} (limit ${cxMax}).`, end, name);
    }

    if (on("requireSingleResponsibility") && lines > fnMax * 1.5 && cx > cxMax * 1.5) {
      add(
        "requireSingleResponsibility",
        start,
        `Function ${name} is long (${lines} lines) and complex (${cx}) — likely doing more than one thing.`,
        end,
        name
      );
    }

    const cxThreshold = ruleOption(config, "requireDocumentationForComplexCode", "complexityThreshold", DEFAULT_LIMITS.docComplexityThreshold);
    if (
      on("requireDocumentationForComplexCode") &&
      cx >= cxThreshold &&
      ts.getJSDocCommentsAndTags(fn).length === 0
    ) {
      add(
        "requireDocumentationForComplexCode",
        start,
        `Function ${name} has complexity ${cx} with no doc comment (JSDoc).`,
        end,
        name
      );
    }

    if (on("requireClearVariableNames") && fn.name && ts.isIdentifier(fn.name) && isVagueName(fn.name.text)) {
      add("requireClearVariableNames", start, `Unclear function name: "${fn.name.text}".`, undefined, name);
    }

    if (ts.isFunctionDeclaration(fn) && fn.name && !isExported(fn)) flagUnused(fn.name, "function");
  };

  const checkSecretNode = (name: string, init: ts.Expression): void => {
    if (!on("forbidHardcodedSecrets")) return;
    let hit: string | null = null;
    if (ts.isStringLiteralLike(init)) hit = secretAssignment(name, init.text);
    else if (ts.isTemplateExpression(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
      hit = secretInString(init.getText(sf));
    }
    if (hit) add("forbidHardcodedSecrets", lineOf(init.getStart(sf)), `${hit}.`);
  };

  const visit = (node: ts.Node, depth: number): void => {
    let nextDepth = depth;
    if (
      ts.isIfStatement(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isSwitchStatement(node)
    ) {
      const isElseIf = ts.isIfStatement(node) && ts.isIfStatement(node.parent) && node.parent.elseStatement === node;
      if (!isElseIf) nextDepth = depth + 1;
      const nestMax = lim("maxNestingDepth", DEFAULT_LIMITS.maxNestingDepth);
      if (on("maxNestingDepth") && nextDepth > nestMax) {
        add("maxNestingDepth", lineOf(node.getStart(sf)), `Nesting depth ${nextDepth} (limit ${nestMax}).`);
      }
    }

    if (isFunctionLike(node)) analyzeFunction(node);

    if ((ts.isClassDeclaration(node) || ts.isClassExpression(node)) && on("requireSingleResponsibility")) {
      const methods = node.members.filter(
        (m) => ts.isMethodDeclaration(m) || ts.isGetAccessor(m) || ts.isSetAccessor(m)
      );
      const maxMethods = ruleOption(config, "requireSingleResponsibility", "maxMethods", DEFAULT_LIMITS.maxMethods);
      if (methods.length > maxMethods) {
        const nm = node.name ? node.name.text : "(anonymous class)";
        add(
          "requireSingleResponsibility",
          lineOf(node.getStart(sf)),
          `Class ${nm} has ${methods.length} methods (limit ${maxMethods}).`,
          undefined,
          nm
        );
      }
    }

    if (ts.isCatchClause(node) && on("forbidEmptyCatchBlocks") && node.block.statements.length === 0) {
      add("forbidEmptyCatchBlocks", lineOf(node.getStart(sf)), "Empty catch block.");
    }

    if (ts.isCallExpression(node) && on("forbidDebugStatements")) {
      const callText = node.expression.getText(sf);
      if (/^console\.(log|debug|info|trace|dir|table)$/.test(callText)) {
        add("forbidDebugStatements", lineOf(node.getStart(sf)), `Debug statement: ${callText}().`);
      }
    }
    if (node.kind === ts.SyntaxKind.DebuggerStatement && on("forbidDebugStatements")) {
      add("forbidDebugStatements", lineOf(node.getStart(sf)), "debugger statement.");
    }

    if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name)) {
      checkSecretNode(node.name.text, node.initializer);
      if (on("requireClearVariableNames") && isUnclearName(node.name.text)) {
        add("requireClearVariableNames", lineOf(node.name.getStart(sf)), `Unclear name: "${node.name.text}".`);
      }
      const atModuleScope = node.parent.parent.parent && ts.isSourceFile(node.parent.parent.parent);
      if (atModuleScope && !isExported(node.parent.parent)) flagUnused(node.name, "variable");
    }
    if (ts.isPropertyAssignment(node) && node.initializer && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name))) {
      checkSecretNode(node.name.getText(sf).replace(/['"]/g, ""), node.initializer);
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken
    ) {
      checkSecretNode(node.left.getText(sf), node.right);
    }

    if (ts.isParameter(node) && ts.isIdentifier(node.name) && on("requireClearVariableNames")) {
      if (isVagueName(node.name.text)) {
        add("requireClearVariableNames", lineOf(node.name.getStart(sf)), `Unclear parameter name: "${node.name.text}".`);
      }
    }

    if (ts.isImportDeclaration(node) && node.importClause && on("detectUnusedCode")) {
      const clause = node.importClause;
      if (clause.name) flagUnused(clause.name, "import");
      if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) flagUnused(el.name, "import");
      }
    }

    if (node.kind === ts.SyntaxKind.AwaitExpression && on("requireErrorHandling")) {
      if (!withinTry(node) && !hasCatchChain(node)) {
        add("requireErrorHandling", lineOf(node.getStart(sf)), "await expression without error handling (try/catch or .catch).");
      }
    }

    ts.forEachChild(node, (c) => visit(c, nextDepth));
  };

  visit(sf, 0);
  return findings;
}
