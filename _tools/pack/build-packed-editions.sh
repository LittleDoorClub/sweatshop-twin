#!/bin/bash
# Packs the SWEATSHOP site with Codex's speed pipeline and builds both deploy-ready folders
# (practice = public Worker, gabe = Gabe's sign-in Worker). Local only: never deploys,
# never touches Cloudflare. The only network use is `npm ci` the first time the tools are set up.
#
# Usage: build-packed-editions.sh <site root> <owner tree> <output folder>
#   <site root>   unpacked site (e.g. .../stage/assets/workshop or a merged copy of it)
#   <owner tree>  folder holding web-deploy/ and web-deploy-gabe/ (2026-12-18_claude_sweatshop-build19-tappable)
#   <output folder>  gets practice/ and gabe/ (each: wrangler.jsonc + worker + workshop/), and employee/ when the
#                    owner tree has web-deploy-employee/ (its own pack: _tools/pack/employee/build-employee.sh)
# Optional environment:
#   TOOLS=<dir>   Codex's tests folder with node_modules (default <output>/tools; set up from SIX if missing).
#                 Keep it outside Google Drive.
#   SIX=<dir>     Codex's 2026-12-19_codex_sweatshop-six-screens folder (source of tests/).
#   APK_SHA_PREFIX  expected start of Gabe's app download sha256 (default 66eb8811; empty = skip).
#   KEEP=1        keep the intermediate src/, twin/ and build/ folders.
set -euo pipefail
SITE=$(cd "${1:?site root}" && pwd -P)
OWNER=$(cd "${2:?owner tree}" && pwd -P)
mkdir -p "${3:?output folder}"; OUT=$(cd "$3" && pwd -P)
SIX=${SIX:-$HOME/AI-Projects/AI-Workspace/3D-Builds/2026-12-19_codex_sweatshop-six-screens}
TOOLS=${TOOLS:-$OUT/tools}
APK_SHA_PREFIX=${APK_SHA_PREFIX-66eb8811}
fail(){ echo "FAIL: $*" >&2; exit 1; }
for d in "$OUT/src" "$OUT/twin" "$OUT/build" "$OUT/practice" "$OUT/gabe" "$OUT/employee" "$OUT/src-employee" "$OUT/twin-employee"; do [[ -e $d ]] && fail "$d already exists; use a new output folder"; done
[[ -f $SITE/index.html && -f $SITE/mobile.mjs && -f $SITE/b19/edition.mjs ]] || fail "$SITE is not the site root"
[[ -d $OWNER/web-deploy && -d $OWNER/web-deploy-gabe ]] || fail "$OWNER has no web-deploy folders"

# Gabe-only files: never packed, never in the practice edition.
# b19/printer-door.mjs (20 Dec 2026): the address of Gabe's printer door (Tailscale), for his build only.
GABE_ONLY=(gabe-jobs b19/live-adapter.mjs thumbs/graboid-keyhole-r2.png)
DOOR_HOST=''
if [[ -e $SITE/b19/printer-door.mjs ]]; then
  GABE_ONLY+=(b19/printer-door.mjs)
  DOOR_HOST=$(grep -oE "https://[^/'\"]+" "$SITE/b19/printer-door.mjs" | head -1 | sed 's|https://||')
  [[ -n $DOOR_HOST ]] || fail "b19/printer-door.mjs has no https address"
fi
# wyze/wyze-bulbcam-live.mjs is Gabe-only too, unless code that gets bundled imports it.
LIVECAM=wyze/wyze-bulbcam-live.mjs
if [[ -e $SITE/$LIVECAM ]]; then
  REFS=$(grep -rlE --include='*.mjs' --include='*.js' --include='*.html' 'wyze-bulbcam-live' "$SITE" | grep -v "/$LIVECAM\$" || true)
  if [[ -n $REFS ]]; then
    echo "NOTE: $LIVECAM is imported by $REFS, so it stays in the pack input (and is bundled)."
  else
    GABE_ONLY+=("$LIVECAM")
  fi
fi

echo "== 1. Tools"
if [[ ! -d $TOOLS/node_modules/playwright || ! -d $TOOLS/node_modules/esbuild ]]; then
  case "$(cd "$(dirname "$TOOLS")" && pwd -P)" in *CloudStorage*|*GoogleDrive*) fail "TOOLS ($TOOLS) is inside Google Drive; put node_modules on scratch";; esac
  mkdir -p "$TOOLS"; cp -R "$SIX/tests/." "$TOOLS/"
  (cd "$TOOLS" && npm ci)
