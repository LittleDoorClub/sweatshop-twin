import * as THREE from 'three';

// Gabe's home print room, overview level (21 Dec 2026, from Gabe's Codex twin review, Rec 02: "Bake the violet upper /
// cool-blue lower frame colors into the home overview; movable lights only in the close-up view", relayed by SWEATSHOP
// orchestrator 4). From afar the room's walls, floor, shelves and wall reels are drawn as a few unlit meshes whose
// vertex colors already hold the light: the hemisphere and sun the shop uses, a soft sun shadow, and the violet (upper)
// and cool blue (lower) light round the Giga stack. Up close the normal lit room and the stack's live lights show.
// The swap itself is done by the shop's shared overview / close-up system (detail-levels.mjs, speed-looks session);
// home-scene.mjs registers the room with it.
//
// bakeRoom(parts, {lights, blockers, frame}) -> Promise of {group, pairs}. The work is cut into slices of about 6 ms with
// a pause between them, so a phone never misses more than a frame while it runs (the lit room shows meanwhile).
//   parts:    [{roots: [Object3D], follow: Object3D | null, name, away?: Vector3, fine?: true}] each becomes one merged
//             mesh. away: faces pointing that way (a wall's outside) are left out, and so are faces pointing straight down;
//             fine: split to MAX_EDGE (walls), else MAX_EDGE_SMALL. pairs lists
//             {follow, mesh}: the caller copies follow.visible to the mesh every frame, so the walls the camera looks
//             through still step aside (follow null: always shown).
//   lights:   {hemi: {sky, ground, intensity}, sun: {color, intensity, dir}, points: [{color, intensity, distance,
//             decay, position}]}, colors as THREE.Color (linear), positions and directions in the frame's coordinates.
//   blockers: [{box: THREE.Box3, opacity}] that throw sun shadow (shelves, printers), in the frame's coordinates.
//   frame:    the Object3D whose coordinates the baked meshes use (they are added to it by the caller).
// Colors follow three.js's own diffuse math (lights_fragment_begin): irradiance x albedo / PI, linear values; the
// meshes are MeshBasicMaterial with tone mapping on, like the lit ones. No specular, so metal reads a little flatter.

const MAX_EDGE = .22, MAX_EDGE_SMALL = .5;      // longest triangle edge after splitting (walls / everything else)
const PLANK_ROW = .15, PLANK_STEP = .05;       // floor grid: plank rows (1.2 m texture tile / 8 rows) x 5 cm along them
const tmpA = new THREE.Vector3(), tmpC = new THREE.Vector3();

const srgbToLinear = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);

function canvasOf(map) {
  const image = map?.image;
  if (!image || !image.getContext) return null;
  const ctx = image.getContext('2d');
  return ctx ? {ctx, w: image.width, h: image.height} : null;
}
function meanColor(map) { // average of a canvas texture, linear
  const c = canvasOf(map); if (!c) return null;
  const d = c.ctx.getImageData(0, 0, c.w, c.h).data; let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) { r += srgbToLinear(d[i] / 255); g += srgbToLinear(d[i + 1] / 255); b += srgbToLinear(d[i + 2] / 255); }
  const n = d.length / 4; return new THREE.Color(r / n, g / n, b / n);
}
function sampler(map) { // sample(u, v) -> linear Color, with the texture's repeat and wrap
  const c = canvasOf(map); if (!c) return null;
  const data = c.ctx.getImageData(0, 0, c.w, c.h).data, rep = map.repeat, off = map.offset;
  return (u, v) => {
    const uu = u * rep.x + off.x, vv = v * rep.y + off.y;
    const x = Math.min(c.w - 1, Math.floor((uu - Math.floor(uu)) * c.w));
    const y = Math.min(c.h - 1, Math.floor((1 - (vv - Math.floor(vv))) * c.h)); // flipY: v = 1 is the canvas top
    const i = (y * c.w + x) * 4;
    return new THREE.Color(srgbToLinear(data[i] / 255), srgbToLinear(data[i + 1] / 255), srgbToLinear(data[i + 2] / 255));
  };
}

// Ray from p toward dir against boxes: how much light gets through (1 = none blocked).
function sunReach(p, dir, blockers) {
  let reach = 1;
  for (const {box, opacity} of blockers) {
    if (dir.y > 0 && box.max.y < p.y) continue;                 // the ray only climbs: boxes below the point can't block
    if (box.containsPoint(p)) continue;
    let t0 = 0, t1 = 50, hit = true;
    for (const k of ['x', 'y', 'z']) {
      const o = p[k], d = dir[k], lo = box.min[k], hi = box.max[k];
      if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) { hit = false; break; } continue; }
      let a = (lo - o) / d, b = (hi - o) / d; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { hit = false; break; }
    }
    if (hit) reach *= 1 - opacity;
    if (reach < .02) break;
  }
  return reach;
}

