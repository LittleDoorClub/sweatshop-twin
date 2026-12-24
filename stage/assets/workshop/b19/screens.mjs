import {model as loadMobileModel,detailForClone,updateDetail,staticURL,membersOnly} from '../mobile-assets.mjs';
import {MEMBERS} from './members.mjs';
import {HOME_MODELS} from '../home/home-models.mjs'; // HOME FARM (21 Dec 2026)
// Puts a working touchscreen on every printer in the 3D shop.
// Owner build: each screen talks to a simulated printer (printer-device.mjs).
// Gabe's build: the same screens talk to live-adapter.mjs instead (same topics, same payloads).
import {bus, topic} from './uns.mjs';
import {createPrinterDevice, SPEED_LEVELS, STAGE_TEXT} from './printer-device.mjs';
import {createEnclosedScreen} from './bambu-enclosed-screen.mjs';
import {noCurrentReading} from './screen-readings.mjs';
import {createBambuScreen} from './bambu-a-screen.mjs';
import {createGigaScreen} from './giga-screen.mjs';
import {simulationJobs} from '../simulation.mjs';
import {REAL_PLATE_KEYS} from '../real-plates.mjs';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {wireKeys} from './keys.mjs';
import {IS_GABE, HAS_LIVE_CONTROLS, BRIDGE_URL} from './edition.mjs';
import {allowControl, simulatedBy} from './control-gate.mjs';
import {mountDoorTwin} from '../printer-cams/door-control.mjs'; // Gabe's edition: live status + Pause / Resume / Stop (21 Dec 2026)

const fileName = text => String(text).replace(/[·×]/g, ' ').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_');
const SLOT_TO_REEL = [1, 0, 2, 3];
// Print pictures shown on the screens. sculptures/frames: the slicer's own plate thumbnails from Graboid-batch-sliced.3mf.
// a1, a2l, godzilla2, backings: rendered from each saved print's toolpath (thumbs/, see README).
// Signed out on the public link (b19/members.mjs): only the practice plates' pictures (REAL_PLATE_KEYS are practice keys then).
const THUMBS = new Set([...(MEMBERS ? ['a1', 'a2l', 'godzilla2', 'sculptures-batch', 'frames-batch', 'backings-batch', 'graboid-keyhole-r2'] : []), ...REAL_PLATE_KEYS]); // real plates: slicer thumbnails or rendered, 20 Dec 2026
const thumbFor = key => THUMBS.has(key) ? staticURL(new URL(`../thumbs/${key}.png`, import.meta.url)).href : null; // AMS lite slots 1..4 vs the order the model builds its reels

function jobsFor(printer, lanes) {
  const id = printer.machine.id, model = printer.machine.model;
  const laneJobs = lanes?.jobsForPrinter?.(id) ?? [];
  if (laneJobs.length) return enrich(laneJobs.map(j => ({key:j.key, title:j.title, file:`${fileName(j.title)}_plate_${j.plate ?? 1}.gcode.3mf`,
    folder:j.folder, seconds:j.seconds, grams:j.grams, lane:true, image:thumbFor(j.key)})), true);
  return enrich(simulationJobs(model, id).map(j => {
    const title = String(j.option && !j.option.includes('comparison') ? j.option : j.label).replace(/^Saved /, '').split(' · ')[0];
    return {key:j.key, title, file:`${fileName(title)}.${model === 'Giga' ? 'gcode' : 'gcode.3mf'}`, lane:false, image:thumbFor(j.key), folder:j.folder};
  }), false);
}

// Fill in each job's real file name, print time, grams and layers from its saved replay metadata.
const DENSITY = {PLA:1.24, PETG:1.27};
function enrich(list, lane) {
  for (const job of list) {
    const metaURL = new URL(`../${job.folder ?? (lane ? 'batch-jobs' : 'jobs')}/${job.key}.json`, import.meta.url);
    if (membersOnly(metaURL)) continue; // signed out: Gabe's plate data stays on the server
    fetch(metaURL).then(r => r.ok ? r.json() : null).then(meta => {
      if (!meta) return;
      if (meta.sourceName) job.file = meta.sourceName;
      job.layers = meta.layers ?? job.layers;
      job.seconds ??= meta.estimatedTimeSeconds ?? meta.moveSeconds;
      job.grams ??= meta.estimatedMaterialGrams ?? undefined;
      if (job.grams == null && meta.extrusionMm) {
        const material = /PETG/i.test(meta.name + meta.sourceName) ? 'PETG' : 'PLA';
        job.grams = meta.extrusionMm * Math.PI * (meta.filamentDiameterMm / 2) ** 2 * DENSITY[material] / 1000;
      }
    }).catch(() => {});
  }
  return list;
}

