"""While a test runs, record the CPU and memory of the servers started with ./stress server,
so the report says which resource ran out first (CPU at 100%? memory at its limit?)."""

import json
import re
import subprocess
import threading
import time

current = None  # the running Monitor, read by common.write_reports

_UNITS = {"b": 1, "kib": 1024, "mib": 1024 ** 2, "gib": 1024 ** 3, "kb": 1000, "mb": 1000 ** 2, "gb": 1000 ** 3}


def _bytes(text):
    m = re.match(r"\s*([\d.]+)\s*([a-zA-Z]+)", text or "")
    return float(m.group(1)) * _UNITS.get(m.group(2).lower(), 1) if m else 0.0


class Monitor:
    def __init__(self, states):
        self.states = states
        self.roles = {}
        for st in states:
            self.roles[st["app"]] = ("app", float(st["spec"]["cpus"]))
            if st.get("db"):
                self.roles[st["db"]] = ("db", float(st["spec"]["db_cpus"]))
        self.samples = []  # (wall time, role, cpu % of its limit, memory bytes, memory limit bytes)
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run, daemon=True)

    def start(self):
        self._thread.start()
        names = ", ".join(f"{st['project']} [{st['spec']['name']}]" for st in self.states)
        print(f"● Monitoring the server's CPU and memory: {names}")
        return self

    def stop(self):
        self._stop.set()

    def _run(self):
        while not self._stop.is_set():
            res = subprocess.run(["docker", "stats", "--no-stream", "--format", "{{json .}}", *self.roles],
                                 capture_output=True, text=True)
            now = time.time()
            for line in res.stdout.splitlines():
                try:
                    row = json.loads(line)
                except ValueError:
                    continue
                role, cpus = self.roles.get(row.get("Name"), (None, 1))
                if not role:
                    continue
                cpu = float(str(row.get("CPUPerc", "0")).rstrip("%") or 0) / max(cpus, 0.01)
                used, _, limit = str(row.get("MemUsage", "")).partition("/")
                self.samples.append((now, role, round(cpu, 1), _bytes(used), _bytes(limit)))

    def spec_text(self):
        parts = []
        for st in self.states:
            s = st["spec"]
            db = f"{s['db']} ({s['db_cpus']} CPU, {s['db_memory']})" if s["db"] == "postgres" else s["db"]
            parts.append(f"{st['project']} [{s['name']}]: {s['cpus']} CPU · {s['memory']} · "
                         f"{s['workers']} workers × {s['threads']} threads · {db}")
        return " | ".join(parts)

    def window(self, start, end):
        """Peaks between two moments: {app_cpu, app_mem_mb, app_mem_pct, db_cpu, db_mem_mb}."""
        out = {}
        for role in ("app", "db"):
            rows = [s for s in self.samples if s[1] == role and start - 1 <= s[0] <= end + 1]
            if not rows:
                continue
            out[f"{role}_cpu"] = max(r[2] for r in rows)
            peak_mem = max(rows, key=lambda r: r[3])
            out[f"{role}_mem_mb"] = round(peak_mem[3] / 1048576)
            if peak_mem[4]:
                out[f"{role}_mem_pct"] = round(100 * peak_mem[3] / peak_mem[4], 1)
        return out


def start_if_servers():
    """Start monitoring when a server started by ./stress server is running."""
    global current
    try:
        from .server import running_states

        states = running_states()
    except Exception:
        return None
    if states:
        current = Monitor(states).start()
    return current
