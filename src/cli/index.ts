import * as path from "node:path";
import { analyzeRepository, AnalysisError } from "../core/analyzeRepository";
import { buildPreset, type PresetName } from "../configuration/presets";
import type { Severity } from "../types";
import { formatReport, formatMarkdown, hasFailingSeverity } from "./format";

const HELP = `clean-code-tracker — local Clean Code analysis for a Git repository

Usage:
  clean-code-tracker [path] [options]

Options:
  --json                 Print the full report as JSON
  --markdown             Print a full English report in Markdown, with a
                         per-file table of the violating line numbers
  --violations           Also list every violation (text mode)
  --preset <name>        Use a built-in preset instead of .clean-code-tracker.json
                         (javascript | react | python | django)
  --fail-on <severity>   Exit with code 1 if any violation is at or above this
                         severity (low | medium | high | critical)
  -h, --help             Show this help

Examples:
  clean-code-tracker
  clean-code-tracker ./my-project --violations
  clean-code-tracker --preset django --fail-on high
  clean-code-tracker --json > report.json
  clean-code-tracker --markdown > report.md
`;

interface Args {
  root: string;
  json: boolean;
  markdown: boolean;
  violations: boolean;
  preset?: PresetName;
  failOn?: Severity;
}

const PRESETS = new Set<PresetName>(["javascript", "react", "python", "django"]);
const SEVERITIES = new Set<Severity>(["low", "medium", "high", "critical"]);

function parseArgs(argv: string[]): Args | "help" {
  const args: Args = { root: process.cwd(), json: false, markdown: false, violations: false };
  let sawPositional = false;

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case "-h":
      case "--help":
        return "help";
      case "--json":
        args.json = true;
        break;
      case "--markdown":
        args.markdown = true;
        break;
      case "--violations":
        args.violations = true;
        break;
      case "--preset": {
        const v = argv[++i];
        if (!PRESETS.has(v as PresetName)) throw new Error(`Unknown preset: ${v}`);
        args.preset = v as PresetName;
        break;
      }
      case "--fail-on": {
        const v = argv[++i];
        if (!SEVERITIES.has(v as Severity)) throw new Error(`Unknown severity: ${v}`);
        args.failOn = v as Severity;
        break;
      }
      default:
        if (a.startsWith("-")) throw new Error(`Unknown option: ${a}`);
        if (sawPositional) throw new Error(`Unexpected argument: ${a}`);
        args.root = path.resolve(a);
        sawPositional = true;
    }
  }
  return args;
}

async function main(): Promise<number> {
  let args: Args | "help";
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`${(err as Error).message}\n\n${HELP}`);
    return 2;
  }
  if (args === "help") {
    process.stdout.write(HELP);
    return 0;
  }

  let report;
  try {
    report = await analyzeRepository(args.root, {
      config: args.preset ? buildPreset(args.preset) : undefined,
      onWarning: (w) => process.stderr.write(`warning: ${w}\n`),
      onStage: (s) => {
        if (s.done !== undefined && process.stderr.isTTY) {
          process.stderr.write(`\r${s.message} (${s.done}/${s.total})\x1b[K`);
        }
      },
    });
    if (process.stderr.isTTY) process.stderr.write("\r\x1b[K");
  } catch (err) {
    if (err instanceof AnalysisError) {
      process.stderr.write(`error: ${err.message}\n`);
      return 2;
    }
    throw err;
  }

  if (args.json) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else if (args.markdown) {
    process.stdout.write(formatMarkdown(report));
  } else {
    process.stdout.write(formatReport(report, { showViolations: args.violations }) + "\n");
  }

  if (args.failOn && hasFailingSeverity(report, args.failOn)) {
    process.stderr.write(`\nFailed: found violations at or above "${args.failOn}" severity.\n`);
    return 1;
  }
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    process.stderr.write(`unexpected error: ${(err as Error).stack ?? err}\n`);
    process.exit(2);
  }
);
