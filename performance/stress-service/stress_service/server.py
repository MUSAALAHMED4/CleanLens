"""./stress server — run the project under test in Docker with the specs of YOUR server,
so the numbers of a test match your server's level and not this machine's.

    ./stress server specs                                 the spec files (servers/specs/*.yaml)
    ./stress server up myapp --spec medium                start it (CPU, memory, workers, database)
    ./stress server up myapp --cpus 2 --memory 4g --workers 5 --db postgres --db-dump prod.dump
    ./stress server status                                what runs, with which specs, and its usage
    ./stress server manage myapp migrate                  a manage command inside it
    ./stress server exec myapp -- ls /data/media          any command inside it
    ./stress server logs myapp
    ./stress server down myapp                            stop it and delete its data

A project is described once in servers/projects/<name>/server.yaml (build, command,
see servers/projects/example/ for a commented template;
port, database). While a server started here runs, every test also records its CPU
and memory usage (see monitor.py) and the report says on which specs it ran.
"""

import argparse
import json
import os
import re
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVERS = ROOT / "servers"
DATA = Path(os.environ.get("STRESS_DATA_DIR") or ROOT)  # data dir set by CleanLens
RUN = DATA / "servers" / "run"
# Your own projects: <data dir>/servers/projects/<name>/server.yaml (kept across CleanLens updates),
# then the bundled ones next to this tool.
PROJECT_DIRS = list(dict.fromkeys([DATA / "servers" / "projects", SERVERS / "projects"]))
LABEL = "stress-service"
SPEC_KEYS = ("cpus", "memory", "workers", "threads", "db", "db_cpus", "db_memory")


# ── helpers ───────────────────────────────────────────────────────────────────
def load_yaml(path):
    import yaml

    return yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}


def docker(*args, check=True, capture=False, quiet=False):
    cmd = ["docker", *args]
    if not quiet:
        print("  $ " + " ".join(cmd if len(" ".join(cmd)) < 160 else cmd[:6] + ["…"]))
    sys.stdout.flush()
    res = subprocess.run(cmd, text=True, capture_output=capture)
    if check and res.returncode != 0:
        sys.exit(f"docker {args[0]} failed" + (f": {res.stderr.strip()}" if capture and res.stderr else ""))
    return res


def docker_ready():
    if not shutil.which("docker"):
        sys.exit("Docker is not installed: https://www.docker.com/products/docker-desktop")
    if subprocess.run(["docker", "info"], capture_output=True).returncode != 0:
        if sys.platform == "darwin":
            print("Starting Docker Desktop ...")
            subprocess.run(["open", "-a", "Docker"])
            for _ in range(60):
                time.sleep(2)
                if subprocess.run(["docker", "info"], capture_output=True).returncode == 0:
                    return
        sys.exit("Docker is not running: start Docker Desktop and try again.")


def docker_capacity():
    out = docker("info", "--format", "{{.NCPU}} {{.MemTotal}}", capture=True, quiet=True).stdout.split()
    return int(out[0]), int(out[1])


def to_bytes(text):
    m = re.fullmatch(r"\s*([\d.]+)\s*([kmgt]?)b?\s*", str(text).lower())
    if not m:
        sys.exit(f"Bad memory size: {text!r} (use 512m, 2g ...)")
    return int(float(m.group(1)) * 1024 ** "bkmgt".index(m.group(2) or "b"))


def project_profile(name):
    path = next((d / name / "server.yaml" for d in PROJECT_DIRS if (d / name / "server.yaml").exists()), None)
    if not path:
        known = sorted({p.name for p in list_projects()})
        sys.exit(f"No project {name!r} (servers/projects/{name}/server.yaml). Known: {', '.join(known) or 'none'}")
    prof = load_yaml(path)
    prof["_dir"] = path.parent
    return prof


