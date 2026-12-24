import * as THREE from 'three';
import {PRINTER_PARTS} from '../printers.mjs';

// Gabe's home print room: the shelves and racks seen in Anthony's photos (20 Dec 2026), plus the Giga stack's extras.
// Their places and sizes come from home-machines.mjs (STATIONS), which takes them from the RoomPlan scan where it has them.
// The room shell (walls, floor, door, window) is in home-scan-room.mjs. Units: metres, +Y up.

const mm = v => v / 1000;
const std = (color, roughness = .7, metalness = .02) => new THREE.MeshStandardMaterial({color, roughness, metalness});
function box(parent, name, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.name = name; m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function cyl(parent, name, r, len, mat, x, y, z, axis = 'y') {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 18), mat); m.name = name; m.position.set(x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2;
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}

// Shelves and racks (the room shell itself is in home-scan-room.mjs). Each station is built in its own frame:
// x across its width, z toward its front, then turned by s.yaw and moved to (s.x, s.z).
export function buildStations(STATIONS) {
  const root = new THREE.Group(); root.name = 'Shelves';
  const colliders = []; // walk-mode obstacles in plan: [x0, z0, x1, z1]
  for (const s of STATIONS) {
    const g = new THREE.Group(); g.name = s.name; g.userData.station = s.id; root.add(g);
    g.position.set(s.x, 0, s.z); g.rotation.y = s.yaw ?? 0;
    const x0 = -s.w / 2, x1 = s.w / 2, z0 = -s.d / 2, z1 = s.d / 2;
    const c = Math.abs(Math.cos(s.yaw ?? 0)), n = Math.abs(Math.sin(s.yaw ?? 0)), hx = (s.w * c + s.d * n) / 2, hz = (s.w * n + s.d * c) / 2;
    colliders.push([s.x - hx - .05, s.z - hz - .05, s.x + hx + .05, s.z + hz + .05]);
    const top = s.shelves[s.shelves.length - 1] + .02;
    if (s.kind === 'pipe-shelf') {
      // Black iron pipe uprights (IMG_2843 right edge) and dark-stained boards; flanges on the wall behind (IMG_2842/2843).
      const iron = std(0x1d1e20, .45, .55), board = std(s.color, .82, 0);
      for (const px of [x0 + .03, x1 - .03]) for (const pz of [z0 + .04, z1 - .04]) {
        cyl(g, 'Iron pipe upright', mm(16.7), top, iron, px, top / 2, pz);
        cyl(g, 'Pipe floor flange', mm(30), mm(8), iron, px, mm(4), pz);
      }
      s.shelves.forEach((y, i) => box(g, 'Shelf board', s.w, .028, s.d, s.boardColors?.[i] ? std(s.boardColors[i], .88, 0) : board, 0, y - .014, 0));
      for (const px of [x0 + .35, x1 - .35]) { // wall flanges with short pipes under the top board
        cyl(g, 'Wall pipe flange', mm(30), mm(8), iron, px, s.shelves[1] - .12, z0 + .004, 'z');
        cyl(g, 'Wall pipe arm', mm(13), .30, iron, px, s.shelves[1] - .12, z0 + .15, 'z');
      }
    } else if (s.kind === 'workbench') {
      // Workbench seen in scan frames 690/698/1751: top at the scan's height. Its pegboard hangs on the closet wall and is
      // left out: when that wall is cut away for the view, a loose board would block the window shelf.
      const top_ = std(0x8a6a4c, .8, 0), leg = std(0x2b2b2d, .6, .3);
      box(g, 'Bench top', s.w, .04, s.d, top_, 0, s.shelves[0] - .02, 0);
      for (const px of [x0 + .04, x1 - .04]) for (const pz of [z0 + .04, z1 - .04]) box(g, 'Bench leg', .04, s.shelves[0] - .04, .04, leg, px, (s.shelves[0] - .04) / 2, pz);
    } else if (s.kind === 'side-rack') {
      // Bare steel rack (home-scene.mjs, 'side-rack'): four 32 mm uprights, boards, a folded rail under each board's front.
      // The uprights' perforations are not drawn. Nothing stands on it.
      const steel = std(0x78543c, .4, .57), rail = std(0x78543c, .5, 0), board = std(0x9f6c44, .5, 0);
      for (const px of [x0 + .016, x1 - .016]) for (const pz of [z0 + .016, z1 - .016]) box(g, 'Rack upright', .032, top, .032, steel, px, top / 2, pz);
      for (const y of s.shelves) {
        box(g, 'Shelf board', s.w, .036, s.d, board, 0, y - .018, 0);
        box(g, 'Shelf rail', s.w, .054, .021, rail, 0, y - .063, z1 - .0105);
      }
    } else {
      // Wood rack / table: 2x4 posts (38 x 89 mm) and boards; the pine rack has a cross rail under the top shelf (IMG_2840).
      const wood = std(s.color, .8, 0), board = std(new THREE.Color(s.color).multiplyScalar(1.08).getHex(), .82, 0);
      for (const px of [x0 + .045, x1 - .045]) for (const pz of [z0 + .02, z1 - .02]) box(g, 'Wood post', .089, top, .038, wood, px, top / 2, pz);
      for (const y of s.shelves) {
        box(g, 'Shelf board', s.w, .028, s.d, board, 0, y - .014, 0);
        box(g, 'Shelf rail', s.w, .089, .038, wood, 0, y - .07, z1 - .02);
      }
      if (s.kind === 'wood-rack') box(g, 'Floor board', s.w, .028, s.d, board, 0, .014, 0);
    }
  }
  return {group: root, colliders};
}

