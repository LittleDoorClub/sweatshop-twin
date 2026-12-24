// SWEATSHOP Build 19: the Square D breaker panel in the closet by the bathroom (breaker-panel.mjs).
// mobile.mjs loads this after the first view (like the paint area): import('./breaker-panel/shop-mount.mjs').
//
// WHERE IT GOES (best fit from the room model; this session did not register the photos):
// - Closet: the "Right closet" of shell.json (feature closet-right), between the Closet front return
//   (plan x 1.63-1.73, opening plan y 1.99-3.02) and the Main partition (plan x 2.33). In the plan its front
//   wall starts at the Bathroom-door wall right beside the blue-marked bathroom door's right-hand jamb
//   (door opening plan x 0.77-1.58), and its opening is also right of the open passage into the room with
//   the toilet, sink and frosted shower (furnishings.mjs). It holds the scene's dark steel shelving
//   "Opposite open closet shelf" (plan y 2.16-2.86), the stand-in for the black wire shelving in the photos.
// - Wall: the closet's back wall = the west face of the Main partition (plan x 2.33, white side; the green
//   side faces the workshop). In Anthony's frame VID_098 00:48:03 the panel is on the wall facing the closet
//   opening with the shelving to its right; looking into this closet (east) right is south, so the panel
//   goes just north of the shelving: centre plan y ~3.00 (world z -3.00), 1.55 m up, 2 mm proud of the
//   wall, front (+Z) facing west into the closet.
import {createPanelSim, createBreakerPanel} from './breaker-panel.mjs';

const WALL_NAME = 'Main partition · pier';
const SHELF_NAME = 'Opposite open closet shelf';
const CENTRE_Y = 1.6;           // 19 Dec 2026: X5 photo 075 fit (1.55-1.70)
// 19 Dec 2026: X5 photo 075, registered to the room's door and jamb corners, puts the panel near the middle of the
// closet's back wall, centre world z about -2.57 (edges -2.69 / -2.46), with the shelving just south of it.
const PHOTO_Z = -2.57;
const PROUD = .002;             // gap between the box back and the wall surface
const GAP_TO_SHELF = .026;      // panel edge to the shelving's end post
const FALLBACK = {wallX: 2.33, shelfNorthZ: -2.858, closetNorthZ: -3.5095};

