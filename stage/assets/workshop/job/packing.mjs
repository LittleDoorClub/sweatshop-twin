import {model as loadMobileModel,detailForClone,updateDetail,staticURL} from '../mobile-assets.mjs';
const MUNBYN = Object.freeze({
  assetId:'label-console-a', model:'MUNBYN ITPP941AP', caseM:[.198,.109,.096],
  mediaM:[.1016,.1524], frontOutlet:[0,.063,.048], rearInlet:[0,.063,-.048],
  manual:'https://u.pcloud.link/publink/show?code=XZrwl0JZ9XguDfs4lhzLr0ORltjGikOUVEy7',
  manualVersion:'5.00 · 2026-08-12 · pp. 2, 21–22, 26',
  poseEvidence:'Private spatial overlay + actual front crop. Installed rear stock holder, aperture offsets and exact yaw are unmeasured.'
});
const PREVIEW_LABEL = 'sample-label:graboid-001';
const WRAP = Object.freeze({
  floorCenter:[6.04,.169,-1], floorWidth:.338, floorRadius:.185,
  ceilingCenter:[6.59,2.138,-.58], ceilingWidth:.641, ceilingRadius:.161,
  ceilingSheetDraw:[6.59,1.12,-1.03], ceilingY:2.543427
});
// The framed Graboid as assembled (assembly.mjs). True size, 19 Dec 2026: frame 161.5 mm square (Graboid Frame OG.stl, the
// newest frame not on hold) and the Thick Fangs sculpture standing 136.3 mm on the 3 mm felt seat (was 159.8 x 159.8 x 97.75 mm).
const PRODUCT = Object.freeze({width:.16150, depth:.16150, height:.13933});
const clamp = (x) => Math.max(0,Math.min(1,Number(x)||0));
const phase = (x,a,b) => clamp((x-a)/(b-a));
const smooth = (x) => x*x*(3-2*x);

// A roll around +X lives in the Y/Z plane. Choose the tangent on the
// work-aisle side. Sign comes from axle-cross-radius projected onto payout.
export function tangentPayout(center, radius, pullTo) {
  const dy = pullTo[1]-center[1];
  const dz = pullTo[2]-center[2];
  const distance = Math.hypot(dy,dz);
  if (!(radius>0 && distance>radius+1e-9 && Math.abs(center[0]-pullTo[0])<1e-9)) {
    throw new RangeError('Payout must leave the horizontal axle in its normal plane and outside the radius.');
  }
  const linear = Math.sqrt(distance*distance-radius*radius);
  const projection = radius*radius/(distance*distance);
  const perpendicular = radius*linear/(distance*distance);
  const ry = dy*projection - dz*perpendicular;
  const rz = dz*projection + dy*perpendicular;
  const direction = [0,(dy-ry)/linear,(dz-rz)/linear];
  const sign = Math.sign(-rz*direction[1]+ry*direction[2]);
  return {tangent:[center[0],center[1]+ry,center[2]+rz],direction,length:linear,sign};
}

