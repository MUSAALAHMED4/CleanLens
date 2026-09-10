import * as vscode from "vscode";
import * as path from "node:path";
import type { CleanCodeConfig, RuleId } from "../configuration/types";
import { RULE_TITLES } from "../configuration/types";
import type { ProjectReport, Severity, Violation } from "../types";
import { analyzerFor } from "../analyzers/runAnalyzers";
import { toViolation } from "../analyzers/model";

const SOURCE = "CleanLens";

function toDiagnosticSeverity(s: Severity): vscode.DiagnosticSeverity {
  switch (s) {
    case "critical":
    case "high":
      return vscode.DiagnosticSeverity.Error;
    case "medium":
      return vscode.DiagnosticSeverity.Warning;
    default:
      return vscode.DiagnosticSeverity.Information;
  }
}

function lineRange(startLine: number, endLine: number | undefined): vscode.Range {
  const start = Math.max(0, startLine - 1);
  const end = Math.max(start, (endLine ?? startLine) - 1);
  return new vscode.Range(start, 0, end, Number.MAX_SAFE_INTEGER);
}

function toDiagnostic(v: Violation): vscode.Diagnostic {
  const title = RULE_TITLES[v.ruleId as RuleId] ?? v.ruleId;
  const d = new vscode.Diagnostic(
    lineRange(v.startLine, v.endLine),
    `${title}: ${v.message}`,
    toDiagnosticSeverity(v.severity)
  );
  d.source = SOURCE;
  d.code = v.ruleId;
  return d;
}

/**
 * Owns the DiagnosticCollection. Two feeds:
 * - `setFromReport` after a full analysis (all 14 rules, every file).
 * - `refreshDocument` while editing one file (file-scoped rules only — no
 *   cross-file duplicate detection, no attribution).
 *
 * The full-analysis diagnostics are retained per file so that a file's live
 * feed can be swapped back to the complete set when live diagnostics are
 * turned off, the document is closed, or its buffer stops being analyzable.
 */
export class DiagnosticsManager {
  private readonly collection = vscode.languages.createDiagnosticCollection("cleanlens");
  private readonly debounce = new Map<string, NodeJS.Timeout>();
  private readonly reportByFile = new Map<string, vscode.Diagnostic[]>();
  private config: CleanCodeConfig | undefined;

  get disposable(): vscode.Disposable {
    return this.collection;
  }

  setConfig(config: CleanCodeConfig | undefined): void {
    this.config = config;
  }

  private liveEnabled(): boolean {
    // Prefer `cleanlens.liveDiagnostics`; fall back to the deprecated
    // `cleanCodeTracker.liveDiagnostics` only when it was explicitly set.
    const cfg = vscode.workspace.getConfiguration();
    const explicit = (key: string): boolean | undefined => {
      const i = cfg.inspect<boolean>(key);
      return i?.workspaceFolderValue ?? i?.workspaceValue ?? i?.globalValue;
    };
    return (
      explicit("cleanlens.liveDiagnostics") ??
      explicit("cleanCodeTracker.liveDiagnostics") ??
      true
    );
  }

  /** Replace all diagnostics with the ones from a completed project analysis. */
  setFromReport(report: ProjectReport, root: string): void {
    this.reportByFile.clear();
    for (const v of report.violations) {
      const abs = path.isAbsolute(v.filePath) ? v.filePath : path.join(root, v.filePath);
      const key = vscode.Uri.file(abs).toString();
      const list = this.reportByFile.get(key) ?? [];
      list.push(toDiagnostic(v));
      this.reportByFile.set(key, list);
    }
    this.collection.clear();
    for (const [key, diags] of this.reportByFile) {
      this.collection.set(vscode.Uri.parse(key), diags);
    }
  }

  clear(): void {
    this.reportByFile.clear();
    this.collection.clear();
  }

  /** Restore a document's diagnostics to the last full-analysis result (empty if none). */
  restoreDocument(uri: vscode.Uri): void {
    const key = uri.toString();
    clearTimeout(this.debounce.get(key));
    this.debounce.delete(key);
    this.collection.set(uri, this.reportByFile.get(key) ?? []);
  }

  /** Debounced re-analysis of a single open document. */
  scheduleDocument(doc: vscode.TextDocument, root: string): void {
    if (!this.liveEnabled()) return;
    const key = doc.uri.toString();
    clearTimeout(this.debounce.get(key));
    this.debounce.set(
      key,
      setTimeout(() => {
        this.debounce.delete(key);
        this.refreshDocument(doc, root);
      }, 400)
    );
  }

  refreshDocument(doc: vscode.TextDocument, root: string): void {
    if (doc.uri.scheme !== "file") return;

    // Live feed unavailable — fall back to the last full-analysis diagnostics.
    if (!this.liveEnabled() || !this.config) {
      this.restoreDocument(doc.uri);
      return;
    }

    const rel = path.relative(root, doc.uri.fsPath).split(path.sep).join("/");
    if (rel.startsWith("..")) return; // outside the workspace

    const analyze = analyzerFor(rel);
    if (!analyze) return;

    let diags: vscode.Diagnostic[];
    try {
      diags = analyze(rel, doc.getText(), this.config).map((f) =>
        toDiagnostic(toViolation(f, this.config!))
      );
    } catch {
      return; // unparsable buffer mid-edit — keep the previous diagnostics
    }
    this.collection.set(doc.uri, diags);
  }

  dispose(): void {
    for (const t of this.debounce.values()) clearTimeout(t);
    this.debounce.clear();
    this.reportByFile.clear();
    this.collection.dispose();
  }
}
