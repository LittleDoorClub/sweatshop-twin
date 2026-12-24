import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from './mobile-assets.mjs';
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {wallProducts} from './wall-models/wall-products-data.mjs';
import {rev5Into, rev5Extras} from './codex-rev5.mjs'; // Codex room revision 5 pieces, signed in only (21 Dec 2026)

const matching = {
  strong: 'Distinctive visible features match the source assembly.',
  probable: 'Likely identity from the reference views. The wall variant needs confirmation.',
  partial: 'The available source geometry matches part of the display.'
};

// True size, 19 Dec 2026. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files (STL, 3MF), not from pictures.
// Gabe, relayed by Anthony the same day (summary): go by the most recent files, because some files are stale.
// Each slot's trueSize lists its parts with the CURRENT file's size in mm (from the STL bounding box). Each listed part is
// scaled uniformly so its two largest dimensions match the file (their average ratio). Parts named in trueSize.follow take
// another part's factor; every other part takes the trueSize.others part's factor, or keeps its size when others is 'keep'
// (photo-matched rims and liners with no print file). The owner's photo-fitted mountPose.scale is replaced by 1, and each
// part keeps its centre and its back face (the side on the wall or the backing) where they were, so nothing leaves its spot.
const partKey = node => (node.name || node.parent?.name || '').replace(/-\d+$/, '');
function trueSizeFit(owner, slot) {
  const was = owner.scale.x;
  return model => {
    const {parts, follow = {}, others} = slot.trueSize;
    owner.scale.setScalar(1);
    owner.updateWorldMatrix(true, true);
    const toOwner = owner.matrixWorld.clone().invert();
    const meshes = [];
    model.traverse(node => { if (node.isMesh) meshes.push(node); });
    const boxOf = mesh => {
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toOwner, mesh.matrixWorld));
    };
    const factor = {};
    for (const {part, mm} of parts) {
      const mesh = meshes.find(m => partKey(m) === part);
      if (!mesh) continue;
      const have = boxOf(mesh).getSize(new THREE.Vector3()).toArray().sort((a, b) => b - a);
      const want = [...mm].sort((a, b) => b - a).map(v => v / 1000);
      factor[part] = (want[0] / have[0] + want[1] / have[1]) / 2;
    }
    for (const mesh of meshes) {
      const key = partKey(mesh);
      const f = factor[key] ?? factor[follow[key]] ?? (others === 'keep' ? was : factor[others] ?? was);
      const box = boxOf(mesh);
      const anchor = new THREE.Vector3((box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, box.min.z);
      owner.attach(mesh); // now in owner coordinates (owner scale 1), same place in the room
      mesh.position.sub(anchor).multiplyScalar(f).add(anchor.multiplyScalar(was));
      mesh.scale.multiplyScalar(f);
    }
    owner.userData.trueSize = factor;
  };
}

const sizeLine = slot => {
  const size = slot.trueSize;
  if (!size) return '';
  if (!size.parts) return ' No print file yet: shown at the size measured from the photos.';
  const [w, h] = size.parts[0].mm;
  return ` Shown at true size: ${Math.round(w)} × ${Math.round(h)} mm, from Gabe’s current print file.`;
};

export function placeWallProducts(root) {
  const loader = new GLTFLoader();
  const modeled = [];
  rev5Extras('cx5-green', root); // Codex room revision 5: its added green-wall pieces, plain shapes with no card
  for (const slot of wallProducts.slots) {
    if (!slot.mesh || slot.mounted === false) continue;
    const owner = new THREE.Group();
    owner.name = slot.name;
    owner.position.set(wallProducts.projection.wallSurfaceX, slot.y, slot.z);
    owner.rotation.y = Math.PI / 2;
    if (slot.mountPose) {
      owner.rotateZ(THREE.MathUtils.degToRad(slot.mountPose.rollDegrees));
      owner.scale.setScalar(slot.mountPose.scale);
    }
    // Slots with trueSize.status 'no print file yet' (10 Three spine reliefs, 29 Medusa Duck, 30 Angular wolf emblem)
    // keep the photo-fitted mountPose.scale above until Gabe has a CURRENT print file for them.
    const fitTrue = slot.trueSize?.parts ? trueSizeFit(owner, slot) : null;
    root.add(owner);
    const asset = {
      id: `green-wall-${slot.slot}`,
      name: slot.name,
      owner,
      facing: [1, 0, 0], // the prints face +X, into the main room (owner.rotation.y = π/2 turns local +Z to world +X); shop.mjs focuses from this side
      detail: `${matching[slot.match]} ${slot.fileRevision || `Gabe’s December 13 mesh archive (${Object.keys(slot.source).join(', ')}).`} ${slot.poseEvidence || 'Mount placement registered against the full-resolution Aholo capture and checked in IMG_2667 and X5.'}${sizeLine(slot)}`
    };
    // Codex room revision 5 (codex-rev5.mjs): signed in, this item is drawn with Codex's piece; our model only if it has none.
    asset.ready = rev5Into('cx5-green', asset.id, owner).then(taken => taken ? {scene: null} : loadMobileModel(loader,new URL(`./wall-models/${slot.mesh}`, import.meta.url).href))
      .then(({scene}) => {
        if (!scene) return asset;
        scene.traverse(node => {
          if (node.isMesh) {
            node.castShadow = true;
            node.receiveShadow = true;
          }
        });
        owner.add(scene);
        fitTrue?.(scene);
        return asset;
      })
      .catch(error => {
        owner.removeFromParent();
        asset.loadError = error;
        return null;
      });
    modeled.push(asset);
  }
  return modeled;
}
