# Clean Code Tracker

**English** · [العربية](README.ar.md)

Analyzes a Git repository **entirely on your machine**, shows every contributor and their activity, links each **Clean Code** violation to the developer who last touched that code, and computes an estimated quality score per developer.

It ships as **two front-ends over one analysis core**:

- a **VS Code extension** — an interactive dashboard, plus **inline diagnostics** that underline violations in the editor as you type;
- a **`clean-code-tracker` CLI** — the same report as text or JSON, for team reports, CI, and pre-commit gates.

> **Privacy:** all analysis runs locally. No source code and no developer data ever leaves your machine, and no sign-in is required. See [docs/PRIVACY.md](docs/PRIVACY.md).

---

## Table of contents

- [What it produces](#what-it-produces)
- [Two ways to run it](#two-ways-to-run-it)
- [Quick start](#quick-start)
- [How it works — the pipeline](#how-it-works--the-pipeline)
  - [1. Git checks](#1-git-checks)
  - [2. Loading the rules](#2-loading-the-rules)
  - [3. Extracting developers](#3-extracting-developers)
  - [4. Scanning the code](#4-scanning-the-code)
  - [5. Attributing violations with git blame](#5-attributing-violations-with-git-blame)
  - [6. Scoring](#6-scoring)
  - [7. Display](#7-display)
- [The 14 rules in detail](#the-14-rules-in-detail)
- [Configuration file](#configuration-file)
- [VS Code commands](#vs-code-commands)
- [Inline editor diagnostics](#inline-editor-diagnostics)
- [Settings](#settings)
- [CLI manual](#cli-manual)
- [Performance](#performance)
- [Limitations you must communicate to your team](#limitations-you-must-communicate-to-your-team)
- [Project structure](#project-structure)
- [Development](#development)

---

## What it produces

A report with project-level totals and a card per developer:

```text
Developers: 5
Total violations: 124
Unattributed: 3
Analyzed files: 287

Musa
  Clean Code score: 73
    duplication 88 · structure 72 · hygiene 78
  Violations: 39
  Weighted points: 118
  Attributed lines: 3,140
  Active days: 24
  First contribution: 2026-01-10
  Last contribution:  2026-09-07
```

The score is the mean of three sub-scores so a problem in one dimension does not
read as an across-the-board failure. A developer with no surviving code in `HEAD`
scores `—`, not 100.

In the extension, clicking any violation opens the file at the exact line. In the CLI, the same numbers are printed to stdout (or emitted as JSON).

---

## Two ways to run it

| | VS Code extension | `clean-code-tracker` CLI |
|---|---|---|
| **Best for** | a developer at work — see your own violations, click to open the file | scheduled team reports, CI, pre-commit gates |
| **Output** | interactive dashboard: cards, search, severity filters | text or `--json` on stdout |
| **Needs** | the project open in VS Code | one command; runs headless on a server |
| **Automation** | no | yes — `--fail-on` returns a non-zero exit code |
| **Entry point** | [src/extension.ts](src/extension.ts) | [src/cli/index.ts](src/cli/index.ts) |

Both call the same function, [`analyzeRepository`](src/core/analyzeRepository.ts) — identical rules, identical numbers.

---

## Quick start

### In VS Code

1. Open a folder that contains a Git repository.
2. Run **Clean Code Tracker: Initialize Project** from the Command Palette — it detects the project type, proposes a rule preset (JavaScript / React / Python / Django), and writes `.clean-code-tracker.json` after you confirm.
3. Run **Clean Code Tracker: Run Analysis**.
4. The Dashboard opens automatically; reopen it any time with **Clean Code Tracker: Open Dashboard**.

### In the terminal

```bash
# from a package that has it installed
clean-code-tracker

# or without installing (once published)
npx clean-code-tracker --violations
```

If there is no `.clean-code-tracker.json`, the CLI falls back to built-in defaults (with a warning on stderr). Use `--preset <name>` to pick a different baseline without a config file.

---

## How it works — the pipeline

Both front-ends call [`analyzeRepository(root, options)`](src/core/analyzeRepository.ts). Seven steps run in order:

```
1. Git checks  →  2. Load rules  →  3. Extract developers
                        ↓
4. Scan code files (14 rules)  →  5. Attribute violations (git blame)  →  6. Score
                        ↓
                   7. Display (Dashboard / stdout)
```

Steps 1–6 are shared code with no VS Code dependency. Only step 7 differs between the extension and the CLI.

### 1. Git checks

[src/git/gitService.ts](src/git/gitService.ts)

```bash
git rev-parse --is-inside-work-tree   # is this a repository?
git rev-parse HEAD                    # does it have any commits?
```

If either fails the analysis stops with a clear message (not a Git repo / no commits). In code this is an `AnalysisError`; the extension shows it as a notification, the CLI prints `error: …` to stderr and exits `2`.

### 2. Loading the rules

[src/configuration/configLoader.ts](src/configuration/configLoader.ts) · [src/configuration/configValidator.ts](src/configuration/configValidator.ts)

- Reads `.clean-code-tracker.json` from the project root (skipped when the CLI is given `--preset`).
- Validates it: `version` must be `1`, every rule name must be one of the known 14, every `severity` must be `low|medium|high|critical`, every `limit` must be a positive number, `options` must be numbers/booleans. **Any error stops the analysis and is shown to you.**
- If `.clean-code-tracker.local.json` exists, its rules are merged **on top** of the official ones — this is per-developer and never changes the official report. It belongs in `.gitignore`.
- If there is no config file at all, built-in defaults are used and a warning is emitted.

### 3. Extracting developers

[src/git/contributors.ts](src/git/contributors.ts)

```bash
git log --no-merges --format="%aN|%aE|%aI"
```

Each line yields **name · email · ISO date**. Commits are grouped by lowercased email:

| Field | How it is computed |
|---|---|
| **Active days** | the set of distinct calendar days (`YYYY-MM-DD`); 5 commits on one day counts as one day |
| **First / last contribution** | min / max commit date |

`git log` respects `.mailmap`, so multiple identities that map to one person are already merged.

### 4. Scanning the code

#### 4a. Choosing files — [src/analyzers/fileScanner.ts](src/analyzers/fileScanner.ts)

- Walks the directory tree recursively.
- **Always skipped:** `.git`, `node_modules`, `.svn`, `.hg`.
- **Skipped by `exclude`:** each glob from the config is matched with the small matcher in [src/analyzers/glob.ts](src/analyzers/glob.ts) (`**` → any path segment(s), `*` → within one segment, `?` → one character). Patterns are tested against both the relative path and the file's basename.
- **Kept extensions:** `.js .jsx .mjs .cjs .ts .tsx .py`.
- Any file larger than 1 MB is skipped.

#### 4b. Choosing an analyzer — [src/analyzers/runAnalyzers.ts](src/analyzers/runAnalyzers.ts)

By extension: JS/TS → [jsAnalyzer](src/analyzers/jsAnalyzer.ts), Python → [pyAnalyzer](src/analyzers/pyAnalyzer.ts). Each file is read as text and passed with the resolved config; the analyzer returns a list of `RawFinding` objects (rule id + file + line range + message).

#### 4c. How each file is analyzed

**JavaScript / TypeScript / JSX / TSX** — real **AST** analysis using the TypeScript compiler (`ts.createSourceFile` with parent pointers), then a single recursive walk over every node. Function-like nodes checked: function declarations/expressions, arrow functions, methods, constructors, accessors.

- **Cyclomatic complexity** starts at 1 and adds 1 for each `if`, `for`, `for..in`, `for..of`, `while`, `do`, non-empty `case`, `catch`, ternary `?:`, and each `&&` / `||` / `??` — without descending into nested functions (those are counted on their own).
- **Nesting depth** is a counter incremented when entering `if / for / while / do / switch`; `else if` does not add a level.
- **Unused code**: every identifier occurrence in the file is counted; a non-exported import / variable / function whose name appears only once (its declaration) is reported.

**Python** — there is no full AST; analysis is **heuristic**, based on indentation and text patterns ([src/analyzers/pyAnalyzer.ts](src/analyzers/pyAnalyzer.ts)):

- Block boundaries come from indentation (a block ends at the first line that dedents to ≤ the header indent).
- Complexity ≈ 1 + count of `if / elif / for / while / except / and / or` inside the body.
- `except …:` followed only by `pass` / `...` = empty. `print(` / `breakpoint(` = debug statement. Nesting depth = `indent ÷ 4`.
- Parameters are parsed from the `def` signature (ignoring `self` / `cls` / `*args`).
- An `import` whose bound name never appears again = unused.

#### 4d. Duplicate code — [src/analyzers/duplicateCode.ts](src/analyzers/duplicateCode.ts)

Runs across **all analyzed files together**:

1. Normalize every line (trim, collapse whitespace, drop comments and trivial lines like a lone `}`).
2. Slide a window of 6 lines (configurable via `options.minLines`) and hash each window.
3. Any hash seen in two different places → a duplication violation on the later occurrence, pointing at the first.

#### 4e. From finding to violation — [src/analyzers/model.ts](src/analyzers/model.ts)

Each `RawFinding` becomes a `Violation` with a stable hash `id` (so the same issue is never counted twice), the `severity` taken from the config, and the file/line range. Violations are sorted by severity.

### 5. Attributing violations with git blame

[src/git/blameService.ts](src/git/blameService.ts) · [src/attribution/ownership.ts](src/attribution/ownership.ts) · [src/attribution/attributeReport.ts](src/attribution/attributeReport.ts)

For every analyzed file:

```bash
git blame --line-porcelain -w -M -- <file>
```

- `-w` ignores whitespace-only changes (a reformat does not steal ownership).
- `-M` follows lines moved within the file.
- The porcelain output is parsed into a map `line → { sha, author email, author name }`, cached per file.

Then, per violation (`attributeRange`):

| Violation scope | Rule |
|---|---|
| single line (e.g. `console.log`) | the author of that line |
| a whole function or file (a range) | **majority vote** — the author who owns the most current lines in the range |
| file not tracked in Git | `git blame` fails → the violation goes to the **“Unattributed”** section |
| line marked `Not Committed Yet` (zero SHA) | no author |

The author email is mapped to a developer id using a map built from the developer list. `.mailmap` is applied automatically by Git in both `git log` and `git blame`, so identities stay consistent.

### 6. Scoring

[src/scoring/cleanCodeScore.ts](src/scoring/cleanCodeScore.ts)

Severity weights: `low=1, medium=3, high=5, critical=10`.
Attributed lines = current lines owned by the developer across all analyzed files (from the blame data).

The score is the **mean of three per-category sub-scores**, each a density mapped
through a smooth curve `100 · e^(−density / scale)` (no hard clamp, so worse code
keeps moving the number):

| Category | Rules | Density | Scale (density → ~37) |
|---|---|---|--:|
| **duplication** | `detectDuplicateCode` | de-duplicated share of the developer's owned lines that sit inside a flagged duplicate block | `0.18` |
| **structure** | `maxFunctionLines`, `maxFileLines`, `maxParameters`, `maxComplexity`, `maxNestingDepth`, `requireSingleResponsibility`, `requireDocumentationForComplexCode` | weighted points ÷ (owned lines / 1,000) | `24` |
| **hygiene** | `detectUnusedCode`, `requireClearVariableNames`, `requireErrorHandling`, `forbidEmptyCatchBlocks`, `forbidHardcodedSecrets`, `forbidDebugStatements` | weighted points ÷ (owned lines / 1,000) | `22` |

```text
sub_c            = round(100 × e^(−density_c / scale_c))
Clean Code score = round((sub_duplication + sub_structure + sub_hygiene) / 3)
```

**Volume fairness — Bayesian shrinkage.** A raw density punishes nobody for
writing *more* clean code (the rate is unchanged), but a *tiny* sample gets an
unearned high score — 200 flawless lines should not read as "better than" 20 KLOC
at an honest rate. So each density is blended with the project-wide density,
weighted by how much code the developer owns:

```text
adjusted_density = (dev_points + PRIOR_KLOC × project_density) / (dev_KLOC + PRIOR_KLOC)   PRIOR_KLOC = 1
```

A 300-line contributor is diluted ~4× toward the project mean; a 25 KLOC
contributor is moved ~4% and keeps their real number. Below `MIN_LINES_TO_SCORE`
(100) there is no score at all.

A developer with **no surviving code** in `HEAD` scores `null` (shown as `—`), which is
not the same as a perfect 100. `PRIOR_KLOC`, `MIN_LINES_TO_SCORE` and the scales live in
`src/scoring/cleanCodeScore.ts` — tune there, not at the call sites.

The scales are calibrated against a handful of real repositories so a
well-maintained codebase lands roughly 65–80 and one carrying real debt 40–55.
Treat the number as **comparative** — useful for ranking people or projects
against each other and for tracking a trend — not as an absolute grade.

Why three categories: one global `points ÷ lines` ratio let a single noisy dimension
(usually duplicate detection, which used to emit one finding per overlapping window)
crush the whole score. Splitting by category — and collapsing overlapping duplicate
windows into one finding per block — keeps the number honest and shows *where* the debt is.

### 7. Display

The `ProjectReport` object returned by `analyzeRepository` is then rendered:

- **Extension** — stored in `ReportStore` ([src/views/treeProviders.ts](src/views/treeProviders.ts)), which pushes updates to the sidebar (Dashboard / Developers / Violations) and to the Webview panel ([src/views/dashboardHtml.ts](src/views/dashboardHtml.ts)): project stats, a card per developer with a score bar, and a violations table with free-text search and severity filters. Clicking a row opens the file at the line. The report also feeds the [inline editor diagnostics](#inline-editor-diagnostics).
- **CLI** — formatted by [src/cli/format.ts](src/cli/format.ts) into the text block shown above, or serialized with `JSON.stringify` when `--json` is given.

---

## The 14 rules in detail

Full reference with defaults and per-language coverage: [docs/RULES.md](docs/RULES.md).

| Rule id | Reported when | Default limit |
|---|---|---|
| `maxFunctionLines` | a function is longer than the limit | 40 lines |
| `maxFileLines` | a file is longer than the limit | 400 lines |
| `maxParameters` | a function takes more parameters than the limit | 5 |
| `maxComplexity` | cyclomatic complexity exceeds the limit | 10 |
| `maxNestingDepth` | control-flow nesting is deeper than the limit | 4 |
| `detectDuplicateCode` | an identical block repeats across the project | `options.minLines` = 6 |
| `detectUnusedCode` | an import / variable / function is never used | — |
| `requireClearVariableNames` | a vague name such as `data1` or `x` | — |
| `requireErrorHandling` | a failure-prone operation with no `try` | — |
| `forbidEmptyCatchBlocks` | an empty `catch` / `except` | — |
| `forbidHardcodedSecrets` | an API key or password written in the code | — |
| `forbidDebugStatements` | `console.log` / `debugger` / `print` / `breakpoint` | — |
| `requireSingleResponsibility` | a class with too many methods, or a function that is both long and complex | `options.maxMethods` = 10 |
| `requireDocumentationForComplexCode` | function complexity ≥ threshold with no JSDoc / docstring | `options.complexityThreshold` = 15 |

**Heuristic rules** — `requireErrorHandling`, `requireSingleResponsibility`, and `requireDocumentationForComplexCode` are approximate by nature and can produce false positives. Lower their severity or raise their thresholds if they are noisy for your team.

---

## Configuration file

`.clean-code-tracker.json` is created in the project root, committed to Git, and applied to everyone. Shape:

```json
{
  "version": 1,
  "rules": {
    "maxFunctionLines": { "enabled": true, "severity": "medium", "limit": 40 },
    "maxComplexity":     { "enabled": true, "severity": "high",   "limit": 10 },
    "forbidHardcodedSecrets": { "enabled": true, "severity": "critical" },
    "detectDuplicateCode": { "enabled": true, "severity": "medium", "options": { "minLines": 6 } }
  },
  "exclude": ["node_modules/**", "dist/**", "*.min.js", "migrations/**"]
}
```

Each developer may add `.clean-code-tracker.local.json` (same shape, rules only) to tighten their own feedback without touching the official report. Add it to `.gitignore`.

---

## VS Code commands

| Command | Action |
|---|---|
| `Clean Code Tracker: Initialize Project` | detect project type, pick a preset, write `.clean-code-tracker.json` |
| `Clean Code Tracker: Configure Rules` | open the config file (offers to initialize if missing) |
| `Clean Code Tracker: Run Analysis` | run the full pipeline and open the Dashboard |
| `Clean Code Tracker: Open Dashboard` | reopen the Webview panel |

---

## Inline editor diagnostics

Violations show up **in the editor as you work** — you do not have to run a full analysis first. [src/views/diagnostics.ts](src/views/diagnostics.ts) owns a `DiagnosticCollection`, so each violation appears like any linter finding:

- a coloured **squiggle** under the offending line(s);
- a **hover** with the rule title and message (e.g. *Long function: Function handleRequest has 63 lines (limit 40).*);
- an entry in the **Problems** panel (`⇧⌘M`), grouped by file;
- a marker in the **gutter** and the file's tab.

Severity maps to VS Code's levels:

| Rule severity | Editor level |
|---|---|
| `critical`, `high` | Error (red) |
| `medium` | Warning (yellow) |
| `low` | Information |

### Two feeds

| Feed | Trigger | Coverage |
|---|---|---|
| **Full** | after **Run Analysis** | all 14 rules, every file, including cross-file `detectDuplicateCode` |
| **Live** | while you type (400 ms debounce), and on file open / save | file-scoped rules for the **edited file only** — no `detectDuplicateCode`, no attribution |

The live feed re-runs just the single-file analyzer ([jsAnalyzer](src/analyzers/jsAnalyzer.ts) / [pyAnalyzer](src/analyzers/pyAnalyzer.ts)) for the active document, using the current `.clean-code-tracker.json` — a `FileSystemWatcher` reloads the rules the moment you edit that file. While you are editing a file, its live diagnostics temporarily replace that file's full-analysis diagnostics; the next **Run Analysis** restores the complete set (including duplicates).

If the buffer does not parse mid-edit, the previous diagnostics are kept rather than cleared. Closing the file, or turning `cleanCodeTracker.liveDiagnostics` off, swaps that file back to its full-analysis diagnostics (or clears them if no analysis has run).

---

## Settings

| Setting | Default | Effect |
|---|---|---|
| `cleanCodeTracker.liveDiagnostics` | `true` | Underline violations in the editor as you type, before running a full analysis. Set to `false` to only show diagnostics after **Run Analysis**. |

The extension activates on `onStartupFinished`, so the live feed works as soon as VS Code finishes loading — you do not need to open the Clean Code Tracker sidebar first.

---

## CLI manual

### Synopsis

```bash
clean-code-tracker [path] [options]
```

`path` — the repository to analyze. Defaults to the current working directory. It must be inside a Git working tree with at least one commit.

### Options

| Option | Effect |
|---|---|
| `--json` | Print the full `ProjectReport` as pretty JSON to stdout instead of the text report. Everything (developers, violations with `developerId`, line ranges) is included. |
| `--markdown` | Print a full English report in Markdown instead of the text summary: run metadata, the scoring formula, severity and rule breakdowns, a per-developer section, a **Files with violations** table that lists the violating line numbers, and an **All violations** table. Redirect to a `.md` file to share. |
| `--violations` | In text mode, also print every violation, sorted by severity, as `[severity] Rule title — path:line (developer)`. Ignored with `--json` (JSON always contains them). |
| `--preset <name>` | Ignore `.clean-code-tracker.json` and use a built-in baseline: `javascript`, `react`, `python`, or `django`. Useful in CI where you do not want to depend on a committed config, or to compare against the defaults. |
| `--fail-on <severity>` | After printing the report, exit with code **1** if any violation is at or above `<severity>` (`low` \| `medium` \| `high` \| `critical`). This is the quality gate. |
| `-h`, `--help` | Print usage and exit `0`. |

### Output streams

| Stream | Contents |
|---|---|
| **stdout** | the report only — the text block, or JSON with `--json` |
| **stderr** | progress (`Scanning files (12/87)`), `warning:` lines, and `error:` lines |

So redirects stay clean:

```bash
clean-code-tracker --json > report.json          # only JSON in the file
clean-code-tracker --violations 2> /dev/null      # hide progress and warnings
```

### Exit codes

| Code | Meaning |
|---|---|
| `0` | analysis completed (and `--fail-on`, if given, was not triggered) |
| `1` | `--fail-on` matched — violations at or above the given severity exist |
| `2` | could not analyze — not a Git repo, no commits, invalid config, or a bad option |

### Examples

```bash
# human-readable report for the current repo
clean-code-tracker

# full listing, using the Django preset instead of a config file
clean-code-tracker ./services/api --preset django --violations

# machine-readable, for a dashboard or a diff between runs
clean-code-tracker --json > clean-code-$(date +%F).json

# quality gate: fail the build on any high or critical violation
clean-code-tracker --fail-on high
```

### GitHub Actions

```yaml
name: clean-code
on: [pull_request]
jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0          # git blame needs full history
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npx clean-code-tracker --fail-on critical
```

`fetch-depth: 0` matters: a shallow clone has no blame history, so every violation would land in **Unattributed**.

### Pre-commit hook

```bash
# .git/hooks/pre-commit  (chmod +x)
#!/bin/sh
npx clean-code-tracker --fail-on critical || {
  echo "Commit blocked: critical Clean Code violations."
  exit 1
}
```

---

## Performance

- Analysis runs **on demand only**, with progress reporting.
- `git blame` runs **once per file**, never once per line, and results are cached.
- `node_modules`, virtualenvs and generated folders are excluded before any file is read.
- Files over 1 MB and non-source extensions are skipped.

---

## Limitations you must communicate to your team

- Attribution reflects the **last recorded change in Git**, not proof of who authored the logic first. A one-character edit transfers ownership of that line.
- A project-wide reformat (Prettier / Black) can shift ownership of many lines. `-w` mitigates whitespace-only cases but not everything.
- `git blame` only sees the **current** state of lines; deleted code is not charged to anyone.
- A shallow clone (`git clone --depth 1`, some CI defaults) has no blame history — everything becomes Unattributed. Fetch full history.
- The Clean Code score is an **indicative signal** to improve project quality, not an absolute judgement of a developer. Always show it next to the violation details and the ruleset used.

---

## Project structure

```text
src/
├── extension.ts              VS Code activation, commands, progress UI
├── core/
│   └── analyzeRepository.ts   the shared pipeline (steps 1–6), no VS Code
├── cli/
│   ├── index.ts               argument parsing, exit codes, stdout/stderr
│   └── format.ts              ProjectReport → text; the --fail-on check
├── git/
│   ├── gitService.ts          repo checks + git log
│   ├── contributors.ts        aggregate developers, active days, first/last
│   └── blameService.ts        git blame --line-porcelain parsing + cache
├── configuration/
│   ├── types.ts               the 14 rule ids + titles
│   ├── presets.ts             React / Django / Python / JavaScript templates
│   ├── configLoader.ts        load + merge local override
│   └── configValidator.ts     schema validation
├── analyzers/
│   ├── fileScanner.ts         directory walk + exclude globs
│   ├── glob.ts                minimal glob matcher
│   ├── jsAnalyzer.ts          AST rules for JS/TS/JSX/TSX
│   ├── pyAnalyzer.ts          heuristic rules for Python
│   ├── duplicateCode.ts       project-wide duplication
│   ├── secrets.ts / names.ts  shared heuristics
│   ├── model.ts               finding → violation, severity mapping
│   └── runAnalyzers.ts        orchestrates the scan
├── attribution/
│   ├── ownership.ts           single-line / range attribution, line counts
│   └── attributeReport.ts     assign developerId, recompute per-developer metrics
├── scoring/
│   └── cleanCodeScore.ts      severity weights + the score formula
└── views/
    ├── treeProviders.ts       sidebar: Dashboard / Developers / Violations
    ├── diagnostics.ts         DiagnosticCollection: full + live inline feeds
    ├── dashboardHtml.ts       pure HTML builder for the Webview
    └── dashboardPanel.ts      Webview panel + message passing
```

---

## Development

```bash
npm install
npm run build            # builds dist/extension.js and dist/cli.js
npm run build:extension  # extension only
npm run build:cli        # CLI only
npm test                 # unit + integration tests (node:test)
npm run lint
npm run typecheck
```

- Press `F5` to launch an Extension Development Host.
- Run the CLI locally with `node dist/cli.js …` after a build.
- Build a `.vsix`: `npm run package`.
