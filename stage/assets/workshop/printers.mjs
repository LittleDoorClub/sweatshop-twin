import * as THREE from 'three';
// HOME FARM (21 Dec 2026): the two printer models at the home farm that the shop has none of, built from published
// dimensions (home/bambu-enclosed.mjs). The HOME PATCH options below are additive; every shop printer builds as before.
import {makeEnclosed, ENCLOSED_DIMENSIONS_MM} from './home/bambu-enclosed.mjs';

// SWEATSHOP printers, rebuilt to the real machines (19 Dec 2026).
// Drop-in for Build 19 stage/assets/workshop/printers.mjs: same export (makePrinter), same part names and
// the same motion contract (simulation.mjs / b19/screens.mjs): Bambu nozzle tip 62.5 mm under 'Moving Z gantry'
// and at z = +1 mm; Giga 'Printhead 1' nozzle tip at (0, -65 mm, +12 mm) in its own frame.
// Units are metres; +Y up; the operator stands on +Z. Every size below is written in millimetres (mm()).
// Sources for each number: ../research/DIMENSIONS.md (official specs + measurements of a ±0.2 mm A1 CAD and photos).

const mm = v => v / 1000;

// ---------- Dimensions ----------
// Bambu Lab A1. Official: 385 (frame over the top caps) / 465 (overall) x 410 x 430 mm, build 256^3, 3.5 in 320x240 screen.
// Fixed 19 Dec 2026 to Bambu's own drawings (reference/bambu-exact/BAMBU-EXACT-AUDIT.md section 1):
// top view a1-faq/heatbed-space23.png (0.78 mm/px) and side view a1-new-space-heatbed-cable.png (0.778 mm/px).
// Sizes the drawings do not show (rail, toolhead, carriage, sleeve height) still come from the MakerWorld 770920 CAD (UNVERIFIED).
const A1 = {
  frameW: 377, towerW: 44, towerD: 40, towerZ: -92, height: 430, crossH: 20, // towers: CAD; tower depth 40.4 / centre 291 mm behind the base front, cap height 19.8 (drawings)
  capW: 51.5, capD: 48, capSpan: 385.5,                                        // top corner caps: 66 px = 51.5 wide, 62 px = 48 deep, outer span 386.1 (top drawing) vs 385 (tech-specs)
  baseW: 305, baseD: 410, baseZ: -5, baseTop: 55.5, sleeveW: 52, sleeveD: 49, sleeveH: 53, // base 305.2 wide (top), 410 deep (OFFICIAL), top 55.6, sleeve 49.0 deep (side drawing)
  plate: [257, 257], heatbed: [262, 262], plateTop: 82, carriage: [174, 205],   // plate top 82.1 (side drawing y 710); plate 256 build (OFFICIAL)
  railLen: 396, railH: 25.7, railD: 22.7, railZ: -41, railX: -1, holes: 15, holePitch: 25.06,
  gantryHome: 185 + 62.5, knobY: 65.5, screenX: 180, screenY: 80, screenZ: 136, tilt: 57, // screen centre x 179.9, 64.6 behind the base front, about 80 high, face 33 deg from horizontal (drawings)
  leftEnd: -221.7, rightBoxX: [192.3, 242.8], rightBoxZ: [-105, -5], rightBoxH: 52, // X-rail left end -221.7, right box 192.3..242.8 (465 overall, OFFICIAL), box 205..305 behind the front (top drawing)
  braces: null, antenna: true, label: 'A1',
  // Body vs envelope (21 Dec 2026, Gabe's Codex twin review, Rec 09): the body is 465 x 410 x 430 (OFFICIAL, Bambu store);
  // the bed travels 90 mm out the front and 195 mm out the back of it (A1 FAQ heatbed-space.jpg), and the cables loop out
  // the back. Codex's 611.3 mm depth is the body plus that cable loop, so baseD stays 410 and the envelope is kept apart.
  bodyMm: [465, 410, 430], bedTravelMm: {front: 90, back: 195},
};
// Bambu Lab A2L. Official: 544 x 529 x 505 mm overall, build 330 x 320 x 325, same screen/hotend/cutter as A1.
// Fixed 19 Dec 2026 from Bambu's straight side and front renders (a2l-faq/004.png; 1.350 / 1.343 mm/px from the 505 mm height;
// about +-3 %) and the QSG p29 top drawing (audit section 2). Rail, carriage and toolhead sizes are still scaled from the A1 (UNVERIFIED).
// WIDTH vs DEPTH (UNVERIFIED until Titan-1 / Titan-2 are measured with a tape): manual v1.0 p.26 draws 544 across the width,
// the wiki FAQ drawing (a2l-faq/023.png) draws 529 across the width and 544 front to back. Bambu's straight front render
// measures 526 mm over the X-rail ends, so the model follows the wiki: 529 wide (render ends scaled by 529 / 526).
const A2L = {
  frameW: 432, towerW: 44, towerD: 40, towerZ: -90, height: 505, crossH: 20,  // frame 432 over the towers, towers 44 x 40, tower centre 340 behind the base front, top cap 19 (renders)
  capW: 45, capD: 42, capSpan: 433,                                            // caps flush with the towers (front render 433 over the caps)
  baseW: 382, baseD: 500, baseZ: 0, baseTop: 72, sleeveW: 48, sleeveD: 51, sleeveH: 57, // base 379-385 wide, 500 deep (side render 370 px; QSG p29 499), top 72; dark sleeve 48 x 51 x 57 (renders)
  plate: [335, 325], heatbed: [340, 330], plateTop: 100, carriage: [210, 250], // plate top about 100 (side render y 549); plate 330 x 320 build (OFFICIAL)
  railLen: 470, railH: 27, railD: 24, railZ: -52, railX: -1, holes: 18, holePitch: 25.06,
  gantryHome: 200 + 62.5, knobY: 73, screenX: 218, screenY: 88, screenZ: 188, tilt: 57, // same screen part as A1 (OFFICIAL); centre +218 x, 62 behind the front, 85-91 high (renders)
  leftEnd: -252.5, rightBoxX: [227, 276.5], rightBoxZ: [-112, -1], rightBoxH: 57,       // front render -250.8 / +275 (526) scaled to 529; right box 111 deep, 57 high (renders)
  braces: {topY: 352, topZ: -108, botY: 58, botZ: -205, thick: 28, width: 26}, // rear diagonal braces, centre line from the tower back at 352 high to 455 behind the front at 58 high, 29.5 wide in side view = 28 thick (side render, dark-pixel rows 70-300 mm); 26 wide across: UNVERIFIED
  antenna: false, label: 'A2L',
};
// ELEGOO OrangeStorm Giga. Official: 1224 x 1164 x 1425 (product page) / 1441 (manual V1.9, floor to screen top), build
// 800 x 800 x 1000, four 410 x 410 PEI plates. Part sizes: reference/giga-exact/GIGA-EXACT-DIMENSIONS.md (ELEGOO manuals, BOM, front render).
const GIGA = {
  w: 1224, d: 1164, post: 60, frameAboveBase: 1296, baseFace: 70, topRailH: 34, plate: 410, plateAboveBase: 80, bedZ: 40, // bed: front render, +-10 mm
  feet: 57, casters: 70, casterWheel: 60, casterInset: 35, // ELEGOO feet 57-74 (adjustable); Gabe's casters (shop photo estimate, check with a tape)
  zColX: 564, zCols: [292, -208],                         // Z column centre lines: 48 mm in from the side, about 500 mm apart (front render, 1140 mm belt)
  headSpacing: 409,                                       // dual mounting plate 479 mm, heads 409 mm apart (multi-head manual drawing)
  riser: 161, board: [1280, 1220], sideShelfY: 680, floorSpools: {x: -300, dz: 210}, // Gabe's additions (shop 360 photos)
  // riser 120 -> 161 (21 Dec 2026, Aholo scan check, 21 Dec 2026 (corner-bins session, bench-wall/scan-check/SCAN-CHECK.md; heights above the leveled scan floor)): frame top 1.376 vs 1.366 built, shelf top 1.545 vs 1.504, so the
  // printed risers are about 16-17 cm. Board size and position stay (the scan's 10 cm shift and 1.23 depth are medium confidence).
};

// ---------- Materials ----------
const std = (color, roughness = .6, metalness = .05, extra = {}) => new THREE.MeshStandardMaterial({color, roughness, metalness, ...extra});
const M = {
  shell: std(0xe9eae6, .46, .02),          // Bambu white plastic
  shellShade: std(0xd7d9d6, .5, .02),
  capGray: std(0x5b6064, .55, .12),         // dark gray corner caps / sleeves
  midGray: std(0x8d9396, .45, .25),
  alu: std(0xc9ced2, .38, .28),             // anodised silver towers (low metalness: reads right with or without an environment map)
  rail: std(0xb8bec2, .32, .35),
  holeDark: std(0x2e3134, .7, .2),
  black: std(0x1c1e20, .65, .05),
  rubber: std(0x111213, .9, 0),
  glass: std(0x07090a, .12, .1, {envMapIntensity: 1.2}),
  heatbed: std(0xdcdedd, .5, .15),
  plateDark: std(0x2b2e31, .82, .12),       // textured PEI (the Giga's black plates, X5 photo 079)
  bambuPEI: std(0x3a3328, .78, .2),          // Bambu Textured PEI Plate: warm dark bronze with a faint sheen (Bambu's A1 photo full-view-en.png, median RGB 68/61/46 under studio light)
  plateSmooth: std(0xb9b39a, .4, .35),      // smooth PEI / gold sheet
  plateWhite: std(0xd8d9d5, .7, .05),        // white / light textured sheet
  brass: std(0xc08f3c, .35, .75),
  copper: std(0xb87333, .4, .6),
  ptfeWhite: std(0xf2f2ee, .35, 0, {transparent: true, opacity: .92}),
  ptfeGray: std(0x8a9095, .45, .05),
  ptfeBlack: std(0x1b1c1e, .5, .02),
  led: new THREE.MeshBasicMaterial({color: 0xfff6e8}),
  green: new THREE.MeshBasicMaterial({color: 0x57be87}),
  gigaWhite: std(0xe6e5df, .48, .18),       // ELEGOO powder-coat white frame
  gigaInner: std(0xcfd0cc, .42, .25),
  gigaOrange: std(0xef7619, .45, .05),
  chain: std(0x151617, .7, .05),
  steel: std(0xb9bec1, .3, .45),
  screw: std(0x9ea3a6, .3, .9),
  cardboard: std(0xb48a5a, .85, 0),
  spoolBlack: std(0x202224, .55, .05),
  spoolGray: std(0x3b3f43, .5, .05),
  amsWhite: std(0xeceeeb, .42, .02),
  hazard: std(0x111111, .6, 0),
};
const filamentColor = {black: 0x16181a, brown: 0x6b4a2f, white: 0xeeeeea, gray: 0x8a9096, red: 0x9e1c1c, clear: 0xc9d6dc};

