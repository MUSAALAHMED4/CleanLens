import * as vscode from "vscode";
import * as path from "node:path";
import type { ProjectReport } from "../types";
import { renderDashboardDocument, nonce } from "./dashboardHtml";
import { violationsXlsx, type ViolationFilter } from "../export/violationsExport";

/** Single Webview panel that shows the project report. */
export class DashboardPanel {
  private static current: DashboardPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly disposables: vscode.Disposable[] = [];
  private report: ProjectReport | undefined;

  static show(report: ProjectReport | undefined, onRun: () => void): void {
    if (DashboardPanel.current) {
      DashboardPanel.current.panel.reveal();
      DashboardPanel.current.setReport(report);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      "cleanlens.dashboard",
      "CleanLens",
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    DashboardPanel.current = new DashboardPanel(panel, onRun);
    DashboardPanel.current.setReport(report);
  }

  static update(report: ProjectReport | undefined): void {
    DashboardPanel.current?.setReport(report);
  }

  private constructor(panel: vscode.WebviewPanel, private readonly onRun: () => void) {
    this.panel = panel;
    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.onDidReceiveMessage(
      (msg: { type: string; file?: string; line?: number } & ViolationFilter) => {
        if (msg.type === "run") this.onRun();
        if (msg.type === "exportExcel") void this.exportExcel({ term: msg.term, severities: msg.severities });
        if (msg.type === "open" && msg.file) this.openFile(msg.file, msg.line ?? 1);
      },
      null,
      this.disposables
    );
  }

  private setReport(report: ProjectReport | undefined): void {
    this.report = report;
    this.panel.webview.html = renderDashboardDocument(report, { nonce: nonce() });
  }

  /** Saves the violations matching the table's filters as an .xlsx file. */
  private async exportExcel(filter: ViolationFilter): Promise<void> {
    if (!this.report) return;
    const { data, count } = violationsXlsx(this.report, filter);
    if (!count) {
      vscode.window.showInformationMessage("No violations match the current filters.");
      return;
    }
    const root = vscode.workspace.workspaceFolders?.[0]?.uri;
    const fileName = `cleanlens-violations-${new Date().toISOString().slice(0, 10)}.xlsx`;
    const target = await vscode.window.showSaveDialog({
      title: "Export violations to Excel",
      defaultUri: root ? vscode.Uri.joinPath(root, fileName) : undefined,
      filters: { "Excel workbook": ["xlsx"] },
      saveLabel: "Export",
    });
    if (!target) return;
    try {
      await vscode.workspace.fs.writeFile(target, data);
    } catch (err) {
      vscode.window.showErrorMessage(`CleanLens: could not save ${path.basename(target.fsPath)}: ${(err as Error).message}`);
      return;
    }
    const choice = await vscode.window.showInformationMessage(
      `Exported ${count.toLocaleString()} violations to ${path.basename(target.fsPath)}.`,
      "Open",
      "Show in folder"
    );
    if (choice === "Open") await vscode.env.openExternal(target);
    if (choice === "Show in folder") await vscode.commands.executeCommand("revealFileInOS", target);
  }

  private openFile(relFile: string, line: number): void {
    const root = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath ?? "";
    const abs = path.isAbsolute(relFile) ? relFile : path.join(root, relFile);
    vscode.window.showTextDocument(vscode.Uri.file(abs), {
      selection: new vscode.Range(Math.max(0, line - 1), 0, Math.max(0, line - 1), 0),
    });
  }

  private dispose(): void {
    DashboardPanel.current = undefined;
    this.panel.dispose();
    while (this.disposables.length) this.disposables.pop()?.dispose();
  }
}