function makeRig(printer, THREE) {
  // HOME FARM (21 Dec 2026): two home-only printer models move like the Giga here (fixed plate, moving gantry).
  const g = printer.group, giga = printer.machine.model === 'Giga' || HOME_MODELS.fixedPlate[printer.machine.model] === true;
  const head = g.getObjectByName(giga ? 'Paired X printheads' : 'Moving X printhead');
  const lift = g.getObjectByName('Moving Z gantry');
  const bed = giga ? null : g.getObjectByName('Moving Y carriage');
  const beam = giga ? g.getObjectByName('Moving Y bridge') : null;
  const recorded = giga ? g.getObjectByName('Printhead 1') : null;
  const bedY = giga ? g.getObjectByName('Fixed PEI heatbed panel')?.position.y ?? .232 : null;
  const nozzle = head?.getObjectByName('Brass nozzle');
  if (nozzle) nozzle.material = nozzle.material.clone();
  const plates = [];
  g.traverse(node => { if (node.isMesh && /Textured build plate|PEI/.test(node.name + (node.parent?.name ?? ''))) plates.push(node); });
  const plateMaterial = plates[0]?.material.clone();
  for (const mesh of plates) mesh.material = plateMaterial;
  const reels = [];
  g.traverse(node => { if (node.name === 'Filament spool') reels.push(node); });
  const windings = reels.map(reel => { const m = reel.getObjectByName('Filament windings'); if (m) m.material = m.material.clone(); return m; });
  // Toolhead work light: a small glow under the head, on/off with the LED button.
  let glow = null;
  if (head) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,250,235,1)'); grad.addColorStop(1, 'rgba(255,250,235,0)');
    x.fillStyle = grad; x.fillRect(0, 0, 64, 64);
    glow = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), blending:THREE.AdditiveBlending, depthWrite:false, transparent:true, opacity:.55}));
    glow.scale.set(.05, .05, .05); glow.position.set(0, giga ? -.07 : -.045, .02); glow.name = 'Toolhead work light';
    (giga ? recorded ?? head : head).add(glow);
  }
  const spec = {A1:[256, 256], A2L:[330, 320], Giga:[800, 800], ...HOME_MODELS.bedMm}[printer.machine.model]; // HOME FARM
  return {
    pose([x, y, z]) {
      if (!head || !lift) return;
      const plateX = (x - spec[0] / 2) * .001, plateZ = (spec[1] / 2 - y) * .001;
      if (giga) {
        if (!beam || !recorded) return;
        const plateY = bedY + .0044 + z * .001;
        head.position.x = plateX - recorded.position.x;
        beam.position.z = plateZ - recorded.position.z - .012;
        lift.position.y = plateY - recorded.position.y + .065;
      } else if (bed) {
        const plateY = bed.position.y + .0044 + z * .001;
        head.position.x = plateX;
        bed.position.z = .001 - plateZ;
        lift.position.y = plateY + .0625;
      }
    },
    heat(n, b) {
      if (nozzle?.material.emissive) { const t = THREE.MathUtils.clamp((n - 60) / 200, 0, 1); nozzle.material.emissive.setRGB(1, .32, .05).multiplyScalar(t * 1.6); }
      if (plateMaterial?.emissive) { const t = THREE.MathUtils.clamp((b - 32) / 70, 0, 1); plateMaterial.emissive.setRGB(1, .28, .06).multiplyScalar(t * .38); }
    },
    light(on) { if (glow) glow.visible = on; },
    spool(slot, dir, dt) {
      const reel = reels[reels.length === 1 || slot >= 254 ? 0 : SLOT_TO_REEL[slot] ?? 0];
      if (reel) reel.rotation.z += dir * dt * 2.4;
    },
    color(slot, hex, empty = false) { const w = windings[reels.length === 1 ? 0 : SLOT_TO_REEL[slot] ?? slot]; if (w) { w.visible = !empty; w.material.color.set('#' + String(hex).slice(0, 6)); } }, // an empty slot shows a bare reel
    extrude() {},
  };
}

const ICON = {
  close:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  warp:n => `<svg viewBox="0 0 24 24">${n === 1 ? '<path d="M7 5l11 7-11 7z"/>' : n === 60 ? '<path d="M2 5l9 7-9 7zM12 5l9 7-9 7z"/>' : '<path d="M0 5l8 7-8 7zM8 5l8 7-8 7zM16 5l8 7-8 7z"/>'}</svg><b>${n}×</b>`,
  runout:'<svg viewBox="0 0 24 24"><ellipse cx="8" cy="13" rx="4" ry="8"/><path d="M8 5h5M8 21h5M13 5a4 8 0 0 1 0 16"/><path class="w" d="M19 1l5 9h-10z"/></svg>',
  feed:'<svg viewBox="0 0 24 24"><path d="M9 3v8M5 7l4 4 4-4"/><rect x="4" y="14" width="10" height="7" rx="2"/><path class="w" d="M19 1l5 9h-10z"/></svg>',
  heater:'<svg viewBox="0 0 24 24"><path d="M5 4h8v6h-3l-1 3-1-3H5z"/><path d="M3 18c1.5-1 1.5 2 3 1s1.5 2 3 1 1.5 2 3 1"/><path class="w" d="M19 1l5 9h-10z"/></svg>',
  pinch:'<svg viewBox="0 0 24 24"><path d="M9 9 4 4M4 4v4M4 4h4M15 15l5 5M20 20v-4M20 20h-4"/><circle cx="9.5" cy="9.5" r="2"/><circle cx="14.5" cy="14.5" r="2"/></svg>',
};
// One picture per prepare stage (stg_cur ids), so the steps read without words.
const HEAT = 'M7 9c-1-1.5 1-2.5 0-4M12 9c-1-1.5 1-2.5 0-4M17 9c-1-1.5 1-2.5 0-4';
const NOZZLE = 'M9 3h6v5l-2 3h-2l-2-3z';
const STAGE_ICON = {
  13:'<path d="M4 11l8-7 8 7M6 10v9h12v-9"/>',
  2:`<rect x="3" y="15" width="18" height="4" rx="1"/><path d="${HEAT.replace(/9c/g, '13c').replace(/0-4/g, '0-4')}"/>`,
  14:`<path d="${NOZZLE}"/><path d="M5 15h14M7 15v5M10 15v5M13 15v5M16 15v5"/>`,
  1:'<rect x="3" y="16" width="18" height="4" rx="1"/><path d="M12 3v8M9 8l3 3 3-3"/><circle cx="6" cy="13" r=".9"/><circle cx="18" cy="13" r=".9"/>',
  7:`<path d="${NOZZLE}"/><path d="M6 21c-1-1.5 1-2.5 0-4M12 21c-1-1.5 1-2.5 0-4M18 21c-1-1.5 1-2.5 0-4"/>`,
  8:`<path d="${NOZZLE}"/><path d="M3 19l3-3 3 3 3-3 3 3 3-3 3 3"/>`,
  0:'<path d="M12 4l8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
  25:'<path d="M3 12h3l2-5 3 10 3-10 3 10 2-5h2"/>',
  3:'<path d="M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
};
const stageIcon = id => `<svg viewBox="0 0 24 24">${STAGE_ICON[id] ?? '<circle cx="12" cy="12" r="3"/>'}</svg>`;