// ---------- Small builders ----------
function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g;
}
function put(parent, name, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material); m.name = name; m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
const box = (p, name, w, h, d, mat, x = 0, y = 0, z = 0) => put(p, name, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
function rrShape(w, h, r) {
  const s = new THREE.Shape(), l = -w / 2, b = -h / 2; r = Math.min(r, w / 2 - 1e-5, h / 2 - 1e-5);
  s.moveTo(l + r, b); s.lineTo(l + w - r, b); s.quadraticCurveTo(l + w, b, l + w, b + r);
  s.lineTo(l + w, b + h - r); s.quadraticCurveTo(l + w, b + h, l + w - r, b + h);
  s.lineTo(l + r, b + h); s.quadraticCurveTo(l, b + h, l, b + h - r); s.lineTo(l, b + r); s.quadraticCurveTo(l, b, l + r, b);
  return s;
}
// Rounded in the XY plane (front view), extruded along Z, centred.
function slabXY(p, name, w, h, d, r, mat, x = 0, y = 0, z = 0, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(rrShape(w - 2 * bevel, h - 2 * bevel, Math.max(0, r - bevel)),
    {depth: d - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6});
  g.translate(0, 0, -(d - 2 * bevel) / 2);
  return put(p, name, g, mat, x, y, z);
}
// Rounded in plan (XZ), extruded up Y from y0 to y0+h.
function slabXZ(p, name, w, d, h, r, mat, x = 0, y0 = 0, z = 0, bevel = 0) {
  const g = new THREE.ExtrudeGeometry(rrShape(w - 2 * bevel, d - 2 * bevel, Math.max(0, r - bevel)),
    {depth: h - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6});
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  return put(p, name, g, mat, x, y0, z);
}
// Rounded in the side view (ZY), extruded along X.
function slabZY(p, name, d, h, w, r, mat, x = 0, y = 0, z = 0) {
  const g = new THREE.ExtrudeGeometry(rrShape(d, h, r), {depth: w, bevelEnabled: false, curveSegments: 6});
  g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
  return put(p, name, g, mat, x, y, z);
}
function cyl(p, name, r, len, mat, x, y, z, axis = 'y', seg = 20, r2 = r) {
  const m = put(p, name, new THREE.CylinderGeometry(r2, r, len, seg), mat, x, y, z);
  if (axis === 'x') m.rotation.z = -Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
}
function tubeMesh(p, name, pts, radius, mat, seg = 24) {
  const curve = new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(...v)), false, 'centripetal');
  return put(p, name, new THREE.TubeGeometry(curve, seg, radius, 8, false), mat);
}
// Printed text / markings on a thin plane (canvas texture; one material per label so meshes never batch together).
function label(p, name, text, w, h, opts = {}) {
  if (typeof document === 'undefined') return null;
  const {color = '#2f3336', bg = null, font = '600', vertical = false, px = 96, letter = 0, align = 'center'} = opts;
  const c = document.createElement('canvas');
  const cw = Math.round(px * w / h), ch = px;
  c.width = Math.min(2048, cw); c.height = ch;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
  x.fillStyle = color; x.font = `${font} ${Math.round(ch * .72)}px Arial, Helvetica, sans-serif`;
  x.textBaseline = 'middle'; x.textAlign = align;
  if ('letterSpacing' in x) x.letterSpacing = `${letter}px`;
  x.fillText(text, align === 'left' ? 4 : c.width / 2, ch / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const mat = new THREE.MeshBasicMaterial({map: t, transparent: !bg, toneMapped: false, depthWrite: !!bg, polygonOffset: true, polygonOffsetFactor: -2});
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.name = name;
  if (vertical) m.rotation.z = -Math.PI / 2; // reads top to bottom, as on the Giga posts
  p.add(m); return m;
}

// Gray printed lattice (Voronoi) cover: canvas texture with see-through cells. Unique material per mesh (textured meshes are never batched).
function voronoiMaterial() {
  if (typeof document === 'undefined') return M.midGray;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#8b8f92'; x.fillRect(0, 0, 256, 256); x.globalCompositeOperation = 'destination-out';
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const cx = rnd() * 256, cy = rnd() * 256, r = 9 + rnd() * 9; x.beginPath();
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2 + rnd() * .5, rr = r * (.75 + rnd() * .35); x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
    x.closePath(); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({map: t, alphaTest: .5, side: THREE.DoubleSide, roughness: .7, metalness: .05});
}

// ---------- Spools (lathe profiles to the real sizes) ----------
// kind: 'bambu' (200 x 67, hub 53), 'elegoo' (cardboard 200 x 64, hub 53), 'black5kg' (300 x 135, hub 53, estimate).
const SPOOLS = {
  bambu: {od: 200, w: 67, hub: 53, core: 100, flange: M.spoolBlack, holes: 6},
  elegoo: {od: 200, w: 64, hub: 53, core: 98, flange: M.cardboard, holes: 0, print: 'ELEGOO'},
  black5kg: {od: 300, w: 135, hub: 53, core: 160, flange: M.spoolBlack, holes: 8},
  black1kg: {od: 200, w: 65, hub: 53, core: 100, flange: M.spoolBlack, holes: 6},
};
function spool(parent, x, y, z, kind = 'bambu', color = 'black', fill = .82) {
  const s = SPOOLS[kind] ?? SPOOLS.bambu;
  const reel = group(parent, 'Filament spool', x, y, z);
  reel.userData.kind = kind;
  const R = mm(s.od / 2), W = mm(s.w), t = mm(kind === 'elegoo' ? 2.5 : 3.2);
  // flanges (discs with a bore), axis = local Z so rotation.z spins the reel
  const ring = (name, r0, r1, zz, mat) => {
    const g = new THREE.RingGeometry(r0, r1, 48, 1); const a = put(reel, name, g, mat, 0, 0, zz);
    a.material.side = THREE.DoubleSide; return a;
  };
  for (const side of [-1, 1]) {
    const f = put(reel, 'Spool flange', new THREE.CylinderGeometry(R, R, t, 56, 1, true), s.flange, 0, 0, side * (W / 2 - t / 2));
    f.rotation.x = Math.PI / 2;
    ring('Spool flange face', mm(s.hub / 2), R, side * W / 2, s.flange).rotation.y = side < 0 ? Math.PI : 0;
    ring('Spool flange face', mm(s.hub / 2), R, side * (W / 2 - t), s.flange).rotation.y = side < 0 ? 0 : Math.PI;
    for (let i = 0; i < s.holes; i++) {
      const a = i / s.holes * Math.PI * 2, rr = (mm(s.core / 2) + R) / 2;
      const hole = cyl(reel, 'Spool window', mm(s.od * .055), mm(.6), M.holeDark, Math.cos(a) * rr, Math.sin(a) * rr, side * (W / 2 + .0003), 'z', 14);
      hole.castShadow = false;
    }
  }
  cyl(reel, 'Spool barrel', mm(s.core / 2), W - 2 * t, s.flange === M.cardboard ? M.cardboard : M.spoolGray, 0, 0, 0, 'z', 32);
  cyl(reel, 'Spool bore', mm(s.hub / 2), W + .0005, M.holeDark, 0, 0, 0, 'z', 24).castShadow = false;
  const windR = mm(s.core / 2) + (R - mm(s.core / 2) - .004) * fill;
  const wind = cyl(reel, 'Filament windings', windR, W - 2 * t - .001, std(filamentColor[color] ?? color, .7, .02), 0, 0, 0, 'z', 48);
  wind.material = wind.material.clone();
  if (s.print) {
    const l = label(reel, 'Spool print', s.print, mm(70), mm(14), {color: '#1b1b1b', font: '800', px: 64});
    if (l) { l.position.set(0, mm(s.od * .32), W / 2 + .0006); }
  }
  return reel;
}

// ---------- PTFE tube that follows a moving toolhead ----------
// points: array of THREE.Vector3 in printer-root space or functions returning them (re-evaluated when the head moves).
function liveTube(root, name, getPoints, radius, material, seg = 40) {
  const holder = group(root, name);
  const mat = material.clone();
  const build = () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(getPoints(), false, 'centripetal', .5), seg, radius, 8, false);
  const mesh = put(holder, name, build(), mat); mesh.frustumCulled = false; mesh.castShadow = false;
  let key = '';
  mesh.onBeforeRender = () => {
    const pts = getPoints(), k = pts.map(p => `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`).join('|');
    if (k === key) return; key = k;
    const g = build(); const a = mesh.geometry.attributes, b = g.attributes;
    a.position.array.set(b.position.array); a.normal.array.set(b.normal.array);
    a.position.needsUpdate = a.normal.needsUpdate = true; mesh.geometry.computeBoundingSphere(); g.dispose();
  };
  return mesh;
}
const local = (root, obj, x = 0, y = 0, z = 0) => () => {
  root.updateWorldMatrix(true, false); obj.updateWorldMatrix(true, false);
  return root.worldToLocal(obj.localToWorld(new THREE.Vector3(x, y, z)));
};

// ---------- Bambu touchscreen module (shared by A1 and A2L; Bambu says the screen is the same part) ----------
// 3.5 in 320x240: active area 71.0 x 53.3 mm (OFFICIAL). Module 86.7 wide (A1 top drawing, 111 px), 75 high (UNVERIFIED),
// tilted 57 deg back from vertical = face 33 deg from horizontal (A1 side drawing). Black glass front, white back, white stalk.
function bambuScreen(root, c) {
  const station = group(root, 'Control display', mm(c.screenX), mm(c.screenY), mm(c.screenZ));
  station.rotation.x = -THREE.MathUtils.degToRad(c.tilt);
  slabXY(station, 'Display shell', mm(86.7), mm(75), mm(8), mm(7), M.shell.clone(), 0, 0, mm(4.5), mm(1.2));
  slabXY(station, 'Display cover glass', mm(80), mm(66), mm(1), mm(4), M.glass, 0, mm(1), mm(13.3));
  box(station, 'Display glass', mm(71.0), mm(53.3), mm(.4), M.glass.clone(), 0, mm(1.5), mm(13.6));
  // Fallback pixels (Build 19 hides these when it draws the live screen).
  box(station, 'Display status bar', mm(68), mm(2.6), mm(.2), M.ptfeGray, 0, mm(25.5), mm(13.9));
  for (const s of [-1, 1]) box(station, 'Display menu tile', mm(30), mm(36), mm(.2), M.spoolGray, s * mm(17.5), mm(-2), mm(13.9));
  // stalk: from the back of the module down into the base corner
  // Gooseneck stand: from the back of the module down and forward into the base's right side (CAD front + side views).
  const [x0, y0, z0] = [mm(c.screenX), mm(c.screenY), mm(c.screenZ)];
  tubeMesh(root, 'Display stalk', [[x0 - mm(1), y0 - mm(8), z0 - mm(6)], [x0 - mm(7), y0 - mm(33), z0 + mm(6)], [mm(c.baseW / 2 + 6), mm(35), z0 + mm(19)]], mm(9), M.shell, 12);
  return station;
}

