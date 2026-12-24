// Local test of a packed SWEATSHOP edition (or read-only capture of the live public site).
// node shoot.mjs local <site dir> <chromium|webkit> <w> <h> <dpr> <shots dir>
// node shoot.mjs live  <url>      chromium          <w> <h> <dpr> <shots dir>
// Local: static server on 127.0.0.1 only, no Worker (so /cam/* and /api/* are 404, as expected).
// Every request to another host is blocked and logged.
import {chromium, webkit, devices} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import sharp from 'sharp';

const [mode, target, engine, W, H, DPR, shotsDir] = process.argv.slice(2);
const width = +W, height = +H, dpr = +DPR;
fs.mkdirSync(shotsDir, {recursive: true});
const label = (mode === 'live' ? 'live' : `${engine}-${width}x${height}`) + (process.env.TAG || '');
const types = {js:'text/javascript',mjs:'text/javascript',css:'text/css',html:'text/html; charset=utf-8',json:'application/json',webmanifest:'application/manifest+json',webp:'image/webp',png:'image/png',jpg:'image/jpeg',svg:'image/svg+xml',glb:'model/gltf-binary',gz:'application/octet-stream',bin:'application/octet-stream'};

let server, base, serverBytes = 0;
if (mode === 'local') {
  const root = path.resolve(target), cache = new Map();
  server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname).slice(1) || 'index.html';
    const file = path.join(root, p);
    if (p.includes('..') || !file.startsWith(root) || !fs.statSync(file, {throwIfNoEntry: false})?.isFile()) { res.writeHead(404); return res.end(); }
    const ext = p.split('.').pop(), zip = /^(js|mjs|css|html|json|webmanifest|svg)$/.test(ext);
    if (!cache.has(p)) { const b = fs.readFileSync(file); cache.set(p, zip ? gzipSync(b) : b); }
    const buf = cache.get(p);
    const headers = {'Content-Type': types[ext] || 'application/octet-stream', 'Content-Length': buf.length,
      'Cache-Control': p.startsWith('static/') ? 'public, max-age=31536000, immutable' : 'no-cache'};
    if (zip) headers['Content-Encoding'] = 'gzip';
    serverBytes += buf.length;
    res.writeHead(200, headers); res.end(buf);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
} else base = target;
const origin = new URL(base).origin;

const browser = engine === 'webkit' ? await webkit.launch() : await chromium.launch({channel: 'chrome', args: ['--use-angle=metal']});
const preset = devices[engine === 'webkit' ? 'iPhone 14' : 'Pixel 5'];
const ctx = await browser.newContext({...preset, viewport: {width, height}, screen: {width, height}, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, serviceWorkers: 'block'});
const out = {label, engine, width, height, dpr, base, consoleErrors: [], pageErrors: [], failed: [], expectedWorkerOnly: [], blockedOtherHosts: [], tabs: {}};
await ctx.route('**/*', route => {
  const u = route.request().url();
  if (u.startsWith('data:') || u.startsWith('blob:') || u.startsWith(origin)) return route.continue();
  out.blockedOtherHosts.push(u.slice(0, 140)); return route.abort('blockedbyclient');
});
const page = await ctx.newPage();
if (process.env.THROTTLE && engine !== 'webkit') { // "kbps,rttMs" e.g. 20000,40 (Chrome only)
  const [kbps, rtt] = process.env.THROTTLE.split(',').map(Number); const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: rtt, downloadThroughput: kbps * 125, uploadThroughput: kbps * 125 / 4});
}
page.setDefaultTimeout(30000);
let bytes = 0, requests = 0; const pending = new Set();
const workerOnly = u => { const p = new URL(u).pathname; return /^\/(cam|api|orders-live\/api|ask-gabe\/api)(\/|$)/.test(p) || p === '/login'; };
page.on('console', m => { if (m.type() === 'error') out.consoleErrors.push(m.text().slice(0, 300)); });
page.on('pageerror', e => out.pageErrors.push(String(e.message).slice(0, 300)));
page.on('request', r => { pending.add(r); });
page.on('requestfinished', async r => { pending.delete(r); requests++; try { const s = await r.sizes(); bytes += s.responseBodySize + s.responseHeadersSize; } catch {} });
page.on('requestfailed', r => { pending.delete(r); const u = r.url(); if (!u.startsWith(origin)) return; (workerOnly(u) ? out.expectedWorkerOnly : out.failed).push(`FAILED ${r.failure()?.errorText} ${u.replace(origin, '')}`); });
page.on('response', r => { const u = r.url(); if (r.status() >= 400 && u.startsWith(origin)) (workerOnly(u) ? out.expectedWorkerOnly : out.failed).push(`HTTP ${r.status()} ${u.replace(origin, '')}`); });
const quiet = async (ms = 1500, max = 25000) => { const end = Date.now() + max; let since = Date.now();
  while (Date.now() < end) { await page.waitForTimeout(250); if (pending.size) since = Date.now(); else if (Date.now() - since >= ms) return true; } return false; };

