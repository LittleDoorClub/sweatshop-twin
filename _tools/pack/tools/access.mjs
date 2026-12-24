import {chromium} from 'playwright';import {serve} from './server.mjs';import fs from 'node:fs';import assert from 'node:assert/strict';
const s=await serve('twin',9486,false);const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try{
const p=await b.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});await p.goto('http://127.0.0.1:9486/#printers');await p.waitForFunction(()=>window.__b19Screens?.entries?.size===7);await p.waitForTimeout(900);
const m=await p.evaluate(()=>{
 const {THREE:T,renderer,scene}=__b19Screens.three;scene.updateMatrixWorld(true);
 const get=id=>__b19Screens.entries.get(id).printer.group;
 const a=get('vampire'),g=get('godzilla-2'),box=o=>new T.Box3().setFromObject(o,true);
 const screen=a.getObjectByName('Control display');
 let board;g.traverse(o=>{if(o.name.startsWith('Plywood top shelf'))board=box(o)});
 const vec=o=>o.getWorldPosition(new T.Vector3()),control=vec(screen);
 const bedSweep=o=>{const [name,axis,lo,hi]=o.userData.axisLimits.y,b=o.getObjectByName(name),initial=b.position[axis];b.position[axis]=lo;b.updateWorldMatrix(true,true);const bounds=box(b);b.position[axis]=hi;b.updateWorldMatrix(true,true);bounds.union(box(b));b.position[axis]=initial;b.updateWorldMatrix(true,true);return bounds};
 const sweep=bedSweep(a),touch=box(screen);
 const access=touch.clone();access.max.x=4.41;access.max.y+=.13;
 const overlaps=[],separation=[];
 for(const id of ['titan-1','werewolf']){
 const other=get(id),swept=bedSweep(other),total=box(other).union(swept);
 if(swept.intersectsBox(sweep))overlaps.push(id+' moving beds');
 if(swept.intersectsBox(access))overlaps.push(id+' moving access');
 other.traverse(o=>{if(!o.isMesh)return;const ob=box(o);if(ob.intersectsBox(sweep)||ob.intersectsBox(access))overlaps.push(id+' '+o.name)});
 separation.push([id,total.min.z-sweep.max.z]);
 }
 const base=a.getObjectByName('Moving Y carriage');const fwd=a.getWorldDirection(new T.Vector3());
 const feet=[];a.traverse(o=>{if(o.name.startsWith('Damping foot')){const f=box(o);feet.push([f.min.x-board.min.x,board.max.x-f.max.x,f.min.z-board.min.z,board.max.z-f.max.z])}});
 const wall=vec(a.getObjectByName('External spool holder'));
 return {board,control,forward:fwd,feet,sweep,access,overlaps,separation,wall,base:vec(base),edgeMargin:board.max.x-sweep.max.x,screenSetback:board.max.x-control.x};
});
console.log(JSON.stringify(m,null,2));assert(m.forward.x>.99&&m.overlaps.length===0&&m.edgeMargin>0&&m.feet.length&&m.feet.flat().every(n=>n>0)&&Math.abs(m.wall.x-3.895)<.002);
for(const [id,eye,target,fov] of [
 ['aisle',[4.425,1.94,-4.595],[3.82,1.696,-4.729],54],
 ['above',[3.53,3.21,-4.307],[3.53,1.495,-4.32],46],
 ['bay',[4.405,2.59,-3.56],[3.61,1.72,-4.35],50],
 ['behind',[2.655,2.137,-4.637],[3.80,1.674,-4.719],43]
]){
 const img=await p.evaluate(({eye,target,fov})=>{const {THREE:T,renderer,scene}=__b19Screens.three;
 const c=new T.PerspectiveCamera(fov,1.25,.01,40);c.position.fromArray(eye);c.lookAt(...target);const size=renderer.getSize(new T.Vector2());renderer.setSize(950,760,false);renderer.render(scene,c);const data=renderer.domElement.toDataURL();renderer.setSize(size.x,size.y,false);return data;},{eye,target,fov});
 fs.writeFileSync(id+'.png',Buffer.from(img.split(',')[1],'base64'));
}
console.log('PASS');
}finally{await b.close();s.close()}
