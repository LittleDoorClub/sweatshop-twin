// Test server for a packed edition folder: serves <folder> at /workshop/. 127.0.0.1 only, GET only.
// Run: node packed-serve.mjs <edition>/workshop [port, default 9188]
import {createServer} from 'node:http';
import {createReadStream, statSync} from 'node:fs';
import {extname, normalize, resolve} from 'node:path';
const root = resolve(process.argv[2]) + '/';
const port = Number(process.argv[3] ?? 9188);
const types = {'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp',
  '.jpg':'image/jpeg','.glb':'model/gltf-binary','.mp4':'video/mp4','.txt':'text/plain; charset=utf-8','.wasm':'application/wasm',
  '.webmanifest':'application/manifest+json','.gz':'application/gzip','.bin':'application/octet-stream'};
createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/') return res.writeHead(302, {Location:'/workshop/'}).end();
  if (!url.pathname.startsWith('/workshop/')) return res.writeHead(404).end();
  let path = decodeURIComponent(url.pathname.slice('/workshop/'.length));
  if (path === '' || path.endsWith('/')) path += 'index.html';
  const file = normalize(root + path);
  if (!file.startsWith(root)) return res.writeHead(403).end();
  let stat; try { stat = statSync(file); } catch { return res.writeHead(404).end(); }
  if (!stat.isFile()) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Type':types[extname(file)] ?? 'application/octet-stream', 'Cache-Control':'no-store', 'Content-Length':stat.size});
  return req.method === 'HEAD' ? res.end() : createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('Packed test http://127.0.0.1:' + port + '/workshop/'));
