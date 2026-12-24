import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from '../mobile-assets.mjs';
// The fixture and simulation belong to the 3D shop. camera-pair.mjs owns both live streams.
import {mountBulbCam} from './wyze-bulbcam.mjs';

// PLACEHOLDER SPOT. Where the Bulb Cam really hangs is not known yet: Gabe said it is at his house today and
// will move to the shop. This is the recessed ceiling light over the upper printer worktop from room.mjs
// (flush light at plan x 3.74, plan y 4.07; world z = -plan y) under the 2.543 m ceiling from shell.json.
// The flush light there is taken out and the bulb sits in an open can with its E26 socket 14 cm up
// (INTEGRATION.md). Change PLAN and AIM when the real socket is known.
const PLAN = [3.74, 4.07];
const SOCKET_UP = .14;                                    // E26 socket tip above the ceiling surface
const AIM = {yaw: 0, pan: 0, tilt: 40, extendMm: 30};     // rod pulled out so the head clears the trim
const CAN = {r: .0755, hole: .076, depth: .17, trimR: .092, trim: .006}; // 6-inch class can and trim (assumed)
const CEILING_FALLBACK = 2.543427;

export function mountBulbCamInShop(shop, {app}) {
  const {THREE, scene, camera, renderer, orbit, roomRoot} = shop.three;
  const phone = innerWidth < 700;
  const x = PLAN[0], z = -PLAN[1];

  // The room: ceiling slab, the flush light at the spot, the parts the dollhouse view cuts away.
  const ceiling = roomRoot.children.find(o => o.isMesh && o.name === 'Ceiling');
  const ceilingY = ceiling ? new THREE.Box3().setFromObject(ceiling).min.y : CEILING_FALLBACK;
  const lens = roomRoot.children.find(o => o.name === 'Recessed ceiling light' && Math.hypot(o.position.x - x, o.position.z - z) < .05);
  lens?.removeFromParent();
  if (ceiling) cutCanHole(THREE, ceiling, ceilingY, x, z);

  // The can, trim and socket the bulb screws into.
  const fixture = new THREE.Group(); fixture.name = 'Wyze Bulb Cam fixture (placeholder spot)';
  fixture.userData = {what: 'Wyze Bulb Cam "SkyView 1" in a recessed ceiling can', basis: 'placeholder',
    note: 'Where it really hangs is not known yet; it moves from Gabe\'s house to the shop.'};
  roomRoot.add(fixture);
  const housing = buildCan(THREE, fixture, x, ceilingY, z);
  // The housing sits inside the ceiling, so it hides with the ceiling in the dollhouse (orbit) view; the trim
  // ring, lampholder and bulb stay, like the ceiling fan, so the camera can still be seen and tapped there.
  const syncHousing = () => { for (const m of housing) m.visible = !ceiling || ceiling.visible; };

  // Panel host: a shadow root so the shop's button styles do not reach the Wyze panel.
  const host = document.createElement('section');
  host.id = 'bulbcamPanel'; host.hidden = true; host.setAttribute('aria-label', 'SkyView 1 Bulb Cam');
  const shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = `<link rel="stylesheet" href="${staticURL(new URL('./wyze-bulbcam.css', import.meta.url)).href}">` +
    '<style>:host{display:block;background:#121416;color-scheme:dark}.wbc{min-height:100%}</style>';
  const rig = document.getElementById('orcaRig');
  (rig?.parentElement ?? app).insertBefore(host, rig?.nextSibling ?? null);
  const sceneEl = document.getElementById('scene'), viewEl = document.getElementById('viewport');
  const back=()=>document.querySelector('#workflow [data-action="open:cameras"]')?.click();
  let feed='titan',coneOn=true;
  const bulbCam = mountBulbCam({scene, parent: fixture, renderer, panelHost: shadow,
    position: [x, ceilingY + SOCKET_UP, z], ...AIM, mode: 'simulation',
    viewWidth: phone ? 384 : 480, cubeSize: phone ? 192 : 256,
    onFocus: (obj, what) => focusOn(obj, what), onClose: back, selectionLook: shop.selectionLook,
    // Central clear (shop.clearSelection: ✕ Done, Esc, empty tap): close the part card, back to the camera picture.
    onCleared: () => { if (feed === 'skyview') { bulbCam.panel.el.querySelector('[data-tab="live"]')?.click(); lookAtBulb(); } }});
  bulbCam.setVisible(false);
  bulbCam.cone.visible = false;
  bulbCam.panel.el.addEventListener('wbc-cone', e => { coneOn = e.detail; });
  function syncView(){
    // Cut away the ceiling trim above Vampire with the ceiling in the printer view.
    fixture.visible = app.dataset.screen !== 'printers';
    const active=app.dataset.screen==='bulb';
    if(active===!host.hidden)return;
    feed=active?'skyview':'titan';host.hidden=!active;
    bulbCam.setVisible(active);
    if(active)lookAtBulb();
    else{
      bulbCam.unhighlight();
      bulbCam.panel.el.querySelector('[data-level="outside"]')?.click();
      if(ceiling)ceiling.visible=shop.mode()==='walk';
    }
    fitPhone();
  }
  new MutationObserver(syncView).observe(app,{attributes:true,attributeFilter:['data-screen']});
  syncView();
  // The 3D view while SkyView 1 is picked: the bulb in its can, the worktop printers it watches below.
  // The orbit view keeps the eye a little above what it looks at: look from the aisle side, just under the
  // ceiling, at a point under the bulb, so the bulb shows in its can with the printers it watches below.
  function lookAtBulb() {
    const t = [x, ceilingY - .26, z];
    shop.flyTo([t[0] - .45, t[1] + .19, t[2] + .54], t, phone ? 58 : 50);
  }
  function focusOn(obj, what) {
    if (feed !== 'skyview' || !obj) return;
    const box = new THREE.Box3(), b = new THREE.Box3();
    (function walk(o) {
      if (o.userData.noFocus || o.isBox3Helper) return;
      if (o.isMesh) { const g = o.isInstancedMesh ? (o.computeBoundingBox(), o.boundingBox) : (o.geometry.computeBoundingBox(), o.geometry.boundingBox); box.union(b.copy(g).applyMatrix4(o.matrixWorld)); }
      o.children.forEach(walk);
    })(obj);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    const dist = THREE.MathUtils.clamp(size * 2.2, .14, 1.2);
    const dir = what === 'chip' ? bulbCam.model.lensDirection().add(new THREE.Vector3(0, .5, 0)).normalize()
      : camera.position.clone().sub(orbit.target).normalize();
    shop.flyTo(center.clone().addScaledVector(dir, dist).toArray(), center.toArray(), camera.fov);
  }

  // In the dollhouse (orbit) view the shop hides its ceiling and cuts the front wall down. The lens should
  // still see the whole room, so those pieces are put back only while the camera picture is captured.
  const lowerWalls = roomRoot.children.filter(o => o.isMesh && o.name.startsWith('Lower perimeter'));
  const frontDetails = roomRoot.children.filter(o => o.isMesh && Math.abs(o.position.z) < .25 &&
    /^(Lower window|Lower exterior door|Glazed panel|Lower rail|Entry leaf|Raised door panel|Latch)/.test(o.name));
  function wholeRoom() {
    if (shop.mode() === 'walk') return null;
    const saved = [ceiling, ...housing, ...lowerWalls, ...frontDetails].filter(Boolean).map(o => [o, o.visible, o.scale.y, o.position.y]);
    if (ceiling) ceiling.visible = true;
    for (const o of housing) o.visible = true;
    for (const o of frontDetails) o.visible = true;
    for (const o of lowerWalls) {
      const h = o.geometry.parameters.height;
      o.position.y = o.position.y - o.scale.y * h / 2 + h / 2; o.scale.y = 1; o.visible = true;
    }
    return () => { for (const [o, v, sy, py] of saved) { o.visible = v; o.scale.y = sy; o.position.y = py; } };
  }

  // Every frame: follow the screen, run the camera's behaviour (10 times a second while its panel is closed).
  let acc = 0, lastTick = 0;
  shop.onTick((now, dt) => {
    const sky=feed==='skyview',active=sky;
    // SkyView 3D view: the ceiling shows while the eye is under it (the dollhouse view otherwise hides it).
    if (sky && ceiling && shop.mode() !== 'walk') ceiling.visible = camera.position.y < ceilingY - .005;
    syncHousing();
    bulbCam.cone.visible = sky && coneOn;
    acc += dt;
    if (now - lastTick < (active ? 50 : 300)) return;
    const step = Math.min(acc, .25); acc = 0; lastTick = now;
    // The picture is captured inside tick(): reuse this frame's shadow maps instead of drawing them six more times.
    const shadows = renderer.shadowMap, auto = shadows.autoUpdate, needs = shadows.needsUpdate;
    const restore = active ? wholeRoom() : null;
    shadows.autoUpdate = false; shadows.needsUpdate = false;
    try { bulbCam.tick(now, step); } finally { shadows.autoUpdate = auto; shadows.needsUpdate = needs; restore?.(); }
  });

  // Taps: on the Cameras screen (SkyView 1) a tap on the camera opens that part's spec card; on the
  // Workshop screen a tap on it opens the Cameras screen on SkyView 1.
  const shown = o => { for (let t = o; t; t = t.parent) if (!t.visible) return false; return true; };
  const blockers = [fixture, ceiling].filter(Boolean), bulbRoot = bulbCam.model.root;
  shop.addTapTarget(fixture, (near, {ray, blockedAt}) => {
    if (!near || app.dataset.demo || app.dataset.inspection === 'true' || shop.screenFocused()) return false;
    const hits = ray.intersectObjects(blockers, true).filter(h => shown(h.object));
    const first = hits[0];
    if (!first || first.distance > blockedAt || first.object === ceiling) return false; // something else is in front
    const screen = app.dataset.screen;
    if (screen === 'bulb' && feed === 'skyview') {
      if (isIn(first.object, bulbRoot) && bulbCam.pick(hits.filter(h => isIn(h.object, bulbRoot))))
        bulbCam.panel.el.querySelector('[data-tab="parts"]')?.click();
      return true;
    }
    if (screen === 'shop') {

      document.querySelector('#workflow [data-action="open:cameras"]')?.click();
      return true;
    }
    return false;
  });

  // Phones: the whole camera picture must fit on screen without scrolling (Anthony, 19 Dec 2026, summary: he
  // wishes he didn't have to scroll down to see the camera). The 3D view above it shrinks just enough, never
  // below 96 px; on desktop nothing changes.
  function fitPhone() {
    if (!sceneEl || !viewEl) return;
    const reset = () => { for (const el of [sceneEl, viewEl]) for (const k of ['height', 'aspect-ratio', 'min-height']) el.style.removeProperty(k); };
    if (feed !== 'skyview' || host.hidden) return reset();
    reset();
    const phoneWide = innerWidth <= 950;   // desktop: no shrinking, only the scroll-into-view step below
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (feed !== 'skyview') return;
      const video = bulbCam.panel.el.querySelector('.wbc-video');
      const nav = document.querySelector('#workflow');
      const s = viewEl.getBoundingClientRect(), p = host.getBoundingClientRect(), v = video?.getBoundingClientRect();
      if (!v || !s.height) return;
      const navTop = nav && nav.getBoundingClientRect().height ? nav.getBoundingClientRect().top : innerHeight;
      const need = v.bottom - p.top + 8, gap = Math.max(0, p.top - s.bottom);
      const h = Math.max(96, Math.min(s.height, Math.floor(navTop - s.top - gap - need)));
      if (phoneWide && h < s.height - 1) {
        viewEl.style.setProperty('height', h + 'px'); viewEl.style.setProperty('min-height', '0');
        sceneEl.style.setProperty('aspect-ratio', 'auto'); sceneEl.style.setProperty('height', h + 'px');
      }
      // Since 19 Dec 2026 (overnight) the Cameras screen is a bottom panel (70% of the screen) that scrolls inside.
      // If the picture still runs under the bottom bar, the panel scrolls itself so the SkyView panel header, tabs
      // and the whole picture are in view; nobody has to scroll by hand.
      requestAnimationFrame(() => {
        const scroller = document.getElementById('workshop');
        if (!scroller || feed !== 'skyview') return;
        const v2 = video.getBoundingClientRect(), p2 = host.getBoundingClientRect(), sc = scroller.getBoundingClientRect();
        const navTop2 = nav && nav.getBoundingClientRect().height ? nav.getBoundingClientRect().top : innerHeight;
        const over = Math.ceil(v2.bottom - (navTop2 - 6));
        if (over > 0) scroller.scrollTop += Math.min(over, Math.max(0, Math.floor(p2.top - sc.top)));
      });
    }));
  }
  addEventListener('resize',fitPhone);
  const api={cam:bulbCam,fixture,ceilingY,feed:()=>feed,status:()=>({feed,panelShown:!host.hidden,phase:bulbCam.report().phase})};
  window.__sweatshopBulbCam = api;
  return api;
}

