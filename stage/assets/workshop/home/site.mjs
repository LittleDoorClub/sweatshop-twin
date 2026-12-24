// Which floor the app shows: the shop (default) or Gabe's home print farm (21 Dec 2026).
// Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3): the home print farm is part of Gabe's app, with a switch at the
// top to go between it and the shop; for now only his practice app (sweatshop-twin) and Gabe's version (sweatshop-gabe-b19)
// get it, and it stays hidden from any employee view.
// Anthony, 21 Dec 2026 ~1:25 AM (summary, relayed by orchestrator 3): the home room is behind the sign-in, using the Gmail
// sign-in each person already has in their app, never a second sign-in; Gabe signed in to his app, Anthony signed in to
// his, and it should be there. So the switch and the room need MEMBERS, the app's existing sign-in check (b19/members.mjs;
// always true in Gabe's version, which is all behind his sign-in). Signed out, the app is the shop only: no switch, and the
// room's own file (home/home-room.mjs: its layout, printers, pictures and words) is never asked for.
// The choice rides in the address (?site=home), so a reload, a shared link and the Back button keep it. The same app opens
// with the home room and the home printers in place of the shop's; every screen, card, Slice and send path is the shop's own.
import * as THREE from 'three';
import {EDITION} from '../b19/edition.mjs';
import {MEMBERS} from '../b19/members.mjs';
import {PRINTER_PARTS} from '../printers.mjs';
import {rev5Extras} from '../codex-rev5.mjs'; // Codex room revision 5 wall pieces for the home room, signed in only (21 Dec 2026)

export const HOME_ALLOWED = (EDITION === 'practice' || EDITION === 'gabe') && MEMBERS;
const requested = new URLSearchParams(globalThis.location?.search ?? '').get('site');
const asked = requested === 'home';

// The room's file is signed-in only. Packed, it takes three.js and printers.mjs from the app (pack.mjs), so the room is
// drawn with the app's one three.js. If it can't load (for example the sign-in ran out), the app opens on the shop.
async function loadRoom() {
  globalThis.__b19Shared = {THREE, PRINTER_PARTS, rev5Home: root => rev5Extras('cx5-home', root)};
  try { return await import('./home-room.mjs'); }
  catch (error) { console.warn('Home room not loaded; showing the shop:', error?.message); return null; }
}
// {HOME_MACHINES, HOME_SHELL, buildHomeRoom, HOME_TEXT, WALK, pictureURL} on the home floor, else null.
export const ROOM = HOME_ALLOWED && asked ? await loadRoom() : null;
export const SITE = ROOM ? 'home' : requested === 'paint' ? 'paint' : 'shop';
export const IS_HOME = SITE === 'home';
export const IS_PAINT = SITE === 'paint';
// Asked for the home floor but not shown it (signed out, or the room didn't load): the address drops ?site=home.
if (asked && !ROOM && globalThis.history?.replaceState) {
  const url = new URL(location.href); url.searchParams.delete('site'); history.replaceState(history.state, '', url.href);
}

// Opens the other floor in the same app. hash: the screen to land on (for example '#printers'); kept when left out.
export function switchSite(next, hash) {
  if (!['shop', 'home', 'paint'].includes(next) || next === SITE || (next === 'home' && !HOME_ALLOWED)) return false;
  const url = new URL(location.href);
  if (next === 'shop') url.searchParams.delete('site'); else url.searchParams.set('site', next);
  if (hash !== undefined) url.hash = hash;
  location.assign(url.href);
  return true;
}
