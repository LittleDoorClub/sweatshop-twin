// Printer cameras from Gabe's printer door (20 Dec 2026, Claude, printer-cams-slicing session).
// Orchestrator 3 relaying Anthony, 20 Dec 2026 (summary): every printer camera viewable in the app through Gabe's
// real printer door; Gabe's build (and the coming employee build) only. Pictures are stills that refresh while a tile
// is on screen (an <img> needs no cross-origin header, so this works before the door sends one).
// Read only: nothing here sends anything to a printer.
import {injectCss} from './printer-cams-css.mjs';
import {doorLink, stateWords, stateShort, stateKind, modelName, siteWords, inShop, twinId, isHeld, holdShort, holdFull, connState, CONN_WORDS, FINISH_HINT, isFinished} from './door-link.mjs';
import {simulatedBy} from '../b19/control-gate.mjs';
import {machines} from '../machines.mjs';

const TILE_MS = 8000, ZOOM_MS = 2500, RETRY_MS = 30000;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const OFF_TEXT = 'Turn on Tailscale to see the live printers';
const OFF_MORE = "The printer cameras come from Gabe's own network. Turn on the Tailscale app on this device, then come back here. If the browser asked about devices on your local network, choose Allow.";
// Through the app's own route (link.via 'tunnel'), 'off' means neither the door nor the app's route answered this device.
// Worded for what is known (21 Dec 2026; Maya's audit at 2:50 AM, relayed by the coordinator: the door had fresh pictures
// while the app called every camera offline and blamed the door): this device isn't reaching the door.
const AWAY = {title: "This device can't reach Gabe's printer door right now", more: "The door itself may be fine. The pictures come straight from the door over the shop's private network (Tailscale), so this device has to be on it; they also come through the app's own link when that is working.", chip: CONN_WORDS.offline.chip, ph: CONN_WORDS.offline.tile};
const doorAway = link => link?.mode === 'off' && link.via === 'tunnel';   // named so it can't clash with doorStripHtml's own 'away' list
// One state for the tiles, the status line and Gabe's shop pill (door-link.mjs connState and CONN_WORDS, 21 Dec 2026).
const tileWords = link => CONN_WORDS[connState(link)];
// Chrome's local-network question (door-link.mjs: link.access, link.asking, link.allow()), 21 Dec 2026.
const WAIT_TEXT = "This device hasn't been allowed to reach Gabe's printer door yet";
function waitWords(link) {
  if (link.asking) return {title: 'Chrome is asking', more: "Choose Allow in Chrome's box near the address bar, so this app can reach Gabe's printers.", button: 'Waiting for your answer…'};
  if (link.access === 'denied') return {title: "Chrome is blocking Gabe's printers for this app", more: 'To fix it: tap the icon left of the web address, then Site settings, then Local network access: Allow. Then reload this page.', button: ''};
  if (link.access === 'prompt') return {title: "Allow this app to reach Gabe's printers", more: "Chrome will ask to let this app reach devices on your local network (Gabe's printers). Tap Allow.", button: 'Allow'};
  return {title: WAIT_TEXT, more: "The door didn't answer this device in time. If the browser asks about devices on your local network, choose Allow. This device has to be on the shop's private network (Tailscale).", button: 'Try again'};
}
// A printer's live view (printer-live.mjs, printer-live-view kit, 21 Dec 2026) shows the same note as this camera list:
// Chrome's Allow card while the door waits for the permission, the shop-network words when it is off.
export function doorNoteWords(link) {
  if (!link) return null;
  if (link.mode === 'waiting') return {kind: 'waiting', ...waitWords(link)};
  if (link.mode === 'off') return doorAway(link) ? {kind: 'off', title: AWAY.title, more: AWAY.more, button: ''} : {kind: 'off', title: OFF_TEXT, more: OFF_MORE, button: ''};
  return null;
}
// A tap on a camera tile asks for the printer's live view; printer-live.mjs answers. Returns false when nothing did.
function openLiveView(name, link) {
  const ask = new CustomEvent('printerlive', {cancelable: true, detail: {name, link}});
  document.dispatchEvent(ask);
  return ask.defaultPrevented;
}
const IMG_MS = 8000;   // a picture that hasn't come in 8 s is given up (Chrome holds one it hasn't been allowed to load)
// The camera as the door itself reports it: frame_at (when the door last got a picture, in seconds) and stale.
const camFresh = row => !!row && !row.stale && Number.isFinite(row.frame_at) && Date.now() / 1000 - row.frame_at < 600;
const noPicWords = row => camFresh(row) ? "Camera is on at the door; this device can't load the picture" : row?.stale ? "The door's last picture is old" : "This device can't load the picture";

