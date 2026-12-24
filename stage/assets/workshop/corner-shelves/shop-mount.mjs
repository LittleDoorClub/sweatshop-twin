import {model as loadMobileModel} from '../mobile-assets.mjs';
// SWEATSHOP Build 19: the corner shelves (white parts hutch by the TV, its bins and everything on and around it).
// Ready to copy to stage/assets/workshop/corner-shelves/shop-mount.mjs with corner_shelves.glb beside it.
// mobile.mjs loads it after the first view, like the paint area and the breaker panel (see INTEGRATION.md).
// The GLB is already in Build 19's room frame: add it to roomRoot at (0, 0, 0) with no rotation.
// Written 19 Dec 2026 by the paint-area session; the visible tap card was added when it was wired into Build 19.
// The tapped item gets the shop's shared selection look (Color tint + Lift, selection-look.mjs), not a yellow box:
// Anthony, 19 Dec 2026 (summary): he wants the color tint with the lift, in a blue or a green.
//
// 21 Dec 2026 (hutch-and-bench-wall session, Claude), Gabe's Codex twin review Rec 08, relayed by SWEATSHOP
// orchestrator 4: the file is the new look (light under each shelf, warm strips, contact shade on the bins) and smaller:
// packed, the close-up is about 1.6 MB instead of 2.39 MB.
// Loading (speed-looks session owns it): signed in, mobile-assets.mjs gives the pack's simplified overview and swaps in
// the close-up near the shelves, as before; signed out, the public stand-in (now one box per board, so the open shelves
// and the bins show from afar).
// OVERVIEW_STANDIN = true would follow the review literally ("the practice app already has a much smaller shelf stand-in,
// which should stay in the overview"): signed in, the stand-in is the overview and this file loads only near, through
// the shared overview/close-up system (detail-levels.mjs, globalThis.__sweatshopDetail). Tested and working, but off: the
// stand-in turns Gabe's skeleton lamp into a 1.6 m gold slab in the default room view, and orchestrator 3 relayed on
// 20 Dec 2026 that Anthony would rather wait longer than see wrong shapes. Both files carry the same item names and
// card text, so a tap works on either.
const OVERVIEW_STANDIN = false;
import {GLTFLoader} from '../vendor/GLTFLoader.js';
import {IS_GABE} from '../b19/edition.mjs';
import {MEMBERS} from '../b19/members.mjs';
import {standinPath} from '../b19/members-files.mjs';
import {lampVacInto} from './lamp-vacuum.mjs'; // lamp-vacuum kit: new skeleton lamp and shop vacuum, signed in only (21 Dec 2026)
import {applyLampControls, lampControls} from './lamp-controls.mjs'; // lamp-vacuum kit, part B: on/off, heart color and shade buttons in the lamp's card

const MODEL = new URL('./corner_shelves.glb', import.meta.url).href;
const STANDIN = new URL('../' + standinPath('corner-shelves/corner_shelves.glb'), import.meta.url).href;
// Build 19 furnishings this model replaces (furnishings.mjs: add('parts-hutch', ...) and add(`bin-${row}-${col}`, ...)).
const REPLACED = id => id === 'parts-hutch' || /^bin-\d+-\d+$/.test(id);

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'})[c]);

