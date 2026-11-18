"""./stress ui — a web page (on this machine only) to run the stress tests without the terminal.

The page builds the same ./stress command a developer would type, runs it, shows its
progress live and opens the report at the end. Nothing here is reachable from outside:
the server listens on 127.0.0.1, refuses other Host names, and every action needs the
token that is put in the page it serves.
"""

import argparse
import asyncio
import json
import logging
import os
import re
import secrets
import signal
import sys
import time
import webbrowser
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

from aiohttp import web

from .i18n import pick, t

log = logging.getLogger("stress.ui")

ROOT = Path(__file__).resolve().parents[2]
STATIC = Path(__file__).resolve().parent / "static"
DATA = Path(os.environ.get("STRESS_DATA_DIR") or ROOT)  # set by the CleanLens extension
REPORTS = DATA / "reports"
UPLOADS = DATA / "servers" / "run" / "ui-uploads"
# The folders open in VS Code (set by the CleanLens extension): their flow files can be picked.
WORKSPACES = [Path(p).resolve() for p in os.environ.get("STRESS_WORKSPACE", "").split(os.pathsep) if p]
SKIP_DIRS = {"node_modules", ".git", ".venv", "venv", "env", "dist", "build", "out", ".next", "__pycache__",
             "coverage", ".tox", ".mypy_cache", ".pytest_cache", "site-packages", "vendor", "target"}
FLOW_SUFFIXES = (".yaml", ".yml", ".json")
MAX_SCANNED, MAX_FLOW_BYTES = 4000, 512 * 1024
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
TOKEN = secrets.token_urlsafe(24)

ROW = re.compile(r"→ (\d+)/(\d+) ok \(([\d.]+)%\), ([\d.]+)s, ([\d.]+) req/s \(peak ([\d.]+) ok/s\), "
                 r"flow p50 ([\d.]+) / p95 ([\d.]+) ms\s+\[(\w+)\]")
LEVEL = re.compile(r"▶ ([\d,]+) (users|submissions)")
STEP = re.compile(r"▶ ([١-٥0-9])/([١-٥0-9]) (.+)")
ERR = re.compile(r"^\s+! (\d+) × (.+)$")
REPORT = re.compile(r"(?:Arabic|التقرير العربي):\s*(\S+_ar\.html)")
BROKE = re.compile(r"⛔ broke at (\d+)s .*cause (\S+)")
ABORT = re.compile(r"ABORT: (auth|unreachable|loginpage|norequests)(?: (\d{3}) (.+))?")
REASON = re.compile(r"^REASON: (.+)$")
STOPPED = re.compile(r"STOPPED at (\d+) users: (the login was refused|the site failed)")
READY = re.compile(r"READINESS: (\w+) target=(\d+) tested=(\d+) healthy=(\d+) confidence=(\w+)")
TREND = re.compile(r"over time: start p95 ([\d.]+) ms \(([\d.]+)% ok\) → end p95 ([\d.]+) ms \(([\d.]+)% ok\)(\s+\[degrading\])?")