export function mountBreakerPanel(shop, {app}) {
  const {THREE, roomRoot} = shop.three;
  const sim = createPanelSim();
  const panel = createBreakerPanel(THREE, {sim});
  const {w: W} = sim.spec.size;

  // Read the wall and shelving from the scene so the panel sits on the real surface.
  const box = o => new THREE.Box3().setFromObject(o);
  const wall = roomRoot.children.find(o => o.isMesh && o.name === WALL_NAME);
  const shelf = roomRoot.children.find(o => o.name === SHELF_NAME);
  const wallX = wall ? box(wall).min.x : FALLBACK.wallX;
  const shelfNorthZ = shelf ? box(shelf).min.z : FALLBACK.shelfNorthZ;
  const z = Math.min(PHOTO_Z, shelfNorthZ - GAP_TO_SHELF - W / 2);
  panel.group.position.set(wallX - PROUD, CENTRE_Y, z);
  panel.group.rotation.y = -Math.PI / 2;            // panel +Z -> world -X, out of the wall into the closet
  panel.group.traverse(o => { if (o.isMesh && o.material?.visible !== false) { o.castShadow = true; o.receiveShadow = true; } });
  roomRoot.add(panel.group);
  shop.onTick((now, dt) => panel.update(dt));

  // Taps on the Workshop screen: a handle flips its breaker (ON -> OFF -> ON; a tripped one goes to OFF
  // first, as on the real panel). A tap on the cover brings the camera in front of the panel.
  const shown = o => { for (let t = o; t; t = t.parent) if (!t.visible) return false; return true; };
  const isPanel = o => { for (let t = o; t; t = t.parent) if (t === panel.group) return true; return false; };
  const solid = h => shown(h.object) && (h.object.material?.visible !== false || panel.pickables.includes(h.object));
  const active = () => app.dataset.screen === 'shop' && !app.dataset.demo && app.dataset.inspection !== 'true'
    && roomRoot.visible && !shop.screenFocused();
  const announce = document.getElementById('announce');
  shop.addTapTarget(panel.group, (near, {ray}) => {
    if (!near || !active()) return false;
    // The first thing along the ray, walls included: a tap through a wall is not for the panel.
    const first = ray.intersectObject(roomRoot, true).find(solid);
    if (!first || !isPanel(first.object)) return false;
    shop.clearSelection?.(); // 19 Dec 2026: tapping the panel lets go of whatever else was selected (nothing stays stuck lit)
    if (panel.pickables.includes(first.object)) {
      // Seen at an angle the 4 cm deep tap boxes overlap the next handle, so flip the handle the tap
      // passes closest to, not simply the first box the ray enters.
      const p = new THREE.Vector3();
      const hit = ray.intersectObjects(panel.pickables, false).map(h => h.object)
        .sort((a, b) => ray.ray.distanceSqToPoint(a.getWorldPosition(p)) - ray.ray.distanceSqToPoint(b.getWorldPosition(p)))[0];
      panel.tap(hit);
      const i = hit.userData.breaker, b = sim.breakers[i];
      if (announce && b) announce.textContent = `Breaker ${b.n} ${b.label}: ${b.pos.toUpperCase()}`;
      if (b?.pos === 'off') outageStart(i); else if (b?.pos === 'on') outageEnd(i);
      return true;
    }
    lookAtPanel();
    return true;
  });

  // Anthony, 20 Dec 2026 (summary): tapping a breaker should visibly flip it; the shop lights go off for a moment, then
  // the switch flips back up and the lights come back on, "until we make it more like a digital twin". The room goes
  // dark through the renderer's exposure (every light, lamp and screen at once; nothing else is changed), and comes
  // back when every breaker that was flipped off is on again.
  const renderer = shop.three.renderer;
  const HOLD_MS = 1600, DARK = .14;
  const off = new Map();                      // breaker index -> time it flips back on
  let normal = null, fade = null, busyUntil = 0; // fade: {from, to, t0, ms}; busyUntil: keep drawing while a handle moves
  const setLevel = (to, ms) => {
    if (normal === null) normal = renderer.toneMappingExposure;
    busyUntil = performance.now() + Math.max(ms, 350);
    fade = {from: renderer.toneMappingExposure, to: normal * to, t0: performance.now(), ms};
  };
  function outageStart(i) {
    off.set(i, performance.now() + HOLD_MS);
    setLevel(DARK, 90);
  }
  function outageEnd(i) {
    off.delete(i);
    if (!off.size) setLevel(1, 350);
  }
  const onShop = () => document.getElementById('workshop')?.dataset.screen === 'shop';
  shop.onTick(now => {
    for (const [i, at] of off) if (now >= at || !onShop()) {   // leaving the shop screen ends the outage at once
      const b = sim.breakers[i];
      if (b.pos === 'off') sim.toggle(i);           // the handle flips back up (panel.update animates it)
      if (announce) announce.textContent = `Breaker ${b.n} ${b.label}: ${b.pos.toUpperCase()}` + (b.pos === 'on' ? ', lights back on' : '');
      outageEnd(i);
    }
    if (fade && !onShop() && !off.size) fade = {...fade, ms: 0};
    if (fade) {
      const k = Math.max(0, Math.min(1, (now - fade.t0) / Math.max(1, fade.ms)));
      renderer.toneMappingExposure = fade.from + (fade.to - fade.from) * k;
      if (k >= 1) { if (!off.size && normal !== null) { renderer.toneMappingExposure = normal; normal = null; } fade = null; }
    }
    if (now < busyUntil) renderer.shadowMap.needsUpdate = true; // draw these frames even when the camera is still
  });

  function lookAtPanel() {
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(panel.group.quaternion);
    const centre = panel.group.position.clone().addScaledVector(front, sim.spec.size.d);
    shop.flyTo(centre.clone().addScaledVector(front, .42).add(new THREE.Vector3(0, .05, 0)).toArray(), centre.toArray(), 50);
  }

  // handleOnScreen(i): where breaker i's handle is on screen, in CSS pixels (tests tap it like a finger would).
  const handleOnScreen = i => {
    const v = panel.pickables[i].getWorldPosition(new THREE.Vector3()).project(shop.three.camera), r = renderer.domElement.getBoundingClientRect();
    return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  };
  const api = {panel, sim, lookAtPanel, handleOnScreen,
    status: () => ({attachedTo: panel.group.parent === roomRoot ? 'roomRoot' : null,
      position: panel.group.position.toArray().map(v => +v.toFixed(4)), rotationY: +panel.group.rotation.y.toFixed(4),
      wallX, shelfNorthZ: +shelfNorthZ.toFixed(4), wallFound: Boolean(wall), shelfFound: Boolean(shelf), ...sim.snapshot(),
      lightsOut: off.size > 0, exposure: +renderer.toneMappingExposure.toFixed(3)})};
  window.__sweatshopBreakerPanel = api;
  return api;
}
