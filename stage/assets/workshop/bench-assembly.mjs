export const benchAssemblySteps = Object.freeze([
  ['setup', 'Felt roll · photo-colored catalog substitute', 'plug', 1700],
  ['unroll', 'Unroll adhesive-backed felt', 'plug', 2500],
  ['lay-backing', 'Set the backing key-side up for tracing', 'plug', 1900],
  ['trim', 'Trace the backing with its key facing up', 'plug', 4900],
  ['transfer', 'Archived key opening · shop prep unconfirmed', 'plug', 2150],
  ['rear-glue', 'Glue on the sculpture rear · interim bottle', 'plug', 3800],
  ['sculpture', 'Seat the sculpture key and turn 30°', 'spin', 3250],
  ['frame', 'Seat the backing in the frame and turn 7°', 'spin', 2800],
]);

const clamp = value => Math.min(1, Math.max(0, value));
const eased = value => {
  const p = clamp(value);
  return p * p * (3 - 2 * p);
};
const mix = (a, b, t) => a + (b - a) * t;
const turn = Math.PI * 2;
const bearing = point => (Math.atan2(point.y,point.x) + turn) % turn;

// Project every triangle edge and take the farthest intersection along each
// angular ray. Bucket edges by their angular span to avoid scanning the whole
// mesh for every direction. Opposite endpoint order leaves the same span.
function backingOutline(THREE, geometry, feltOuter) {
  const vertices = geometry.attributes.position;
  const indices = geometry.index;
  const points = Array.from({length: vertices.count}, (_, i) =>
    new THREE.Vector2(vertices.getX(i), vertices.getZ(i)));
  const edges = new Map();
  for (let i = 0; i < (indices?.count ?? points.length); i += 3) {
    const face = [0, 1, 2].map(offset => indices ? indices.getX(i + offset) : i + offset);
    for (let j = 0; j < 3; j++) {
      const a = face[j], b = face[(j + 1) % 3];
      edges.set(a < b ? a + ':' + b : b + ':' + a, [points[a], points[b]]);
    }
  }
  const bins = Array.from({length:360},() => []);
  const binFor = angle => Math.floor(angle / turn * bins.length);
  const wrapped = i => (i + bins.length) % bins.length;
  for (const edge of edges.values()) {
    let [lo,hi] = edge.map(bearing).sort((a,b) => a-b);
    if (hi-lo > Math.PI) [lo,hi] = [hi,lo+turn];
    for (let i=binFor(lo)-1;i<=binFor(hi)+1;i++) bins[wrapped(i)].push(edge);
  }
  const angleOf = point => bearing(point).toFixed(6);
  const cornerAngles = [[.118,.107],[.118,-.107],[-.118,.107],[-.118,-.107]]
    .map(([x,z]) => angleOf(new THREE.Vector2(x,z)));
  const angles = [...new Set([...points.map(angleOf),...feltOuter.map(angleOf),...cornerAngles,
    ...Array.from({length:360},(_,i) => (i * turn / 360).toFixed(6))])]
    .map(Number).sort((a,b) => a-b);
  const outline = angles.map(angle => pointOnRim(THREE,angle,bins[wrapped(binFor(angle))]));
  const feltRadius = maxRadius(feltOuter);
  if (outline.some(point => point.length() <= feltRadius)) {
    throw new Error('Projected backing trim entered the archived felt footprint');
  }
  const separated = [outline[0]];
  for (const point of outline.slice(1)) {
    if (point.distanceTo(separated.at(-1)) > .00002) separated.push(point);
  }
  if (separated.at(-1).distanceTo(separated[0]) <= .00002) separated.pop();
  return separated;
}