function isIn(o, root) { for (let t = o; t; t = t.parent) if (t === root) return true; return false; }

// Cut a round hole through the ceiling slab for the can (same slab, same material, same UV scale).
function cutCanHole(THREE, ceiling, ceilingY, x, z) {
  const g = ceiling.geometry.parameters, p = ceiling.position;
  const x0 = p.x - g.width / 2, x1 = p.x + g.width / 2, y0 = -p.z - g.depth / 2, y1 = -p.z + g.depth / 2; // plan y
  const shape = new THREE.Shape([new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0), new THREE.Vector2(x1, y1), new THREE.Vector2(x0, y1)]);
  const hole = new THREE.Path(); hole.absarc(x, -z, CAN.hole, 0, Math.PI * 2, true); shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {depth: g.height, bevelEnabled: false, curveSegments: 40});
  geo.rotateX(-Math.PI / 2);                                // shape (x, plan y) -> world (x, -z); extrusion -> up
  geo.translate(-p.x, ceilingY - p.y, -p.z);                // into the slab's own frame
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.7, uv.getY(i) * 1.7);
  ceiling.geometry.dispose(); ceiling.geometry = geo;
}

function buildCan(THREE, fixture, x, ceilingY, z) {
  const white = new THREE.MeshStandardMaterial({color: 0xf1efe9, roughness: .55, side: THREE.DoubleSide});
  const inner = new THREE.MeshStandardMaterial({color: 0xdcd9d2, roughness: .7, side: THREE.DoubleSide});
  const phenolic = new THREE.MeshStandardMaterial({color: 0x26221f, roughness: .6});
  const steel = new THREE.MeshStandardMaterial({color: 0x9a9890, metalness: .5, roughness: .45});
  const add = (geo, mat, y, name) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.name = name; fixture.add(m); return m; };
  // Trim ring on the ceiling surface, with a short lip into the hole.
  const trim = new THREE.LatheGeometry([[CAN.r, .012], [CAN.r, -.002], [CAN.r + .004, -CAN.trim], [CAN.trimR - .003, -CAN.trim], [CAN.trimR, -.002], [CAN.trimR, 0]]
    .map(([r, y]) => new THREE.Vector2(r, y)), 64);
  add(trim, white, ceilingY, 'Recessed can trim ring');
  const housing = [add(new THREE.CylinderGeometry(CAN.r, CAN.r, CAN.depth, 48, 1, true), inner, ceilingY + CAN.depth / 2, 'Recessed can (housing)'),
    add(new THREE.CircleGeometry(CAN.r, 48).rotateX(Math.PI / 2), inner, ceilingY + CAN.depth, 'Recessed can top')];
  // E26 lampholder: the bulb's screw shell goes 24 mm into it; a strap holds it to the can top.
  const tip = ceilingY + SOCKET_UP;
  add(new THREE.CylinderGeometry(.021, .022, .036, 32), phenolic, tip - .024 + .018, 'E26 lampholder');
  housing.push(add(new THREE.BoxGeometry(.014, ceilingY + CAN.depth - (tip + .012), .034), steel, (tip + .012 + ceilingY + CAN.depth) / 2, 'Lampholder strap'));
  fixture.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
  return housing;
}
