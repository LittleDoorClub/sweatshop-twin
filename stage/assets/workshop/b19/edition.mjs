// Which copy of the shop this is. Both copies use the same screens and controls
// (Anthony, 18 Dec 2026: "I do not ever want my version to be a whole different user interface than Gabe's version").
//   'practice' = Anthony's practice twin (public link), every printer simulated.
//   'gabe'     = Gabe's login-only copy: Gabe's own sliced jobs as practice prints, plus the shop link
//                (b19/live-adapter.mjs), which says "not connected to the shop yet" until a shop bridge exists.
// The Gabe site build rewrites the two lines marked SITE below (web-deploy-gabe/README.md).
// On this Mac's dev server, add ?edition=gabe to the address to preview Gabe's copy.
let edition = 'practice'; // SITE: edition
export const BRIDGE_URL = ''; // SITE: the shop bridge's secure WebSocket address, once the bridge exists

const host = globalThis.location?.hostname ?? '';
if (/^(127\.0\.0\.1|localhost)$/.test(host)) edition = new URLSearchParams(globalThis.location.search).get('edition') ?? edition;
export const EDITION = edition;
export const IS_GABE = edition === 'gabe';
export const HAS_LIVE_CONTROLS = IS_GABE || (edition === 'practice' &&
  host === 'sweatshop-twin.littledoorclub.workers.dev');
// Gabe's printer door (cameras and status, read only): his build and the coming employee build only. The door's
// address lives in b19/printer-door.mjs, a Gabe-only file the public practice edition never contains
// (orchestrator 3 relaying Anthony, 20 Dec 2026: printer cameras live in the app, never on the public practice site).
export const HAS_PRINTER_DOOR = edition === 'gabe' || edition === 'employee';
// Gabe's sliced Graboid practice print also runs on Anthony's private claude.ai link
// (Anthony, 19 Dec 2026: "yes add the Graboid print to my claude.ai link"). It stays off the public practice
// site (workers.dev) so Gabe's print file isn't public. Local preview: ?edition=gabe as before.
const privateLink = host !== '' && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(host) && !/(workers|pages)\.dev$/.test(host);
export const HAS_GABE_JOBS = IS_GABE || privateLink;
