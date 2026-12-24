import {createServer} from 'node:http';
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';

const root = new URL('./', import.meta.url);
const routes = JSON.parse(await readFile(new URL('routes.json', root), 'utf8'));
const redirects = new Map([['/','/review/'],['/device/','/workshop/#cameras'],['/live/','/workshop/#live']]);
const types = new Map(Object.entries({
  '.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg','.mp4':'video/mp4','.txt':'text/plain; charset=utf-8','.zip':'application/zip'
}));
const port = Number(process.env.SWEATSHOP_STAGE_PORT ?? 9054);
createServer((req,res)=>{
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405,{Allow:'GET, HEAD'}).end();
  const url = new URL(req.url,'http://127.0.0.1');
  if (url.searchParams.has('capture')) return res.writeHead(404).end();
  const redirect = redirects.get(url.pathname);
  if (redirect) return res.writeHead(302,{Location:redirect}).end();
  const route = Object.hasOwn(routes,url.pathname) ? routes[url.pathname] : undefined;
  if (!route) return res.writeHead(404).end();
  const type = types.get(extname(route.asset)) ?? 'application/octet-stream';
  const headers = {'Content-Type':type, 'Cache-Control':'private, no-store', 'Content-Length':route.bytes};
  let options;
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && type === 'video/mp4') {
    const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : route.bytes-1,route.bytes-1);
    if (start > end) return res.writeHead(416,{'Content-Range':'bytes */'+route.bytes}).end();
    headers['Accept-Ranges']='bytes';
    headers['Content-Range']='bytes '+start+'-'+end+'/'+route.bytes;
    headers['Content-Length']=end-start+1;
    options={start,end};
  }
  res.writeHead(options ? 206 : 200,headers);
  if (req.method === 'HEAD') return res.end();
  const file = createReadStream(new URL('assets'+route.asset,root),options);
  file.on('error',()=>res.destroy());
  file.pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('Private preview projection http://127.0.0.1:'+port));
