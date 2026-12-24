#!/bin/bash
set -eu
mkdir -p build/tests build/stage/assets
cp prepare.py build/tests/
cp -R "$1" build/stage/assets/workshop
for n in gabe-jobs b19/live-adapter.mjs thumbs/graboid-keyhole-r2.png; do cp -R "$U/stage/assets/workshop/$n" "build/stage/assets/workshop/$n";done
python3 build/tests/prepare.py practice practice "$S" 
node --check practice/public-worker.mjs 
python3 build/tests/prepare.py gabe gabe "$S" 
node --check gabe/gabe-worker.mjs 
diff -qr practice/workshop/static gabe/workshop/static 
cmp practice/workshop/index.html gabe/workshop/index.html
echo "Matching interface files and syntax OK"
