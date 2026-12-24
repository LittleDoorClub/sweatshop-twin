import {chromium} from 'playwright';import {serve} from './server.mjs';
const [dir,out,fix]=process.argv.slice(2);const s=await serve(dir,9489,false);const b=await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
try{const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3,serviceWorkers:'block'});
if(fix)await p.route(/static\/shop-.*\.mjs$/,async r=>{const res=await r.fetch();r.fulfill({response:res,body:(await res.text()).replace('for(let S of R)S.image=P,S.needsUpdate=!0;','for(let S of R)S.dispose(),S.image=P,S.needsUpdate=!0;')})});
await p.goto('http://127.0.0.1:9489/');await p.waitForFunction(()=>window.__sweatshopPaintArea);await p.waitForTimeout(3000);
await p.locator('[data-paint="view"]').first().tap();await p.waitForTimeout(7000);await p.screenshot({path:out});}finally{await b.close();s.close()}
