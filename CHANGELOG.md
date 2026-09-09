# Changelog

All notable changes are documented here. This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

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
