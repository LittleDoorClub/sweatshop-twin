import {chromium,webkit} from 'playwright';
for (const [name,bt,opt] of [['chrome',chromium,{channel:'chrome'}],['webkit',webkit,{}]]) {
  const b=await bt.launch(opt); const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:name==='chrome',hasTouch:true});
  const p=await c.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{if(m.type()==='error'&&!/404/.test(m.text()))errs.push(m.text())});
  await p.goto('http://127.0.0.1:9471/'); await p.waitForTimeout(6000);
  await p.getByRole('button',{name:/^Printers/}).first().click(); await p.waitForTimeout(2500);
  await p.screenshot({path:`/private/tmp/claude-501/s/791676647029/scratchpad/pack/${name}-fleet.png`});
  await p.getByText('Vampire',{exact:true}).first().click(); await p.waitForTimeout(3500);
  await p.screenshot({path:`/private/tmp/claude-501/s/791676647029/scratchpad/pack/${name}-vampire.png`});
  const orca=p.getByRole('button',{name:/OrcaSlicer/}).first(); if(await orca.count()){await orca.click(); await p.waitForTimeout(2500);}
  await p.screenshot({path:`/private/tmp/claude-501/s/791676647029/scratchpad/pack/${name}-orca.png`});
  console.log(name,'errors',JSON.stringify(errs)); await b.close();
}
