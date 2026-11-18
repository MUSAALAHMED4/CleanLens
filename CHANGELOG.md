# Changelog

All notable changes are documented here. This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.6] - 2026-11-18

### Added

- **Token format** for the stress test (Bearer, JWT, Token, or the token alone), for
  links and for pages after login.
- **Put the token in the browser's Local Storage** for pages whose own JavaScript
  reads it from there (key, usually `accessToken`).
- **The server's own refusal message** ("Given token not valid…", "Authentication
  credentials were not provided.") on the page, in the VS Code alert and in the
  reports.
- A page that sends the hidden browser to its login screen, or makes no data
  requests, now stops with that reason instead of ending with an empty result.

### Security

- Tokens are passed to the test through the environment and no longer appear in
  the command shown in the technical log.

## [0.3.5] - 2026-11-18

### Added

- **An alert when a stress test ends, with the reason it stopped**: a refused login
  (with the status and the request), a site that does not answer, the level where
  the site failed, a login refused mid-test, or an error; a normal end gives the
  verdict. In VS Code it is a notification with "Show the test" and "Open the
  report", and it comes even with the panel hidden or closed. On the page it is a
  banner at the bottom, on any tab, and the browser tab's title is flagged.

### Fixed

- **A refused login no longer passes for a load test.** Every test starts with one
  check visit; if the server answers 401 / 403 (an expired or wrong token or
  cookie), or does not answer at all, the test stops before sending any load and
  the page says why. Before, it kept sending thousands of refused requests for
  minutes and reported "Not ready to publish", although the site was never loaded.
- **The test stops at the first failed level** and skips the higher ones
  (`--keep-going` runs them anyway); the page says where it stopped.
- A login that starts being refused mid-test gives the verdict "Not measured: the
  login was refused", in the page and in both reports.
- The page test's warm-up visit no longer runs for the whole sustained duration.

## [0.3.4] - 2026-11-18

### Added

- **Ready-to-publish verdict**: give the visitors you expect at peak, and the test
  says Ready / Ready with little headroom / Risky / Not ready, with a confidence
  level. "Ready" means healthy at 1.5 times the expected peak.
- **Sustained load**: keep the load for 1, 2 or 5 minutes instead of one burst. Each
  level compares its start with its end and flags a server that gets worse over
  time (memory, database connections, a growing queue).
- **Request types explained**: one line for GET, POST, PUT and DELETE, and a warning
  that POST / PUT / DELETE change real data on every virtual visit.
- **Downloadable reports**: every report has Download PDF and Download HTML
  buttons, and the Reports list has a Download button. A report is one
  self-contained file (fonts, logo and icons inside), so it keeps its look offline.
- **Ready-made loads** on the test page: Small site, Active store, Big sales day.

### Changed

- **Test page redesign**: one main card with numbered steps, test types as cards,
  Docker server specs folded under "Advanced settings", a start banner with the
  summary, and a "what you get" section. Icons are Font Awesome Free, bundled
  locally.
- **Reports** share the CleanLens identity: logo and tool name in the header, the
  same colours and fonts, light and dark themes, icons instead of emoji.

### Fixed

- The project and specs lists stayed on "Loading…" in VS Code: the extension starts
  the tool with a bare PATH, so `docker` was not found and the whole list failed.
  The tool now adds the usual install folders (Homebrew, /usr/local/bin, Docker
  Desktop, Postgres.app) to PATH, each part of the list loads on its own, and the
  page shows an error with "Try again" instead of loading forever.
- The lists load faster: the project scan and the Docker check run at the same time.

## [0.3.3] — 2026-11-17

### Changed

- **Redesigned stress test page** in the CleanLens landing page identity: the same
  fonts (Alexandria, IBM Plex, JetBrains Mono, bundled locally so nothing is
  fetched from the internet), colours and pill controls; numbered steps in a side
  rail instead of boxed cards, one list for the test type, a bottom bar that sums
  up your choices next to the start button, and a results screen led by one big
  number.
