// Neutral work light over the paint rack (21 Dec 2026, Claude paint-area kit; Gabe's Codex visual review, Rec 10:
// "a shaded strip above the rack, softer metal, keep the room's colored light off the swatches").
//
// What it does, only to the paint area's own materials (nothing else in the shop changes, no shader of the shop is rebuilt):
//  1. A shaded LED strip fixture over the rack (aluminum channel + diffuser). It lights the rack with a neutral white
//     (about 5000 K) from the strip's whole length, fading out within about 1.9 m. It is NOT a three.js light: it is
//     computed in the paint materials' own shader, so no light is added, removed or toggled in the scene, no lit
//     material elsewhere recompiles, and nothing new casts a shadow. Its strength is a uniform (setLevel / intensity).
//  2. The shop's colored point lights (the blue-violet LED wash, room.mjs) no longer reach the paint area. They are
//     inside the shop, behind the wall, so physically they cannot light the rack; three.js lights have no walls.
//  3. Swatches (caps, labels, actuators) take the sky/ground fill as plain white of the same brightness, so the warm
//     ground bounce does not tint the paint colors. Their base colors and label pictures are not touched.
//  4. Softer metal: chrome, tin, brass, steel and metallic labels get at most 0.8 metalness, at least 0.32 roughness and
//     a weaker sky reflection (envMapIntensity 0.95 instead of 1.25). Base colors are unchanged.
//
// Use (paint-area.mjs, right after its metalReflection loop, before the pieces are merged and compiled):
//   import {applyWorkLight} from './paint-worklight.mjs';
//   const workLight = applyWorkLight(THREE, model, {shop});
// Then workLight.status() for tests, workLight.intensity (0..) to change its strength, workLight.dispose().
// Turn off for a comparison: ?worklight=0 in the address.

const VERSION = 'paint-worklight-1';
const SWATCH = /^(cap_|label|act_)/;               // paint colors a person reads off the can
const METAL_MAX = .8, ROUGH_MIN = .32, ENV = .95;