const CSS = `
.pcam-door .pcam-note{border:1px solid #6b5a1d;background:#2b2511;color:#fff1b8;border-radius:10px;padding:10px 12px;margin:0 0 10px;font-size:13px}
.pcam-door .pcam-note b{display:block;font-size:15px;margin-bottom:2px}
.pcam-door .pcam-allow{display:block;margin-top:8px;min-height:44px;padding:0 20px;border:0;border-radius:10px;background:#ffd24a;color:#1c1504;font:700 15px system-ui,-apple-system,sans-serif}
.pcam-door .pcam-allow[hidden]{display:none}.pcam-door .pcam-allow:disabled{opacity:.7}
.pcam-door .pcam-group{margin:4px 0 6px;font:700 13px system-ui,-apple-system,sans-serif;color:#cfe0d8;display:flex;gap:6px;align-items:baseline}
.pcam-door .pcam-group small{font-weight:400;color:#a7b3b8}
.pcam-door .pcam-grid+.pcam-group{margin-top:14px}
.pcam-tile[data-state=busy] .pcam-chip{background:#2d6cdf;color:#fff;font-weight:700}
.pcam-tile[data-state=done] .pcam-chip{background:#19b36b;color:#04140d;font-weight:700}
.pcam-tile[data-state=idle] .pcam-chip{background:#3d5a4c;color:#e6f5ec}
.pcam-tile[data-state=unavail] .pcam-chip{background:#4a3f3d;color:#f1d9d5}
.pcam-tile[data-state=held] .pcam-chip{background:#e0a030;color:#1c1204;font-weight:700}
.pcam-door .pcam-hold{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;padding:0 8px;margin-bottom:7px;
  color:#ffd48a;font:600 11.5px/1.3 system-ui,-apple-system,sans-serif;text-align:left}
.pcam-door .pcam-hold[hidden]{display:none}
.pcam-door .pcam-hint{display:block;padding:0 8px;margin-bottom:7px;color:#9ff0b4;font:600 12px/1.3 system-ui,-apple-system,sans-serif;text-align:left}
.pcam-door .pcam-hint[hidden]{display:none}
.pcam-door .pcam-safe{margin:0 0 8px;padding:8px 10px;border-radius:10px;background:#14253d;border:1px solid #8fb3e8;color:#dbe8ff;font:600 13px/1.3 system-ui,-apple-system,sans-serif}
.pcam-door .pcam-safe[hidden]{display:none}
.door-why{margin-top:6px;color:#ffd48a}.door-why summary{cursor:pointer;font-weight:700}
.door-why p{margin:6px 0 0;color:#e8edef;font-size:12.5px;line-height:1.4;max-height:30vh;overflow:auto}
.pcam-door .pcam-cap{grid-template-areas:'n n' 'm c'}
.pcam-door .pcam-cap b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pcam-zoom.door-zoom{grid-template-rows:auto auto minmax(0,1fr);background:#080c0e;align-items:start}
.pcam-zoom.door-zoom img{align-self:start;max-height:100%}
.pcam-zoom-state{padding:0 4px 8px;color:#cfe0d8;font:13px system-ui,sans-serif}
.pcam-zoom[data-off] .pcam-zoom-state{color:#fff1b8}
.door-strip{min-width:0;flex:none}
.door-strip-label{flex:0 0 auto;align-self:center;max-width:7.5em;font-size:.7rem;line-height:1.15;font-weight:700;color:var(--device-muted,#a7b3b8);white-space:normal}
.door-strip-label small{display:block;font-weight:400}
.door-strip-row{display:flex;align-items:center;gap:5px;overflow-x:auto;scrollbar-width:none;padding:1px 0}
.door-strip-row::-webkit-scrollbar{display:none}
.door-chip{appearance:none;flex:0 0 auto;display:flex;align-items:center;gap:5px;min-height:34px;padding:0 10px;border-radius:99px;
  border:1px solid var(--device-line,#3b4a52);background:#1f3433;color:inherit;font:600 12px system-ui,-apple-system,sans-serif;white-space:nowrap}
.door-chip i{width:8px;height:8px;border-radius:50%;background:#8a979c;flex:0 0 auto}
.door-chip[data-state=busy] i{background:#4f8dff}.door-chip[data-state=done] i{background:#19b36b}
.door-chip[data-state=bad] i{background:#e0574b}.door-chip[data-state=idle] i{background:#9fd3b5}
.door-chip[data-state=held] i{background:#e0a030}
.door-chip small{font-weight:400;opacity:.8}
.door-real{position:absolute;left:4px;top:4px;z-index:1;max-width:calc(100% - 8px);padding:1px 6px;border-radius:99px;
  font:700 .6rem/1.4 system-ui,-apple-system,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  background:#47575c;color:#fff;pointer-events:none}
.door-real[data-state=busy]{background:#2d6cdf}.door-real[data-state=done]{background:#13895a}
.door-real[data-state=bad]{background:#b8443a}.door-real[data-state=idle]{background:#3d6b57}
.door-real[data-state=held]{background:#b8741a}
.door-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
#workshop[data-fleet] .door-chip{background:white;color:#172d2c;border-color:#d0dcdb;box-shadow:0 1px 2px #1429210a}
#workshop[data-fleet] .door-chip:active{background:#d9f1ec;border-color:#45897f}
#workshop[data-fleet] .door-strip-label{color:#3f5754}
`;
function injectDoorCss(doc = document) {
  injectCss(doc);
  if (doc.getElementById('door-cams-css')) return;
  const s = doc.createElement('style'); s.id = 'door-cams-css'; s.textContent = CSS; doc.head.append(s);
}

