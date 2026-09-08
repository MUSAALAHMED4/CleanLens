# Clean Code Tracker

**English** · [العربية](README.ar.md)

A free **VS Code** extension that analyzes a Git repository entirely on your machine, shows every contributor and their activity, links each **Clean Code** violation to the developer who last touched that code, and computes an estimated quality score per developer.

> **Privacy:** all analysis runs locally. No source code and no developer data ever leaves your machine, and no sign-in is required. See [docs/PRIVACY.md](docs/PRIVACY.md).

---

## Table of contents

- [What it produces](#what-it-produces)
- [Quick start](#quick-start)
- [How it works — the pipeline](#how-it-works--the-pipeline)
  - [1. Git checks](#1-git-checks)
  - [2. Loading the rules](#2-loading-the-rules)
  - [3. Extracting developers](#3-extracting-developers)
  - [4. Scanning the code](#4-scanning-the-code)
  - [5. Attributing violations with git blame](#5-attributing-violations-with-git-blame)
  - [6. Scoring and display](#6-scoring-and-display)
- [The 14 rules in detail](#the-14-rules-in-detail)
- [Configuration file](#configuration-file)
- [Commands](#commands)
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
  Clean Code score: 73%
  Violations: 39
  Weighted points: 118
  Attributed lines: 3,140
  Active days: 24
  First contribution: 2026-01-10
  Last contribution:  2026-09-07
```

Clicking any violation opens the file at the exact line.

---

## Quick start

1. Open a folder that contains a Git repository.
2. Run **Clean Code Tracker: Initialize Project** from the Command Palette — it detects the project type, proposes a rule preset (JavaScript / React / Python / Django), and writes `.clean-code-tracker.json` after you confirm.
3. Run **Clean Code Tracker: Run Analysis**.
4. The Dashboard opens automatically; reopen it any time with **Clean Code Tracker: Open Dashboard**.

---

## How it works — the pipeline

Everything is triggered by **Run Analysis** (`runAnalysis` in [src/extension.ts](src/extension.ts)). Six steps run in order:

```
1. Git checks  →  2. Load rules  →  3. Extract developers
                        ↓
4. Scan code files (14 rules)  →  5. Attribute violations (git blame)  →  6. Score + Dashboard
```

### 1. Git checks

[src/git/gitService.ts](src/git/gitService.ts)

```bash
git rev-parse --is-inside-work-tree   # is this a repository?
git rev-parse HEAD                    # does it have any commits?
```

If either fails the analysis stops with a clear message (not a Git repo / no commits).

### 2. Loading the rules

[src/configuration/configLoader.ts](src/configuration/configLoader.ts) · [src/configuration/configValidator.ts](src/configuration/configValidator.ts)

- Reads `.clean-code-tracker.json` from the project root.
- Validates it: `version` must be `1`, every rule name must be one of the known 14, every `severity` must be `low|medium|high|critical`, every `limit` must be a positive number, `options` must be numbers/booleans. **Any error stops the analysis and is shown to you.**
- If `.clean-code-tracker.local.json` exists, its rules are merged **on top** of the official ones — this is per-developer and never changes the official report. It belongs in `.gitignore`.
- If there is no config file at all, built-in defaults are used and a warning is shown.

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

This is the core of the extension.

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

### 6. Scoring and display

[src/scoring/cleanCodeScore.ts](src/scoring/cleanCodeScore.ts)

For each developer:

```text
weighted points   = Σ (each violation × its severity weight)      low=1, medium=3, high=5, critical=10
attributed lines  = current lines owned by that developer across all analyzed files (from the same blame data)
Clean Code score  = 100 − (weighted points ÷ attributed lines) × 1000        clamped to 0–100
```

Example: 45 points over 3,000 lines → `100 − (45 / 3000) × 1000 = 85%`.

The result is stored in `ReportStore` ([src/views/treeProviders.ts](src/views/treeProviders.ts)), which pushes updates to:

- **Sidebar:** Dashboard / Developers (expandable per developer) / Violations.
- **Webview panel** ([src/views/dashboardHtml.ts](src/views/dashboardHtml.ts)): project stats, a card per developer with a score bar, and a violations table with free-text search and severity filters. Clicking a row sends a message to the extension host, which opens the file at the line.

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

## Commands

| Command | Action |
|---|---|
| `Clean Code Tracker: Initialize Project` | detect project type, pick a preset, write `.clean-code-tracker.json` |
| `Clean Code Tracker: Configure Rules` | open the config file (offers to initialize if missing) |
| `Clean Code Tracker: Run Analysis` | run the full pipeline and open the Dashboard |
| `Clean Code Tracker: Open Dashboard` | reopen the Webview panel |

---

## Performance

- Analysis runs **on demand only**, with a progress bar.
- `git blame` runs **once per file**, never once per line, and results are cached.
- `node_modules`, virtualenvs and generated folders are excluded before any file is read.
- Files over 1 MB and non-source extensions are skipped.

---

## Limitations you must communicate to your team

- Attribution reflects the **last recorded change in Git**, not proof of who authored the logic first. A one-character edit transfers ownership of that line.
- A project-wide reformat (Prettier / Black) can shift ownership of many lines. `-w` mitigates whitespace-only cases but not everything.
- `git blame` only sees the **current** state of lines; deleted code is not charged to anyone.
- The Clean Code score is an **indicative signal** to improve project quality, not an absolute judgement of a developer. Always show it next to the violation details and the ruleset used.

---

## Project structure

```text
src/
├── extension.ts              activation, commands, the Run Analysis pipeline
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
    ├── dashboardHtml.ts       pure HTML builder for the Webview
    └── dashboardPanel.ts      Webview panel + message passing
```

---

## Development

```bash
npm install
npm run build       # bundle to dist/ with esbuild
npm test            # unit tests (node:test)
npm run lint
npm run typecheck
```

Press `F5` to launch an Extension Development Host. To build a `.vsix`: `npm run package`.
