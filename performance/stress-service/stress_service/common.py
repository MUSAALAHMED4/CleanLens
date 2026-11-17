"""Shared pieces of the stress-test tools: timing, stats, console + HTML report."""

import asyncio
import html
import json
import os
import statistics
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlparse

try:
    import aiohttp
except ImportError:  # pragma: no cover
    sys.exit("aiohttp is required: pip install aiohttp")

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def is_server_failure(status):
    """The server could not answer (as opposed to a business 4xx like 'shift full')."""
    return not isinstance(status, int) or status >= 500 or status == 429


class Stats:
    def __init__(self):
        self.started = time.perf_counter()
        self.wall_started = time.time()  # to match the server's CPU/memory samples (monitor.py)
        self.latency = defaultdict(list)  # key -> [ms]
        self.status = defaultdict(Counter)  # key -> {status: n}
        self.errors = Counter()  # reason -> n
        self.ok = 0
        self.failed = 0
        self.retries = 0
        self.flow_ms = []
        self.flow_end = []  # seconds since start, per successful user
        # (end_s, latency_ms, server_failure, status, requests_in_flight_at_start)
        self.events = []
        self.in_flight = 0

    def fail(self, reason):
        self.failed += 1
        self.errors[reason] += 1

    def succeed(self, flow_started):
        now = time.perf_counter()
        self.ok += 1
        self.flow_ms.append((now - flow_started) * 1000)
        self.flow_end.append(now - self.started)


async def timed(session, stats, key, method, url, **kw):
    """Send one request; return (status, json-or-None). Status is 'timeout' or
    'conn_error' when no HTTP answer came back."""
    stats.in_flight += 1
    in_flight = stats.in_flight
    t0 = time.perf_counter()
    status, data = None, None
    try:
        status, data = await _send(session, method, url, **kw)
    finally:
        stats.in_flight -= 1
    end = time.perf_counter()
    ms = (end - t0) * 1000
    stats.latency[key].append(ms)
    stats.status[key][status] += 1
    stats.events.append((end - stats.started, ms, is_server_failure(status), status, in_flight))
    return status, data


async def _send(session, method, url, **kw):
    status, data = None, None
    try:
        async with session.request(method, url, **kw) as resp:
            body = await resp.read()
            status = resp.status
            if "json" in (resp.headers.get("Content-Type") or ""):
                try:
                    data = json.loads(body)
                except ValueError:
                    pass
    except asyncio.TimeoutError:
        status = "timeout"
    except aiohttp.ClientError:
        status = "conn_error"
    return status, data


def new_session(concurrency, args, headers=None):
    connector = aiohttp.TCPConnector(limit=concurrency, ssl=not args.insecure)
    timeout = aiohttp.ClientTimeout(total=args.timeout)
    base = {"Accept": "application/json", "User-Agent": "stress-service/1.0"}
    return aiohttp.ClientSession(connector=connector, timeout=timeout, headers={**base, **(headers or {})})


def confirm_target(api, total, assume_yes):
    host = urlparse(api).hostname or ""
    if host in LOCAL_HOSTS:
        print("  ! Local run: the numbers depend on this machine (its database, its worker count, "
              "the OS connection backlog) — load a staging server for numbers that mean something.")
        return
    if assume_yes:
        return
    ans = input(f"This sends load for up to {total:,} users to {host}. Continue? [y/N] ")
    if ans.strip().lower() != "y":
        sys.exit("Aborted.")




# ── numbers ───────────────────────────────────────────────────────────────────
def pct(values, p):
    if not values:
        return 0.0
    values = sorted(values)
    return values[min(len(values) - 1, max(0, int(round(p / 100 * (len(values) - 1)))))]


BREAK_ERROR_RATE = 0.05  # a second with ≥5% server failures counts as "broken"


def timeline(stats):
    """Per-second buckets: successful and failed answers, p95 latency, peak in-flight."""
    if not stats.events:
        return []
    buckets = defaultdict(lambda: {"ok": 0, "err": 0, "lat": [], "in_flight": 0, "status": Counter()})
    for end_s, ms, failed, status, in_flight in stats.events:
        b = buckets[int(end_s)]
        b["err" if failed else "ok"] += 1
        b["lat"].append(ms)
        b["in_flight"] = max(b["in_flight"], in_flight)
        if failed:
            b["status"][str(status)] += 1
    out = []
    for sec in range(max(buckets) + 1):
        b = buckets.get(sec) or {"ok": 0, "err": 0, "lat": [], "in_flight": 0, "status": Counter()}
        out.append({
            "s": sec,
            "ok": b["ok"],
            "err": b["err"],
            "p95_ms": round(pct(b["lat"], 95), 1),
            "in_flight": b["in_flight"],
            "fail_status": dict(b["status"]),
        })
    return out


