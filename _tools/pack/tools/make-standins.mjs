// Makes the public stand-ins for Gabe's members-only models (b19/members-files.mjs).
// Anthony, 20 Dec 2026: "i do not want them to be publicly available but i want them to be available to anyone who
// signed in". Signed-out visitors see these instead: the same file under standins/, where each of Gabe's meshes is
// a plain box of the same size and place (no shape, no texture of his design is kept).
// paint_area.glb is the paint area itself (made from photos); only its three meshes that ARE Gabe's prints
// (material "graboid": M003 magnets, M034 Blob figure, M098 hippo heads + M096 Moo Deng) become boxes there.
// Usage: node make-standins.mjs <site root> <output site root>   (writes <output>/standins/<same path>)
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune} from '@gltf-transform/functions';

const [root, outRoot] = process.argv.slice(2).map(p => path.resolve(p));
if (!root || !outRoot) throw Error('Usage: make-standins.mjs <site root> <output site root>');
const {MEMBERS_ONLY, standinPath} = await import(pathToFileURL(path.join(outRoot, 'b19/members-files.mjs')).href);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);

// A box with flat faces: 24 corners (4 per face) so each face has its own normal.
function boxArrays([x0, y0, z0], [x1, y1, z1]) {
  const faces = [
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[-1, 0, 0], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0]]],
    [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[0, -1, 0], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1]]],
    [[0, 0, 1], [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]]],
    [[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]],
  ];
  const positions = [], normals = [], indices = [];
  faces.forEach(([n, corners], f) => {
    for (const c of corners) { positions.push(...c); normals.push(...n); }
    const b = f * 4; indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  return {positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint16Array(indices)};
}

function boxPrimitive(doc, prim) {
  const pos = prim.getAttribute('POSITION');
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], v = [];
  for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], v[k]); max[k] = Math.max(max[k], v[k]); } }
  // Keep a little thickness on flat items so the box still shows.
  for (let k = 0; k < 3; k++) if (max[k] - min[k] < 1e-4) { min[k] -= 5e-4; max[k] += 5e-4; }
  const {positions, normals, indices} = boxArrays(min, max);
  const buffer = doc.getRoot().listBuffers()[0];
  for (const semantic of prim.listSemantics()) prim.setAttribute(semantic, null);
  for (const target of prim.listTargets()) prim.removeTarget(target);
  prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer));
  prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(buffer));
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer));
  prim.setMode(4);
  const material = prim.getMaterial();
  if (material) {
    // No pictures of his work on a stand-in; plain colour only.
    material.setBaseColorTexture(null).setNormalTexture(null).setOcclusionTexture(null)
      .setEmissiveTexture(null).setMetallicRoughnessTexture(null);
  }
}

const files = fs.readdirSync(root, {recursive: true}).map(String).filter(f => f.endsWith('.glb') && MEMBERS_ONLY.test(f) &&
  !f.startsWith('standins/') && !f.startsWith('gabe-jobs/') && !f.startsWith('logos/')).sort();
let count = 0;
for (const f of files) {
  const doc = await io.read(path.join(root, f));
  const paint = f === 'assets/paint-area/paint_area.glb';
  let boxed = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    if (paint && prim.getMaterial()?.getName() !== 'graboid') continue;
    boxPrimitive(doc, prim); boxed++;
  }
  if (paint && boxed !== 3) throw Error(`paint_area: expected 3 of Gabe's print meshes (material graboid), found ${boxed}`);
  // A box per print: a material that only his prints used must not carry their texture either (checked above).
  await doc.transform(prune());
  const out = path.join(outRoot, standinPath(f));
  fs.mkdirSync(path.dirname(out), {recursive: true});
  const bytes = await io.writeBinary(doc);
  fs.writeFileSync(out, bytes);
  count++;
  console.log(f, '->', standinPath(f), (fs.statSync(path.join(root, f)).size / 1024).toFixed(0) + ' KB ->', (bytes.length / 1024).toFixed(0) + ' KB', 'boxes', boxed);
}
console.log('stand-ins written:', count);
