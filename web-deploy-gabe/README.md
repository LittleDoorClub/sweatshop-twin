# Gabe's sign-in link (Build 19, Gabe's version)

Link (sign-in required): https://sweatshop-gabe-b19.littledoorclub.workers.dev/
Made 19 Dec 2026 (task from Anthony's main SWEATSHOP session).
It has the same screens and controls as the public practice link. Anthony, 18 Dec 2026, from `b19/edition.mjs`: "I do not ever want my version to be a whole different user interface than Gabe's version".
It adds these on top:
- Gabe's own practice print on Hawk, Werewolf and Vampire: Graboid Backing Keyhole R2, from his gcode, in `gabe-jobs/`.
- A chip at the top: "Gabe's shop · not connected to the shop yet". When the shop bridge exists, put its address in `BRIDGE_URL` (in `b19/edition.mjs`). The chip then connects through `b19/live-adapter.mjs`.

## Who can open it
- Cloudflare Access sign-in, reusable policy **"Gabe and Anthony only"**, the same list Gabe's Build 11 link uses: gabrieljtao@gmail.com, cozyafllc@gmail.com, mommylovesanthony0311@gmail.com, littledoorclub@gmail.com.
- The Worker (`gabe-worker.mjs`) checks the Access sign-in token a second time: right issuer, right app key (`ACCESS_AUDIENCE`), an email on `ALLOWED_EMAILS`, and a valid signature. It refuses (403) if anything is missing.
- Sign-in today: emailed one-time code. Google sign-in needs a Google OAuth client from Anthony (see the OPEN_REQUESTS item). Once it is added in Cloudflare (Zero Trust → Integrations → Identity providers → Google), it appears on the same sign-in page; nothing here changes.
- Google login key (19 Dec 2026, Claude): Google Cloud project `sweatshop-sign-in` ("SWEATSHOP sign-in", Anthony's account), sign-in screen "SWEATSHOP" in Testing mode with exactly the 4 allowed emails as test users, web client "Cloudflare Access - SWEATSHOP" with redirect `https://still-haze-d53e.cloudflareaccess.com/cdn-cgi/access/callback`. Anthony pastes the Client ID and secret into Cloudflare himself; the secret is not saved in any file. Checked 19 Dec 2026: Anthony saved the Google provider in Cloudflare; Gabe's sign-in page now shows a Google button next to the emailed code, and Google accepts the key (goes to Google's sign-in, no error). Who can get in is unchanged (same 4 emails).
- Tested 19 Dec 2026: signed-out visits to `/`, `/b19/edition.mjs` and `/gabe-jobs/…json` all go to the sign-in page (302). A forged token header is refused too.

## Host
- Cloudflare Worker **`sweatshop-gabe-b19`** on Anthony's personal Cloudflare account (e82a7be249d119d2a1f54fce432538c5).
- ⚠️ The Worker name `sweatshop-gabe` is a different site: Gabe's protected Build 11 review link. It comes from Codex's folder `2026-12-18_codex_sweatshop-workflow-sync/checkpoints/10-operator-twin/web-release/`. This task's brief (19 Dec 2026) says Gabe's protected Build 11 stays untouched.
- What happened on 19 Dec 2026:
  - A first deploy of this folder used that name by mistake.
  - It was rolled back to Build 11's own version (db844367) within a minute.
  - During that minute everyone got "sign-in required"; nothing of Build 19 was shown.
  - Left over: that deploy also turned on Workers Logs for `sweatshop-gabe`, which Build 11's config has off. A rollback doesn't reset that setting. The next normal redeploy of Build 11 from Codex's folder turns it off again.
  - Fact to know before touching it: the dashboard's Deploy button on `sweatshop-gabe` pushes the newest uploaded version, which is this Build 19 copy, not Build 11.

## Redeploy after changes
```bash
./build-gabe-site.sh /private/tmp/<scratch>/web-gabe --deploy
```
The script:
1. copies `stage/assets/workshop/`, leaving out `*.orig` and `.DS_Store`;
2. switches `b19/edition.mjs` to `'gabe'`;
3. adds this folder's `gabe-worker.mjs` and `wrangler.jsonc`;
4. deploys with wrangler as `sweatshop-gabe-b19`.

The Access app key in `wrangler.jsonc` is the AUD tag of the Access app Cloudflare made for this Worker. It is an identifier, not a secret.

- 19 Dec 2026: app-link files. `build-gabe-site.sh` copies `well-known/*` into the site's `.well-known/`; `gabe-worker.mjs` serves just those two files without sign-in, matching the Access bypass app for `/.well-known/*` (Anthony's yes, 19 Dec 2026).

## SkyView 1 live camera (19 Dec 2026, Wyze session)
- `gabe-worker.mjs` serves `/cam/*` (after the normal sign-in check) through the Workers VPC binding `CAM` in `wrangler.jsonc`; `/cam/login?back=/` returns to the twin and reopens SkyView 1. Same code path as the public practice twin (`web-deploy/public-worker.mjs`).