fi

# Members-only lock (20 Dec 2026, Anthony relayed: Gabe's models and real plates for signed-in people only): always pack
# with this folder's lock-aware tools/pack.mjs, whatever copy TOOLS holds, so no build puts Gabe's models back in public.
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
if [[ -f $HERE/tools/pack.mjs ]] && ! cmp -s "$HERE/tools/pack.mjs" "$TOOLS/pack.mjs"; then
  cp "$HERE/tools/pack.mjs" "$TOOLS/pack.mjs"; echo "TOOLS/pack.mjs replaced by the lock-aware $HERE/tools/pack.mjs"
fi

echo "== 2. Pack (Gabe-only files left out of the pack input)"
EXCL=(--exclude '.DS_Store' --exclude '._*' --exclude '*.orig')
for n in "${GABE_ONLY[@]}"; do EXCL+=(--exclude "/$n"); done
rsync -a "${EXCL[@]}" "$SITE/" "$OUT/src/"
for n in "${GABE_ONLY[@]}"; do [[ -e $OUT/src/$n ]] && fail "pack input still has $n"; done
# Members' door (21 Dec 2026, member-tailscale kit): pack.mjs writes the door's address into one signed-in-only file in
# static/m/ from Gabe's printer-door.mjs (which stays out of the pack input), for signed-in members of the public app.
DOOR_SRC=''
if [[ -n $DOOR_HOST ]]; then DOOR_SRC=$SITE/b19/printer-door.mjs; fi
(cd "$TOOLS" && MEMBER_DOOR_SRC=$DOOR_SRC node pack.mjs "$OUT/src" "$OUT/twin")
BUNDLE=$(ls "$OUT"/twin/static/shop-*.mjs)
[[ $(echo "$BUNDLE" | wc -l) -eq 1 ]] || fail "expected one bundle, got: $BUNDLE"
# live-adapter must stay an external file the bundle only loads at run time (Gabe's copy, bridge set).
grep -q '"bearer"' "$BUNDLE" && fail "bundle contains live-adapter code (\"bearer\")"
grep -q 'import("../b19/live-adapter.mjs")' "$BUNDLE" || fail "bundle no longer loads ../b19/live-adapter.mjs as a separate file"
ls "$OUT/twin/static" | grep -q keyhole && fail "static/ holds a keyhole file"
if [[ -n $DOOR_HOST ]]; then
  grep -q 'import("../b19/printer-door.mjs")' "$BUNDLE" || fail "bundle no longer loads ../b19/printer-door.mjs as a separate file"
  MEMBERDOOR=$(ls "$OUT"/twin/static/m/member-door-*.mjs 2>/dev/null | head -1)
  [[ -n $MEMBERDOOR ]] || fail "the members' door file is not packed into static/m/"
  MEMBERDOOR=static/m/$(basename "$MEMBERDOOR")
  grep -qF "import(\"./m/$(basename "$MEMBERDOOR")\")" "$BUNDLE" || fail "bundle does not load the members' door file from static/m/"
  HOSTFILES=$(grep -rlF "$DOOR_HOST" "$OUT/twin" | sed "s|^$OUT/twin/||" | grep -vxF -e b19/printer-door.mjs -e "$MEMBERDOOR" || true)
  [[ -z $HOSTFILES ]] || fail "the printer door's address is in a shared file: $HOSTFILES"
  echo "printer door OK: loaded at run time, its address only in b19/printer-door.mjs and $MEMBERDOOR (signed-in only)"
fi
echo "bundle OK: no live-adapter code ($(basename "$BUNDLE"))"
if [[ -f $SITE/b19/members-files.mjs ]]; then
  [[ -s $OUT/twin.members.txt && -d $OUT/twin/static/m ]] || fail "pack is not lock-aware: Gabe's models would be public (use tools/pack.mjs from $HERE)"
  [[ -f $OUT/twin/real-jobs/plates.json ]] || fail "real-jobs/plates.json missing"
  grep -q "real-jobs/plates.json" "$BUNDLE" || fail "bundle does not load the plate list from real-jobs/plates.json (signed-in form)"
  echo "members lock OK: $(wc -l < "$OUT/twin.members.txt" | tr -d ' ') packed models in static/m/ (signed-in only)"
