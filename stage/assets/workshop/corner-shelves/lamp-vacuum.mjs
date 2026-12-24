// Skeleton lamp and shop vacuum (21 Dec 2026, Claude lamp-vacuum kit, for the SWEATSHOP orchestrator 5).
// Anthony, 21 Dec 2026 (summary, relayed by orchestrator 5): some of Gabe's Codex upgrades never made it into the twin; he
// still sees the skeleton lamp with no bulb or lamp shade, and the poor orange vacuum. Lamp: Codex room revision 5's skeleton
// lamp with its shade, bulb and LED heart. Vacuum: Codex's if it has a better one, else a properly modeled one.
//
// What this file does (signed in only: the lamp meshes come from Gabe's own print files, so the model file lives in
// wall-models/, which b19/members-files.mjs, the public Worker and wrangler.jsonc already keep for signed-in people):
// - Our corner-shelf items cs_76_skeleton_lamp and cs_75_shop_vacuum keep their ids, names, cards and taps. Their own
//   meshes are hidden and the new meshes are drawn inside the same item, so a tap on them opens the same card.
// - The lamp is static: the bulb and the LED heart are lit (emissive materials). No lights are added, nothing moves.
// - Until the new model has loaded (or if it fails to load) our own lamp and vacuum stay as they are.
// Signed out, nothing here loads: the public practice twin keeps today's look (stand-ins).
// The model file holds neutral names only (lv_*, plus our own item ids). ?lampvac=0 in the address shows the twin without it.
import {PointLight, Vector3} from '../vendor/three.module.js';
import {MEMBERS} from '../b19/members.mjs';
import {model as loadMobileModel} from '../mobile-assets.mjs';
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {makePhotoShade} from './photo-shade.mjs';

export const LAMPVAC = MEMBERS && !/[?&]lampvac=0(&|$)/.test(globalThis.location?.search ?? '');
const FILE = new URL('../wall-models/lv-corner.glb', import.meta.url).href;
const LIT = /^lv_(lamp_heart|shade_bulb|mini_cap)/; // light-giving parts: they cast no shadow
// What was handed over: item ids, each new mesh by name (with its own material), and each item's frame at load time
// (the optional lamp controls in lamp-controls.mjs use these; tests read globalThis.__lampVac).
export const lampVac = {items: [], parts: new Map(), owners: new Map(), deskLights: [], replicaParts: new Map()};

const DESK = [
  {x: 2.94, z: -1.67, label: 'Behind the desk, left'},
  {x: 2.94, z: -3.43, label: 'Behind the desk, right'},
];

function placeDeskLamp(owner, {x, z, label}) {
  owner.position.x = x;
  owner.position.z = z;
  owner.rotation.y = Math.PI / 2;
  owner.userData.where = label;
  owner.userData.what = 'Gold skeleton floor lamp';
  owner.userData.deskLamp = true;
  owner.updateWorldMatrix(true, true);
  for (const [name, color, intensity, distance] of [
    ['lv_lamp_heart', 0xaf4dff, 0.24, 0.56],
    ['lv_shade_bulb', 0xffd79b, 1.05, 1.55],
  ]) {
    const part = owner.getObjectByName(name);
    if (!part?.geometry) continue;
    part.geometry.computeBoundingBox();
    const position = part.geometry.boundingBox.getCenter(new Vector3());
    const light = new PointLight(color, intensity, distance);
    light.position.copy(owner.worldToLocal(part.localToWorld(position)));
    owner.add(light);
    lampVac.deskLights.push({name, light, intensity});
  }
}

function rememberReplica(node) {
  node.traverse(part => {
    if (!part.name.startsWith('lv_')) return;
    if (part.isMesh) part.userData.lampVacMaterial = part.material;
    lampVac.replicaParts.set(part.name, part);
  });
}

// Adds meshes whose positions are in shop coordinates to an item, as they were at load time (the tap look lifts a
// selected item a little; the frame saved at load keeps later additions in the right place).
export function addToItem(name, meshes) {
  const entry = lampVac.owners.get(name);
  if (!entry) return false;
  for (const mesh of meshes) {
    mesh.updateMatrix();
    mesh.matrix.premultiply(entry.inverse);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    entry.owner.add(mesh);
    mesh.traverse(part => {
      if (!part.isMesh) return;
      part.castShadow = !LIT.test(part.name);
      part.receiveShadow = true;
      lampVac.parts.set(part.name, part);
    });
    if (entry.replica) {
      const replica = mesh.clone(true);
      entry.replica.add(replica);
      rememberReplica(replica);
    }
    mesh.traverse(part => { if (part.isMesh) part.userData.lampVacMaterial = part.material; });
  }
  return true;
}

// Hands each item in `scene` (the corner shelves model) its new meshes. Resolves the list of item ids that changed
// ([] when signed out, with ?lampvac=0, or if the file did not load).
export async function lampVacInto(scene) {
  if (!LAMPVAC || !scene) return [];
  const loaded = await loadMobileModel(new GLTFLoader(), FILE).catch(error => { console.warn('Lamp and vacuum model not loaded:', error?.message); return null; });
  if (!loaded?.scene) return [];
  const src = loaded.scene; src.updateMatrixWorld(true);
  for (const group of [...src.children]) {
    const owner = scene.getObjectByName(group.name);
    if (!owner || owner.isMesh) continue; // (an item drawn as one mesh would hide what it holds: keep ours)
    owner.updateWorldMatrix(true, false);
    lampVac.owners.set(owner.name, {owner, inverse: owner.matrixWorld.clone().invert()});
    owner.traverse(o => { if (o.isMesh) o.visible = false; }); // our own model of this item
    const lamp = owner.name === 'cs_76_skeleton_lamp';
    if (lamp) group.add(makePhotoShade());
    for (const mesh of [...group.children]) {
      if (lamp && /^lv_shade_(cloth|piping|brass)$/.test(mesh.name)) continue;
      // The cloth in IMG_2903 fits just above the shoulders. Move the bulb
      // and socket with it, and remove the visible portion of the old stem.
      if (lamp && /^lv_(shade_bulb|lamp_piping|lamp_brass)$/.test(mesh.name)) mesh.position.y -= .19;
      if (lamp && mesh.name === 'lv_lamp_gold') {
        const position = mesh.geometry.getAttribute('position');
        for (let i = 0; i < position.count; i++) position.setY(i, Math.min(position.getY(i), 1.278));
        position.needsUpdate = true;
        mesh.geometry.computeBoundingSphere();
      }
      owner.attach(mesh);
      lampVac.parts.set(mesh.name, mesh);
      mesh.traverse(o => { if (o.isMesh) { o.castShadow = !LIT.test(o.name); o.receiveShadow = true; o.userData.lampVacMaterial = o.material; lampVac.parts.set(o.name, o); } });
    }
    owner.userData.lampVac = true;
    if (lamp) {
      const replica = owner.clone(true);
      owner.parent.add(replica);
      replica.name = 'cs_76_skeleton_lamp_right';
      lampVac.owners.get(owner.name).replica = replica;
      rememberReplica(replica);
      placeDeskLamp(owner, DESK[0]);
      placeDeskLamp(replica, DESK[1]);
    }
    lampVac.items.push(owner.name);
  }
  globalThis.__lampVac = lampVac;
  return lampVac.items;
}
