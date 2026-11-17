import * as vscode from "vscode";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import type { StressService } from "./stressService";

interface ReportSummary {
  file: string;
  mtime: number;
  title: string;
  target: string;
  stable?: number;
  broke?: number;
  peak?: number;
}

type Node = { kind: "action" | "status" | "reports" | "empty" } | { kind: "report"; report: ReportSummary };

const MAX_REPORTS = 30;

/** Sidebar view "Performance": start the stress test page and browse past reports (English, like the other CleanLens views). */
export class PerformanceProvider implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly service: StressService) {
    this.disposables.push(service.onDidChange(() => this.refresh()));
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(vscode.Uri.file(service.reportsDir), "*_ar.html")
    );
    watcher.onDidCreate(() => this.refresh());
    watcher.onDidDelete(() => this.refresh());
    this.disposables.push(watcher);
  }

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(node: Node): vscode.TreeItem {
    switch (node.kind) {
      case "action": {
        const item = new vscode.TreeItem("Run a stress test");
        item.iconPath = new vscode.ThemeIcon("pulse");
        item.tooltip = "How many users your site or API can take, where it breaks, and why.";
        item.command = { command: "cleanlens.openPerformance", title: "Open" };
        return item;
      }
      case "status": {
        const url = this.service.url;
        const item = new vscode.TreeItem(url ? "Service running" : "Service stopped");
        item.description = url ? url.replace(/^http:\/\//, "").replace(/\/$/, "") : undefined;
        item.iconPath = new vscode.ThemeIcon(url ? "circle-filled" : "circle-outline");
        item.contextValue = url ? "perfRunning" : "perfStopped";
        item.command = { command: "cleanlens.showPerformanceLog", title: "Show log" };
        return item;
      }
      case "reports": {
        const item = new vscode.TreeItem("Reports", vscode.TreeItemCollapsibleState.Expanded);
        item.iconPath = new vscode.ThemeIcon("history");
        return item;
      }
      case "empty":
        return new vscode.TreeItem("No reports yet");
      case "report": {
        const r = node.report;
        const item = new vscode.TreeItem(r.target || r.title || r.file);
        item.description = describe(r);
        item.tooltip = `${r.title}\n${r.target}\n${new Date(r.mtime).toLocaleString()}\n${r.file}`;
        item.iconPath = new vscode.ThemeIcon(r.broke ? "error" : "pass");
        item.command = {
          command: "cleanlens.openPerformanceReport",
          title: "Open report",
          arguments: [path.join(this.service.reportsDir, r.file)],
        };
        return item;
      }
    }
  }

  async getChildren(node?: Node): Promise<Node[]> {
    if (!node) return [{ kind: "action" }, { kind: "status" }, { kind: "reports" }];
    if (node.kind !== "reports") return [];
    const reports = await readReports(this.service.reportsDir);
    return reports.length ? reports.map((report) => ({ kind: "report", report })) : [{ kind: "empty" }];
  }

  dispose(): void {
    while (this.disposables.length) this.disposables.pop()?.dispose();
    this._onDidChangeTreeData.dispose();
  }
}

function describe(r: ReportSummary): string {
  const parts: string[] = [];
  if (r.stable !== undefined) parts.push(`stable ${r.stable}`);
  if (r.broke !== undefined) parts.push(`broke ${r.broke}`);
  if (r.peak !== undefined) parts.push(`${r.peak} req/s`);
  parts.push(new Date(r.mtime).toLocaleDateString());
  return parts.join(" · ");
}

async function readReports(dir: string): Promise<ReportSummary[]> {
  let names: string[];
  try {
    names = (await fs.readdir(dir)).filter((n) => n.endsWith("_ar.html"));
  } catch {
    return [];
  }
  const out = await Promise.all(
    names.map(async (file): Promise<ReportSummary> => {
      const stat = await fs.stat(path.join(dir, file));
      const summary: ReportSummary = { file, mtime: stat.mtimeMs, title: "", target: "" };
      try {
        const raw = JSON.parse(await fs.readFile(path.join(dir, file.slice(0, -8) + ".json"), "utf8"));
        summary.title = raw.title ?? "";
        summary.target = raw.meta?.target ?? raw.meta?.api ?? "";
        const cap = raw.groups?.[0]?.capacity ?? {};
        summary.stable = cap.max_stable_users ?? undefined;
        summary.broke = cap.break?.level ?? undefined;
        summary.peak = cap.peak_ok_rps ?? undefined;
      } catch {
        /* report without its .json: show the file name only */
      }
      return summary;
    })
  );
  return out.sort((a, b) => b.mtime - a.mtime).slice(0, MAX_REPORTS);
}
