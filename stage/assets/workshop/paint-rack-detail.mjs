// Paint rack: overview / close-up levels (21 Dec 2026, Claude paint-area kit; Gabe's Codex visual review, Rec 03).
// Plugs the rack into the shared overview / close-up system (detail-levels.mjs, speed-looks session, globalThis.__sweatshopDetail).
//
// - paint_area.glb now carries a lighter rack (cans and holders simplified, see the kit's make-rack.mjs). Every one of the
//   91 cans is still its own named piece with its own tap card; only the number of triangles changed.
// - paint_rack_detail.glb holds the exact rack shapes (geometry only, no pictures). It loads the first time the camera comes
//   near the rack (or a can is tapped) and is shown while close. The pieces keep their names, cards, boxes and materials:
//   only which triangles are drawn changes.
// - On an older build without __sweatshopDetail, the exact rack is loaded right after the paint area and always shown
//   (today's look).
//
// paint-area.mjs calls connectRackDetail() after it has merged the rack pieces into their own overview meshes (rackFar).
//   merge(): merges the rack pieces (with whatever geometry they hold now) into a new group of meshes, returns it.
//   index(group): tells paint-area.mjs which merged triangles draw which piece (for taps and the selection look).
//   loadModel(url): its retrying loader (packed builds unpack meshopt; see mobile-assets.mjs).

const RACK_ROOT = name => name === 'spray_can_rack' || /^table_can_\d+$/.test(name);

// The rack's pieces in a fixed order: each rack root, then its meshes in tree order.
export function rackPieces(root) {
  const list = [];
  root.traverse(node => {
    if (!RACK_ROOT(node.name)) return;
    node.traverse(mesh => { if (mesh.isMesh) list.push(mesh); });
  });
  return list;
}

export function connectRackDetail(THREE, {model, pieces, far, url, loadModel, merge, index, near = 2.4, farDistance = 3.0, onLevel}) {
  const levels = globalThis.__sweatshopDetail;
  const farGeometry = new Map(pieces.map(piece => [piece, piece.geometry]));
  const nearGeometry = new Map();
  let nearGroup = null, level = 'overview', failed = null;
  const area = new THREE.Box3();
  model.updateMatrixWorld(true);
  for (const piece of pieces) area.expandByObject(piece);

  async function buildNear() {
    const {scene} = await loadModel(url);
    const exact = rackPieces(scene);
    if (exact.length !== pieces.length) throw Error(`rack detail has ${exact.length} pieces, expected ${pieces.length}`);
    exact.forEach((mesh, i) => {
      const piece = pieces[i];
      const name = node => { for (let t = node; t; t = t.parent) if (RACK_ROOT(t.name) || /^rack_holder|^rack_can|^table_can/.test(t.name)) return t.name; return ''; };
      if (name(mesh) !== name(piece) || (mesh.material?.name ?? '') !== (piece.material?.name ?? ''))
        throw Error(`rack detail piece ${i} is ${name(mesh)}/${mesh.material?.name}, expected ${name(piece)}/${piece.material?.name}`);
      nearGeometry.set(piece, mesh.geometry);
    });
    // Merge the exact shapes the same way as the overview ones, then put the overview shapes back on the pieces.
    for (const piece of pieces) piece.geometry = nearGeometry.get(piece);
    try { nearGroup = merge(); } finally { for (const piece of pieces) piece.geometry = farGeometry.get(piece); }
    nearGroup.name = 'paint rack (close-up, exact shapes)';
    nearGroup.visible = false;
    index(nearGroup);
    model.updateMatrixWorld(true);
    return nearGroup;
  }
  // The pieces themselves are drawn only while picked (the selection look); give them the shapes of the level shown.
  function setLevel(next) {
    level = next;
    const map = next === 'close' && nearGeometry.size ? nearGeometry : farGeometry;
    for (const piece of pieces) piece.geometry = map.get(piece);
    onLevel?.(next);
  }

  if (levels?.register) {
    const item = levels.register({id: 'paint-rack', area, overview: far, close: buildNear, near, far: farDistance,
      onLevel: next => setLevel(next)});
    return {
      item, area,
      need: () => item.need(),
      hold: on => item.hold(on),
      status: () => ({system: 'detail-levels', level: item.level, loaded: item.loaded, nearMeshes: nearGroup?.children.length ?? 0}),
    };
  }
  // Older build: no shared system. Load the exact rack now and keep it (today's look, one extra small download).
  const ready = buildNear().then(group => { far.visible = false; group.visible = true; setLevel('close'); return group; })
    .catch(error => { failed = error?.message ?? String(error); console.warn('Paint rack close-up not loaded:', failed); });
  return {
    item: null, area, ready,
    need: () => ready, hold: () => {},
    status: () => ({system: 'none (always exact)', level, loaded: Boolean(nearGroup), failed, nearMeshes: nearGroup?.children.length ?? 0}),
  };
}
