import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from './mobile-assets.mjs';
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {placeWhiteWallFrames} from './white-wall-frames.mjs';
import {placeWallProducts} from './wall-products.mjs';
import {shelves, hutchBins} from './rehearsal/scene-data.mjs';

const metal = (color, roughness = .45, metalness = .45) =>
  new THREE.MeshStandardMaterial({color, roughness, metalness});

const finish = {
  steel: metal(0x252b2c, .62, .48),
  dark: metal(0x171c1e, .78, .08),
  aluminum: metal(0xa3a5a2, .34, .65),
  hardware: metal(0x767b7d, .32, .74),
  white: metal(0xe4dfd0, .60, .02),
  bench: metal(0xdedcd3, .64, .02),
  wood: metal(0x70513a, .68, .03),
  antique: metal(0x463024, .50, .03),
  cloth: metal(0x181c1c, .98, 0),
  laminate: metal(0x232927, .54, .03),
  edge: metal(0x313332, .62, .03),
  powder: metal(0x161d1d, .51, .29),
  cutSteel: metal(0x848585, .46, .43),
  smoked: new THREE.MeshPhysicalMaterial({
    color:0x596062,roughness:.33,transparent:true,opacity:.48,clearcoat:.43,
    depthWrite:false,side:THREE.DoubleSide
  }),
  leather: metal(0x191c1c, .67, .05),
  foam: metal(0x9b3d32, .91, .0),
  peg: metal(0x9c7457, .84, 0),
  ceramic: metal(0xe5ded0, .24, .02),
  ceramicShade: metal(0xc4beae, .46, .04),
  mirror: metal(0xb8cbd0, .16, .9),
  brass: metal(0xaa7c30, .43, .62),
  vent: metal(0x4e5552, .62, .12),
  frost: new THREE.MeshStandardMaterial({
    color: 0xe1ddc6, roughness: .82, transparent: true, opacity: .67,
    depthWrite: false, side: THREE.DoubleSide,
  }),
};
const coloredPlastic = [0x847149,0x587477,0x855e57,0x496364,0x898879,0x746571].map(c => metal(c,.68,.02));
const darkSpools = [0x262c30,0x504841,0x886d53,0x656965,0x9e8869,0x473e34].map(c => metal(c,.69,.05));
const cylinderGeometry = new THREE.CylinderGeometry(1,1,1,20);
const sphereGeometry = new THREE.SphereGeometry(1,20,12);
const boxGeometry = new THREE.BoxGeometry(1,1,1);
const torusCache = new Map();

function mesh(root, geometry, material, x, y, z, sx, sy, sz) {
  const object = new THREE.Mesh(geometry,material);
  object.position.set(x,y,z);
  object.scale.set(sx,sy,sz);
  object.castShadow = true;
  object.receiveShadow = true;
  root.add(object);
  return object;
}

function box(root, material, x, y, z, w, h, d) {
  return mesh(root,boxGeometry,material,x,y,z,w,h,d);
}

function sphere(root, material, x, y, z, w, h, d) {
  return mesh(root,sphereGeometry,material,x,y,z,w,h,d);
}

function cylinder(root, material, x, y, z, radius, length) {
  return mesh(root,cylinderGeometry,material,x,y,z,radius,length,radius);
}

function bar(root, material, a, b, radius) {
  const from = new THREE.Vector3(...a);
  const to = new THREE.Vector3(...b);
  const halfway = from.clone().lerp(to,.5);
  const rod = cylinder(root,material,halfway.x,halfway.y,halfway.z,radius,from.distanceTo(to));
  rod.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),to.sub(from).normalize());
  return rod;
}

function torus(root, mat, x, y, z, w, h, profile=.10) {
  if (!torusCache.has(profile)) torusCache.set(profile,new THREE.TorusGeometry(1,profile,8,38));
  return mesh(root,torusCache.get(profile),mat,x,y,z,w,h,Math.min(w,h));
}

const bevelCache = new Map();

function rounded(root, mat, x,y,z, w,h,d, radius) {
  const r=Math.min(w,h,d,radius*3)/3;
  const key=[w,h,d,r].join(',');
  if(!bevelCache.has(key)){
    const outline=new THREE.Shape();
    const hx=w/2-r,hy=h/2-r;
    outline.moveTo(-hx,-hy);
    outline.lineTo(hx,-hy);
    outline.lineTo(hx,hy);
    outline.lineTo(-hx,hy);
    outline.closePath();
    const g=new THREE.ExtrudeGeometry(outline,{
      depth:d-2*r, bevelEnabled:true, bevelSize:r,bevelThickness:r,
      bevelSegments:2,curveSegments:5,steps:1
    });
    g.translate(0,0,-d/2+r);
    bevelCache.set(key,g);
  }
  return mesh(root,bevelCache.get(key),mat,x,y,z,1,1,1);
}

function wovenFinish() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=64;
  const c=canvas.getContext('2d');
  c.fillStyle='#c8c8c5';
  c.fillRect(0,0,64,64);
  for(let y=0;y<64;y+=2){
    c.fillStyle=y%4===0?'#adada9':'#ddddda';
    c.fillRect(0,y,64,1);
  }
  c.strokeStyle='#bcbcb7';
  c.lineWidth=.4;
  for(let x=0;x<64;x+=2){
    c.beginPath();
    c.moveTo(x,0);
    c.lineTo(x,64);
    c.stroke();
  }
  const tex=new THREE.CanvasTexture(canvas);
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
  tex.repeat.set(22,18);
  tex.colorSpace=THREE.SRGBColorSpace;
  return tex;
}

function clothSkirt(root,width,depth,height) {
  if(!finish.cloth.map){
    finish.cloth.map=wovenFinish();
    finish.cloth.needsUpdate=true;
  }
  const drape=finish.cloth.clone();
  drape.side=THREE.DoubleSide;
  const panel=(length,atX,atZ,yaw,folds)=>{
    const fall=height-.13;
    const geom=new THREE.PlaneGeometry(length,fall,36,7);
    const position=geom.getAttribute('position');
    for(let i=0;i<position.count;i++){
      const x=position.getX(i);
      const y=position.getY(i);
      const vertical=y/fall+.5;
      const phase=(x/length+.5)*folds*2*Math.PI;
      const drapeDepth=.032*(1-vertical);
      position.setZ(i,drapeDepth*(.30+.48*Math.sin(phase)+.17*Math.sin(phase*.55+.76)));
      position.setY(i,y+.025*(1-vertical)*(.5+.5*Math.sin(phase*.56-.31)));
    }
    geom.computeVertexNormals();
    const mesh=new THREE.Mesh(geom,drape);
    mesh.position.set(atX,height-.018-fall/2,atZ);
    mesh.rotation.y=yaw;
    mesh.receiveShadow=true;
    mesh.castShadow=true;
    root.add(mesh);
  };
  panel(width,0,depth/2,0,11);
  panel(width,0,-depth/2,Math.PI,10);
  panel(depth,width/2,0,Math.PI/2,6);
  panel(depth,-width/2,0,-Math.PI/2,6);
}

