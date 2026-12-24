// Gabe's packed copy is "watch only" for anyone but Gabe, so it can't print in a test. This checks what it can:
// every printer's touchscreen plate list = Gabe's-copy REAL_PLATES (incl. keyhole R2 on Hawk, Werewolf, Vampire),
// each plate's replay files load, and no page errors / failed requests (worker-only /cam/* routes set aside).
// Also set aside (20 Dec 2026, printer-cams-slicing, asked by camera-controller-v2 via orchestrator 3): when this test
// serves from a local address (127.0.0.1, localhost), Gabe's printer door refuses that origin by design, and the
// browser logs its cross-origin refusal of the door's JSON (printers, status) as console errors. Only those are set
// aside: errors that name or come from a *.ts.net/print/ address and read like a cross-origin refusal, plus WebKit's
// bare "Origin <this page> is not allowed by Access-Control-Allow-Origin" lines (they name no address), but no more of
// those than door requests that failed the same way. They are counted in the output as doorBlockedLocal. Any other
// error still fails the test.
// Run: node test-gabe-lists.mjs <playwright index.mjs> <base URL> <gabe real-plates.mjs> <screenshot dir>
import fs from 'node:fs';
const [pw, base, platesPath, shots] = process.argv.slice(2);
const {chromium, webkit} = await import(pw);
const {REAL_PLATES} = await import(platesPath);
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\//i.test(base);
const DOOR = /\.ts\.net\/print\//i, REFUSED = /CORS policy|Access-Control-Allow-Origin|access control checks|net::ERR_FAILED/i;
const doorBlocked = (text, url) => LOCAL && REFUSED.test(text) && (DOOR.test(text) || DOOR.test(url || ''));
fs.mkdirSync(shots, {recursive:true});
let ok = true;
for (const name of ['chrome', 'webkit']) {
  const b = name === 'chrome' ? await chromium.launch({channel:'chrome'}) : await webkit.launch();
  const page = await (await b.newContext({viewport:{width:390, height:844}, deviceScaleFactor:2, hasTouch:true, serviceWorkers:'block'})).newPage();
  const errors = [], failed = [], bare = []; let doorBlockedLocal = 0, doorRefusals = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() !== 'error') return; const t = m.text(), u = m.location()?.url || '';
    if (doorBlocked(t, u)) { doorBlockedLocal++; return; }
    if (LOCAL && !u && /^Origin \S+ is not allowed by Access-Control-Allow-Origin/i.test(t)) { bare.push(t); return; }   // matched to door refusals below
    errors.push(t); });
  page.on('requestfailed', r => { if (LOCAL && DOOR.test(r.url()) && /not allowed by Access-Control-Allow-Origin/i.test(r.failure()?.errorText || '')) doorRefusals++; });   // WebKit's wording
  page.on('response', r => r.status() >= 400 && failed.push(r.status() + ' ' + r.url()));
  console.log(name, 'loading'); await page.goto(base + '#printers');
  await page.waitForFunction(() => window.__b19Screens?.entries.size === 8, null, {timeout:240000});
  console.log(name, 'screens ready'); await page.waitForTimeout(4000);
  const lists = await page.evaluate(() => Object.fromEntries([...window.__b19Screens.entries].map(([id, e]) => [id, e.printer.jobs().map(j => j.key)])));
  const loads = await page.evaluate(async plates => { const out = {};
    for (const p of Object.values(plates).flat()) { const u = new URL(`./${p.folder}/${p.key}`, location.href);
      const [j, g] = await Promise.all([fetch(u + '.json', {method:'HEAD'}), fetch(u + '.f32.gz', {method:'HEAD'})]); out[p.key] = j.ok && g.ok; } return out; }, REAL_PLATES);
  await page.screenshot({path:`${shots}/${name}-gabe-printers.png`});
  const aside = Math.min(bare.length, doorRefusals); doorBlockedLocal += aside; errors.push(...bare.slice(aside));
  const workerOnly = failed.filter(f => /^404 .*\/cam\//.test(f)); let drop = workerOnly.length;
  const errs = errors.filter(e => !(drop > 0 && /Failed to load resource: the server responded with a status of 404/.test(e) && drop--));
  const fails = failed.filter(f => !workerOnly.includes(f));
  const listsOk = Object.entries(REAL_PLATES).every(([id, ps]) => JSON.stringify(lists[id]) === JSON.stringify(ps.map(p => p.key)));
  const pass = listsOk && Object.values(loads).every(Boolean) && !errs.length && !fails.length;
  ok &&= pass;
  console.log(name, JSON.stringify({pass, listsOk, hawk:lists.hawk, werewolf:lists.werewolf, vampire:lists.vampire, loadsOk:Object.values(loads).every(Boolean), errors:errs.slice(0, 4), failed:fails.slice(0, 4), workerOnly:workerOnly.length, doorBlockedLocal}));
  await b.close();
}
console.log(ok ? 'ALL PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
