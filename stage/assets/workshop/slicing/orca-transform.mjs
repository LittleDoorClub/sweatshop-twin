// OrcaSlicer's transform tools in the twin's Prepare (kit 2B, 20-21 Dec 2026, printer-cams-slicing for orchestrator 3).
// Anthony, 20 Dec 2026 (summary, relayed): the twin's OrcaSlicer is to be identical to OrcaSlicer 2.5.4, with small changes
// only so it fits a phone. Labels and math are OrcaSlicer 2.5.4's own (tag v2.5.4; file:line in this kit's README.md):
//   Rotate / Scale panels ........ GizmoObjectManipulation.cpp:1150-1300 ("World", "Relative", "Absolute", "Done"),
//                                  :1360-1545 (World/Object, "Scale", "Size", "Uniform scale"), :45 (9999.99), :351-430
//   45° turns .................... Shortcuts.cpp:105-106, GLCanvas3D.cpp:4238-4290 (PageUp / PageDown: ±45° about Z)
//   copies share a turn .......... Selection.cpp:3053-3101 (instances differ only by their Z turn)
//   Lay on Face .................. GLGizmoFlatten.cpp:93, LayOnFace.cpp:156-242
//   Transform submenu ............ GUI_Factories.cpp:1367-1392, 1204-1209, 1296-1352; Model.cpp:2000-2060
//   Auto orient .................. PartPlate.cpp:2614, GUI_Factories.cpp:2022-2027
//   Global / Objects ............. ParamsPanel.cpp:286-288, Tab.cpp:3795-3822 (Frequent first), 4337 (object keys)
//   Height Range Modifier ........ GUI_Factories.cpp:826-831, GUI_ObjectList.cpp:3452-3507, 3609-3622, 4800-4829,
//                                  GUI_ObjectLayers.cpp:100-203
// Phone changes: Move, Rotate, Scale and Lay on Face are tabs on the panel that opens when a copy is tapped (OrcaSlicer's
// gizmo toolbar); the 45° turns are buttons (a phone has no PageUp key); Lay on Face lists the sides of the model's box
// plus "Largest flat face" (tapping a face in 3D is not possible on the flat plate drawing).
// Model: every copy's matrix is Rz(its own turn) · T, with T shared by all copies of the object, as in OrcaSlicer.
const MAX_NUM = 9999.99;   // GizmoObjectManipulation.cpp:45
const SLICER_NEXT = 'The cloud slicer uses a change here after its next update.';   // same note as kits 1 and 2A
const KEYS_URL = new URL('./orca-transform/object-keys.json', import.meta.url);
// The Objects tab's "Frequent" page: one group, no title (Tab.cpp:3795-3822), with its wiki pages.
const FREQUENT_WIKI = {layer_height: 'quality_settings_layer_height', sparse_infill_density: 'strength_settings_infill#sparse-infill-density',
  wall_loops: 'strength_settings_walls#wall-loops', enable_support: 'support_settings_support'};
const UNIT = {fromInch: 25.4, toInch: 0.0393700787, fromMeter: 1000, toMeter: 0.001};   // Model.cpp:2006-2007
const GIZMOS = [['move', 'Move'], ['rotate', 'Rotate'], ['scale', 'Scale'], ['face', 'Lay on Face']];   // GLGizmoMove/Rotate/Scale/Flatten names
// The sides of the model's box, in the model's own coordinates (the phone's Lay on Face).
const FACES = [['bottom', 'Bottom', [0, 0, -1]], ['top', 'Top', [0, 0, 1]], ['front', 'Front', [0, -1, 0]], ['back', 'Back', [0, 1, 0]],
  ['left', 'Left', [-1, 0, 0]], ['right', 'Right', [1, 0, 0]]];
const LAYOUT_MSG = 'A 3MF project keeps the layout saved in it: turning, scaling, mirroring and Auto orient are for STL models in the twin.';
const TRANSFORM_ACTS = new Set(['mirrorX', 'mirrorY', 'mirrorZ', 'fitVolume', 'fromInch', 'toInch', 'fromMeter', 'toMeter']);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const fmt = n => (Math.abs(n) < 0.005 ? 0 : n).toFixed(2);   // ImGui "%.2f"
const r6 = x => Math.round(x * 1e6) / 1e6 || 0;
const up = x => Math.ceil(x * 1000 - 1e-6) / 1000;   // footprints round up to the micron (the twin stays on the safe side)
const r2 = x => Math.round(x * 100) / 100;   // spots on the plate: 0.01 mm
const ICON = {
  reset: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5.5A6.5 6.5 0 1 1 3.6 11" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5.6 1.8 5 5.8l4 .3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  zero: '<svg viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="10" cy="10" rx="4.5" ry="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
};

