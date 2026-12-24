// Lamp controls in the skeleton lamp's tap card (21 Dec 2026, Claude lamp-vacuum kit, part B: only applied with
// apply_lamp_vacuum.py --with-lamp-controls).
// Anthony, 21 Dec 2026 (summary, relayed by orchestrator 5): Codex's on/off, color and shade controls, built into our
// existing tap card for the lamp. Codex's offline page (room revision 5) had On, two shade shapes, six heart colors plus a
// color cycle, and Bulb / Heart LED sliders; this file brings over the on/off button, the six heart colors and the two shades.
// The buttons change only what this screen draws: nothing is sent or saved, and a reload shows the lamp lit, the violet heart
// and the wide shade again. Signed in only (the lamp itself is signed in only, lamp-vacuum.mjs).
import {lampVac, addToItem} from './lamp-vacuum.mjs';
import {model as loadMobileModel} from '../mobile-assets.mjs';
import {GLTFLoader} from '../vendor/GLTFLoader.js';

const LAMP = 'cs_76_skeleton_lamp';
const SMALL = new URL('../wall-models/lv-mini-shade.glb', import.meta.url).href; // the small shade, loaded the first time it is picked
const COLORS = [['#ff1542', 'red'], ['#ff8d22', 'amber'], ['#1aff9f', 'green'], ['#21caff', 'ice blue'], ['#af4dff', 'violet'], ['#ff4aaa', 'pink']];
const SHADES = [['wide', 'Wide shade'], ['small', 'Small shade']];
const WIDE_PARTS = ['lv_photo_shade', 'lv_shade_bulb'];
const SMALL_PARTS = ['lv_mini_holder', 'lv_mini_cloth', 'lv_mini_cap'];
const state = {on: true, color: COLORS[4][0], shade: 'wide'};
let small = null; // promise: the small shade's meshes have been added to the lamp

// A part's own material and, while the lamp is selected, the selection look's copy of it (selection-look.mjs puts
// the own material back when the card closes, so both get every change).
const parts = name => [lampVac.parts.get(name), lampVac.replicaParts.get(name)].filter(Boolean);
function each(name, fn) {
  const materials = new Set(parts(name).flatMap(mesh => [mesh.userData.lampVacMaterial, ...[mesh.material].flat()]));
  for (const material of materials) if (material) fn(material);
}
const show = (names, on) => {
  for (const name of names) for (const part of parts(name)) part.visible = on;
};

export function applyLampControls() {
  const on = state.on;
  // Heart: emissive in the picked color; its surface color follows at the same ratio as the model file's red heart.
  each('lv_lamp_heart', m => { m.emissive.set(state.color); m.color.set(state.color).multiplyScalar(on ? .69 : .25); m.emissiveIntensity = on ? 1.2 : 0; });
  for (const n of ['lv_shade_bulb', 'lv_mini_cap']) each(n, m => { m.emissiveIntensity = on ? 3 : 0; if (on) m.color.setRGB(1, .9047, .7157); else m.color.set(0xb5ae9e); });
  for (const n of ['lv_shade_cloth', 'lv_mini_cloth']) each(n, m => { m.emissiveIntensity = on ? 1 : 0; });
  const wide = state.shade === 'wide' || !lampVac.parts.has('lv_mini_cloth');
  for (const {name, light, intensity} of lampVac.deskLights) {
    light.intensity = on ? intensity : 0;
    if (name === 'lv_lamp_heart') light.color.set(state.color);
  }
  show(WIDE_PARTS, wide);
  show(SMALL_PARTS, !wide);
}

function loadSmall() {
  small ??= loadMobileModel(new GLTFLoader(), SMALL).then(loaded => {
    const group = loaded?.scene?.getObjectByName(LAMP);
    if (!group) throw Error('small shade not added');
    for (const part of group.children) part.position.y -= .19;
    if (!addToItem(LAMP, [...group.children])) throw Error('small shade not added');
  }).catch(error => { small = null; console.warn('Small lamp shade not loaded:', error?.message); });
  return small;
}

