import {chromium,webkit} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import sharp from 'sharp';
const rows=JSON.parse(fs.readFileSync('taps.json'));const run=process.argv[2]||'chrome';
const b=run==='chrome'?await chromium.launch({channel:'chrome',args:['--use-angle=metal']}):await webkit.launch();
try{
 const p=await b.newPage({viewport:{width:1500,height:900},hasTouch:true,serviceWorkers:'block'});const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('response',r=>{if(r.status()>=400)console.log('HTTP',r.status(),r.url().split('/').pop().slice(0,75))});
 p.setDefaultTimeout(45000);await p.goto('http://127.0.0.1:9436/',{timeout:60000});
 const q=sel=>p.locator(sel);const f=p.frameLocator('iframe');const wait=async()=>p.waitForTimeout(350);
 await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
 for (const width of [1500,1100,390,320]){
 await p.setViewportSize({width,height:width===320?568:844});
 await wait();assert(await p.evaluate(()=>document.body.scrollWidth===innerWidth));
 if(run==='chrome'){await p.screenshot({path:'gallery'+width+'.png',fullPage:true});}
 await q('.photo').first().tap();await wait();assert.equal(await q('#title').innerText(),'Vampire');
 await q('#prev').tap();assert.equal(await q('#title').innerText(),'Godzilla-2');
 await q('#next').tap();await q('#close').tap();
 console.log(width,'gallery fit, enlarge, previous, next and close passed');
 }
 await p.setViewportSize({width:390,height:902});
 for(const [i,r] of rows.entries()){
 await q('.try').nth(i).tap();
 await f.locator('#workshop[data-screen="'+r.screen+'"]').waitFor();await p.waitForTimeout(1100);
 const screen=await f.locator('body').innerText();assert(screen.includes(r.name),screen.slice(0,80));
 if(i===0)await p.screenshot({path:run+'-open.png'});
 await f.locator('#workflow [data-action="open:printers"]').tap();await f.locator('.console-printer').nth(6).waitFor();await q('#close').tap();await q('dialog').waitFor({state:'hidden'});console.log(r.name,'verified and returned to seven');
 }
 await q('#all').tap();await f.locator('.console-printer').nth(6).waitFor();await q('#close').tap();console.log('All 7 printers OK',errors);assert(!errors.length)
}finally{await b.close()}
