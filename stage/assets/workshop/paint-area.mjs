import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from './mobile-assets.mjs';
// The paint area right outside the shop's French doors (Anthony, 19 Dec 2026, summary: sculptures are carried
// out and painted there right after they print). Real-size model built from his photos in
// 3D-Builds/2026-12-19_claude_sweatshop-paint-area (its README explains how it was measured).
// Anthony, 19 Dec 2026. “I wanted to tap an individual can for it to be selected.”
// Only the selected part receives the shared tint and lift.
// The "Paint area" button flies to the rack and table from outside the doors.
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js';
// 21 Dec 2026 (paint-area kit, Gabe's Codex review Rec 03 + Rec 10): neutral work light, and the rack's overview / close-up
// levels through the shared detail system (detail-levels.mjs). See 2026-12-19_claude_sweatshop-paint-area/ready_to_apply_2026-12-21.
import {tidyPatio, buildPhotoDoors} from './paint-layout.mjs';
import {applyWorkLight} from './paint-worklight.mjs';
import {rackPieces, connectRackDetail} from './paint-rack-detail.mjs';

const MODEL = new URL('./assets/paint-area/paint_area.glb', import.meta.url).href;
const RACK_DETAIL = new URL('./assets/paint-area/paint_rack_detail.glb', import.meta.url).href; // exact rack shapes, close-up only
// Model origin = outside face of the shop's right wall, patio floor, centre of the French-door opening.
const RACK_COLUMNS = Array.from({length:20},(_,i)=>1.397+i*.088);
const ORIGIN = [8.5, -.09, -3.1945];
// Canopy underside in shop coordinates: 2.95 m at the wall, 2.42 m at its front edge 2.4 m out.
const ROOF_WALL = 2.61, ROOF_EDGE = 2.61, ROOF_DEPTH = 2.4; // 19 Dec 2026: canopy made flat and level (flattenCanopy); was 2.95 at the wall, 2.42 at the edge
const SHOP_WALL_TOP = 2.5434; // shell.json height
// Rack and table, in model coordinates (metres): what the "Paint area" view frames.
const AREA = {min:[0, .62, 1.25], max:[.8, 2.05, 3.45]};
const BASIS = {
  read: ['Label read in the photos', 'read'],
  measured: ['Measured from the photos', 'read'],
  look: ['Matched by look (color, cap, shape)', 'look'],
  hidden: ['Mostly hidden: best guess', 'hidden']
};
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const sentence = text => text ? text[0].toUpperCase() + text.slice(1) : '';
// 19 Dec 2026 fix (Anthony: the paint area sometimes did not load right away): start on the next frame after the shop
// first shows (it used to wait 1.2 s plus idle time and then shared the connection with about 30 MB of wall pieces),
// and try a failed download again instead of giving up silently.
const afterFirstView = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
async function loadModel(url) {
  for (let attempt = 0; ; attempt++) {
    try { return await loadMobileModel(new GLTFLoader(),url); }
    catch (error) {
      if (attempt >= 7) throw error;
      console.warn('Paint area: download failed, trying again.', error?.message ?? error);
      await new Promise(resolve => setTimeout(resolve, Math.min(15000, 1000 * 2 ** attempt)));
    }
  }
}

// Height the camera has to stay under to look in below the canopy. Past the front edge the line rises,
// because sight lines from further out still pass under the edge on their way to the rack.
function roofLine(x) {
  const out = x - ORIGIN[0];
  if (out <= 0) return ROOF_WALL;
  if (out <= ROOF_DEPTH) return ROOF_WALL + (ROOF_EDGE - ROOF_WALL) * out / ROOF_DEPTH;
  return ROOF_EDGE + .18 * (out - ROOF_DEPTH);
}

// The shop has no environment light, so chrome, tin and brass would render black. Give only the paint
// area's metal materials a soft sky-and-ground reflection.
function metalReflection(THREE, renderer) {
  const scene = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(10, 32, 16);
  const sky = new THREE.Color(0xe9eff2), horizon = new THREE.Color(0xc8cfc8), ground = new THREE.Color(0x6e6456);
  const colors = [], position = sphere.attributes.position, color = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 10;
    color.copy(horizon).lerp(y > 0 ? sky : ground, y > 0 ? y : Math.min(1, -y * 2.5));
    colors.push(color.r, color.g, color.b);
  }
  sphere.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({vertexColors:true, side:THREE.BackSide})));
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(9, 4), new THREE.MeshBasicMaterial({color:0xffffff, side:THREE.DoubleSide}));
  panel.position.set(2, 8, 1); panel.lookAt(0, 0, 0); scene.add(panel);
  const generator = new THREE.PMREMGenerator(renderer);
  const texture = generator.fromScene(scene, .03).texture;
  generator.dispose(); sphere.dispose(); panel.geometry.dispose();
  return texture;
}

