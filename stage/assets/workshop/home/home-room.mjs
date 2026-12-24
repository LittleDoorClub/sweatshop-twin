// Gabe's home print room, signed-in only (21 Dec 2026). Everything that shows the room itself is reached through this one
// file: its printers (home-machines.mjs), the scanned room and its shelves (home-scene.mjs), the words on screen and the
// printers' pictures (pictures/). home/site.mjs loads it only when the person is signed in and opened the home floor.
// Anthony, 21 Dec 2026 ~1:25 AM (summary, relayed by orchestrator 3): the home room is behind the sign-in each person
// already has in their app, never a second sign-in.
// Packed (pack.mjs): this file and what it imports become one file in static/m/, which the public Worker serves only to
// signed-in people; the pictures stay in home/pictures/, also signed-in only (b19/members-files.mjs). three.js and
// printers.mjs are not packed into it: it uses the app's own (globalThis.__b19Shared, set by home/site.mjs).
export {HOME_MACHINES} from './home-machines.mjs';
export {HOME_SHELL, buildHomeRoom} from './home-scene.mjs';

// Words the shared screens show on the home floor.
export const HOME_TEXT = {opening: 'Opening Gabe\'s home print farm…', tab: 'Home farm', summary: 'At Gabe\'s house · tap one to run it'};

// Walk mode (shop.mjs): the start point just inside the room's door, and the point the view faces (room frame, metres).
export const WALK = {start: [1.97, -.55], look: [2.9, -2.6]};

// Each home printer's picture (Printers list and Device page), by printer id.
export const pictureURL = id => new URL('./pictures/' + id + '.webp', import.meta.url);
