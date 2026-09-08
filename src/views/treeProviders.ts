import * as vscode from "vscode";
import type { ProjectReport } from "../types";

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
    return r.violations.map((v) => {
      const item = new SimpleItem(
        `[${v.severity}] ${v.ruleId}`,
        `${v.filePath}:${v.startLine}`
      );
      item.command = {
        command: "vscode.open",
        title: "فتح",
        arguments: [
          vscode.Uri.file(v.filePath),
          { selection: new vscode.Range(v.startLine - 1, 0, v.startLine - 1, 0) },
        ],
      };
      return item;
    });
  }
}
