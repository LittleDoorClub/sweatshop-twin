import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from './mobile-assets.mjs';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { lockPose } from './graboid-locks/motion.mjs';

export const KIT_SOURCE = Object.freeze({
  revision: 'Archived framed Graboid 30° assembly',
  sha256: 'fc24275abbf39df627dfea60e49e25c7f6296570b1ea8b7361a941bbb34b22a6',
  asset: './rehearsal/assets/graboid-keyed-exact.glb',
  units: 'm',
  backing: './assets/graboid-solid-cozy-backing.glb',
  backingSource: 'Original engraved Cozy AF stock restored inside the four archived window masks',
});

const component = Object.freeze({
  Frame: { id: 'M001', color: 0xd4c7ad },
  Backing: { id: 'M002', color: 0xc4bbab },
  Felt: { id: 'felt', color: 0xa13127 },
  Sculpture: { id: 'M003', color: 0xd0c1a6 },
});
// True size, 19 Dec 2026. Anthony, 19 Dec 2026 (summary): sizes come from the 3D print files, not pictures; Gabe (relayed
// the same day, summary): use the most recent files. The archived kit's sculpture is magnet-sized (67.4 x 94.8 x 63.9 mm,
// the same as Graboid Magnet PRINT.stl) and its frame is 159.8 mm square. The newest files:
// - Sculpture: Graboid Keepsake - Main Body - Thick Fangs PRINT!.stl (16 Dec, CURRENT): 97.0 x 92.0 x 136.3 mm.
// - Frame: Gabe's Print Index puts the keepsake frame and backing on HOLD, so the 17 Dec REVIEW ONLY frame is skipped and
//   the newest frame not on hold, Graboid Frame OG.stl (16 Dec), is used: 161.5 x 161.5 x 10.3 mm (same outside size).
// - Backing and felt: every Graboid keepsake backing is on HOLD, so they scale with the frame and stay seated in it.
// Each mesh is scaled in place: the sculpture about its key axis and its rear face, the others about their centre and rear.
export const TRUE_SIZE = Object.freeze({
  Frame: {mm: [161.5, 161.5, 10.3], file: '01 Products/Graboid Keepsake/Graboid Frame OG.stl'},
  Sculpture: {mm: [97.0, 92.0, 136.3], file: '01 Products/Graboid Keepsake/Graboid Keepsake - Main Body - Thick Fangs PRINT!.stl'},
});
const frameSpace = .152;
const feltSpace = .056;
const sculptureSpace = .234;
// The keyed sculpture turns about the actual backing key, not its mesh centroid.
const keyZ = -.005;

const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => {
  const p = clamp(value);
  return p * p * (3 - 2 * p);
};
const mix = (a, b, t) => a + (b - a) * t;

export function alignedPose(phase, progress = 1) {
  const t = clamp(progress);
  switch (phase) {
    case 'spread':
      return {frameY:frameSpace*t,backingY:0,feltY:feltSpace*t,
        sculptureY:sculptureSpace*t,sculptureAngle:0,backingAngle:0};
    case 'exploded':
      return {
        frameY: frameSpace, backingY: 0, feltY: feltSpace, sculptureY: sculptureSpace,
        sculptureAngle: -30, backingAngle: 0,
      };
    case 'felt': {
      const archived = lockPose(mix(2, 5.1, t));
      return {
        frameY: frameSpace, backingY: 0, feltY: archived.feltDepth, sculptureY: sculptureSpace,
        sculptureAngle: archived.sculptureAngle || 0, backingAngle: 0,
      };
    }
    case 'sculpture': {
      const approach = .24;
      const archived = lockPose(mix(5.3, 11.3, clamp((t - approach) / (1 - approach))));
      return {
        frameY: frameSpace, backingY: 0, feltY: 0,
        sculptureY: archived.sculptureDepth + (sculptureSpace - .109) * (1 - ease(t / approach)),
        sculptureAngle: archived.sculptureAngle || 0, backingAngle: 0,
      };
    }
    case 'frame': {
      const approach = .27;
      const archived = lockPose(mix(12, 18.65, clamp((t - approach) / (1 - approach))));
      const frameY = mix(frameSpace, .081, ease(t / approach)) * (1 - ease((t - .9) / .1));
      return {
        frameY, backingY: t < approach ? 0 : Math.max(0, frameY + archived.carrierDepth),
        feltY: 0, sculptureY: 0, sculptureAngle: 0,
        backingAngle: (t < approach ? -7 * ease(t / approach) : archived.carrierAngle) || 0,
      };
    }
    case 'done':
      return { frameY: 0, backingY: 0, feltY: 0, sculptureY: 0, sculptureAngle: 0, backingAngle: 0 };
    default:
      throw new RangeError('Unknown assembly phase: ' + phase);
  }
}

function atAnchor(target, anchor) {
  return anchor?.isVector3 ? target.copy(anchor) : target.fromArray(anchor);
}

