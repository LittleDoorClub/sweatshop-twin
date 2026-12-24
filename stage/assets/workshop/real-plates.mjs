// Every printer in the twin runs the plates Gabe really prints on it, the same in both editions.
// Made by tools/make-plates-data.py (2026-12-20_claude_sweatshop-real-printer-files) from Gabe's own files
// (Maya Sweatshop Drive clone, 19 Dec 2026) and Whale's answers of 20 Dec 2026. First plate = the printer's default job.
// Shop printers only: Godzilla-1 is at Gabe's house (Anthony, 20 Dec 2026) and the home printers (Gabe's 17 Dec sheet:
// Caveman, H2D, James, Terminator) are not in the twin; their files are not on shop printers. No printer is ever contacted.
// Signed in (b19/members.mjs): the list is read from real-jobs/plates.json, which the public Worker serves only to
// signed-in people (Anthony, 20 Dec 2026: "i do not want them to be publicly available but i want them to be available
// to anyone who signed in"). Signed out: one made-up practice plate on every printer (practice-jobs/), nothing of Gabe's.
import {HAS_GABE_JOBS} from './b19/edition.mjs';
import {MEMBERS} from './b19/members.mjs';
import {ROOM} from './home/site.mjs'; // HOME FARM (21 Dec 2026); HOME SIGN-IN: the home printers, signed in only
const PRACTICE_PLATE = {"key": "practice-coasters-x4", "folder": "practice-jobs", "title": "Practice coasters", "count": 4, "material": "PLA", "seconds": 1690, "grams": 21.41, "file": "Practice coasters x4.gcode", "status": "PRACTICE", "profileNote": "Made-up practice plate (not a shop product) · sign in for Gabe's real plates", "dataSHA256": "770c2bacdeda3518e80be0acb0212f62f422f8fe2d30de2c68d99251ff409195", "practice": true};
const PRACTICE = Object.fromEntries(["godzilla-2", "titan-1", "titan-2", "titan-4", "bones", "hawk", "werewolf", "vampire"].map(id => [id, [PRACTICE_PLATE]]));
async function membersPlates() {
  try {
    const reply = await fetch(new URL('./real-jobs/plates.json', import.meta.url), {cache: 'no-cache'});
    if (!reply.ok) throw new Error('status ' + reply.status);
    return await reply.json();
  } catch (error) { console.warn('Real plates not loaded; showing the practice plate:', error.message); return null; }
}
const ALL_PLATES = (MEMBERS && await membersPlates()) || PRACTICE;
// HOME FARM (21 Dec 2026): Gabe's home printers have no files in the twin, so each runs the made-up practice plate
// (nothing of Gabe's or of any customer) until its own plates are added.
for (const {id} of ROOM?.HOME_MACHINES ?? []) if (!ALL_PLATES[id]?.length) ALL_PLATES[id] = [PRACTICE_PLATE];
// Titan-4 (Gabe, 20 Dec 2026: in the shop) has no files of its own yet. Gabe, 20 Dec 2026 (item 14): every A2L has a 0.8 nozzle
// and prints on its textured PEI plate, so it runs the same A2L plates as Titan-1 until its own are added to plates.json.
if (!ALL_PLATES['titan-4'] && ALL_PLATES['titan-1']) ALL_PLATES['titan-4'] = ALL_PLATES['titan-1'];
// Gabe's sliced keyhole backing R2 runs only in Gabe's copy and on the private claude.ai link, as before
// (Anthony, 19 Dec 2026, summary: run the latest Graboid as practice prints in Gabe's version, not ours).
export const REAL_PLATES = Object.freeze(Object.fromEntries(Object.entries(ALL_PLATES)
  .map(([id, list]) => [id, Object.freeze(list.filter(plate => !plate.gabeOnly || HAS_GABE_JOBS).map(plate => Object.freeze(plate)))])));
export const REAL_PLATE_KEYS = Object.freeze([...new Set(Object.values(REAL_PLATES).flat().map(plate => plate.key))]);
export const realPlatesFor = id => REAL_PLATES[id] ?? [];
