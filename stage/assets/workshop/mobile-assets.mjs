// The generated index is restricted to shared, immutable assets. Outside a packed build use the source URLs.
import {MEMBERS} from './b19/members.mjs';
import {MEMBERS_ONLY,standinPath} from './b19/members-files.mjs';
const models=/*MODELS*/{},files=/*FILES*/{};
const home=new URL('.',import.meta.url);
const relative=url=>url.href.startsWith(home.href)?url.href.slice(home.href.length):'';
export function staticURL(url){const file=files[relative(url)];return file?new URL(file,home):url}
// Signed out on the public link (b19/members.mjs): Gabe's own models are swapped for their stand-ins
// (same file under standins/: plain boxes of the same size and place). Anthony, 20 Dec 2026: "i do not want them
// to be publicly available but i want them to be available to anyone who signed in".
export const membersOnly=url=>!MEMBERS&&MEMBERS_ONLY.test(relative(new URL(url,home)));
const pending=new Set();
let filling=0;
// 20 Dec 2026 (speed-looks, Claude): packed models are now also meshopt-compressed (EXT_meshopt_compression), lossless:
// every number and the triangle order are kept exactly, about 25% fewer bytes. The decoder is meshoptimizer 1.3 (MIT),
// bundled here. If it can't run, model() falls back to the original .glb as before.
import {MeshoptDecoder} from './vendor/libs/meshopt_decoder.mjs';
async function unpack(loader,file,ms=25000){
 const response=await fetch(new URL(file,home),{signal:AbortSignal.timeout(ms)});
 if(!response.ok||response.redirected)throw Error('Asset unavailable');
 // Some static hosts automatically decode gzip.
 const bytes=await response.arrayBuffer(),gz=new Uint8Array(bytes)[0]===31;
 const glb=gz?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer():bytes;
 if(loader.setMeshoptDecoder&&MeshoptDecoder.supported)loader.setMeshoptDecoder(MeshoptDecoder);
 return loader.parseAsync(glb,home.href);
}
function meshes(root){const list=[];root.traverse(o=>{if(o.isMesh)list.push(o)});return list}
// Stand-in boxes are marked (userData.standin) so a tap on one can say how to see the real product (b19/signin-hint.mjs).
// Same rule as _tools/pack/tools/make-standins.mjs: every mesh of a stand-in file is a box, except in the paint area,
// where only Gabe's prints (material "graboid") are; its cans and the rest are the real photo-made models.
export async function model(loader,url){
 if(!membersOnly(url))return load(loader,url);
 const file=relative(new URL(url,home)),paint=file==='assets/paint-area/paint_area.glb';
 const result=await load(loader,new URL(standinPath(file),home).href);
 result.scene?.traverse(o=>{if(o.isMesh&&(!paint||[o.material].flat().some(m=>m?.name==='graboid')))o.userData.standin=true});
 return result;
}
async function load(loader,url){
 const item=models[relative(new URL(url,home))];
 if(!item||!globalThis.DecompressionStream)return loader.loadAsync(url);
 try{
  // 21 Dec 2026 (speed-looks): on a slow connection the 25 s limit ran out and the much bigger original was downloaded
  // instead (the paint area: 1.6 MB packed, then 8.7 MB original). A time-out now first tries the packed file again,
  // allowing 2 minutes; the original stays the last resort for files that can't be unpacked.
  const result=await unpack(loader,item[0]).catch(error=>error?.name==='TimeoutError'?unpack(loader,item[0],120000):Promise.reject(error));
  if(item[1]){
   const low=meshes(result.scene);
   const record={loader,file:item[1],low,near:null,busy:false,retry:0};
   for(const m of low)m.userData.mobileDetail=record.file;
   pending.add(record);
  }
  return result;
 }catch(error){console.warn('Retrying original model',error.message);return loader.loadAsync(url)}
}
// Switch only geometry. Identity, saved poses, selections, materials and touchscreen owners stay unchanged.
const copies=new Map();
export function detailForClone(root,clone){
 const a=meshes(root),b=meshes(clone);
 a.forEach((o,i)=>{if(o.userData.mobileDetail){if(!copies.has(o))copies.set(o,[]);copies.get(o).push(b[i])}});
}
export function updateDetail(camera,now){
 for(const record of pending){
   const {low,loader,file}=record;
   if(record.busy||now<record.retry)continue;
   let close=false;
   for(const m of low){
     const targets=copies.get(m)??[m];
     for(const target of targets){
       const geom=target.geometry;
       if(!geom.boundingSphere)geom.computeBoundingSphere();
       const distance=geom.boundingSphere.center.clone().applyMatrix4(target.matrixWorld).distanceTo(camera.position);
       if(distance<(record.active?2.65:2.2)+geom.boundingSphere.radius*target.matrixWorld.getMaxScaleOnAxis()){close=true;break}
     }
     if(close)break;
   }
   if(close&&!record.near&&filling<2){
      record.busy=true;filling++;
      unpack(loader,file).then(g=>{
        const high=meshes(g.scene);
        if(high.length!==low.length)throw Error('Unexpected detail mesh count');
        record.near=high.map(m=>m.geometry);
      }).catch(()=>{record.retry=performance.now()+8000}).finally(()=>{record.busy=false;filling--});
   }
   if(!record.near||record.active===close)continue;
   record.far??=low.map(m=>m.geometry);
   low.forEach((m,i)=>{for(const target of copies.get(m)??[m])target.geometry=(close?record.near:record.far)[i]});
   record.active=close;
 }
}
