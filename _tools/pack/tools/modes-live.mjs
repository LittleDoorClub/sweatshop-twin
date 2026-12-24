import {chromium} from 'playwright';
const b=await chromium.launch({channel:'chrome'}); const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
await p.goto('https://sweatshop-twin.littledoorclub.workers.dev/'); await p.waitForTimeout(7000);
console.log('tabs:', await p.locator('nav button, .tabs button, [role=tab]').allInnerTexts().catch(()=>[]));
await p.getByRole('button',{name:/^Printers/}).first().click(); await p.waitForTimeout(2500);
await p.getByText('Werewolf',{exact:true}).first().click(); await p.waitForTimeout(3500);
for (const n of ['Touchscreen','Quick Simulation','OrcaSlicer']) { const l=p.getByRole('button',{name:new RegExp(n)}); console.log(n, 'count', await l.count(), 'visible', await l.first().isVisible().catch(()=>false)); }
await p.screenshot({path:`${process.argv[2]}/live-werewolf.png`}); console.log('errors',JSON.stringify(errs)); await b.close();
