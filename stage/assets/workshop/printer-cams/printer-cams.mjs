// Live pictures from the printers' own cameras, as a grid of tiles for the twin's Cameras screen.
// 20 Dec 2026 (Claude, printer-cams-slicing session). Same behaviour in both editions: Anthony, 19 Dec 2026
// (summary): everyone can use the cameras; only Gabe's app controls the real printers. Nothing here sends a command.
//
// Talks to  <base>/status, <base>/<name>/frame.jpeg, <base>/<name>/stream.mjpeg  (default base ../cam/printer, the
// existing camera link passes these to the shop computer's printer-camera bridge, behind the same sign-in as the Wyze cameras).
// A tile never says "offline" for a camera nobody has checked: Whale, 20 Dec 2026: "mark all six camera feeds as unknown, not offline".
export const SHOP_CAMERAS = [
  {name: 'vampire', label: 'Vampire', model: 'Bambu A1'}, {name: 'werewolf', label: 'Werewolf', model: 'Bambu A1'},
  {name: 'bones', label: 'Bones', model: 'Bambu A1'}, {name: 'hawk', label: 'Hawk', model: 'Bambu A1'},
  {name: 'titan-1', label: 'Titan-1', model: 'Bambu A2L'}, {name: 'titan-2', label: 'Titan-2', model: 'Bambu A2L'},
  {name: 'titan-4', label: 'Titan-4', model: 'Bambu A2L'}, // Gabe, 20 Dec 2026: in the shop
  {name: 'godzilla-2', label: 'Godzilla-2', model: 'Elegoo Giga'},
];
import {injectCss} from './printer-cams-css.mjs';
const POLL_MS = 1200, ZOOM_POLL_MS = 400;