function pointOnRim(THREE, angle, edges) {
  const dx = Math.cos(angle), dz = Math.sin(angle);
  let outer = 0;
  for (const [a,b] of edges) {
    const x = b.x - a.x, z = b.y - a.y;
    const denominator = dx*z - dz*x;
    if (Math.abs(denominator) < 1e-13) continue;
    const edgeT = (a.x*dz - a.y*dx) / denominator;
    if (edgeT < -1e-5 || edgeT > 1.00001) continue;
    outer = Math.max(outer,(a.x*z - a.y*x) / denominator);
  }
  if (!outer) throw new Error('Missing mesh rim at ' + angle);
  return new THREE.Vector2(outer*dx,outer*dz);
}

// Recover the two original felt boundary loops from the top face. Its small
// interior loop is the archived key opening, including the entry notch.
function feltBoundaries(THREE, geometry) {
  const vertices = geometry.attributes.position;
  const ids = geometry.index;
  const top = geometry.boundingBox.max.y;
  const edges = new Map(), points = new Map(), neighbors = new Map();
  const key = id => {
    const x = vertices.getX(id), z = vertices.getZ(id);
    const label = x.toFixed(7) + ',' + z.toFixed(7);
    points.set(label, new THREE.Vector2(x,z));
    return label;
  };
  for (let i = 0; i < ids.count; i += 3) {
    const face = [ids.getX(i), ids.getX(i + 1), ids.getX(i + 2)];
    if (!face.every(id => Math.abs(vertices.getY(id) - top) < 1e-7)) continue;
    const loop = face.map(key);
    for (let j = 0; j < 3; j++) {
      const a = loop[j], b = loop[(j + 1) % 3], label = [a, b].sort().join(':');
      if (edges.has(label)) edges.delete(label);
      else edges.set(label, [a,b]);
    }
  }
  function add(a,b) {
    if (!neighbors.has(a)) neighbors.set(a, []);
    neighbors.get(a).push(b);
  }
  for(const [a,b] of edges.values()) { add(a,b); add(b,a); }
  const loops = [];
  while (neighbors.size) {
    const loop = [];
    let current = neighbors.keys().next().value;
    while (neighbors.has(current)) {
      loop.push(points.get(current));
      const next = neighbors.get(current).find(point => neighbors.has(point));
      neighbors.delete(current);
      current = next;
    }
    loops.push(loop);
  }
  if(loops.length !== 2) throw new Error('Missing archived felt key outline');
  return loops.sort((a,b) => maxRadius(b) - maxRadius(a));
}

function maxRadius(points) {
  return Math.max(...points.map(point => point.length()));
}

// Build strips between corresponding rays, which keeps the archived felt
// center intact and avoids triangulating across the narrow contour tabs.
function ringGeometry(THREE, outer, inner, y, depth) {
  const top = [], sides = [];
  const point = (ring,i,height) => [ring[i].x,height,ring[i].y];
  const quad = (array,a,b,c,d) => array.push(...a,...b,...c,...a,...c,...d);
  for (let i=0;i<outer.length;i++) {
    const j=(i+1)%outer.length, hi=y+depth;
    const ao=point(outer,i,y), bo=point(outer,j,y);
    const ai=point(inner,i,y), bi=point(inner,j,y);
    const co=point(outer,i,hi), do_=point(outer,j,hi);
    const ci=point(inner,i,hi), di=point(inner,j,hi);
    quad(top,co,ci,di,do_);
    quad(sides,ao,bo,bi,ai);
    quad(sides,ao,co,do_,bo);
    quad(sides,ci,ai,bi,di);
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute([...top,...sides],3));
  mesh.addGroup(0,top.length/3,0);
  mesh.addGroup(top.length/3,sides.length/3,1);
  mesh.computeVertexNormals();
  return mesh;
}