const STYLE = `
#cornerShelfCard .lv-lamp{display:grid;gap:6px;margin-top:10px}
#cornerShelfCard .lv-row{display:flex;gap:6px}
#cornerShelfCard .lv-lamp button{min-height:44px;min-width:44px;margin:0;padding:0 10px;border:1px solid #d8e4df;border-radius:11px;background:#f1f5f3;color:#192c29;font:650 13px/1.1 system-ui,sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
#cornerShelfCard .lv-lamp button[aria-pressed=true]{background:#096759;border-color:#096759;color:#fff}
#cornerShelfCard .lv-power{display:flex;align-items:center;justify-content:center;gap:7px;min-width:76px}
#cornerShelfCard .lv-power i{width:12px;height:12px;border-radius:50%;background:#9fb1ab;flex:none}
#cornerShelfCard .lv-power[aria-pressed=true] i{background:#ffd98a;box-shadow:0 0 7px #ffcf6a}
#cornerShelfCard .lv-seg{display:flex;flex:1;min-width:0}
#cornerShelfCard .lv-seg button{flex:1;border-radius:0;white-space:nowrap}
#cornerShelfCard .lv-seg button:first-child{border-radius:11px 0 0 11px}
#cornerShelfCard .lv-seg button:last-child{border-radius:0 11px 11px 0;border-left:0}
#cornerShelfCard .lv-colors{display:grid;grid-template-columns:repeat(6,minmax(44px,1fr));gap:4px}
#cornerShelfCard .lv-colors button{padding:0;font-size:25px;line-height:1;color:var(--c)}
#cornerShelfCard .lv-colors button::before{content:'\\2665'}
#cornerShelfCard .lv-colors button[aria-pressed=true]{background:#fff;border:2px solid #096759;color:var(--c)}
`;
function style() {
  if (document.getElementById('lvLampStyle')) return;
  const s = document.createElement('style'); s.id = 'lvLampStyle'; s.textContent = STYLE; document.head.append(s);
}

function render(box) {
  box.innerHTML = '<div class="lv-row"><button type="button" class="lv-power" data-lv="power" aria-pressed="' + state.on + '" aria-label="Lamp light">'
    + '<i></i><span>' + (state.on ? 'On' : 'Off') + '</span></button><div class="lv-seg" role="group" aria-label="Lamp shade">'
    + SHADES.map(([k, l]) => '<button type="button" data-lv="shade" data-shade="' + k + '" aria-pressed="' + (state.shade === k) + '">' + l + '</button>').join('')
    + '</div></div><div class="lv-colors" role="group" aria-label="Heart color">'
    + COLORS.map(([c, n]) => '<button type="button" data-lv="color" data-color="' + c + '" aria-label="Heart ' + n + '" aria-pressed="' + (state.color === c) + '" style="--c:' + c + '"></button>').join('')
    + '</div>';
}

// Called by corner-shelves/shop-mount.mjs each time a card opens: for the new lamp it adds the controls under the title.
export function lampControls(card, part) {
  if (!part?.userData?.deskLamp || !part.userData.lampVac || !card) return;
  style();
  const box = document.createElement('div');
  box.className = 'lv-lamp';
  render(box);
  box.addEventListener('click', event => {
    event.stopPropagation(); // the card closes on a tap on any of its other buttons (shop-mount.mjs)
    const b = event.target.closest('button[data-lv]');
    if (!b) return;
    if (b.dataset.lv === 'power') state.on = !state.on;
    else if (b.dataset.lv === 'color') state.color = b.dataset.color;
    else if (b.dataset.lv === 'shade') state.shade = b.dataset.shade;
    render(box);
    box.querySelector('button[data-lv="' + b.dataset.lv + '"]' + (b.dataset.color ? '[data-color="' + b.dataset.color + '"]' : b.dataset.shade ? '[data-shade="' + b.dataset.shade + '"]' : ''))?.focus({preventScroll: true});
    if (state.shade === 'small' && !lampVac.parts.has('lv_mini_cloth')) loadSmall()?.then(applyLampControls);
    applyLampControls();
  });
  card.querySelector('header')?.after(box);
}
globalThis.__lampControls = {state};
