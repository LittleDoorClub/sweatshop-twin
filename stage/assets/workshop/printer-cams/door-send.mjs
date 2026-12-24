// Send a print to a real printer through Gabe's printer door (20 Dec 2026, Claude, printer-cams-slicing session).
// Orchestrator 3 relaying Anthony, 20 Dec 2026 (summary): Gabe is at the shop and wants remote printing working today;
// build the app's "Send to printer" button, Gabe's edition only (not the public practice site, not the employee edition
// until Anthony says). Gabe's reply to Anthony, ~4:40 PM (relayed): "Printing through the app is a go."
// Orchestrator 3, 20 Dec 2026: real sends only when a person taps Start print in Gabe's edition, after the "Bed is empty"
// check and an optional dry run; never send by itself and never retry a send by itself.
// The door's jobs route: Cozy/2026-12-20_SHOP-COMPUTER-REMOTE-PRINT-BLOCKS.md, BLOCK 1.
//   GET  jobs        {ok, accepts_jobs, printers, max_mb}          is the door taking jobs, and for which printers
//   POST jobs        printer, file (.gcode.3mf), plate, plate_clear, dry_run, requested_by
//                    (or reprint_of=<job id or "last"> in place of the file, once GET jobs says reprint:true: A1 Reprint kit)
//                    409 + plain reason | {ok, dry_run:true, would_send_to, estimate, checks} | {ok, job_id, status:'sent'}
//   GET  jobs/<id>   {status: sent|printing|done|failed|rejected, progress, message}
// The app sends no key: the door knows who is asking from the Tailscale login. The door's address comes from
// b19/printer-door.mjs (one setting, through door-link.mjs), so moving the door to another computer is a one-line change.
// Everything shows only when the door says accepts_jobs; until then the button keeps the old "copy this to Maya" text.
import {HAS_LIVE_CONTROLS} from '../b19/edition.mjs';
import {allowControl, simulatedBy, simulatedWords, hasSafety} from '../b19/control-gate.mjs';
import {doorLink, twinId, statusRow, isHeld, holdShort, holdFull} from './door-link.mjs';
import {bus as twinBus, topic as twinTopic} from '../b19/uns.mjs';

