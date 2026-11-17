"""./stress <scenario> [options]   (or: python -m stress_service <scenario> ...)

The easy way (a web page, no terminal needed):
    ui            open the page in your browser: pick the test, fill the form, press start

Any website or project:
    url           one or more links right away (GET/POST, JSON, form, file uploads)
    page          any page: records the requests a real browser makes, then replays them
    flow          a whole user journey written in a .yaml/.json file (steps, data, files, checks)
    report-ar     the Arabic report of a run, from its .json

Your server's level:
    server        run the project in Docker with YOUR server's specs (CPU, memory, workers,
                  database); every test then also records the server's CPU and memory

    ./stress <scenario> --help    all the options of a scenario
"""

import sys

SCENARIOS = {
    "url": "stress_service.scenarios.url",
    "page": "stress_service.scenarios.page",
    "flow": "stress_service.scenarios.flow",
    "report-ar": "stress_service.report_ar",
    "server": "stress_service.server",
    "ui": "stress_service.ui.server",
}


def main():
    if len(sys.argv) < 2 or sys.argv[1] in ("-h", "--help") or sys.argv[1] not in SCENARIOS:
        print(__doc__)
        sys.exit(0 if len(sys.argv) > 1 and sys.argv[1] in ("-h", "--help") else 2)
    name = sys.argv.pop(1)
    sys.argv[0] = f"stress {name}"
    import importlib

    module = importlib.import_module(SCENARIOS[name])
    if name == "report-ar":
        if len(sys.argv) != 2:
            sys.exit("Usage: ./stress report-ar <report.json>")
        print(f"Arabic report: {module.write_ar(sys.argv[1])}")
        return
    if name not in ("server", "ui"):
        from . import monitor

        mon = monitor.start_if_servers()
        try:
            module.main()
        finally:
            if mon:
                mon.stop()
        return
    module.main()


if __name__ == "__main__":
    main()