// Default addresses sit next to the Wyze camera ones: like wyze/skyview-live.mjs, resolved from this file's own URL.
const HERE = name => new URL('../cam/' + name, import.meta.url).href;
export function mountPrinterCams(root, {base = HERE('printer'), cameras = SHOP_CAMERAS, loginUrl = HERE('login'), fetchImpl = null} = {}) {
  injectCss();
  const f = fetchImpl || ((u, o) => fetch(u, {credentials: 'same-origin', cache: 'no-store', ...o}));
  const wrap = document.createElement('section'); wrap.className = 'pcam'; wrap.setAttribute('aria-label', 'Printer cameras');
  wrap.innerHTML = `<header class="pcam-head"><b>Printer cameras</b><span class="pcam-link" role="status">checking…</span></header><div class="pcam-grid"></div>`;
  root.append(wrap);
  const grid = wrap.querySelector('.pcam-grid'), linkEl = wrap.querySelector('.pcam-link');
  const tiles = new Map();
  let linkState = 'checking', alive = true, statusTimer = 0;

  for (const c of cameras) {
    const t = document.createElement('button'); t.type = 'button'; t.className = 'pcam-tile'; t.dataset.name = c.name; t.dataset.state = 'unknown';
    t.innerHTML = `<span class="pcam-pic"><img alt="" decoding="async" hidden><span class="pcam-ph">No picture yet</span></span>
      <span class="pcam-cap"><b>${c.label}</b><small>${c.model}</small><em class="pcam-chip">Unknown</em></span>`;
    grid.append(t);
    tiles.set(c.name, {c, el: t, img: t.querySelector('img'), ph: t.querySelector('.pcam-ph'), chip: t.querySelector('.pcam-chip'), visible: false, busy: false, timer: 0, lastOk: 0, fails: 0});
    t.addEventListener('click', () => openZoom(c));
  }
  const setChip = (tile, state, text) => { tile.el.dataset.state = state; tile.chip.textContent = text; };

  async function checkLink() {
    try {
      const r = await f(`${base}/status`, {headers: {Accept: 'application/json'}, redirect: 'manual'});
      if (r.type === 'opaqueredirect' || r.status === 401 || r.status === 403) { linkState = 'signin'; }
      else if (!r.ok) linkState = 'down';
      else { const j = await r.json(); linkState = j.ok ? 'up' : 'down'; apply(j.printers || []); }
    } catch { linkState = 'down'; }
    linkEl.textContent = {up: 'shop computer connected', signin: 'sign-in needed', down: 'shop computer not connected yet', checking: 'checking…'}[linkState];
    linkEl.dataset.state = linkState;
    if (linkState === 'signin') for (const t of tiles.values()) { t.ph.innerHTML = `<a href="${loginUrl}?back=${encodeURIComponent(location.pathname)}">Sign in for cameras</a>`; setChip(t, 'unknown', 'Sign in'); }
    else if (linkState === 'down') for (const t of tiles.values()) { t.ph.textContent = 'No picture yet'; setChip(t, 'unknown', 'Unknown'); t.img.hidden = true; t.ph.hidden = false; }
    if (alive) statusTimer = setTimeout(checkLink, linkState === 'up' ? 15000 : 30000);
  }
  function apply(list) {
    const known = new Map(list.map(p => [p.name, p]));
    for (const [name, t] of tiles) {
      const p = known.get(name);
      if (!p) { t.known = false; t.ph.textContent = 'No camera set up on the shop computer yet'; setChip(t, 'unknown', 'Unknown'); t.img.hidden = true; t.ph.hidden = false; continue; }
      t.known = true; t.state = p.state;
      if (!t.lastOk) { t.ph.textContent = p.state === 'auth' ? 'The printer did not accept the camera sign-in' : p.state === 'offline' ? 'The camera did not answer' : 'Tap to wake the camera'; }
      if (!t.lastOk) setChip(t, p.state === 'auth' || p.state === 'offline' ? 'bad' : 'unknown', p.state === 'auth' ? 'Not accepted' : p.state === 'offline' ? 'No answer' : 'Idle');
      if (t.visible) poll(t);
    }
  }

  function poll(t) {
    if (!alive || t.busy || !t.known || linkState !== 'up' || document.hidden) return;
    t.busy = true; clearTimeout(t.timer);
    const url = `${base}/${t.c.name}/frame.jpeg?t=${Date.now()}`;
    const done = ok => {
      t.busy = false;
      if (ok) { t.lastOk = Date.now(); t.fails = 0; t.img.hidden = false; t.ph.hidden = true; setChip(t, 'live', 'LIVE'); }
      else {
        t.fails++;
        f(`${base}/${t.c.name}/status`).then(r => r.json()).then(j => { t.state = j.state; }).catch(() => {});   // why: learn if the printer refused the sign-in
        if (Date.now() - t.lastOk > 20000) {
          t.img.hidden = true; t.ph.hidden = false;
          if (t.state === 'auth') { t.ph.textContent = 'The printer did not accept the camera sign-in. Check the access code on the shop computer.'; setChip(t, 'bad', 'Not accepted'); }
          else { t.ph.textContent = 'No picture yet. The camera may be asleep or busy.'; setChip(t, 'unknown', 'No picture'); }
        }
      }
      if (alive && t.visible) t.timer = setTimeout(() => poll(t), ok ? POLL_MS : Math.min(15000, 2000 * (t.fails + 1)));
    };
    const probe = new Image(); probe.onload = () => { t.img.src = probe.src; done(true); }; probe.onerror = () => done(false); probe.src = url;
    if (!t.lastOk) setChip(t, 'wake', 'Connecting…');
  }

  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) { const t = tiles.get(e.target.dataset.name); t.visible = e.isIntersecting; if (t.visible) poll(t); else clearTimeout(t.timer); } }, {rootMargin: '80px'}) : null;
  for (const t of tiles.values()) { if (io) io.observe(t.el); else { t.visible = true; } }
  const onVis = () => { if (!document.hidden) for (const t of tiles.values()) if (t.visible) poll(t); };
  document.addEventListener('visibilitychange', onVis);

  // Tap a tile: bigger picture, pictures arrive faster (or the live MJPEG stream when the browser shows it).
  function openZoom(c) {
    const t = tiles.get(c.name); if (!t.known || linkState !== 'up') return;
    const dlg = document.createElement('div'); dlg.className = 'pcam-zoom'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-label', `${c.label} camera`);
    dlg.innerHTML = `<div class="pcam-zoom-bar"><b>${c.label}</b><small>${c.model}</small><button type="button" aria-label="Close">✕</button></div><img alt="${c.label} live picture">`;
    document.body.append(dlg);
    const img = dlg.querySelector('img'); let stop = false, mode = 'stream';
    const loop = () => { if (stop) return; const p = new Image(); p.onload = () => { img.src = p.src; setTimeout(loop, ZOOM_POLL_MS); }; p.onerror = () => setTimeout(loop, 2500); p.src = `${base}/${c.name}/frame.jpeg?t=${Date.now()}`; };
    const toPoll = () => { if (mode === 'stream' && !stop) { mode = 'poll'; loop(); } };
    img.addEventListener('error', toPoll);
    img.src = `${base}/${c.name}/stream.mjpeg`;
    setTimeout(() => { if (!img.naturalWidth) toPoll(); }, 5000);   // some browsers or proxies never show the live stream: fall back to fast stills
    const close = () => { stop = true; img.removeAttribute('src'); dlg.remove(); document.removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', esc);
    dlg.querySelector('button').addEventListener('click', close);
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  }

  checkLink();
  return {destroy() { alive = false; clearTimeout(statusTimer); io?.disconnect(); document.removeEventListener('visibilitychange', onVis); for (const t of tiles.values()) clearTimeout(t.timer); wrap.remove(); }, tiles, element: wrap, get link() { return linkState; }};
}