# ── one test at a time ────────────────────────────────────────────────────────
class Job:
    def __init__(self, kind, title, cmd, env):
        self.id = secrets.token_hex(4)
        self.kind, self.title, self.cmd, self.env = kind, title, cmd, env
        self.lines, self.rows, self.errors = [], [], []
        self.status, self.step, self.level, self.phase = "running", None, None, "ramp"
        self.report, self.returncode, self.proc = None, None, None
        self.readiness = None
        self.abort, self.stopped = None, None
        self.started, self.ended = time.time(), None

    def feed(self, line):
        self.lines.append(line)
        if m := STEP.search(line):
            self.step = m.group(3).strip()
        if m := LEVEL.search(line):
            self.level = int(m.group(1).replace(",", ""))
            self.phase = "burst" if m.group(2) == "submissions" else "ramp"
        if m := ROW.search(line):
            ok, n, rate, secs, rps, peak, p50, p95, verdict = m.groups()
            # the level's user count (a sustained level prints visits, not users, after the slash)
            self.rows.append({"phase": self.phase, "users": self.level or int(n), "ok": int(ok), "rate": float(rate),
                              "seconds": float(secs), "rps": float(rps), "p50": float(p50) / 1000,
                              "p95": float(p95) / 1000, "verdict": verdict, "errors": []})
        if (m := ERR.search(line)) and self.rows:
            self.rows[-1]["errors"].append({"count": int(m.group(1)), "reason": m.group(2)})
        if (m := BROKE.search(line)) and self.rows:
            self.rows[-1]["broke"] = {"at": int(m.group(1)), "cause": m.group(2)}
        if (m := TREND.search(line)) and self.rows:
            a, ar, b, br, deg = m.groups()
            self.rows[-1]["trend"] = {"start_p95": float(a) / 1000, "start_rate": float(ar),
                                      "end_p95": float(b) / 1000, "end_rate": float(br), "degrading": bool(deg)}
        if m := ABORT.search(line):
            self.abort = {"why": m.group(1), "code": m.group(2) or "", "what": (m.group(3) or "").strip()}
        if (m := REASON.search(line)) and self.abort:
            self.abort["reason"] = m.group(1).strip()[:220]
        if m := STOPPED.search(line):
            self.stopped = {"at": int(m.group(1)), "auth": m.group(2).startswith("the login")}
        if m := READY.search(line):
            status, target, tested, healthy, confidence = m.groups()
            self.readiness = {"status": status, "target": int(target), "tested": int(tested),
                              "healthy": int(healthy), "confidence": confidence}
        if m := REPORT.search(line):
            path = Path(m.group(1))
            if not path.is_absolute():
                path = ROOT / path
            self.report = path.name if path.parent.resolve() == REPORTS.resolve() else None

    def view(self, since):
        return {"id": self.id, "kind": self.kind, "title": self.title, "status": self.status,
                "step": self.step, "level": self.level, "phase": self.phase, "rows": self.rows,
                "report": self.report, "returncode": self.returncode, "readiness": self.readiness, "abort": self.abort, "stopped": self.stopped, "started": self.started,
                "ended": self.ended, "command": " ".join(_quote(c) for c in self.cmd),
                "lines": self.lines[since:], "next": len(self.lines)}


JOB = None


def _quote(arg):
    return arg if re.fullmatch(r"[\w./:=,@+-]+", arg) else "'" + arg.replace("'", "'\\''") + "'"


async def run_job(job):
    env = {**os.environ, **job.env, "PYTHONUNBUFFERED": "1"}
    job.proc = await asyncio.create_subprocess_exec(
        *job.cmd, cwd=str(ROOT), env=env, stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT, start_new_session=True)
    job.proc.stdin.close()
    while True:
        raw = await job.proc.stdout.readline()
        if not raw:
            break
        job.feed(raw.decode("utf-8", "replace").rstrip("\n"))
    job.returncode = await job.proc.wait()
    job.ended = time.time()
    if job.status == "running":
        job.status = "done" if job.returncode == 0 else "failed"


# ── building the command from the form ────────────────────────────────────────
class Refused(Exception):
    """A form value the page must fix; the message is translated into the page's language."""

    def __init__(self, key, **values):
        super().__init__(key)
        self.key, self.values = key, values

    def text(self, lang):
        return t(lang, self.key, **self.values)


def request_lang(request, form=None):
    return pick((form or {}).get("lang") or request.headers.get("X-Lang") or request.query.get("lang"))


def _url(value, name="f.link"):
    value = (value or "").strip()
    p = urlparse(value)
    if p.scheme not in ("http", "https") or not p.netloc:
        raise Refused("bad_url", name=name)
    return value


def _is_local(url):
    return (urlparse(url).hostname or "") in LOCAL_HOSTS


def _int_list(text):
    try:
        values = [int(x) for x in str(text).replace("،", ",").split(",") if x.strip()]
    except ValueError:
        raise Refused("bad_levels")
    if not values or min(values) < 1:
        raise Refused("no_levels")
    return values


