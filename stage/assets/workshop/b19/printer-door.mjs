// Gabe's printer door: where his build reads printer cameras and status (Gabe's build only, like live-adapter.mjs;
// the public practice edition never contains this file). 20 Dec 2026, Claude (printer-cams-slicing session).
// Gabe's side texted on 20 Dec 2026 (~3:35 PM, relayed by orchestrator 3): point printer, status and camera reads at
// this address; it is on Gabe's Tailscale network only, so the phone or computer needs Tailscale turned on.
// Read only: the app only ever GETs printers, status and cam/<name> here. Nothing starts, stops or queues a print.
// Since 21 Dec 2026 the app reads pictures and status from its own /door/print route first (a private tunnel, no
// Tailscale needed); this address is the fallback for those, and where Gabe's Send to printer goes.
export const DOOR_BASE = 'https://gabe.tail97408d.ts.net/print';

// The door's own printer list as read from GET /print/printers on 20 Dec 2026 ~4 PM (names, families and sites only).
// Used while the door does not yet send the cross-origin header that lets the app read its JSON; once it does,
// the live list replaces this one. site: 'Sweatshop' = the shop in the twin, 'Home' = Gabe's house.
export const DOOR_PRINTERS = [
  {name: 'Vampire', family: 'A1', site: 'Sweatshop'}, {name: 'Werewolf', family: 'A1', site: 'Sweatshop'},
  {name: 'Bones', family: 'A1', site: 'Sweatshop'}, {name: 'Hawk', family: 'A1', site: 'Sweatshop'},
  {name: 'Titan-1', family: 'A2L', site: 'Sweatshop'}, {name: 'Titan-2', family: 'A2L', site: 'Sweatshop'},
  {name: 'Godzilla-2', family: 'GIGA', site: 'Sweatshop'},
  {name: 'Terminator', family: 'A1', site: 'Home'}, {name: 'Caveman', family: 'A1', site: 'Home'},
  {name: 'James', family: 'A1', site: 'Home'}, {name: 'Godzilla-1', family: 'GIGA', site: 'Home'},
  {name: 'H2D', family: 'H2D', site: 'Home'}, {name: 'Shadow X1C', family: 'X1C', site: 'Home'},
  {name: 'Godzilla-3', family: 'GIGA', site: 'Home'}, {name: 'Titan-3', family: 'A2L', site: 'Home'},
  {name: 'Titan-4', family: 'A2L', site: 'Sweatshop'},
];

// Where a printer really is, when the door's own data says otherwise. The door lists Titan-4 at "Medusa"; Gabe answered
// on 20 Dec 2026 (~5:10 PM, Cozy/2026-12-20_GABE-ANSWERS.md, relayed by orchestrator 3) that Titan-4 is in the shop.
// Applied to the door's live list too. Remove a line once the door's own data agrees.
export const SITE_FIXES = {'Titan-4': 'Sweatshop'};
