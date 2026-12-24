#!/bin/zsh
# Builds Gabe's copy of the site into a scratch folder and deploys it. Usage: ./build-gabe-site.sh <scratch folder> [--deploy]
set -e
HERE=${0:A:h}; SRC=$HERE/../stage/assets/workshop; OUT=${1:?scratch folder}
rm -rf "$OUT"; mkdir -p "$OUT"
rsync -a --exclude '*.orig' --exclude '.DS_Store' "$SRC/" "$OUT/workshop/"
cp "$HERE/wrangler.jsonc" "$HERE/gabe-worker.mjs" "$HERE/ask-gabe-handler.mjs" "$HERE/prompt-bundle.mjs" "$HERE/live-prompt.mjs" "$HERE/shop-summary.mjs" "$HERE/orders-live-handler.mjs" "$HERE/print-requests-route.mjs" "$HERE/print-requests-store.mjs" "$OUT/"
# App-link files for the Android/iPhone apps (19 Dec 2026), served without sign-in by gabe-worker.mjs.
mkdir -p "$OUT/workshop/.well-known" && cp "$HERE"/well-known/* "$OUT/workshop/.well-known/"
# Gabe's Android app download (Anthony, 19 Dec 2026, relayed: send Gabe the real installed app). Behind sign-in, Gabe's site only.
cp "$HERE/app-download/SWEATSHOP.apk" "$HERE/app-download/android.html" "$OUT/workshop/app/"
# App names and icons (Anthony, 19 Dec 2026, summary: rename so nobody mixes them up). Gabe's real-printer app is
# "LIVE Printers" (red ring + caution sign); the practice site keeps "Cozy Twin" (blue SIM badge) from stage.
cp "$HERE"/app-icons/*.png "$OUT/workshop/app/"
sed -i '' 's/"name": "Cozy Twin"/"name": "LIVE Printers"/; s/"short_name": "Cozy Twin"/"short_name": "LIVE Printers"/' "$OUT/workshop/app/manifest.webmanifest"
sed -i '' 's/<meta name="apple-mobile-web-app-title" content="Cozy Twin">/<meta name="apple-mobile-web-app-title" content="LIVE Printers">/' "$OUT/workshop/index.html"
grep -q '"short_name": "LIVE Printers"' "$OUT/workshop/app/manifest.webmanifest" && grep -q 'content="LIVE Printers"' "$OUT/workshop/index.html" || { echo "app name switch failed"; exit 1; }
# Gabe's edition (b19/edition.mjs, lines marked SITE)
sed -i '' "s/^let edition = 'practice'; \/\/ SITE: edition/let edition = 'gabe'; \/\/ SITE: edition/" "$OUT/workshop/b19/edition.mjs"
grep -q "^let edition = 'gabe';" "$OUT/workshop/b19/edition.mjs" || { echo "edition switch failed"; exit 1; }
if [[ "$2" == "--deploy" ]]; then cd "$OUT" && CLOUDFLARE_ACCOUNT_ID=e82a7be249d119d2a1f54fce432538c5 npx wrangler deploy; fi
