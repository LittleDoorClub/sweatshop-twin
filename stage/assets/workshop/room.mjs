import * as T from 'three';

// 21 Dec 2026 (Rec 07, Gabe's Codex visual review, "Restore the grid, mats and glazed doorway"; relayed by SWEATSHOP
// orchestrator 4): darker floor tile with a quieter grout grid, dark work mats where the scan shows them, the French
// doors divided like the scan (3 x 5 panes a leaf), blue LED spill on the printer wall and a violet one on the
// French-door wall. Tile sizes stay ours (0.42 m shop, 0.31 m service); Codex's 305 mm is its own guess.
// No lights added or removed (same four wash lights; only their color, strength and place changed).

const paint = color => new T.MeshStandardMaterial({ color, roughness: .79 });
const floorCoat = new T.MeshStandardMaterial({ color: 0xa9a193, roughness: .62 });
const finish = {
  wall: paint(0xe7e4da), green:paint(0x406456), trim:paint(0xe9e6dc),
  ceiling:paint(0xf1eee6), frame:paint(0x3d332d), leaf:paint(0xe8e2d8),
  silver: new T.MeshStandardMaterial({color:0x88877d,metalness:.54,roughness:.37}),
  glass: new T.MeshPhysicalMaterial({
    color:0xaec2be, roughness:.17, metalness:.18, transparent:true, opacity:.36,
    depthWrite:false
  }),
};
const lights = new T.MeshStandardMaterial({color:0xfff3df,emissive:0xfce7be,emissiveIntensity:.55});
const tileGeometry = new T.PlaneGeometry(1,1);
tileGeometry.rotateX(-Math.PI/2);

function tiles(step, reference, finishName) {
  const size=384, canvas=document.createElement('canvas'); canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  const dataset=ctx.createImageData(size,size);
  let seed=17192;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const grid=size/3, ax=Math.floor(x/grid), ay=Math.floor(y/grid);
    const warm = reference + ((ax*13+ay*7)%7)-3;
    const d=Math.min(x%grid,y%grid,grid-(x%grid),grid-(y%grid));
    const marble=Math.sin((x+y)*.036+2*Math.sin(y*.025))*2.7;
    // 21 Dec 2026 (Rec 07): the scan plan shows dark grout lines. Grout is now a cool gray a little wider than before
    // (about 14 mm on a 0.42 m tile) so the grid still reads from the overview, but only about 12% darker than the tile so it
    // stays quiet. The tile shades themselves are set darker by the callers (reference).
    const grout=d<2.1;
    const v=grout ? warm-20 : warm+marble+(rand()-.5)*4;
    const i=(x+y*size)*4;
    if(grout){ dataset.data[i]=v-2; dataset.data[i+1]=v; dataset.data[i+2]=v+2; }
    else { dataset.data[i]=v+3; dataset.data[i+1]=v+1; dataset.data[i+2]=v-6; }
    dataset.data[i+3]=255;
  }
  ctx.putImageData(dataset,0,0);
  const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping; map.anisotropy=6;
  const geometry=tileGeometry.clone();
  return {geometry,step,material:new T.MeshStandardMaterial({name:finishName,map,roughness:.55})};
}

