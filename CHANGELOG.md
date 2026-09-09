# Changelog

All notable changes are documented here. This project follows [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- VS Code extension scaffold (TypeScript + esbuild) with commands and a sidebar.
- Git analysis: extract developers, active days, first/last contribution, email merging, `.mailmap` support.
- `.clean-code-tracker.json` config file with validation, React/Django/Python presets, and an optional local override.
- Analysis engine with 14 Clean Code rules for JavaScript/TypeScript/JSX/TSX (AST) and Python (heuristic).
- Project-wide duplicate-code detection.
- Violation attribution to developers via `git blame` (single line / range / file), with an "Unattributed" section.
- Per-developer Clean Code score with severity weights.
- Webview dashboard: stats, developer cards, and a violations table with search and severity filters, plus click-to-open at line.
- Inline editor diagnostics: violations underlined in the editor, in the Problems panel, and in the gutter. A full feed after `Run Analysis` and a live per-file feed while editing (toggle with `cleanCodeTracker.liveDiagnostics`).
- `clean-code-tracker` CLI (shares the same core as the extension): text/JSON output, `--preset`, and `--fail-on` for CI gates.
- CLI `--markdown`: a full English report — run metadata, scoring formula, severity/rule breakdowns, a per-developer section, a **Files with violations** table listing the violating line numbers, and an **All violations** table.

### Changed

- **Clean Code score reworked.** Was `100 − (weighted points ÷ attributed lines) × 1000` clamped to 0–100 — one global ratio that let duplicate detection alone crush the number. Now the mean of three per-category sub-scores (duplication / structure / hygiene), each a density mapped through a smooth `100 · e^(−density / scale)` curve. The report shows the sub-scores so it is clear *where* the debt is. A developer with no surviving code in `HEAD` now scores `—`, not a misleading 100.
- **Volume fairness.** Each developer's density is now shrunk toward the project-wide density (Bayesian, `PRIOR_KLOC = 1`), so a tiny flawless sample no longer earns a free 100 that makes a large honest contributor look worse by comparison. Large contributors keep their real number (~4% shift at 25 KLOC). No score is published below `MIN_LINES_TO_SCORE` (100 owned lines).
- Duplicate-code detection collapses overlapping sliding windows into one finding per duplicated block. A 40-line clone was ~35 separate `medium` violations; it is now one. On the same monorepo this took the total from 622 to 305 violations.

### Fixed

- Packaging: `vsce package` failed because both a `.vscodeignore` file and a `files` allowlist were present. Dropped `.vscodeignore` in favour of a single `files` allowlist that serves both the VSIX and the npm CLI package, and added a `prepublishOnly` minify step so `npm publish` does not ship the unminified bundles.
- Exclude patterns such as `venv/**` and `dist/**` now match at any directory depth (e.g. `backend/venv/**`), not only at the repository root. Prevents scanning vendored virtualenvs and build output — on a real Django + React monorepo this cut the analysis from 4,787 files / 3m to 234 files / 15s.
