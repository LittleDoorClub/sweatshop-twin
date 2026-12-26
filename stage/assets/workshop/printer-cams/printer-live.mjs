// A printer's live view (21 Dec 2026, Claude printer-live-view kit). Gabe, relayed by Maya and forwarded by Anthony,
// 21 Dec 2026 (about 10:45 AM): "put a button on each printer in the digital twin so clicking the printer opens what it
// is printing, its live camera frame off the door route".
// The Camera tab uses this view for a selected printer. The bed-clear list can also open it as a sheet. It shows the live
// door picture (refreshed about every 5 s while open) with its age, the printer's name, model and state in plain words,
// what it prints and how far along it is, time left when known, and errors, holds and warnings. Two buttons: "Printer
// screen" (the twin's Touchscreen / Quick Simulation / OrcaSlicer view, where Pause, Stop, Reprint and Send stay) and
// Close. Read only: this file sends nothing to a printer; it only reads pictures and the status the door link already has.
//   Gabe's app: the door's pictures and status.
//   Anthony's practice app: the same when a signed-in member's device reaches the door; otherwise the simulated printer's
//     own state, labeled simulation.
//   Employee app: the same view for the shop's printers, read only.
// Phone fit (Anthony, 20 Dec 2026, summary): the sheet fills the space between the header and the bottom tabs, with no
// Next/Back pages and no scrolling at 390x844 and 360x640; text 12 px or more, buttons 44 px or more. The picture shrinks
// first when space is short.
import {EDITION} from '../b19/edition.mjs';
import {bus, topic} from '../b19/uns.mjs';
import {machines} from '../machines.mjs';
import {doorLink, twinId, modelName, siteWords, connState, CONN_WORDS, MODEL_NAMES} from './door-link.mjs';
import {doorNoteWords, openDoorCam} from './door-cams.mjs';
import {fusionStatusText} from './monitor-fusion-status.mjs';
import {createShadowTwinView} from './shadow-twin-view.mjs';
import {evaluateIntervention, interventionText} from './monitor-intervention.mjs';
import {viewModel, simViewModel, pictureAgeWords, createTimeLeft, sentJobFor} from './printer-live-words.mjs';

const PIC_MS = 5000, PIC_RETRY_MS = 10000, IMG_MS = 8000, KEEP_PIC_MS = 60000;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const num = v => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) ? n : null; };

// mobile.mjs fills these in: openScreen(id) opens the twin's printer screen; picture(id) is the printer's picture for
// the simulated view; cardOn(id, onEnd) gives the tapped 3D printer the shop's selection look (a tap on empty floor, wall
// or sky ends it, and onEnd closes the card); cardOff() ends it when the card closes.
const hooks = {openScreen: null, picture: null, cardOn: null, cardOff: null, hasTwin: id => machines.some(m => m.id === id)};
export function configureLive(next = {}) { Object.assign(hooks, next); }

