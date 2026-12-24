// The twin through gate-serve.mjs (real public Worker), signed out and signed in, with Playwright: Chrome + WebKit,
// phone sizes and landscape. Adapted from test-packed.mjs (20 Dec 2026).
// Signed out: the page says members "no", every printer offers the practice plate and prints it, no request ever
//   asks for a members-only file (b19/members-files.mjs / static/m/), the Cameras switch and Slice tab work,
//   no page errors, console errors or failed requests.
// Signed in (valid test token in the CF_Authorization cookie): members "yes", every printer offers Gabe's real plates
//   and prints its first one, all real plates' replay files load, Gabe's models come from static/m/ (200), no errors.
// /cam/* is the live-camera route (not part of this change): its answers are listed apart, as in test-packed.mjs.
// Run: node test-members-browser.mjs <playwright index.mjs> <base URL> <shots dir> <edition workshop dir> <out|in> [WxH ...]
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [pw, base, shots, site, mode, ...views] = process.argv.slice(2);
const {chromium, webkit} = await import(pw);
const {MEMBERS_ONLY} = await import(pathToFileURL(path.join(site, 'b19/members-files.mjs')).href);
const plates = JSON.parse(fs.readFileSync(path.join(site, 'real-jobs/plates.json'), 'utf8'));
const practice = {key: 'practice-coasters-x4', folder: 'practice-jobs', title: 'Practice coasters', count: 4, file: 'Practice coasters x4.gcode'};
// Public link, signed in: Gabe-only plates stay out (b19/edition.mjs HAS_GABE_JOBS is false there).
// Titan-4 (20 Dec 2026): until plates.json has its own list it runs Titan-1's A2L plates, as real-plates.mjs does.
const EXPECT = Object.fromEntries(Object.entries({...plates, ...(!plates['titan-4'] && plates['titan-1'] ? {'titan-4': plates['titan-1']} : {})}).map(([id, list]) => [id, mode === 'in' ? list.filter(p => !p.gabeOnly) : [practice]]));
const membersPath = p => p.startsWith('/static/m/') || MEMBERS_ONLY.test(p.slice(1));
const token = mode === 'in' ? await (await fetch(base.replace(/\?.*$/, '') + '__test/token')).text() : null;
const url = base + (base.includes('?') ? '&' : '?') + 'members=check';
fs.mkdirSync(shots, {recursive: true});
const sizes = (views.length ? views : ['390x844', '360x640', '844x390']).map(v => v.split('x').map(Number));
const results = {};
for (const name of (process.env.BROWSERS ?? 'chrome webkit').split(' ')) {
  const browser = name === 'chrome' ? await chromium.launch({channel: 'chrome', args: ['--use-angle=metal']}) : await webkit.launch();
  for (const [w, h] of sizes) {
    const tag = `${mode}-${name}-${w}x${h}`;
    const r = results[tag] = {errors: [], failed: [], cam: [], members: null, membersRequests: [], membersLoaded: 0, printers: {}, cameras: null, slice: null, loads: null};
    const ctx = await browser.newContext({viewport: {width: w, height: h}, deviceScaleFactor: 2, isMobile: name === 'chrome', hasTouch: true, serviceWorkers: 'block',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'});
    if (token) await ctx.addCookies([{name: 'CF_Authorization', value: token, domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax'}]);
    const page = await ctx.newPage();
    page.on('pageerror', e => r.errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') r.errors.push('console: ' + m.text()); });
    page.on('request', q => { const p = new URL(q.url()).pathname; if (membersPath(p)) r.membersRequests.push(p); });
    page.on('response', res => {
      const p = new URL(res.url()).pathname;
      if (p.startsWith('/cam')) { r.cam.push(res.status() + ' ' + p); return; }
      if (res.status() >= 400) r.failed.push(res.status() + ' ' + p);
      else if (membersPath(p)) r.membersLoaded++;
    });
    page.on('requestfailed', q => { if (!/ERR_ABORTED|cancelled/i.test(q.failure()?.errorText ?? '')) r.failed.push('failed ' + q.url() + ' ' + q.failure()?.errorText); });
    try {
      await page.goto(url + '#printers');
      await page.waitForFunction(() => window.__b19Screens?.entries.size === 8, null, {timeout: 240000});
      await page.locator('.console-printer').nth(6).waitFor({timeout: 60000});
      await page.waitForTimeout(3000);
      r.members = await page.evaluate(() => document.documentElement.dataset.members);
      const lists = await page.evaluate(() => Object.fromEntries([...window.__b19Screens.entries].map(([id, e]) =>
        [id, e.printer.jobs().map(j => ({key: j.key, file: j.file, image: Boolean(j.image)}))])));
      await page.screenshot({path: `${shots}/${tag}-printers.png`});
      for (const [id, want] of Object.entries(EXPECT)) {
        const got = lists[id] ?? [];
        const screenOk = JSON.stringify(got.map(j => j.key)) === JSON.stringify(want.map(p => p.key));
        const filesOk = got.length === want.length && got.every((j, i) => j.file === want[i].file && j.image);
        await page.locator(`[data-action="printer:${id}"]`).first().tap(); await page.waitForTimeout(1500);
        await page.locator('[data-action="device:quick"]').tap({timeout: 8000}); await page.waitForTimeout(1200);
        const options = await page.locator('#savedJob option').allInnerTexts().catch(() => []);
        const optionsOk = options.length === want.length && options.every((o, i) => o === `${want[i].title} ×${want[i].count}`);
        const t0 = Date.now(); let detail = '';
        await page.locator('[data-action="print"]').first().tap({timeout: 8000});
        while (Date.now() - t0 < 90000) {
          detail = await page.locator(`[data-print-detail="${id}"]`).first().innerText().catch(() => '');
          if (/^([1-9]\d*)% · Layer/.test(detail)) break;
          await page.waitForTimeout(500);
        }
        if (id === 'godzilla-2' || id === 'hawk') await page.screenshot({path: `${shots}/${tag}-${id}.png`});
        r.printers[id] = {screenOk, filesOk, optionsOk, printed: /^([1-9]\d*)% · Layer/.test(detail), detail, keys: got.map(j => j.key)};
        const stop = page.locator('[data-action="cancelPrint"]');
        if (await stop.count()) await stop.first().tap().catch(() => {});
        await page.locator('#workflow [data-action="open:printers"]').tap({timeout: 5000});
        await page.locator('.console-printer').nth(6).waitFor({timeout: 30000}); await page.waitForTimeout(500);
      }
      // Slice: the deployed build has a Slice tab (#sliceSheet); stage now mounts OrcaSlicer's Prepare/Preview
      // inside the printer page instead (#orcaSlice, printer-cams-slicing session). Either one counts.
      if (await page.locator('#workflow .tab-slice').count()) {
        await page.locator('#workflow .tab-slice').tap({timeout: 8000}); await page.waitForTimeout(1500);
        r.slice = {open: await page.locator('#sliceSheet').isVisible()};
        await page.locator('#sliceSheet .ss-back').tap({timeout: 5000}).catch(() => {});
      } else r.slice = {open: await page.locator('#orcaSlice').count() > 0, orcaSlice: true};
      await page.locator('#workflow [data-action="open:cameras"]').tap({timeout: 8000}); await page.waitForTimeout(1500);
      const pill = await page.locator('#camSwitch').isVisible();
      const full = await page.evaluate(() => document.getElementById('workshop')?.hasAttribute('data-camera-full'));
      if (full) r.cameras = {fullScreen: true, pill};
      else {
        await page.locator('#camSwitch [data-cams="printers"]').tap({timeout: 8000}); await page.waitForTimeout(2000);
        r.cameras = {pill, printerTiles: await page.locator('#printerCams .pcam-tile').count()};
        await page.locator('#camSwitch [data-cams="shop"]').tap({timeout: 8000}).catch(() => {});
      }
      // The shop itself (walls, shelves, paint area): stand-ins signed out, Gabe's models signed in.
      await page.locator('#workflow [data-action="open:shop"]').tap({timeout: 5000}).catch(() => {});
      await page.waitForTimeout(4000);
      await page.screenshot({path: `${shots}/${tag}-shop.png`});
      if (mode === 'in') r.loads = await page.evaluate(async list => { const out = {};
        for (const p of list) { const u = new URL(`./${p.folder}/${p.key}`, location.href);
          // Read each body whole (an unread download keeps its connection busy).
          const [j, g] = await Promise.all([fetch(u + '.json'), fetch(u + '.f32.gz')]);
          const [jb, gb] = await Promise.all([j.arrayBuffer(), g.arrayBuffer()]);
          out[p.key] = j.ok && g.ok && jb.byteLength > 100 && gb.byteLength > 1000; } return out; }, Object.values(EXPECT).flat());
    } catch (e) { r.errors.push('test: ' + e.message.split('\n')[0]); }
    // Console lines that belong to /cam answers (set aside above) are set aside too, one per answer.
    let drop = r.cam.filter(c => !/^(200|302) /.test(c)).length;
    r.errors = r.errors.filter(e => !(drop > 0 && /Failed to load resource/.test(e) && drop--));
    const printersOk = Object.keys(r.printers).length === 8 && Object.values(r.printers).every(p => p.screenOk && p.filesOk && p.optionsOk && p.printed);
    const camsOk = r.cameras?.fullScreen ? !r.cameras.pill : r.cameras?.pill && r.cameras.printerTiles === 8;
    const gateOk = mode === 'out' ? r.members === 'no' && !r.membersRequests.length
      : r.members === 'yes' && r.membersLoaded > 0 && Object.values(r.loads ?? {}).length === new Set(Object.values(EXPECT).flat().map(p => p.key)).size && Object.values(r.loads).every(Boolean);
    r.pass = !r.errors.length && !r.failed.length && printersOk && camsOk && r.slice?.open && gateOk;
    console.log(tag, JSON.stringify({pass: r.pass, members: r.members, membersRequests: r.membersRequests.length, membersLoaded: r.membersLoaded,
      errors: r.errors.slice(0, 4), failed: r.failed.slice(0, 4), cam: [...new Set(r.cam.map(c => c.split(' ')[0]))], cameras: r.cameras, slice: r.slice?.open,
      printers: Object.fromEntries(Object.entries(r.printers).map(([k, v]) => [k, v.screenOk && v.filesOk && v.optionsOk && v.printed])),
      loads: r.loads && Object.values(r.loads).every(Boolean)}));
    await ctx.close();
  }
  await browser.close();
}
fs.writeFileSync(`${shots}/results-${mode}.json`, JSON.stringify(results, null, 2));
const ok = Object.values(results).every(r => r.pass);
console.log(ok ? 'ALL PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
