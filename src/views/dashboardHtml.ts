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
  <h1>CleanLens</h1>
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
      <div class="stat"><span>${r.analyzedCommits ?? 0}</span>commits analyzed</div>
      <div class="stat"><span>${new Date(r.generatedAt).toLocaleString("en")}</span>last analysis</div>
    </section>`;

  const rank = (d: (typeof r.developers)[number]): number =>
    d.rankable === false ? 201 : d.cleanCodeScore ?? 202;
  const cards = r.developers
    .slice()
    .sort((a, b) => rank(a) - rank(b))
    .map((d) => {
      const score = d.cleanCodeScore;
      const tone = score === null ? "warn" : score >= 80 ? "good" : score >= 50 ? "warn" : "bad";
      const sc = d.scoreByCategory;
      const b = d.breakdown;
      const contrib = Math.round((d.contributionPercent ?? 0) * 100);
      const notRanked = d.rankable === false
        ? `<div class="subscores">Not ranked — insufficient analysed code</div>`
        : "";
      const scoreBox =
        score === null
          ? `<div class="score ${tone}"><span>— no analysed code</span></div>${notRanked}`
          : `<div class="score ${tone}"><div class="bar" style="width:${score}%"></div><span>${score}/100</span></div>
             <div class="subscores">duplication ${sc.duplication.subScore} · structure ${sc.structure.subScore} · hygiene ${sc.hygiene.subScore}</div>${notRanked}`;
      return `<article class="card">
        <h3>${esc(d.displayName)}</h3>
        ${scoreBox}
        <ul>
          <li>Analyzed lines: <b>${d.analyzedLines ?? d.attributedCodeLines}</b></li>
          <li>Confidence: <b>${esc(d.confidenceLevel ?? "—")}</b></li>
          <li>Contribution: <b>${contrib}%</b> <span class="muted">(size — not the score)</span></li>
          <li>New: <b>${b?.introduced ?? d.violationCount}</b> · Fixed: <b>${b?.fixed ?? 0}</b></li>
          <li>Existing: ${b?.existing ?? 0} · Unattributed: ${b?.unattributed ?? 0} <span class="muted">(info)</span></li>
          <li>Weighted violations: <b>${d.weightedViolationPoints}</b></li>
          <li>Net quality impact: <b>${b?.netQualityImpact ?? 0}</b></li>
          <li>Active days: <b>${d.activeDays}</b></li>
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
        <td>${esc(v.status ?? "?")}${v.confidence ? ` <span class="muted">/${esc(v.confidence)}</span>` : ""}</td>
        <td>${esc(dev?.displayName ?? "—")}</td>
        <td><a class="open" data-file="${esc(v.filePath)}" data-line="${v.startLine}">${esc(v.filePath)}:${v.startLine}</a></td>
      </tr>`;
    })
    .join("");

  return `${stats}
    <section class="cards">${cards || "<p class='empty'>No developers.</p>"}</section>
    <p class="score-note">
      <b>How the Clean Code Score is measured.</b> Only violations a developer
      <b>introduced</b> (first appearing on lines they changed) are counted — not
      pre-existing ones. For each category the weighted points of those violations
      are divided by the 1,000s of lines the developer wrote, blended toward the
      project average (Bayesian shrinkage so a small sample can't inflate it), then
      mapped to 0–100 via <code>100·e^(−density / scale)</code>. The final score is
      <code>duplication×0.30 + structure×0.45 + hygiene×0.25</code>.
      <b>Contribution</b> (how much code you wrote) is shown separately and never
      mixed into the score. Below the ranking threshold a score is shown but not ranked.
    </p>
    <section class="filters">
      <input id="q" type="search" placeholder="Search violations…">
      ${["critical", "high", "medium", "low"]
        .map((s) => `<label><input type="checkbox" class="sev" value="${s}" checked> ${SEVERITY_LABEL[s]}</label>`)
        .join("")}
      <button id="exportXlsx" class="export" type="button" title="Save the violations matching the search and severity filters as an Excel file">Export to Excel</button>
    </section>
    <table>
      <thead><tr><th>Severity</th><th>Rule</th><th>Status</th><th>Introduced by</th><th>Location</th></tr></thead>
      <tbody id="rows">${rows || "<tr><td colspan='5' class='empty'>No violations.</td></tr>"}</tbody>
    </table>
    <nav class="pager" id="pager" hidden>
      <button id="prev" type="button">‹ Prev</button>
      <span id="pageInfo"></span>
      <button id="next" type="button">Next ›</button>
    </nav>`;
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
.score-note { font-size: .78rem; line-height: 1.6; opacity: .8; margin: 0 0 18px; padding: 10px 14px; border-inline-start: 3px solid var(--vscode-textLink-foreground); background: var(--vscode-editorWidget-background); border-radius: 4px; }
.score-note code { font-size: .95em; background: var(--vscode-input-background); padding: 0 4px; border-radius: 3px; }
.muted { opacity: .6; font-size: .92em; }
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
.export { margin-inline-start: auto; background: var(--vscode-button-secondaryBackground, var(--vscode-editorWidget-background)); color: var(--vscode-button-secondaryForeground, var(--vscode-foreground)); border: 1px solid var(--vscode-widget-border); padding: 4px 12px; border-radius: 3px; cursor: pointer; font-size: .82rem; }
.export:hover { background: var(--vscode-button-hoverBackground); color: var(--vscode-button-foreground); }
.export:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
.pager { display: flex; align-items: center; justify-content: center; gap: 14px; margin: 14px 0 4px; font-size: .82rem; }
.pager button { background: var(--vscode-button-secondaryBackground, var(--vscode-editorWidget-background)); color: var(--vscode-button-secondaryForeground, var(--vscode-foreground)); border: 1px solid var(--vscode-widget-border); padding: 4px 12px; border-radius: 3px; cursor: pointer; }
.pager button:disabled { opacity: .4; cursor: default; }
.pager button:not(:disabled):hover { background: var(--vscode-button-hoverBackground); color: var(--vscode-button-foreground); }
`;

const SCRIPT = `
const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;
document.getElementById('run')?.addEventListener('click', () => vscode?.postMessage({ type: 'run' }));
document.addEventListener('click', (e) => {
  const a = e.target.closest('a.open');
  if (a) vscode?.postMessage({ type: 'open', file: a.dataset.file, line: Number(a.dataset.line) });
});
const q = document.getElementById('q');
const sevBoxes = [...document.querySelectorAll('.sev')];
const allRows = [...document.querySelectorAll('#rows tr')].filter(r => r.dataset.sev);
const PAGE_SIZE = 10;
const pager = document.getElementById('pager');
const pageInfo = document.getElementById('pageInfo');
const prevBtn = document.getElementById('prev');
const nextBtn = document.getElementById('next');
let page = 0;

function apply() {
  const term = (q?.value || '').trim().toLowerCase();
  const active = new Set(sevBoxes.filter(b => b.checked).map(b => b.value));
  const matched = allRows.filter(r => active.has(r.dataset.sev) && (!term || r.dataset.text.includes(term)));

  const pages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
  if (page >= pages) page = pages - 1;
  if (page < 0) page = 0;

  const start = page * PAGE_SIZE;
  const shown = new Set(matched.slice(start, start + PAGE_SIZE));
  for (const r of allRows) r.style.display = shown.has(r) ? '' : 'none';

  if (pager) pager.hidden = matched.length <= PAGE_SIZE;
  if (pageInfo) pageInfo.textContent = matched.length
    ? 'Page ' + (page + 1) + ' / ' + pages + '  ·  ' + matched.length + ' violations'
    : 'No violations';
  if (prevBtn) prevBtn.disabled = page === 0;
  if (nextBtn) nextBtn.disabled = page >= pages - 1;
}

function goto(delta) { page += delta; apply(); }
// Export everything the filters match (all pages), not only the page on screen.
document.getElementById('exportXlsx')?.addEventListener('click', () => vscode?.postMessage({
  type: 'exportExcel',
  term: (q?.value || '').trim(),
  severities: sevBoxes.filter(b => b.checked).map(b => b.value),
}));
prevBtn?.addEventListener('click', () => goto(-1));
nextBtn?.addEventListener('click', () => goto(1));
q?.addEventListener('input', () => { page = 0; apply(); });
sevBoxes.forEach(b => b.addEventListener('change', () => { page = 0; apply(); }));
apply();
`;
