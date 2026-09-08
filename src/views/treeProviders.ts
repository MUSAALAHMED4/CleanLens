import * as vscode from "vscode";
import * as path from "node:path";
import type { ProjectReport } from "../types";
import { RULE_TITLES, type RuleId } from "../configuration/types";

export class ReportStore {
  private _report: ProjectReport | undefined;
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  get report(): ProjectReport | undefined {
    return this._report;
  }

  set report(value: ProjectReport | undefined) {
    this._report = value;
    this._onDidChange.fire();
  }
}

function severityLabel(s: string): string {
  return { critical: "حرجة", high: "مرتفعة", medium: "متوسطة", low: "منخفضة" }[s] ?? s;
}

class SimpleItem extends vscode.TreeItem {
  constructor(label: string, description?: string) {
    super(label, vscode.TreeItemCollapsibleState.None);
    this.description = description;
  }
}

export class DashboardProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: ReportStore) {
    store.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r) {
      return [new SimpleItem("لم يُجرَ تحليل بعد", "شغّل: Run Analysis")];
    }
    return [
      new SimpleItem("عدد المطورين", String(r.developerCount)),
      new SimpleItem("إجمالي المخالفات", String(r.totalViolations)),
      new SimpleItem("الملفات المحللة", String(r.analyzedFiles)),
      new SimpleItem("آخر تحليل", new Date(r.generatedAt).toLocaleString()),
    ];
  }
}

export class DevelopersProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: ReportStore) {
    store.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r) return [new SimpleItem("—")];
    return r.developers.map((d) => {
      const item = new SimpleItem(
        d.displayName,
        `${d.cleanCodeScore}% · ${d.violationCount} مخالفة · ${d.activeDays} يوم`
      );
      item.tooltip = `أول مساهمة: ${d.firstContribution.slice(0, 10)}\nآخر مساهمة: ${d.lastContribution.slice(0, 10)}\n${d.emails.join(", ")}`;
      return item;
    });
  }
}

export class ViolationsProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly store: ReportStore) {
    store.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  getChildren(): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r || r.violations.length === 0) return [new SimpleItem("لا مخالفات")];
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
    return r.violations.slice(0, 500).map((v) => {
      const title = RULE_TITLES[v.ruleId as RuleId] ?? v.ruleId;
      const item = new SimpleItem(`[${severityLabel(v.severity)}] ${title}`, `${v.filePath}:${v.startLine}`);
      item.tooltip = v.message;
      const abs = path.isAbsolute(v.filePath) ? v.filePath : path.join(root, v.filePath);
      item.command = {
        command: "vscode.open",
        title: "فتح",
        arguments: [
          vscode.Uri.file(abs),
          { selection: new vscode.Range(v.startLine - 1, 0, v.startLine - 1, 0) },
        ],
      };
      return item;
    });
  }
}