// Anthony, 19 Dec 2026 (summary): the screen on each printer sat inside the plastic and only showed when the printer was tapped.
// This moves the display pod straight out along its glass until no part of the printer's own body sits in front of the screen,
// looking from straight on, from above and from either side, and stretches the pod's shell back so no gap shows behind it.
// Returns the distance moved, in metres.
function clearOfShell(THREE, group, station, mesh) {
  group.updateWorldMatrix(true, true);
  const {width:w, height:h} = mesh.geometry.parameters, reach = Math.max(w, h) * 1.6;
  const toScreen = mesh.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), pos = [];
  const inStation = o => { for (let s = o; s; s = s.parent) if (s === station) return true; return false; };
  group.traverse(o => {
    if (!o.isMesh || !o.visible || inStation(o) || !o.geometry?.attributes?.position) return;
    m.multiplyMatrices(toScreen, o.matrixWorld);
    const p = o.geometry.attributes.position, idx = o.geometry.index, count = idx ? idx.count : p.count;
    for (let i = 0; i + 2 < count; i += 3) {
      a.fromBufferAttribute(p, idx ? idx.getX(i) : i).applyMatrix4(m);
      b.fromBufferAttribute(p, idx ? idx.getX(i + 1) : i + 1).applyMatrix4(m);
      c.fromBufferAttribute(p, idx ? idx.getX(i + 2) : i + 2).applyMatrix4(m);
      if (Math.max(a.z, b.z, c.z) <= -.03 || Math.min(a.z, b.z, c.z) > reach) continue;
      if (Math.min(a.x, b.x, c.x) > reach || Math.max(a.x, b.x, c.x) < -reach || Math.min(a.y, b.y, c.y) > reach || Math.max(a.y, b.y, c.y) < -reach) continue;
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  });
  if (!pos.length) return 0;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const probe = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({side:THREE.DoubleSide})); probe.updateMatrixWorld(true);
  const ray = new THREE.Raycaster(), origin = new THREE.Vector3(), dirs = [[0, 0, 1], [0, .26, .97], [0, .45, .9], [0, .75, .66], [.5, .25, .83], [-.5, .25, .83]].map(d => new THREE.Vector3(...d).normalize());
  const blocked = push => {
    for (const u of [-.47, -.24, 0, .24, .47]) for (const v of [-.47, -.38, -.29, -.2, -.1, 0, .1, .2, .29, .38, .47]) for (const d of dirs) {
      origin.set(u * w, v * h, push).addScaledVector(d, .5);
      ray.set(origin, d.clone().negate()); ray.far = .5 - 1e-4;
      if (ray.intersectObject(probe, false).length) return true;
    }
    return false;
  };
  let push = 0;
  while (push < .14 && blocked(push)) push += .002;
  geo.dispose(); probe.material.dispose();
  if (!push) return 0;
  push += .002;
  const worldN = new THREE.Vector3(0, 0, 1).transformDirection(mesh.matrixWorld);
  const p0 = mesh.getWorldPosition(new THREE.Vector3()), p1 = p0.clone().addScaledVector(worldN, push);
  station.parent.worldToLocal(p0); station.parent.worldToLocal(p1); station.position.add(p1.sub(p0));
  const shell = station.getObjectByName('Display shell');
  if (shell?.geometry) {
    shell.geometry.computeBoundingBox();
    const depth = shell.geometry.boundingBox.max.z - shell.geometry.boundingBox.min.z;
    if (depth > 0) { shell.scale.z = (depth + push) / depth; shell.position.z -= push / 2; }
  }
  station.updateMatrixWorld(true);
  return push;
}

function overlay(css, id = 'b19ScreenBar') {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);
  const el = document.createElement('div');
  el.id = id; el.hidden = true;
  document.body.append(el);
  return el;
}

