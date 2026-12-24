// Gabe's home print farm as the app's floor (21 Dec 2026): the room from Anthony's LiDAR scan, its shelves, and the extras
// on the stacked Gigas. shop.mjs uses this in place of the shop's room and furniture when the app opens with ?site=home
// (home/site.mjs); the printers come from ./home-machines.mjs and are built by the shop's own printers.mjs.
// Room frame: scan 3FAF (home-scan-room.mjs) moved so the floor runs from z = 0 to z = -depth like the shop's.
// Splat hook: addSplat(object) lays a splat or mesh made from the same scan over the room (ARKIT_TO_ROOM puts the scan's
// raw ARKit coordinates into the room frame), e.g. window.__b19Home.addSplat(splatMesh).
import * as THREE from 'three';
import {SCAN_ROOM, ARKIT_TO_ROOM, buildScanRoom} from './home-scan-room.mjs';
import {buildStations, addGigaHomeExtras, buildWallReels, tintGigaFrame} from './home-stations.mjs';
import {makeWallMountedCR30} from './cr-30.mjs';
import {bakeRoom} from './home-overview.mjs';

const {w: W, d: D} = SCAN_ROOM.size, H = SCAN_ROOM.ceiling;

// The scanned furniture box of this category nearest to (x, z), in the scan's room frame.
const scanBox = (category, x, z) => SCAN_ROOM.objects.filter(o => o.category === category)
  .sort((a, b) => Math.hypot(a.center.x - x, a.center.z - z) - Math.hypot(b.center.x - x, b.center.z - z))[0];
const windowTable = scanBox('table', 2.4, .4);

// Shelves (room frame). Where each comes from: 3D-Builds/2026-12-20_claude_gabe-home-print-room/README.md.
export const HOME_STATIONS = [
  {id: 'window-shelf', kind: 'wood-table', name: 'Window shelf', x: windowTable.center.x, z: .33, yaw: 0,
    w: windowTable.depth, d: .66, shelves: [.10, windowTable.top, 1.46], color: 0x80522f},
  {id: 'corner-shelf', kind: 'pipe-shelf', name: 'Corner shelf', x: 3.37, z: .33, yaw: 0, w: 1.18, d: .62,
    shelves: [.58, 1.38, 2.20], boardColors: [0xb9b2a6], color: 0x3a2a22},

];

// Live light round the Giga stack (Rec 02 of Gabe's Codex twin review, 21 Dec 2026): violet from the magenta LED strip on
// the upper frame (IMG_2847), cool blue on the lower frame as the 2026 scan shows it. Made once; they light the room only
// up close and are black from afar, where the baked overview already holds their light. Their color is what changes,
// not their intensity: selection-look.mjs rewrites every light's intensity during its brief dim and puts the old value
// back after, which would undo an intensity change made at that moment. A color change, like an intensity change,
// needs no shader rebuild.
export const STACK_LIGHTS = [
  {name: 'Giga LED glow (violet)', color: 0xb455ff, intensity: 2.4, distance: 3.4, decay: 1.5, y: 2.45, ahead: 0},
  {name: 'Giga frame light (blue)', color: 0x4f74ff, intensity: 2.2, distance: 2.8, decay: 1.5, y: .70, ahead: .95}, // ahead: toward the room, in front of the frame
];

// A stand-in for the shop's shell.json, so the shop's camera fit, walk limits and floor box work unchanged
// (plan coordinates: x across, y = -z).
export const HOME_SHELL = {
  build: 'home-3FAF', units: 'meters', width: W, depth: D, height: H,
  boxes: [{name: 'Floor', x0: SCAN_ROOM.x0 ?? 0, x1: W, y0: 0, y1: D, bottom: -.02, top: 0, material: 'floor', feature: null}], // closet out
  runs: [], features: [], cutouts: {},
  door: {hinge: [-50, -50], width: 0, height: 2, opensToward: 'none', defaultDegrees: 0}, // the home door stays shut
};

