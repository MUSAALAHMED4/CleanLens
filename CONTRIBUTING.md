# Contributing to CleanLens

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
│   ├── commitHistory.ts       newest-N non-merge commits, oldest first
│   ├── diffService.ts         changed files, added/removed line ranges, blobs
│   └── blameService.ts        git blame --line-porcelain parsing + cache
├── cache/
│   └── analysisCache.ts       per-commit cache, config-hash invalidation
├── configuration/
│   ├── types.ts               the 14 rule ids + titles
│   ├── excludes.ts            default excludes + .gitignore/.gitattributes merge
│   ├── presets.ts             React / Django / Python / JavaScript templates
│   ├── configLoader.ts        load + merge local override
│   └── configValidator.ts     schema validation
├── analyzers/
│   ├── fileScanner.ts         directory walk + exclude globs
│   ├── glob.ts                minimal glob matcher
│   ├── jsAnalyzer.ts          AST rules for JS/TS/JSX/TSX (+ symbol names)
│   ├── pyAnalyzer.ts          heuristic rules for Python (+ symbol names)
│   ├── duplicateCode.ts       duplication detection
│   ├── analyzeRevision.ts     analyse one file revision + fingerprint
│   ├── secrets.ts / names.ts  shared heuristics
│   ├── model.ts               finding → violation, severity mapping
│   └── runAnalyzers.ts        orchestrates the HEAD scan
├── attribution/
│   ├── ownership.ts           HEAD identity map / range attribution helpers
│   ├── fingerprint.ts         stable per-violation fingerprint
│   ├── commitAttribution.ts   walk commits, diff before/after, classify
│   └── attributeReport.ts     merge with HEAD, score every developer
├── scoring/
│   ├── scoringConfig.ts       every tunable constant + confidence levels
│   └── cleanCodeScore.ts      the density → score formula
└── views/
    ├── treeProviders.ts       sidebar: Dashboard / Developers / Violations
    ├── diagnostics.ts         DiagnosticCollection: full + live inline feeds
    ├── dashboardHtml.ts       pure HTML builder for the Webview
    └── dashboardPanel.ts      Webview panel + message passing
```

Steps 1–6 (`src/core/analyzeRepository.ts`) are shared code with no VS Code
dependency; only step 7 (display) differs between the extension and the CLI. The
[README](README.md) documents the analysis pipeline, the scoring formulas and the
attribution rules in detail.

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

## Releasing

1. Bump `version` in `package.json` and add a `CHANGELOG.md` entry.
2. Ensure CI is green (`typecheck` / `lint` / `test` / `build` / `vsce package`).
3. `npm run build && npx vsce package --no-dependencies` → `cleanlens-<version>.vsix`.
4. Publish: `npx vsce publish` (needs an Azure DevOps PAT) or upload the `.vsix`
   at <https://marketplace.visualstudio.com/manage/publishers/cleanlens>.
5. Optionally `npm publish` for the CLI (shares the same `version`).

The `files` allowlist in `package.json` (not `.vscodeignore`) controls what ships
in both the VSIX and the npm package — `CONTRIBUTING.md` is intentionally left out.