def find_break(tl, stats):
    """First second where server failures reach BREAK_ERROR_RATE, and the state at that moment."""
    for b in tl:
        total = b["ok"] + b["err"]
        if b["err"] and b["err"] / total >= BREAK_ERROR_RATE:
            sec = b["s"]
            before = [e for e in stats.events if e[0] < sec]
            return {
                "at_s": sec,
                "in_flight": b["in_flight"],
                "users_done_before": sum(1 for t in stats.flow_end if t < sec),
                "requests_ok_before": sum(1 for e in before if not e[2]),
                "error_rate_that_second": round(100 * b["err"] / total, 1),
                "cause": Counter(b["fail_status"]).most_common(1)[0][0],
            }
    return None


def peak_rate(tl, window=3):
    """Best sustained successful answers/s (rolling average, so one lucky second doesn't count)."""
    if not tl:
        return 0.0
    oks = [b["ok"] for b in tl]
    if len(oks) <= window:
        return round(sum(oks) / len(oks), 1)
    return round(max(sum(oks[i:i + window]) / window for i in range(len(oks) - window + 1)), 1)


def summarize(n, concurrency, wall, stats, key_order=None):
    keys = key_order or sorted(stats.latency)
    detail = {}
    total = 0
    for key in keys:
        lat = stats.latency.get(key)
        if not lat:
            continue
        total += len(lat)
        detail[key] = {
            "requests": len(lat),
            "status": {str(k): v for k, v in stats.status[key].most_common()},
            "avg_ms": round(statistics.fmean(lat), 1),
            "p50_ms": round(pct(lat, 50), 1),
            "p90_ms": round(pct(lat, 90), 1),
            "p95_ms": round(pct(lat, 95), 1),
            "p99_ms": round(pct(lat, 99), 1),
            "max_ms": round(max(lat), 1),
        }
    tl = timeline(stats)
    return {
        "wall_start": stats.wall_started,
        "wall_end": time.time(),
        "users": n,
        "concurrency": concurrency,
        "duration_s": round(wall, 2),
        "requests": total,
        "requests_per_user": round(total / n, 2) if n else 0,
        "rps": round(total / wall, 1) if wall else 0,
        "peak_ok_rps": peak_rate(tl),
        "peak_in_flight": max((e[4] for e in stats.events), default=0),
        "ok": stats.ok,
        "failed": stats.failed,
        "success_rate": round(100 * stats.ok / n, 2) if n else 0,
        "retries": stats.retries,
        "flow_p50_ms": round(pct(stats.flow_ms, 50), 1),
        "flow_p95_ms": round(pct(stats.flow_ms, 95), 1),
        "break": find_break(tl, stats),
        "timeline": tl,
        "detail": detail,
        "errors": dict(stats.errors.most_common(15)),
    }


def verdict(r):
    if r["success_rate"] >= 99 and r["flow_p95_ms"] < 2000:
        return "PASS"
    if r["success_rate"] >= 95 and r["flow_p95_ms"] < 5000:
        return "WARN"
    return "FAIL"


VERDICT_RULE = ("PASS = ≥99% success and p95 of the whole flow < 2 s · "
                "WARN = ≥95% and < 5 s · otherwise FAIL.")


# ── capacity: how far did it go, where did it stop ────────────────────────────
CAUSES = {
    "conn_error": "the server refused new connections — its connection queue was full (not enough workers / listen backlog)",
    "timeout": "requests timed out — the server was too busy to answer in time",
    "429": "rate limit (throttle) — too many requests from one IP were rejected",
    "500": "internal server error (500) — check the backend logs (e.g. 'database is locked')",
    "502": "the gateway (nginx) found no application server available (502)",
    "503": "service unavailable (503) — the server was overloaded",
    "504": "the gateway waited too long for the application server (504)",
}


def explain_cause(cause):
    return CAUSES.get(str(cause), f"failed response: {cause}")


