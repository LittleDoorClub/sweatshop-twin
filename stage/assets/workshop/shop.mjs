// 21 Dec 2026 (speed-looks, Gabe's Codex twin review Rec 01): the shared overview / close-up levels (detail-levels.mjs),
// imported first so globalThis.__sweatshopDetail exists before any room or drop-in file runs; and the shop's
// fixed-light overview (fixed-light.mjs).
import {levels} from './detail-levels.mjs';
import {createFixedLight} from './fixed-light.mjs';
import {overviewBatch} from './overview-batch.mjs';
import {adaptiveSharpness} from './render-sharpness.mjs';
import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from './mobile-assets.mjs';
import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {CameraRig} from './camera-rig.mjs';
import {buildRoom} from './room.mjs';
import {buildFurnishings} from './furnishings.mjs';
import {machines} from './machines.mjs';
import {makePrinter} from './printers.mjs';
import {attachSimulation} from './simulation.mjs';
import {stations,fixturePlacements} from './job/route.mjs';
import {createPacking} from './job/packing.mjs';
import {createKit,KIT_SOURCE} from './assembly.mjs';
import {createBenchAssembly} from './bench-assembly.mjs';
import {attachOrderBoard} from './order-board.mjs';
import {createSelectionLook} from './selection-look.mjs';
import {createDrawMerge} from './draw-merge.mjs';
// HOME FARM (21 Dec 2026): with ?site=home the same scene code opens Gabe's home print farm (home/site.mjs).
import {IS_HOME,ROOM} from './home/site.mjs'; // HOME SIGN-IN (21 Dec 2026): ROOM = the home room's file, loaded only signed in

const assemblyAnchor=[7.78,.79,-1.31];
const prepAnchor=[5.30,.923,-.59];
const assemblyWorkbenchAnchor=[7.78,.722,-1.31];
const printGroupIds=['titan-1','bones','titan-2'];
const stationPart={
  Frame:{id:'white-gallery-workbench',point:[7.85,1.06,-1.38]},
  Backing:{id:'white-gallery-workbench',point:[7.78,.89,-1.40]},
  Felt:{id:'felt-workbench',point:[5.50,1.015,-.65]},
  Sculpture:{id:'bin-3-4',point:[7.62,1.51,-4.73]}
};
export const mapAnchors={
  orders:[6.75,1.93,-4.25],parts:[7.60,1.54,-4.69],
  assembly:[7.74,1.02,-1.37],packing:[7.57,.85,-.83],printers:[5.55,1.68,-4.43]
};

// Walk eye height (camera controller v2, 20 Dec 2026): 1.56 m is the calibrated Build 19 walk eye; the Height control
// goes from 0.80 m (low, a seated or crouched look) to 2.20 m (just under the track lights; the ceiling is 2.54 m).
const WALK_EYE=1.56,WALK_EYE_MIN=.80,WALK_EYE_MAX=2.20;

