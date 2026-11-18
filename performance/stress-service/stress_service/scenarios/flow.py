#!/usr/bin/env python
"""Stress test any website or API with a user journey written in a file (YAML or JSON).

    ./stress flow flows/examples/website.yaml --find-limit
    ./stress flow my_flow.yaml --base-url https://staging.example.com --levels 50,100,200

A virtual user goes through the steps in order; a step can use what earlier steps
returned (a token, an id), a row of a data file (one person per user), files to
upload, and checks its answer. Every virtual user is one "user" of the report.

Minimal file:

    name: Home page and search
    base_url: https://example.com
    steps:
      - name: Home
        url: /
      - name: Search
        url: /api/search
        params: {q: "test"}

All the keys (see README.md):

    name, base_url, headers, cookies, visitor_ip, think_time, parallel, timeout_s
    data:   file (.csv .xlsx .txt .json), columns, unique, regex {name: {from, pattern}}
    steps:  name, method, url, params, headers, json, form, body, files,
            expect, extract, optional, when, think_time
    Templates: ${column}, ${extracted}, ${env.NAME}, ${user}, ${uuid}, ${rand:1:100}
"""

import argparse
import asyncio
import csv
import json
import os
import random
import re
import sys
import time
import uuid
from datetime import datetime
from pathlib import Path
from urllib.parse import urljoin, urlparse

import aiohttp

from ..common import (
    Stats,
    confirm_target,
    new_session,
    print_level,
    print_summary,
    run_levels,
    check_visit,
    unsustained,
    sustain,
    add_readiness,
    summarize,
    timed,
    write_reports,
)
from ..files import FilePool

TEMPLATE = re.compile(r"\$\{([^}]+)\}")


# ── config ────────────────────────────────────────────────────────────────────
def load_config(path):
    text = Path(path).expanduser().read_text(encoding="utf-8")
    if str(path).endswith((".yaml", ".yml")):
        try:
            import yaml
        except ImportError:
            sys.exit("YAML flows need PyYAML: .venv/bin/pip install pyyaml (or write the flow as .json)")
        cfg = yaml.safe_load(text)
    else:
        cfg = json.loads(text)
    if not isinstance(cfg, dict) or not cfg.get("steps"):
        sys.exit(f"{path}: a flow needs a list of 'steps'")
    base = Path(path).expanduser().resolve().parent
    data = cfg.get("data")
    if data and data.get("file") and not Path(data["file"]).expanduser().is_absolute():
        data["file"] = str(base / data["file"])
    for step in cfg["steps"]:
        for spec in (step.get("files") or {}).values():
            if isinstance(spec, dict) and spec.get("path") and not Path(spec["path"]).expanduser().is_absolute():
                spec["path"] = str(base / spec["path"])
    return cfg


def load_rows(data):
    """The data file: one row (a dict) per virtual user."""
    path = Path(data["file"]).expanduser()
    suffix = path.suffix.lower()
    rows = []
    if suffix == ".csv":
        with path.open(encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f))
    elif suffix == ".xlsx":
        from openpyxl import load_workbook

        sheet = load_workbook(path, read_only=True).worksheets[data.get("sheet", 0)]
        it = sheet.iter_rows(values_only=True)
        header = [str(h or f"col{i}") for i, h in enumerate(next(it))]
        rows = [{h: ("" if v is None else str(v)) for h, v in zip(header, r)} for r in it]
    elif suffix == ".json":
        rows = json.loads(path.read_text(encoding="utf-8"))
    else:  # .txt: whitespace-separated columns
        cols = data.get("columns") or ["value"]
        for line in path.read_text(encoding="utf-8").splitlines():
            parts = line.split()
            if parts:
                rows.append(dict(zip(cols, parts)))
    if cols := data.get("rename"):
        rows = [{cols.get(k, k): v for k, v in r.items()} for r in rows]
    for name, rule in (data.get("regex") or {}).items():
        pattern = re.compile(rule["pattern"])
        for r in rows:
            m = pattern.search(str(r.get(rule["from"], "")))
            r[name] = (m.group(1) if m.groups() else m.group(0)) if m else ""
    if data.get("required"):
        rows = [r for r in rows if all(r.get(k) for k in data["required"])]
    if not rows:
        sys.exit(f"No rows in {path}")
    return rows


# ── templates and answers ─────────────────────────────────────────────────────
def lookup(ctx, name):
    name = name.strip()
    if name.startswith("env."):
        return os.environ.get(name[4:], "")
    if name == "uuid":
        return uuid.uuid4().hex
    if name.startswith("rand:"):
        _, lo, hi = name.split(":")
        return random.randint(int(lo), int(hi))
    value = ctx
    for part in name.split("."):
        if isinstance(value, dict):
            value = value.get(part)
        elif isinstance(value, list) and part.lstrip("-").isdigit():
            idx = int(part)
            value = value[idx] if -len(value) <= idx < len(value) else None
        else:
            return None
    return value


