// Produces the same public assets for either edition. Does not deploy.
import {build} from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
// 20 Dec 2026 (speed-looks, Claude): meshopt models, lossless replays, lossless WebP. New lines only (see SPEED below).
import {gunzipSync} from 'node:zlib';
import {EXTMeshoptCompression,ALL_EXTENSIONS as MESHOPT_EXTENSIONS} from '@gltf-transform/extensions';
import {NodeIO as MeshoptIO} from '@gltf-transform/core';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import {gzipSync} from 'node:zlib';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune,simplify, weld, textureCompress} from '@gltf-transform/functions';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';
import {pathToFileURL} from 'node:url';
import {compactPrimitive} from '@gltf-transform/functions'; // 21 Dec 2026: GRABOID LITE below
const root=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]),read=f=>fs.readFileSync(path.join(root,f),'utf8');
if(root===out||fs.existsSync(out))throw Error('Use a new output path');
fs.cpSync(root,out,{recursive:true,filter:p=>!/(\/\.DS_Store|\/\._|\.orig$)/.test(p)});
const dir=path.join(out,'static');fs.mkdirSync(dir);
// Gabe's models and real print plates go to static/m/, which the public Worker serves only to signed-in people
// (20 Dec 2026; list in b19/members-files.mjs). Everything else stays in static/ as before.
const {MEMBERS_ONLY}=await import(pathToFileURL(path.join(root,'b19/members-files.mjs')).href);
fs.mkdirSync(path.join(dir,'m'));
const hash=data=>createHash('sha256').update(data).digest('hex').slice(0,16);
const write=(n,data,ext,members=false)=>{const f='static/'+(members?'m/':'')+n+'-'+hash(data)+'.'+ext;fs.writeFileSync(path.join(out,f),data);return f};
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),models={},files={};
await MeshoptSimplifier.ready;
// SPEED (20 Dec 2026, speed-looks, Claude). Every packed model is meshopt-compressed (EXT_meshopt_compression),
// LOSSLESS: every number is stored exactly (positions, normals, UVs, colors), triangles keep their order, nothing is
// reordered, rounded, merged or deduplicated (about 25% smaller than before). Orchestrator 3 relayed Anthony,
// 20 Dec 2026 (summary): he would rather wait longer to load than see wrong shapes; showing the products properly is
// very important. An earlier try also reordered triangles and rounded normals to 10 bits (39% smaller); the shapes
// were the same, but a few models whose faces sit exactly on top of each other drew a different face on top, so it was
// dropped. Each result is read back and must keep the same nodes (names, transforms to 1e-7), meshes, primitives,
// index counts, attribute names and material names, or the build stops (tests/shape-gate.mjs in the speed-looks folder
// checks every triangle). Client decoder: vendor/libs/meshopt_decoder.mjs (meshoptimizer 1.3, MIT) in mobile-assets.mjs.
await MeshoptEncoder.ready;await MeshoptDecoder.ready;
const mio=new MeshoptIO().registerExtensions(MESHOPT_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
// The glTF writer stores 0.9999999999999999 as 1 and a 5e-17 rotation as 0, with or without meshopt: compare to 1e-7.
const round7=v=>v.map(x=>Math.round(x*1e7)/1e7+0).join();
const shape=doc=>doc.getRoot().listNodes().map(n=>[n.getName(),round7(n.getTranslation()),round7(n.getRotation()),round7(n.getScale()),
  (n.getMesh()?.listPrimitives()??[]).map(p=>[p.getMode(),p.getIndices()?.getCount()??p.getAttribute('POSITION')?.getCount(),p.listSemantics().sort().join(),p.getMaterial()?.getName()].join(':')).join(';')].join('|')).join('\n');
async function squeeze(doc,label){
  const before=shape(doc);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const bin=await mio.writeBinary(doc);
  if(shape(await mio.readBinary(bin))!==before)throw Error('meshopt changed the structure of '+label);
  return bin;
}
// GRABOID LITE. 21 Dec 2026 (speed-looks, Codex review item 5): the Graboid kit, rehearsal/assets/graboid-keyed-exact.glb
// (1,044,168 triangles for a 16 cm kit), gets fewer triangles before squeeze. SWEATSHOP orchestrator 4 relayed the request,
// 21 Dec 2026 (summary): keep the stand-ins in the overview and shrink the full models. Anthony, 20 Dec 2026 (summary,
// relayed): quality before speed; products must be shown properly; wrong shapes are never OK. So only Frame and Sculpture
// are simplified (meshoptimizer 1.3; kept vertices keep their exact positions; nothing moves), Felt and Backing stay as
// they are. The simplifier also weighs the original shading normals (normalWeight), because a geometry-only pass stayed
// within 0.05 mm but showed flat facets on the frame scrollwork and smoothed the sculpture's skin wrinkles when pinched in;
// the vertices listed below are locked where it still strayed, so the shape stays within 0.05 mm everywhere. Measured
// against the original at the size assembly.mjs shows (every original vertex, 4 points per kept triangle and
// 2 x 400,000 random surface points, nearest surface both ways): Frame max 0.0494 mm
// (99.9% within 0.0356 mm), Sculpture max 0.0489 mm (99.9% within 0.0346 mm).
// The bounding boxes are unchanged (assembly.mjs sizes each part from them). 1,044,168 -> 574,310 triangles;
// packed (meshopt + gzip) 6,252,003 -> 3,435,407 bytes. Renders of the inspect views (390x844 at 3x, also pinched in to 0.14 m)
// match the original: screenshots/graboid/ in 2026-12-21_claude_sweatshop-detail-levels; tools/graboid/ there remakes
// and re-measures this plan. Phones only download the kit when the assembly or Graboid parts are opened (shop.mjs
// readyForParts), so it is one shrunk model, not a low/detail pair. If the source file changes, the build stops.
const GRABOID_LITE={"source":"fc24275abbf39df627dfea60e49e25c7f6296570b1ea8b7361a941bbb34b22a6","meshes":{"Frame":{"error":0.00003,"normalWeight":0.5,"triangles":354490,"indices":"ae1576d8d479034f","locks":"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"},"Sculpture":{"error":0.00003,"normalWeight":1,"triangles":196818,"indices":"bbd5cc446d5b6571","locks":"H4sIAAAAAAACE+2av0vDQBTH75LanuKPbCr+6IGLY8BFpOD5HziIOIl/QkEHh6onOoiTq5PuDnZ00qiDgq7iIlpE/AEOTlpBi2mMMW1tTE1Sr+n7QEOSu14uL9979+4lCP3AmZzoQoBoUDABAIRtVDPiXIHHcxU3qjWCU6kNGNY3HaL2biq8ho+M4qFew/p57nFR8XNx/YsDWZHRFJH86gAPVlflCpqX55ZiLhtp1aU5m1C/DpOxqFy159PtvYkR9/7yHGkb5v6VAOKcaXAp4nHTUEr6EWEvboRhhzJyLEj4q/ujdpgzAIHmb1QwIfD5fkc/c7gDJjNRk/ktRt0ku4cm0nIN3sKmWnjYZqliMQ4BNhA4vO869kfpmm5rEAcciAJ1RsMuOcVgBuB/IZkWMAIAAEAY/LnHcmcidWXL9xSsS2sNGUwQcrT6vv0VUAAQZp6mhU+L8JIzF0co6vbfzOfeKNZeJj5WUpp8iIKm/gOGjNfBk7dN2iK2PyWvdLATY4TQHqNNbkttEwW9tdmqUh/Vnr5HzeYZx2Q6Lf/pR0T2cUSwu4ILDYLivEF57vO5Kp8fSHDdbxwvoEtblTWwUgX2tFSvbPf4tOimr8O+eRIpVeHE4OK7mQwrOwz7f2khd9Pq4WbyaQ0pMrRuczDMcoScfkcU+/bgQqoTKfZWJxABACBgCG0ULwsb0rwwB7l9oW1978eosN2U8iGs8iZo74zoRLUCFgAAAgZ3VvVyM1lsX5P8lZXs6suvr7K0geIz5VZfCf2XLFmdBjS9qYSnUFHuacHxYh8a2y/QXz0AAA=="}}};
function graboidLite(doc,src){
  if(createHash('sha256').update(src).digest('hex')!==GRABOID_LITE.source)throw Error('graboid-keyed-exact.glb changed: measure it again before simplifying (GRABOID LITE in pack.mjs)');
  for(const node of doc.getRoot().listNodes()){
    const plan=GRABOID_LITE.meshes[node.getName()];if(!plan)continue; // Felt and Backing stay exactly as they are
    const prim=node.getMesh().listPrimitives()[0],old=prim.getIndices(),pos=prim.getAttribute('POSITION').getArray();
    const bits=gunzipSync(Buffer.from(plan.locks,'base64')),lock=new Uint8Array(pos.length/3).map((_,i)=>bits[i>>3]>>(i&7)&1);
    const idx=Uint32Array.from(old.getArray()),w=plan.normalWeight; // the simplifier also keeps the original shading normals, weight w
    const [kept]=MeshoptSimplifier.simplifyWithAttributes(idx,pos,3,normalsF32(pos,idx),3,[w,w,w],lock,0,plan.error,['ErrorAbsolute']);
    if(kept.length/3!==plan.triangles||hash(kept)!==plan.indices)throw Error('Graboid '+node.getName()+' did not simplify to the measured result');
    prim.setIndices(old.clone().setArray(kept));old.dispose();compactPrimitive(prim);
  }
}
// three.js computeVertexNormals() for an indexed mesh (area-weighted face normals, summed, normalized), as Float32.
function normalsF32(pos,idx){const n=new Float64Array(pos.length);
  for(let t=0;t<idx.length;t+=3){const a=idx[t]*3,b=idx[t+1]*3,c=idx[t+2]*3;
    const ux=pos[c]-pos[b],uy=pos[c+1]-pos[b+1],uz=pos[c+2]-pos[b+2],vx=pos[a]-pos[b],vy=pos[a+1]-pos[b+1],vz=pos[a+2]-pos[b+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;n[a]+=x;n[a+1]+=y;n[a+2]+=z;n[b]+=x;n[b+1]+=y;n[b+2]+=z;n[c]+=x;n[c+1]+=y;n[c+2]+=z}
  for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l}return Float32Array.from(n)}
// Lossless replay layout "SWR2" (simulation.mjs unshuffleReplay decodes it): 'SWR2', stride, value count (uint32 LE),
// then per column the differences from the row before (uint32, wrapping) in 4 byte planes; gzip -9. Checked
// bit-for-bit before it is written; kept only when smaller.
function replay(raw,label){
  const stride=10,a=new Uint32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)),n=a.length/stride;
  if(!Number.isInteger(n))throw Error('Replay '+label+' is not whole rows');
  const enc=new Uint8Array(12+a.length*4),view=new DataView(enc.buffer);
  enc.set([0x53,0x57,0x52,0x32]);view.setUint32(4,stride,true);view.setUint32(8,a.length,true);
  let o=12;
  for(let c=0;c<stride;c++){
    const col=new Uint32Array(n);for(let i=0;i<n;i++)col[i]=(a[i*stride+c]-(i?a[(i-1)*stride+c]:0))>>>0;
    const b=new Uint8Array(col.buffer);for(let k=0;k<4;k++)for(let i=0;i<n;i++)enc[o++]=b[i*4+k];
  }
  const back=new Uint32Array(a.length);o=12;
  for(let c=0;c<stride;c++){let v=0;for(let i=0;i<n;i++){v=(v+(enc[o+i]|enc[o+n+i]<<8|enc[o+2*n+i]<<16|enc[o+3*n+i]<<24))>>>0;back[i*stride+c]=v}o+=4*n}
  if(!Buffer.from(back.buffer).equals(Buffer.from(a.buffer)))throw Error('Replay '+label+' did not decode exactly');
  return gzipSync(enc,{level:9});
}
// Replace a packed static file with new bytes, in the same static folder, under its new content hash.
function rewrite(old,data,ext){
  const f=path.posix.join(path.posix.dirname(old),path.posix.basename(old).replace(/-[0-9a-f]{16}\.[a-z0-9]+$/,'')+'-'+hash(data)+'.'+ext);
  fs.rmSync(path.join(out,old));fs.writeFileSync(path.join(out,f),data);return f;
}
for(const f of fs.readdirSync(root,{recursive:true}).sort()){
 if(/^(thumbs|logos|images|job\/packing-assets|wyze|orca-assets|assets\/art)\/[^/]+\.(webp|png|svg|css|json)$/.test(f)&&!f.includes('graboid-keyhole')){
    files[f]=write(path.basename(f).split('.')[0],fs.readFileSync(path.join(root,f)),f.split('.').at(-1),MEMBERS_ONLY.test(f));continue
 }
 if(!f.endsWith('.glb')||f.includes('gabe-jobs/'))continue;
 const src=fs.readFileSync(path.join(root,f)),name=path.basename(f,'.glb');
 const wall=/^(wall-models|white-wall-models|corner-shelves|logos|rehearsal\/assets\/M)/.test(f);
 const paint=f.includes('paint_area');
 let packed=src;
 { // SPEED: every model now goes through glTF-Transform, so every model gets meshopt (squeeze below)
   const doc=await io.readBinary(src);
   if(f==='exterior/building_exterior.glb'){
     // Same four permanently hidden groups as exterior/shop-mount.mjs. Keep originals for fallback.
     for(const n of doc.getRoot().listNodes())if(['ext_wall_right','ext_corner_boards_right','exterior_doors_and_windows','ext_roof'].includes(n.getName()))n.dispose();
     await doc.transform(prune(),textureCompress({encoder:sharp,targetFormat:'webp',quality:86,resize:[512,512]}));
   }
   if(wall){
     await doc.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:f.includes('corner')?.18:.055,error:.012}));
   }
   if(paint){
     const label=doc.getRoot().listMaterials().find(m=>m.getName()==='label')?.getBaseColorTexture();
     if(label?.getSize()[0]!==2048)throw Error('Check paint label atlas');
     const atlas=sharp(label.getImage());
     files['assets/paint-area/can-labels.webp']=write('can-labels',await atlas.clone().webp({quality:90}).toBuffer(),'webp');
     label.setImage(await atlas.resize(512,512).png().toBuffer()).setMimeType('image/png');
   }
   if(paint)await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',quality:84,resize:[1024,1024]}));
   if(f==='rehearsal/assets/graboid-keyed-exact.glb')graboidLite(doc,src); // GRABOID LITE (21 Dec 2026)
   packed=await squeeze(doc,f);
 }
 const zip=b=>gzipSync(b,{level:7});
 const small=zip(packed);
 const members=MEMBERS_ONLY.test(f);
 models[f]=[write(name,small,'bin',members)];
 if(wall)models[f].push(write(name+'-detail',zip(src),'bin',members));
 console.log(f,src.length,small.length);
}
// SPEED post-steps (20 Dec 2026): full-detail wall models get meshopt too; PNGs become lossless WebP (same pixels)
// when smaller; saved print replays get the lossless SWR2 layout. Each keeps its static folder.
for(const [f,item] of Object.entries(models))if(item[1])
  item[1]=rewrite(item[1],gzipSync(await squeeze(await io.readBinary(fs.readFileSync(path.join(root,f))),f+' detail'),{level:7}),'bin');