// ---------- Bambu A1 / A2L ----------
function bambu(machine) {
  const c = machine.model === 'A2L' ? A2L : A1;
  const root = new THREE.Group();
  const fw = mm(c.frameW), tw = mm(c.towerW), td = mm(c.towerD), tz = mm(c.towerZ), H = mm(c.height);
  const bw = mm(c.baseW), bd = mm(c.baseD), bz = mm(c.baseZ), bt = mm(c.baseTop);
  const towerX = fw / 2 - tw / 2;

  // Base: white shell over a dark gray tray, rubber feet, front pill light, right-side speaker grille.
  slabXZ(root, 'Moulded chassis', bw, bd, bt - mm(14), mm(26), M.shell, 0, mm(14), bz, mm(6));
  slabXZ(root, 'Recessed electronics plinth', bw - mm(26), bd - mm(26), mm(12), mm(18), M.capGray, 0, mm(3.5), bz);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(root, 'Damping foot', mm(10), mm(3.5), M.rubber, sx * (bw / 2 - mm(30)), mm(1.75), bz + sz * (bd / 2 - mm(30)), 'y', 16);
  slabXY(root, 'Front status light', mm(28), mm(9), mm(1.5), mm(4.5), M.capGray, mm(104 * c.baseW / 304), mm(33), bz + bd / 2 + mm(.4));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++)
    cyl(root, 'Speaker grille hole', mm(1.1), mm(1), M.holeDark, bw / 2 + mm(.2), mm(28 + j * 5), bz + bd / 2 - mm(92 + i * 6), 'x', 6).castShadow = false;
  // Y rail channel and bed stops on top of the base
  box(root, 'Y rail channel', mm(60), mm(2), bd - mm(60), M.capGray, 0, bt + mm(1), bz);
  // Towers: dark gray sleeves, silver extrusions with a front groove, gray top caps and the silver crossbar.
  for (const s of [-1, 1]) {
    const x = s * towerX;
    slabXZ(root, 'Tower base sleeve', mm(c.sleeveW), mm(c.sleeveD), mm(c.sleeveH), mm(8), M.capGray, x - s * mm(2), 0, tz, mm(2));
    slabXZ(root, 'Gantry tower housing', tw, td, H - mm(c.crossH) - mm(c.sleeveH), mm(6), M.alu, x, mm(c.sleeveH), tz, mm(1.5));
    box(root, 'Tower front groove', mm(2), H - mm(c.crossH) - mm(c.sleeveH) - mm(4), mm(1), M.capGray, x + s * (tw / 2 - mm(12)), (H - mm(c.crossH) + mm(c.sleeveH)) / 2, tz + td / 2 + mm(.2));
    box(root, 'Tower Z slot', mm(8), H - mm(c.crossH) - mm(c.sleeveH) - mm(10), mm(2), M.capGray, x - s * (tw / 2 + mm(.5)), (H - mm(c.crossH) + mm(c.sleeveH)) / 2, tz);
    // Top corner cap: c.capW wide, c.capD deep, outer edge at +-capSpan/2 (A1: 51.5 x 48, outer span 385.5, top drawing).
    slabXY(root, 'Top corner cap', mm(c.capW), mm(c.crossH), mm(c.capD), mm(7), M.capGray, s * mm(c.capSpan / 2 - c.capW / 2), H - mm(c.crossH) / 2, tz, mm(1.5));
    for (const k of [0, 1]) slabXY(root, 'Sleeve vent slot', mm(3.5), mm(20), mm(1), mm(1.7), M.holeDark, x - s * mm(5) + (k ? mm(7) : 0) * -s, mm(20), tz + mm(c.sleeveD / 2) + mm(.2));
    if (c.braces) { // A2L rear diagonal brace (dark gray, one per tower) and its foot along the base side (side render 004.png; QSG p6/p7)
      const b = c.braces, z0 = mm(b.topZ), y0 = mm(b.topY), yb = mm(34);
      const slope = (mm(b.botZ) - z0) / (mm(b.botY) - y0), zb = z0 + (yb - y0) * slope;   // centre line through the two measured points, run down to the top of the foot
      const len = Math.hypot(y0 - yb, z0 - zb);
      const brace = slabXY(root, 'Rear diagonal brace', mm(b.width), len, mm(b.thick), mm(4), M.capGray, x, (y0 + yb) / 2, (z0 + zb) / 2, mm(1));
      brace.rotation.x = Math.atan2(z0 - zb, y0 - yb);
      const f0 = tz - td / 2, f1 = zb - mm(b.thick / 2);                                            // foot: from the tower back to just past the brace bottom, 34 high (side render)
      slabZY(root, 'Rear brace foot', f0 - f1, mm(34), mm(c.sleeveW), mm(6), M.capGray, x, mm(17), (f0 + f1) / 2);
    }
  }
  const capIn = mm(c.capSpan / 2 - c.capW);                                                // inner edge of the caps: crossbar 283.3 between them on the A1 (top drawing)
  slabXY(root, 'Gantry upper crossmember', 2 * capIn + mm(2), mm(c.crossH - 2), td - mm(2), mm(3), M.alu, 0, H - mm(c.crossH) / 2, tz, mm(1)); // 1 mm edge bevel like the towers (Codex review Rec 09)

  // Moving bed (Y carriage): carriage, heatbed, spring-steel plate (top at bed-local +4.4 mm, as Build 19 expects).
  const bed = group(root, 'Moving Y carriage', 0, mm(c.plateTop) - .0044, .001);
  box(bed, 'Y carriage', mm(c.carriage[0]), mm(14), mm(c.carriage[1]), M.capGray, 0, mm(-13), 0);
  slabXZ(bed, 'Heatbed support', mm(c.heatbed[0]), mm(c.heatbed[1]), mm(8.4), mm(6), M.heatbed, 0, mm(-5), 0, mm(1));
  const plateMat = (machine.plate === 'smooth' ? M.plateSmooth : machine.plate === 'white' ? M.plateWhite : M.bambuPEI).clone();
  slabXZ(bed, 'Textured build plate', mm(c.plate[0]), mm(c.plate[1]), mm(1), mm(5), plateMat, 0, mm(3.4), 0);
  slabXZ(bed, 'Build plate front tab', mm(c.plate[0] * .32), mm(10), mm(1), mm(4), plateMat === M.plateSmooth ? M.plateSmooth : M.bambuPEI, 0, mm(3.4), mm(c.plate[1] / 2 + 3));
  if (machine.plate !== 'white') { // printed marks on the Bambu plate (A1 photo full-view-en.png): plate name up the left edge, two text rows along the front; light gray like the heatbed so they share its draw call
    const py = mm(4.45), px = mm(c.plate[0] / 2), pz = mm(c.plate[1] / 2);
    box(bed, 'Plate print', mm(2.2), mm(.1), mm(c.plate[1] * .44), M.heatbed, -px + mm(9), py, -pz + mm(c.plate[1] * .3));
    for (const [w, dz] of [[.62, 8], [.4, 13]]) box(bed, 'Plate print', mm(c.plate[0] * w), mm(.1), mm(1.6), M.heatbed, -px + mm(c.plate[0] * w / 2 + 16), py, pz - mm(dz));
  }
  box(bed, 'Purge wiper', mm(20), mm(6), mm(8), M.rubber, -mm(c.plate[0] / 2 + 6), mm(1), -mm(c.plate[1] / 2 - 4));

  // Moving Z gantry: origin is 62.5 mm above the nozzle tip (Build 19 contract).
  const gantry = group(root, 'Moving Z gantry', 0, mm(c.gantryHome), 0);
  const railY = mm(-62.5 + 39.8), railZ = mm(c.railZ);
  const railL = mm(c.railLen), railCx = mm(c.railX);
  slabXY(gantry, 'X cross rail', railL, mm(c.railH), mm(c.railD), mm(3), M.alu, railCx, railY, railZ, mm(1));
  box(gantry, 'X rail face strip', railL - mm(8), mm(c.railH) * .55, mm(.6), M.rail, railCx, railY, railZ + mm(c.railD) / 2 + mm(.2));
  for (let i = 0; i < c.holes; i++) {
    const hx = railCx - (c.holes - 1) / 2 * mm(c.holePitch) + i * mm(c.holePitch);
    cyl(gantry, 'X rail screw hole', mm(2.6), mm(1), M.holeDark, hx, railY, railZ + mm(c.railD) / 2 + mm(.4), 'z', 12).castShadow = false;
  }
  // Left end: gray carriage block hugging the tower, hanging cutter-trigger arm.
  const lx = mm(c.leftEnd);
  slabXY(gantry, 'X left end block', mm(30), mm(30), mm(c.railD + 10), mm(4), M.capGray, lx + mm(15), railY, railZ, mm(1));
  box(gantry, 'Z-slide end block', mm(26), mm(46), mm(34), M.capGray, -towerX + mm(10), railY, tz + td / 2 + mm(4));
  if (machine.sleeves === 'voronoi') { // Gabe's gray printed lattice block under the left gantry end (rack photo, 16 Dec 2026; review)
    const cover = put(gantry, 'Printed lattice cover', new THREE.BoxGeometry(mm(60), mm(55), mm(50)), voronoiMaterial(), -towerX + mm(6), railY - mm(51), tz + td / 2 + mm(2)); cover.castShadow = false; }
  box(gantry, 'Cutter trigger arm', mm(9), mm(36), mm(40), M.capGray, lx + mm(12), railY - mm(30), railZ + mm(14));
  slabXY(gantry, 'Cutter trigger', mm(48), mm(14), mm(60), mm(3), M.capGray, lx + mm(28), railY - mm(52), mm(-9), mm(1)); // CAD: 60 mm deep, reaching 21 mm in front of the nozzle line
  box(gantry, 'Cutter trigger wedge', mm(28), mm(6), mm(30), M.black, lx + mm(38), railY - mm(55), mm(6));
  // Right end: the white X-motor box with the model badge, filament lever and PTFE entry.
  const rb = [mm(c.rightBoxX[0]), mm(c.rightBoxX[1])];
  // Box front/back from c.rightBoxZ (A1: 205-305 mm behind the base front, top drawing; A2L: side render). Fittings keep their old offsets from the front face.
  const rbw = rb[1] - rb[0], rbx = (rb[0] + rb[1]) / 2, rby = railY + mm(6), rbH = mm(c.rightBoxH);
  const rbFront = mm(c.rightBoxZ[1]), rbD = mm(c.rightBoxZ[1] - c.rightBoxZ[0]), rbz = rbFront - mm(40.5);
  slabXY(gantry, 'X motor box', rbw, rbH, rbD, mm(7), M.shell, rbx, rby + (rbH - mm(52)) / 2, rbFront - rbD / 2, mm(2));
  box(gantry, 'Z-slide end block', mm(26), mm(46), mm(34), M.capGray, towerX - mm(10), railY, tz + td / 2 + mm(4));
  const bl = label(gantry, 'Model badge', 'Bambu Lab', rbw * .62, mm(6), {color: '#4a4f52', font: '600', align: 'left'});
  if (bl) bl.position.set(rbx - rbw * .08, rby + mm(13), rbFront + mm(.2));
  const ml = label(gantry, 'Model badge', c.label, rbw * .5, mm(12), {color: '#2b2f31', font: '500', align: 'left', letter: 2});
  if (ml) ml.position.set(rbx - rbw * .14, rby + mm(2), rbFront + mm(.2));
  cyl(gantry, 'Filament lever post', mm(5), mm(24), M.shell, rb[0] + mm(17), rby + mm(36), rbz + mm(25));
  cyl(gantry, 'Filament lever handle', mm(5.5), mm(42), M.shell, rb[0] + mm(1), rby + mm(46), rbz + mm(25), 'x');
  cyl(gantry, 'Filament entry coupler', mm(4), mm(14), M.black, rb[1] - mm(8), rby + mm(33), rbz - mm(20));
  box(gantry, 'Gantry status light', mm(26), mm(3), mm(10), M.led, rb[0] + mm(26), rby - mm(27.5), rbz + mm(30)).castShadow = false; // bright white light under the box (rack and console photos)
  cyl(gantry, 'Toolhead cable elbow', mm(6), mm(16), M.black, rb[0] + mm(16), rby + mm(32), rbz - mm(32));

  // Toolhead (A1 hotend/toolhead is shared by the A2L). Nozzle tip at gantry-local y -62.5 mm, z +1 mm.
  const head = group(gantry, 'Moving X printhead', 0, 0, 0);
  const tipY = mm(-62.5);
  const hy = v => tipY + mm(v);         // height above the nozzle tip
  box(head, 'Tool carriage backplate', mm(50), mm(64), mm(16), M.capGray, 0, hy(70), railZ - mm(c.railD) / 2 - mm(6));
  const shroudH = c.label === 'A2L' ? 81 : 79; // A1 CAD front view: 79 mm tall; the A2L cover is squarer (close-up photo)
  slabXY(head, 'Extruder shroud', mm(52.7), mm(shroudH), mm(84.5), mm(6), M.shell.clone(), mm(-.6), hy(67.5 + (c.knobY - 65.5) / 2), mm(-23.25), mm(1.5)); // CAD: z -65.5..+19 mm
  for (const sx of [-1, 1]) { box(head, 'Toolhead side truss', mm(1), mm(46), mm(56), M.shell, sx * mm(26.9), hy(80), mm(-30));
    for (const [a, b2, c2] of [[[-25, -20], [25, -20], [-25, 20]], [[25, 20], [-25, 20], [25, -20]]]) { // two dark triangular openings
      const tri = new THREE.Shape([new THREE.Vector2(mm(a[0]), mm(a[1])), new THREE.Vector2(mm(b2[0]), mm(b2[1])), new THREE.Vector2(mm(c2[0]), mm(c2[1]))].map(v => v.multiplyScalar(.82)));
      const m = put(head, 'Toolhead truss opening', new THREE.ShapeGeometry(tri), M.holeDark, sx * mm(27.5), hy(80), mm(-30)); m.rotation.y = sx * Math.PI / 2; m.castShadow = false; }
    const brace = box(head, 'Toolhead side brace', mm(1.4), mm(6), mm(70), M.shellShade, sx * mm(27.2), hy(80), mm(-30)); brace.rotation.x = .68; }
  slabXY(head, 'Front cover panel', mm(44), mm(58 + (c.knobY - 65.5)), mm(1.2), mm(4), M.shellShade, mm(-1), hy(70 + (c.knobY - 65.5) / 2), mm(19.2));
  // Extruder knob: the brass ring seen through the round front window.
  const knob = cyl(head, 'Extruder knob window', mm(12.8), mm(1.5), M.holeDark, mm(6.4), hy(c.knobY), mm(19.6), 'z', 28);
  knob.castShadow = false;
  const ring = put(head, 'Extruder knob', new THREE.TorusGeometry(mm(10), mm(2.2), 10, 28), M.brass, mm(6.4), hy(c.knobY), mm(20.2));
  ring.castShadow = false;
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; cyl(head, 'Extruder knob lobe', mm(2.4), mm(2), M.brass, mm(6.4) + Math.cos(a) * mm(5), hy(c.knobY) + Math.sin(a) * mm(5), mm(20.6), 'z', 10); }
  if (c.label === 'A2L') { // A2L head front (close-up photo): slanted vents beside the knob, a round hole at top centre, and a window onto the black heatsink
    for (const s2 of [-1, 1]) for (let k = 0; k < 3; k++) { const v = box(head, 'A2L vent slot', mm(2), mm(12), mm(.6), M.holeDark, mm(6.4) + s2 * mm(13.5) + k * mm(2.6) * s2, hy(c.knobY) - mm(2), mm(19.9)); v.rotation.z = s2 * .45; v.castShadow = false; }
    cyl(head, 'A2L top hole', mm(2.2), mm(.6), M.holeDark, mm(-1), hy(103), mm(19.9), 'z', 12).castShadow = false;
    box(head, 'A2L heatsink window', mm(40), mm(11), mm(.6), M.black, mm(-1), hy(36), mm(19.6));
    for (let k = 0; k < 7; k++) box(head, 'A2L heatsink fin', mm(1.2), mm(9), mm(.8), M.midGray, mm(-16) + k * mm(5), hy(36), mm(19.9));
    box(head, 'A2L hotend mark', mm(5), mm(2), mm(.6), std(0xf2c230, .5, 0), mm(12), hy(33), mm(20.1));
  }
  // Lower cooling duct, hotend, nozzle, work light.
  slabXY(head, 'Cooling enclosure', mm(58), mm(24), mm(81), mm(4), M.capGray, mm(-.1), hy(14.4), mm(-26.5), mm(1)); // CAD: x -29..28.7, z -67..14 mm
  box(head, 'Hotend heater block', mm(20), mm(14), mm(18), M.black, 0, hy(9), mm(1));
  cyl(head, 'Brass nozzle', mm(1.2), mm(5), M.brass.clone(), 0, hy(2.5), mm(1), 'y', 12, mm(4));
  box(head, 'Toolhead work light', mm(8), mm(1), mm(4), M.led, mm(-18), hy(5.4), mm(14)).castShadow = false;
  const bl2 = label(head, 'Head logo', '▮▮', mm(6), mm(6), {color: '#d4d4d0', font: '700', px: 48});
  if (bl2) bl2.position.set(mm(-14), hy(18), mm(20.2));
  // Cutter fin on the right, PTFE coupler on top.
  slabXY(head, 'Cutter lever', mm(8.6), mm(24), mm(20), mm(2), M.shell, mm(30), hy(81), mm(8));
  cyl(head, 'PTFE coupler column', mm(9), mm(41.5), M.shell, mm(-1), hy(130), mm(-16), 'y', 18);
  cyl(head, 'Filament entry', mm(5), mm(8), M.black, mm(-1), hy(154), mm(-16));
  for (const s of [-1, 1]) cyl(head, 'Shroud ear', mm(5), mm(8), M.shell, s * mm(22), hy(108), mm(15), 'z', 14);

  // ---- Filament supply ----
  const reels = [];
  const headTop = local(root, head, mm(-1), hy(158), mm(-16));
  const crossTie = new THREE.Vector3(mm(-30), H - mm(c.crossH) / 2, tz + td / 2 + mm(4));
  if (machine.ams) {
    // AMS lite, rebuilt 19 Dec 2026 to Bambu's official dimension drawing (reference/bambu-exact/ams-lite/ams-lite-scale.png,
    // side view 0.4169 mm/px; audit section 3). OFFICIAL: 396.8 long x 342.3 high x 208 wide without spools, 436.3 x 364.6 with spools.
    // A slanted body on a stand; two spool axles at different heights (upper 259.7 high, 80.5 mm from the end; lower 134.7 high,
    // 315.6 mm from the end; 235.1 apart along the floor), two spools per axle, one on each side of the body.
    // Unit-local frame: x along the 396.8 side (x = u - 198.4, u measured from the drawing's left end), y up from the stand foot,
    // z across the 208 side (the spool axes). Seen from +z the upper axle is on the left, as on Titan-1 (IMG_2670).
    const [ax, ay, az] = machine.amsMount ?? [(machine.amsSide === 'left' ? mm(c.leftEnd - 50 - 104) : mm(c.rightBoxX[1] + 50 + 104)), 0, mm(c.baseZ)]; // beside the printer: 50 mm gap (A1 FAQ 50mm-dis.png; A2L manual p.26)
    const ams = group(root, 'AMS Lite', ax, ay, az);
    ams.rotation.y = machine.amsYaw ?? (machine.amsMount ? 0 : Math.PI / 2); // Bambu's floor placement: long side front-to-back beside the printer (A2L 802 = 544 + 50 + 208)
    if (machine.amsEuler) ams.rotation.set(machine.amsEuler[0], machine.amsEuler[1], machine.amsEuler[2], machine.amsEuler[3] ?? 'YXZ'); // HOME PATCH (20 Dec 2026): AMS lite hung under a shelf or turned on a post (Gabe's home, IMG_2841/2842/2843)
    const U = u => mm(u - 198.4), V = v => mm(v);                            // drawing (u, v) in mm -> unit-local metres
    const AX = [[80.5, 259.7], [315.6, 134.7]];                              // upper and lower spool axles (MEASURED circle centres)
    const bodyT = 30, standT = 34, R_END = 79.85;                            // lobe radius 79.85 + 1 mm bevel = 80.85, so the long side is 235.1 + 2 x 80.85 = 396.8 (OFFICIAL); body 30 and stand 34 thick: UNVERIFIED
    let lift = 0;                                                            // stand foot height above the mount point
    if (machine.amsTop) { // AMS lite on its stand on a black printed riser above the crossbar (Titan-1, IMG_2670). Riser sizes are photo estimates (UNVERIFIED).
      lift = mm(45);                                                         // photo: black block about 50 mm; 45 keeps the lower spools above the A2L head at full Z height
      const low = H - mm(c.crossH) - mm(4) - ay;                             // clamp from just under the crossbar up to the riser (AMS-local)
      box(ams, 'AMS top-mount bracket', mm(70), -low, mm(36), M.black, 0, low / 2, tz - mm(10) - az);   // sits on the back half of the crossbar, clear of the head
      box(ams, 'AMS top-mount bracket', mm(90), lift, mm(60), M.black, U(150), lift / 2, 0);            // riser under the stand leg
      box(ams, 'AMS top-mount bracket', mm(286), mm(6), mm(50), M.black, U(171.7), lift - mm(3), 0);     // plate under the 281 mm foot
    } else if (machine.amsShelf === 'wood') { // AMS lite standing on Gabe's brown wooden wall shelf (console photo)
      const plank = group(ams, 'Wall shelf support');
      plank.rotation.y = -(machine.yaw ?? 0);
      const depth = 5.2217 + machine.z + az*Math.cos(machine.yaw) - ax*Math.sin(machine.yaw) + .09;
      box(plank, 'Wooden wall shelf', .56, .018, depth, std(0x7a5233,.8,0), 0,-.009,.09-depth/2); // front edge stays behind the head at full height
      const clipY = H + mm(1) - ay, clipZ = tz - mm(5) - az;                 // white tube clip resting on the back of the crossbar, 1 mm clear of it and of the head
      box(ams, 'AMS crossbar clip', mm(40), mm(24), mm(24), M.amsWhite, 0, clipY + mm(12), clipZ);
    }
    const unit = group(ams, 'AMS lite unit', 0, lift, 0);
    // Body: two round lobes around the axles; the top edge is the straight tangent between them, the lower edge runs about 11 mm
    // inside the tangent (lower edge 70 mm below the axle line at u 85 and u 243, drawing). Slanted 28 deg.
    {
      const [A, B] = AX.map(([u, v]) => new THREE.Vector2(u, v)), d = B.clone().sub(A).normalize(), n = new THREE.Vector2(-d.y, d.x); // n = normal pointing up
      const r = R_END, hU = r, hD = 69, along = h => Math.sqrt(r * r - h * h);
      const s = new THREE.Shape(), P = (p) => [mm(p.x - 198.4), mm(p.y)];
      const a0 = A.clone().addScaledVector(n, hU).addScaledVector(d, along(hU)), b0 = B.clone().addScaledVector(n, hU).addScaledVector(d, -along(hU));
      const b1 = B.clone().addScaledVector(n, -hD).addScaledVector(d, -along(hD)), a1 = A.clone().addScaledVector(n, -hD).addScaledVector(d, along(hD));
      const ang = (C, p) => Math.atan2(p.y - C.y, p.x - C.x);
      s.moveTo(...P(a0)); s.lineTo(...P(b0));
      s.absarc(mm(B.x - 198.4), mm(B.y), mm(r), ang(B, b0), ang(B, b1), true);
      s.lineTo(...P(a1));
      s.absarc(mm(A.x - 198.4), mm(A.y), mm(r), ang(A, a1), ang(A, a0) - Math.PI * 2, true);
      const g = new THREE.ExtrudeGeometry(s, {depth: mm(bodyT - 2), bevelEnabled: true, bevelSize: mm(1), bevelThickness: mm(1), bevelSegments: 2, curveSegments: 18});
      g.translate(0, 0, -mm(bodyT - 2) / 2);
      put(unit, 'AMS lite body', g, M.amsWhite);
    }
    // Stand: leg from the floor up to an arm bolted along the body's lower edge, and a 281 mm foot (outline traced from the drawing).
    {
      const holeBothSides = M.holeDark.clone(); holeBothSides.side = THREE.DoubleSide;
      const pts = [[31.7, 0], [312, 0], [313, 4], [311.8, 9.2], [136.7, 32], [132.6, 48.8], [136.7, 59.2], [170, 130], [243, 94.6], [226.4, 157.2], [149.3, 194.7], [88, 177.2], [123.4, 158.4]];
      const s = new THREE.Shape(pts.map(([u, v]) => new THREE.Vector2(U(u), V(v))));
      const g = new THREE.ExtrudeGeometry(s, {depth: mm(standT - 2), bevelEnabled: true, bevelSize: mm(1), bevelThickness: mm(1), bevelSegments: 1, curveSegments: 4});
      g.translate(0, mm(1), -mm(standT - 2) / 2);                          // lift by the 1 mm bevel so the foot stands on y = 0
      put(unit, 'AMS stand', g, M.amsWhite);
      for (const tri of [[[120, 180.1], [147.2, 185.5], [140.9, 166.4]], [[153.4, 185.5], [176.4, 173], [151.4, 165.5]], [[161.8, 157.2], [180.5, 161.4], [184.7, 144.7]],
        [[188.9, 166.4], [211.8, 157.2], [197.2, 142.6]], [[201.4, 138.4], [222.2, 148.8], [226.4, 123.8]]]) for (const sz of [-1, 1]) { // the arm's triangular openings (drawing)
        const m = put(unit, 'AMS stand truss opening', new THREE.ShapeGeometry(new THREE.Shape(tri.map(([u, v]) => new THREE.Vector2(U(u), V(v))))), holeBothSides, 0, 0, sz * mm(standT / 2 + .3));
        m.castShadow = false;
      }
    }
    // Feeder hub on the top edge, tilted with the body: main block 88.7 x 46.2 at (235.3, 267.4), feeder module 54 x 37 at (254.9, 309.7) (drawing);
    // across the unit it carries feeders 1-2, the round logo button and feeders 3-4 (iso view). Hub width across, 190: UNVERIFIED.
    const tilt = Math.atan2(AX[1][1] - AX[0][1], AX[1][0] - AX[0][0]);      // -28.0 deg
    const hub = group(unit, 'AMS hub module', U(235.3 + 4 * .469), V(267.4 + 4 * .883), 0); hub.rotation.z = tilt; // 4 mm out along the edge normal: feeder tops at 340 like the drawing (overlay check)
    slabXY(hub, 'AMS hub block', mm(88.7), mm(46.2), mm(190), mm(6), M.amsWhite, 0, 0, 0, mm(1.5));
    const fm = [mm((254.9 - 235.3) * Math.cos(tilt) + (309.7 - 267.4) * Math.sin(tilt)), mm(23.1 + 18.5 - 1)]; // feeder module centre in hub axes: along-slope offset from the drawing, seated on the block
    for (const sz of [-1, 1]) slabXY(hub, 'AMS top feeders', mm(54), mm(37), mm(84), mm(8), M.amsWhite, fm[0], fm[1], sz * mm(52), mm(1.5));
    cyl(hub, 'AMS logo button', mm(15), mm(40), M.shellShade, fm[0], fm[1] + mm(2), 0, 'y', 24);
    const feederTops = [];
    for (const z of [-74, -30, 30, 74]) {                                    // four feeder caps on top of the feeder module
      const f = cyl(hub, 'AMS spool feeder', mm(16), mm(6), M.midGray, fm[0] + mm(4), fm[1] + mm(18.5 + 3), mm(z), 'y', 20);
      f.material = f.material.clone();                                       // own material: keeps the name 'AMS spool feeder' after batching
      feederTops.push(new THREE.Vector3(fm[0] + mm(4), fm[1] + mm(24), mm(z)));
    }
    const amsLabel = label(hub, 'AMS badge', 'AMS lite', mm(40), mm(8), {color: '#6b7073', font: '600'});
    if (amsLabel) amsLabel.position.set(0, 0, mm(95.5));
    // Spool holders: face disc 63.4 dia (drawing) at the body, collapsible drum out to the 208 mm width; spools centred 52.5 mm out.
    const kinds = machine.amsSpools ?? ['elegoo', 'elegoo', 'elegoo', 'elegoo'];
    const fills = machine.amsColors ?? ['brown', 'brown', 'brown', 'brown'];
    const spoolZ = mm(standT / 2 + 2 + SPOOLS.bambu.w / 2);
    let n = 0;
    // Build 19 traverses the reels in creation order: upper axle front, upper back, lower front, lower back (same order as before).
    for (const [u, v] of AX) for (const sz of [1, -1]) {
      const x = U(u), y = V(v);
      const drum = group(unit, 'AMS spool holder', x, y, sz * mm(bodyT / 2)); if (sz < 0) drum.rotation.y = Math.PI;
      cyl(drum, 'AMS holder base', mm(31.7), mm(4), M.amsWhite, 0, 0, mm(2), 'z', 28);
      cyl(drum, 'AMS holder drum', mm(25), mm(80), M.amsWhite, 0, 0, mm(42), 'z', 24);
      cyl(drum, 'AMS holder cap', mm(31.7), mm(7), M.shellShade, 0, 0, mm(104 - bodyT / 2 - 3.5), 'z', 28); // outer face at 104 = half of 208
      const r = spool(unit, x, y, sz * spoolZ, kinds[n], fills[n]);
      r.userData.slot = n; reels.push(r); n++;
    }
    // Build 19 orders AMS reels [slot2, slot1, slot3, slot4] (SLOT_TO_REEL = [1,0,2,3]).
    [reels[0], reels[1]] = [reels[1], reels[0]];
    // Four PTFE tubes, one per feeder, bundled out to the left of the frame and down to the 4-in-1 adapter clipped on the left tower top.
    const tubeMat = machine.tubeColor === 'white' ? M.ptfeWhite : M.ptfeGray;
    const adapter = new THREE.Vector3(...(machine.amsAdapter ?? [-fw / 2 - mm(28), H - mm(70), tz + mm(10)]));
    box(root, 'AMS 4-in-1 PTFE adapter', mm(22), mm(40), mm(30), M.black, adapter.x, adapter.y, adapter.z);
    root.updateMatrixWorld(true);
    const toRoot = v => root.worldToLocal(hub.localToWorld(v.clone()));
    const up = toRoot(new THREE.Vector3(0, 1, 0)).sub(toRoot(new THREE.Vector3()));   // feeder outlet direction
    const out4 = feederTops.map(toRoot), topY = Math.max(...out4.map(o => o.y));
    const left = Math.min(...out4.map(o => o.x)) - mm(230);
    out4.sort((a, b) => a.z - b.z).forEach((o, k) => {
      const off = (k - 1.5) * mm(6), lx = Math.min(left, adapter.x - mm(50));
      tubeMesh(root, 'PTFE feed bundle', [o.toArray(), o.clone().addScaledVector(up, mm(45)).toArray(), [(o.x + lx) / 2, topY + mm(75), az + off], [lx, (topY + adapter.y) / 2 + mm(40), adapter.z + off],
        [adapter.x - mm(30), adapter.y + mm(60), adapter.z + off], [adapter.x, adapter.y + mm(20), adapter.z + off * .3]], mm(2), tubeMat, 40);
    });
    if (machine.tubeTies) for (const f of [.35, .7]) { // black twist ties on the bundle (Titan-2 console photo)
      const lx = Math.min(left, adapter.x - mm(50)), yy = adapter.y + (topY + mm(50) - adapter.y) * (1 - f);
      put(root, 'Tube tie', new THREE.TorusGeometry(mm(14), mm(2), 6, 16), M.black, lx + (adapter.x - lx) * (1 - f) * .2, yy, adapter.z).rotation.x = Math.PI / 2; }
    liveTube(root, 'PTFE feed', () => {
      const h = headTop(), a = adapter.clone().add(new THREE.Vector3(0, mm(-20), 0));
      return [a, a.clone().add(new THREE.Vector3(mm(20), mm(-30), mm(10))), new THREE.Vector3((a.x + h.x) / 2, Math.max(h.y, a.y) + mm(40), (a.z + h.z) / 2), h.clone().add(new THREE.Vector3(0, mm(35), 0)), h];
    }, mm(2), tubeMat);
  } else if (machine.spool !== false) {
    const ext = machine.extSpool;
    let reel, exit;
    if (ext) {
      // Wall coordinates from the photo layout, independent of the printer yaw.
      // Keep one axis for the pair over the rack, no second set in furnishings.
      const frame = group(root, 'External spool holder');
      if (ext.wall) {
        frame.rotation.y = -(machine.yaw ?? 0);
        frame.position.fromArray(ext.wall).sub(new THREE.Vector3(machine.x,machine.y,machine.z))
          .applyAxisAngle(new THREE.Vector3(0,1,0), frame.rotation.y);
        if (!ext.shared) {
          const dz = -5.2217 - ext.wall[2], dx = ext.side ? -.095 : 0;
          slabXY(frame, 'Spool holder wall plate', .06, .06, .006, .006, M.spoolBlack, dx, 0, dz + .003);
          const end = ext.side ? 0 : ext.shaft;
          cyl(frame, 'Spool holder rod', .012, end - dz, M.spoolBlack, dx, 0, (dz+end)/2, 'z', 16);
          if (ext.side) cyl(frame, 'Horizontal spindle', .011, .319, M.spoolBlack, dx+.1595, 0, 0, 'x', 16);
        }
      } else frame.position.fromArray(ext.at);
      const holder = group(frame, 'Spindle');
      if (ext.side) holder.rotation.y = Math.PI / 2;
      else if (ext.yaw) holder.rotation.y = ext.yaw;
      if (ext.arm) {
        cyl(holder,'Spool holder rod',.014,mm(SPOOLS[ext.kind ?? 'bambu'].w+60),M.shell,0,0,-.020,'z',16);
        tubeMesh(root, 'Spool arm', [[ext.at[0] + mm(40), H, tz], [ext.at[0] + mm(25), (H + ext.at[1]) / 2, tz - mm(10)], [ext.at[0], ext.at[1], ext.at[2] - mm(SPOOLS[ext.kind ?? 'bambu'].w / 2 + 35)]], mm(8), M.shell, 10);
        tubeMesh(root, 'Tube guide arm', [[mm(10), H, tz], [mm(45), H + mm(40), tz + mm(8)], [mm(70), H + mm(70), tz + mm(14)]], mm(5), M.shell, 6);
      }
      reel = spool(holder, 0, 0, 0, ext.kind ?? 'bambu', ext.color ?? 'black');
      // The feed stays tangent to the winding as the drum rotates.
      exit = ext.wall ? local(root, holder, .105, -.059, 0) : local(root,holder, 0, mm(SPOOLS[(ext.kind ?? 'bambu')].od * .42), 0);
    } else {
      // Bambu A1 stock side holder on the left tower top (spool axis along X, hanging off the frame side).
      const holder = group(root, 'External spool holder', -towerX - tw / 2 - mm(8), H - mm(40), tz);
      box(holder, 'Spool holder bracket', mm(16), mm(48), mm(40), M.capGray, 0, mm(10), 0);
      cyl(holder, 'Spool holder axle', mm(14), mm(95), M.shell, mm(-50), mm(-20), 0, 'x', 18);
      reel = spool(holder, mm(-52), mm(-20), 0, 'bambu', machine.spoolColor ?? 'black');
      reel.rotation.y = Math.PI / 2;
      exit = local(root, holder, mm(-52), mm(-20 + 84), mm(30));
    }
    reels.push(reel);
    const tie = new THREE.Vector3(...(machine.tubeTie ?? [crossTie.x, crossTie.y, crossTie.z]));
    liveTube(root, 'PTFE feed', () => {
      const e = exit(), h = headTop();
      const sag = new THREE.Vector3((tie.x + h.x) / 2, Math.min(tie.y, h.y + mm(95)), (tie.z + h.z) / 2 + mm(10));
      return [e, e.clone().lerp(tie, .5).add(new THREE.Vector3(0, mm(15), 0)), tie, sag, h.clone().add(new THREE.Vector3(0, mm(30), 0)), h];
    }, mm(2), machine.tubeColor === 'white' ? M.ptfeWhite : M.ptfeBlack);
    // the twist tie on the crossbar
    put(root, 'Tube tie', new THREE.TorusGeometry(mm(8), mm(1.6), 6, 16), M.cardboard, tie.x, tie.y, tie.z).rotation.y = Math.PI / 2;
  }

  // Black hose looping up behind the base (A1 CAD side view: back 195 mm, up to 139 mm; also seen behind Bones' bed).
  if (c.antenna && machine.antenna !== false) { const b = bz - bd / 2; tubeMesh(root, 'Rear cable stalk', [[mm(-67), mm(45), b + mm(4)], [mm(-67), mm(43), b - mm(90)], [mm(-67), mm(62), b - mm(168)], [mm(-67), mm(118), b - mm(195)], [mm(-67), mm(139), b - mm(160)], [mm(-67), mm(118), b - mm(80)], [mm(-67), mm(84), b - mm(20)], [mm(-67), mm(74), b + mm(14)]], mm(4.5), M.black, 28); }

  // Toolhead cable: black, from the back of the head up over the rail into the elbow on the right motor box
  // (all rack and console photos). On Bones and Hawk it runs through the crossbar tie with the PTFE tube.
  const cableStart = local(root, head, mm(10), hy(116), mm(-52)), cableEnd = local(root, gantry, rb[0] + mm(16), rby + mm(40), rbz - mm(32));
  const cableTie = machine.extSpool ? new THREE.Vector3(crossTie.x + mm(12), crossTie.y, crossTie.z) : null;
  liveTube(root, 'Toolhead cable', () => {
    const a = cableStart(), e = cableEnd(), up = new THREE.Vector3(0, mm(60), 0);
    const mid = cableTie ?? new THREE.Vector3((a.x + e.x) / 2, Math.max(a.y, e.y) + mm(100), (a.z + e.z) / 2 - mm(10));
    return [a, a.clone().add(up), mid, e.clone().add(new THREE.Vector3(mm(-10), mm(55), 0)), e];
  }, mm(3.6), M.black, 48);
  if (machine.wasteBin) { const [wx, wz, ww, wd, wh] = machine.wasteBin; // black printed waste bin beside the base (photos; size estimated)
    slabXZ(root, 'Waste bin', mm(ww), mm(wd), mm(wh), mm(6), M.black, mm(wx), 0, mm(wz), mm(1)); }

  bambuScreen(root, c);

  const resetX = machine.homeX ?? 0, resetY = mm(c.gantryHome), resetBed = .001;
  let previousFilament = 0;
  function home() {
    previousFilament = 0; head.position.x = resetX; gantry.position.y = resetY; bed.position.z = resetBed;
    reels.forEach(r => { r.rotation.z = 0; });
  }
  function feed(filamentMm, tool) {
    const reel = reels[Math.min(tool, reels.length - 1)];
    if (reel) reel.rotation.z -= Math.max(0, filamentMm - previousFilament) / (machine.ams ? 64 : 65);
    previousFilament = filamentMm;
  }
  return {group: root, feed, home};
}

