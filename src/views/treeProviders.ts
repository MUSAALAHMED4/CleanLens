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
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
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
    title: "Open",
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
    if (!r) return [new SimpleItem("No analysis yet", "Run: Run Analysis")];
    return [
      new SimpleItem("Developers", String(r.developerCount)),
      new SimpleItem("Total violations", String(r.totalViolations)),
      new SimpleItem("Unattributed", String(r.unattributedViolations)),
      new SimpleItem("Analyzed files", String(r.analyzedFiles)),
      new SimpleItem("Analyzed commits", String(r.analyzedCommits ?? 0)),
      new SimpleItem("Last analysis", new Date(r.generatedAt).toLocaleString()),
    ];
  }
}

/** Root node for a developer; carries the id to fetch its children. */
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
      return own.length ? own.slice(0, 500).map(violationItem) : [new SimpleItem("No violations")];
    }

    const nodes: vscode.TreeItem[] = r.developers.map((d) => {
      const scoreLabel = d.cleanCodeScore === null ? "—" : `${d.cleanCodeScore}/100`;
      const sc = d.scoreByCategory;
      const b = d.breakdown;
      const rankSuffix = d.rankable === false ? " · not ranked" : "";
      const node = new DeveloperNode(
        d.displayName,
        `${scoreLabel} · ${d.violationCount} new · ${Math.round((d.contributionPercent ?? 0) * 100)}% contrib${rankSuffix}`,
        d.id
      );
      node.tooltip = [
        d.cleanCodeScore === null
          ? "Clean Code Score: — (no analysed code)"
          : `Clean Code Score: ${d.cleanCodeScore}/100 (duplication ${sc.duplication.subScore} · structure ${sc.structure.subScore} · hygiene ${sc.hygiene.subScore})`,
        `Analyzed lines: ${d.analyzedLines ?? d.attributedCodeLines} · Confidence: ${d.confidenceLevel ?? "—"}`,
        `New: ${b?.introduced ?? d.violationCount} · Fixed: ${b?.fixed ?? 0} · Existing: ${b?.existing ?? 0} (info) · Unattributed: ${b?.unattributed ?? 0} (info)`,
        `Weighted violations: ${d.weightedViolationPoints} · Net quality impact: ${b?.netQualityImpact ?? 0}`,
        `Contribution: ${Math.round((d.contributionPercent ?? 0) * 100)}% (size of contribution — separate from the score)`,
        `First contribution: ${d.firstContribution.slice(0, 10)}`,
        `Last contribution: ${d.lastContribution.slice(0, 10)}`,
        d.emails.join(", "),
      ].join("\n");
      return node;
    });

    if (r.unattributedViolations > 0) {
      nodes.push(
        new DeveloperNode("Unattributed", `${r.unattributedViolations} violations`, null)
      );
    }
    return nodes;
  }
}

export class ViolationsProvider extends ReportTree {
  getChildren(): vscode.TreeItem[] {
    const r = this.store.report;
    if (!r || r.violations.length === 0) return [new SimpleItem("No violations")];
    return r.violations.slice(0, 1000).map(violationItem);
  }
}
