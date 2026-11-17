#!/usr/bin/env bash
# Start a project in Docker with the chosen specs, run one test against it, then delete the server.
#
#   servers/with-server.sh <project> [./stress server up options] -- <test command ...>
#
# In the test command, {server} becomes the server's address (http://127.0.0.1:<port>) and
# {api} its API address (server + api_path from the project's server.yaml).
# The server is stopped and its data deleted however the test ends (done, failed or stopped).
set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STRESS="$DIR/../stress"

PROJECT="${1:-}"
[ -n "$PROJECT" ] || { echo "Usage: servers/with-server.sh <project> [up options] -- <test command>" >&2; exit 2; }
shift
UP=()
while [ $# -gt 0 ] && [ "$1" != "--" ]; do UP+=("$1"); shift; done
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "No test command after --" >&2; exit 2; }

cleanup() {
  echo "▶ ٢/٢ إيقاف سيرفر الفحص وحذف بياناته"
  "$STRESS" server down "$PROJECT"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

echo "▶ ١/٢ تشغيل $PROJECT بالمواصفات المختارة (أول مرة: بناء الصورة يأخذ دقائق)"
"$STRESS" server up "$PROJECT" ${UP[@]+"${UP[@]}"} || exit 1
SERVER="$("$STRESS" server url "$PROJECT" --root)"
API="$("$STRESS" server url "$PROJECT")"

CMD=()
for arg in "$@"; do
  arg="${arg//\{server\}/$SERVER}"
  arg="${arg//\{api\}/$API}"
  CMD+=("$arg")
done
echo "▶ ٢/٢ الفحص على $SERVER"
"${CMD[@]}"
