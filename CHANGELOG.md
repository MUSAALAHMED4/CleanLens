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
- `clean-code-tracker` CLI (shares the same core as the extension): text/JSON output, `--preset`, and `--fail-on` for CI gates.