def analyze_capacity(results):
    """Across all levels: the highest load that held, the first that broke, and why."""
    results = sorted(results, key=lambda r: r["users"])
    passed = [r for r in results if verdict(r) == "PASS"]
    degraded = [r for r in results if verdict(r) == "WARN"]
    failed = [r for r in results if verdict(r) == "FAIL"]
    first_fail = failed[0] if failed else None
    best = max(results, key=lambda r: r["peak_ok_rps"], default=None)
    per_user = best["requests_per_user"] if best and best["requests_per_user"] else 1
    cap = {
        "max_stable_users": passed[-1]["users"] if passed else None,
        "max_degraded_users": degraded[-1]["users"] if degraded else None,
        "first_failed_users": first_fail["users"] if first_fail else None,
        "peak_ok_rps": best["peak_ok_rps"] if best else 0,
        "peak_users_per_s": round(best["peak_ok_rps"] / per_user, 1) if best else 0,
        "break": None,
    }
    breaker = first_fail or next((r for r in results if r["break"]), None)
    if breaker and breaker["break"]:
        cap["break"] = {**breaker["break"], "level": breaker["users"]}
    elif first_fail:
        # Failed without a burst of server failures: either business errors or plain slowness.
        reason = next(iter(first_fail["errors"]), None)
        cap["break"] = {"level": first_fail["users"], "cause": "slow" if not reason else "errors",
                        "reason": reason, "p95_ms": first_fail["flow_p95_ms"],
                        "success_rate": first_fail["success_rate"]}
    cap["text"] = capacity_text(cap, results)
    return cap


def capacity_text(cap, results):
    lines = []
    lowest = results[0]["users"] if results else 0
    if cap["max_stable_users"]:
        lines.append(f"✅ Max stable load: {cap['max_stable_users']:,} concurrent users "
                     "(≥ 99% success and p95 under 2 s).")
    elif cap["max_degraded_users"]:
        lines.append(f"⚠️ No level fully passed; highest acceptable-but-slow load: {cap['max_degraded_users']:,} users.")
    else:
        lines.append(f"❌ Did not hold even the lowest level tested ({lowest:,} users) — the limit is below that.")
    if cap["max_degraded_users"] and cap["max_stable_users"] and cap["max_degraded_users"] > cap["max_stable_users"]:
        lines.append(f"⚠️ Up to {cap['max_degraded_users']:,} users it still works, but slowly or with a few errors.")

    b = cap["break"]
    if b and b.get("cause") == "errors":
        lines.append(f"⛔ Stopped at {b['level']:,} users: only {b['success_rate']}% succeeded. "
                     f"Most common failure: {b['reason']}.")
    elif b and b.get("cause") == "slow":
        lines.append(f"⛔ Stopped at {b['level']:,} users: no server failures, but responses became too slow "
                     f"(p95 = {b['p95_ms'] / 1000:.1f} s, {b['success_rate']}% success).")
    elif b:
        lines.append(f"⛔ Breaking point: at {b['level']:,} users — failures started {b['at_s']} s into the run, "
                     f"with {b['in_flight']:,} requests in flight, after {b['users_done_before']:,} users had finished. "
                     f"{b['error_rate_that_second']}% of answers failed in that second.")
        lines.append(f"🔎 Cause: {explain_cause(b['cause'])}.")
    else:
        lines.append("✅ Did not break at any tested level — the limit is above the highest level; "
                     "try bigger levels or --find-limit.")
    if cap["peak_ok_rps"]:
        lines.append(f"📈 Peak throughput: {cap['peak_ok_rps']:,} successful requests/s "
                     f"≈ {cap['peak_users_per_s']:,} users completing per second "
                     f"(≈ {int(cap['peak_users_per_s'] * 60):,} users/minute if arrivals are spread out).")
    return lines


async def find_limit(run, start, max_users, precision=0.1):
    """Double the users until a level FAILs, then bisect between the last good and first bad level.
    `run(n)` is an async function returning a summarize() result."""
    results = []
    lo, hi, n = 0, None, start
    while n <= max_users:
        r = await run(n)
        results.append(r)
        if verdict(r) == "FAIL":
            hi = n
            break
        lo, n = n, n * 2
    if hi is None:
        return results
    while lo and (hi - lo) / lo > precision:
        mid = (lo + hi) // 2
        if mid in (lo, hi):
            break
        r = await run(mid)
        results.append(r)
        if verdict(r) == "FAIL":
            hi = mid
        else:
            lo = mid
    return sorted(results, key=lambda r: r["users"])


