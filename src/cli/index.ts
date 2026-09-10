import * as path from "node:path";
import * as os from "node:os";
import { analyzeRepository, AnalysisError } from "../core/analyzeRepository";
import { buildPreset, type PresetName } from "../configuration/presets";
import type { Severity } from "../types";
import { formatReport, formatMarkdown, hasFailingSeverity } from "./format";

const HELP = `cleanlens — local Clean Code analysis for a Git repository

Usage:
  cleanlens [path] [options]

Options:
  --json                 Print the full report as JSON
  --markdown             Print a full English report in Markdown, with a
                         per-file table of the violating line numbers
  --violations           Also list every violation (text mode)
  --preset <name>        Use a built-in preset instead of .clean-code-tracker.json
                         (javascript | react | python | django)
  --max-commits <n>      Walk only the newest N commits (default 500)
  --full-history         Walk the entire commit history (overrides --max-commits)
  --since <date>         Walk only commits after this date (git --since value)
  --no-cache             Do not read or write the per-commit analysis cache
  --fail-on <severity>   Exit with code 1 if any violation is at or above this
                         severity (low | medium | high | critical)
  -h, --help             Show this help

Examples:
  cleanlens
  cleanlens ./my-project --violations
  cleanlens --preset django --fail-on high
  cleanlens --full-history --json > report.json
  cleanlens --markdown > report.md
`;

interface Args {
  root: string;
  json: boolean;
  markdown: boolean;
  violations: boolean;
  preset?: PresetName;
  failOn?: Severity;
  maxCommits?: number;
  since?: string;
  cache: boolean;
}

const PRESETS = new Set<PresetName>(["javascript", "react", "python", "django"]);
const SEVERITIES = new Set<Severity>(["low", "medium", "high", "critical"]);

function parseArgs(argv: string[]): Args | "help" {
  const args: Args = { root: process.cwd(), json: false, markdown: false, violations: false, cache: true };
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
      case "--max-commits": {
        const v = Number(argv[++i]);
        if (!Number.isInteger(v) || v < 0) throw new Error(`Invalid --max-commits: ${argv[i]}`);
        args.maxCommits = v;
        break;
      }
      case "--full-history":
        args.maxCommits = 0;
        break;
      case "--since":
        args.since = argv[++i];
        if (!args.since) throw new Error("--since needs a value");
        break;
      case "--no-cache":
        args.cache = false;
        break;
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
      cache: args.cache,
      cacheDir: path.join(os.tmpdir(), "cleanlens-cache"),
      settings: {
        analysis: {
          ...(args.maxCommits !== undefined ? { maxCommits: args.maxCommits } : {}),
          ...(args.since ? { since: args.since } : {}),
        },
      },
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
