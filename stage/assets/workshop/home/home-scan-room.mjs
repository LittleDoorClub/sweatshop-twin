import * as THREE from 'three';
import {SCAN_DATA} from './home-scan-data.mjs';

// Gabe's home print room, built from Anthony's Apple RoomPlan scan (20 Dec 2026, scan 3FAF).
// This module is ONLY the room: walls, floor, door, window, the closet opening and the scanned furniture boxes.
// Printers and shelves live elsewhere, so a splat of the room can later be laid over this geometry with ARKIT_TO_ROOM.
//
// Room frame (what the app uses): metres, +Y up, floor at y = 0.
//   X runs along the room's long side: X = 0 at the far closet wall, X = 0.831 at the closet's dividing wall,
//   X = 3.978 at the end wall behind the Gigas. Z = 0 at the window wall, Z = 2.912 at the door wall.
// Every size and position below comes from the scan (RoomPlan "high"/"medium" confidence); nothing is made up.

// ---- ARKit world -> room frame -------------------------------------------------------------------------------
const F = SCAN_DATA.floor.transform;                         // floor: local x, local y (in the floor plane), local z = up
const ux = new THREE.Vector3(F[0], F[1], F[2]), uy = new THREE.Vector3(F[4], F[5], F[6]), fo = new THREE.Vector3(F[12], F[13], F[14]);
const xs = SCAN_DATA.floor.corners.map(c => c[0]), ys = SCAN_DATA.floor.corners.map(c => c[1]);
const X0 = Math.min(...xs), Y1 = Math.max(...ys);
/** Room-frame position of an ARKit world point. */
export function arkitToRoom(p) {
  const d = new THREE.Vector3(p[0], p[1], p[2]).sub(fo);
  return new THREE.Vector3(d.dot(ux) - X0, d.y, Y1 - d.dot(uy));
}
/** The same as a Matrix4 (apply it to a splat or mesh captured in the scan's ARKit frame). */
export const ARKIT_TO_ROOM = (() => {
  const o = arkitToRoom([0, 0, 0]), ex = arkitToRoom([1, 0, 0]).sub(o), ey = arkitToRoom([0, 1, 0]).sub(o), ez = arkitToRoom([0, 0, 1]).sub(o);
  return new THREE.Matrix4().makeBasis(ex, ey, ez).setPosition(o);
})();
const dirToRoom = v => arkitToRoom([v[0], v[1], v[2]]).sub(arkitToRoom([0, 0, 0]));

// ---- Scan converted to the room frame ---------------------------------------------------------------------------
const toWall = s => {
  const T = s.transform, c = arkitToRoom([T[12], T[13], T[14]]), a = dirToRoom([T[0], T[1], T[2]]).setY(0).normalize();
  return {id: s.id, parent: s.parent, center: c, along: a, length: s.dims[0], height: s.dims[1]};
};
const walls = SCAN_DATA.walls.map(toWall);
const ceiling = Math.max(...walls.map(w => w.center.y + w.height / 2));
const size = {w: Math.max(...xs) - X0, d: Y1 - Math.min(...ys)};
const roomCenter = new THREE.Vector3(size.w / 2, 0, size.d / 2);
for (const w of walls) {
  w.normal = new THREE.Vector3(-w.along.z, 0, w.along.x);
  if (w.normal.dot(w.center.clone().sub(roomCenter).setY(0)) < 0) w.normal.negate();   // points out of the main room
}
const hole = kind => s => { const o = toWall(s); const w = walls.find(v => v.id === s.parent);
  return {kind, id: s.id, wall: w?.id, width: s.dims[0], height: s.dims[1], bottom: o.center.y - s.dims[1] / 2,
    along: w ? o.center.clone().sub(w.center).dot(w.along) : 0, center: o.center, isOpen: s.isOpen ?? null}; };
const holes = [...SCAN_DATA.doors.map(hole('door')), ...SCAN_DATA.windows.map(hole('window')), ...SCAN_DATA.openings.map(hole('opening'))];
const objects = SCAN_DATA.objects.map(o => {
  const q = new THREE.Quaternion(...o.quaternion), xAxis = dirToRoom(new THREE.Vector3(1, 0, 0).applyQuaternion(q).toArray());
  const c = arkitToRoom(o.center);
  return {category: o.category, confidence: o.confidence, attributes: o.attributes, width: o.size[0], height: o.size[1], depth: o.size[2],
    center: new THREE.Vector3(c.x, 0, c.z), top: c.y + o.size[1] / 2, yaw: Math.atan2(-xAxis.z, xAxis.x)};
});

