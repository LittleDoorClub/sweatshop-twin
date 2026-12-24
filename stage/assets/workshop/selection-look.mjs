// SWEATSHOP selection look (reusable): "Glow + Lift" (default) or "Color tint + Lift".
// Anthony, 19 Dec 2026 (summary): he first picked glow aura + lift + a brief dim, then changed to the color tint
// with the lift, in a blue or green (he wants to compare color options).
// Anthony, 19 Dec 2026 (summary): back to the glow aura and lift, but the selected object must not go dim with the
//   scene: it keeps its regular color, if anything a little lighter; the rest of the scene may dim. He does not like
//   objects changing color.
// style 'glow' (default): a soft colored glow aura (OutlinePass) + the lift + a brief scene dim (~1.45 s). The selected
//   object's materials get a copy that cancels the dim: lights and the environment are scaled by (1 - k), so the
//   object's lit part is multiplied by keepBright / (1 - k); its emissive part and unlit (Basic) materials, which the
//   dim does not touch, are multiplied by keepBright only. keepBright 1.12 = a little lighter than normal.
// style 'tint': the object's own materials take on the tint color (plus a little self-light) and it
//   eases up a few cm over a soft contact shadow. No dim unless dim > 0 is passed.
// On clear: materials, positions, light intensities, environment intensity, background and fog color are put back exactly.
// Anthony, 19 Dec 2026 (summary): he wants the color his Rubicon closeout viewer uses on a selected object (a light
//   aqua). That is Rubicon's flash color vec3(0.55, 0.745, 0.81) = #8CBECF and its "paint" treatment, copied here:
//   shaded = clamp(tint * (0.45 + 1.55 * luminance), 0, 1);  result = mix(tint, shaded, 0.75)
//   (closeout.cozytactical.com/client, "THE CLICK FLASH"), done in sRGB like the splat colors there.
// setColor(hex) changes the glow/tint color live.
//
// Build 19 copy (19 Dec 2026, Claude): the paint-area viewer's glow + keep-bright version
// (3D-Builds/2026-12-19_claude_sweatshop-paint-area/viewer/selection-look.mjs), merged with Build 19's additions so
// one look can be shared by the shop and its drop-in modules (paint area, corner shelves, Bulb Cam):
// - select(objs, {by, onClear}): `by` names who selected; clear(by) only clears a selection made by that caller,
//   so one module never wipes another's. onClear runs when that selection ends (cleared or replaced).
// - Lights, environment, background and fog are written only while a dim runs, then put back once, so lights
//   the shop changes on its own (lamps, status LEDs) are left alone for the rest of the selection.
// - Objects with matrixAutoUpdate off (the paint area's frozen model) still move.
// - Getters: by, objects, dimming, color, style.
// - Material copies keep the original's own onBeforeCompile (bench-assembly uses one).
//
// Use (three.js r180, with an import map that has "three/addons/"):
//   import {createSelectionLook} from './selection-look.mjs';
//   const look = createSelectionLook(THREE, {renderer, scene, camera});           // optional: composer (see below)
//   look.select(objOrArray);  look.clear();  look.setColor(0x3da5ff);
//   each frame:  look.update(dt);  if (!look.render()) renderer.render(scene, camera);
//   on resize:   look.setSize(w, h);
// If the app already has an EffectComposer, pass {composer}: the outline pass is inserted before its last pass
// (usually OutputPass) and only enabled while something is selected; render() then returns false.

