import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
const types={js:'text/javascript',mjs:'text/javascript',css:'text/css',html:'text/html',json:'application/json',webmanifest:'application/manifest+json',webp:'image/webp',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',glb:'model/gltf-binary'};
export async function serve(dir,port,slow=true){
 const files=new Map(),queue=[];
 const run={bytes:0,count:0,missing:[],mode:'auth',fails:0};
 const timer=setInterval(()=>{
  let left=15000;
  while(queue.length&&left>0){
   const q=queue.shift();if(q.res.destroyed)continue;
   const size=Math.min(left,q.buf.length-q.i,5000);
   q.res.write(q.buf.subarray(q.i,q.i+size));q.i+=size;left-=size;run.bytes+=size;
   if(q.i===q.buf.length)q.res.end();else queue.push(q);
  }
 },10);
 const srv=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost'),p=decodeURIComponent(url.pathname).slice(1)||'index.html';
  if(p.startsWith('cam/')||p.startsWith('api/')){
   res.setHeader('Cache-Control','no-store');
   if(p==='api/orders'){res.writeHead(401);return res.end()}
   if(p==='cam/login'){res.writeHead(302,{Location:'/#skyview'});return res.end()}
   if(p.startsWith('cam/')&&run.mode==='auth'){res.writeHead(302,{Location:'/login'});return res.end()}
   res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(p==='api/ask-gabe'?{answer:'Test answer. '+('One two three four five six. '.repeat(42))+'End of answer.'}:{ok:false,streaming:false}));
  }
  if(p.includes('..')||req.method!=='GET'||!fs.statSync(path.join(dir,p),{throwIfNoEntry:false})?.isFile()){run.missing.push(p);res.writeHead(404);return res.end()}
  if(run.fails&&p.includes('paint_area')){run.fails--;return res.destroy()}
  const ext=p.split('.').at(-1),zip=/^(js|mjs|css|html|json|webmanifest|svg)$/.test(ext);
  if(!files.has(p)){const b=fs.readFileSync(path.join(dir,p));files.set(p,zip?gzipSync(b):b)}
  const buf=files.get(p);run.count++;
  const headers={'Content-Type':types[ext]||'application/octet-stream','Cache-Control':p.startsWith('static/')?'public, max-age=31536000, immutable':'no-cache','Content-Length':buf.length,'Content-Security-Policy':"connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:"};
  if(zip)headers['Content-Encoding']='gzip';
  setTimeout(()=>{if(res.destroyed)return;res.writeHead(200,headers);
   if(slow)queue.push({res,buf,i:0});else {run.bytes+=buf.length;res.end(buf)}
  },slow?75:0);
 });
 await new Promise(resolve=>srv.listen(port,'127.0.0.1',resolve));
 return Object.assign(run,{close(){clearInterval(timer);srv.close();srv.closeAllConnections()}});
}