export async function mountCornerShelves(shop, {app, viewport}) {
  const {roomRoot, THREE} = shop.three;
  const levels = OVERVIEW_STANDIN && MEMBERS ? globalThis.__sweatshopDetail : null;
  const prep = (scene, name) => {
    scene.name = name;
    for (const prop of ['cs_74_black_ornate_frame', 'cs_77_gold_base_disc']) {
      scene.getObjectByName(prop)?.removeFromParent();
    }
    scene.traverse(o => {
      if (!o.isMesh) return;
      // The warm strips under the shelves (lip_light) are light, not boards: they cast no shadow (no new shadow casters).
      o.castShadow = ![o.material].flat().some(m => m?.name === 'lip_light'); o.receiveShadow = true;
      // The shop has no environment map, so fully metallic paint (gold skeleton, chrome valve) would render black.
      // (The 21 Dec file already stores these limits; older files still get them here.)
      for (const m of [o.material].flat()) if (m.metalness > .5) { m.metalness = .35; m.roughness = Math.max(m.roughness, .4); }
    });
    // Build 19 already has a packing scale on the console about 5 cm from this model's scale: keep Build 19's.
    const scale = scene.getObjectByName('cs_78_kitchen_scale');
    if (scale && shop.assets.get('packing-scale')) scale.visible = false;
    return scene;
  };
  // One group holds what is drawn (overview, then the close-up next to it), so one tap target covers both.
  const model = new THREE.Group();
  model.name = 'corner-shelves';
  roomRoot.add(model);
  let overview = null, close = null, item = null;
  if (levels) {
    overview = prep((await loadMobileModel(new GLTFLoader(), STANDIN)).scene, 'corner-shelves-overview');
    model.add(overview);
    item = levels.register({
      id: 'corner-bins', area: overview, overview, near: 2.4, far: 3.0,
      close: async () => {
        const scene = prep((await loadMobileModel(new GLTFLoader(), MODEL)).scene, 'corner-shelves-close');
        scene.visible = false; model.add(scene); close = scene;
        return scene;
      },
      onLevel: level => { if (level === 'close') moveLook(); },
    });
  } else {
    overview = prep((await loadMobileModel(new GLTFLoader(), MODEL)).scene, 'corner-shelves-model');
    model.add(overview);
    lampVacInto(overview).then(applyLampControls);
  }
  for (const [id, asset] of shop.assets) if (REPLACED(id) && asset.owner) asset.owner.visible = false;

  // Tap an item: a card says what it is, its size and how it was measured (node extras -> userData), and the item takes the tint color and lifts.
  const card = document.createElement('section');
  card.id = 'cornerShelfCard'; card.className='workshop-info'; card.hidden = true; card.setAttribute('aria-live', 'polite');
  (viewport ?? app).append(card);
  const look = shop.selectionLook;
  let lit = null; // the item that has the look; when something else takes the look, the card goes too
  let held = false; // while a card is open the close-up stays (detail-levels hold)
  const hold = on => { if (item && held !== on) { held = on; item.hold(on); } };
  const close_ = () => { lit = null; card.hidden = true; card.innerHTML = ''; look?.clear('corner-shelves'); hold(false); };
  const lookOn = part => {
    lit = part;
    look?.select(part, {by: 'corner-shelves', onClear: () => { if (lit === part) { lit = null; card.hidden = true; card.innerHTML = ''; hold(false); } }});
  };
  // Tapped on the overview box: once the close-up shows, the real item takes the look (same node name in both files).
  function moveLook() {
    if (!lit || !close || !lit.name) return;
    for (let t = lit; t; t = t.parent) if (t === close) return;
    const real = close.getObjectByName(lit.name);
    if (real) lookOn(real);
  }
  card.addEventListener('click', event => { if (event.target.closest('button')) close_(); });
  const tagged = o => { for (let t = o; t && t !== model; t = t.parent) if (t.userData?.what) return t; return null; };
  // shop.mjs calls tap(near, {ray, event, blockedAt}): near = nearest visible hit on this model, blockedAt = nearest shop object.
  shop.addTapTarget(model, (near, {blockedAt}) => {
    if (!near || near.distance > blockedAt || app.dataset.screen !== 'shop' || !roomRoot.visible) return false;
    const part = tagged(near.object);
    if (!part) { close_(); return false; }
    const info = part.userData, measured = info.basis === 'measured', matched = /gabe/i.test(info.basis ?? '');
    const rows = [['Product', info.product], ['Gabe\'s file', IS_GABE ? info.file : null] /* Anthony, 19 Dec 2026 (summary): hide these links on the public copy; Gabe keeps them */, ['Size', info.size], ['Brand', info.brand], ['From', info.source]].filter(([, v]) => v);
    const basis = matched ? "Matched to Gabe’s file" : measured ? 'Measured from the photos' : esc(info.basis || 'Best estimate');
    card.innerHTML = '<header><div><small>'+esc(info.where || 'Corner shelves')+'</small><h3>'+esc(info.what)+'</h3></div>'
      + '<button class="paint-x" type="button" aria-label="Close details">×</button></header>'
      + (rows.length ? '<details><summary><span>'+basis+'</span><strong>Details</strong></summary><dl>'
        + rows.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl></details>' : '<p>'+basis+'</p>');
    lampControls(card, part); // lamp-vacuum kit, part B (corner-shelves/lamp-controls.mjs): the new lamp's card gets its buttons
    card.hidden = false;
    shop.clearFocus(); // the shop's own selection lets go, so only this item is lit
    if (look && lit !== part) lookOn(part);
    hold(true); // a tapped item loads and shows the close-up, and keeps it while the card is open
    if (close?.visible) moveLook();
    return true;
  });
  addEventListener('keydown', event => { if (event.key === 'Escape' && !card.hidden) close_(); });
  return model;
}
