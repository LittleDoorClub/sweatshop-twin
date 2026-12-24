// A1 Reprint: the Reprint button on the Bambu A1 touchscreens in the twin (21 Dec 2026, Claude a1-reprint kit).
// Why (orchestrator 4 relaying Anthony, 21 Dec 2026, who relays Gabe; summary): whoever cleared the failed plate can tap
// Reprint; the app says plainly that it is a real-life print; a wrong tap brings them right back to the screen, and one
// press reprints. Anthony, 19 Dec 2026: "Only Gabe should be controlling the printers from the app right now", so a real
// reprint goes out only from Gabe's own sign-in (canControl(), b19/control-gate.mjs); everyone else gets a test (dry run),
// and the printer door itself starts a real print only for Gabe's own Tailscale logins.
//
// Where it shows: b19/bambu-a-screen.mjs draws the button on A1 screens where the real A1 shows Reprint after a print (its
// "Printing Complete" page has a Reprint button: Bambu forum thread 119844, Dec 2024): on the printing page when the print
// finished or failed, and as a tile on the home page (finished, failed, or idle with a last job). Tapping it opens one sheet
// (this file); the tap itself sends nothing. Back, a tap outside the sheet, or Escape close it with nothing sent.
// What one press of the sheet's big button does:
//   live printer (Gabe's app, door connected): exactly one POST to the door's jobs route through door-send.mjs postJob,
//     plate_clear=true (the press is the bed-clear tick), dry_run=false only for Gabe. The file is the one this device
//     sent to that printer last (kept on this device after a real send, by the sentHooks in door-send.mjs). A job started
//     somewhere else (Maya, the Black Box, another phone) has no file here: the door has to reprint its own copy
//     (reprint_of, the kit's DOOR-PROMPT.md) once its GET jobs answer says reprint:true. Until then the button says
//     "Reprint needs the door's help" and sends nothing.
//   simulated printer (Anthony's practice app, and the practice copies in Gabe's app): the same sheet; the press starts the
//     same job again on the simulation (Anthony, 18 Dec 2026: his version simulates everything exactly like the real one).
// The app never sends by itself and never repeats a POST. The employee pack swaps this file for a stub that only shows a
// plain step and has no way to send (_tools/pack/employee/door-reprint.employee.mjs).
import {IS_GABE, EDITION} from '../b19/edition.mjs';
import {allowControl, canControl, controlReady, simulatedBy, simulatedWords} from '../b19/control-gate.mjs';
import {bus as realBus, topic as realTopic} from '../b19/uns.mjs';
import {doorLink, twinId, scrubText} from './door-link.mjs';
import {postJob, jobsInfo, rememberJob, plateTitle, sentHooks, pictureAge} from './door-send.mjs';

export const FIT = ['FINISH', 'FAILED', 'IDLE'];   // printer states that get a Reprint button (idle only with a last job)
// The employee app's words in place of the button (orchestrator 4, 21 Dec 2026: text only, nothing that can send).
export const STEP = "Clear the plate, then tap Reprint on the A1's own screen.";
const NAME_KEY = 'sweatshop-door-name';             // the name typed in the Send sheet (door-send.mjs)
const DB = 'sweatshop-door-reprint', STORE = 'kept';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const say = v => scrubText(typeof v === 'string' ? v : v && typeof v === 'object' ? String(v.message || v.reason || JSON.stringify(v)) : v == null ? '' : String(v)).slice(0, 160);
const timeOf = at => { try { return new Date(at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}); } catch { return ''; } };

