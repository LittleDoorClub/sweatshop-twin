import * as THREE from 'three';
import {mergeGeometries} from '../vendor/utils/BufferGeometryUtils.js';

// IMG_2903 shows an opaque, flared fabric shade, three lines of braid and
// long tassels. The diameter is estimated from the shade-to-shoulder ratio.
const SEGMENTS = 112;
const SCALLOPS = 8;
const TAU = Math.PI * 2;
const CENTER = [6.735, 1.331, -4.377];
const profile = [
  {r: .077, y: .004, wave: 0},
  {r: .079, y: -.036, wave: 0},
  {r: .106, y: -.084, wave: .004},
  {r: .141, y: -.118, wave: .009},
  {r: .173, y: -.165, wave: .014},
  {r: .187, y: -.210, wave: .015},
];

function point({r, y, wave}, angle) {
  const offset = Math.cos(angle * SCALLOPS);
  const radius = r * (1 + offset * .017);
  return new THREE.Vector3(radius * Math.cos(angle), y + wave * offset, radius * Math.sin(angle));
}

function weave() {
  const bytes = new Uint8Array(32 * 32 * 4);
  for (let index = 0; index < bytes.length / 4; index++) {
    const row = Math.floor(index / 32);
    const col = index % 32;
    const value = 145 + (col % 2 ? 36 : -13) + (row % 4 ? 10 : -25);
    bytes.set([value, value, value, 255], index * 4);
  }
  const texture = new THREE.DataTexture(bytes, 32, 32);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(14, 5);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function fabricGeometry() {
  const vertices = [], uv = [], faces = [];
  for (let row = 0; row < profile.length; row++) {
    for (let i = 0; i <= SEGMENTS; i++) {
      vertices.push(...point(profile[row], i * TAU / SEGMENTS).toArray());
      uv.push(i / SEGMENTS, row / (profile.length - 1));
      if (row && i) {
        const index = row * (SEGMENTS + 1) + i;
        const above = index - SEGMENTS - 1;
        faces.push(above - 1, index - 1, above, index - 1, index, above);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

function braid(row, thickness, offset) {
  const points = Array.from({length: SEGMENTS}, (_, i) => {
    const angle = i * TAU / SEGMENTS;
    const p = point({...row, r: row.r + offset}, angle);
    p.y += Math.sin(i * TAU / 4) * thickness * .4;
    return p;
  });
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), SEGMENTS, thickness, 5, true);
}

function strand(top, bottom, radius, endRadius = radius) {
  const length = top.distanceTo(bottom);
  const segment = new THREE.CylinderGeometry(radius, endRadius, length, 5);
  const direction = top.clone().sub(bottom).normalize();
  segment.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
  segment.translate(...top.clone().lerp(bottom, .5).toArray());
  return segment;
}

export function makePhotoShade() {
  const shade = new THREE.Group();
  shade.name = 'lv_photo_shade';
  shade.position.set(...CENTER);
  const gold = new THREE.MeshStandardMaterial({color: 0xd69c48, roughness: .48, metalness: .28});
  const black = new THREE.MeshStandardMaterial({color: 0x1e1514, roughness: .9});
  const fabric = new THREE.MeshStandardMaterial({
    color: 0x201716, roughness: .91, side: THREE.DoubleSide, bumpMap: weave(), bumpScale: .00018,
  });
  const cloth = new THREE.Mesh(fabricGeometry(), fabric);
  cloth.name = 'lv_shade_cloth';
  const trimParts = [
    braid(profile[0], .0024, .0006), braid(profile[3], .0028, .0011),
    braid(profile[5], .0032, .0014), braid(profile[5], .0015, .0037),
  ];
  const lower = profile.at(-1);
  const fringeParts = [];
  for (let i = 0; i < 160; i++) {
    const angle = i * TAU / 160;
    const from = point(lower, angle);
    const into = from.clone().add(new THREE.Vector3(.001, -.059 - .011 * Math.sin(i * .73) ** 2, .001));
    fringeParts.push(strand(from, into, .00155, .001));
    if (i % 4 === 0) {
      const beadTop = from.clone().add(new THREE.Vector3(.001, -.029, .001));
      trimParts.push(strand(beadTop, beadTop.clone().setY(beadTop.y - .012), .00125, .0024));
    }
  }
  for (let i = 0; i < SCALLOPS; i++) {
    const angle = (i + .5) * TAU / SCALLOPS;
    const from = point(lower, angle);
    const neck = from.clone().setY(from.y - .020);
    trimParts.push(strand(from, neck, .0034, .0048));
    for (let thread = 0; thread < 15; thread++) {
      const t = thread * TAU / 15;
      const end = neck.clone().add(new THREE.Vector3(.007 * Math.cos(t), -.083, .007 * Math.sin(t)));
      trimParts.push(strand(neck, end, .0012, .0009));
    }
  }
  const trim = new THREE.Mesh(mergeGeometries(trimParts), gold);
  trim.name = 'lv_photo_trim';
  const fringe = new THREE.Mesh(mergeGeometries(fringeParts), black);
  fringe.name = 'lv_photo_fringe';
  shade.add(cloth, trim, fringe);
  return shade;
}
