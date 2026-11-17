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

# Step lines are shown on the test page, in its language (STRESS_LANG: en | ar | tr).
case "${STRESS_LANG:-en}" in
  ar) MSG_UP="تشغيل $PROJECT بالمواصفات المختارة (أول مرة: بناء الصورة يأخذ دقائق)"
      MSG_TEST="الفحص على"; MSG_DOWN="إيقاف سيرفر الفحص وحذف بياناته" ;;
  tr) MSG_UP="$PROJECT seçilen özelliklerle başlatılıyor (ilk sefer: imaj derlemesi birkaç dakika sürer)"
      MSG_TEST="Test ediliyor:"; MSG_DOWN="Test sunucusu durduruluyor ve verileri siliniyor" ;;
  *)  MSG_UP="Starting $PROJECT with the chosen specs (first time: building the image takes a few minutes)"
      MSG_TEST="Testing"; MSG_DOWN="Stopping the test server and deleting its data" ;;
esac

cleanup() {
  echo "▶ 2/2 $MSG_DOWN"
  "$STRESS" server down "$PROJECT"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

echo "▶ 1/2 $MSG_UP"
"$STRESS" server up "$PROJECT" ${UP[@]+"${UP[@]}"} || exit 1
SERVER="$("$STRESS" server url "$PROJECT" --root)"
API="$("$STRESS" server url "$PROJECT")"

CMD=()
for arg in "$@"; do
  arg="${arg//\{server\}/$SERVER}"
  arg="${arg//\{api\}/$API}"
  CMD+=("$arg")
done
echo "▶ 2/2 $MSG_TEST $SERVER"
"${CMD[@]}"
