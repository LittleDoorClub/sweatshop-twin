# SWEATSHOP twin (Build 19)

[Open the apps and see the sign-in steps →](START-HERE.md)

Phone-first 3D digital twin of the Cozy AF print shop: the 3D shop, printer cameras and status, slicing, Ask Gabe, assembly guide, print requests.

- `stage/assets/workshop/` — the app itself (Three.js, plain ES modules).
- `web-deploy/` — the practice Worker (`sweatshop-twin`).
- `web-deploy-gabe/` — Gabe's signed-in Worker (`sweatshop-gabe-b19`, behind Cloudflare Access).
- `_tools/pack/` — packs the shared workshop into the three editions and runs the access checks.
- `web-deploy/README.md` — the deploy log: every change, its backup and its version ids.
- `web-deploy-employee/` — the Cozy Crew Worker.

See [Start here](START-HERE.md) for app links, sign-in and the source release.
