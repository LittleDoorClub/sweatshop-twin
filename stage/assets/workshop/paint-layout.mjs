import {MEMBERS} from './b19/members.mjs';

// Placement coordinates are metres from the outside of the French doors.
export function tidyPatio(THREE, model) {
  const get = name => model.getObjectByName(name);
  for (const name of ['cardboard_box_with_cloth','green_rake','crate_of_grey_prints','small_box']) {
    get(name)?.removeFromParent();
  }
  const chair = get('wicker_chair_with_box');
  if (chair) {
    for (const mesh of [...chair.children]) {
      if (['cardboard','heavy_sticker'].includes(mesh.material?.name)) mesh.removeFromParent();
    }
    chair.name = 'wicker_chair';
    chair.userData.what = 'Wicker armchair';
    chair.position.set(.57,0,-1.78);
    chair.rotation.set(0,0,0);
  }
  const fan = get('box_fan');
  if (fan) {
    fan.position.set(.38,0,2.37);
    fan.rotation.set(0,Math.PI/2,0);
    fan.userData.what = '20-inch box fan under the worktable';
  }
  for (const [i,x] of [1.27,1.96].entries()) {
    const bin = get('grey_tub_'+(i+1));
    if (!bin) continue;
    bin.position.set(x,0,2.98);
    bin.rotation.set(0,0,0);
  }
  // Reuse the original straight cedar boards on both sides. Snap their
  // inside edges to the siding and use the same span on either side.
  const first = get('fence_rack_end');
  const oldReturn = get('fence_far_corner');
  if (first && oldReturn) {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(first);
    const edge = bounds.min.x - model.position.x;
    const centre = bounds.getCenter(new THREE.Vector3()).z - model.position.z;
    first.position.x -= edge-.008;
    first.position.z += 3.30-centre;
    const opposite = first.clone(true);
    opposite.name = 'fence_far_corner';
    opposite.position.z = first.position.z - 5.40;
    opposite.userData = {...first.userData,what:'Straight wood privacy fence'};
    first.parent.add(opposite);
    oldReturn.removeFromParent();
  }
  const shutter = get('white_louvered_panel');
  if (shutter) shutter.position.set(.53,.05,3.22);
  // Store supplies underneath and leave a continuous open work surface
  // between the tools at one end and the example prints at the other.
  const crate = get('black_crate');
  if (crate) {
    crate.position.set(.29,0,1.685);
    crate.userData.where = 'under the worktable';
  }
  const storage = [
    ['gallon_jug',.18,.025,1.60],
    ['flex_seal_liquid_can',.38,.025,1.60],
    ['white_bottle',.17,.025,1.82],
    ['dark_green_cylinder',.37,.025,1.81],
    ['painters_tape_roll',.28,.025,1.71],
    ['wire_coil',.27,.025,1.84],
    ['red_ball',.28,.06,1.61],
  ];
  for (const [name,x,y,z] of storage) {
    const item = get(name);
    if (!item) continue;
    item.position.set(x,y,z);
    item.userData.where = 'in the crate under the worktable';
  }
  const cups = get('black_cups');
  if (cups) {
    cups.position.set(-.02,-.705,-.32);
    cups.userData.where = 'in the crate under the worktable';
  }
  get('green_propane_cylinder_with_hose_torch')?.position.set(.29,.73,1.98);
  get('blue_propane_torch')?.position.set(.14,.73,1.63);
  get('painted_blades')?.position.set(-.035,0,-.232);
  get('grey_figure_on_cardboard')?.position.set(.57,.73,3.27);
  const frames = get('black_picture_frames');
  if (frames) {
    // The frame mesh has baked coordinates, so anchor by the new bounds
    // after mounting the two frames on the siding above the table.
    frames.rotation.z = Math.PI/2;
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(frames);
    const table = get('table_and_items').getWorldPosition(new THREE.Vector3());
    frames.position.set(table.x+.019-bounds.min.x,table.y+.815-bounds.min.y,table.z+2.68-bounds.min.z);
    frames.userData.where = 'on the wall above the worktable';
  }
  const yellowTool = get('yellow_power_tool');
  if (yellowTool) yellowTool.position.set(.25,.0375,2.90);
  model.updateMatrixWorld(true);
}