const CSS = `
.plv{position:fixed;z-index:70;box-sizing:border-box;display:grid;grid-template-rows:auto minmax(0,1fr) auto auto;gap:8px;
  padding:10px max(10px,env(safe-area-inset-right)) 10px max(10px,env(safe-area-inset-left));background:#0d1517;color:#eef2f3;
  font:14px/1.3 system-ui,-apple-system,'Segoe UI',sans-serif;overflow:hidden;overscroll-behavior:contain}
.plv *{box-sizing:border-box}
.plv-sheet{left:0;right:0;top:0;bottom:0}
.plv-embedded{position:absolute;inset:0;z-index:20;grid-template-rows:auto minmax(0,1fr) auto}
.plv-card{z-index:35;left:8px;right:8px;margin-inline:auto;max-width:560px;border-radius:16px;border:1px solid #33454b;box-shadow:0 6px 24px #000a;
  grid-template-rows:auto auto auto auto}
.plv-head{display:flex;align-items:center;gap:10px;min-height:44px}
.plv-title{flex:1;min-width:0}
.plv-title b{display:block;font-size:17px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plv-title small{display:block;font-size:12.5px;color:#a7b3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plv-state{flex:none;max-width:52%;padding:5px 10px;border-radius:99px;font:700 13px/1.2 system-ui,-apple-system,sans-serif;background:#46535a;color:#eef2f3;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plv[data-kind=busy] .plv-state{background:#2d6cdf;color:#fff}.plv[data-kind=done] .plv-state{background:#19b36b;color:#04140d}
.plv[data-kind=bad] .plv-state{background:#c4473d;color:#fff}.plv[data-kind=held] .plv-state{background:#e0a030;color:#1c1204}
.plv[data-kind=paused] .plv-state{background:#5aa0ff;color:#06162e}.plv[data-kind=idle] .plv-state{background:#3d5a4c;color:#e6f5ec}
.plv[data-kind=wait] .plv-state{background:#6b5a1d;color:#fff1b8}
.plv-pic{position:relative;min-height:0;border-radius:12px;background:#11171a;overflow:hidden;display:grid;place-items:center;
  appearance:none;border:0;padding:0;color:inherit;font:inherit;width:100%;text-align:center}
.plv-card .plv-pic{height:var(--plv-pic,150px)}
.plv-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.plv-pic img.plv-render{object-fit:contain;padding:10px;opacity:.9}
.plv-ph{position:relative;padding:10px;font-size:13px;color:#a7b3b8;max-width:32em}
.plv-note{position:relative;margin:10px;padding:10px 12px;border-radius:10px;border:1px solid #6b5a1d;background:#2b2511;color:#fff1b8;font-size:13px;text-align:left;max-width:30em}
.plv-note b{display:block;font-size:15px;margin-bottom:2px}
.plv-allow{display:block;margin-top:8px;min-height:44px;padding:0 20px;border:0;border-radius:10px;background:#ffd24a;color:#1c1504;font:700 15px system-ui,-apple-system,sans-serif}
.plv-allow:disabled{opacity:.7}
.plv-age{position:absolute;left:6px;bottom:6px;padding:3px 8px;border-radius:99px;background:#000b;color:#cfe8da;font:600 12px/1.3 system-ui,-apple-system,sans-serif}
.plv-age[data-age=stale]{color:#ffd48a}
.plv-badge{position:absolute;right:6px;top:6px;padding:3px 9px;border-radius:99px;background:#14253d;border:1px solid #8fb3e8;color:#dbe8ff;font:700 12px/1.3 system-ui,-apple-system,sans-serif}
.plv-info{min-height:0;overflow:auto;display:grid;gap:5px;align-content:start}
.plv-job{display:flex;align-items:baseline;gap:8px;font-size:14px}
.plv-job span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.plv-job b{flex:none;font-size:15px}
.plv-bar{width:100%;height:10px;border-radius:99px;overflow:hidden;appearance:none;-webkit-appearance:none;border:0;background:#2a343a}
.plv-bar::-webkit-progress-bar{background:#2a343a;border-radius:99px}.plv-bar::-webkit-progress-value{background:#4f8dff;border-radius:99px}
.plv-bar::-moz-progress-bar{background:#4f8dff}
.plv[data-kind=done] .plv-bar::-webkit-progress-value{background:#19b36b}.plv[data-kind=done] .plv-bar::-moz-progress-bar{background:#19b36b}
.plv-time{font-size:13px;color:#cfe0d8}.plv-time[data-kind=none]{color:#a7b3b8}
.plv-issues{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.plv-issues li{padding:6px 9px;border-radius:9px;font:600 13px/1.3 system-ui,-apple-system,sans-serif;background:#3a2a10;color:#ffd48a}
.plv-issues li[data-tone=bad]{background:#4a1f1b;color:#ffd9d5}
.plv-issues details summary{cursor:pointer;font-weight:700;min-height:24px}
.plv-issues details p{margin:4px 0 0;font-weight:500;max-height:22vh;overflow:auto}
.plv-hint{margin:0;color:#9ff0b4;font:600 13px/1.3 system-ui,-apple-system,sans-serif}
.plv[data-action-required] .plv-state{background:#6a331c;color:#fff1d9}
.plv-intervention{max-height:3.9em;overflow:auto}
.plv-twin{margin:0}.plv-twin canvas{display:block;max-width:100%;height:76px;object-fit:contain;margin-inline:auto}
.plv-src{margin:0;color:#a7b3b8;font-size:12.5px}
.plv-foot{display:flex;gap:8px}
.plv-foot button{flex:1;min-height:48px;border-radius:12px;border:0;font:700 15px system-ui,-apple-system,sans-serif}
.plv-screen{background:#d1e7be;color:#233622}
.plv-close{background:#2f3b41;color:#fff}
.plv [hidden]{display:none!important}
/* The 3D bottom card: the light card of the shop's other tapped items (option B; Anthony, 19 Dec 2026). */
.plv-card{background:#fff;color:#172d28;border-color:#d8e4df;box-shadow:0 5px 20px #0b191f35}
.plv-card .plv-title small{color:#49665b}
.plv-card .plv-time{color:#2d4a42}.plv-card .plv-time[data-kind=none]{color:#4c655d}
.plv-card .plv-src{color:#4c655d}.plv-card .plv-hint{color:#0f7a4f}
.plv-card .plv-bar{background:#e3ebe8}.plv-card .plv-bar::-webkit-progress-bar{background:#e3ebe8}
.plv-card .plv-issues li{background:#fff1d6;color:#6b4200}.plv-card .plv-issues li[data-tone=bad]{background:#fde4e1;color:#8a1f15}
.plv-card .plv-close{background:#e8efec;color:#172d28}
.plv-card[data-kind=idle] .plv-state{background:#d9efe2;color:#1d4a33}.plv-card .plv-state{background:#e3e9e7;color:#23332f}
.plv-card[data-kind=busy] .plv-state{background:#2d6cdf;color:#fff}.plv-card[data-kind=done] .plv-state{background:#19b36b;color:#04140d}
.plv-card[data-kind=bad] .plv-state{background:#c4473d;color:#fff}.plv-card[data-kind=held] .plv-state{background:#e0a030;color:#1c1204}
.plv-card[data-kind=paused] .plv-state{background:#5aa0ff;color:#06162e}.plv-card[data-kind=wait] .plv-state{background:#fff1b8;color:#5a4a0d}
`;
function injectCss(doc = document) {
  if (doc.getElementById('plv-css')) return;
  const s = doc.createElement('style'); s.id = 'plv-css'; s.textContent = CSS; doc.head.append(s);
}

