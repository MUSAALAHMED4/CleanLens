import * as vscode from "vscode";
import {
  ReportStore,
  DashboardProvider,
  DevelopersProvider,
  ViolationsProvider,
} from "./views/treeProviders";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { buildPreset, detectPreset, type PresetName } from "./configuration/presets";
import { writeConfig, loadConfig } from "./configuration/configLoader";
import { CONFIG_FILENAME, LOCAL_CONFIG_FILENAME } from "./configuration/types";
import { analyzeRepository, AnalysisError } from "./core/analyzeRepository";
import { DashboardPanel } from "./views/dashboardPanel";
import { DiagnosticsManager } from "./views/diagnostics";

function workspaceRoot(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

export function activate(context: vscode.ExtensionContext): void {
  const store = new ReportStore();
  const diagnostics = new DiagnosticsManager();
  context.subscriptions.push(diagnostics.disposable, { dispose: () => diagnostics.dispose() });

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("cleanCodeTracker.dashboard", new DashboardProvider(store)),
    vscode.window.registerTreeDataProvider("cleanCodeTracker.developers", new DevelopersProvider(store)),
    vscode.window.registerTreeDataProvider("cleanCodeTracker.violations", new ViolationsProvider(store))
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("cleanCodeTracker.initializeProject", () => initializeProject(diagnostics)),
    vscode.commands.registerCommand("cleanCodeTracker.configureRules", configureRules),
    vscode.commands.registerCommand("cleanCodeTracker.runAnalysis", () => runAnalysis(store, diagnostics)),
    vscode.commands.registerCommand("cleanCodeTracker.openDashboard", () =>
      DashboardPanel.show(store.report, () => runAnalysis(store, diagnostics))
    )
  );

  store.onDidChange(() => DashboardPanel.update(store.report));

  setUpLiveDiagnostics(context, diagnostics);
}

/** Wires editor events to the file-scoped diagnostics feed. */
function setUpLiveDiagnostics(context: vscode.ExtensionContext, diagnostics: DiagnosticsManager): void {
  const root = workspaceRoot();
  if (!root) return;

  const reloadConfig = async (): Promise<void> => {
    try {
      diagnostics.setConfig((await loadConfig(root)).config);
      for (const doc of vscode.workspace.textDocuments) diagnostics.refreshDocument(doc, root);
    } catch {
      diagnostics.setConfig(undefined);
    }
  };
  void reloadConfig();

  const watcher = vscode.workspace.createFileSystemWatcher(
    `**/{${CONFIG_FILENAME},${LOCAL_CONFIG_FILENAME}}`
  );
  watcher.onDidChange(reloadConfig);
  watcher.onDidCreate(reloadConfig);
  watcher.onDidDelete(reloadConfig);

  context.subscriptions.push(
    watcher,
    vscode.workspace.onDidChangeTextDocument((e) => diagnostics.scheduleDocument(e.document, root)),
    vscode.workspace.onDidOpenTextDocument((doc) => diagnostics.refreshDocument(doc, root)),
    vscode.workspace.onDidSaveTextDocument((doc) => diagnostics.refreshDocument(doc, root)),
    vscode.workspace.onDidCloseTextDocument((doc) => diagnostics.restoreDocument(doc.uri)),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("cleanCodeTracker.liveDiagnostics")) void reloadConfig();
    })
  );

  for (const doc of vscode.workspace.textDocuments) diagnostics.refreshDocument(doc, root);
}

async function listTopLevelFiles(root: string): Promise<Set<string>> {
  const entries = await fs.readdir(root, { withFileTypes: true });
  return new Set(entries.filter((e) => e.isFile()).map((e) => e.name));
}

async function initializeProject(diagnostics: DiagnosticsManager): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Open a project folder first.");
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
    presets.map((p) => ({ label: p.label, description: p.value === detected ? "suggested" : undefined, value: p.value })),
    { title: `Choose the rule preset for ${CONFIG_FILENAME}`, placeHolder: `Suggested: ${detected}` }
  );
  if (!pick) return;

  const config = buildPreset(pick.value);
  const preview = JSON.stringify(config, null, 2);
  const confirm = await vscode.window.showInformationMessage(
    `${CONFIG_FILENAME} will be created with the ${pick.value} preset (${Object.keys(config.rules).length} rules). Continue?`,
    { modal: true, detail: preview.slice(0, 900) },
    "Create"
  );
  if (confirm !== "Create") return;

  try {
    const target = await writeConfig(root, config);
    diagnostics.setConfig(config);
    const doc = await vscode.workspace.openTextDocument(target);
    await vscode.window.showTextDocument(doc);
    vscode.window.showInformationMessage(`Created ${CONFIG_FILENAME}. Review the rules, then run Run Analysis.`);
  } catch (err) {
    vscode.window.showErrorMessage((err as Error).message);
  }
}

async function configureRules(): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Open a project folder first.");
    return;
  }
  const target = path.join(root, CONFIG_FILENAME);
  try {
    await fs.access(target);
  } catch {
    const create = await vscode.window.showInformationMessage(
      `No ${CONFIG_FILENAME} found. Initialize it now?`,
      "Initialize Project"
    );
    if (create) await vscode.commands.executeCommand("cleanCodeTracker.initializeProject");
    return;
  }
  const doc = await vscode.workspace.openTextDocument(target);
  await vscode.window.showTextDocument(doc);
}

async function runAnalysis(store: ReportStore, diagnostics: DiagnosticsManager): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Open a project folder first.");
    return;
  }

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "Clean Code Tracker", cancellable: false },
    async (progress) => {
      let report;
      try {
        report = await analyzeRepository(root, {
          onWarning: (w) => vscode.window.showWarningMessage(w),
          onStage: (s) => {
            const suffix = s.done !== undefined ? ` (${s.done}/${s.total})` : "";
            progress.report({ message: s.message + suffix });
          },
        });
      } catch (err) {
        if (err instanceof AnalysisError) {
          vscode.window.showErrorMessage(err.message);
          return;
        }
        throw err;
      }

      store.report = report;
      diagnostics.setFromReport(report, root);
      DashboardPanel.show(report, () => runAnalysis(store, diagnostics));
      vscode.window.showInformationMessage(
        `${report.developerCount} developers · ${report.totalViolations} violations (${report.unattributedViolations} unattributed) · ${report.analyzedFiles} files.`
      );
    }
  );
}

export function deactivate(): void {}
