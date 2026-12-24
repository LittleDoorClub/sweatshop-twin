import {Box3, Matrix4} from 'three';

const bodyRadius = .17;
const furnitureRadius = .13;
const sweepInterval = .045;

function touchesRectangle(x, z, minX, maxX, minZ, maxZ, radius) {
  const dx = Math.max(minX - x, x - maxX, 0);
  const dz = Math.max(minZ - z, z - maxZ, 0);
  return dx * dx + dz * dz < radius * radius;
}

function fixtureFootprints(assets) {
  const fixtureBounds = new Box3();
  const partBounds = new Box3();
  const localMatrix = new Matrix4();

  return assets.flatMap(({id, owner}) => {
    if (id === 'bathroom-door' || /art|display|wall|window|tv/i.test(id)) return [];
    owner.updateWorldMatrix(true, true);
    const inverse = owner.matrixWorld.clone().invert();
    fixtureBounds.makeEmpty();
    owner.traverse(part => {
      if (!part.isMesh) return;
      // Measure the object in its own coordinates before projecting the walk circle into it.
      if (part.isInstancedMesh) {
        if (!part.boundingBox) part.computeBoundingBox();
        partBounds.copy(part.boundingBox);
      } else {
        if (!part.geometry.boundingBox) part.geometry.computeBoundingBox();
        partBounds.copy(part.geometry.boundingBox);
      }
      localMatrix.multiplyMatrices(inverse, part.matrixWorld);
      fixtureBounds.union(partBounds.applyMatrix4(localMatrix));
    });
    const {min, max} = fixtureBounds;
    if (fixtureBounds.isEmpty() || min.y >= .72 || (max.x-min.x)*(max.z-min.z) <= .15) return [];

    // Convert the camera clearance into the fixture’s local horizontal coordinates.
    const scale = Math.hypot(inverse.elements[0], inverse.elements[8]);
    return [{
      inverse, minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z,
      radius: furnitureRadius * scale
    }];
  });
}

export function createWalkCollision(shell, walls, fixtures, door) {
  const footprints = fixtureFootprints(fixtures);
  const [hingeX, hingeY] = shell.door.hinge;
  return (x, z) => {
    const y = -z;
    if (x < .12 || x > shell.width - .12 || y < .12 || y > shell.depth - .12) return true;
    if (walls.some(p => touchesRectangle(x, y, p.x0, p.x1, p.y0, p.y1, bodyRadius))) return true;

    const dx = Math.cos(door.rotation.y), dy = Math.sin(door.rotation.y);
    const t = Math.max(0, Math.min(shell.door.width, (x-hingeX)*dx + (y-hingeY)*dy));
    const fromLeafX = x - hingeX - dx*t;
    const fromLeafY = y - hingeY - dy*t;
    if (fromLeafX**2 + fromLeafY**2 < (bodyRadius + .025)**2) return true;

    return footprints.some(({inverse, minX, maxX, minZ, maxZ, radius}) => {
      const m = inverse.elements;
      const localX = m[0]*x + m[8]*z + m[12];
      const localZ = m[2]*x + m[10]*z + m[14];
      return touchesRectangle(localX, localZ, minX, maxX, minZ, maxZ, radius);
    });
  };
}

export function sweepWalk(fromX, fromZ, toX, toZ, blocked) {
  const dx = toX - fromX, dz = toZ - fromZ;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / sweepInterval));
  let x = fromX, z = fromZ;
  for (let i = 0; i < steps; i++) {
    if (!blocked(x + dx/steps, z)) x += dx/steps;
    if (!blocked(x, z + dz/steps)) z += dz/steps;
  }
  return [x, z];
}

export function resolveWalkTranslation(position, delta, blocked) {
  const [x, z] = sweepWalk(position.x, position.z, position.x + delta.x, position.z + delta.z, blocked);
  return [x, Math.max(1.22, Math.min(position.y + delta.y, 1.80)), z];
}

export function clearInspectionPoint(x, z, targetX, targetZ, blocked) {
  const dx = x - targetX, dz = z - targetZ;
  const distance = Math.hypot(dx, dz);
  for (let extra = 0; extra <= 2.4; extra += .075) {
    const candidateX = x + dx * extra / distance;
    const candidateZ = z + dz * extra / distance;
    if (!blocked(candidateX, candidateZ)) return [candidateX, candidateZ];
  }
  return null;
}

// Camera controller v2 (20 Dec 2026): the eye height is part of every walk step (audit P1-b resolver contract:
// resolveWalk({previous, proposed, requestedEyeHeightMeters, dt, unitsPerMeter}) -> {position, eyeHeightMeters}).
// The floor is the flat Build 07 slab. Things under the ceiling (track lights, recessed lenses, LED strings) cap how
// high the eye can go below them, and a cap lower than the eye blocks walking in under it, like a wall at head height.
// At the usual 1.56 m eye nothing overhead is near, so walking is exactly as before.
export function createOverheadCaps(objects, {ceilingY, clearance = .10, ceilingClearance = .15, pad = .12} = {}) {
  const boxes = [];
  const local = new Box3(), instance = new Matrix4(), world = new Matrix4();
  for (const object of objects) {
    object.updateWorldMatrix(true, true);
    object.traverse(node => {
      if (!node.isMesh || !node.geometry) return;
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      const count = node.isInstancedMesh ? node.count : 1;
      for (let i = 0; i < count; i++) {
        if (node.isInstancedMesh) { node.getMatrixAt(i, instance); world.multiplyMatrices(node.matrixWorld, instance); }
        else world.copy(node.matrixWorld);
        boxes.push(local.copy(node.geometry.boundingBox).applyMatrix4(world).clone());
      }
    });
  }
  const top = Number.isFinite(ceilingY) ? ceilingY - ceilingClearance : Infinity;
  const capAt = (x, z) => {
    let cap = top;
    for (const b of boxes)
      if (x >= b.min.x - pad && x <= b.max.x + pad && z >= b.min.z - pad && z <= b.max.z + pad) cap = Math.min(cap, b.min.y - clearance);
    return cap;
  };
  capAt.boxes = boxes.length;
  return capAt;
}

export function createWalkResolver({blocked, capAt = () => Infinity, floorHeightAt = () => 0, eyeMinMeters, eyeMaxMeters}) {
  return ({previous, proposed, requestedEyeHeightMeters}) => {
    let eye = Math.min(Math.max(requestedEyeHeightMeters, eyeMinMeters), eyeMaxMeters);
    eye = Math.max(eyeMinMeters, Math.min(eye, capAt(previous.x, previous.z) - floorHeightAt(previous.x, previous.z)));
    const fits = (x, z) => !blocked(x, z) && floorHeightAt(x, z) + eye <= capAt(x, z) + 1e-9;
    const [x, z] = sweepWalk(previous.x, previous.z, proposed.x, proposed.z, (x, z) => !fits(x, z));
    return {position: previous.clone().set(x, floorHeightAt(x, z) + eye, z), eyeHeightMeters: eye};
  };
}
