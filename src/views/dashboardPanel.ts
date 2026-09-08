import * as vscode from "vscode";
import * as path from "node:path";
import type { ProjectReport } from "../types";
import { renderDashboardDocument, nonce } from "./dashboardHtml";

/** Single Webview panel that shows the project report. */
export class DashboardPanel {
  private static current: DashboardPanel | undefined;
  private readonly panel: vscode.WebviewPanel;
  private readonly disposables: vscode.Disposable[] = [];

  static show(report: ProjectReport | undefined, onRun: () => void): void {
    if (DashboardPanel.current) {
      DashboardPanel.current.panel.reveal();
      DashboardPanel.current.setReport(report);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      "cleanCodeTracker.dashboard",
      "Clean Code Tracker",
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
      (msg: { type: string; file?: string; line?: number }) => {
        if (msg.type === "run") this.onRun();
        if (msg.type === "open" && msg.file) this.openFile(msg.file, msg.line ?? 1);
      },
      null,
      this.disposables
    );
  }

  private setReport(report: ProjectReport | undefined): void {
    this.panel.webview.html = renderDashboardDocument(report, { nonce: nonce() });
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