// The model has 485 separate pieces (each can alone is 4 or 5). Drawing them one by one would add about
// 480 draw calls to every frame, so the pieces are drawn merged, one mesh per material (about 80).
// The original pieces stay in the tree on a layer the camera does not draw: they keep their names,
// tap info and sizes, and a picked piece is drawn on its own again while it is tinted and lifted (liftOut below).
// userData.paintBatch maps each merged triangle back to its piece.
const UNDRAWN_LAYER = 31;
function drawByMaterial(THREE, model, separate, {keepLayers = false} = {}) {
  model.updateMatrixWorld(true);
  const toModel = model.matrixWorld.clone().invert(), relative = new THREE.Matrix4();
  const buckets = new Map();
  model.traverse(node => {
    if (!node.isMesh || Array.isArray(node.material) || separate(node)) return;
    const key = node.material.uuid + '|' + Object.keys(node.geometry.attributes).sort().join() + '|' + Boolean(node.geometry.index);
    if (!buckets.has(key)) buckets.set(key, {material:node.material, parts:[]});
    buckets.get(key).parts.push(node);
  });
  const drawn = new THREE.Group();
  drawn.name = 'paint area pieces drawn by material';
  for (const {material, parts} of buckets.values()) {
    const geometries = [], ranges = [];
    let triangles = 0;
    for (const mesh of parts) {
      const geometry = mesh.geometry.clone().applyMatrix4(relative.multiplyMatrices(toModel, mesh.matrixWorld));
      const count = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
      ranges.push([triangles, mesh]); triangles += count;
      geometries.push(geometry);
    }
    const merged = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (merged !== geometries[0]) for (const geometry of geometries) geometry.dispose();
    if (!merged) continue; // these pieces stay drawn on their own
    const batch = new THREE.Mesh(merged, material);
    batch.name = 'paint area · ' + (material.name || 'material');
    batch.userData.paintBatch = ranges;
    drawn.add(batch);
    if (!keepLayers) for (const mesh of parts) mesh.layers.set(UNDRAWN_LAYER);
  }
  model.add(drawn);
  return drawn;
}
// The original piece behind a ray hit on a merged mesh.
function pieceOf(hit) {
  const ranges = hit.object.userData.paintBatch;
  if (!ranges) return hit.object;
  let low = 0, high = ranges.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (ranges[middle][0] <= hit.faceIndex) low = middle; else high = middle - 1;
  }
  return ranges[low][1];
}

// Same framing maths as the shop's own views: back points from the target to the eye.
function fitBox(THREE, box, back, fov, aspect, margins = [.92, .88]) {
  const target = box.getCenter(new THREE.Vector3());
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize();
  const screenUp = new THREE.Vector3().crossVectors(back, right);
  const slope = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const offset = new THREE.Vector3();
  let distance = 0;
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
    offset.set(x, y, z).sub(target);
    const fitX = Math.abs(offset.dot(right)) / (slope * aspect * margins[0]);
    const fitY = Math.abs(offset.dot(screenUp)) / (slope * margins[1]);
    distance = Math.max(distance, offset.dot(back) + Math.max(fitX, fitY));
  }
  return {eye:target.clone().addScaledVector(back, distance), target};
}

const STYLE = `
#paintArea{position:absolute;top:10px;right:10px;left:10px;z-index:2;display:flex;flex-direction:column;align-items:flex-end;gap:7px;pointer-events:none}
#paintArea[hidden]{display:none}
#paintArea>*{pointer-events:auto}
#paintArea .paint-chip{min-height:40px;padding:5px 12px;border-radius:8px;border:1px solid #64806a;background:#20382bf0;color:#f2f9f2;
  font:750 .74rem/1.1 system-ui,-apple-system,sans-serif;display:flex;align-items:center;gap:6px;cursor:pointer}
#paintArea .paint-chip svg{width:16px;height:16px;flex:none}
.paint-action{display:block;width:100%;min-height:42px;margin-top:6px;border:0;border-radius:7px;background:#244736;color:white;font:inherit;font-weight:750;cursor:pointer}
.paint-feedback{position:absolute;left:50%;bottom:78px;transform:translateX(-50%);padding:7px 13px;border-radius:8px;background:#18382c;color:white;white-space:nowrap}
.paint-feedback:empty{display:none}
#paintArea:has(.paint-card:not([hidden])) .paint-chip, #viewport:has(.paint-card:not([hidden])) #selectionDone{display:none}
`;
const CAN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">'
  + '<rect x="7" y="8" width="9" height="13" rx="2"/><path d="M9 8V5.5h5V8M13 3.5h3M18 4.5l2-1M18 7l2.2.4"/></svg>';