// The closet comes out (Anthony, 21 Dec 2026, summary, relayed by SWEATSHOP orchestrator 5: the closet should come out).
// The scan keeps it: a 0.831 m strip (X 0 to 0.831) behind the dividing wall, with a doorway in that wall. The twin draws
// the main room only: the closet's three walls and the doorway are left out, so the dividing wall is a plain end wall,
// and the floor and ceiling start at it. Room coordinates do not move (X = 0 is still the scan's far closet wall).
const divider = walls.find(w => Math.abs(w.along.z) > .9 && w.center.x > .2 && w.center.x < size.w - .2);
const closetX = divider ? divider.center.x : 0;
const inCloset = w => Math.abs(w.along.z) > .9 ? w.center.x < closetX - .01 : w.center.x + w.length / 2 <= closetX + .01;
const entryWall = holes.find(h => h.kind === 'door' && h.wall !== divider?.id)?.wall;
const mainWalls = walls.filter(w => !inCloset(w) && w.id !== entryWall);
const mainHoles = holes.filter(h => mainWalls.some(w => w.id === h.wall) && !(h.kind === 'opening' && h.wall === divider?.id));

export const SCAN_ROOM = {source: SCAN_DATA.source, size, ceiling, walls: mainWalls, holes: mainHoles, objects,
  x0: closetX, closet: {x0: 0, x1: closetX, wallsLeftOut: walls.length - mainWalls.length, doorwayLeftOut: holes.length - mainHoles.length}};

