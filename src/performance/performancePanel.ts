import * as vscode from "vscode";
import { nonce } from "../views/dashboardHtml";
import { workspaceFolders, type StressService } from "./stressService";
import { s as str, pageLang, savePagePrefs, withUiParams } from "./l10n";

/** Webview panel that embeds the stress-service UI, in VS Code's language and theme. */
export class PerformancePanel {
  private static current: PerformancePanel | undefined;
  private readonly disposables: vscode.Disposable[] = [];
  private origins = new Set<string>();

  static async show(service: StressService): Promise<void> {
    const local = await vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: "CleanLens: starting the stress test service (the first run installs Python packages)…",
      },
      () => service.ensureStarted()
    );
    if (PerformancePanel.current) {
      PerformancePanel.current.panel.reveal();
      await PerformancePanel.current.load(local);
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      "cleanlens.performance",
      "CleanLens: Stress test",
      vscode.ViewColumn.One,
      { enableScripts: true, retainContextWhenHidden: true }
    );
    PerformancePanel.current = new PerformancePanel(panel, service);
    await PerformancePanel.current.load(local);
  }

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    private readonly service: StressService
  ) {
    panel.onDidDispose(() => this.dispose(), null, this.disposables);
    panel.webview.onDidReceiveMessage(
      (msg: { type?: string; url?: string }) => {
        if (msg.type === "openExternal" && msg.url) void this.openExternal(msg.url);
        if (msg.type === "reload") void PerformancePanel.show(service);
        if (msg.type === "addProject") void this.addProject();
        if (msg.type === "pickFlow") void this.pickFlow();
        if (msg.type === "newFlow") void this.newFlow();
        if (msg.type === "prefs") void savePagePrefs(service.prefs, (msg as { lang?: unknown }).lang, (msg as { theme?: unknown }).theme);
      },
      null,
      this.disposables
    );
    service.onDidChange(
      () => {
        if (!service.running) panel.webview.html = stoppedHtml(service);
      },
      null,
      this.disposables
    );
  }

  private async load(localUrl: string): Promise<void> {
    // Works in remote / Codespaces windows too: maps the local port to one the webview can reach.
    const external = (await vscode.env.asExternalUri(vscode.Uri.parse(localUrl))).toString(true);
    this.origins = new Set([new URL(localUrl).origin, new URL(external).origin]);
    // The page opens in the language and theme last chosen on it (else VS Code's language, light theme).
    this.panel.webview.html = frameHtml(withUiParams(external, this.service.prefs), [...this.origins]);
  }

  /** Only links served by our own stress-service UI are opened (e.g. the Arabic report). */
  private async openExternal(url: string): Promise<void> {
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return;
    }
    if (!this.origins.has(target.origin)) return;
    await vscode.env.openExternal(vscode.Uri.parse(target.toString()));
  }

  /** "Add a project" on the test page: create the project, then tell the page to reload its list. */
  private async addProject(): Promise<void> {
    const name = await vscode.commands.executeCommand<string | undefined>("cleanlens.addStressProject");
    if (name) await this.panel.webview.postMessage({ type: "projectsChanged" });
  }

  /** "Choose a file from the project": VS Code's file dialog in the open project, then hand the path to the page. */
  private async pickFlow(): Promise<void> {
    const folder = workspaceFolders()[0];
    const picked = await vscode.window.showOpenDialog({
      title: "Choose a user-journey (flow) file",
      defaultUri: folder ? vscode.Uri.file(folder) : undefined,
      canSelectMany: false,
      canSelectFolders: false,
      filters: { "Flow files": ["yaml", "yml", "json"] },
      openLabel: "Use this flow",
    });
    if (picked?.[0]) await this.panel.webview.postMessage({ type: "flowPicked", path: picked[0].fsPath });
  }

  /** "Create an example in my project": writes a commented example scenario, opens it, and selects it on the page. */
  private async newFlow(): Promise<void> {
    const folder = workspaceFolders()[0];
    if (!folder) return;
    const dir = vscode.Uri.joinPath(vscode.Uri.file(folder), "stress-tests");
    let file = vscode.Uri.joinPath(dir, "example-scenario.yaml");
    for (let n = 2; await exists(file); n++) file = vscode.Uri.joinPath(dir, `example-scenario-${n}.yaml`);
    await vscode.workspace.fs.createDirectory(dir);
    await vscode.workspace.fs.writeFile(file, Buffer.from(EXAMPLE_SCENARIO, "utf8"));
    await vscode.window.showTextDocument(file, { viewColumn: vscode.ViewColumn.Beside, preview: false });
    await this.panel.webview.postMessage({ type: "flowPicked", path: file.fsPath });
  }

  /** Lets the sidebar command refresh an open panel's project list too. */
  static projectsChanged(): void {
    void PerformancePanel.current?.panel.webview.postMessage({ type: "projectsChanged" });
  }

  private dispose(): void {
    PerformancePanel.current = undefined;
    while (this.disposables.length) this.disposables.pop()?.dispose();
  }
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/** The file "Create an example in my project" writes: every key a first scenario needs, explained. */
const EXAMPLE_SCENARIO = `# A stress-test scenario: what ONE visitor does, step by step.
# Every virtual user runs these steps in order. Edit them to match your site,
# then choose this file on the CleanLens stress test page.

name: Visit, log in and search
base_url: http://localhost:8000      # your site (or set "Site address" on the page)
think_time: 0.5                      # seconds a visitor waits between steps

# Optional: one row per virtual user (columns are used below as \${email}, \${password})
# data:
#   file: users.csv

steps:
  - name: Home page
    url: /

  # A login that returns a token, kept for the next steps
  # - name: Log in
  #   method: POST
  #   url: /api/login
  #   json: {email: "\${email}", password: "\${password}"}
  #   extract: {token: access}          # read "access" from the answer
  # then, in the next steps:  headers: {Authorization: "Bearer \${token}"}

  - name: Search
    url: /api/search
    params: {q: phone}

  - name: Product page
    url: /products/\${rand:1:50}         # a random product per user
    expect: [200, 404]                  # a missing product is fine, not a failure
`;