export async function openShop(canvas,holder,{spotlight=false,lean=false,navigation=false,packingLayout='as-built',detailsGate=null,viewInsets=null,controls=null}={}) {
  const [source,collision]=await Promise.all([fetch('./shell.json'),navigation?import('./walk-collision.mjs'):null]);
  if(!source.ok)throw new Error('Build 07 shell is unavailable.');
  const shell=IS_HOME?ROOM.HOME_SHELL:await source.json();
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0xa5b4a7);
  const ambient=new THREE.HemisphereLight(0xf7faf4,0xc6b09a,2.45);
  scene.add(ambient);
  const sun=new THREE.DirectionalLight(0xfff4de,2.05);
  sun.position.set(5.5,6.9,-3.9);sun.target.position.set(5.4,0,-2.9);
  const compact=lean&&navigator.hardwareConcurrency<=4&&/Android/i.test(navigator.userAgent);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(compact?512:1024);sun.shadow.normalBias=.013;
  Object.assign(sun.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.2,far:16});
  scene.add(sun,sun.target);
  const roomRoot=new THREE.Group();scene.add(roomRoot);
  const room=IS_HOME?ROOM.buildHomeRoom(roomRoot):buildRoom(roomRoot,shell);
  if(IS_HOME){room.light(sun);globalThis.__b19Home=room;} // HOME FARM: sun over the home room; splat hook (home/home-scene.mjs)
  function setRoomEnvelope(walking){
    room.ceiling.visible=walking;
    // The blue LED strip (and its wash lights) stays on in Orbit too, so the TV remote's lights key shows (20 Dec 2026).
    for(const lamp of room.ceilingFixtures)if(lamp.name!=='Ceiling LED strings')lamp.visible=walking;
    for(const {mesh,b} of room.wallMeshes){
      if(!b.name.startsWith('Lower perimeter'))continue;
      const height=b.top-b.bottom;
      const shown=walking?height:Math.min(height,Math.max(.012,.72-b.bottom));
      mesh.visible=walking||b.bottom<.72;
      mesh.scale.y=shown/height;mesh.position.y=b.bottom+shown*.5;
    }
    for(const {mesh,near} of room.perimeterDetails)if(near)mesh.visible=walking;
  }
  setRoomEnvelope(false);
  const assets=new Map();
  let mountGallery=null;
  for(const asset of (IS_HOME?[]:buildFurnishings(roomRoot,{deferStock:lean,
    deferWallMounts:lean?mount=>{mountGallery=mount;}:null}))){
    if(asset.id==='console-chair'){
      // Detached from the scene before any picking or collision registry is built.
      asset.owner.removeFromParent();
      continue;
    }
    const layout=asset.owner.userData.layout;
    if(['label-console-a','wrap-stock','planned-wrap'].includes(asset.id))asset.owner.visible=false;
    else if(layout==='proposed')asset.owner.visible=packingLayout==='proposed';
    else if(layout==='as-built'&&packingLayout==='proposed')asset.owner.visible=false;
    else if(asset.owner.userData.ceilingMounted)asset.owner.visible=false;
    assets.set(asset.id,asset);
  }
  // HOME FARM: no order TV at Gabe's house; the Orders tab still lists the orders.
  const orderBoard=IS_HOME?{screen:null,status:()=>null,update(){}}:attachOrderBoard(assets.get('workflow-tv')?.owner);
  const printers=new Map();
  for(const spec of machines){
    const machine={...spec};
    const model=makePrinter(machine);
    model.group.position.set(machine.x,machine.y,machine.z);
    model.group.name=machine.name;
    roomRoot.add(model.group);
    printers.set(machine.id,{...model,machine,id:machine.id,owner:model.group,driver:attachSimulation({...model,machine})});
  }
  // 19 Dec 2026 fix (Anthony: after Godzilla-2 was remodeled, the 3 printers on top were not high enough to be seen):
  // a printer with standsOn is set down on the top face of that machine's shelf as it is built now, read from the model
  // (its "Plywood top shelf" board, else the top of the whole machine), so its lowest point (feet) rests on the surface.
  for(const {machine,owner} of printers.values()){
    const host=machine.standsOn&&printers.get(machine.standsOn)?.owner;
    if(!host)continue;
    host.updateWorldMatrix(true,true);
    let board=null;
    host.traverse(node=>{if(!board&&node.isMesh&&/^Plywood top shelf/.test(node.name))board=node;});
    const top=new THREE.Box3().setFromObject(board??host,true).max.y;
    owner.updateWorldMatrix(true,true);
    const feet=new THREE.Box3().setFromObject(owner,true).min.y;
    owner.position.y+=top-feet;
    owner.updateWorldMatrix(true,true);
    machine.y=owner.position.y;
    owner.userData.standsOn={host:machine.standsOn,surfaceY:top};
  }
  room.afterPrinters?.(printers); // HOME FARM: plywood board, PEI sheet and spool stands on the stacked Gigas
  // 20 Dec 2026 (draw-merge): pieces that look the same are drawn as one merged mesh, and a piece is drawn on its own
  // again only while it is selected, moving, hidden or changed (draw-merge.mjs). Anthony, 20 Dec 2026 (summary): all
  // the spray paint cans could be one object, and a selected can becomes its own object only when needed. It starts
  // after the first picture and is exact, so it replaces the far-view merge (overview-batch.mjs) whenever it is on.
  // ?merge=0 turns it off (old drawing, far-view merge included).
  const merge=createDrawMerge(THREE,{scene,enabled:!/[?&]merge=0(&|$)/.test(location.search)});
  const wide=lean&&!merge.enabled?overviewBatch(roomRoot,scene,assets):null;
  // 20 Dec 2026 (speed-looks): edge smoothing on for phones too (was off on 3x screens); phones start at 1.25 and
  // sharpen up to 2 only while frames stay fast (render-sharpness.mjs). Small Android phones stay as before.
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!compact,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,compact?1:lean?1.25:1.65));
  if(lean&&!compact)adaptiveSharpness(renderer,{start:1.25,max:2,onChange:()=>look.setSize(canvas.clientWidth,canvas.clientHeight)});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  const normalExposure=1.12;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=normalExposure;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=compact?THREE.BasicShadowMap:lean?THREE.PCFShadowMap:THREE.PCFSoftShadowMap;
  if(lean){renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.localClippingEnabled=true;}
  // 21 Dec 2026 (speed-looks, Rec 01 of Gabe's Codex twin review: "Light the room once. Load detail up close."): seen from
  // afar, the shop's unmoving surfaces are drawn from a copy whose light was measured once with the shop's own lamps and
  // materials (fixed-light.mjs). The copy stands in only inside the overview's own draw; taps, labels and the selection
  // still use the originals. Phones only (lean), the shop only. ?fixed=0 turns it off.
  const printerGroups=new Set([...printers.values()].map(p=>p.owner));
  const fixedLight=lean&&!IS_HOME?createFixedLight(THREE,{renderer,scene,root:roomRoot,enabled:!/[?&]fixed=0(&|$)/.test(location.search),
    why:node=>merge.enabled?merge.why(node):'',ignoreLight:light=>{for(let n=light;n;n=n.parent)if(printerGroups.has(n))return true;return false;}}):null;
  window.__sweatshopFixedLight=fixedLight;
  const frustum=new THREE.Frustum(),frustumMatrix=new THREE.Matrix4();
  let shadowTime=0,detailTime=0,lastDraw=0;
  const lastPose=new THREE.Matrix4(),lastProjection=new THREE.Matrix4();
  const camera=new THREE.PerspectiveCamera(50,1,.020,70);
  // Camera controller v2 (camera-rig.mjs, 20 Dec 2026) is the camera's only owner: Walk and Orbit, the Height control,
  // Stop, and every programmatic view. OrbitControls is gone. These are the same Orbit numbers Build 19 used:
  // pinch follows the fingers 1:1, and pinch or scroll flies toward what is under your fingers (zoomToCursor).
  const orbitLimits={rotateSpeed:.42,zoomSpeed:1,panSpeed:.44,minDistance:.08,maxDistance:26,minPolarAngle:0,maxPolarAngle:1.37,
    rotate:true,zoomToCursor:true,liftTargetY:[-.5,4],minCameraY:.22};
  let rig=null; // mounted just before the first view (see home(true) below)
  const limits=patch=>{Object.assign(orbitLimits,patch);rig?.setOrbitLimits(patch);};
  // The selected object gets Anthony's chosen look everywhere in the twin (selection-look.mjs): Color tint + Lift,
  // no glow, no dim, no boxes, in Rubicon aqua #8CBECF by default (the module's default color).
  // Anthony, 19 Dec 2026 (summary): he wants the color tint with the lift, in the light aqua his Rubicon closeout
  // viewer uses on a selected object, and to see color options (the Color button, selection-color.mjs).
  const look=createSelectionLook(THREE,{renderer,scene,camera,style:'glow',color:0x8cbecf}); // Anthony, 19 Dec 2026 (summary): glow aura + lift, selected object never dims
  let lookTarget=null; // what the shop itself has selected in the look (drop-in modules select their own)
  let kit=null,kitLoad=null,benchAssembly=null,feltRoll=null;
  const packing=createPacking(THREE,scene,fixturePlacements.worktop.center,{
    yaw:-Math.PI/2, ceilingY:shell.height, floorY:0,
    labelAnchor:fixturePlacements.labels.origin,labelYaw:fixturePlacements.labels.yaw
  });
  packing.setStep('none',0,packingLayout);
  if(IS_HOME){packing.group.removeFromParent();packing.group.traverse(n=>{n.raycast=()=>{};});} // HOME FARM: packing is in the shop only
  let inspection=false;
  const workBackground=scene.background;
  const onlyPartBackground=new THREE.Color(0x2a3238);
  const closeLight=new THREE.DirectionalLight(0xffedda,2.15);
  closeLight.position.set(6.6,2.1,-1.85);closeLight.target.position.set(...assemblyAnchor);
  scene.add(closeLight,closeLight.target);closeLight.visible=false;
  const clock={overview:false,printGroup:false};
  const vector=p=>new THREE.Vector3(...p);
  const fixed=(eye,target,fov)=>({eye:vector(eye),target:vector(target),fov});
  const up=new THREE.Vector3(0,1,0);
  const floor=shell.boxes.find(box=>box.material==='floor');
  const roomBounds=new THREE.Box3(
    new THREE.Vector3(floor.x0,floor.bottom,-floor.y1),
    new THREE.Vector3(floor.x1,shell.height,-floor.y0));
  // Bounds measured from building_exterior.glb and paint_area.glb in room coordinates.
  // Reserve the patio on the very first frame. No auto-zoom when either asset arrives.
  const overviewPoints=IS_HOME?boxCorners(roomBounds):[
    ...boxCorners(roomBounds),
    ...boxCorners(new THREE.Box3(new THREE.Vector3(-.45,-.11,-5.77),new THREE.Vector3(8.53,3.14,.46))),
    ...boxCorners(new THREE.Box3(new THREE.Vector3(8.4,-.135,-6.646),new THREE.Vector3(13,2.96,1.355)))
  ];
  // Codex visual review, Rec 04 (21 Dec 2026, relayed by orchestrator 4): start the whole-shop view closer. On a phone held
  // upright it is framed on the building (room + exterior); the patio past the double doors runs off the edge. Wider
  // screens keep the patio in the frame. Recenter comes back to the same view.
  const buildingPoints=IS_HOME?overviewPoints:overviewPoints.slice(0,16);
  const framedPoints=(aspect=viewportAspect())=>aspect<.85?buildingPoints:overviewPoints;
  function viewportAspect(){
    return Math.max(1,canvas.clientWidth)/Math.max(1,canvas.clientHeight);
  }
  function boxCorners(box) {
    const points=[];
    for(const x of [box.min.x,box.max.x])
      for(const y of [box.min.y,box.max.y])
        for(const z of [box.min.z,box.max.z])points.push(new THREE.Vector3(x,y,z));
    return points;
  }
  function fitPoints(points,target,back,aspect,fov,margins){
    const right=new THREE.Vector3().crossVectors(up,back).normalize();
    const screenUp=new THREE.Vector3().crossVectors(back,right);
    const slope=Math.tan(THREE.MathUtils.degToRad(fov/2));
    const offset=new THREE.Vector3();
    let distance=0;
    for(const point of points){
      offset.copy(point).sub(target);
      const fitX=Math.abs(offset.dot(right))/(slope*aspect*margins[0]);
      const fitY=Math.abs(offset.dot(screenUp))/(slope*margins[1]);
      distance=Math.max(distance,offset.dot(back)+Math.max(fitX,fitY));
    }
    return {eye:target.clone().addScaledVector(back,distance),target,fov};
  }
  // Parts of the 3D view covered by buttons along its top and bottom edges, as shares of its height
  // (mobile.mjs passes viewInsets: the Move / Height / Recenter / Look row sits over the bottom of the view).
  function insetShares(){
    const height=Math.max(1,canvas.clientHeight),inset=viewInsets?.()??{};
    const share=v=>THREE.MathUtils.clamp((Number(v)||0)/height,0,.4);
    return {top:share(inset.top),bottom:share(inset.bottom)};
  }
  // 19 Dec 2026 fix (Anthony: the shop was cut off on the right on the Orders tab): fit the whole box into the part of
  // the view that is not covered, then slide the camera sideways and up or down until the box's picture is centered
  // there. fitPoints alone keeps the box's middle at the middle of the screen, and perspective then pushes the picture
  // to one side.
  const fitCamera=new THREE.PerspectiveCamera(50,1,.02,500);
  function fitCentered(points,back,aspect,fov,margins,inset){
    const box=new THREE.Box3().setFromPoints(points);
    const radius=box.getSize(new THREE.Vector3()).length()/2;
    const right=new THREE.Vector3().crossVectors(up,back).normalize();
    const screenUp=new THREE.Vector3().crossVectors(back,right);
    const low=-1+2*inset.bottom,high=1-2*inset.top,middle=(low+high)/2,half=(high-low)/2;
    // Strips covered along the left and right edges (the TV remote's corner on wide screens); none by default.
    const xLow=-1+2*(inset.left??0),xHigh=1-2*(inset.right??0),xMiddle=(xLow+xHigh)/2,xHalf=(xHigh-xLow)/2;
    const slope=Math.tan(THREE.MathUtils.degToRad(fov/2));
    const target=box.getCenter(new THREE.Vector3());
    const start=fitPoints(points,target,back,aspect,fov,[margins[0]*xHalf,margins[1]*half]);
    let distance=start.eye.distanceTo(target);
    fitCamera.fov=fov;fitCamera.aspect=aspect;fitCamera.updateProjectionMatrix();
    const eye=new THREE.Vector3(),v=new THREE.Vector3();
    for(let i=0;i<12;i++){
      eye.copy(target).addScaledVector(back,distance);
      fitCamera.position.copy(eye);fitCamera.lookAt(target);fitCamera.updateMatrixWorld(true);
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
      for(const point of points){
        v.copy(point).project(fitCamera);
        x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);
      }
      const dx=(x0+x1)/2-xMiddle,dy=(y0+y1)/2-middle;
      const scale=Math.max((x1-x0)/2/(xHalf*margins[0]),(y1-y0)/2/(half*margins[1]));
      if(Math.abs(dx)<.002&&Math.abs(dy)<.002&&Math.abs(scale-1)<.002)break;
      target.addScaledVector(right,dx*distance*slope*aspect).addScaledVector(screenUp,dy*distance*slope);
      distance=Math.max(radius*1.05,distance*(1+(scale-1)*.9));
    }
    eye.copy(target).addScaledVector(back,distance);
    return {eye:eye.clone(),target:target.clone(),fov};
  }
  function homePreset(){
    const aspect=viewportAspect();
    // HOME FARM: the home room is seen from the closet and door side, so the Giga stack doesn't hide the shelves.
    const back=(IS_HOME?(aspect<.85?new THREE.Vector3(-1.15,1,.55):new THREE.Vector3(-.75,.8,1))
      :aspect<.85?new THREE.Vector3(1,1.06,.18):new THREE.Vector3(.28,1.13,1)).normalize();
    const preset=fitCentered(framedPoints(aspect),back,aspect,aspect<1?51:47,[.95,.94],insetShares());
    limits({maxDistance:Math.max(26,preset.eye.distanceTo(preset.target)*1.22)});
    return preset;
  }
  function frameOverview(instant){
    setView(homePreset(),instant);
    clock.overview=true;
  }
  const size=new THREE.Vector2();
  let mode='orbit',modeCallback,blockedWalk,resolveWalk=null;
  let last=0, selection=null, pointerStart, pickCallback, frameCallback, hasDrawn=false;
  let renderCamera; // set by useRenderCamera; declared up here because taps read it
  let screenTap, screenPress, screenFocus=null, screenFlight=null, screenReturn=null; const screenMeshes=[], tickers=new Set();
  if(room.update)tickers.add(()=>room.update(camera)); // HOME FARM: walls facing the camera step aside
  const tapTargets=[]; // models added after load that answer their own taps (the outside paint area)
  const ray=new THREE.Raycaster();
  const lookup=new WeakMap(),owners=new WeakSet();
  const owned=node=>{for(let test=node;test;test=test.parent)if(lookup.has(test)||owners.has(test))return true;return false;};
  function register(items) {
    for(const asset of items){
      owners.add(asset.owner);
      asset.owner.traverse(node=>{
        if(node.isMesh)lookup.set(node,asset);
      });
    }
  }
  register(assets.values());register(printers.values());
  function readyForParts(){
    if(kit)return Promise.resolve(kit);
    if(!kitLoad)kitLoad=loadMobileModel(new GLTFLoader(),new URL('./assets/felt-roll.glb',import.meta.url).href).then(({scene:asset})=>{
      feltRoll=asset.getObjectByName('felt_roll');
      if(!feltRoll)throw new Error('The verified felt roll is unavailable.');
      return createKit(THREE,scene,assemblyAnchor);
    }).then(loaded=>{
      kit=loaded;
      for(const mesh of Object.values(kit.parts))lookup.set(mesh,{id:mesh.userData.assetId,owner:mesh});
      return kit;
    }).catch(error=>{kitLoad=null;throw error;});
    return kitLoad;
  }
  function loadGalleryDetails(){
    if(mountGallery){
      for(const asset of mountGallery())assets.set(asset.id,asset);
      mountGallery=null;
    }
    const later=[...assets.values()].filter(asset=>asset.loadDetails||asset.ready);
    return Promise.all(later.map(async asset=>{
      if(await (asset.loadDetails?.()??asset.ready))register([asset]);
    }));
  }
  let labeler=null;
  packing.group.traverse(node=>{
    if(node.userData.assetId==='label-console-a'){
      labeler={id:'label-console-a',owner:node};
      register([labeler]);
    }
  });
  const casing=assets.get('label-console-a');
  if(casing) casing.owner.visible=false;

  // Every programmatic view (fly to a printer, the whole-shop view, a printer screen) goes through the camera rig:
  // instant views are written at once, others glide for 480 ms with the same little lift over long flights as before.
  // A view taken in Walk keeps Walk: you stay where you stand and turn to face it (Anthony, 20 Dec 2026: no button may
  // switch Walk to Orbit). Leaning into a printer's touchscreen is the one exception below (unchanged printer interface).
  function setView(preset,instant=false){
    clock.printGroup=false;
    clock.overview=false;
    rig.view(preset,{instant,lift:Math.min(1.5,Math.max(0,(camera.position.distanceTo(preset.eye)-1.25)*.26))});
  }
  function clearFocus(){
    selection=null;
    if(lookTarget){look.clear('shop');lookTarget=null;}
  }
  // 19 Dec 2026 (owner, summary): every selection must be easy to clear, the same way everywhere: tapping empty floor,
  // wall or sky, Esc, and the Close/X buttons. look.clear() with no owner ends whoever's selection it is; each owner's
  // onClear closes its own card (corner shelves, paint area) and lets go of the shop's selection.
  // Anthony, 20 Dec 2026 (summary): no Done button at all; a tapped object stops being selected after a short moment,
  // and a tap anywhere else gets rid of it. So the shop's own highlight clears itself SELECTION_HOLD seconds after it
  // appears (the frame loop below); cards with their own X (corner shelves, paint area) stay until closed or tapped away.
  const SELECTION_HOLD=2.5;let heldFor=0; // seconds the highlight has been on screen
  function clearSelection(){
    clearFocus();
    look.clear();
  }
  addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    const el=document.activeElement;
    if(el&&(/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)||el.isContentEditable))return;
    if(look.active||selection)clearSelection();
  });
  // The rig reports every mode change here (its buttons, setMode below, or a view taken from Walk).
  function changeMode(next){
    if(next===mode)return;
    mode=next;
    setRoomEnvelope(mode==='walk');
    modeCallback?.(mode);
  }
  function walkSpawn(){
    blockedWalk??=collision.createWalkCollision(shell,room.collision,[...assets.values()].filter(asset=>asset.owner.visible),room.door);
    const [x,z]=IS_HOME?ROOM.WALK.start:[shell.width*.63,-shell.depth*.50]; // HOME FARM: just inside the home room's door (home/home-room.mjs)
    for(const radius of [0,.30,.60,.90,1.20,1.60,2.10]){
      for(let i=0;i<(radius===0?1:12);i++){
        const angle=i*Math.PI/6;
        const candidate=[x+radius*Math.cos(angle),z+radius*Math.sin(angle)];
        if(!blockedWalk(...candidate))return candidate;
      }
    }
    return null;
  }
  function walkResolver(){
    blockedWalk??=collision.createWalkCollision(shell,room.collision,[...assets.values()].filter(asset=>asset.owner.visible),room.door);
    resolveWalk??=collision.createWalkResolver({blocked:blockedWalk,capAt:collision.createOverheadCaps(room.ceilingFixtures,{ceilingY:shell.height}),
      floorHeightAt:()=>0,eyeMinMeters:WALK_EYE_MIN,eyeMaxMeters:WALK_EYE_MAX});
    return resolveWalk;
  }
  // The same walk start as Build 19: eye 1.56 m at the spawn point, facing the printer bay, a touch below level.
  function walkPose([x,z]){
    const yaw=IS_HOME?Math.atan2(ROOM.WALK.look[0]-x,z-ROOM.WALK.look[1]):Math.atan2(4.36-x,4.57+z),pitch=-.06,eye=new THREE.Vector3(x,WALK_EYE,z);
    const target=eye.clone().add(new THREE.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)));
    return {eye,target,fov:innerWidth<650?67:60,eyeHeightMeters:WALK_EYE};
  }
  function resetWalk(spawn){
    clock.printGroup=false;clock.overview=false;
    rig.setMode('walk',{pose:walkPose(spawn)});
  }
  function setMode(next){
    if(!navigation||!rig||next===mode||!['walk','orbit'].includes(next))return mode;
    if(next==='walk'){
      const spawn=walkSpawn();
      if(!spawn)return mode;
      if(inspection&&kit)kit.group.visible=false;
      setInspection(false);resetWalk(spawn);
    }else{
      setInspection(false);
      rig.setMode('orbit',{pose:homePreset()});
      clock.overview=true;clock.printGroup=false;
    }
    return mode;
  }
  function home(instant=false){
    setInspection(false);
    if(mode==='walk'){
      const spawn=walkSpawn();
      if(spawn)resetWalk(spawn);
    }else frameOverview(instant);
  }
  // Kit, assembly, packing and printer-screen shots are Orbit views (the room is hidden, or you lean in), exactly as before
  // v2. They come from the Kit / Packing / Printers panels, not from the camera row or its Menu.
  function orbitHere(){if(rig?.mode==='walk')rig.setMode('orbit');}
  function setInspection(value){
    if(value)orbitHere();
    inspection=value;
    roomRoot.visible=!value;packing.group.visible=!value;
    scene.background=value?onlyPartBackground:workBackground;
    closeLight.visible=value;sun.castShadow=!value;
    limits({minDistance:value?.06:.08,maxPolarAngle:value?Math.PI-.15:1.37});
    clearFocus();
  }
  function inspectKit(view='exploded',part=null){
    if(!kit)return;
    setInspection(true);
    kit.resetAnchor();
    if(part)kit.selectPart(part,assemblyAnchor);
    else if(view==='assembled')kit.assembled();
    else kit.setPose('spread',1);
    const exploded=!part&&view!=='assembled';
    // Native +Y is the mating axis. Keep it vertical so all four pieces share one line.
    if(!exploded)kit.group.rotation.x=Math.PI/2;
    if(part==='Backing')kit.group.rotateOnWorldAxis(new THREE.Vector3(0,0,1),Math.PI);
    const center=kit.inspectionBounds().getCenter(new THREE.Vector3());
    const aspect=Math.max(.55,canvas.clientWidth/Math.max(1,canvas.clientHeight));
    const reverse=part==='Backing';
    const direction=reverse?new THREE.Vector3(-.38,.17,-1):
      exploded?new THREE.Vector3(-.66,.31,.84):new THREE.Vector3(-.24,.16,1);
    const distance=(exploded?.72:.37)/Math.min(1,aspect/.70);
    const eye=center.clone().add(direction.normalize().multiplyScalar(distance));
    setView(fixed(eye.toArray(),center.toArray(),42),true);
  }
  function focusPoint(point,kind='fixture'){
    const [x,y,z]=point;
    const factor=kind==='part'?.56:kind==='printer'?.85:1.19;
    setView(fixed([x-.86*factor,y+.69*factor,z+.79*factor],[x,y,z],innerWidth<650?52:46));
  }
  const fixtureViews={
    'white-gallery-workbench':'assembly-bench','parts-hutch':'stock-bins','bin-3-4':'stock-bins',
    'titan-2':'titan-2'
  };
  function aimPreset(preset) {
    setView(fixed(preset.eye,preset.target,innerWidth<650?preset.mobileFov:preset.fov));
  }
  function focusFixture(id,{inset=null}={}){
    clearFocus();
    const asset=assets.get(id)??printers.get(id);
    if(!asset)return;
    const bounds=new THREE.Box3().setFromObject(asset.owner);
    if(bounds.isEmpty())return;
    const point=bounds.getCenter(new THREE.Vector3()).toArray();
    selection=asset;
    if(spotlight&&['bones','titan-1','titan-2'].includes(id)){
      const large=asset.machine.model==='A2L';
      const eyeY=id==='titan-2' ? .44 : large ? .84 : .70;
      const eyeZ=id==='titan-2' ? .76 : large ? .69 : .61;
      const eye=asset.owner.localToWorld(new THREE.Vector3(.07,eyeY,eyeZ));
      const target=asset.owner.localToWorld(new THREE.Vector3(0,.16,.035));
      setView(fixed(eye.toArray(),target.toArray(),48));
    }else if(fixtureViews[id])aimPreset(stations[fixtureViews[id]].camera);
    else if(id==='felt-workbench')aimPreset({eye:[5.04,1.64,-1.78],target:[5.43,.92,-.57],fov:52,mobileFov:60});
    else if(id==='workflow-tv'){
      const screen=orderBoard.screen;
      const target=screen.getWorldPosition(new THREE.Vector3());
      screen.geometry.computeBoundingBox();
      const points=boxCorners(screen.geometry.boundingBox).map(point=>screen.localToWorld(point));
      const back=new THREE.Vector3(0,.11,1).transformDirection(screen.matrixWorld);
      // The TV remote passes the part of the view it covers, so the TV is centered in the part left free (20 Dec 2026).
      // Its TV view is not a tap selection: no glow and no lift, so the TV stays put and the view stays clean.
      if(inset)selection=null;
      setView(inset?fitCentered(points,back,viewportAspect(),47,[.86,.78],inset):fitPoints(points,target,back,viewportAspect(),47,[.86,.78]));
    }
    else if(printers.has(id))focusPoint(point,'printer');
    else focusClear(asset,bounds);
  }
  // 19 Dec 2026 (owner, summary): tapping an item on the green wall flew the camera BEHIND the wall, so the wall hid
  // the item. The usual fixture angle comes from one fixed side; now each candidate eye is checked with a ray to the
  // item's center and the first one whose first hit is the item itself wins. Wall-mounted items (asset.facing, the
  // direction their visible side faces) are tried head-on first, from inside the room.
  const sightRay=new THREE.Raycaster();
  function blocksSight(node){
    if(!node.isMesh||node.userData.fx||!pointerVisibility(node))return false;
    const materials=[node.material].flat();
    return materials.some(m=>m&&m.visible!==false&&!(m.transparent&&m.opacity<.05));
  }
  function inside(node,root){for(let test=node;test;test=test.parent)if(test===root)return true;return false;}
  function sightTo(eye,center,owner){
    const direction=center.clone().sub(eye),far=direction.length();
    sightRay.set(eye,direction.normalize());sightRay.near=0;sightRay.far=far+.6;sightRay.camera=camera;
    const first=sightRay.intersectObject(roomRoot,true).find(hit=>blocksSight(hit.object));
    return {clear:!first||inside(first.object,owner),blocker:first&&!inside(first.object,owner)?first.object.name||first.object.parent?.name||'mesh':null,
      at:first?first.distance:far};
  }
  function focusClear(asset,bounds){
    const center=bounds.getCenter(new THREE.Vector3()),fov=innerWidth<650?52:46;
    const candidates=[];
    if(asset.facing){
      // Head-on from the open side, a little above (the orbit limit keeps the eye at least ~12° above the target).
      const back=new THREE.Vector3(...asset.facing).setY(0).normalize();back.y=.32;back.normalize();
      const fit=fitPoints(boxCorners(bounds),center,back,viewportAspect(),fov,[.42,.42]);
      const distance=THREE.MathUtils.clamp(fit.eye.distanceTo(center),.85,1.6);
      const eye=center.clone().addScaledVector(back,distance);
      eye.y=Math.min(eye.y,shell.height-.12);
      candidates.push(eye);
    }
    const factor=1.19;
    for(const [sx,sz] of [[1,1],[-1,1],[1,-1],[-1,-1]])
      candidates.push(center.clone().add(new THREE.Vector3(-.86*sx*factor,.69*factor,.79*sz*factor)));
    const checked=candidates.map(eye=>({eye,...sightTo(eye,center,asset.owner)}));
    const pick=checked.find(c=>c.clear)??checked.reduce((best,c)=>c.at>best.at?c:best);
    lastFocusCheck={id:asset.id,eye:pick.eye.toArray(),target:center.toArray(),clear:pick.clear,blocker:pick.blocker,
      tried:checked.map(c=>({eye:c.eye.toArray().map(v=>+v.toFixed(3)),clear:c.clear,blocker:c.blocker}))};
    setView({eye:pick.eye,target:center,fov});
  }
  let lastFocusCheck=null;
  function printGroupPreset(){
    if(!IS_HOME&&document.getElementById('workshop')?.hasAttribute('data-fleet')){
      // Fit the eight machines in the printer bay. Spare the rest of the shop and the patio.
      const area=new THREE.Box3(new THREE.Vector3(2.68,.05,-5.17),new THREE.Vector3(6.12,2.53,-3.67));
      const layout = document.getElementById('workshop').dataset.layout;
      const direction = layout==='c'?[-.045,1.24,1]:layout==='b'?[.41,.89,1]:[.59,1.25,1];
      const pose=fitCentered(boxCorners(area),new THREE.Vector3(...direction).normalize(),viewportAspect(),41,[1.09,1.02],{top:0,bottom:0});
      const lift=layout==='c' ? .38 : .15;
      pose.eye.y+=lift;pose.target.y+=lift;
      return pose;
    }
    const bounds=(IS_HOME?[...printers.keys()]:printGroupIds).map(id=>new THREE.Box3().setFromObject(printers.get(id).owner));
    const target=bounds.reduce((union,box)=>union.union(box),new THREE.Box3()).getCenter(new THREE.Vector3());
    const back=(IS_HOME?new THREE.Vector3(-.75,.8,1):new THREE.Vector3(.06,1.20,1)).normalize();
    const right=new THREE.Vector3().crossVectors(up,back).normalize();
    const screenUp=new THREE.Vector3().crossVectors(back,right);
    const fov=50;
    const slope=Math.tan(THREE.MathUtils.degToRad(fov/2));
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    const offset=new THREE.Vector3();
    let distance=0;
    for(const box of bounds){
      for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        offset.set(x,y,z).sub(target);
        const fitX=Math.abs(offset.dot(right))/(slope*aspect*.87);
        const fitY=Math.abs(offset.dot(screenUp))/(slope*.75);
        distance=Math.max(distance,offset.dot(back)+Math.max(fitX,fitY));
      }
    }
    return {eye:target.clone().addScaledVector(back,distance),target,fov};
  }
  function focusPrintGroup(instant=false){
    clearFocus();
    setView(printGroupPreset(),instant);
    clock.printGroup=true;
  }
  let partLift = null;
  function focusPart(name){
    const item=stationPart[name];
    if(!item||!kit)return;
    clearFocus();
    kit.selectPart(name,item.point);
    if (name === 'Sculpture') {
      // Lift the practice part from its existing bin location before assembly.
      const anchor = kit.group.position.clone();
      kit.group.position.y -= .095;
      partLift = {anchor, start:performance.now()};
    } else partLift = null;
    selection={owner:kit.getPart(name),id:item.id};
    const [x,y,z]=item.point;
    if(name==='Sculpture')setView(fixed([x-.32,y+.20,z+.57],[x,y+.035,z],47));
    else if(name==='Felt')setView(fixed([x-.27,y+.59,z-.65],[x,y,z],45));
    else setView(fixed([x-.54,y+.37,z-.34],[x,y+.008,z],47));
  }
  function focusKit(exploded=true,sideways=false){
    clearFocus();
    const [x,y,z]=assemblyAnchor;
    if(exploded&&sideways){
      setView(fixed([x-.73,y+.36,z-.49],[x,y+.045,z],innerWidth<650?49:44));
    }else if(exploded){
      setView(fixed([x-.68,y+.37,z-.15],[x+.02,y+.149,z+.005],innerWidth<650?47:42));
    }else{
      setView(fixed([x-.54,y+.46,z-.18],[x,y+.048,z],innerWidth<650?45:40));
    }
  }
  function shotBenchAssembly(phase,batch=false){
    orbitHere();
    const mountedAtPrep=['setup','unroll','stack-felt','lay-backing','trim','precut','transfer'].includes(phase);
    const [x,y,z]=mountedAtPrep?prepAnchor:assemblyWorkbenchAnchor;
    const phone=canvas.clientWidth<620;
    const scale = Math.max(1,.78*canvas.clientHeight/Math.max(1,canvas.clientWidth));
    const presets={
      setup:[[.25,.61*scale,-.39],[.108,.025,0],phone?48:43],
      unroll:[[.04,.85*scale,-.28],[-.075,.013,0],phone?45:42],
      'stack-felt':[[.04,.70*scale,-.34],[.007,.016,.022],phone?46:42],
      'lay-backing':batch?[[-.16,.88*scale,-.27],[-.13,.014,-.046],phone?45:40]:
        [[-.10,.61*scale,-.23],[.021,.028,.013],phone?47:42],
      trim:[[.06,.45,-.16],[.007,.012,.022],phone?43:40],
      precut:[[.15,.41*scale,-.16],[.016,.014,.024],phone?43:39],
      transfer:[[-.17,.53,-.19],[.025,.108,0],phone?47:43],
      arrive:[[-.31,.40,-.16],[0,.106,0],phone?46:40],
      'rear-glue':[[-.30,.51,.265],[.005,.24,0],phone?47:42],
      sculpture:[[-.28,.40,.26],[0,.080,0],phone?42:39],
      frame:[[-.28,.39,.22],[0,.047,0],phone?42:39],
    };
    const [eye,target,fov]=presets[phase];
    setView(fixed([x+eye[0],y+eye[1],z+eye[2]],[x+target[0],y+target[1],z+target[2]],fov),true);
  }
  function beginBenchAssembly(unit,options){
    if(!kit||!feltRoll)return;
    setInspection(false);
    const stock=assets.get('stock-spine-and-base');
    if(stock)stock.owner.visible=false;
    benchAssembly??=createBenchAssembly(THREE,scene,kit,prepAnchor,assemblyWorkbenchAnchor,
      feltRoll,assets.get('felt-workbench').owner);
    benchAssembly.begin(unit,options);
  }
  function setBenchAssembly(phase,progress){
    benchAssembly?.stage(phase,progress,shotBenchAssembly);
  }
  function endBenchAssembly(){
    benchAssembly?.end();
    const stock=assets.get('stock-spine-and-base');
    if(stock)stock.owner.visible=true;
  }
  function shotPacking(type,{instant=false}={}){
    orbitHere();
    clearFocus();
    if(spotlight&&type==='label')selection=labeler;
    const preset=packing.cameraViews[type];
    if(preset)setView(fixed(preset.position,preset.target,innerWidth<650?53:49),instant);
  }
  function placeWrapped(pose,partName=null){
    if(!kit)return;
    kit.resetAnchor();
    const center=new THREE.Vector3(0,.048877,0);
    if(partName&&kit.getPart(partName)){
      kit.selectPart(partName);
      kit.inspectionBounds().getCenter(center).sub(kit.group.position);
    }else kit.assembled();
    const roll=new THREE.Quaternion().setFromAxisAngle(vector(pose.axis),pose.rollRadians);
    const yaw=new THREE.Quaternion().setFromAxisAngle(up,pose.yaw);
    kit.group.quaternion.copy(roll.multiply(yaw));
    kit.group.position.set(...pose.position).sub(center.applyQuaternion(kit.group.quaternion));
  }
  function pointerVisibility(node){
    for(let test=node;test;test=test.parent)if(!test.visible)return false;
    return true;
  }
  // A second finger means a pinch or a slide, never a tap on an object. (Camera v2: a drag in Walk looks around and
  // no longer switches to Orbit; the Walk / Orbit buttons are the only way to change modes.)
  let gesturePickSuppressed=false;
  const pressed=new Set();
  canvas.addEventListener('pointerdown',event=>{
    if(pressed.size===0)gesturePickSuppressed=false;
    pressed.add(event.pointerId);
    if(pressed.size>1)gesturePickSuppressed=true;
  },{capture:true});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,event=>pressed.delete(event.pointerId),{capture:true});
  // Build 19 treated a Walk drag of 5 px or more as a gesture (no tap-select); a Walk look-drag keeps that threshold.
  canvas.addEventListener('pointermove',event=>{
    if(mode==='walk'&&pressed.has(event.pointerId)&&pointerStart&&Math.hypot(event.clientX-pointerStart[0],event.clientY-pointerStart[1])>=5)gesturePickSuppressed=true;
  },{capture:true});
  canvas.addEventListener('pointerdown',event=>{pointerStart=[event.clientX,event.clientY];});
  canvas.addEventListener('pointerup',event=>{
    if(gesturePickSuppressed||!pointerStart||Math.hypot(event.clientX-pointerStart[0],event.clientY-pointerStart[1])>9)return;
    const bounds=canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX-bounds.left)*2/bounds.width-1,
      1-(event.clientY-bounds.top)*2/bounds.height),camera);
    if(screenFlight)return; // flying to a printer screen: the touch only finishes the trip (below)
    if(screenFocus){
      const pixel=ray.intersectObjects(screenMeshes,false).find(i=>pointerVisibility(i.object));
      if(pixel)screenTap?.(pixel,event);
      return;
    }
    const roomHits=ray.intersectObject(roomRoot,true);
    const allHits=roomHits.concat(ray.intersectObjects(kit?[kit.group,packing.group]:[packing.group],true)).sort((a,b)=>a.distance-b.distance);
    const hit=allHits.find(intersect=>lookup.has(intersect.object)&&pointerVisibility(intersect.object));
    // What the finger actually lands on first (walls included). 19 Dec 2026: a wall, floor or other plain surface in
    // front of everything tappable, or nothing at all (sky), is an empty tap and clears the selection; a tap through
    // a wall no longer reaches a printer screen or a drop-in model (paint area, corner shelves, Bulb Cam) behind it.
    const front=roomHits.find(intersect=>blocksSight(intersect.object));
    const wallAt=front&&!owned(front.object)?front.distance:Infinity;
    const screenHit=screenMeshes.length?ray.intersectObjects(screenMeshes,false).find(i=>pointerVisibility(i.object)):null;
    if(screenHit&&(screenFocus||((!hit||screenHit.distance<=hit.distance+.004)&&screenHit.distance<=wallAt+.004))&&screenTap?.(screenHit,event))return;
    if(screenFocus)return;
    for(const target of tapTargets){
      // The target gets its own nearest visible hit and how far away the nearest shop object (or wall) is.
      // It returns true when the tap was for it.
      const near=(inside(target.root,roomRoot)?roomHits.find(i=>inside(i.object,target.root)&&pointerVisibility(i.object)):ray.intersectObject(target.root,true).find(i=>pointerVisibility(i.object)))??null;
      const wall=front&&!owned(front.object)&&!inside(front.object,target.root)?front.distance:Infinity;
      if(target.tap(near,{ray,event,blockedAt:Math.min(hit?hit.distance:Infinity,wall)+.004}))return;
    }
    const printer=printerNear(event,hit,wallAt);
    if(printer){pickCallback?.(printer);return;}
    const plain=!hit||wallAt<hit.distance-.05;
    if(plain){if(!inspection&&!renderCamera?.())clearSelection();return;}
    pickCallback?.(lookup.get(hit.object).id);
  });
  // Printer fly-to (PREVIEW, Anthony, 20 Dec 2026, summary: tapping a printer in the twin should bring you to that
  // printer's spot even if you're not near it; everything in the twin should work like real life). From across the shop
  // a printer is a few dozen pixels and mostly open frame, so a tap between its rails went through to the wall behind
  // it and nothing happened. A tap inside a printer's outline on screen (at least a 44 px finger-sized box around it)
  // now counts as that printer, unless a wall or another tappable thing stands in front of it. The outline is the
  // printer's body only: wall-mounted spool holders and feed tubes reach up and back to the wall and would overlap the
  // printer next to it. Not "the first box the ray enters": from high up the open-frame printers' boxes overlap along the
  // finger's ray, so that picked the wrong printer (a tap on Hawk opened Titan-2 in testing).
  const outlinePoint=new THREE.Vector3(),enterPoint=new THREE.Vector3(),partBox=new THREE.Box3();
  const SPOOL_PARTS=/^(External spool holder|PTFE)/;
  function bodyBox(owner){
    const box=new THREE.Box3();
    owner.updateWorldMatrix(true,true);
    (function add(node){
      if(node!==owner&&SPOOL_PARTS.test(node.name))return;
      if(node.geometry){
        if(!node.geometry.boundingBox)node.geometry.computeBoundingBox();
        box.union(partBox.copy(node.geometry.boundingBox).applyMatrix4(node.matrixWorld));
      }
      for(const child of node.children)add(child);
    })(owner);
    return box;
  }
  // A finger that meets a printer's own part picks that printer, except when that part is what another printer stands on
  // and the finger went through that printer first: the small printers stand on Godzilla-2's plywood shelf, so a tap
  // through one's open frame used to land on the shelf and open Godzilla-2.
  function printerNear(event,hit,wallAt){
    if(inspection)return null;
    const hitPrinter=hit&&printers.has(lookup.get(hit.object)?.id)?lookup.get(hit.object).id:null;
    const bounds=canvas.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
    let best=null,near=null;const within=[];
    for(const [id,printer] of printers){
      if(id===hitPrinter||!pointerVisibility(printer.owner))continue;
      const box=bodyBox(printer.owner);
      if(box.isEmpty())continue;
      let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,behind=false;
      for(const corner of boxCorners(box)){
        outlinePoint.copy(corner).project(camera);
        if(outlinePoint.z>1){behind=true;break;}
        const sx=(outlinePoint.x+1)/2*bounds.width,sy=(1-outlinePoint.y)/2*bounds.height;
        x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);
      }
      if(behind)continue;
      const cx=(x0+x1)/2,cy=(y0+y1)/2,hw=Math.max(22,(x1-x0)/2),hh=Math.max(22,(y1-y0)/2);
      if(Math.abs(x-cx)>hw||Math.abs(y-cy)>hh)continue;
      // How far along the finger's ray the printer begins; anything solid or tappable before that is in front of it.
      const enter=ray.ray.intersectBox(box,enterPoint);
      const reach=enter?enter.distanceTo(ray.ray.origin):Math.max(0,box.distanceToPoint(ray.ray.origin));
      if(wallAt<reach-.05||(hit&&hit.distance<reach-.05))continue;
      if(hitPrinter){
        // Standing on the printer part the finger met: the ray went through this printer's body first and met that part
        // right under it (inside its footprint, at its feet). Any other printer part the finger meets stays as hit.
        const at=hit.point;
        if(!enter||at.y>box.min.y+.02||at.x<box.min.x||at.x>box.max.x||at.z<box.min.z||at.z>box.max.z)continue;
        if(!best||reach<best.score)best={id,rank:0,score:reach};
        continue;
      }
      // Inside a printer's own outline beats only inside its finger-sized box (then the closest outline wins).
      if(Math.abs(x-cx)<=(x1-x0)/2&&Math.abs(y-cy)<=(y1-y0)/2){within.push({id,x0,x1,y0,y1,reach,on:printer.machine?.standsOn,deep:Math.max(Math.abs(x-cx)/((x1-x0)/2),Math.abs(y-cy)/((y1-y0)/2))});continue;}
      const score=Math.hypot((x-cx)/hw,(y-cy)/hh);
      if(!near||score<near.score)near={id,score};
    }
    if(best)return best.id;
    if(within.length){
      // Inside several outlines: a printer gives way to one standing on it or drawn wholly inside its outline (Godzilla-2's
      // outline takes in its shelf and the printers on it); of the rest, the one the tap is deepest inside wins (nearest its
      // middle for its size; then the nearer one). From the door, a tap in the open middle of Werewolf's frame is Werewolf,
      // not Titan-4 behind it, whose outline it also falls in.
      const yields=a=>within.some(b=>b!==a&&(b.on===a.id||(b.x0>=a.x0&&b.x1<=a.x1&&b.y0>=a.y0&&b.y1<=a.y1&&(b.x1-b.x0)*(b.y1-b.y0)<(a.x1-a.x0)*(a.y1-a.y0))));
      const left=within.filter(a=>!yields(a));
      return (left.length?left:within).reduce((m,c)=>c.deep<m.deep-1e-6||(Math.abs(c.deep-m.deep)<=1e-6&&c.reach<m.reach)?c:m).id;
    }
    return near?.id??null;
  }
  function screenRay(event){
    const bounds=canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((event.clientX-bounds.left)*2/bounds.width-1,1-(event.clientY-bounds.top)*2/bounds.height),camera);
    return screenMeshes.length?ray.intersectObjects(screenMeshes,false).find(i=>pointerVisibility(i.object)):null;
  }
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])canvas.addEventListener(type,event=>{
    if(!screenPress)return;
    if(type==='pointerdown'&&event.button)return;
    screenPress(type,screenRay(event),event);
  });
  function screenPose(mesh,margins){
    mesh.geometry.computeBoundingBox();
    const target=mesh.localToWorld(mesh.geometry.boundingBox.getCenter(new THREE.Vector3()));
    const points=boxCorners(mesh.geometry.boundingBox).map(point=>mesh.localToWorld(point));
    const back=new THREE.Vector3(0,0,1).transformDirection(mesh.matrixWorld).normalize();
    const fov=innerWidth<650?44:38;
    return fitPoints(points,target,back,viewportAspect(),fov,margins);
  }
  function focusScreen(mesh,margins=[.94,.62]){
    if(!mesh)return;
    screenFlight=null;
    orbitHere(); // a printer screen is used leaned in, in Orbit, exactly as before v2
    const back=screenReturn;screenReturn=null;
    if(!screenFocus)screenFocus=back?{eye:back.eye.clone(),target:back.target.clone(),fov:back.fov,min:orbitLimits.minDistance}
      :{eye:camera.position.clone(),target:rig.target,fov:camera.fov,min:orbitLimits.minDistance};
    clearSelection();
    limits({minDistance:.03,rotate:false});rig.setKeyProfile('screen'); // leaned in: pinch to zoom, two fingers to slide, no spinning; keys: + and - only
    setView(screenPose(mesh,margins),true);
  }
  // Printer fly-to (preview, Anthony, 20 Dec 2026, summary above): glide from where you are to the printer screen's view
  // first, and lean in (the screen's own dimmed, drawn-on-top view) only on arrival, so the trip is seen plainly. A touch
  // during the trip finishes it at once. Leaving the screen later goes back to `from`, where you were. Nothing happens if
  // the printer is no longer wanted (you left, or picked another) before it starts or lands.
  function flyToScreen(mesh,from,{margins,stillWanted,arrive}){
    if(!mesh||!from||rig.mode!=='orbit'){arrive();return;}
    const to=screenPose(mesh,margins),trip=camera.position.distanceTo(to.eye);
    clearSelection();
    const flight=screenFlight={};let started=false;
    const finish=()=>{tickers.delete(watch);if(screenFlight===flight)screenFlight=null;};
    const land=()=>{
      finish();
      if(camera.position.distanceTo(to.eye)>1e-3||Math.abs(camera.fov-to.fov)>1e-3)rig.view(to,{instant:true});
      screenReturn=from;arrive();screenReturn=null;
    };
    const watch=()=>{
      if(screenFlight!==flight||!stillWanted()){finish();return;}
      if(started&&!rig.animating)land();
    };
    tickers.add(watch);
    if(trip<.05){land();return;}
    // The first printer-screen open can cost a slow frame on a phone; the glide starts two frames later so the whole
    // trip is seen, not its last few frames.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(screenFlight!==flight||!stillWanted())return;
      rig.view(to,{durationMs:THREE.MathUtils.clamp(520+140*trip,620,1500),lift:Math.min(1.5,Math.max(0,(trip-1.25)*.26))});
      started=true;
    }));
  }
  function leaveScreen(){
    clearSelection();
    if(!screenFocus)return;
    const back=screenFocus;screenFocus=null;limits({minDistance:back.min,rotate:true});rig.setKeyProfile('default');
    setView({eye:back.eye,target:back.target,fov:back.fov});
  }
  let layoutKey='';
  function resize(){
    renderer.getSize(size);
    const resized=canvas.clientWidth!==size.x||canvas.clientHeight!==size.y;
    if(resized){
      renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
      look.setSize(canvas.clientWidth,canvas.clientHeight);
      camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
      camera.updateProjectionMatrix();
    }
    // 19 Dec 2026 fix: a tab change or the button row appearing moves the view's edges without always resizing the
    // canvas; the whole-shop view is fitted again whenever its size or covered strips change.
    const inset=insetShares(),key=canvas.clientWidth+'x'+canvas.clientHeight+':'+inset.top.toFixed(3)+':'+inset.bottom.toFixed(3);
    if(key===layoutKey)return;
    layoutKey=key;
    if(clock.printGroup)focusPrintGroup(true);
    else if(clock.overview)frameOverview(true);
  }
  if(!lean)await Promise.all([readyForParts(),packing.ready,loadGalleryDetails()]);
  let painted;
  const firstPaint=lean?new Promise(resolve=>{painted=resolve;}):null;
  {
    // Mount the camera rig on the whole-shop view (it checks that the camera really looks at its target).
    const start=homePreset();
    camera.position.copy(start.eye);camera.fov=start.fov;camera.updateProjectionMatrix();camera.lookAt(start.target);camera.updateMatrixWorld(true);
    rig=new CameraRig({THREE,camera,canvas,container:holder,
      ui:controls?{host:controls,extras:[...controls.querySelectorAll(':scope>.center-controls')]}:null,
      target:start.target,initialMode:'orbit',unitsPerMeter:1,walkEnabled:navigation,walkSpeed:.85,sprintEnabled:false,
      heightEnabled:navigation,eyeHeightMinMeters:WALK_EYE_MIN,eyeHeightMaxMeters:WALK_EYE_MAX,eyeHeightDefaultMeters:WALK_EYE,
      heightSpeedMetersPerSecond:.6,heightStepMeters:.01,orbit:{...orbitLimits,slideBounds:{minX:-2,maxX:shell.width+2,minZ:-shell.depth-2,maxZ:2}},
      adapter:navigation?{resolveWalk:args=>walkResolver()(args),floorHeightAt:()=>0}:{},
      // Keys work on the Shop and Printers screens, as before (b19/keys.mjs), while nothing else has the keyboard focus.
      bodyOwnsKeys:true,keysActive:()=>['shop','printers'].includes(document.querySelector('[data-screen]')?.dataset.screen??'shop'),
      onModeRequest:next=>setMode(next),onMode:next=>changeMode(next),
      onUserInput:()=>{clock.overview=false;clock.printGroup=false;}});
  }
  home(true);
  let cameraFrame=0;
  renderer.setAnimationLoop(now=>{
    const elapsed=last?(now-last)/1000:0,dt=Math.min(.034,elapsed);last=now;
    // Keep the print clocks running without drawing the invisible workshop behind the camera images.
    if(hasDrawn && canvas.closest('[data-screen="cameras"]')){
      frameCallback?.(now);
      for(const tick of tickers)tick(now,dt);
      return;
    }
    resize();
    try{rig.update(++cameraFrame,elapsed);}catch(error){console.error('Camera:',error);} // the one camera update per frame (the rig has already stopped itself)
    frameCallback?.(now);
    for(const tick of tickers)tick(now,dt);
    const fixedCamera=renderCamera?.();
    // Color tint + Lift on the shop's selection while it can be seen. Camera views (fixed cameras) stay plain.
    const owner=selection?.owner;
    const target=!fixedCamera&&owner&&pointerVisibility(owner)?owner:null;
    if(target!==lookTarget){
      lookTarget=target;heldFor=0;
      if(target)look.select(target,{by:'shop',onClear:()=>{
        if(selection?.owner===target)selection=null;
        if(lookTarget===target)lookTarget=null;
      }});else look.clear('shop');
    }
    if (partLift) {
      if (selection?.owner !== kit?.getPart('Sculpture')) partLift = null;
      else {
        const rise = THREE.MathUtils.smoothstep(now - partLift.start, 0, 660);
        kit.group.position.y = partLift.anchor.y - .095 * (1 - rise);
        if (rise === 1) partLift = null;
      }
    }
    look.update(dt);
    // Real time between drawn frames (not the capped dt), but one long stall (first-time shader compile right after the tap)
    // counts at most 0.25 s, so the highlight is really seen for about 2.5 s, even on a slow phone (20 Dec 2026 round 4).
    if(lookTarget&&look.by==='shop'&&!screenFocus&&(heldFor+=Math.min(elapsed,.25))>SELECTION_HOLD)clearFocus();
    // Overview / close-up levels (detail-levels.mjs): every registered item, and the whole room, per picture.
    const viewCamera=fixedCamera||camera;
    frustum.setFromProjectionMatrix(frustumMatrix.multiplyMatrices(viewCamera.projectionMatrix,viewCamera.matrixWorldInverse));
    const levelChanged=levels.update({THREE,camera:viewCamera,target:rig.target,walking:mode==='walk',
      focused:Boolean(screenFocus)||inspection||Boolean(fixedCamera),selected:look.active,frustum});
    if(lean){
      if(now-detailTime>220){updateDetail(fixedCamera||camera,now);detailTime=now}
      if(now-shadowTime>(rig.animating||screenFocus||look.active?350:1800)){renderer.shadowMap.needsUpdate=true;shadowTime=now;}
      camera.updateMatrix();
      // Keep simulation, input and screen updates ticking. Skip identical idle frames.
      if(hasDrawn&&!fixedCamera&&!look.active&&!screenFocus&&!rig.animating&&!inspection&&
        lastPose.equals(camera.matrix)&&lastProjection.equals(camera.projectionMatrix)&&
        now-lastDraw<(clock.overview&&mode==='orbit'&&camera.position.distanceTo(rig.target)>5.8 ? 400 : 120)&&!renderer.shadowMap.needsUpdate&&!levelChanged)return;
      lastPose.copy(camera.matrix);lastProjection.copy(camera.projectionMatrix);lastDraw=now;
    }
    const fixedNow=fixedLight&&!fixedCamera&&levels.room==='overview'&&mode==='orbit'&&!inspection&&!screenFocus&&!look.active&&
      ['shop','orders','printers'].includes(document.getElementById('workshop')?.dataset.screen);
    if(fixedNow)fixedLight.want(camera);
    const fixedDraw=fixedNow&&fixedLight.ready;
    if(!fixedDraw&&fixedLight?.owesShadow())renderer.shadowMap.needsUpdate=true; // shadow updates skipped while the copy stood in
    if(fixedDraw)fixedLight.draw(()=>renderer.render(scene,camera));
    else if(fixedCamera)renderer.render(scene,fixedCamera);
    else if(wide&&!inspection&&!screenFocus&&!look.active&&mode==='orbit'&&camera.position.distanceTo(rig.target)>5.8&&['shop','orders','printers'].includes(document.getElementById('workshop')?.dataset.screen))
      wide(()=>renderer.render(scene,camera));
    else if(!look.render())renderer.render(scene,camera);
    if(!hasDrawn){
      performance.mark('shop-first-frame');
      // Merge once the shop is marked ready (mobile.mjs sets data-model-ready; 4 s at most) and the next picture is on
      // screen, when the phone is idle, so merging never delays the first picture or the ready screen (the room,
      // furniture, printers and the pack bench; models that arrive later under the room are merged as they settle).
      const start=()=>merge.start({roots:[roomRoot,packing.group],room:roomRoot});
      const idle=()=>window.requestIdleCallback?window.requestIdleCallback(start,{timeout:1500}):setTimeout(start,50);
      const shown=()=>requestAnimationFrame(()=>requestAnimationFrame(idle));
      const since=performance.now();
      const whenReady=()=>document.querySelector('[data-model-ready="true"]')||performance.now()-since>4000?shown():setTimeout(whenReady,50);
      whenReady();
    }
    if(lean&&!hasDrawn){
      // Give the useful room frame and user input priority over decorative stock downloads. 19 Dec 2026 (speed fix):
      // the wall pieces (about 25 MB) wait for detailsGate (mobile.mjs opens it once the outside and the paint area are
      // in), so they no longer share the phone's connection with the paint area; 30 s at most.
      const details=()=>{
        const go=()=>loadGalleryDetails().catch(error=>console.error('Wall pieces:',error));
        if(window.requestIdleCallback)window.requestIdleCallback(go,{timeout:1800});
        else go();
      };
      if(detailsGate)Promise.race([detailsGate,new Promise(resolve=>setTimeout(resolve,30000))]).then(details);
      else setTimeout(details,900);
      painted();
    }
    hasDrawn=true;
  });
  function project(point){
    const projected=vector(point).project(camera);
    return {x:(projected.x+1)*50,y:(1-projected.y)*50,visible:projected.z<1&&Math.abs(projected.x)<.985&&Math.abs(projected.y)<.89};
  }
  function overviewFit(){
    const projected=framedPoints().map(point=>point.clone().project(camera));
    const clip={left:Math.min(...projected.map(point=>point.x)),right:Math.max(...projected.map(point=>point.x)),
      bottom:Math.min(...projected.map(point=>point.y)),top:Math.max(...projected.map(point=>point.y))};
    // The uncovered part of the view in the same -1..1 units, and how far the shop's picture sits from its middle.
    const inset=insetShares(),low=-1+2*inset.bottom,high=1-2*inset.top;
    return {active:clock.overview,width:canvas.clientWidth,height:canvas.clientHeight,clip,band:{low,high},
      offset:{x:(clip.left+clip.right)/2,y:(clip.bottom+clip.top)/2-(low+high)/2},
      inside:clip.left>=-1&&clip.right<=1&&clip.bottom>=low&&clip.top<=high&&projected.every(point=>Math.abs(point.z)<=1)};
  }
  function status(){
    return {ready:hasDrawn,mode,camera:camera.position.toArray(),target:rig.target.toArray(),
      wrapStock:{...packing.inspect.stock,visible:packing.group.visible,rotationRad:packing.inspect.length.rotationRad},
      chair:roomRoot.getObjectByName('Console task chair')!==undefined||assets.has('console-chair'),
      overviewFit:overviewFit(),orderBoard:orderBoard.status(),
      benchAssembly:benchAssembly?.status()??null,heading:rig.animating,rotationSpeed:orbitLimits.rotateSpeed,zoomSpeed:orbitLimits.zoomSpeed,cameraRig:rig.state(),kitSource:KIT_SOURCE,inspection,roomVisible:roomRoot.visible,packingVisible:packing.group.visible,
      selection:{active:look.active,by:look.by,objects:look.objects.map(o=>o.name),time:look.time,dimming:look.dimming,color:look.color},
      drawMerge:merge.stats()};
  }
  if(firstPaint)await firstPaint;
  // For tests (draw-merge): counts, the merged groups, and instant camera spots for before/after pictures.
  window.__sweatshopDrawMerge={stats:()=>merge.stats(),groups:()=>merge.groups(),batchMeshes:()=>merge.batchMeshes(),batched:node=>merge.batched(node),why:node=>merge.why(node),get enabled(){return merge.enabled;},setEnabled:flag=>merge.setEnabled(flag),look,
    view(eye,target,fov){clearFocus();setView(fixed(eye,target,fov),true);},setMode,home:()=>home(true),
    camera:()=>({eye:camera.position.toArray(),target:rig.target.toArray(),fov:camera.fov,mode})};
  return {get kit(){return kit;},readyForParts,packing,machines,printers,assets,home,clearFocus,clearSelection,lastFocusCheck:()=>lastFocusCheck,focusPoint,focusFixture,focusPrintGroup,focusPart,focusKit,
    shotPacking,placeWrapped,project,status,setInspection,inspectKit,setOrderBoard:orderBoard.update,
    beginBenchAssembly,setBenchAssembly,endBenchAssembly,
    setMode,mode:()=>mode,onMode(callback){modeCallback=callback;},
    useRenderCamera(callback){renderCamera=callback;},
    onFrame(callback){frameCallback=callback;},onPick(callback){pickCallback=callback;},
    // three.orbit: read-only stand-in for the old OrbitControls (wyze/shop-mount.mjs reads orbit.target). Only the rig moves the camera.
    three:{THREE,scene,camera,renderer,orbit:{get target(){return rig.target;}},roomRoot},get cameraRig(){return rig;},selectionLook:look,addScreen(mesh){screenMeshes.push(mesh);},onScreenTap(callback){screenTap=callback;},
    addTapTarget(root,tap){tapTargets.push({root,tap});},
    roomFeature(id){return room.roomFeatures.find(feature=>feature.id===id)??null;},
    flyTo(eye,target,fov,instant=false){clearFocus();setView(fixed(eye,target,fov),instant);},
    // TV remote round trip (Anthony, 20 Dec 2026, summary: closing the remote returns to normal): where the camera was,
    // and putting it back, in the same Walk / Orbit mode.
    viewSnapshot(){return {mode,overview:clock.overview,eye:camera.position.clone(),target:rig.target.clone(),fov:camera.fov,eyeHeightMeters:rig.eyeHeightMeters};},
    flyToScreen,
    restoreView(view){
      if(!view||inspection)return;
      clearFocus();
      if(view.overview&&view.mode===mode){frameOverview();return;} // the whole-shop view comes back as itself, refitted on resize
      if(view.mode!==mode)rig.setMode(view.mode,{pose:view});
      else setView(fixed(view.eye.toArray(),view.target.toArray(),view.fov));
    },
    onScreenPress(callback){screenPress=callback;},onTick(callback){tickers.add(callback);return()=>tickers.delete(callback);},
    focusScreen,leaveScreen,screenFocused:()=>Boolean(screenFocus)};
}
