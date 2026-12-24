// SWEATSHOP breaker panel: the Square D panel in the closet by the bathroom, as a working part of the twin.
// Anthony, 19 Dec 2026 (summary): put the circuit breaker panel in the closet by the bathroom in the right spot
// and make it work the way the real one works; the twin is an executable digital twin with diegetic HMIs and
// SIL/HIL parity.
//
// What is known (from Anthony's Insta360 frames VID_056 00:25:27 and VID_098 00:48:03, 19 Dec 2026):
//   * Square D logo on the label plate (read).  One row of 5 breaker handles seen through the cover window,
//     with a blank space at the left end of the row (read).
//   * Handwritten labels above the row: SOUTH, AIR, BATH, E WALL; "HE" written under it (read; which handle
//     each word belongs to is a best reading of where it was written).
//   * Handle spacing in the photo matches 3/4-inch breakers (Square D QO size); that gives the panel size
//     estimate below.  Breaker amp ratings, which way is ON, and which outlets each circuit feeds were NOT
//     readable: they are marked as assumptions and are easy to change in SPEC.
//
// SIL/HIL: this file is the software model (SIL).  The real panel has no sensor or relay that the twin can
// read or switch, so HIL is "not connected".  A future meter or smart breaker would feed the same
// applyRealState() call, so the screens stay the same.
//
// Use:  import {createPanelSim, createBreakerPanel, SPEC} from './breaker-panel.mjs';
//       const sim = createPanelSim();                       // logic only, no graphics
//       const panel = createBreakerPanel(THREE, {sim});    // panel.group goes on the closet wall
//
// LOOK (Anthony, 19 Dec 2026, summary: the panel is cool, but make it look real and brand new instead of cheap):
// since 19 Dec 2026 the panel is modelled, not a photo: a clean, new Square D QO-style indoor load center
// (grey powder-coat cover and door, hinge and latch, filler plate in the empty space, black breakers with
// ON/OFF on the handles, a neat directory card inside the door, screws). Square D was read on the real panel;
// the QO styling is a "look" basis; the ratings stay assumptions.  faceUrl is still accepted but no longer used.
//       each frame: panel.update(dt);  on tap: panel.tap(hitObject) -> true if it was a handle

export const SPEC = {
  id: 'closet-breaker-panel',
  name: 'Breaker panel (Square D), closet by the bathroom',
  maker: {value: 'Square D', basis: 'read', note: 'logo on the label plate'},
  breakerLine: {value: 'QO-size (3/4 in) breakers', basis: 'look', note: 'handle spacing in the photo; not read on a breaker'},
  appearance: {value: 'clean, brand-new Square D QO-style indoor load center (modelled)', basis: 'look',
    note: 'Anthony, 19 Dec 2026 (summary): make it look real and brand new. The real panel is older and dirty; the shape, door, filler plate and handle style follow a new QO load center, not a measurement of this one'},
  startState: {value: 'on', basis: 'told', note: 'all breakers ON in real life (Anthony, 19 Dec 2026)'},
  size: {w: 0.232, h: 0.330, d: 0.095, basis: 'estimate', note: 'from handle spacing, assuming 3/4-inch breakers; depth assumed'},
  onIsUp: {value: true, basis: 'assumption', note: 'which way is ON was not visible in the photos'},
  feeder: {name: 'Feed from the house main panel', basis: 'assumption', note: 'no main handle is visible in this box, so it is fed from another panel'},
  circuits: [
    {n: 1, label: 'SOUTH', labelBasis: 'read', ratingA: 20, ratingBasis: 'assumption', devices: []},
    {n: 2, label: 'AIR', labelBasis: 'read', ratingA: 20, ratingBasis: 'assumption', devices: []},
    {n: 3, label: 'BATH', labelBasis: 'read', ratingA: 20, ratingBasis: 'assumption', devices: []},
    {n: 4, label: 'E WALL', labelBasis: 'read', ratingA: 20, ratingBasis: 'assumption', devices: []},
    {n: 5, label: '(no label)', labelBasis: 'read', ratingA: 20, ratingBasis: 'assumption', devices: []},
  ],
  notes: ['All breakers were ON in real life (Anthony, 19 Dec 2026); every breaker starts ON.',
          '"HE" is written under the row; meaning unknown. It is not copied onto the new directory card.',
          'Device lists are empty until someone confirms which outlets each breaker feeds (flip one and see what goes dark).'],
  sources: ['Anthony, Insta360 Studio frames VID_056.insv 00:25:27 and VID_098.insv 00:48:03 (19 Dec 2026)', 'X5 photo 075 (panel seen in the closet right of the bathroom door)'],
};