function printConsole(root,width,depth,height){
  rounded(root,finish.laminate,0,height-.027,0,width,.054,depth,.014);
  box(root,finish.edge,0,height-.056,depth*.481,width-.034,.019,.011);
  for(const sign of [-1,1]){
    rounded(root,finish.laminate,sign*(width/2-.046),(height-.048)*.50,-.017,.062,height-.048,depth-.046,.009);
    box(root,finish.dark,sign*(width/2-.046),.018,0,.082,.036,depth-.035);
  }
  box(root,finish.laminate,0,(height+.16)*.50,-depth/2+.047,width-.095,height-.20,.027);
  box(root,finish.laminate,0,.238,0,width-.105,.046,depth-.064);
  box(root,finish.laminate,.31,(height+.22)*.50,-.018,.035,height-.26,depth-.060);
  box(root,finish.dark,0,.132,depth*.451,width-.092,.164,.033);
  for(let i=0;i<27;i++){
    box(root,finish.edge,-width*.445+(i/26)*width*.89,.132,depth*.476,.009,.144,.008);
  }
  tote(root,-.404,.266,.065,.265,.192,.32,2);
  tote(root,-.053,.266,.045,.262,.16,.29,3);
  for(const [i,x] of [.435,.566].entries()) spool(root,x,.367,.100,.090,.072,i+1);
}

function rackHardware(root,width,depth,levels) {
  const dots=new THREE.InstancedMesh(new THREE.CircleGeometry(.005,9),finish.dark,50*2);
  const matrix=new THREE.Matrix4();
  const holeRows = Math.floor((levels.at(-1)-.055)/.029);
  dots.count=holeRows*2;
  for(const [side,i] of [[-1,0],[1,1]]){
    for(let row=0;row<holeRows;row++){
      matrix.makeTranslation(side*(width/2-.018),.035+row*.029,depth/2-.001);
      dots.setMatrixAt(i*holeRows+row,matrix);
    }
    for(const h of levels){
      const fastener=cylinder(root,finish.cutSteel,side*(width/2-.018),h-.031,depth/2,.007,.006);
      fastener.rotation.x=Math.PI/2;
    }
  }
  root.add(dots);
}

function desk(root, width, height, depth, topMaterial = finish.bench) {
  rounded(root,topMaterial,0,height-.018,0,width,.036,depth,.010);
  for (const x of [-1,1]) {
    const legX=x*(width/2-.10);
    for (const z of [-1,1]){
      const legZ=z*(depth/2-.075);
      bar(root,finish.steel,[legX, .045,legZ],[legX*.91,height-.04,legZ*.85],.017);
      box(root,finish.dark,legX,.023,legZ,.045,.045,.047);
    }
    bar(root,finish.steel,[legX,.28,-depth*.36],[legX,.28,depth*.36],.012);
  }
  box(root,finish.steel,0,height-.075,-depth*.32,width-.18,.046,.033);
}

function chair(root, x, y, z, yaw, ornate = false) {
  const g = new THREE.Group();
  root.add(g);
  g.position.set(x,y,z);
  g.rotation.y = yaw;
  if (ornate) {
    for (const i of [-1,1]) {
      for (const j of [-1,1]) {
        bar(g,finish.antique,[.198*i,.03,.195*j],[.181*i,.49,.18*j],.023);
      }
      bar(g,finish.antique,[.217*i,.40,-.202],[.192*i,1.18,-.247],.027);
      bar(g,finish.antique,[.200*i,.66,-.25],[.205*i,.63,.19],.026);
    }
    const crest=new THREE.Shape();
    crest.moveTo(-.225,.58);
    crest.lineTo(-.23,1.03);
    crest.bezierCurveTo(-.19,1.079,-.09,1.06,-.035,1.18);
    crest.bezierCurveTo(-.011,1.208,.008,1.206,.033,1.18);
    crest.bezierCurveTo(.088,1.06,.19,1.079,.23,1.03);
    crest.lineTo(.225,.58);
    crest.closePath();
    mesh(g,new THREE.ExtrudeGeometry(crest,{
      depth:.031,bevelThickness:.014,bevelSize:.011,bevelSegments:3,curveSegments:10,steps:1,
    }),finish.antique,0,0,-.259,1,1,1);
    rounded(g,finish.leather,0,.825,-.216,.348,.466,.041,.032);
    rounded(g,finish.leather,0,.469,.022,.418,.087,.418,.026);
    for(const side of [-1,1]){
      bar(g,finish.wood,[.202*side,.59,-.195],[.202*side,1.027,-.213],.009);
      sphere(g,finish.wood,.143*side,1.071,-.212,.055,.013,.011).rotation.z=-side*.28;
      sphere(g,finish.wood,.052*side,1.122,-.212,.041,.049,.017).rotation.z=side*.48;
    }
    sphere(g,finish.brass,0,1.154,-.207,.023,.035,.012);
    return;
  }
  rounded(g,finish.leather,0,.475,.022,.426,.081,.414,.024);
  const back=rounded(g,finish.leather,0,.759,-.171,.397,.376,.067,.029);
  back.rotation.x=-.124;
  const head=rounded(g,finish.leather,0,.987,-.198,.262,.125,.065,.019);
  head.rotation.x=-.13;
  bar(g,finish.dark,[0,.46,-.135],[0,.638,-.19],.018);
  bar(g,finish.dark,[0,.890,-.184],[0,.956,-.205],.015);
  cylinder(g,finish.hardware,0,.26,0,.022,.36);
  for (let n=0;n<5;n++){
    const a=2*Math.PI*n/5;
    const cx=.238*Math.cos(a), cz=.238*Math.sin(a);
    bar(g,finish.dark,[0,.085,0],[cx,.039,cz],.012);
    sphere(g,finish.dark,cx,.028,cz,.028,.028,.028);
  }
  for (const i of [-1,1]){
    bar(g,finish.dark,[.19*i,.47,.11],[.228*i,.63,.05],.014);
    rounded(g,finish.dark,.228*i,.635,.018,.047,.027,.164,.007);
  }
}