// 21 Dec 2026 (Rec 07, Codex: "irregular dark work mats"): dark interlocking foam floor mats with toothed edges, 12 mm
// thick, all in ONE mesh (top faces and edges, no underside, no picture texture, not see-through), so they cost one draw.
// specs: [room X, plan Y (the shell's +Y; the scene's Z is -Y), width along X, depth along Y, turn in degrees].
function workMats(specs){
  const position=[],normal=[],uv=[],top=.012;
  const push=(x,y,z,nx,ny,nz,u,v)=>{position.push(x,y,z);normal.push(nx,ny,nz);uv.push(u,v);};
  for(const [cx,cy,w,h,deg] of specs){
    const c=Math.cos(deg*Math.PI/180),s=Math.sin(deg*Math.PI/180);
    // Outline, counterclockwise seen from above: each side has dovetail tabs (wider at the tip) between plain gaps.
    const local=[],corners=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]];
    for(let k=0;k<4;k++){
      const [ax,ay]=corners[k],[bx,by]=corners[(k+1)%4];
      const L=Math.hypot(bx-ax,by-ay),dx=(bx-ax)/L,dy=(by-ay)/L,ox=dy,oy=-dx;
      const n=Math.max(4,Math.round(L/.1)),m=.035,a=(L-2*m)/(2*n-1),e=a*.18,t=.016;
      local.push([ax,ay]);
      for(let j=0;j<n;j++){
        const s0=m+2*j*a,s1=s0+a;
        local.push([ax+dx*(s0+e),ay+dy*(s0+e)],[ax+dx*s0+ox*t,ay+dy*s0+oy*t],
          [ax+dx*s1+ox*t,ay+dy*s1+oy*t],[ax+dx*(s1-e),ay+dy*(s1-e)]);
      }
    }
    const plan=local.map(([u,v])=>new T.Vector2(cx+u*c-v*s,cy+u*s+v*c));
    for(const [i,j,k] of T.ShapeUtils.triangulateShape(plan,[])){
      let p=plan[i],q=plan[j],r=plan[k];
      if((q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x)<0)[q,r]=[r,q]; // face up
      for(const P of [p,q,r])push(P.x,top,-P.y,0,1,0,P.x,P.y);
    }
    for(let i=0;i<plan.length;i++){
      const p=plan[i],q=plan[(i+1)%plan.length],len=Math.hypot(q.x-p.x,q.y-p.y);
      if(len<1e-6)continue;
      const nx=(q.y-p.y)/len,ny=-(q.x-p.x)/len; // outward, in plan
      for(const [P,y] of [[p,0],[q,0],[q,top],[p,0],[q,top],[p,top]])push(P.x,y,-P.y,nx,0,-ny,P.x+P.y,y);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  // Dark charcoal: in the scan plan the mats measure about a tenth as bright as the floor around them (same light).
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({name:'Dark foam work mat',color:0x383b42,roughness:.93}));
  mesh.name='Dark interlocking work mats';
  mesh.receiveShadow=true;
  return mesh;
}