def load_args(form, targets, cmd):
    """Levels / find-limit, and the safety rules for servers that are not on this machine."""
    remote = [t for t in targets if not _is_local(t)]
    find = form.get("mode") == "find"
    if remote:
        if not form.get("confirm_owner"):
            raise Refused("confirm_owner")
        if find and not form.get("confirm_break"):
            raise Refused("confirm_find")
    if find:
        start = int(form.get("start_users") or 10)
        top = int(form.get("max_users") or (500 if remote else 2000))
        cmd += ["--find-limit", "--start-users", str(start), "--max-users", str(top)]
    else:
        levels = _int_list(form.get("levels") or "10,50,100")
        if remote and max(levels) > 1000 and not form.get("confirm_break"):
            raise Refused("confirm_many")
        cmd += ["--levels", ",".join(map(str, levels))]
    if form.get("ramp"):
        cmd += ["--ramp", str(float(form["ramp"]))]
    if form.get("duration"):
        duration = float(form["duration"])
        if not 10 <= duration <= 3600:
            raise Refused("bad_duration")
        cmd += ["--duration", f"{duration:g}"]
    if form.get("target_users"):
        target = int(form["target_users"])
        if target < 1:
            raise Refused("no_levels")
        if remote and target > 1000 and not form.get("confirm_break"):
            raise Refused("confirm_many")
        cmd += ["--target-users", str(target)]
    cmd += ["--yes"]  # the page itself asked for the confirmation above
    return cmd


def flow_info(path):
    """Name, base_url and step names of a flow file; None when the file is not a flow."""
    try:
        if path.stat().st_size > MAX_FLOW_BYTES:
            return None
        text = path.read_text(encoding="utf-8")
        if "steps" not in text:
            return None
        if path.suffix == ".json":
            cfg = json.loads(text)
        else:
            import yaml

            cfg = yaml.safe_load(text)
    except Exception:
        return None
    steps = cfg.get("steps") if isinstance(cfg, dict) else None
    if not isinstance(steps, list) or not steps or not all(isinstance(x, dict) and "url" in x for x in steps):
        return None
    return {"name": str(cfg.get("name") or path.stem), "base_url": str(cfg.get("base_url") or ""),
            "steps": [str(x.get("name") or x["url"]) for x in steps]}


def in_workspace(path):
    return any(ws == path or ws in path.parents for ws in WORKSPACES)


def allowed_flow(path):
    """Flow files the page may run: the project's own, the bundled examples, or uploads."""
    path = path.resolve()
    return in_workspace(path) or (ROOT / "flows") in path.parents or UPLOADS.resolve() in path.parents


def workspace_flows():
    """Flow files found in the open project, skipping dependency and build folders."""
    found, scanned = [], 0
    for ws in WORKSPACES:
        for folder, dirs, names in os.walk(ws):
            dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS and not d.startswith("."))
            for name in sorted(names):
                if not name.endswith(FLOW_SUFFIXES):
                    continue
                scanned += 1
                if scanned > MAX_SCANNED:
                    return found
                path = Path(folder) / name
                info = flow_info(path)
                if info:
                    rel = path.relative_to(ws)
                    label = str(rel) if len(WORKSPACES) == 1 else f"{ws.name}/{rel}"
                    found.append({"path": str(path), "label": label, "source": "project", **info})
    return found


def save_upload(field, allowed):
    name = Path(field.filename or "file").name
    if Path(name).suffix.lower() not in allowed:
        raise Refused("bad_file_type", name=name, allowed=", ".join(allowed))
    UPLOADS.mkdir(parents=True, exist_ok=True)
    path = UPLOADS / f"{datetime.now():%Y%m%d_%H%M%S}_{re.sub(r'[^A-Za-z0-9._-]+', '_', name)}"
    path.write_bytes(field.file.read())
    return path


SERVER = "{server}"  # replaced by servers/with-server.sh with the started server's address
API = "{api}"


def _free_port():
    import socket

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _number(form, key, label, lo, hi, cast=float):
    try:
        value = cast(form.get(key) or "")
    except ValueError:
        raise Refused("not_number", label=label)
    if not lo <= value <= hi:
        raise Refused("out_of_range", label=label, lo=f"{lo:g}", hi=f"{hi:g}")
    return value


