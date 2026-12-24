// Checks the members-only lock file by file, through gate-serve.mjs (the real public Worker + real wrangler rules).
//  1. Every file of the practice edition, signed out: members-only ones 401, every other one 200.
//  2. The same files signed in (a valid test token): all 200.
//  3. The three lists agree: page (b19/members-files.mjs), Worker (MEMBERS_ONLY) and pack (static/m/ list).
//  4. Odd spellings of members-only addresses (%-encoding, //, ..) are still refused signed out.
//  5. /api/me answers {signedIn} with 200; bad, expired, wrong-audience and not-allowed tokens count as signed out.
//  6. No public file holds Gabe's real plate data (file names, fingerprints) and the stand-ins are plain boxes.
// Run: node test-members-gate.mjs <edition folder> <base URL> <pack members list (twin.members.txt)>
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [edition, base, membersList] = process.argv.slice(2);
const root = path.resolve(edition, 'workshop');
const {MEMBERS_ONLY: workerRule, assetPath} = await import(pathToFileURL(path.resolve(edition, 'public-worker.mjs')).href);
const {MEMBERS_ONLY: pageRule} = await import(pathToFileURL(path.join(root, 'b19/members-files.mjs')).href);
const files = fs.readdirSync(root, {recursive: true}).map(String).filter(f => fs.statSync(path.join(root, f)).isFile() && f !== '_headers').sort();
const packed = fs.readFileSync(membersList, 'utf8').trim().split('\n');
const token = async q => (await fetch(base + '__test/token' + (q ? '?' + q : ''))).text();
const good = await token('');
const get = (p, cookie, method = 'GET') => fetch(base + p.replace(/^\//, ''), {method, redirect: 'manual', headers: cookie ? {Cookie: 'CF_Authorization=' + cookie} : {}});
const problems = [];
const enc = f => f.split('/').map(encodeURIComponent).join('/');

// 3. lists agree
for (const f of files) {
  const worker = workerRule.test('/' + f), page = f.startsWith('static/m/') ? true : pageRule.test(f);
  if (worker !== page) problems.push(`list mismatch ${f}: worker ${worker} page ${page}`);
}
const staticM = files.filter(f => f.startsWith('static/m/'));
if (JSON.stringify(staticM) !== JSON.stringify(packed)) problems.push('static/m/ files differ from the pack list');
const gated = files.filter(f => workerRule.test('/' + f));

// 1 + 2. every file, signed out and signed in (HEAD, a few at a time)
let checked = 0;
async function each(list, fn, width = 16) { for (let i = 0; i < list.length; i += width) await Promise.all(list.slice(i, i + width).map(fn)); }
await each(files, async f => {
  const out = await get(enc(f), null, 'HEAD'), inn = await get(enc(f), good, 'HEAD');
  const want = f === 'index.html' ? 302 : gated.includes(f) ? 401 : 200;
  if (out.status !== want) problems.push(`signed out ${f}: ${out.status} (want ${want})`);
  if (inn.status !== 200) problems.push(`signed in ${f}: ${inn.status}`);
  if (gated.includes(f) && !/private/.test(inn.headers.get('cache-control') ?? '')) problems.push(`signed in ${f}: cache-control ${inn.headers.get('cache-control')}`);
  checked++;
});
// GET bodies for a few: signed-out body must be the small sign-in answer, signed-in body the real bytes.
for (const f of ['real-jobs/plates.json', 'real-jobs/g2-ribless-spine-lamp.f32.gz', packed[0], 'wall-models/wall-02.glb', 'logos/vampire.glb']) {
  if (!files.includes(f)) { problems.push('missing expected file ' + f); continue; }
  const out = await get(enc(f)), inn = await get(enc(f), good);
  const body = Buffer.from(await out.arrayBuffer()).toString();
  if (out.status !== 401 || body !== '{"signin":true}') problems.push(`GET signed out ${f}: ${out.status} ${body.slice(0, 40)}`);
  const bytes = Buffer.from(await inn.arrayBuffer());
  if (inn.status !== 200 || !bytes.equals(fs.readFileSync(path.join(root, f)))) problems.push(`GET signed in ${f}: ${inn.status}, bytes differ`);
}

// 4. odd spellings, signed out
const m0 = packed[0].slice('static/m/'.length);
const odd = ['/real%2Djobs/plates.json', '//real-jobs/plates.json', '/real-jobs//plates.json', '/real-jobs/%70lates.json',
  '/static%2Fm%2F' + m0, '/static/m//' + m0, '//static/m/' + m0, '/assets//graboid-solid-cozy-backing.glb', '/corner-shelves//corner_shelves.glb',
  '/thumbs/device-x%2F..%2Fmark-bones.webp', '/thumbs/%6Dark-bones.webp', '/logos%2Fvampire.glb', '/wall-models/wall-02%2Eglb',
  '/assets/paint-area//paint_area.glb', '/rehearsal//assets/M020.glb', '/thumbs//g2-ribless-spine-lamp.png'];
for (const p of odd) {
  const r = await get(p);
  if (r.status === 200) problems.push(`odd spelling served signed out: ${p}`);
}

// 5. /api/me and token checks
const me = async c => { const r = await get('/api/me', c); return [r.status, await r.text()]; };
const want = (label, [s, t], signedIn, canControl = false) => { if (s !== 200 || t !== JSON.stringify({signedIn, canControl, safety: canControl})) problems.push(`/api/me ${label}: ${s} ${t}`); };
want('signed out', await me(null), false);
want('owner', await me(good), true, true);
want('watcher', await me(await token('email=watcher@example.test')), true);
const entry = await get('/?start=shop');
const signIn = new URL(entry.headers.get('location') || '/', base);
if (entry.status !== 302 || signIn.pathname !== '/cam/login' || signIn.searchParams.get('view') !== 'shop') {
  problems.push('signed-out root did not start workshop sign-in');
}
const afterSignIn = await get(signIn.pathname + signIn.search, good);
if (afterSignIn.status !== 302 || afterSignIn.headers.get('location') !== '/?start=shop') {
  problems.push('workshop sign-in did not return directly to the workshop');
}
const shop = await get('/', good);
if (shop.status !== 200 || !shop.headers.get('cache-control')?.includes('private')) {
  problems.push('signed-in root did not serve the private workshop');
}
want('bad signature', await me(await token('bad=1')), false);
want('expired', await me(await token('exp=' + (Math.floor(Date.now() / 1000) - 60))), false);
want('wrong audience', await me(await token('aud=someone-else')), false);
want('email not allowed', await me(await token('email=stranger@example.test')), false);
if ((await get('/api/me', null, 'POST')).status !== 405) problems.push('/api/me POST not 405');
// Cozy Twin serves OrcaSlicer from its own origin, with the same Access account.
const desktopLookup = await get('/api/orca-workspace', good);
if (desktopLookup.status !== 200 || (await desktopLookup.json()).url !== new URL('/orca-desktop/', base).href) {
  problems.push('signed-in owner did not get the same-origin desktop URL');
}
const personalDesktop = await get('/orca-desktop/?workspace=gabe', good);
if (personalDesktop.status !== 200 || (await personalDesktop.text()) !== 'personal desktop') {
  problems.push('signed-in owner was not routed to the personal desktop');
}
const gabeDesktop = await get('/orca-desktop/', await token('email=other-owner@example.test'));
if (gabeDesktop.status !== 200 || (await gabeDesktop.text()) !== 'other owner desktop') {
  problems.push('the other approved owner was not routed to his own desktop');
}
for (const c of [null, await token('email=watcher@example.test'), await token('aud=wrong-app')]) {
  if ((await get('/api/orca-workspace', c)).status !== 403 ||
      (await get('/orca-desktop/', c)).status !== 404) {
    problems.push('an unapproved viewer got the Orca desktop');
  }
}
for (const [label, c] of [['bad', await token('bad=1')], ['expired', await token('exp=1')], ['not allowed', await token('email=stranger@example.test')]]) {
  const r = await get('/real-jobs/plates.json', c);
  if (r.status !== 401) problems.push(`plates.json with ${label} token: ${r.status}`);
}
const cam = await get('/cam/status');
if (cam.status !== 302) problems.push('/cam/status signed out: ' + cam.status);

const controllerFeed = await get('/door/print/status', good);
const viewerFeed = await get('/door/print/status', await token('email=watcher@example.test'));
if ((await get('/door/print/status')).status !== 401) problems.push('printer telemetry served signed out');
const controllerRow = (await controllerFeed.json()).rows?.[0];
const viewerRow = (await viewerFeed.json()).rows?.[0];
if (controllerFeed.status !== 200 || controllerRow?.nozzle_temper !== 28 ||
  controllerRow.cooling_fan_speed !== 0 || controllerRow.light_on !== false) {
  problems.push('Anthony’s authorized edition omitted physical settings');
}
if (viewerFeed.status !== 200 || viewerRow?.state !== 'FINISH' ||
  ['nozzle_temper','bed_temper','cooling_fan_speed','light_on'].some(key => Object.hasOwn(viewerRow, key))) {
  problems.push('watcher received owner settings or lost printer status');
}

// 6. no real plate data in public files; stand-ins are boxes
const plates = JSON.parse(fs.readFileSync(path.join(root, 'real-jobs/plates.json'), 'utf8'));
const secrets = [...new Set(Object.values(plates).flat().flatMap(p => [p.file, p.dataSHA256]))].filter(Boolean);
const publicText = files.filter(f => !gated.includes(f) && /\.(mjs|js|json|html|css|txt|md)$/.test(f));
for (const f of publicText) {
  const text = fs.readFileSync(path.join(root, f), 'utf8');
  for (const s of secrets) if (text.includes(s)) problems.push(`public ${f} holds "${s.slice(0, 40)}"`);
}
// Every stand-in mesh is a 24-corner box with no picture on it (paint_area: Gabe's three print meshes are).
const {NodeIO} = await import('@gltf-transform/core');
const io = new NodeIO();
const standins = files.filter(f => f.startsWith('standins/') && f.endsWith('.glb'));
for (const f of standins) {
  const doc = await io.read(path.join(root, f));
  const paint = f.endsWith('paint_area.glb');
  const prims = doc.getRoot().listMeshes().flatMap(m => m.listPrimitives()).filter(p => !paint || p.getMaterial()?.getName() === 'graboid');
  if (!prims.length || prims.some(p => p.getAttribute('POSITION').getCount() !== 24 || p.getAttribute('TEXCOORD_0'))) problems.push(`stand-in ${f}: not all boxes`);
  if (!paint && doc.getRoot().listTextures().length) problems.push(`stand-in ${f}: has pictures`);
  if (paint && prims.length !== 3) problems.push(`stand-in ${f}: ${prims.length} print meshes, want 3`);
}

console.log(JSON.stringify({files: files.length, gated: gated.length, staticM: staticM.length, checked, oddSpellings: odd.length, standins: standins.length,
  publicTextFiles: publicText.length, realPlateStrings: secrets.length, problems: problems.slice(0, 30), problemCount: problems.length}, null, 1));
console.log(problems.length ? 'FAIL' : 'ALL PASS');
process.exit(problems.length ? 1 : 0);
