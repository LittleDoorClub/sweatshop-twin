// SWEATSHOP Build 19: the "Color" button beside Recenter. It picks the glow color of the selection look
// (Glow + Lift, selection-look.mjs, through look.setColor) and remembers the choice on this device.
// Anthony, 19 Dec 2026 (summary): he picked the light aqua his Rubicon closeout viewer uses on a selected object
// (Rubicon aqua #8CBECF), so it is first and the default. Then he went back to the glow aura and lift (no color
// change on the object); the order follows the paint-area look viewer's color list
// (3D-Builds/2026-12-19_claude_sweatshop-paint-area/viewer/index.html): Rubicon aqua, Gold, then its blues and greens.
// The keys stay the same as before, so a choice saved on this device still loads.
export const TINTS = [['rubicon', 'Rubicon aqua', 0x8cbecf], ['gold', 'Gold', 0xffc93c], ['blue', 'Blue', 0x2f7bff], ['sky', 'Sky blue', 0x3db8ff],
  ['teal', 'Teal', 0x14c8b4], ['green', 'Green', 0x22c55e], ['mint', 'Mint', 0x5ee8a0], ['lime', 'Lime', 0x9be22d]];
const KEY = 'sweatshop.tintColor.b19';
const hex = n => '#' + n.toString(16).padStart(6, '0');
const STYLE = `
#tintColor{gap:6px}
#tintColor .dot,#tintMenu .dot{width:14px;height:14px;border-radius:50%;border:1px solid #ffffffb0;flex:none}
#tintMenu{position:absolute;z-index:4;bottom:56px;right:9px;display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:8px;border-radius:10px;
  border:1px solid #64806a;background:#1a2b22f5;box-shadow:0 6px 18px #0007;color:#eef6ec;font:700 .74rem/1.1 system-ui,-apple-system,sans-serif}
#tintMenu[hidden]{display:none}
#tintMenu b{grid-column:1/-1;font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;color:#bed2c3;padding:0 2px 2px}
#tintMenu button{min-height:40px;min-width:112px;display:flex;align-items:center;gap:7px;padding:4px 10px;border-radius:8px;border:1px solid #d2e6c740;
  background:#22372e;color:#eef6ec;font:inherit;cursor:pointer;text-align:left}
#tintMenu button[aria-checked=true]{border-color:#fff;box-shadow:0 0 0 1px #fff inset;background:#2c463a}`;

export function mountSelectionColor(look, {viewport, before}) {
  let id = 'rubicon', saved = null;
  try { saved = localStorage.getItem(KEY); if (TINTS.some(t => t[0] === saved)) id = saved; else saved = null; } catch (e) {}
  if (!document.getElementById('tintColorStyle')) {
    const style = document.createElement('style'); style.id = 'tintColorStyle'; style.textContent = STYLE; document.head.append(style);
  }
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'tintColor'; button.className = 'recent';
  button.setAttribute('aria-haspopup', 'true'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = '<i class="dot" aria-hidden="true"></i><span>Color</span>';
  before.before(button);
  const menu = document.createElement('div');
  menu.id = 'tintMenu'; menu.hidden = true; menu.setAttribute('role', 'radiogroup'); menu.setAttribute('aria-label', 'Selection glow color');
  menu.innerHTML = '<b>Glow color</b>' + TINTS.map(([key, name, value]) =>
    `<button type="button" role="radio" data-tint="${key}"><i class="dot" style="background:${hex(value)}" aria-hidden="true"></i>${name}</button>`).join('');
  viewport.append(menu);

  function set(next, save = true, apply = true) {
    const tint = TINTS.find(t => t[0] === next); if (!tint) return;
    id = next; if (apply) look.setColor(tint[2]);
    button.querySelector('.dot').style.background = hex(tint[2]);
    button.setAttribute('aria-label', 'Selection color: ' + tint[1]);
    for (const b of menu.querySelectorAll('[data-tint]')) b.setAttribute('aria-checked', String(b.dataset.tint === next));
    if (save) try { localStorage.setItem(KEY, next); } catch (e) {}
  }
  const open = show => { menu.hidden = !show; button.setAttribute('aria-expanded', String(show)); };
  button.addEventListener('click', () => open(menu.hidden));
  menu.addEventListener('click', event => { const b = event.target.closest('[data-tint]'); if (b) { set(b.dataset.tint); open(false); } });
  addEventListener('keydown', event => { if (event.key === 'Escape' && !menu.hidden) open(false); });
  addEventListener('pointerdown', event => { if (!menu.hidden && !menu.contains(event.target) && !button.contains(event.target)) open(false); }, {capture: true});
  set(id, false, Boolean(saved)); // nothing saved (or an unknown old value): the look keeps its own default (Rubicon aqua), no setColor
  return {set, get: () => id, open};
}