async function canvasStats() {
  const box = await page.locator('#viewport').boundingBox().catch(() => null);
  const shot = await page.screenshot();
  if (!box || box.height < 20) return {visible: false};
  const meta = await sharp(shot).metadata(), s = meta.width / width;
  const left = Math.max(0, Math.round(box.x * s)), top = Math.max(0, Math.round(box.y * s));
  const w = Math.min(meta.width - left, Math.round(box.width * s)), h = Math.min(meta.height - top, Math.round(box.height * s));
  const st = await sharp(shot).extract({left, top, width: w, height: h}).stats();
  const mean = st.channels.slice(0, 3).map(c => +c.mean.toFixed(1)), sd = st.channels.slice(0, 3).map(c => +c.stdev.toFixed(1));
  return {visible: true, box: [box.x, box.y, box.width, box.height].map(Math.round), mean, sd, blank: Math.max(...sd) < 6};
}
async function layout() {
  return page.evaluate(() => {
    const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); };
    const nav = document.getElementById('workflow'), dock = document.getElementById('dock');
    return {screen: window.__sweatshopMobile?.status?.().screen, nav: r(nav), dock: r(dock), dockScroll: dock ? [dock.clientHeight, dock.scrollHeight, dock.scrollWidth] : null,
      bodyOverflowX: document.documentElement.scrollWidth > innerWidth, current: nav?.querySelector('[aria-current="true"]')?.innerText,
      printers: document.querySelectorAll('.console-printer').length, startup: document.getElementById('startup')?.hidden === false ? document.getElementById('startup').textContent : null};
  });
}
async function snap(name) {
  const file = path.join(shotsDir, `${label}-${name}.png`);
  const stats = await canvasStats(); await page.screenshot({path: file});
  const lay = await layout();
  out.tabs[name] = {file, canvas: stats, ...lay};
  return out.tabs[name];
}
const tab = async id => { await page.locator(`#workflow [data-action="open:${id}"]`).tap(); };
try {
  const t0 = Date.now();
  await page.goto(base, {waitUntil: 'domcontentloaded', timeout: 60000});
  out.domContentLoadedMs = Date.now() - t0;
  await page.waitForFunction(() => performance.getEntriesByName('shop-first-frame').length > 0 || document.querySelector('[data-model-ready="true"]'), null, {timeout: 120000, polling: 100});
  out.firstRenderWallMs = Date.now() - t0;
  out.firstRender = await page.evaluate(() => ({mark: performance.getEntriesByName('shop-first-frame')[0]?.startTime ?? null, modelReady: !!document.querySelector('[data-model-ready="true"]')}));
  out.bytesAtFirstRender = bytes; out.requestsAtFirstRender = requests;
  do { out.settledQuiet = await quiet(3000, 90000); } while (Date.now() - t0 < 15000 && out.settledQuiet);
  out.settledMs = Date.now() - t0; out.bytesSettled = bytes; out.requestsSettled = requests;
  out.serverBytesSettled = serverBytes || undefined;
  await page.waitForTimeout(1000);
  await snap('workshop');
  await tab('orders'); await page.waitForTimeout(2500); const ord = await snap('orders');
  ord.ordersText = (await page.locator('#dock').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 260);
  await tab('printers'); await page.locator('.console-printer').nth(6).waitFor({timeout: mode === 'live' ? 6000 : 30000}).catch(e => { if (mode !== 'live') throw e; }); await page.waitForTimeout(1500);
  const pr = await snap('printers');
  pr.order = await page.locator('.console-printer').evaluateAll(a => a.map(e => e.dataset.action.split(':')[1]));
  await tab('cameras'); await page.waitForTimeout(3500); const cam = await snap('cameras');
  cam.tiles = await page.evaluate(() => [...(document.getElementById('shopCams')?.shadowRoot?.querySelectorAll('.tile') || [])].map(t => { const b = t.getBoundingClientRect(); return {rect: [b.x, b.y, b.width, b.height].map(Math.round), text: t.innerText.replace(/\s+/g, ' ').slice(0, 140)}; }));
  if ((mode === 'local' && process.env.NOPRINTERS !== '1') || process.env.PRINTERS === '1') {
    for (const id of ['vampire', 'werewolf', 'bones', 'hawk', 'titan-1', 'titan-2', 'godzilla-2']) {
      await tab('printers'); await page.locator('.console-printer').nth(6).waitFor({timeout: 30000}); await page.waitForTimeout(500);
      await page.locator(`[data-action="printer:${id}"]`).tap(); await page.waitForTimeout(2000);
      const r = await snap('printer-' + id);
      r.text = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160);
    }
    await tab('printers'); await page.locator('.console-printer').nth(6).waitFor({timeout: 30000});
    out.returnedToSeven = await page.locator('.console-printer').count();
  }
  await quiet(1500, 15000);
  out.bytesTotal = bytes; out.requestsTotal = requests; out.serverBytesTotal = serverBytes || undefined;
} catch (e) { out.fatal = String(e.message).slice(0, 500); await page.screenshot({path: path.join(shotsDir, `${label}-FATAL.png`)}).catch(() => {}); }
finally { await browser.close(); server?.close(); }
fs.writeFileSync(path.join(shotsDir, `${label}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify({label, fatal: out.fatal, firstRenderWallMs: out.firstRenderWallMs, mark: out.firstRender?.mark, bytesSettled: out.bytesSettled, bytesTotal: out.bytesTotal,
  pageErrors: out.pageErrors.length, consoleErrors: out.consoleErrors.length, failed: out.failed.length, blocked: out.blockedOtherHosts.length}));