// Group printers by where they are: the shop first (the twin's order; shop printers not in the twin yet come last),
// then Gabe's house, then anywhere else.
const SHOP_ORDER = ['vampire', 'werewolf', 'bones', 'hawk', 'titan-1', 'titan-2', 'titan-4', 'godzilla-2'];
const inTwin = p => machines.some(m => m.id === twinId(p.name));
const shopRank = p => { const id = twinId(p.name), i = SHOP_ORDER.indexOf(id); if (i >= 0) return i; const j = machines.findIndex(m => m.id === id); return j >= 0 ? 20 + j : 50; };
function groups(printers) {
  const by = new Map();
  for (const p of printers) { const k = inShop(p) ? 'Sweatshop' : (p.site || 'Other'); if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
  const order = k => k === 'Sweatshop' ? 0 : /^home$/i.test(k) ? 1 : 2;
  const keys = [...by.keys()].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  return keys.map(k => {
    const list = by.get(k);
    if (k === 'Sweatshop') list.sort((a, b) => shopRank(a) - shopRank(b) || a.name.localeCompare(b.name));
    return {site: k, label: siteWords(k), list};
  });
}

export function mountDoorCams(root, link = doorLink()) {
  injectDoorCss();
  const wrap = document.createElement('section'); wrap.className = 'pcam pcam-door'; wrap.setAttribute('aria-label', 'Printer cameras');
  wrap.innerHTML = `<header class="pcam-head"><b>Printer cameras</b><span class="pcam-link" role="status">checking…</span></header>
    <div class="pcam-note" role="note" hidden><b></b><span></span><button type="button" class="pcam-allow" hidden></button></div>
    <p class="pcam-safe" role="note" hidden>Safety is on (menu): your printer taps are simulated. The pictures and status are real.</p><div class="pcam-body"></div>`;
  root.append(wrap);
  const linkEl = wrap.querySelector('.pcam-link'), note = wrap.querySelector('.pcam-note'), body = wrap.querySelector('.pcam-body');
  const allowBtn = wrap.querySelector('.pcam-allow'), safeEl = wrap.querySelector('.pcam-safe');
  allowBtn.addEventListener('click', () => { link.allow?.(); });   // inside the tap: Chrome's question comes from it
  const tiles = new Map();
  let alive = true, layout = '';
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => {
    for (const e of es) { const t = tiles.get(e.target.dataset.name); if (!t) continue; t.visible = e.isIntersecting; if (t.visible) poll(t); else clearTimeout(t.timer); }
  }, {rootMargin: '80px'}) : null;

  function build() {
    const sig = link.printers.map(p => p.name + '|' + p.site).join();
    if (sig === layout) return; layout = sig;
    for (const t of tiles.values()) { clearTimeout(t.timer); io?.unobserve(t.el); }
    tiles.clear(); body.textContent = '';
    for (const g of groups(link.printers)) {
      const h = document.createElement('div'); h.className = 'pcam-group'; h.dataset.site = g.site;
      h.innerHTML = `${esc(g.label)} <small>${g.list.length} printer${g.list.length === 1 ? '' : 's'}</small>`;
      const grid = document.createElement('div'); grid.className = 'pcam-grid';
      body.append(h, grid);
      for (const p of g.list) {
        const el = document.createElement('button'); el.type = 'button'; el.className = 'pcam-tile'; el.dataset.name = p.name; el.dataset.state = 'unknown';
        el.innerHTML = `<span class="pcam-pic"><img alt="${esc(p.name)} camera" decoding="async" hidden><span class="pcam-ph">Connecting…</span></span>
          <span class="pcam-cap"><b>${esc(p.name)}</b><small>${esc(modelName(p))}</small><em class="pcam-chip">…</em></span><span class="pcam-hold" hidden></span><span class="pcam-hint" hidden></span>`;
        grid.append(el);
        const t = {p, el, img: el.querySelector('img'), ph: el.querySelector('.pcam-ph'), chip: el.querySelector('.pcam-chip'), hold: el.querySelector('.pcam-hold'), hint: el.querySelector('.pcam-hint'),
          visible: !io, busy: false, timer: 0, lastOk: 0, fails: 0};
        tiles.set(p.name, t);
        el.addEventListener('click', () => { if (!openLiveView(p.name, link)) openDoorCam(p.name, link); });   // printer-live-view kit, 21 Dec 2026
        io?.observe(el);
      }
    }
  }
  function label(t) {
    const row = link.mode === 'live' ? link.statusOf(t.p.name) : null;
    const held = isHeld(row);
    t.hold.hidden = !held; t.hold.textContent = held ? `On hold: ${holdShort(row)}` : '';
    const fin = !held && isFinished(row);   // Codex's note, 21 Dec 2026 (relayed by orchestrator 4): text only
    t.hint.hidden = !fin; t.hint.textContent = fin ? FINISH_HINT : '';
    if (held) { t.el.dataset.state = 'held'; t.chip.textContent = 'On hold'; return; }   // the door's hold comes first, even with no picture
    if (link.mode === 'off') { t.el.dataset.state = 'unknown'; t.chip.textContent = 'Tailscale off'; t.chip.textContent = tileWords(link).chip; return; }
    if (link.mode === 'waiting') { t.el.dataset.state = 'wake'; t.chip.textContent = tileWords(link).chip; return; }
    // The printer's own state from the door comes first, even when this device can't load its picture (21 Dec 2026).
    if (row) { t.el.dataset.state = stateKind(row) === 'unknown' ? 'unknown' : stateKind(row); t.chip.textContent = stateShort(row); return; }
    if (!t.lastOk && t.fails) { t.el.dataset.state = 'unavail'; t.chip.textContent = "Can't load"; return; }
    t.el.dataset.state = t.lastOk ? 'live' : 'wake'; t.chip.textContent = t.lastOk ? 'LIVE' : 'Connecting…';
  }
  function poll(t) {
    if (!alive || t.busy || !t.visible || !['images', 'live'].includes(link.mode) || document.hidden) return;
    t.busy = true; clearTimeout(t.timer);
    const probe = new Image();
    const done = ok => {
      t.busy = false;
      if (ok) { t.img.src = probe.src; t.lastOk = Date.now(); t.fails = 0; t.img.hidden = false; t.ph.hidden = true; }
      else {
        t.fails++;
        if (!t.lastOk || Date.now() - t.lastOk > 60000) { t.img.hidden = true; t.ph.hidden = false; t.ph.textContent = noPicWords(link.mode === 'live' ? link.statusOf(t.p.name) : null); t.lastOk = 0; }
      }
      label(t);
      if (alive && t.visible) t.timer = setTimeout(() => poll(t), ok ? TILE_MS : RETRY_MS);
    };
    const late = setTimeout(() => { probe.onload = probe.onerror = null; probe.removeAttribute('src'); done(false); }, IMG_MS);   // never sit on a held picture
    probe.onload = () => { clearTimeout(late); link.seen?.(); done(true); }; probe.onerror = () => { clearTimeout(late); done(false); };
    probe.src = link.camUrl(t.p.name);
  }
  function update() {
    if (!alive) return;
    build();
    safeEl.hidden = simulatedBy() !== 'safety';   // Anthony's safety switch (21 Dec 2026): these views say their controls are simulated
    const off = link.mode === 'off', waiting = link.mode === 'waiting';
    note.hidden = !off && !waiting;
    const w = waiting ? waitWords(link) : null;
    note.querySelector('b').textContent = waiting ? w.title : doorAway(link) ? AWAY.title : OFF_TEXT;
    note.querySelector('span').textContent = waiting ? w.more : doorAway(link) ? AWAY.more : OFF_MORE;
    allowBtn.hidden = !w?.button; allowBtn.textContent = w?.button || ''; allowBtn.disabled = !!link.asking;
    linkEl.dataset.state = off || waiting ? 'signin' : link.mode === 'checking' ? '' : 'up';
    linkEl.textContent = {checking: 'checking…', waiting: 'waiting for permission', off: 'Tailscale off', images: "Gabe's printer door connected", live: "Gabe's printer door · live status"}[link.mode] || '';
    if (!['live', 'images'].includes(link.mode)) linkEl.textContent = tileWords(link).head;   // the same state as the pill and the tiles (21 Dec 2026)
    for (const t of tiles.values()) {
      if (off || waiting) { clearTimeout(t.timer); t.timer = 0; t.img.hidden = true; t.ph.hidden = false; t.ph.textContent = off ? 'Turn on Tailscale' : tileWords(link).tile; t.ph.textContent = tileWords(link).tile; t.lastOk = 0; t.fails = 0; }
      if (link.mode === 'checking' && !t.lastOk) { t.img.hidden = true; t.ph.hidden = false; t.ph.textContent = tileWords(link).tile; }   // connecting… (a slow first answer isn't a permission matter)
      label(t);
      if (!off && !waiting && t.visible && !t.timer && !t.busy) poll(t);
    }
  }
  const unsub = link.subscribe(update);
  link.need('cameras', true);
  const onVis = () => { if (!document.hidden) for (const t of tiles.values()) if (t.visible) poll(t); };
  document.addEventListener('visibilitychange', onVis);
  return {
    element: wrap, tiles,
    destroy() {
      alive = false; unsub(); link.need('cameras', false); io?.disconnect(); document.removeEventListener('visibilitychange', onVis);
      for (const t of tiles.values()) clearTimeout(t.timer); wrap.remove();
    },
  };
}