export function createPacking(THREE, scene, anchor, {
  yaw=-Math.PI/2, labelAnchor=[6.245,1.07,-4.871], labelYaw=0, ceilingY=WRAP.ceilingY,
  floorCenter=WRAP.floorCenter, ceilingCenter=WRAP.ceilingCenter
}={}) {
  const group=new THREE.Group();
  group.name='Framed Graboid packing · Pack-Bench / Label-Console';
  scene.add(group);
  const worktop=new THREE.Group();
  worktop.position.fromArray(anchor);
  worktop.rotation.y=yaw;
  group.add(worktop);
  const labeler=new THREE.Group();
  labeler.position.fromArray(labelAnchor);
  labeler.rotation.y=labelYaw;
  labeler.name=MUNBYN.model;
  labeler.userData={...MUNBYN,inspectable:true};
  group.add(labeler);
  const mat=(color,roughness=.68,extra={})=>new THREE.MeshStandardMaterial({color,roughness,...extra});
  const white=mat(0xe8e9e5);
  const porcelain=mat(0xf8faf6);
  const graphite=mat(0x191b1b,.27);
  const well=mat(0x555956,.88);
  const hardware=mat(0x747970,.47,{metalness:.24});
  const slot=mat(0x090c0d,.86);
  const led=mat(0x37f8de,.3,{emissive:0x12d9bb,emissiveIntensity:.9});
  const bagBlack=mat(0x21212a,.5,{side:THREE.DoubleSide});
  const bagEdge=mat(0x36333e,.63);
  const paper=mat(0xf1e7d5,.8,{side:THREE.DoubleSide});
  const wrapMaterial=mat(0xcceeff,.5,{side:THREE.DoubleSide,transparent:true,opacity:.48,depthWrite:false});
  const spunMaterial=mat(0xc4d9dc,.55);
  const spoolCore=mat(0x967854,.87);
  const marker=mat(0x6f9098,.55);
  const mesh=(parent,geometry,material,x=0,y=0,z=0)=>{
    const object=new THREE.Mesh(geometry,material);
    object.position.set(x,y,z);
    parent.add(object);
    return object;
  };
  const box=(parent,x,y,z,w,h,d,material)=>mesh(parent,new THREE.BoxGeometry(w,h,d),material,x,y,z);
  const rounded=(parent,x,y,z,w,h,d,r,material)=>{
    const profile=new THREE.Shape();
    const x0=-w/2+r, x1=w/2-r, y0=-d/2+r, y1=d/2-r;
    profile.moveTo(x0,-d/2); profile.lineTo(x1,-d/2);
    profile.quadraticCurveTo(w/2,-d/2,w/2,y0); profile.lineTo(w/2,y1);
    profile.quadraticCurveTo(w/2,d/2,x1,d/2); profile.lineTo(x0,d/2);
    profile.quadraticCurveTo(-w/2,d/2,-w/2,y1); profile.lineTo(-w/2,y0);
    profile.quadraticCurveTo(-w/2,-d/2,x0,-d/2);
    const geometry=new THREE.ExtrudeGeometry(profile,{depth:h,curveSegments:6,bevelEnabled:false});
    geometry.translate(0,0,-h/2); geometry.rotateX(-Math.PI/2);
    return mesh(parent,geometry,material,x,y,z);
  };
  const xCylinder=(parent,x,y,z,radius,width,material)=>{
    const obj=mesh(parent,new THREE.CylinderGeometry(radius,radius,width,36),material,x,y,z);
    obj.rotation.z=-Math.PI/2;
    return obj;
  };
  function decal(parent,w,d,material,x=0,y=0,z=0) {
    const object=mesh(parent,new THREE.PlaneGeometry(w,d),material,x,y,z);
    object.rotation.x=-Math.PI/2;
    return object;
  }
  function sheetMaterial(image) {
    return new THREE.MeshBasicMaterial({map:image,side:THREE.DoubleSide});
  }
  function canvasTexture(width,height,draw) {
    if (typeof document==='undefined') return null;
    const canvas=document.createElement('canvas');
    canvas.width=width; canvas.height=height;
    draw(canvas.getContext('2d'),width,height);
    const tex=new THREE.CanvasTexture(canvas);
    tex.colorSpace=THREE.SRGBColorSpace;
    tex.anisotropy=4;
    return tex;
  }
  const labelTexture=canvasTexture(256,384,(c,w,h)=>{
    c.fillStyle='#faf9f3'; c.fillRect(0,0,w,h);
    c.fillStyle='#303730'; c.fillRect(10,10,w-20,46);
    c.fillStyle='#faf9f3'; c.font='bold 23px sans-serif'; c.fillText('SAMPLE LABEL',32,41);
    c.strokeStyle='#333a35'; c.lineWidth=2;
    c.strokeRect(10,70,w-20,220);
    c.beginPath(); c.moveTo(10,123); c.lineTo(w-10,123); c.stroke();
    c.fillStyle='#303730'; c.font='bold 19px sans-serif'; c.fillText('COZY AF',26,104);
    c.font='18px sans-serif'; c.fillText('Graboid Wall Art',26,167);
    c.font='15px sans-serif'; c.fillText('Sample job 001 · 1 item',26,195);
    c.font='bold 15px sans-serif'; c.fillText('NO CARRIER OR ADDRESS',26,246);
    c.fillStyle='#5d3530'; c.font='bold 21px sans-serif'; c.fillText('NON-SHIPPABLE',28,335);
  });
  const topBrand=canvasTexture(256,64,(c,w,h)=>{
    c.clearRect(0,0,w,h); c.fillStyle='#e2e2df'; c.font='bold 44px sans-serif';
    c.fillText('MUNBYN',5,49);
  });
  const brandMat=sheetMaterial(topBrand);
  brandMat.transparent=true;
  const bubbleTexture=canvasTexture(64,64,(c,w,h)=>{
    const grain=c.createRadialGradient(25,22,1,32,32,25);
    grain.addColorStop(0,'rgba(235,250,254,.51)');
    grain.addColorStop(.85,'rgba(157,207,222,.25)');
    grain.addColorStop(1,'rgba(97,153,173,.68)');
    c.clearRect(0,0,w,h);
    c.fillStyle='rgba(206,238,246,.58)'; c.fillRect(0,0,w,h);
    c.fillStyle=grain; c.beginPath(); c.arc(32,32,25,0,Math.PI*2); c.fill();
    c.strokeStyle='rgba(230,253,255,.82)'; c.lineWidth=3;
    c.beginPath(); c.arc(29,29,19,3.1,4.9); c.stroke();
  });
  if (bubbleTexture) {
    bubbleTexture.wrapS=bubbleTexture.wrapT=THREE.RepeatWrapping;
    wrapMaterial.map=bubbleTexture;
  }
  const labelMaterial=sheetMaterial(labelTexture);
  const stickerMat=sheetMaterial(null);
  const ready=typeof document==='undefined' ? Promise.resolve() : new Promise((resolve)=>{
    new THREE.TextureLoader().load(staticURL(new URL('./packing-assets/fragile-shop-sticker.webp',import.meta.url)).href,(tex)=>{
      tex.colorSpace=THREE.SRGBColorSpace;
      stickerMat.map=tex;
      stickerMat.needsUpdate=true;
      resolve(true);
    },undefined,()=>resolve(false));
  });

  // The white/front shell has a recessed lower cavity and a continuous
  // discharge slit. Positive local Z is toward the operator; the rear
  // guide mouth and connectors are on negative local Z.
  rounded(labeler,0,.032,0,.198,.064,.096,.010,white);
  rounded(labeler,0,.0815,0,.198,.033,.096,.010,porcelain);
  rounded(labeler,0,.1035,0,.198,.011,.096,.011,graphite);
  const button=rounded(labeler,0,.110,.017,.025,.003,.008,.004,led);
  button.name='ITPP941AP feed/status light';
  decal(labeler,.047,.011,brandMat,-.052,.110,-.018);
  const lidButton=decal(labeler,.012,.010,sheetMaterial(null),.077,.110,.012);
  lidButton.material.color.set(0x4b4c4c);
  rounded(labeler,0,.044,.048,.160,.066,.006,.006,well);
  box(labeler,0,.063,.052,.111,.003,.005,slot);
  box(labeler,0,.060,.052,.130,.003,.008,hardware);
  rounded(labeler,0,.029,.052,.121,.049,.006,.002,white);
  for (const x of [-.071,.071]) rounded(labeler,x,.033,.050,.008,.042,.006,.001,porcelain);
  rounded(labeler,0,.063,-.048,.119,.021,.008,.003,well);
  box(labeler,0,.063,-.053,.111,.007,.003,slot);
  for (const x of [-.053,.053]) box(labeler,x,.067,-.054,.004,.010,.010,porcelain);
  for (const x of [-.068,.070]) {
    box(labeler,x,.018,-.049,.030,.020,.003,well);
    for (let i=0;i<4;i++) box(labeler,x,.011+i*.004,-.051,.022,.001,.002,slot);
  }
  box(labeler,.055,.024,-.053,.010,.011,.003,slot);
  box(labeler,-.053,.025,-.053,.008,.006,.003,slot);

  // Rear fanfold is the manual's documented example configuration. The
  // shop crop cannot resolve what stock support is installed behind it.
  const stack=box(labeler,0,.007,-.141,.102,.014,.140,paper);
  stack.name='Rear fanfold stack · documented example, installed holder unverified';
  const rearSheet=box(labeler,0,.039,-.097,.1016,.00045,.098,porcelain);
  rearSheet.rotation.x=-.48;
  const exiting=decal(labeler,.1016,.1524,labelMaterial,0,.063,.0525);
  exiting.name='Sample print label';
  exiting.userData={assetId:PREVIEW_LABEL,simulation:true,shippable:false};
  const carried=decal(group,.1016,.1524,labelMaterial);
  carried.name=exiting.name;
  carried.userData=exiting.userData;

  const packBin=new THREE.Group();
  // The bench's fixed red stock basket starts at local X .212 m.
  // Keep the 259 mm mailer's entire footprint in the clear work area.
  packBin.position.set(.073,0,.018);
  worktop.add(packBin);
  const shipment=new THREE.Group();
  shipment.name='Black mailer · current rehearsal job';
  shipment.userData={assetId:'sample-parcel:graboid-001',confidence:'Photo-confirmed black mailer; modeled dimensions, seal and insert position'};
  packBin.add(shipment);
  const bagWidth=.259, bagLength=.327;
  rounded(shipment,0,.003,0,bagWidth,.006,bagLength,.017,bagBlack);
  // A black poly mailer lies flat while empty, then billows around the
  // article. The upper film tapers into its lateral seams and back seal.
  const fabric=new THREE.PlaneGeometry(bagWidth,bagLength-.021,22,28);
  fabric.rotateX(-Math.PI/2);
  mesh(shipment,fabric,bagBlack,0,.006,-.010);
  fabric.attributes.position.setUsage(THREE.DynamicDrawUsage);
  const flap=rounded(shipment,0,.009,.174,.246,.003,.048,.010,bagEdge);
  const seam=box(shipment,0,.009,.144,.224,.006,.010,bagEdge);
  function mailerSurface(x,z,height,mouth){
    const across=Math.abs(2*x/bagWidth);
    const along=clamp(.5+(z+.010)/(bagLength-.021));
    const fadeSide=1-smooth(phase(across,.68,1));
    const fadeEnd=smooth(phase(along,0,.16));
    const openEdge=smooth(phase(along,.73,1));
    return height*fadeSide*fadeEnd*(1-.80*openEdge)+mouth*fadeSide*openEdge;
  }
  function shapeMailer(height,mouth){
    const positions=fabric.attributes.position;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),z=positions.getZ(i);
      const across=Math.abs(2*x/bagWidth);
      const along=clamp(.5+z/(bagLength-.021));
      const edge=1-(1-smooth(phase(across,.68,1)))*smooth(phase(along,0,.16));
      const wrinkles=(.0006+.0024*edge)*Math.sin(i*.53+3*Math.sin(along*16));
      positions.setY(i,Math.max(.001,mailerSurface(x,z-.010,height,mouth)+wrinkles));
    }
    positions.needsUpdate=true;
    fabric.computeVertexNormals();
    fabric.computeBoundingSphere();
  }
  // The envelope starts back-up. Its front face is below the taped mailer seam.
  function appliedDecal(w,d,material,x,z,face){
    if(face==='front'){
      const sticker=decal(shipment,w,d,material,x,-.0008,z);
      sticker.rotation.x=Math.PI/2;
      sticker.userData.face='front';
      return sticker;
    }
    const geometry=new THREE.PlaneGeometry(w,d,12,12);
    geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const sticker=mesh(shipment,geometry,material,x,.012,z);
    sticker.rotation.x=-Math.PI/2;
    sticker.userData.face='back';
    return sticker;
  }
  function conformBackDecal(decal,height,mouth){
    const positions=decal.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      positions.setZ(i,mailerSurface(decal.position.x+positions.getX(i),
        decal.position.z-positions.getY(i),height,mouth));
    }
    positions.needsUpdate=true;
    decal.geometry.computeBoundingSphere();
  }
  const appliedLabel=appliedDecal(.1016,.1524,labelMaterial,-.050,-.022,'back');
  appliedLabel.name='Print label applied to the exterior back';
  Object.assign(appliedLabel.userData,exiting.userData);
  const smallSticker=[.047,.042];
  const frontSticker=appliedDecal(...smallSticker,stickerMat,.066,.036,'front');
  const backSticker=appliedDecal(...smallSticker,stickerMat,.066,-.026,'back');
  frontSticker.name='Shop fragile sticker · front';
  backSticker.name='Shop fragile sticker · back';
  const looseStickerA=decal(worktop,...smallSticker,stickerMat,-.065,.003,.239);
  const looseStickerB=decal(worktop,...smallSticker,stickerMat,.007,.003,.239);
  const insert=new THREE.Group();
  insert.name='Folded paper insert · shop sequence, material and folds to measure';
  worktop.add(insert);
  box(insert,0,0,0,.143,.003,.091,paper);
  const fold=box(insert,0,.004,0,.143,.001,.046,paper);
  fold.rotation.x=-.08;

  const floor=new THREE.Group();
  group.add(floor);
  floor.position.fromArray(floorCenter);
  floor.name='As built · upright bubble stock on floor';
  floor.userData={assetId:'floor-roll',confidence:'X5 070 standing floor roll; dimensions approximate'};
  const tube=(inner,outer,length)=>new THREE.LatheGeometry(
    [[inner,-length/2],[outer,-length/2],[outer,length/2],[inner,length/2],[inner,-length/2]]
      .map(([x,y])=>new THREE.Vector2(x,y)),56);
  const floorStock=mesh(floor,tube(.053,WRAP.floorRadius,WRAP.floorWidth),spunMaterial);
  mesh(floor,tube(.047,.055,WRAP.floorWidth+.002),spoolCore);
  const mount=new THREE.Group();
  group.add(mount);
  mount.position.fromArray(ceilingCenter);
  mount.name='Proposed · bubble roll on horizontal +X axle';
  mount.userData={assetId:'ceiling-roll',confidence:'Proposed over-desk option; bracket, dimensions, clearance and winding direction unobserved'};
  const lift=Math.max(.05,ceilingY-ceilingCenter[1]);
  for (const sign of [-1,1]) {
    box(mount,sign*.362,lift/2,0,.021,lift,.034,hardware);
    box(mount,sign*.362,lift,0,.105,.014,.105,hardware);
  }
  xCylinder(mount,0,0,0,.019,.755,hardware);
  const spinning=new THREE.Group();
  mount.add(spinning);
  const roll=xCylinder(spinning,0,0,0,WRAP.ceilingRadius,WRAP.ceilingWidth,spunMaterial);
  for (const sign of [-1,1]) {
    const flange=mesh(spinning,tube(.021,.054,.007),spoolCore,sign*.322,0,0);
    flange.rotation.z=-Math.PI/2;
    box(spinning,sign*.324,.131,0,.008,.022,.034,marker);
  }
  // Cylindrical UV runs circumferentially. Add stock texture and a visible
  // edge marker to make rotation about the real axle observable.
  if (bubbleTexture) {
    const rollTexture=bubbleTexture.clone();
    rollTexture.repeat.set(59,36);
    rollTexture.needsUpdate=true;
    roll.material=new THREE.MeshStandardMaterial({color:0xbed7d5,map:rollTexture,roughness:.55});
    floorStock.material=roll.material;
  }
  box(spinning,0,WRAP.ceilingRadius-.002,0,WRAP.ceilingWidth,.004,.017,marker);

  function strip(parent,segments) {
    const geometry=new THREE.BufferGeometry();
    const xyz=new Float32Array((segments+1)*6);
    const uv=new Float32Array((segments+1)*4);
    const faces=[];
    for(let i=0;i<segments;i++){
      const k=i*2;
      faces.push(k,k+1,k+2,k+1,k+3,k+2);
    }
    geometry.setIndex(faces);
    geometry.setAttribute('position',new THREE.BufferAttribute(xyz,3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2).setUsage(THREE.DynamicDrawUsage));
    const object=mesh(parent,geometry,wrapMaterial);
    object.frustumCulled=false;
    object.renderOrder=3;
    return {object,set(path,width){
      for(let i=0;i<=segments;i++){
        const point=path(i/segments);
        const [x,y,z,length]=point;
        xyz.set([x-width/2,y,z,x+width/2,y,z],i*6);
        uv.set([0,length/.019,width/.019,length/.019],i*4);
      }
      geometry.attributes.position.needsUpdate=true;
      geometry.attributes.uv.needsUpdate=true;
      geometry.computeVertexNormals();
    }};
  }
  const web=strip(group,22);
  const wrap=strip(worktop,80);
  const floorCarry=strip(group,24);
  web.object.name='Tangent bubble sheet payout';
  wrap.object.name='Bubble sheet wrapping the same framed assembly';
  floorCarry.object.name='Cut bubble sheet carried to the packing surface';
  const basePull=[ceilingCenter[0],WRAP.ceilingSheetDraw[1],WRAP.ceilingSheetDraw[2]];
  const payout=tangentPayout(ceilingCenter,WRAP.ceilingRadius,basePull);
  const toWorld=(parent,p)=>parent.localToWorld(new THREE.Vector3(...p)).toArray();
  worktop.updateMatrixWorld(true);
  labeler.updateMatrixWorld(true);
  const view=(parent,position,target)=>({position:toWorld(parent,position),target:toWorld(parent,target)});
  const cameraViews={
    label:view(labeler,[.365,.265,.390],[0,.070,.017]),
    labelRear:view(labeler,[.305,.285,-.205],[-.005,.059,-.092]),
    'apply-label':view(worktop,[.30,.69,.45],[.068,.012,.023]),
    stage:view(worktop,[.51,.68,.61],[.024,.050,.046]),
    floor:{position:[floorCenter[0]-.40,floorCenter[1]+1.41,floorCenter[2]-1.24],target:[floorCenter[0]+.40,floorCenter[1]+.32,floorCenter[2]+.04]},
    ceiling:{position:[ceilingCenter[0]-.94,ceilingCenter[1]-.44,ceilingCenter[2]-1.54],target:[ceilingCenter[0]+.05,ceilingCenter[1]-.33,ceilingCenter[2]]},
    wrap:view(worktop,[-.47,.46,.63],[-.17,.06,.012]),
    bag:view(worktop,[.37,.57,.56],[.088,.057,.020]),
    seal:view(worktop,[.32,.77,.53],[.070,.069,.006]),
    second:view(worktop,[-.56,.59,.48],[.071,.070,.00])
  };
  const rollAxis=new THREE.Vector3(1,0,0).applyAxisAngle(new THREE.Vector3(0,1,0),yaw).toArray();
  const workspace=[-.190,(PRODUCT.height/2)+.007,.022];
  const currentPose={position:toWorld(worktop,workspace),axis:rollAxis,rollRadians:0,yaw};
  const inspect={
    labeler:MUNBYN, mailer:shipment.userData, floorRoll:floor.userData, ceilingRoll:mount.userData,
    labelId:PREVIEW_LABEL, expectedPayoutDirection:payout.sign,
    wrapEnvelopeM:PRODUCT, shopPhoto:staticURL(new URL('./packing-assets/munbyn-shop-reference.webp',import.meta.url)).href,
    labelFaceM:MUNBYN.mediaM, labelSide:'back', mailerState:null, length:{payout:0,cut:0,wrapped:0,remainder:0}
  };
  const state={group,ready,center:currentPose.position,cameraViews,inspect,productPose:currentPose,setStep};
  const circleRadius=Math.hypot(PRODUCT.depth,PRODUCT.height)/2+.006;
  const cutLength=.755;
  const wrapRequired=2*Math.PI*circleRadius;
  const carriedWidth=.199;

  function setStep(step,progress,layout='as-built',options={}) {
    const p=clamp(progress);
    const proposed=layout==='proposed';
    const wrapProgress=step==='wrap'?p:['bag','seal'].includes(step)?1:0;
    const bagProgress=step==='bag'?p:step==='seal'?1:0;
    const sealProgress=step==='seal'?p:0;
    const afterStickers=['wrap','bag','seal'].includes(step);
    const addingStickers=step==='stage'||step==='stickers';
    const stickerProgress=addingStickers?p:afterStickers?1:0;
    const insertProgress=options.includeInsert===false?0:step==='stage'?p:afterStickers?1:0;
    const packing=['apply-label','carry-label','stage','stickers','wrap','bag','seal','inspect'].includes(step);
    const travel=step==='carry-label';
    const apply=step==='apply-label';
    const labelPlacement=apply?smooth(phase(p,.10,.90)):0;
    const draw=phase(wrapProgress,0,proposed?.30:.45);
    const transfer=proposed?phase(wrapProgress,.31,.46):draw;
    const rolling=smooth(phase(wrapProgress,.48,1));
    const paid=Math.max(0,(proposed?payout.length:cutLength)*draw);
    floor.visible=!proposed;
    mount.visible=proposed;
    inspect.stock={overhead:mount.visible,floor:floor.visible};
    spinning.rotation.x=proposed?payout.sign*paid/WRAP.ceilingRadius:0;
    const laid=wrapProgress>=.46;
    floorCarry.object.visible=step==='wrap'&&(proposed?wrapProgress>.309:draw>0)&&!laid;
    if(floorCarry.object.visible) {
      const from=proposed?new THREE.Vector3(...basePull):new THREE.Vector3(floorCenter[0],floorCenter[1]+.22,floorCenter[2]);
      const to=new THREE.Vector3(...toWorld(worktop,[workspace[0],.032,workspace[2]]));
      const hand=from.lerp(to,smooth(transfer));
      hand.y+=.27*Math.sin(Math.PI*transfer);
      floorCarry.set((t)=>[hand.x,hand.y-t*.270,hand.z-t*.270,t*.382],carriedWidth);
    }
    web.object.visible=step==='wrap'&&proposed&&wrapProgress<=.309&&paid>.003;
    if(web.object.visible) web.set((t)=>[
      payout.tangent[0],payout.tangent[1]+payout.direction[1]*t*paid,
      payout.tangent[2]+payout.direction[2]*t*paid,t*paid
    ],WRAP.ceilingWidth);
    const labelDraw=step==='label'?phase(p,.10,.88):0;
    labeler.visible=true;
    exiting.visible=labelDraw>.00001;
    if(exiting.visible){
      // Crop the texture and shrink the plane from its fixed outlet edge.
      // Geometry and UV expose only the paper actually past the outlet.
      const extent=.1524*labelDraw;
      exiting.scale.y=labelDraw;
      exiting.position.z=.0525+extent/2;
      const uv=exiting.geometry.attributes.uv;
      uv.setY(0,labelDraw); uv.setY(1,labelDraw); uv.needsUpdate=true;
    }
    shipment.visible=packing;
    // Keep the mailer truly empty during label application. Contents, stickers
    // and open mouth advance only when their own steps run.
    const existingStickers=Boolean(options.stickersPresent);
    const frontPlacement=existingStickers?1:phase(stickerProgress,.21,.38);
    const backPlacement=existingStickers?1:phase(stickerProgress,.62,.75);
    const turn=existingStickers?0:smooth(phase(stickerProgress,.02,.21))-smooth(phase(stickerProgress,.39,.60));
    shipment.rotation.z=Math.PI*turn;
    shipment.position.y=.135*Math.sin(Math.PI*.5*turn);
    const bagHeight=(PRODUCT.height+.0113)*smooth(phase(bagProgress,.54,1)); // billows 11 mm over the product (was .109 for the 97.75 mm product)
    const inserted=phase(insertProgress,.83,1);
    const mouthOpen=.042*Math.sin(inserted*Math.PI)+.161*Math.sin(Math.PI*phase(bagProgress,.34,1));
    shapeMailer(bagHeight,mouthOpen);
    conformBackDecal(appliedLabel,bagHeight,mouthOpen);
    conformBackDecal(backSticker,bagHeight,mouthOpen);
    const arrived=toWorld(worktop,[.052,.145,.060]);
    carried.visible=travel || apply&&labelPlacement<1;
    if(carried.visible) {
      const start=toWorld(labeler,[0,.063,.0525+.1524/2]);
      const path=options.path;
      const t=travel?smooth(p):1;
      let point;
      if(travel&&Array.isArray(path)&&path.length>=2){
        // The incoming path covers the station-to-station motion. Preserve
        // both analytic attachment points, even if the caller supplies a path.
        const points=[start,...path,arrived];
        const current=t*(points.length-1);
        const segment=Math.min(points.length-2,Math.floor(current));
        point=new THREE.Vector3(...points[segment]).lerp(new THREE.Vector3(...points[segment+1]),current-segment);
      }else{
        point=new THREE.Vector3(...start).lerp(new THREE.Vector3(...arrived),t);
      }
      carried.position.copy(point);
      const backOrientation=appliedLabel.getWorldQuaternion(new THREE.Quaternion());
      carried.quaternion.copy(exiting.getWorldQuaternion(new THREE.Quaternion())).slerp(backOrientation,t);
      if(apply){
        carried.position.lerp(appliedLabel.getWorldPosition(new THREE.Vector3()),labelPlacement);
        carried.position.y+=.016*Math.sin(Math.PI*labelPlacement);
      }
    }
    appliedLabel.visible=apply&&labelPlacement>=1||(addingStickers||afterStickers);
    frontSticker.visible=packing&&frontPlacement>=1;
    backSticker.visible=packing&&backPlacement>=1;
    looseStickerA.visible=addingStickers&&frontPlacement<1;
    looseStickerB.visible=addingStickers&&backPlacement<1;
    if(addingStickers&&!existingStickers){
      for(const [loose,fixed,from,t] of [
        [looseStickerA,frontSticker,[-.065,.003,.239],frontPlacement],
        [looseStickerB,backSticker,[.007,.003,.239],backPlacement]
      ]){
        const destination=worktop.worldToLocal(fixed.getWorldPosition(new THREE.Vector3()));
        loose.position.fromArray(from).lerp(destination,t);
        loose.position.y+=.024*Math.sin(Math.PI*t);
      }
    }
    insert.visible=packing&&insertProgress>.68&&insertProgress<.999;
    insert.position.set(-.104+(packBin.position.x+.104)*inserted,
      .013-.007*inserted+.015*Math.sin(inserted*Math.PI),.226+(packBin.position.z-.241)*inserted);
    insert.rotation.x=-.40*Math.sin(inserted*Math.PI);
    fold.rotation.x=-1.4*phase(insertProgress,.69,.83);
    flap.position.z=.174-.037*sealProgress;
    flap.position.y=.010+.028*Math.sin(Math.PI*sealProgress);
    flap.rotation.x=-.68*Math.sin(sealProgress*Math.PI);
    seam.visible=sealProgress>.92;

    const centerX=workspace[0]+(packBin.position.x-workspace[0])*phase(bagProgress,0,.56);
    const centerZ=workspace[2]+.186*phase(bagProgress,.28,.63)-.214*phase(bagProgress,.65,1);
    const centerY=workspace[1]+(circleRadius+.009-workspace[1])*Math.sin(Math.PI*rolling)
      +.083*Math.sin(Math.PI*phase(bagProgress,.14,1));
    currentPose.position=toWorld(worktop,[centerX,centerY,centerZ]);
    currentPose.rollRadians=rolling*2*Math.PI;
    state.center=currentPose.position;

    wrap.object.visible=packing&&laid&&bagProgress<.90;
    if(wrap.object.visible){
      wrap.set((t)=>{
        const length=t*cutLength;
        const captured=wrapRequired*rolling;
        const angle=(2*Math.PI)*rolling - length/circleRadius;
        if(length<captured) return [centerX,centerY-circleRadius*Math.cos(angle),centerZ+circleRadius*Math.sin(angle),length];
        const remaining=length-captured;
        // Free edge rests against the worktop where the turning piece picks it up.
        const panel=.154;
        const foldIndex=Math.floor(remaining/panel);
        const panelPosition=remaining-foldIndex*panel;
        const folded=(foldIndex%2 ? panel-panelPosition : panelPosition);
        return [centerX,Math.max(.006,centerY-circleRadius)+remaining*.014,centerZ+folded,length];
      },carriedWidth);
    }
    inspect.mailerState={faceUp:Math.cos(Math.PI*turn)>=0?'back':'front', flat:bagHeight<.000001&&Math.abs(mouthOpen)<.000001,
      labelAttached:appliedLabel.visible, stickers: Number(frontSticker.visible)+Number(backSticker.visible),
      insertVisible:insert.visible, insertLoaded:inserted>=1, productLoading:bagProgress>0, sealed:sealProgress>=1};
    inspect.length={
      payout:paid, cut:laid?cutLength:0, offcut:proposed&&laid?paid-cutLength:0,
      wrapped:laid?wrapRequired*rolling:0, remainder:laid?cutLength-wrapRequired*rolling:0,
      rotationRad:spinning.rotation.x
    };
    return currentPose;
  }
  setStep('inspect',0);
  return state;
}