// ---------- ELEGOO OrangeStorm Giga ----------
// Rebuilt 19 Dec 2026 from ELEGOO's own sources (../reference/giga-exact/GIGA-EXACT-DIMENSIONS.md):
// user manual V1.9 + multi-head manual V1.1, ELEGOO's BOM exploded-view PDF (Jaycar), the official straight-on front
// render (scale 1.4554 mm/px from the 1224 mm width) and the Klipper printer.cfg. Gabe's own additions (casters, plywood
// top shelf on printed risers, side spool shelf, floor spools, tube clips, basket, sign) come from the shop 360 photos
// (../reference/giga-shop/) and are marked "shop".
// Frame: 60 mm uprights; top front/rear profiles 1104 x 50 x 34; base 1224 x 1164 x 70 (3060R profiles); four Z columns
// (lead screw + guide rod each, 2 per side, about 500 mm apart, belt-driven by one motor per side); moving XY gantry of
// 3030 profiles; X beam with the dual-head mounting plate (479 x 66 x 39, heads 409 mm apart).
function gigaGusset(lattice) {
  // Triangular corner bracket with cut-outs (ELEGOO's cast "lattice" corner brackets). Legs along +x and +y, 8 mm thick.
  const L = lattice, s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, L * .16); s.lineTo(L * .16, L); s.lineTo(0, L); s.closePath();
  const hole = pts => { const h = new THREE.Path(); h.moveTo(...pts[0]); for (const p of pts.slice(1)) h.lineTo(...p); h.closePath(); s.holes.push(h); };
  const a = L * .22, b = L * .78;
  hole([[a, a * .55], [b - a * .2, a * .55], [a, b - a * .2]]);
  hole([[a * 1.15, b * .95 - a * .1], [b * .95 - a * .1, a * 1.15], [b * .9, b * .9 - a * .55], [b * .9 - a * .55, b * .9]].map(([x, y]) => [Math.min(x, L * .86), Math.min(y, L * .86)]));
  const g = new THREE.ExtrudeGeometry(s, {depth: mm(8), bevelEnabled: false, curveSegments: 4});
  g.translate(0, 0, -mm(4));
  return g;
}
function gigaSpoolHolder(parent, name, x, z) {
  // ELEGOO 5 kg spool holder: 252 x 174 x 75 orange tray, infinity logo on the long face, two steel rollers (ELEGOO listing).
  const g = group(parent, name, x, 0, z);
  slabXZ(g, 'Spool holder tray', mm(252), mm(174), mm(61), mm(10), M.gigaOrange, 0, 0, 0, mm(2));
  // Recess under the drum. The rollers sit on bearing blocks at each end.
  for (const x of [-.078,.078]) for (const z of [-.08,.08])
    box(g,'Roller support',.03,.014,.01,M.gigaOrange,x,.068,z);
  const l = label(g, 'Spool holder logo', '∞', mm(30), mm(16), {color: '#f4f4f0', font: '700', px: 64}); if (l) l.position.set(mm(60), mm(28), mm(87.3));
  for (const s of [-1, 1]) cyl(g, 'Spool holder roller', mm(11), mm(170), M.steel, s * mm(78), mm(75), 0, 'z', 16);
  return g;
}
function gigaPrinter(machine) {
  const root = new THREE.Group();
  const G = GIGA;
  const X = mm(G.w / 2), Z = mm(G.d / 2), P = mm(G.post);
  const B = mm(machine.gigaCasters === false || machine.gigaStock ? G.feet : G.casters);   // floor -> underside of the base
  const deck = B + mm(G.baseFace);                                      // top of the base deck
  const FT = B + mm(G.frameAboveBase);                                  // top of the frame
  const ux = X - P / 2, uz = Z - P / 2;                                 // upright centres
  const white = M.gigaWhite, gussetMat = M.gigaWhite.clone(); gussetMat.side = THREE.DoubleSide;

  // ---- Base: 1224 x 1164 x 70, rounded 3060R corners; deck; front port panel; side handles; Gabe's casters ----
  slabXZ(root, 'Base frame', mm(G.w), mm(G.d), mm(G.baseFace), mm(12), white, 0, B, 0, mm(2));
  box(root, 'Base deck', mm(1104), mm(2), mm(1044), M.gigaInner, 0, deck + mm(1), 0);
  for (const x of [-352, -211, -71, 63, 204, 346]) cyl(root, 'Panel screw', mm(4.5), mm(1.2), M.steel, mm(x), B + mm(47), Z + mm(.6), 'z', 12);
  box(root, 'USB port', mm(14), mm(7), mm(1), M.black, mm(407), B + mm(35), Z + mm(.6));
  cyl(root, 'E-stop switch', mm(11), mm(4), M.gigaInner, mm(454), B + mm(35), Z + mm(1.8), 'z', 24);
  cyl(root, 'E-stop switch', mm(6), mm(3), M.screw, mm(454), B + mm(35), Z + mm(4.5), 'z', 18);
  cyl(root, 'Screen port', mm(9), mm(6), M.screw, mm(546), B + mm(35), Z + mm(3), 'z', 18);
  for (const [t, x] of [['USB drive', 407], ['E-Stop switch', 454], ['Screen', 546]]) {
    const l = label(root, 'Panel lettering', t, mm(38), mm(5), {color: '#6f7274', font: '500'}); if (l) l.position.set(mm(x), B + mm(58), Z + mm(.7));
  }
  for (const sx of [-1, 1]) for (const z of [-390, -130, 130, 390]) { // side handle holes with yellow labels (shop 360 photo 078)
    const h = cyl(root, 'Base side hole', mm(7), mm(1), M.black, sx * (X + mm(.6)), B + mm(24), mm(z), 'x', 16); h.castShadow = false;
    box(root, 'Yellow warning label', mm(.6), mm(12), mm(30), M.gigaOrange, sx * (X + mm(.5)), B + mm(50), mm(z));
  }
  if (machine.gigaCasters === false || machine.gigaStock) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // ELEGOO adjustable feet: steel stem, orange-ringed pad
      const fx = sx * (X - mm(47)), fz = sz * (Z - mm(47));
      const dome = put(root, 'Adjustable foot', new THREE.SphereGeometry(mm(30), 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), M.capGray, fx, 0, fz); dome.scale.y = 20 / 30; // grey dome pad about 60 x 20
      cyl(root, 'Foot rubber ring', mm(30.5), mm(3), M.gigaOrange, fx, mm(2), fz, 'y', 32);
      cyl(root, 'Foot stem', mm(8), B - mm(18), M.screw, fx, mm(18) + (B - mm(18)) / 2, fz, 'y', 12);
    }
  } else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // shop: Gabe's Giga sits on black casters (X5 photo 078)
      const cx = sx * (X - mm(G.casterInset)), cz = sz * (Z - mm(G.casterInset));
      box(root, 'Caster plate', mm(64), mm(4), mm(64), M.steel, cx, B - mm(2), cz);
      box(root, 'Caster fork', mm(34), mm(26), mm(40), M.black, cx, B - mm(17), cz);
      cyl(root, 'Caster wheel', mm(G.casterWheel / 2), mm(26), M.rubber, cx, mm(G.casterWheel / 2), cz, 'x', 24);
    }
  }

  // ---- Four 60 mm uprights with ELEGOO's graphics ----
  const frameH = FT - deck;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    slabXZ(root, 'Corner upright', P, P, frameH, mm(6), white, sx * ux, deck, sz * uz, mm(1));
    for (const k of [-1, 1]) box(root, 'Upright slot', mm(.6), frameH - mm(40), mm(6), M.gigaInner, sx * (ux - P / 2 - mm(.2)), deck + frameH / 2, sz * uz + k * mm(15));
  }
  const frontFace = Z + mm(.6), sideFace = X + mm(.6);
  const deco = (put2, outer) => { // one upright face: text, circuit lines, accent, icons, hazard stripes (front render, section 3a)
    const t = label(root, 'Post lettering', 'CREATE THE FUTURE', mm(223), mm(11), {color: '#2a2d2f', font: '700', vertical: true, letter: 5});
    if (t) put2(t, 2, FT - mm(400 + 111.5)); // front render: 400 to 623 mm below the frame top, letters 10 mm
    const line = (o, y0, y1) => { const m = box(root, 'Post line', mm(1.4), y1 - y0, mm(.4), M.hazard, 0, (y0 + y1) / 2, 0); put2(m, o); };
    line(-18, FT - mm(380), FT - mm(40)); line(-18, deck + mm(260), FT - mm(830));
    { const m = box(root, 'Post line', mm(1.4), mm(540), mm(.4), M.gigaOrange, 0, FT - mm(570), 0); put2(m, 20); } // long orange trace (front render)
    const acc = box(root, 'Post accent', mm(4), mm(80), mm(.5), M.gigaOrange, 0, FT - mm(707), 0); put2(acc, 20);
    for (let i = 0; i < 3; i++) { const ic = box(root, 'Post icon', mm(7), mm(7), mm(.4), i === 2 ? M.gigaOrange : M.capGray, 0, FT - mm(805 + i * 11), 0); put2(ic, -6); }
    for (let i = 0; i < 12; i++) { const h = box(root, 'Hazard stripe', mm(22), mm(4), mm(.5), M.hazard, 0, deck - mm(70) + mm(95) + i * mm(11.5), 0); put2(h, 6); h.rotation.z = .65; }
    for (const y of [FT - mm(30), deck + mm(40)]) { const d = cyl(root, 'Post screw cap', mm(3), mm(.5), M.hazard, 0, y, 0, 'z', 10); put2(d, -14); }
  };
  for (const sx of [-1, 1]) {
    // front faces of the two front uprights (text reads top to bottom, inner edge toward the middle)
    deco((m, o, y) => { m.position.x = sx * (ux - o * mm(1)) * 1 + (o === 2 ? -sx * mm(2) : 0); if (y !== undefined) m.position.y = y; m.position.z = frontFace + mm(.3); });
    // outer side faces of the front uprights (official 3/4 render)
    deco((m, o, y) => { m.rotation.y = sx * Math.PI / 2; m.position.x = sx * (sideFace + mm(.3)); if (y !== undefined) m.position.y = y; m.position.z = uz + sx * 0 - o * mm(1) * 1; });
  }
  // hazard stripes on the rear uprights too (front render shows them on all four)
  for (const sx of [-1, 1]) for (let i = 0; i < 12; i++) { const h = box(root, 'Hazard stripe', mm(.5), mm(4), mm(22), M.hazard, sx * (sideFace + mm(.3)), deck + mm(25) + i * mm(11.5), -uz); h.rotation.x = .65; }

  // ---- Side frames (one per side): top and bottom profiles between the uprights, lattice corner brackets ----
  const railLen = mm(G.d) - 2 * P;
  for (const sx of [-1, 1]) {
    // 2 mm rounded long edges on the powder-coated profiles (Codex review Rec 09; ELEGOO's renders show softened profile edges)
    slabXY(root, 'Side top profile', mm(50), mm(G.topRailH), railLen, mm(2), white, sx * ux, FT - mm(G.topRailH) / 2, 0);
    slabXY(root, 'Side bottom profile', mm(50), mm(30), railLen, mm(2), white, sx * ux, deck + mm(15), 0);
  }
  // Top front / rear profiles: 1104 x 50 x 34 (manual p.3 drawing). The rear one carries 4 hole pairs for spool arms.
  for (const sz of [-1, 1]) slabZY(root, sz > 0 ? 'Top front profile' : 'Top rear profile', mm(50), mm(G.topRailH), mm(G.w) - 2 * P, mm(2), white, 0, FT - mm(G.topRailH) / 2, sz * (Z - mm(25)));
  for (const x of [252, 452, 652, 852]) for (const k of [-1, 1]) cyl(root, 'Spool arm hole', mm(2.2), mm(.6), M.holeDark, mm(x - 552 + k * 20), FT + mm(.3), -(Z - mm(25)) + mm(8), 'y', 10).castShadow = false;
  // Top junction boards (L plates bolted over each top corner)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(root, 'Top junction board', mm(180), mm(3), mm(50), M.gigaInner, sx * (X - mm(90)), FT + mm(1.5), sz * (Z - mm(25)));
    box(root, 'Top junction board', mm(50), mm(3), mm(180), M.gigaInner, sx * (X - mm(25)), FT + mm(1.5), sz * (Z - mm(90)));
    for (const [dx, dz] of [[20, 25], [60, 25], [25, 20], [25, 60]]) cyl(root, 'Junction bolt', mm(4.5), mm(3), M.screw, sx * (X - mm(dx)), FT + mm(4), sz * (Z - mm(dz)), 'y', 10);
  }
  const ELEGOO = label(root, 'Frame wordmark', 'ELEGOO', mm(118), mm(20), {color: '#3b3f42', font: '700', letter: 6}); // the real logo joins the OO into an infinity loop
  if (ELEGOO) ELEGOO.position.set(0, FT - mm(G.topRailH) / 2, Z + mm(.7));
  // Lattice corner brackets: top 70 mm, bottom 95 mm, in the front/back planes and in both side planes.
  const gTop = gigaGusset(mm(70)), gBot = gigaGusset(mm(80)); // manual Diagram 4: bottom brackets about 80 x 78
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (const [g, y, up] of [[gTop, FT - mm(G.topRailH), -1], [gBot, deck + mm(30), 1]]) {
      // Turn (not mirror) each bracket so its legs point along (a, up); mirroring with a negative scale flipped the normals.
      const quad = (a, u) => new THREE.Quaternion().setFromEuler(new THREE.Euler(a > 0 && u < 0 ? Math.PI : 0, a < 0 && u > 0 ? Math.PI : 0, a < 0 && u < 0 ? Math.PI : 0));
      const a = put(root, 'Corner bracket', g, gussetMat, sx * (X - P), y, sz * (Z - mm(30))); a.quaternion.copy(quad(-sx, up));           // front/back plane
      const b = put(root, 'Corner bracket', g, gussetMat, sx * ux, y, sz * (Z - P));
      b.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2).multiply(quad(sz, up)); // side plane
    }
  }

  // ---- Z columns: per side a front and a rear column (guide rod + lead screw), bearing blocks, belt loop, one motor ----
  const colX = mm(G.zColX), colTop = FT - mm(G.topRailH), colBot = deck + mm(30), colLen = colTop - colBot;
  for (const sx of [-1, 1]) {
    for (const zc of G.zCols) {
      const zr = mm(zc + 19), zs = mm(zc - 19);
      cyl(root, 'Z guide rod', mm(10), colLen, M.alu, sx * colX, colBot + colLen / 2, zr, 'y', 20);
      cyl(root, 'Z leadscrew', mm(6), colLen - mm(20), M.alu, sx * colX, colBot + colLen / 2, zs, 'y', 14);
      for (const [y, n] of [[colTop - mm(12), 'Z top bearing block'], [colBot + mm(10), 'Z bottom bearing block']]) box(root, n, mm(50), mm(22), mm(86), M.gigaInner, sx * colX, y, mm(zc));
      cyl(root, 'Z belt pulley', mm(16), mm(14), M.alu, sx * colX, colBot + mm(30), zs, 'y', 24);
    }
    const [zf, zb] = G.zCols.map(v => mm(v - 19));
    for (const k of [-1, 1]) box(root, 'Z belt', mm(2), mm(10), Math.abs(zf - zb), M.black, sx * colX + k * mm(16), colBot + mm(30), (zf + zb) / 2);
    box(root, 'Z motor', mm(42), mm(48), mm(42), M.black, sx * colX, colBot + mm(24), mm(G.zCols[1] - 95));
    cyl(root, 'Z motor pulley', mm(7), mm(12), M.alu, sx * colX, colBot + mm(54), mm(G.zCols[1] - 95), 'y', 16);
  }

  // ---- Bed: four 410 x 410 PEI plates (2 x 2, 820 x 820) on four heated-bed assemblies; Gabe's blue tape border ----
  const plateTop = B + mm(G.plateAboveBase), bedZ = mm(G.bedZ);
  box(root, 'Heated bed assembly', mm(826), plateTop - deck - mm(6), mm(826), M.gigaInner, 0, deck + (plateTop - deck - mm(6)) / 2, bedZ);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(root, 'Bed corner mount', mm(70), plateTop - deck, mm(70), white, sx * mm(440), deck + (plateTop - deck) / 2, bedZ + sz * mm(440));
  const half = mm(G.plate / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const panel = group(root, 'Fixed PEI heatbed panel', sx * half, plateTop - .0044, bedZ + sz * half);
    slabXZ(panel, 'Textured build plate', mm(G.plate - 1), mm(G.plate - 1), mm(1.2), mm(4), (machine.plate === 'gold' || machine.gigaStock ? M.plateSmooth : M.plateDark).clone(), 0, .0032, 0);
  }
  // ---- Moving Z gantry (rides the four Z columns): 3030 frame, Y rails, Y drive, Y drag chain ----
  const plateY = plateTop;
  const gantryHome = machine.gantryHome !== undefined ? mm(machine.gantryHome) : plateY + mm(70 + 93); // nozzle 70 mm over the plate, as photographed
  const lift = group(root, 'Moving Z gantry', 0, gantryHome, 0);
  for (const sx of [-1, 1]) {
    for (const zc of G.zCols) {
      box(lift, 'Z connection board', mm(70), mm(8), mm(110), M.gigaInner, sx * mm(G.zColX - 12), mm(-22), mm(zc));
      cyl(lift, 'Z linear bearing', mm(17), mm(60), M.alu, sx * colX, mm(-8), mm(zc + 19), 'y', 20);
      cyl(lift, 'Z leadscrew nut', mm(22.5), mm(6), M.brass, sx * colX, mm(-4), mm(zc - 19), 'y', 24); // gold flange nut, about 45 across (front render)
      cyl(lift, 'Z leadscrew nut', mm(11), mm(18), M.brass, sx * colX, mm(-16), mm(zc - 19), 'y', 16);
    }
    box(lift, 'Y side profile', mm(30), mm(30), mm(1040), white, sx * mm(530), 0, 0);
    box(lift, 'Y linear rail', mm(15), mm(12), mm(1000), M.steel, sx * mm(530), mm(21), 0);
    box(lift, 'Y belt', mm(2), mm(10), mm(1000), M.black, sx * mm(548), mm(4), 0);
  }
  for (const sz of [-1, 1]) {
    box(lift, sz > 0 ? 'Y front profile' : 'Y back profile', mm(1052), mm(30), mm(30), white, 0, 0, sz * mm(505));
    for (const sx of [-1, 1]) slabXZ(lift, 'Profile end cap', mm(14), mm(34), mm(32), mm(6), M.gigaInner, sx * mm(533), mm(-16), sz * mm(505), mm(1));
  }
  cyl(lift, 'Y cross shaft', mm(4), mm(1040), M.steel, 0, mm(22), mm(-478), 'x', 12);
  box(lift, 'Y motor', mm(42), mm(42), mm(48), M.black, mm(150), mm(-10), mm(-455));
  for (let i = 0; i < 36; i++) box(lift, 'Y drag chain', mm(26), mm(19), mm(24), M.chain, mm(553), mm(28), mm(-470) + i * mm(26));
  { // Vertical Z drag chain at the right side-frame plane (front render): fixed end low on the base, folds up to the gantry.
    const chainTex = (() => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = 8; c.height = 32; const x = c.getContext('2d');
      x.fillStyle = '#151617'; x.fillRect(0, 0, 8, 32); x.fillStyle = '#2c2e30'; x.fillRect(0, 27, 8, 5); const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; return t; })();
    const chainMat = new THREE.MeshStandardMaterial({color: 0xffffff, roughness: .7, metalness: .05, map: chainTex});
    const fixedY = deck + mm(60), cx = mm(G.zColX), cz = mm(-330);
    for (const [name, dz] of [['Vertical drag chain', -mm(16)], ['Vertical drag chain', mm(16)]]) {
      const run = box(root, name, mm(26), 1, mm(19), chainMat, cx, 0, cz + dz);
      const fit = () => { // the two runs of the loop share the travel: bottom of the loop half way down
        const top = lift.position.y - mm(20), bottom = dz < 0 ? fixedY : (fixedY + top) / 2 - mm(30);
        const len = Math.max(mm(20), dz < 0 ? (top + fixedY) / 2 - fixedY : top - bottom);
        run.scale.y = len; run.position.y = (dz < 0 ? fixedY : bottom) + len / 2; if (chainTex) chainTex.repeat.set(1, len / mm(21));
      };
      fit(); run.onBeforeRender = fit;
    }
  }
  const beam = group(lift, 'Moving Y bridge', 0, 0, mm(-100));
  box(beam, 'X axis profile', mm(1060), mm(40), mm(40), M.alu, 0, mm(52), 0);
  box(beam, 'X linear rail', mm(1000), mm(12), mm(15), M.steel, 0, mm(78), mm(8));
  box(beam, 'X belt', mm(1000), mm(10), mm(2), M.black, 0, mm(52), mm(21));
  for (const s of [-1, 1]) box(beam, 'Y carriage', mm(60), mm(22), mm(70), M.gigaInner, s * mm(530), mm(30), 0);
  box(beam, 'X motor', mm(42), mm(42), mm(48), M.black, mm(505), mm(100), mm(-10));
  { // X drag chain on top of the beam: lower run, U-turn, upper run back (manual XY drawing, X5 079)
    // U-turn sits left of the carriage; both runs go right to the fixed end by the X motor (front render, X5 079).
    const pts = []; for (let i = 0; i < 16; i++) pts.push([mm(-100) + i * mm(25), mm(84)]);
    for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 + k / 6 * Math.PI; pts.push([mm(-100) + Math.cos(a) * mm(40), mm(124) - Math.sin(a) * mm(40)]); }
    for (let i = 1; i < 23; i++) pts.push([mm(-100) + i * mm(25), mm(164)]);
    for (const [x, y] of pts) box(beam, 'X drag chain', mm(24), mm(18), mm(26), M.chain, x, y, mm(-4)); }
  const carriage = group(beam, 'Paired X printheads');
  // Dual printhead mounting plate 479 x 66 (ELEGOO) with its row of round lightening holes (X5 photo 079).
  // HOME PATCH (20 Dec 2026): machine.gigaHeads = 4 fits ELEGOO's quad plate 678 x 39 x 66 with head pockets at -303.7 / -103.3 / +103.3 / +303.7 mm
  // (multi-head manual p.2 drawing scaled by the official 678 mm: spacing 200.4 / 206.6 / 200.4). Default stays the dual plate (Build 19).
  const quad = machine.gigaHeads === 4, plateW = quad ? 678 : 479, plateHalfHoles = quad ? 7 : 4;
  box(carriage, quad ? 'Quad head mounting plate' : 'Dual head mounting plate', mm(plateW), mm(66), mm(6), white, 0, mm(55), mm(30));
  box(carriage, quad ? 'Quad head mounting plate' : 'Dual head mounting plate', mm(plateW), mm(6), mm(39), white, 0, mm(85), mm(14));
  for (let i = -plateHalfHoles; i <= plateHalfHoles; i++) cyl(carriage, 'Plate hole', mm(11), mm(1), M.holeDark, mm(i * 41), mm(52), mm(33.2), 'z', 18).castShadow = false;
  for (const s of [-1, 1]) box(carriage, 'Plate end pocket', mm(34), mm(26), mm(1), M.holeDark, s * mm(quad ? 303.7 : 204.5), mm(52), mm(33.2)).castShadow = false; // 34 x 26 at 409 mm centres (ELEGOO multi-head kit)
  for (const x of (quad ? [-331, -279, 279, 331] : [-232, -180, 180, 232])) for (const y of [92, 18]) box(carriage, 'Plate tab', mm(14), mm(10), mm(6), white, mm(x), mm(y), mm(30));
  const spacing = mm(machine.headSpacing ?? G.headSpacing);
  const headSlots = quad ? [[1, -303.7], [2, -103.3], [3, 103.3], [4, 303.7]].map(([i, x]) => [i, mm(x)]) : [[1, -spacing / 2], [2, spacing / 2]];
  for (const [i, hx] of headSlots) {
    const head = group(carriage, `Printhead ${i}`, hx, mm(-28), mm(51));
    box(head, 'Extruder backplate', mm(62), mm(96), mm(10), M.gigaInner, 0, mm(14), mm(-32));
    if (machine.gigaStock && !['gabe', 'home'].includes(machine.gigaHeadStyle)) {
      // ELEGOO stock head: stepped orange shell, infinity logo, chevron vents, white hatch panel low on the front (ELEGOO kit images).
      slabXY(head, 'Orange printhead shell', mm(87), mm(70), mm(62), mm(10), M.gigaOrange, 0, mm(-9), 0, mm(2));
      slabXY(head, 'Printhead top cap', mm(64), mm(40), mm(54), mm(8), M.gigaOrange.clone(), 0, mm(46), mm(-3), mm(2));
      const lg = label(head, 'Head logo', '∞', mm(22), mm(14), {color: '#f4f4f0', font: '700', px: 64}); if (lg) lg.position.set(0, mm(48), mm(24.2));
      for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) { const v = box(head, 'Head chevron vent', mm(16), mm(2.2), mm(.6), M.gigaInner, sd * mm(24), mm(18 - k * 5), mm(31.3)); v.rotation.z = sd * .55; }
      for (let k = 0; k < 3; k++) box(head, 'Head chevron vent', mm(26), mm(2), mm(.6), M.gigaInner, 0, mm(10 - k * 5), mm(31.3));
      box(head, 'Head hatch panel', mm(24), mm(14), mm(.6), M.gigaWhite, 0, mm(-30), mm(31.3));
    } else if (machine.gigaHeadStyle === 'home') {
      // IMG_2855 and IMG_2887 show the orange shroud removed, a centered
      // pancake motor and a tall perforated steel shield with fans at its sides.
      box(head, 'Exposed extruder body', mm(51), mm(94), mm(49), M.gigaInner, 0, mm(16), mm(4));
      slabXY(head, 'Orange top bracket', mm(59), mm(22), mm(46), mm(5), M.gigaOrange, 0, mm(64), mm(2), mm(1));
      for (const side of [-1, 1]) {
        const x = side * mm(32);
        slabXY(head, 'Part-cooling fan housing', mm(19), mm(52), mm(37), mm(4), M.capGray, x, mm(-9), mm(14), mm(1));
        cyl(head, 'Side fan intake', mm(15.5), mm(2), M.black, side*mm(42), mm(-7), mm(14), 'x', 22);
        cyl(head, 'Side fan hub', mm(6), mm(2), M.capGray, side*mm(43), mm(-7), mm(14), 'x', 16);
        box(head, 'Orange cooling duct outlet', mm(14), mm(11), mm(35), M.gigaOrange, x, mm(-38), mm(15));
      }
      cyl(head, 'Round exposed extruder motor', mm(21), mm(13), M.steel, 0, mm(52), mm(35), 'z', 30);
      cyl(head, 'Extruder motor pin', mm(2), mm(1.4), M.steel, 0, mm(52), mm(42.2), 'z', 12);
      const face = new THREE.Shape();
      face.moveTo(mm(-22), mm(-33)); face.lineTo(mm(22), mm(-33));
      face.lineTo(mm(22), mm(33)); face.lineTo(mm(-22), mm(33)); face.closePath();
      for (let row=0; row<7; row++) for (let col=0; col<5; col++) {
        if ((row === 0 || row === 6) && (col === 0 || col === 4)) continue;
        const slot = new THREE.Path();
        slot.absellipse(mm(-17+col*8.4+(row%2)*1.3),mm(-27+row*9),mm(1.65),mm(3.5),0,Math.PI*2,true,-.55);
        face.holes.push(slot);
      }
      const guard = new THREE.Mesh(new THREE.ExtrudeGeometry(face,{depth:mm(1.2),bevelEnabled:false,curveSegments:6}),M.steel);
      guard.name = 'Perforated stainless toolhead guard';
      guard.position.set(0,mm(-8),mm(37));
      head.add(guard);
      for (const x of [-19,19]) for (const y of [-38,22]) {
        cyl(head,'Guard screw',mm(2.15),mm(1.3),M.steel,mm(x),mm(y),mm(39),'z',12);
      }
    } else {
      // Gabe's shop heads from the X5 close-up, with their black shrouds.
      const headBlack = std(0x1b1c1e, .6, .05);
      slabXY(head, 'Orange printhead shell', mm(87), mm(96), mm(62), mm(10), headBlack, 0, mm(4), 0, mm(2));
      slabXY(head, 'Printhead top cap', mm(64), mm(30), mm(56), mm(8), M.gigaOrange.clone(), 0, mm(64), mm(-2), mm(2));
      cyl(head, 'Head fan', mm(20), mm(8), M.capGray, mm(-14), mm(30), mm(33), 'z', 28);
      cyl(head, 'Head fan hub', mm(7), mm(2), M.black, mm(-14), mm(30), mm(37.5), 'z', 18);
      box(head, 'Head duct', mm(40), mm(52), mm(6), M.black, mm(12), mm(-14), mm(33));
      for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) cyl(head, 'Duct hole', mm(2.4), mm(.6), M.capGray, mm(-1 + c * 9 + (r % 2) * 4.5), mm(-34 + r * 8), mm(36.2), 'z', 6).castShadow = false;
      for (const sd of [-1, 1]) box(head, 'Head orange tab', mm(10), mm(8), mm(10), M.gigaOrange, sd * mm(38), mm(-40), mm(26));
    }
    box(head, 'Heater block', mm(26), mm(16), mm(22), M.black, 0, mm(-49), mm(12));
    cyl(head, 'Brass nozzle', mm(1.6), mm(8), M.brass.clone(), 0, mm(-61), mm(12), 'y', 12, mm(5));
    cyl(head, 'Filament entry', mm(5), mm(14), M.black, 0, mm(78), mm(-4));
    for (const s of [-1, 1]) box(head, 'Head status light', mm(6), mm(2), mm(4), M.green, s * mm(14), mm(73), mm(20)).castShadow = false;
    if (machine.gigaHeadStyle !== 'home') box(head, 'Extruder motor', mm(42), mm(42), mm(34), M.black, mm(-62), mm(26), mm(-6));
  }

  // ---- ELEGOO's stock spool arm on the top rear profile at the 652 mm hole pair (front render); Gabe's machine has clips there ----
  if (machine.gigaStock && machine.gigaSpoolArm !== false) {
    const ax = mm(652 - 552), az = -(Z - mm(25));
    box(root, 'Spool arm', mm(30), mm(110), mm(24), M.gigaOrange, ax, FT + mm(55), az - mm(12));
    cyl(root, 'Spool arm spindle', mm(14), mm(90), M.gigaOrange, ax - mm(50), FT + mm(95), az - mm(12), 'x', 20); // spool hangs side-on (front render)
    const sp = spool(root, ax - mm(60), FT + mm(95), az - mm(12), 'elegoo', 'white'); sp.rotation.y = Math.PI / 2; sp.name = 'Shelf spool';
  }
  // ---- Gabe's additions (shop 360 photos); machine.gigaStock = true leaves them off (ELEGOO as shipped) ----
  const reels = []; let boardY = FT;
  if (!machine.gigaStock) {
  // (No tape round the bed: the blue seen in X5 064 / 079 is the LED strip's light, per the independent review.)

  // Plywood top shelf on 3D-printed risers, LED strip under its edge; an A2L and an A1 sit on it (placed by Build 19).
  const riserH = mm(G.riser); boardY = FT + riserH;
  const printed = std(0xdfe6e4, .55, .02);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) slabXZ(root, 'Printed shelf riser', mm(80), mm(80), riserH, mm(4), printed, sx * (ux - mm(10)), FT, sz * (uz - mm(10)));
  box(root, 'Printed shelf riser', mm(64), riserH, mm(44), printed, mm(15), FT + riserH / 2, Z - mm(25));
  const ply = std(0x232425, .92, 0), plyEdge = std(0x18191a, .8, 0), wood = std(0xc9a46c, .82, 0); // board top is black and textured (X5 064 / 065)
  box(root, 'Plywood top shelf', mm(G.board[0]), mm(18), mm(G.board[1]), ply, 0, boardY + mm(9), 0);
  for (const sz of [-1, 1]) box(root, 'Shelf edge paint', mm(G.board[0]), mm(18.4), mm(2), plyEdge, 0, boardY + mm(9), sz * mm(G.board[1] / 2 + 1));
  for (const sx of [-1, 1]) box(root, 'Shelf edge paint', mm(2), mm(18.4), mm(G.board[1]), plyEdge, sx * mm(G.board[0] / 2 + 1), boardY + mm(9), 0);
  // RGB LED strip under the front, rear and right edges, plus a warm-white string along the front edge (X5 065, 079).
  const bw = mm(G.board[0] / 2 - 30), bd = mm(G.board[1] / 2 - 30);
  for (let i = 0; i < 46; i++) for (const sz of [-1, 1]) { const d = box(root, 'LED strip', mm(5), mm(2), mm(5), M.led, -bw + i * 2 * bw / 45, boardY - mm(1.5), sz * bd); d.castShadow = false; }
  for (let i = 0; i < 44; i++) { const d = box(root, 'LED strip', mm(5), mm(2), mm(5), M.led, bw, boardY - mm(1.5), -bd + i * 2 * bd / 43); d.castShadow = false; }
  const warm = new THREE.MeshBasicMaterial({color: 0xffd9a0});
  for (let i = 0; i < 30; i++) { const d = cyl(root, 'Warm light string', mm(3), mm(6), warm, -bw + i * 2 * bw / 29, boardY - mm(10) - Math.sin(i * 1.3) * mm(6), mm(G.board[1] / 2 + 6), 'y', 8); d.castShadow = false; }
  // Tube clips (black base, red clip) on the top rear profile at ELEGOO's four spool-arm hole positions.
  const clipX = [252, 452, 652, 852].map(x => mm(x - 552)), clipZ = -(Z - mm(25)) + mm(28), clipY = FT - mm(6);
  const red = std(0xd23a35, .55, .02);
  const rodY = FT + mm(14), rodZ = -(Z - mm(25)) + mm(6), rodL = (ux - mm(10)) + X;
  cyl(root, 'Tube clip rod', mm(8), rodL, M.alu, -X + rodL / 2, rodY, rodZ, 'x', 18); // round silver rod, rear-left corner to the rear-right riser (X5 065)
  clipX.forEach(x => { box(root, 'Tube clip base', mm(30), mm(24), mm(24), M.black, x, rodY, rodZ); box(root, 'Tube clip', mm(26), mm(14), mm(30), red, x, clipY, clipZ); });
  // "COZY AF" plaque in the back-left top corner and the black wire basket on the front-left (X5 064, 065).
  slabXY(root, 'Cozy AF plaque', mm(90), mm(110), mm(6), mm(6), M.black, -X + mm(110), FT + mm(58), -Z + mm(40));
  const ca = label(root, 'Plaque lettering', 'COZY AF', mm(70), mm(16), {color: '#d9c9a3', font: '700'}); if (ca) ca.position.set(-X + mm(110), FT + mm(45), -Z + mm(43.2));
  box(root, 'Basket bracket', mm(120), mm(40), mm(30), std(0x4c8a3c, .6, .02), -X - mm(20), FT - mm(60), Z - mm(150));
  box(root, 'Wire basket', mm(110), mm(80), mm(200), std(0x1e1f21, .7, .05, {transparent: true, opacity: .85}), -X - mm(80), FT - mm(80), Z - mm(150));

  // X5 078/079 and F34D 221: flanges perpendicular to the wall, axles along the green wall.
  // Align each drum with its own rollers. Solve the roller contact height from the two radii.
  const floor = group(root, 'Floor spool stand', mm(G.floorSpools.x), 0, -Z - mm(G.floorSpools.dz));
  floor.rotation.y = -Math.PI/2;
  const spoolY = mm(75 + Math.sqrt((SPOOLS.black5kg.od/2 + 11)**2 - 78**2));
  for (const side of [1,-1]) {
    const z = side * mm(90);
    gigaSpoolHolder(floor, 'Spool holder', 0, z);
    reels.push(spool(floor, 0, spoolY, z, 'black5kg', machine.gigaColors?.[reels.length] ?? 'black'));
  }
  // IMG_2666 shows the orange stand at the door-side post. The destination
  // above the last visible section is unknown. No connection to a motor is assumed.
  const doorStand=group(root, 'Door-side floor holder', .766, 0, .490);
  gigaSpoolHolder(doorStand, 'Spool holder', 0, 0);
  spool(doorStand, 0, spoolY, 0, 'black5kg','black').name='Shelf spool';
  tubeMesh(root,'Door-side filament',[[.632,spoolY,.490],[.628,.50,.511],[.621,1.03,.528],[.612,1.32,.535]],.0018,M.ptfeBlack,16);
  // Side spool shelf on the right (wall side): white board with a wooden dowel lip, four bagged / bare 1 kg spools (X5 079).
  const shelf = group(root, 'Side spool shelf', X + mm(110), B + mm(G.sideShelfY), mm(-300));
  box(shelf, 'Side shelf board', mm(150), mm(12), mm(620), white, 0, 0, 0);
  cyl(shelf, 'Shelf dowel', mm(9), mm(660), wood, mm(-70), mm(30), 0, 'z', 14);
  for (const s of [-1, 1]) box(shelf, 'Side shelf bracket', mm(140), mm(100), mm(14), white, 0, mm(-55), s * mm(300));
  (machine.gigaShelfColors ?? ['black', 'red', 'clear', 'white']).forEach((col, i, a) => {
    spool(shelf, 0, mm(6 + 100), mm((i - (a.length - 1) / 2) * 140), 'black1kg', col).name = 'Shelf spool';
  });
  // PTFE: each floor spool feeds up to a red clip on the top rear profile, then the tube hangs down to its printhead.
  for (const [i, side] of [[0, -1], [1, 1]]) {
    const head = root.getObjectByName(`Printhead ${i + 1}`);
    const out = local(root, floor, .134, spoolY, reels[i].position.z);
    const clip = new THREE.Vector3(clipX[i + 1], clipY - mm(6), clipZ);
    const top = local(root, head, 0, mm(84), mm(-4));
    liveTube(root, 'PTFE feed', () => {
      const a = out(), h = top();
      const up = new THREE.Vector3(clip.x, FT - mm(120), -Z - mm(65));
      const drop = new THREE.Vector3(clip.x, Math.max(h.y + mm(260), clip.y - mm(300)), clip.z + mm(10));
      return [a, new THREE.Vector3(a.x, a.y + mm(400), a.z), up, clip, drop, h.clone().add(new THREE.Vector3(0, mm(120), 0)), h];
    }, mm(2), M.ptfeWhite, 64);
  }
  }

  // ---- 10.1 in touchscreen in its orange shell, clipped to the top front profile at the front right ----
  // Front render: shell 291 wide, top 85 above the frame top, right edge 71 in from the frame edge; 1280 x 800 glass 217 x 136.
  const [sx, sy, sz] = machine.screenMount ?? [X - mm(71 + 145.5 - 12), FT - mm(7), Z + mm(30)]; // manual: screen top 1441 from the floor
  box(root, 'Screen clip', mm(60), mm(40), mm(26), M.gigaInner, sx, FT - mm(G.topRailH) / 2, Z + mm(13));
  cyl(root, 'Screen clip knob', mm(9), mm(10), M.capGray, sx + mm(36), FT - mm(G.topRailH) / 2, Z + mm(13), 'x', 16);
  box(root, 'Screen hinge arm', mm(36), mm(50), mm(14), M.gigaOrange, sx, FT - mm(30), Z + mm(24));
  const station = group(root, 'Control display', sx, sy, sz);
  station.rotation.x = -THREE.MathUtils.degToRad(machine.screenTilt ?? 15);
  station.rotation.y = THREE.MathUtils.degToRad(machine.screenYaw ?? 0);
  slabXY(station, 'Display shell', mm(291), mm(190), mm(24), mm(14), M.gigaOrange, 0, 0, mm(0), mm(3));
  slabXY(station, 'Display cover glass', mm(271), mm(170), mm(1), mm(8), M.glass, 0, mm(4), mm(12.4));
  box(station, 'Display glass', mm(217), mm(135.6), mm(.4), M.glass.clone(), 0, mm(6), mm(12.9));
  const sl = label(station, 'Bezel wordmark', 'ELEGOO', mm(30), mm(6), {color: '#ffffff', font: '700', px: 48});
  if (sl) sl.position.set(0, mm(-80), mm(12.3));
  box(station, 'Display status bar', mm(200), mm(6), mm(.2), M.ptfeGray, 0, mm(66), mm(13.1));
  for (const s of [-1, 1]) box(station, 'Display menu tile', mm(95), mm(100), mm(.2), M.spoolGray, s * mm(52), mm(0), mm(13.1));

  root.userData.topShelfY = machine.gigaStock ? null : boardY + mm(18); // top of Gabe's plywood shelf (metres): the A2L and A1 stand here
  function home() { lift.position.y = gantryHome; beam.position.z = mm(-100); carriage.position.x = 0; reels.forEach(r => { r.rotation.z = 0; }); }
  return {group: root, home};
}