def server_args(form, lang):
    """The project and specs chosen in "Server specs", as ./stress server up options."""
    from ..server import list_projects

    project = form.get("project", "")
    if project not in {p.name for p in list_projects()}:
        raise Refused("choose_project")
    spec = form.get("spec", "")
    if spec == "custom":
        args = ["--cpus", f"{_number(form, 'cpus', 'f.cpus', 0.25, 64):g}",
                "--memory", f"{_number(form, 'memory_gb', 'f.memory', 0.25, 256):g}g",
                "--workers", str(_number(form, "workers", "f.workers", 1, 64, int)),
                "--threads", str(_number(form, "threads", "f.threads", 1, 64, int))]
        label = t(lang, "spec_cores", cpus=args[1], memory=args[3])
    else:
        if not re.fullmatch(r"[\w-]+", spec) or not (ROOT / "servers" / "specs" / f"{spec}.yaml").is_file():
            raise Refused("choose_spec")
        args, label = ["--spec", spec], spec
    db = form.get("db", "")
    env = {}
    if db in ("sqlite", "postgres"):
        args += ["--db", db]
    elif db == "postgres-copy":
        source = (form.get("pg_source") or "").strip()
        if source:
            if not source.startswith(("postgres://", "postgresql://")):
                raise Refused("bad_pg_url")
            env["STRESS_PG_SOURCE"] = source  # passed in the environment, never on the command line or the log
            args += ["--db", "postgres", "--db-copy-from", "env"]
        else:
            args += ["--db", "postgres", "--db-copy-from", "project"]
    return project, args + ["--port", str(_free_port())], t(lang, "with_specs", project=project, label=label), env


def build(kind, form, files, lang="en"):
    """The command for the form; with chosen specs it runs inside servers/with-server.sh."""
    if form.get("server_mode") != "spec":
        return build_test(kind, form, files, None)
    project, up, label, db_env = server_args(form, lang)
    cmd, env, _target = build_test(kind, form, files, True)
    env.update(db_env)
    env["STRESS_LANG"] = lang  # the step lines of with-server.sh, shown on the page
    return [str(ROOT / "servers" / "with-server.sh"), project, *up, "--", *cmd], env, label


TOKEN_SCHEMES = {"Bearer", "JWT", "Token", "raw"}


def token_scheme(form):
    scheme = form.get("token_scheme") or "Bearer"
    if scheme not in TOKEN_SCHEMES:
        raise Refused("bad_scheme")
    return scheme


