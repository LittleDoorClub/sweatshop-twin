// SWEATSHOP fixed-light overview (21 Dec 2026, Claude speed-looks session, for SWEATSHOP orchestrator 4).
// Gabe's Codex twin review, Rec 01: "Light the room once. Load detail up close." In its phone-size test the shop's
// overview went from 7.96 to 18.59 frames per second when the lighting was stored in the model instead of worked out
// again for every pixel of every picture. Orchestrator 4, 21 Dec 2026 (relayed): Anthony wants the speed upgrades in.
//
// What it does, only while the whole shop is seen from afar (detail-levels.mjs room level 'overview'):
// - Once the room has stopped changing, the light that the shop's own lamps, sun, sky and shadows put on every corner of
//   every unmoving surface is measured on the graphics card with the shop's own materials (each corner's color as
//   seen from the overview camera, before tone mapping), and stored in a copy of those surfaces, merged into a few
//   unlit meshes (one per picture texture). Large flat surfaces (floor, walls, tables) are first cut into cells of at
//   most 25 cm, so their shadows and the blue strip's spill keep their shape.
// - From afar, those copies are drawn instead of the originals: a few draws with no light maths instead of hundreds of
//   lit, shadowed ones. Everything else (moving printer parts, screens, glows, see-through parts, anything that changed)
//   is drawn exactly as before.
// - The originals never leave the scene. The copies are put in only inside the overview's own draw (like draw-merge and
//   the old far-view merge), so taps, labels, the bottom card, the selection look and every camera picture use the
//   originals: that is the separate picking layer.
// - A piece that moves, is hidden, or gets another material, shape or color after the measurement is left out of the
//   copy at once and drawn live from then on. If any lamp changes (TV remote light key, the breaker), the copy is not
//   used until the light has stayed still and been measured again.
// - Close up, selected, leaned in to a screen or walking: the normal lit drawing, unchanged.
// - Off when the graphics card can't read back color in full precision (EXT_color_buffer_float), and ?fixed=0 turns it
//   off by hand.

const CELL = .25;            // largest edge (m) of a flat surface's cells in the copy
const SPLIT_MAX_VERTS = 4000; // only small meshes (boxes, planes) are cut into cells
const CHUNK_W = 1024, CHUNK_H = 256; // corners measured per pass (262,144)
const SETTLE_MS = 2500;      // the room must stay unchanged this long before it is measured
const SLICE_MS = 8;          // longest piece of work per idle moment
const BAKE_LAYER = 30;

