// SWEATSHOP draw merge (20 Dec 2026, Claude side session draw-merge, started by SWEATSHOP orchestrator 3).
// Anthony, 20 Dec 2026 (summary): all the individual spray paint cans could be one object, and when you select a can
// it becomes its own object only when needed. This module does that for the whole shop, at load time, in code
// (no model file is rewritten):
//
// - Pieces that look the same (same material settings and textures; only the plain color may differ) are drawn
//   together by one three.js BatchedMesh per look: one draw call (WEBGL_multi_draw) instead of one per piece. Each
//   piece keeps its own place (its matrix is read from the piece itself before every draw, so moving printer parts,
//   spools and doors stay batched while they move), its own color, and the same off-screen test three.js makes for it.
//   Repeated identical shapes are stored once.
// - Same picture, not just a similar one: each piece is placed with the very same numbers three.js uses when it draws
//   that piece on its own (view x piece, made in double precision, then rounded once), and batches are drawn in
//   three.js's own order (by material), only ever joining materials that come one after another in that order. So
//   edges and surfaces that touch or overlap come out the same (tests/abtest.mjs compares every pixel).
// - The original pieces stay in the scene exactly as before: names, taps (raycasts), bounding boxes, the bottom card,
//   labels and the selection look all still use them. The batches are not in the scene at all outside drawing (and
//   never answer a raycast), so nothing that reads the scene sees a difference.
// - Only inside each draw of the scene (scene.onBeforeRender / onAfterRender, around every renderer.render of it) are
//   the batches put in place and the batched pieces left out of that draw; right after it everything is put back.
//   Draws that force one material on everything (the selection glow's depth and outline passes) use no batches.
// - A piece that is selected (the selection look swaps its material), hidden, given another material or shape (the
//   close-up detail swap), or whose material changes in any way but its plain color, is drawn on its own at once,
//   exactly as before, and goes back into its batch the moment it is back to how it was. A shape edited in place
//   (the paint area hides a picked can's triangles in its own merged meshes) is copied into the batch again.
// - A piece with a surface lying on another surface that looks different (same plane, same facing, overlapping: a
//   wire mesh on its frame, a bin in its hutch tier) is drawn on its own too. Which of the two shows there comes down to
//   the last rounding step, and a batch's shader rounds a hair differently, so those spots stay exactly as before.
// - Left alone (drawn as before): see-through, instanced, skinned and morphing meshes, meshes with their own draw hook
//   (PTFE tubes, drag chains, printer screens), very large meshes (over 25,000 triangles), custom shaders, sheared
//   transforms, and looks used by one piece only.
// - Models that arrive later (paint area, corner shelves, Bulb Cam, breaker panel, outside walls, wall art) are
//   batched together once they stop changing; any group that gains or loses pieces is batched again.
// - The surface check for models that arrive later runs a few milliseconds at a time, once per picture, so the shop
//   never stops moving while it runs (when the printers come in, about 2.3 million triangles at once, it used to hold
//   the picture still for half a second or more, and a fade then running, such as the breaker's lights coming back,
//   ended that much later). The group is batched again when it is done, with the same result as doing it all at once.
//
// ?merge=0 in the address turns it off (everything is drawn piece by piece, as before this module).

const MAX_TRIANGLES = 25000;  // bigger meshes stay as they are
const POLL_MS = 1000;         // how often new or changed models are looked for
const SETTLE_MS = 1500;       // a model must stay unchanged this long before it is batched

