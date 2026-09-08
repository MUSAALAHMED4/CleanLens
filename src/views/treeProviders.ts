import * as vscode from "vscode";
import * as path from "node:path";
import type { ProjectReport, Violation } from "../types";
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

const SEVERITY_LABEL: Record<string, string> = {
  critical: "حرجة",
  high: "مرتفعة",
  medium: "متوسطة",
  low: "منخفضة",
};

const SEVERITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function workspaceRoot(): string {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
}

class SimpleItem extends vscode.TreeItem {
  constructor(
    label: string,
    description?: string,
    collapsible: vscode.TreeItemCollapsibleState = vscode.TreeItemCollapsibleState.None
  ) {
    super(label, collapsible);
    this.description = description;
  }
}

function violationItem(v: Violation): vscode.TreeItem {
  const title = RULE_TITLES[v.ruleId as RuleId] ?? v.ruleId;
  const item = new SimpleItem(`[${SEVERITY_LABEL[v.severity] ?? v.severity}] ${title}`, `${v.filePath}:${v.startLine}`);
  item.tooltip = v.message;
  const abs = path.isAbsolute(v.filePath) ? v.filePath : path.join(workspaceRoot(), v.filePath);
  item.command = {
    command: "vscode.open",
    title: "فتح",
    arguments: [
      vscode.Uri.file(abs),
      { selection: new vscode.Range(Math.max(0, v.startLine - 1), 0, Math.max(0, v.startLine - 1), 0) },
    ],
  };
  return item;
}

abstract class ReportTree implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(protected readonly store: ReportStore) {
    store.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  getTreeItem(element: vscode.TreeItem): vscode.TreeItem {
    return element;
  }

  abstract getChildren(element?: vscode.TreeItem): vscode.TreeItem[];
}

export class DashboardProvider extends ReportTree {
  getChildren(): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r) return [new SimpleItem("لم يُجرَ تحليل بعد", "شغّل: Run Analysis")];
    return [
      new SimpleItem("عدد المطورين", String(r.developerCount)),
      new SimpleItem("إجمالي المخالفات", String(r.totalViolations)),
      new SimpleItem("غير منسوبة", String(r.unattributedViolations)),
      new SimpleItem("الملفات المحللة", String(r.analyzedFiles)),
      new SimpleItem("آخر تحليل", new Date(r.generatedAt).toLocaleString()),
    ];
  }
}

/** عنصر جذر لمطوّر، يحمل معرّفه لجلب أبنائه. */
class DeveloperNode extends SimpleItem {
  constructor(
    label: string,
    description: string,
    readonly developerId: string | null
  ) {
    super(label, description, vscode.TreeItemCollapsibleState.Collapsed);
  }
}

export class DevelopersProvider extends ReportTree {
  getChildren(element?: vscode.TreeItem): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r) return [new SimpleItem("—")];

    if (element instanceof DeveloperNode) {
      const own = r.violations
        .filter((v) => (v.developerId ?? null) === element.developerId)
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
      return own.length ? own.slice(0, 500).map(violationItem) : [new SimpleItem("لا مخالفات")];
    }

    const nodes: vscode.TreeItem[] = r.developers.map((d) => {
      const node = new DeveloperNode(
        d.displayName,
        `${d.cleanCodeScore}% · ${d.violationCount} مخالفة · ${d.activeDays} يوم`,
        d.id
      );
      node.tooltip = [
        `نسبة Clean Code: ${d.cleanCodeScore}%`,
        `النقاط المرجّحة: ${d.weightedViolationPoints}`,
        `الأسطر المنسوبة: ${d.attributedCodeLines}`,
        `أول مساهمة: ${d.firstContribution.slice(0, 10)}`,
        `آخر مساهمة: ${d.lastContribution.slice(0, 10)}`,
        d.emails.join(", "),
      ].join("\n");
      return node;
    });

    if (r.unattributedViolations > 0) {
      nodes.push(
        new DeveloperNode("غير منسوبة", `${r.unattributedViolations} مخالفة`, null)
      );
    }
    return nodes;
  }
}

export class ViolationsProvider extends ReportTree {
  getChildren(): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r || r.violations.length === 0) return [new SimpleItem("لا مخالفات")];
    return r.violations.slice(0, 1000).map(violationItem);
  }
}
