import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from '../mobile-assets.mjs';
// Building exterior for SWEATSHOP Build 19 (19 Dec 2026). Model from the paint-area session
// (3D-Builds/2026-12-19_claude_sweatshop-paint-area/exterior/, see its INTEGRATION.md).
// Anthony, 19 Dec 2026 (summary): finish the wood outside on the rest of the building so it looks neat, with the
// doors and windows done; detail doesn't have to be high. The three sides not in his photos use assumed siding and
// door styles (noted in each part's extras).
import {GLTFLoader} from '../vendor/GLTFLoader.js';

const MODEL = new URL('./building_exterior.glb', import.meta.url).href;
// The paint area draws the French-door wall and its corner trim from the photos; Build 19 draws its own door
// leaves and glass; the roof would cover the dollhouse view.
const HIDE = ['ext_wall_right', 'ext_corner_boards_right', 'exterior_doors_and_windows', 'ext_roof'];

// 19 Dec 2026 fix: a failed download is tried again (it loads first, right after the shop shows; mobile.mjs).
async function loadModel(url) {
  for (let attempt = 0; ; attempt++) {
    try { return await loadMobileModel(new GLTFLoader(),url); }
    catch (error) {
      if (attempt >= 7) throw error;
      console.warn('Building exterior: download failed, trying again.', error?.message ?? error);
      await new Promise(resolve => setTimeout(resolve, Math.min(15000, 1000 * 2 ** attempt)));
    }
  }
}

export async function mountBuildingExterior(shop) {
  const {scene: model} = await loadModel(MODEL);
  model.name = 'building-exterior';
  for (const name of HIDE) { const node = model.getObjectByName(name); if (node) node.visible = false; }
  // 19 Dec 2026 fix (shimmer on iPhone): the siding's outer face sits exactly on the room walls' outer face, so the two
  // fought for the same pixels while turning. A small depth offset lets the siding win; sharper texture filtering
  // stops the board lines from crawling at low angles.
  const maxAniso = shop.three.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1;
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = false; o.receiveShadow = true;
    for (const m of [].concat(o.material)) {
      m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -4;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) if (m[k]) { m[k].anisotropy = Math.min(8, maxAniso); m[k].needsUpdate = true; }
      m.needsUpdate = true;
    }
  });
  shop.three.roomRoot.add(model);
  return model;
}