export function createSelectionLook(THREE, {
  renderer, scene, camera, composer: hostComposer = null,
  style = 'glow', color = 0x8cbecf, tintShade = 0.75, keepBright = 1.12, lift = 0.045, liftTime = 0.5,
  dim = style === 'glow' ? 0.8 : 0, dimIn = 0.2, dimHold = 0.75, dimOut = 0.5,        // dims to 20% light, holds, eases back: ~1.45 s
  dimBg = 0x141a21,
} = {}) {
  const st = {objs: [], t: 0, active: false, moved: [], shadows: [], lights: [], env: 0, bg: null, fog: null, bgObj: null, fogObj: null, swaps: [], clones: [],
    by: null, onClear: null, dimming: false};
  let colorHex = new THREE.Color(color).getHex();
  const dimEnd = dimIn + dimHold + dimOut;
  const place = o => { if (!o.matrixAutoUpdate) o.updateMatrix(); };
  // tint color as sRGB 0..1 (Rubicon works on display colors), shared by every tinted material
  const srgb = hex => new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  const U = {uTintC: {value: srgb(colorHex)}, uTintShade: {value: tintShade}};
  const hook = sh => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = 'uniform vec3 uTintC; uniform float uTintShade;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 rbS = pow(max(outgoingLight, vec3(0.0)), vec3(1.0 / 2.2));
      float rbLum = dot(rbS, vec3(0.2126, 0.7152, 0.0722));
      vec3 rbShaded = clamp(uTintC * (0.45 + 1.55 * rbLum), 0.0, 1.0);
      outgoingLight = pow(mix(uTintC, rbShaded, uTintShade), vec3(2.2));
      #include <opaque_fragment>`);
  };
  // keep bright: uKeep cancels the dim on the lit part; uKeepFlat (= keepBright) for emissive and unlit materials
  const K = {uKeep: {value: keepBright}, uKeepFlat: {value: keepBright}};
  const keepHook = sh => {
    Object.assign(sh.uniforms, K);
    const lit = sh.fragmentShader.includes('totalEmissiveRadiance');
    sh.fragmentShader = 'uniform float uKeep; uniform float uKeepFlat;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', lit
      ? 'outgoingLight = (outgoingLight - totalEmissiveRadiance) * uKeep + totalEmissiveRadiance * uKeepFlat;\n#include <opaque_fragment>'
      : 'outgoingLight *= uKeepFlat;\n#include <opaque_fragment>');
  };
  // a copy of material m whose shader also runs `extra` (after m's own onBeforeCompile, if it has one)
  const copyWith = (m, extra, key) => {
    const c = m.clone(), own = m.onBeforeCompile, ownKey = m.customProgramCacheKey.bind(m);
    c.onBeforeCompile = (sh, r) => { own.call(c, sh, r); extra(sh); };
    c.customProgramCacheKey = () => ownKey() + '|' + key;
    st.clones.push(c); return c;
  };
  const keepMat = m => copyWith(m, keepHook, 'sel-keep-bright-v2');
  const tintMat = m => copyWith(m, hook, 'rubicon-tint-v1');
  const ease = k => 1 - (1 - k) ** 3, smooth = k => k * k * (3 - 2 * k);
  // soft contact shadow under each lifted object (one shared geometry, material and texture)
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.45, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(c);
  const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({map: shadowTex, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, fog: false});
  const dimColor = new THREE.Color(dimBg);

  // glow aura: OutlinePass, loaded on first use
  let composer = null, outline = null, loading = null;
  const ensure = () => loading ??= Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/OutlinePass.js'), import('three/addons/postprocessing/OutputPass.js'),
  ]).then(([{EffectComposer}, {RenderPass}, {OutlinePass}, {OutputPass}]) => {
    const size = renderer.getSize(new THREE.Vector2());
    outline = new OutlinePass(size.clone(), scene, camera);
    Object.assign(outline, {edgeStrength: 10, edgeGlow: 2, edgeThickness: 4, pulsePeriod: 0});
    outline.visibleEdgeColor.set(colorHex); outline.hiddenEdgeColor.set(colorHex).multiplyScalar(0.45);
    if (hostComposer) { hostComposer.insertPass(outline, Math.max(1, hostComposer.passes.length - 1)); outline.enabled = st.active; }
    else {
      composer = new EffectComposer(renderer); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(size.x, size.y);
      composer.addPass(new RenderPass(scene, camera)); composer.addPass(outline); composer.addPass(new OutputPass());
    }
    outline.selectedObjects = st.objs;
  });

  // put the lights, environment, background and fog back to what they were when the selection started
  function undim() {
    K.uKeep.value = keepBright;
    if (!st.dimming) return;
    st.lights.forEach(([l, i]) => { l.intensity = i; });
    scene.environmentIntensity = st.env;
    if (st.bg) st.bgObj.copy(st.bg); if (st.fog) st.fogObj.copy(st.fog);
    st.dimming = false;
  }
  function clear(by) {
    if (!st.active) return;
    if (by !== undefined && by !== st.by) return;               // someone else's selection: leave it
    st.swaps.forEach(([m, mat]) => { m.material = mat; }); st.swaps = [];
    st.clones.forEach(c => c.dispose()); st.clones = [];
    st.moved.forEach(([o, p]) => { o.position.copy(p); place(o); }); st.moved = [];
    st.shadows.forEach(s => s.removeFromParent()); st.shadows = [];
    undim(); st.lights = []; st.bg = st.fog = st.bgObj = st.fogObj = null;
    const done = st.onClear;
    st.objs = []; st.active = false; st.by = null; st.onClear = null;
    if (outline) { outline.selectedObjects = []; if (hostComposer) outline.enabled = false; }
    done?.();
  }
  function select(objs, {by = null, onClear = null} = {}) {
    clear(); objs = (Array.isArray(objs) ? objs : [objs]).filter(o => o && o.parent); if (!objs.length) { onClear?.(); return; }
    st.objs = objs; st.t = 0; st.active = true; st.by = by; st.onClear = onClear; st.dimming = dim > 0;
    // remember the lighting exactly as it is now
    if (st.dimming) scene.traverse(o => { if (o.isLight && !o.isAmbientLight) st.lights.push([o, o.intensity]); });
    st.env = scene.environmentIntensity;
    st.bgObj = scene.background?.isColor ? scene.background : null; st.bg = st.bgObj?.clone() ?? null;
    st.fogObj = scene.fog ? scene.fog.color : null; st.fog = st.fogObj?.clone() ?? null;
    for (const o of objs) {
      const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), ctr = b.getCenter(new THREE.Vector3());
      o.parent.updateWorldMatrix(true, false);
      const up = new THREE.Vector3(0, 1, 0).applyMatrix3(new THREE.Matrix3().setFromMatrix4(o.parent.matrixWorld).invert());
      st.moved.push([o, o.position.clone(), up]);
      if (b.isEmpty()) continue;
      const sh = new THREE.Mesh(plane, shadowMat); sh.raycast = () => {}; sh.userData.fx = true; sh.name = 'selection contact shadow';
      sh.position.set(ctr.x, b.min.y + 0.002, ctr.z); sh.scale.set(Math.max(0.05, s.x) * 1.5, 1, Math.max(0.05, s.z) * 1.5);
      scene.add(sh); st.shadows.push(sh);
    }
    // tint style: tinted copies; glow style: copies that stay at full brightness while the scene dims
    const make = style === 'tint' ? tintMat : keepMat, seen = new Map();   // one copy per original material
    for (const o of objs) o.traverse(m => {
      if (!m.isMesh || m.userData.fx) return;
      const one = x => { if (!x || x.isShaderMaterial) return x; let c = seen.get(x); if (!c) { c = make(x); seen.set(x, c); } return c; };
      st.swaps.push([m, m.material]); m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material);
    });
    K.uKeep.value = keepBright;
    if (style !== 'tint') ensure().then(() => { outline.selectedObjects = st.objs; if (hostComposer) outline.enabled = st.active; });
  }
  function setColor(hex) {
    colorHex = new THREE.Color(hex).getHex(); U.uTintC.value.copy(srgb(colorHex));
    if (outline) { outline.visibleEdgeColor.set(colorHex); outline.hiddenEdgeColor.set(colorHex).multiplyScalar(0.45); }
  }
  // 0 -> 1 -> 1 -> 0 over dimIn + dimHold + dimOut seconds
  const dimAt = t => t < dimIn ? smooth(t / dimIn) : t < dimIn + dimHold ? 1 : t < dimIn + dimHold + dimOut ? 1 - smooth((t - dimIn - dimHold) / dimOut) : 0;
  function update(dt) {
    if (!st.active) return;
    st.t += dt; const t = st.t;
    const e = ease(Math.min(1, t / liftTime)), h = lift * e + 0.002 * e * Math.sin(t * 2.4);
    st.moved.forEach(([o, p, up]) => { o.position.copy(p).addScaledVector(up, h); place(o); });
    shadowMat.opacity = 0.65 * e;
    if (!st.dimming) return;
    if (t >= dimEnd) { undim(); return; }
    const d = dimAt(t), k = dim * d;
    K.uKeep.value = keepBright / Math.max(0.05, 1 - k);   // the selected object does not dim
    st.lights.forEach(([l, i]) => { l.intensity = i * (1 - k); });
    scene.environmentIntensity = st.env * (1 - k);
    if (st.bg) st.bgObj.lerpColors(st.bg, dimColor, 0.85 * d);
    if (st.fog) st.fogObj.lerpColors(st.fog, dimColor, 0.85 * d);
  }
  // true when this module drew the frame (own composer); false: the app renders as usual
  const render = () => { if (st.active && style !== 'tint' && composer && !hostComposer) { composer.render(); return true; } return false; };
  const setSize = (w, h) => { composer?.setPixelRatio(renderer.getPixelRatio()); composer?.setSize(w, h); };
  const dispose = () => { clear(); shadowTex.dispose(); plane.dispose(); shadowMat.dispose(); composer?.dispose?.(); };
  return {select, clear, setColor, update, render, setSize, dispose, preload: ensure, get active() { return st.active; }, get time() { return st.t; },
    get by() { return st.by; }, get objects() { return st.objs.slice(); }, get dimming() { return st.dimming; }, get color() { return colorHex; },
    get style() { return style; }};
}
