import {chromium,devices} from 'playwright';
import fs from 'node:fs';import assert from 'node:assert/strict';
import {serve} from './server.mjs';const server=await serve(process.argv[2],9485,false);
const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try{
const page=await browser.newPage({...devices['iPhone 14'],viewport:{width:390,height:844},deviceScaleFactor:2,serviceWorkers:'block'});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const ids=['vampire','werewolf','bones','hawk','titan-1','godzilla-2'];
await page.goto('http://127.0.0.1:9485/index.html#printers');await page.waitForFunction(()=>window.__b19Screens?.entries.size===7);
const all=async()=>{await page.locator('.console-printer').nth(6).waitFor();await page.waitForTimeout(750)};
await all();await page.screenshot({path:'fleet.png'});const out=[];
for(const id of ids){
const target=page.locator('[data-action="printer:'+id+'"]');
const name=await target.locator('strong').innerText();
await target.tap();await page.waitForTimeout(1800);
const info=await page.evaluate(id=>{
 const {screen,printer}=window.__sweatshopMobile.status();
 const e=window.__b19Screens.entries.get(id);
 const corners=[[0,0],[1,1]].map(([u,v])=>window.__b19Screens.project(id,u,v));
 return {screen,printer,model:e.printer.machine.model,corners,tab:document.querySelector('#workflow [aria-current="page"]')?.innerText,visible:document.body.innerText.replace(/\s+/g,' ').slice(0,350)}
},id);
console.log(id,name,JSON.stringify(info));await page.screenshot({path:id+'.png'});
await page.locator('#workflow [data-action="open:printers"]').tap({timeout:3500});await all();
out.push({id,name,...info,returned:await page.locator('.console-printer').count()});
fs.writeFileSync('taps.json',JSON.stringify(out,null,2));
}
console.log(errors);assert(!errors.length);assert(out.every(o=>o.returned===7));
}finally{await browser.close();server.close()}