function shelf(root, w, d, yLevels, h, shelfMat = finish.steel) {
  for (const x of [-w/2+.018,w/2-.018]) {
    for (const z of [-d/2+.018,d/2-.018]){
      box(root,finish.steel,x,h/2,z,.032,h,.032);
      box(root,finish.dark,x,.015,z,.042,.03,.047);
    }
  }
  for (const y of yLevels){
    box(root,shelfMat,0,y-.015,0,w,.030,d);
    box(root,finish.steel,0,y-.038,d/2-.018,w,.034,.034);
    box(root,finish.steel,0,y-.038,-d/2+.018,w,.034,.034);
  }
  bar(root,finish.steel,[-w*.47,.03,-d*.46],[w*.47,h-.045,-d*.46],.010);
  bar(root,finish.steel,[w*.47,.03,-d*.46],[-w*.47,h-.045,-d*.46],.010);
}

function tote(root, x, y, z, width, height, depth, i) {
  const color=coloredPlastic[i % coloredPlastic.length];
  box(root,color,x,y+height*.47,z,width,height*.94,depth);
  box(root,color,x,y+height*.90,z,width*1.04,height*.15,depth*1.04);
  box(root,finish.dark,x,y+height*.77,z+depth*.516,width*.30,height*.11,.003);
}

function basket(root, material, x, y, z, width, height, depth, slotted=false) {
  const wall=.008;
  rounded(root,material,x,y+.015,z,width*.89,.029,depth*.91,.006);
  for(const side of [-1,1]){
    box(root,material,x+side*(width-wall)/2,y+height*.48,z,wall,height*.93,depth-wall);
    box(root,material,x,y+height*.95,z+side*(depth-wall)/2,width,.015,wall);
    if(slotted){
      box(root,material,x,y+.034,z+side*(depth-wall)/2,width,.023,wall);
      for(let i=-6;i<=6;i++)box(root,material,x+i*width/13,y+height*.47,z+side*(depth-wall)/2,.009,height*.81,wall);
    }else{
      rounded(root,material,x,y+height*.47,z+side*(depth-wall)/2,width*.98,height*.92,wall,.003);
    }
  }
}

function spool(root, x, y, z, radius, depth, i) {
  const a=cylinder(root,darkSpools[i % darkSpools.length],x,y,z,radius*.88,depth*.87);
  a.rotation.x=Math.PI/2;
  for(const sign of [-1,1]){
    const r=torus(root,finish.dark,x,y,z+sign*depth/2,radius*.92,radius*.92,.09);
    r.scale.z=depth*.17;
    const hub=torus(root,finish.steel,x,y,z+sign*depth/2,radius*.29,radius*.29,.21);
    hub.scale.z=depth*.16;
  }
}

function basin(root, x, y, z, w, d) {
  sphere(root,finish.ceramic,x,y-.036,z,w*.5,.077,d*.5);
  const lip = torus(root,finish.ceramic,x,y,z,w*.46,d*.46,.087);
  lip.rotation.x=Math.PI/2;
  sphere(root,finish.ceramicShade,x,y-.018,z,w*.41,.024,d*.39);
  cylinder(root,finish.hardware,x,y-.007,z,.024,.009);
}

function faucet(root,x,y,z) {
  cylinder(root,finish.hardware,x,y+.05,z,.015,.10);
  bar(root,finish.hardware,[x,y+.10,z],[x,y+.10,z+.09],.014);
  cylinder(root,finish.hardware,x,y+.09,z+.089,.015,.028);
}

export function paintWorkshopTV(texture, {title, description, orders}) {
  const canvas = texture.image;
  const c = canvas.getContext('2d');
  c.fillStyle='#142b36';
  c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#adcdac';
  c.font='700 24px sans-serif';
  c.fillText('WORKSHOP  /  SAMPLE',38,55);
  c.strokeStyle='#65aa89';
  c.lineWidth=2;
  c.beginPath();c.moveTo(38,76);c.lineTo(730,76);c.stroke();
  c.fillStyle='#f3f9ef';
  c.font='700 49px sans-serif';
  c.fillText(title,38,143,canvas.width-76);
  if (orders) {
    orders.forEach(({id,timeLeft,status,items},index)=>{
      const y=164+index*78;
      const units=items.reduce((count,item)=>count+item.quantity,0);
      c.fillStyle=index===0?'#284b46':'#1e3b41';
      c.fillRect(38,y,692,68);
      items.slice(0,2).forEach(({photo},position)=>{
        if(!photo?.naturalWidth)return;
        const box=50;
        const size=Math.min(photo.naturalHeight,photo.naturalWidth);
        c.drawImage(photo,(photo.naturalWidth-size)/2,(photo.naturalHeight-size)/2,size,size,
          47+position*55,y+9,box,box);
      });
      const left=items.length>1?164:110;
      c.fillStyle='#eefff8';
      c.font='700 26px sans-serif';
      c.fillText('#'+id+' · '+units+(units===1?' item':' items'),left,y+29,385-left);
      c.fillStyle='#c0d9cf';
      c.font='400 20px sans-serif';
      c.fillText(items.length===1?items[0].product:status,left,y+54,502-left);
      c.fillStyle='#f1d3a1';
      c.font='700 26px sans-serif';
      c.textAlign='right';
      c.fillText(timeLeft,706,y+42,194);
      c.textAlign='left';
    });
  } else {
    c.fillStyle='#d4e4dd';
    c.font='400 31px sans-serif';
    c.fillText(description,38,230,canvas.width-76);
  }
  texture.needsUpdate=true;
}

function televisionTexture() {
  const canvas = document.createElement('canvas');
  canvas.width=768;
  canvas.height=416;
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  paintWorkshopTV(texture,{title:'Graboid wall art',description:'Packing rehearsal'});
  return texture;
}