function makeShader(lights, blockers) {
  const {hemi, sun, points} = lights;
  const sunDir = sun.dir.clone().normalize(), out = new THREE.Color(), irr = new THREE.Color(), tmp = new THREE.Color(), l = new THREE.Vector3();
  const lift = new THREE.Vector3(), cache = new Map(), r = v => Math.round(v * 500);
  // Returns the outgoing linear color for albedo at p with normal n. The light reaching a point does not depend on the
  // surface color, so it is worked out once per corner and normal (corners are shared by several triangles).
  return (albedo, p, n, emissive) => {
    const key = `${r(p.x)},${r(p.y)},${r(p.z)},${Math.round(n.x * 50)},${Math.round(n.y * 50)},${Math.round(n.z * 50)}`;
    const hit = cache.get(key);
    if (hit) { out.copy(albedo).multiply(hit).multiplyScalar(1 / Math.PI); if (emissive) out.add(emissive); return out; }
    const w = .5 * n.y + .5;                                    // getHemisphereLightIrradiance
    irr.copy(hemi.ground).lerp(hemi.sky, w).multiplyScalar(hemi.intensity);
    const ndl = n.dot(sunDir);
    if (ndl > 0) irr.add(tmp.copy(sun.color).multiplyScalar(sun.intensity * ndl * sunReach(lift.copy(p).addScaledVector(n, .012), sunDir, blockers)));
    for (const q of points) {
      l.copy(q.position).sub(p); const d = l.length(); l.divideScalar(d || 1);
      const nl = n.dot(l); if (nl <= 0) continue;
      let f = 1 / Math.max(Math.pow(d, q.decay), .01);
      if (q.distance > 0) { const s = Math.min(1, Math.max(0, 1 - Math.pow(d / q.distance, 4))); f *= s * s; }
      irr.add(tmp.copy(q.color).multiplyScalar(q.intensity * nl * f));
    }
    cache.set(key, irr.clone());
    out.copy(albedo).multiply(irr).multiplyScalar(1 / Math.PI);
    if (emissive) out.add(emissive);
    return out;
  };
}

// Non-indexed triangles of a mesh in the frame's coordinates: {pos: [Vector3...], nrm: [...], uv: [[u,v]...] | null}.
function trianglesOf(mesh, toFrame) {
  let g = mesh.geometry; if (g.index) g = g.toNonIndexed();
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
  const m = new THREE.Matrix4().multiplyMatrices(toFrame, mesh.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(m);
  const tris = [];
  for (let i = 0; i + 2 < P.count; i += 3) {
    const pos = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(P, i + k).applyMatrix4(m));
    const face = tmpC.subVectors(pos[2], pos[1]).cross(tmpA.subVectors(pos[0], pos[1])).normalize().clone();
    const nrm = [0, 1, 2].map(k => N ? new THREE.Vector3().fromBufferAttribute(N, i + k).applyMatrix3(nm).normalize() : face.clone());
    const uv = U ? [0, 1, 2].map(k => [U.getX(i + k), U.getY(i + k)]) : null;
    const col = C ? [0, 1, 2].map(k => new THREE.Color().fromBufferAttribute(C, i + k)) : null;
    tris.push({pos, nrm, uv, col});
  }
  return tris;
}

const faceNormal = t => new THREE.Vector3().subVectors(t.pos[2], t.pos[1]).cross(tmpA.subVectors(t.pos[0], t.pos[1])).normalize();

// Split triangles until no edge is longer than max (midpoint of the longest edge).
function split(tris, max) {
  const out = [], stack = [...tris];
  const mid = (a, b) => a.clone().add(b).multiplyScalar(.5);
  while (stack.length) {
    const t = stack.pop(), [a, b, c] = t.pos;
    const e = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)], k = e.indexOf(Math.max(...e));
    if (e[k] <= max || out.length > 60000) { out.push(t); continue; }
    const i = k, j = (k + 1) % 3, o = (k + 2) % 3;
    const mp = mid(t.pos[i], t.pos[j]), mn = mid(t.nrm[i], t.nrm[j]).normalize();
    const mu = t.uv ? [(t.uv[i][0] + t.uv[j][0]) / 2, (t.uv[i][1] + t.uv[j][1]) / 2] : null;
    const mc = t.col ? t.col[i].clone().lerp(t.col[j], .5) : null;
    const pick = (arr, a1, a2, a3) => arr && [arr[a1], arr[a2], arr[a3]];
    const withMid = (arr, m) => arr && [...arr, m];
    const P = withMid(t.pos, mp), N = withMid(t.nrm, mn), U = withMid(t.uv, mu), C = withMid(t.col, mc);
    stack.push({pos: pick(P, i, 3, o), nrm: pick(N, i, 3, o), uv: pick(U, i, 3, o), col: pick(C, i, 3, o)});
    stack.push({pos: pick(P, 3, j, o), nrm: pick(N, 3, j, o), uv: pick(U, 3, j, o), col: pick(C, 3, j, o)});
  }
  return out;
}