def list_projects():
    """Project folders that have a server.yaml, yours first; the bundled template is left out."""
    seen, out = set(), []
    for d in PROJECT_DIRS:
        for p in sorted(d.glob("*/server.yaml")):
            if p.parent.name not in seen and p.parent.name != "example":
                seen.add(p.parent.name)
                out.append(p.parent)
    return out


def fill(text, values):
    return re.sub(r"\{(\w+)\}", lambda m: str(values.get(m.group(1), m.group(0))), str(text))


def state_path(name):
    return RUN / name / "state.json"


def read_state(name):
    p = state_path(name)
    return json.loads(p.read_text()) if p.exists() else None


def running_states():
    """States of the servers started here that still run (used by the monitor and the reports)."""
    out = []
    for p in sorted(RUN.glob("*/state.json")):
        st = json.loads(p.read_text())
        res = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", st["app"]],
                             capture_output=True, text=True)
        if res.returncode == 0 and res.stdout.strip() == "true":
            out.append(st)
    return out


def container_running(name):
    res = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", name], capture_output=True, text=True)
    return res.returncode == 0 and res.stdout.strip() == "true"


def wait_healthy(url, seconds=180, container=None):
    """True once the server answers; False on timeout, or at once if its container has exited."""
    for i in range(seconds):
        if container and i % 3 == 2 and not container_running(container):
            print(f"  ! the {container} container stopped while starting")
            return False
        try:
            with urllib.request.urlopen(url, timeout=3) as r:
                if r.status < 500:
                    return True
        except urllib.error.HTTPError as e:
            if e.code < 500:
                return True
        except Exception:
            pass
        time.sleep(1)
    return False


# ── commands ──────────────────────────────────────────────────────────────────
def cmd_specs(_args):
    print("Spec files (servers/specs/):\n")
    for p in sorted((SERVERS / "specs").glob("*.yaml")):
        spec = load_yaml(p)
        first = p.read_text(encoding="utf-8").splitlines()[0].lstrip("# ").strip()
        print(f"  {p.stem:<12} {spec.get('cpus')} CPU · {spec.get('memory')} · {spec.get('workers')} workers × "
              f"{spec.get('threads', 1)} threads · {spec.get('db')}   — {first}")
    cpus, mem = docker_capacity() if subprocess.run(["docker", "info"], capture_output=True).returncode == 0 else (0, 0)
    if cpus:
        print(f"\nDocker on this machine can give at most {cpus} CPU and {mem / 1024 ** 3:.1f} GB in total.")
    print("To match your real server: run servers/detect-specs.sh ON it and save the output as servers/specs/<name>.yaml")


def resolve_spec(args):
    spec = {"cpus": 2, "memory": "4g", "workers": 4, "threads": 1, "db": "sqlite", "db_cpus": 1, "db_memory": "1g"}
    if args.spec:
        path = Path(args.spec) if args.spec.endswith((".yaml", ".yml")) else SERVERS / "specs" / f"{args.spec}.yaml"
        if not path.exists():
            sys.exit(f"No spec {args.spec!r}: see ./stress server specs")
        spec.update({k: v for k, v in load_yaml(path).items() if k in SPEC_KEYS})
        spec["name"] = path.stem
    for key in SPEC_KEYS:
        value = getattr(args, key, None)
        if value is not None:
            spec[key] = value
    spec.setdefault("name", "custom")
    return spec