export function createDrawMerge(THREE, {scene, enabled: on = true, exclude = () => false} = {}) {
  let enabled = on;
  const proto = THREE.Object3D.prototype;
  const domains = [];              // {roots(), units, batches, ancestors, count}
  let initial = null, late = null, timer = null, renders = 0;
  const placed = [], placedRecords = [], hiddenNodes = [];
  const last = {used: 0, live: 0, pieces: 0};
  const stats = {mergeMs: 0, lyingMs: 0, builds: 0, lastBuild: 0, warmMs: 0, slices: 0, maxSliceMs: 0, maxLaterBuildMs: 0};

  // ---------- what may be batched ----------
  const canvasLike = t => t && t.isTexture && (t.isVideoTexture || t.isFramebufferTexture ||
    (typeof HTMLVideoElement !== 'undefined' && t.image instanceof HTMLVideoElement));
  const SKIP_KEYS = new Set(['uuid', 'id', 'name', 'color', 'userData', 'version', '_listeners', 'isMaterial']);
  const sigCache = new WeakMap();
  // Everything about a material that changes how it draws, except its plain color (carried per piece).
  function signature(m) {
    const hit = sigCache.get(m);
    if (hit && hit.version === m.version) return hit.sig;
    let sig = m.type;
    for (const k of Object.keys(m).sort()) {
      if (SKIP_KEYS.has(k)) continue;
      const v = m[k];
      if (v == null || typeof v !== 'object' && typeof v !== 'function') sig += '|' + k + '=' + v;
      else if (v.isColor) sig += '|' + k + '=' + v.r + ',' + v.g + ',' + v.b;
      else if (v.isTexture) sig += '|' + k + '=T' + v.uuid;
      else if (v.isVector2 || v.isVector3 || v.isVector4 || v.isEuler) sig += '|' + k + '=' + v.toArray().join(',');
      else if (typeof v === 'function') { sig = null; break; }
      else { try { sig += '|' + k + '=' + JSON.stringify(v); } catch { sig = null; break; } }
    }
    sigCache.set(m, {version: m.version, sig});
    return sig;
  }
  const textures = m => Object.keys(m).map(k => m[k]).filter(v => v && v.isTexture);
  // Why a material or mesh is drawn on its own ('' = it can be batched).
  function materialWhy(m) {
    if (!m || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial)) return 'material type';
    if (m.transparent) return 'see-through';
    if (m.wireframe || m.visible === false || m.blending !== THREE.NormalBlending || m.displacementMap) return 'special material';
    // Polygon offset marks a surface laid exactly on another one (trim on a wall, a gap line on siding). Which of the
    // two shows comes down to the last rounding step, and a batch's shader rounds a hair differently, so these surfaces
    // keep being drawn on their own.
    if (m.polygonOffset) return 'laid on another surface';
    if (Object.hasOwn(m, 'onBeforeCompile') || Object.hasOwn(m, 'customProgramCacheKey') || Object.hasOwn(m, 'onBeforeRender')) return 'custom shader';
    if (m.vertexColors && m.alphaHash) return 'special material';
    if (textures(m).some(canvasLike)) return 'live video';
    return signature(m) === null ? 'custom shader' : '';
  }
  const materialsOf = o => Array.isArray(o.material) ? o.material : [o.material];
  function why(o) {
    if (!o.isMesh) return 'not a mesh';
    if (o.isInstancedMesh || o.isBatchedMesh || o.userData.drawMerge) return 'already one draw';
    if (o.isSkinnedMesh) return 'skinned';
    if (o.userData.fx || o.userData.noDrawMerge) return 'effect';
    if (o.layers.mask !== 1) return 'other layer';
    if (o.renderOrder !== 0) return 'draw order';
    if (o.onBeforeRender !== proto.onBeforeRender || o.onAfterRender !== proto.onAfterRender) return 'own draw hook (live screen)';
    if (o.customDepthMaterial || o.customDistanceMaterial) return 'custom shadow';
    const g = o.geometry;
    if (!g?.isBufferGeometry || !g.attributes.position) return 'no shape';
    if (g.morphAttributes.position || g.morphAttributes.normal) return 'morphing';
    if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return 'partly drawn';
    if (g.attributes.tangent) return 'tangents';
    const triangles = (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (!(triangles >= 1)) return 'no shape';
    if (triangles > MAX_TRIANGLES) return 'very large';
    if (Array.isArray(o.material) && !g.groups.length) return 'material list without groups';
    for (const m of materialsOf(o)) {
      const r = materialWhy(m);
      if (r) return r;
      if (m.vertexColors && (!g.attributes.color || g.attributes.color.itemSize !== 3)) return 'color layout';
    }
    if (!cleanMatrix(o.matrixWorld)) return 'sheared transform';
    return exclude(o) ? 'excluded' : '';
  }
  const meshOK = o => !why(o);
  // A piece's lighting is exact in a batch when its transform has no shear (three.js's batch normal maths assumes it).
  const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
  function cleanMatrix(m) {
    m.extractBasis(ax, ay, az);
    const lx = ax.length(), ly = ay.length(), lz = az.length();
    if (!(lx > 1e-9 && ly > 1e-9 && lz > 1e-9)) return false;
    const tol = 1e-5;
    return Math.abs(ax.dot(ay)) <= tol * lx * ly && Math.abs(ax.dot(az)) <= tol * lx * lz && Math.abs(ay.dot(az)) <= tol * ly * lz;
  }
  // Attributes a piece needs: position, normal (lit materials), color (vertex-colored), the uv channels its textures read.
  function layoutOf(m, g) {
    const names = ['position'];
    if (!m.isMeshBasicMaterial && g.attributes.normal) names.push('normal'); // without normals: batched with others without
    if (m.vertexColors) names.push('color');
    const uvs = new Set();
    for (const t of textures(m)) if (t !== m.envMap) uvs.add(t.channel ? 'uv' + t.channel : 'uv');
    if (m.lightMap || m.aoMap) uvs.add('uv' + ((m.lightMap ?? m.aoMap).channel || ''));
    for (const u of [...uvs].sort()) names.push(u === 'uv0' ? 'uv' : u);
    for (const n of names) if (!g.attributes[n]) return null;
    return names;
  }
  const attrKey = (g, names) => names.map(n => { const a = g.attributes[n]; return `${n}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`; }).join(',');

  // ---------- surfaces lying on other surfaces ----------
  // Where two surfaces lie in the same plane, face the same way and overlap (a wire mesh on its frame, a bin in its
  // hutch tier, a printhead's tab on its shell), the depth test picks pixel by pixel which one shows, and that comes
  // down to the last rounding step. A batch's shader rounds a hair differently from drawing the piece on its own, so
  // a piece with such a surface keeps being drawn on its own, and those spots look exactly as before. Two surfaces with
  // the same plain look (same material settings and color, no texture) look the same whichever one shows.
  const PLANE_GAP = 1e-4;          // metres: surfaces closer than this count as one plane
  const NQ = 1000;                 // facing directions compared to 1/1000
  const planeCache = new Map();    // mesh -> {sig, keys}: each triangle's plane, kept while the mesh stays put
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), pc = new THREE.Vector3(), pn = new THREE.Vector3(), pe = new THREE.Vector3();
  const pim = new THREE.Matrix4(), pwm = new THREE.Matrix4();
  const twoSided = o => materialsOf(o).some(m => m && m.side !== THREE.FrontSide);
  const instancesOf = o => o.isInstancedMesh ? o.count : 1;
  const trianglesOf = g => (g.index ? g.index.count : g.attributes.position.count) / 3 | 0;
  function corners(o, k, t) { // triangle t of instance k of mesh o, in world space, into pa pb pc; facing into pn
    const g = o.geometry, pos = g.attributes.position, idx = g.index;
    if (o.isInstancedMesh) { o.getMatrixAt(k, pim); pwm.multiplyMatrices(o.matrixWorld, pim); } else pwm.copy(o.matrixWorld);
    pa.fromBufferAttribute(pos, idx ? idx.getX(3 * t) : 3 * t).applyMatrix4(pwm);
    pb.fromBufferAttribute(pos, idx ? idx.getX(3 * t + 1) : 3 * t + 1).applyMatrix4(pwm);
    pc.fromBufferAttribute(pos, idx ? idx.getX(3 * t + 2) : 3 * t + 2).applyMatrix4(pwm);
    pn.subVectors(pb, pa).cross(pe.subVectors(pc, pa));
    const len = pn.length();
    if (!(len > 1e-12)) return false;
    pn.multiplyScalar((pwm.determinant() < 0 ? -1 : 1) / len);
    return true;
  }
  const planeKey = (s, d) => (((Math.round(s * pn.x * NQ) + NQ) * (2 * NQ + 1) + Math.round(s * pn.y * NQ) + NQ) * (2 * NQ + 1) +
    Math.round(s * pn.z * NQ) + NQ) * 1e6 + Math.floor(s * d / PLANE_GAP) + 5e5;
  const lookNumbers = new Map(); // a plain look (material settings + color) -> its number
  function lookOf(o, m) { // same number = same plain look; -1 = a look of its own (textures, vertex colors)
    if (!m || !m.color || m.vertexColors || textures(m).length || (o.isInstancedMesh && o.instanceColor)) return -1;
    const sig = signature(m);
    if (sig === null) return -1;
    const key = sig + '|' + m.color.getHex();
    if (!lookNumbers.has(key)) lookNumbers.set(key, lookNumbers.size);
    return lookNumbers.get(key);
  }
  const boxTmp = new THREE.Box3();
  const partial = new Map();       // mesh -> planes found so far (see planesOf's deadline)
  // planesOf(o): the mesh's planes, found now. planesOf(o, deadline): stops at that time (performance.now()) and returns
  // null when not done yet; the next call carries on where it stopped, as long as the mesh is still exactly as it was.
  function planesOf(o, deadline = Infinity) { // each triangle's plane key (two per triangle for two-sided materials; NaN = none), sorted, box, looks
    const g = o.geometry, pos = g.attributes.position, two = twoSided(o);
    const sig = g.uuid + ':' + versionOf(pos) + ':' + (g.index ? g.index.version : '') + ':' + two + ':' +
      materialsOf(o).map(m => m ? m.uuid + '.' + m.version + '.' + (m.color ? m.color.getHex() : '') : '-').join(',') + ':' +
      (o.isInstancedMesh ? o.count + ':' + o.instanceMatrix.version + ':' + (o.instanceColor ? 'c' : '') + ':' : '') + o.matrixWorld.elements.join(',');
    const hit = planeCache.get(o);
    if (hit && hit.sig === sig) return hit;
    const n = trianglesOf(g), per = two ? 2 : 1, count = instancesOf(o);
    let w = partial.get(o);
    if (!w || w.sig !== sig) { w = {sig, k: 0, t: 0, keys: new Float64Array(count * n * per).fill(NaN)}; partial.set(o, w); }
    const keys = w.keys;
    for (let e = (w.k * n + w.t) * per, done = 0; n && w.k < count;) { // (a mesh with no whole triangle has no planes)
      if (corners(o, w.k, w.t)) {
        const d = pn.dot(pa);
        if (Math.abs(d) <= 40) {
          keys[e] = planeKey(1, d);
          if (two) keys[e + 1] = planeKey(-1, d);
        }
      }
      e += per;
      if (++w.t === n) { w.t = 0; w.k++; }
      if ((++done & 2047) === 0 && w.k < count && performance.now() > deadline) return null;
    }
    partial.delete(o);
    const sorted = keys.filter(x => x === x).sort();
    if (!g.boundingBox) g.computeBoundingBox();
    const box = new THREE.Box3();
    for (let k = 0; k < instancesOf(o); k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, pim); pwm.multiplyMatrices(o.matrixWorld, pim); } else pwm.copy(o.matrixWorld);
      box.union(boxTmp.copy(g.boundingBox).applyMatrix4(pwm));
    }
    box.expandByScalar(PLANE_GAP);
    // look: one number for the whole mesh, or -2 when its material groups differ (then groupLooks, per group)
    const groupLooks = Array.isArray(o.material) ? g.groups.map(gr => lookOf(o, o.material[gr.materialIndex])) : null;
    const look = groupLooks ? (groupLooks.every(l => l >= 0 && l === groupLooks[0]) ? groupLooks[0] : -2) : lookOf(o, o.material);
    const info = {sig, keys, sorted, per, n, look, groupLooks, box};
    planeCache.set(o, info);
    return info;
  }
  function lookAt(o, info, t) {
    if (info.look !== -2) return info.look;
    const gr = o.geometry.groups.findIndex(x => 3 * t >= x.start && 3 * t < x.start + x.count);
    return gr < 0 ? -1 : info.groupLooks[gr];
  }
  const lowerBound = (arr, x) => { let lo = 0, hi = arr.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (arr[mid] < x) lo = mid + 1; else hi = mid; } return lo; };
  // A mesh's triangles in the given planes: key -> Float64Array of [entry, t, d, 9 corners, 3 normal, 6 box] per triangle.
  const STRIDE = 22;
  function trianglesIn(o, info, wanted) {
    const lists = new Map();
    for (let e = 0; e < info.keys.length; e++) { const key = info.keys[e]; if (wanted.has(key)) { let l = lists.get(key); if (!l) lists.set(key, l = []); l.push(e); } }
    const out = new Map();
    for (const [key, list] of lists) {
      const f = new Float64Array(list.length * STRIDE);
      list.forEach((e, i) => {
        const s = e % info.per ? -1 : 1, j = (e - e % info.per) / info.per, t = j % info.n, b = i * STRIDE;
        corners(o, (j / info.n) | 0, t);
        f[b] = e; f[b + 1] = t; f[b + 2] = s * pn.dot(pa);
        f[b + 3] = pa.x; f[b + 4] = pa.y; f[b + 5] = pa.z; f[b + 6] = pb.x; f[b + 7] = pb.y; f[b + 8] = pb.z; f[b + 9] = pc.x; f[b + 10] = pc.y; f[b + 11] = pc.z;
        f[b + 12] = s * pn.x; f[b + 13] = s * pn.y; f[b + 14] = s * pn.z;
        for (let c = 0; c < 3; c++) { f[b + 15 + c] = Math.min(f[b + 3 + c], f[b + 6 + c], f[b + 9 + c]) - PLANE_GAP; f[b + 18 + c] = Math.max(f[b + 3 + c], f[b + 6 + c], f[b + 9 + c]) + PLANE_GAP; }
      });
      out.set(key, f);
    }
    return out;
  }
  const P = [0, 0, 0, 0, 0, 0], Q = [0, 0, 0, 0, 0, 0];
  function overlapping(F, a, G, b) { // two triangles in one plane share some area (not just an edge or a corner)
    if (Math.abs(F[a + 2] - G[b + 2]) > PLANE_GAP) return false;
    for (let c = 0; c < 3; c++) if (F[a + 18 + c] < G[b + 15 + c] || G[b + 18 + c] < F[a + 15 + c]) return false;
    const ax = Math.abs(F[a + 12]), ay = Math.abs(F[a + 13]), az = Math.abs(F[a + 14]);
    const i0 = ax >= ay && ax >= az ? 1 : 0, i1 = ax >= ay && ax >= az ? 2 : ay >= az ? 2 : 1;
    for (let k = 0; k < 3; k++) { P[2 * k] = F[a + 3 + 3 * k + i0]; P[2 * k + 1] = F[a + 3 + 3 * k + i1]; Q[2 * k] = G[b + 3 + 3 * k + i0]; Q[2 * k + 1] = G[b + 3 + 3 * k + i1]; }
    for (const R of [P, Q]) for (let k = 0; k < 3; k++) {
      const nx = R[(2 * k + 3) % 6] - R[2 * k + 1], ny = R[2 * k] - R[(2 * k + 2) % 6], slack = Math.hypot(nx, ny) * 1e-7;
      let pmin = Infinity, pmax = -Infinity, qmin = Infinity, qmax = -Infinity;
      for (let j = 0; j < 3; j++) {
        const x = P[2 * j] * nx + P[2 * j + 1] * ny, y = Q[2 * j] * nx + Q[2 * j + 1] * ny;
        if (x < pmin) pmin = x; if (x > pmax) pmax = x; if (y < qmin) qmin = y; if (y > qmax) qmax = y;
      }
      if (pmax <= qmin + slack || qmax <= pmin + slack) return false;
    }
    return true;
  }
  const MAX_PAIRS = 250000; // more triangle pairs than this in one plane: counted as lying on each other (stays as before)
  // Whether two meshes' surfaces lie on each other (triangles in one plane, facing the same way, overlapping, with
  // different looks; a mesh with itself too). Kept while both meshes stay exactly as they are: a mesh that changes gets
  // new planes (planesOf), so its old answers are no longer found. planes of a mesh -> (other mesh -> {f: its planes, r}).
  const pairCache = new WeakMap();
  const wantI = new Set(), wantJ = new Set();
  function lieOnEachOther(oi, oj, fi, fj) {
    if (fi.look >= 0 && fi.look === fj.look) return false; // one plain look on both: whichever shows looks the same
    let e = pairCache.get(fi)?.get(oj);
    if (e && e.f === fj) return e.r;
    e = pairCache.get(fj)?.get(oi);
    if (e && e.f === fi) return e.r;
    const r = overlapIn(oi, oj, fi, fj);
    let m = pairCache.get(fi);
    if (!m) pairCache.set(fi, m = new WeakMap());
    m.set(oj, {f: fj, r});
    return r;
  }
  function overlapIn(oi, oj, fi, fj) {
    const self = oi === oj;
    // planes the two share (a plane key, or the next one up, since a plane can sit on a key's edge)
    wantI.clear(); wantJ.clear();
    if (self) {
      const A = fi.sorted;
      for (let p = 1; p < A.length; p++) if (A[p] - A[p - 1] <= 1) { wantI.add(A[p]); wantI.add(A[p - 1]); }
    } else {
      const [A, B, wa, wb] = fi.sorted.length <= fj.sorted.length ? [fi.sorted, fj.sorted, wantI, wantJ] : [fj.sorted, fi.sorted, wantJ, wantI];
      for (let p = 0; p < A.length; p++) {
        if (p && A[p] === A[p - 1]) continue;
        for (let q = lowerBound(B, A[p] - 1); q < B.length && B[q] <= A[p] + 1; q++) { wa.add(A[p]); wb.add(B[q]); }
      }
    }
    if (!wantI.size) return false;
    const TI = trianglesIn(oi, fi, wantI), TJ = self ? TI : trianglesIn(oj, fj, wantJ);
    for (const [ka, F] of TI) for (const kb of [ka - 1, ka, ka + 1]) {
      const G = TJ.get(kb);
      if (!G) continue;
      if (self && kb < ka) continue; // each pair of planes once
      const nF = F.length / STRIDE, nG = G.length / STRIDE;
      if (nF * nG > MAX_PAIRS) return true;
      for (let a = 0; a < nF; a++) for (let b = self && kb === ka ? a + 1 : 0; b < nG; b++) {
        const A = a * STRIDE, B = b * STRIDE;
        if (self && F[A] === G[B]) continue;
        if (!overlapping(F, A, G, B)) continue;
        const la = lookAt(oi, fi, F[A + 1]);
        if (la !== -1 && la === lookAt(oj, fj, G[B + 1])) continue;
        return true;
      }
    }
    return false;
  }
  // Every two meshes whose boxes touch, and each mesh with itself (a sweep along x), one pair [i, j] at a time.
  function* touching(infos) {
    const order = infos.map((f, i) => i).filter(i => infos[i].sorted.length).sort((a, b) => infos[a].box.min.x - infos[b].box.min.x);
    const active = [];
    for (const i of order) {
      const bi = infos[i].box;
      let w = 0;
      for (const j of active) if (infos[j].box.max.x >= bi.min.x) active[w++] = j;
      active.length = w;
      for (const j of active) if (infos[j].box.intersectsBox(bi)) yield [i, j];
      yield [i, i];
      active.push(i);
    }
  }
  function sceneMeshes() { const meshes = []; scene.traverse(o => { if (o.isMesh && !o.userData.drawMerge && o.geometry?.attributes?.position) meshes.push(o); }); return meshes; }
  function lyingOnOthers(nodes) {
    const candidate = new Set(nodes), meshes = sceneMeshes();
    const infos = meshes.map(o => planesOf(o));
    for (const o of planeCache.keys()) if (!o.parent) planeCache.delete(o); // meshes taken out of the scene
    for (const o of partial.keys()) if (!o.parent) partial.delete(o);
    const lying = new Set();
    for (const [i, j] of touching(infos)) {
      const oi = meshes[i], oj = meshes[j];
      const ci = candidate.has(oi) && !lying.has(oi), cj = candidate.has(oj) && !lying.has(oj);
      if ((ci || cj) && lieOnEachOther(oi, oj, infos[i], infos[j])) { if (ci) lying.add(oi); if (cj) lying.add(oj); }
    }
    return lying;
  }

  // ---------- building ----------
  function collect(domain) {
    const found = [];
    const visit = o => {
      if (o.userData.drawMerge || exclude(o)) return;
      if (meshOK(o)) found.push(o);
      for (const c of o.children) visit(c);
    };
    for (const root of domain.roots()) visit(root);
    return found;
  }
  // The index of one piece (a whole mesh, or one material group of a multi-material mesh), winding flipped for mirrors.
  function indexOf(g, start, count, flip) {
    if (g.index && !flip && start === 0 && count === g.index.count) return g.index;
    const out = g.attributes.position.count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let j = 0; j < count; j++) {
      const t = flip ? (j % 3 === 1 ? j + 1 : j % 3 === 2 ? j - 1 : j) : j;
      out[j] = g.index ? g.index.getX(start + t) : start + t;
    }
    return new THREE.BufferAttribute(out, 1);
  }
  function buildDomain(domain, nested = false) {
    const t0 = performance.now();
    domain.wanted = null;
    clearDomain(domain);
    const nodes = collect(domain);
    const tl = performance.now();
    // Pieces already batched in the other groups count too: a model that arrives later can lie on one of them.
    const others = domains.filter(d => d !== domain);
    domain.lying = lyingOnOthers(nodes.concat(others.flatMap(d => d.units.map(u => u.node))));
    stats.lyingMs += performance.now() - tl;
    const stale = nested ? [] : others.filter(d => d.units.some(u => domain.lying.has(u.node)));
    // Group pieces by look (material settings without color + shadow flags + vertex layout).
    const byKey = new Map();
    for (const o of nodes) {
      if (domain.lying.has(o)) continue;
      o.updateWorldMatrix(true, false);
      const g = o.geometry, multi = Array.isArray(o.material);
      const parts = multi ? g.groups.map(gr => ({m: o.material[gr.materialIndex], start: gr.start,
        count: Math.min(gr.count, (g.index ? g.index.count : g.attributes.position.count) - gr.start), group: gr}))
        : [{m: o.material, start: 0, count: g.index ? g.index.count : g.attributes.position.count, group: null}];
      const unit = {node: o, parent: o.parent, geometry: g, multi, mats: materialsOf(o).slice(), pieces: [], world: o.matrixWorld.clone(),
        flip: o.matrixWorld.determinant() < 0, live: false};
      let skip = false;
      for (const p of parts) {
        if (!p.m || p.count < 3) { skip = true; break; }
        const names = layoutOf(p.m, g);
        if (!names) { skip = true; break; }
        p.names = names;
        p.key = signature(p.m) + '#' + o.castShadow + o.receiveShadow + '#' + attrKey(g, names);
      }
      if (skip) continue;
      for (const p of parts) {
        if (!byKey.has(p.key)) byKey.set(p.key, []);
        byKey.get(p.key).push({unit, ...p});
      }
    }
    // Draw order. three.js draws solid pieces sorted by material (then distance), and where two surfaces sit in exactly
    // the same spot the one drawn last shows. A batch is drawn where its first material was (see orderedSort), with its
    // pieces in material order, and it only takes materials that follow each other with no other material in between,
    // so every pair of overlapping surfaces is drawn in the same order as before.
    const used = [];
    // (solid pieces on the drawn layer with the usual draw order; others are sorted apart or not drawn)
    scene.traverse(o => { if (o.isMesh && !o.userData.drawMerge && (o.layers.mask & 1) && o.renderOrder === 0) for (const m of materialsOf(o)) if (m && !m.transparent) used.push(m.id); });
    const ids = [...new Set(used)].sort((a, b) => a - b);
    const between = (a, b) => { // how many materials in use have an id strictly between a and b
      let lo = 0, hi = ids.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (ids[mid] <= a) lo = mid + 1; else hi = mid; }
      return lo < ids.length && ids[lo] < b;
    };
    const runs = [];
    for (const list of byKey.values()) {
      const byMaterial = new Map();
      for (const p of list) { if (!byMaterial.has(p.m)) byMaterial.set(p.m, []); byMaterial.get(p.m).push(p); }
      const order = [...byMaterial.keys()].sort((a, b) => a.id - b.id);
      let run = [];
      order.forEach((m, i) => {
        if (i && between(order[i - 1].id, m.id)) { runs.push(run); run = []; }
        run.push(...byMaterial.get(m).sort((a, b) => a.unit.node.id - b.unit.node.id || a.start - b.start));
      });
      runs.push(run);
    }
    // A run with a single piece gains nothing; a mesh is batched only if every one of its parts is (repeat until
    // nothing more drops out, since dropping a mesh can leave another run with a single piece).
    const out = new Set();
    for (let changed = true; changed;) {
      changed = false;
      for (const list of runs) {
        const keep = list.filter(p => !out.has(p.unit));
        if (keep.length === 1) { out.add(keep[0].unit); changed = true; }
      }
    }
    const units = new Set();
    for (const list of runs) {
      const keep = list.filter(p => !out.has(p.unit));
      if (keep.length < 2) continue;
      domain.batches.push(makeBatch(domain, keep));
      for (const p of keep) units.add(p.unit);
    }
    domain.units = [...units];
    // Every group above a batched piece, parents first, so each draw checks each group's visibility once.
    const index = new Map(), ancestors = [];
    for (const u of domain.units) {
      const chain = [];
      for (let a = u.node.parent; a && a !== scene; a = a.parent) chain.push(a);
      chain.reverse();
      let up = -1;
      for (const a of chain) {
        if (!index.has(a)) { index.set(a, ancestors.length); ancestors.push({node: a, parent: a.parent, up}); }
        up = index.get(a);
      }
      u.up = up;
    }
    domain.ancestors = ancestors; domain.shown = new Uint8Array(ancestors.length);
    domain.count = nodes.length + ':' + nodes.reduce((sum, o) => sum + o.id, 0);
    stats.mergeMs += performance.now() - t0; stats.builds++; stats.lastBuild = performance.now();
    for (const d of stale) buildDomain(d, true); // their pieces that now lie on a new model are drawn on their own
    if (!nested && domain.built) stats.maxLaterBuildMs = Math.max(stats.maxLaterBuildMs, performance.now() - t0);
    domain.built = true;
  }
  const mats = new Map(); // material -> {s: snapshot, pieces: [], ok}
  // three.js's BatchedMesh.getBoundingSphereAt (with the box it starts from), worked out in the same steps with the same
  // numbers, only without a helper call per corner: many times quicker on a printer's parts. false: left to three.js.
  function fastBounds(batch, id) {
    const info = batch._geometryInfo?.[id], g = batch.geometry, pos = g.attributes.position, index = g.index;
    if (!info || info.boundingBox !== null || info.boundingSphere !== null || !(info.count >= 0) || !pos || pos.isInterleavedBufferAttribute ||
      pos.itemSize !== 3 || (index && (index.isInterleavedBufferAttribute || index.itemSize !== 1 || index.normalized))) return false;
    const P = pos.array, I = index ? index.array : null, nz = pos.normalized, den = THREE.MathUtils.denormalize, end = info.start + info.count;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = info.start; i < end; i++) { // Box3.expandByPoint
      const v = 3 * (I ? I[i] : i);
      let x = P[v], y = P[v + 1], z = P[v + 2];
      if (nz) { x = den(x, P); y = den(y, P); z = den(z, P); }
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); z0 = Math.min(z0, z);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y); z1 = Math.max(z1, z);
    }
    const box = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)), center = box.getCenter(new THREE.Vector3());
    const cx = center.x, cy = center.y, cz = center.z;
    let r2 = 0;
    for (let i = info.start; i < end; i++) { // Vector3.distanceToSquared
      const v = 3 * (I ? I[i] : i);
      let x = P[v], y = P[v + 1], z = P[v + 2];
      if (nz) { x = den(x, P); y = den(y, P); z = den(z, P); }
      const dx = cx - x, dy = cy - y, dz = cz - z;
      r2 = Math.max(r2, dx * dx + dy * dy + dz * dz);
    }
    info.boundingBox = box; info.boundingSphere = new THREE.Sphere(center, Math.sqrt(r2));
    return true;
  }
  function makeBatch(domain, list) {
    const first = list[0].m, names = list[0].names;
    // Each distinct shape (geometry + part + mirror) is stored once.
    const shapes = new Map();
    let vertices = 0, indices = 0;
    for (const p of list) {
      const g = p.unit.geometry, k = g.uuid + ':' + p.start + ':' + p.count + ':' + p.unit.flip;
      if (!shapes.has(k)) { shapes.set(k, {g, p, names, id: -1, refs: null, versions: null, view: null}); vertices += g.attributes.position.count; indices += p.count; }
      p.shape = shapes.get(k);
    }
    const material = first.clone();
    material.color.setRGB(1, 1, 1);
    material.name = 'draw-merge · ' + (first.name || first.type);
    const batch = new THREE.BatchedMesh(list.length, vertices, indices, material);
    batch.name = `draw-merge · ${list.length} pieces · ${first.name || first.type}`;
    batch.userData.drawMerge = true;
    batch.perObjectFrustumCulled = false; batch.sortObjects = false; batch.frustumCulled = false;
    batch.castShadow = list[0].unit.node.castShadow; batch.receiveShadow = list[0].unit.node.receiveShadow;
    batch.matrixAutoUpdate = false; batch.matrixWorldAutoUpdate = false; batch.raycast = () => {};
    const sphere = new THREE.Sphere();
    for (const shape of shapes.values()) {
      shape.id = batch.addGeometry(viewOf(shape));
      if (!fastBounds(batch, shape.id)) batch.getBoundingSphereAt(shape.id, sphere); // computed once now, used for on-screen tests later
    }
    const pieces = [];
    for (const p of list) {
      const id = batch.addInstance(p.shape.id);
      batch.setMatrixAt(id, p.unit.node.matrixWorld);
      batch.setColorAt(id, p.m.color);
      batch.setVisibleAt(id, false);
      const piece = {batch, id, unit: p.unit, m: p.m, record: null};
      p.unit.pieces.push(piece); pieces.push(piece);
      if (!mats.has(p.m)) mats.set(p.m, {s: snapshot(p.m), color: p.m.color.clone(), pieces: [], ok: true});
      mats.get(p.m).pieces.push(piece);
    }
    sortIds.set(batch, list[0].m.id);
    const record = {batch, pieces, shapes: [...shapes.values()], shown: 0, broken: false, names: list.map(p => p.unit.node.name || p.unit.node.parent?.name || 'mesh'),
      version: 0, written: 'world', writtenVersion: 0, writtenView: new THREE.Matrix4(), viewMode: false};
    for (const piece of pieces) piece.record = record;
    // Same placement maths as drawing each piece on its own. three.js draws a piece at (view x piece) computed in
    // double precision once, then rounded; a batch would otherwise round the piece and the view separately, which moves
    // edges and touching surfaces by a rounding step. So for the camera's draw each piece's matrix is (view x piece),
    // made exactly as three.js makes it, and the batch's own view matrix is exactly 1. For shadow drawing (another
    // camera) the pieces carry their plain world matrices, exactly as three.js uses them there.
    batch.onBeforeRender = function (renderer, sceneArg, camera, geometry, mat, group) {
      if (camera.isArrayCamera) toWorld(record); else toView(record, camera);
      BATCHED.onBeforeRender.call(this, renderer, sceneArg, camera, geometry, mat, group);
    };
    batch.onBeforeShadow = function (renderer, object, camera, shadowCamera, geometry, depthMaterial) {
      toWorld(record);
      BATCHED.onBeforeRender.call(this, renderer, null, shadowCamera, geometry, depthMaterial);
    };
    const multiply = THREE.Matrix4.prototype.multiplyMatrices;
    batch.modelViewMatrix.multiplyMatrices = function (a, b) { return record.viewMode ? this.identity() : multiply.call(this, a, b); };
    return record;
  }
  const BATCHED = THREE.BatchedMesh.prototype, viewTimesPiece = new THREE.Matrix4();
  // three.js's own order for solid pieces (WebGLRenderer painterSortStable), with each batch at its first material's place.
  const sortIds = new Map();
  function orderedSort(a, b) {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
    if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
    const ma = sortIds.get(a.object) ?? a.material.id, mb = sortIds.get(b.object) ?? b.material.id;
    if (ma !== mb) return ma - mb;
    if (a.z !== b.z) return a.z - b.z;
    return a.id - b.id;
  }
  let sortingRenderer = null;
  function toWorld(record) {
    record.viewMode = false; record.batch.matrixWorld.identity();
    if (record.written === 'world' && record.writtenVersion === record.version) return;
    for (const p of record.pieces) record.batch.setMatrixAt(p.id, p.unit.world);
    record.written = 'world'; record.writtenVersion = record.version;
  }
  function toView(record, camera) {
    const view = camera.matrixWorldInverse;
    if (!(record.written === 'view' && record.writtenVersion === record.version && record.writtenView.equals(view))) {
      for (const p of record.pieces) record.batch.setMatrixAt(p.id, viewTimesPiece.multiplyMatrices(view, p.unit.world));
      record.written = 'view'; record.writtenVersion = record.version; record.writtenView.copy(view);
    }
    record.batch.matrixWorld.copy(camera.matrixWorld); // for world-space lookups (shadows); its view matrix is exactly 1
    record.viewMode = true;
  }
  // A shape as the batch stores it: the source's own attributes, and its index (a part, or flipped for mirrors). The
  // versions of what was copied are kept, so an edit made in place later is copied again before the next draw.
  const versionOf = a => a.isInterleavedBufferAttribute ? a.data.version : a.version;
  function viewOf(shape) {
    const {g, p, names} = shape, view = new THREE.BufferGeometry();
    for (const n of names) view.setAttribute(n, g.attributes[n]);
    view.setIndex(indexOf(g, p.start, p.count, p.unit.flip));
    shape.refs = [g.index, ...names.map(n => g.attributes[n])];
    shape.versions = shape.refs.map(a => a ? versionOf(a) : -1);
    return shape.view = view;
  }
  // false: the source was replaced (another attribute object), so the batch can no longer copy it.
  function freshen(record, shape) {
    const {g, names, refs, versions} = shape;
    if (refs[0] !== g.index) return false;
    for (let i = 0; i < names.length; i++) if (refs[i + 1] !== g.attributes[names[i]]) return false;
    let edited = false;
    for (let i = 0; i < refs.length; i++) if (refs[i] && versionOf(refs[i]) !== versions[i]) { edited = true; break; }
    if (edited) record.batch.setGeometryAt(shape.id, viewOf(shape));
    return true;
  }
  function clearDomain(domain) {
    for (const b of domain.batches) {
      for (const piece of b.pieces) { const e = mats.get(piece.m); if (e) { e.pieces = e.pieces.filter(x => x !== piece); if (!e.pieces.length) mats.delete(piece.m); } }
      b.batch.dispose(); b.batch.material.dispose(); sortIds.delete(b.batch);
    }
    domain.batches = []; domain.units = []; domain.ancestors = []; domain.shown = new Uint8Array(0);
  }
  // Every setting of a material, as it is now (its plain color is followed separately and carried per piece). Any change
  // at all, until it changes back, makes its pieces draw on their own.
  const SNAP_SKIP = new Set(['uuid', 'id', 'name', 'color', 'userData', '_listeners', 'isMaterial']);
  const parts = v => v.isColor ? [v.r, v.g, v.b] : v.isEuler ? [v.x, v.y, v.z, v.order] : v.toArray();
  const compound = v => v && (v.isColor || v.isVector2 || v.isVector3 || v.isVector4 || v.isEuler);
  function snapshot(m) {
    const keys = Object.keys(m).filter(k => !SNAP_SKIP.has(k)), values = [];
    for (const k of keys) { const v = m[k]; values.push(v); if (compound(v)) values.push(...parts(v)); }
    return {keys, values};
  }
  function sameSnapshot(m, s) {
    const was = s.values;
    let j = 0;
    for (const k of s.keys) {
      const v = m[k];
      if (v !== was[j++]) return false;
      if (!v || typeof v !== 'object') continue;
      if (v.isColor) { if (v.r !== was[j++] || v.g !== was[j++] || v.b !== was[j++]) return false; }
      else if (v.isEuler) { if (v.x !== was[j++] || v.y !== was[j++] || v.z !== was[j++] || v.order !== was[j++]) return false; }
      else if (v.isVector2) { if (v.x !== was[j++] || v.y !== was[j++]) return false; }
      else if (v.isVector3) { if (v.x !== was[j++] || v.y !== was[j++] || v.z !== was[j++]) return false; }
      else if (v.isVector4) { if (v.x !== was[j++] || v.y !== was[j++] || v.z !== was[j++] || v.w !== was[j++]) return false; }
    }
    return true;
  }

  // ---------- every draw ----------
  function sameMatrix(a, b) { const x = a.elements, y = b.elements; for (let i = 0; i < 16; i++) if (x[i] !== y[i]) return false; return true; }
  const frustum = new THREE.Frustum(), screen = new THREE.Matrix4();
  let lastMs = 0;
  function before(renderer, camera) {
    if (!enabled || !domains.length) return;
    if (placed.length || hiddenNodes.length) after(); // a draw that threw before onAfterRender: put things back first
    renders++;
    // A draw with one material forced on everything (the selection glow's depth and mask passes) draws every piece on its own.
    if (scene.overrideMaterial) { last.used = last.live = last.pieces = 0; return; }
    const t0 = performance.now();
    for (const [m, e] of mats) {
      e.ok = sameSnapshot(m, e.s);
      if (e.ok && !m.color.equals(e.color)) { e.color.copy(m.color); for (const p of e.pieces) p.batch.setColorAt(p.id, m.color); }
    }
    // Off-screen test: the same test three.js makes for each piece (its shape's bounding sphere, placed). Skipped on the
    // draws that also redraw the shadows, where three.js tests each piece against each camera itself.
    const sm = renderer.shadowMap;
    const ownTest = !(sm.enabled && (sm.autoUpdate || sm.needsUpdate)) && !camera.isArrayCamera;
    if (ownTest) {
      screen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(screen, THREE.WebGLCoordinateSystem, camera.reversedDepth); // as WebGLRenderer does
    }
    let live = 0, pieces = 0;
    for (const d of domains) {
      const shown = d.shown, anc = d.ancestors;
      for (let i = 0; i < anc.length; i++) {
        const a = anc[i], n = a.node;
        shown[i] = n.visible && n.parent === a.parent && (a.up < 0 ? n.parent === scene : shown[a.up]) ? 1 : 0;
      }
      for (const b of d.batches) {
        b.shown = 0;
        if (!b.broken) for (const shape of b.shapes) if (!freshen(b, shape)) { b.broken = true; break; }
      }
      for (const u of d.units) {
        const o = u.node;
        const range = u.geometry.drawRange;
        let ok = o.parent === u.parent && o.geometry === u.geometry && o.visible && o.layers.mask === 1 &&
          range.start === 0 && range.count === Infinity &&
          (u.up < 0 ? o.parent === scene : shown[u.up] === 1);
        if (ok) for (const p of u.pieces) if (p.record.broken) { ok = false; break; }
        if (ok) {
          if (u.multi) {
            const list = o.material;
            if (!Array.isArray(list) || list.length !== u.mats.length) ok = false;
            else for (let i = 0; i < list.length; i++) if (list[i] !== u.mats[i] || !mats.get(list[i])?.ok) { ok = false; break; }
          } else ok = o.material === u.mats[0] && mats.get(o.material).ok;
        }
        if (ok && !sameMatrix(o.matrixWorld, u.world)) {
          // It moved: follow it, unless its transform became sheared or mirrored differently (then it draws itself).
          if (!cleanMatrix(o.matrixWorld) || (o.matrixWorld.determinant() < 0) !== u.flip) ok = false;
          else { u.world.copy(o.matrixWorld); for (const p of u.pieces) p.record.version++; }
        }
        // Off screen: not drawn at all (three.js would skip the piece too).
        const draw = ok && !(ownTest && o.frustumCulled && !frustum.intersectsObject(o));
        for (const p of u.pieces) { p.batch.setVisibleAt(p.id, draw); if (draw) { pieces++; p.record.shown++; } }
        // Taken out of this draw by its layer, not by visible=false, so pieces hung under it still draw.
        if (ok) { live++; o.layers.mask = 0; hiddenNodes.push(o); }
      }
    }
    let used = 0;
    for (const d of domains) for (const b of d.batches) {
      if (!b.shown) continue;
      const mesh = b.batch;
      if (mesh.perObjectFrustumCulled === ownTest) {
        // Switching who does the off-screen test: make three.js rebuild this batch's draw list now.
        mesh.perObjectFrustumCulled = !ownTest; mesh._visibilityChanged = true;
      }
      b.viewMode = false; mesh.matrixWorld.identity();
      mesh.parent = scene; scene.children.push(mesh); // in the scene for this draw only (no events; nothing else sees it)
      placed.push(mesh); placedRecords.push(b); used++;
    }
    if (used) { renderer.setOpaqueSort(orderedSort); sortingRenderer = renderer; }
    last.used = used; last.live = live; last.pieces = pieces;
    lastMs = performance.now() - t0;
  }
  function after() {
    for (const o of hiddenNodes) o.layers.mask = 1;
    hiddenNodes.length = 0;
    const list = scene.children;
    for (let i = placed.length - 1; i >= 0; i--) {
      const at = list.lastIndexOf(placed[i]);
      if (at >= 0) list.splice(at, 1);
      placed[i].parent = null;
    }
    placed.length = 0;
    for (const b of placedRecords) { b.viewMode = false; b.batch.matrixWorld.identity(); }
    placedRecords.length = 0;
    if (sortingRenderer) { sortingRenderer.setOpaqueSort(null); sortingRenderer = null; } // the app never sets its own
  }
  const prevBefore = scene.onBeforeRender, prevAfter = scene.onAfterRender;
  // If anything here ever fails, batching turns itself off and every piece is drawn on its own, as before this module.
  function failed(error) {
    enabled = false;
    try { after(); } catch { /* put back as much as possible */ }
    for (const o of hiddenNodes) o.layers.mask = 1;
    hiddenNodes.length = 0;
    console.warn('draw-merge turned off:', error);
  }
  scene.onBeforeRender = function (renderer, sceneArg, camera, ...rest) {
    prevBefore.call(this, renderer, sceneArg, camera, ...rest);
    try { before(renderer, camera); } catch (error) { failed(error); }
  };
  scene.onAfterRender = function (...args) {
    try { after(); } catch (error) { failed(error); }
    prevAfter.apply(this, args);
  };

  // ---------- models that arrive or change later ----------
  function countOf(domain) {
    let n = 0, ids = 0;
    const visit = o => { if (o.userData.drawMerge || exclude(o)) return; if (meshOK(o)) { n++; ids += o.id; } for (const c of o.children) visit(c); };
    for (const root of domain.roots()) visit(root);
    return n + ':' + ids;
  }
  function poll() {
    if (!enabled) return;
    try { pollNow(); } catch (error) { failed(error); }
  }
  function pollNow() {
    const now = performance.now();
    for (const d of domains) {
      if (d.wanted) continue; // waiting for its planes (warmStep batches it again)
      const n = countOf(d);
      // A batch whose source was swapped out (not just edited) is rebuilt with its group.
      if (n === d.count && d.batches.some(b => b.broken)) { d.changing = null; requestBuild(d, n); continue; }
      if (n === d.count) { d.changing = null; continue; }
      if (d.changing?.count !== n) { d.changing = {count: n, since: now}; continue; }
      if (now - d.changing.since >= SETTLE_MS) { d.changing = null; requestBuild(d, n); }
    }
    // Once the models have stopped arriving, the triangles' planes are let go (they are found again if one changes).
    if (!warm && planeCache.size && domains.every(d => !d.changing) && now - stats.lastBuild > 10000) { planeCache.clear(); partial.clear(); }
  }
  // A group is batched again once the surface check has what it needs: every mesh's planes, and for every two meshes
  // whose boxes touch, whether they lie on each other. Both are worked out SLICE_MS at a time, one slice right after
  // each picture, so the picture keeps moving meanwhile; the group's meshes draw on their own until then, exactly as
  // they look batched. The batching itself then takes one short slice per group, with the same result as doing it all
  // at once (answers kept from earlier are used only while the meshes are exactly as they were).
  const SLICE_MS = 6;
  let warm = null; // {list, i, rescanned, pairs, restarts}
  function requestBuild(d, n) {
    d.wanted = n;
    if (warm) return;
    warm = {list: sceneMeshes(), i: 0, rescanned: false, pairs: null, restarts: 0};
    nextSlice();
  }
  const nextSlice = () => typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => setTimeout(warmStep, 0)) : setTimeout(warmStep, 16);
  function warmStep() {
    if (!warm) return;
    if (!enabled) { warm = null; for (const d of domains) d.wanted = null; return; } // pollNow asks again once it is on
    const t0 = performance.now();
    let more = false;
    try { more = warmSlice(t0 + SLICE_MS); } catch (error) { warm = null; failed(error); return; }
    const ms = performance.now() - t0;
    stats.warmMs += ms; stats.slices++; stats.maxSliceMs = Math.max(stats.maxSliceMs, ms);
    if (more) nextSlice(); else warm = null;
  }
  function warmSlice(deadline) { // true: more to do
    // 1. every mesh's planes
    while (warm.i < warm.list.length) {
      if (performance.now() > deadline) return true;
      const o = warm.list[warm.i];
      if (!o.parent || !o.geometry?.attributes?.position || planesOf(o, deadline)) warm.i++;
    }
    if (!warm.rescanned) { // meshes that came in meanwhile (a mesh that only moved is quick, and found when batching)
      warm.rescanned = true; warm.i = 0;
      warm.list = sceneMeshes().filter(o => !planeCache.has(o));
      if (warm.list.length) return true;
    }
    // 2. which meshes lie on which (pairs where at least one mesh could be batched)
    if (!warm.pairs) {
      const meshes = sceneMeshes(), infos = meshes.map(o => planesOf(o));
      warm.pairs = {meshes, infos, ok: meshes.map(meshOK), it: touching(infos), done: false};
      return true;
    }
    const P = warm.pairs;
    while (!P.done) {
      if (performance.now() > deadline) return true;
      const step = P.it.next();
      if (step.done) { P.done = true; break; }
      const [i, j] = step.value;
      if (P.ok[i] || P.ok[j]) lieOnEachOther(P.meshes[i], P.meshes[j], P.infos[i], P.infos[j]);
    }
    // 3. the waiting groups, one per slice
    const d = domains.find(x => x.wanted);
    if (!d) return false;
    const n = countOf(d);
    if (n !== d.wanted) { d.wanted = null; d.changing = {count: n, since: performance.now()}; } // it changed again: wait until it settles
    else if (warm.restarts < 3 && sceneMeshes().some(o => !planeCache.has(o))) { // a model came in meanwhile: its planes first
      warm.restarts++; warm.rescanned = false; warm.pairs = null; warm.i = 0;
      warm.list = sceneMeshes().filter(o => !planeCache.has(o));
      return true;
    } else buildDomain(d);
    return domains.some(x => x.wanted);
  }

  return {
    get enabled() { return enabled; },
    // For tests: the same frame drawn with and without batching (only once batching was set up at load).
    setEnabled(flag) { if (!initial) return enabled; if (!flag) after(); enabled = Boolean(flag); return enabled; },
    // roots: subtrees present now, batched together. room: the parent whose later children (models that load after the
    // first picture) are batched together as a second group, rebuilt whenever that set changes and settles.
    start({roots = [], room = null} = {}) {
      if (!enabled || initial) return;
      const now = new Set(room ? room.children : []);
      const fixed = roots.filter(r => r !== room);
      initial = {roots: () => [...fixed, ...(room ? room.children.filter(c => now.has(c)) : [])], batches: [], units: [], count: ''};
      try {
        domains.push(initial); buildDomain(initial);
        if (room) { late = {roots: () => room.children.filter(c => !now.has(c)), batches: [], units: [], count: ''}; domains.push(late); buildDomain(late); }
      } catch (error) { failed(error); return; }
      // The look-for-changes pass runs in the phone's idle time, never inside a picture's time.
      timer ??= setInterval(() => typeof requestIdleCallback === 'function' ? requestIdleCallback(poll, {timeout: 500}) : poll(), POLL_MS);
    },
    stop() { clearInterval(timer); timer = null; warm = null; for (const d of domains) clearDomain(d); domains.length = 0; initial = late = null; },
    stats() {
      let batches = 0, pieces = 0, units = 0;
      for (const d of domains) { batches += d.batches.length; units += d.units.length; for (const b of d.batches) pieces += b.pieces.length; }
      return {enabled, batches, units, pieces, renders, lastBatchesDrawn: last.used, lastUnitsBatched: last.live, lastPiecesBatched: last.pieces, lastPrepMs: +lastMs.toFixed(3),
        mergeMs: Math.round(stats.mergeMs), lyingMs: Math.round(stats.lyingMs), builds: stats.builds, lying: domains.reduce((n, d) => n + (d.lying?.size || 0), 0),
        warmMs: Math.round(stats.warmMs), warmSlices: stats.slices, maxSliceMs: +stats.maxSliceMs.toFixed(1), maxLaterBuildMs: Math.round(stats.maxLaterBuildMs), waiting: domains.filter(d => d.wanted).length};
    },
    groups() { return domains.flatMap(d => d.batches.map(b => ({pieces: b.pieces.length, material: b.batch.material.name, names: b.names}))); },
    batchMeshes() { return domains.flatMap(d => d.batches.map(b => b.batch)); }, // for tests
    // For tests: is this original mesh drawn by a batch right now (between draws: would it be)?
    batched(node) { for (const d of domains) for (const u of d.units) if (u.node === node) return u.pieces.length > 0; return false; },
    // For tests and the report: why a mesh is drawn on its own ('' = batched, or would be if its look were shared).
    why(node) { if (this.batched(node)) return ''; const r = why(node); return r || (domains.some(d => d.lying?.has(node)) ? 'laid on another surface' : 'look not shared'); },
  };
}