// Small merge for the wall reels: [{geometry, matrix}] -> one non-indexed geometry (position, normal).
function merged(list) {
  const pos = [], nrm = [], n3 = new THREE.Matrix3(), v = new THREE.Vector3();
  for (const {geometry, matrix} of list) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry, P = g.attributes.position, N = g.attributes.normal;
    n3.getNormalMatrix(matrix);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(matrix); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); nrm.push(v.x, v.y, v.z);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.computeBoundingSphere(); return out;
}

// Filament reels on the end wall behind the Giga stack (Rec 06 of Gabe's Codex twin review, 21 Dec 2026: "adds the side
// racks and wall reels"). Photo estimates, UNVERIFIED: IMG_2847 shows two rows of 1 kg spools side by side behind the
// upper Giga, the top row hanging on a dowel under a white rail, the lower row standing on a light wood board; IMG_2846
// shows a small dark board behind the lower Giga with two black, nearly empty reels on a dowel beside it. Heights are
// read off those photos (camera about 1.8 m up, wall about 2.6 m away), so they can be some 15 cm off; the RoomPlan
// scan has no box for them. Spools: one merged mesh for the flanges and one per filament color, all plain lit materials
// (the shader the room already uses, so nothing new has to compile when the close view first shows). In the room frame (x to the end wall at wallX, z from the window wall).
export function buildWallReels({wallX, zMid}) {
  const root = new THREE.Group(); root.name = 'Wall reels';
  const white = std(0xe8e6e0, .6, .05), pine = std(0xc49a68, .8, 0), dark = std(0x5a4a3c, .9, 0), dowel = std(0xb08a5e, .7, 0);
  const R = .1, W = .065, t = .004, x = wallX - .115;           // 1 kg spool: 200 mm across, 65 mm wide; 15 mm off the wall
  const flanges = [], windings = [], flangeGeo = new THREE.CylinderGeometry(R, R, t, 20), m = new THREE.Matrix4();
  const turn = new THREE.Matrix4().makeRotationX(Math.PI / 2);  // cylinder axis along z, along the wall
  function reel(y, z, color, fill = .8) {
    for (const s of [-1, 1]) flanges.push({geometry: flangeGeo, matrix: m.clone().makeTranslation(x, y, z + s * (W / 2 - t / 2)).multiply(turn)});
    const r = .05 + (R - .055) * fill;
    windings.push({geometry: new THREE.CylinderGeometry(r, r, W - 2 * t, 16, 1, true), matrix: m.clone().makeTranslation(x, y, z).multiply(turn), color});
  }
  // Top row (IMG_2847): white rail on the wall, dowel 1.97 m up, eight spools.
  const top = [0x2a2c30, 0xe8e6e0, 0x3f6fd8, 0x9cc6ff, 0xeae6dd, 0xb8401e, 0x1c1c1e, 0xd9d3c6], step = .085;
  box(root, 'Reel rail', .03, .08, top.length * step + .08, white, wallX - .015, 2.12, zMid);
  for (const s of [-1, 1]) box(root, 'Reel rail bracket', .13, .10, .02, white, wallX - .065, 2.06, zMid + s * (top.length * step / 2 + .03));
  cyl(root, 'Reel dowel', .011, top.length * step + .08, dowel, x, 1.97, zMid, 'z');
  top.forEach((c, i) => reel(1.97, zMid + (i - (top.length - 1) / 2) * step, c));
  // Lower row (IMG_2847): light wood board 1.55 m up, seven spools standing on it.
  const low = [0xe06a1c, 0xeeeeea, 0x8a9096, 0xc05ad8, 0xf2f0ea, 0x2a2a2c, 0x4a6fd0];
  box(root, 'Reel board', .19, .022, low.length * step + .06, pine, wallX - .095, 1.545, zMid);
  low.forEach((c, i) => reel(1.556 + R, zMid + (i - (low.length - 1) / 2) * step, c));
  // Behind the lower Giga (IMG_2846): small dark board 1.15 m up, two black reels on a dowel to its window side.
  box(root, 'Wall board', .20, .025, .40, dark, wallX - .10, 1.1375, zMid + .15);
  cyl(root, 'Reel dowel', .011, .2, dowel, x, 1.17, zMid - .22, 'z');
  for (const dz of [-.04, .04]) reel(1.17, zMid - .22 + dz * 1.1, 0x16181a, .15);
  const byColor = new Map(); for (const wnd of windings) byColor.set(wnd.color, [...(byColor.get(wnd.color) ?? []), wnd]);
  const meshes = [new THREE.Mesh(merged(flanges), std(0x1d1f22, .55, .1))]; meshes[0].name = 'Reel flanges';
  for (const [color, list] of byColor) { const m = new THREE.Mesh(merged(list), std(color, .7, .02)); m.name = 'Reel filament'; meshes.push(m); }
  for (const mesh of meshes) root.add(mesh);
  root.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } }); // flat on the wall: no shadow pass
  return {group: root};
}