const DOORS = [
  ['d','potions','Olivia’s Potions','#565558'],
  ['e','red-stone','Green stone arch with red door','#367151'],
  ['f','creative-loafing','Creative Loafing Tampa Bay','#292426'],
  ['h','white-plank','White plank door with stone arch','#484b54'],
  ['i','cream-and-gold','Little Door Club cream and gold arch','#c8bca9'],
  ['k','lightning','Tampa Bay Lightning','#525865'],
  ['m','brown-stone','Wood door with stone arch','#55525a'],
  ['o','donut','Donut Man','#9f1e36'],
  ['r','magic-yellow','Open Your Door','#d8ac29'],
  ['t','pointed-brick','Pointed brick arch','#9b563b'],
  ['u','lake-chase','Lake Chase','#b38036'],
  ['v','blue-plank','Little Door Club blue plank door','#414c68'],
];

// The outline is generated from the traced photo silhouette. The printed
// artwork and the extrusion then share the same scale and edges.
function maskShape(THREE,image,width,height) {
  const canvas = document.createElement('canvas');
  canvas.width = 84;
  canvas.height = Math.max(2,Math.round(84*image.height/image.width));
  const context = canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,0,0,canvas.width,canvas.height);
  const pixels = context.getImageData(0,0,canvas.width,canvas.height).data;
  const left = [], right = [];
  for(let row=0;row<canvas.height;row+=2) {
    let first = 0, last = canvas.width-1;
    const alpha = col=>pixels[(row*canvas.width+col)*4+3];
    while(first<canvas.width && alpha(first)<128) first++;
    if(first===canvas.width) continue;
    while(last>first && alpha(last)<128) last--;
    const y = (.5-row/(canvas.height-1))*height;
    left.push([(first/canvas.width-.5)*width,y]);
    right.push([((last+1)/canvas.width-.5)*width,y]);
  }
  const outline = [...left,...right.reverse()];
  if (outline.length<4) return null;
  const shape = new THREE.Shape();
  shape.moveTo(...outline[0]);
  for(const point of outline.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return shape;
}

export async function buildPhotoDoors(THREE, model) {
  if (!MEMBERS) return 0;
  const loader = new THREE.TextureLoader();
  const group = model.getObjectByName('little_doors');
  if (!group) return 0;
  model.updateMatrixWorld(true);
  const results = await Promise.allSettled(DOORS.map(async ([id,file,what,color])=>{
    const door = group.getObjectByName('little_door_'+id);
    if (!door) return false;
    const bounds = new THREE.Box3().setFromObject(door);
    const size = bounds.getSize(new THREE.Vector3());
    const texture = await loader.loadAsync(new URL('./wall-models/paint-door-fronts/'+file+'.webp',import.meta.url).href);
    texture.colorSpace = THREE.SRGBColorSpace;
    const width = Math.min(size.z,size.y*texture.image.width/texture.image.height);
    const height = width * texture.image.height/texture.image.width;
    const outline = maskShape(THREE,texture.image,width,height);
    if (!outline) {texture.dispose(); return false;}
    const depth = Math.max(.004,Math.min(.011,size.x*.54));
    const body = new THREE.Group();
    body.name = door.name;
    body.userData = {...door.userData,what:'Little Door · '+what,basis:'read',source:'Shop reference photos IMG_2878–IMG_2881'};
    body.position.copy(group.worldToLocal(new THREE.Vector3(bounds.max.x-depth,bounds.min.y+height/2,bounds.getCenter(new THREE.Vector3()).z)));
    body.rotation.y = Math.PI/2;
    const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth,bevelEnabled:false}),
      new THREE.MeshStandardMaterial({color,roughness:.8}));
    edge.name = 'Little Door printed body';
    const front = new THREE.Mesh(new THREE.PlaneGeometry(width,height),
      new THREE.MeshStandardMaterial({map:texture,roughness:.74,alphaTest:.50}));
    front.position.z = depth+.0002;
    front.name = 'Little Door photo front';
    body.add(edge,front);
    door.removeFromParent();
    group.add(body);
    return true;
  }));
  return results.filter(item=>item.status==='fulfilled' && item.value).length;
}