// ---- Geometry --------------------------------------------------------------------------------------------------
const std = (color, roughness = .8, metalness = 0) => new THREE.MeshStandardMaterial({color, roughness, metalness});
function plankTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#3a2a20'; x.fillRect(0, 0, 512, 512);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 8; row++) {
    const y = row * 64, off = rnd() * 400;
    for (let k = -1; k < 3; k++) { x.fillStyle = `hsl(22, ${28 + rnd() * 10}%, ${16 + rnd() * 6}%)`; x.fillRect(off + k * 400, y + 1, 398, 62); }
    x.fillStyle = '#1d140f'; x.fillRect(0, y, 512, 1.5);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function curtainTexture() { // patterned curtain behind Titan-3 (IMG_2841): rust, cream and teal medallions; drawn, not photographed
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#b4532f'; g.fillRect(0, 0, 256, 512);
  for (let r = 0; r < 8; r++) for (let k = 0; k < 4; k++) {
    const cx = k * 64 + (r % 2) * 32, cy = r * 64 + 32;
    g.fillStyle = '#efe3c8'; g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.fill();
    g.fillStyle = '#2f7f86'; g.beginPath(); g.arc(cx, cy, 14, 0, 7); g.fill();
    g.fillStyle = '#d99a3e'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

const T = .1;                      // drawn wall thickness, outside the scanned inner surface
const wallMat = std(0xf1efea, .92), trimMat = std(0xffffff, .55), doorMat = std(0xf4f2ee, .5), steel = std(0x9aa0a4, .35, .6);
const glassMat = new THREE.MeshPhysicalMaterial({color: 0xbcd6e4, roughness: .05, transparent: true, opacity: .35, depthWrite: false});

function slab(parent, name, w, h, d, mat, along, y, out, wall) {   // a box placed in a wall's own frame
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.name = name;
  m.position.copy(wall.center).setY(y).addScaledVector(wall.along, along).addScaledVector(wall.normal, out);
  m.rotation.y = Math.atan2(-wall.along.z, wall.along.x); m.castShadow = false; m.receiveShadow = true; parent.add(m); return m;
}

/** Build the room. Returns {group, colliders, update(camera)}; update hides the walls between the camera and the room. */
export function buildScanRoom() {
  const root = new THREE.Group(); root.name = 'Home print room (scan)';
  const mainW = size.w - closetX, midX = (closetX + size.w) / 2; // main room only (closet out)
  const tex = plankTexture(); tex.repeat.set(mainW / 1.2, size.d / 1.2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(mainW + .02, size.d + .02), new THREE.MeshStandardMaterial({map: tex, roughness: .78, metalness: .02}));
  floor.name = 'Floor'; floor.rotation.x = -Math.PI / 2; floor.position.set(midX, 0, size.d / 2); floor.receiveShadow = true;
  floor.userData.blocksTap = true; root.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(mainW, size.d), std(0xf7f6f2, .95)); ceil.name = 'Ceiling';
  ceil.rotation.x = Math.PI / 2; ceil.position.set(midX, ceiling, size.d / 2); root.add(ceil);

  const wallGroups = [], colliders = [];
  for (const w of mainWalls) {
    const g = new THREE.Group(); g.name = 'Wall'; g.userData.blocksTap = true; g.userData.wall = w; root.add(g);
    const stub = new THREE.Group(); stub.name = 'Wall base'; stub.userData.blocksTap = true; root.add(stub);  // low cut edge shown when the wall is hidden
    const cuts = mainHoles.filter(h => h.wall === w.id).sort((a, b) => a.along - b.along);
    const L = w.length, H = w.height, out = T / 2;
    let s = -L / 2;
    const piece = (a, b, y0, y1) => { if (b - a > .005 && y1 - y0 > .005) slab(g, 'Wall', b - a, y1 - y0, T, wallMat, (a + b) / 2, (y0 + y1) / 2, out, w); };
    for (const h of cuts) {
      const a = h.along - h.width / 2, b = h.along + h.width / 2;
      piece(s, a, 0, H); piece(a, b, h.bottom + h.height, H); piece(a, b, 0, h.bottom);
      // Trim round the hole (white casing, 60 mm), plus what fills it.
      const y0 = h.bottom, y1 = h.bottom + h.height, cw = .06;
      for (const side of [-1, 1]) slab(g, 'Casing', cw, y1 - y0 + (y0 > .01 ? cw : 0), .02, trimMat, h.along + side * (h.width / 2 + cw / 2), (y0 + y1) / 2 + (y0 > .01 ? 0 : cw / 2), -.01, w);
      slab(g, 'Casing', h.width + 2 * cw, cw, .02, trimMat, h.along, y1 + cw / 2, -.01, w);
      if (h.kind === 'window') {
        slab(g, 'Window sill', h.width + .12, .025, .12, trimMat, h.along, y0 - .012, -.05, w);
        slab(g, 'Window glass', h.width, h.height, .01, glassMat, h.along, (y0 + y1) / 2, .03, w);
        slab(g, 'Window sash bar', h.width, .03, .03, trimMat, h.along, (y0 + y1) / 2, .02, w);
        const curtain = std(0xffffff, .95); curtain.map = curtainTexture(); curtain.map.repeat.set(1, 2);
        for (const side of [-1, 1]) slab(g, 'Curtain', h.width * .42, y1 - y0 + .25, .02, curtain, h.along + side * (h.width * .5 + .02), (y0 + y1) / 2 - .05, -.09, w);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, h.width + .4, 10), steel); rod.name = 'Curtain rod';
        rod.rotation.z = Math.PI / 2; rod.rotation.y = Math.atan2(-w.along.z, w.along.x);
        rod.position.copy(w.center).setY(y1 + .1).addScaledVector(w.along, h.along).addScaledVector(w.normal, -.09); g.add(rod);
      }
      if (h.kind === 'door') { // closed (scan: is_open false): a plain white panel door with a lever handle
        slab(g, 'Door', h.width - .01, h.height - .01, .035, doorMat, h.along, y0 + h.height / 2, .02, w);
        for (const yy of [.35, .75]) slab(g, 'Door panel', h.width - .16, h.height * .32, .006, std(0xeceae5, .5), h.along, y0 + h.height * yy, -.001, w);
        slab(g, 'Door handle', .12, .018, .03, steel, h.along + h.width / 2 - .1, y0 + .98, -.03, w);
      }
      s = b;
    }
    piece(s, L / 2, 0, H);
    slab(g, 'Baseboard', L, .1, .015, trimMat, 0, .05, -.0075, w);
    slab(stub, 'Wall base', L, .12, T, wallMat, 0, .06, out, w);
    stub.visible = false;
    // Walk-mode obstacle (door closed counts as wall; the closet opening stays passable).
    const ends = [w.center.clone().addScaledVector(w.along, -L / 2), w.center.clone().addScaledVector(w.along, L / 2)];
    const openSpans = cuts.filter(h => h.kind === 'opening').map(h => [h.along - h.width / 2, h.along + h.width / 2]);
    const spans = [[-L / 2, L / 2]];
    for (const [a, b] of openSpans) { const [p, q] = spans.pop(); spans.push([p, a], [b, q]); }
    for (const [a, b] of spans) {
      const p = w.center.clone().addScaledVector(w.along, a), q = w.center.clone().addScaledVector(w.along, b);
      colliders.push([Math.min(p.x, q.x) - .12, Math.min(p.z, q.z) - .12, Math.max(p.x, q.x) + .12, Math.max(p.z, q.z) + .12]);
    }
    void ends;
    wallGroups.push({g, stub, w});
  }

  // Cutaway: hide any wall whose outside faces the camera (camera outside that wall); show its low base instead.
  const tmp = new THREE.Vector3();
  function update(camera) {
    for (const {g, stub, w} of wallGroups) {
      const outside = tmp.copy(camera.position).sub(w.center).setY(0).dot(w.normal) > 0;
      g.visible = !outside; stub.visible = outside;
    }
    ceil.visible = camera.position.y < ceiling - .05 && camera.position.x > closetX && camera.position.x < size.w && camera.position.z > 0 && camera.position.z < size.d;
  }
  return {group: root, colliders, update, floor, walls: wallGroups}; // floor and walls: for the baked overview (home-overview.mjs)
}
