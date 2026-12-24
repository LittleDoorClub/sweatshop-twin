import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from './mobile-assets.mjs';
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {whiteWall} from './white-wall-models/white-wall-data.mjs';
import {rev5Into, rev5Extras} from './codex-rev5.mjs'; // Codex room revision 5 pieces, signed in only (21 Dec 2026)

export function placeWhiteWallFrames(root) {
  const loader = new GLTFLoader();
  const sources = new Map();
  rev5Extras('cx5-white', root); // Codex room revision 5: its added white-wall frames, plain shapes with no card
  return whiteWall.mounts.map(slot => {
    const owner = new THREE.Group();
    owner.name = slot.name;
    owner.position.set(whiteWall.wallSurfaceX, slot.centerY, slot.centerZ);
    owner.rotation.y = -Math.PI / 2;
    owner.rotateZ(THREE.MathUtils.degToRad(slot.roll));
    owner.scale.setScalar(slot.mountScale);
    root.add(owner);

    const asset = {
      id: `white-wall-${String(slot.id).padStart(2, '0')}`,
      name: slot.name,
      owner,
      detail: `Gabe’s source print ${slot.print}. ${slot.reason} Wall placement follows the capture and finish follows the reference photography.`
        // True size (19 Dec 2026): mountScale makes the frame the size of Gabe's CURRENT frame file (slot.trueSize).
        + (slot.trueSize ? ` Shown at true size: ${Math.round(slot.trueSize.mm[0])} × ${Math.round(slot.trueSize.mm[1])} mm, from Gabe’s current print file.` : '')
    };
    const source = () => {
      if (!sources.has(slot.mesh)) {
        const url = new URL(`./white-wall-models/${slot.mesh}`, import.meta.url).href;
        sources.set(slot.mesh, loadMobileModel(loader,url));
      }
      return sources.get(slot.mesh);
    };
    // Codex room revision 5 (codex-rev5.mjs): signed in, this frame is drawn with Codex's piece; our model only if it has none.
    asset.ready = rev5Into('cx5-white', asset.id, owner).then(taken => taken ? {scene: null} : source()).then(({scene}) => {
      if (!scene) return asset;
      const model = scene.clone(); detailForClone(scene,model);
      const finish = new THREE.MeshStandardMaterial({
        color:slot.color, roughness:.83, metalness:.12, flatShading:true
      });
      model.traverse(node => {
        if (!node.isMesh) return;
        node.material = finish;
        node.castShadow = true;
        node.receiveShadow = true;
      });
      owner.add(model);
      return asset;
    }).catch(error => {
      owner.removeFromParent();
      asset.loadError = error;
      return null;
    });
    return asset;
  });
}