export function applyWorkLight(THREE, model, {shop = null, color = 0xfff6ec, strength = 2.0, range = 1.9} = {}) {
  const off = new URLSearchParams(globalThis.location?.search ?? '').get('worklight') === '0';
  const rack = model.getObjectByName('spray_can_rack');
  if (off || !rack) return {status: () => ({on: false, reason: off ? 'off by ?worklight=0' : 'no spray_can_rack'}), set intensity(v) {}, get intensity() { return 0; }, dispose() {}};

  // Where the strip goes, in the model's own frame (metres; +X out of the wall, +Y up, +Z along the wall).
  model.updateMatrixWorld(true);
  const toModel = model.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  rack.traverse(node => {
    if (!node.isMesh) return;
    node.geometry.computeBoundingBox();
    box.union(node.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toModel, node.matrixWorld)));
  });
  const length = box.max.z - box.min.z + .1, mid = (box.min.z + box.max.z) / 2;
  const height = box.max.y + .17, out = Math.min(.24, Math.max(.16, box.max.x * .55));

  // The fixture: an aluminum channel with a white diffuser on its underside, on two short wall arms.
  const fixture = new THREE.Group();
  fixture.name = 'paint_work_light';
  const alu = new THREE.MeshStandardMaterial({name: 'worklight_housing', color: 0x8d9399, metalness: .45, roughness: .5});
  const glow = new THREE.MeshBasicMaterial({name: 'worklight_diffuser', color: 0xfffbf4});
  const channel = new THREE.Mesh(new THREE.BoxGeometry(.055, .028, length), alu);
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(.04, .004, length - .01), glow);
  diffuser.position.y = -.016;
  channel.add(diffuser);
  // The lens wraps a little onto the outer face, so the strip reads as a light from the patio side too.
  const lip = new THREE.Mesh(new THREE.BoxGeometry(.004, .012, length - .01), glow);
  lip.position.set(.029, -.008, 0);
  channel.add(lip);
  channel.position.set(out, height, mid);
  channel.rotation.z = -.32; // tipped toward the rack
  fixture.add(channel);
  for (const z of [box.min.z + .08, box.max.z - .08]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(out, .016, .02), alu);
    arm.position.set(out / 2, height + .006, z);
    fixture.add(arm);
  }
  fixture.traverse(node => { if (node.isMesh) { node.castShadow = false; node.receiveShadow = false; } });
  model.add(fixture);
  fixture.updateMatrixWorld(true);

  // Strip ends and its "down" (where the diffuser faces) in world space; the shader moves them into view space.
  const a = new THREE.Vector3(out, height - .02, box.min.z - .03).applyMatrix4(model.matrixWorld);
  const b = new THREE.Vector3(out, height - .02, box.max.z + .03).applyMatrix4(model.matrixWorld);
  const down = new THREE.Vector3(Math.sin(.32), -Math.cos(.32), 0).transformDirection(model.matrixWorld);
  const linear = new THREE.Color(color); // three.js colors are linear inside the renderer
  const uniforms = {
    paintStripA: {value: a}, paintStripB: {value: b}, paintStripDown: {value: down},
    paintStripColor: {value: new THREE.Vector3(linear.r, linear.g, linear.b).multiplyScalar(strength)},
    paintStripRange: {value: range},
  };
  const base = uniforms.paintStripColor.value.clone();
  let intensity = 1, follow = 1;
  const apply = () => uniforms.paintStripColor.value.copy(base).multiplyScalar(intensity * follow);

  const STRIP = `
#if defined( RE_Direct )
{
  vec3 stripA = ( viewMatrix * vec4( paintStripA, 1.0 ) ).xyz;
  vec3 stripB = ( viewMatrix * vec4( paintStripB, 1.0 ) ).xyz;
  vec3 stripDown = normalize( ( viewMatrix * vec4( paintStripDown, 0.0 ) ).xyz );
  vec3 stripAB = stripB - stripA;
  float stripT = clamp( dot( geometryPosition - stripA, stripAB ) / dot( stripAB, stripAB ), 0.0, 1.0 );
  vec3 stripL = stripA + stripAB * stripT - geometryPosition;
  float stripD = max( length( stripL ), 1e-4 );
  directLight.direction = stripL / stripD;
  float stripShade = smoothstep( 0.0, 0.5, dot( - directLight.direction, stripDown ) );
  directLight.color = paintStripColor * stripShade * getDistanceAttenuation( stripD, paintStripRange, 2.0 );
  directLight.visible = true;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#endif
`;
  const NEUTRAL = `
#if defined( RE_IndirectDiffuse )
  irradiance = vec3( dot( irradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) );
#endif
`;
  const patched = new Set();
  let skipped = 0, metals = 0, swatches = 0;
  function patch(material) {
    if (patched.has(material) || !material.isMeshStandardMaterial) { if (!material.isMeshStandardMaterial) skipped++; return; }
    patched.add(material);
    const swatch = SWATCH.test(material.name);
    if (swatch) swatches++;
    if (material.metalness >= .5) {
      metals++;
      material.metalness = Math.min(material.metalness, METAL_MAX);
      material.roughness = Math.max(material.roughness, ROUGH_MIN);
      if (material.envMap) material.envMapIntensity = Math.min(material.envMapIntensity, ENV);
    }
    const own = material.onBeforeCompile, ownKey = material.customProgramCacheKey.bind(material);
    // Written so a copy keeps it (selection-look.mjs clones a picked piece's materials and calls this with the copy).
    material.onBeforeCompile = function (shader, renderer) {
      own.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      let chunk = THREE.ShaderChunk.lights_fragment_begin;
      const room = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';
      const rect = '#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )';
      if (chunk.includes(room)) chunk = chunk.replace(room, '#if 0 // paint area: the shop\'s colored point lights stay inside the shop');
      if (chunk.includes(rect)) chunk = chunk.replace(rect, STRIP + rect);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 paintStripA;\nuniform vec3 paintStripB;\nuniform vec3 paintStripDown;\nuniform vec3 paintStripColor;\nuniform float paintStripRange;')
        .replace('#include <lights_fragment_begin>', chunk + (swatch ? NEUTRAL : ''));
    };
    material.customProgramCacheKey = () => ownKey() + '|' + VERSION + (swatch ? 's' : '');
    material.needsUpdate = true;
  }
  model.traverse(node => {
    if (!node.isMesh || fixture === node || node.parent === channel || node.parent === fixture) return;
    for (const material of [node.material].flat()) if (material) patch(material);
  });

  // Follow the shop's sun: when the selection look dims the scene, the work light dims with it.
  let sun = null, sunBase = 0, untick = null;
  shop?.three?.scene?.traverse(node => { if (!sun && node.isDirectionalLight && node.castShadow) sun = node; });
  if (sun) sunBase = sun.intensity;
  if (shop?.onTick && sun && sunBase > 0) untick = shop.onTick(() => {
    const next = Math.min(1, sun.intensity / sunBase);
    if (Math.abs(next - follow) > 1e-3) { follow = next; apply(); }
  });

  const controller = {
    fixture, uniforms,
    get intensity() { return intensity; },
    set intensity(value) { intensity = Math.max(0, +value || 0); apply(); },
    status: () => ({on: true, version: VERSION, materials: patched.size, swatches, metals, skipped,
      strip: {a: a.toArray().map(v => +v.toFixed(3)), b: b.toArray().map(v => +v.toFixed(3))}, intensity, follow}),
    dispose() { untick?.(); fixture.removeFromParent(); },
  };
  globalThis.__sweatshopPaintWorkLight = controller; // for tests: status(), intensity
  return controller;
}
