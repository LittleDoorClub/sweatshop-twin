// Print requests from agents, in Gabe's edition only (20 Dec 2026, Claude, agent-print-tool side session).
// Anthony, 20 Dec 2026: "yes build the print a graboid frame thing." Gabe, 20 Dec 2026 (item 7): agents use "our app as the
// tool to figure it out". Agents (Maya, GABS, ChatGPT…) prepare a request through the sweatshop-print-agent Worker; it
// shows here. A real print starts only from a person's tap on Start print, after ticking "The bed is empty":
// one POST to the printer door per tap (door-send.mjs postJob), never by itself, never repeated by itself.
// Watchers (anyone but Gabe's own emails) see the list only. Practice and employee editions show nothing.
// Gabe's send rule, from his Atlas (relayed by orchestrator 3, 20 Dec 2026): a verified bed from a picture, a plate
// preview, and Gabe's word for that job. So each card shows the printer's live camera still, the chosen file's plate
// picture, and Start stays off until "The bed is empty" is ticked. A printer the door reports held gets no Start.
// Nothing here runs on a timer except reading: the camera still and the request list refresh; no send ever repeats.
import {IS_GABE} from '../b19/edition.mjs';
import {canControl, allowControl, controlReady, simulatedBy, simulatedWords} from '../b19/control-gate.mjs';
import {doorLink} from '../printer-cams/door-link.mjs';
import {jobsInfo, postJob, readGcode3mf, duration, rememberJob, plateTitle, printerHold, refusedWords} from '../printer-cams/door-send.mjs';

const POLL_MS = 30000, NAME_KEY = 'sweatshop-door-name';
const OPEN = new Set(['waiting_for_person', 'dry_run_passed', 'dry_run_refused', 'partly_started']);
const ST = {waiting_for_person: 'Waiting for a person', dry_run_passed: 'Test passed', dry_run_refused: 'Test refused', partly_started: 'Partly started', started: 'Started', dismissed: 'Dismissed'};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const api = (path, opt = {}) => fetch(`/api/print-requests${path}`, {credentials: 'same-origin', cache: 'no-store', headers: {Accept: 'application/json', ...(opt.body ? {'Content-Type': 'application/json'} : {})}, ...opt})
  .then(async r => ({status: r.status, j: await r.json().catch(() => null)}));

const CSS = `
#prReqPill{position:fixed;right:12px;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:58;appearance:none;border:0;border-radius:999px;
  padding:10px 14px;min-height:44px;background:#1f6fd1;color:#fff;font:700 14px/1 -apple-system,system-ui,sans-serif;box-shadow:0 6px 18px #0006}
#prReqPill[hidden]{display:none}
#prReqSheet{position:fixed;inset:0;z-index:80;display:flex;flex-direction:column;background:#11181a;color:#e9eef0;font:14px/1.35 -apple-system,system-ui,sans-serif;
  padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
#prReqSheet .pr-head{flex:none;display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #263235}
#prReqSheet .pr-head b{flex:1;font-size:17px}
#prReqSheet button{appearance:none;border:0;border-radius:12px;min-height:44px;padding:8px 12px;font:700 14px system-ui;background:#263235;color:#e9eef0}
#prReqSheet button.go{background:#1e9e57;color:#fff}
#prReqSheet button:disabled{opacity:.4}
#prReqSheet .pr-body{flex:1 1 0;min-height:0;overflow:auto;padding:10px 12px 24px;display:flex;flex-direction:column;gap:10px}
#prReqSheet .pr-req{background:#192225;border:1px solid #263235;border-radius:14px;padding:10px}
#prReqSheet .pr-top{display:flex;justify-content:space-between;gap:8px}
#prReqSheet .pr-top b{font-size:15px}
#prReqSheet small,#prReqSheet .mute{color:#94a3a8;font-size:12.5px}
#prReqSheet .pr-st{font:700 11px system-ui;padding:3px 8px;border-radius:99px;background:#263235;white-space:nowrap;align-self:flex-start}
#prReqSheet .pr-part{border-top:1px solid #263235;margin-top:8px;padding-top:8px;display:flex;flex-direction:column;gap:6px}
#prReqSheet .pr-printer{font-size:19px;font-weight:800}
#prReqSheet .pr-warn{background:#2b2610;border-left:3px solid #c88400;border-radius:8px;padding:6px 8px;font-size:12.5px;color:#f5e6a8}
#prReqSheet label{display:flex;gap:8px;align-items:center;font-weight:700}
#prReqSheet label input[type=checkbox]{width:22px;height:22px}
#prReqSheet .pr-btns{display:flex;gap:6px}#prReqSheet .pr-btns button{flex:1}
#prReqSheet .pr-out{font-size:13px}#prReqSheet .ok{color:#5fd38d;font-weight:700}#prReqSheet .bad{color:#ff8a80;font-weight:700}
#prReqSheet .pr-file{position:relative;display:flex;align-items:center;justify-content:center;min-height:44px;border-radius:12px;background:#263235;font-weight:700;cursor:pointer}
#prReqSheet .pr-file input{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
#prReqSheet .pr-name{overflow-wrap:anywhere}
#prReqSheet input[type=text]{min-height:36px;border-radius:8px;border:1px solid #33454a;background:#11181a;color:inherit;padding:0 8px;font:600 14px system-ui;width:9em}
#prReqSheet .pr-empty{text-align:center;color:#94a3a8;padding:24px 8px}
#prReqSheet .pr-pics{display:flex;gap:6px}
#prReqSheet .pr-cam,#prReqSheet .pr-plate{position:relative;flex:1 1 0;min-width:0;height:170px;border-radius:10px;overflow:hidden;background:#0b1012;display:flex;align-items:center;justify-content:center}
#prReqSheet .pr-cam img,#prReqSheet .pr-plate img{width:100%;height:100%;object-fit:cover}
#prReqSheet .pr-plate img{object-fit:contain;background:#d9dee0}
#prReqSheet .pr-cam em,#prReqSheet .pr-plate em{color:#94a3a8;font-size:12px;font-style:normal;text-align:center;padding:4px}
#prReqSheet .pr-cam span,#prReqSheet .pr-plate span{position:absolute;left:0;right:0;bottom:0;padding:3px 6px;background:#000a;font:700 11px system-ui}
#prReqSheet .pr-sim{background:#14253d;border-left:3px solid #8fb3e8;border-radius:8px;padding:6px 8px;font-size:13px;color:#dbe8ff;font-weight:700}
#prReqSheet .pr-held{background:#3a1616;border-left:3px solid #ff6b5f;border-radius:8px;padding:6px 8px;font-size:12.5px;color:#ffd0cb;font-weight:700}`;