function frameHtml(src: string, origins: string[]): string {
  const n = nonce();
  const frames = origins.join(" ");
  return `<!doctype html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${frames}; style-src 'unsafe-inline'; script-src 'nonce-${n}';">
<style>html,body{margin:0;padding:0;height:100%;overflow:hidden;background:var(--vscode-editor-background)}
iframe{border:0;width:100%;height:100vh;display:block}</style></head>
<body><iframe src="${src}" title="CleanLens: Stress test" allow="clipboard-read; clipboard-write"></iframe>
<script nonce="${n}">
const vscode = acquireVsCodeApi();
const allowed = ${JSON.stringify(origins)};
const frame = document.querySelector("iframe");
window.addEventListener("message", (e) => {
  const d = e.data;
  if (!d || typeof d.type !== "string") return;
  // From the extension: pass "projects changed" on to the test page.
  if (e.source !== frame.contentWindow) {
    const target = new URL(frame.src).origin;
    if (d.type === "projectsChanged") frame.contentWindow.postMessage({ type: "cleanlens-projects-changed" }, target);
    if (d.type === "flowPicked") frame.contentWindow.postMessage({ type: "cleanlens-flow-picked", path: d.path }, target);
    return;
  }
  // From the test page (our own stress-service origin only).
  if (!allowed.includes(e.origin)) return;
  if (d.type === "cleanlens-open" && typeof d.url === "string") vscode.postMessage({ type: "openExternal", url: d.url });
  if (d.type === "cleanlens-add-project") vscode.postMessage({ type: "addProject" });
  if (d.type === "cleanlens-pick-flow") vscode.postMessage({ type: "pickFlow" });
  if (d.type === "cleanlens-new-flow") vscode.postMessage({ type: "newFlow" });
  if (d.type === "cleanlens-prefs") vscode.postMessage({ type: "prefs", lang: d.lang, theme: d.theme });
});
</script></body></html>`;
}

function stoppedHtml(service: StressService): string {
  const n = nonce();
  const lang = pageLang(service.prefs);
  return `<!doctype html>
<html lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${n}';">
<style>body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);padding:24px}
button{background:var(--vscode-button-background);color:var(--vscode-button-foreground);border:0;border-radius:999px;padding:8px 18px;cursor:pointer}</style></head>
<body><p>${str("serviceStopped", {}, lang)}</p>
<button id="r">${str("startAgain", {}, lang)}</button>
<script nonce="${n}">
const vscode = acquireVsCodeApi();
document.getElementById("r").addEventListener("click", () => vscode.postMessage({ type: "reload" }));
</script></body></html>`;
}