def build_test(kind, form, files, server):
    """``server``: True when the test runs against a server started with chosen specs."""
    stress = str(ROOT / "stress")
    stamp = f"{datetime.now():%Y%m%d_%H%M%S}"
    env = {}
    if kind == "url":
        raw = [u for u in re.split(r"\s+", form.get("urls", "").strip()) if u]
        if server:  # a path like /api/items/ goes to the started server
            urls = [SERVER + u if u.startswith("/") else _url(u) for u in raw]
        else:
            urls = [_url(u) for u in raw]
        if not urls:
            raise Refused("no_link")
        cmd = [stress, "url", *urls, "-X", form.get("method", "GET")]
        if form.get("token"):
            # in the environment, never on the command line or in the page's log
            token, scheme = form["token"].strip(), token_scheme(form)
            env["STRESS_AUTH_HEADER"] = token if scheme == "raw" else f"{scheme} {token}"
        if form.get("json"):
            try:
                json.loads(form["json"])
            except ValueError:
                raise Refused("bad_json")
            cmd += ["--json", form["json"]]
        if form.get("parallel"):
            cmd.append("--parallel")
        if form.get("visitor_ip"):
            cmd.append("--visitor-ip")
        targets = ["http://127.0.0.1"] if server else urls
        cmd = load_args(form, targets, cmd) + ["--out", f"url_{stamp}"]
        return cmd, env, urls[0]

    if kind == "page":
        page = _url(form.get("page"), "f.page")
        cmd = [stress, "page", "--page", page]
        login = form.get("login", "none")
        if login == "token" and form.get("token"):
            env["STRESS_TOKEN"] = form["token"].strip()  # read by --token's default, kept out of the log
            cmd += ["--token-scheme", token_scheme(form)]
            if form.get("token_storage"):
                key = (form.get("token_storage_key") or "accessToken").strip()
                if not re.fullmatch(r"[\w.:-]{1,100}", key):
                    raise Refused("bad_storage_key")
                cmd += ["--local-storage-token", key]
        elif login == "cookie" and form.get("cookie"):
            cmd += ["--cookie", form["cookie"].strip()]
        elif login == "password":
            user, password = (form.get("login_user") or "").strip(), form.get("login_password") or ""
            if not user or not password:
                raise Refused("login_missing")
            cmd += ["--login-url", _url(form.get("login_url"), "f.loginUrl")]
            # in the environment, never on the command line or in the page's log
            env["STRESS_LOGIN_USER"], env["STRESS_LOGIN_PASSWORD"] = user, password
        if form.get("api"):
            cmd += ["--api", _url(form["api"], "f.api")]
        if form.get("assets"):
            cmd.append("--include-assets")
        targets = [page] + ([form["api"]] if form.get("api") else [])
        if server:  # recorded once from the page, then the load goes to the started server
            if not form.get("api"):
                raise Refused("page_needs_api")
            cmd += ["--replay-api", API]
            targets = ["http://127.0.0.1"]
        cmd = load_args(form, targets, cmd) + ["--out", f"page_{stamp}"]
        return cmd, env, page

    if kind == "flow":
        if "flow_file" in files:
            flow = save_upload(files["flow_file"], (".yaml", ".yml", ".json"))
        else:
            chosen = Path(form.get("flow", ""))
            flow = (chosen if chosen.is_absolute() else ROOT / chosen).resolve()
            if not form.get("flow") or not flow.is_file() or not allowed_flow(flow):
                raise Refused("choose_flow")
            if not flow_info(flow):
                raise Refused("not_flow", name=flow.name)
        cmd = [stress, "flow", str(flow)]
        target = form.get("base_url", "").strip()
        if server:
            cmd += ["--base-url", API]
            target = "http://127.0.0.1"
        elif target:
            cmd += ["--base-url", _url(target, "f.site")]
        else:
            import yaml

            cfg = yaml.safe_load(flow.read_text(encoding="utf-8")) or {}
            target = cfg.get("base_url") or ""
        if form.get("sync_step"):
            cmd += ["--sync-step", form["sync_step"]]
        if form.get("max_upload_gb"):
            cmd += ["--max-upload-gb", str(float(form["max_upload_gb"]))]
        cmd = load_args(form, [target] if target else [], cmd) + ["--out", f"flow_{stamp}"]
        return cmd, env, target or flow.name

    raise Refused("unknown_kind")


# ── web ───────────────────────────────────────────────────────────────────────
@web.middleware
async def guard(request, handler):
    host = (request.host or "").rsplit(":", 1)[0].strip("[]")
    if host not in LOCAL_HOSTS:
        return web.Response(status=403, text="local only")
    if request.method != "GET" and request.headers.get("X-Token") != TOKEN:
        return web.json_response({"error": t(request_lang(request), "expired")}, status=403)
    return await handler(request)


async def logo(_request):
    return web.FileResponse(STATIC / "logo.png", headers={"Cache-Control": "max-age=86400"})


async def font(request):
    """The landing page's fonts, bundled so the page works offline and calls no third party."""
    name = request.match_info["name"]
    path = (STATIC / "fonts" / name).resolve()
    if path.parent != (STATIC / "fonts").resolve() or path.suffix != ".woff2" or not path.is_file():
        raise web.HTTPNotFound()
    return web.FileResponse(path, headers={"Cache-Control": "max-age=604800", "Content-Type": "font/woff2"})


async def fa_file(request):
    """Font Awesome Free (the icons of the page), bundled: the page works offline and calls no third party."""
    name = request.match_info["name"]
    path = (STATIC / "fa" / name).resolve()
    if path.parent != (STATIC / "fa").resolve() or path.suffix not in (".woff2", ".css") or not path.is_file():
        raise web.HTTPNotFound()
    kind = "font/woff2" if path.suffix == ".woff2" else "text/css"
    return web.FileResponse(path, headers={"Cache-Control": "max-age=604800", "Content-Type": kind})


