import {chromium,webkit,devices} from 'playwright';import fs from 'node:fs';import assert from 'node:assert/strict';import {serve} from './server.mjs';
const [dir,engine='chrome',flag='quick']=process.argv.slice(2);
const port=engine==='chrome'?9465:9466,srv=await serve(dir,port,false);
const b=engine==='chrome'?await chromium.launch({channel:'chrome',args:['--use-angle=metal']}):await webkit.launch();
const shots=dir+'-'+engine;fs.mkdirSync(shots,{recursive:true});
let errors=[];
try{for(const [width,height] of (flag==='quick'?[[390,844]]:[[390,844],[368,820],[360,640],[320,568]])){
const p=await b.newPage({...devices[engine==='chrome'?'Pixel 5':'iPhone 14'],viewport:{width,height},deviceScaleFactor:1,serviceWorkers:'block'});
p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});p.on('console',e=>{if(e.type()==='error')console.log('err',e.text().slice(0,100))});p.setDefaultTimeout(8500);
const q=s=>p.locator(s),tap=s=>q(s).tap(),screen=async s=>p.screenshot({path:shots+'/'+width+'-'+s+'.png'}),all=()=>q('.console-printer').nth(6).waitFor({timeout:17000}),tit='[data-action="printer:titan-2"]',tab='[data-action="open:printers"]';
await p.goto('http://127.0.0.1:'+port+'/#printers');await all();await p.waitForFunction(()=>window.__sweatshopPaintArea);await p.waitForTimeout(1400);
for(const l of ['c']){
 assert.equal(await q("#workshop").getAttribute("data-layout"),"c");await tap(tab);await all();await p.waitForTimeout(450);
 const metrics=await p.evaluate(()=>{const d=document.getElementById('dock');const imgs=[...d.querySelectorAll('.machine-icon')];const {camera,target}=__sweatshopMobile.status();return {logos:[...d.querySelectorAll(".machine-logo")].filter(i=>i.naturalWidth).length,icons:imgs.filter(i=>i.naturalWidth).length,dock:[d.clientHeight,d.scrollHeight,d.scrollWidth],target,scene:document.getElementById('viewport').clientHeight,rects:[...d.querySelectorAll('.console-printer')].map(el=>{const {x,y,width,height}=el.getBoundingClientRect();return [x,y,width,height]})}});
 assert.deepEqual(await q('.console-printer').evaluateAll(items=>items.map(el=>el.dataset.action.split(':')[1])),['vampire','werewolf','bones','hawk','titan-1','titan-2','godzilla-2']);
 console.log(width,l,JSON.stringify(metrics));await screen(l);
 if(flag!=='quick'){assert.equal(metrics.icons,7);assert.equal(metrics.logos,4);assert(metrics.dock[0]+1>=metrics.dock[1] && metrics.dock[2]<=width);assert(metrics.target[0]<5 && metrics.target[2]<-4)}
 await tap(tit);await q('#orcaClose').waitFor();await p.waitForTimeout(450);
 await screen('titan');
 const verifyCanvas=async()=>{const [v,c]=await Promise.all([q('#viewport').boundingBox(),q('#scene').boundingBox()]);assert(v.height>160&&v.width===width); for (let k of ['x','y','height','width']) assert(Math.abs(v[k]-c[k])<1,'clipped '+k); console.log('camera fitted',c.width,c.height)};
 await verifyCanvas(); await tap('[data-action="cameraAngle:high"]');await p.waitForTimeout(350);await verifyCanvas(); if(width===390)await screen('high');

 const verify=async()=>{const box=await q('#orcaClose').boundingBox(),nav=await q('#workflow').boundingBox();console.log('Titan',box,nav);assert(box.y>=0&&box.y<30&&box.x+box.width<=width&&box.x>width*.6);assert(nav.y+nav.height<=height+1&&nav.y+nav.height>height-3)};
 await verify();await p.evaluate(()=>document.querySelector('#workshop').scrollTop=2000);await p.waitForTimeout(150);if(width===390)await screen('scrolled');await verify();await tap('#orcaClose');await all();await tap(tit);await q('#orcaClose').waitFor();await tap(tab);await all();
 assert(await q('#orcaClose').isHidden());
}
await p.close()}
console.log('errors',errors,'missing',srv.missing);assert(!errors.length&&!srv.missing.length)
}finally{await b.close();srv.close()}
