import type { ProjectReport } from "../types";
import { RULE_TITLES, type RuleId } from "../configuration/types";

const SEVERITY_LABEL: Record<string, string> = {
  critical: "critical",
  high: "high",
  medium: "medium",
  low: "low",
};

export function nonce(): string {
  return Array.from({ length: 16 }, () => Math.floor(Math.random() * 36).toString(36)).join("");
}

function esc(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );
}

/** Builds a complete HTML document for the panel. `standalone` adds fallback colors for viewing outside VS Code. */
export function renderDashboardDocument(
  report: ProjectReport | undefined,
  opts: { nonce: string; standalone?: boolean } = { nonce: "preview" }
): string {
  const n = opts.nonce;
  const csp = `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${n}';`;
  const body = report
    ? renderReport(report)
    : `<p class="empty">No analysis yet. Click "Re-run analysis".</p>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<style>${opts.standalone ? FALLBACK_VARS : ""}${STYLE}</style>
</head>
<body>
<header>
  <h1>Clean Code Tracker</h1>
  <button id="run">Re-run analysis</button>
</header>
${body}
<script nonce="${n}">${SCRIPT}</script>
</body>
</html>`;
}

function renderReport(r: ProjectReport): string {
  const stats = `
    <section class="stats">
      <div class="stat"><span>${r.developerCount}</span>developers</div>
      <div class="stat"><span>${r.totalViolations}</span>violations</div>
      <div class="stat"><span>${r.unattributedViolations}</span>unattributed</div>
      <div class="stat"><span>${r.analyzedFiles}</span>files analyzed</div>
      <div class="stat"><span>${new Date(r.generatedAt).toLocaleString("en")}</span>last analysis</div>
    </section>`;

  const cards = r.developers
    .slice()
    .sort((a, b) => (a.cleanCodeScore ?? 101) - (b.cleanCodeScore ?? 101))
    .map((d) => {
      const score = d.cleanCodeScore;
      const tone = score === null ? "warn" : score >= 80 ? "good" : score >= 50 ? "warn" : "bad";
      const sc = d.scoreByCategory;
      const scoreBox =
        score === null
          ? `<div class="score ${tone}"><span>— no surviving code</span></div>`
          : `<div class="score ${tone}"><div class="bar" style="width:${score}%"></div><span>${score}%</span></div>
             <div class="subscores">duplication ${sc.duplication.subScore} · structure ${sc.structure.subScore} · hygiene ${sc.hygiene.subScore}</div>`;
      return `<article class="card">
        <h3>${esc(d.displayName)}</h3>
        ${scoreBox}
        <ul>
          <li>Violations: <b>${d.violationCount}</b></li>
          <li>Weighted points: <b>${d.weightedViolationPoints}</b></li>
          <li>Attributed lines: <b>${d.attributedCodeLines}</b></li>
          <li>Active days: <b>${d.activeDays}</b></li>
          <li>First contribution: ${esc(d.firstContribution.slice(0, 10))}</li>
          <li>Last contribution: ${esc(d.lastContribution.slice(0, 10))}</li>
        </ul>
      </article>`;
    })
    .join("");

  const rows = r.violations
    .map((v) => {
      const dev = r.developers.find((d) => d.id === v.developerId);
      const ruleTitle = RULE_TITLES[v.ruleId as RuleId] ?? v.ruleId;
      const text = esc((v.filePath + " " + ruleTitle + " " + (dev?.displayName ?? "")).toLowerCase());
      return `<tr data-sev="${v.severity}" data-text="${text}">
        <td><span class="pill ${v.severity}">${SEVERITY_LABEL[v.severity] ?? v.severity}</span></td>
        <td>${esc(ruleTitle)}</td>
        <td>${esc(dev?.displayName ?? "Unattributed")}</td>
        <td><a class="open" data-file="${esc(v.filePath)}" data-line="${v.startLine}">${esc(v.filePath)}:${v.startLine}</a></td>
      </tr>`;
    })
    .join("");

  return `${stats}
    <section class="cards">${cards || "<p class='empty'>No developers.</p>"}</section>
    <section class="filters">
      <input id="q" type="search" placeholder="Search violations…">
      ${["critical", "high", "medium", "low"]
        .map((s) => `<label><input type="checkbox" class="sev" value="${s}" checked> ${SEVERITY_LABEL[s]}</label>`)
        .join("")}
    </section>
    <table>
      <thead><tr><th>Severity</th><th>Rule</th><th>Developer</th><th>Location</th></tr></thead>
      <tbody id="rows">${rows || "<tr><td colspan='4' class='empty'>No violations.</td></tr>"}</tbody>
    </table>`;
}

