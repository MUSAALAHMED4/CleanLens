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
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { buildPreset, detectPreset, type PresetName } from "./configuration/presets";
import { loadConfig, writeConfig } from "./configuration/configLoader";
import { CONFIG_FILENAME } from "./configuration/types";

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
    vscode.commands.registerCommand("cleanCodeTracker.initializeProject", initializeProject),
    vscode.commands.registerCommand("cleanCodeTracker.configureRules", configureRules),
    vscode.commands.registerCommand("cleanCodeTracker.runAnalysis", () => runAnalysis(store))
  );
}

async function listTopLevelFiles(root: string): Promise<Set<string>> {
  const entries = await fs.readdir(root, { withFileTypes: true });
  return new Set(entries.filter((e) => e.isFile()).map((e) => e.name));
}

async function initializeProject(): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("افتح مجلد مشروع أولاً.");
    return;
  }

  const detected = detectPreset(await listTopLevelFiles(root));
  const presets: { label: string; value: PresetName }[] = [
    { label: "JavaScript / TypeScript", value: "javascript" },
    { label: "React", value: "react" },
    { label: "Python", value: "python" },
    { label: "Django", value: "django" },
  ];
  const pick = await vscode.window.showQuickPick(
    presets.map((p) => ({ label: p.label, description: p.value === detected ? "مُقترَح" : undefined, value: p.value })),
    { title: `اختر قالب القواعد لإنشاء ${CONFIG_FILENAME}`, placeHolder: `مُقترَح: ${detected}` }
  );
  if (!pick) return;

  const config = buildPreset(pick.value);
  const preview = JSON.stringify(config, null, 2);
  const confirm = await vscode.window.showInformationMessage(
    `سيُنشأ ${CONFIG_FILENAME} بقالب ${pick.value} (${Object.keys(config.rules).length} قاعدة). متابعة؟`,
    { modal: true, detail: preview.slice(0, 900) },
    "إنشاء"
  );
  if (confirm !== "إنشاء") return;

  try {
    const target = await writeConfig(root, config);
    const doc = await vscode.workspace.openTextDocument(target);
    await vscode.window.showTextDocument(doc);
    vscode.window.showInformationMessage(`تم إنشاء ${CONFIG_FILENAME}. راجع القواعد ثم شغّل Run Analysis.`);
  } catch (err) {
    vscode.window.showErrorMessage((err as Error).message);
  }
}

async function configureRules(): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("افتح مجلد مشروع أولاً.");
    return;
  }
  const target = path.join(root, CONFIG_FILENAME);
  try {
    await fs.access(target);
  } catch {
    const create = await vscode.window.showInformationMessage(
      `لا يوجد ${CONFIG_FILENAME}. هل تريد تهيئته الآن؟`,
      "Initialize Project"
    );
    if (create) await initializeProject();
    return;
  }
  const doc = await vscode.workspace.openTextDocument(target);
  await vscode.window.showTextDocument(doc);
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

      try {
        const { source, warnings } = await loadConfig(root);
        warnings.forEach((w) => vscode.window.showWarningMessage(w));
        if (source === "default") {
          // نكمل التحليل بالقواعد الافتراضية
        }
      } catch (err) {
        vscode.window.showErrorMessage((err as Error).message);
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