// Job names: "Hawk_benchy.gcode.3mf", "Hawk benchy" and "hawk-benchy" are the same job.
export const normName = s => String(s ?? '').toLowerCase().replace(/\.gcode\.3mf$|\.3mf$|\.gcode$/, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
// Is the job the door reports the one whose file this device kept? When the door sends no job name, the kept file counts
// (the sheet then shows its file name and when this phone sent it).
export function sameJob(jobName, kept) {
  if (!kept) return false;
  const a = normName(jobName);
  if (!a) return true;
  const names = [kept.fileName, kept.jobName, kept.packageKey && plateTitle(kept.packageKey), kept.packageKey].map(normName).filter(b => b.length >= 3);
  return names.some(b => a === b || a.includes(b) || b.includes(a));
}

// The file kept per printer: IndexedDB in the browser (one record per twin printer id), memory elsewhere.
// The file goes in as plain bytes (ArrayBuffer), not a Blob: Safari can't keep a Blob in IndexedDB in a private window,
// and bytes work in every browser. Read back, the bytes become a Blob again for postJob.
export function memoryKeeper(start = []) {
  const m = new Map(start);
  return {all: async () => new Map(m), put: async (k, v) => { m.set(k, v); }, map: m};
}
export function fromStored(v) {
  if (!v || !v.fileBytes) return v;
  const {fileBytes, fileType, ...rest} = v;
  return {...rest, file: new Blob([fileBytes], {type: fileType || 'application/octet-stream'})};
}
export function idbKeeper(idb = globalThis.indexedDB) {
  if (!idb) return memoryKeeper();
  let opened = null;
  const open = () => opened ||= new Promise((ok, no) => {
    const r = idb.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
  const done = t => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
  return {
    async all() {
      const db = await open(), t = db.transaction(STORE, 'readonly'), out = new Map(), c = t.objectStore(STORE).openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { out.set(cur.key, fromStored(cur.value)); cur.continue(); } };
      await done(t); return out;
    },
    async put(k, v) {
      const rec = v?.file && typeof v.file.arrayBuffer === 'function'
        ? {...v, file: null, fileBytes: await v.file.arrayBuffer(), fileType: v.file.type || 'application/octet-stream'} : v;
      const db = await open(), t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(rec, k); await done(t);
    },
  };
}

// The words the sheet shows for an answer.
export function answerWords(res, {printer, job, dryRun}) {
  if (!res) return {tone: '', text: ''};
  if (res.kind === 'sim') return {tone: 'good', text: `✓ Reprinting ${job} on the simulated ${printer}.`};
  if (res.kind === 'watch') return {tone: 'bad', text: 'Watch only: Gabe controls the real printers. Nothing was sent.'};
  if (res.kind === 'simulated') return {tone: 'good', text: `✓ ${simulatedWords(res.by)}. ${printer} would reprint ${job}. Nothing was sent to the real printer.`};
  if (res.status === 403 && (res.kind === 'refused' || res.kind === 'error')) return {tone: 'bad', text: `The shop door refused: ${say(res.reason) || 'no reason given.'}`};
  if (res.kind === 'changed') return {tone: 'bad', text: `${printer} isn't finished right now${res.state ? ` (${String(res.state).toLowerCase()})` : ''}, so nothing was sent.`};
  if (res.kind === 'dry') return {tone: 'good', text: `✓ Test passed: the shop door would reprint ${job} on ${say(res.would_send_to) || printer}${res.estimate ? `, about ${say(res.estimate)}` : ''}. Nothing printed.`};
  if (res.kind === 'sent') return {tone: res.wasTest ? 'bad' : 'good', text: (res.wasTest ? 'The shop door treated this as a real print, not a test. ' : '') + `✓ Sent: ${say(res.printer) || printer} is reprinting ${job}. Watch it on the camera.`};
  if (res.kind === 'refused' || res.kind === 'error') return {tone: 'bad', text: `${dryRun ? 'Test' : 'Not sent'}: ${say(res.reason) || 'the shop door said no.'}`};
  if (res.kind === 'noanswer') return {tone: 'bad', text: dryRun ? 'No answer from the shop door. Check that Tailscale is on, then test again.'
    : `No answer from the shop door, so the app can't tell whether ${printer} started. Look at ${printer}'s camera before trying again.`};
  return {tone: 'bad', text: 'Something went wrong. Nothing was sent.'};
}

// The controller. Everything it talks to can be swapped for tests (tests/unit-reprint.mjs).
//   link: doorLink() in Gabe's app, null in the practice app (no door requests at all)
//   post / info: door-send.mjs postJob / jobsInfo; can: canControl (no note); allow: allowControl (note when watching only)
//   ui: {open(ctl)} shows the sheet; stepOnly: the employee edition (the plain step on a finished or failed A1, no sheet)
export function createReprint({bus = realBus, topic = realTopic, link = null, keeper = memoryKeeper(), post = postJob, info = jobsInfo,
  remember = rememberJob, can = canControl, allow = allowControl, ready = Promise.resolve(), requestedBy = gabe => (gabe ? 'Gabe' : 'Watch-only test'),
  ui = {open() {}}, now = () => Date.now(), stepOnly = false, gate = simulatedBy} = {}) {
  const printers = new Map();   // twin id -> {id, name, jobs, redraw}
  const kept = new Map();       // twin id -> the file this device sent to that printer last
  let support = null;           // the door's GET jobs said reprint:true (true) or not (false); null = not asked yet
  const redraw = id => { try { printers.get(id)?.redraw?.(); } catch { /* a screen that is gone */ } };
  const redrawAll = () => { for (const id of printers.keys()) redraw(id); };
  const loaded = Promise.resolve().then(() => keeper.all()).then(m => { for (const [k, v] of m) if (!kept.has(k)) kept.set(k, v); redrawAll(); }).catch(() => {});

  function offerFor(id) {
    const p = printers.get(id); if (!p) return null;
    const r = bus.get(topic.report(id)) || {}, st = r.gcode_state, ln = bus.get(topic.link(id));
    if (stepOnly) return st === 'FINISH' || st === 'FAILED' ? {kind: 'step', label: STEP} : null;
    if (!FIT.includes(st)) return null;
    const job = String(r.subtask_name || '');
    if (ln?.source === 'live') {
      const t = r.twin_live;
      if (!link || ln.connected !== true || !t || t.offline || t.stale) return null;   // the door isn't giving fresh status
      const k = kept.get(id), mine = sameJob(job, k);
      if (st === 'IDLE' && !job && !k) return null;   // idle with no last job: nothing to reprint
      const name = job || k?.jobName || (k?.fileName ? k.fileName.replace(/\.gcode\.3mf$|\.3mf$/i, '') : '') || 'the last print';
      if (mine && (k.file || k.packageKey)) return {kind: 'file', label: 'Reprint', job: name, file: k.fileName || plateTitle(k.packageKey), at: k.at || 0, plate: k.plate || 1};
      if (support === true) return {kind: 'door', label: 'Reprint', job: name, reprintOf: (mine && k.job_id) || 'last'};
      return {kind: 'help', label: "Reprint needs the door's help", job: name};
    }
    if (!job || job === 'Calibration') return null;
    const j = (p.jobs?.() || []).find(x => x.title === job);
    return j ? {kind: 'sim', label: 'Reprint', job, file: j.file || '', key: j.key} : null;
  }

  // The practice print: the same command the screen's own Print button sends, for the same job.
  const simPayload = (id, o) => ({print: {command: 'project_file', key: o.key, param: 'Metadata/plate_1.gcode', url: `file:///sdcard/${o.file}`,
    subtask_name: o.job, timelapse: false, bed_leveling: true, flow_cali: true, use_ams: Boolean(bus.get(topic.report(id))?.ams), sequence_id: String(now())}});

  function sheetFor(p, o) {
    const sim = o.kind === 'sim', gabe = can();
    // The one gate (b19/control-gate.mjs): Anthony's safety switch on: the same sheet, simulated, nothing sent.
    const simBy = sim ? '' : gate();
    const test = !sim && !gabe && !simBy;
    let busy = false, done = false;
    const ctl = {
      id: p.id, kind: simBy ? 'simulated' : o.kind, printer: p.name, job: o.job, test, sim: simBy,   // 'simulated': the sheet asks the door nothing
      title: `Reprint ${o.job} on ${p.name}?`,
      body: simBy ? `${simulatedWords(simBy)}. This reprint runs on the twin only: nothing reaches the real ${p.name}.`
        : sim ? `Practice print: this reprints ${o.job} on the simulated ${p.name}. Nothing reaches a real printer.`
        : gabe ? `This starts a REAL print on the real ${p.name} in the shop. Only tap Reprint if the bed is clear.`
        : `Reprint starts a REAL print on the real ${p.name}, and only Gabe can start a real print. Your button is a test: the shop door checks the reprint and nothing prints.`,
      file: o.kind === 'file' ? `File: ${o.file}${o.plate > 1 ? ` · plate ${o.plate}` : ''}${o.at ? ` · sent from this phone at ${timeOf(o.at)}` : ''}`
        : o.kind === 'door' ? 'File: the shop door reprints its own copy' : sim && o.file ? `File: ${o.file}` : '',
      goLabel: test ? 'Test reprint (no real print)' : simBy ? 'Reprint (simulated)' : 'Reprint',
      // How old the printer's camera picture is (live printers only; from the door link's regular status reads).
      age: () => sim || !link ? null : pictureAge(link.mode === 'live' ? link.statusOf?.(p.name) : null, now()),
      get busy() { return busy; }, get done() { return done; },
      // One press = one call = at most one POST. Never repeated by the app.
      async run() {
        if (busy || done) return null;
        const at = offerFor(p.id);   // the printer may have moved on since the sheet opened
        if (!at || at.kind !== o.kind) return {kind: 'changed', state: bus.get(topic.report(p.id))?.gcode_state || ''};
        if (sim) {
          if (!allow()) return {kind: 'watch'};
          bus.publish(topic.command(p.id), simPayload(p.id, at), {retain: false});
          done = true; return {kind: 'sim'};
        }
        const by = gate();   // read at the tap
        if (by) { if (!allow()) return {kind: 'watch'}; done = true; return {kind: 'simulated', by}; }
        const dryRun = !can();
        const job = {printer: p.name, plate: 1, plateClear: true, dryRun, requestedBy: requestedBy(!dryRun), jobName: at.job};
        if (o.kind === 'file') {
          const k = kept.get(p.id);
          if (!k || !(k.file || k.packageKey)) return {kind: 'changed', state: ''};
          job.plate = k.plate || 1;
          if (k.file) { job.file = k.file; job.fileName = k.fileName || 'plate.gcode.3mf'; } else job.packageKey = k.packageKey;
        } else job.reprintOf = at.reprintOf;
        busy = true;
        let res;
        try { res = await post(link, job); }
        catch { res = {kind: 'noanswer'}; }
        finally { busy = false; }
        if (!dryRun && (res.kind === 'sent' || res.kind === 'noanswer')) done = true;
        if (res.kind === 'sent') {
          try {
            remember({job_id: res.job_id, printer: res.printer || p.name, status: res.status || 'sent', progress: res.progress ?? 0, message: res.message || '',
              file: job.fileName || (job.packageKey ? plateTitle(job.packageKey) : at.job), requested_by: job.requestedBy, at: now(), updated: now()});
          } catch { /* the job card is extra */ }
          try { link?.check?.(); } catch { /* the next look shows it */ }
        }
        return res;
      },
      words: res => answerWords(res, {printer: p.name, job: o.job, dryRun: test}),
    };
    return ctl;
  }

  function helpSheet(p, o) {
    return {
      id: p.id, kind: 'help', printer: p.name, job: o.job, test: false,
      title: `Reprint ${o.job} on ${p.name}?`,
      body: `This phone doesn't have the file for ${o.job}: it was started from somewhere else (Maya, the Black Box or another phone). Reprint needs the door's help: the shop door has to reprint its own copy of the file.`,
      file: '', busy: false, done: false,
      // One GET of the door's jobs route, no POST: can the door reprint its own copy yet?
      async check() {
        let i;
        try { i = await info(link); } catch { i = {state: 'off'}; }
        if (i?.state === 'ready') { const was = support; support = i.reprint === true; if (support !== was) redrawAll(); }
        const at = offerFor(p.id);
        if (at && at.kind !== 'help') return {next: sheetFor(p, at)};
        return {tone: 'bad', text: i?.state === 'ready' ? "The shop door can't do that yet, so nothing was sent." : "The shop door didn't answer, so nothing was sent."};
      },
    };
  }

  async function tap(id) {
    const p = printers.get(id), o = offerFor(id);
    if (!p || !o || o.kind === 'step') return null;
    await ready;
    // With the safety switch on, a job started elsewhere gets the simulated sheet too (no GET of the door's jobs route).
    const ctl = o.kind === 'help' && !gate() ? helpSheet(p, o) : sheetFor(p, offerFor(id) || o);
    ui.open(ctl);
    return ctl;
  }

  // After every real send from this device (door-send.mjs sentHooks): keep that printer's file for Reprint.
  function onSent(job, res) {
    const id = twinId(res?.printer || job?.printer);
    if (!printers.has(id) || !res?.job_id) return;
    const prev = kept.get(id);
    const rec = job.reprintOf
      ? {...(prev || {printer: job.printer, fileName: '', file: null, packageKey: '', plate: job.plate || 1}), jobName: prev?.jobName || job.jobName || '', job_id: res.job_id, at: now()}
      : {printer: job.printer, job_id: res.job_id, jobName: '', fileName: job.fileName || job.file?.name || '', file: job.file || null, packageKey: job.packageKey || '', plate: job.plate || 1, at: now()};
    kept.set(id, rec);
    Promise.resolve().then(() => keeper.put(id, rec)).catch(() => { /* kept for this visit only */ });
    redraw(id);
  }

  return {
    add(p) { printers.set(p.id, p); redraw(p.id); return {offer: () => offerFor(p.id), tap: () => tap(p.id)}; },
    offerFor, tap, onSent, loaded,
    support: () => support,
    // For tests and the console: what each A1 offers now, and what this device keeps (no file contents).
    state: () => ({support, offers: Object.fromEntries([...printers.keys()].map(id => [id, offerFor(id)])),
      kept: Object.fromEntries([...kept].map(([k, v]) => [k, {fileName: v.fileName, jobName: v.jobName, job_id: v.job_id, plate: v.plate, hasFile: !!v.file, packageKey: v.packageKey || '', at: v.at}]))}),
  };
}

// ---- Browser: the sheet ---------------------------------------------------------------------------------------------
const CSS = `
#b19ReprintSheet{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;background:rgba(0,0,0,.55)}
#b19ReprintSheet .rp-card{width:min(100%,380px);max-height:100%;overflow:auto;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;padding:16px;border-radius:18px;
  background:#141617;border:1px solid #3a3f42;color:#e8ecec;font:15px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#b19ReprintSheet .rp-t{font-size:19px;line-height:1.25;font-weight:800;color:#fff}
#b19ReprintSheet p{margin:0}
#b19ReprintSheet .rp-real{color:#ffd48a}
#b19ReprintSheet .rp-f{font-size:13px;color:#b9c2c4;overflow-wrap:anywhere}
#b19ReprintSheet .rp-f:empty,#b19ReprintSheet .rp-a:empty,#b19ReprintSheet .rp-age:empty{display:none}
#b19ReprintSheet .rp-age{font-size:13px;color:#9ff0b4}#b19ReprintSheet .rp-age[data-age=stale],#b19ReprintSheet .rp-age[data-age=unknown]{color:#ffd48a}
#b19ReprintSheet .rp-a{padding:8px 10px;border-radius:10px;background:#1f2426}
#b19ReprintSheet .rp-a[data-tone=good]{color:#9ff0b4}#b19ReprintSheet .rp-a[data-tone=bad]{color:#ffb4a8}
#b19ReprintSheet button{appearance:none;width:100%;border-radius:14px;font:700 16px system-ui,-apple-system,sans-serif;padding:0 12px}
#b19ReprintSheet button[hidden]{display:none}
#b19ReprintSheet .rp-go{min-height:58px;border:0;background:#31cf50;color:#06210d;font-size:19px}
#b19ReprintSheet [data-test=true] .rp-go{background:transparent;border:2px solid #f2a531;color:#f5d08a;font-size:17px}
#b19ReprintSheet .rp-go:disabled{opacity:.45}
#b19ReprintSheet .rp-x{min-height:48px;border:1px solid #4a4f52;background:#22272a;color:#fff}`;

export function domUi(doc = document) {
  if (!doc.getElementById('b19ReprintCss')) { const s = doc.createElement('style'); s.id = 'b19ReprintCss'; s.textContent = CSS; doc.head.append(s); }
  let sheet = null, onKey = null;
  function close() { if (!sheet) return; sheet.remove(); sheet = null; doc.removeEventListener('keydown', onKey); }
  function open(ctl) {
    close();
    const s = sheet = doc.createElement('div');
    s.id = 'b19ReprintSheet'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', ctl.title);
    s.innerHTML = `<div class="rp-card" data-kind="${esc(ctl.kind)}" data-test="${ctl.test ? 'true' : 'false'}"><b class="rp-t">${esc(ctl.title)}</b>
      <p class="rp-b">${esc(ctl.body).replace('REAL', '<b class="rp-real">REAL</b>')}</p><p class="rp-f">${esc(ctl.file)}</p><p class="rp-age"></p>
      <p class="rp-a" role="status" aria-live="polite"></p>
      ${ctl.kind === 'help' ? '' : `<button type="button" class="rp-go">${esc(ctl.goLabel)}</button>`}<button type="button" class="rp-x">Back</button></div>`;
    doc.body.append(s);
    const go = s.querySelector('.rp-go'), x = s.querySelector('.rp-x'), out = s.querySelector('.rp-a'), ageEl = s.querySelector('.rp-age');
    // Picture age (orchestrator 4 relaying Gabe's door source, 21 Dec 2026): text only, refreshed while the sheet is open.
    const drawAge = () => { if (sheet !== s) return; const a = ctl.age?.(); ageEl.textContent = a?.text || ''; if (a) ageEl.dataset.age = a.state; setTimeout(drawAge, 5000); };
    drawAge();
    const sync = () => { if (go) { go.disabled = ctl.busy || ctl.done; go.hidden = ctl.done; } x.textContent = ctl.done ? 'Close' : 'Back'; };
    go?.addEventListener('click', async () => {
      if (ctl.busy || ctl.done) return;
      out.removeAttribute('data-tone');
      out.textContent = ctl.kind === 'sim' ? 'Starting the practice print…' : ctl.sim ? 'Simulating…' : ctl.test ? 'Testing with the shop door (nothing prints)…' : `Sending the reprint to ${ctl.printer}…`;
      const run = ctl.run(); sync();
      const res = await run;
      if (sheet !== s) return;   // closed meanwhile
      if (!res) { out.textContent = ''; sync(); return; }
      const w = ctl.words(res); out.dataset.tone = w.tone; out.textContent = w.text; sync();
    });
    x.addEventListener('click', close);
    s.addEventListener('click', e => { if (e.target === s && !ctl.busy) close(); });
    onKey = e => { if (e.key === 'Escape' && !ctl.busy) close(); };
    doc.addEventListener('keydown', onKey);
    sync();
    if (ctl.kind === 'help') {
      out.textContent = 'Checking with the shop door…';
      ctl.check().then(r => {
        if (sheet !== s) return;
        if (r.next) { open(r.next); return; }
        out.dataset.tone = r.tone; out.textContent = r.text;
      });
    }
    return s;
  }
  return {open, close};
}

// ---- Mount: one controller for every A1 screen (b19/bambu-a-screen.mjs calls reprintFor) -----------------------------
let shared = null;
function controller() {
  if (shared) return shared;
  const link = IS_GABE ? doorLink() : null;   // the practice app never asks a door anything
  const savedName = gabe => { let n = ''; try { n = localStorage.getItem(NAME_KEY) || ''; } catch { /* private mode */ } return n || (gabe ? 'Gabe' : 'Watch-only test'); };
  // The employee pack swaps this file for a stub; if this file ever ran in the employee edition, it would only show the step.
  shared = createReprint({link, keeper: link ? idbKeeper() : memoryKeeper(), ready: controlReady, requestedBy: savedName, ui: globalThis.document ? domUi() : undefined,
    stepOnly: EDITION === 'employee'});
  if (link) sentHooks.add(shared.onSent);
  globalThis.__b19Reprint = shared;   // for tests and the console
  return shared;
}
// p: {id, name, jobs, redraw} for one A1 screen -> {offer(), tap()}
export function reprintFor(p) { return controller().add(p); }