export function createFixedLight(THREE, {renderer, scene, root, skip = () => false, why = () => '', ignoreLight = () => false, enabled = true} = {}) {
  const stats = {bakes: 0, bakeMs: 0, slices: 0, maxSliceMs: 0, pieces: 0, skipped: {}, groups: 0, vertices: 0, triangles: 0, stale: 0, moving: 0, used: 0, off: ''};
  let on = enabled, ready = null, job = null, wanted = false, lastCount = -1, lastLights = '', changedAt = 0, timer = null, owedShadow = false;
  let lightList = [];
  const moving = new WeakSet(); // pieces that changed after a measurement: never measured again, always drawn live
  if (on && !renderer.extensions.has('EXT_color_buffer_float')) { on = false; stats.off = 'no float color read-back'; }

  // ---------- which pieces ----------
  const proto = THREE.Object3D.prototype;
  function reason(o) {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || o.isPoints || o.isLine) return 'kind';
    if (o.userData.fx || o.userData.drawMerge || o.userData.noFixedLight) return 'effect';
    if (o.layers.mask !== 1 || o.renderOrder !== 0) return 'draw order';
    if (o.onBeforeRender !== proto.onBeforeRender || o.onAfterRender !== proto.onAfterRender) return 'own draw hook';
    const g = o.geometry, m = o.material;
    if (!g?.isBufferGeometry || !g.attributes.position || !g.attributes.normal) return 'no shape';
    if (g.morphAttributes.position || g.morphAttributes.normal) return 'morphing';
    if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return 'partly drawn';
    if (Array.isArray(m) || !m) return 'material list';
    if (!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial)) return 'material type';
    if (m.transparent || m.opacity < 1 || m.blending !== THREE.NormalBlending || m.visible === false) return 'see-through';
    if (m.wireframe || m.flatShading || m.displacementMap || m.emissiveMap || m.alphaMap || m.clippingPlanes?.length || m.alphaHash) return 'special material';
    if (m.polygonOffset) return 'laid on another surface';
    if (Object.hasOwn(m, 'onBeforeCompile') || Object.hasOwn(m, 'customProgramCacheKey')) return 'custom shader';
    if (m.map && (m.map.isVideoTexture || m.map.isCanvasTexture || m.map.isFramebufferTexture || !g.attributes.uv)) return 'live picture';
    if (m.vertexColors && (!g.attributes.color || g.attributes.color.itemSize < 3)) return 'color layout';
    if (o.matrixWorld.determinant() === 0) return 'flat transform';
    if (moving.has(o)) return 'moves or changes';
    const w = why(o);
    if (w === 'laid on another surface') return w; // draw-merge found a surface lying on a different-looking one: keep exact
    return '';
  }
  function shown(o) { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; }
  function collect() {
    const list = [], skipped = {};
    root.updateWorldMatrix(true, true);
    (function visit(o) {
      if (skip(o)) { skipped.excluded = (skipped.excluded || 0) + 1; return; }
      if (!o.visible) return;
      if (o.isMesh) { const r = reason(o); if (r) skipped[r] = (skipped[r] || 0) + 1; else list.push(o); }
      for (const c of o.children) visit(c);
    })(root);
    return {list, skipped};
  }
  function meshCount() { let n = 0; root.traverse(o => { if (o.isMesh) n++; }); return n; }

  // ---------- the lights (any change: copy not used until measured again) ----------
  // Lights that only light their own machine (a printer's work light) are measured but don't stop the copy when they change.
  function refreshLights() { lightList = []; scene.traverse(o => { if (o.isLight && !ignoreLight(o)) lightList.push(o); }); }
  // A lamp too faint to show on any surface (below 0.05, like the Bulb Cam's blinking status glow at 0.02) counts as off,
  // so its blinking color doesn't make the copy measure again and again.
  function lightsNow() {
    let key = '';
    for (const o of lightList) key += o.id + ':' + (shown(o) && o.intensity >= .05 ? o.intensity.toFixed(3) + ':' + o.color.getHex() : 'off') + ':' + (o.castShadow ? 1 : 0) + ':' +
      o.position.x.toFixed(2) + ',' + o.position.y.toFixed(2) + ',' + o.position.z.toFixed(2) + '|';
    return key;
  }

  // ---------- cut large flat triangles into cells (copy only) ----------
  function cells(o) {
    const g = o.geometry, pos = g.attributes.position;
    if (pos.count > SPLIT_MAX_VERTS) return null;
    if (!g.boundingBox) g.computeBoundingBox();
    const size = g.boundingBox.getSize(new THREE.Vector3()).multiply(new THREE.Vector3().setFromMatrixScale(o.matrixWorld));
    if (Math.max(size.x, size.y, size.z) <= CELL * 1.5) return null;
    const names = Object.keys(g.attributes).filter(k => ['position', 'normal', 'uv', 'color'].includes(k));
    const src = names.map(k => g.attributes[k]), out = names.map(() => []);
    const idx = g.index, count = idx ? idx.count : pos.count;
    const wa = new THREE.Vector3(), wb = new THREE.Vector3(), wc = new THREE.Vector3();
    const vert = i => src.map(a => { const v = []; for (let c = 0; c < a.itemSize; c++) v.push(a.getComponent(i, c)); return v; });
    const mid = (p, q) => p.map((a, k) => a.map((x, c) => (x + q[k][c]) / 2));
    const world = (p, v) => v.fromArray(p[0]).applyMatrix4(o.matrixWorld);
    function emit(p) { p.forEach((a, k) => out[k].push(...a)); }
    function split(a, b, c, depth) {
      const ab = world(a, wa).distanceTo(world(b, wb)), bc = wb.distanceTo(world(c, wc)), ca = wc.distanceTo(wa);
      const longest = Math.max(ab, bc, ca);
      if (longest <= CELL || depth > 9) { emit(a); emit(b); emit(c); return; }
      if (longest === ab) { const m = mid(a, b); split(a, m, c, depth + 1); split(m, b, c, depth + 1); }
      else if (longest === bc) { const m = mid(b, c); split(a, b, m, depth + 1); split(a, m, c, depth + 1); }
      else { const m = mid(c, a); split(a, b, m, depth + 1); split(m, b, c, depth + 1); }
    }
    for (let t = 0; t < count; t += 3) {
      const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
      split(vert(i0), vert(i1), vert(i2), 0);
    }
    const geo = new THREE.BufferGeometry();
    names.forEach((k, n) => geo.setAttribute(k, new THREE.Float32BufferAttribute(out[n], src[n].itemSize, src[n].normalized)));
    return geo;
  }

  // ---------- measuring each corner's light on the graphics card ----------
  const bakeSize = {value: new THREE.Vector2(CHUNK_W, CHUNK_H)};
  // The measuring material: the same kind of light maths with the same color, roughness, metal, glow and reflections, but
  // without picture textures and surface-detail maps (not needed at a corner, and every extra feature is another shader
  // to set up on the phone). Physical materials measure as standard ones.
  function bakeMaterial(m) {
    let b;
    if (m.isMeshStandardMaterial) {
      b = new THREE.MeshStandardMaterial({color: m.color, roughness: m.roughness, metalness: m.metalness, emissive: m.emissive,
        emissiveIntensity: m.emissiveIntensity, envMap: m.envMap, envMapIntensity: m.envMapIntensity, vertexColors: m.vertexColors, side: m.side});
      if (m.envMapRotation) b.envMapRotation.copy(m.envMapRotation);
    } else b = m.clone();
    b.map = null; b.normalMap = null; b.bumpMap = null; b.aoMap = null; b.lightMap = null; b.specularMap = null; b.dithering = false; b.depthTest = false; b.depthWrite = false; b.alphaTest = 0; b.transparent = false;
    b.onBeforeCompile = shader => {
      shader.uniforms.bakeSize = bakeSize;
      shader.vertexShader = 'attribute float bakeIndex;\nuniform vec2 bakeSize;\n' + shader.vertexShader.replace('#include <fog_vertex>',
        `#include <fog_vertex>
        float bakeRow = floor((bakeIndex + 0.5) / bakeSize.x);
        float bakeCol = bakeIndex - bakeRow * bakeSize.x;
        gl_Position = vec4((bakeCol + 0.5) / bakeSize.x * 2.0 - 1.0, (bakeRow + 0.5) / bakeSize.y * 2.0 - 1.0, 0.0, 1.0);
        gl_PointSize = 1.0;`);
    };
    b.customProgramCacheKey = () => 'fixed-light-bake';
    return b;
  }

  // One measuring job, run a few milliseconds at a time in idle moments: collect, cut, measure chunk by chunk, merge.
  function* bake(camera) {
    const t0 = performance.now();
    phase = 'collect';
    const {list, skipped} = collect();
    yield;
    const pieces = [];
    phase = 'cells';
    for (const o of list) {
      const geo = cells(o);
      pieces.push({o, geo: geo ?? o.geometry, cut: !!geo, start: 0, count: 0});
      if (geo) yield;
    }
    // Number the corners, chunk by chunk.
    let total = 0;
    for (const p of pieces) { p.start = total; p.count = p.geo.attributes.position.count; total += p.count; }
    const colors = new Float32Array(total * 3), alive = new Uint8Array(pieces.length).fill(1);
    const cam = camera.clone(); cam.layers.set(BAKE_LAYER); cam.updateMatrixWorld();
    const rt = new THREE.WebGLRenderTarget(CHUNK_W, CHUNK_H, {type: THREE.FloatType, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter});
    const pixels = new Float32Array(CHUNK_W * CHUNK_H * 4), per = CHUNK_W * CHUNK_H;
    const lights = []; scene.traverse(o => { if (o.isLight) lights.push(o); });
    const materials = new Map(), compiled = new Map();
    // A fresh shadow map first, from one of the app's own normal pictures (the bake draw itself only sees the measuring
    // points, and a separate full draw into a buffer would set up every shader a second time). While the copy is in use,
    // it steps aside for that one picture.
    phase = 'shadows';
    renderer.shadowMap.needsUpdate = true; pausedForShadow = true;
    for (let wait = 0; renderer.shadowMap.needsUpdate && wait < 120; wait++) yield 'frame'; // after the next picture
    pausedForShadow = false;
    try {
      for (let first = 0; first < total; first += per) {
        phase = 'measure';
        // The measuring points of this chunk, grouped by material: each group is drawn on its own, so a picture's idle
        // moment holds at most one first-time shader set-up, and the work stops for the app's own pictures in between.
        const byMaterial = new Map();
        for (let i = 0; i < pieces.length; i++) {
          const p = pieces[i];
          const a = Math.max(p.start, first), b = Math.min(p.start + p.count, first + per);
          if (a >= b) continue;
          const g = new THREE.BufferGeometry();
          for (const k of ['position', 'normal', 'uv', 'color', 'tangent']) if (p.geo.attributes[k]) g.setAttribute(k, p.geo.attributes[k]);
          const ids = new Float32Array(p.count);
          for (let v = 0; v < p.count; v++) ids[v] = p.start + v - first;
          g.setAttribute('bakeIndex', new THREE.BufferAttribute(ids, 1));
          g.setDrawRange(a - p.start, b - a);
          if (!materials.has(p.o.material)) materials.set(p.o.material, bakeMaterial(p.o.material));
          const material = materials.get(p.o.material), points = new THREE.Points(g, material);
          points.matrixAutoUpdate = false; points.matrix.copy(p.o.matrixWorld); points.matrixWorld.copy(p.o.matrixWorld);
          points.matrixWorldAutoUpdate = false; points.frustumCulled = false; points.layers.set(BAKE_LAYER);
          if (!byMaterial.has(material)) byMaterial.set(material, new THREE.Group());
          byMaterial.get(material).add(points);
        }
        let cleared = false, waiting = false;
        const holders = [...byMaterial.values()];
        while (holders.length) {
          const background = scene.background, auto = renderer.shadowMap.autoUpdate, autoClear = renderer.autoClear;
          const clear = new THREE.Color(), alpha = renderer.getClearAlpha();
          renderer.getClearColor(clear);
          for (const l of lights) l.layers.enable(BAKE_LAYER);
          const from = performance.now();
          try {
            scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.autoClear = false;
            renderer.setRenderTarget(rt);
            if (!cleared) { renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false); cleared = true; }
            waiting = false;
            while (holders.length && performance.now() - from < SLICE_MS) {
              const holder = holders[0];
              if (!compiled.has(holder.children[0].material)) {
                // Set its shader up first, off the main thread where the browser can, and draw it in a later moment.
                const material = holder.children[0].material; compiled.set(material, false);
                renderer.compileAsync(holder, cam, scene).then(() => compiled.set(material, true), () => compiled.set(material, true));
                waiting = true; break;
              }
              if (!compiled.get(holder.children[0].material)) { waiting = true; break; }
              holders.shift();
              holder.matrixWorldAutoUpdate = false;
              scene.add(holder);
              try { renderer.render(scene, cam); } finally { scene.remove(holder); for (const c of holder.children) c.geometry.dispose(); }
            }
            if (!holders.length) { phase = 'read back'; renderer.readRenderTargetPixels(rt, 0, 0, CHUNK_W, CHUNK_H, pixels); }
          } finally {
            renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha); renderer.autoClear = autoClear;
            scene.background = background; renderer.shadowMap.autoUpdate = auto;
            for (const l of lights) l.layers.disable(BAKE_LAYER);
          }
          yield waiting ? 'soon' : undefined; // a shader still being set up: look again in a moment (not a whole frame)
        }
        for (let i = 0; i < pieces.length; i++) {
          const p = pieces[i];
          const a = Math.max(p.start, first), b = Math.min(p.start + p.count, first + per);
          for (let v = a; v < b; v++) {
            const q = (v - first) * 4;
            if (!(pixels[q + 3] > 0) || !Number.isFinite(pixels[q])) { alive[i] = 0; break; } // not drawn: keep this piece live
            colors[v * 3] = pixels[q]; colors[v * 3 + 1] = pixels[q + 1]; colors[v * 3 + 2] = pixels[q + 2];
          }
        }
        yield;
      }
    } finally {
      rt.dispose(); pausedForShadow = false;
      for (const m of materials.values()) m.dispose();
    }
    // Merge into one unlit mesh per picture texture (and side / cut-out setting).
    phase = 'merge';
    const groups = new Map();
    pieces.forEach((p, i) => {
      if (!alive[i]) { skipped['not measured'] = (skipped['not measured'] || 0) + 1; return; }
      const m = p.o.material, key = [m.map?.uuid ?? '-', m.side, m.alphaTest, m.map ? m.map.channel ?? 0 : 0].join('/');
      if (!groups.has(key)) groups.set(key, {map: m.map ?? null, side: m.side, alphaTest: m.alphaTest, items: []});
      groups.get(key).items.push(p);
    });
    yield;
    const meshes = [], records = [];
    const v = new THREE.Vector3();
    for (const group of groups.values()) {
      let verts = 0, indices = 0;
      for (const p of group.items) { verts += p.count; indices += p.cut || !p.geo.index ? p.count : p.geo.index.count; }
      const pos = new Float32Array(verts * 3), col = new Float32Array(verts * 3), uv = group.map ? new Float32Array(verts * 2) : null;
      const index = verts > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
      let base = 0, at = 0;
      for (const p of group.items) {
        const g = p.geo, P = g.attributes.position, U = g.attributes.uv, flip = p.o.matrixWorld.determinant() < 0;
        for (let k = 0; k < p.count; k++) {
          v.fromBufferAttribute(P, k).applyMatrix4(p.o.matrixWorld).toArray(pos, (base + k) * 3);
          col[(base + k) * 3] = colors[(p.start + k) * 3]; col[(base + k) * 3 + 1] = colors[(p.start + k) * 3 + 1]; col[(base + k) * 3 + 2] = colors[(p.start + k) * 3 + 2];
          if (uv) { uv[(base + k) * 2] = U.getX(k); uv[(base + k) * 2 + 1] = U.getY(k); }
        }
        const from = at, n = p.cut || !g.index ? p.count : g.index.count;
        for (let j = 0; j < n; j++) {
          const jj = flip ? (j % 3 === 1 ? j + 1 : j % 3 === 2 ? j - 1 : j) : j;
          index[at++] = base + (p.cut || !g.index ? jj : g.index.getX(jj));
        }
        records.push({o: p.o, from, to: at, matrix: p.o.matrixWorld.clone(), material: p.o.material, geometry: p.o.geometry,
          version: p.o.geometry.attributes.position.version, indexVersion: p.o.geometry.index?.version ?? -1, color: p.o.material.color?.getHex() ?? 0, emissive: p.o.material.emissive?.getHex() ?? 0,
          emissiveIntensity: p.o.material.emissiveIntensity ?? 0, mesh: meshes.length, stale: false});
        base += p.count;
        if (performance.now() - sliceStart > SLICE_MS) yield;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(index, 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const mat = new THREE.MeshBasicMaterial({color: 0xffffff, vertexColors: true, map: group.map, side: group.side, alphaTest: group.alphaTest});
      mat.name = 'Fixed light';
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = 'Fixed-light overview'; mesh.matrixAutoUpdate = false; mesh.raycast = () => {};
      mesh.userData.drawMerge = true; mesh.userData.noFixedLight = true;
      meshes.push(mesh);
    }
    const holder = new THREE.Group(); holder.name = 'Fixed-light overview'; holder.matrixAutoUpdate = false;
    for (const m of meshes) holder.add(m);
    stats.bakes++; stats.bakeMs = Math.round(performance.now() - t0); stats.skipped = skipped;
    stats.pieces = records.length; stats.groups = meshes.length; stats.stale = 0;
    stats.vertices = meshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
    stats.triangles = meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0);
    refreshLights();
    return {holder, meshes, records, lightKey: lightsNow(), count: meshCount(), staleShare: 0};
  }

  // ---------- running the job in idle moments ----------
  let sliceStart = 0, phase = '', pausedForShadow = false;
  function step(deadline) {
    if (!job) return;
    sliceStart = performance.now();
    try {
      for (;;) {
        const r = job.it.next();
        if (r.done) { swapIn(r.value); job = null; break; }
        if (r.value === 'frame') { requestAnimationFrame(() => later(step)); return finish(); }
        if (r.value === 'soon') { setTimeout(() => later(step), 20); return finish(); }
        if (performance.now() - sliceStart > (deadline?.timeRemaining ? Math.min(SLICE_MS, deadline.timeRemaining()) : SLICE_MS)) break;
      }
    } catch (error) { job = null; console.warn('Fixed-light overview off:', error?.message ?? error); stats.off = String(error?.message ?? error); on = false; }
    if (job) later(step);
    finish();
  }
  function finish() {
    const ms = performance.now() - sliceStart; stats.slices++; stats.maxSliceMs = Math.max(stats.maxSliceMs, +ms.toFixed(1));
    stats.phases ??= {}; stats.phases[phase] = Math.max(stats.phases[phase] ?? 0, +ms.toFixed(1));
  }
  const later = fn => typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, {timeout: 100}) : setTimeout(fn, 16); // at least every 0.1 s, so a re-measure finishes while the camera keeps moving
  function swapIn(next) {
    if (ready) for (const m of ready.meshes) { m.geometry.dispose(); m.material.dispose(); }
    ready = next;
  }
  // Once a second, in an idle moment: measure (again) once the room and its lamps have stayed unchanged for 2.5 s.
  function poll() {
    if (!on || !wanted || job) return;
    refreshLights();
    const now = performance.now(), count = meshCount(), lights = lightsNow();
    if (count !== lastCount) { lastCount = count; changedAt = now; }
    if (lights !== lastLights) { lastLights = lights; changedAt = now; }
    if (now - changedAt < SETTLE_MS) return;
    if (!ready || count !== ready.count || lights !== ready.lightKey || ready.staleShare > .25) { job = {it: bake(poll.camera)}; later(step); }
  }

  // ---------- drawing ----------
  function fresh(r) {
    const o = r.o, m = o.material;
    if (o.material !== r.material || o.geometry !== r.geometry || o.geometry.attributes.position.version !== r.version || (o.geometry.index?.version ?? -1) !== r.indexVersion) return false;
    if ((m.color?.getHex() ?? 0) !== r.color || (m.emissive?.getHex() ?? 0) !== r.emissive || (m.emissiveIntensity ?? 0) !== r.emissiveIntensity) return false;
    if (!o.parent || !shown(o)) return false;
    const a = o.matrixWorld.elements, b = r.matrix.elements;
    for (let i = 0; i < 16; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function retire(r) { // take one piece out of the copy for good; its original draws live from now on
    r.stale = true; stats.stale++; stats.moving++; moving.add(r.o);
    const index = ready.meshes[r.mesh].geometry.index, first = index.array[r.from];
    for (let i = r.from; i < r.to; i++) index.array[i] = first; // all three corners the same: nothing drawn
    index.addUpdateRange(r.from, r.to - r.from); index.needsUpdate = true;
    ready.staleShare = stats.stale / Math.max(1, ready.records.length);
  }
  const hidden = [];
  function swap() {
    for (const r of ready.records) {
      if (r.stale) continue;
      if (!fresh(r)) { retire(r); continue; }
      if (r.o.visible) { r.o.visible = false; hidden.push(r.o); }
    }
    scene.add(ready.holder);
  }
  function restore() {
    for (const o of hidden) o.visible = true;
    hidden.length = 0;
    ready.holder.removeFromParent();
  }

  return {
    get enabled() { return on; },
    get ready() { return !!ready && !pausedForShadow && lightsNow() === ready.lightKey; },
    // The shop asks for the overview: start measuring once the room is still (camera = the overview camera).
    want(camera) {
      if (!on) return;
      poll.camera = camera;
      if (!wanted) { wanted = true; refreshLights(); lastCount = meshCount(); lastLights = lightsNow(); changedAt = performance.now(); }
      timer ??= setInterval(() => later(poll), 1000);
    },
    // Draw one overview picture with the copies in place of the originals (only inside this draw).
    draw(render) {
      if (!on || !this.ready) return render();
      const before = scene.onBeforeRender;
      // After three.js has placed everything for this picture (so a piece that just moved is seen to have moved), and
      // before draw-merge picks its batches (it then leaves the hidden originals out).
      scene.onBeforeRender = function (...args) { scene.onBeforeRender = before; swap(); return before.apply(this, args); };
      // No shadow update while the copies stand in (their originals are hidden): owed to the next normal picture.
      if (renderer.shadowMap.needsUpdate) { owedShadow = true; renderer.shadowMap.needsUpdate = false; }
      try { stats.used++; return render(); }
      finally { scene.onBeforeRender = before; if (ready.holder.parent) restore(); }
    },
    // True once after overview pictures skipped a shadow update: the shop sets shadowMap.needsUpdate for its next normal picture.
    owesShadow() { const owed = owedShadow; owedShadow = false; return owed; },
    stats() { return {...stats, enabled: on, ready: this.ready, baking: !!job}; },
    // Why a piece is drawn live instead of from the copy ('' = it is in the copy). For tests and the close-up sessions.
    why(node) { return moving.has(node) ? 'moved after the measurement' : reason(node) || ''; },
    setEnabled(flag) { on = !!flag && !stats.off; return on; },
    dispose() { clearInterval(timer); timer = null; job = null; if (ready) swapIn({meshes: [], records: [], holder: new THREE.Group()}); ready = null; },
  };
}