# ── output ────────────────────────────────────────────────────────────────────
def print_level(r, labels=None):
    labels = labels or {}
    print(f"  → {r['ok']}/{r['users']} ok ({r['success_rate']}%), {r['duration_s']}s, "
          f"{r['rps']} req/s (peak {r['peak_ok_rps']} ok/s), flow p50 {r['flow_p50_ms']} / "
          f"p95 {r['flow_p95_ms']} ms  [{verdict(r)}]")
    if r.get("break"):
        b = r["break"]
        print(f"     ⛔ broke at {b['at_s']}s — {b['in_flight']} requests in flight, "
              f"{b['users_done_before']} users done before, cause {b['cause']}")
    for key, s in r["detail"].items():
        name = labels.get(key, key)
        if len(name) > 48:
            name = name[:45] + "..."
        print(f"     {name:<48} n={s['requests']:<6} p50={s['p50_ms']:<8} p95={s['p95_ms']:<8} "
              f"max={s['max_ms']:<8} {s['status']}")
    for msg, c in r["errors"].items():
        print(f"     ! {c} × {msg}")


def print_summary(groups):
    print("\n══ Summary ══")
    for name, results in groups:
        print(f"\n{name}")
        print(f"{'Users':>9} {'Success':>8} {'req/s':>8} {'p95 ms':>9}  Verdict")
        for r in sorted(results, key=lambda r: r["users"]):
            print(f"{r['users']:>9,} {r['success_rate']:>7}% {r['rps']:>8} {r['flow_p95_ms']:>9}  {verdict(r)}")
        print()
        for line in analyze_capacity(results)["text"]:
            print(f"  {line}")


def report_dir(out_dir=None):
    """Where reports go: --out-dir, else ./reports (the service's folder when run with ./stress)."""
    data = os.environ.get("STRESS_DATA_DIR")
    path = Path(out_dir).expanduser() if out_dir else (Path(data) if data else Path.cwd()) / "reports"
    path.mkdir(parents=True, exist_ok=True)
    return path


def attach_server_usage(meta, groups):
    """With a server started by ./stress server: its specs, and its peak CPU / memory per level."""
    from . import monitor

    mon = monitor.current
    if not mon:
        return
    meta["server"] = mon.spec_text()
    peaks = {}
    for _, results in groups:
        for r in results:
            if "wall_start" in r:
                r["server_usage"] = mon.window(r["wall_start"], r["wall_end"])
                for k, v in r["server_usage"].items():
                    peaks[k] = max(peaks.get(k, 0), v)
    for k, v in peaks.items():
        meta[f"server_peak_{k}"] = v


