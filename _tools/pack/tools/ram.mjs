import http from 'node:http';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const job=fileURLToPath(new URL('../',import.meta.url)),root=process.env.SIM_DIR||path.join(job,'release');
const allow=new Set(fs.readFileSync(path.join(root,'RELEASE_FILES.txt'),'utf8').trim().split('\n').filter(n=>!n.startsWith('gabe-jobs/')&&!['b19/live-adapter.mjs','thumbs/graboid-keyhole-r2.png','app-sw.js'].includes(n)));
const frames=[0,1].map(i=>fs.readFileSync(path.join(process.env.SIM_DIR||path.join(job,'../2026-12-19_codex_sweatshop-option-a/results'),'frame'+i+'.jpg')));
const types={js:'text/javascript',mjs:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',webp:'image/webp',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',glb:'model/gltf-binary'};
const ram=new Map();
for(const n of allow){
 ram.set(n,fs.readFileSync(path.join(root,n)));
}
const port=Number(process.argv[2]||9436);
http.createServer((req,res)=>{
 const send=(code,body='',type='text/plain')=>{res.writeHead(code,{'Content-Type':type});res.end(body)};
 res.setHeader('Cache-Control','private, no-store');
 res.setHeader('Cross-Origin-Resource-Policy','same-origin');
 res.setHeader('Content-Security-Policy',"default-src 'self' blob: data: 'unsafe-inline';frame-ancestors 'self';object-src 'none';form-action 'none'");
 if(req.headers.host!=='127.0.0.1:'+port||req.method!=='GET'||(req.headers['sec-fetch-site']==='cross-site'&&req.headers['sec-fetch-mode']!=='navigate'))return send(403);
 const n=req.url.split('?')[0].slice(1)||'index.html';
 
 
 
 if(/^(twin\/)?cam\/(2\/)?status$/.test(n)){res.setHeader('X-Camera-Preview','1');return send(200,'{"ok":true,"streaming":true}',types.json)}
 if(/^(twin\/)?cam\/(2\/)?frame\.jpeg$/.test(n))return send(200,frames[Number(n.includes('/2/'))],'image/jpeg');
 if(n.startsWith('cam/')||n.startsWith('twin/cam/'))return send(204);
 if(n.startsWith('api/')||n.startsWith('twin/api/'))return send(401,'{}',types.json);
 if(!allow.has(n))return send(404);
 const reply=b=>send(200,n==='twin/index.html'?b.toString().replace("if('serviceWorker' in navigator","if(false && 'serviceWorker' in navigator"):b,types[n.split('.').pop()]||'application/octet-stream');
 if(ram.has(n))return reply(ram.get(n));
 fs.readFile(path.join(root,n),(err,b)=>err?send(503):reply(b));
}).listen(port,'127.0.0.1',()=>console.log('Preview http://127.0.0.1:'+port+'/'));