def cmd_up(args):
    docker_ready()
    prof = project_profile(args.project)
    spec = resolve_spec(args)
    name = prof["name"]
    if read_state(name):
        print(f"A {name} server is already set up: replacing it.")
        cmd_down(argparse.Namespace(project=name, quiet=True))

    total_cpus, total_mem = docker_capacity()
    need_cpu = float(spec["cpus"]) + (float(spec["db_cpus"]) if spec["db"] == "postgres" else 0)
    need_mem = to_bytes(spec["memory"]) + (to_bytes(spec["db_memory"]) if spec["db"] == "postgres" else 0)
    if float(spec["cpus"]) > total_cpus or to_bytes(spec["memory"]) > total_mem:
        sys.exit(f"Docker here has only {total_cpus} CPU / {total_mem / 1024 ** 3:.1f} GB: lower --cpus/--memory, "
                 "or raise Docker Desktop's limits (Settings → Resources).")
    if need_cpu > total_cpus or need_mem > total_mem:
        print(f"  ! app + database ask {need_cpu:g} CPU / {need_mem / 1024 ** 3:.1f} GB, Docker has "
              f"{total_cpus} / {total_mem / 1024 ** 3:.1f} GB: they will share.")

    run = RUN / name
    run.mkdir(parents=True, exist_ok=True)
    io_dir = run / "io"
    io_dir.mkdir(exist_ok=True)
    image = f"stress-{name}:latest"
    app, db, net = f"stress-{name}-app", f"stress-{name}-db", f"stress-{name}-net"
    media_vol = f"stress-{name}-media"

    # 1. image
    have = docker("image", "inspect", image, check=False, capture=True, quiet=True).returncode == 0
    if args.rebuild or not have:
        context = Path(os.path.expanduser(prof["context"]))
        print(f"\n● Building the {name} image (first time: a few minutes) ...")
        docker("build", "-t", image, "-f", str(prof["_dir"] / prof.get("dockerfile", "Dockerfile")), str(context))
    else:
        print(f"\n● Image {image} exists (--rebuild after code changes)")

    # 2. network, volumes, database
    # Record what will be created before creating it, so "down" (also after a failed start)
    # always finds and deletes every container, volume and network of this server.
    state_path(name).write_text(json.dumps({"project": name, "spec": spec, "app": app,
                                            "db": db if spec["db"] == "postgres" else None, "network": net,
                                            "volumes": [media_vol], "starting": True}, indent=1))
    docker("network", "create", "--label", LABEL, net, check=False, capture=True, quiet=True)
    docker("volume", "create", "--label", LABEL, media_vol, capture=True, quiet=True)
    env = dict(prof.get("env") or {})
    values = {**spec, "db_host": db}
    if spec["db"] == "postgres":
        pg = prof.get("postgres") or {}
        penv = {k: fill(v, values) for k, v in (pg.get("env") or {}).items()}
        env.update(penv)
        print(f"\n● PostgreSQL: {spec['db_cpus']} CPU, {spec['db_memory']}")
        docker("run", "-d", "--name", db, "--network", net, "--label", LABEL,
               f"--cpus={spec['db_cpus']}", f"--memory={spec['db_memory']}",
               "-e", f"POSTGRES_DB={penv.get('STRESS_DB_NAME', 'app')}",
               "-e", f"POSTGRES_USER={penv.get('STRESS_DB_USER', 'app')}",
               "-e", f"POSTGRES_PASSWORD={penv.get('STRESS_DB_PASSWORD', 'app')}",
               pg.get("image", "postgres:16"), capture=True)
        for _ in range(60):
            if docker("exec", db, "pg_isready", "-U", penv.get("STRESS_DB_USER", "app"),
                      check=False, capture=True, quiet=True).returncode == 0:
                break
            time.sleep(1)
        if args.db_dump:
            restore_dump(db, penv, Path(args.db_dump).expanduser())
        elif args.db_copy_from:
            dump = copy_local_postgres(postgres_source(prof, args.db_copy_from), pg.get("image", "postgres:16"), run)
            try:
                restore_dump(db, penv, dump)
            finally:
                dump.unlink(missing_ok=True)  # the copy lives only inside the test database

    # 3. the app container (created, then the sqlite copy put in, then started)
    command = fill(re.sub(r"\s+", " ", prof["command"]).strip(), values)
    setup = " && ".join(prof.get("setup") or [])
    shell = f"{setup} && exec {command}" if setup else f"exec {command}"
    print(f"\n● {name}: {spec['cpus']} CPU, {spec['memory']}, {spec['workers']} workers × {spec['threads']} threads, "
          f"database {spec['db']}")
    create = ["create", "--name", app, "--network", net, "--label", LABEL,
              f"--cpus={spec['cpus']}", f"--memory={spec['memory']}", f"--memory-swap={spec['memory']}",
              "-p", f"127.0.0.1:{args.port}:{prof['port']}",
              "-v", f"{media_vol}:/data/media", "-v", f"{io_dir}:/stress-io"]
    for k, v in env.items():
        create += ["-e", f"{k}={fill(v, values)}"]
    docker(*create, image, "sh", "-c", shell, capture=True)
    if spec["db"] == "sqlite":
        sq = prof.get("sqlite") or {}
        source = Path(os.path.expanduser(sq.get("source", "")))
        if source.is_file() and source.stat().st_size:
            print(f"  copying the database {source} ({source.stat().st_size / 1048576:,.0f} MB) — the original is untouched")
            with tempfile.TemporaryDirectory() as tmp:
                copy = Path(tmp) / "db.sqlite3"
                src = sqlite3.connect(f"file:{source}?mode=ro", uri=True)
                dst = sqlite3.connect(copy)
                src.backup(dst)
                src.close()
                dst.close()
                docker("cp", str(copy), f"{app}:{sq.get('path', '/db.sqlite3')}", capture=True)
        else:
            print("  ! no sqlite source database: the server starts empty")
    docker("start", app, capture=True)

    url = f"http://127.0.0.1:{args.port}"
    state = {"project": name, "spec": spec, "app": app, "db": db if spec["db"] == "postgres" else None,
             "network": net, "volumes": [media_vol], "image": image, "url": url,
             "api": url + prof.get("api_path", ""), "io": str(io_dir), "port": args.port,
             "manage": prof.get("manage"), "started": time.strftime("%Y-%m-%d %H:%M:%S")}
    state_path(name).write_text(json.dumps(state, indent=1, ensure_ascii=False))

    print("  waiting for the server (migrations on first start can take a while) ...")
    if not wait_healthy(url + prof.get("health", "/"), seconds=args.wait, container=app):
        docker("logs", "--tail", "40", app, check=False)
        sys.exit("The server did not come up: see the logs above (./stress server logs " + name + ")")
    print(f"\n✓ {name} is up on {state['api']}  [{spec['name']}: {spec['cpus']} CPU · {spec['memory']} · "
          f"{spec['workers']}×{spec['threads']} · {spec['db']}]")
    print(f"  files for the project's commands: {io_dir}  (inside: /stress-io)")
    print(f"  stop and delete: ./stress server down {name}")


LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1", "[::1]")


def _redact(text, url):
    """Never show the connection string (it holds the password) in logs or errors."""
    from urllib.parse import urlsplit

    out = text.replace(url, "<local database>")
    pw = urlsplit(url).password
    return out.replace(pw, "***") if pw else out


def postgres_source(prof, arg):
    """The local database to copy: --db-copy-from URL, 'env' ($STRESS_PG_SOURCE), or 'project' (server.yaml)."""
    if arg == "env":
        url = os.environ.get("STRESS_PG_SOURCE", "")
    elif arg == "project":
        url = os.path.expandvars(str((prof.get("postgres") or {}).get("source") or ""))
    else:
        url = arg
    if not url.startswith(("postgres://", "postgresql://")):
        sys.exit("No local PostgreSQL to copy: give its URL (postgresql://user:password@localhost:5432/db) "
                 "or set postgres.source in the project's server.yaml.")
    return url


def copy_local_postgres(url, image, run_dir):
    """pg_dump the local database (read only: the original is never changed) into a file in run_dir.

    pg_dump runs in the same PostgreSQL image as the test database, so the dump always restores;
    localhost in the URL is the host machine, seen from the container as host.docker.internal.
    """
    from urllib.parse import urlsplit, urlunsplit

    parts = urlsplit(url)
    inside = url
    if (parts.hostname or "") in LOCAL_HOSTS:
        netloc = parts.netloc.rsplit("@", 1)
        host_port = netloc[-1].replace("localhost", "host.docker.internal").replace("127.0.0.1", "host.docker.internal")
        inside = urlunsplit(parts._replace(netloc=(netloc[0] + "@" if len(netloc) == 2 else "") + host_port))
    env_file = run_dir / "pg_source.env"
    env_file.write_text(f"PGURL={inside}\n", encoding="utf-8")
    env_file.chmod(0o600)
    dump = run_dir / "local.dump"
    print(f"  copying your local PostgreSQL database {parts.path.lstrip('/') or ''} "
          "(read only: the original is not changed) ...", flush=True)
    try:
        with open(dump, "wb") as out:
            res = subprocess.run(["docker", "run", "--rm", "--add-host=host.docker.internal:host-gateway",
                                  "--env-file", str(env_file), image, "sh", "-c",
                                  'pg_dump -Fc --no-owner --no-acl "$PGURL"'],
                                 stdout=out, stderr=subprocess.PIPE, text=False)
    finally:
        env_file.unlink(missing_ok=True)
    if res.returncode != 0:
        dump.unlink(missing_ok=True)
        err = _redact(res.stderr.decode("utf-8", "replace").strip(), inside)
        hint = (" If your PostgreSQL is newer than the test one, set postgres.image in server.yaml "
                "to the same major version (e.g. postgres:17).") if "version mismatch" in err else ""
        sys.exit(f"Could not copy the local PostgreSQL database: {err[-400:]}{hint}")
    return dump