def write_reports(base, title, meta, groups, labels=None, out_dir=None):
    groups = [(n, sorted(r, key=lambda x: x["users"])) for n, r in groups]
    attach_server_usage(meta, groups)
    # A bare name lands in the report folder; a path given with --out is kept as is.
    base = Path(base).expanduser()
    if len(base.parts) == 1:
        base = report_dir(out_dir) / base
    Path(f"{base}.json").write_text(
        json.dumps({"title": title, "labels": labels or {}, "meta": meta, "groups": [
            {"name": n, "capacity": analyze_capacity(r), "results": r} for n, r in groups
        ]}, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )
    Path(f"{base}.html").write_text(_html(title, meta, groups, labels or {}), encoding="utf-8")
    from .report_ar import write_ar

    arabic = write_ar(f"{base}.json")
    print(f"\nReport: {base}.html\nArabic: {arabic}\nRaw:    {base}.json")
    return base


def _chart(tl, brk):
    """Per-second bars: successful (green) and failed (red) answers; dashed line where it broke."""
    if not tl:
        return ""
    w, h, pad = 720, 150, 24
    peak = max(max(b["ok"] + b["err"] for b in tl), 1)
    bw = (w - pad) / len(tl)
    bars = []
    for i, b in enumerate(tl):
        x = pad + i * bw
        ok_h = (h - 20) * b["ok"] / peak
        err_h = (h - 20) * b["err"] / peak
        tip = f"{b['s']}s: {b['ok']} ok, {b['err']} failed, p95 {b['p95_ms']} ms, {b['in_flight']} in flight"
        bars.append(
            f"<g><title>{html.escape(tip)}</title>"
            f"<rect x='{x:.1f}' y='{h - ok_h:.1f}' width='{max(bw - 1, 1):.1f}' height='{ok_h:.1f}' fill='var(--ok)'/>"
            f"<rect x='{x:.1f}' y='{h - ok_h - err_h:.1f}' width='{max(bw - 1, 1):.1f}' height='{err_h:.1f}' fill='var(--bad)'/></g>"
        )
    mark = ""
    if brk:
        x = pad + brk["at_s"] * bw
        mark = (f"<line x1='{x:.1f}' x2='{x:.1f}' y1='12' y2='{h}' stroke='var(--fg)' stroke-dasharray='4 3'/>"
                f"<text x='{x + 4:.1f}' y='12' font-size='11' fill='var(--fg)'>broke at {brk['at_s']}s</text>")
    return (f"<svg viewBox='0 0 {w} {h + 16}' width='100%' role='img' aria-label='answers per second'>"
            f"<text x='0' y='12' font-size='10' fill='var(--muted)'>{peak}/s</text>"
            f"<line x1='{pad}' x2='{w}' y1='{h}' y2='{h}' stroke='var(--line)'/>{''.join(bars)}{mark}"
            f"<text x='{pad}' y='{h + 13}' font-size='10' fill='var(--muted)'>0s</text>"
            f"<text x='{w}' y='{h + 13}' font-size='10' fill='var(--muted)' text-anchor='end'>{len(tl)}s</text></svg>"
            "<div class=legend><span class=sw style='background:var(--ok)'></span>successful answers/s "
            "<span class=sw style='background:var(--bad)'></span>server failures/s (5xx, 429, refused, timeout)</div>")


def _capacity_box(cap):
    esc = html.escape

    def tile(label, value, cls=""):
        return f"<div class='tile {cls}'><div class=tl>{label}</div><div class=tv>{value}</div></div>"

    b = cap["break"]
    stable = f"{cap['max_stable_users']:,}" if cap["max_stable_users"] else "—"
    broke = f"{b['level']:,}" if b else "did not break"
    when = f"{b['at_s']} s · {b['in_flight']:,} in flight" if b and "at_s" in b else "—"
    tiles = (tile("Max stable load (users)", stable, "ok")
             + tile("Broke at (users)", broke, "bad" if b else "ok")
             + tile("Moment it broke", when)
             + tile("Peak throughput", f"{cap['peak_ok_rps']:,} req/s"))
    lines = "".join(f"<li>{esc(l)}</li>" for l in cap["text"])
    return f"<div class=cap><h3>Capacity — how far it went and where it stopped</h3><div class=tiles>{tiles}</div><ul>{lines}</ul></div>"


def _html(title, meta, groups, labels):
    esc = html.escape
    sections = []
    for name, results in groups:
        cap = analyze_capacity(results)
        worst = max((r["flow_p95_ms"] for r in results), default=1) or 1
        rows = "".join(
            f"<tr><td class=num>{r['users']:,}</td><td class=num>{r['concurrency']}</td>"
            f"<td class=num>{r['duration_s']}</td><td class=num>{r['rps']}</td><td class=num>{r['peak_ok_rps']}</td>"
            f"<td class=num>{r['success_rate']}%</td><td class=num>{r['failed']}</td>"
            f"<td class=num>{r['flow_p50_ms']}</td><td class=num>{r['flow_p95_ms']}</td>"
            f"<td><span class=bar style='width:{max(2, 100 * r['flow_p95_ms'] / worst):.0f}%'></span></td>"
            f"<td>{(str(r['break']['at_s']) + ' s') if r.get('break') else '—'}</td>"
            f"<td><span class='tag {verdict(r).lower()}'>{verdict(r)}</span></td></tr>"
            for r in results
        )
        details = []
        for r in results:
            drows = "".join(
                f"<tr><td class=ep>{esc(labels.get(k, k))}</td><td class=num>{s['requests']}</td>"
                f"<td class=num>{s['avg_ms']}</td><td class=num>{s['p50_ms']}</td><td class=num>{s['p95_ms']}</td>"
                f"<td class=num>{s['p99_ms']}</td><td class=num>{s['max_ms']}</td>"
                f"<td><code>{esc(json.dumps(s['status']))}</code></td></tr>"
                for k, s in r["detail"].items()
            )
            errs = "".join(f"<li><b>{c}</b> × {esc(m)}</li>" for m, c in r["errors"].items()) or "<li>None</li>"
            brk = r.get("break")
            brk_line = (f"<p class=brk>⛔ Broke after {brk['at_s']} s — {brk['in_flight']:,} requests in flight, "
                        f"{brk['users_done_before']:,} users finished before. Cause: {esc(explain_cause(brk['cause']))}</p>"
                        if brk else "<p class=okline>✅ No server failures at this level</p>")
            details.append(
                f"<details><summary>{r['users']:,} users — {verdict(r)}</summary>"
                f"{brk_line}{_chart(r.get('timeline'), brk)}<div class=scroll><table>"
                f"<thead><tr><th>Request</th><th class=num>n</th><th class=num>avg</th><th class=num>p50</th>"
                f"<th class=num>p95</th><th class=num>p99</th><th class=num>max</th><th>HTTP status</th></tr></thead>"
                f"<tbody>{drows}</tbody></table></div><h4>Errors</h4><ul>{errs}</ul></details>"
            )
        sections.append(
            f"<section><h2>{esc(name)}</h2>{_capacity_box(cap)}<div class=scroll><table><thead><tr>"
            f"<th class=num>Users</th><th class=num>Concurrency</th><th class=num>Duration s</th><th class=num>req/s</th>"
            f"<th class=num>Peak ok/s</th><th class=num>Success</th><th class=num>Failed</th><th class=num>p50 ms</th>"
            f"<th class=num>p95 ms</th><th style='width:18%'>p95</th><th>Broke at</th><th>Verdict</th></tr></thead>"
            f"<tbody>{rows}</tbody></table></div>{''.join(details)}</section>"
        )
    meta_line = " · ".join(f"{esc(str(k))}: <code>{esc(str(v))}</code>" for k, v in meta.items())
    return f"""<!doctype html><html lang=en><head><meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1"><title>{esc(title)}</title><style>
:root{{--bg:#f7f7f5;--fg:#1d1d1b;--muted:#6b6b66;--card:#fff;--line:#e3e3de;--accent:#2f6fdb;--ok:#1f8a4c;--warn:#b7791f;--bad:#c53030;--soft:#f1f1ec}}
@media (prefers-color-scheme:dark){{:root{{--bg:#161615;--fg:#ecece8;--muted:#9a9a94;--card:#1f1f1d;--line:#33332f;--accent:#6d9cf0;--ok:#4cc38a;--warn:#e0a84a;--bad:#f06a6a;--soft:#262623}}}}
body{{background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,sans-serif;margin:0;padding:24px 16px}}
main{{max-width:1150px;margin:auto}}h1{{margin:0 0 6px}}h2{{margin:0 0 12px;font-size:17px;word-break:break-all}}
.meta{{color:var(--muted);margin-bottom:20px}}.scroll{{overflow-x:auto}}
section{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px 16px;margin-bottom:18px}}
table{{border-collapse:collapse;width:100%}}th,td{{padding:7px 9px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}}
th{{color:var(--muted);font-weight:600;font-size:12px}}.num{{text-align:right;font-variant-numeric:tabular-nums}}
td.ep{{white-space:normal;word-break:break-all;min-width:240px}}
.bar{{display:inline-block;height:8px;border-radius:4px;background:var(--accent)}}
.tag{{font-weight:600;font-size:12px}}.pass{{color:var(--ok)}}.warn{{color:var(--warn)}}.fail{{color:var(--bad)}}
.cap{{background:var(--soft);border-radius:10px;padding:12px 16px;margin-bottom:14px}}.cap h3{{margin:0 0 10px;font-size:16px}}
.cap ul{{margin:10px 0 0;padding-inline-start:18px}}.cap li{{margin:4px 0}}
.tiles{{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}}
.tile{{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:10px 12px}}
.tl{{color:var(--muted);font-size:12px}}.tv{{font-size:20px;font-weight:700;font-variant-numeric:tabular-nums}}
.tile.ok .tv{{color:var(--ok)}}.tile.bad .tv{{color:var(--bad)}}
.brk{{color:var(--bad);margin:8px 0}}.okline{{color:var(--ok);margin:8px 0}}
.legend{{color:var(--muted);font-size:12px;margin:2px 0 8px}}.sw{{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 4px 0 10px;vertical-align:middle}}
details{{margin-top:10px}}summary{{cursor:pointer;color:var(--accent)}}code{{font-size:12px}}</style></head>
<body><main><h1>{esc(title)}</h1><div class=meta>{meta_line}</div>{''.join(sections)}
<p class=meta>{esc(VERDICT_RULE)} A level "breaks" at the first second where ≥{int(BREAK_ERROR_RATE * 100)}% of answers are server failures.</p></main></body></html>"""


async def run_levels(run, levels, args):
    """Fixed --levels, or --find-limit's search for the breaking point."""
    if getattr(args, "find_limit", False):
        return await find_limit(run, args.start_users, args.max_users)
    return [await run(n) for n in levels]