let list = [], timer = 0, sheet = null, pill = null, door = {state: 'off'}, camTimer = 0;
const files = new Map();   // part key -> {file, name, info, picture} chosen on this phone
const holds = new Map();   // printer -> {held, reason} from the door's status, read when the sheet opens

// The plate picture inside a sliced .gcode.3mf (Metadata/plate_N.png), as an object URL, or null.
export async function platePicture(blob, plate = 1) {
  try {
    const buf = await blob.arrayBuffer(), u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder();
    let end = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) return null;
    for (let i = 0, p = dv.getUint32(end + 16, true), n = dv.getUint16(end + 10, true); i < n && p + 46 <= u8.length && dv.getUint32(p, true) === 0x02014b50; i++) {
      const nl = dv.getUint16(p + 28, true);
      if (dec.decode(u8.subarray(p + 46, p + 46 + nl)) === `Metadata/plate_${plate}.png`) {
        const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), at = dv.getUint32(p + 42, true);
        const data = u8.subarray(at + 30 + dv.getUint16(at + 26, true) + dv.getUint16(at + 28, true)).subarray(0, size);
        const png = method === 0 ? new Blob([data]) : method === 8 && typeof DecompressionStream !== 'undefined'
          ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : null;
        return png ? URL.createObjectURL(new Blob([png], {type: 'image/png'})) : null;
      }
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
  } catch { /* not a .3mf: no picture */ }
  return null;
}

export async function loadRequests(f = api) {
  const {status, j} = await f('');
  if (status !== 200 || !j?.ok) return null;
  return Array.isArray(j.requests) ? j.requests : [];
}

// What a tap on Test or Start sends for one part. Exactly one postJob per call.
export function jobFor(req, part, {dryRun, bedEmpty, by, chosen, packages}) {
  const base = {printer: part.printer, plate: 1, plateClear: bedEmpty === true, dryRun: dryRun !== false ? true : false, requestedBy: `${by} (agent request ${req.job_id})`};
  if (chosen?.file) return {...base, file: chosen.file, fileName: chosen.name};
  if (part.send_how?.method === 'door_plate' && packages) return {...base, packageKey: part.send_how.door_key};
  return null;
}

function mount() {
  if (!IS_GABE || !globalThis.document || pill) return;
  const css = document.createElement('style'); css.textContent = CSS; document.head.append(css);
  pill = document.createElement('button'); pill.id = 'prReqPill'; pill.type = 'button'; pill.hidden = true;
  pill.addEventListener('click', open);
  document.body.append(pill);
  refresh();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
}

