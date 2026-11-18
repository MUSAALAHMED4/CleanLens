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
import { StressService } from "./performance/stressService";
import { PerformancePanel } from "./performance/performancePanel";
import { PerformanceProvider } from "./performance/performanceTree";
import { addStressProject } from "./performance/stressProjects";
import { StressAlerts } from "./performance/stressAlerts";
import { uiLang, withUiParams } from "./performance/l10n";

function workspaceRoot(): string | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
}

export function activate(context: vscode.ExtensionContext): void {
  const store = new ReportStore();
  const diagnostics = new DiagnosticsManager();
  context.subscriptions.push(diagnostics.disposable, { dispose: () => diagnostics.dispose() });

  context.subscriptions.push(
    vscode.window.registerTreeDataProvider("cleanlens.dashboard", new DashboardProvider(store)),
    vscode.window.registerTreeDataProvider("cleanlens.developers", new DevelopersProvider(store)),
    vscode.window.registerTreeDataProvider("cleanlens.violations", new ViolationsProvider(store))
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("cleanlens.initializeProject", () => initializeProject(diagnostics)),
    vscode.commands.registerCommand("cleanlens.configureRules", configureRules),
    vscode.commands.registerCommand("cleanlens.runAnalysis", () => runAnalysis(store, diagnostics, context)),
    vscode.commands.registerCommand("cleanlens.openDashboard", () =>
      DashboardPanel.show(store.report, () => runAnalysis(store, diagnostics, context))
    )
  );

  store.onDidChange(() => DashboardPanel.update(store.report));

  setUpPerformance(context);

  setUpLiveDiagnostics(context, diagnostics);
}

/** «الأداء» / Performance: the bundled stress-service, run from the sidebar and a webview panel. */
function setUpPerformance(context: vscode.ExtensionContext): void {
  const service = new StressService(context);
  const tree = new PerformanceProvider(service);
  const openPanel = (): Promise<void> =>
    PerformancePanel.show(service).catch((err: Error) => {
      vscode.window.showErrorMessage(`CleanLens Performance: ${err.message}`);
    });

  context.subscriptions.push(
    service,
    tree,
    // a notification with the reason whenever a test ends, even with the panel closed
    new StressAlerts(service, openPanel),
    vscode.window.registerTreeDataProvider("cleanlens.performance", tree),
    vscode.commands.registerCommand("cleanlens.openPerformance", openPanel),
    vscode.commands.registerCommand("cleanlens.openPerformanceInBrowser", async () => {
      try {
        const url = await service.ensureStarted();
        const external = (await vscode.env.asExternalUri(vscode.Uri.parse(url))).toString(true);
        await vscode.env.openExternal(vscode.Uri.parse(withUiParams(external, service.prefs)));
      } catch (err) {
        vscode.window.showErrorMessage(`CleanLens Performance: ${(err as Error).message}`);
      }
    }),
    vscode.commands.registerCommand("cleanlens.stopPerformance", () => service.stop()),
    vscode.commands.registerCommand("cleanlens.addStressProject", async () => {
      try {
        const name = await addStressProject(service);
        if (name) PerformancePanel.projectsChanged();
        return name;
      } catch (err) {
        vscode.window.showErrorMessage(`CleanLens Performance: ${(err as Error).message}`);
        return undefined;
      }
    }),
    vscode.commands.registerCommand("cleanlens.showPerformanceLog", () => service.showOutput()),
    vscode.commands.registerCommand("cleanlens.refreshPerformance", () => tree.refresh()),
    vscode.commands.registerCommand("cleanlens.openPerformanceReport", async (file: string) => {
      // Each test writes an Arabic and an English report: open the one for VS Code's language.
      const english = file.replace(/_ar\.html$/, ".html");
      const target = uiLang() !== "ar" && english !== file && (await exists(english)) ? english : file;
      await vscode.env.openExternal(vscode.Uri.file(target));
    }),
    vscode.commands.registerCommand("cleanlens.openPerformanceReportsFolder", () =>
      vscode.env.openExternal(vscode.Uri.file(service.reportsDir))
    )
  );
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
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
      if (
        e.affectsConfiguration("cleanlens.liveDiagnostics") ||
        e.affectsConfiguration("cleanCodeTracker.liveDiagnostics")
      ) {
        void reloadConfig();
      }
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
    if (create) await vscode.commands.executeCommand("cleanlens.initializeProject");
    return;
  }
  const doc = await vscode.workspace.openTextDocument(target);
  await vscode.window.showTextDocument(doc);
}

function readSettings(): import("./core/analyzeRepository").ExtensionSettings {
  const c = vscode.workspace.getConfiguration("cleanlens");
  const analysis: { maxCommits?: number; since?: string } = {};
  const maxCommits = c.get<number>("analysis.maxCommits");
  if (typeof maxCommits === "number") analysis.maxCommits = maxCommits;
  const since = c.get<string>("analysis.since");
  if (since) analysis.since = since;
  return {
    exclude: c.get<string[]>("exclude", []),
    excludeGenerated: c.get<boolean>("excludeGenerated", true),
    excludeMigrations: c.get<boolean>("excludeMigrations", true),
    excludeLockFiles: c.get<boolean>("excludeLockFiles", true),
    mergeSameNameAuthors: c.get<boolean>("mergeSameNameAuthors", true),
    analysis,
    scoring: { minLinesForRanking: c.get<number>("scoring.minLinesForRanking", 1000) },
  };
}

async function runAnalysis(
  store: ReportStore,
  diagnostics: DiagnosticsManager,
  context: vscode.ExtensionContext
): Promise<void> {
  const root = workspaceRoot();
  if (!root) {
    vscode.window.showErrorMessage("Open a project folder first.");
    return;
  }

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "CleanLens", cancellable: true },
    async (progress, token) => {
      const controller = new AbortController();
      token.onCancellationRequested(() => controller.abort());
      const cacheEnabled = vscode.workspace
        .getConfiguration("cleanlens")
        .get<boolean>("cache.enabled", true);
      let report;
      try {
        report = await analyzeRepository(root, {
          settings: readSettings(),
          cache: cacheEnabled,
          cacheDir: context.globalStorageUri.fsPath,
          signal: controller.signal,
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
      DashboardPanel.show(report, () => runAnalysis(store, diagnostics, context));
      vscode.window.showInformationMessage(
        `${report.developerCount} developers · ${report.totalViolations} violations (${report.unattributedViolations} unattributed) · ${report.analyzedFiles} files.`
      );
    }
  );
}

export function deactivate(): void {}