export async function createKit(THREE, scene, anchor) {
  const { scene: archive } = await loadMobileModel(new GLTFLoader(),new URL(KIT_SOURCE.asset, import.meta.url).href);
  const {scene:restored}=await loadMobileModel(new GLTFLoader(),new URL('./assets/graboid-solid-cozy-backing.glb',import.meta.url).href);
  const solidBacking=restored.getObjectByName('Backing');
  if(!solidBacking?.isMesh)throw Error('The verified Cozy backing mesh could not be loaded.');
  const group = new THREE.Group();
  const rear = new THREE.Group();
  const sculpturePivot = new THREE.Group();
  const rest = atAnchor(new THREE.Vector3(), anchor);
  const parts = {};
  const byId = new Map();
  group.name = 'Aligned Graboid · M001 + M002 + Felt + M003';
  rear.name = 'Backing turn about frame center';
  sculpturePivot.name = 'Sculpture turn about key';
  group.add(rear);
  rear.add(sculpturePivot);

  const trueSize = {};
  for (const [name, { id, color }] of Object.entries(component)) {
    const mesh = name==='Backing'?solidBacking:archive.getObjectByName(name);
    if (!mesh?.isMesh) throw new Error('Missing archived Graboid component: ' + name);
    if (!mesh.geometry.hasAttribute('normal')) mesh.geometry.computeVertexNormals();
    mesh.geometry.computeBoundingBox();
    trueSize[name] = mesh.geometry.boundingBox;
    mesh.material = new THREE.MeshStandardMaterial({ color, roughness: .72, metalness: .02 });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.assetId = id;
    parts[name] = mesh;
    byId.set(id, mesh);
  }
  // Scale each part's geometry to its print file (see TRUE_SIZE). Y is the depth away from the backing.
  const fitFactor = (box, mm) => {
    const have = box.getSize(new THREE.Vector3()).toArray().sort((a, b) => b - a);
    const want = [...mm].sort((a, b) => b - a).map(v => v / 1000);
    return (want[0] / have[0] + want[1] / have[1]) / 2;
  };
  const frameFactor = fitFactor(trueSize.Frame, TRUE_SIZE.Frame.mm);
  const sculptureFactor = fitFactor(trueSize.Sculpture, TRUE_SIZE.Sculpture.mm);
  for (const [name, mesh] of Object.entries(parts)) {
    const box = trueSize[name], f = name === 'Sculpture' ? sculptureFactor : frameFactor;
    const pivot = name === 'Sculpture' ? new THREE.Vector3(0, box.min.y, keyZ)
      : new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
    mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z).scale(f, f, f).translate(pivot.x, pivot.y, pivot.z);
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  }
  group.add(parts.Frame);
  rear.add(parts.Backing, parts.Felt);
  sculpturePivot.add(parts.Sculpture);
  const guide = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, .01, 0), new THREE.Vector3(0, .25, 0)]),
    new THREE.LineDashedMaterial({ color: 0xe6bc80, dashSize: .008, gapSize: .006, opacity: .55, transparent: true }),
  );
  guide.computeLineDistances();
  guide.name = 'Exploded alignment axis';
  group.add(guide);
  scene.add(group);

  let selected = null;
  function resetAnchor() {
    group.position.copy(rest);
    group.rotation.set(0, 0, 0);
  }
  function setPose(phase, progress = 1) {
    const pose = alignedPose(phase, progress);
    if (selected) resetAnchor();
    selected = null;
    group.visible = true;
    for (const mesh of Object.values(parts)) mesh.visible = true;
    guide.visible = phase === 'exploded' || phase === 'felt' || phase === 'spread' && progress>.1;
    parts.Frame.position.set(0, pose.frameY, 0);
    rear.position.set(0, pose.backingY, 0);
    rear.rotation.y = THREE.MathUtils.degToRad(pose.backingAngle);
    parts.Felt.position.set(0, pose.feltY, 0);
    sculpturePivot.position.set(0, pose.sculptureY, keyZ);
    sculpturePivot.rotation.y = THREE.MathUtils.degToRad(pose.sculptureAngle);
    parts.Sculpture.position.set(0, 0, -keyZ);
    return pose;
  }
  function getPart(id) {
    return parts[id] ?? byId.get(id) ?? null;
  }
  function selectPart(id, position = rest) {
    const chosen = getPart(id);
    if (!chosen) throw new RangeError('Unknown Graboid component: ' + id);
    setPose('done');
    resetAnchor();
    atAnchor(group.position, position);
    for (const mesh of Object.values(parts)) mesh.visible = mesh === chosen;
    selected = chosen.userData.assetId;
    return chosen;
  }
  function inspectionBounds(target = new THREE.Box3()) {
    target.makeEmpty();
    group.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    for (const mesh of Object.values(parts)) {
      if (mesh.visible) target.union(box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
    }
    return target;
  }
  function assembled() {
    return setPose('done');
  }
  resetAnchor();
  setPose('exploded');
  group.visible = false;
  return { group, parts, setPose, selectPart, getPart, assembled, resetAnchor, inspectionBounds, source: KIT_SOURCE };
}
