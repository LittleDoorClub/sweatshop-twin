// Gabe's printer door for signed-in members of the public app (21 Dec 2026, Claude, member-tailscale kit; orchestrator 4,
// ~3:30 AM, relaying Maya, Gabe's AI: the app should read the door directly). Read only: pictures and status.
// On this Mac's dev server this file is simply printer-door.mjs again. Packed, pack.mjs writes the door's address and
// printer list into static/m/member-door-<hash>.mjs instead (static/m/ is served only to signed-in people), the bundle
// loads that file, and this file is left out; the public bundle never holds the address.
// Only printer-cams/door-link.mjs loads it, and only for a signed-in member (MEMBER_DOOR there).
export {DOOR_BASE, DOOR_PRINTERS, SITE_FIXES} from './printer-door.mjs';
