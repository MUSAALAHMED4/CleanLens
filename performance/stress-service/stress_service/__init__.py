"""stress-service: load tests for any website, page or API, over HTTP only.

Nothing here imports the project: every scenario talks to the running server the
way a browser does, so the same tool tests a local server, staging or production.
"""

__version__ = "1.0.0"


def _extend_path():
    """Apps started from a GUI (VS Code from the Dock, Finder) get a bare PATH such as
    /usr/bin:/bin, without Homebrew or Docker Desktop, so `docker` and `pg_dump` are "not found"
    although they are installed. Add the usual install folders that exist, after the current ones."""
    import os

    home = os.path.expanduser("~")
    extra = ["/usr/local/bin", "/opt/homebrew/bin", "/opt/homebrew/sbin", f"{home}/.docker/bin",
             "/Applications/Docker.app/Contents/Resources/bin", "/snap/bin",
             "/Applications/Postgres.app/Contents/Versions/latest/bin"]
    current = os.environ.get("PATH", "").split(os.pathsep)
    add = [d for d in extra if d not in current and os.path.isdir(d)]
    if add:
        os.environ["PATH"] = os.pathsep.join([p for p in current if p] + add)


_extend_path()