- **Light theme by default**, with a theme button and **language buttons**
  (EN / عربي / TR) on the page. The choice is remembered by the extension.

### Fixed

- The status badge said "No test server running" while a test was running (it only
  meant the Docker server). It now shows the running test and its user count.
- While a test runs, "Stopped at" shows "Not yet" instead of a premature verdict.
- The page can no longer be machine-translated by the browser, which also
  translated the example scenario's YAML keys and broke it.

## [0.3.2] — 2026-11-17

### Changed

- The stress test's "user journey" option is now a **scenario: several steps in a
  row**, with a short explanation and a small example of the file on the page,
  clear buttons, and a styled upload button (EN / AR / TR).

### Added

- **Create an example in my project**: writes a commented
  `stress-tests/example-scenario.yaml` into the open project (never over an
  existing file), opens it in the editor and selects it on the test page.

## [0.3.1] — 2026-11-17

### Added

- **Stress test page in three languages.** It follows VS Code's display language
  (English by default, Arabic or Turkish, right-to-left for Arabic) and its light
  or dark theme, live. Server messages and step labels are translated too.
- **Log in with a username and password** on the "page after login" test: a hidden
  browser fills in the site's login form and every virtual user reuses that session
  (cookie or Authorization header). The password is passed in the environment and
  is never logged or saved. Token and cookie logins are unchanged.
- **PostgreSQL (a copy of my local database)** under server specs: your local
  database is copied read only into the test server and deleted with it. Its address
  comes from the page or `postgres.source` in `server.yaml`, and is never logged.

### Changed

- The stress test page now shares the landing page's visual identity (logo, colours,
  pill buttons and tabs, rounded cards) with a simpler flow and a sticky start button.
- The **Performance** view sits right below **Dashboard**, in English like the other views.

### Fixed

- A test server that failed while starting (for example a wrong database password)
  left its database container, network and volume behind; they are now always deleted.

## [0.3.0] — 2026-11-17

### Added

- **Performance view:** a bundled load and stress tester (any site, page, API or
  user-journey file from the open project), optional runs of your project in
  Docker with chosen server specs, and past reports in the sidebar.
- **Export to Excel** in the dashboard's violations table: every violation the
  search and severity filters match, as an `.xlsx` file.

### Changed

- **Realistic default thresholds.** The old defaults flagged ordinary, well-kept
  code. New defaults (old → new): `maxFunctionLines` 40 → 60,
  `maxFileLines` 400 → 700 (Django 500 → 900), `maxParameters` 5 → 6,
  `maxComplexity` 10 → 15, `maxNestingDepth` 4 → 5,
  `detectDuplicateCode.minLines` 6 → 10,
  `requireSingleResponsibility.maxMethods` 10 → 20,
  `requireDocumentationForComplexCode.complexityThreshold` 15 → 20.
  Projects that already have a `.clean-code-tracker.json` keep their own values;
  the old defaults are the new "Strict" profile in the customization guide.

## [0.2.4] — 2026-09-10

### Fixed

- The dashboard screenshot in the README is now embedded directly (data URI) so
  it shows even when the source repository is private; the marketplace README no
  longer depends on external image hosting.

## [0.2.3] — 2026-09-10

### Changed

- Duplicate-author merging now also joins names that match once spaces and
  punctuation are removed, not only single-word usernames — so `MUSAALAHMED4`,
  `MUSAALAHMED` and `musa alahmed` become one developer. Names shorter than 5
  characters after collapsing are still left separate (`user1` / `user2`).

## [0.2.2] — 2026-09-10

### Changed — fairer, commit-based attribution and scoring