const SLOW_MS = 8000, POST_MS = 180000, POLL_MS = 5000;
// The printer list (GET /jobs) and status (GET /status) wait up to 35 s: at 8 s the app showed a permission warning
// when the door was only slow (G-Force AI's in-app check, 21 Dec 2026).
const READ_MS = 35000;
const JOBS_KEY = 'sweatshop-door-jobs', NAME_KEY = 'sweatshop-door-name';
const FINAL = new Set(['done', 'failed', 'rejected']);
const KEEP_DRY = ['dry_run', 'would_send_to', 'estimate', 'checks'];
const KEEP_JOB = ['job_id', 'printer', 'status', 'progress', 'message'];
const KEEP_PLATE = ['key', 'machine', 'family', 'nozzle', 'material', 'copies', 'seconds', 'est_time', 'filament_g', 'purpose', 'sliced_at'];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const timed = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('no answer'), {slow: true})), ms); })]).finally(() => clearTimeout(t)); };
const GET = {mode: 'cors', credentials: 'omit', cache: 'no-store', headers: {Accept: 'application/json'}};
const sameName = (a, b) => twinId(a) === twinId(b);
export const duration = s => { s = Math.round(Number(s) || 0); if (!s) return ''; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`; };
const say = v => typeof v === 'string' ? v : v && typeof v === 'object' ? String(v.message || v.name || v.check || JSON.stringify(v)) : String(v ?? '');
const reasonOf = (j, status) => say(j?.reason || j?.message || j?.error || j?.detail) || `The shop door said no (${status}).`;

// ---- Door calls (GET, plus the one POST a person's tap makes) ----
// {state: 'ready', printers, maxMb, packages} | {state: 'closed'} (door there, not taking jobs) | 'waiting' | 'off'
export async function jobsInfo(link, f = (u, o) => fetch(u, o)) {
  if (!link) return {state: 'off'};
  await link.ready;
  if (!link.base) return {state: 'off'};
  try {
    const r = await timed(f(`${link.base}/jobs`, GET), READ_MS);
    const j = await r.json().catch(() => null);
    if (!r.ok || j?.accepts_jobs !== true) return {state: 'closed'};
    const printers = (Array.isArray(j.printers) ? j.printers : []).map(p => typeof p === 'string' ? p : p?.name).filter(Boolean).map(String);
    return {state: 'ready', printers, maxMb: Number(j.max_mb) > 0 ? Number(j.max_mb) : 0, packages: j.accepts_package === true,
      reprint: j.reprint === true};   // A1 Reprint kit: the door can reprint its own copy of a job (reprint_of)
  } catch (e) {
    if (e?.slow) return {state: 'waiting'};
    try { await timed(f(`${link.base}/health`, {mode: 'no-cors', credentials: 'omit', cache: 'no-store'}), SLOW_MS); return {state: 'closed'}; }
    catch (e2) { return {state: e2?.slow ? 'waiting' : 'off'}; }
  }
}

// Is this printer on hold, and does the door say it can start prints? One GET of the door's status.
// Orchestrator 3 relaying Gabe's Atlas, 20 Dec 2026 (~5:40 PM): a held printer refuses jobs; the Send sheet hides Start
// for it, with a "can't take a job right now" line. -> {known, held, reason, full, canStart}
export async function printerHold(link, name, f = (u, o) => fetch(u, o)) {
  if (!link?.base) return {known: false};
  try {
    const r = await timed(f(`${link.base}/status`, GET), READ_MS);
    const j = r.ok ? await r.json().catch(() => null) : null;
    if (!j) return {known: false};
    const raw = (Array.isArray(j.rows) ? j.rows : []).find(x => x?.name && sameName(x.name, name));
    const row = raw ? statusRow(raw) : null;
    // The door's can_start depends on who asks (orchestrator 5, 21 Dec 2026, from the door's own code): it is true only for
    // the door's owner login (Gabe's) and false for every other login. So for a safety:true login (Anthony) only the door's
    // real hold fields (isHeld) mark a printer held, and can_start false only adds a plain line (unconfirmed). Gabe's login
    // keeps the earlier rule (orchestrator 3 relaying Gabe's Atlas, 20 Dec 2026).
    const own = !hasSafety();
    const held = isHeld(row) || (own && row?.can_start === false);
    const canStart = typeof j.can_start === 'boolean' ? j.can_start : null;
    return {known: true, held, reason: held ? holdShort(row) : '', full: held ? holdFull(row) : '',
      canStart: own ? canStart : null, unconfirmed: !own && (canStart === false || row?.can_start === false), row};
  } catch { return {known: false}; }   // no answer: the door still checks every job itself
}

// After a real send (the door answered with a job id), each hook gets (job, answer). The A1 Reprint kit
// (printer-cams/door-reprint.mjs) keeps that printer's file on this device so Reprint can send it again. Hooks never send.
export const sentHooks = new Set();
function afterSent(job, res) { for (const fn of sentHooks) { try { fn(job, res); } catch (e) { console.error(e); } } return res; }

// One POST per call; the caller makes exactly one call per tap. Nothing here repeats a POST.
// -> {kind: 'dry', ...} | {kind: 'sent', ...} | {kind: 'refused', reason} | {kind: 'error', reason} | {kind: 'noanswer'}
export async function postJob(link, job, f = (u, o) => fetch(u, o)) {
  // The one gate (b19/control-gate.mjs): with Anthony's safety switch on, or the app in Simulation, nothing is sent.
  const sim = simulatedBy();
  if (sim) return {kind: 'simulated', by: sim};
  const form = new FormData();
  form.append('printer', job.printer);
  if (job.reprintOf) form.append('reprint_of', String(job.reprintOf));   // A1 Reprint: the door reprints its own copy
  else if (job.packageKey) form.append('package', job.packageKey);
  else form.append('file', job.file, job.fileName || job.file?.name || 'plate.gcode.3mf');
  form.append('plate', String(job.plate || 1));
  form.append('plate_clear', job.plateClear === true ? 'true' : 'false');
  form.append('dry_run', job.dryRun === false ? 'false' : 'true');   // anything but an explicit false is a test
  form.append('requested_by', String(job.requestedBy || '').slice(0, 60));
  let r;
  try { r = await timed(f(`${link.base}/jobs`, {method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', body: form}), POST_MS); }
  catch { return {kind: 'noanswer'}; }
  const j = await r.json().catch(() => null);
  if (r.status === 409) return {kind: 'refused', reason: reasonOf(j, 409)};
  if (!r.ok || j?.ok !== true) return {kind: 'error', status: r.status, reason: reasonOf(j, r.status)};
  if (j.job_id && j.dry_run !== true) return afterSent(job, {kind: 'sent', ...pick(j, KEEP_JOB), status: j.status || 'sent', wasTest: job.dryRun !== false});
  return {kind: 'dry', ...pick(j, KEEP_DRY)};
}

export async function jobStatus(link, id, f = (u, o) => fetch(u, o)) {
  const r = await timed(f(`${link.base}/jobs/${encodeURIComponent(id)}`, GET), SLOW_MS);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(`job ${r.status}`);
  return pick(j, KEEP_JOB);
}

// How old the printer's camera picture is, from its door status row (frame_at in seconds, else age_s), for the "bed is
// empty" step. Orchestrator 4 relaying Gabe's door source, 21 Dec 2026: the door's own picture window is 75 s, so an older
// picture, or one with no time, reads as stale. Text only: the tick still works either way.
export const PICTURE_FRESH_S = 75;
export function pictureAge(row, nowMs = Date.now()) {
  const at = Number(row?.frame_at), age = Number.isFinite(at) && at > 0 ? nowMs / 1000 - at : Number(row?.age_s);
  if (!row || !Number.isFinite(age)) return {state: 'unknown', text: 'Picture time unknown: look carefully before you tick'};
  const s = Math.max(0, Math.round(age));
  if (s <= PICTURE_FRESH_S) return {state: 'fresh', seconds: s, text: `Camera picture: ${s} s old`};
  const words = s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
  return {state: 'stale', seconds: s, text: `Picture is ${words} old: look carefully before you tick`};
}
// The words for a door refusal with its own text (403: the door said no to this login).
export const refusedWords = (res, dryRun) => res?.status === 403 ? `The shop door refused: ${res.reason}` : `${dryRun ? 'Test' : 'Not sent'}: ${res?.reason || 'the shop door said no.'}`;

// Gabe's proven plates from the door's plates list, for one printer (only the fields the sheet shows).
export async function shopPlates(link, printerName, f = (u, o) => fetch(u, o)) {
  const r = await timed(f(`${link.base}/plates`, GET), SLOW_MS);
  const j = await r.json().catch(() => null);
  return (Array.isArray(j?.rows) ? j.rows : []).filter(x => x?.key && sameName(x.machine, printerName)).map(x => pick(x, KEEP_PLATE));
}
export const plateTitle = key => { const t = String(key).split('__')[0].replace(/_/g, ' ').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1); };

// ---- A sliced .gcode.3mf: which plates it has, and each plate's time, grams and pieces (OrcaSlicer's slice_info) ----
export async function readGcode3mf(blob) {
  try {
    const buf = await blob.arrayBuffer(), u8 = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder();
    let end = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { end = i; break; }
    if (end < 0) return null;
    const count = dv.getUint16(end + 10, true), entries = [];
    for (let i = 0, p = dv.getUint32(end + 16, true); i < count && p + 46 <= u8.length && dv.getUint32(p, true) === 0x02014b50; i++) {
      const n = dv.getUint16(p + 28, true);
      entries.push({name: dec.decode(u8.subarray(p + 46, p + 46 + n)), method: dv.getUint16(p + 10, true), size: dv.getUint32(p + 20, true), at: dv.getUint32(p + 42, true)});
      p += 46 + n + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    const nums = entries.map(e => /^Metadata\/plate_(\d+)\.gcode$/.exec(e.name)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
    const info = new Map();
    const si = entries.find(e => e.name === 'Metadata/slice_info.config');
    if (si) {
      const start = si.at + 30 + dv.getUint16(si.at + 26, true) + dv.getUint16(si.at + 28, true), data = u8.subarray(start, start + si.size);
      const text = si.method === 0 ? dec.decode(data) : si.method === 8 && typeof DecompressionStream !== 'undefined'
        ? await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : '';
      for (const block of text.split(/<plate>/).slice(1)) {
        const meta = k => new RegExp(`<metadata\\s+key="${k}"\\s+value="([^"]*)"`).exec(block)?.[1];
        const index = Number(meta('index')); if (!index) continue;
        info.set(index, {seconds: Number(meta('prediction')) || 0, grams: Number(meta('weight')) || 0, nozzle: Number(meta('nozzle_diameters')) || 0,
          pieces: (block.match(/<object\s/g) || []).length || 0});
      }
    }
    const plates = (nums.length ? nums : [...info.keys()]).map(index => ({index, ...(info.get(index) || {})}));
    return {plates};
  } catch { return null; }
}