// The light on each Giga frame, as color in its own copy of the ELEGOO white frame material (Rec 02 of Gabe's Codex
// review: violet on the upper frame, cool blue on the lower, as the 2026 scan shows them: #994ca8 and #5a6aa1). The
// copy stays the same at every distance; up close the stack's live lights add to it (home-scene.mjs).
export function tintGigaFrame(giga, color, {mix = .3, glow = .12} = {}) {
  const white = PRINTER_PARTS.materials.gigaWhite, copies = new Map(), tint = new THREE.Color(color);
  giga.traverse(o => {
    const mat = o.isMesh ? o.material : null;
    if (!mat || Array.isArray(mat) || !mat.isMeshStandardMaterial) return;
    if (mat !== white && !(mat.color.equals(white.color) && mat.roughness === white.roughness && mat.metalness === white.metalness)) return;
    if (!copies.has(mat)) {
      const c = mat.clone(); c.color.lerp(tint, mix); c.emissive.copy(tint); c.emissiveIntensity = glow; copies.set(mat, c);
    }
    o.material = copies.get(mat);
  });
  return copies.size;
}

// Home-only additions around the two stacked Gigas (photo estimates, UNVERIFIED): plywood board between them,
// magenta LED strip round the upper frame, orange hangers on its top rear profile, a gray TRONXY one-piece sheet on the
// lower bed, and two black spools on orange floor stands behind the lower one. Coordinates are in each Giga's own frame.
export function addGigaHomeExtras(bottom, top, {topFT}) {
  const {spool, label, materials: M} = PRINTER_PARTS;
  // Board on top of the lower Giga (IMG_2846/2847: weathered gray-brown plywood with tools on it). Darker than the
  // first build's light plywood so the wood reads apart from the white steel frames (Rec 06 of Gabe's Codex review).
  const ply = std(0x8a7660, .9, 0);
  box(bottom, 'Plywood board between the Gigas', 1.26, .018, 1.20, ply, 0, topFT + .009, 0);
  // TRONXY one-piece PEI sheet replaces the four ELEGOO plates on the lower bed (IMG_2846).
  bottom.traverse(o => { if (o.name === 'Fixed PEI heatbed panel') o.visible = false; });
  const plateY = (() => { let y = 0; bottom.traverse(o => { if (o.name === 'Heated bed assembly') { o.geometry.computeBoundingBox(); y = o.position.y + o.geometry.boundingBox.max.y; } }); return y; })();
  box(bottom, 'TRONXY PEI sheet', .83, .0015, .83, std(0x8d9196, .55, .35), 0, plateY + .006, .04);
  const t = label(bottom, 'Sheet print', 'TRONXY', .16, .03, {color: '#e8eaec', font: '800', px: 64});
  if (t) { t.rotation.x = -Math.PI / 2; t.position.set(-.26, plateY + .0072, .40); }
  const w = label(bottom, 'Sheet print', 'HOT SURFACE  DO NOT TOUCH!', .22, .02, {color: '#e8eaec', font: '700', px: 64});
  if (w) { w.rotation.x = -Math.PI / 2; w.position.set(.24, plateY + .0072, .40); }
  // Two black spools on orange floor stands behind the lower Giga (IMG_2846, seen through the frame).
  const orange = M.gigaOrange;
  [-.16, .16].forEach((dx, i) => {
    const stand = new THREE.Group(); stand.name = 'Floor spool stand'; stand.position.set(dx, 0, -.76); bottom.add(stand);
    const bearing = std(0xadb1b6, .33, .52), rollMat = std(0x242629, .62, .12);
    const span = .128;
    box(stand, 'ELEGOO orange spool stand base', .185, .010, span + .018, orange, 0, .005, 0);
    for (const side of [-1, 1]) {
      box(stand, 'Orange side plate', .185, .026, .012, orange, 0, .023, side * (span / 2 + .006));
      for (const x of [-.058, .058]) {
        cyl(stand, 'Exposed steel roller bearing', .011, .004, bearing, x, .032, side * (span / 2 + .013), 'z');
        cyl(stand, 'Bearing hub fastener', .004, .005, rollMat, x, .032, side * (span / 2 + .016), 'z');
      }
    }
    for (const x of [-.058,.058]) cyl(stand, 'Spool support roller', .012, span, rollMat, x, .032, 0, 'z');
    const r = spool(stand, 0, .032 + Math.sqrt(.11 ** 2 - .058 ** 2), 0, 'black1kg', 'black');
    r.rotation.y = Math.PI / 2;
    r.userData.slot = i; r.userData.homeFeeds = 'Giga, bottom';
  });
  // Magenta LED strip round the top frame of the upper Giga (IMG_2847).
  const led = new THREE.MeshBasicMaterial({color: 0xff4fd8}); led.toneMapped = false;
  for (const [w, d, x, z] of [[1.10, .012, 0, .555], [1.10, .012, 0, -.555], [.012, 1.04, .585, 0], [.012, 1.04, -.585, 0]]) {
    const s = box(top, 'Magenta LED strip', w, .008, d, led, x, topFT - .04, z); s.castShadow = false;
  }
  // Four orange L hangers on the top rear profile (IMG_2847), spaced like ELEGOO's spool-arm holes.
  for (const x of [-.30, -.10, .10, .30]) {
    box(top, 'Orange hanger', .022, .16, .022, orange, x, topFT - .11, -.53);
    box(top, 'Orange hanger', .022, .022, .12, orange, x, topFT - .18, -.48);
  }
}