let current = null;
export function closePrinterLive() { current?.close(); }
export const printerLiveOpen = () => current ? {name: current.name, style: current.style} : null;

// Which printer: a door name ("Titan-1") or a twin id ("titan-1").
function resolve(nameOrId, link) {
  const id = twinId(nameOrId);
  const machine = machines.find(m => m.id === id) || null;
  const doorP = link?.printers?.find(p => twinId(p.name) === id) || null;
  const name = doorP?.name || machine?.name || String(nameOrId);
  return {id, name, machine, doorP};
}

// A container embeds the camera in the selected printer's workspace.
export function openPrinterLive(nameOrId, {style = 'sheet', link = doorLink(), container = null} = {}) {
  if (!nameOrId) return null;
  injectCss();
  if (container) style = 'embedded';
  const who = resolve(nameOrId, link);
  const {id, name, machine} = who;
  if (current && current.name === name && current.style === style) return {element: current.el, close: current.close};   // a second tap on the same printer
  current?.close();
  const practice = EDITION === 'practice';
  const embedded = Boolean(container);
  const twin = !!hooks.hasTwin?.(id) && !!machine;
  const el = document.createElement('section');
  el.className = `plv plv-${style}`;
  el.setAttribute('role', embedded ? 'region' : 'dialog'); el.setAttribute('aria-label', `${name} live view`); el.dataset.printer = name;
  el.innerHTML = `<div class="plv-head"><div class="plv-title"><b></b><small></small></div><span class="plv-state" role="status"></span></div>
    <button type="button" class="plv-pic" aria-label="${esc(name)} camera"><img class="plv-cam" alt="${esc(name)} camera picture" hidden>
      <img class="plv-render" alt="" hidden><span class="plv-ph">Loading picture…</span>
      <span class="plv-note" hidden><b></b><span></span><span class="plv-allow" role="button" tabindex="0" hidden></span></span>
      <span class="plv-age" hidden></span><span class="plv-badge" hidden>Simulation</span></button>
    <div class="plv-info"><div class="plv-job" hidden><span></span><b></b></div><progress class="plv-bar" max="100" value="0" hidden></progress>
      <div class="plv-time" hidden></div><ul class="plv-issues" hidden></ul><p class="plv-hint" hidden></p><p class="plv-src" hidden></p>
      ${link?.fusionStatusOf ? '<p class="plv-src plv-intervention" role="status"></p><p class="plv-src plv-fusion" role="status"></p>' : ''}
      ${link?.monitorTwin ? '<figure class="plv-twin"><canvas width="300" height="85" aria-label="Expected deposited toolpath in three dimensions" hidden></canvas><figcaption class="plv-src" role="status"></figcaption></figure>' : ''}</div>
    ${embedded ? '' : `<div class="plv-foot"><button type="button" class="plv-screen"${twin && hooks.openScreen ? '' : ' hidden'}>Printer screen</button><button type="button" class="plv-close">Close</button></div>`}`;
  (container || document.body).append(el);
  const $ = s => el.querySelector(s);
  const pic = $('.plv-pic'), cam = $('.plv-cam'), render = $('.plv-render'), ph = $('.plv-ph'), note = $('.plv-note'), allowBtn = $('.plv-allow');
  const age = $('.plv-age'), badge = $('.plv-badge'), jobEl = $('.plv-job'), bar = $('.plv-bar'), timeEl = $('.plv-time');
  const issuesEl = $('.plv-issues'), hintEl = $('.plv-hint'), srcEl = $('.plv-src');
  const fusionEl = $('.plv-fusion'), twinEl = $('.plv-twin'), interventionEl = $('.plv-intervention');
  const stateEl = $('.plv-state');
  let reportedState = '';
  const twinView = twinEl ? createShadowTwinView(twinEl, machine, EDITION, () => { if (!closed) paint(); }) : null;
  const est = createTimeLeft();
  let closed = false, picTimer = 0, ageTimer = 0, useImg = false, objUrl = '', lastPicOk = 0, picTried = false;
  let hdrAt = null, hdrExp = null, lastRow = null, rowSeenAt = 0, lastSig = '';

  const doorUp = () => !!link && (link.mode === 'live' || link.mode === 'images');
  const rowNow = () => link?.mode === 'live' ? link.statusOf(name) : null;
  const simReport = () => machine ? bus.get(topic.report(id)) || null : null;
  const placeWords = () => who.doorP?.site ? siteWords(who.doorP.site) : '';
  const modelWords = () => who.doorP ? modelName(who.doorP) : machine ? MODEL_NAMES[String(machine.model).toUpperCase()] || machine.model : '';

  // What is shown right now: 'door' (the door's status), 'sim' (practice: the simulated printer), 'wait' (no status yet).
  function source(row) { return row ? 'door' : practice && machine ? 'sim' : 'wait'; }

  function paint() {
    if (closed) return;
    who.doorP = link?.printers?.find(p => twinId(p.name) === id) || who.doorP;
    const row = rowNow();
    if (row && row !== lastRow) { lastRow = row; rowSeenAt = Date.now(); est.add(row.percent, rowSeenAt, String(row.subtask || '')); }
    const src = source(row);
    let vm;
    if (src === 'door') vm = viewModel({name, model: who.doorP?.model}, row, {sent: sentJobFor(name, row), estimate: est.estimate(), modelWords: modelWords(), placeWords: placeWords()});
    else if (src === 'sim') vm = simViewModel({name, model: machine.model, modelWords: modelWords()}, simReport() || {gcode_state: 'IDLE'});
    else vm = {...viewModel({name}, null, {modelWords: modelWords(), placeWords: placeWords()}), state: link ? CONN_WORDS[connState(link)].chip : 'No status'};
    el.dataset.src = src;
    el.dataset.kind = src === 'wait' ? (doorUp() ? 'unknown' : 'wait') : vm.kind;
    $('.plv-title b').textContent = vm.name;
    $('.plv-title small').textContent = [vm.model, src === 'sim' ? 'Simulation' : vm.place].filter(Boolean).join(' · ');
    reportedState = src === 'wait' && doorUp() ? 'No live status' : vm.state;
    if (!fusionEl) stateEl.textContent = reportedState;
    jobEl.hidden = !vm.job && vm.percent == null;
    jobEl.querySelector('span').textContent = vm.job ? vm.job : vm.percent != null ? 'Job name not reported' : '';
    jobEl.querySelector('b').textContent = vm.percent != null ? `${vm.percent}%` : '';
    bar.hidden = vm.percent == null; bar.value = vm.percent ?? 0;
    bar.setAttribute('aria-label', vm.percent != null ? `Print progress ${vm.percent}%` : 'Print progress');
    timeEl.hidden = !vm.time; timeEl.textContent = vm.time?.text || ''; timeEl.dataset.kind = vm.time?.kind || '';
    const issuesHtml = vm.issues.map(i => `<li data-tone="${i.tone}" data-kind="${esc(i.kind)}">${i.more
      ? `<details><summary>${esc(i.text)}</summary><p>${esc(i.more)}</p></details>` : esc(i.text)}</li>`).join('');
    if (issuesHtml !== issuesEl.dataset.sig) {   // a <details> someone opened stays open while nothing changes
      issuesEl.dataset.sig = issuesHtml; issuesEl.innerHTML = issuesHtml;
    }
    issuesEl.hidden = !vm.issues.length;
    hintEl.hidden = !vm.hint; hintEl.textContent = vm.hint;
    srcEl.hidden = src === 'door';
    srcEl.textContent = src === 'sim' ? 'Simulated printer: practice prints only, no live camera.'
      : doorUp() ? "The door hasn't sent this printer's status yet." : '';
    if (!srcEl.textContent) srcEl.hidden = true;
    paintFusion();
    paintPicture(vm, src);
    const sig = [el.offsetHeight, vm.issues.length, vm.job, vm.time?.text, vm.hint, src].join('|');
    if (sig !== lastSig) { lastSig = sig; fit(); }
  }

  function paintFusion() {
    if (!fusionEl) return;
    const result = link.fusionStatusOf(name);
    const text = fusionStatusText(result);
    if (fusionEl.textContent !== text) fusionEl.textContent = text;
    const alarm = evaluateIntervention(result);
    const warning = interventionText(alarm);
    const actionRequired = alarm.status === 'action_required';
    if (interventionEl.textContent !== warning) {
      interventionEl.setAttribute('role', actionRequired ? 'alert' : 'status');
      interventionEl.textContent = warning;
    }
    el.toggleAttribute('data-action-required', actionRequired);
    const state = actionRequired ? 'Action required' : reportedState;
    if (stateEl.textContent !== state) stateEl.textContent = state;
    twinView?.update(result);
  }

  // The picture area: the door's picture, Chrome's Allow card (the same words and state as the camera tiles), the door's
  // connection words, or the simulated printer's picture.
  function paintPicture(vm, src) {
    const up = doorUp();
    const w = link && !up ? doorNoteWords(link) : null;
    const showNote = !!w && (w.kind === 'waiting' || (w.kind === 'off' && !(practice && machine)));
    note.hidden = !showNote;
    if (showNote) {
      note.querySelector('b').textContent = w.title;
      note.querySelector('b + span').textContent = w.more;
      allowBtn.hidden = !w.button; allowBtn.textContent = w.button || '';
      allowBtn.toggleAttribute('aria-disabled', !!link.asking);
    }
    const simPic = !up && practice && machine && !showNote && link?.mode !== 'checking';
    render.hidden = !simPic;
    if (simPic && !render.getAttribute('src')) { const u = hooks.picture?.(id); if (u) render.src = String(u); }
    badge.hidden = src !== 'sim';
    badge.textContent = up ? 'Simulated status' : 'Simulation';
    if (!up) { cam.hidden = true; age.hidden = true; }
    ph.hidden = showNote || (up && !cam.hidden) || simPic;
    if (!ph.hidden) ph.textContent = up ? (picTried ? "This device can't load the picture right now" : 'Loading picture…')
      : link && link.mode === 'checking' ? CONN_WORDS.connecting.tile : !link ? 'No camera' : (CONN_WORDS[connState(link)]?.tile || '');
    if (simPic) ph.hidden = true;
    pic.disabled = !(up && !cam.hidden);
    paintAge(vm);
  }
  function frameAtNow() {
    if (hdrAt != null) return hdrAt;
    const row = lastRow;
    if (num(row?.frame_at) != null) return num(row.frame_at);
    if (num(row?.age_s) != null && rowSeenAt) return rowSeenAt / 1000 - num(row.age_s);
    return null;
  }
  function paintAge() {
    if (cam.hidden || !doorUp()) { age.hidden = true; return; }
    const a = pictureAgeWords(frameAtNow(), Date.now(), hdrExp);
    age.hidden = false; age.textContent = a.text; age.dataset.age = a.state;
  }

  // ---- The door's picture, about every 5 s while the view is open --------------------------------------------------------
  function swap(url) {
    cam.src = url; cam.hidden = false;
    if (objUrl && objUrl !== url) URL.revokeObjectURL(objUrl);
    objUrl = url.startsWith('blob:') ? url : '';
  }
  function viaImg(url) {
    return new Promise(done => {
      const probe = new Image();
      const late = setTimeout(() => { probe.onload = probe.onerror = null; probe.removeAttribute('src'); done(false); }, IMG_MS);
      probe.onload = () => { clearTimeout(late); if (!closed) swap(probe.src); hdrAt = null; hdrExp = null; done(true); };
      probe.onerror = () => { clearTimeout(late); done(false); };
      probe.src = url;
    });
  }
  // fetch first, so the door's x-frame-at / x-frame-expires headers can be read; an <img> when the browser won't let this
  // page read the answer (no cross-origin header).
  async function viaFetch(url) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const t = setTimeout(() => ac?.abort(), IMG_MS);
    try {
      const r = await fetch(url, {mode: 'cors', credentials: 'same-origin', cache: 'no-store', ...(ac ? {signal: ac.signal} : {})});
      if (!r.ok || !/^image\//i.test(r.headers.get('Content-Type') || '')) return false;
      const blob = await r.blob();
      if (closed) return false;
      swap(URL.createObjectURL(blob));
      hdrAt = num(r.headers.get('x-frame-at')); hdrExp = num(r.headers.get('x-frame-expires'));
      return true;
    } catch (e) {
      if (e?.name !== 'AbortError') useImg = true;   // the browser refused to hand the answer over: pictures as <img> from now on
      return false;
    } finally { clearTimeout(t); }
  }
  async function loadPic() {
    clearTimeout(picTimer); picTimer = 0;
    if (closed) return;
    if (!doorUp() || document.hidden) { picTimer = setTimeout(loadPic, 2500); return; }
    const url = link.camUrl(name);
    let ok = !useImg && link.mode === 'live' && await viaFetch(url);   // 'images': the door sends no cross-origin header, so <img> only
    if (!ok && (useImg || link.mode !== 'live') && !closed) ok = await viaImg(url);
    if (closed) return;
    picTried = true;
    if (ok) { lastPicOk = Date.now(); link.seen?.(); }
    else if (!lastPicOk || Date.now() - lastPicOk > KEEP_PIC_MS) { cam.hidden = true; lastPicOk = 0; }
    paint();
    picTimer = setTimeout(loadPic, ok ? PIC_MS : PIC_RETRY_MS);
  }

  // ---- Place on screen -------------------------------------------------------------------------------------------------
  const rectOf = node => { if (!node || node.hidden || getComputedStyle(node).display === 'none') return null; const r = node.getBoundingClientRect(); return r.height > 0 && r.width > 0 ? r : null; };
  function fit() {
    if (closed || embedded) return;
    const head = rectOf(document.querySelector('#workshop > .header')), tabs = rectOf(document.getElementById('workflow'));
    const top = head ? Math.max(0, head.bottom) : 0, bottomEdge = tabs ? Math.min(innerHeight, tabs.top) : innerHeight;
    if (style !== 'card') { el.style.top = `${top}px`; el.style.bottom = `${Math.max(0, innerHeight - bottomEdge)}px`; return; }
    const ctr = rectOf(document.getElementById('controls')), vp = rectOf(document.getElementById('viewport'));
    let edge = bottomEdge;
    if (ctr && ctr.top > top + 120 && ctr.top < edge) edge = ctr.top;
    if (vp && vp.bottom < edge && vp.bottom - top > 360) edge = vp.bottom;
    el.style.bottom = `${Math.max(0, innerHeight - edge + 8)}px`;
    const room = Math.max(220, Math.floor((edge - 8 - top) * 0.64));
    el.style.maxHeight = `${room}px`;
    // Fit by shrinking: the picture gives up its height first (never under 64 px).
    let picH = Math.max(64, Math.min(220, Math.round(room * 0.46)));
    el.style.setProperty('--plv-pic', `${picH}px`);
    const over = el.scrollHeight - room;
    if (over > 0) { picH = Math.max(64, picH - over); el.style.setProperty('--plv-pic', `${picH}px`); }
  }

  // ---- Wiring -------------------------------------------------------------------------------------------------------------
  const close = () => {
    if (closed) return;
    closed = true; clearTimeout(picTimer); clearInterval(ageTimer);
    twinView?.close();
    unsub?.(); link?.need?.('live-view', false); screenWatch?.disconnect();
    if (style === 'card') hooks.cardOff?.();
    removeEventListener('resize', fit); document.removeEventListener('keydown', escKey); document.removeEventListener('visibilitychange', onVis);
    if (objUrl) URL.revokeObjectURL(objUrl);
    el.remove();
    if (current?.el === el) current = null;
  };
  const escKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  const onVis = () => { if (!document.hidden && !closed && doorUp()) loadPic(); };
  $('.plv-close')?.addEventListener('click', close);
  $('.plv-screen')?.addEventListener('click', () => { const open = hooks.openScreen; close(); open?.(id); });
  allowBtn.addEventListener('click', e => { e.stopPropagation(); if (!link?.asking) link?.allow?.(); });   // inside the tap: Chrome asks
  allowBtn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); allowBtn.click(); } });
  pic.addEventListener('click', e => { if (e.target.closest('.plv-allow')) return; if (doorUp() && !cam.hidden) openDoorCam(name, link); });
  if (!embedded) document.addEventListener('keydown', escKey);
  document.addEventListener('visibilitychange', onVis);
  addEventListener('resize', fit);
  const unsub = link?.subscribe?.(() => { paint(); if (doorUp() && !picTimer) loadPic(); });
  // Another tab or screen of the app closes this view.
  const shopEl = document.getElementById('workshop');
  const screenWatch = !embedded && shopEl && typeof MutationObserver === 'function' ? new MutationObserver(close) : null;
  screenWatch?.observe(shopEl, {attributes: true, attributeFilter: ['data-screen']});
  if (style === 'card') hooks.cardOn?.(id, close);
  link?.need?.('live-view', true);
  if (link && doorUp()) loadPic(); else if (link) picTimer = setTimeout(loadPic, 1000);
  // Simulated printers change every frame; the view reads them twice a second. The picture age counts every second.
  ageTimer = setInterval(() => {
    if (source(rowNow()) === 'sim') paint();
    else { paintAge(); paintFusion(); }
  }, 1000);
  paint(); fit();
  requestAnimationFrame(() => fit());
  current = {el, name, style, close};
  return {element: el, close};
}
