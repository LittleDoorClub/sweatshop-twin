// One call to put the Wyze Bulb Cam into a three.js scene (the SWEATSHOP shop or the test bench).
// mountBulbCam({scene, parent, renderer, panelHost, position, yaw, pan, tilt}) -> controller
import * as THREE from 'three';
import {buildBulbCam} from './wyze-bulbcam-model.mjs';
import {createBulbCamDevice, blinkColor} from './wyze-bulbcam-device.mjs';
import {createBulbCamView, buildViewCone} from './wyze-bulbcam-view.mjs';
import {createBulbCamPanel} from './wyze-bulbcam-panel.mjs';
import {PARTS} from './wyze-bulbcam-data.mjs';
import {INTERNAL_PARTS} from './wyze-bulbcam-internals.mjs';

export function mountBulbCam({scene, parent = scene, renderer, panelHost, position = [0, 2.5, 0], yaw = 0, pan = 0, tilt = 50, extendMm = 0,
  mode = 'simulation', live = null, startPowered = true, onFocus = null, onClose = null, onCleared = null, viewWidth = 480, cubeSize = 256,
  selectionLook = null} = {}) {
  const model = buildBulbCam();
  model.root.position.fromArray(position); model.root.rotation.y = yaw;
  parent.add(model.root);
  model.setPan(pan); model.setTilt(tilt); model.setExtension(extendMm);
  const device = createBulbCamDevice({});
  device.actions.mount({pan, tilt, extendMm});
  const cone = buildViewCone(model);
  let panel = null, view = null, liveFeed = null, tab = 'live', visible = Boolean(panelHost), t0 = performance.now();

  // A selected part: in the SWEATSHOP shop it gets the shop's shared selection look (selectionLook: Color tint + Lift;
  // Anthony, 19 Dec 2026 (summary): he wants the color tint with the lift, in a blue or a green). Without one (the test bench) an oriented highlight box goes around it (follows its rotation).
  const hl = new THREE.Group(); hl.name = 'Bulb Cam selection'; let hlTarget = null;
  const hlBox = new THREE.Box3Helper(new THREE.Box3(), 0xffd166); hlBox.material.depthTest = false; hlBox.renderOrder = 10; hl.add(hlBox);
  function unhighlight() { hl.removeFromParent(); hlTarget = null; selectionLook?.clear('wyze'); }
  function highlight(id) {
    unhighlight();   // hlTarget is null first, so this own clear never counts as the shop's central clear
    const objs = model.parts.get(id) || model.internals?.parts.get(id);
    if (!objs?.length) return;
    if (selectionLook) {
      const mine = objs[0]; hlTarget = mine; onFocus?.(mine, id);
      // The shop's central clear (✕ Done, Esc, an empty tap; 19 Dec 2026) ends this selection: close the part card.
      selectionLook.select(objs, {by: 'wyze', onClear: () => { if (hlTarget !== mine) return; hlTarget = null; onCleared?.(); }});
      return;
    }
    const o = objs[0]; const box = new THREE.Box3();
    o.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
    for (const x of objs) x.traverse(m => { if (m.isMesh && !m.userData.noFocus) { const bb = m.isInstancedMesh ? (m.computeBoundingBox(), m.boundingBox) : (m.geometry.computeBoundingBox(), m.geometry.boundingBox); box.union(bb.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); } });
    box.expandByScalar(.0012); hlBox.box.copy(box); o.add(hl); hlTarget = o;
    onFocus?.(o, id);
  }

  if (panelHost) {
    panel = createBulbCamPanel({host: panelHost, device, model, mode,
      onLevel: level => { model.setLevel(level); unhighlight(); onFocus?.(level === 'chip' ? (model.internals?.parts.get('soc')?.[0] || model.head) : model.root, level); },
      onSelectPart: id => highlight(id), onClose});
    panel.el.addEventListener('wbc-tab', e => { tab = e.detail; });
    panel.el.addEventListener('wbc-cone', e => { cone.visible = e.detail; });
    if (mode === 'live' && live) liveFeed = live(panel.videoHost);
    else view = createBulbCamView({renderer, scene, model, canvas: panel.canvas, width: viewWidth, cubeSize});
    if (liveFeed) {
      panel.canvas.hidden = true; liveFeed.start();
      const bar = document.createElement('div'); bar.className = 'wbc-livebar';
      bar.innerHTML = '<button class="wbc-btn" data-live="video">Live video</button><a class="wbc-btn" target="_blank" rel="noopener">Open in Wyze</a>';
      bar.querySelector('a').href = liveFeed.wyzeWebView;
      bar.querySelector('[data-live]').addEventListener('click', () => liveFeed.startLive().catch(e => { bar.dataset.error = e.message; }));
      panel.videoHost.after(bar);
    }
  }
  if (startPowered && !liveFeed) device.actions.power(true); // live mode: the real camera reports, not the simulator
  const powerBtn = panelHost?.querySelector('#wbcPower'); powerBtn?.setAttribute('aria-pressed', String(startPowered));

  let lastReport = device.report();
  function tick(now = performance.now(), dt = 1 / 60) {
    const r = device.tick(dt) || device.report(); lastReport = r;
    const color = blinkColor(r.status.key, (now - t0) / 1000);
    model.setStatusColor(color); model.setBulb(r.bulb.level / 100); model.setIR(r.irOn);
    r.statusColor = color;
    panel?.update(r);
    if (liveFeed && panel) { // status chip = the bridge's snapshot status
      const st = liveFeed.status(), ago = st.at ? Math.round((Date.now() - st.at) / 1000) : null;
      const chip = panel.el.querySelector('#wbcStatus'); chip.querySelector('i').style.background = st.ok ? '#2bd46b' : '#8a8f94';
      chip.querySelector('span').textContent = st.ok ? `Live · ${ago}s ago` : (st.error ? 'Bridge offline' : 'Connecting…');
    }
    if (view && visible && tab === 'live') view.render(now, r, device);
    return r;
  }

  // Tap handling. Pass the raycast hits (or one object). Outside level: the shell is tapped; deeper levels tap
  // through the see-through shell to the boards, and the choice is rolled up to the level being shown.
  const ORDER = {outside: 0, inside: 1, board: 2, chip: 3}, ALL = [...PARTS, ...INTERNAL_PARTS];
  const shown = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  const isInside = o => { for (let x = o; x; x = x.parent) if (x === model.root) return true; return false; };
  function resolve(id) {
    const lvl = ORDER[model.state.level] ?? 0; let p = ALL.find(x => x.id === id);
    while (p && ORDER[p.level] > lvl) p = ALL.find(x => x.id === p.parent);
    return p?.id || id;
  }
  function pick(hits) {
    const list = Array.isArray(hits) ? hits.map(h => h.object || h) : [hits];
    const deep = model.state.level !== 'outside';
    const ok = o => o && o.userData.partId && isInside(o) && shown(o);
    // Deeper levels: among the first internal hits, prefer one that is a part of the level being shown.
    const lvl = model.state.level, cands = list.filter(x => ok(x) && (!deep || x.userData.internal)).slice(0, 6);
    const exact = cands.find(x => ALL.find(p => p.id === x.userData.partId)?.level === lvl);
    const o = exact || cands[0] || list.find(ok);
    if (!o) return false;
    const id = resolve(o.userData.partId); panel?.select(id, true); highlight(id); return true;
  }

  return {model, device, panel, cone, tick, pick, highlight, unhighlight, report: () => lastReport,
    setVisible(v) { visible = v; device.actions.watchLive(v && tab === 'live'); },
    dispose() { view?.dispose(); liveFeed?.stop(); panel?.el.remove(); model.root.removeFromParent(); }};
}