// Batch repeated static parts per fixture. Keep each fixture independently
// selectable, and retain individual materials and shadow flags.
function batchParts(owner) {
  owner.updateWorldMatrix(true,true);
  const inverse=owner.matrixWorld.clone().invert();
  const groups=new Map();
  owner.traverse(object=>{
    if(!object.isMesh || object.isInstancedMesh) return;
    const key=[object.geometry.id,object.material.id,object.castShadow,object.receiveShadow].join(':');
    if(!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(object);
  });
  for(const parts of groups.values()){
    if(parts.length<3) continue;
    const first=parts[0];
    const batch=new THREE.InstancedMesh(first.geometry,first.material,parts.length);
    batch.castShadow=first.castShadow;
    batch.receiveShadow=first.receiveShadow;
    parts.forEach((part,index)=>{
      batch.setMatrixAt(index,inverse.clone().multiply(part.matrixWorld));
      part.removeFromParent();
    });
    batch.computeBoundingBox();
    batch.computeBoundingSphere();
    owner.add(batch);
  }
}

function makePegboard(root) {
  box(root,finish.peg,0,1.52,0,1.43,.82,.022);
  const holes = new THREE.InstancedMesh(
    new THREE.CircleGeometry(.004,9),finish.antique,30*17);
  const matrix=new THREE.Matrix4();
  for(let i=0;i<30;i++) for(let j=0;j<17;j++){
    matrix.makeTranslation(-.676+i*.046,1.15+j*.047,.012);
    holes.setMatrixAt(i+30*j,matrix);
  }
  root.add(holes);
  for(const [x,y,length,lean] of [[-.53,1.53,.25,0],[-.28,1.47,.32,.17],[.05,1.59,.30,0],[.32,1.48,.26,-.09],[.52,1.61,.27,0]]){
    bar(root,finish.hardware,[x,y,.037],[x+lean,y+length,.037],.010);
    bar(root,finish.dark,[x,y-.068,.038],[x,y+.045,.038],.017);
  }
  for(const x of [-.44,.13,.43]) {
    const roll = torus(root,finish.steel,x,1.31,.033,.036,.040,.20);
    roll.scale.z=.021;
  }
}

export function buildFurnishings(root,{deferStock=false,deferWallMounts=null}={}) {
  const items=[];
  const add=(id,name,[x,z],yaw,detail)=> {
    const owner=new THREE.Group();
    owner.name=name;
    owner.position.set(x,0,z);
    owner.rotation.y=yaw;
    root.add(owner);
    items.push({id,name,owner,detail});
    return owner;
  };
  const PI=Math.PI;

  // 19 Dec 2026 fix (Anthony: the bottoms of the printers on top of Godzilla-2 were blocked): the old raised wood worktop
  // ('giga-printer-deck', top at 1.62 m on four aluminum posts) is gone. Godzilla-2 now draws Gabe's own black plywood
  // shelf (printers.mjs; top 1.545 m since the 21 Dec scan check, was 1.504) and Titan-1, Werewolf and Vampire stand on it,
  // so the old board cut through their bases.

  // 21 Dec 2026 (hutch-and-bench-wall session, Gabe's Codex twin review Rec 05 checked against the scan): the Aholo
  // points measured from the scan floor (the registration is tilted about 0.95°, so raw heights along this wall read
  // 5–8 cm high) put the top shelf at 1.20 m, the posts 0.89 × 0.42 m apart (outer), centre X 4.92, front Z −4.73.
  // Bones and Hawk stand on it at 1.20 (machines.mjs, printers-exact kit). Lower levels: the scan shows about 0.63
  // and 1.00 (low confidence); the third sits at 0.98 so the two totes on it clear the top shelf's rails by about 2 cm;
  // 0.28 is kept from the X5 panorama's four levels.
  const bones = add('row-printer-rack','Black steel printer rack',[4.92,-4.94],0,
    'The two compact printers sit side by side. Aholo scan points measured from the floor place the top shelf at about 1.20 m, an outer size of about 0.89 by 0.42 m, and the front edge near Z −4.73 m. The X5 panorama confirms the pair and the four shelf levels.');
  const rackLevels=[.28,.65,.98,1.20];
  shelf(bones,.89,.42,rackLevels,1.20,finish.powder);
  rackHardware(bones,.89,.42,rackLevels);
  tote(bones,-.205,.982,-.041,.282,.148,.25,3);
  tote(bones,.135,.982,-.058,.238,.124,.225,1);
  const storageReel=new THREE.Group();
  storageReel.rotation.y=Math.PI/2;
  storageReel.position.set(.315,.765,.005);
  bones.add(storageReel);
  spool(storageReel,0,0,0,.10,.084,1);

  // IMG_2666 and F34D 101. The printer assemblies now own both wall feeds.
  // The separate reel next to the window has no confirmed machine assignment.
  // 21 Dec 2026: placed from the Aholo scan, floor-leveled (bench-wall scan check, 21 Dec 2026): rod along Z at X 6.25, 2.10 m up, about 0.53 m out
  // from the wall; one spool (about 0.23 m across, 0.09 m wide) near the wall at Z −5.03.
  const windowReel=add('window-reel','Window spool',[6.25,-5.2217],0,
    'Seen in IMG_2666; placed from the Aholo scan (rod about 0.53 m out from the wall at 2.10 m). No feed assigned.');
  bar(windowReel,finish.hardware,[0,2.10,0],[0,2.10,.53],.012);
  spool(windowReel,0,2.10,.19,.115,.09,0);

  const titan = add('titan-worktable','Titan II worktable',[6.218,-4.854],0,
    'Worktable position is based on the Aholo scan. Its heading is squared to the printer wall in this model. The X5 panorama confirms Titan II on the left with the feed system above and behind it.');
  // 21 Dec 2026: worktop 1.02 m from the Aholo scan, floor-leveled (bench-wall scan check, 21 Dec 2026) (was 1.07). Titan-2 stands on it (machines.mjs);
  // the label printers and scale below and the packing station's label printer (job/route.mjs) moved down with it.
  printConsole(titan,1.50,.59,1.02);
  const feedShelf = add('titan-feed-shelf','Titan II feed shelf',[5.818,-4.938],0,
    'The shelf immediately behind Titan II supports the elevated feeder visible in the Aholo capture and X5 still.');
  // 21 Dec 2026: 22 cm deep (was 26) so its front edge (Z −4.848) stays 2.8 cm behind Titan-2's towers (A2L towers end at
  // Z −4.82 with Titan-2 at −4.71); the old board reached 1.2 cm into them. Its back edge is unchanged.
  // Raised 13.5 mm with its brackets (top 1.5345 -> 1.548) so the brown AMS plank (printers.mjs, bottom 1.547 with
  // Titan-2 at y 1.02) rests on it: a 1.25 cm air gap under the plank showed shadow stripes (independent review).
  box(feedShelf,finish.laminate,0,1.5275,-.02,.720,.041,.220);
  for(const x of [-.26,.26]){
    box(feedShelf,finish.steel,x,1.4835,-.071,.032,.072,.118);
  }

  const whiteLabeler=add('label-console-a','White label printer',[6.54,-4.831],0,
    'The left unit is a probable MUNBYN ITPP941AP match. Model plate and print queue assignment await confirmation. This room model shows its approximate location.');
  const charcoalLabeler=add('label-console-b','Charcoal and blue label printer',[6.54,-4.831],0,
    'A separate unit with a blue front accent. Model plate, roll size and output queue await confirmation. This room model shows its approximate location.');
  const scale=add('packing-scale','Packing scale',[6.54,-4.831],0,
    'The silver unit at right is the packing scale. Manufacturer and model await confirmation.');
  for(const unit of [whiteLabeler,charcoalLabeler,scale]) unit.position.y=-.05; // on the 1.02 m worktop (was 1.07)
  rounded(whiteLabeler,finish.white,-.295,1.132,-.04,.22,.122,.210,.017);
  rounded(whiteLabeler,finish.dark,-.295,1.197,-.04,.216,.016,.207,.010);
  box(whiteLabeler,finish.dark,-.295,1.152,.067,.156,.009,.004);
  const rearRoll=cylinder(whiteLabeler,finish.frost,-.295,1.235,-.142,.043,.112);
  rearRoll.rotation.z=PI/2;
  const whiteStock=box(whiteLabeler,finish.white,-.295,1.234,-.113,.090,.003,.105);
  whiteStock.rotation.x=.68;
  rounded(charcoalLabeler,finish.dark,-.017,1.127,.012,.218,.112,.221,.035);
  rounded(charcoalLabeler,metal(0x70adc3,.64,.09),-.017,1.127,.114,.217,.109,.016,.019);
  rounded(charcoalLabeler,finish.dark,-.017,1.127,.123,.201,.094,.018,.018);
  box(charcoalLabeler,finish.white,-.017,1.143,.132,.088,.004,.016);
  const darkStock=box(charcoalLabeler,finish.white,-.015,1.222,-.156,.087,.003,.135);
  darkStock.rotation.x=.60;
  rounded(scale,finish.hardware,.296,1.086,.019,.206,.025,.175,.014);
  cylinder(scale,finish.aluminum,.287,1.107,.002,.080,.018);

  // 21 Dec 2026: glass 0.65 m wide (X 6.36–7.01), 1.10 to 2.04 m high, from the Aholo scan, floor-leveled (bench-wall scan check, 21 Dec 2026);
  // was 0.73 × 0.85 m centred at X 6.56. The TV hides part of the window, so this is medium confidence.
  const windowTrim=add('printer-window-trim','Printer wall window trim',[6.685,-5.205],0,
    'Window surround and dark inset behind the printers in X5 092, sized from the Aholo scan. This surface marks the observed window without changing the registered room shell.');
  box(windowTrim,finish.dark,0,1.570,.009,.65,.94,.018);
  for(const side of [-1,1])box(windowTrim,finish.white,side*.349,1.579,.034,.049,1.029,.052);
  for(const y of [1.080,1.579,2.074])box(windowTrim,finish.white,0,y,.034,.737,.038,.051);
  box(windowTrim,finish.white,0,1.057,.055,.81,.031,.136);

  // 21 Dec 2026, from the Aholo scan, floor-leveled (bench-wall scan check, 21 Dec 2026): two wall pieces the twin did not have yet.
  // A light wall unit behind Godzilla-2's shelf: about three tiers (1.58 / 1.83 / 2.10 m), X 2.70–3.59, from the wall
  // out to Z −5.04. Its exact shape and what is on it are not resolved in the scan.
  const gigaWallShelf=add('giga-wall-shelf','Wall shelf behind Godzilla-2',[3.145,-5.125],0,
    'Seen in the Aholo scan behind Godzilla-2: a light wall unit with about three tiers, 0.89 m wide and about 17 cm deep. Exact shape and contents are not confirmed.');
  for(const side of [-1,1]) box(gigaWallShelf,finish.bench,side*.435,1.84,0,.02,.56,.17);
  for(const y of [1.58,1.83,2.10]) box(gigaWallShelf,finish.bench,0,y-.0125,0,.89,.025,.17);
  // A flat dark panel high on the wall above the rack and Titan-2 (X 5.02–5.72, 2.22–2.39 m): a sign or display;
  // possibly the "dark display" in Gabe's Codex review (Rec 05). What it is is not confirmed.
  const darkPanel=add('dark-wall-panel','Dark wall panel',[5.37,-5.2217],0,
    'A flat dark panel high on the printer wall in the Aholo scan (a sign or display). What it is is not confirmed.');
  // 2 cm light gray (aluminum) frame all round, so it reads as a mounted panel (independent review, 21 Dec 2026).
  box(darkPanel,finish.aluminum,0,2.305,.015,.70,.17,.03);
  box(darkPanel,finish.dark,0,2.305,.0315,.66,.13,.004);          // the dark face, set in from the bezel

  const hutch = add('parts-hutch','Parts hutch',[7.51,-5.000],0,
    'IMG_2666 and X5 068 show three upper tiers, a deep worktop, a drawer fascia and two lower tiers. Shelf heights and individual container dimensions are photo estimates.');
  hutch.userData.blockingFloorStock=true;
  const hutchW=1.13;
  box(hutch,finish.white,0,.034,0,hutchW,.068,.435);
  box(hutch,finish.white,0,1.098,-.186,hutchW,2.136,.023);
  box(hutch,finish.white,0,2.125,.026,hutchW+.048,.062,.457);
  for(const side of [-1,1]) box(hutch,finish.white,side*.551,1.069,0,.038,2.138,.392);
  for(const offset of [-.276,.276]){
    rounded(hutch,finish.white,offset,.880,.205,.525,.172,.034,.004);
    box(hutch,finish.white,offset,.870,.227,.478,.122,.012);
  }
  for(const [index,y] of shelves.entries()){
    box(hutch,finish.bench,0,y,0,hutchW,.034,index>=3?.47:.391);
  }
  for(const [row,bins] of hutchBins.entries()){
    for(const [col,[offset,width,height,depth,color,name,badge,rise=0,recess=0]] of bins.entries()){
      const item=add(`bin-${row+1}-${col+1}`,`Hutch tier ${row+1} · ${name}`,[7.51+offset,-5.029+recess],0,
        'Seen in IMG_2666 and X5 068. Modeled dimensions and exact offset are photo estimates. Physical contents and production SKU are unverified.');
      const y=shelves[row]+.018+rise;
      const material=metal(color,.72,.025);
      basket(item,material,0,y,0,width,height,depth);
      if(badge){
        sphere(item,finish.ceramic,0,y+height*.54,depth*.512,.028,.034,.009);
        box(item,finish.ceramic,0,y+height*.37,depth*.517,.033,.023,.014);
        for(const side of [-1,1])sphere(item,finish.dark,side*.011,y+height*.57,depth*.527,.007,.007,.003);
      }
    }
  }

  // 21 Dec 2026: 3.6 cm lower and 4 cm nearer the wall than before, from the Aholo scan, floor-leveled (bench-wall scan check, 21 Dec 2026) (size and heading matched).
  const tv = add('workflow-tv','Roku-branded workflow TV',[6.81,-4.62],-22*PI/180,
    'IMG_2666 and X5 092 show the TV on an articulated arm beside the hutch. The demonstration screen uses sample data.');
  tv.position.y=-.036;
  box(tv,finish.dark,0,1.73,-.305,.075,.068,.610);
  box(tv,finish.dark,0,1.72,0,.87,.49,.045);
  const screenTexture=televisionTexture();
  tv.userData.screenTexture=screenTexture;
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(.833,.450),
    new THREE.MeshBasicMaterial({map:screenTexture}));
  screen.position.set(0,1.72,.024);
  tv.add(screen);
  sphere(tv,finish.hardware,.370,1.490,.025,.008,.004,.003);

  const deskGroup=add('gallery-desk','Gallery worktable',[3.60,-2.72],PI/2,
    'The black-draped worktable is square to the green-wall partition in the model. The scan retains the captured alignment.');
  desk(deskGroup,1.90,.81,.86,finish.cloth);
  clothSkirt(deskGroup,1.90,.86,.81);
  const galleryChair=add('gallery-wood-chair','High-backed wooden chair',[3.18,deskGroup.position.z],PI/2,
    'X5 confirms the ornate wood chair. Its center now aligns with the desk, per Anthony’s December 21 correction.');
  chair(galleryChair,0,0,0,0,true);
  galleryChair.scale.y=1.12;

  const consoleChair=add('console-chair','Console task chair',[6.42,-3.76],0,
    'The task chair is visible in front of the black console in X5. Its rolling base location is approximate.');
  chair(consoleChair,0,0,0,0);

  const felt=add('felt-workbench','Felt and finishing workbench',[5.30,-.52],PI,
    'The marked finishing bench runs along the white tool wall. The work area shows a red felt mat and a few organized tools.');
  for(const [center,width] of [[.31,1.61],[-.83,.653]]){
    const table=new THREE.Group();
    table.position.set(center,0,0);
    felt.add(table);
    desk(table,width,.91,.76,finish.bench);
    rounded(table,finish.cloth,0,.917,0,width-.04,.009,.70,.005);
  }
  rounded(felt,finish.foam,-.34,.923,.075,.43,.009,.26,.005);
  const strip=rounded(felt,finish.foam,.20,.923,.198,.24,.009,.164,.004);
  strip.rotation.y=.05;
  box(felt,finish.hardware,-.15,.932,-.235,.415,.006,.034);
  for(let notch=0;notch<13;notch++)box(felt,finish.dark,-.342+notch*.030,.936,-.238,.002,.002,.015);
  rounded(felt,finish.dark,1.00,.917,-.283,.163,.015,.084,.005);
  bar(felt,finish.hardware,[.45,.94,-.14],[.64,.94,-.11],.016);
  bar(felt,finish.dark,[.64,.94,-.11],[.73,.94,-.10],.021);
  const mats=add('workbench-floor-mat','Black floor mat under tool benches',[5.22,-.32],0,
    'Interlocking dark floor tiles are visible under the lower storage in IMG_2669. Run length is estimated.');
  mats.userData.walkable=true;
  box(mats,finish.dark,0,.011,0,2.20,.022,.64);
  for(const [x,id,color] of [[5.39,'B',0x972c22],[5.72,'A',0xa83b2b],[6.05,'U',0x262829]]){
    const supply=add(`pack-stock-${id}`,`Tool bench stock basket ${id}`,[x,-.425],0,
      'X5 still 070 and F34D 000675 show this floor storage. The assignment to paper or bags is unverified.');
    supply.userData.blockingFloorStock=true;
    if(id!=='U')supply.userData.layout='as-built';
    basket(supply,metal(color,.77,.035),0,.020,0,.33,.25,.286,true);
    if(id==='U'){
      rounded(supply,finish.frost,.031,.201,.043,.177,.053,.148,.009);
      rounded(supply,finish.white,-.074,.165,-.038,.127,.032,.104,.007);
    }
  }

  const benchReturn=add('tool-bench-return','Worktop beside the white gallery table',[7.06,-.31],0,
    'F34D 000800 shows the perpendicular worktop reaching the other side of the white gallery table. Estimated width and height follow the photographed seam.');
  desk(benchReturn,1.15,.726,.56,finish.bench);
  rounded(benchReturn,finish.cloth,0,.732,0,1.11,.009,.522,.005);

  const whiteBench=add('white-gallery-workbench','White gallery worktable',[7.97,-1.15],-PI/2,
    'IMG_2672 and F34D 000800/000875 show this table. Footprint and worktop height use low-confidence depth and photo estimates.');
  whiteBench.userData.blockingFloorStock=true;
  desk(whiteBench,1.34,.72,.56,finish.bench);
  rounded(whiteBench,finish.wood,-.298,.743,-.106,.339,.038,.217,.009);
  for(const x of [-.412,-.297,-.182])box(whiteBench,finish.wood,x,.770,-.106,.009,.041,.212);
  for(const z of [-.21,-.004])box(whiteBench,finish.wood,-.298,.770,z,.338,.039,.010);
  basket(whiteBench,metal(0x943a36),.347,.72,-.116,.27,.090,.17,true);

  const ribStock=add('stock-rib-shell','Floor stock · Rib shell family',[7.94,-1.44],-PI/2,
    'X5 094 and F34D 000875 show loose rib-shaped shells. M055 is a production mesh for the observed part family. Quantity, exact variant and hand are unverified.');
  basket(ribStock,finish.dark,0,.018,0,.48,.185,.35,true);

  add('stock-spine-and-base','White worktable · Spine and base references',[7.96,-.99],-PI/2,
    'IMG_2672 shows loose spine halves and round bases. The displayed M020 and M021 production meshes represent those observed product families. Exact variants and quantities are unverified.');
  const loader=new GLTFLoader();
  const partFinish=metal(0x252629,.43,.12);
  for(const [id, parts] of [
    ['stock-rib-shell', [['M055',0,.108,0,PI/2]]],
    ['stock-spine-and-base', [['M020',-.039,.726,.113,.30],['M021',.25,.726,.0,0]]]
  ]){
    const asset=items.find(item=>item.id===id);
    asset.loadDetails=()=>asset.ready??=Promise.all(parts.map(async ([part,x,y,z,yaw])=>{
      const {scene:model}=await loadMobileModel(loader,new URL(`./rehearsal/assets/${part}.glb`,import.meta.url).href);
      model.position.set(x,y,z);
      model.rotation.y=yaw;
      model.traverse(node=>{
        if(!node.isMesh)return;
        node.material=partFinish;
        node.castShadow=true;
        node.receiveShadow=true;
      });
      asset.owner.add(model);
    })).then(()=>asset).catch(error=>{asset.loadError=error;return null;});
    if(!deferStock)asset.loadDetails();
  }

  const wrapStock=add('wrap-stock','Floor-level bubble wrap',[6.04,-1.00],0,
    'X5 still 070 shows an upright bubble-wrap roll by the seam between the two tool-wall benches. The displayed as-built pose is cleared of the modeled folding legs. The as-built roll’s anchor and dimensions remain estimates.');
  wrapStock.userData.blockingFloorStock=true;
  wrapStock.userData.layout='as-built';
  const wrapFinish=new THREE.MeshStandardMaterial({color:0xd6d7c8,roughness:.56,transparent:true,opacity:.74});
  cylinder(wrapStock,wrapFinish,0,.169,0,.185,.338);
  cylinder(wrapStock,finish.wood,0,.170,0,.047,.340);
  for(let index=0;index<6;index++){
    const loop=torus(wrapStock,wrapFinish,0,.038+index*.051,0,.186,.186,.015);
    loop.rotation.x=PI/2;
  }
  const planned=add('planned-wrap','Proposed ceiling-mounted bubble-wrap roll',[6.59,-.58],0,
    'Proposed: pull bubble wrap from the ceiling roll above the return worktop. Bracket and mounting point require measurement and verification.');
  planned.userData.layout='proposed';
  planned.userData.ceilingMounted=true;
  cylinder(planned,finish.steel,0,2.138,0,.025,.79).rotation.z=PI/2;
  cylinder(planned,wrapFinish,0,2.138,0,.161,.641).rotation.z=PI/2;
  for(const side of [-1,1]){
    const x=side*.377;
    box(planned,finish.steel,x,2.472,0,.109,.023,.125);
    bar(planned,finish.steel,[x,2.138,0],[x,2.46,0],.023);
  }
  const tail=box(planned,wrapFinish,0,1.820,-.149,.612,.635,.009);
  tail.rotation.x=-.078;
  planned.visible=false;

  const proposedSupply=add('planned-pack-stock','Proposed mailer bins and paper insert tray',[7.05,-.37],0,
    'Proposed: two open mailer bins and a shallow paper-insert tray at the return worktop, beside the roll and next to the staging table.');
  proposedSupply.userData.layout='proposed';
  for(const [index,x] of [-.39,-.075].entries()){
    basket(proposedSupply,metal(0x925947,.63,.05),x,.734,-.018,.256,.117,.277);
    box(proposedSupply,finish.dark,x,.766,-.03,.206,.017,.211);
    box(proposedSupply,finish.dark,x,.785,-.022,.190,.009,.179).rotation.y=(index ? 1 : -1)*.08;
  }
  basket(proposedSupply,finish.wood,.242,.735,.008,.237,.052,.278);
  box(proposedSupply,finish.white,.245,.761,.008,.187,.022,.223);
  for(const [text,x,width] of [['MAILERS A',-.390,.216],['MAILERS B',-.075,.216],['PAPER',.242,.188]]){
    const canvas=document.createElement('canvas');
    canvas.width=256;canvas.height=64;
    const context=canvas.getContext('2d');
    context.fillStyle='#eeeada';context.fillRect(0,0,256,64);
    context.fillStyle='#283b31';context.font='bold 34px sans-serif';context.fillText(text,16,46);
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const label=new THREE.Mesh(new THREE.PlaneGeometry(width,.054),new THREE.MeshBasicMaterial({map}));
    label.position.set(x,.801,-.165);
    label.rotation.y=PI;
    proposedSupply.add(label);
  }
  proposedSupply.visible=false;

  const peg = add('tool-wall','Pegboard tool wall',[4.79,-.113],PI,
    'The window-side wall carries a brown pegboard and organized tools in IMG_2669, IMG_2673, and IMG_2674. Exact fastener and tool positions are approximate.');
  makePegboard(peg);

  const mountGallery=()=>[...placeWallProducts(root),...placeWhiteWallFrames(root)];
  if(deferWallMounts)deferWallMounts(mountGallery);
  else items.push(...mountGallery());

  const wallShelves=add('corner-floating-shelves','Floating corner shelves',[7.18,-.207],PI,
    'This corner shows dark wood shelving against the painted white wall in IMG_2671 and IMG_2672.');
  for (const [row,y] of [1.17,1.54,1.91].entries()){
    box(wallShelves,finish.wood,0,y,.018,.80,.032,.24);
    for(const side of [-1,1]){
      bar(wallShelves,finish.steel,[side*.31,y-.11,-.058],[side*.31,y-.018,.10],.013);
    }
    for(let i=0;i<3;i++){
      const x=-.25+i*.24;
      cylinder(wallShelves,coloredPlastic[(row+i)%6],x,y+.112,.03,.034,.184);
      cylinder(wallShelves,finish.dark,x,y+.211,.03,.034,.029);
    }
  }

  const left = add('aisle-open-left-shelf','Left closet shelving',[.327,-2.207],PI/2,
    'The shelving sits inside the open closet. Its position and height follow RoomPlan storage 550B1B38 and X5 frame 077.');
  shelf(left,.76,.44,[.12,.48,.84,1.22,1.60],1.88);
  tote(left,-.19,.49,0,.27,.17,.26,3);
  tote(left,.16,.85,0,.27,.17,.26,2);
  tote(left,-.18,1.23,0,.27,.17,.26,1);

  // 19 Dec 2026 (X5 photos 074, 075, 077): the black shelving starts just south of the breaker panel (north post about world z -2.36)
  // and runs south behind the closet's south jamb; it was centred in the opening before.
  const right=add('aisle-open-right-shelf','Opposite open closet shelf',[2.04,-2.02],-PI/2,
    'Second closet, open to the connector. The existing closet leaf is omitted from the computerized view by request.');
  shelf(right,.69,.37,[.12,.52,.92,1.35,1.75],1.98);
  tote(right,-.15,.53,.015,.27,.165,.25,5);
  tote(right,.15,.94,.015,.27,.165,.25,4);

  const toilet=add('bathroom-toilet','Bathroom toilet',[.85,-4.900],0,
    'The toilet position comes from the room scan and its form is corroborated by the X5 bathroom panorama.');
  sphere(toilet,finish.ceramic,0,.135,.035,.137,.135,.249);
  sphere(toilet,finish.ceramic,0,.281,.097,.199,.127,.238);
  const seat=torus(toilet,finish.ceramic,0,.369,.107,.169,.226,.11);
  seat.rotation.x=Math.PI/2;
  sphere(toilet,finish.ceramicShade,0,.346,.107,.158,.018,.190);
  box(toilet,finish.ceramic,0,.605,-.198,.38,.353,.198);
  box(toilet,finish.ceramic,0,.794,-.198,.408,.044,.228);
  cylinder(toilet,finish.hardware,.116,.82,-.196,.016,.009);

  const sink=add('bathroom-pedestal-sink','Bathroom pedestal sink',[2.08,-3.91],-PI/2,
    'A white pedestal sink and small white-framed mirror are visible together in X5 frame 076.');
  sphere(sink,finish.ceramic,0,.074,0,.106,.076,.140);
  cylinder(sink,finish.ceramic,0,.405,-.018,.073,.65);
  basin(sink,0,.838,0,.51,.405);
  faucet(sink,0,.838,-.132);
  box(sink,finish.ceramic,0,1.48,-.179,.43,.62,.036);
  box(sink,finish.mirror,0,1.48,-.155,.361,.546,.014);

  const shower=add('bathroom-shower','Frosted corner shower',[1.81,-4.78],0,
    'X5 frame 076 shows a frosted enclosure between the toilet and sink. Its width and depth remain approximate.');
  box(shower,finish.ceramic,0,.043,0,.91,.086,.84);
  const showerCorners=[[-.455,.42],[.46,.42],[.46,-.42],[-.455,-.42]];
  for(const [x,z] of showerCorners) box(shower,finish.aluminum,x,.976,z,.026,1.86,.025);
  const front=box(shower,finish.frost,0,.977,.413,.885,1.78,.013);
  const side=box(shower,finish.frost,-.452,.977,0,.013,1.78,.81);
  front.castShadow=side.castShadow=false;
  for(const y of [.079,1.88]){
    box(shower,finish.aluminum,0,y,.42,.925,.035,.029);
    box(shower,finish.aluminum,-.455,y,0,.032,.035,.84);
  }
  bar(shower,finish.hardware,[.165,.89,.431],[.165,1.15,.431],.012);

  const utility=add('utility-sink','Laundry utility sink',[.38,-.665],PI/2,
    'RoomPlan locates the utility sink against the end wall, and X5 frame 072 shows its open floor approach under the counter.');
  // The wall-mounted surface, basin and exposed plumbing leave the tiled approach clear.
  const top=.953;
  const counterDepth=.56;
  const counterWidth=1.12;
  const sinkWidth=.565;
  const sinkDepth=.456;
  const wing=(counterWidth-sinkWidth)/2;
  for(const side of [-1,1]){
    box(utility,finish.bench,side*(sinkWidth+wing)/2,top-.019,0,wing,.038,counterDepth);
  }
  const lip=(counterDepth-sinkDepth)/2;
  for(const side of [-1,1]){
    box(utility,finish.bench,0,top-.019,side*(sinkDepth+lip)/2,sinkWidth,.038,lip);
  }
  basin(utility,0,top,0,sinkWidth,sinkDepth);
  faucet(utility,0,top,-.205);
  bar(utility,finish.ceramic,[0,.78,0],[0,.53,0],.034);
  bar(utility,finish.ceramic,[0,.53,0],[0,.53,-.23],.034);

  const air=add('tool-wall-air-conditioner','Window-wall air conditioner',[4.38,-.221],PI,
    'The upper wall beside the pegboard has a window-style air-conditioning unit in IMG_2669 and IMG_2674. The modeled mount and casing dimensions are approximate.');
  box(air,finish.white,0,2.27,0,.57,.307,.223);
  box(air,finish.vent,0,2.238,.115,.51,.184,.013);
  for(let row=0;row<8;row++){
    box(air,finish.white,0,2.166+row*.0205,.125,.477,.006,.004);
  }
  box(air,finish.dark,-.112,2.383,.119,.220,.042,.012);
  box(air,finish.white,.177,2.383,.118,.124,.039,.014);
  sphere(air,finish.vent,.177,2.384,.129,.016,.016,.009);

  const fan = add('main-room-ceiling-fan','Main room ceiling fan',[5.52,-2.59],0,
    'The comparison capture locates the fan rotation axis and the blade height. Its silhouette is corroborated by IMG_2667 and IMG_2668.');
  fan.userData.ceilingMounted=true;
  cylinder(fan,finish.dark,0,2.521,0,.104,.043);
  cylinder(fan,finish.steel,0,2.405,0,.023,.215);
  cylinder(fan,finish.dark,0,2.235,0,.137,.122);
  cylinder(fan,finish.ceramic,0,2.172,0,.099,.020);
  for(let i=0;i<5;i++){
    const blade=new THREE.Group();
    blade.rotation.y=i*2*PI/5;
    fan.add(blade);
    bar(blade,finish.dark,[.096,2.232,0],[.274,2.241,.02],.013);
    box(blade,finish.antique,.418,2.244,.021,.403,.015,.119).rotation.x=.11;
  }

  for(const {owner} of items) batchParts(owner);
  return items;
}