fi
# Home room (21 Dec 2026, home-signin kit; Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3): the home room is
# behind the sign-in each person already has): packed on its own into static/m/ and loaded by the bundle at run time.
if [[ -f $SITE/home/home-room.mjs ]]; then
  ROOMF=$(ls "$OUT"/twin/static/m/home-room-*.mjs 2>/dev/null | head -1)
  [[ -n $ROOMF ]] || fail "home room not packed into static/m/"
  grep -qF "import(\"./m/$(basename "$ROOMF")\")" "$BUNDLE" || fail "bundle does not load the home room from static/m/"
  echo "home room OK: signed-in only ($(basename "$ROOMF"))"
fi
for n in "${GABE_ONLY[@]}"; do mkdir -p "$(dirname "$OUT/twin/$n")"; cp -R "$SITE/$n" "$OUT/twin/$n"; done

echo "== 3. Both editions (Codex prepare.py, owner tree $OWNER)"
mkdir -p "$OUT/web-deploy-orca-desktop"
cp "$OWNER/web-deploy-orca-desktop/gateway.mjs" "$OUT/web-deploy-orca-desktop/"
mkdir -p "$OUT/build/tests" "$OUT/build/stage/assets"
cp "$TOOLS/prepare.py" "$OUT/build/tests/"
ln -s "$OUT/twin" "$OUT/build/stage/assets/workshop"
python3 "$OUT/build/tests/prepare.py" practice "$OUT/practice" "$OWNER"
# prepare.py leaves out the older Gabe-only files itself; the printer door file is removed here.
rm -f "$OUT/practice/workshop/b19/printer-door.mjs"
# The practice edition holds the door's address only in the members' file in static/m/ (signed-in only).
if [[ -n $DOOR_HOST ]]; then
  PHOST=$(grep -rlF "$DOOR_HOST" "$OUT/practice" | sed "s|^$OUT/practice/||" | grep -vxF "workshop/$MEMBERDOOR" || true)
  [[ -z $PHOST ]] || fail "the public practice edition contains the printer door's address outside static/m/: $PHOST"