// Anthony, 19 Dec 2026 (summary): the canopy roof looks ugly curved and uneven; make it straight out and flat.
// The model's roof arches across its 2.4 m depth and leans along the wall. Every canopy vertex keeps its depth
// below the roof's own top surface, and that surface becomes one level plane at the height of the outer edge
// (the post tops), so the fabric and its beams come out flat together.
function flattenCanopy(canopy) {
  if (!canopy) return;
  const meshes = []; canopy.traverse(o => { if (o.isMesh) meshes.push(o); });
  const fabric = meshes.find(o => o.material?.name === 'canopy') ?? meshes[0];
  if (!fabric) return;
  const fp = fabric.geometry.attributes.position;
  fabric.geometry.computeBoundingBox();
  const {min, max} = fabric.geometry.boundingBox;
  const NX = 25, NZ = 29, top = new Float32Array(NX * NZ).fill(NaN);
  const ix = x => Math.round((x - min.x) / (max.x - min.x) * (NX - 1));
  const iz = z => Math.round((z - min.z) / (max.z - min.z) * (NZ - 1));
  for (let i = 0; i < fp.count; i++) {
    const k = iz(fp.getZ(i)) * NX + ix(fp.getX(i));
    if (!(top[k] >= fp.getY(i))) top[k] = fp.getY(i);
  }
  for (let pass = 0; pass < NX + NZ; pass++) for (let z = 0; z < NZ; z++) for (let x = 0; x < NX; x++) {
    const k = z * NX + x; if (!Number.isNaN(top[k])) continue;
    const near = [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]].filter(([a, b]) => a >= 0 && a < NX && b >= 0 && b < NZ)
      .map(([a, b]) => top[b * NX + a]).filter(v => !Number.isNaN(v));
    if (near.length) top[k] = near.reduce((s, v) => s + v, 0) / near.length;
  }
  const surface = (x, z) => {
    const fx = Math.min(Math.max((x - min.x) / (max.x - min.x), 0), 1) * (NX - 1);
    const fz = Math.min(Math.max((z - min.z) / (max.z - min.z), 0), 1) * (NZ - 1);
    const x0 = Math.min(Math.floor(fx), NX - 2), z0 = Math.min(Math.floor(fz), NZ - 2), u = fx - x0, v = fz - z0;
    const at = (a, b) => top[b * NX + a];
    return (at(x0, z0) * (1 - u) + at(x0 + 1, z0) * u) * (1 - v) + (at(x0, z0 + 1) * (1 - u) + at(x0 + 1, z0 + 1) * u) * v;
  };
  let level = -Infinity;
  for (let z = 0; z < NZ; z++) level = Math.max(level, top[z * NX + NX - 1]);
  for (const mesh of meshes) {
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, level + p.getY(i) - surface(p.getX(i), p.getZ(i)));
    p.needsUpdate = true;
    mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox(); mesh.geometry.computeBoundingSphere();
  }
}

function arrangePaintCans(model) {
  const rows = [1.35, 1.47, 1.594, 1.718, 1.844].map(y => ({y, cans: []}));
  const table = [];
  model.traverse(node => {
    if (/^rack_can_\d+$/.test(node.name)) {
      const row = rows.reduce((a, b) => Math.abs(b.y - node.position.y) < Math.abs(a.y - node.position.y) ? b : a);
      row.cans.push(node);
    }
    if (/^table_can_\d+$/.test(node.name)) table.push(node);
  });
  // Keep the can order while assigning the closest available column on its row.
  const slots = RACK_COLUMNS;
  for (const {y, cans} of rows) {
    cans.sort((a, b) => a.position.z - b.position.z);
    const costs = cans.map(() => Array(slots.length).fill(Infinity));
    const picks = cans.map(() => Array(slots.length).fill(-1));
    for (const [i, can] of cans.entries()) for (const [j, slot] of slots.entries()) {
      if (j < i) continue;
      const distance = (can.position.z - slot) ** 2;
      if (i === 0) { costs[i][j] = distance; continue; }
      for (let k = i - 1; k < j; k++) {
        if (distance + costs[i - 1][k] >= costs[i][j]) continue;
        costs[i][j] = distance + costs[i - 1][k];
        picks[i][j] = k;
      }
    }
    const last = costs.at(-1);
    if (!last) continue;
    let column = last.indexOf(Math.min(...last));
    for (let i = cans.length - 1; i >= 0; i--) {
      cans[i].position.setY(y).setZ(slots[column]);
      column = picks[i][column];
    }
  }
  // Move the original table cans into vacant positions while keeping their
  // pick IDs and label geometry. Use a can on the same row as the pose guide.
  const rack = model.getObjectByName('spray_can_rack');
  const available = rows.flatMap(row=>{
    const occupied = new Set(row.cans.map(can=>can.position.z));
    const pose = row.cans[0];
    return pose && rack ? slots.filter(z=>!occupied.has(z)).map(z=>({row,z,pose})) : [];
  });
  table.sort((a,b)=>a.position.z-b.position.z);
  const onTable = [];
  for (const can of table) {
    const closest = available.reduce((best,slot,i)=>best<0 ||
      Math.abs(slot.z-can.position.z)<Math.abs(available[best].z-can.position.z) ? i : best,-1);
    if (closest<0) { onTable.push(can); continue; }
    const [{row,z,pose}] = available.splice(closest,1);
    rack.add(can);
    can.position.set(pose.position.x,row.y,z);
    can.quaternion.copy(pose.quaternion);
    can.userData.where = 'wall rack';
    row.cans.push(can);
  }
  return {rack: rows.map(({y,cans})=>({y,columns:cans.map(can=>can.position.z).sort((a,b)=>a-b)})),
    table:onTable.map(can=>can.position.toArray()),restocked:table.length-onTable.length};
}