// One printer's camera, big, refreshing every few seconds (from a camera tile or the Printers screen's strip).
export function openDoorCam(name, link = doorLink()) {
  if (!link) return null;
  injectDoorCss();
  document.querySelector('.pcam-zoom')?.remove();
  const p = link.printers.find(x => x.name === name) || {name};
  const dlg = document.createElement('div'); dlg.className = 'pcam-zoom door-zoom'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', `${p.name} camera`);
  dlg.innerHTML = `<div class="pcam-zoom-bar"><b>${esc(p.name)}</b><small>${esc(modelName(p))} · ${esc(siteWords(p.site))}</small><button type="button" aria-label="Close">✕</button></div>
    <div class="pcam-zoom-state"><span role="status"></span><details class="door-why" hidden><summary>Why it's on hold</summary><p></p></details></div><img alt="${esc(p.name)} camera picture" hidden>`;
  document.body.append(dlg);
  const img = dlg.querySelector('img'), st = dlg.querySelector('.pcam-zoom-state > span'), why = dlg.querySelector('.door-why');
  let stop = false, timer = 0, ok = 0, tried = false;
  const words = () => {
    dlg.toggleAttribute('data-off', link.mode === 'off' || link.mode === 'waiting');
    if (link.mode === 'off') { st.textContent = (doorAway(link) ? AWAY.title : OFF_TEXT) + '.'; why.hidden = true; return; }
    if (link.mode === 'waiting') { const w = waitWords(link); st.textContent = w.title + '. ' + (w.button === 'Allow' ? 'Tap Allow on the camera list.' : w.more); why.hidden = true; return; }
    const row = link.mode === 'live' ? link.statusOf(p.name) : null;
    const held = isHeld(row), full = held ? holdFull(row) : '';
    why.hidden = !full || full === holdShort(row);
    if (!why.hidden && why.querySelector('p').textContent !== full) why.querySelector('p').textContent = full;
    const age = row && Number.isFinite(row.frame_at) ? Math.max(0, Math.round(Date.now() / 1000 - row.frame_at)) : null;
    st.textContent = (row && !held && isFinished(row) ? FINISH_HINT + ' · ' : row ? stateWords(row) + ' · ' : '') + (!tried ? 'Loading picture…' : ok ? (age !== null && age < 3600 ? `picture from ${age} s ago` : 'picture refreshes every few seconds')
      : noPicWords(row));
  };
  const loop = () => {
    if (stop) return;
    if (link.mode === 'off' || link.mode === 'waiting' || document.hidden) { words(); timer = setTimeout(loop, ZOOM_MS * 2); return; }
    const q = new Image();
    q.onload = () => { if (stop) return; tried = true; img.src = q.src; img.hidden = false; ok = Date.now(); words(); timer = setTimeout(loop, ZOOM_MS); };
    q.onerror = () => { if (stop) return; tried = true; if (!ok || Date.now() - ok > 60000) { img.hidden = true; ok = 0; } words(); timer = setTimeout(loop, ZOOM_MS * 4); };
    q.src = link.camUrl(p.name);
    const late = setTimeout(() => { const f = q.onerror; q.onload = q.onerror = null; q.removeAttribute('src'); f?.(); }, IMG_MS);   // never sit on a held picture
    q.addEventListener('load', () => { clearTimeout(late); link.seen?.(); }); q.addEventListener('error', () => clearTimeout(late));
  };
  const unsub = link.subscribe(words);
  link.need('zoom', true);
  loop();
  const close = () => { stop = true; clearTimeout(timer); unsub(); link.need('zoom', false); img.removeAttribute('src'); dlg.remove(); document.removeEventListener('keydown', escKey); };
  const escKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', escKey);
  dlg.querySelector('button').addEventListener('click', close);
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  return {close, element: dlg};
}