fi
node --check "$OUT/practice/public-worker.mjs"
python3 "$OUT/build/tests/prepare.py" gabe "$OUT/gabe" "$OWNER"
node --check "$OUT/gabe/gabe-worker.mjs"
# Ask Gabe (20 Dec 2026, Claude vgabe-preview): prepare.py copies a fixed list of worker files. The Gemini 4 rebuild's
# ask-gabe-handler.mjs also imports these three, so copy them too; then check every local import in each Worker folder.
for E in practice gabe; do
  W=$OWNER/web-deploy; [[ $E == gabe ]] && W=$OWNER/web-deploy-gabe
  for f in product-photos.mjs gabe-drive.mjs drive-catalog.mjs door-route.mjs; do [[ -f $W/$f ]] && cp "$W/$f" "$OUT/$E/"; done
  # Real orders + labels (21 Dec 2026, Claude orders-labels; Anthony, 21 Dec 2026: "This is about actual orders"):
  # both Workers use orders-full.mjs. prepare.py still copies orders-live-handler.mjs; nothing imports it, so it goes.
  [[ -f $W/orders-full.mjs ]] || fail "$(basename "$W")/orders-full.mjs is missing"; cp "$W/orders-full.mjs" "$OUT/$E/"
  grep -qF "from './orders-live-handler.mjs'" "$OUT/$E"/*.mjs && fail "$E Worker still imports orders-live-handler.mjs"
  rm -f "$OUT/$E/orders-live-handler.mjs"
  cmp -s "$OWNER/web-deploy-orders/orders-full.mjs" "$W/orders-full.mjs" || fail "web-deploy-orders/orders-full.mjs and $(basename "$W")/orders-full.mjs differ"
  # Virtual Gabe's members-only shop knowledge (20 Dec 2026, Claude vgabe-preview): Gabe's Worker only.
  [[ $E == gabe ]] && { [[ -f $W/gabe-knowledge.mjs ]] || fail "web-deploy-gabe/gabe-knowledge.mjs is missing"; cp "$W/gabe-knowledge.mjs" "$W/product-review-library.mjs" "$OUT/$E/"; }
  # Agent print requests (20 Dec 2026, Claude agent-print-tool): the route and its store, Gabe's Worker only.
  if [[ $E == gabe ]]; then for f in print-requests-route.mjs print-requests-store.mjs; do [[ -f $W/$f ]] || fail "web-deploy-gabe/$f is missing"; cp "$W/$f" "$OUT/$E/"; done; fi
  # Live door into GABS's Brain (21 Dec 2026, Claude vgabe-preview): gabe-worker.mjs imports it; Gabe's Worker only.
  if [[ $E == gabe ]]; then [[ -f $W/gabs-brain.mjs ]] || fail "web-deploy-gabe/gabs-brain.mjs is missing"; cp "$W/gabs-brain.mjs" "$OUT/$E/"; fi
  # Gabe's own cloud slicer (20 Dec 2026, Claude cloud-slicer): the /api/slicer/v1 route, Gabe's Worker only.
  if [[ $E == gabe ]]; then [[ -f $W/slicer-gabe-route.mjs ]] || fail "web-deploy-gabe/slicer-gabe-route.mjs is missing"; cp "$W/slicer-gabe-route.mjs" "$OUT/$E/"; fi
  for m in "$OUT/$E"/*.mjs; do
    for dep in $(grep -oE "(from|import\() *'\./[A-Za-z0-9_.-]+\.mjs'" "$m" | grep -oE "[A-Za-z0-9_.-]+\.mjs"); do
      [[ -f $OUT/$E/$dep ]] || fail "$E Worker: $(basename "$m") imports ./$dep, which is missing"
    done
  done
done
# The shop knowledge must never reach the public practice site, as a Worker file or as a served file.
[[ ! -e $OUT/practice/gabe-knowledge.mjs ]] || fail "practice edition has gabe-knowledge.mjs"
if grep -rlq "GABE BRAIN ADDENDUM" "$OUT/practice" "$OUT/gabe/workshop" 2>/dev/null; then fail "shop knowledge text found in the practice edition or in served files"; fi
echo "Worker imports OK (practice + gabe); shop knowledge only in Gabe's Worker"
P=$OUT/practice/workshop; G=$OUT/gabe/workshop
diff -qr "$P/static" "$G/static"
cmp "$P/index.html" "$G/index.html"
echo "Matching interface files and worker syntax OK"

echo "== 4. Edition extras (as web-deploy-gabe/build-gabe-site.sh)"
cp "$OWNER"/web-deploy-gabe/app-icons/*.png "$G/app/"
sed -i '' 's/"name": "Cozy Twin"/"name": "LIVE Printers"/; s/"short_name": "Cozy Twin"/"short_name": "LIVE Printers"/' "$G/app/manifest.webmanifest"
sed -i '' 's/<meta name="apple-mobile-web-app-title" content="Cozy Twin">/<meta name="apple-mobile-web-app-title" content="LIVE Printers">/' "$G/index.html"
grep -q '"name": "LIVE Printers"' "$G/app/manifest.webmanifest" && grep -q '"short_name": "LIVE Printers"' "$G/app/manifest.webmanifest" && grep -q 'apple-mobile-web-app-title" content="LIVE Printers"' "$G/index.html" || fail "Gabe app name switch"
grep -q '"short_name": "Cozy Twin"' "$P/app/manifest.webmanifest" && grep -q 'apple-mobile-web-app-title" content="Cozy Twin"' "$P/index.html" || fail "practice app name"
grep -q "^let edition = 'gabe';" "$G/b19/edition.mjs" || fail "Gabe edition switch"
grep -q "^let edition = 'practice';" "$P/b19/edition.mjs" || fail "practice edition"
# Faster plates (20 Dec 2026, Claude cloud-slicer): Gabe-only data from web-deploy-gabe/gabe-data/, served only behind his
# sign-in. The shared bundle only asks for it in Gabe's copy; the practice edition never has the file or its data.
if [[ -d $OWNER/web-deploy-gabe/gabe-data ]]; then mkdir -p "$G/gabe-data" && cp "$OWNER"/web-deploy-gabe/gabe-data/*.json "$G/gabe-data/"; fi
[[ ! -e $P/gabe-data ]] || fail "practice edition has gabe-data/"
if grep -rlqF '"hisMinPerPiece"' "$P" 2>/dev/null; then fail "faster-plate data found in the practice edition"; fi
for f in "$OWNER"/web-deploy-gabe/app-icons/*.png; do cmp "$f" "$G/app/$(basename "$f")"; done
# Practice leaves out every Gabe-only file.
for n in "${GABE_ONLY[@]}" "$LIVECAM" app/SWEATSHOP.apk app/android.html; do [[ -e $P/$n ]] && rm -rf "${P:?}/$n" && echo "removed $n from practice"; done
# _headers: the well-known rule belongs in workshop/_headers (pack already wrote static cache rules there).
RULE_FILE=$OWNER/web-deploy/well-known/_headers
rm -f "$P/.well-known/_headers" "$G/.well-known/_headers"
for E in "$P" "$G"; do cat "$RULE_FILE" >> "$E/_headers"; grep -q '^/.well-known/apple-app-site-association' "$E/_headers" || fail "_headers rule"; done
cmp "$P/_headers" "$G/_headers"
# App-link files, byte for byte.
cmp "$P/.well-known/assetlinks.json" "$OWNER/web-deploy/well-known/assetlinks.json"
cmp "$P/.well-known/apple-app-site-association" "$OWNER/web-deploy/well-known/apple-app-site-association"
cmp "$G/.well-known/assetlinks.json" "$OWNER/web-deploy-gabe/well-known/assetlinks.json"
cmp "$G/.well-known/apple-app-site-association" "$OWNER/web-deploy-gabe/well-known/apple-app-site-association"
# Gabe's app download.
cmp "$G/app/SWEATSHOP.apk" "$OWNER/web-deploy-gabe/app-download/SWEATSHOP.apk"
APK_SHA=$(shasum -a 256 "$G/app/SWEATSHOP.apk" | cut -c1-64)
[[ -z $APK_SHA_PREFIX || $APK_SHA == "$APK_SHA_PREFIX"* ]] || fail "APK sha256 $APK_SHA does not start $APK_SHA_PREFIX"
echo "APK sha256 $APK_SHA"

echo "== 5. Edition differences"
ALLOWED='^(b19/edition\.mjs|b19/printer-door\.mjs|index\.html|app/manifest\.webmanifest|app/[^/]+\.png|app/SWEATSHOP\.apk|app/android\.html|gabe-jobs(/.*)?|b19/live-adapter\.mjs|thumbs/graboid-keyhole-r2\.png|wyze/wyze-bulbcam-live\.mjs|gabe-data/[^/]+\.json)$'
DIFFS=$( (cd "$P" && find . -type f | sed 's|^\./||'; cd "$G" && find . -type f | sed 's|^\./||') | sort -u | while read -r f; do
  if [[ ! -f $P/$f || ! -f $G/$f ]] || ! cmp -s "$P/$f" "$G/$f"; then echo "$f"; fi; done)
OTHER=$(echo "$DIFFS" | grep -Ev "$ALLOWED" || true)
echo "$DIFFS" | sed 's/^/  differs: /'
if [[ -n $OTHER ]]; then
  echo "Other differences (outside the allowed list):"; echo "$OTHER" | sed 's/^/  /'
  echo "$OTHER" | grep -qv '^\.well-known/' && fail "unexpected edition differences"
  echo "  (.well-known files are each edition's own app IDs, byte-checked against the owner tree above)"
fi
diff -q "$OUT/practice/wrangler.jsonc" "$OWNER/web-deploy/wrangler.jsonc" && diff -q "$OUT/gabe/wrangler.jsonc" "$OWNER/web-deploy-gabe/wrangler.jsonc" && echo "wrangler.jsonc match the owner tree"

# Employee edition (21 Dec 2026, Claude orders-labels; orchestrator 3 relaying Anthony: the employee app has the printer
# cameras, practice prints and the current orders, and no security cameras at all). Its own pack from a copy of the site.
echo "== 6. Employee edition"
if [[ -d $OWNER/web-deploy-employee ]]; then bash "$HERE/employee/build-employee.sh" "$SITE" "$OWNER" "$OUT" "$TOOLS"
else echo "no web-deploy-employee/ in $OWNER: employee edition skipped"; fi

if [[ ${KEEP:-0} != 1 ]]; then rm -rf "$OUT/src" "$OUT/twin" "$OUT/build"; fi
echo "DONE. Deploy-ready folders (not deployed): $OUT/practice  $OUT/gabe$([[ -d $OUT/employee ]] && echo "  $OUT/employee")"
