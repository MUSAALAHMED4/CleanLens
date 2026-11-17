# CleanLens documentation

**English** · [العربية](ar/README.md) · [Türkçe](tr/README.md)

This folder is the full technical documentation for CleanLens: the VS Code
extension, the `cleanlens` CLI, and the analysis engine they share. Each file
covers one part of the project. Read them in order the first time, then jump
straight to the one you need.

> The top-level [README](../README.md) is the product page (also shown on the
> VS Code Marketplace). These docs go deeper: how each module works, why it
> works that way, and how to change it.

## Start here

| # | Document | What it covers |
|---|---|---|
| 01 | [Overview & core concepts](01-overview.md) | What CleanLens does, the problem it solves, and the vocabulary used in every other doc |
| 02 | [Getting started](02-getting-started.md) | Installing and running the extension and the CLI for the first time |

## How it works (internals)

| # | Document | What it covers |
|---|---|---|
| 03 | [Architecture](03-architecture.md) | Layers, module map, the 7-step pipeline, data flow between modules |
| 04 | [Git layer](04-git-layer.md) | Repository checks, commit listing, diffs, blob reading, developer identity merging |
| 05 | [Analyzers](05-analyzers.md) | File scanning, glob matching, the JS/TS and Python analyzers, duplicate detection, secret and name heuristics |
| 06 | [Rules reference](06-rules-reference.md) | Every one of the 14 rules in depth: exact detection logic, options, false-positive notes |
| 07 | [Attribution engine](07-attribution-engine.md) | Commit replay, fingerprints, attribution status and confidence |
| 08 | [Scoring](08-scoring.md) | The Clean Code Score formula, Bayesian shrinkage, confidence levels, ranking, worked example |
| 09 | [Caching & performance](09-caching-and-performance.md) | The per-commit cache, invalidation, concurrency, speed tips |

## Using and configuring it

| # | Document | What it covers |
|---|---|---|
| 10 | [Configuration reference](10-configuration-reference.md) | Every key in `.clean-code-tracker.json`, the local override file, VS Code settings, CLI flags, and which one wins |
| 11 | [**Customization guide**](11-customization-guide.md) | **How to tune CleanLens for your team: recipes for strictness, noise, scoring, identities, history, CI** |
| 12 | [VS Code extension](12-vscode-extension.md) | Commands, sidebar views, dashboard, inline diagnostics |
| 13 | [CLI](13-cli.md) | Every flag, output formats, exit codes, CI and pre-commit integration |
| 14 | [Report schema](14-report-schema.md) | The JSON `ProjectReport` produced by `--json`, field by field |
| 18 | [**Stress testing**](18-stress-testing.md) | **The Performance view: load-test any site or API, find how many users it handles and where it breaks** |

## Contributing and project

| # | Document | What it covers |
|---|---|---|
| 15 | [Development guide](15-development.md) | Build, test, lint, debug, CI, release; how to add a rule or a language |
| 16 | [Website](16-website.md) | The Next.js landing page in `website/` |
| 17 | [Limitations, troubleshooting & FAQ](17-limitations-faq.md) | Known limits, common problems and their fixes |

## Other documents

- [RULES.md](RULES.md) — the short rule table that ships inside the extension package.
- [PRIVACY.md](PRIVACY.md) — privacy policy (no network, no telemetry).
- [CHANGELOG.md](../CHANGELOG.md) — release history.
- [CONTRIBUTING.md](../CONTRIBUTING.md) — short contributor checklist.
- [README.ar.md](../README.ar.md) — Arabic product page.