// Printers screen: the printers that are not in the 3D shop (Gabe's house, and shop printers the twin doesn't have yet,
// such as Titan-4 on 20 Dec 2026), as one row of chips (tap = that printer's camera).
// {homePrinters: false} (21 Dec 2026): leave out the printers at site Home, for apps whose Printers list has a Shop | Home tab.
export function doorStripHtml(link = doorLink(), {homePrinters = true} = {}) {
  if (!link) return '';
  injectDoorCss();
  const away = link.printers.filter(p => !inTwin(p) && (homePrinters || !/^home$/i.test(p.site || '')));
  if (!away.length) return '';
  const off = link.mode === 'off' && !doorAway(link);
  const isHome = p => /^home$/i.test(p.site || '');
  away.sort((a, b) => Number(isHome(b)) - Number(isHome(a)));
  const home = away.filter(isHome).length, other = away.length - home;   // a shop printer not in the 3D shop yet counts in "+N" and its chip says "shop"
  const title = home ? `At Gabe's house · ${home}` + (other ? `+${other}` : '') : `Not in the 3D shop · ${away.length}`;
  const chips = away.map(p => {
    const row = link.mode === 'live' ? link.statusOf(p.name) : null;
    const where = (isHome(p) ? '' : ` <small>${esc(inShop(p) ? 'shop' : siteWords(p.site).replace(/^At /, ''))}</small>`) + (isHeld(row) ? ' <small>on hold</small>' : '');
    return `<button type="button" class="door-chip" data-action="doorCam:${esc(p.name)}" data-state="${row ? stateKind(row) : 'unknown'}"` +
      ` aria-label="${esc(p.name)}, ${esc(siteWords(p.site))}${row ? ', ' + esc(stateWords(row)) : ''}: open camera"><i aria-hidden="true"></i>${esc(p.name)}${where}</button>`;
  }).join('');
  return `<div class="door-strip" role="group" aria-label="${esc(title)}"><div class="door-strip-row"><span class="door-strip-label">${esc(title)}` +
    `<small>${off ? 'Turn on Tailscale' : doorAway(link) ? AWAY.ph : link.mode === 'waiting' ? 'tap Allow if asked' : 'tap for camera'}</small></span>${chips}</div></div>`;
}