// Simplified thermal-magnetic trip model (not Square D's published curve):
//   above the rating, heat builds as (I/In)^2 - 1; it trips when heat reaches K (about 30 s at 2x, about 2 min at 1.35x);
//   at 10x or more it trips at once (magnetic).  Below the rating it cools off.
const K_TRIP = 90, COOL = 1 / 20, MAG = 10;

export function createPanelSim(spec = SPEC) {
  const listeners = new Set();
  const s = {
    spec, mode: 'SIL',
    hil: {connected: false, note: 'No sensor or relay on the real panel yet; the twin cannot read or switch it.'},
    feederOn: true,
    breakers: spec.circuits.map(c => ({n: c.n, label: c.label, ratingA: c.ratingA, pos: c.start || spec.startState?.value || 'on', loadA: 0, heat: 0, devices: [...c.devices]})),
    log: [],
  };
  const emit = (why, i) => { const e = {t: Date.now(), why, i}; s.log.push(e); if (s.log.length > 50) s.log.shift(); listeners.forEach(f => f(e, s)); };
  s.on = f => (listeners.add(f), () => listeners.delete(f));
  s.energized = i => s.feederOn && s.breakers[i].pos === 'on';
  s.isPowered = deviceId => { const i = s.breakers.findIndex(b => b.devices.includes(deviceId)); return i < 0 ? null : s.energized(i); };
  // Real handle behaviour: ON -> OFF; OFF -> ON; TRIPPED (middle) -> must go to OFF first, then ON.
  s.toggle = i => {
    const b = s.breakers[i];
    if (b.pos === 'on') b.pos = 'off';
    else if (b.pos === 'off') { b.pos = 'on'; if (b.loadA >= MAG * b.ratingA) return trip(i, 'short'); }
    else b.pos = 'off';   // tripped: pushing the handle resets it to OFF
    emit(b.pos, i);
  };
  const trip = (i, why) => { const b = s.breakers[i]; b.pos = 'tripped'; b.heat = 0; emit('tripped (' + why + ')', i); };
  s.setLoad = (i, amps) => { const b = s.breakers[i]; b.loadA = Math.max(0, +amps || 0); if (b.pos === 'on' && b.loadA >= MAG * b.ratingA) trip(i, 'short'); else emit('load', i); };
  s.setFeeder = on => { s.feederOn = !!on; emit(on ? 'feeder on' : 'feeder off', -1); };
  s.step = dt => {
    s.breakers.forEach((b, i) => {
      if (b.pos !== 'on' || !s.feederOn) { b.heat = Math.max(0, b.heat - dt * COOL * K_TRIP); return; }
      const m = b.loadA / b.ratingA;
      b.heat = m > 1 ? b.heat + dt * (m * m - 1) : Math.max(0, b.heat - dt * COOL * K_TRIP);
      if (b.heat >= K_TRIP) trip(i, 'overload');
    });
  };
  s.secondsToTrip = i => { const b = s.breakers[i], m = b.loadA / b.ratingA; return m <= 1 ? Infinity : m >= MAG ? 0 : (K_TRIP - b.heat) / (m * m - 1); };
  // HIL hook: a real meter / smart breaker reports {i, pos, loadA}; the twin mirrors it and stops simulating that breaker.
  s.applyRealState = list => { s.mode = 'HIL'; s.hil.connected = true; for (const r of list) Object.assign(s.breakers[r.i], r); emit('real state', -1); };
  s.snapshot = () => ({mode: s.mode, feederOn: s.feederOn, breakers: s.breakers.map(b => ({n: b.n, label: b.label, pos: b.pos, loadA: b.loadA, ratingA: b.ratingA, energized: s.feederOn && b.pos === 'on'}))});
  return s;
}