// Batch pieces that share a material inside the same rigid or moving group (as Build 19 does).
// Live PTFE tubes, labels (textured) and spool windings keep their own materials and are never merged.
function batchRigidMeshes(group) {
  const batches = new Map();
  for (const child of [...group.children]) {
    if (child.isGroup) batchRigidMeshes(child);
    else if (child.isMesh && !child.onBeforeRender.length && !child.material.map) {
      const key = `${child.material.id}:${child.castShadow}:${child.receiveShadow}`;
      (batches.get(key) ?? batches.set(key, []).get(key)).push(child);
    }
  }
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const geometries = meshes.map(mesh => {
      mesh.updateMatrix();
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return g.applyMatrix4(mesh.matrix);
    });
    const count = geometries.reduce((t, g) => t + g.attributes.position.count, 0);
    const positions = new Float32Array(count * 3), normals = new Float32Array(count * 3);
    let offset = 0;
    for (const g of geometries) { positions.set(g.attributes.position.array, offset); normals.set(g.attributes.normal.array, offset); offset += g.attributes.position.array.length; g.dispose(); }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.computeBoundingSphere();
    const [first] = meshes;
    const batch = new THREE.Mesh(geometry, first.material);
    batch.name = `${first.name} and matching components`;
    batch.castShadow = first.castShadow; batch.receiveShadow = first.receiveShadow;
    for (const m of meshes) { group.remove(m); m.geometry.dispose(); }
    group.add(batch);
  }
}

