#!/usr/bin/env bash
# Run ON the real server (ssh) to print its specs as a stress-service spec file:
#   bash detect-specs.sh > production.yaml      then copy it to servers/specs/
cpus=$(nproc 2>/dev/null || sysctl -n hw.ncpu)
mem_mb=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo 2>/dev/null || echo $(( $(sysctl -n hw.memsize) / 1048576 )))
cmd=$(ps -eo args 2>/dev/null | grep -m1 "[g]unicorn.*wsgi" || true)
workers=$(echo "$cmd" | grep -oE -- "--workers[ =][0-9]+" | grep -oE "[0-9]+" || true)
threads=$(echo "$cmd" | grep -oE -- "--threads[ =][0-9]+" | grep -oE "[0-9]+" || true)
db=sqlite; (command -v psql >/dev/null || docker ps 2>/dev/null | grep -q postgres) && db=postgres
echo "# detected on $(hostname) at $(date '+%Y-%m-%d %H:%M')"
echo "cpus: $cpus"
echo "memory: $(( mem_mb * 3 / 4 / 1024 ))g   # three quarters of ${mem_mb} MB (the rest is the OS / database)"
echo "workers: ${workers:-$(( cpus * 2 + 1 ))}"
echo "threads: ${threads:-1}"
echo "db: $db"
echo "db_cpus: $(( cpus > 1 ? cpus / 2 : 1 ))"
echo "db_memory: $(( mem_mb / 4 / 1024 > 0 ? mem_mb / 4 / 1024 : 1 ))g"