def restore_dump(db, penv, dump):
    if not dump.exists():
        sys.exit(f"No dump file {dump}")
    user, name = penv.get("STRESS_DB_USER", "app"), penv.get("STRESS_DB_NAME", "app")
    print(f"  restoring {dump.name} ({dump.stat().st_size / 1048576:,.0f} MB) ...")
    docker("cp", str(dump), f"{db}:/tmp/restore", capture=True)
    if dump.suffix in (".sql", ".txt"):
        docker("exec", db, "psql", "-q", "-U", user, "-d", name, "-f", "/tmp/restore", capture=True)
    else:  # pg_dump -Fc
        docker("exec", db, "pg_restore", "--no-owner", "--no-acl", "-U", user, "-d", name, "/tmp/restore",
               check=False, capture=True)


def cmd_down(args):
    st = read_state(args.project)
    if not st:
        if not getattr(args, "quiet", False):
            print(f"No {args.project} server set up.")
        return
    for c in (st["app"], st.get("db")):
        if c:
            docker("rm", "-f", "-v", c, check=False, capture=True, quiet=True)
    for v in st.get("volumes", []):
        docker("volume", "rm", "-f", v, check=False, capture=True, quiet=True)
    docker("network", "rm", st["network"], check=False, capture=True, quiet=True)
    shutil.rmtree(RUN / st["project"], ignore_errors=True)
    if not getattr(args, "quiet", False):
        print(f"✓ {st['project']} server stopped; its database copy and uploaded files are deleted.")


def cmd_status(_args):
    states = running_states() if subprocess.run(["docker", "info"], capture_output=True).returncode == 0 else []
    if not states:
        print("No stress server is running (./stress server up <project> --spec <spec>).")
        return
    for st in states:
        s = st["spec"]
        print(f"● {st['project']} — {st['api']}  (since {st['started']})")
        print(f"  specs [{s['name']}]: {s['cpus']} CPU · {s['memory']} · {s['workers']} workers × {s['threads']} threads"
              f" · {s['db']}" + (f" ({s['db_cpus']} CPU, {s['db_memory']})" if s["db"] == "postgres" else ""))
        names = [c for c in (st["app"], st.get("db")) if c]
        docker("stats", "--no-stream", "--format", "  {{.Name}}: CPU {{.CPUPerc}} · memory {{.MemUsage}}", *names,
               check=False, quiet=True)


