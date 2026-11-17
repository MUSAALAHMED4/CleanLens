import * as vscode from "vscode";
import { spawn, type ChildProcess } from "node:child_process";
import { promises as fs } from "node:fs";
import * as http from "node:http";
import * as net from "node:net";
import * as path from "node:path";

/** Where the bundled stress-service lives inside the extension. */
export const SERVICE_FOLDER = path.join("performance", "stress-service");

/** Scripts the service runs directly; zip packaging can drop their executable bit. */
const EXECUTABLES = ["stress", path.join("servers", "detect-specs.sh"), path.join("servers", "with-server.sh")];

/** First run creates a Python venv and installs the requirements, which can take a while. */
const START_TIMEOUT_MS = 5 * 60_000;

/**
 * Runs the bundled stress-service web UI (`./stress ui`) on 127.0.0.1 as a child process.
 * One server per VS Code window; the venv, reports and run state live in the extension's
 * global storage so they survive extension updates.
 */
export class StressService implements vscode.Disposable {
  private proc: ChildProcess | undefined;
  private port: number | undefined;
  private starting: Promise<string> | undefined;
  private readonly output = vscode.window.createOutputChannel("CleanLens Performance");
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  constructor(private readonly context: vscode.ExtensionContext) {}

  /** Where the page's language / theme choice is remembered. */
  get prefs(): vscode.Memento {
    return this.context.globalState;
  }

  get serviceDir(): string {
    return this.context.asAbsolutePath(SERVICE_FOLDER);
  }

  get dataDir(): string {
    return path.join(this.context.globalStorageUri.fsPath, "stress-service");
  }

  get reportsDir(): string {
    return path.join(this.dataDir, "reports");
  }

  /** The local URL of the running UI, or undefined when it is not running. */
  get url(): string | undefined {
    return this.proc && this.port ? `http://127.0.0.1:${this.port}/` : undefined;
  }

  get running(): boolean {
    return this.url !== undefined;
  }

  /** Starts the UI if needed and resolves with its local URL once it answers. */
  ensureStarted(): Promise<string> {
    if (this.url && !this.starting) return Promise.resolve(this.url);
    this.starting ??= this.start().finally(() => (this.starting = undefined));
    return this.starting;
  }

  private async start(): Promise<string> {
    if (process.platform === "win32") {
      throw new Error("Stress testing needs bash and Python 3 (macOS or Linux). Use WSL on Windows.");
    }
    await fs.mkdir(this.dataDir, { recursive: true });
    await Promise.all(
      EXECUTABLES.map((rel) => fs.chmod(path.join(this.serviceDir, rel), 0o755).catch(() => undefined))
    );

    const port = await freePort();
    this.output.appendLine(`Starting stress-service UI on 127.0.0.1:${port} (data: ${this.dataDir})`);
    const proc = spawn("bash", [path.join(this.serviceDir, "stress"), "ui", "--no-open", "--port", String(port)], {
      cwd: this.serviceDir,
      env: {
        ...process.env,
        STRESS_DATA_DIR: this.dataDir,
        // The open project: the test page lists its flow files and lets you pick one.
        STRESS_WORKSPACE: workspaceFolders().join(path.delimiter),
        PYTHONUNBUFFERED: "1",
      },
      detached: true, // own process group, so stopping it also stops a running test
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.proc = proc;
    this.port = port;
    proc.stdout?.on("data", (d: Buffer) => this.output.append(d.toString()));
    proc.stderr?.on("data", (d: Buffer) => this.output.append(d.toString()));

    const exited = new Promise<never>((_, reject) => {
      proc.once("error", (err) => reject(err));
      proc.once("exit", (code) => reject(new Error(`stress-service exited (code ${code}). See the "CleanLens Performance" output.`)));
    });
    proc.once("exit", () => {
      if (this.proc === proc) {
        this.proc = undefined;
        this.port = undefined;
        this._onDidChange.fire();
      }
    });

    const url = `http://127.0.0.1:${port}/`;
    try {
      await Promise.race([waitUntilUp(url, START_TIMEOUT_MS), exited]);
    } catch (err) {
      this.output.show(true);
      this.stop();
      throw err;
    }
    this._onDidChange.fire();
    return url;
  }

  /** Stops the UI and any test it is running (SIGINT first so the scripts can clean up). */
  stop(): void {
    const proc = this.proc;
    if (!proc?.pid) return;
    this.proc = undefined;
    this.port = undefined;
    const signalGroup = (sig: NodeJS.Signals): void => {
      try {
        process.kill(-proc.pid!, sig);
      } catch {
        /* already gone */
      }
    };
    signalGroup("SIGINT");
    setTimeout(() => proc.exitCode === null && signalGroup("SIGKILL"), 10_000).unref();
    this.output.appendLine("Stopped stress-service UI.");
    this._onDidChange.fire();
  }

  showOutput(): void {
    this.output.show();
  }

  dispose(): void {
    this.stop();
    this.output.dispose();
    this._onDidChange.dispose();
  }
}

/** Local folders open in this VS Code window. */
export function workspaceFolders(): string[] {
  return (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === "file").map((f) => f.uri.fsPath);
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const port = (srv.address() as net.AddressInfo).port;
      srv.close(() => resolve(port));
    });
  });
}

async function waitUntilUp(url: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await answers(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("stress-service did not start in time. See the \"CleanLens Performance\" output.");
}

function answers(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2000 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}
