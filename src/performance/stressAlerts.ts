import * as vscode from "vscode";
import * as http from "node:http";
import * as path from "node:path";
import { alertFor, type JobState } from "./stressAlertText";
import { pageLang } from "./l10n";
import type { StressService } from "./stressService";

const POLL_MS = 3000;

const BUTTONS = {
  show: { en: "Show the test", ar: "اعرض الفحص", tr: "Testi göster" },
  report: { en: "Open the report", ar: "افتح التقرير", tr: "Raporu aç" },
} as const;

/**
 * Follows the stress test from the extension itself and tells the user, with a VS Code
 * notification, when it ends and why it stopped: a refused login, a site that does not
 * answer, a failed level, an error. It works with the panel hidden or closed.
 */
export class StressAlerts implements vscode.Disposable {
  private timer: NodeJS.Timeout | undefined;
  private readonly told = new Set<string>();
  private since = 0;
  private readonly sub: vscode.Disposable;

  constructor(
    private readonly service: StressService,
    private readonly showPanel: () => unknown
  ) {
    this.sub = service.onDidChange(() => this.sync());
    this.sync();
  }

  private sync(): void {
    if (this.service.running && !this.timer) {
      this.since = Date.now() / 1000;
      this.timer = setInterval(() => void this.poll(), POLL_MS);
    } else if (!this.service.running && this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private async poll(): Promise<void> {
    const url = this.service.url;
    if (!url) return;
    // from=a large number: only the job's state, not its log lines
    const job = await getJson<JobState>(`${url}api/job?from=1000000000`);
    if (!job?.id || job.status === "running" || this.told.has(job.id)) return;
    this.told.add(job.id);
    // a test that ended before this window started watching (or before the service restarted) is old news
    if (!job.ended || job.ended < this.since) return;
    const lang = pageLang(this.service.prefs);
    const alert = alertFor(job, lang);
    if (!alert) return;
    const buttons: string[] = [BUTTONS.show[lang]];
    if (alert.report) buttons.push(BUTTONS.report[lang]);
    const show =
      alert.level === "error"
        ? vscode.window.showErrorMessage
        : alert.level === "warning"
          ? vscode.window.showWarningMessage
          : vscode.window.showInformationMessage;
    const picked = await show(`CleanLens: ${alert.text}`, ...buttons);
    if (picked === BUTTONS.show[lang]) this.showPanel();
    if (picked === BUTTONS.report[lang] && alert.report) {
      await vscode.commands.executeCommand(
        "cleanlens.openPerformanceReport",
        path.join(this.service.reportsDir, alert.report)
      );
    }
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.sub.dispose();
  }
}

function getJson<T>(url: string): Promise<T | undefined> {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 2500 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (d: string) => (body += d));
      res.on("end", () => {
        try {
          resolve(res.statusCode === 200 ? (JSON.parse(body) as T) : undefined);
        } catch {
          resolve(undefined);
        }
      });
    });
    req.on("error", () => resolve(undefined));
    req.on("timeout", () => {
      req.destroy();
      resolve(undefined);
    });
  });
}