function physicalFinishes() {
  const size=192,canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(size,size);
  let state=314159;
  for(let i=0;i<pixels.data.length;i+=4){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const x=i/4%size,y=Math.floor(i/4/size);
    const broad=10*Math.sin(x*.096)*Math.cos(y*.072)+5*Math.sin((x+y)*.19);
    const n=224+broad+(state%29-14);
    pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=n;
    pixels.data[i+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  const detail=new T.CanvasTexture(canvas);
  detail.wrapS=detail.wrapT=T.RepeatWrapping;detail.anisotropy=6;
  // Calibrated matte finishes are still editable materials, not baked room lighting.
  for(const mat of [finish.wall,finish.green,finish.ceiling]){
    mat.bumpMap=detail;
    mat.bumpScale=.010;
    mat.roughnessMap=detail;
  }
  finish.ceiling.emissive.set(0xaeb2b3);
  finish.ceiling.emissiveIntensity=.19;
}

export function buildRoom(root,data) {
  physicalFinishes();
  const solid = (name, x0,x1,p0,p1,bottom,top, material) => {
    const mesh=new T.Mesh(new T.BoxGeometry(x1-x0,top-bottom,p1-p0),material);
    mesh.name=name;
    const uv=mesh.geometry.attributes.uv;
    for(let index=0;index<uv.count;index++){
      if(Array.isArray(material)||material===finish.wall||material===finish.ceiling){
        const side=Math.floor(index/4);
        const across=side<2?p1-p0:x1-x0;
        const upright=side===2||side===3?p1-p0:top-bottom;
        uv.setXY(index,uv.getX(index)*across*1.7,uv.getY(index)*upright*1.7);
      }
    }
    mesh.position.set((x0+x1)/2,(bottom+top)/2,-(p0+p1)/2);
    mesh.castShadow = bottom>=0 && material!==finish.glass;
    mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  };
  const collision=data.boxes.filter(b=>b.material!=='floor' && b.top>.30 && b.bottom<1.35);
  const wallMeshes=[];
  for(const b of data.boxes) {
    if (b.material==='glass'||b.material==='exteriorDoor') continue;
    let mat=({floor:floorCoat,trim:finish.trim})[b.material]??finish.wall;
    if(b.name.startsWith('Main partition')){
      // BoxGeometry material order is right, left, top, bottom, front, rear.
      mat=[finish.green,finish.wall,finish.wall,finish.wall,finish.wall,finish.wall];
    }
    const mesh=solid(b.name,b.x0,b.x1,b.y0,b.y1,b.bottom,b.top,mat);
    if(b.material==='wall'||b.material==='trim') wallMeshes.push({mesh,b});
    if(b.material==='wall' && b.bottom === 0){
      const {x0,x1,y0,y1}=b;
      const trim=.011;
      if(x1-x0>y1-y0){
        solid('Baseboard',x0,x1,y0-trim,y0,.003,.093,finish.trim);
        solid('Baseboard',x0,x1,y1,y1+trim,.003,.093,finish.trim);
      } else {
        solid('Baseboard',x0-trim,x0,y0,y1,.003,.093,finish.trim);
        solid('Baseboard',x1,x1+trim,y0,y1,.003,.093,finish.trim);
      }
    }
  }

  const ceiling=solid('Ceiling',.05,data.width-.05,.05,data.depth-.05,data.height,data.height+.10,finish.ceiling);
  ceiling.castShadow=false;
  const ceilingFixtures=[];
  const perimeterDetails=[];
  const roomFeatures=[];
  const addFeature=(owner,id,name,detail)=>{
    const feature={owner,id,name,detail};
    roomFeatures.push(feature);
    return feature;
  };

  function tileField(name, field, x0,x1,y0,y1){
    const m=new T.Mesh(field.geometry.clone(),field.material);
    m.name=name;
    m.position.set((x0+x1)/2,.001,-(y0+y1)/2);m.scale.set(x1-x0,1,y1-y0);
    const uv=m.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,(x0+uv.getX(i)*(x1-x0))/(3*field.step),(y0+uv.getY(i)*(y1-y0))/(3*field.step));
    m.receiveShadow=true;root.add(m);
  }
  const partition=data.runs.find(r=>r.name==='Main partition').center;
  // 21 Dec 2026 (Rec 07, "let the floor stay darker"): tile shade 210 -> 162 (shop) and 198 -> 156 (service): a mid
  // warm gray, not a dark floor, so the room still reads in daylight-style light. Tile sizes unchanged.
  tileField('Workshop tile',tiles(.42,162,'Workshop ceramic tile'),partition,data.width,.05,data.depth-.05);
  tileField('Service tile',tiles(.31,156,'Service ceramic tile'),.05,partition,.05,data.depth-.05);

  // 21 Dec 2026 (Rec 07): dark work mats, ONLY the four that the scan plan shows (AI suggestions/Scan views/
  // shop-plan.png: dark squares with toothed edges around the ceiling fan, middle of the shop floor).
  // How the scan picture was mapped to the room: the plan picture is this room turned half a turn (service aisle on
  // its right, the tool-wall bench along its top). Matched features: the French-door wall's inside face at picture
  // x 37 px = room X 8.30 m and the partition's shop face at x 917 px = X 2.48 m, so 151 px per meter and
  // X = 8.30 - (x - 37) / 151; the French-door frame seen from above spans picture y 373-653 px around the doors'
  // center (Y 3.19 m), so Y = (y - 30) / 151. Cross-checks: the ceiling-fan hub lands at (5.55, 2.68) against the
  // fan in furnishings.mjs at (5.52, 2.59), and the wooden chair and task chair land within about 0.1 m of theirs.
  // Positions are approximate from the scan (about +/- 0.1 m); sizes and turns are as measured in the picture.
  // The 0.85 m mat's end nearest the partition is hidden under cart clutter in the scan; only its visible length is used.
  root.add(workMats([
    [6.50,2.78,.58,.58,34],
    [5.66,2.81,.64,.60,0],
    [4.90,2.56,.85,.56,0],
    [4.75,3.55,.57,.57,-33],
  ]));

  function trackLight(x0,p0,x1,p1,railY=data.height-.028){
    const phi=Math.atan2(p1-p0,x1-x0),len=Math.hypot(x1-x0,p1-p0);
    const fixture=new T.Group();fixture.position.set((x0+x1)/2,railY,-(p0+p1)/2);fixture.rotation.y=phi;
    const rail=new T.Mesh(new T.BoxGeometry(len,.025,.052),finish.trim);fixture.add(rail);
    for(const x of [-len*.32,len*.32]){
      const mountHeight=data.height-railY;
      const mount=new T.Mesh(new T.BoxGeometry(.024,mountHeight,.028),finish.trim);
      mount.position.set(x,mountHeight/2,0);fixture.add(mount);
    }
    for(const fraction of [-.41,-.21,.00,.19,.39]){
      const head=new T.Mesh(new T.CylinderGeometry(.034,.052,.078,18),finish.trim);
      head.position.set(len*fraction,-.107,0);head.rotation.z=.22;fixture.add(head);
      const face=new T.Mesh(new T.CylinderGeometry(.046,.047,.006,18),lights);
      face.position.set(len*fraction+.010,-.150,0);face.rotation.z=.22;fixture.add(face);
    }
    fixture.name='Green-wall aiming track';
    root.add(fixture);ceilingFixtures.push(fixture);
  }
  trackLight(4.01,1.80,4.01,2.68,2.415);
  trackLight(.74,2.05,.74,2.99);
  const flushLens=new T.CylinderGeometry(.074,.079,.015,24);
  for(const [x,p] of [[3.74,4.07],[6.62,4.24],[6.96,1.44],[4.42,1.42]]){
    const lens=new T.Mesh(flushLens,lights);
    lens.position.set(x,data.height-.010,-p);lens.name='Recessed ceiling light';
    root.add(lens);ceilingFixtures.push(lens);
  }
  const ledRig=new T.Group();
  ledRig.name='Ceiling LED strings';
  const path=[[2.45,.095],[8.28,.095],[8.28,5.18],[2.45,5.18],[2.45,.095]];
  const ledPoints=[];
  for(let i=1;i<path.length;i++){
    const [x0,y0]=path[i-1],[x1,y1]=path[i];
    const count=Math.round(Math.hypot(x1-x0,y1-y0)/.11);
    for(let n=0;n<count;n++){
      const t=n/count;
      ledPoints.push(new T.Vector3(x0+(x1-x0)*t,data.height-.054,-(y0+(y1-y0)*t)));
    }
  }
  const diodeMaterial=new T.MeshStandardMaterial({color:0xa6aaff,emissive:0x7785ff,emissiveIntensity:1.45,roughness:.41});
  const diodes=new T.InstancedMesh(new T.SphereGeometry(.007,7,5),diodeMaterial,ledPoints.length);
  const positions=ledPoints.map(point=>new T.Matrix4().makeTranslation(point.x,point.y,point.z));
  positions.forEach((matrix,i)=>diodes.setMatrixAt(i,matrix));
  diodes.instanceMatrix.needsUpdate=true;
  ledRig.add(diodes);
  const cablePoints=path.map(([x,p])=>new T.Vector3(x,data.height-.055,-p));
  const cord=new T.Line(new T.BufferGeometry().setFromPoints(cablePoints),new T.LineBasicMaterial({color:0x6a686e,transparent:true,opacity:.58}));
  ledRig.add(cord);
  // 21 Dec 2026 (Rec 07): the same four wash lights (none added or removed), re-aimed so the scan's colors show: blue
  // spill down the printer (back) wall and a violet one on the French-door wall that returns from it (scan views
  // shop-machines.png and shop-end.png; the strip's glow measures bluer on the printer wall, more violet on the door
  // wall). Each sits about 0.6 m off its wall so the light washes down the wall instead of making one hot spot (before:
  // 0.2 m off, one bright blotch each). The partition-end one is kept a little weaker so the printers on Godzilla-2
  // below it are only lightly tinted. Picked from side-by-side renders at 390 x 844.
  // [x, plan y, height below the ceiling, color, strength, reach]
  const washes=[
    [3.05,4.60,.10,0x214fff,2.4,3.8], // printer wall, partition end: blue (was 2.64, 4.98)
    [6.35,4.60,.10,0x214fff,3.0,3.8], // printer wall, hutch end: blue (was 5.98, 5.0)
    [7.75,3.19,.10,0x7b38ff,2.4,3.8], // French-door wall, over the doors: violet (was 8.0, 2.02)
    [4.90,.24,.14,0x877eff,1.65,2.8], // tool wall: unchanged
  ];
  for(const [x,p,drop,color,strength,reach] of washes){
    const wash=new T.PointLight(color,strength,reach,2);
    wash.userData.onIntensity=strength;
    wash.position.set(x,data.height-drop,-p);ledRig.add(wash);
  }
  root.add(ledRig);ceilingFixtures.push(ledRig);
  const leds=addFeature(ledRig,'shop-leds','Ceiling LED lights','Toggle the photographed perimeter LED light circuit in the model.');
  let ledsOn=true;
  leds.toggle=()=>{
    ledsOn=!ledsOn;
    diodeMaterial.emissiveIntensity=ledsOn?1.45:0;
    // 21 Dec 2026: off = strength 0, not hidden, so the number of lights never changes (a change makes three.js
    // rebuild every lit material: a freeze on phones). Same look as before.
    for(const child of ledRig.children)if(child.isPointLight)child.intensity=ledsOn?child.userData.onIntensity:0;
    return ledsOn?'Turn LEDs off':'Turn LEDs on';
  };
  leds.label=()=>ledsOn?'Turn LEDs off':'Turn LEDs on';

  function frame(name,b){
    const sx=b.x1-b.x0,sz=b.y1-b.y0;
    const planeX=sx>sz; const u0=planeX?b.x0:b.y0,u1=planeX?b.x1:b.y1;
    const c=planeX?(b.y0+b.y1)/2:(b.x0+b.x1)/2;
    const place=(part,a,e,base,top,depth,mat,offset=0)=>{
      const v=c+offset,h=depth/2;
      const mesh=planeX?solid(part,a,e,v-h,v+h,base,top,mat):solid(part,v-h,v+h,a,e,base,top,mat);
      perimeterDetails.push({mesh,near:planeX&&c<.2});
      return mesh;
    };
    const panelHeight=b.top-b.bottom;
    const isFrench=name==='Right exterior glazing';
    const mat=isFrench?finish.frame:finish.trim;
    const points=isFrench?[u0,(u0+u1)/2,u1]:[u0,u1];
    const casing=.052;
    for(const p of points) place(name+' jamb',p-casing/2,p+casing/2,b.bottom,b.top,.13,mat);
    place(name+' lintel',u0,u1,b.top-casing,b.top+.012,.13,mat);
    if(b.material==='glass'){
      const step=isFrench?(u1-u0)/2:u1-u0;
      for(let a=u0;a<u1-.02;a+=step){
        const e=a+step,w=isFrench?.095:.044;
        // 21 Dec 2026 (Rec 07): bottom rail 0.26 -> 0.23 m, as measured on the scan's door (shop-end.png).
        const bottom=b.bottom+(isFrench?.23:.047);
        place('Glazed panel',(a+w),(e-w),bottom,b.top-w,.029,finish.glass);
        place('Lower rail',a,e,b.bottom,bottom,.062,mat);
        if(isFrench){
          // 21 Dec 2026 (Rec 07, "a framed glazed door"): each leaf now has its own stiles and top rail (before, the
          // glass stopped short of the jambs and lintel and a pale gap showed around it), and the panes follow the scan
          // (shop-end.png): 3 across and 5 high in each leaf (was 2 x 4), with slightly wider 30 mm bars.
          place('French door stile',a,a+w,bottom,b.top,.062,mat);
          place('French door stile',e-w,e,bottom,b.top,.062,mat);
          place('French door top rail',a+w,e-w,b.top-w,b.top,.062,mat);
          for(const ratio of [1/3,2/3]){
            const u=a+w+(e-w-(a+w))*ratio;
            place('French door vertical muntin',u-.015,u+.015,bottom,b.top-w,.035,mat);
          }
          for(const ratio of [.2,.4,.6,.8]){
            const y=bottom+(b.top-w-bottom)*ratio;
            place('French door horizontal muntin',a+w,e-w,y-.015,y+.015,.031,mat);
          }
        }
      }
    } else {
      place('Entry leaf',u0+.034,u1-.034,.024,b.top-.037,.046,finish.leaf);
      const rowDoor=name==='Upper exterior door';
      if(rowDoor){
        place('White roller blind',u0+.066,u1-.066,.63,b.top-.16,.065,finish.leaf,-.015);
        place('Roller cassette',u0+.05,u1-.05,b.top-.19,b.top-.144,.105,finish.trim,-.024);
        place('Blind bottom rail',u0+.065,u1-.065,.623,.638,.094,finish.trim,-.030);
      }
      for(const column of [0,1]){
        for(const row of rowDoor?[0]:[0,1,2]){
          const u=u0+.095+(u1-u0)*.42*column;
          const y=.19+row*panelHeight*.29;
          place('Raised door panel',u,Math.min(u+.20,u1-.08),y,y+panelHeight*.175,.052,finish.trim);
        }
      }
      place('Latch',u1-.135,u1-.095,1.005,1.045,.105,finish.silver);
    }
  }
  for(const panel of data.boxes.filter(b=>b.material==='glass'||b.material==='exteriorDoor')) frame(panel.name,panel);

  const door = new T.Group(), d=data.door;
  const leaf = new T.Mesh(new T.BoxGeometry(d.width-.018,d.height-.015,.043),finish.leaf);
  leaf.name='Bathroom door leaf';leaf.position.set(d.width/2,d.height/2,0);leaf.castShadow=true;leaf.receiveShadow=true;
  door.add(leaf);
  for(const x of [.23,.57]){
    for(const y of [.39, .91, 1.47]){
      const panel=new T.Mesh(new T.BoxGeometry(.22,.32,.049),finish.trim);
      panel.position.set(x,y,0);door.add(panel);
    }
  }
  const knob=new T.Mesh(new T.SphereGeometry(.027,14,10),finish.silver);
  knob.position.set(d.width-.096,1.01,.039);door.add(knob);
  door.name='Blue-marked bathroom door';
  door.position.set(d.hinge[0],0,-d.hinge[1]);
  door.rotation.y=T.MathUtils.degToRad(d.defaultDegrees);
  root.add(door);
  addFeature(door,'bathroom-door','Bathroom door','The hinged door at Anthony’s blue mark.');

  for(const side of data.features.filter(f=>f.id.startsWith('closet-')||f.id.endsWith('passage'))){
    const g=new T.Group();g.position.set(side.point[0],0,-side.point[1]);root.add(g);
    addFeature(g,side.id,side.name,side.text);
  }

  return {ceiling,ceilingFixtures,perimeterDetails,wallMeshes,collision,roomFeatures,door};
}