// Printers screen: a twin printer's real status from the door (live mode only); the simulation stays as it is.
export function doorRealLine(id, link = doorLink()) {
  if (simulatedBy() === 'mode') return '';   // Gabe's copy in Simulation: no Real badges (21 Dec 2026, the selector and badges agree)
  // Gabe's app (21 Dec 2026, remote-control kit): a printer that was live says so when the door stops answering.
  if (!link || link.mode !== 'live') return globalThis.__b19DoorTwin?.isLive?.(id) ? '<small class="door-real" data-state="unknown" title="Real printer: the shop door is not answering">Offline</small>' : '';
  const p = link.printers.find(x => twinId(x.name) === id);
  const row = p ? link.statusOf(p.name) : null;
  const kind = stateKind(row);
  if (!row) return p || globalThis.__b19DoorTwin?.isLive?.(id)
    ? '<small class="door-real" data-state="unknown" title="Real printer: no recent status">No status</small>' : '';
  if (kind === 'unknown') return '<small class="door-real" data-state="unknown" title="Real printer: no recent status">No status</small>';   // a stale reading says so (21 Dec 2026)
  if (kind === 'held') return `<small class="door-real" data-state="held" title="Real printer: ${esc(stateWords(row))}">On hold<span class="door-sr">: ${esc(holdShort(row))}</span></small>`;
  const short = stateShort(row);
  const tagText = /^Printing (\d+%)$/.test(short) ? `Real ${short.slice(9)}` : {done: 'Real: done', bad: 'Real: error', idle: 'Real: idle'}[kind] || `Real: ${short.toLowerCase()}`;
  const tip = kind === 'done' && isFinished(row) ? FINISH_HINT : `Real printer: ${stateWords(row)}`;
  return `<small class="door-real" data-state="${stateKind(row)}" title="${esc(tip)}">${esc(tagText)}</small>`;
}
