// Codex room revision 5 visuals (21 Dec 2026, Claude codex-rev5-visuals kit, for the SWEATSHOP orchestrator).
// Anthony, 21 Dec 2026 (summary, relayed by the orchestrator): he is fairly sure Codex modeled everything accurately and
// its files look better, so update the twin with Codex's 3D files from room revision 5; the interface stays exactly the
// same, the printers' touchscreens still work and the printers still simulate prints.
//
// What this file does (signed in only: Codex's meshes come from Gabe's own print files, so they live in wall-models/,
// which b19/members-files.mjs already keeps for signed-in people):
// - Our tappable green-wall and white-wall items (same ids, names, cards and taps as before) are drawn with Codex's
//   piece for that item, at Codex's place on the wall (wall-products.mjs, white-wall-frames.mjs ask rev5Into()).
//   An item Codex's file has no piece for keeps our own model.
// - Codex's added wall pieces, which have no item of ours, are plain shapes with no card (rev5Extras()).
// - Gabe's home print room gets Codex's wall pieces the same way (home/site.mjs passes rev5Home to the room file).
// Signed out, nothing here loads: the public practice twin keeps today's look and stand-ins.
// The files hold neutral names only (cx5_*, plus our own item ids). ?rev5=0 in the address shows the twin without them.
import * as THREE from 'three';
import {MEMBERS} from './b19/members.mjs';
import {model as loadMobileModel} from './mobile-assets.mjs';
import {GLTFLoader} from './vendor/GLTFLoader.js';

export const REV5 = MEMBERS && !/[?&]rev5=0(&|$)/.test(globalThis.location?.search ?? '');
const loads = new Map();
function load(file) {
  if (!loads.has(file)) loads.set(file, loadMobileModel(new GLTFLoader(), new URL(`./wall-models/${file}.glb`, import.meta.url).href)
    .then(({scene}) => { scene.updateMatrixWorld(true); return scene; }));
  return loads.get(file);
}
function shade(node) { node.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); }

// Moves Codex's piece for our item `id` into `owner`, keeping its place in the room. Resolves true when it did; false
// (signed out, ?rev5=0, no piece, or the file did not load) means the caller loads our own model as before.
export async function rev5Into(file, id, owner) {
  if (!REV5) return false;
  const scene = await load(file).catch(error => { console.warn('Codex rev 5 pieces not loaded:', error?.message); return null; });
  const piece = scene?.getObjectByName(id);
  if (!piece) return false;
  owner.updateWorldMatrix(true, false);
  for (const mesh of [...piece.children]) owner.attach(mesh);
  shade(owner);
  return true;
}

// Adds Codex's pieces that have no item of ours (names cx5_g...) under `root` as plain shapes (no card, no tap).
// `offset` shifts them (the home room's frame). Resolves the group, or null.
export async function rev5Extras(file, root, offset = [0, 0, 0]) {
  if (!REV5) return null;
  const scene = await load(file).catch(() => null);
  if (!scene) return null;
  const group = new THREE.Group();
  group.name = 'Codex rev 5 wall pieces';
  group.position.set(...offset);
  for (const piece of scene.children.filter(node => /^cx5_g/.test(node.name))) group.add(piece);
  shade(group);
  root.add(group);
  return group;
}