export async function mountPaintArea(shop, {app, viewport}) {
  const {THREE, camera, renderer, roomRoot} = shop.three;
  if (!roomRoot) throw new Error('This shop build does not expose its room for the paint area.');
  await afterFirstView();
  const {scene:model} = await loadModel(MODEL);
  model.name = 'Paint area outside the French doors';
  model.position.set(...ORIGIN);
  // Preserve the original mesh order for the separate close-up geometry file.
  const rackList = rackPieces(model);
  const canLayout = arrangePaintCans(model);
  tidyPatio(THREE, model);
  const photoDoors = await buildPhotoDoors(THREE, model);

  const canopy = model.getObjectByName('canopy');
  flattenCanopy(canopy);
  const siding = model.getObjectByName('shop_wall_siding');
  const trim = model.getObjectByName('wall_corner_trim');
  // The shop draws this wall itself. The siding is kept only for views from the paint-area side, 4 mm proud
  // of the shop's own wall face (no double wall), with its 0.6 m corner returns dropped (they would stand up
  // past the shop's lowered front and back walls). From above the canopy line it is cut at the shop's wall
  // height, like the rest of the dollhouse; from below the canopy it runs up to the roof as it really does.
  if (siding?.isMesh) {
    const geometry = siding.geometry, index = geometry.index, x = geometry.attributes.position;
    const keep = [];
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
      if (Math.min(x.getX(a), x.getX(b), x.getX(c)) > -.05) keep.push(a, b, c);
    }
    geometry.setIndex(keep);
    siding.position.x += .004;
  }
  const wallTop = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1000);
  for (const part of [siding, trim]) part?.traverse(node => {
    if (!node.isMesh) return;
    node.material = node.material.clone();
    node.material.clippingPlanes = [wallTop];
    // 19 Dec 2026 fix (shimmer on iPhone, front wall): 4 mm in front of the shop's wall is not enough depth on a phone,
    // so the siding and trim also get a small depth offset and sharper texture filtering, like the other outside walls.
    node.material.polygonOffset = true; node.material.polygonOffsetFactor = -1; node.material.polygonOffsetUnits = -4;
    for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (node.material[k]) { node.material[k].anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); node.material[k].needsUpdate = true; }
    // Rays ignore clipping, so drop hits on the part that is cut off.
    node.raycast = (raycaster, intersects) => {
      const start = intersects.length;
      THREE.Mesh.prototype.raycast.call(node, raycaster, intersects);
      for (let i = intersects.length - 1; i >= start; i--) if (wallTop.distanceToPoint(intersects[i].point) < 0) intersects.splice(i, 1);
    };
  });
  renderer.localClippingEnabled = true; // only these two paint-area materials carry a clipping plane
  const environment = metalReflection(THREE, renderer);
  model.traverse(node => {
    if (!node.isMesh) return;
    for (const material of [node.material].flat()) {
      if (material.metalness >= .5 && !material.envMap) {
        material.envMap = environment; material.envMapIntensity = 1.25; material.needsUpdate = true;
      }
    }
  });
  const workLight = applyWorkLight(THREE, model, {shop}); // Rec 10: shaded neutral strip over the rack, softer metal
  const within = (node, parent) => { for (let t = node; t; t = t.parent) if (t === parent) return true; return false; };
  // The rack (91 cans, holders, backboard) is merged on its own, so its overview and close-up shapes can swap (Rec 03).
  const rackSet = new Set(rackList);
  const drawn = drawByMaterial(THREE, model, node => rackSet.has(node) || [canopy, siding, trim].some(part => part && within(node, part)));
  const rackFar = drawByMaterial(THREE, model, node => !rackSet.has(node));
  rackFar.name = 'paint rack (overview)';
  roomRoot.add(model);
  model.traverse(node => { node.updateMatrix(); node.matrixAutoUpdate = false; });
  model.updateMatrixWorld(true);
  // Prepare its shaders now (including the canopy's, hidden in the overview) so the first look outside does not stutter.
  renderer.compileAsync?.(model, camera, shop.three.scene).catch(() => {});

  const cans = [];
  model.traverse(node => { if (/^(rack|table)_can_\d+$/.test(node.name) && node.userData.what) cans.push(node); });
  const canBox = new Map(cans.map(can => [can, new THREE.Box3().setFromObject(can)]));
  const canCenter = new Map(cans.map(can => [can, canBox.get(can).getCenter(new THREE.Vector3())]));
  const toWorld = point => model.localToWorld(new THREE.Vector3(...point));
  const areaBox = new THREE.Box3().setFromPoints([toWorld(AREA.min), toWorld(AREA.max)]);
  const canvas = renderer.domElement;
  // Only request the full-resolution artwork when the viewer approaches the paint rack.
  const labelMaps = new Set();
  model.traverse(node => {
    if (node.isMesh) for (const material of [node.material].flat())
      if (/^label(_metal)?$/.test(material.name) && material.map) labelMaps.add(material.map);
  });
  const original = new URL('./assets/paint-area/can-labels.webp',import.meta.url);
  const artwork = staticURL(original);
  model.userData.labelWidth = [...labelMaps][0]?.image?.width;
  let nextLabelCheck = artwork.href === original.href || !labelMaps.size || model.userData.labelWidth >= 2048 ? Infinity : 0;
  async function sharpenLabels() {
    if (performance.now() < nextLabelCheck) return;
    nextLabelCheck = Infinity;
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = artwork.href;
      await image.decode();
      if (image.naturalWidth !== 2048) throw Error('Unexpected label resolution');
      // Packed build ships 512 px labels; free the small GPU texture first so three.js makes room for the 2048 px one.
      for (const map of labelMaps) { map.dispose(); map.image = image; map.needsUpdate = true; }
      model.userData.labelWidth = image.naturalWidth;
      renderer.shadowMap.needsUpdate = true;
    } catch { nextLabelCheck = performance.now() + 30000; }
  }

  // Selection look: the picked pieces are drawn on their own (out of the merged meshes) so they can be tinted and lift.
  // Which merged mesh and triangles draw each original piece:
  const drawnIn = new Map();
  function indexBatches(group) { for (const batch of group.children) {
    const ranges = batch.userData.paintBatch, geometry = batch.geometry;
    const total = (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3;
    ranges.forEach(([first, mesh], i) => {
      if (!drawnIn.has(mesh)) drawnIn.set(mesh, []);
      drawnIn.get(mesh).push({geometry, first, count:(ranges[i + 1]?.[0] ?? total) - first});
    });
  } }
  indexBatches(drawn); indexBatches(rackFar);
  // Collapse a piece's triangles in its merged mesh (they draw nothing); returns how to put them back.
  function hideTriangles(geometry, first, count) {
    const attribute = geometry.index ?? geometry.attributes.position, array = attribute.array;
    const per = geometry.index ? 3 : 9, from = first * per, to = (first + count) * per, saved = array.slice(from, to);
    if (geometry.index) array.fill(array[from], from, to);
    else for (let i = from; i < to; i += 3) array.copyWithin(i, from, from + 3);
    const upload = () => { attribute.addUpdateRange(from, to - from); attribute.needsUpdate = true; };
    upload();
    return () => { array.set(saved, from); upload(); };
  }
  function liftOut(objects) {
    const undo = [];
    for (const object of objects) object.traverse(node => {
      const where = drawnIn.get(node);
      if (!where) return;
      for (const {geometry, first, count} of where) undo.push(hideTriangles(geometry, first, count));
      node.layers.enable(0);
      undo.push(() => node.layers.set(UNDRAWN_LAYER));
    });
    return () => { for (const step of undo.reverse()) step(); };
  }
  const look = shop.selectionLook;
  // Rack levels: merge() rebuilds the rack's merged meshes from the pieces' current shapes (the exact ones, once loaded).
  const rackLevels = connectRackDetail(THREE, {model, pieces:rackList, far:rackFar, url:RACK_DETAIL, loadModel,
    merge:() => drawByMaterial(THREE, model, node => !rackSet.has(node), {keepLayers:true}), index:indexBatches,
    onLevel:() => { if (state.picked && litToken) light(); }}); // re-hide a picked can's triangles in the shapes now shown
  let litToken = null; // the paint area's current selection; when something else takes the look, the card closes

  // Card and the "Paint area" button, inside the 3D view.
  if (!document.getElementById('paintAreaStyle')) {
    const style = document.createElement('style');
    style.id = 'paintAreaStyle'; style.textContent = STYLE; document.head.append(style);
  }
  const holder = document.createElement('div');
  holder.id = 'paintArea'; holder.hidden = true;
  holder.innerHTML = '<button type="button" class="paint-chip" data-paint="view" aria-label="Look at the paint area outside the French doors">'
    + CAN_ICON + '<span>Paint area</span></button><section class="paint-card workshop-info" aria-live="polite" hidden></section>';
  viewport.append(holder);
  const card = holder.querySelector('.paint-card');
  const feedback = document.createElement('span');
  feedback.className = 'paint-feedback';
  feedback.setAttribute('role','status');
  holder.append(feedback);
  let feedbackTimer;
  function announce(text) {
    clearTimeout(feedbackTimer);
    feedback.textContent = text;
    feedbackTimer = setTimeout(()=>{feedback.textContent = '';},2200);
  }
  const state = {picked:null, shown:false};
  const torchNames = new Set(['green_propane_cylinder_with_hose_torch','blue_propane_torch']);
  const torchFlame = new THREE.Group();
  torchFlame.name = 'Virtual torch flame';
  for (const [radius,length,color,transparent] of [[.009,.095,0x5199ff,true],[.004,.062,0xaedbff,false]]) {
    const jet = new THREE.Mesh(new THREE.ConeGeometry(radius,length,12),
      new THREE.MeshBasicMaterial({color,transparent,opacity:transparent ? .65 : 1,depthWrite:!transparent}));
    jet.position.y = length/2;
    torchFlame.add(jet);
  }
  const rack = model.getObjectByName('spray_can_rack');

  function putBack() {
    if (!cans.includes(state.picked)) return;
    close();
    announce('Can put away');
  }

  function toggleTorch() {
    const tool = state.picked;
    if (!torchNames.has(tool?.name)) return;
    const lit = torchFlame.parent === tool;
    torchFlame.removeFromParent();
    if (!lit) {
      const blue = tool.name.startsWith('blue');
      torchFlame.position.fromArray(blue ? [0,.47,.05] : [.05,.385,-.221]);
      const direction = new THREE.Vector3(0,blue ? .71 : .12,blue ? .71 : -1).normalize();
      torchFlame.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction);
      tool.add(torchFlame);
    }
    renderCard();
  }

  function aspect() { return Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight); }
  function fov() { return innerWidth < 650 ? 52 : 46; }
  function viewArea(instant = false) {
    void sharpenLabels();
    const back = new THREE.Vector3(1, .36, -1.3).normalize(); // from outside the French doors, toward the rack end
    const {eye, target} = fitBox(THREE, areaBox, back, fov(), aspect(), [.94, .9]);
    shop.flyTo(eye.toArray(), target.toArray(), fov(), instant);
  }
  // On a phone the card spans the top of the 3D view. Frame the part in the clear band under the card
  // (above the Recenter button): fit it to that band's height, then lift the camera so it sits there.
  function clearBand() {
    const view = canvas.getBoundingClientRect(), box = card.getBoundingClientRect();
    if (card.hidden || box.width < view.width * .55) return {share:1, below:0};
    const low=card.dataset.card==='b' && box.top>view.top+view.height*.45;
    const top = low ? 8 : box.bottom - view.top + 8, bottom = low ? box.top-view.top-8 : view.height - 56;
    if (bottom - top < 90) return {share:1, below:0};
    return {share:(bottom - top) / view.height, below:((top + bottom) / 2 - view.height / 2) / (view.height / 2)};
  }
  function frame(box, pad, back) {
    const band = clearBand();
    const {eye, target} = fitBox(THREE, box.clone().expandByScalar(pad), back, fov(), aspect(), [.8, .62 * band.share]);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), back).normalize();
    const lift = new THREE.Vector3().crossVectors(back, right)
      .multiplyScalar(band.below * eye.distanceTo(target) * Math.tan(THREE.MathUtils.degToRad(fov() / 2)));
    shop.flyTo(eye.add(lift).toArray(), target.add(lift).toArray(), fov());
  }
  // Looking direction for a close view: keep the current side if the camera is already outside.
  function outsideDirection(center) {
    const back = camera.position.clone().sub(center);
    const level = Math.hypot(back.x, back.z) || 1;
    const rise = THREE.MathUtils.clamp(back.y / level, .26, .6);
    back.y = 0; back.normalize();
    if (back.x < .3) back.set(1, 0, -.55).normalize();
    back.y = rise;
    return back.normalize();
  }
  function light() {
    const part = state.picked;
    const token = {}; litToken = token;
    look?.clear('paint-area'); // put the last pieces back in their merged meshes first
    if (!part || !look) return;
    const objects = [part];
    const restore = liftOut(objects);
    // A picked rack piece keeps the rack close-up (exact shapes) while it is selected.
    const rackPart = [part].some(object => { let found = false; object.traverse(n => { if (rackSet.has(n)) found = true; }); return found; });
    if (rackPart) { rackLevels.need(); rackLevels.hold(true); }
    look.select(objects, {by:'paint-area', onClear:() => {
      if (rackPart) rackLevels.hold(false);
      restore();
      if (litToken === token) { litToken = null; if (state.picked) close(); }
    }});
  }
  // Options use one picked mesh and the same evidence as the Workshop item card.
  // Anthony, 19 Dec 2026: "let us go with option B" (bottom card for each spray can, both editions).
  const canStyle='b';
  // Locate the actual label on this can in the model's texture atlas.
  function labelArt(part,cap){
    let uv;
    part.traverse(mesh=>{
      if(!uv && /^label(_metal)?$/.test(mesh.material?.name))uv=mesh.geometry?.attributes?.uv;
    });
    if(!uv||!uv.count)return CAN_ICON;
    let left=1,right=0,top=1,bottom=0;
    for(let i=0;i<uv.count;i++){
      left=Math.min(left,uv.getX(i));right=Math.max(right,uv.getX(i));
      top=Math.min(top,uv.getY(i));bottom=Math.max(bottom,uv.getY(i));
    }
    const u=(left+right)/2,v=(top+bottom)/2;
    if(!(right>left && bottom>top))return CAN_ICON;
    const wide=2.55/(right-left),high=1/(bottom-top);
    const tile='background-size:'+wide*100+'% '+high*100+'%;background-position:'+((wide*u-.5)/(wide-1)*100)+'% '+((high*v-.5)/(high-1)*100)+'%';
    return '<span class="mini-can '+(cap?'':'uncapped')+'" style="--sample:'+(cap||'#e9e9e9')+'"><i style="background-image:url(&quot;'+esc(artwork.href)+'&quot;);'+tile+'"></i></span>';
  }
  function canContent(info,swatch,basis,rows){
    const location=sentence(info.where||'Paint area').replace(', holder ',' · Holder ');
    const name=info.what.replace(/\s*\(([\d.]+ oz)\)$/i,'');
    const size=info.what.match(/\(([\d.]+ oz)\)$/i)?.[1]||'';
    const cap=swatch?'Cap color from photo':info.cap?.startsWith('none')?'No cap':'Cap unconfirmed';
    const match=({read:'Label visible',look:'Likely match',hidden:'Unconfirmed',measured:'Measured'})[info.basis]||basis;
    const sample=swatch?'<i class="cap-dot" style="background:'+info.cap+'"></i>':CAN_ICON;
    const heading='<div class="can-copy"><small>'+esc(location)+'</small><h3>'+esc(name)+'</h3></div>';
    const art=canStyle==='a'?sample:labelArt(state.picked,swatch?info.cap:null);
    const facts=[size,match].filter(Boolean).map(v=>'<span>'+esc(v)+'</span>').join('');
    const dimensions=info.size?.match(/^([\d.]+) in wide x ([\d.]+) in tall/);
    const measure=dimensions?dimensions[1]+' × '+dimensions[2]+' in':null;
    const summary=canStyle==='c'?'<div class="quick-facts">'+
      [['Fill',size],['Size',measure],['ID',match]].filter(([,v])=>v).map(([k,v])=>'<div><small>'+k+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>':'';
    const shortRows=[
      ['Fill',canStyle==='c'?null:size],
      ['Size',canStyle==='c'&&measure?null:measure||info.size],
      ['Color',info.note?.includes('colour is not readable')?'Paint color unreadable in the photo':null],
      ['Cap',swatch?'Sampled from the photo':info.cap],
      ['Match',basis]
    ].filter(([,v])=>v);
    const fields=list=>'<dl>'+list.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';
    const action = '<button type="button" class="paint-action" data-paint="put-back">Put back</button>';
    return '<header><span class="can-visual" aria-hidden="true">'+art+'</span>'+heading+
      '<button type="button" class="paint-x" data-paint="close" aria-label="Close details">×</button></header>'+summary+
      '<details><summary aria-label="Can details"><span class="can-facts">'+facts+'</span>'+
      '<span class="cap-fact">'+(swatch?sample:'')+esc(cap)+'</span><strong>Details</strong></summary>'+
      fields(shortRows)+'<details class="can-notes"><summary>Source notes</summary>'+
      fields(rows.filter(([key])=>['Size','Note','Source'].includes(key)))+'</details></details>'+action;
  }

  function renderCard() {
    const info = state.picked.userData;
    const swatch = /^#[0-9a-f]{6}$/i.test(info.cap);
    const [basis] = BASIS[info.basis] ?? [info.basis];
    const rows = [['Size',info.size],['Cap',swatch?'Sampled from the photo':info.cap],['Match',basis],['Note',info.note],['Source',info.source]].filter(([,v])=>v);
    card.scrollTop=0;
    if(canStyle && cans.includes(state.picked)){
      card.dataset.card=canStyle;
      card.innerHTML=canContent(info,swatch,basis,rows);
      card.hidden=false;
      return;
    }
    delete card.dataset.card;
    card.innerHTML = '<header><span class="paint-sample" aria-hidden="true">'+(swatch?'<i style="background:'+info.cap+'"></i>':CAN_ICON)+'</span>'
      + '<div><small>'+esc(sentence(info.where || 'Paint area'))+'</small><h3>'+esc(info.what)+'</h3></div>'
      + '<button type="button" class="paint-x" data-paint="close" aria-label="Close details">×</button></header>'
      + '<details><summary><span>'+(swatch?'Cap color from photo':esc(basis || 'Workshop'))+'</span><strong>Details</strong></summary>'
      + '<dl>'+rows.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl></details>';
    if (torchNames.has(state.picked.name)) {
      const lit = torchFlame.parent === state.picked;
      card.insertAdjacentHTML('beforeend','<button type="button" class="paint-action" data-paint="torch" aria-pressed="'+lit+'">'+
        (lit?'Turn torch off':'Light virtual torch')+'</button>');
    }
    card.hidden = false;
  }
  function pick(part, {fly = true} = {}) {
    shop.clearFocus();
    state.picked = part;
    feedback.textContent = '';
    light(); renderCard();
    if (!fly) return;
    const box = new THREE.Box3().setFromObject(part);
    const center = box.getCenter(new THREE.Vector3()), diagonal = box.getSize(new THREE.Vector3()).length();
    const far = camera.position.distanceTo(center) > (cans.includes(part) ? 2.2 : 3.2) || camera.position.x < ORIGIN[0];
    if ((far || torchNames.has(part.name)) && diagonal < 2.6) {
      // Approach rack slots almost square on so the next can does not hide this label.
      const onRack=canStyle && part.parent===rack;
      frame(box, cans.includes(part) ? (canStyle ? .095 : .22) : .12,
        onRack ? new THREE.Vector3(1,.14,-.12).normalize() : torchNames.has(part.name) ? new THREE.Vector3(1,.27,-.55).normalize() : outsideDirection(center));
    }
  }
  function close() {
    state.picked = null; litToken = null; look?.clear('paint-area');
    torchFlame.removeFromParent();
    card.hidden = true; card.innerHTML = '';
  }
  function tagged(object) {
    for (let node = object; node && node !== model; node = node.parent) if (node.userData.what) return node;
    return null;
  }
  // A finger is wider than a can: take the can whose slightly grown box the tap passes closest to,
  // as long as nothing else is in front of it.
  function nearestCan(ray, limit) {
    let best = null, bestMiss = Infinity;
    const grown = new THREE.Box3(), point = new THREE.Vector3();
    for (const can of cans) {
      const center = canCenter.get(can);
      const margin = THREE.MathUtils.clamp(ray.origin.distanceTo(center) * .007, .012, .04);
      if (!ray.intersectBox(grown.copy(canBox.get(can)).expandByScalar(margin), point)) continue;
      if (ray.origin.distanceTo(point) > limit) continue;
      const miss = ray.distanceSqToPoint(center);
      if (miss < bestMiss) { bestMiss = miss; best = can; }
    }
    return best;
  }
  const active = () => app.dataset.screen === 'shop' && !app.dataset.demo && app.dataset.inspection !== 'true'
    && roomRoot.visible && !shop.screenFocused();

  shop.addTapTarget(model, (near, {ray, blockedAt}) => {
    if (!active()) return false;
    const limit = Math.min(blockedAt, near ? near.distance + .06 : Infinity);
    const piece = near && near.distance <= blockedAt ? pieceOf(near) : null;
    const part = nearestCan(ray.ray, limit) ?? (piece ? tagged(piece) : null);
    // The wall siding has no card of its own (its note is for whoever attaches the model).
    if (part && part !== siding && part !== trim) { pick(part); return true; }
    if (state.picked) close();
    // A tap on the paint area itself stays here, so it never picks something inside the shop behind the wall.
    return Boolean(piece);
  });
  holder.addEventListener('click', event => {
    const action = event.target.closest('[data-paint]')?.dataset.paint;
    if (action === 'view') { close(); viewArea(); }
    else if (action === 'close') close();
    else if (action === 'put-back') putBack();
    else if (action === 'torch') toggleTorch();
  });
  addEventListener('keydown', event => {
    if (event.key === 'Escape' && state.picked && !shop.screenFocused()) close();
  });

  // Every frame: show the canopy only from below its roof line (from above it would hide the rack, the
  // same way the shop's ceiling is hidden in the overview), and the siding only from outside.
  shop.onTick(() => {
    const {x, y} = camera.position;
    if (performance.now() >= nextLabelCheck && areaBox.distanceToPoint(camera.position) < 3.75) void sharpenLabels();
    const under = y < roofLine(x) - .04;
    if (canopy) canopy.visible = under;
    const outside = x > ORIGIN[0] + .05;
    if (siding) siding.visible = outside;
    if (trim) trim.visible = outside;
    wallTop.constant = under ? 1000 : SHOP_WALL_TOP;
    const shown = active();
    if (shown !== state.shown) {
      state.shown = shown; holder.hidden = !shown;
      if (!shown && state.picked) close();
    }
  });

  const status = () => ({loaded:true, model:model.name, attachedTo:model.parent === roomRoot ? 'roomRoot' : null,
    position:model.position.toArray(), cans:cans.length, rackCans:cans.filter(can => can.parent===rack).length,
    tableCans:cans.filter(can => can.parent!==rack).length,
    canopyVisible:Boolean(canopy?.visible), sidingVisible:Boolean(siding?.visible), buttonVisible:!holder.hidden,
    picked:state.picked?.name ?? null, pickedWhat:state.picked?.userData.what ?? null, allBrand:false,
    lit:look?.by === 'paint-area' ? look.objects.length : 0, cardOpen:!card.hidden, mergedMeshes:drawn.children.length + rackFar.children.length,
    rack:rackLevels.status(), workLight:workLight.status(), canLayout, photoDoors, stored:canLayout.restocked, virtualTorch:Boolean(torchFlame.parent)});
  // For tests: the tagged piece under a page point (null if none), as a tap there would find it first.
  function pieceAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect(), caster = new THREE.Raycaster();
    caster.setFromCamera(new THREE.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2), camera);
    const visible = object => { for (let t = object; t; t = t.parent) if (!t.visible) return false; return true; };
    const hit = caster.intersectObject(shop.three.scene, true).find(i => visible(i.object));
    if (!hit) return null;
    let inside = false; for (let t = hit.object; t; t = t.parent) if (t === model) inside = true;
    return inside ? tagged(pieceOf(hit))?.name ?? pieceOf(hit).name : hit.object.name || '(shop)';
  }
  window.__sweatshopPaintArea = {status, view:viewArea, pieceAt, close,
    pick:name => { const part = model.getObjectByName(name); if (part) pick(part); return status(); }};
  return {model, status, view:viewArea};
}
