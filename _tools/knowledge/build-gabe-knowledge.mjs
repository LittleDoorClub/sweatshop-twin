// build-gabe-knowledge.mjs: builds web-deploy-gabe/gabe-knowledge.mjs, the members-only shop knowledge pack that
// Virtual Gabe answers from on Gabe's site (20 Dec 2026, Claude side session vgabe-preview).
//
// Usage: node build-gabe-knowledge.mjs <Build 19 root> <out file>
//   e.g. node build-gabe-knowledge.mjs ~/AI-Projects/AI-Workspace/3D-Builds/2026-12-18_claude_sweatshop-build19-tappable \
//          <root>/web-deploy-gabe/gabe-knowledge.mjs
// Reads (never writes) these sources:
//   ~/AI-Projects/Cozy/REAL-PRINTER-PLATES-2026-12-20.json   each shop printer's real plates (Gabe's files + Whale)
//   <root>/stage/assets/workshop/assembly-guide/kits.mjs        each product's parts (Gabe's 19 Dec files)
//   The CURATED text below, copied from: Cozy/WHALE-TO-GABE.md (Whale and Maya answers), Cozy/GABE-PHONE-LIST.md
//   (Answered + still-open questions), Cozy/SWEATSHOP_REQUIRED_READIN.md (section 5 printers),
//   3D-Builds/2026-12-20_claude_sweatshop-slicing-optimizer/REPORT.md (slicing pilot), and the assembly guide's
//   8 steps (assembly-guide/guide.mjs, FRAMED), and Cozy/2026-12-20_GABE-ANSWERS.md (Gabe's own answers from his
//   question page, about 5:10 PM 20 Dec 2026; added by vgabe-preview the same evening; his password, printer codes,
//   addresses, emails and links are left out), and Gabe's Master Atlas (made by his agent Nyx, 20 Dec 2026 3:18 PM; a
//   Mac-only file, see Cozy/gabe-atlas/README.md): printer names, families, nozzles, sites, holds and his sending rules
//   only. Its codes, addresses, IDs and live states are not copied. Edit CURATED when Gabe answers something, then rebuild.
// The pack goes only into Gabe's Worker (gabe-worker.mjs imports it). It is never copied into web-deploy/ (the
// public practice site), and the build stops if the text holds an address, email, code, key, price or Drive id.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const [root, outFile] = process.argv.slice(2);
if (!root || !outFile) { console.error('usage: node build-gabe-knowledge.mjs <Build 19 root> <out file>'); process.exit(2); }
const COZY = process.env.COZY_DIR || path.join(os.homedir(), 'AI-Projects/Cozy');
const plates = JSON.parse(fs.readFileSync(path.join(COZY, 'REAL-PRINTER-PLATES-2026-12-20.json'), 'utf8'));
const {KITS} = await import(pathToFileURL(path.join(root, 'stage/assets/workshop/assembly-guide/kits.mjs')).href);