- **Attribution is now differential.** Instead of blaming the current state of
  each file, CleanLens walks each commit (newest 500 by default, configurable),
  diffs the file `--unified=0 -w -M -C` before/after, analyses both revisions and
  compares them. A violation is `introduced` only when it first appears on lines
  the commit changed (confidence `high`) or in a symbol it modified (`medium`);
  otherwise `existing` (never charged), `fixed` (credited), `excluded` or
  `unattributed`. The last person to touch a large file no longer inherits its
  pre-existing smells.
- **Stable fingerprints.** Each violation gets
  `hash(ruleId + normalizedPath + symbolName + normalizedCodeContext)` so it is
  matched across line-number churn without using line numbers. JS/TS and Python
  analyzers now emit the enclosing function/class name.
- **New score formula.** Per developer, per category:
  `adjustedDensity = (weighted + projectDensity · 1) / (analyzedKLOC + 1)`,
  `categoryScore = 100 · e^(−adjustedDensity / scale)` (scales: duplication 15,
  structure 45, hygiene 38), then
  `CleanCodeScore = dup·0.30 + structure·0.45 + hygiene·0.25`. Severity weights
  are now `1 / 3 / 5 / 8` (critical was 10). Analysed lines = lines the developer
  actually added or modified.
- **Confidence + ranking.** Confidence level from analysed lines
  (`insufficient / provisional / reliable / highly_reliable`); developers below
  `minLinesForRanking` (default 1000) are shown but not ranked. A tiny clean
  sample can no longer reach 100.
- **Contribution vs quality are separate.** `Contribution %` (volume) is shown
  next to `Clean Code Score` (quality) and never mixed into it. `Net Quality
  Impact = introducedWeighted − fixedWeighted` is reported for context.

### Added

- New settings: `cleanlens.exclude`, `cleanlens.excludeGenerated`,
  `cleanlens.excludeMigrations`, `cleanlens.excludeLockFiles`,
  `cleanlens.analysis.maxCommits`, `cleanlens.analysis.since`,
  `cleanlens.scoring.minLinesForRanking`, `cleanlens.cache.enabled`. Config-file
  equivalents: `excludeGenerated` / `excludeMigrations` / `excludeLockFiles`,
  `analysis`, `scoring`.
- Default exclusions expanded (`.next/**`, `vendor/**`, `staticfiles/**`,
  `generated/**`, `*.map`, lock files, …) and **merged** with — not replaced by —
  user `exclude`. `.gitignore` patterns, `linguist-generated` in `.gitattributes`
  and `@generated` / `DO NOT EDIT` headers are also honoured.
- Per-commit analysis cache keyed by commit hash (`$TMPDIR/cleanlens-cache` for
  the CLI, extension global storage otherwise), invalidated automatically when
  rules, weights or exclusions change.
- Performance: the commit walk now uses **one `git diff` + one
  `git cat-file --batch` per commit** (was 1 + ~3× the changed-file count),
  analyses each blob only once (content-addressed cache), and processes commits
  **12-way in parallel** — roughly 2× faster on a cold run of a mid-sized repo,
  more on larger ones. Renames/copies and whitespace-only edits are handled from
  the same diff.
- Duplicate-identity merging: contributors are merged into one developer when
  they share a display name (case-insensitive), a single-word username differing
  only by trailing digits/punctuation (`MUSAALAHMED4` ↔ `MUSAALAHMED`), or a
  distinctive email handle (`ayman@work` ↔ `ayman@personal`,
  `1234+ayman@users.noreply.github.com`). Emails, active days and commits are
  combined; a merge of two different names shows as `"Primary - Other"` (earliest
  contributor first). Toggle with `cleanlens.mergeSameNameAuthors` (default
  `true`); the `.clean-code-tracker.json` `developers: [{ displayName, emails }]`
  field is also honoured for the ambiguous cases.
- **Run Analysis** is now cancellable and shows commit progress.
- Dashboard: a short "how the Clean Code Score is measured" note under the
  developer cards, and the violations table is paginated (10 rows/page) with
  Prev / Next controls.
