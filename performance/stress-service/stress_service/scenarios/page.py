#!/usr/bin/env python
"""Stress test any page of any website: give it the page link.

1. Record — opens the page in headless Chrome and records the requests the page
   really makes (its API calls; with --include-assets also scripts, styles, images).
2. Replay — N virtual users each load the page at the same time: every
   recorded request is sent in parallel, like a browser does.

    ./stress page --page https://example.com/products --find-limit
    ./stress page --page https://app.example.com/dashboard -H "Authorization: Bearer $TOKEN"
    ./stress page --page https://app.example.com/ --cookie "sessionid=..." --api https://app.example.com/api
    ./stress page --page http://localhost:3000/app --local-storage accessToken=$STRESS_TOKEN

Only read requests (GET/HEAD) are replayed unless --include-writes is given,
so testing a page never creates or changes data by accident.

Recorded requests can be saved and reused (edit the JSON to add/remove
requests):  --save-scenario dashboard.json   /   --scenario dashboard.json
"""

import argparse
import asyncio
import json
import os
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

from ..common import (
    Stats,
    confirm_target,
    new_session,
    print_level,
    print_summary,
    run_levels,
    summarize,
    timed,
    write_reports,
)

READ_METHODS = {"GET", "HEAD", "OPTIONS"}
PLAYWRIGHT_CACHE = Path.home() / "Library/Caches/ms-playwright"


# ── 1. record ─────────────────────────────────────────────────────────────────
async def _launch(pw):
    """Playwright's bundled Chromium, else the installed Chrome, else any cached build."""
    try:
        return await pw.chromium.launch()
    except Exception:
        pass
    try:
        return await pw.chromium.launch(channel="chrome")
    except Exception:
        pass
    for exe in sorted(PLAYWRIGHT_CACHE.glob("chromium-*/chrome-*/*.app/Contents/MacOS/*"), reverse=True):
        try:
            return await pw.chromium.launch(executable_path=str(exe))
        except Exception:
            continue
    sys.exit("No Chromium found: run `python -m playwright install chromium` or install Google Chrome.")


def local_storage_script(items):
    return "try{%s}catch(e){}" % "".join(
        f"localStorage.setItem({json.dumps(k)},{json.dumps(v)});" for k, v in items.items()
    )


ASSET_TYPES = ("document", "script", "stylesheet", "image", "font", "media")


async def record(page_url, api, settle_s, show, headers, cookies, storage_script, include_assets):
    try:
        from playwright.async_api import async_playwright
    except ImportError:
        sys.exit("Recording needs playwright: pip install playwright (or pass --scenario).")

    captured = []
    async with async_playwright() as pw:
        browser = await _launch(pw)
        context = await browser.new_context(extra_http_headers=headers or None)
        if cookies:
            host = urlparse(page_url).hostname
            await context.add_cookies([{"name": k, "value": v, "domain": host, "path": "/"} for k, v in cookies.items()])
        if storage_script:
            await context.add_init_script(storage_script)
        page = await context.new_page()
        kinds = ("xhr", "fetch") + (ASSET_TYPES if include_assets else ())

        def on_request(req):
            if req.resource_type in kinds and (not api or req.url.startswith(api)) \
                    and req.url.startswith(("http://", "https://")):
                captured.append({
                    "method": req.method,
                    "url": req.url,
                    "body": req.post_data,
                    "content_type": req.headers.get("content-type"),
                })

        page.on("request", on_request)
        try:
            await page.goto(page_url, wait_until="networkidle", timeout=60000)
        except Exception as exc:  # networkidle can time out on polling pages
            print(f"  ! page did not go idle ({type(exc).__name__}); using what was captured")
        await page.wait_for_timeout(settle_s * 1000)
        final_url = page.url
        if show:
            shot = f"recorded_{urlparse(page_url).path.strip('/').replace('/', '_') or 'home'}.png"
            await page.screenshot(path=shot, full_page=True)
            print(f"  screenshot: {shot}")
        await browser.close()

    if "login" in urlparse(final_url).path and "login" not in urlparse(page_url).path:
        print("  ! the page redirected to a login page — pass the login (-H, --cookie, --local-storage or --login)")

    # React StrictMode / re-renders fire the same call twice; keep one of each.
    seen, unique = set(), []
    for r in captured:
        key = (r["method"], r["url"], r["body"])
        if key not in seen:
            seen.add(key)
            unique.append(r)
    return {"page": page_url, "recorded_at": datetime.now().isoformat(timespec="seconds"), "requests": unique}