def render(value, ctx):
    """Fill ``${...}`` in strings (also inside dicts / lists). A string that is only one
    template keeps the value's own type (a number stays a number)."""
    if isinstance(value, str):
        whole = TEMPLATE.fullmatch(value)
        if whole:
            v = lookup(ctx, whole.group(1))
            return "" if v is None else v
        return TEMPLATE.sub(lambda m: "" if lookup(ctx, m.group(1)) is None else str(lookup(ctx, m.group(1))), value)
    if isinstance(value, dict):
        return {k: render(v, ctx) for k, v in value.items()}
    if isinstance(value, list):
        return [render(v, ctx) for v in value]
    return value


def expected(step, status):
    want = step.get("expect", "2xx")
    wants = want if isinstance(want, list) else [want]
    for w in wants:
        if isinstance(w, int) and status == w:
            return True
        if isinstance(w, str) and len(w) == 3 and w.endswith("xx") and isinstance(status, int) \
                and str(status)[0] == w[0]:
            return True
        if isinstance(w, str) and w.isdigit() and status == int(w):
            return True
    return False


def _detail(data):
    if isinstance(data, dict):
        d = data.get("detail") or data.get("message") or data.get("error") or (next(iter(data), "") if data else "")
        return str(d[0] if isinstance(d, list) and d else d)[:80]
    return ""


# ── one virtual user ──────────────────────────────────────────────────────────
class Flow:
    def __init__(self, cfg, args):
        self.cfg = cfg
        self.args = args
        self.base = (args.base_url or cfg.get("base_url") or "").rstrip("/")
        self.steps = cfg["steps"]
        self.labels = {s["name"]: s["name"] for s in self.steps}
        self.pool = FilePool(max_bytes=int(args.max_file_mb * 1024 * 1024) if args.max_file_mb else None)
        self.sync_step = args.sync_step

    def url(self, raw, ctx):
        u = render(raw, ctx)
        if u.startswith(("http://", "https://")):
            return u
        return f"{self.base}/{u.lstrip('/')}" if self.base else u

    def upload_bytes(self):
        """Average bytes one user uploads (for the disk budget)."""
        total = 0
        for step in self.steps:
            for spec in (step.get("files") or {}).values():
                total += self.pool.average_bytes(spec)
        return total

    def build_request(self, step, ctx):
        kw = {}
        if step.get("params"):
            kw["params"] = {k: str(v) for k, v in render(step["params"], ctx).items()}
        headers = {**render(self.cfg.get("headers") or {}, ctx), **render(step.get("headers") or {}, ctx)}
        if self.cfg.get("visitor_ip"):
            n = ctx["user"] + 1
            headers["X-Forwarded-For"] = f"10.{(n >> 16) & 255}.{(n >> 8) & 255}.{n & 255}"
        if headers:
            kw["headers"] = {k: str(v) for k, v in headers.items()}
        if step.get("files") or step.get("form") is not None and step.get("multipart", bool(step.get("files"))):
            form = aiohttp.FormData()
            for k, v in render(step.get("form") or {}, ctx).items():
                form.add_field(k, v if isinstance(v, str) else json.dumps(v, ensure_ascii=False))
            for field, spec in (step.get("files") or {}).items():
                name, data, ctype = self.pool.get(render(spec, ctx))
                form.add_field(render(field, ctx), data, filename=name, content_type=ctype)
            kw["data"] = form
        elif step.get("form") is not None:
            kw["data"] = {k: str(v) for k, v in render(step["form"], ctx).items()}
        elif step.get("json") is not None:
            kw["json"] = render(step["json"], ctx)
        elif step.get("body") is not None:
            kw["data"] = str(render(step["body"], ctx)).encode()
        return step.get("method", "GET").upper(), kw

    async def run_step(self, session, stats, step, ctx):
        """True = go on, False = the user failed here."""
        if step.get("when") is not None and not render(step["when"], ctx):
            return True
        method, kw = self.build_request(step, ctx)
        st, data = await timed(session, stats, step["name"], method, self.url(step["url"], ctx), **kw)
        if not expected(step, st):
            if step.get("optional"):
                return True
            stats.fail(f"{step['name']} → {st} {_detail(data)}".strip())
            return False
        for name, path in (step.get("extract") or {}).items():
            ctx[name] = lookup({"body": data}, f"body.{path}" if path not in ("", ".") else "body")
        return True

    async def pause(self, step):
        think = step.get("think_time", self.cfg.get("think_time", self.args.think_time))
        if think:
            await asyncio.sleep(random.uniform(think * 0.5, think * 1.5))

    async def user(self, session, stats, row, idx, barrier=None):
        t0 = time.perf_counter()
        ctx = {**(row or {}), "row": row or {}, "user": idx}
        if self.cfg.get("parallel"):
            results = await asyncio.gather(*(self.run_step(session, stats, s, dict(ctx)) for s in self.steps))
            if all(results):
                stats.succeed(t0)
            return
        for step in self.steps:
            if barrier is not None and step["name"] == self.sync_step:
                await barrier.arrive()
                t0 = time.perf_counter()  # the timing that matters: from the common moment
            if not await self.run_step(session, stats, step, ctx):
                if barrier is not None and not barrier.passed(idx):
                    await barrier.leave()
                return
            await self.pause(step)
        stats.succeed(t0)