export function buildHomeRoom(root) {
  const holder = new THREE.Group(); holder.name = 'Gabe\'s home print room'; holder.position.z = -D; root.add(holder);
  globalThis.__b19Shared?.rev5Home?.(root); // Codex room revision 5 wall pieces (codex-rev5.mjs): signed in only, plain shapes
  // Close-up level: the lit room (walls, floor, shelves, wall reels). The overview level is baked from it once the
  // printers stand (afterPrinters), and the shop's shared overview / close-up system swaps the two (home-overview.mjs).
  const lit = new THREE.Group(); lit.name = 'Home room (lit)'; holder.add(lit);
  const shell = buildScanRoom(); lit.add(shell.group);
  const stations = buildStations(HOME_STATIONS); lit.add(stations.group);
  // IMG_2861 shows the belt printer fixed beside the closet opening. Keep that
  // divider, with the other door wall and marked empty furniture out of the view.
  const beltPrinter = makeWallMountedCR30();
  const mountWall = shell.walls.find(({w}) =>
    Math.abs(w.along.z) > .9 && Math.abs(w.center.x - SCAN_ROOM.x0) < .08);
  beltPrinter.rotation.y = Math.PI / 2;
  beltPrinter.position.set(SCAN_ROOM.x0 + .035, 1.62, 2.04);
  holder.add(beltPrinter);
  const reels = buildWallReels({wallX: W, zMid: 2.15}); lit.add(reels.group);
  let baked = null, sunLight = null, detail = null; const stackLights = [];
  const setLevel = level => { for (const l of stackLights) l.color.setHex(level === 'overview' ? 0x000000 : l.userData.on); };
  let bakeMs = 0, baking = false;
  async function bakeOverview(printers) { // once, after the printers stand: their boxes throw the baked sun shadow
    const t0 = performance.now(); baking = true;
    let scene = holder; while (scene.parent) scene = scene.parent;
    let hemi = null; scene.traverse(o => { if (o.isHemisphereLight && !hemi) hemi = o; });
    scene.updateMatrixWorld(true);
    const local = o => holder.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
    const lights = {
      hemi: hemi ? {sky: hemi.color, ground: hemi.groundColor, intensity: hemi.intensity}
        : {sky: new THREE.Color(0xf7faf4), ground: new THREE.Color(0xc6b09a), intensity: 2.45}, // shop.mjs's hemisphere
      sun: {color: sunLight?.color ?? new THREE.Color(0xfff4de), intensity: sunLight?.intensity ?? 2.05,
        dir: sunLight ? local(sunLight).sub(local(sunLight.target)) : new THREE.Vector3(1.4, 6.4, 1.4)},
      points: stackLights.map(l => ({color: new THREE.Color(l.userData.on), intensity: l.intensity, distance: l.distance, decay: l.decay, position: local(l)})),
    };
    const toLocal = holder.matrixWorld.clone().invert(), blockers = [];
    stations.group.traverse(o => { // the wall reels throw no shadow (buildWallReels)
      if (o.isMesh && o.castShadow) blockers.push({box: new THREE.Box3().setFromObject(o).applyMatrix4(toLocal), opacity: .85});
    });
    for (const [id, p] of printers) if (p?.group) blockers.push({box: new THREE.Box3().setFromObject(p.group).applyMatrix4(toLocal), opacity: /^godzilla/.test(id) ? .35 : .6});
    const result = await bakeRoom([
      ...shell.walls.flatMap(({g, stub, w}) => [{roots: [g], follow: g, away: w.normal, fine: true}, {roots: [stub], follow: stub}]),
      {roots: [shell.floor, stations.group, reels.group], follow: null, name: 'floor, shelves and reels'},
    ], {lights, blockers, frame: holder});
    baked = result; holder.add(baked.group); bakeMs = performance.now() - t0;
    for (const {follow, mesh} of baked.pairs) if (follow) mesh.visible = follow.visible;
    const levels = globalThis.__sweatshopDetail; // the shop's shared overview / close-up system (speed-looks session)
    if (levels?.register) {
      detail = levels.register({id: 'home-room', room: true, area: holder, overview: baked.group, close: lit, near: 3.0, far: 3.4, onLevel: setLevel});
      setLevel(detail.level);
    } else { baked.group.visible = false; setLevel('close'); } // older shop: the lit room and live lights, as before
  }
  // Walk obstacles in plan coordinates (the shop's walk-collision.mjs adds the body radius itself).
  const plan = ([x0, z0, x1, z1], pad = 0) => ({x0: x0 + pad, x1: x1 - pad, y0: D - z1 + pad, y1: D - z0 - pad, bottom: 0, top: 2});
  const collision = [...shell.colliders.map(c => plan(c, .1)), ...stations.colliders.map(c => plan(c))];
  const ceiling = new THREE.Group(); // the scan room shows its own ceiling only from inside (update below)
  const splats = new THREE.Group(); splats.name = 'Scan overlays'; holder.add(splats);
  return {
    holder, ceiling, ceilingFixtures: [], perimeterDetails: [], wallMeshes: [], collision, roomFeatures: [],
    door: {rotation: {y: 0}},
    update(camera) { // walls between the camera and the room hide; a low stub shows where they stand
      holder.updateMatrixWorld(); shell.update({position: holder.worldToLocal(camera.getWorldPosition(new THREE.Vector3()))});
      beltPrinter.visible = mountWall?.g.visible ?? false;
      if (baked) for (const {follow, mesh} of baked.pairs) if (follow) mesh.visible = follow.visible;
    },
    afterPrinters(printers) { // stacked Gigas: plywood board, TRONXY sheet, floor spool stands, LED strip (IMG_2846/2847)
      const bottom = printers.get('godzilla-3'), top = printers.get('godzilla-1');
      if (bottom && top) addGigaHomeExtras(bottom.group, top.group, {topFT: (57 + 1296) / 1000});
      if (bottom) { // the Giga stack's footprint joins the walk obstacles
        const b = new THREE.Box3().setFromObject(bottom.group);
        collision.push({x0: b.min.x, x1: b.max.x, y0: -b.max.z, y1: -b.min.z, bottom: 0, top: 2});
      }
      if (top) tintGigaFrame(top.group, 0x994ca8, {mix: .45, glow: .22});    // violet upper frame (scan color)
      if (bottom) tintGigaFrame(bottom.group, 0x5a6aa1, {mix: .40, glow: .16}); // cool blue lower frame (scan color)
      const g = (top ?? bottom)?.group.position;
      if (g && !stackLights.length) for (const s of STACK_LIGHTS) {
        const light = new THREE.PointLight(s.color, s.intensity, s.distance, s.decay); light.name = s.name;
        light.position.set(g.x - s.ahead, s.y, g.z); light.userData.on = s.color; root.add(light); stackLights.push(light); // the stack faces -x
      }
      if (!baked && !baking) bakeOverview(printers).catch(error => console.warn('Home overview not baked; the lit room stays:', error));
    },
    get detail() { return detail; },
    get bake() { return baked && {meshes: baked.pairs.length, ms: Math.round(bakeMs)}; }, // for tests: ms from start to done
    light(sun) { sunLight = sun; sun.position.set(W * .55 + 1.2, 6.4, -D * .5 + 1.4); sun.target.position.set(W * .5, 0, -D * .5); },
    addSplat(object) { // object in the scan's raw ARKit coordinates
      object.matrixAutoUpdate = false; object.matrix.copy(ARKIT_TO_ROOM); splats.add(object); return object;
    },
  };
}