- CLI: `--max-commits`, `--full-history`, `--since`, `--no-cache`.
- `ProjectReport` gains `schemaVersion` (2), `engine`, `analyzedCommits`,
  `analysisConfigHash`; `Violation` gains `status`, `confidence`, `fingerprint`,
  `introducedBy/Commit/At`, `category`, `weight`, `symbolName`; `Developer` gains
  `analyzedLines`, `confidenceLevel`, `rankable`, `contributionPercent`,
  `breakdown`, `scoreExact`. Existing fields keep working
  (`attributedCodeLines` = analysed lines).

## [0.1.1] — 2026-09-09

### Changed

- Renamed to **CleanLens** (was "Clean Code Tracker"): package `name` (extension id is now `cleanlens.cleanlens`), `displayName`, the CLI command (`cleanlens` instead of `clean-code-tracker`), command titles, sidebar, dashboard heading and the diagnostic source. The internal `cleanCodeTracker.*` command/setting ids and the `.clean-code-tracker.json` config filename are unchanged, so existing configs keep working.
- Marketplace description is now in English (the README stays bilingual EN + AR).

## [0.1.0] — 2026-09-09

First public release.

### Added

- VS Code extension (TypeScript + esbuild) with commands and an activity-bar sidebar (Dashboard / Developers / Violations).
- Git analysis: developers, active days, first/last contribution, case-insensitive email merging, `.mailmap` support.
- `.clean-code-tracker.json` config with validation, React / Django / Python presets, and an optional `.clean-code-tracker.local.json` override.
- Analysis engine — 14 Clean Code rules for JavaScript/TypeScript/JSX/TSX (AST) and Python (heuristic), plus project-wide duplicate-code detection.
- Violation attribution to developers via `git blame` (line / range / file), with an "Unattributed" bucket for files not tracked in Git.
- Per-developer Clean Code score: the mean of three per-category sub-scores (duplication / structure / hygiene), each a density on a smooth `100 · e^(−density / scale)` curve, shrunk toward the project-wide rate (`PRIOR_KLOC = 1`) so a tiny clean sample cannot outscore a large honest one. No score below `MIN_LINES_TO_SCORE` (100 owned lines); a developer with no surviving code scores `—`, not 100.
- Webview dashboard: project stats, a card per developer with score + sub-scores, and a violations table with search, severity filters and click-to-open at line.
- Inline editor diagnostics: a full feed after **Run Analysis** and a debounced live per-file feed while editing (toggle with `cleanCodeTracker.liveDiagnostics`).
- `cleanlens` CLI sharing the same core: text / `--json` / `--markdown` output, `--preset`, and `--fail-on <severity>` for CI gates. The `--markdown` report includes a **Files with violations** table listing the violating line numbers.

### Notes

- Duplicate-code detection collapses overlapping sliding windows into one finding per cloned block (a 40-line clone is one violation, not ~35).
- Exclude patterns such as `venv/**` match at any directory depth, so vendored virtualenvs and build output are not scanned.
- The `python` / `django` / `react` presets exclude test files (`**/tests/**`, `test_*.py`, `**/__tests__/**`, `*.test.*`, `*.spec.*`); override `exclude` in the config to analyze them.
- `requireErrorHandling` defaults to `medium` (was `high`): a bare `await` without `try` is a style preference, not a high-severity defect, and at `high` it dominated the hygiene sub-score.
- `CATEGORY_SCALE` calibrated against several real repositories (`duplication 0.18`, `structure 24`, `hygiene 22`) so a well-maintained codebase lands ~65–80 and one with real debt ~40–55. The score is comparative, not an absolute grade.
- CI: `.github/workflows/ci.yml` runs typecheck / lint / test / build / `vsce package` on ubuntu, windows and macOS (Node 22 and 24). Fixed two Windows-only test issues (`/dev/null` → `os.devNull`, shell-dependent glob in the `test` script).
