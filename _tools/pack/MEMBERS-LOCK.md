# Members-only lock in the pack (20 Dec 2026, Claude real-printer-files session)
Anthony, 20 Dec 2026 (relayed by the SWEATSHOP orchestrator): "i do not want them to be publicly available but i want
them to be available to anyone who signed in" (Gabe's models and the real print plates).

- `tools/pack.mjs` is lock-aware: models listed by the site's `b19/members-files.mjs` are packed into `static/m/`
  (the public Worker serves those only to signed-in people) and listed in `<out>/twin.members.txt`.
- `build-packed-editions.sh` always copies this folder's `tools/pack.mjs` into `$TOOLS` before packing, and fails the
  build if the pack is not lock-aware. Old pack.mjs and build script: `../../_backups/2026-12-20_before-members-gate-merge/_tools/pack/`.
- Lock tests (copy them into your TOOLS folder, which has node_modules):
  `node gate-serve.mjs <out>/practice 9295 &` (real public Worker + a test sign-in key, local only), then
  `node test-members-gate.mjs <out>/practice http://127.0.0.1:9295/ <out>/twin.members.txt` (every file),
  `node test-members-browser.mjs <TOOLS>/node_modules/playwright/index.mjs http://127.0.0.1:9295/ <shots> <out>/practice/workshop out|in`.
- Details: `3D-Builds/2026-12-20_claude_sweatshop-real-printer-files/members-gate/README.md`.
