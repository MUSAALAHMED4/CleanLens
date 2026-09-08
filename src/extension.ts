import * as vscode from "vscode";
import { GitService } from "./git/gitService";
import { aggregateContributors, toDevelopers } from "./git/contributors";
import {
  ReportStore,
  DashboardProvider,
  DevelopersProvider,
  ViolationsProvider,
} from "./views/treeProviders";
import type { ProjectReport } from "./types";

function workspaceRoot(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

export function activate(context: vscode.ExtensionContext): void {
  const store = new ReportStore();

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("cleanCodeTracker.dashboard", new DashboardProvider(store)),
    vscode.window.registerTreeDataProvider("cleanCodeTracker.developers", new DevelopersProvider(store)),
    vscode.window.registerTreeDataProvider("cleanCodeTracker.violations", new ViolationsProvider(store))
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("cleanCodeTracker.initializeProject", async () => {
      vscode.window.showInformationMessage("Initialize Project: قيد التنفيذ (المرحلة الثالثة).");
    }),
    vscode.commands.registerCommand("cleanCodeTracker.configureRules", async () => {
      vscode.window.showInformationMessage("Configure Rules: قيد التنفيذ (المرحلة الثالثة).");
    }),
    vscode.commands.registerCommand("cleanCodeTracker.runAnalysis", () => runAnalysis(store))
  );
}

async function runAnalysis(store: ReportStore): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("افتح مجلد مشروع أولاً.");
    return;
  }

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "Clean Code Tracker: تحليل Git", cancellable: false },
    async () => {
      const git = new GitService(root);
      if (!(await git.isRepository())) {
        vscode.window.showErrorMessage("المشروع ليس مستودع Git.");
        return;
      }
      if (!(await git.hasCommits())) {
        vscode.window.showErrorMessage("المستودع لا يحتوي على Commits.");
        return;
      }

      const commits = await git.listCommits();
      const developers = toDevelopers(aggregateContributors(commits));

      const report: ProjectReport = {
        generatedAt: new Date().toISOString(),
        developerCount: developers.length,
        totalViolations: 0,
        analyzedFiles: 0,
        developers,
        violations: [],
      };
      store.report = report;
      vscode.window.showInformationMessage(`تم اكتشاف ${developers.length} مطوراً.`);
    }
  );
}

export function deactivate(): void {}
