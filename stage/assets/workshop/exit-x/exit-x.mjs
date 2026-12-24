// A big, impossible-to-miss round X on a printer's Touchscreen view (20 Dec 2026, Claude, printer-cams-slicing).
// Anthony, 20 Dec 2026 (relayed): keep the top-right X and add the large round white X that Codex's "Printers C" build
// (127.0.0.1:9433, #b19ScreenX) shows at the upper left, just above the touchscreen card. Same size and look as Codex's:
// a 56 px white circle, 3 px black ring, light halo, black X. It does exactly what the top-right X does
// (data-action="leaveDevice"), so mobile.mjs handles it the same way.
// The card is drawn in the 3D view, so the X follows the projected corner of the printer's screen
// (window.__b19Screens.project) and never sits over the printer name label or under the top bar.
// The element carries the real `hidden` attribute whenever it is not on screen: mobile.css hides the shop's camera
// controls, Done chip and guide while a #b19ScreenX without `hidden` exists (fix 20 Dec 2026, found by camera-controller-v2).
import {machines} from '../machines.mjs';

const CSS = `
#b19ScreenX{position:fixed;left:max(8px,env(safe-area-inset-left,0px));top:0;z-index:57}
#b19ScreenX[hidden]{display:none!important}
#b19ScreenX button{all:unset;box-sizing:border-box;width:56px;height:56px;border-radius:28px;background:#fff;border:3px solid #111;
  box-shadow:0 0 0 3px rgba(255,255,255,.55),0 4px 12px rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent}
#b19ScreenX button:active{transform:scale(.94)}
#b19ScreenX button:focus-visible{outline:3px solid #00ae42;outline-offset:3px}
#b19ScreenX svg{width:28px;height:28px;fill:none;stroke:#111;stroke-width:2.6;stroke-linecap:round}
`;

export function mountExitX(app) {
  if (document.getElementById('b19ScreenX')) return null;
  if (!document.getElementById('exit-x-css')) { const s = document.createElement('style'); s.id = 'exit-x-css'; s.textContent = CSS; document.head.append(s); }
  const host = document.createElement('div');
  host.id = 'b19ScreenX'; host.hidden = true;   // hidden from the first moment, so the shop screen keeps its controls
  host.innerHTML = '<button type="button" data-action="leaveDevice" aria-label="Close printer screen" title="Close printer screen"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
  app.append(host);   // inside #workshop, so the page's own click handler runs leaveDevice, exactly like the top-right X
  const showing = () => app.dataset.device === 'touch' && !('demo' in app.dataset);
  let raf = 0, last = '';
  function place() {
    raf = 0;
    if (!showing()) { host.hidden = true; return; }
    const header = app.querySelector('.header')?.getBoundingClientRect();
    const label = document.querySelector('#b19ScreenBar .name')?.getBoundingClientRect();
    let top = (header?.bottom ?? 60) + 110;   // fallback when the screen corner can't be found
    const name = document.querySelector('#b19ScreenBar .name')?.textContent?.split('·')[0]?.trim();
    const id = machines.find(m => m.name === name)?.id;
    const p = id && window.__b19Screens?.project?.(id, 0, 0);
    if (p && Number.isFinite(p.y)) top = p.y - 80;   // on the card's top-left corner, as in Codex's build
    const bar = document.getElementById('b19ScreenBar');
    const ceiling = bar && !bar.hidden ? bar.getBoundingClientRect().top - 64 : innerHeight - 64;
    const labelEdge = label?.height && label.bottom < innerHeight / 2 ? label.bottom : 0;
    const floor = Math.max(header?.bottom ?? 0, labelEdge) + 8;
    top = Math.round(Math.max(floor, Math.min(top, ceiling)));
    const key = String(top);
    if (key !== last) { host.style.top = top + 'px'; last = key; }
    raf = requestAnimationFrame(place);   // the 3D camera eases in, so follow it while the Touchscreen view is open
  }
  function sync() {
    const show = showing();
    if (host.hidden === show) host.hidden = !show;
    if (show && !raf) raf = requestAnimationFrame(place);
  }
  new MutationObserver(sync).observe(app, {attributes: true, attributeFilter: ['data-device', 'data-screen', 'data-demo']});
  addEventListener('resize', sync);
  sync();
  return {element: host};
}