const hm = (s) => { if (!Number.isFinite(s)) return 'time not in the file'; const m = Math.round(s / 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const g = (x) => (Number.isFinite(x) ? `${Math.round(x)} g` : 'grams not in the file');
const SURE = {
  'CONFIRMED': 'confirmed',
  'CONFIRMED FILE': 'confirmed file',
  'CONFIRMED (VERIFIED EXAMPLE)': 'verified example',
  "IN THIS PRINTER'S HISTORY": "in this printer's history",
  'FILE NAMED FOR THIS PRINTER': 'file named for this printer',
  'FILE NAMED FOR THIS PRINTER, UNVERIFIED': 'file named for this printer, NOT CONFIRMED it runs here',
  'FILE CONFIRMED, PRINTER UNCLEAR': 'file confirmed, NOT CONFIRMED which printer',
  'FILE FOUND, PRINTER UNCLEAR': 'file found, NOT CONFIRMED which printer',
  'OLDER FILE': 'older file',
};
const NOZZLE = {Vampire: 'Bambu Lab A1, 0.6 mm', Werewolf: 'Bambu Lab A1, 0.6 mm', Bones: 'Bambu Lab A1, 0.6 mm; ON HOLD for a physical fault', Hawk: 'Bambu Lab A1, 0.6 mm',
  'Titan-1': 'Bambu Lab A2L, 0.8 mm, AMS Lite', 'Titan-2': 'Bambu Lab A2L, 0.8 mm, AMS Lite', 'Godzilla-2': 'ELEGOO OrangeStorm Giga (E4), 1.0 mm, its heads print copies of the same part at once'};
const ORDER = ['Vampire', 'Titan-1', 'Werewolf', 'Titan-2', 'Bones', 'Hawk', 'Godzilla-2'];

// Plate notes that Gabe has since answered (2026-12-20_GABE-ANSWERS.md): the newer wording replaces the older note.
const UNCLEAR_NOW = [
  [/Four halves with both heads/i, 'Gabe confirmed on 20 Dec 2026 that Godzilla-2 prints lamp halves with both heads, 4 on the bed (his IMG_2714 photo shows 4).'],
  [/usual machine and batch size/i, 'Gabe, 20 Dec 2026: the Titans with an AMS print Graboid frames. The usual number per plate is still NOT CONFIRMED.'],
];
function plateLine(pl) {
  const bits = [`${pl.title} · ${pl.count} per plate`, pl.material, `${hm(pl.seconds)} per plate`, g(pl.grams)];
  const sure = SURE[pl.status] || (pl.status ? pl.status.toLowerCase() : '');
  let line = bits.filter(Boolean).join(' · ') + (sure ? ` · ${sure}` : '');
  const now = pl.unclear && UNCLEAR_NOW.find(([r]) => r.test(pl.unclear));
  if (pl.unclear) line += `. ${now ? now[1] : pl.unclear.replace(/\s+/g, ' ').trim()}`;
  return line;
}
const floor = [...plates.shopFloor].sort((a, b) => ORDER.indexOf(a.printer) - ORDER.indexOf(b.printer));
const printerLines = floor.map((p) => `${p.printer} (${NOZZLE[p.printer] || p.kind}):\n${p.plates.map((pl) => `  ${plateLine(pl)}`).join('\n')}`).join('\n');
const offsite = plates.offSite.map((p) => {
  const pls = (p.plates || []).map((pl) => `${pl.title} ×${pl.count} (${hm(pl.seconds)}, ${g(pl.grams)})`).join('; ');
  return `${p.printer}: ${p.kind}. Not in the shop (Gabe's house).${pls ? ` Its files: ${pls}.` : ''}`;
}).join('\n');
const unnamed = plates.otherFilesNoPrinterNamed.map((pl) => `${pl.title} ×${pl.count} · ${hm(pl.seconds)} · ${g(pl.grams)}. ${pl.note || ''}`.trim()).join('\n');
// Items Gabe has since answered (2026-12-20_GABE-ANSWERS.md); their answers are in CURATED.
const ANSWERED = [/Godzilla-2 lamp halves with both heads/i, /Which Titan usually prints frames/i];
const unknownPlates = plates.stillUnknown.filter((s) => !ANSWERED.some((r) => r.test(s))).map((s) => `NOT CONFIRMED: ${s}`).join('\n');

const PRINTERS = `PRINTERS AND THEIR REAL PLATES [Gabe's own print files in his Drive + Whale, 20 Dec 2026]
Each plate: name · pieces per plate · material · slicer time for the whole plate · filament for the whole plate · how sure.
These are saved layouts and printer history, not fixed rules. Whale: "use these as saved layouts. I couldn't verify fixed assignments or daily output."
The first plate listed for each printer is the one it is best known for.
${printerLines}
Titan-4: in the shop too (Gabe, 20 Dec 2026). No plate files for it yet; its camera in Print Line is being fixed.
Off-site printers:
Titan-3: at Gabe's house (Gabe, 20 Dec 2026). A Titan with an AMS; it prints Graboid frames.
Shadow X1C (Bambu Lab X1C, 0.4 mm) and Godzilla-3 (ELEGOO OrangeStorm Giga, 1.0 mm): at Gabe's house. [Gabe's Master Atlas]
${offsite}
Files that name no printer:
${unnamed}
${unknownPlates}`;

// Hand-copied facts. Every line keeps its source in [brackets]. Change only from a newer source, then rebuild.
const CURATED = `HOW TO USE THIS ADDENDUM
1. Answer shop questions from this addendum and the Gabe Brain first. It is newer than the Drive notes; if they disagree, give both.
   GABE'S OWN ANSWERS and GABE'S FLEET below are the newest source of all. Where the Gabe Brain (including its "Still Unanswered" list), Gabe's older video or a Drive note says something different, answer from GABE'S OWN ANSWERS and do not call that item unanswered.
2. Times and grams are the slicer estimates inside Gabe's own files, for the whole plate (divide by pieces for one piece). When asked how long something takes, give the time plainly, even when the file is a review file or on hold, then say separately whether it is cleared to print.
3. Anything marked NOT CONFIRMED: say "not confirmed by Gabe yet", give what IS known (saved files, examples), then one "Question for Gabe:" line. Never guess past that, and never fill it from the web.
4. The [brackets] are sources for you. You may say "Gabe's file", "Gabe's video", "Whale" or "Maya" (Gabe's AIs) when it helps. Never say "addendum" or "knowledge pack".

GABE'S OWN ANSWERS (Gabe tapped these on his question page, 20 Dec 2026 about 5:10 PM) [Gabe, 20 Dec 2026]
Slicing doctrine (Gabe's word: "That's doctrine."):
- Nozzles: every Godzilla (ELEGOO OrangeStorm Giga) has a 1.0 mm nozzle. Every A2L (the Titans) has a 0.8 mm nozzle. Every A1 (Vampire, Werewolf, Bones, Hawk) has a 0.6 mm nozzle.
- Bed plate: every printer prints on the plate that came with it, the textured PEI.
- Infill: either 5% lightning infill with 2 walls, 3 top layers and 3 bottom layers, or 5% gyroid.
- Supports: none unless needed. When needed, tree supports, which break off easily.
- Godzilla printers: the ELEGOO multi-head system prints duplicates. Every head prints a copy of the same part at the same time, for speed. Godzilla-2 does print lamp halves with both heads, 4 on the bed.
Printers:
- Graboid frames: all the Titans with an AMS print them. Right now that is Titan-1, Titan-2 and Titan-3. Gabe prefers the Titans with an AMS for the Graboid keepsake frame because it has a filament change in PLA. How many frames usually go on one plate: NOT CONFIRMED (Titan-2 printed 4 on one plate on 16 Dec 2026).
- Titan-4 is in the shop. Titan-3 is at Gabe's house.
- The printer cameras that show unavailable in Print Line (Bones, Shadow X1C, Godzilla-3, Titan-4) are being fixed.
- The Bambu printers' network setting: LAN Only, with Developer Mode on.
- Monitoring: the shop does not use the Bambu Handy app (Gabe: it doesn't work very well). They use OrcaSlicer, and Moonraker to watch the printers.
- OrcaSlicer: Gabe signs in with an OrcaSlicer account. Whether his printer and print settings are saved to that account: Gabe is not sure.
- Shipping-label printer: Gabe picked "Black Box (shop)" for where it is plugged in; it connects over the Sweatshop Wi-Fi.
- The Graboid keepsake has three print files: the main body, the backing and the frame.
Assembly of framed pieces:
- All the framed pieces go together the same way as the Graboid. Round frames use the same round backings, oval frames the same oval backings, and so on. Each piece's size is on its Shopify and Etsy listing.
- Felt: HelloWall self-adhesive felt on all the framed backings.
- The hole in the middle of the felt: cut with a razor, by hand.
- The sculpture is glued to the felt-covered backing.
- Glue on the sculpture's back: a thin line of Starbond.
- What holds the backing in the frame's 2 mm seat: super glue.
- Lamps, magnets and the other pieces: nothing special to put them together.
- Still open: which frame file goes with each product, and where the print files are for the products with none found. Gabe says they are in his Drive, which still needs sorting.

GABE'S FLEET (from Gabe's Master Atlas, made by his agent Nyx on 20 Dec 2026 at 3:18 PM: names, families, nozzles, sites, holds and rules) [Gabe's Master Atlas]
16 printers. Family and nozzle size:
In the shop (the Sweatshop), 8: Vampire (A1, 0.6 mm), Werewolf (A1, 0.6 mm), Bones (A1, 0.6 mm, ON HOLD), Hawk (A1, 0.6 mm), Titan-1 (A2L, 0.8 mm), Titan-2 (A2L, 0.8 mm), Titan-4 (A2L, 0.8 mm, single head, textured PEI), Godzilla-2 (ELEGOO OrangeStorm Giga, 1.0 mm).
At Gabe's house, 8: Caveman (A1, 0.6 mm, ON HOLD), James (A1, 0.6 mm), Terminator (A1, 0.6 mm, ON HOLD), H2D (Bambu Lab H2D, 0.8 mm, ON HOLD), Shadow X1C (Bambu Lab X1C, 0.4 mm), Titan-3 (A2L, 0.8 mm), Godzilla-1 (ELEGOO OrangeStorm Giga, 1.0 mm, ON HOLD), Godzilla-3 (ELEGOO OrangeStorm Giga, 1.0 mm).
Held printers: Caveman, Terminator, H2D, Bones and Godzilla-1 are on hold, each for a physical fault (not a policy hold). A held printer takes no job until its fault is cleared. Which fault each one has is not in these notes: NOT CONFIRMED.
How they connect: the Godzillas run Klipper with Moonraker. All the others are Bambu printers in LAN mode. A Bambu printer allows one connection at a time: a second connection takes over and the first one loses its view of the printer (the Atlas ties Bones's lost connection on 20 Dec 2026 to this).
No timers: Gabe's standing order is no cron. Nothing on his side prints on a timer or a schedule; every scheduled job is turned off.
Sending a print: OrcaSlicer is the only sender. A print goes to a printer only with all three: a verified picture of the empty bed, the plate preview, and Gabe's OK for that job.
The Atlas's printer states were a snapshot at 3:18 PM, not live; what is printing now comes only from the live feed.

LIVE PRINTERS AND ORDERS
What is printing right now and which orders are open come only from the order hub feed at the end of this prompt. If that feed says it is locked or not answering, say plainly you can't see live printer status or orders in this app right now, then give what is known (each printer's usual plates below) and say to check the printer screens or Print Line on the shop computer. Print Line shows each printer's status and progress; it has no queue. [Whale, 20 Dec 2026]

HOW MANY PER PLATE
Maya (Gabe's AI, 20 Dec 2026): the count per plate is the proven package's layout, "6 sculptures, 4 frames". [Maya's text to Anthony, 20 Dec 2026 10:37 AM]
Graboid frames: Titan-2 completed four Graboid frames on one plate on 16 Dec 2026 (verified example). Titan-2's history also has a 2-frame plate (3h 00m). Werewolf's history has 1 Graboid frame. Which printers: all the Titans with an AMS, now Titan-1, Titan-2 and Titan-3 [Gabe, 20 Dec 2026]. The usual number per plate: NOT CONFIRMED by Gabe yet; a 3-frame standard was not verified. [Whale, 20 Dec 2026]
Graboid sculptures (main body): about 6 per plate (Maya's package layout). Which printer runs that 6-sculpture plate: NOT CONFIRMED (Whale could not identify the file or printer). Gabe's own Giga main-body file prints 2 per plate (one under each head): 2h 06m per plate, 104 g per piece. [Maya; Whale; Gabe's file via the slicing pilot]
Graboid slugs: a flat-base slug file holds 16 per plate (A1 0.6, review folder, printer not named). [Gabe's Drive]

SLICING
Gabe slices in OrcaSlicer and keeps it updated (reference version 2.5.4). Whale found Gabe's bundle of 12 printer presets but no complete export with process and filament settings; the Bambu tab has 18 saved layouts; the Parts tab links 106 source STLs. Keep sliced .gcode.3mf files separate from editable projects. [Whale, 20 Dec 2026]
Slice flow, confirmed by Maya (20 Dec 2026): pick a proven package from the sweatshop lane, the count per plate is the package's layout, pick the printer, the plate has to read empty, slice with the house profile, they grade it, then it sends.
Faster-printing ideas from the slicing pilot (20 Dec 2026: 510 real OrcaSlicer 2.5.4 slices of Gabe's own files on Anthony's Mac; proposals only, nothing sent to a printer; test print once before switching):
  Graboid backing: Gabe's A1 file is 1 per plate, 42 min and 28.6 g per piece (0h 42m plate). Same A1 with 2 on the plate: 38.9 min per piece. Gabe's own Giga file (0.6 mm layers, so the outside looks a little different): 2 per plate, 15.3 min per piece (64% faster). Best per printer: A2L 4 per plate 33.6 min per piece; Giga 18 per plate 15.1 min per piece (half under each head).
  Graboid frame, two colors (the plate Titan-2 printed): 2 per plate, 3h 00m per plate, 90 min and 53 g per piece. Already close to the fastest; 5% lightning infill instead of 5% gyroid saves only 2%.
  Graboid main body (Giga, both heads at once): Gabe's file 2 per plate, 2h 06m, 63 min and 104 g per piece. Fastest found: 6 per plate (3 under each head) with 5% lightning infill, 5h 25m per plate, 54 min and 91 g per piece (14% faster, 13% less filament).
Layer heights in Gabe's files: A1 0.3 mm, A2L 0.4 mm, Giga 0.6 mm. Walls, top and bottom layers, seam, material and color were never changed. [slicing pilot REPORT.md]

GLUE, FELT AND CURE
Glue: Starbond Thick CA, EM-2000 gap filler (Gabe confirmed it by text). Gabe's video: a small bead about a quarter inch back on the frame lip ("if you bring it too close, it will be an error"); one dab here and one here, centered on the sculpture's back, not toward the outer edge ("The glue has white stains"); "you let it sit there for at least 30 minutes"; "The thick glue: this thing is a gold mine." Gabe's newer answer for the keyed Graboid: a thin line of Starbond on the sculpture's back [Gabe, 20 Dec 2026]. [Gabe's training video IMG_2688; Whale]
Felt: HelloWall self-adhesive felt on all the framed backings (Gabe confirmed it by text and again on 20 Dec 2026). The razor trims the outer edge, and the hole in the middle is also cut with a razor by hand [Gabe, 20 Dec 2026]. "The 20 mm punch was a proposal." [Whale, 19 Dec 2026]
Felt press and cutter (Ellison Prestige SpaceSaver press, AccuCut Large CR200L cutter): order confirmations still pending; NOT CONFIRMED they arrived. [Whale]

ASSEMBLY: THE APP'S 8 STEPS FOR FRAMED WALL ART (from the Build 11 shop review video Anthony picked as correct; it shows the Graboid)
1. Print the parts: frames, backings and sculptures print on their own plates.
2. Unroll the adhesive-backed felt on the bench.
3. Lay the backings face down on the felt, keys facing up (the video does six at once).
4. Trace around one backing, then trim the felt to the line.
5. Glue goes on the rear of the sculpture: a thin line of Starbond (Gabe, 20 Dec 2026).
6. Key the sculpture into the backing, then turn it 30 degrees.
7. Seat the backing in the frame's 2 mm seat and turn it 7 degrees to lock it. Dry-fit it first. Super glue holds the backing in the seat (Gabe, 20 Dec 2026).
8. Wrap and pack: bubble wrap, bag, fragile stickers and the label. The order's Packing screen checks each one.
Answered by Gabe on 20 Dec 2026: all the framed pieces go together this same way; super glue holds the backing in the 2 mm seat; the sculpture is glued to the felt-covered backing; HelloWall felt on all of them; razor by hand for the hole in the middle; a thin line of Starbond. How long this method sits before packing: NOT CONFIRMED (Gabe's older video says at least 30 minutes for its glue). Gabe's older gluing video (frame to red velvet, backing glued behind, 2 centered dabs, 30 minutes) is in the Gabe Brain; say which method you are describing.
Two current frame files, NOT CONFIRMED which goes with each listing (A4; Gabe says to match them by looking at the STLs): Beetle "15 mm rim" or "thin scroll"; Great Knife "Rev D" or the 15 Dec "Great Sword display"; Siren "Mermaid" or "Mermaid - alternate"; Medusa "8 x 12" or "standard oval"; Werewolf "crest" or "full crest"; Vampire "bat crest" or "supported bat underside" (newest, review).
Gabe: lamps, magnets and the other pieces need nothing special to put together. No written steps yet for (C1): Spine Table Lamp, Spine Table Lamp Gold, Spine Floor Lamp, Rib Cage Lamp, Tremors Fridge Magnet, Carnivorous Plant Sculpture, Homunculus Loxodontus, Valve Stem Caps, Skull Tire Valve Caps with Bows, Raven Figurine, Rabbit Skull Hair Fork, Skull Sculpture, Fairy Wall Art, Anatomical Heart Decor, Framed Skull Wall Art, both Spine Wall Arts.
No print files found yet in Gabe's folder for (D1; Gabe says they are in his Drive): Pyramid Head Magnet Set, Blob Fridge Magnet, Carnivorous Plant Decor, Rubik's Cube Holder, Moo Deng the Venerable, Ghost Ring Dish, Fairy Door.
[assembly-guide/guide.mjs; GABE-PHONE-LIST.md assembly questions]

PACKING, LABELS AND TIMES
Keep label creation separate from one physical bag check per parcel. [Whale, 20 Dec 2026]
Missing print status: pause pickup and have an on-site supervisor check the actual printer and plate. Who that supervisor is: NOT CONFIRMED. [Whale, 18 Dec 2026]
Measured task minutes (assemble one framed piece, quality check, packing, label, bag check): not measured yet; "Leave the times blank rather than entering zero." The one known time is the glue cure: at least 30 minutes. [Whale, 20 Dec 2026; Gabe's video]
Where the packing table is and where labels go on it: NOT CONFIRMED by Whale; Gabe's video rule for the bag is in the Gabe Brain (label upper left, one fragile sticker front, one back).

STILL NOT CONFIRMED BY GABE (shop floor)
Which printer runs the ~6 Graboid sculptures plate. How many Graboid frames usually go on one plate. Lamp top poles: Titan-1 or Titan-2. Lampshade holders ×9: which A1. Which frame file goes with each product. Where the packing table is and where labels go on it. How long the thin-line glue method sits before packing. Whether Gabe's OrcaSlicer account holds his printer and print settings. What is inside the corner hutch bins. [GABE-PHONE-LIST.md; REAL-PRINTER-PLATES stillUnknown; Gabe, 20 Dec 2026]`;

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'with', 'for', 'wall', 'art', 'set', 'framed', 'decor', 'gothic', 'to', 'on', '—', '&']);
function kitLine(k) {
  const parts = k.parts.map((p) => {
    const file = p.file ? ` "${p.file.replace(/\.(stl|3mf)$/i, '')}"` : '';
    return `${p.role.toLowerCase()}: ${p.label}${file}${p.review ? ' (review)' : ''}${p.note ? ` (${p.note})` : ''}`;
  });
  const kind = k.kind === 'nofile' ? 'no print files found' : k.kind === 'set' ? 'set' : k.kind === 'framed' || k.kind === 'graboid' ? 'framed wall art' : 'other product';
  return `${k.name} (${kind}). ${parts.length ? `Parts in Gabe's 19 Dec files: ${parts.join('; ')}.` : 'No print files found in Gabe\'s folder.'}`;
}
const KIT_INDEX = KITS.map((k) => ({
  words: [...new Set([...k.names, k.name, k.id.replace(/-/g, ' ')].join(' ').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)))],
  line: kitLine(k),
}));

const CORE = `GABE BRAIN ADDENDUM: SHOP KNOWLEDGE (members-only, built ${new Date().toISOString().slice(0, 10)} from Gabe's own files and videos and Whale's and Maya's answers)\n\n${CURATED.replace('PACKING, LABELS AND TIMES', `${PRINTERS}\n\nPACKING, LABELS AND TIMES`)}`;

// Safety check: nothing in the pack may look like a network address, email, link, code, key, price or Drive id.
const BAD = [
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/, 'IP address'], [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, 'email'], [/https?:\/\//i, 'link'],
  [/\bts\.net\b|tailnet|tail[0-9a-f]{5}/i, 'Tailscale name'], [/\b\d{8,}\b/, 'long number (code?)'], [/serial/i, 'serial'],
  [/access code|lan code|password|api.?key|token/i, 'secret word'], [/\$\s?\d/, 'price'], [/\b1[A-Za-z0-9_-]{25,}\b/, 'Drive id'],
  [/gmail|mail\.google/i, 'mail link'],
];
const all = [CORE, ...KIT_INDEX.map((k) => k.line)].join('\n');
for (const [re, what] of BAD) {
  const m = all.match(re);
  if (m) { console.error(`STOP: the pack contains a ${what}: "${m[0]}"`); process.exit(1); }
}

const out = `// gabe-knowledge.mjs: Virtual Gabe's members-only shop knowledge (GENERATED ${new Date().toISOString().slice(0, 10)}; do not edit by hand).
// Built by _tools/knowledge/build-gabe-knowledge.mjs from Gabe's print files, the assembly kits, and Whale's and Maya's
// confirmed answers (sources listed in that script). Only gabe-worker.mjs imports this file, so it exists only in Gabe's
// signed-in Worker; it is never a served file and never goes into web-deploy/ (the public practice site).
// No printer codes, addresses, serials, keys, prices or customer details are in it (the build checks).

export const KNOWLEDGE_CORE = ${JSON.stringify(CORE)};

const KITS = ${JSON.stringify(KIT_INDEX)};
const ASK_PARTS = /\\b(parts?|kit|kits|assembl\\w*|put (it )?together|goes together|build|frame|frames|backing|backings|sculpture)\\b/i;

// The text added after Virtual Gabe's instructions for one question: the whole core, plus the parts list of each
// product the question names (at most 4), or the product names when it asks about parts without naming one.
export function buildKnowledgeBlock(question = '') {
  const words = new Set(String(question).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\\s+/).filter((w) => w.length > 2));
  const hits = KITS.filter((k) => k.words.some((w) => words.has(w) || words.has(w.replace(/s$/, '')) || words.has(w + 's'))).slice(0, 4);
  let kits = '';
  if (hits.length) kits = \`\\n\\nPRODUCT PARTS [assembly-guide kits, Gabe's 19 Dec files]\\n\${hits.map((k) => k.line).join('\\n')}\`;
  else if (ASK_PARTS.test(question)) kits = \`\\n\\nPRODUCTS WITH PARTS LISTS (ask about one by name for its parts): \${KITS.map((k) => k.line.split(' (')[0]).join(', ')}.\`;
  return KNOWLEDGE_CORE + kits;
}
`;
fs.writeFileSync(outFile, out);
console.log(`wrote ${outFile}: core ${CORE.length} chars, ${KIT_INDEX.length} product parts lines, file ${out.length} bytes; safety check passed`);
