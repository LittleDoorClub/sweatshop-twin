import {chromium} from 'playwright'; import {serve} from './server.mjs';import fs from 'node:fs';import assert from 'node:assert/strict';
const [dir,mode]=process.argv.slice(2);
const srv=await serve(dir,9497,false);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try {
const p=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
await p.goto('http://127.0.0.1:9497/#printers');
await p.waitForFunction(()=>window.__b19Screens?.entries?.size===7);
await p.waitForTimeout(1100);
const data=await p.evaluate(()=>{
 const {THREE:T,renderer,scene}=__b19Screens.three;
 const fmt=v=>v.toArray().map(n=>+n.toFixed(4));const mounts=[];
 scene.updateMatrixWorld(true);
 scene.traverse(o=>{if(/^(Filament spool|Floor spool stand|Door-side floor holder|External spool holder|Window spool|Spare spool stand|Shelf spool|Wall shelf support|Overhead external reel cluster)$/.test(o.name)){
 const box=new T.Box3().setFromObject(o,true);mounts.push([o.name,fmt(o.getWorldPosition(new T.Vector3())),fmt(box.min),fmt(box.max)])}});
 const original=renderer.render.bind(renderer);
 window.snap=(eye,aim,fov,w=720,h=498)=>{
 const cam=new T.PerspectiveCamera(fov,w/h,.009,90);cam.position.fromArray(eye);cam.lookAt(...aim);const can=renderer.domElement;const size=renderer.getSize(new T.Vector2());
 renderer.setSize(w,h,false);original(scene,cam);const img=can.toDataURL();renderer.setSize(...size.toArray(),false);return img};
 return mounts;
});
console.log(JSON.stringify(data,null,0));
const shots={
 wall:[[4.52,2.13,-3.10],[4.43,2.14,-5.07],32],
 green:[[2.816,.52,-3.084],[2.72,.236,-4.04],36],
 door:[[4.63,.58,-4.74],[4.00,.285,-5.056],42],
 inside:[[4.36,.82,-4.435],[2.81,.706,-4.30],55],
 overhead:[[3.73,4.48,-4.31],[3.73,0,-4.32],44],
 rear:[[2.536,1.01,-3.362],[3.17,.714,-4.425],65],
};
const m=n=>data.filter(r=>r[0]===n);
assert.equal(m('Overhead external reel cluster').length,0);assert.equal(m('Spare spool stand').length,0);
const reels=m('Filament spool').filter(r=>r[1][1]<.3||r[1][1]===2.3||r[1][1]===2.302).concat(m('Shelf spool').filter(r=>r[1][1]<.3));assert.equal(reels.length,6);
for(const [i,r] of reels.entries()){
 assert(r[2][0]>2.48&&r[2][2]>(r[2][0]>3.8125&&r[3][0]<4.494&&r[3][1]<2.1216?-5.3037:-5.2217)&&r[2][1]>0&&r[3][1]<2.5435);
 for(const s of reels.slice(i+1))assert(r[2].some((v,k)=>r[3][k]<=s[2][k]||v>=s[3][k]));
}
for(const [key,args] of Object.entries(shots)){
 const url=await p.evaluate(args=>snap(...args),args);fs.writeFileSync(dir+'-'+key+'.png',Buffer.from(url.split(',')[1],'base64'))}
console.log('Wall and floor reel checks passed');
} finally {await browser.close();srv.close()}