/**
 * Construct a named machine at the origin. The saved-job simulation drives its moving groups,
 * and home() restores the resting pose.
 */
export function makePrinter(machine) {
  let printer;
  if (machine.model === 'Giga') printer = gigaPrinter(machine);
  else if (machine.model === 'A1' || machine.model === 'A2L') printer = bambu(machine);
  else if (ENCLOSED_DIMENSIONS_MM[machine.model]) printer = makeEnclosed(machine); // HOME FARM: the two home-only models
  else throw new RangeError(`Unknown printer model: ${machine.model}`);
  printer.group.name = machine.name || machine.id || machine.model;
  printer.group.rotation.y = machine.yaw ?? 0;
  printer.group.userData.model = machine.model;
  printer.group.userData.dimensionsMm = ENCLOSED_DIMENSIONS_MM[machine.model] ? {...ENCLOSED_DIMENSIONS_MM[machine.model]} // HOME FARM
    : machine.model === 'Giga' ? {...GIGA} : {...(machine.model === 'A2L' ? A2L : A1)};
  if (machine.model === 'A1' || machine.model === 'A2L') { // HOME FARM: A1/A2L only (was: not Giga). travel limits of the moving groups (metres), for orca-device.mjs jog buttons
    const c = machine.model === 'A2L' ? A2L : A1, low = mm(c.plateTop) + .0625;
    const [bx, bz] = machine.model === 'A2L' ? [330, 320] : [256, 256], h = machine.model === 'A2L' ? 325 : 256;
    printer.group.userData.axisLimits = {x: ['Moving X printhead', 'x', -mm(bx / 2), mm(bx / 2)], y: ['Moving Y carriage', 'z', .001 - mm(bz / 2), .001 + mm(bz / 2)], z: ['Moving Z gantry', 'y', low, low + mm(h)]};
  }
  batchRigidMeshes(printer.group);
  printer.home();
  return printer;
}
export const PRINTER_DIMENSIONS_MM = {A1, A2L, GIGA, SPOOLS: Object.fromEntries(Object.entries(SPOOLS).map(([k, v]) => [k, {od: v.od, w: v.w, hub: v.hub}]))};

// HOME PATCH (20 Dec 2026): helpers for Gabe's home print room (spools and labels drawn the same way as the printers').
export const PRINTER_PARTS = {spool, label, materials: M, SPOOLS};
