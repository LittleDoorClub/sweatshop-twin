// Local stand-in for Cloudflare in front of the PUBLIC practice Worker, for testing the members-only lock.
// Runs the edition's real public-worker.mjs with the real run_worker_first list from its wrangler.jsonc:
//   matching addresses -> the Worker's fetch(); everything else -> the static files (with _headers), as Cloudflare does.
// Sign-in: a test key pair stands in for Cloudflare Access. GET /__test/token?email=..&aud=..&exp=..&bad=1 makes a
// signed token (127.0.0.1 only); the Worker checks it against /__issuer/cdn-cgi/access/certs exactly as it checks
// the real one. /cam* without a valid token gets the 302 to sign-in that the Access app gives on the live site.
// Nothing here talks to Cloudflare or any outside service.
// Run: node gate-serve.mjs <edition folder (has public-worker.mjs, wrangler.jsonc, workshop/)> <port> [extra allowed email]
import {createServer} from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';

const [edition, portText, extraEmail = 'tester@example.test'] = process.argv.slice(2);
const port = Number(portText);
const root = path.resolve(edition, 'workshop');
const config = JSON.parse(fs.readFileSync(path.join(edition, 'wrangler.jsonc'), 'utf8')
  .replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[\]}])/g, '$1'));
const rules = config.assets.run_worker_first;
// Same as workers-sdk rules-engine: escape everything but *, which matches anything; anchored; raw pathname.
const glob = rule => new RegExp('^' + rule.split('*').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
const include = rules.filter(r => !r.startsWith('!')).map(glob), exclude = rules.filter(r => r.startsWith('!')).map(r => glob(r.slice(1)));
const workerFirst = pathname => include.some(r => r.test(pathname)) && !exclude.some(r => r.test(pathname));

const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
const kid = 'test-' + crypto.randomBytes(4).toString('hex');
const jwk = {...publicKey.export({format: 'jwk'}), kid, alg: 'RS256', use: 'sig'};
const issuer = `http://127.0.0.1:${port}/__issuer`;
const watchEmail = 'watcher@example.test';
const env = {
  ...config.vars,
  ACCESS_ISSUER: issuer,
  ALLOWED_EMAILS: [config.vars.ALLOWED_EMAILS, extraEmail, watchEmail, 'other-owner@example.test'].join(','),
  SAFETY_EMAILS: extraEmail,
  ORCA_PERSONAL_EMAIL: extraEmail,
  ORCA_WORKSPACE_EMAILS: 'other-owner@example.test',
  ORCA_PERSONAL_DESKTOP: {fetch: async () => new Response('personal desktop')},
  ORCA_DESKTOP: {fetch: async () => new Response('other owner desktop')},
  DOOR:{fetch:async request=>{
    const path = new URL(request.url).pathname;
    if (path === '/print/status') return Response.json({rows:[{name:'Titan-2',state:'FINISH',
      nozzle_temper:28, bed_temper:31, cooling_fan_speed:0, light_on:false}]});
    return Response.json({rows:[]}, {status:404});
  }},
};
const b64 = buf => Buffer.from(buf).toString('base64url');
function token({email = extraEmail, aud = config.vars.ACCESS_AUDIENCE, exp = Math.floor(Date.now() / 1000) + 3600, bad = false} = {}) {
  const head = b64(JSON.stringify({alg: 'RS256', kid, typ: 'JWT'}));
  const body = b64(JSON.stringify({iss: issuer, aud: [aud], exp: Number(exp), iat: Math.floor(Date.now() / 1000), type: 'app', email}));
  let sig = crypto.sign('RSA-SHA256', Buffer.from(head + '.' + body), privateKey);
  if (bad) sig = Buffer.from(sig.map((b, i) => i === 10 ? b ^ 1 : b));
  return head + '.' + body + '.' + b64(sig);
}

const types = {'.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json', '.gz': 'application/gzip', '.bin': 'application/octet-stream', '.ttf': 'font/ttf'};
// _headers (path rules with * at the end), applied only to direct static responses, as on Cloudflare.
const headerRules = [];
{ let current = null;
  for (const line of fs.readFileSync(path.join(root, '_headers'), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) { current = {re: glob(line.trim()), headers: {}}; headerRules.push(current); }
    else if (current) { const i = line.indexOf(':'); current.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  } }
// Same as workers-sdk asset-worker decodePath: decode each part, join repeated slashes.
const decodePath = p => p.split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } }).join('/').replace(/\/+/g, '/');
function assetResponse(request, direct) {
  const url = new URL(request.url);
  let p = decodePath(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(root, p);
  let stat = null;
  if (file.startsWith(root + path.sep) && !p.split('/').some(s => s === '..' || s === '.')) { try { stat = fs.statSync(file); } catch {} }
  if (!stat?.isFile() || path.basename(file) === '_headers') return new Response('Not found', {status: 404});
  const headers = new Headers({'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Content-Length': String(stat.size)});
  if (direct) for (const rule of headerRules) if (rule.re.test(url.pathname)) for (const [k, v] of Object.entries(rule.headers)) headers.set(k, v);
  return new Response(request.method === 'HEAD' ? null : fs.readFileSync(file), {status: 200, headers});
}
env.ASSETS = {fetch: async request => assetResponse(request instanceof Request ? request : new Request(request), false)};
const worker = (await import(pathToFileURL(path.resolve(edition, 'public-worker.mjs')).href)).default;
const log = [];

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  try {
    if (url.pathname === '/__issuer/cdn-cgi/access/certs') return send(res, Response.json({keys: [jwk]}));
    if (url.pathname === '/__test/token') return send(res, new Response(token(Object.fromEntries(url.searchParams))));
    if (url.pathname === '/__test/log') return send(res, Response.json(log.splice(0)));
    if (url.pathname === '/__access-login') return send(res, new Response('<!doctype html><title>Sign in</title>Sign in (test stand-in for the Cloudflare Access page)', {headers: {'Content-Type': 'text/html'}}));
    const request = new Request(`http://127.0.0.1:${port}${req.url}`, {method: req.method, headers: req.headers});
    const raw = new URL(request.url).pathname;
    let response;
    if (workerFirst(raw)) {
      // The Access app on /cam answers first on the live site: signed out = 302 to its sign-in page.
      const signedIn = /(?:^|;\s*)CF_Authorization=/.test(req.headers.cookie ?? '');
      if ((raw === '/cam' || raw.startsWith('/cam/')) && !signedIn) response = new Response(null, {status: 302, headers: {Location: '/__access-login'}});
      else response = await worker.fetch(request, env, {waitUntil() {}, passThroughOnException() {}});
      log.push({path: raw, worker: true, status: response.status});
    } else {
      response = assetResponse(request, true);
      log.push({path: raw, worker: false, status: response.status});
    }
    return send(res, response);
  } catch (error) { res.writeHead(500).end(String(error?.stack ?? error)); }
}).listen(port, '127.0.0.1', () => console.log(`gate test server http://127.0.0.1:${port}/  (worker-first rules: ${rules.length})`));

async function send(res, response) {
  const headers = {}; response.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(response.status, headers);
  res.end(response.body ? Buffer.from(await response.arrayBuffer()) : undefined);
}