async function refresh() {
  clearTimeout(timer);
  if (!document.hidden) {
    const got = await loadRequests().catch(() => null);
    if (got) list = got;
    const open = list.filter(r => OPEN.has(r.status)).length;
    pill.hidden = !open;
    pill.textContent = `🖨 ${open} print request${open === 1 ? '' : 's'}`;
    // Redraw only when something changed, so a ticked bed box or a typed name is not wiped by the 30 s refresh.
    if (sheet) { await readHolds().catch(() => {}); const sig = JSON.stringify([list, [...holds]]); if (sig !== drawn) { draw(); cams(); } }
  }
  timer = setTimeout(refresh, POLL_MS);
}

async function open() {
  if (sheet) return;
  sheet = document.createElement('section'); sheet.id = 'prReqSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Print requests');
  sheet.innerHTML = `<div class="pr-head"><b>Print requests</b><button type="button" data-a="close">Close</button></div><div class="pr-body"></div>`;
  sheet.addEventListener('click', onTap); sheet.addEventListener('change', onChange);
  document.body.append(sheet);
  await controlReady;
  const link = doorLink();
  door = link ? await jobsInfo(link) : {state: 'off'};
  if (link) await readHolds(link);
  draw();
  cams();
}

// One status read per printer on an open request, when the sheet opens (and again on each list refresh).
async function readHolds(link = doorLink()) {
  const names = [...new Set(list.filter(r => OPEN.has(r.status)).flatMap(r => r.parts.filter(p => !p.started_at && p.printer).map(p => p.printer)))];
  await Promise.all(names.map(async n => { const h = await printerHold(link, n).catch(() => ({known: false})); holds.set(n, h?.known ? {...h, row: undefined} : {held: false}); }));   // the row (picture times) stays out: it changes every read
}

// The printers' own camera stills: each card's picture swaps in a fresh still every 5 s while the sheet is open.
function cams() {
  clearTimeout(camTimer);
  if (!sheet) return;
  const link = doorLink();
  for (const box of sheet.querySelectorAll('.pr-cam[data-printer]')) {
    const img = box.querySelector('img'), text = box.querySelector('em');
    if (!link?.base) { text.textContent = 'No camera'; continue; }
    const next = new Image();
    next.onload = () => { if (!sheet || !img.isConnected) return; img.src = next.src; img.hidden = false; text.textContent = ''; };
    next.onerror = () => { if (!sheet || !img.isConnected) return; if (img.hidden) text.textContent = 'Camera unavailable right now'; };
    next.src = link.camUrl(box.dataset.printer);
  }
  camTimer = setTimeout(cams, 5000);
}

let drawn = '';
function draw() {
  drawn = JSON.stringify([list, [...holds]]);
  const body = sheet.querySelector('.pr-body');
  const doorWords = {ready: '', closed: 'Sending from the app isn\'t switched on at the shop yet.', waiting: 'The shop door is slow to answer.', off: 'Turn on Tailscale to send prints from the app.'}[door.state] || '';
  const who = localStorage.getItem(NAME_KEY) || 'Gabe';
  body.innerHTML = (doorWords ? `<div class="pr-warn">${esc(doorWords)}</div>` : '') + (!canControl() ? '<div class="pr-warn">Watch only: Gabe controls the real printers.</div>' : '') +
    (list.length ? list.map(req => `<article class="pr-req" data-id="${esc(req.job_id)}">
      <div class="pr-top"><div><b>${esc(req.request)}</b><br><small>Asked by ${esc(req.asked_by?.agent)} · ${esc(new Date(req.created_at).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}))}</small>${req.note ? `<br><small>“${esc(req.note)}”</small>` : ''}</div><span class="pr-st">${esc(ST[req.status] || req.status)}</span></div>
      ${(req.general_warnings || []).slice(0, 3).map(w => `<div class="pr-warn pr-name">${esc(w)}</div>`).join('')}
      ${(req.left_out || []).map(l => `<div class="pr-part"><small>${esc(l.part_name)}: not in this request</small><div class="pr-warn pr-name">${esc(l.why)}</div></div>`).join('')}
      ${req.parts.map(p => partHtml(req, p, who)).join('')}
      ${OPEN.has(req.status) && canControl() ? '<button type="button" data-a="dismiss" style="width:100%;margin-top:8px;min-height:36px">Dismiss</button>' : ''}
    </article>`).join('') : '<div class="pr-empty">No print requests from agents.</div>');
}

