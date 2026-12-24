// Desktop keyboard for the 3D shop. Camera controller v2 (camera-rig.mjs, 20 Dec 2026) now owns every movement key:
// Walk: W A S D or arrow keys move, Q E (or − +) lower / raise the eye, drag to look.
// Orbit: W A S D or arrow keys slide across the shop, Q E (or − +) lower / raise the view, drag to turn, scroll to zoom.
// A printer screen is open: + − zoom, Esc closes it (this file). Sprint is off: Shift never changes speed.
const VIEWS = ['shop', 'printers'];
const cap = k => `<kbd>${k}</kbd>`;

export function wireKeys(shop, {isFocused, leave}) {
  const view = () => document.querySelector('[data-screen]')?.dataset.screen ?? 'shop';
  const typing = () => { const el = document.activeElement; return el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable); };
  addEventListener('keydown', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || typing()) return;
    if (event.code === 'Escape' && isFocused()) { event.preventDefault(); leave(); }
  });

  // Key picture in the corner of the 3D view, only on computers with a mouse or trackpad.
  const style = document.createElement('style');
  style.textContent = `
    #b19Keys{position:fixed;z-index:50;display:none;gap:10px;align-items:center;pointer-events:none;padding:7px 10px;border-radius:12px;
      background:rgba(18,20,22,.72);color:#fff;font:600 12px/1 system-ui;backdrop-filter:blur(6px)}
    @media (hover:hover) and (pointer:fine){#b19Keys.on{display:flex}}
    #b19Keys span{display:flex;align-items:center;gap:3px}
    #b19Keys kbd{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 4px;border-radius:5px;
      background:#f4f4f1;color:#16181a;font:700 11px/1 system-ui;box-shadow:0 2px 0 #9a9d9f}
    #b19Keys b{font-weight:600;opacity:.82;margin-left:3px}
  `;
  document.head.append(style);
  const legend = document.createElement('div');
  legend.id = 'b19Keys';
  document.body.append(legend);
  const move = `<span>${['W', 'A', 'S', 'D'].map(cap).join('')}<b>or</b>${['←', '↑', '↓', '→'].map(cap).join('')}`;
  const LEGENDS = {
    walk: [`${move}<b>move</b></span><span>${cap('Q')}${cap('E')}<b>height</b></span><span><b>drag to look</b></span>`,
      'Keyboard: W A S D or arrow keys move, Q and E lower and raise your eye height, drag to look around'],
    orbit: [`${move}<b>slide</b></span><span>${cap('Q')}${cap('E')}<b>lower / raise</b></span><span><b>drag to turn · scroll to zoom</b></span>`,
      'Keyboard: W A S D or arrow keys slide across the shop, Q and E lower and raise the view, drag to turn, scroll to zoom'],
    screen: [`<span>${cap('Esc')}<b>close</b></span><span>${cap('+')}${cap('−')}<b>zoom</b></span>`,
      'Keyboard: Escape closes the printer screen, plus and minus zoom'],
  };
  let shown = '';
  shop.onTick(() => {
    const canvas = shop.three.renderer.domElement, rect = canvas.getBoundingClientRect();
    const on = VIEWS.includes(view()) && rect.width > 500 && canvas.offsetParent !== null;
    const key = on ? (isFocused() ? 'screen' : shop.mode() === 'walk' ? 'walk' : 'orbit') : '';
    if (key !== shown) {
      shown = key; legend.innerHTML = key ? LEGENDS[key][0] : ''; legend.classList.toggle('on', Boolean(key));
      if (key) legend.setAttribute('aria-label', LEGENDS[key][1]); else legend.removeAttribute('aria-label');
    }
    if (on) { // bottom-left of the 3D view, just above the camera controls; bottom-right while a screen is open
      const controls = document.getElementById('controls'), box = controls && !controls.hidden ? controls.getBoundingClientRect() : null;
      const bottom = box && box.height ? Math.min(rect.bottom - 12, box.top - 8) : rect.bottom - 12;
      legend.style.left = `${isFocused() ? rect.right - 12 - legend.offsetWidth : rect.left + 12}px`;
      legend.style.top = `${bottom - legend.offsetHeight}px`;
    }
  });
}