// ---------------------------------------------------------------- the 3D panel (modelled, brand new)
// Local frame: origin = centre of the box's back (on the wall), +Z out of the wall, metres. Outer box W x H x D
// (SPEC.size) as before; the breaker handles stick out of the cover, and the door stands open on its hinge.
const SP = 0.01905;              // one QO space = 3/4 inch
const ROW_X = 0.01696;           // centre of the 5 handles, from the photo fit (unchanged)
const ROW_Y = -0.0101;           // centre of the breaker opening, from the photo fit (unchanged)

function canvasTex(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// fine "orange peel" bumps of powder coat, as a tiling normal map
function orangePeel(THREE, n = 128) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let h = new Float32Array(n * n).map(rnd);
  const blur = a => { const o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -2; k <= 2; k++) s += a[y * n + ((x + k + n) % n)] + a[((y + k + n) % n) * n + x]; o[y * n + x] = s / 10; } return o; };
  for (let i = 0; i < 4; i++) h = blur(h);
  const d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (h[y * n + (x + 1) % n] - h[y * n + (x - 1 + n) % n]) * 14, dy = (h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x]) * 14;
    const l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4;
    d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (-dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(90, 90); t.needsUpdate = true; return t;
}
function roundRect(THREE, shape, x0, y0, w, h, r) {
  shape.moveTo(x0 + r, y0); shape.lineTo(x0 + w - r, y0); shape.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  shape.lineTo(x0 + w, y0 + h - r); shape.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  shape.lineTo(x0 + r, y0 + h); shape.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r); shape.lineTo(x0, y0 + r); shape.quadraticCurveTo(x0, y0, x0 + r, y0);
  return shape;
}
// a rounded slab w x h x d (z from 0 to d) with rolled edges, optional rectangular holes [{x, y, w, h}]
function slab(THREE, w, h, d, r, bev, holes = []) {
  const s = roundRect(THREE, new THREE.Shape(), -w / 2 + bev, -h / 2 + bev, w - 2 * bev, h - 2 * bev, Math.max(0.0005, r - bev));
  for (const o of holes) { const p = new THREE.Path(); p.moveTo(o.x - o.w / 2 - bev, o.y - o.h / 2 - bev); p.lineTo(o.x - o.w / 2 - bev, o.y + o.h / 2 + bev); p.lineTo(o.x + o.w / 2 + bev, o.y + o.h / 2 + bev); p.lineTo(o.x + o.w / 2 + bev, o.y - o.h / 2 - bev); p.closePath(); s.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(s, {depth: Math.max(0.0002, d - 2 * bev), bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 8});
  g.translate(0, 0, bev); g.computeVertexNormals(); return g;
}

export function createBreakerPanel(THREE, {sim = createPanelSim(), faceUrl} = {}) {   // faceUrl: accepted, no longer used
  const {w: W, h: H, d: D} = sim.spec.size;
  const group = new THREE.Group(); group.name = 'closet-breaker-panel';
  group.userData = {what: sim.spec.name, basis: 'read', source: sim.spec.sources.join('; '), look: sim.spec.appearance?.value};
  const add = (geo, mat, x = 0, y = 0, z = 0, parent = group, name) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (name) m.name = name; parent.add(m); return m; };

  // materials
  const peel = orangePeel(THREE);
  const paint = new THREE.MeshPhysicalMaterial({color: 0x9ba2a6, roughness: 0.5, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.42, normalMap: peel, normalScale: new THREE.Vector2(0.07, 0.07)});
  const paintIn = new THREE.MeshStandardMaterial({color: 0x8d9498, roughness: 0.6});
  const dark = new THREE.MeshStandardMaterial({color: 0x1a1c1f, roughness: 0.85});
  const black = new THREE.MeshStandardMaterial({color: 0x121314, roughness: 0.36});
  const zinc = new THREE.MeshStandardMaterial({color: 0xc9cdd1, metalness: 1, roughness: 0.28});
  const slot = new THREE.MeshStandardMaterial({color: 0x3a3d40, metalness: 0.6, roughness: 0.5});

  // box (tub) and front cover with the breaker opening
  const CT = 0.008, nB = sim.breakers.length, nSp = nB + 1;               // cover thickness; spaces = 5 breakers + 1 filler
  const winW = nSp * SP + 0.002, winH = 0.054, x0 = ROW_X - (nB - 1) / 2 * SP, fillX = x0 - SP;
  const winX = (fillX + x0 + (nB - 1) * SP) / 2;
  add(slab(THREE, W - 0.004, H - 0.004, D - CT, 0.006, 0.0025), paint, 0, 0, 0, group, 'panel-box');
  const cover = add(slab(THREE, W, H, CT, 0.009, 0.003, [{x: winX, y: ROW_Y, w: winW, h: winH}]), paint, 0, 0, D - CT, group, 'panel-cover');
  // dark interior behind the opening
  add(new THREE.BoxGeometry(winW + 0.01, winH + 0.01, 0.004), dark, winX, ROW_Y, D - 0.03);
  // cover screws (pan-head, Phillips) at the 4 corners
  const screwGeo = new THREE.CylinderGeometry(0.0043, 0.0047, 0.0022, 24).rotateX(Math.PI / 2);
  const crossA = new THREE.BoxGeometry(0.0052, 0.0009, 0.0008), crossB = new THREE.BoxGeometry(0.0009, 0.0052, 0.0008);
  const screw = (x, y, z) => { const s = add(screwGeo, zinc, x, y, z + 0.0011); add(crossA, slot, 0, 0, 0.0008, s); add(crossB, slot, 0, 0, 0.0008, s); };
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) screw(sx * (W / 2 - 0.013), sy * (H / 2 - 0.013), D);
  // name plate (Square D was read on the real panel) and space numbers beside the opening
  const plate = canvasTex(THREE, 512, 150, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4f5f6'); gr.addColorStop(1, '#d9dcdf'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f2326'; g.font = '800 70px Archivo, "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('SQUARE D', w / 2, 82);
    g.font = '600 30px Archivo, "Helvetica Neue", Arial, sans-serif'; g.fillStyle = '#4a5157'; g.fillText('LOAD CENTER  ·  120/240 V', w / 2, 126); });
  add(new THREE.PlaneGeometry(0.074, 0.0217), new THREE.MeshStandardMaterial({map: plate, roughness: 0.4, metalness: 0.15}), 0, H / 2 - 0.042, D + 0.0004, group, 'name-plate');
  // circuit label tab above each breaker: number + name (Anthony, 19 Dec 2026, summary: put the circuit names right on
  // them or over the number, so you know which is which without looking at the directory). Names run upward so they
  // can be big enough to read on a phone; the 19 mm space is too narrow for a sideways word.
  const TAB_W = SP - 0.0022, TAB_H = 0.064, tabY = ROW_Y + winH / 2 + 0.004 + TAB_H / 2, tabGeo = new THREE.PlaneGeometry(TAB_W, TAB_H);
  sim.breakers.forEach((b, i) => {
    const raw = sim.spec.circuits[i].label, name = !raw || /^\(no label\)$/.test(raw) ? '—' : raw;
    const tex = canvasTex(THREE, 96, 352, (g, w, h) => {
      g.fillStyle = '#fbfaf6'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 10); g.fill(); g.strokeStyle = '#c9d0d6'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#1f2a33'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 52px Archivo, "Helvetica Neue", Arial, sans-serif'; g.fillText(String(b.n), w / 2, h - 40);
      g.fillStyle = '#c9d0d6'; g.fillRect(14, h - 76, w - 28, 3);
      g.save(); g.translate(w / 2, (h - 80) / 2 + 4); g.rotate(-Math.PI / 2); g.fillStyle = '#163d8c';
      let fs = 64; g.font = `800 ${fs}px Archivo, "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
      const room = h - 80 - 24, tw = g.measureText(name).width; if (tw > room) { fs = Math.floor(fs * room / tw); g.font = `800 ${fs}px Archivo, "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; }
      g.fillText(name, 0, 2); g.restore(); });
    add(tabGeo, new THREE.MeshStandardMaterial({map: tex, roughness: 0.7}), x0 + i * SP, tabY, D + 0.0004, group, `breaker-${i + 1}-label`);
  });

  // filler (closure) plate in the empty space at the left end of the row
  const filler = add(slab(THREE, SP - 0.0006, winH - 0.0008, 0.0016, 0.0012, 0.0005), paintIn, fillX, ROW_Y, D - 0.0034, group, 'filler-plate');
  add(new THREE.BoxGeometry(SP * 0.5, 0.0012, 0.0006), slot, 0, winH * 0.32, 0.0017, filler); add(new THREE.BoxGeometry(SP * 0.5, 0.0012, 0.0006), slot, 0, -winH * 0.32, 0.0017, filler);

  // breakers: black body, face with handle slot and trip window, black handle with moulded ON / OFF
  const faceTex = canvasTex(THREE, 64, 176, (g, w, h) => {
    g.fillStyle = '#17181a'; g.fillRect(0, 0, w, h); g.fillStyle = '#0c0c0d'; g.fillRect(w * 0.2, h * 0.32, w * 0.6, h * 0.36);
    g.fillStyle = '#2a2b2e'; g.fillRect(w * 0.27, h * 0.07, w * 0.46, h * 0.1);                       // trip-indicator window
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2); });
  // on both the -y and +y sides the canvas top is the upper edge on screen whenever that side shows, so the word reads upright
  const word = t => canvasTex(THREE, 64, 176, (g, w, h) => { g.fillStyle = '#131415'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f1f1ee'; g.font = `800 ${t.length > 2 ? 24 : 30}px Archivo, "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h * 0.36); });
  const onM = new THREE.MeshStandardMaterial({map: word('ON'), roughness: 0.36}), offM = new THREE.MeshStandardMaterial({map: word('OFF'), roughness: 0.36});
  const faceM = new THREE.MeshStandardMaterial({map: faceTex, roughness: 0.42});
  const up = sim.spec.onIsUp.value;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z. With the tip up (ON when onIsUp) the -y side faces the viewer.
  const handleMats = [black, black, up ? offM : onM, up ? onM : offM, black, black];
  const bodyGeo = new THREE.BoxGeometry(SP - 0.0008, winH - 0.002, 0.014), handleGeo = new THREE.BoxGeometry(0.0092, 0.0145, 0.025);
  const flagGeo = new THREE.PlaneGeometry(0.0084, 0.0052), hitGeo = new THREE.BoxGeometry(0.017, 0.05, 0.028);
  const flagM = new THREE.MeshStandardMaterial({color: 0xe0200f, emissive: 0xd01500, emissiveIntensity: 0.55, roughness: 0.4});
  const hitM = new THREE.MeshBasicMaterial({visible: false});
  const handles = [];
  for (let i = 0; i < nB; i++) {
    const pivot = new THREE.Group(); pivot.position.set(x0 + i * SP, ROW_Y, D - 0.007); pivot.name = `breaker-${i + 1}-pivot`; group.add(pivot);
    const body = add(bodyGeo, [black, black, black, black, faceM, black], 0, 0, -0.007, pivot); body.userData = {breaker: i};
    const arm = new THREE.Group(); pivot.add(arm);
    const handle = add(handleGeo, handleMats, 0, 0, 0.0105, arm); handle.userData = {breaker: i};
    const flag = add(flagGeo, flagM, 0, (winH - 0.002) * (0.5 - 0.12), 0.0006, pivot, `breaker-${i + 1}-trip-flag`); flag.visible = false;   // red trip flag in the indicator window
    // tap target: bigger than the 9 mm handle, but shallow and narrower than one space so neighbours never overlap
    const hit = add(hitGeo, hitM, 0, 0, 0.017, pivot, `breaker-${i + 1}`); hit.userData = {breaker: i};
    handles.push({arm, flag, hit, angle: 0});
  }

  // door: hinged on the left, standing open; neat directory card inside
  const DW = 0.19, DH = 0.165, DT = 0.0025, FL = 0.022, dy = ROW_Y - 0.004;
  const hingeX = -DW / 2, door = new THREE.Group(); door.name = 'panel-door'; door.position.set(hingeX, dy, D + 0.001); group.add(door);
  const leaf = new THREE.Group(); leaf.position.set(DW / 2, 0, 0); door.add(leaf);          // leaf centred on the door, hinge at its -x edge
  add(slab(THREE, DW, DH, DT, 0.007, 0.001), paint, 0, 0, FL - DT, leaf, 'door-leaf');
  const sideH = new THREE.BoxGeometry(DW - 0.004, 0.0022, FL - DT), sideV = new THREE.BoxGeometry(0.0022, DH - 0.004, FL - DT);
  add(sideH, paint, 0, DH / 2 - 0.0031, (FL - DT) / 2, leaf); add(sideH, paint, 0, -DH / 2 + 0.0031, (FL - DT) / 2, leaf);
  add(sideV, paint, -DW / 2 + 0.0031, 0, (FL - DT) / 2, leaf); add(sideV, paint, DW / 2 - 0.0031, 0, (FL - DT) / 2, leaf);
  const dir = canvasTex(THREE, 640, 480, (g, w, h) => {
    g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f2a33'; g.font = '800 34px Archivo, "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.fillText('CIRCUIT DIRECTORY', w / 2, 52);
    g.font = '600 20px Archivo, "Helvetica Neue", Arial, sans-serif'; g.fillStyle = '#5a646c'; g.fillText('Square D load center', w / 2, 80);
    const top = 104, rh = (h - top - 28) / nB; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    sim.breakers.forEach((b, i) => {
      const y = top + rh * (i + 1); g.strokeStyle = '#b9c3cb'; g.lineWidth = 2; g.beginPath(); g.moveTo(80, y - 10); g.lineTo(w - 36, y - 10); g.stroke();
      g.fillStyle = '#1f2a33'; g.font = '800 30px Archivo, "Helvetica Neue", Arial, sans-serif'; g.fillText(String(b.n), 36, y - 18);
      const lbl = sim.spec.circuits[i].label; if (!lbl || /^\(no label\)$/.test(lbl)) return;      // circuit 5 had no label on the real panel
      g.fillStyle = '#163d8c'; g.font = '600 44px "Bradley Hand", "Segoe Print", Noteworthy, "Marker Felt", "Comic Sans MS", cursive'; g.fillText(lbl, 104, y - 20);
    });
    g.strokeStyle = '#cfd6dc'; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20); });
  const card = add(new THREE.PlaneGeometry(0.15, 0.1125), new THREE.MeshStandardMaterial({map: dir, roughness: 0.85}), 0, 0, FL - DT - 0.0004, leaf, 'directory-card');
  card.rotation.y = Math.PI;                                                                  // faces the inside of the door
  // hinge knuckles on the cover edge, latch tab on the door's free edge, catch on the cover
  const knG = new THREE.CylinderGeometry(0.0032, 0.0032, 0.022, 18);
  for (const ky of [DH / 2 - 0.03, -DH / 2 + 0.03]) add(knG, zinc, hingeX, dy + ky, D + 0.0035, group, 'door-hinge');
  add(slab(THREE, 0.009, 0.03, 0.004, 0.003, 0.001), paintIn, DW / 2 - 0.007, 0, FL + 0.0005, leaf, 'door-latch');
  add(new THREE.BoxGeometry(0.006, 0.018, 0.003), zinc, hingeX + DW - 0.006, dy, D + 0.0015, group, 'latch-catch');
  door.rotation.y = -THREE.MathUtils.degToRad(125);                                          // open

  // state -> handles and trip flags
  const target = p => (p === 'on' ? 1 : p === 'off' ? -1 : 0) * (up ? 1 : -1) * 0.5;
  const sync = () => sim.breakers.forEach((b, i) => { handles[i].flag.visible = b.pos === 'tripped'; });
  sim.on(sync); sync();
  handles.forEach((h, i) => { h.angle = target(sim.breakers[i].pos); h.arm.rotation.x = -h.angle; });
  return {
    group, sim, pickables: handles.map(h => h.hit),
    tap(obj) { while (obj && obj.userData?.breaker === undefined && obj !== group) obj = obj.parent; if (!obj || obj.userData?.breaker === undefined) return false; sim.toggle(obj.userData.breaker); return true; },
    update(dt) {
      sim.step(dt);
      handles.forEach((h, i) => { const t = target(sim.breakers[i].pos); h.angle += (t - h.angle) * Math.min(1, dt * 18); h.arm.rotation.x = -h.angle; });
    },
  };
}