async def index(_request):
    html = (STATIC / "index.html").read_text(encoding="utf-8").replace("__TOKEN__", TOKEN)
    return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-store"})


def _yaml(path):
    import yaml

    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


async def options(_request):
    # each part on its own: one failing (no Docker, an unreadable file) must not empty the whole page
    specs, flows, docker_ok, projects = [], [], False, []
    try:
        for p in sorted((ROOT / "servers" / "specs").glob("*.yaml")):
            s = _yaml(p)
            specs.append({"name": p.stem, "label": p.read_text(encoding="utf-8").splitlines()[0].lstrip("# ").strip(),
                          **{k: s.get(k) for k in ("cpus", "memory", "workers", "threads", "db")}})
    except Exception:
        log.exception("options: specs")
    # the project scan and the Docker check run at the same time: the list waits for the slower one only
    async def docker_running():
        try:
            proc = await asyncio.create_subprocess_exec("docker", "info", stdout=asyncio.subprocess.DEVNULL,
                                                        stderr=asyncio.subprocess.DEVNULL)
        except OSError:  # docker is not installed, or not on PATH
            return False
        try:
            return (await asyncio.wait_for(proc.wait(), 6)) == 0
        except asyncio.TimeoutError:
            proc.kill()
            return False

    docker_task = asyncio.ensure_future(docker_running())
    try:
        flows = await asyncio.get_running_loop().run_in_executor(None, workspace_flows)
    except Exception:
        log.exception("options: workspace flows")
    try:
        for p in sorted((ROOT / "flows").rglob("*.y*ml")):
            info = flow_info(p)
            if info:
                flows.append({"path": str(p.relative_to(ROOT)), "label": str(p.relative_to(ROOT)),
                              "source": "examples", **info})
    except Exception:
        log.exception("options: example flows")
    docker_ok = await docker_task
    try:
        from ..server import list_projects

        for d in list_projects():
            prof = _yaml(d / "server.yaml")
            projects.append({"name": d.name, "mine": d.parent.resolve() != (ROOT / "servers" / "projects").resolve(),
                             "api_path": prof.get("api_path", ""),
                             # only whether a local database is configured, never the URL itself
                             "pg_source": bool((prof.get("postgres") or {}).get("source"))})
    except Exception:
        log.exception("options: projects")
    return web.json_response({"specs": specs, "flows": flows, "docker": docker_ok, "projects": projects,
                              "workspace": [str(w) for w in WORKSPACES],
                              "projects_dir": str(DATA / "servers" / "projects")})


async def flow_file(request):
    """Details of a flow file picked with VS Code's file dialog (it must be in the open project)."""
    lang = request_lang(request)
    path = Path((await request.json()).get("path", "")).resolve()
    if not path.is_absolute() or not path.is_file():
        return web.json_response({"error": t(lang, "file_missing")}, status=404)
    if not in_workspace(path):
        return web.json_response({"error": t(lang, "outside_project")}, status=400)
    info = flow_info(path)
    if not info:
        return web.json_response({"error": t(lang, "not_flow", name=path.name)}, status=400)
    ws = next(w for w in WORKSPACES if w == path or w in path.parents)
    return web.json_response({"path": str(path), "label": str(path.relative_to(ws)), "source": "project", **info})


async def start(request):
    global JOB
    if JOB and JOB.status == "running":
        return web.json_response({"error": t(request_lang(request), "busy")}, status=409)
    form, files = {}, {}
    if request.content_type.startswith("multipart/"):
        reader = await request.post()
        for k, v in reader.items():
            if hasattr(v, "file"):
                if v.filename:
                    files[k] = v
            else:
                form[k] = v
    else:
        form = await request.json()
    kind = form.get("kind", "")
    lang = request_lang(request, form)
    try:
        cmd, env, target = build(kind, form, files, lang)
    except Refused as why:
        return web.json_response({"error": why.text(lang)}, status=400)
    except (ValueError, TypeError):
        return web.json_response({"error": t(lang, "bad_value")}, status=400)
    JOB = Job(kind, target, cmd, env)
    asyncio.get_running_loop().create_task(run_job(JOB))
    return web.json_response({"id": JOB.id})