# ── 2. replay ─────────────────────────────────────────────────────────────────
def request_key(r, api):
    if api and r["url"].startswith(api):
        return f"{r['method']} {r['url'][len(api):] or '/'}"
    p = urlparse(r["url"])
    return f"{r['method']} {p.netloc}{p.path}" + (f"?{p.query}" if p.query else "")


async def page_view(session, stats, requests, api):
    t0 = time.perf_counter()

    async def one(r):
        kw = {}
        if r.get("body") is not None:
            kw["data"] = r["body"].encode() if isinstance(r["body"], str) else r["body"]
            if r.get("content_type"):
                kw["headers"] = {"Content-Type": r["content_type"]}
        st, _ = await timed(session, stats, request_key(r, api), r["method"], r["url"], **kw)
        return r, st

    results = await asyncio.gather(*(one(r) for r in requests))
    bad = [(r, st) for r, st in results if not (isinstance(st, int) and st < 400)]
    if bad:
        r, st = bad[0]
        stats.fail(f"{request_key(r, api)} → {st}")
    else:
        stats.succeed(t0)


async def run_level(n, requests, api, args, headers):
    stats = Stats()
    concurrency = min(n, args.concurrency)
    sem = asyncio.Semaphore(concurrency)
    done = 0

    async def user(i):
        nonlocal done
        if args.ramp:
            await asyncio.sleep(args.ramp * i / n)
        async with sem:
            await page_view(session, stats, requests, api)
        done += 1
        if done % max(1, n // 5) == 0:
            print(f"    {done}/{n} users done", flush=True)

    t0 = time.perf_counter()
    # Each user fires several requests at once, so allow a few sockets per user.
    async with new_session(concurrency * 4, args, headers) as session:
        await asyncio.gather(*(user(i) for i in range(n)))
    return summarize(n, concurrency, time.perf_counter() - t0, stats,
                     key_order=[request_key(r, api) for r in requests])


# ── main ──────────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--page", action="append", default=[], help="Page link to test (repeatable).")
    ap.add_argument("--scenario", action="append", default=[], help="Replay a saved scenario JSON instead of recording.")
    ap.add_argument("--save-scenario", help="Save the recorded requests to this JSON (one page only).")
    ap.add_argument("--api", help="Only record requests starting with this (e.g. https://site/api). "
                                   "Default: every API (xhr/fetch) request of the page, on any host.")
    ap.add_argument("--include-assets", action="store_true",
                    help="Also record the page itself, scripts, styles, images and fonts (the whole page weight).")
    ap.add_argument("-H", "--header", action="append", default=[], help="'Name: value' sent while recording and replaying.")
    ap.add_argument("--cookie", action="append", default=[], help="name=value cookie (repeatable).")
    ap.add_argument("--local-storage", action="append", default=[], help="key=value put in localStorage before the page opens.")
    ap.add_argument("--token", default=os.environ.get("STRESS_TOKEN"),
                    help="Bearer token: sent as 'Authorization: Bearer ...' (default: $STRESS_TOKEN).")
    ap.add_argument("--replay-api", help="Send the load to this base instead of --api (e.g. record locally, load staging).")
    ap.add_argument("--replay-token", default=os.environ.get("STRESS_REPLAY_TOKEN"),
                    help="Bearer token for the replay (default: $STRESS_REPLAY_TOKEN, else --token).")
    ap.add_argument("--levels", default="100,1000,5000,10000", help="Comma-separated user counts.")
    ap.add_argument("--find-limit", action="store_true",
                    help="Ignore --levels: double users until it breaks, then narrow down the exact limit.")
    ap.add_argument("--start-users", type=int, default=50, help="--find-limit: first level.")
    ap.add_argument("--max-users", type=int, default=20000, help="--find-limit: never go above this.")
    ap.add_argument("--concurrency", type=int, default=500, help="Max users loading the page at once.")
    ap.add_argument("--ramp", type=float, default=0, help="Spread user arrivals over N seconds.")
    ap.add_argument("--include-writes", action="store_true", help="Also replay POST/PUT/PATCH/DELETE (changes data!).")
    ap.add_argument("--settle", type=float, default=2, help="Seconds to keep recording after the page goes idle.")
    ap.add_argument("--screenshot", action="store_true", help="Save a screenshot of the recorded page.")
    ap.add_argument("--record-only", action="store_true", help="Record (and save) without load testing.")
    ap.add_argument("--timeout", type=float, default=60, help="Per-request timeout in seconds.")
    ap.add_argument("--pause", type=float, default=5, help="Seconds between levels.")
    ap.add_argument("--insecure", action="store_true", help="Skip TLS verification.")
    ap.add_argument("--out", help="Report file name without extension (default page_stress_<time>).")
    ap.add_argument("--out-dir", help="Folder for the reports (default: ./reports).")
    ap.add_argument("--yes", action="store_true", help="Do not ask before loading a non-local host.")
    args = ap.parse_args()

    if not args.page and not args.scenario:
        ap.error("give --page <link> (or --scenario file.json)")
    levels = [int(x) for x in args.levels.split(",") if x.strip()]

    scenarios = []
    for path in args.scenario:
        scenarios.append(json.loads(Path(path).read_text(encoding="utf-8")))
    api = (args.api or "").rstrip("/")
    headers = {}
    for h in args.header:
        k, _, v = h.partition(":")
        headers[k.strip()] = v.strip()
    cookies = dict(c.split("=", 1) for c in args.cookie)
    storage = dict(i.split("=", 1) for i in args.local_storage)
    if args.token:
        headers.setdefault("Authorization", f"Bearer {args.token}")
    storage_script = local_storage_script(storage) if storage else None

    for page_url in args.page:
        print(f"● Recording {page_url}")
        sc = asyncio.run(record(page_url, api, args.settle, args.screenshot, headers, cookies, storage_script,
                                args.include_assets))
        print(f"  {len(sc['requests'])} requests recorded")
        scenarios.append(sc)
    if args.save_scenario and scenarios:
        Path(args.save_scenario).write_text(json.dumps(scenarios[-1], indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"  scenario saved to {args.save_scenario}")

    for sc in scenarios:
        writes = [r for r in sc["requests"] if r["method"] not in READ_METHODS]
        if writes and not args.include_writes:
            for r in writes:
                print(f"  - skipped write: {request_key(r, api)}")
            sc["requests"] = [r for r in sc["requests"] if r["method"] in READ_METHODS]
        for r in sc["requests"]:
            print(f"    {request_key(r, api)}")
    if args.record_only:
        return

    replay_headers = dict(headers)
    if args.replay_token:
        replay_headers["Authorization"] = f"Bearer {args.replay_token}"
    if cookies:
        replay_headers["Cookie"] = "; ".join(f"{k}={v}" for k, v in cookies.items())
    if args.replay_api:
        if not api:
            sys.exit("--replay-api needs --api (the part of the links to replace)")
        target = args.replay_api.rstrip("/")
        for sc in scenarios:
            for r in sc["requests"]:
                if r["url"].startswith(api):
                    r["url"] = target + r["url"][len(api):]
        api = target
    target = api or next((r["url"] for sc in scenarios for r in sc["requests"]), args.page[0] if args.page else "")
    confirm_target(target, sum(levels) * len(scenarios), args.yes)

    started = datetime.now()
    groups = []
    for sc in scenarios:
        if not sc["requests"]:
            print(f"\n✗ {sc['page']}: no API requests to replay, skipped")
            continue
        print(f"\n■ {sc['page']}  ({len(sc['requests'])} requests per page view)")
        # One unmeasured page view per worker slot, so cold workers don't skew level 1.
        asyncio.run(run_level(min(10, levels[0]), sc["requests"], api, args, replay_headers))

        async def run(n, requests=sc["requests"]):
            print(f"\n▶ {n:,} users (concurrency {min(n, args.concurrency)})")
            r = await run_level(n, requests, api, args, replay_headers)
            print_level(r)
            await asyncio.sleep(args.pause)
            return r

        results = asyncio.run(run_levels(run, levels, args))
        groups.append((sc["page"], results))

    if not groups:
        return
    print_summary(groups)
    meta = {"started": started.isoformat(timespec="seconds"), "target": target, "writes": args.include_writes}
    write_reports(args.out or f"page_stress_{started:%Y%m%d_%H%M%S}", "Page stress test", meta, groups,
                  out_dir=args.out_dir)


if __name__ == "__main__":
    main()