function partHtml(req, p, who) {
  const key = `${req.job_id}:${p.part}`, chosen = files.get(key);
  const live = canControl() && OPEN.has(req.status) && !p.started_at && !!p.printer;   // a part with no printer is shown, never sent
  const byPlate = p.send_how?.method === 'door_plate' && door.packages;
  const hold = holds.get(p.printer);
  const fileWords = chosen ? `Chosen on this phone: ${chosen.name}${chosen.info ? ` · ${chosen.info}` : ''}` : byPlate ? 'Already on the shop door: sent by name, no upload' : `Pick this file: ${p.file?.name || '?'}`;
  const shown = p.send_how?.method === 'door_plate' ? `${plateTitle(p.send_how.door_key)} (shop door plate)` : p.file?.name || '';
  return `<div class="pr-part" data-part="${esc(p.part)}">
    <small>${esc(p.part_name)} · ${p.quantity} ${p.colors ? `· ${esc(p.colors)}` : ''}</small>
    <div class="pr-printer">${esc(p.printer || 'No printer picked')}</div>
    <small class="pr-name">${esc(shown)}${p.makes ? ` · makes ${p.makes}` : ''}${p.print_time_total ? ` · ${esc(p.print_time_total)}` : ''}${p.grams_total ? ` · ${p.grams_total} g` : ''}</small>
    ${p.file?.drive_link ? `<small><a href="${esc(p.file.drive_link)}" target="_blank" rel="noopener" style="color:#8cc2ff">Open in Gabe's Drive</a></small>` : ''}
    ${(p.warnings || []).slice(0, 2).map(w => `<div class="pr-warn pr-name">${esc(w)}</div>`).join('')}
    ${p.started_at ? `<div class="ok">Sent to ${esc(p.started_on)} · ${esc(p.started_by || '')}</div>` : live ? `
      ${hold?.held ? `<div class="pr-held">${esc(p.printer)} can't take a job right now${hold.reason ? `: ${esc(hold.reason)}` : ''}. Ask the agent for another printer.</div>` : ''}
      ${simulatedBy() ? `<div class="pr-sim">${esc(simulatedWords())}: Test and Start run on the twin only.</div>` : hold?.unconfirmed ? `<small class="pr-name">Gabe's door hasn't confirmed your login can start prints yet. If it refuses, you'll see its answer here.</small>` : ''}
      <div class="pr-pics"><div class="pr-cam" data-printer="${esc(p.printer)}"><img alt="${esc(p.printer)} camera" hidden><em>Loading camera…</em><span>${esc(p.printer)} · check the bed</span></div>${chosen?.picture ? `<div class="pr-plate"><img alt="Plate preview" src="${esc(chosen.picture)}"><span>Plate preview</span></div>` : ''}</div>
      <small class="pr-name">${esc(fileWords)}</small>
      ${byPlate && !chosen ? '' : `<label class="pr-file"><input type="file" accept=".3mf,.gcode,application/octet-stream" data-a="file">${chosen ? 'Choose a different file…' : 'Choose file…'}</label>`}
      <label><input type="checkbox" data-a="bed"> The bed is empty</label>
      <label style="font-weight:600">Sent by <input type="text" data-a="who" value="${esc(who)}" maxlength="40"></label>
      <div class="pr-btns"><button type="button" data-a="test">Test (dry run)</button>${hold?.held ? '' : '<button type="button" class="go" data-a="start" disabled>Start print</button>'}</div>` : ''}
    <div class="pr-out"></div></div>`;
}

async function onChange(e) {
  const partEl = e.target.closest('.pr-part'); if (!partEl) return;
  const id = partEl.closest('.pr-req').dataset.id, key = `${id}:${partEl.dataset.part}`;
  if (e.target.dataset.a === 'file' && e.target.files?.[0]) {
    const f = e.target.files[0], info = await readGcode3mf(f).catch(() => null);
    const pl = info?.plates?.[0], old = files.get(key)?.picture;
    if (old) URL.revokeObjectURL(old);
    files.set(key, {file: f, name: f.name, picture: await platePicture(f), info: pl ? [pl.seconds ? duration(pl.seconds) : '', pl.grams ? `${Math.round(pl.grams)} g` : ''].filter(Boolean).join(' · ') : ''});
    draw(); cams(); return;
  }
  const startBtn = partEl.querySelector('[data-a=start]');
  if (e.target.dataset.a === 'bed' && startBtn) startBtn.disabled = !e.target.checked || door.state !== 'ready';
}

async function onTap(e) {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  if (b.dataset.a === 'close') { clearTimeout(camTimer); sheet.remove(); sheet = null; return; }
  const reqEl = b.closest('.pr-req'), req = list.find(r => r.job_id === reqEl?.dataset.id); if (!req) return;
  if (!allowControl()) return;
  if (b.dataset.a === 'dismiss') { await api(`/${req.job_id}/dismissed`, {method: 'POST', body: JSON.stringify({by: localStorage.getItem(NAME_KEY) || 'Gabe'})}); return refresh(); }
  const partEl = b.closest('.pr-part'), part = req.parts.find(p => p.part === partEl.dataset.part), out = partEl.querySelector('.pr-out');
  const by = partEl.querySelector('[data-a=who]').value.trim(), bed = partEl.querySelector('[data-a=bed]').checked;
  const dry = b.dataset.a !== 'start';
  if (!dry && holds.get(part.printer)?.held) { out.innerHTML = `<span class="bad">${esc(part.printer)} is held at the shop. Nothing was sent.</span>`; return; }
  if (!dry && (!bed || !by)) { out.innerHTML = '<span class="bad">Tick "The bed is empty" and type your name first.</span>'; return; }
  // The one gate (b19/control-gate.mjs): Safety on, or Simulation: simulated here, no request to the door, no marks.
  const sim = simulatedBy();
  if (sim) {
    out.innerHTML = `<span class="ok">✓ ${esc(simulatedWords(sim))}. ${dry ? `The test would go to ${esc(part.printer)}` : `${esc(part.printer)} would start this part`}. Nothing was sent to the shop door.</span>`;
    if (!dry) partEl.querySelector('[data-a=bed]').checked = false;
    return;
  }
  if (door.state !== 'ready') { out.innerHTML = '<span class="bad">The shop door is not taking jobs right now. Nothing was sent.</span>'; return; }
  const job = jobFor(req, part, {dryRun: dry, bedEmpty: bed, by, chosen: files.get(`${req.job_id}:${part.part}`), packages: door.packages});
  if (!job) { out.innerHTML = '<span class="bad">Choose the print file first.</span>'; return; }
  localStorage.setItem(NAME_KEY, by);
  b.disabled = true; out.textContent = dry ? 'Testing with the shop door (nothing prints)…' : `Sending to ${part.printer}…`;
  const res = await postJob(doorLink(), job);   // one POST for this tap
  if (res.kind === 'dry') {
    out.innerHTML = `<span class="ok">Test passed: it would go to ${esc(res.would_send_to || part.printer)}${res.estimate ? ` (${esc(res.estimate)})` : ''}.</span>`;
    api(`/${req.job_id}/tested`, {method: 'POST', body: JSON.stringify({by, results: [{part: part.part, printer: part.printer, ran: true, result: 'passed', words: 'App test passed'}]})});
  } else if (res.kind === 'sent') {
    // The door's own job card (door-send.mjs) follows the print from here, like a send from the printer's sheet.
    const chosen = files.get(`${req.job_id}:${part.part}`);
    rememberJob({job_id: res.job_id, printer: res.printer || part.printer, status: res.status || 'sent', progress: res.progress ?? 0, message: res.message || '',
      file: chosen ? chosen.name : job.packageKey ? plateTitle(job.packageKey) : part.file?.name || '', requested_by: by, at: Date.now(), updated: Date.now()});
    out.innerHTML = (res.wasTest ? '<span class="bad">The shop door treated this as a real print, not a test.</span><br>' : '') + `<span class="ok">Sent ✓ ${esc(part.printer)}</span>`;
    await api(`/${req.job_id}/started`, {method: 'POST', body: JSON.stringify({by, part: part.part, printer: part.printer, door_job_id: res.job_id})});
    return refresh();
  } else if (res.kind === 'refused' || res.kind === 'error') {
    out.innerHTML = `<span class="bad">${esc(refusedWords(res, dry))}</span>`;
    if (dry) api(`/${req.job_id}/tested`, {method: 'POST', body: JSON.stringify({by, results: [{part: part.part, printer: part.printer, ran: true, result: 'refused', words: res.reason}]})});
  } else {
    out.innerHTML = dry ? '<span class="bad">No answer from the shop door. Check Tailscale, then test again.</span>'
      : '<span class="bad">No answer from the shop door, so the app can\'t tell whether it started. Look at the printer\'s camera before trying again.</span>';
  }
  if (!dry) partEl.querySelector('[data-a=bed]').checked = false;   // a second try needs the bed checked again
  b.disabled = !dry;   // after a send attempt Start stays off until the bed box is ticked again
}

if (IS_GABE && globalThis.document) { if (document.body) mount(); else addEventListener('DOMContentLoaded', mount, {once: true}); }