export function mountScreens(shop, {onOpen, onExit, lanes, appRun, appToggle, appCancel, mode = 'sim', live} = {}) {
  const {THREE} = shop.three;
  const entries = new Map(), byMesh = new Map();
  let focused = null;
  for (const printer of shop.printers.values()) {
    const id = printer.machine.id, model = printer.machine.model;
    const list = jobsFor(printer, lanes);
    printer.jobs = () => list;
    const rig = makeRig(printer, THREE);
    const hasLane = list.some(j => j.lane);
    const device = mode === 'live' ? live.attach(printer) : createPrinterDevice(printer, hasLane ? {appRun, appToggle, appCancel, rig} : {rig});
    const createScreen = {Giga:createGigaScreen, H2D:createEnclosedScreen, X1C:createEnclosedScreen}[model] ?? createBambuScreen;
    const screen = createScreen({printer, jobs:printer.jobs});
    const station = printer.group.getObjectByName('Control display');
    const glass = station?.getObjectByName('Display glass');
    if (!station) continue;
    for (const child of station.children) if (/Display status bar|Display menu tile/.test(child.name)) child.visible = false;
    const box = new THREE.Box3();
    if (glass) { glass.geometry.computeBoundingBox(); box.copy(glass.geometry.boundingBox).applyMatrix4(glass.matrix); }
    const size = glass ? box.getSize(new THREE.Vector3()) : new THREE.Vector3(.07, .045, .004);
    let w = size.x, h = w / screen.aspect;
    if (h > size.y) { h = size.y; w = h * screen.aspect; }
    const texture = new THREE.CanvasTexture(screen.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, shop.three.renderer.capabilities.getMaxAnisotropy());
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map:texture, toneMapped:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-4}));
    mesh.name = `${printer.machine.name} touchscreen`;
    mesh.position.set(glass ? (box.min.x + box.max.x) / 2 : 0, glass ? (box.min.y + box.max.y) / 2 : 0, .0143);
    mesh.renderOrder = 2;
    station.add(mesh);
    const moved = /*CHECKED_SCREENS*/false ? 0 : clearOfShell(THREE, printer.group, station, mesh);
    shop.addScreen(mesh);
    const entry = {id, printer, device, screen, mesh, texture, lastPaint:0, rig, moved, pinY:h * .64};
    entries.set(id, entry); byMesh.set(mesh, entry);
    // Spool colors follow the simulated slots.
    bus.subscribe(topic.report(id), m => {
      const trays = m.value.ams?.ams?.[0]?.tray;
      if (trays) trays.forEach((t, i) => { const key = `${i}:${t.tray_type}:${t.tray_color}`; if (entry[`c${i}`] !== key) { entry[`c${i}`] = key; rig.color(i, t.tray_color, !t.tray_type); } });
      else if (m.value.vt_tray && entry.vt !== m.value.vt_tray.tray_color) { entry.vt = m.value.vt_tray.tray_color; rig.color(0, entry.vt); }
    });
  }

  // Lean-in look: the room dims and the screen sits in its real bezel (Bambu Lab white/gray, ELEGOO orange).
  const scrim = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({color:0x0b0d0e, transparent:true, opacity:.74, depthTest:false, depthWrite:false, toneMapped:false}));
  scrim.renderOrder = 997; scrim.visible = false; scrim.frustumCulled = false; scrim.name = 'Lean-in dimmer';
  shop.three.scene.add(scrim);
  for (const entry of entries.values()) {
    const giga = entry.printer.machine.model === 'Giga';
    const {width:w, height:h} = entry.mesh.geometry.parameters;
    const bw = w * 1.12, bh = h * 1.12 + h * (giga ? .2 : .3);
    const c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * bh / bw);
    const x = c.getContext('2d'), k = 640 / bw;
    x.fillStyle = giga ? '#e8701a' : '#e9e9e6'; x.beginPath(); x.roundRect(0, 0, c.width, c.height, 40); x.fill();
    x.fillStyle = '#050505'; x.beginPath(); x.roundRect((bw - w) / 2 * k - 6, (h * .06) * k - 6, w * k + 12, h * k + 12, 14); x.fill();
    x.fillStyle = giga ? '#ffffff' : '#3a3d3d'; x.font = `${giga ? 700 : 500} ${Math.round(h * (giga ? .1 : .13) * k)}px Arial, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(giga ? 'ELEGOO' : 'Bambu Lab', c.width / 2, (h * 1.06 + (bh - h * 1.06) / 2) * k);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const bezel = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({map:tex, transparent:true, depthTest:false, depthWrite:false, toneMapped:false}));
    bezel.position.copy(entry.mesh.position); bezel.position.y -= (bh - h * 1.12) / 2; bezel.position.z -= .0004;
    bezel.renderOrder = 998; bezel.visible = false; bezel.name = 'Lean-in bezel';
    entry.mesh.parent.add(bezel); entry.bezel = bezel;
  }
  const bar = overlay(`
    #b19ScreenBar{position:fixed;left:max(10px,env(safe-area-inset-left));bottom:calc(98px + env(safe-area-inset-bottom));z-index:60;display:flex;flex-direction:column-reverse;gap:10px;pointer-events:none}
    #b19ScreenBar[hidden]{display:none}
    #b19ScreenBar .fin{max-width:calc(100vw - 24px);color:#9ff0b4;font:700 13px/1.3 system-ui,-apple-system,sans-serif;text-shadow:0 1px 3px #000;padding-left:4px}
    #b19ScreenBar .row{display:flex;gap:8px;pointer-events:none;align-self:flex-start}
    #b19ScreenBar button{all:unset;pointer-events:auto;box-sizing:border-box;min-width:52px;height:52px;border-radius:26px;background:rgba(18,20,22,.82);border:1.5px solid rgba(255,255,255,.28);
      display:flex;align-items:center;justify-content:center;gap:3px;color:#fff;font:700 13px/1 system-ui;cursor:pointer;-webkit-tap-highlight-color:transparent;padding:0 12px;backdrop-filter:blur(6px)}
    #b19ScreenBar button[aria-pressed=true]{background:#00ae42;border-color:#00ae42}
    #b19ScreenBar button:active{transform:scale(.94)}
    #b19ScreenBar svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
    #b19ScreenBar button.warp svg{width:18px;height:18px;fill:#fff;stroke:none}
    #b19ScreenBar svg .w{fill:#f2a531;stroke:#1a1300;stroke-width:1}
    #b19ScreenBar button.fault{border-color:#f2a531;background:rgba(58,40,4,.88)}
    #b19ScreenBar .hint{pointer-events:none;min-width:52px;height:52px;border-radius:26px;display:flex;align-items:center;justify-content:center;background:rgba(242,165,49,.92)}
    #b19ScreenBar .hint svg{stroke:#1a1300;animation:b19pinch 1.6s ease-in-out infinite}
    @keyframes b19pinch{0%,30%{transform:scale(.75)}60%,100%{transform:scale(1.1)}}
    @media (prefers-reduced-motion:reduce){#b19ScreenBar .hint svg{animation:none}}
    #b19ScreenBar .name{pointer-events:none;color:#fff;font:600 13px system-ui;text-shadow:0 1px 3px #000;padding-left:4px}
    #b19Steps .st{position:relative;flex:none;width:34px;height:34px;border-radius:17px;display:flex;align-items:center;justify-content:center;background:rgba(18,20,22,.82);border:2px solid rgba(255,255,255,.18)}
    #b19Steps .st svg{width:19px;height:19px;opacity:.45}
    #b19Steps .st.done{background:#00ae42;border-color:#00ae42}
    #b19Steps .st.done svg,#b19Steps .st.now svg{opacity:1}
    #b19Steps .st.done::after{content:"";position:absolute;right:-3px;bottom:-3px;width:14px;height:14px;border-radius:7px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5' fill='none' stroke='%2300ae42' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center/14px no-repeat}
    #b19Steps .st.now{border-color:#f2a531;box-shadow:0 0 0 3px rgba(242,165,49,.35);animation:b19now 1s ease-in-out infinite alternate}
    @keyframes b19now{to{box-shadow:0 0 0 7px rgba(242,165,49,.08)}}
    @media (prefers-reduced-motion:reduce){#b19Steps .st.now{animation:none}}
    #b19Steps .arrow{flex:none;width:5px;height:2px;background:rgba(255,255,255,.35)}
  `);
  const stepsHost = overlay(`
    #b19Steps{position:fixed;left:0;right:0;top:128px;z-index:60;display:flex;gap:4px;align-items:center;justify-content:center;pointer-events:none}
    #b19Steps[hidden]{display:none}
  `, 'b19Steps');
  // Status badge over every printer in the shop view: tap one to open that printer's screen.
  const badges = overlay(`
    #b19Badges{position:fixed;inset:0;z-index:55;pointer-events:none}
    #b19Badges[hidden]{display:none}
    /* 19 Dec 2026: the printer/screen markers step aside while an info card is open (paint area, corner shelves, Bulb Cam), so they never cover the card's text. */
    body:has(#paintArea .paint-card:not([hidden])) #b19Badges,body:has(#cornerShelfCard:not([hidden])) #b19Badges,body:has(#bulbcamPanel:not([hidden])) #b19Badges{visibility:hidden}
    #b19Badges svg.pins{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
    #b19Badges svg.pins line{stroke:rgba(255,255,255,.85);stroke-width:1.6}
    #b19Badges svg.pins circle{fill:#fff;stroke:rgba(18,20,22,.8);stroke-width:1.4}
    #b19Badges button{all:unset;position:absolute;left:0;top:0;width:44px;height:44px;margin:-22px 0 0 -22px;display:flex;align-items:center;justify-content:center;pointer-events:auto;cursor:pointer;-webkit-tap-highlight-color:transparent}
    #b19Badges button[hidden]{display:none}
    #b19Badges .disc{width:40px;height:40px;border-radius:20px;background:rgba(18,20,22,.86);display:flex;align-items:center;justify-content:center;position:relative;box-shadow:0 2px 6px rgba(0,0,0,.45)}
    #b19Badges .idle .disc{width:28px;height:28px;background:rgba(18,20,22,.6)}
    #b19Badges svg.ring{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
    #b19Badges svg.ic{width:20px;height:20px;fill:none;stroke:#fff;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    #b19Badges .idle svg.ic{width:15px;height:15px;opacity:.75}
    #b19Badges b{color:#fff;font:800 12px/1 system-ui;letter-spacing:-.3px}
    #b19Badges .prep svg.ring{animation:b19spin 1.2s linear infinite}
    #b19Badges .alert .disc{background:#f2a531;animation:b19alert .8s ease-in-out infinite alternate}
    #b19Badges .alert svg.ic{stroke:#1a1300}
    #b19Badges .done .disc{background:#00ae42}
    #b19Badges .has-logo .disc,#b19Badges .idle.has-logo .disc,#b19Badges .alert.has-logo .disc,#b19Badges .done.has-logo .disc{width:40px;height:40px;background:rgba(244,244,241,.94);animation:none}
    #b19Badges img.logo{width:30px;height:30px;object-fit:contain;border-radius:50%}
    #b19Badges .has-logo b.pct{position:absolute;left:50%;bottom:-10px;transform:translateX(-50%);padding:2px 5px;border-radius:8px;background:#00ae42;color:#fff;font:800 10px/1 system-ui}
    #b19Badges .pause.has-logo b.pct{background:#3fa7ff}
    #b19Badges .has-logo i{position:absolute;right:-4px;top:-4px;width:16px;height:16px;border-radius:8px;display:flex;align-items:center;justify-content:center;font:900 11px/1 system-ui;font-style:normal;color:#fff}
    #b19Badges .has-logo i.warn{background:#f2a531;color:#1a1300}
    #b19Badges .has-logo i.tick{background:#00ae42}
    @keyframes b19spin{to{transform:rotate(270deg)}}
    @keyframes b19alert{to{box-shadow:0 0 0 8px rgba(242,165,49,.25)}}
    @media (prefers-reduced-motion:reduce){#b19Badges .prep svg.ring,#b19Badges .alert .disc{animation:none}}
  `, 'b19Badges');
  const header = document.querySelector('#workshop > .header');
  if (header) {
    const measure = () => document.documentElement.style.setProperty('--printer-header-bottom', header.getBoundingClientRect().bottom + 'px');
    new ResizeObserver(measure).observe(header);
    measure();
  }
  const warps = [1, 60, 600];
  function liveScreenUnavailable(id) {
    return noCurrentReading(bus.get(topic.report(id)) ?? {});
  }
  function paintBar() {
    if (!focused) { bar.hidden = true; return; }
    const r = bus.get(topic.report(focused.id)) ?? {};
    const giga = focused.printer.machine.model === 'Giga';
    // Live through Gabe's printer door (printer-cams/door-control.mjs, 21 Dec 2026): the real status, no practice buttons.
    const real = r.twin_live, sim = mode === 'sim' && !real, plain = v => String(v ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
    const faults = giga ? [['heater', 'Practice: heater fault']] : r.ams ? [['runout', 'Practice: filament runs out'], ['feed', 'Practice: filament jams on the way in']] : [];
    bar.innerHTML = `<div class="row">${sim ? warps.map(n => `<button class="warp" data-warp="${n}" aria-pressed="${r.warp === n}" aria-label="Simulation speed ${n} times" title="Speed ${n}×">${ICON.warp(n)}</button>`).join('') : ''}</div>
      ${giga ? `<div class="row"><span class="hint" role="img" aria-label="Pinch with two fingers to make this screen bigger">${ICON.pinch}</span></div>` : ''}
      ${sim ? `<div class="row">${faults.map(([k, label]) => `<button class="fault" data-fault="${k}" aria-label="${label}" title="${label}">${ICON[k]}</button>`).join('')}</div>` : ''}
      ${real?.detail ? `<div class="live" data-tone="${real.banner.tone}">${plain(real.detail)}</div>` : ''}
      ${liveScreenUnavailable(focused.id) ? '<div class="live" data-tone="warn">Touchscreen unavailable</div>' : ''}
      ${!real && r.gcode_state === 'FINISH' ? '<div class="fin">Finished: clear the bed before the next print</div>' : ''}
      <div class="name">${focused.printer.machine.name} · ${focused.printer.machine.model}${focused.printer.machine.placement === 'temporary' ? ' · in shop, placement unknown' : ''}${real ? ' · ' + plain(real.title) + (simulatedBy() === 'safety' ? ' · controls simulated: Safety is on (menu)' : '') : mode === 'sim' ? (IS_GABE ? (simulatedBy() === 'mode' ? ' · practice print (Simulation)' : ' · practice print · not connected to the shop yet') : ' · practice') : ' · LIVE'}</div>`;
    stepsKey = '';
    bar.hidden = false;
  }
  bar.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b || !focused) return;
    if (b.dataset.act === 'out') return leave();
    if ((b.dataset.warp || b.dataset.fault) && !allowControl()) return;
    if (b.dataset.warp) bus.publish(topic.command(focused.id), {print:{command:'set_warp', param:b.dataset.warp}}, {retain:false});
    if (b.dataset.fault) bus.publish(topic.command(focused.id), {print:{command:'inject_fault', cause:b.dataset.fault}}, {retain:false});
    setTimeout(paintBar, 80);
  });
  // While leaned in, the screen is drawn over anything between it and the camera
  // (like holding a phone up to the printer), so no frame edge hides its buttons.
  const recenter = document.getElementById('recent');
  const onTop = (entry, on) => {
    const m = entry.mesh.material; m.depthTest = !on; m.depthWrite = !on; m.transparent = on; entry.mesh.renderOrder = on ? 999 : 2; m.needsUpdate = true;
    entry.bezel.visible = on; scrim.visible = on; if (recenter) recenter.style.visibility = on ? 'hidden' : '';
  };
  function focus(entry) {
    if (focused) onTop(focused, false);
    focused = entry; onTop(entry, true);

    shop.focusScreen(entry.bezel, innerWidth < 650 ? [.97, .62] : [.9, .72]);
    entry.screen.markDirty();
    paintBar();
  }
  function leave() {
    if (focused) onTop(focused, false);
    focused = null; bar.hidden = true;
    shop.leaveScreen();
  }
  shop.onScreenTap(hit => {
    const entry = byMesh.get(hit.object);
    if (!entry) return false;
    if (focused !== entry) { if(!focused) onOpen ? onOpen(entry.id) : focus(entry); return true; }
    if (!hit.uv || liveScreenUnavailable(entry.id)) return true;
    entry.screen.tap(hit.uv.x, 1 - hit.uv.y);
    return true;
  });
  shop.onScreenPress((type, hit) => {
    if (!focused) return;
    if (type === 'pointerdown' && hit && byMesh.get(hit.object) === focused && hit.uv && !liveScreenUnavailable(focused.id)) focused.screen.press(hit.uv.x, 1 - hit.uv.y);
    else if (type === 'pointerup' || type === 'pointercancel') focused.screen.release();
  });
  addEventListener('keydown', event => { if (event.key === 'Escape' && focused) onExit ? onExit() : leave(); });
  addEventListener('resize', () => { if (focused) { focus(focused); } });
  let barClock = 0;
  // The shop clamps its frame step for smooth camera motion; the printers keep real time
  // from the clock instead, so a slow phone does not slow the simulated printers down.
  let lastNow = 0;
  // Prepare steps under the printer name: done (green check), now (amber), still to come (dim).
  // At high speed the real stages fly by, so the strip ticks through them at least 0.7 s apart.
  let stepsKey = '';
  const shown = new Map(); // id -> {index, since, endAt}
  function paintSteps(now) {
    const host = stepsHost;
    if (!focused) { if (!host.hidden) { host.hidden = true; host.innerHTML = ''; stepsKey = ''; } return; }
    const r = bus.get(topic.report(focused.id)) ?? {}, plan = r.stg ?? [];
    let view = shown.get(focused.id);
    const active = ['PREPARE', 'RUNNING', 'PAUSE'].includes(r.gcode_state) && plan.length;
    if (!active) { shown.delete(focused.id); if (stepsKey) { host.innerHTML = ''; stepsKey = ''; } host.hidden = true; return; }
    const target = r.gcode_state === 'PREPARE' ? Math.max(0, plan.indexOf(r.stg_cur)) : plan.length;
    if (!view || view.plan !== plan.join()) { view = {plan:plan.join(), index:0, since:now}; shown.set(focused.id, view); }
    if (view.index < target && now - view.since > 700) { view.index++; view.since = now; }
    if (view.index >= plan.length && now - view.since > 3500) { if (stepsKey !== 'off') { host.innerHTML = ''; stepsKey = 'off'; } host.hidden = true; return; }
    const key = `${view.plan}|${view.index}`;
    if (key === stepsKey) return;
    stepsKey = key;
    const chips = [...plan, 0].map((stage, i) => {
      const state = i < view.index ? 'done' : i === view.index ? 'now' : 'todo';
      const label = `${STAGE_TEXT[stage] || 'Printing'}: ${state === 'done' ? 'done' : state === 'now' ? 'now' : 'next'}`;
      return `<span class="st ${state}" role="listitem" aria-label="${label}" title="${label}">${stageIcon(stage)}</span>`;
    });
    host.innerHTML = chips.join('<span class="arrow"></span>');
    host.style.top = `${shop.three.renderer.domElement.getBoundingClientRect().top + 76}px`; // under the X
    host.setAttribute('role', 'list'); host.setAttribute('aria-label', 'Getting ready to print'); host.hidden = false;
  }

  const pins = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  pins.setAttribute('class', 'pins'); pins.setAttribute('aria-hidden', 'true'); badges.append(pins);
  const SPOTS = [[0, -34], [-46, -34], [46, -34], [-23, -78], [23, -78], [-69, -78], [69, -78], [0, -122], [-46, -122], [46, -122], [-92, -34], [92, -34]];
  const anchor = new Map();
  for (const entry of entries.values()) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = entry.id;
    b.addEventListener('click', () => onOpen ? onOpen(entry.id) : focus(entry));
    badges.append(b);
    anchor.set(entry.id, {el:b, key:''});
  }
  const ring = (pct, color) => `<svg class="ring" viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="4"/><circle cx="20" cy="20" r="17" fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(pct / 100 * 106.8).toFixed(1)} 107"/></svg>`;
  function badgeFor(entry, r) {
    const name = entry.printer.machine.name, st = r.gcode_state ?? 'IDLE', pct = r.mc_percent ?? 0;
    if (entry.logoImage) { // the printer's own logo in the middle; the ring and its color tell the state
      const logo = `<img class="logo" src="${entry.logoImage}" alt="">`;
      if ((r.hms?.length || r.print_error) && st !== 'IDLE') return ['alert has-logo', `${name}: needs attention`, `${ring(100, '#f2a531')}${logo}<i class="warn">!</i>`];
      if (st === 'RUNNING') return ['run has-logo', `${name}: printing ${pct}%`, `${ring(pct, '#00ae42')}${logo}<b class="pct">${pct}%</b>`];
      if (st === 'PREPARE') return ['prep has-logo', `${name}: getting ready`, `${ring(28, '#f2a531')}${logo}`];
      if (st === 'PAUSE') return ['pause has-logo', `${name}: paused`, `${ring(pct, '#3fa7ff')}${logo}<b class="pct">${pct}%</b>`];
      if (st === 'FINISH') return ['done has-logo', `${name}: finished`, `${ring(100, '#00ae42')}${logo}<i class="tick">✓</i>`];
      return ['idle has-logo', `${name}: open screen`, logo];
    }
    if ((r.hms?.length || r.print_error) && st !== 'IDLE') return ['alert', `${name}: needs attention`, '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>'];
    if (st === 'RUNNING') return ['run', `${name}: printing ${pct}%`, `${ring(pct, '#00ae42')}<b>${pct}</b>`];
    if (st === 'PREPARE') return ['prep', `${name}: getting ready`, `${ring(28, '#f2a531')}${stageIcon(r.stg_cur).replace('<svg ', '<svg class="ic" ')}`];
    if (st === 'PAUSE') return ['pause', `${name}: paused`, `${ring(pct, '#3fa7ff')}<svg class="ic" viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg>`];
    if (st === 'FINISH') return ['done', `${name}: finished`, '<svg class="ic" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'];
    return ['idle', `${name}: open screen`, '<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="12" rx="2"/><path d="M9 21h6"/></svg>'];
  }
  const projected = new THREE.Vector3();
  function paintBadges() {
    // Anthony, 19 Dec 2026 (relayed): no icons, circles or lines over or pointing at the printers; tap the printer itself.
    if(!badges.hidden)badges.hidden = true; return;
    const canvas = shop.three.renderer.domElement, rect = canvas.getBoundingClientRect();
    const view = document.querySelector('[data-screen]')?.dataset.screen ?? 'shop';
    const visible = !focused && ['shop', 'printers'].includes(view) && rect.width > 0 && rect.height > 0 && canvas.offsetParent !== null;
    badges.hidden = !visible; if (!visible) return;
    const placed = [];
    const items = [...entries.values()].map(entry => {
      const a = anchor.get(entry.id);
      projected.set(0, entry.pinY, 0); entry.mesh.localToWorld(projected); projected.project(shop.three.camera); // the bezel just above the printer's screen, so the pin's dot doesn't cover the screen
      const x = rect.left + (projected.x + 1) / 2 * rect.width, y = rect.top + (1 - projected.y) / 2 * rect.height;
      return {entry, a, x, y, ok:projected.z < 1 && x > rect.left + 16 && x < rect.right - 16 && y > rect.top + 16 && y < rect.bottom - 16};
    }).sort((p, q) => q.y - p.y);
    let lines = '';
    const seen = items.filter(it => it.ok), cx = seen.reduce((sum, it) => sum + it.x, 0) / Math.max(1, seen.length);
    for (const it of items) {
      if (!it.ok) { it.a.el.hidden = true; continue; }
      // first free spot above the printer, leaning away from the middle of the group, so neighbours fan out without crossing
      const side = it.x < cx - 4 ? -1 : it.x > cx + 4 ? 1 : 0;
      const order = [...SPOTS].sort((p, q) => (Math.abs(p[1]) + Math.abs(p[0] - side * 30)) - (Math.abs(q[1]) + Math.abs(q[0] - side * 30)));
      const spot = order.map(([dx, dy]) => [it.x + dx, it.y + dy]).find(([x, y]) => x > rect.left + 22 && x < rect.right - 22 && y > rect.top + 22 &&
        !placed.some(p => Math.abs(p.x - x) < 44 && Math.abs(p.y - y) < 44)) ?? [it.x, it.y - 34];
      const [x, y] = spot;
      placed.push({x, y});
      lines += `<line x1="${it.x.toFixed(1)}" y1="${it.y.toFixed(1)}" x2="${x.toFixed(1)}" y2="${(y + 14).toFixed(1)}"/><circle cx="${it.x.toFixed(1)}" cy="${it.y.toFixed(1)}" r="3.2"/>`;
      it.a.el.hidden = false;
      it.a.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const [cls, label, inner] = badgeFor(it.entry, bus.get(topic.report(it.entry.id)) ?? {});
      const key = cls + inner;
      if (key !== it.a.key) { it.a.key = key; it.a.el.className = cls; it.a.el.setAttribute('aria-label', label); it.a.el.title = label; it.a.el.innerHTML = `<span class="disc">${inner}</span>`; }
    }
    if (lines !== pins.dataset.last) { pins.dataset.last = lines; pins.innerHTML = lines; }
  }

  shop.onTick(now => {
    const dt = lastNow ? Math.min(.5, (now - lastNow) / 1000) : 0; lastNow = now;
    if (scrim.visible) { const cam = shop.three.camera; scrim.quaternion.copy(cam.quaternion); scrim.position.copy(cam.position).add(new THREE.Vector3(0, 0, -.05).applyQuaternion(cam.quaternion)); }
    for (const entry of entries.values()) {
      entry.device.tick?.(dt);
      entry.screen.tick?.(dt);
      const isFocused = entry === focused;
      const unavailable = liveScreenUnavailable(entry.id);
      if (entry.unavailable !== unavailable) {
        entry.unavailable = unavailable;
        entry.mesh.material.color.setScalar(unavailable ? .25 : 1);
      }
      if ((isFocused || now - entry.lastPaint > 1200) && entry.screen.render()) { entry.texture.needsUpdate = true; entry.lastPaint = now; }
    }

    paintSteps(now);
    paintBadges();
    barClock += dt;
    if (focused && barClock > 1) { barClock = 0; const r = bus.get(topic.report(focused.id)); if (r && (bar.dataset.warp !== String(r.warp) || (bar.dataset.live ?? '') !== (r.twin_live?.key ?? '') || (bar.dataset.st ?? '') !== String(r.gcode_state ?? ''))) { bar.dataset.warp = String(r.warp); bar.dataset.live = r.twin_live?.key ?? ''; bar.dataset.st = String(r.gcode_state ?? ''); paintBar(); } }
  });
  // Each printer's own 3D-printed name logo (files from Gabe). logos/logos.json lists the ones we have, e.g.
  // {"vampire": {"model": "vampire.glb", "image": "vampire.png", "sizeMm": 30}}. The model rides on the front of the
  // print head like the real one; the picture replaces the icon in that printer's badge.
  const loader = new GLTFLoader();
  function headOf(printer) {
    return printer.group.getObjectByName('Moving X printhead') ?? printer.group.getObjectByName('Printhead 1');
  }
  function localBox(root, part0 = root) { // box of part0, measured in root's own coordinates
    root.updateWorldMatrix(true, true);
    const inverse = root.matrixWorld.clone().invert(), box = new THREE.Box3(), part = new THREE.Box3();
    part0.traverse(node => {
      if (!node.isMesh || node.userData.logo) return;
      node.geometry.computeBoundingBox();
      part.copy(node.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, node.matrixWorld));
      box.union(part);
    });
    return box;
  }
  async function mountLogo(entry, url, info) {
    const head = headOf(entry.printer); if (!head) return;
    const {scene:logo} = await loadMobileModel(loader,url);
    const raw = new THREE.Box3().setFromObject(logo), size = raw.getSize(new THREE.Vector3());
    const thin = info.front ?? ['x', 'y', 'z'].reduce((a, b) => size[a] <= size[b] ? a : b); // the flat side faces out from the head (logos.json `front` overrides)
    if (thin === 'y') logo.rotation.x = -Math.PI / 2; else if (thin === 'x') logo.rotation.y = Math.PI / 2;
    const holder = new THREE.Group(); holder.name = `${entry.printer.machine.name} logo`; holder.userData.logo = true;
    holder.add(logo);
    const fit = new THREE.Box3().setFromObject(holder), dims = fit.getSize(new THREE.Vector3());
    const scale = (info.sizeMm ?? 24) / 1000 / Math.max(dims.x, dims.y);
    holder.scale.setScalar(scale);
    const center = fit.getCenter(new THREE.Vector3());
    logo.position.sub(center); // centre the logo on its holder
    holder.traverse(node => { if (node.isMesh) { if (!node.geometry.attributes.normal) node.geometry.computeVertexNormals(); node.castShadow = true; node.userData.logo = true; if (info.color) node.material = new THREE.MeshStandardMaterial({color:info.color, roughness:.62}); } });
    const shell = head.getObjectByName('Extruder shroud') ?? head.getObjectByName('Orange printhead shell') ?? head;
    const box = localBox(head, shell), w = box.max.x - box.min.x, h = box.max.y - box.min.y;
    const front = localBox(head).max.z; // in front of the fan cover too
    holder.position.set(box.min.x + w * (info.across ?? .22), box.min.y + h * (info.up ?? .78), front + dims.z * scale / 2 + .0008);
    head.add(holder);
    entry.logo = holder;
  }
  (async () => {
    if (!MEMBERS) return; // the emblems are made from Gabe's own files: signed-in only (b19/members.mjs)
    let list = {};
    try { const reply = await fetch(staticURL(new URL('../logos/logos.json', import.meta.url))); if (reply.ok) list = await reply.json(); } catch {}
    for (const [id, info] of Object.entries(list)) {
      const entry = entries.get(id); if (!entry || !info) continue;
      if (info.image) entry.logoImage = new URL(`../logos/${info.image}`, import.meta.url).href;
      if (info.model) mountLogo(entry, new URL(`../logos/${info.model}`, import.meta.url).href, info).catch(error => console.warn('logo', id, error));
    }
  })();

  wireKeys(shop, {isFocused:() => Boolean(focused), leave});
  // Gabe's edition: live status and Pause / Resume / Stop through his printer door (printer-cams/door-control.mjs, 21 Dec 2026).
  const doorTwin = HAS_LIVE_CONTROLS ? mountDoorTwin({ids:new Map([...entries.values()].map(e => [e.id, e.printer.machine.name]))}) : null;
  if (HAS_LIVE_CONTROLS) mountShopLink(doorTwin);

  const api = {
    entries, focus:id => entries.get(id) && focus(entries.get(id)), leave,
    state:() => [...entries.values()].map(e => ({id:e.id, model:e.printer.machine.model, screen:e.screen.state(), report:bus.get(topic.report(e.id))})),
    tapAt:(id, u, v) => !liveScreenUnavailable(id) && entries.get(id)?.screen.tap(u, v),
    command:(id, payload) => bus.publish(topic.command(id), payload, {retain:false}),
    speeds:SPEED_LEVELS, three:shop.three, // three: for tests
    // For tests: where a point of a printer screen (u,v from its top-left) is on the page.
    project(id, u, v) {
      const e = entries.get(id); if (!e) return null;
      const {width, height} = e.mesh.geometry.parameters;
      const p = e.mesh.localToWorld(new THREE.Vector3((u - .5) * width, (.5 - v) * height, 0)).project(shop.three.camera);
      const rect = shop.three.renderer.domElement.getBoundingClientRect();
      return {x:rect.left + (p.x + 1) / 2 * rect.width, y:rect.top + (1 - p.y) / 2 * rect.height};
    },
  };
  window.__b19Screens = api;
  return api;
}

// Gabe's copy: a chip that says whether the app reaches the real printers. Since 21 Dec 2026 it follows Gabe's printer
// door (doorTwin, printer-cams/door-control.mjs): connected while the door sends live status. The older shop bridge
// (b19/live-adapter.mjs) still takes over if BRIDGE_URL is ever set.
function mountShopLink(doorTwin) {
  const chip = document.createElement('button');
  chip.id = 'b19ShopLink'; chip.type = 'button';
  const css = document.createElement('style');
  css.textContent = `#b19ShopLink{position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:40;display:flex;align-items:center;gap:8px;
    padding:8px 14px;border-radius:999px;border:1px solid #4a4f52;background:rgba(20,22,23,.92);color:#fff;font:600 13px/1.2 -apple-system,system-ui,sans-serif;
    box-shadow:0 4px 14px rgba(0,0,0,.35)}#b19ShopLink i{width:10px;height:10px;border-radius:5px;background:#9aa0a3}
    #b19ShopLink[data-state=live] i{background:#31cf50}#b19ShopLink i{flex:none}
    @media (max-width:600px){#b19ShopLink{top:100px;padding:6px 11px;font-size:12px;white-space:nowrap}#b19ShopLink .long{display:none}#b19ShopLinkNote{top:134px}}#b19ShopLink[data-state=trying] i{background:#f2a531}
    #b19ShopLinkNote{position:fixed;left:50%;top:104px;transform:translateX(-50%);z-index:40;max-width:min(92vw,420px);padding:12px 14px;border-radius:14px;
    background:#141617;color:#e8ecec;font:14px/1.4 -apple-system,system-ui,sans-serif;border:1px solid #3a3f42;box-shadow:0 8px 24px rgba(0,0,0,.45)}`;
  document.head.append(css);
  const note = document.createElement('div'); note.id = 'b19ShopLinkNote'; note.hidden = true; note.setAttribute('role', 'status');
  const set = (state, text, detail) => { chip.dataset.state = state; chip.innerHTML = `<i aria-hidden="true"></i>${text}`; note.textContent = detail; };
  set('off', "Gabe's shop · not connected<span class=\"long\"> to the shop</span> yet",
    "These printers are practice copies. The live link to Gabe's real printers needs a small always-on computer in the shop (the shop bridge). Until it is set up, nothing here reaches a real printer.");
  chip.addEventListener('click', () => { note.hidden = !note.hidden; });
  document.body.append(chip, note);
  doorTwin?.watchChip(set, chip);
  if (BRIDGE_URL) import('./live-adapter.mjs').then(({createLiveAdapter}) => {
    set('trying', "Gabe's shop · connecting…", 'Trying to reach the shop bridge.');
    createLiveAdapter({bridgeUrl:BRIDGE_URL, onStatus:connected => connected
      ? set('live', "Gabe's shop · connected", 'The shop bridge is connected.')
      : set('off', "Gabe's shop · not connected to the shop", 'The shop bridge is not answering right now.')});
  }).catch(() => {});
}