for(const [f,file] of Object.entries(files))if(f.endsWith('.png')&&file.endsWith('.png')){
  const png=fs.readFileSync(path.join(out,file)),webp=await sharp(png).webp({lossless:true,effort:6}).toBuffer();
  if(webp.length<png.length)files[f]=rewrite(file,webp,'webp');
}
for(const f of fs.readdirSync(root,{recursive:true}).sort())if(/^(jobs|real-jobs|batch-jobs|practice-jobs)\/[^/]+\.f32\.gz$/.test(f)){
  const src=fs.readFileSync(path.join(root,f)),small=replay(gunzipSync(src),f);
  if(small.length<src.length)fs.writeFileSync(path.join(out,f),small);
  console.log(f,src.length,Math.min(small.length,src.length));
}
// HOME ROOM (21 Dec 2026, Claude gabe-home-print-room, home-signin kit): Gabe's home print room is signed-in only.
// Orchestrator 3 relaying Anthony, 21 Dec 2026 (summary): the home room is behind the sign-in each person already has in
// their app. home/home-room.mjs and what it imports (the room's layout, printers and words) become one file in static/m/;
// the public bundle only loads it at run time, signed in (home/site.mjs). three.js and printers.mjs are not packed into
// it: it reads the app's own from globalThis.__b19Shared, so the room is drawn with the app's one three.js.
let roomFile=null;
if(fs.existsSync(path.join(root,'home/home-room.mjs'))){
  const room=await build({absWorkingDir:root,entryPoints:['home/home-room.mjs'],bundle:true,format:'esm',write:false,minify:true,target:'es2022',legalComments:'none',metafile:true,
   plugins:[{name:'home-room',setup(b){
     b.onResolve({filter:/^three(\/|$)/},a=>a.path==='three'?{path:'THREE',namespace:'app'}:{errors:[{text:'home room: '+a.path+' would be a second three.js'}]});
     b.onResolve({filter:/\/printers\.mjs$/},()=>({path:'printers',namespace:'app'}));
     b.onLoad({filter:/.*/,namespace:'app'},a=>({contents:a.path==='THREE'?'module.exports=globalThis.__b19Shared.THREE':'module.exports=globalThis.__b19Shared',loader:'js'}));
     b.onLoad({filter:/\.mjs$/},a=>{const f=path.relative(root,a.path);return {contents:read(f).replaceAll('import.meta.url','new URL('+JSON.stringify('../../'+f)+',import.meta.url).href'),loader:'js'}});
   }}]});
  const other=Object.keys(room.metafile.inputs).filter(f=>!/^(home\/|app:)/.test(f));
  if(other.length)throw Error('home room file would also hold '+other.join(', '));
  roomFile=write('home-room',room.outputFiles[0].contents,'mjs',true);
  console.log('home room (signed-in only):',roomFile,room.outputFiles[0].contents.length);
}
// MEMBER DOOR (21 Dec 2026, Claude, member-tailscale kit; orchestrator 4, ~3:30 AM, relaying Maya, Gabe's AI: the app
// should read the door directly). Signed-in members of the public app read Gabe's printer door over Tailscale when their
// device reaches it. Its address goes into one file in static/m/ (served only to signed-in people), written from the
// printer-door.mjs named by MEMBER_DOOR_SRC (build-packed-editions.sh passes Gabe's copy, which stays out of the pack
// input). Only DOOR_BASE, the printer list (name, family, model, site) and SITE_FIXES are written. Without
// MEMBER_DOOR_SRC (the employee pack) door-link.mjs's members' import becomes an empty module: no address anywhere.
let memberDoorFile=null,memberDoorHost='';
if(process.env.MEMBER_DOOR_SRC){
  const d=await import(pathToFileURL(path.resolve(process.env.MEMBER_DOOR_SRC)).href);
  const base=String(d.DOOR_BASE||'');
  if(!/^https:\/\/[^\/'"\s]+\/[^'"\s]*$/.test(base))throw Error('MEMBER_DOOR_SRC has no https DOOR_BASE');
  memberDoorHost=new URL(base).host;
  const keep=p=>Object.fromEntries(['name','family','model','site'].filter(k=>typeof p?.[k]==='string').map(k=>[k,p[k]]));
  const fixes=d.SITE_FIXES&&typeof d.SITE_FIXES==='object'?Object.fromEntries(Object.entries(d.SITE_FIXES).filter(([,v])=>typeof v==='string')):{};
  memberDoorFile=write('member-door','export const DOOR_BASE='+JSON.stringify(base)+';\nexport const DOOR_PRINTERS='+JSON.stringify((d.DOOR_PRINTERS||[]).map(keep).filter(p=>p.name))+
    ';\nexport const SITE_FIXES='+JSON.stringify(fixes)+';\n','mjs',true);
  console.log('member door (signed-in only):',memberDoorFile);
}
fs.rmSync(path.join(out,'b19/member-door.mjs'),{force:true});   // the dev-server stub: packed apps load static/m/ instead
const cssList=['workflow','mobile','device','titan-status','orca-device','tv-remote'];
const css=write('shop',cssList.map(f=>read(f+'.css')).join('\n'),'css');
const bundle=await build({absWorkingDir:root,entryPoints:['mobile.mjs'],bundle:true,format:'esm',write:false,minify:true,target:'es2022',legalComments:'inline',metafile:true,
 plugins:[{name:'shop',setup(b){
   b.onResolve({filter:/^three$/},()=>({path:path.join(root,'vendor/three.module.js')}));
   b.onResolve({filter:/^three\/addons\//},a=>({path:path.join(root,'vendor',a.path.slice(13))}));
   b.onResolve({filter:/\/edition\.mjs$/},()=>({path:'../b19/edition.mjs',external:true}));
   b.onResolve({filter:/\/live-adapter\.mjs$/},()=>({path:'../b19/live-adapter.mjs',external:true}));
   // Gabe's printer door address (20 Dec 2026): a Gabe-only file, loaded at run time, never bundled.
   b.onResolve({filter:/\/printer-door\.mjs$/},()=>({path:'../b19/printer-door.mjs',external:true}));
   // Members' door (21 Dec 2026, MEMBER DOOR above): door-link.mjs loads it from static/m/ at run time, signed in only.
   b.onResolve({filter:/\/member-door\.mjs$/},()=>memberDoorFile?{path:'./m/'+path.basename(memberDoorFile),external:true}:{path:'member-door',namespace:'no-door'});
   b.onLoad({filter:/.*/,namespace:'no-door'},()=>({contents:'export const DOOR_BASE="";export const DOOR_PRINTERS=[];export const SITE_FIXES={};',loader:'js'}));
   // Home room (21 Dec 2026): home/site.mjs loads the signed-in-only room file from static/m/ at run time (HOME ROOM above).
   b.onResolve({filter:/^\.\/home-room\.mjs$/},a=>path.relative(root,a.importer)===path.join('home','site.mjs')
     ?(roomFile?{path:'./m/'+path.basename(roomFile),external:true}:{errors:[{text:'home/home-room.mjs was not packed on its own'}]}):undefined);
   b.onLoad({filter:/\.mjs$/},a=>{
     const f=path.relative(root,a.path);
     let contents=read(f).replaceAll('import.meta.url','new URL('+JSON.stringify('../'+f)+',import.meta.url).href');
     // The measured seven clearOfShell offsets are all zero for this exact revision.
     // Changing any of the three sources restores the per-device geometry probe.
     if(f==='b19/screens.mjs'&&hash(read('printers.mjs')+read('machines.mjs')+read(f))==='73c288dd26ecff37')
       contents=contents.replace('/*CHECKED_SCREENS*/false','true');
     if(f==='shop.mjs')contents=contents.replace("fetch('./shell.json')","Promise.resolve({ok:true,json:()=>("+read('shell.json')+")})");
     if(f==='mobile.mjs')contents=contents.replaceAll(/import\(('.*?')\+\(attempt\?'\?retry='\+attempt:''\)\)/g,'import($1)');
     if(f==='mobile-assets.mjs')contents=contents.replace('/*MODELS*/{}',JSON.stringify(models)).replace('/*FILES*/{}',JSON.stringify(files));
     return {contents,loader:'js'}
   });
 }}]});
// Home room (21 Dec 2026): none of the room's own files may end up in the public bundle.
const PUBLIC_HOME=['home/site.mjs','home/home-switch.mjs','home/home-models.mjs','home/bambu-enclosed.mjs'];
const leaked=Object.keys(bundle.metafile.inputs).filter(f=>f.startsWith('home/')&&!PUBLIC_HOME.includes(f));
if(leaked.length)throw Error('public bundle holds the home room: '+leaked.join(', '));
// Members' door (21 Dec 2026): the door's address is never in the public bundle.
if(memberDoorHost&&bundle.outputFiles[0].text.includes(memberDoorHost))throw Error('public bundle holds the printer door address');
const mod=write('shop',bundle.outputFiles[0].contents,'mjs');
let html=read('index.html').replace(/<link rel="stylesheet"[^>]*>/g,'').replace('<title>', '<link rel="stylesheet" href="./'+css+'">\n<link rel="modulepreload" href="./'+mod+'">\n<title>')
 .replace('<script src="./b19/asset-map.js"></script>','').replace("import('./mobile.mjs')","import('./"+mod+"')").replaceAll('./images/order-shop.webp','./'+files['images/order-shop.webp']);
fs.writeFileSync(path.join(out,'index.html'),html);
// List of the members-only packed files, next to (not inside) the output, for the gate test.
fs.writeFileSync(out+'.members.txt',fs.readdirSync(path.join(dir,'m')).sort().map(n=>'static/m/'+n).join('\n')+'\n');
const names=fs.readdirSync(dir).filter(n=>n!=='m').sort(); // static/m/ (members-only) never enters the shared app cache
fs.writeFileSync(path.join(out,'app-sw.js'),read('app-sw.js').replace('BUILD_VERSION',hash(names.join('|'))).replace('/*PUBLIC_FILES*/[]',JSON.stringify(names)));
fs.writeFileSync(path.join(out,'_headers'),'/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/app-sw.js\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n');
