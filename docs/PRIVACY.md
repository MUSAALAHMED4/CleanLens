# Privacy policy

The **Clean Code Tracker** extension is designed to run entirely on your machine.

## What the extension does

- Reads code files and Git history inside the opened folder.
- Runs external commands locally only: `git log`, `git blame`, `git rev-parse`.
- Keeps the last analysis result in VS Code session memory.
- Writes the `.clean-code-tracker.json` config file in the project root — only after you confirm.

## What the extension does not do

- Does not send code, reports, or developer data to any server or service.
- Does not require sign-in or a GitHub token.
- Does not collect telemetry.
- Does not modify code during analysis.
- Does not access anything outside the opened folder.

## Permissions

The extension does not support Untrusted Workspaces because it runs Git commands against the repository; make sure you trust the project before running an analysis.
