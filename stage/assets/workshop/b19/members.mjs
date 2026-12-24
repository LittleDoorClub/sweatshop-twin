// Is this visitor signed in, so the twin may load Gabe's models and real print plates (b19/members-files.mjs)?
// Anthony, 20 Dec 2026: "i want me gabe the employees to all have those models i mean i do not want them to be
// publicly available but i want them to be available to anyone who signed in".
// The sign-in is the existing one (the live camera's Cloudflare sign-in, /cam/login): the public Worker reads the
// same token at /api/me and answers {signedIn} with status 200 either way, so a signed-out visit logs no error.
//   Gabe's copy (edition 'gabe'): the whole site is behind sign-in, so yes, no question asked.
//   Public practice link (workers.dev / pages.dev): ask /api/me. Signed out: stand-in shapes and practice plates.
//   Local preview (127.0.0.1 / localhost): yes, as before. ?members=0 previews the signed-out twin;
//     ?members=check asks /api/me like the public link (tests run the real Worker this way).
//   Anthony's private claude.ai copy: same as its Gabe-jobs rule (b19/edition.mjs HAS_GABE_JOBS).
// If the public Worker ever gets its own domain, add it to publicSite below.
import {IS_GABE, HAS_GABE_JOBS} from './edition.mjs';

const host = globalThis.location?.hostname ?? '';
const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(host);
const publicSite = /(^|\.)(workers|pages)\.dev$/.test(host);

async function askWorker() {
  try {
    const reply = await fetch('/api/me', {credentials: 'same-origin', cache: 'no-store', redirect: 'manual', headers: {Accept: 'application/json'}});
    if (!reply.ok) return false;
    return (await reply.json())?.signedIn === true;
  } catch { return false; }
}

async function check() {
  if (IS_GABE) return true;
  if (local) {
    const mode = new URLSearchParams(globalThis.location.search).get('members');
    if (mode === 'check') return askWorker();
    return mode !== '0';
  }
  if (publicSite) return askWorker();
  return HAS_GABE_JOBS;
}

export const MEMBERS = await check();
if (globalThis.document) document.documentElement.dataset.members = MEMBERS ? 'yes' : 'no';