def cmd_exec(args):
    st = read_state(args.project) or sys.exit(f"No {args.project} server: ./stress server up {args.project}")
    cmd = args.command[1:] if args.command[:1] == ["--"] else args.command
    sys.stdout.flush()
    sys.exit(subprocess.run(["docker", "exec", "-i", st["app"], *cmd]).returncode)


def cmd_manage(args):
    st = read_state(args.project) or sys.exit(f"No {args.project} server: ./stress server up {args.project}")
    if not st.get("manage"):
        sys.exit(f"The {args.project} profile has no 'manage' command.")
    cmd = st["manage"].split() + args.command
    sys.exit(subprocess.run(["docker", "exec", "-i", st["app"], *cmd]).returncode)


def cmd_logs(args):
    st = read_state(args.project) or sys.exit(f"No {args.project} server.")
    subprocess.run(["docker", "logs", "--tail", str(args.tail), st["app"]])


def cmd_url(args):
    st = read_state(args.project) or sys.exit(1)
    print(st["url"] if args.root else st["api"])


def main():
    ap = argparse.ArgumentParser(prog="stress server", description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("specs", help="List the spec files.").set_defaults(func=cmd_specs)
    up = sub.add_parser("up", help="Start a project's server with given specs.")
    up.add_argument("project")
    up.add_argument("--spec", help="A spec name (servers/specs/<name>.yaml) or a .yaml path.")
    up.add_argument("--cpus", type=float, help="CPU cores for the app (e.g. 2, 0.5).")
    up.add_argument("--memory", help="Memory for the app (e.g. 2g, 512m).")
    up.add_argument("--workers", type=int, help="Server workers (gunicorn --workers).")
    up.add_argument("--threads", type=int, help="Threads per worker.")
    up.add_argument("--db", choices=["sqlite", "postgres"], help="sqlite = a copy of the local database; postgres = its own.")
    up.add_argument("--db-cpus", dest="db_cpus", type=float, help="CPU cores for PostgreSQL.")
    up.add_argument("--db-memory", dest="db_memory", help="Memory for PostgreSQL.")
    up.add_argument("--db-dump", help="PostgreSQL: restore this dump (pg_dump .sql or -Fc) before starting.")
    up.add_argument("--db-copy-from", dest="db_copy_from",
                    help="PostgreSQL: start from a copy of your local database: a postgresql:// URL, 'env' "
                         "($STRESS_PG_SOURCE) or 'project' (postgres.source in server.yaml). Read only.")
    up.add_argument("--port", type=int, default=8010, help="Port on this machine (default 8010).")
    up.add_argument("--rebuild", action="store_true", help="Rebuild the image (after code changes).")
    up.add_argument("--wait", type=int, default=600, help="Seconds to wait for the server to answer.")
    up.set_defaults(func=cmd_up)
    down = sub.add_parser("down", help="Stop a server and delete its data.")
    down.add_argument("project")
    down.set_defaults(func=cmd_down)
    sub.add_parser("status", help="Running servers, their specs and usage.").set_defaults(func=cmd_status)
    ex = sub.add_parser("exec", help="Run a command inside the server.")
    ex.add_argument("project")
    ex.add_argument("command", nargs=argparse.REMAINDER)
    ex.set_defaults(func=cmd_exec)
    mg = sub.add_parser("manage", help="Run the project's manage command inside the server.")
    mg.add_argument("project")
    mg.add_argument("command", nargs=argparse.REMAINDER)
    mg.set_defaults(func=cmd_manage)
    lg = sub.add_parser("logs", help="The server's log.")
    lg.add_argument("project")
    lg.add_argument("--tail", type=int, default=100)
    lg.set_defaults(func=cmd_logs)
    ur = sub.add_parser("url", help="Print the server's API address.")
    ur.add_argument("project")
    ur.add_argument("--root", action="store_true", help="The server's own address, without the API path.")
    ur.set_defaults(func=cmd_url)
    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