async def job_state(request):
    if not JOB:
        return web.json_response({"status": "idle"})
    return web.json_response(JOB.view(int(request.query.get("from", 0))))


async def stop(_request):
    if JOB and JOB.status == "running" and JOB.proc:
        JOB.status = "stopped"
        try:
            os.killpg(JOB.proc.pid, signal.SIGINT)  # lets the scripts clean up (servers, test data)
        except ProcessLookupError:
            pass

        async def kill_later(proc):
            await asyncio.sleep(30)
            if proc.returncode is None:
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass

        asyncio.get_running_loop().create_task(kill_later(JOB.proc))
    return web.json_response({"ok": True})


async def reports(_request):
    out = []
    for p in sorted(REPORTS.glob("*_ar.html"), key=lambda p: p.stat().st_mtime, reverse=True)[:100]:
        meta, title, summary = {}, "", []
        raw = p.with_name(p.name[:-8] + ".json")
        if raw.exists():
            try:
                data = json.loads(raw.read_text(encoding="utf-8"))
                meta, title = data.get("meta", {}), data.get("title", "")
                for g in data.get("groups", []):
                    cap = g.get("capacity", {})
                    summary.append({"name": g.get("name"), "stable": cap.get("max_stable_users"),
                                    "degraded": cap.get("max_degraded_users"),
                                    "broke": (cap.get("break") or {}).get("level"), "peak": cap.get("peak_ok_rps")})
            except ValueError:
                pass
        out.append({"file": p.name, "time": p.stat().st_mtime, "title": title,
                    "target": meta.get("target") or meta.get("api") or "", "server": meta.get("server", ""),
                    "summary": summary})
    return web.json_response(out)


async def report_file(request):
    name = request.match_info["name"]
    path = (REPORTS / name).resolve()
    if path.parent != REPORTS.resolve() or not path.is_file() or path.suffix not in (".html", ".json"):
        raise web.HTTPNotFound()
    if request.query.get("download"):  # the report is self-contained: save it as a file
        return web.FileResponse(path, headers={"Content-Disposition": f'attachment; filename="{path.name}"'})
    return web.FileResponse(path)


async def server_status(_request):
    from ..server import running_states

    try:
        states = running_states()
    except Exception:
        states = []
    return web.json_response([{"project": s["project"], "spec": s["spec"], "api": s["api"]} for s in states])


async def server_down(request):
    project = (await request.json()).get("project", "")
    if not re.fullmatch(r"[\w-]+", project):
        return web.json_response({"error": "bad project"}, status=400)
    proc = await asyncio.create_subprocess_exec(str(ROOT / "stress"), "server", "down", project, cwd=str(ROOT),
                                                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    out, _ = await proc.communicate()
    return web.json_response({"ok": proc.returncode == 0, "output": out.decode()[-500:]})


def main():
    ap = argparse.ArgumentParser(prog="stress ui", description="The web page to run the tests (this machine only).")
    ap.add_argument("--port", type=int, default=8099)
    ap.add_argument("--no-open", action="store_true", help="Do not open the browser.")
    args = ap.parse_args()
    app = web.Application(middlewares=[guard], client_max_size=200 * 1024 ** 2)
    app.add_routes([
        web.get("/", index), web.get("/logo.png", logo), web.get("/fonts/{name}", font), web.get("/fa/{name}", fa_file), web.get("/api/options", options), web.post("/api/start", start), web.post("/api/flow-file", flow_file),
        web.get("/api/job", job_state), web.post("/api/stop", stop), web.get("/api/reports", reports),
        web.get("/reports/{name}", report_file), web.get("/api/server", server_status),
        web.post("/api/server/down", server_down),
    ])
    url = f"http://127.0.0.1:{args.port}/"
    print(f"Stress test page: {url}   (this machine only — Ctrl+C to stop)", flush=True)
    if not args.no_open:
        import threading

        threading.Timer(1.0, webbrowser.open, args=(url,)).start()
    web.run_app(app, host="127.0.0.1", port=args.port, print=None)


if __name__ == "__main__":
    main()