// ---------- 3x3 matrix math (row-major; pure, tests/unit-transform.mjs) ----------
export const I3 = () => [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function mul(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
export const diag = (x, y, z) => [x, 0, 0, 0, y, 0, 0, 0, z];
export const det = m => m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
export const transpose = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
export const apply = (m, v) => [0, 1, 2].map(i => m[i * 3] * v[0] + m[i * 3 + 1] * v[1] + m[i * 3 + 2] * v[2]);
export function inv(m) {
  const d = det(m), c = [
    m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
  return c.map(x => x / d);
}
// cos / sin with exact quarter turns, so a 90° turn gives an exact footprint.
function cs(deg) {
  const k = ((deg % 360) + 360) % 360;
  if (k === 0) return [1, 0]; if (k === 90) return [0, 1]; if (k === 180) return [-1, 0]; if (k === 270) return [0, -1];
  const a = deg * Math.PI / 180; return [Math.cos(a), Math.sin(a)];
}
// A turn about one world axis (Geometry.cpp:359-362 rotation_transform: Rz · Ry · Rx).
export function rot(axis, deg) {
  const [c, s] = cs(deg);
  return axis === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : axis === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1];
}
export const rotXYZ = ([x, y, z]) => mul(rot(2, z), mul(rot(1, y), rot(0, x)));
// Eigen 5.0.1 MatrixBase::eulerAngles(2, 1, 0) (EulerAngles.h:178-196, OrcaSlicer's Eigen), swapped to X, Y, Z as
// Transformation::get_rotation_by_quaternion does (Geometry.cpp:481-489). Degrees. R = Rz(z) · Ry(y) · Rx(x).
export function eulerOrca(R) {
  const m = (r, c) => R[r * 3 + c];
  let a0 = Math.atan2(m(1, 0), m(0, 0)), a1;
  const c2 = Math.hypot(m(2, 2), m(2, 1));
  if (a0 < 0) { a0 += Math.PI; a1 = Math.atan2(-m(2, 0), -c2); } else a1 = Math.atan2(-m(2, 0), c2);
  const s1 = Math.sin(a0), c1 = Math.cos(a0);
  const a2 = Math.atan2(s1 * m(0, 2) - c1 * m(1, 2), c1 * m(1, 1) - s1 * m(0, 1));
  return [a2, a1, a0].map(a => a * 180 / Math.PI);
}
// M = R · diag(d): rotation and scale with mirror. With a mirror (det < 0) OrcaSlicer flips the column whose flip leaves the
// rotation with the largest trace, the lowest axis on ties (Geometry.cpp:431-453, EPSILON 1e-4 from libslic3r.h:57).
export function decompose(M) {
  const n = [0, 1, 2].map(k => Math.hypot(M[k], M[3 + k], M[6 + k]));
  if (n.some(x => !(x > 0))) return null;
  let R = M.map((v, i) => v / n[i % 3]);
  const d = [...n];
  if (det(R) < 0) {
    let best = null;
    for (let a = 0; a < 3; a++) {
      const F = R.map((v, i) => (i % 3 === a ? -v : v)), tr = F[0] + F[4] + F[8];
      if (a === 0 || tr > best.tr + 1e-4) best = {F, tr, a};
    }
    R = best.F; d[best.a] = -d[best.a];
  }
  return {R, d};
}
// A stretched turned copy (scaled along world axes it is not lined up with) has columns that are no longer square to each other.
export function skewed(M) {
  const col = k => [M[k], M[3 + k], M[6 + k]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) {
    const a = col(i), b = col(j);
    if (Math.abs(dot(a, b)) > 1e-9 * Math.sqrt(dot(a, a) * dot(b, b))) return true;
  }
  return false;
}
export const isIdentity = M => M.every((v, i) => Math.abs(v - (i % 4 === 0 ? 1 : 0)) < 1e-12);
// Size along the world axes of a box of `size` (mm) turned and scaled by M: its bounding box.
export const aabb = (M, size) => [0, 1, 2].map(i => Math.abs(M[i * 3]) * size[0] + Math.abs(M[i * 3 + 1]) * size[1] + Math.abs(M[i * 3 + 2]) * size[2]);
// Eigen Quaternion::setFromTwoVectors (the turn about a × b), as a matrix.
function fromTwoVectors(a, b) {
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], ax = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const s = Math.sqrt((1 + c) * 2), w = s / 2, [x, y, z] = ax.map(v => v / s);
  return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y),
    2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x),
    2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
}
// LayOnFace.cpp:216-231 lay_on_face_rotation: the turn that puts the face with this normal (model coordinates) on the bed.
export function layFaceRotation(normal, M) {
  const t = apply(transpose(inv(M)), normal), l = Math.hypot(...t), tn = t.map(v => v / l);
  if (-tn[2] < -1 + 1e-9) return rot(0, 180);   // facing straight up: a half turn about X keeps the footprint
  return fromTwoVectors(tn, [0, 0, -1]);
}
// The world direction a model face points to (its normal turned by M⁻ᵀ).
export function faceDir(normal, M) { const t = apply(transpose(inv(M)), normal), l = Math.hypot(...t); return t.map(v => v / l); }
// LayOnFace.cpp:156-170 find_largest_plane on the model's box: biggest side; sides within 0.1% count as equal and the one
// facing most downward wins. sizes = the box's own sides after scaling (model coordinates).
export function largestFace(sizes, M) {
  const area = n => n[0] ? sizes[1] * sizes[2] : n[1] ? sizes[0] * sizes[2] : sizes[0] * sizes[1];
  const list = FACES.map(f => ({f, a: area(f[2])})).sort((p, q) => q.a - p.a);
  let best = null;
  for (const p of list) {
    if (p.a < list[0].a * (1 - 1e-3)) break;
    const down = -faceDir(p.f[2], M)[2];
    if (!best || down > best.down) best = {...p, down};
  }
  return best.f;
}
// The top view of a turned box: its outline (convex hull of the 8 corners, XY), for the plate drawing.
export function topOutline(M, size) {
  const pts = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) { const p = apply(M, [sx * size[0] / 2, sy * size[1] / 2, sz * size[2] / 2]); pts.push([p[0], p[1]]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const p of pts) { while (lo.length > 1 && cross(lo.at(-2), lo.at(-1), p) <= 1e-12) lo.pop(); lo.push(p); }
  for (const p of pts.reverse()) { while (hi.length > 1 && cross(hi.at(-2), hi.at(-1), p) <= 1e-12) hi.pop(); hi.push(p); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
// The job's entry for one copy: {rotate [x,y,z]°, scale [sx,sy,sz], mirror [bx,by,bz]}, or null when it is not turned at all.
export function jobEntry(M) {
  const dec = decompose(M); if (!dec) return null;
  const rotate = eulerOrca(dec.R).map(r6), scale = dec.d.map(v => r6(Math.abs(v))), mirror = dec.d.map(v => v < 0);
  if (rotate.every(v => !v) && scale.every(v => v === 1) && !mirror.some(Boolean)) return null;
  return {rotate, scale, mirror};
}

// opts: {host (#orcaSlice), prepareUi, settingsUi, getPrinter(), getType(), getModel(), getQty(), getSize() (model mm),
//        getPlan() (the plate's plan: where each copy is), getBackend(), refresh() (orca-slice update())}
export function createTransform(opts) {
  const per = new Map();   // printer id -> the object's transforms and own settings (kept with Prepare's snapshot)
  let KEYS = null, clip = null;   // OrcaSlicer's clipboard for Copy / Paste Process Settings (this session)
  const keysP = fetch(KEYS_URL).then(r => (r.ok ? r.json() : null)).then(k => { if (k) KEYS = {set: new Set(k.shown), frequent: k.frequent}; return KEYS; }).catch(() => null);
  let mover = null, tabs = null, body = null, api = null, gz = 'move', snap = null, snapFor = null, sheet = null;
  const printerId = () => opts.getPrinter()?.id || '';
  const keyOf = m => (m ? `${m.id}:${m.id === 'file' ? m.name : ''}` : null);
  const fresh = () => ({key: null, T: I3(), zr: [], u: 1, inch: false, meter: false, layFace: '', autoOrient: false, ov: {}, ranges: [], coord: 'world', uni: true});
  function state(id = printerId()) {
    let st = per.get(id);
    if (!st) per.set(id, st = fresh());
    if (id === printerId()) {   // another model: a new object, with OrcaSlicer's defaults
      const k = keyOf(opts.getModel());
      if (k && st.key !== k) { const keep = {autoOrient: st.autoOrient, coord: st.coord, uni: st.uni}; Object.assign(st, fresh(), keep, {key: k}); }
    }
    return st;
  }
  const ready = () => !!opts.getBackend?.()?.transforms;   // the cloud slicer's /printers says "transforms": true
  const model = () => opts.getModel();
  const editable = () => { const m = model(); return !!m && !m.layout && !!opts.getSize?.(); };
  const base = st => { const s = opts.getSize?.() || [40, 30, 6]; return s.map(v => v * st.u); };   // the model's box (after unit conversion)
  // Copies beyond the list take the last copy's turn (OrcaSlicer's add_instance copies the last instance); removed copies go.
  function fitCount(st) {
    const q = Math.max(1, opts.getQty?.() || 1);
    if (st.zr.length > q) st.zr.length = q;
    if (st.zr.length && st.zr.length < q) { const z = st.zr.at(-1); while (st.zr.length < q) st.zr.push(z); }
  }
  const zrOf = (st, i) => (st.zr.length ? st.zr[Math.min(i, st.zr.length - 1)] || 0 : 0);
  const fullZr = st => { const q = Math.max(1, opts.getQty?.() || 1); while (st.zr.length < q) st.zr.push(st.zr.at(-1) || 0); };
  const lin = (st, i) => mul(rot(2, zrOf(st, i)), st.T);   // the copy's turn and scale (no unit conversion)
  const mat = (st, i) => lin(st, i).map(v => v * st.u);    // and the unit conversion: what the slicer applies to the mesh
  const plain = (st, i) => st.u === 1 && isIdentity(st.T) && !(zrOf(st, i) % 360);

  // ---------- what Prepare's plan and drawing ask ----------
  function copySize(i, wd) {
    if (!editable()) return null;
    const st = state(); fitCount(st);
    if (plain(st, i)) return null;
    const s = opts.getSize(), b = aabb(mat(st, i), s);
    return [up(b[0]), up(b[1])];
  }
  function height(size) {
    if (!editable() || !size) return size?.[2] ?? 0;
    const st = state(); return plain(st, 0) ? size[2] : up(aabb(mat(st, 0), size)[2]);
  }
  function simSize(size) {
    if (!editable() || !size) return null;
    const st = state(); if (plain(st, 0)) return null;
    return aabb(mat(st, 0), size).map(up);
  }
  // The turned box's top view inside its footprint, so a turn shows on the plate drawing.
  function drawCopy(c, i, g) {
    if (!editable()) return;
    const st = state(); if (plain(st, i)) return;
    const s = opts.getSize(), M = mat(st, i), out = topOutline(M, s), b = aabb(M, s);
    const area = Math.abs(out.reduce((a, p, k) => { const q = out[(k + 1) % out.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
    if (area >= b[0] * b[1] * 0.995) return;   // lined up with the plate: the footprint already shows it
    c.save(); c.setLineDash([]); c.lineWidth = 1.5 * g.dpr; c.strokeStyle = g.bad ? '#8f1c22' : g.off ? '#5f6b6c' : g.sel ? '#8a4b00' : '#00695c';
    c.beginPath();
    out.forEach(([x, y], k) => { const X = (g.cx + x) * g.s, Y = g.H - (g.cy + y) * g.s; if (k) c.lineTo(X, Y); else c.moveTo(X, Y); });
    c.closePath(); c.stroke(); c.restore();
  }

  // ---------- doing things ----------
  function changed(note = '') {
    opts.refresh();
    const t = [note, ready() || keeps() ? '' : SLICER_NEXT].filter(Boolean).join(' ');   // an open panel shows the note itself
    if (t) api?.toast(t);
    paint();
  }
  // A turn about a world axis on copy i. A turn about Z turns that copy only; any other turn turns every copy the same way
  // in its own frame (Selection.cpp:3085-3092: new_j = old_j · old_i⁻¹ · new_i).
  function rotateWorld(axis, deg, i) {
    if (!deg || !Number.isFinite(deg)) return;
    const st = state(); fullZr(st);
    if (axis === 2) st.zr[i] = (st.zr[i] || 0) + deg;
    else { const z = st.zr[i] || 0; st.T = mul(mul(rot(2, -z), mul(rot(axis, deg), rot(2, z))), st.T); }
    st.layFace = '';
    changed();
  }
  function leftOnCopy(st, i, Q) { const z = zrOf(st, i); return mul(mul(rot(2, -z), mul(Q, rot(2, z))), st.T); }
  function absAngles(st, i) { const d = decompose(lin(st, i)); return d ? eulerOrca(d.R).map(v => (Math.abs(v) < 0.001 ? 0 : v)) : [0, 0, 0]; }   // delete_negative_sign
  function resetAbs(i) {   // Reset current rotation to real zeros: scale and mirror stay; every copy's turn goes (SyncRotationType::RESET)
    const st = state(), d = decompose(lin(st, i)); if (!d) return;
    st.T = diag(...d.d); st.zr = []; st.layFace = ''; changed();
  }
  function resetRel() { const st = state(); if (!snap) return; st.T = [...snap.T]; st.zr = [...snap.zr]; st.layFace = snap.layFace; changed(); }
  // Scale panel. World: sizes along the plate's axes, scale = size / the same copy unscaled; Object: the model's own axes.
  function scaleInfo(st, i) {
    const b = base(st), dec = decompose(st.T);
    if (st.coord === 'object') { const d = dec.d.map(Math.abs); return {scale: d.map(v => v * 100), size: b.map((v, k) => v * d[k])}; }
    const w = aabb(lin(st, i), b), un = aabb(mul(rot(2, zrOf(st, i)), dec.R), b);
    return {scale: w.map((v, k) => v / un[k] * 100), size: w};
  }
  function scaleSet(kind, axis, value, i) {
    const st = state(), info = scaleInfo(st, i);
    const cur = kind === 'scale' ? info.scale[axis] : info.size[axis];
    if (!(value > 0) || Math.abs(value - cur) < 1e-9) return false;   // change_scale_value / change_size_value ignore 0 or less
    let r = value / cur;
    const lim = k => MAX_NUM / info.size[k];   // limit_scaling_ratio: no side over 9999.99 mm
    if (st.uni) {
      r = Math.min(r, ...[0, 1, 2].map(lim));
      st.T = st.T.map(v => v * r);
    } else {
      r = Math.min(r, lim(axis));
      const f = [1, 1, 1]; f[axis] = r;
      if (st.coord === 'object') st.T = mul(st.T, diag(...f));
      else {
        const T = leftOnCopy(st, i, diag(...f));
        if (skewed(T)) { api?.toast('Stretching a turned copy along the plate\'s axes is coming soon in the twin. Use Object, or Uniform scale.'); paint(true); return false; }
        st.T = T;
      }
    }
    changed(); return true;
  }
  function resetScale() { const st = state(), d = decompose(st.T); if (!d) return; st.T = mul(d.R, diag(...d.d.map(Math.sign))); changed(); }
  // Mirror along a plate axis (Selection::mirror: a scale of -1 in world axes). The whole object: every copy flips in place.
  function mirror(axis, inst) {
    const st = state(), D = diag(...[0, 1, 2].map(k => (k === axis ? -1 : 1)));
    fullZr(st);
    if (inst == null) {
      st.T = mul(D, st.T); if (axis !== 2) st.zr = st.zr.map(z => -z);
      // The object row selects every copy and OrcaSlicer mirrors them as one piece (GLCanvas3D::mirror_selection: world,
      // relative, joint): copies placed by hand swap sides about the middle of the group.
      const pst = opts.prepareUi.state(), all = opts.getPlan?.()?.all || [];
      if (axis !== 2 && pst.manual && all.length > 1) {
        const s0 = opts.getSize(), half = i => aabb(mat(st, i), s0)[axis] / 2;
        const lo = Math.min(...all.map((c, i) => c[axis] - half(i))), hi = Math.max(...all.map((c, i) => c[axis] + half(i)));
        pst.manual = pst.manual.map(c => { const n = [...c]; n[axis] = r2(lo + hi - c[axis]); return n; });
      }
    } else st.T = leftOnCopy(st, inst, D);
    changed(`Mirrored along the ${'XYZ'[axis]} axis.`);
  }
  function layFace(normal, i, largest = false) {
    const st = state(), Q = layFaceRotation(normal, mat(st, i));
    st.T = leftOnCopy(st, i, Q);
    st.layFace = largest ? 'largest' : '';
    changed(largest ? 'OrcaSlicer finds the model\'s own largest flat face when it slices.' : '');
  }
  function currentFace(st, i) {
    const M = mat(st, i);
    return FACES.find(f => faceDir(f[2], M)[2] < -1 + 1e-6)?.[0] || '';
  }
  // Selection::scale_to_fit_print_volume (Selection.cpp:1489-1540): one uniform scale so the selection fills the build volume
  // (0.02 mm spare), then it goes to the middle of the plate. The object row selects every copy: they scale as one piece.
  function fitVolume(inst) {
    const st = state(), t = opts.getType?.(); if (!t) return '';
    const s0 = opts.getSize(), all = opts.getPlan?.()?.all || [], pst = opts.prepareUi.state();
    const idx = inst != null ? [inst] : all.length ? all.map((_, i) => i) : [0];
    const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    let top = 0;
    for (const i of idx) {
      const b = aabb(mat(st, i), s0), c = all[i] || [t.bed[0] / 2, t.bed[1] / 2];
      for (const k of [0, 1]) { lo[k] = Math.min(lo[k], c[k] - b[k] / 2); hi[k] = Math.max(hi[k], c[k] + b[k] / 2); }
      top = Math.max(top, b[2]);
    }
    const box = [hi[0] - lo[0] + 0.02, hi[1] - lo[1] + 0.02, top + 0.02];
    const s = Math.min(t.bed[0] / box[0], t.bed[1] / box[1], t.maxZ / box[2]);
    if (!(s > 0) || Math.abs(s - 1) < 1e-9) return 'It already fills the build volume.';
    st.T = st.T.map(v => v * s);
    if (all.length > 1 || pst.manual) {   // the copies' spots scale about the selection's middle, which goes to the plate's middle
      const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], m = pst.manual || all.map(c => [...c]);
      for (const i of idx) if (m[i]) m[i] = [r2(t.bed[0] / 2 + (all[i][0] - mid[0]) * s), r2(t.bed[1] / 2 + (all[i][1] - mid[1]) * s)];
      pst.manual = m;
    }
    changed();
    return `Scaled to ${fmt(s * 100)}% to fit the build volume.`;
  }
  function convert(a) {
    const st = state();
    st.u *= UNIT[a]; if (Math.abs(st.u - 1) < 1e-6) st.u = 1;
    if (a === 'fromInch' || a === 'toInch') st.inch = a === 'fromInch';
    else st.meter = a === 'fromMeter';
    changed();
  }
  function orient(toastFn) {
    const m = model(); if (!opts.getType?.() || !m) { toastFn?.('Pick a model first.'); return 'Pick a model first.'; }
    if (!editable()) { toastFn?.(LAYOUT_MSG); return LAYOUT_MSG; }
    const st = state(); st.autoOrient = !st.autoOrient;
    opts.refresh(); paint();
    const msg = st.autoOrient ? 'Auto orient: the cloud OrcaSlicer turns each copy onto the side it prints best on when it slices, and arranges the plate. The drawing shows the copies as they are now.' : 'Auto orient is off.';
    toastFn?.(st.autoOrient && !ready() ? `${msg} ${SLICER_NEXT}` : msg);
    return msg;
  }
  function paintOrient(b) {
    if (!b) return;
    const on = !!(model() && state().autoOrient);
    b.setAttribute('aria-pressed', String(on)); b.disabled = !opts.getType?.() || !model();
  }

  // ---------- the object menu (orca-prepare.mjs asks) ----------
  function hides(a) {
    if (!/^(from|to)(Inch|Meter)$/.test(a || '')) return false;
    const st = state();   // GUI_Factories.cpp:1296-1352: each item shows only when it can be used
    return a === 'fromInch' ? st.inch : a === 'toInch' ? !st.inch : a === 'fromMeter' ? st.meter : !st.meter;
  }
  const dims = a => (a === 'pasteProc' && !clip);
  function menu(a, inst, ui) {
    const m = model(), st = state();
    if (a === 'orient') { const msg = orient(); ui.render(); return ui.say(msg + (m && editable() && state().autoOrient && !ready() ? ' ' + SLICER_NEXT : '')); }
    if (!m) return ui.say('Pick a model first.');
    if (TRANSFORM_ACTS.has(a) && !editable()) return ui.say(LAYOUT_MSG);
    const done = msg => { ui.render(); ui.say([msg, ready() ? '' : SLICER_NEXT].filter(Boolean).join(' ')); };
    switch (a) {
      case 'mirrorX': case 'mirrorY': case 'mirrorZ': mirror('XYZ'.indexOf(a.at(-1)), inst); return done(`Mirrored along the ${a.at(-1)} axis.`);
      case 'fitVolume': return done(fitVolume(inst));
      case 'fromInch': case 'toInch': case 'fromMeter': case 'toMeter': convert(a);
        return done({fromInch: 'Converted from inches (× 25.4).', toInch: 'Restored to inches.', fromMeter: 'Converted from meters (× 1000).', toMeter: 'Restored to meters.'}[a]);
      case 'editProc': ui.close(); return void opts.settingsUi.open('process', null, 'object');
      case 'copyProc': { clip = {...st.ov}; const n = Object.keys(clip).length; ui.render(); return ui.say(n ? `Copied ${n} setting${n > 1 ? 's' : ''} of this object.` : 'Copied: this object has no settings of its own yet.'); }
      case 'pasteProc': {
        if (!clip) return ui.say('Copy Process Settings first.');
        for (const k of Object.keys(st.ov)) delete st.ov[k];
        Object.assign(st.ov, clip); opts.refresh(); const n = Object.keys(clip).length;
        return done(n ? `Pasted ${n} setting${n > 1 ? 's' : ''} onto this object.` : 'Pasted: this object now has no settings of its own.');
      }
      case 'ranges': ui.close(); return void openRanges();
    }
  }

  // ---------- the Move / Rotate / Scale / Lay on Face panel (orca-prepare.mjs's Move panel) ----------
  function mount(el, a) {
    if (mover === el) return;
    mover = el; api = a;
    tabs = document.createElement('div'); tabs.className = 'oxf-gz'; tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Object operations');
    tabs.innerHTML = GIZMOS.map(([k, l]) => `<button type="button" role="tab" data-gz="${k}" aria-selected="${k === 'move'}">${l}</button>`).join('')
      + '<button type="button" class="opr-mbtn opr-go oxf-done" data-xdone hidden>Done</button>';
    const mn = mover.querySelector('.opr-mnote');
    if (mn) mn.after(tabs); else mover.prepend(tabs);
    body = document.createElement('div'); body.className = 'oxf'; body.hidden = true; mover.append(body);
    mover.dataset.gz = 'move';
    tabs.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.xdone != null) return api.done();
      if (b.dataset.gz) setGizmo(b.dataset.gz);
    });
    body.addEventListener('click', onBody);
    body.addEventListener('change', onBodyChange);
    body.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
  }
  function setGizmo(k) {
    if (!mover) return;
    gz = k; mover.dataset.gz = k;
    for (const b of tabs.querySelectorAll('[data-gz]')) b.setAttribute('aria-selected', String(b.dataset.gz === k));
    tabs.querySelector('[data-xdone]').hidden = k === 'move';
    body.hidden = k === 'move'; body.dataset.for = '';
    if (k === 'rotate') takeSnap();
    paint(); api.relayout();
  }
  function takeSnap() { const st = state(), i = api?.sel(); snap = {T: [...st.T], zr: [...st.zr], layFace: st.layFace}; snapFor = i; }
  function fill(i) {   // the selected copy changed, moved or was redrawn
    if (!mover || gz === 'move') return;
    if (gz === 'rotate' && snapFor !== i) takeSnap();
    paint();
  }
  const keeps = () => !!mover && !mover.hidden && gz !== 'move';   // Rotate / Scale / Lay on Face open: the copy stays selected
  function closed() { if (mover && gz !== 'move') { gz = 'move'; mover.dataset.gz = 'move'; for (const b of tabs.querySelectorAll('[data-gz]')) b.setAttribute('aria-selected', String(b.dataset.gz === 'move')); tabs.querySelector('[data-xdone]').hidden = true; body.hidden = true; } snap = null; snapFor = null; }
  const inp = (x, k, v, label) => `<label><i>${'XYZ'[k]}</i><input data-x="${x}" data-k="${k}" inputmode="decimal" autocomplete="off" value="${fmt(v)}" aria-label="${label} ${'XYZ'[k]}"></label>`;
  const noteText = st => (st.autoOrient && gz !== 'scale' ? 'Auto orient is on: OrcaSlicer picks the side each copy rests on when it slices.' : ready() ? '' : SLICER_NEXT);
  function noteHtml(st) { const t = noteText(st); return `<p class="oxf-note"${t ? '' : ' hidden'}>${esc(t)}</p>`; }
  function bodyHtml(st, i) {
    if (gz === 'rotate') return `
      <div class="oxf-row"><span class="oxf-lb">Relative</span>${[0, 1, 2].map(k => inp('rel', k, 0, 'Relative rotation, degrees,')).join('')}<i class="oxf-u">°</i>
        <button type="button" class="oxf-rs" data-xreset="rel" title="Reset current rotation to the value when open the rotation tool." aria-label="Reset current rotation to the value when open the rotation tool.">${ICON.reset}</button></div>
      <div class="oxf-row"><span class="oxf-lb">Absolute</span>${absAngles(st, i).map((v, k) => inp('abs', k, v, 'Absolute rotation, degrees,')).join('')}<i class="oxf-u">°</i>
        <button type="button" class="oxf-rs" data-xreset="abs" title="Reset current rotation to real zeros." aria-label="Reset current rotation to real zeros.">${ICON.zero}</button></div>
      <div class="oxf-row"><span class="oxf-world" title="Coordinate system used for transform actions.">World</span>
        <button type="button" class="oxf-b" data-turn="45" title="Rotate selection 45 degrees counterclockwise" aria-label="Rotate selection 45 degrees counterclockwise">↺ 45°</button>
        <button type="button" class="oxf-b" data-turn="-45" title="Rotate selection 45 degrees clockwise" aria-label="Rotate selection 45 degrees clockwise">↻ 45°</button></div>${noteHtml(st)}`;
    if (gz === 'scale') { const si = scaleInfo(st, i); return `
      <div class="oxf-row"><select data-xc aria-label="Coordinate system used for transform actions." title="Coordinate system used for transform actions."><option value="world"${st.coord === 'world' ? ' selected' : ''}>World</option><option value="object"${st.coord === 'object' ? ' selected' : ''}>Object</option></select>
        <label class="oxf-cb"><input type="checkbox" data-xu${st.uni ? ' checked' : ''}><span>Uniform scale</span></label></div>
      <div class="oxf-row"><span class="oxf-lb">Scale</span>${si.scale.map((v, k) => inp('scale', k, v, 'Scale, percent,')).join('')}<i class="oxf-u">%</i>
        <button type="button" class="oxf-rs" data-xreset="scale" aria-label="Reset scale" title="Reset scale">${ICON.reset}</button></div>
      <div class="oxf-row"><span class="oxf-lb">Size</span>${si.size.map((v, k) => inp('size', k, v, 'Size, mm,')).join('')}<i class="oxf-u">mm</i><span class="oxf-rs-sp"></span></div>${noteHtml(st)}`; }
    if (gz === 'face') return `
      <div class="oxf-faces" role="group" aria-label="Lay on Face">${FACES.map(([k, l]) => `<button type="button" class="oxf-b" data-face="${k}" aria-pressed="false">${l}</button>`).join('')}
        <button type="button" class="oxf-b oxf-big" data-face="largest" aria-pressed="false">Largest flat face</button></div>
      <p class="oxf-cap">Tap the side of the model to put on the plate.</p>${noteHtml(st)}`;
    return '';
  }
  // Values change in place, so a field being typed in keeps its text.
  function paint(force = false) {
    if (!mover || mover.hidden || gz === 'move' || !body) return;
    const i = api?.sel(); if (i == null) return;
    const st = state(), key = `${gz}:${i}`;
    if (body.dataset.for !== key || force) { body.innerHTML = bodyHtml(st, i); body.dataset.for = key; }
    const set = (x, vals) => vals.forEach((v, k) => { const el = body.querySelector(`[data-x="${x}"][data-k="${k}"]`); if (el && document.activeElement !== el) el.value = fmt(v); });
    if (gz === 'rotate') {
      set('rel', [0, 0, 0]); const abs = absAngles(st, i); set('abs', abs);
      const rel = body.querySelector('[data-xreset=rel]'), ab = body.querySelector('[data-xreset=abs]');
      if (rel) rel.disabled = !snap || (isSame(snap.T, st.T) && sameZr(snap, st));
      if (ab) ab.disabled = abs.every(v => !v);
    } else if (gz === 'scale') {
      const si = scaleInfo(st, i); set('scale', si.scale); set('size', si.size);
      const rs = body.querySelector('[data-xreset=scale]'); if (rs) rs.disabled = decompose(st.T).d.every(v => Math.abs(Math.abs(v) - 1) < 1e-9);   // shown when a scale is not 100%
    } else if (gz === 'face') {
      const cur = currentFace(st, i);
      for (const b of body.querySelectorAll('[data-face]')) b.setAttribute('aria-pressed', String(b.dataset.face === 'largest' ? st.layFace === 'largest' : b.dataset.face === cur && st.layFace !== 'largest'));
    }
    const n = body.querySelector('.oxf-note'), nt = noteText(st);
    if (n) { n.textContent = nt; n.hidden = !nt; }
  }
  const isSame = (a, b) => a.every((v, k) => Math.abs(v - b[k]) < 1e-12);
  const sameZr = (a, b) => [...Array(Math.max(1, opts.getQty?.() || 1)).keys()].every(j => !((zrOf(a, j) - zrOf(b, j)) % 360));
  function onBody(e) {
    const b = e.target.closest('button'); if (!b) return;
    const i = api?.sel(); if (i == null) return;
    if (b.dataset.turn) return rotateWorld(2, Number(b.dataset.turn), i);
    if (b.dataset.xreset === 'rel') return resetRel();
    if (b.dataset.xreset === 'abs') return resetAbs(i);
    if (b.dataset.xreset === 'scale') return resetScale();
    if (b.dataset.face) {
      const st = state();
      if (b.dataset.face === 'largest') { const sz = base(st).map((v, k) => v * Math.abs(decompose(st.T).d[k])); return layFace(largestFace(sz, mat(st, i))[2], i, true); }
      return layFace(FACES.find(f => f[0] === b.dataset.face)[2], i);
    }
  }
  function onBodyChange(e) {
    const t = e.target, st = state(), i = api?.sel(); if (i == null) return;
    if (t.matches('[data-xc]')) { st.coord = t.value === 'object' ? 'object' : 'world'; opts.refresh(); return paint(true); }   // kept with the plate (remember)
    if (t.matches('[data-xu]')) { st.uni = t.checked; opts.refresh(); return paint(true); }
    const x = t.dataset.x, k = Number(t.dataset.k); if (!x) return;
    const v = Number(String(t.value).replace(',', '.'));
    if (!Number.isFinite(v)) return paint(true);
    if (x === 'rel') { t.value = fmt(0); return rotateWorld(k, v, i); }   // one-shot: the field goes back to 0 (update_settings_value)
    if (x === 'abs') { const cur = absAngles(st, i)[k]; if (Math.abs(v - cur) < 1e-9) return paint(true); return rotateWorld(k, v - cur, i); }
    if (!scaleSet(x, k, v, i)) paint(true);
  }

  // ---------- Height Range Modifier (OrcaSlicer's layer ranges editor) ----------
  async function defaultLayerHeight() {   // GUI_ObjectList.cpp:3609-3622: the object's own layer height, else the edited process's
    const st = state(); if (st.ov.layer_height != null) return String(st.ov.layer_height);
    const g = opts.settingsUi?.state?.()?.ov?.process?.layer_height; if (g != null) return String(g);
    try { const r = await opts.settingsUi.resolve('process'); const v = r?.base?.layer_height; return String(Array.isArray(v) ? v[0] : v ?? '0.2'); } catch { return '0.2'; }
  }
  async function openRanges() {
    const st = state();
    if (!st.ranges.length) st.ranges.push({min: 0, max: 2, lh: await defaultLayerHeight()});   // layers_editing: the first range is 0-2 mm
    const pane = opts.host.querySelector('.os-pane[data-pane=prepare]') || opts.host;
    if (!sheet) {
      sheet = document.createElement('div'); sheet.className = 'opr oxf-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Height ranges');
      sheet.addEventListener('click', e => { e.stopPropagation(); void onRanges(e); });
      sheet.addEventListener('input', e => e.stopPropagation());
      sheet.addEventListener('change', e => { e.stopPropagation(); onRangeInput(e); });
      sheet.addEventListener('keydown', e => { if (e.key === 'Escape') closeRanges(); if (e.key === 'Enter' && e.target.matches('input')) e.target.blur(); });
      let lastH = 0;
      new ResizeObserver(() => { const h = sheet.clientHeight; if (h && h !== lastH) { lastH = h; fitSheet(); } }).observe(sheet);
    }
    pane.append(sheet); sheet.hidden = false; sheet.dataset.kind = 'ranges';
    renderRanges(); opts.refresh();
    sheet.querySelector('[data-rclose]')?.focus();
  }
  function closeRanges() { if (sheet) { sheet.hidden = true; sheet.innerHTML = ''; } }
  function renderRanges(msg = '') {
    const st = state();
    const rows = st.ranges.map((r, k) => `<div class="oxf-rg" data-r="${k}">
        <div class="opr-row oxf-rr"><span class="oxf-ri">Range</span><input data-rmin value="${fmt(r.min)}" inputmode="decimal" autocomplete="off" aria-label="Range ${k + 1} from, mm"><span>–</span>
          <input data-rmax value="${fmt(r.max)}" inputmode="decimal" autocomplete="off" aria-label="Range ${k + 1} to, mm"><i>mm</i>
          <button type="button" class="oxf-rb" data-rdel="${k}" title="Remove height range" aria-label="Remove height range">−</button><button type="button" class="oxf-rb" data-radd="${k}" title="Add height range" aria-label="Add height range">+</button></div>
        <div class="opr-row oxf-rl"><label for="oxf-lh${k}">Layer height</label><input id="oxf-lh${k}" data-rlh value="${esc(r.lh)}" inputmode="decimal" autocomplete="off"><i>mm</i></div></div>`).join('');
    sheet.innerHTML = `<div class="opr-top"><button type="button" class="opr-x" data-rclose aria-label="Close">‹ Done</button><b>Height ranges</b><span class="opr-sp"></span></div>
      <div class="opr-body">${rows || '<div class="opr-empty">No height ranges. <button type="button" class="opr-btn ghost oxf-add1" data-radd="-1">Add height range</button></div>'}
        <p class="opr-note">Settings for height range: the twin sets the layer height of each range here; its other settings are coming soon.</p>
        ${ready() ? '' : `<p class="opr-note">${SLICER_NEXT}</p>`}</div>
      <div class="opr-say" role="status">${esc(msg)}</div>`;
    fitSheet();
  }
  function fitSheet() {
    const b = sheet?.querySelector('.opr-body'); if (!b || sheet.hidden) return;
    delete sheet.dataset.scroll;
    for (const level of [0, 1, 2, 3]) { if (level) sheet.dataset.fit = level; else delete sheet.dataset.fit; if (b.scrollHeight <= b.clientHeight + 1) return; }
    delete sheet.dataset.fit; sheet.dataset.scroll = '';
  }
  async function onRanges(e) {
    const b = e.target.closest('button'); if (!b) return;
    const st = state();
    if (b.dataset.rclose != null) { closeRanges(); return; }
    if (b.dataset.rdel != null) { st.ranges.splice(Number(b.dataset.rdel), 1); opts.refresh(); return renderRanges(st.ranges.length ? '' : 'Height range removed.'); }
    if (b.dataset.radd != null) {   // add_layer_range_after_current (GUI_ObjectList.cpp:4800-4829)
      if (st.ranges.length >= 50) return renderRanges('The cloud slicer takes up to 50 height ranges.');
      const k = Number(b.dataset.radd), cur = st.ranges[k], next = st.ranges[k + 1], lh = await defaultLayerHeight();
      if (!cur) st.ranges.push({min: 0, max: 2, lh});
      else if (!next) st.ranges.splice(k + 1, 0, {min: cur.max, max: cur.max + 2, lh});
      else if (cur.max < next.min) st.ranges.splice(k + 1, 0, {min: cur.max, max: next.min, lh});
      else if (next.max - next.min >= 0.2) { const mid = Math.round((next.min + next.max) / 2 * 100) / 100; st.ranges.splice(k + 2, 0, {min: mid, max: next.max, lh}); next.max = mid; }
      else return renderRanges('There is no room for another height range here.');
      opts.refresh(); return renderRanges();
    }
  }
  function onRangeInput(e) {
    const t = e.target, row = t.closest('[data-r]'); if (!row) return;
    const st = state(), k = Number(row.dataset.r), r = st.ranges[k]; if (!r) return;
    const v = Number(String(t.value).replace(',', '.'));
    if (!Number.isFinite(v)) return renderRanges('Invalid numeric.');   // GUI_ObjectLayers.cpp:469
    if (t.matches('[data-rlh]')) {
      if (!(v > 0)) return renderRanges('Layer height: type a number above 0.');
      r.lh = String(v); opts.refresh(); return renderRanges();
    }
    const nr = {...r, [t.matches('[data-rmin]') ? 'min' : 'max']: Math.round(v * 100) / 100};
    if (nr.min < 0) return renderRanges('A range starts at 0 mm or higher.');
    if (nr.max > MAX_NUM) return renderRanges(`A range ends at ${MAX_NUM} mm or lower.`);
    if (!(nr.max > nr.min)) return renderRanges('The end of a range is above its start.');
    if (st.ranges.some((o, j) => j !== k && nr.min < o.max && o.min < nr.max)) return renderRanges('Height ranges can\'t overlap.');
    st.ranges[k] = nr; st.ranges.sort((a, b) => a.min - b.min);
    opts.refresh(); renderRanges();
  }

  // ---------- Global / Objects in the Process settings (orca-settings.mjs asks) ----------
  async function objectScope() {
    await keysP;
    const m = model(); if (!m || !KEYS) return null;
    const st = state(), name = opts.prepareUi?.state?.()?.objName || m.name || 'Object';
    return {name, ov: st.ov, keys: KEYS.set, frequent: KEYS.frequent.map(k => [k, FREQUENT_WIKI[k] || '']), applies: () => ready(),
      note: 'Settings here are for this object only; everything else uses the Global settings.'};
  }

  // ---------- the job ----------
  // Sent only when the cloud slicer says it applies them ("transforms": true) and only what is used, so a plain job is unchanged.
  function jobFields(id, base0 = {}) {
    if (!ready()) return base0;
    const st = per.get(id), m = model(); if (!st || !m || st.key !== keyOf(m)) return base0;
    const add = {};
    if (editable()) {
      fitCount(st);
      const pst = opts.prepareUi.state(id), n = Math.max(1, opts.getQty?.() || 1);
      const idx = [...Array(n).keys()].filter(i => pst.printable[i] !== false);
      const list = idx.map(i => jobEntry(mat(st, i)));
      if (list.some(Boolean)) {
        const full = list.map(e => e || {rotate: [0, 0, 0], scale: [1, 1, 1], mirror: [false, false, false]});
        add.transforms = full.every(e => JSON.stringify(e) === JSON.stringify(full[0])) ? [full[0]] : full;
      }
      if (st.layFace === 'largest') add.layFace = 'largest';
      const ar = opts.prepareUi.arrangeOptions;
      if (ar?.alignY && !ar.rotate && !pst.manual) { add.alignToY = true; add.centers = []; }   // OrcaSlicer arranges, lining copies up with Y
      // Kit 2C: off goes too once Gabe has set Align to Y axis himself, or Auto rotate is on (OrcaSlicer turns Align off
      // then, GLCanvas3D.cpp:6870-6878). With nothing sent, OrcaSlicer's command line lines copies up on i3 printers like
      // the A1 when it arranges (OrcaSlicer.cpp:1631-1634, 5533-5536, 6005-6008). Planned spots stay planned spots.
      else if (!pst.manual && (ar?.rotate || ar?.alignYSet)) add.alignToY = false;
      if (st.autoOrient) { add.autoOrient = true; add.centers = []; }   // OrcaSlicer turns and arranges the copies
    }
    if (Object.keys(st.ov).length) add.objectSettings = {...st.ov};
    if (st.ranges.length) add.heightRanges = st.ranges.map(r => ({minZ: r.min, maxZ: r.max, settings: {layer_height: r.lh}}));
    return Object.keys(add).length ? {...base0, ...add} : base0;
  }
  // ---------- kept with the printer's other Prepare choices (orca-slice.mjs snapshot) ----------
  function saved(id) {
    const st = per.get(id); if (!st) return null;
    const used = !isIdentity(st.T) || st.zr.some(z => z % 360) || st.u !== 1 || st.layFace || st.autoOrient || Object.keys(st.ov).length || st.ranges.length || st.coord !== 'world' || !st.uni;
    return used ? JSON.parse(JSON.stringify({v: 1, ...st})) : null;
  }
  function restore(id, d) {
    if (!d || typeof d !== 'object') { per.delete(id); return; }
    const st = fresh(), num = v => typeof v === 'number' && Number.isFinite(v);
    st.key = typeof d.key === 'string' ? d.key : null;
    if (Array.isArray(d.T) && d.T.length === 9 && d.T.every(num) && Math.abs(det(d.T)) > 1e-12 && !skewed(d.T)) st.T = [...d.T];
    st.zr = Array.isArray(d.zr) ? d.zr.filter(num).slice(0, 1000) : [];
    st.u = num(d.u) && d.u > 0 ? d.u : 1; st.inch = !!d.inch; st.meter = !!d.meter;
    st.layFace = d.layFace === 'largest' ? 'largest' : ''; st.autoOrient = !!d.autoOrient;
    st.ov = d.ov && typeof d.ov === 'object' ? Object.fromEntries(Object.entries(d.ov).filter(([, v]) => typeof v === 'string' || typeof v === 'number' || Array.isArray(v))) : {};
    st.ranges = Array.isArray(d.ranges) ? d.ranges.filter(r => r && num(r.min) && num(r.max) && r.max > r.min && r.min >= 0).map(r => ({min: r.min, max: r.max, lh: String(r.lh ?? '0.2')})).slice(0, 50) : [];
    st.coord = d.coord === 'object' ? 'object' : 'world'; st.uni = d.uni !== false;
    per.set(id, st);
  }
  // Object list › Delete on one copy (orca-prepare.mjs): its own turn goes with it.
  function removed(i) { const st = state(); if (st.zr.length > i) st.zr.splice(i, 1); }
  function reset(id) { per.delete(id); hide(); }
  function hide() { closeRanges(); }
  return {copySize, height, simSize, drawCopy, mount, fill, closed, keeps, removed, hides, dims, menu, orient, paintOrient, ready, objectScope, jobFields,
    saved, restore, reset, hide, state, get gizmo() { return gz; }, setGizmo, openRanges};
}

export const TRANSFORM_CSS = `
#orcaSlice .oxf-gz{display:flex;align-items:center;gap:4px;min-width:0}
#orcaSlice .oxf-gz [role=tab]{flex:none;height:30px;padding:0 8px;border:1px solid #c9d1d2;border-radius:15px;background:#fff;color:#303a3c;font:600 13px/1 system-ui,sans-serif;cursor:pointer;white-space:nowrap}
#orcaSlice .oxf-gz [aria-selected=true]{background:#009688;border-color:#009688;color:#fff}
#orcaSlice .oxf-gz .oxf-done{margin-left:auto;height:30px;padding:0 12px}
#orcaSlice .oxf-gz .oxf-done[hidden]{display:none}
#orcaSlice .opr-move[data-gz]:not([data-gz=move]) > .opr-mrow{display:none}
#orcaSlice .opr-move .oxf-gz ~ .opr-mrow > b{display:none}
#orcaSlice .oxf{display:flex;flex-direction:column;gap:6px;min-width:0}
#orcaSlice .oxf[hidden]{display:none}
#orcaSlice .oxf-row{display:flex;align-items:center;gap:4px;min-width:0}
#orcaSlice .oxf-lb{flex:none;width:54px;font-size:12px;color:#5f6b6c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .oxf-row > label:not(.oxf-cb){flex:1 1 0;min-width:0;display:flex;align-items:center;gap:2px}
#orcaSlice .oxf-row label i{font-style:normal;font-size:12px;color:#5f6b6c}
#orcaSlice .oxf-row input[data-x]{flex:1;min-width:0;width:100%;height:34px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 4px;text-align:right;font-variant-numeric:tabular-nums;background:#fff;color:inherit}
#orcaSlice .oxf-u{flex:none;width:20px;font-style:normal;font-size:12px;color:#5f6b6c}
#orcaSlice .oxf-rs{flex:none;display:grid;place-items:center;width:32px;height:34px;padding:0;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#00796b;cursor:pointer}
#orcaSlice .oxf-rs svg{width:17px;height:17px}
#orcaSlice .oxf-rs:disabled{visibility:hidden}
#orcaSlice .oxf-rs-sp{flex:none;width:32px}
#orcaSlice .oxf-world{flex:none;font-size:12px;color:#5f6b6c;margin-right:4px}
#orcaSlice .oxf-b{flex:none;height:34px;padding:0 10px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;font:600 13px system-ui,sans-serif;cursor:pointer}
#orcaSlice .oxf-b[aria-pressed=true]{background:#e8f5f3;border-color:#009688;color:#00695c}
#orcaSlice .oxf-row select{flex:none;height:34px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 4px;background:#fff;color:inherit}
#orcaSlice .oxf-cb{display:flex;align-items:center;gap:6px;font-size:13px;margin-left:6px}
#orcaSlice .oxf-cb input{width:20px;height:20px;margin:0;accent-color:#009688}
#orcaSlice .oxf-faces{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}
#orcaSlice .oxf-faces .oxf-b{padding:0 4px;min-width:0}
#orcaSlice .oxf-faces .oxf-big{grid-column:span 2}
#orcaSlice .oxf-cap{margin:0;font-size:12px;color:#5f6b6c}
#orcaSlice .oxf-note{margin:0;font-size:12px;line-height:1.25;color:#8a6d00}
#orcaSlice .oxf-note[hidden]{display:none}
#orcaSlice .opr-tools [data-opr=orient][aria-pressed=true]{background:#e8f5f3;border-color:#009688;color:#00695c}
#orcaSlice .opr-mh{grid-column:1/-1;padding:2px 4px 0;font:600 12px system-ui,sans-serif;color:#8a9294}
#orcaSlice .opr-msep{grid-column:1/-1;height:1px;margin:1px 4px;background:#e3e7e8}
#orcaSlice .oxf-rg{border-bottom:1px solid #e3e7e7}
#orcaSlice .oxf-rr,#orcaSlice .oxf-rl{gap:5px;border-bottom:0}
#orcaSlice .oxf-ri{flex:none;font-weight:600;font-size:14px}
#orcaSlice .oxf-rg input{width:72px;min-width:0;height:36px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 5px;text-align:right;background:#fff;color:inherit}
#orcaSlice .oxf-rg i{font-style:normal;font-size:12px;color:#5f6b6c}
#orcaSlice .oxf-rl label{flex:1}
#orcaSlice .oxf-rb{flex:none;width:34px;height:34px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#00796b;font:700 18px/1 system-ui;cursor:pointer}
#orcaSlice .oxf-rr .oxf-rb:first-of-type{margin-left:auto}
#orcaSlice .oxf-add1{margin-top:8px;width:auto}
#orcaSlice .opr[data-fit="2"] .oxf-rg input,#orcaSlice .opr[data-fit="3"] .oxf-rg input{height:32px}
#orcaSlice .ost .ost-gt:empty{display:none}
#orcaSlice .ost-scope{display:flex;flex:none;border:1px solid #c9d1d2;border-radius:6px;overflow:hidden}
#orcaSlice .ost-scope button{height:34px;padding:0 9px;border:0;background:#fff;color:#303a3c;font:600 13px system-ui,sans-serif;cursor:pointer}
#orcaSlice .ost-scope button+button{border-left:1px solid #c9d1d2}
#orcaSlice .ost-scope [aria-checked=true]{background:#009688;color:#fff}
#orcaSlice .ost-bar:has(.ost-scope){gap:6px}
#orcaSlice .ost-bar:has(.ost-scope) .ost-modes button{padding:0 7px}
#orcaSlice .ost[data-fit="2"] .ost-scope button,#orcaSlice .ost[data-fit="3"] .ost-scope button{height:30px}
@media (max-width:420px){#orcaSlice .ost-bar:has(.ost-scope) .ost-src{display:none}}
@media (max-height:700px){
  #orcaSlice .oxf-gz [role=tab],#orcaSlice .oxf-gz .oxf-done{height:28px}
  #orcaSlice .oxf-row input[data-x],#orcaSlice .oxf-rs,#orcaSlice .oxf-b,#orcaSlice .oxf-row select{height:31px}
  #orcaSlice .oxf{gap:5px}
}
`;
