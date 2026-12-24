#!/bin/bash
# Builds the deploy-ready employee edition (21 Dec 2026, Claude orders-labels side session, for orchestrator 3).
# Called by ../build-packed-editions.sh after practice/ and gabe/; can also run on its own. Local only: never deploys.
#
# Usage: build-employee.sh <site root> <owner tree> <output folder> <TOOLS>
#   makes <output>/employee/ (wrangler.jsonc + employee-worker.mjs + workshop/) and <output>/twin-employee.members.txt
# Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3): the employee app must not have the shop's security cameras
# (not even a mention); it has the printer cameras, practice prints and the current orders. So the employee app gets its
# own pack, from a copy of the site with those parts left out (make-employee-input.py), and a Worker of its own
# (web-deploy-employee/) that answers only the PIN sign-in, the orders and the app's files, all behind the PIN.
set -euo pipefail
SITE=$(cd "${1:?site root}" && pwd -P)
OWNER=$(cd "${2:?owner tree}" && pwd -P)
OUT=$(cd "${3:?output folder}" && pwd -P)
TOOLS=$(cd "${4:?TOOLS folder}" && pwd -P)
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
W=$OWNER/web-deploy-employee
E=$OUT/employee
fail(){ echo "FAIL (employee): $*" >&2; exit 1; }
for d in "$OUT/src-employee" "$OUT/twin-employee" "$E"; do [[ -e $d ]] && fail "$d already exists; use a new output folder"; done
for f in employee-worker.mjs employee-desk.mjs door-route.mjs orders-full.mjs wrangler.jsonc; do [[ -f $W/$f ]] || fail "web-deploy-employee/$f is missing"; done

echo "== E1. Employee pack input (a copy of the site; the shared site is not changed)"
python3 -I "$HERE/make-employee-input.py" input "$SITE" "$OUT/src-employee"

echo "== E2. Pack the employee copy on its own"
(cd "$TOOLS" && node pack.mjs "$OUT/src-employee" "$OUT/twin-employee")
BUNDLE=$(ls "$OUT"/twin-employee/static/shop-*.mjs)
[[ $(echo "$BUNDLE" | wc -l) -eq 1 ]] || fail "expected one bundle, got: $BUNDLE"
if [[ -f $SITE/b19/members-files.mjs ]]; then
  [[ -s $OUT/twin-employee.members.txt && -d $OUT/twin-employee/static/m ]] || fail "pack is not lock-aware: Gabe's models would be served without the lock"
  echo "members lock OK: $(wc -l < "$OUT/twin-employee.members.txt" | tr -d ' ') packed models in static/m/ (behind the PIN)"
fi
ls "$OUT/twin-employee/static" | grep -q keyhole && fail "static/ holds a keyhole file"

echo "== E3. Employee folder"
mkdir -p "$E"
cp -R "$OUT/twin-employee" "$E/workshop"
rm -f "$E/workshop/RELEASE_FILES.txt"
if [[ -f $SITE/b19/printer-door.mjs ]]; then
  python3 -I "$HERE/make-employee-input.py" door "$SITE/b19/printer-door.mjs" "$E/workshop/b19/printer-door.mjs"
  grep -q 'import("../b19/printer-door.mjs")' "$BUNDLE" || fail "bundle no longer loads ../b19/printer-door.mjs as a separate file"
fi
cp "$W/employee-worker.mjs" "$W/employee-desk.mjs" "$W/door-route.mjs" "$W/orders-full.mjs" "$W/wrangler.jsonc" "$E/"
node "$HERE/strip-comments.mjs" "$TOOLS" "$E/workshop"

echo "== E4. Checks"
grep -qE "let edition ?= ?['\"]employee['\"]" "$E/workshop/b19/edition.mjs" || fail "edition switch"
for m in "$E"/*.mjs; do node --check "$m"; done
for m in "$E"/*.mjs; do
  for dep in $(grep -oE "(from|import\() *'\./[A-Za-z0-9_.-]+\.mjs'" "$m" | grep -oE "[A-Za-z0-9_.-]+\.mjs"); do
    [[ -f $E/$dep ]] || fail "$(basename "$m") imports ./$dep, which is missing"
  done
done
for gone in wyze ask-gabe print-agent gabe-jobs gabe-data b19/live-adapter.mjs app/SWEATSHOP.apk app/android.html .well-known; do
  [[ -e $E/workshop/$gone ]] && fail "workshop/$gone is in the employee edition"
done
grep -qE '"kv_namespaces"' "$E/wrangler.jsonc" && fail "the employee Worker config links to another service"
# Crew can read shop printer frames and orders through these two service bindings.
python3 -I - "$E/wrangler.jsonc" <<'PYTHON'
import json, re, sys
from pathlib import Path

config = Path(sys.argv[1]).read_text()
config = re.sub(r'^\s*//.*$', '', config, flags=re.MULTILINE)
config = json.loads(re.sub(r',(\s*[}\]])', r'\1', config))
expected = [
    {"binding": "DOOR", "service": "sweatshop-camera-relay", "entrypoint": "PrinterView"},
    {"binding": "ORDERS", "service": "sweatshop-orders"},
]
if sorted(config.get("services", []), key=lambda service: service["binding"]) != expected or config.get("vpc_services"):
    sys.exit("FAIL (employee): expected only the orders service and the read-only printer entry point")
PYTHON
grep -q "shopOnly: true" "$E/employee-worker.mjs" || fail "the employee Worker's printer route is not shop-only"
# The Reprint hook ships switched off and with no way to send (orchestrator 3 relaying Anthony, 21 Dec 2026: "Put the hook
# in now, switched off, with nothing that can send").
R=$E/workshop/printer-cams/reprint.mjs
[[ -f $R ]] || fail "printer-cams/reprint.mjs is missing"
grep -qE "REPRINT_ON ?= ?(false|!1)" "$R" || fail "Reprint is not switched off"
grep -qE "fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|import\(|\.submit\(|location" "$R" && fail "reprint.mjs has a way to send"
echo "Reprint hook OK: switched off, nothing in it can send"
# Real orders (Anthony, 21 Dec 2026, relayed by orchestrator 3): only orders-full.mjs talks to the shop hub; this app
# asks it for no money; it writes no logs.
grep -lE "cozy-af-shop-hub|SHOP_HUB|shippo" "$E"/*.mjs | grep -v "/orders-full\.mjs$" && fail "a Worker file other than orders-full.mjs talks to the shop hub"
grep -qF "money: false" "$E/employee-worker.mjs" || fail "the employee Worker does not ask orders-full.mjs for no money"
grep -qE "console\.(log|info|warn|error)" "$E/orders-full.mjs" && fail "orders-full.mjs writes logs"
echo "orders OK: real orders behind the PIN (no money shown), through the shared orders Worker"
DOOR_ARG=(); [[ -f $SITE/b19/printer-door.mjs ]] && DOOR_ARG=("$SITE/b19/printer-door.mjs")
python3 -I "$HERE/scan-employee.py" "$E" "${DOOR_ARG[@]}"
[[ ${KEEP:-0} == 1 ]] || rm -rf "$OUT/src-employee" "$OUT/twin-employee"
echo "employee edition OK: $E (not deployed)"
