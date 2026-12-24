import {chromium,webkit} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
const [dir,engine]=process.argv.slice(2);const root=path.resolve(dir);
const srv=http.createServer((q,s)=>{const p=decodeURIComponent(new URL(q.url,'http://x').pathname).slice(1)||'index.html';const f=path.join(root,p);if(!fs.statSync(f,{throwIfNoEntry:false})?.isFile()){s.writeHead(404);return s.end()}const t={mjs:'text/javascript',js:'text/javascript',css:'text/css',html:'text/html',webp:'image/webp',png:'image/png',json:'application/json',svg:'image/svg+xml'}[p.split('.').pop()]||'application/octet-stream';s.writeHead(200,{'Content-Type':t});s.end(fs.readFileSync(f))});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));
const b=engine==='webkit'?await webkit.launch():await chromium.launch({channel:'chrome',args:['--use-angle=metal']});
const p=await b.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'});
const logs=[];p.on('console',m=>{if(/WebGL|GL_|overflow/i.test(m.text()))logs.push(m.type()+': '+m.text().slice(0,200))});
await p.addInitScript(()=>{window.__ov=[];const P=WebGL2RenderingContext.prototype,sizes=new WeakMap();
 const st=P.texStorage2D;P.texStorage2D=function(t,l,f,w,h){const tex=this.getParameter(this.TEXTURE_BINDING_2D);if(tex)sizes.set(tex,[w,h]);return st.apply(this,arguments)};
 const sub=P.texSubImage2D;P.texSubImage2D=function(t,lvl,x,y,...rest){const tex=this.getParameter(this.TEXTURE_BINDING_2D),sz=tex&&sizes.get(tex);const src=rest.find(a=>a&&typeof a==='object'&&('naturalWidth' in a||'width' in a));
  const w=src?(src.naturalWidth||src.width):rest[0],h=src?(src.naturalHeight||src.height):rest[1];
  if(lvl===0&&sz&&(w>sz[0]||h>sz[1]))window.__ov.push({storage:sz,upload:[w,h],src:src?.src||src?.constructor?.name});return sub.apply(this,arguments)}});
await p.route(/static\/shop-.*\.mjs$/,async r=>{const res=await r.fetch();let body=await res.text();const n=body.length;body=body.replace('for(let S of R)S.image=P,S.needsUpdate=!0;','for(let S of R)S.dispose(),S.image=P,S.needsUpdate=!0;');console.log('patched',n!==body.length);r.fulfill({response:res,body})});
await p.goto(`http://127.0.0.1:${srv.address().port}/`);await p.waitForFunction(()=>performance.getEntriesByName('shop-first-frame').length);await p.waitForTimeout(8000);
for(const id of ['printers','orders','shop'])await p.locator(`#workflow [data-action="open:${id}"]`).tap().then(()=>p.waitForTimeout(2500));
// Approach the paint area if there is a chip for it
const chip=p.locator('[data-paint="view"]');if(await chip.count())await chip.first().tap().then(()=>p.waitForTimeout(5000));
console.log(JSON.stringify(await p.evaluate(()=>window.__ov)),logs);await b.close();srv.close();
