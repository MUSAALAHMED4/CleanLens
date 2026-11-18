#!/usr/bin/env python
"""Stress test one or more links right away, without writing a flow file.

    ./stress url https://example.com/ --find-limit
    ./stress url https://example.com/ https://example.com/api/items --levels 50,100,200
    ./stress url https://api.example.com/orders -X POST --json '{"item": 1}' -H "Authorization: Bearer $TOKEN"
    ./stress url https://example.com/upload -X POST --file document=pdf:5-10 --form "title=test"

Every virtual user requests all the links (one after another, or together with
--parallel, like a browser loading a page) and each answer must be 2xx (--expect).
"""

import argparse
import json
import os
import sys

from .flow import add_common_args, run_flow


def parse_header(text):
    if ":" not in text:
        sys.exit(f"--header {text!r}: write it as 'Name: value'")
    k, v = text.split(":", 1)
    return k.strip(), v.strip()


def parse_file(text):
    """field=type:size  (pdf:5-10 = a PDF of 5 to 10 MB) or field=@path/to/file."""
    if "=" not in text:
        sys.exit(f"--file {text!r}: write it as field=pdf:5-10, field=png:2 or field=@file.pdf")
    field, spec = text.split("=", 1)
    if spec.startswith("@"):
        return field, {"path": spec[1:]}
    kind, _, size = spec.partition(":")
    lo, _, hi = (size or "1").partition("-")
    return field, {"type": kind or "bin", "size_mb": [float(lo), float(hi or lo)]}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("urls", nargs="+", help="The link(s) to test.")
    ap.add_argument("-X", "--method", default="GET")
    ap.add_argument("-H", "--header", action="append", default=[], help="'Name: value' (repeatable).")
    ap.add_argument("--json", help="JSON body.")
    ap.add_argument("--data", help="Raw body.")
    ap.add_argument("--form", action="append", default=[], help="Form field name=value (repeatable).")
    ap.add_argument("--file", action="append", default=[],
                    help="Upload: field=pdf:5-10 | field=png:2 | field=bin:1 | field=@path (repeatable).")
    ap.add_argument("--expect", default="2xx", help="Accepted status: 2xx, 200, 201 ... (comma-separated).")
    ap.add_argument("--parallel", action="store_true", help="Request all the links at once (like a page load).")
    ap.add_argument("--visitor-ip", action="store_true",
                    help="Give every user its own X-Forwarded-For (per-visitor limits count per user).")
    ap.add_argument("--max-upload-gb", type=float, help="Stop before uploading more than this.")
    ap.add_argument("--max-file-mb", type=float, help="Keep every generated file under this size.")
    add_common_args(ap)
    args = ap.parse_args()
    args.sync_step = None

    step_base = {"method": args.method.upper(), "expect": [e.strip() for e in args.expect.split(",")]}
    if args.json:
        step_base["json"] = json.loads(args.json)
    elif args.data:
        step_base["body"] = args.data
    if args.form or args.file:
        step_base["form"] = dict(f.split("=", 1) for f in args.form)
        step_base["files"] = dict(parse_file(f) for f in args.file)
    steps = []
    for i, url in enumerate(args.urls, 1):
        label = f"{args.method.upper()} {url}" if len(args.urls) > 1 else args.method.upper() + " " + url
        steps.append({**step_base, "name": label if len(label) < 90 else f"{i}. {label[:85]}…", "url": url})
    cfg = {
        "name": args.urls[0] if len(args.urls) == 1 else f"{len(args.urls)} links",
        "headers": {**dict(parse_header(h) for h in args.header),
                    **({"Authorization": os.environ["STRESS_AUTH_HEADER"]} if os.environ.get("STRESS_AUTH_HEADER") else {})},
        "parallel": args.parallel,
        "visitor_ip": args.visitor_ip,
        "steps": steps,
    }
    run_flow(cfg, args, title="Link stress test", default_name="url")


if __name__ == "__main__":
    main()