class Barrier:
    """Hold every user before the sync step and release them all in the same instant."""

    def __init__(self, n):
        self.waiting = n
        self.event = asyncio.Event()
        self.released = False

    async def arrive(self):
        self.waiting -= 1
        if self.waiting <= 0:
            self.released = True
            self.event.set()
        await self.event.wait()

    async def leave(self):  # a user that failed before the sync step does not hold the others
        self.waiting -= 1
        if self.waiting <= 0:
            self.released = True
            self.event.set()

    def passed(self, _idx):
        return self.released


async def run_level(n, flow, rows, args, first_idx):
    stats = Stats()
    concurrency = min(n, args.concurrency)
    sem = asyncio.Semaphore(concurrency)
    barrier = Barrier(n) if flow.sync_step else None
    done = 0

    async def worker(i):
        nonlocal done
        if args.ramp:
            await asyncio.sleep(args.ramp * i / n)
        if barrier is not None:  # everyone must reach the sync step: no semaphore here
            await flow.user(session, stats, rows[i] if rows else None, first_idx + i, barrier)
        else:
            async with sem:
                await flow.user(session, stats, rows[i] if rows else None, first_idx + i)
        done += 1
        if done % max(1, n // 5) == 0:
            print(f"    {done}/{n} users done", flush=True)

    sustained = getattr(args, "duration", None) if barrier is None else None
    t0 = time.perf_counter()
    width = (n if barrier is not None else concurrency) * (4 if flow.cfg.get("parallel") else 1)
    async with new_session(width, args) as session:
        if sustained:
            await sustain(n, sem, args, lambda i: flow.user(session, stats, rows[i] if rows else None, first_idx + i),
                          stats)
        else:
            await asyncio.gather(*(worker(i) for i in range(n)))
    return summarize(n, concurrency, time.perf_counter() - t0, stats, key_order=[s["name"] for s in flow.steps],
                     sustained=sustained)


class BudgetReached(Exception):
    pass


# ── main ──────────────────────────────────────────────────────────────────────
def add_common_args(ap):
    ap.add_argument("--base-url", help="Send every relative URL to this address (overrides base_url).")
    ap.add_argument("--levels", default="10,50,100,250,500", help="Comma-separated user counts.")
    ap.add_argument("--find-limit", action="store_true",
                    help="Ignore --levels: double users until it breaks, then narrow down the exact limit.")
    ap.add_argument("--start-users", type=int, default=10, help="--find-limit: first level.")
    ap.add_argument("--max-users", type=int, default=10000, help="--find-limit: never go above this.")
    ap.add_argument("--concurrency", type=int, default=500, help="Max users in flight at once.")
    ap.add_argument("--ramp", type=float, default=0, help="Spread user arrivals over N seconds.")
    ap.add_argument("--think-time", type=float, default=0, help="Seconds between steps (random 0.5x-1.5x).")
    ap.add_argument("--duration", type=float,
                    help="Keep every level's users busy for N seconds, each one repeating its visit "
                         "(sustained load). Default: one visit per user (a burst).")
    ap.add_argument("--keep-going", action="store_true",
                    help="Run every level even after one fails (default: stop at the first failed level).")
    ap.add_argument("--target-users", type=int,
                    help="Expected peak of concurrent users: always tested, and the report says whether "
                         "the site is ready to publish for it.")
    ap.add_argument("--timeout", type=float, default=60, help="Per-request timeout in seconds.")
    ap.add_argument("--pause", type=float, default=5, help="Seconds between levels.")
    ap.add_argument("--insecure", action="store_true", help="Skip TLS verification.")
    ap.add_argument("--out", help="Report file name without extension.")
    ap.add_argument("--out-dir", help="Folder for the reports (default: ./reports).")
    ap.add_argument("--yes", action="store_true", help="Do not ask before loading a non-local host.")


def run_flow(cfg, args, title="Stress test", default_name="flow"):
    flow = Flow(cfg, args)
    levels = [int(x) for x in args.levels.split(",") if x.strip()]
    rows, used_file = None, None
    data = cfg.get("data")
    if data:
        rows = load_rows(data)
        if data.get("unique"):
            used_file = Path(f"{data['file']}.used")
            if used_file.exists():
                used = set(used_file.read_text(encoding="utf-8").splitlines())
                key = data.get("key") or next(iter(rows[0]))
                rows = [r for r in rows if str(r.get(key)) not in used]
                print(f"Skipping {len(used):,} rows already used (in {used_file.name})")
        random.shuffle(rows)

    per_user = flow.upload_bytes()
    budget = args.max_upload_gb * 1024 ** 3 if getattr(args, "max_upload_gb", None) else None
    sent = [0.0]
    target = flow.base or next((s["url"] for s in flow.steps if str(s["url"]).startswith("http")), "")
    print(f"Flow: {cfg.get('name', default_name)} · {len(flow.steps)} steps · target {target or '?'}")
    if rows is not None:
        print(f"Data: {len(rows):,} rows" + (" (each used once)" if used_file else ""))
    if per_user:
        print(f"Uploads: ≈ {per_user / 1048576:,.1f} MB per user"
              + (f" · budget {args.max_upload_gb:g} GB ≈ {int(budget // per_user):,} users" if budget else ""))
    if flow.sync_step:
        print(f"Sync step: every user waits, then all send '{flow.sync_step}' in the same instant")
    confirm_target(target, sum(levels), args.yes)

    offset = 0

    def take(n):
        nonlocal offset
        if budget and sent[0] + n * per_user > budget:
            raise BudgetReached(n)
        sent[0] += n * per_user
        if rows is None:
            first = offset
            offset += n
            return None, first
        if used_file is not None and offset + n > len(rows):
            print(f"  ! only {len(rows):,} unused rows left — rows now repeat (add more rows).")
        batch = [rows[(offset + k) % len(rows)] for k in range(n)]
        if used_file is not None:
            key = data.get("key") or next(iter(rows[0]))
            with used_file.open("a", encoding="utf-8") as f:
                f.write("".join(f"{r.get(key)}\n" for r in batch))
        first = offset
        offset += n
        return batch, first

    done_levels = []

    async def run(n):
        batch, first = take(n)
        print(f"\n▶ {n:,} users (concurrency {n if flow.sync_step else min(n, args.concurrency)})", flush=True)
        r = await run_level(n, flow, batch, args, first)
        print_level(r, flow.labels)
        done_levels.append(r)
        await asyncio.sleep(args.pause)
        return r

    started = datetime.now()
    stopped = None
    if not flow.sync_step:
        try:
            batch, first = take(1)
            check_visit(asyncio.run(unsustained(lambda: run_level(1, flow, batch, args, first), args)), flow.labels)
        except BudgetReached:
            pass
    try:
        results = asyncio.run(run_levels(run, levels, args))
    except BudgetReached as stop:
        results = sorted(done_levels, key=lambda r: r["users"])
        stopped = f"upload budget reached before the {stop.args[0]:,}-user level"
        print(f"\n  ! {stopped} — raise --max-upload-gb to go further.")
    if not results:
        return None
    name = cfg.get("name", default_name)
    groups = [(name + (f" — all send '{flow.sync_step}' together" if flow.sync_step else ""), results)]
    print_summary(groups)
    meta = {"started": started.isoformat(timespec="seconds"), "target": target, "steps": len(flow.steps)}
    if rows is not None:
        meta["rows"] = len(rows)
    if per_user:
        meta["upload_mb_per_user"] = round(per_user / 1048576, 1)
        meta["uploaded_gb"] = round(sent[0] / 1024 ** 3, 1)
    if stopped:
        meta["stopped"] = stopped
    if getattr(args, "duration", None) and not flow.sync_step:
        meta["sustained_s"] = args.duration
    add_readiness(meta, groups, args)
    out = args.out or f"{re.sub(r'[^A-Za-z0-9_-]+', '_', name).strip('_') or default_name}_{started:%Y%m%d_%H%M%S}"
    return write_reports(out, title, meta, groups, flow.labels, out_dir=args.out_dir)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("config", help="The flow file (.yaml / .json).")
    add_common_args(ap)
    ap.add_argument("--sync-step", help="Hold every user before this step, then send it from all at the same instant.")
    ap.add_argument("--max-upload-gb", type=float, help="Stop before uploading more than this (files fill the server's disk).")
    ap.add_argument("--max-file-mb", type=float, help="Keep every generated file under this size (the server's limit).")
    args = ap.parse_args()
    cfg = load_config(args.config)
    if args.sync_step and args.sync_step not in {s["name"] for s in cfg["steps"]}:
        sys.exit(f"--sync-step: no step named {args.sync_step!r}")
    run_flow(cfg, args, title=cfg.get("title", "Stress test"), default_name=Path(args.config).stem)


if __name__ == "__main__":
    main()