// The floor plane as a plank-aligned grid: one flat texture sample per 5 x 15 cm cell, lit per corner.
function floorTriangles(mesh, toFrame) {
  const g = mesh.geometry, p = g.parameters; if (!p || !(p.width > 0)) return null;
  const sample = sampler(mesh.material.map); if (!sample) return null;
  const m = new THREE.Matrix4().multiplyMatrices(toFrame, mesh.matrixWorld), nm = new THREE.Matrix3().getNormalMatrix(m);
  const n = new THREE.Vector3(0, 0, 1).applyMatrix3(nm).normalize();
  const W = p.width, H = p.height, rows = Math.ceil(H / PLANK_ROW), cols = Math.ceil(W / PLANK_STEP), tris = [];
  const at = (x, y) => new THREE.Vector3(-W / 2 + Math.min(x, W), -H / 2 + Math.min(y, H), 0).applyMatrix4(m);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x0 = c * PLANK_STEP, x1 = Math.min(W, x0 + PLANK_STEP), y0 = r * PLANK_ROW, y1 = Math.min(H, y0 + PLANK_ROW);
    const col = sample((x0 + x1) / 2 / W, (y0 + y1) / 2 / H);
    const a = at(x0, y0), b = at(x1, y0), cc = at(x1, y1), d = at(x0, y1);
    tris.push({pos: [a, b, cc], nrm: [n, n, n], flat: col}, {pos: [a, cc, d], nrm: [n, n, n], flat: col});
  }
  return tris;
}

export async function bakeRoom(parts, {lights, blockers, frame, sliceMs = 6}) {
  let sliceStart = performance.now();
  const pause = async () => { if (performance.now() - sliceStart > sliceMs) { await new Promise(r => setTimeout(r, 0)); sliceStart = performance.now(); } };
  frame.updateMatrixWorld(true);
  const toFrame = frame.matrixWorld.clone().invert(), shade = makeShader(lights, blockers);
  const group = new THREE.Group(); group.name = 'Home room overview (baked light)';
  const material = new THREE.MeshBasicMaterial({vertexColors: true});
  const pairs = [], mapMeans = new Map();
  for (const {roots, follow = null, name, away = null, fine = false} of parts) {
    const pos = [], col = [], meshes = [];
    for (const root of roots) { root.updateMatrixWorld(true); root.traverse(o => { if (o.isMesh && o.visible && !o.userData.noBake) meshes.push(o); }); }
    for (const o of meshes) {
      await pause();
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mat || mat.transparent || mat.visible === false) continue;          // glass and other see-through parts stay out
      const basic = mat.isMeshBasicMaterial;
      let tris = o.name === 'Floor' && mat.map ? floorTriangles(o, toFrame) : null;
      if (!tris) {
        let raw = trianglesOf(o, toFrame);
        if (away) raw = raw.filter(t => { const f = faceNormal(t); return f.dot(away) < .9 && f.y > -.9; });
        tris = split(raw, fine ? MAX_EDGE : MAX_EDGE_SMALL);
      }
      const albedo = mat.color.clone().multiplyScalar(basic ? 1 : 1 - (mat.metalness ?? 0));
      if (mat.map && !tris[0]?.flat) {
        if (!mapMeans.has(mat.map)) mapMeans.set(mat.map, meanColor(mat.map));
        const mean = mapMeans.get(mat.map); if (mean) albedo.multiply(mean);
      }
      const emissive = !basic && mat.emissive && mat.emissive.getHex() ? mat.emissive.clone().multiplyScalar(mat.emissiveIntensity ?? 1) : null;
      const sides = mat.side === THREE.DoubleSide ? [1, -1] : [1];
      for (let i = 0; i < tris.length; i++) for (const s of sides) {
        if (!(i & 255)) await pause();
        const t = tris[i];
        const order = s > 0 ? [0, 1, 2] : [0, 2, 1];
        for (const k of order) {
          const p = t.pos[k], n = s > 0 ? t.nrm[k] : t.nrm[k].clone().negate();
          const a = t.flat ? t.flat.clone().multiply(albedo) : t.col ? albedo.clone().multiply(t.col[k]) : albedo;
          const c = basic ? a : shade(a, p, n, emissive);
          pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b);
        }
      }
    }
    if (!pos.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material); mesh.name = `Baked ${name || roots[0]?.name || 'room part'}`;
    mesh.castShadow = false; mesh.receiveShadow = false; mesh.matrixAutoUpdate = false; mesh.userData.baked = true;
    group.add(mesh); pairs.push({follow, mesh});
  }
  return {group, pairs, material};
}