export function createBenchAssembly(THREE, scene, kit, prepCenter, assemblyCenter, feltRoll, benchFixture) {
  const prep = new THREE.Vector3().fromArray(prepCenter);
  const assembly = new THREE.Vector3().fromArray(assemblyCenter);
  const props = new THREE.Group();
  props.name = 'Graboid bench rehearsal · stock and bottle unverified';
  scene.add(props);
  const local = new THREE.Group();
  local.position.copy(prep);
  props.add(local);
  const originalFeltMaterial = kit.parts.Felt.material;
  const nylon = originalFeltMaterial.clone();
  nylon.color.setHex(0xcf1353, THREE.SRGBColorSpace);
  const stockWidth = .45;
  const feedEdge = .274;
  const rollRadius = .044601;
  const cutZ = .022;
  const feedEnd = {single:-.122,batch:-.438};
  const setupRoll = feltRoll;
  setupRoll.visible = false;
  setupRoll.scale.setScalar(1);
  setupRoll.position.set(0,0,0);
  setupRoll.rotation.set(0,-Math.PI/2,0);
  local.add(setupRoll);
  scene.updateMatrixWorld(true);
  const staticFootprint = new THREE.Box3().setFromObject(setupRoll,true);
  const stagingEnvelope = new THREE.Box3(
    prep.clone().add(new THREE.Vector3(feedEnd.batch-rollRadius,-.001,-stockWidth/2)),
    prep.clone().add(new THREE.Vector3(feedEdge,.091,stockWidth/2)));
  const worktopBounds = benchFixture.children.filter(child=>child.isGroup).flatMap(group=>
    group.children.filter(child=>child.isMesh).map(child=>new THREE.Box3().setFromObject(child,true)));
  const fits = (outer,inner)=>['x','z'].every(axis=>outer.min[axis]<=inner.min[axis]&&outer.max[axis]>=inner.max[axis]);
  const worktop = worktopBounds.find(box=>fits(box,stagingEnvelope)&&Math.abs(box.max.y-prep.y)<.004);
  if (!worktop || !fits(worktop,staticFootprint) || Math.abs(staticFootprint.min.y-prep.y)>.0005) {
    throw new Error('Felt-roll staging does not fit the registered worktop.');
  }
  const looseProps = benchFixture.children.filter(node=>node.isMesh&&node.visible&&
    new THREE.Box3().setFromObject(node,true).intersectsBox(stagingEnvelope));
  const clearance = Object.freeze({
    worktopMin:worktop.min.toArray(),worktopMax:worktop.max.toArray(),
    staticMin:staticFootprint.min.toArray(),staticMax:staticFootprint.max.toArray(),
    animationMin:stagingEnvelope.min.toArray(),animationMax:stagingEnvelope.max.toArray(),
    tabletopGapMm:(staticFootprint.min.y-worktop.max.y)*1000,
    clearedPropCount:looseProps.length
  });
  const adhesive = new THREE.MeshStandardMaterial({color:0xaf8859,roughness:.85});
  const cream = new THREE.MeshStandardMaterial({color:0xddc2a0,roughness:.85});
  const steel = new THREE.MeshStandardMaterial({color:0xa6acaa,metalness:.64,roughness:.31});
  const polymer = new THREE.MeshStandardMaterial({color:0x263437,roughness:.72});
  const originalFelt = kit.parts.Felt.geometry;
  const originalBacking = kit.parts.Backing.material;
  const prepBacking = originalBacking.clone();
  prepBacking.color.setHex(0xa99b84);
  // Tone the real debossed surface in the prep shot so the close view can read
  // the engraving even under broad room lighting.
  prepBacking.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 benchBackingPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nbenchBackingPosition = position;');
    shader.fragmentShader = 'varying vec3 benchBackingPosition;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n' +
      'float engraving = smoothstep(.00022,.00062,benchBackingPosition.y) * (1.0-smoothstep(.054,.057,length(benchBackingPosition.xz)));\n' +
      'diffuseColor.rgb *= mix(1.0,.48,engraving);');
  };
  const [feltOuter,feltKeyOpening] = feltBoundaries(THREE,originalFelt);
  const rim = backingOutline(THREE,kit.parts.Backing.geometry,feltOuter);
  const feltEdges = feltOuter.map((point,i) => [point,feltOuter[(i+1)%feltOuter.length]]);
  const trimGeometry = Object.freeze({
    samples:rim.length,
    minimumRadiusMm:Math.min(...rim.map(point=>point.length()))*1000,
    maximumRadiusMm:maxRadius(rim)*1000,
    largestSegmentMm:Math.max(...rim.map((point,i)=>point.distanceTo(rim[(i+1)%rim.length])))*1000,
  });
  const feltBottom = originalFelt.boundingBox.min.y;
  const feltDepth = originalFelt.boundingBox.max.y - feltBottom;
  const extensionInner = rim.map(point =>
    pointOnRim(THREE,Math.atan2(point.y,point.x),feltEdges).multiplyScalar(.998));
  const extension = new THREE.Mesh(ringGeometry(THREE,rim,extensionInner,feltBottom,feltDepth*.965),nylon);
  extension.name = 'Trimmed felt perimeter · same red workpiece';
  kit.parts.Felt.add(extension);
  const prepWorkpiece = new THREE.Vector3(0,originalFelt.boundingBox.max.y,cutZ).add(prep);
  // The restored backing's projection extends above its +Y mating face.
  // Its flat -Y face can contact an uncut sheet without the key entering stock.
  const backingBounds = kit.parts.Backing.geometry.boundingBox;
  const tracingBackingY = feltDepth-backingBounds.min.y;
  const tracingAnchor = prep.clone().add(new THREE.Vector3(0,tracingBackingY,cutZ));
  // Capture-only illustration of the proposed pre-cut sequence. Reuse the
  // archivable rim and key opening, and keep the actual shop stages untouched.
  const proposal = new THREE.Group();
  proposal.name = 'Proposed · pre-cut felt and exact archived backing';
  local.add(proposal);
  const proposalHeight = .011;
  const proposalCenter = prepWorkpiece.clone();
  proposalCenter.y += proposalHeight;
  const cradle = new THREE.MeshStandardMaterial({color:0x293239,roughness:.88});
  for(const side of [-1,1]){
    const rail = new THREE.Mesh(new THREE.BoxGeometry(.048,proposalHeight,.132),cradle);
    rail.position.set(side*.048,proposalHeight*.5,cutZ);
    rail.receiveShadow = true;
    proposal.add(rail);
  }
  const previewBacking = new THREE.Mesh(kit.parts.Backing.geometry,prepBacking);
  previewBacking.name = 'Exact Cozy backing descends onto the cut felt';
  previewBacking.rotation.x = Math.PI;
  previewBacking.castShadow = true;
  proposal.add(previewBacking);
  const keyOutline = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(feltKeyOpening.map(point=>
      new THREE.Vector3(point.x,proposalHeight+feltDepth+.0013,cutZ-point.y))),
    new THREE.LineBasicMaterial({color:0xffdf9c}));
  keyOutline.name = 'Archived shaped opening · backing peg and sculpture socket alignment';
  proposal.add(keyOutline);
  const keySize = Object.freeze({
    widthMm:(Math.max(...feltKeyOpening.map(point=>point.x))-Math.min(...feltKeyOpening.map(point=>point.x)))*1000,
    depthMm:(Math.max(...feltKeyOpening.map(point=>point.y))-Math.min(...feltKeyOpening.map(point=>point.y)))*1000
  });

  const staged = new THREE.Group();
  staged.name = 'Five additional exact Cozy backings staged with the active workpiece';
  local.add(staged);
  const pitch = .160;
  const otherPositions = [[-pitch,0],[-2*pitch,0],[0,-pitch],[-pitch,-pitch],[-2*pitch,-pitch]];
  const batchIds = Object.freeze(Array.from({length:6},(_,i)=>'felt-position-'+(i+1)));
  for (const [i,[x,z]] of otherPositions.entries()) {
    const mesh = new THREE.Mesh(kit.parts.Backing.geometry,prepBacking);
    mesh.name = batchIds[i+1];
    mesh.position.set(x,tracingBackingY,cutZ+z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    staged.add(mesh);
  }
  const stagingInfo = Object.freeze({
    stockWidthMm:stockWidth*1000, pitchMm:pitch*1000,
    minimumRimSpacingMm:(pitch-2*maxRadius(rim))*1000,
    centresLocalMetres:[[0,cutZ],...otherPositions.map(([x,z])=>[x,cutZ+z])],
    guideOrientation:'key-up',
    guideRotationDegrees:0,
    guideFlatFaceMm:backingBounds.min.y*1000,
    guideKeyTipMm:backingBounds.max.y*1000,
    guideFlatFaceClearanceMm:(tracingBackingY+backingBounds.min.y-feltDepth)*1000
  });
  const stock = new THREE.Mesh(new THREE.BoxGeometry(1,feltDepth,stockWidth),[nylon,nylon,adhesive,nylon,nylon,nylon]);
  stock.name = 'Uncut felt stock';
  local.add(stock);
  const foldedLayer = new THREE.Mesh(
    new THREE.BoxGeometry(.22, feltDepth, .205), [nylon,nylon,adhesive,nylon,nylon,nylon]);
  foldedLayer.name = 'Folded felt, exposed backing liner';
  foldedLayer.visible = false;
  local.add(foldedLayer);
  const offcutGeometry = {};
  for (const [layout,left] of Object.entries(feedEnd)) {
    const rectangle = rim.map(point=>point.clone().multiplyScalar(Math.min(
      (point.x<0 ? -left : feedEdge)/Math.abs(point.x),
      (point.y<0 ? stockWidth/2+cutZ : stockWidth/2-cutZ)/Math.abs(point.y))));
    offcutGeometry[layout] = ringGeometry(THREE,rectangle,rim,0,feltDepth);
  }
  const offcut = new THREE.Mesh(offcutGeometry.single,[adhesive,nylon]);
  local.add(offcut);
  const padShape = new THREE.Shape(rim.map(point=>new THREE.Vector2(point.x,-point.y)));
  const padGeometry = new THREE.ShapeGeometry(padShape).rotateX(-Math.PI/2);
  const tracedPad = new THREE.Mesh(padGeometry,adhesive);
  tracedPad.name = 'Perimeter cut only · intact center and detached tracing guide';
  tracedPad.position.set(0,feltDepth,cutZ);
  local.add(tracedPad);
  const roll = new THREE.Group();
  roll.name = 'Red adhesive-backed felt · interim unbranded roll';
  local.add(roll);
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(rollRadius,rollRadius,stockWidth,36),nylon);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(.019,.019,stockWidth,32),cream);
  for(const item of [spool,core]) { item.rotation.x = Math.PI/2; roll.add(item); }
  for(const z of [-stockWidth/2-.0003,stockWidth/2+.0003]) {
    const spirals = new THREE.BufferGeometry().setFromPoints(Array.from({length:152},(_,i) => {
      const angle = i/151 * turn * 6, radius = mix(.019,rollRadius,i/151);
      return new THREE.Vector3(Math.cos(angle)*radius,Math.sin(angle)*radius,z);
    }));
    roll.add(new THREE.Line(spirals,new THREE.LineBasicMaterial({color:0x732f24})));
  }

  const razor = new THREE.Group();
  razor.name = 'Perimeter trim razor · follows backing rim';
  local.add(razor);
  const bladeOutline = new THREE.Shape();
  bladeOutline.moveTo(0,0);bladeOutline.lineTo(.031,.016);
  bladeOutline.lineTo(.036,.034);bladeOutline.lineTo(.010,.022);bladeOutline.closePath();
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(bladeOutline,{depth:.0015,bevelEnabled:false}),steel);
  razor.add(blade);
  const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.011,.062,4,12),polymer);
  grip.rotation.z = -1.03;
  grip.position.set(.054,.041,0);
  razor.add(grip);
  const closed = [...rim,rim[0]].map(point => {
    const margin = 1 + .0009 / point.length();
    return new THREE.Vector3(point.x * margin,feltDepth+.00045,point.y * margin);
  });
  const cutLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(closed),
    new THREE.LineBasicMaterial({color:0x5e2523,depthTest:false,depthWrite:false}));
  const distances = [0];
  for (let i = 1; i < closed.length; i++) distances.push(distances[i-1] + closed[i].distanceTo(closed[i-1]));
  cutLine.name = 'Unmirrored guide perimeter';
  cutLine.renderOrder = 3;
  const contactMark = new THREE.Mesh(new THREE.SphereGeometry(.00165,10,8),
    new THREE.MeshBasicMaterial({color:0x8b3527,depthTest:false,depthWrite:false}));
  contactMark.renderOrder = 4;
  cutLine.position.z = cutZ;
  local.add(cutLine,contactMark);

  const bottle = new THREE.Group();
  bottle.name = 'Translucent bottle with red sleeve · photo-matched interim geometry';
  props.add(bottle);
  const translucent = new THREE.MeshPhysicalMaterial({color:0xe9e4d7,roughness:.47,
    transparent:true,opacity:.8,depthWrite:false});
  const cap = new THREE.MeshStandardMaterial({color:0xe8e3d8,roughness:.68});
  const red = new THREE.MeshStandardMaterial({color:0xa63d31,roughness:.64});
  const body = new THREE.LatheGeometry([[0,0],[.0138,0],[.0151,.003],[.0151,.061],
    [.0148,.069],[.0125,.075],[.0097,.077],[0,.077]].map(([x,y])=>new THREE.Vector2(x,y)),40);
  bottle.add(new THREE.Mesh(body,translucent));
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(.01525,.01525,.053,36,1,true,.15,turn-.32),red);
  wrap.position.y = .034;
  bottle.add(wrap);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.0091,.0105,.022,24),cap);
  neck.position.y = .085;
  bottle.add(neck);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(.0008,.0036,.025,20),cap);
  tip.position.y = .105 + .0025;
  bottle.add(tip);
  const tipY = .12;
  const clearGlue = new THREE.MeshPhysicalMaterial({color:0xf5e4c5,roughness:.21,
    transparent:true,opacity:.75,clearcoat:1});
  const strand = new THREE.Mesh(new THREE.CylinderGeometry(.0007,.0012,1,12),clearGlue);
  props.add(strand);
  const glint = new THREE.Mesh(new THREE.SphereGeometry(.0035,12,8),clearGlue);
  glint.scale.y = .26;
  kit.parts.Sculpture.add(glint);
  glint.position.set(.015,.0036,-.011);

  const nozzle = new THREE.Vector3(), drop = new THREE.Vector3(), up = new THREE.Vector3(0,1,0);
  const axis = new THREE.Vector3();
  let state = null, pose = null;

  let handCutGuide = false;
  function begin(unit,{batch=false,handCut=false}={}) {
    handCutGuide = handCut;
    nylon.color.setHex(handCut ? 0xa42431 : 0xcf1353, THREE.SRGBColorSpace);
    state = {unit,batch,workpiece:'graboid-backing-felt-'+unit,phase:null,progress:0,backedFelt:false,
      cutFraction:0,glueOnRear:false,pose:null,trimGeometry,stagingInfo,clearance,
      setupRollVisible:false,animatedRollVisible:false,stagedBackingCount:0,stagedBackingIds:[],activeTrimCount:0,precut:null};
    offcut.geometry = offcutGeometry[batch?'batch':'single'];
    extension.visible = true;
    kit.parts.Felt.material = nylon;
    props.visible = true;
  }

  function poseBacking(position, flip, visible, withFelt) {
    kit.setPose('done');
    kit.group.position.copy(position);
    kit.group.rotation.set(flip,0,0);
    kit.parts.Frame.visible = false;
    kit.parts.Sculpture.visible = false;
    kit.parts.Felt.visible = withFelt;
    kit.parts.Backing.visible = visible;
  }

  function stage(phase, p, shot) {
    if (!state) return;
    const entering = phase !== state.phase;
    state.phase = phase;
    state.progress = p;
    const preparing = ['unroll','stack-felt','lay-backing','trim'].includes(phase);
    const transfer = phase === 'transfer';
    const glue = phase === 'rear-glue';
    const setup = phase === 'setup';
    const precut = phase === 'precut';
    for (const node of looseProps) node.visible = !(setup||preparing||precut||transfer&&p<.56);
    if (setup) kit.group.visible = false;
    setupRoll.visible = setup;
    roll.visible = preparing || transfer && p < .56;
    staged.visible = state.batch && (phase === 'lay-backing' || phase === 'trim' || transfer && p < .56);
    state.setupRollVisible = setupRoll.visible;
    state.animatedRollVisible = roll.visible;
    state.stagedBackingCount = staged.visible ? 6 : Number(phase==='lay-backing'||phase==='trim');
    state.stagedBackingIds = batchIds.slice(0,state.stagedBackingCount);
    state.activeTrimCount = phase==='trim' ? 1 : 0;
    stock.visible = phase === 'unroll' || phase === 'stack-felt' || phase === 'lay-backing' || phase === 'trim' && p < .80;
    offcut.visible = phase === 'trim' && p >= .80 || transfer && p < .56;
    tracedPad.visible = phase === 'trim' && p >= .80 || transfer && p < .30;
    razor.visible = phase === 'trim' && p < .94;
    cutLine.visible = phase === 'trim' && p < .80;
    contactMark.visible = cutLine.visible && p >= .05;
    bottle.visible = glue;
    strand.visible = false;
    glint.visible = false;
    const stack = handCutGuide && ['stack-felt','lay-backing','trim'].includes(phase);
    foldedLayer.visible = stack && (phase !== 'trim' || p < .80);
    const layerRise = stack ? feltDepth : 0;
    if (stack) {
      const settle = phase === 'stack-felt' ? eased(p) : 1;
      foldedLayer.position.set(.034+.032*(1-settle),feltDepth*1.5+.063*(1-settle),cutZ);
    }
    cutLine.position.y = layerRise;
    tracedPad.position.y = feltDepth + layerRise;
    if (preparing) {
      const unrolled = phase === 'unroll' ? eased(p) : 1;
      const rolledX = mix(0,feedEnd[state.batch?'batch':'single'],unrolled);
      roll.position.set(rolledX,rollRadius,0);
      roll.rotation.z = -rolledX/rollRadius;
      stock.position.set((feedEdge+rolledX)/2,feltDepth/2,0);
      stock.scale.x = feedEdge-rolledX;
      if (stack) {
        roll.position.x = -.257;
        roll.visible = phase === 'stack-felt';
      }
      offcut.position.set(0,0,cutZ);
      offcut.rotation.set(0,0,0);
      const laying = phase === 'lay-backing' ? 1-eased(p) : 0;
      kit.parts.Backing.material = prepBacking;
      const current = tracingAnchor.clone().add(new THREE.Vector3(.120*laying,.093*laying+layerRise,0));
      poseBacking(current,0,phase !== 'unroll' && phase !== 'stack-felt',false);
    }
    if (phase === 'trim') {
      state.cutFraction = eased((p-.05)/.75);
      const distance = distances.at(-1) * state.cutFraction;
      let index = 0;
      while (index < distances.length - 2 && distances[index+1] < distance) index++;
      const t = (distance - distances[index]) / (distances[index + 1] - distances[index]);
      const edge = closed[index+1].clone().sub(closed[index]);
      razor.position.copy(closed[index]).addScaledVector(edge, t);
      razor.rotation.y = -Math.atan2(razor.position.z,razor.position.x);
      razor.position.z += cutZ;
      razor.position.y += layerRise;
      contactMark.position.copy(razor.position);
      razor.position.y += .045*eased((p-.80)/.14);
      cutLine.geometry.setDrawRange(0,index+1);
      const peel = state.batch ? 0 : eased((p-.80)/.20);
      offcut.position.set(-.103*eased((peel-.46)/.54),.041*eased(peel/.46),cutZ+.077*eased((peel-.46)/.54));
      offcut.rotation.z = .12*peel;
      // A traced pad is still separate from the guide and has no center cut.
      state.backedFelt = false;
    }
    proposal.visible = precut;
    state.precut = null;
    if (precut) {
      poseBacking(proposalCenter,Math.PI,false,true);
      const aligned = eased((p-.18)/.32);
      const seated = eased((p-.51)/.29);
      previewBacking.visible = p >= .20;
      previewBacking.position.set(.104*(1-aligned),originalFelt.boundingBox.max.y+
        proposalHeight+.052*(1-seated),cutZ);
      keyOutline.visible = p < .50;
      state.precut = {opening:'archived keyed opening',openingSizeMm:keySize,
        profile:'verified projected Cozy backing rim',showingOpening:keyOutline.visible,
        backingSeated:seated===1,backingLiftMm:52*(1-seated)};
    }
    if (transfer) {
      const depart = eased(p/.28), transit = eased((p-.46)/.36), land = eased((p-.82)/.18);
      const padPrepared = p >= .30;
      const feltLift = .05*(1-eased((p-.30)/.24));
      const position = tracingAnchor.clone().lerp(assembly,transit);
      position.y += .20*depart*(1-land);
      poseBacking(position,0,true,padPrepared);
      kit.parts.Felt.position.y = feltLift;
      state.backedFelt = padPrepared && feltLift===0;
      if (p >= .56 && state.shot !== 'arrive') {
        state.shot = 'arrive';
        shot('arrive');
      }
    }
    if (glue) {
      const flip = eased(p/.25) * (1-eased((p-.80)/.20));
      pose = kit.setPose('sculpture',0);
      kit.group.position.copy(assembly);
      kit.group.rotation.set(0,0,0);
      kit.parts.Backing.material = originalBacking;
      kit.parts.Frame.visible = false;
      kit.parts.Sculpture.rotation.x = Math.PI*flip;
      kit.parts.Sculpture.position.y = .06*flip;
      glint.getWorldPosition(drop);
      const descend = eased((p-.24)/.23)*(1-eased((p-.67)/.15));
      const nozzleApproach = new THREE.Vector3(.086*(1-descend),.005+.057*(1-descend),.046*(1-descend));
      nozzle.copy(drop).add(nozzleApproach);
      axis.set(.56,-.74,.37).normalize();
      bottle.quaternion.setFromUnitVectors(up,axis);
      bottle.position.copy(nozzle).addScaledVector(axis,-tipY);
      strand.visible = p > .49 && p < .66;
      glint.visible = p >= .57;
      state.glueOnRear = p >= .57;
      if (strand.visible) {
        strand.position.copy(nozzle).lerp(drop,.5);
        strand.quaternion.setFromUnitVectors(up,nozzle.clone().sub(drop).normalize());
        strand.scale.y = nozzle.distanceTo(drop);
      }
    }
    if (phase === 'sculpture' || phase === 'frame') {
      pose = kit.setPose(phase,p);
      kit.parts.Sculpture.rotation.x = 0;
      kit.parts.Frame.visible = phase === 'frame';
      glint.visible = phase === 'sculpture' && p < .22;
    }
    if (entering) shot(phase,state.batch);
    state.pose = pose;
  }
  function end() {
    foldedLayer.visible = false;
    props.visible = false;
    glint.visible = false;
    if (!state) return;
    setupRoll.visible = false;
    proposal.visible = false;
    for (const node of looseProps) node.visible = true;
    extension.visible = false;
    kit.parts.Felt.material = originalFeltMaterial;
    kit.parts.Backing.material = originalBacking;
    kit.parts.Sculpture.rotation.x = 0;
    state = null;
    pose = null;
  }
  extension.visible = false;
  end();
  return {begin,stage,end,status:()=>state && {...state}};
}