const FALLBACK_VARS = `
:root {
  --vscode-font-family: -apple-system, "Segoe UI", system-ui, sans-serif;
  --vscode-foreground: #cfd3dc; --vscode-editor-background: #1e1e1e;
  --vscode-editorWidget-background: #252526; --vscode-widget-border: #3c3c3c;
  --vscode-input-background: #3c3c3c; --vscode-input-foreground: #cfd3dc;
  --vscode-button-background: #0e639c; --vscode-button-foreground: #fff;
  --vscode-button-hoverBackground: #1177bb; --vscode-textLink-foreground: #4daafc;
}
body { background: var(--vscode-editor-background); }
`;

const STYLE = `
* { box-sizing: border-box; }
body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h1 { font-size: 1.2rem; margin: 0; }
button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: 0; padding: 6px 14px; cursor: pointer; border-radius: 3px; }
button:hover { background: var(--vscode-button-hoverBackground); }
.empty { opacity: .7; padding: 12px 0; }
.stats { display: flex; flex-wrap: wrap; gap: 10px; margin: 16px 0; }
.stat { background: var(--vscode-editorWidget-background); border: 1px solid var(--vscode-widget-border); border-radius: 6px; padding: 10px 14px; font-size: .8rem; opacity: .85; }
.stat span { display: block; font-size: 1.3rem; font-weight: 700; opacity: 1; margin-bottom: 2px; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; margin-bottom: 20px; }
.card { background: var(--vscode-editorWidget-background); border: 1px solid var(--vscode-widget-border); border-radius: 8px; padding: 14px; }
.card h3 { margin: 0 0 10px; font-size: 1rem; }
.card ul { list-style: none; padding: 0; margin: 10px 0 0; font-size: .82rem; line-height: 1.7; }
.score { position: relative; height: 22px; background: var(--vscode-input-background); border-radius: 4px; overflow: hidden; }
.score .bar { position: absolute; inset-block: 0; inset-inline-start: 0; }
.score span { position: relative; padding: 0 8px; line-height: 22px; font-size: .8rem; font-weight: 700; }
.score.good .bar { background: rgba(64,192,120,.45); }
.score.warn .bar { background: rgba(224,176,64,.45); }
.score.bad .bar { background: rgba(224,96,96,.45); }
.subscores { margin-top: 4px; font-size: .74rem; opacity: .75; }
.filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 10px; }
#q { flex: 1; min-width: 180px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, var(--vscode-widget-border)); padding: 6px 10px; border-radius: 3px; }
.filters label { font-size: .82rem; }
table { width: 100%; border-collapse: collapse; font-size: .84rem; }
th, td { text-align: start; padding: 6px 8px; border-bottom: 1px solid var(--vscode-widget-border); }
th { position: sticky; top: 0; background: var(--vscode-editor-background); }
.pill { padding: 1px 8px; border-radius: 10px; font-size: .75rem; }
.pill.critical { background: rgba(224,96,96,.3); }
.pill.high { background: rgba(224,140,96,.3); }
.pill.medium { background: rgba(224,196,96,.25); }
.pill.low { background: rgba(140,160,180,.25); }
a.open { color: var(--vscode-textLink-foreground); cursor: pointer; text-decoration: none; }
a.open:hover { text-decoration: underline; }
`;

const SCRIPT = `
const vscode = acquireVsCodeApi();
document.getElementById('run')?.addEventListener('click', () => vscode.postMessage({ type: 'run' }));
document.addEventListener('click', (e) => {
  const a = e.target.closest('a.open');
  if (a) vscode.postMessage({ type: 'open', file: a.dataset.file, line: Number(a.dataset.line) });
});
const q = document.getElementById('q');
const sevBoxes = [...document.querySelectorAll('.sev')];
function apply() {
  const term = (q?.value || '').trim().toLowerCase();
  const active = new Set(sevBoxes.filter(b => b.checked).map(b => b.value));
  for (const row of document.querySelectorAll('#rows tr')) {
    if (!row.dataset.sev) continue;
    const ok = active.has(row.dataset.sev) && (!term || row.dataset.text.includes(term));
    row.style.display = ok ? '' : 'none';
  }
}
q?.addEventListener('input', apply);
sevBoxes.forEach(b => b.addEventListener('change', apply));
`;
