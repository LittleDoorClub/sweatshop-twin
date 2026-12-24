import {chromium} from 'playwright';import {serve} from './server.mjs';
const s=await serve(process.argv[2],9488,false);const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try{const p=await b.newPage({viewport:{width:360,height:640},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});
await p.goto('http://127.0.0.1:9488/#orders');await p.waitForFunction(()=>performance.getEntriesByName('shop-first-frame').length);await p.waitForTimeout(2500);
console.log(JSON.stringify(await p.evaluate(()=>{const out=[];for(const el of document.querySelectorAll('#dock, #dock *')){if(el.scrollHeight>el.clientHeight+2&&getComputedStyle(el).overflowY!=='visible')out.push([el.id||el.className,el.clientHeight,el.scrollHeight,getComputedStyle(el).overflowY])}
 const items=[...document.querySelectorAll('#dock *')].filter(e=>/Tremors Fridge Magnet/.test(e.textContent)&&e.children.length===0).map(e=>{const r=e.getBoundingClientRect();return [e.tagName,Math.round(r.y),Math.round(r.height)]});
 const nav=document.getElementById('workflow').getBoundingClientRect();return {scrollers:out,tremors:items,navTop:nav.y}})));
await p.locator('#dock').evaluate(d=>{const s=[d,...d.querySelectorAll('*')].find(e=>e.scrollHeight>e.clientHeight+2&&/(auto|scroll)/.test(getComputedStyle(e).overflowY));if(s)s.scrollTop=9999});
await p.waitForTimeout(400);await p.screenshot({path:process.argv[3]});}finally{await b.close();s.close()}