// ---- Jobs started from this phone: kept on the device, followed with GET jobs/<id> until they finish ----
const subs = new Set();
let pollTimer = 0;
function loadJobs() { try { const v = JSON.parse(localStorage.getItem(JOBS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function saveJobs(list) { try { localStorage.setItem(JOBS_KEY, JSON.stringify(list.slice(0, 12))); } catch { /* storage full: the card still shows */ } }
function emit() { for (const fn of subs) { try { fn(); } catch (e) { console.error(e); } } }
export function latestJob(printerName) { return loadJobs().find(j => sameName(j.printer, printerName)) || null; }
export function rememberJob(job) { saveJobs([job, ...loadJobs().filter(j => j.job_id !== job.job_id)]); emit(); follow(); }
const recent = j => !FINAL.has(j.status) || Date.now() - (j.updated || j.at || 0) < 30 * 60 * 1000;
function follow() {
  clearTimeout(pollTimer); pollTimer = 0;
  const link = doorLink(); if (!link) return;
  const open = loadJobs().filter(j => !FINAL.has(j.status) && Date.now() - j.at < 12 * 3600 * 1000);
  if (!open.length) return;
  pollTimer = setTimeout(async () => {
    if (!globalThis.document?.hidden) {
      let changed = false;
      const list = loadJobs();
      for (const j of list) {
        if (FINAL.has(j.status) || Date.now() - j.at > 12 * 3600 * 1000) continue;
        try { const s = await jobStatus(link, j.job_id); Object.assign(j, s, {updated: Date.now(), unreachable: false}); changed = true; }
        catch { if (!j.unreachable) { j.unreachable = true; changed = true; } }
      }
      if (changed) { saveJobs(list); emit(); }
    }
    follow();
  }, POLL_MS);
}
globalThis.document?.addEventListener?.('visibilitychange', () => { if (!document.hidden) follow(); });
const JOB_WORDS = {sent: 'Sent to the printer', printing: 'Printing', done: 'Finished', failed: 'Stopped with an error', rejected: 'The printer refused it'};
export function jobWords(j) {
  const pct = Number.isFinite(Number(j?.progress)) && j.status === 'printing' ? ` ${Math.round(Number(j.progress))}%` : '';
  return (JOB_WORDS[j?.status] || 'Status unknown') + pct;
}
function jobCardHtml(j) {
  const pct = Math.max(0, Math.min(100, Number(j.progress) || (j.status === 'done' ? 100 : 0)));
  const when = new Date(j.at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  return `<div class="ds-card" data-status="${esc(j.status)}"><div class="ds-card-top"><b>${esc(j.printer)}</b><span>${esc(jobWords(j))}</span></div>
    <progress max="100" value="${pct}" aria-label="Print progress"></progress>
    <small>${esc(j.file || '')}${j.file ? ' · ' : ''}started from the app at ${esc(when)}${j.requested_by ? ' by ' + esc(j.requested_by) : ''}</small>
    ${j.message ? `<small class="ds-msg">${esc(j.message)}</small>` : ''}${j.unreachable ? '<small class="ds-msg">No answer from the shop door right now; the app keeps asking.</small>' : ''}</div>`;
}

// A thin line in the slicing screen's Preview showing this printer's latest job from the app; tap it to open the sheet.
export function jobBar(pane, printerName, open) {
  if (!HAS_LIVE_CONTROLS || !pane) return;
  let bar = pane.querySelector('.ds-jobbar');
  const fresh = !bar;
  if (fresh) { bar = document.createElement('button'); bar.type = 'button'; bar.className = 'ds-jobbar'; pane.querySelector('.os-prevgo')?.before(bar); bar.addEventListener('click', () => bar.openSheet?.()); }
  bar.printerName = printerName; bar.openSheet = open;
  const draw = () => {
    if (!bar.isConnected) { subs.delete(draw); return; }
    const j = latestJob(bar.printerName);
    bar.hidden = !j || !recent(j);
    if (j) { bar.dataset.status = j.status; bar.innerHTML = `<b>${esc(j.printer)}</b><span>${esc(jobWords(j))}</span><progress max="100" value="${Math.max(0, Math.min(100, Number(j.progress) || (j.status === 'done' ? 100 : 0)))}"></progress><b>›</b>`; }
  };
  if (fresh) subs.add(draw);
  draw(); follow();
}

// ---- The sheet ----
const CSS = `
#orcaSlice{position:relative}
#orcaSlice .ds-sheet{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;background:var(--orca-bg,#eee);color:var(--orca-text,#303a3c);font:13px system-ui,sans-serif}
#orcaSlice .ds-head{flex:none;display:flex;align-items:center;gap:8px;padding:5px 10px;background:#fff;border-bottom:1px solid #e4ebeb}
#orcaSlice .ds-head b{flex:1;font-size:15px}
#orcaSlice .ds-x{appearance:none;border:0;background:#eef2f2;border-radius:14px;min-width:64px;min-height:36px;font:600 13px system-ui;color:inherit}
#orcaSlice .ds-body{flex:1 1 0;min-height:0;overflow:auto;padding:8px 10px;display:flex;flex-direction:column;gap:8px}
#orcaSlice .ds-top{display:grid;grid-template-columns:minmax(108px,38%) 1fr;gap:8px;align-items:start}
#orcaSlice .ds-cam{position:relative;aspect-ratio:4/3;background:#1b2224;border-radius:8px;overflow:hidden;color:#cfd8da;display:grid;place-items:center;font-size:11px;text-align:center}
#orcaSlice .ds-cam img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#orcaSlice .ds-cam img[hidden]{display:none}
#orcaSlice .ds-cam span{position:absolute;left:0;right:0;bottom:0;padding:2px 6px;background:#000b;color:#fff;font-size:10px;text-align:left}
#orcaSlice .ds-facts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:1px 8px;margin:0;font-size:12px;align-items:center}
#orcaSlice .ds-facts dt{color:var(--orca-muted,#6b6b6b)}
#orcaSlice .ds-facts dd{margin:0;font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#orcaSlice .ds-facts select,#orcaSlice .ds-facts input{width:100%;min-height:28px;box-sizing:border-box;border:1px solid var(--orca-border,#cecece);border-radius:6px;background:#fff;color:inherit;font:600 12px system-ui;padding:0 4px}
#orcaSlice .ds-src{display:flex;gap:5px}
#orcaSlice .ds-src button{flex:1 1 0;min-width:0;appearance:none;min-height:38px;border:1px solid var(--orca-border,#cecece);background:#fff;border-radius:8px;font:600 12px/1.15 system-ui;color:inherit;padding:2px 4px}
#orcaSlice .ds-src button small{display:block;font-weight:400;font-size:10px;color:var(--orca-muted,#6b6b6b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .ds-src button[aria-checked=true]{border-color:var(--orca-teal,#009688);background:#ddf0ee;box-shadow:inset 0 0 0 1px var(--orca-teal,#009688)}
#orcaSlice .ds-src button:disabled{opacity:.5}
#orcaSlice .ds-plates{width:100%;min-height:36px;border:1px solid var(--orca-border,#cecece);border-radius:6px;background:#fff;font:13px system-ui;color:inherit}
#orcaSlice .ds-bed{display:flex;align-items:center;gap:10px;min-height:46px;padding:4px 10px;background:#fff;border:2px solid #e0b00c;border-radius:10px;font:700 14px/1.2 system-ui;cursor:pointer}
#orcaSlice .ds-bed input{flex:none;width:24px;height:24px;margin:0;accent-color:var(--orca-teal,#009688)}
#orcaSlice .ds-bed small{display:block;font-weight:400;font-size:11px;color:var(--orca-muted,#6b6b6b)}
#orcaSlice .ds-bed:has(input:checked){border-color:#0b7d55;background:#e9f7f0}
#orcaSlice .ds-bed .ds-age{color:#0b5d3f;font-weight:600;font-size:12px}
#orcaSlice .ds-bed .ds-age[data-age=stale],#orcaSlice .ds-bed .ds-age[data-age=unknown]{color:#8a4b00}
#orcaSlice .ds-bed .ds-age:empty{display:none}
#orcaSlice .ds-sim{background:#e8f1ff;border-color:#8fb3e8;color:#14325c}
#orcaSlice .ds-sim[hidden]{display:none}
#orcaSlice .ds-unconfirmed{font-size:12px;color:#5c4500}
#orcaSlice .ds-unconfirmed[hidden]{display:none}
#orcaSlice :is(.ds-out,.ds-jobslot):empty{display:none}
#orcaSlice .ds-out{display:flex;flex-direction:column;gap:6px;font-size:13px;line-height:1.35}
#orcaSlice .ds-out p{margin:0}
#orcaSlice .ds-out ul{margin:0;padding-left:18px;font-size:12px}
#orcaSlice .ds-out .bad{color:#b4232a;font-weight:600}
#orcaSlice .ds-out .good{color:#0b5d3f;font-weight:600}
#orcaSlice .ds-note{padding:8px 10px;border-radius:10px;background:#fff8e1;border:1px solid #e9cf7a;color:#5c4500}
#orcaSlice .ds-note b{display:block;font-size:14px;margin-bottom:2px}
#orcaSlice .ds-out textarea{width:100%;box-sizing:border-box;font:13px system-ui;border:1px solid var(--orca-border,#cecece);border-radius:6px;padding:6px}
#orcaSlice .ds-card{display:flex;flex-direction:column;gap:3px;background:#fff;border:1px solid #cfe3df;border-radius:10px;padding:8px 10px}
#orcaSlice .ds-card-top{display:flex;justify-content:space-between;gap:8px;font-size:14px}
#orcaSlice .ds-card[data-status=failed],#orcaSlice .ds-card[data-status=rejected]{border-color:#e7a3a6}
#orcaSlice .ds-card progress,#orcaSlice .ds-jobbar progress{width:100%;height:8px;accent-color:var(--orca-teal,#009688)}
#orcaSlice .ds-card small{color:var(--orca-muted,#6b6b6b);font-size:11px}
#orcaSlice .ds-card .ds-msg{color:var(--orca-text,#303a3c)}
#orcaSlice .ds-foot{flex:none;display:flex;gap:8px;padding:6px 10px;background:#fff;border-top:1px solid #e4ebeb}
#orcaSlice .ds-foot button{flex:1 1 0;appearance:none;min-height:46px;border-radius:16px;font:700 15px system-ui;border:0}
#orcaSlice .ds-foot .ds-nostart{flex:1 1 0;align-self:center;font:600 13px/1.3 system-ui,-apple-system,sans-serif;color:#5c4500}
#orcaSlice .ds-why{margin-top:6px}#orcaSlice .ds-why summary{cursor:pointer;font-weight:700}
#orcaSlice .ds-why p{margin:4px 0 0;font-size:12.5px;line-height:1.4;max-height:22vh;overflow:auto}
#orcaSlice .ds-foot .ds-test{background:#fff;color:var(--orca-teal,#009688);border:1px solid var(--orca-teal,#009688)}
#orcaSlice .ds-foot .ds-start{background:var(--orca-teal,#009688);color:#fff}
#orcaSlice .ds-foot button:disabled{background:#d9dfdf;color:#7d8a8b;border-color:#d9dfdf}
#orcaSlice .ds-sheet:not([data-state=ready]) .ds-foot,#orcaSlice .ds-sheet:not([data-state=ready]) :is(.ds-src,.ds-pick,.ds-bed){display:none}
#orcaSlice .ds-jobbar{flex:none;display:flex;align-items:center;gap:8px;width:100%;appearance:none;border:0;border-top:1px solid #cfe3df;background:#effaf8;color:inherit;font:600 12px system-ui;padding:6px 10px;text-align:left}
#orcaSlice .ds-jobbar[hidden]{display:none}
#orcaSlice .ds-jobbar span{white-space:nowrap}
#orcaSlice .ds-jobbar progress{flex:1;min-width:40px}
#orcaSlice .ds-jobbar[data-status=failed],#orcaSlice .ds-jobbar[data-status=rejected]{background:#fdeeee}`;
let cssDone = false;
const addCss = () => { if (cssDone) return; cssDone = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); };

const OFF_NOTE = '<b>Turn on Tailscale to send prints from the app</b>This phone can\'t reach the shop\'s printer door right now.';
const WAIT_NOTE = '<b>Allow this app to reach Gabe\'s printers</b>Chrome asks before a website reaches a private network such as Gabe\'s Tailscale. Tap Allow when it asks (near the address bar), then Check again.';
const CLOSED_NOTE = '<b>Sending from the app isn\'t switched on at the shop yet</b>The shop door isn\'t taking jobs right now. This button turns on by itself when it does.';

// openDoorSend({host, printer, type, result, meta, mayaText})
//   host: the slicing screen (#orcaSlice); printer: the twin printer ({id, name}); type: its slicing type (label, nozzle)
//   result/meta: the slice on screen (or null); mayaText: the old "copy this to Maya" request, shown when the door can't take it.
export function openDoorSend({host, printer, type, result = null, meta = {}, mayaText = ''}) {
  if (!HAS_LIVE_CONTROLS || !host || !printer) return null;
  if (!allowControl()) return null;
  addCss();
  host.querySelector('.ds-sheet')?.remove();
  const link = doorLink();
  const name = printer.name;
  const sliceFile = result?.download ? (result.name || 'plate').replace(/\.[^.]+$/, '') + '.gcode.3mf' : '';
  const sheet = document.createElement('div');
  sheet.className = 'ds-sheet'; sheet.dataset.state = 'checking';
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Send to printer');
  let savedName = ''; try { savedName = localStorage.getItem(NAME_KEY) || ''; } catch { /* private mode */ }
  sheet.innerHTML = `<div class="ds-head"><b>Send to ${esc(name)}</b><button type="button" class="ds-x">Close</button></div>
  <div class="ds-body">
    <div class="ds-note ds-sim" role="note" hidden></div>
    <div class="ds-top">
      <div class="ds-cam"><img alt="${esc(name)} camera" hidden><em>Loading camera…</em><span>${esc(name)} · check the bed</span></div>
      <dl class="ds-facts">
        <dt>Printer</dt><dd>${esc(name)}${type?.label ? ` · ${esc(type.label.replace(/^Bambu Lab /, ''))}` : ''}${type?.nozzle ? ` ${type.nozzle} mm` : ''}</dd>
        <dt>File</dt><dd class="ds-f-file">—</dd>
        <dt>Plate</dt><dd class="ds-f-plate">—</dd>
        <dt>Pieces</dt><dd class="ds-f-pieces">—</dd>
        <dt>Time</dt><dd class="ds-f-time">—</dd>
        <dt>Grams</dt><dd class="ds-f-grams">—</dd>
        <dt>Sent by</dt><dd><input class="ds-who" maxlength="60" autocomplete="name" aria-label="Your name" placeholder="Your name" value="${esc(savedName || 'Gabe')}"></dd>
      </dl>
    </div>
    <div class="ds-src" role="radiogroup" aria-label="Print file">
      <button type="button" role="radio" data-src="slice" aria-checked="false"${sliceFile ? '' : ' disabled'}>This slice<small>${sliceFile ? esc(result.engine || 'cloud OrcaSlicer') : result ? 'simulation: no file' : 'nothing sliced'}</small></button>
      <button type="button" role="radio" data-src="plates" aria-checked="false" hidden>Shop plates<small>Gabe's proven files</small></button>
      <button type="button" role="radio" data-src="file" aria-checked="false">File…<small>.gcode.3mf</small></button>
    </div>
    <div class="ds-pick" hidden><select class="ds-plates" aria-label="Shop plate"></select></div>
    <input type="file" class="ds-file" accept=".3mf,.gcode.3mf" hidden>
    <label class="ds-bed"><input type="checkbox" class="ds-bedbox"><span>The bed is empty<small>I checked the camera or the printer itself</small><small class="ds-age"></small></span></label>
    <p class="ds-unconfirmed" hidden>Gabe's door hasn't confirmed your login can start prints yet. If it refuses, you'll see its answer here.</p>
    <div class="ds-jobslot"></div>
    <div class="ds-out" role="status" aria-live="polite"></div>
  </div>
  <div class="ds-foot"><button type="button" class="ds-test" disabled>Test first (dry run)</button><button type="button" class="ds-start" disabled>Start print</button><span class="ds-nostart" hidden>The shop door says it can't start prints right now</span></div>`;
  host.append(sheet);
  const $ = s => sheet.querySelector(s);
  const out = $('.ds-out'), bed = $('.ds-bedbox'), who = $('.ds-who'), testBtn = $('.ds-test'), startBtn = $('.ds-start');
  let held = false, noStart = false;   // from the door's status: this printer is on hold / the door says it can't start prints
  let unconfirmed = false, statusRowSeen = null;   // safety login: the door's can_start is false for it (printerHold); the printer's last status row
  let info = null, src = '', file = null, fileName = '', plate = 1, pkg = null, plates = [], busy = false, sent = false, camTimer = 0, closed = false;

  // Camera: the printer's own still, every 5 s while the sheet is open.
  const img = $('.ds-cam img'), camText = $('.ds-cam em');
  const cam = () => {
    if (closed || !sheet.isConnected) { closed = true; return; }
    if (!link?.base) { camText.textContent = 'No camera'; return; }
    const next = new Image();
    next.onload = () => { if (closed) return; img.src = next.src; img.hidden = false; camText.textContent = ''; drawAge(); camTimer = setTimeout(cam, 5000); };
    next.onerror = () => { if (closed) return; img.hidden = true; camText.textContent = 'Camera unavailable right now'; drawAge(); camTimer = setTimeout(cam, 15000); };
    next.src = link.camUrl(name);
  };
  void link?.ready?.then(cam);
  // How old the camera picture is (the printer's door status row: printerHold's read, or the link's own regular reads).
  function drawAge() {
    const ageEl = $('.ds-age'); if (!ageEl) return;
    const fromLink = link?.mode === 'live' ? link.statusOf?.(name) : null;
    const pick2 = [statusRowSeen, fromLink].filter(Boolean).sort((a, b) => (Number(b.frame_at) || 0) - (Number(a.frame_at) || 0))[0] || null;
    const a = pictureAge(pick2);
    ageEl.dataset.age = a.state; ageEl.textContent = a.text;
  }

  let sliceSeconds = 0;   // the slicer's time for the chosen file or plate, kept with a sent job (printer-live-view kit, 21 Dec 2026)
  const setFacts = ({file: f = '—', plate: p = '—', pieces = '—', seconds = 0, grams = 0}) => {
    sliceSeconds = Number(seconds) || 0;
    $('.ds-f-file').textContent = f; $('.ds-f-file').title = f;
    $('.ds-f-plate').innerHTML = typeof p === 'string' ? esc(p) : p;
    $('.ds-f-pieces').textContent = pieces || '—';
    $('.ds-f-time').textContent = duration(seconds) || '—';
    $('.ds-f-grams').textContent = grams ? `${Math.round(grams * 10) / 10} g` : '—';
  };
  const message = html => { out.innerHTML = html; };
  const fileReady = () => (src === 'plates' && !!pkg) || ((src === 'slice' || src === 'file') && !!file);
  const printerOk = () => info?.state === 'ready' && !held && info.printers.some(p => sameName(p, name));
  function update() {
    const ready = printerOk() && fileReady() && !busy && !sent;
    testBtn.disabled = !ready;
    startBtn.disabled = !ready || !bed.checked || !who.value.trim();
    startBtn.textContent = sent ? 'Sent ✓' : 'Start print';
    startBtn.hidden = held || noStart;   // Start is not offered for a held printer, or while the door says it can't start prints
    $('.ds-nostart').hidden = held || !noStart;
    $('.ds-unconfirmed').hidden = held || !unconfirmed || !!simulatedBy();
  }
  bed.addEventListener('change', update); who.addEventListener('input', update);
  const resetTest = () => { if (!sent) message(''); };

  const showSliceFacts = () => { if (result) setFacts({file: sliceFile || result.name || '—', plate: '1', pieces: result.qty ? `× ${result.qty}` : '—', seconds: meta?.seconds, grams: meta?.grams}); };
  async function useSlice() {
    src = 'slice'; pkg = null; file = null; fileName = sliceFile; plate = 1;
    showSliceFacts();
    update(); message('<p>Getting the print file from the cloud slicer…</p>');
    try {
      // The slice file is on this site (Gabe's Worker, behind his sign-in), so the request carries the sign-in and refuses
      // a redirect to the sign-in page (G-Force AI's in-app check, 21 Dec 2026: with credentials omitted it got a 302).
      const r = await fetch(result.download, {mode: 'same-origin', credentials: 'same-origin', redirect: 'error', cache: 'no-store'});
      if (!r.ok) throw new Error(String(r.status));
      const blob = await r.blob();
      if (src !== 'slice' || closed) return;
      file = new File([blob], sliceFile, {type: 'application/octet-stream'});
      message(''); checkSize();
    } catch {
      if (src === 'slice') message('<p class="bad">The cloud slicer\'s file couldn\'t be downloaded. Slice the plate again, then Send.</p>');
    }
    update();
  }
  async function useFile(f) {
    src = 'file'; pkg = null; file = f; fileName = f.name; plate = 1; resetTest();
    const read = await readGcode3mf(f);
    if (src !== 'file' || file !== f) return;
    const list = read?.plates?.length ? read.plates : [{index: 1}];
    const show = idx => { const p = list.find(x => x.index === idx) || {}; plate = idx;
      setFacts({file: f.name, plate: list.length > 1 ? `<select aria-label="Plate">${list.map(x => `<option value="${x.index}"${x.index === idx ? ' selected' : ''}>Plate ${x.index}</option>`).join('')}</select>` : String(idx),
        pieces: p.pieces ? `× ${p.pieces}` : '—', seconds: p.seconds, grams: p.grams});
      $('.ds-f-plate select')?.addEventListener('change', e => { show(Number(e.target.value)); resetTest(); update(); });
    };
    show(list[0].index);
    if (!/\.3mf$/i.test(f.name) || !read) message('<p class="bad">That doesn\'t look like a sliced .gcode.3mf file. Export it from OrcaSlicer or Bambu Studio with "Export plate sliced file".</p>');
    else checkSize();
    update();
  }
  function usePlate(row) {
    src = 'plates'; file = null; pkg = row || null; plate = 1; resetTest();
    setFacts(row ? {file: row.key, plate: '1', pieces: row.copies ? `× ${row.copies}` : '—', seconds: row.seconds, grams: row.filament_g} : {});
    update();
  }
  function checkSize() {
    if (file && info?.maxMb && file.size > info.maxMb * 1024 * 1024) { message(`<p class="bad">This file is ${Math.round(file.size / 1048576)} MB; the shop door takes up to ${info.maxMb} MB.</p>`); file = null; }
  }
  function choose(next, tapped = false) {
    for (const b of sheet.querySelectorAll('[data-src]')) b.setAttribute('aria-checked', String(b.dataset.src === next));
    $('.ds-pick').hidden = next !== 'plates';
    if (next === 'slice') void useSlice();
    else if (next === 'file') { if (src !== 'file' || !file) { src = 'file'; file = null; setFacts({}); update(); } if (tapped) $('.ds-file').click(); }
    else if (next === 'plates') void loadPlates();
  }
  sheet.querySelector('.ds-src').addEventListener('click', e => { const b = e.target.closest('[data-src]'); if (b && !b.disabled && !busy && !sent) choose(b.dataset.src, true); });
  $('.ds-file').addEventListener('change', e => { const f = e.target.files?.[0]; if (f) void useFile(f); });
  async function loadPlates() {
    src = 'plates'; file = null; pkg = null; setFacts({}); update();
    const sel = $('.ds-plates');
    if (!plates.length) {
      sel.innerHTML = '<option>Loading the shop\'s plates…</option>';
      try { plates = await shopPlates(link, name); } catch { plates = []; }
    }
    if (src !== 'plates') return;
    if (!plates.length) { sel.innerHTML = `<option>No proven plates for ${esc(name)}</option>`; return; }
    sel.innerHTML = plates.map((p, i) => `<option value="${i}">${esc(plateTitle(p.key))}${p.copies > 1 ? ' × ' + p.copies : ''}${p.material ? ' · ' + esc(p.material) : ''}${p.seconds ? ' · ' + duration(p.seconds) : ''}</option>`).join('');
    usePlate(plates[0]);
  }
  $('.ds-plates').addEventListener('change', e => { const row = plates[Number(e.target.value)]; if (row) usePlate(row); });

  // The one POST each tap makes. Never repeated by the app.
  async function go(dryRun) {
    if (busy || sent || !fileReady() || !printerOk()) return;
    if (!dryRun && (held || noStart || !bed.checked || !who.value.trim())) return;
    if (!allowControl()) return;
    const by = who.value.trim() || 'Gabe';
    try { localStorage.setItem(NAME_KEY, by); } catch { /* fine */ }
    // The one gate (b19/control-gate.mjs): Safety on, or Simulation. The twin's own simulation, no request to the door.
    const sim = simulatedBy();
    if (sim) {
      const what = pkg ? plateTitle(pkg.key) : fileName || 'this file';
      if (dryRun) { message(`<p class="good">✓ ${esc(simulatedWords(sim))}. The test would go to ${esc(name)}. Nothing was sent to the shop door.</p>`); update(); return; }
      bed.checked = false;
      const twinId2 = twinId(name), practice = twinBus.get(twinTopic.link(twinId2))?.source !== 'live' && twinBus.get(twinTopic.report(twinId2));
      if (practice) twinBus.publish(twinTopic.command(twinId2), {print: {command: 'project_file', param: 'Metadata/plate_1.gcode', sequence_id: String(Date.now())}}, {retain: false});
      message(`<p class="good">✓ ${esc(simulatedWords(sim))}. ${esc(name)} would start ${esc(what)}${practice ? `; the twin's ${esc(name)} runs a practice print` : ''}. Nothing was sent to the real printer.</p>`);
      update(); return;
    }
    busy = true; update();
    message(dryRun ? `<p>Testing with the shop door (nothing prints)…</p>` : `<p>Sending to ${esc(name)}…</p>`);
    const res = await postJob(link, {printer: name, file, fileName, packageKey: pkg?.key, plate, plateClear: bed.checked, dryRun, requestedBy: by});
    busy = false;
    if (!dryRun) bed.checked = false;   // a second print needs the bed checked again
    if (res.kind === 'dry') {
      const checks = Array.isArray(res.checks) ? res.checks.map(say).filter(Boolean) : [];
      message(`<p class="good">✓ Test passed: it would go to ${esc(res.would_send_to || name)}${res.estimate ? `, about ${esc(say(res.estimate))}` : ''}. Nothing was printed.</p>${checks.length ? `<ul>${checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}${bed.checked ? '' : '<p>Tick "The bed is empty" when it is, then Start print.</p>'}`);
    } else if (res.kind === 'sent') {
      sent = true;
      const job = {job_id: res.job_id, printer: res.printer || name, status: res.status || 'sent', progress: res.progress ?? 0, message: res.message || '',
        file: pkg ? plateTitle(pkg.key) : fileName, requested_by: by, at: Date.now(), updated: Date.now(), ...(sliceSeconds > 0 ? {slice_s: Math.round(sliceSeconds)} : {})};
      rememberJob(job); drawJob();
      message((res.wasTest ? '<p class="bad">The shop door treated this as a real print, not a test.</p>' : '') + `<p class="good">✓ Sent to ${esc(job.printer)}. The card above follows the print.</p>`);
    } else if (res.kind === 'refused') {
      message(`<p class="bad">${dryRun ? 'Test' : 'Not sent'}: ${esc(res.reason)}</p>`);
    } else if (res.kind === 'noanswer') {
      message(dryRun ? '<p class="bad">No answer from the shop door. Check that Tailscale is on, then test again.</p>'
        : `<p class="bad">No answer from the shop door, so the app can't tell whether ${esc(name)} started. Look at ${esc(name)}'s camera before you try again.</p>`);
    } else if (res.kind === 'simulated') {
      message(`<p class="good">✓ ${esc(simulatedWords(res.by))}. Nothing was sent to the shop door.</p>`);
    } else {
      message(`<p class="bad">${esc(res.status === 403 ? refusedWords(res, dryRun) : res.reason)}</p>`);
    }
    update();
  }
  testBtn.addEventListener('click', () => void go(true));
  startBtn.addEventListener('click', () => void go(false));

  // This printer's latest job from the app (if it is still going or just finished) keeps updating while the sheet is open.
  const drawJob = () => { if (!sheet.isConnected) { closed = true; subs.delete(drawJob); return; } const j = latestJob(name); $('.ds-jobslot').innerHTML = j && recent(j) ? jobCardHtml(j) : ''; };
  subs.add(drawJob); drawJob(); follow();

  function close() { closed = true; clearTimeout(camTimer); subs.delete(drawJob); sheet.remove(); }
  $('.ds-x').addEventListener('click', close);

  async function check() {
    held = false; noStart = false; unconfirmed = false;
    const sim = simulatedBy();
    if (sim) {
      // Safety on, or Simulation: no request to the door at all, not even its checks. The buttons run the twin's simulation.
      info = {state: 'ready', printers: [name], maxMb: 0, packages: false};
      sheet.dataset.state = 'ready'; sheet.dataset.sim = sim;
      const note = $('.ds-sim'); note.hidden = false;
      note.innerHTML = `<b>${esc(simulatedWords(sim))}</b>Test first and Start print run on the twin. Nothing goes to the shop door or the real ${esc(name)}.`;
      message('');
      $('[data-src=plates]').hidden = true;
      choose(sliceFile ? 'slice' : 'file');
      drawAge(); update(); return;
    }
    delete sheet.dataset.sim; $('.ds-sim').hidden = true;
    sheet.dataset.state = 'checking'; message('<p>Checking the shop\'s printer door…</p>'); update();
    info = await jobsInfo(link);
    if (closed) return;
    if (info.state === 'ready' && printerOk()) {
      const h = await printerHold(link, name);
      if (closed) return;
      held = !!h.held; noStart = !held && h.canStart === false; unconfirmed = !held && !!h.unconfirmed;
      if (h.row) statusRowSeen = h.row;
      if (held) info = {...info, hold: h};
    }
    drawAge();
    const maya = mayaText ? `<p>For now, print requests can go through Maya. Copy this to her:</p><textarea readonly rows="3">${esc(mayaText)}</textarea>` : '';
    const again = '<button type="button" class="ds-x ds-again">Check again</button>';
    if (info.state !== 'ready' || !printerOk()) showSliceFacts();   // still say what would be sent
    if (info.state !== 'ready') {
      sheet.dataset.state = info.state;
      message(`<div class="ds-note">${info.state === 'off' ? OFF_NOTE : info.state === 'waiting' ? WAIT_NOTE : CLOSED_NOTE}</div>${maya}${again}`);
    } else if (held) {
      const h = info.hold;
      sheet.dataset.state = 'held-printer';
      const more = h.full && h.full !== h.reason ? `<details class="ds-why"><summary>Why it's on hold</summary><p>${esc(h.full)}</p></details>` : '';
      message(`<div class="ds-note"><b>${esc(name)} can't take a job right now</b>On hold: ${esc(h.reason)}${more}</div>${maya}${again}`);
    } else if (!printerOk()) {
      sheet.dataset.state = 'busy-printer';
      message(`<div class="ds-note"><b>${esc(name)} can't take a job right now</b>The shop door lists ${info.printers.length ? esc(info.printers.join(', ')) : 'no printers'} as ready. ${esc(name)} may be printing or offline.</div>${maya}${again}`);
    } else {
      sheet.dataset.state = 'ready'; message('');
      $('[data-src=plates]').hidden = !info.packages;
      choose(sliceFile ? 'slice' : info.packages ? 'plates' : 'file');
    }
    sheet.querySelector('.ds-again')?.addEventListener('click', () => void check());
    update();
  }
  void check();
  return {close, sheet};
}
