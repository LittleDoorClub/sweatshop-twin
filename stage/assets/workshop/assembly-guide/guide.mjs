// SWEATSHOP assembly guide, round 2: one simple flow per kind of product, shown the way the Build 11 shop video shows it.
// Built 20 Dec 2026 (Claude side session assembly-preview, started by SWEATSHOP orchestrator 3).
// Anthony, 20 Dec 2026 (summary, relayed): round 1 (42 separate recipes with file names, sizes and notes) was "extremely
// complicated"; the only video that shows assembly correctly is Build 11's review video (sweatshop-gabe /review/,
// "corrected felt layout", order #S102). So each step here is one looping clip cut from that video plus one short line.
// Framed wall art (frame + backing + felt + sculpture) shares one 8-step flow. The Graboid is the one in the video.
// Gabe's answers (his question page, ~5:10 PM 20 Dec 2026; Cozy/2026-12-20_GABE-ANSWERS.md items 17-20 and 23-25):
// all the frames go together the way the Graboid does (round frames share round backings, oval frames oval ones);
// super glue holds the backing in the frame's 2 mm seat; the sculpture is glued to the felt-covered backing; HelloWall
// self-adhesive felt goes on every framed backing; the Graboid's felt hole is cut with a razor by hand; a thin line of
// Starbond goes on the sculpture's back. Lamps, magnets and other pieces: nothing special to put them together.
// File names and sizes moved to one "Gabe's files" screen per product, for printing.
// 21 Dec 2026 (kit 2026-12-21_claude_sweatshop-assembly-file-map-fixes, for SWEATSHOP orchestrator 4): Whale's 20 Dec
// file-map corrections. A product can now carry notes (shown on its files screen), missing (a part not found yet, shown
// on the first step too) and nofile (why there are no files yet, shown on the no-files screen).
// Layout (Anthony's UI standard, 19 Dec 2026): fills the space between the header and the bottom tabs.
//
// Use: mountAssemblyGuide(app, {show3D}) once. Any element with data-guide="<product id>", data-guide-title="<order item
// title>" or data-guide="all" opens the guide; data-guide-from="<order line>" shows where it came from.
// The guide only reads: it never changes an order, print or packing state.
// Class names start with asm- (not ag-): Virtual Gabe's panel (ask-gabe/ask-gabe-panel.mjs) uses ag-, and round 1's ag- styles
// collided with it (.ag-body, .ag-foot, .ag-grid, .ag-head, .ag-step).
import {KITS} from './kits.mjs';
import {staticURL} from '../mobile-assets.mjs';
import {MEMBERS} from '../b19/members.mjs';

const byId = new Map(KITS.map(k => [k.id, k]));
const dup = new Set(KITS.map(k => k.name).filter((n, i, a) => a.indexOf(n) !== i));   // two listings with one name
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const mm = v => v ? v.map(x => (Math.round(x * 10) / 10).toString()).join(' × ') + ' mm' : '';
const inch = v => v ? v.slice(0, 2).map(x => (x / 25.4).toFixed(1)).join(' × ') + ' in' : '';
const here = new URL('.', import.meta.url);
const local = file => staticURL(new URL('../' + file, here)).href;
const FALLBACK = local('images/order-shop.webp');

// ---- how products group ----
const GROUPS = [
  ['framed', 'Framed wall art', 'Same 8 steps for each'],
  ['lamp', 'Lamps', 'Parts to print'],
  ['other', 'Other pieces', 'Parts to print'],
  ['nofile', 'Files not in yet', 'Not in Gabe\'s files'],
];
export function groupOf(k) {
  if (k.kind === 'nofile') return 'nofile';
  if (k.kind === 'graboid' || k.kind === 'framed' || k.kind === 'set') return 'framed';
  const roles = new Set(k.parts.map(p => p.role));
  if (roles.has('Frame') || roles.has('Backing')) return 'framed';   // Gabe, 20 Dec: all the frames go together the same way
  if (/lamp/i.test(k.name)) return 'lamp';
  return 'other';
}
const keyed = k => k.kind === 'graboid';   // the Graboid's backing has a key; the 15 Dec frame sets use a plain panel

// ---- the framed flow: one clip from the Build 11 video per step (cut by _tools/make-clips.sh) ----
// text: [for the keyed Graboid, for the other framed pieces]; a single string is the same for both.
const FRAMED = [
  {clip: '1-print', title: 'Print the parts', text: 'Frames, backings and sculptures print on their own plates.', parts: true},
  {clip: '2-felt', title: 'Unroll the felt', text: 'HelloWall self-adhesive felt. Every framed backing gets it.'},
  {clip: '3-keys', title: 'Lay the backings face down', text: ['Keys facing up. The video does six at once.', 'Face down on the felt.']},
  {clip: '4-trace', title: 'Trace one backing, trim the felt',
    text: ['Trace around the backing and trim the felt to the line. Cut the hole in the middle with a razor by hand.',
      'Trace around the backing, then trim the felt to the line.']},
  {clip: '5-glue', title: 'Glue the back of the sculpture', text: 'A thin line of Starbond on the sculpture\'s back.'},
  {clip: '6-seat', title: 'Seat the sculpture', text: ['Key it into the felt-covered backing, then turn 30°.', 'Press it onto the felt-covered backing.']},
  {clip: '7-frame', title: 'Seat the backing in the frame',
    text: ['Turn 7° to lock it.', 'Super glue holds it in the frame\'s 2 mm seat. Dry-fit it first.'], setInset: true},
  {clip: '8-pack', title: 'Wrap and pack', text: 'Bubble wrap, bag, fragile stickers and the label. The order\'s Packing screen checks each one.'},
];
const pick = (v, k) => Array.isArray(v) ? v[keyed(k) ? 0 : 1] : v || '';

// ---- matching an order line to a product ----
const norm = s => String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'with', 'for', 'o', 'wall', 'art', 'set', 'framed', 'decor', 'gothic']);
const words = s => new Set(norm(s).split(' ').filter(w => w.length > 1 && !STOP.has(w)));
export function matchKits(title) {
  const t = norm(title);
  if (!t) return [];
  let best = 0, out = [];
  for (const k of KITS) for (const n of k.names.map(norm)) {   // the whole product name, or the name then more words
    const s = t === n ? n.length + 1000 : t.startsWith(n + ' ') ? n.length : 0;
    if (s > best) { best = s; out = [k]; } else if (s && s === best && !out.includes(k)) out.push(k);
  }
  if (out.length) return out;
  const mine = words(title);
  for (const k of KITS) {                                       // otherwise: most of a product name's words
    const s = Math.max(...k.names.map(n => { const w = words(n); let c = 0; for (const x of w) if (mine.has(x)) c++; return w.size ? c / w.size : 0; }));
    if (s > best) { best = s; out = [k]; } else if (s && s === best) out.push(k);
  }
  return best >= .6 ? out : [];
}

// ---- small HTML pieces ----
function photo(k, cls = '') {
  const src = k?.photo && /^https:\/\//.test(k.photo) ? k.photo : FALLBACK;
  return '<img class="' + cls + '" alt="" draggable="false" loading="lazy" referrerpolicy="no-referrer" src="' + esc(src) +
    '" onerror="this.onerror=null;this.src=\'' + FALLBACK + '\'">';
}
function partChips(k) {   // one chip per kind of part: "Frame", "Frame · 2 to choose from"
  const count = new Map();
  for (const p of k.parts) count.set(p.role, (count.get(p.role) || 0) + 1);
  return '<div class="asm-chips">' + [...count].map(([role, n]) => '<span class="asm-chip" data-role="' + esc(role) + '">' + esc(role) +
    (n > 1 ? (k.kind === 'set' ? ' ×' + n : ' · ' + n + ' to choose from') : '') + '</span>').join('') + '</div>';
}
function partRows(k) {
  return '<ul class="asm-parts">' + k.parts.map(p =>
    '<li><span class="asm-role" data-role="' + esc(p.role) + '">' + esc(p.role) + '</span><span class="asm-pmain"><b>' +
    esc(p.file || p.label) + '</b><small>' + esc([p.size ? mm(p.size) + ' (' + inch(p.size) + ')' : p.note || '', p.label !== p.role.toLowerCase() && p.file ? p.label : '', p.date].filter(Boolean).join(' · ')) +
    '</small>' + (p.review ? '<em class="asm-review">In Gabe\'s "Review Before Printing" folder</em>' : '') + '</span></li>').join('') + '</ul>';
}
function setPicture(set, cls = 'asm-setpic') {
  if (!set?.pic || !MEMBERS) return '';
  return '<img class="' + cls + '" alt="Gabe\'s frame set ' + set.n + ': front, recessed back, matching panel" draggable="false" src="' + esc(local(set.pic)) + '">';
}
const clipURL = name => local('thumbs/asm-clip-' + name + '.webp');

// ---- styles (kept here so the guide needs no stylesheet change) ----
const CSS = `
#assemblyGuide{position:fixed;left:0;right:0;z-index:60;background:#17211c;color:#f1f5ef;display:flex;flex-direction:column;
  border-top:1px solid #45605180;box-sizing:border-box;font-family:inherit}
#assemblyGuide[hidden]{display:none}
#assemblyGuide *{box-sizing:border-box}
.asm-bar{display:flex;align-items:center;gap:8px;padding:7px 10px 6px;flex:0 0 auto}
.asm-bar h2{flex:1;margin:0;font-size:1rem;line-height:1.15;min-width:0}
.asm-bar h2 small{display:block;font-size:.7rem;font-weight:650;color:#b4c6b9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.asm-bar .asm-thumb{width:40px;height:40px;border-radius:9px;object-fit:cover;flex:0 0 auto;background:#29382e}
.asm-btn{min-height:44px;border-radius:10px;border:1px solid #45605180;background:#26392d;color:#edf6e8;font:inherit;font-weight:800;
  font-size:.84rem;padding:4px 12px;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer}
.asm-btn.primary{background:#d0e6b7;color:#18261b;border-color:#d2e8bc}
.asm-btn:disabled{opacity:.4}
.asm-x{width:44px;padding:0;font-size:1.3rem}
.asm-dots{display:flex;gap:4px;padding:0 10px 6px;flex:0 0 auto}
.asm-dots i{flex:1;height:5px;border-radius:3px;background:#33473a}
.asm-dots i.done{background:#7fae6d}
.asm-dots i.now{background:#d0e6b7}
.asm-body{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 10px 8px}
.asm-flow{display:flex;flex-direction:column;gap:7px;height:100%}
.asm-media{position:relative;flex:1 1 0;min-height:120px;border-radius:12px;overflow:hidden;background:#101a15}
.asm-media>img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.asm-media>img.asm-photo{object-fit:cover}
.asm-shown{position:absolute;left:7px;top:7px;padding:3px 8px;border-radius:999px;background:#101a15d9;color:#d9e6d4;font-size:.68rem;font-weight:750}
.asm-media>img.asm-inset{inset:auto 7px 7px auto;width:62%;max-width:240px;height:auto;object-fit:contain;border-radius:8px;background:#f6f3ee;box-shadow:0 2px 10px #0008}
.asm-text{flex:0 0 auto}
.asm-text h3{margin:0;font-size:1.18rem;line-height:1.2}
.asm-text p{margin:3px 0 0;font-size:.92rem;line-height:1.3;color:#d9e6d4}
.asm-confirm{margin-top:5px;padding:5px 9px;border-radius:9px;background:#3d3420;border:1px solid #a8893f;color:#f6e7bd;font-size:.78rem;font-weight:700}
.asm-said{margin-top:5px;padding:5px 9px;border-radius:9px;background:#1f3a2a;border:1px solid #5f9a6f;color:#d6f2da;font-size:.78rem;font-weight:700}
.asm-hold{margin-top:5px;padding:5px 9px;border-radius:9px;background:#4a1f22;border:1px solid #c0575d;color:#ffd9d9;font-size:.78rem;font-weight:700}
.asm-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.asm-chip{padding:4px 9px;border-radius:999px;font-size:.76rem;font-weight:800;background:#33473a;color:#d0e6b7}
.asm-chip[data-role=Frame],.asm-role[data-role=Frame]{background:#4a3d1e;color:#f6dc95}
.asm-chip[data-role=Backing],.asm-role[data-role=Backing]{background:#1f3d3a;color:#9fe0d4}
.asm-chip[data-role=Sculpture],.asm-role[data-role=Sculpture]{background:#3d2541;color:#f0c5f6}
.asm-chip[data-role=Felt],.asm-role[data-role=Felt]{background:#4a2222;color:#ffb9b0}
.asm-link{background:none;border:0;padding:6px 0 0;color:#cfe6c8;font:inherit;font-size:.8rem;font-weight:750;text-decoration:underline;
  text-underline-offset:3px;cursor:pointer;min-height:32px}
.asm-foot{flex:0 0 auto;display:flex;gap:8px;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));border-top:1px solid #45605180;background:#1b2620}
.asm-foot .asm-btn{flex:1;min-height:48px;font-size:.92rem}
.asm-group{margin:10px 0 5px;font-size:.84rem;font-weight:850;color:#edf6e8}
.asm-group small{font-weight:650;color:#b4c6b9;margin-left:6px}
.asm-group:first-child{margin-top:2px}
.asm-note{margin:0 0 8px;padding:7px 9px;border-radius:9px;background:#29382e;font-size:.8rem;color:#d9e6d4}
.asm-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
.asm-prod{display:flex;flex-direction:column;align-items:stretch;gap:3px;padding:4px;border-radius:11px;border:1px solid #45605180;
  background:#202d25;color:#f1f5ef;font:inherit;text-align:left;cursor:pointer;min-height:44px}
.asm-prod img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;background:#29382e}
.asm-prod b{font-size:.74rem;line-height:1.15;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.asm-prod small{font-size:.64rem;color:#d9e6d4}
.asm-h3{margin:10px 0 5px;font-size:.78rem;letter-spacing:.04em;text-transform:uppercase;color:#b4c6b9}
.asm-parts{list-style:none;margin:0;padding:0;display:grid;gap:5px}
.asm-parts li{display:grid;grid-template-columns:76px minmax(0,1fr);gap:7px;align-items:center;padding:6px 7px;border-radius:9px;background:#202d25}
.asm-role{font-size:.68rem;font-weight:800;text-align:center;border-radius:6px;padding:4px 2px;background:#33473a;color:#d0e6b7}
.asm-pmain b{display:block;font-size:.76rem;word-break:break-word}
.asm-pmain small{display:block;font-size:.66rem;color:#b4c6b9;margin-top:2px}
.asm-review{display:block;font-style:normal;font-size:.68rem;color:#f1c96b}
.asm-setpic{width:100%;border-radius:9px;background:#f6f3ee;display:block;margin-top:4px}
.asm-set{padding:6px 7px;border-radius:9px;background:#202d25;font-size:.74rem;margin-top:5px}
.guide-entry{display:inline-flex;align-items:center;gap:5px;min-height:36px;padding:3px 11px;border-radius:999px;border:1px solid #d1b25a;
  background:#2c2a1c;color:#f6e7bd;font:inherit;font-size:.74rem;font-weight:800;cursor:pointer;justify-self:start}
.guide-entry svg{width:16px;height:16px;flex:0 0 auto}
.guide-all{width:100%;justify-content:center;min-height:42px;border-radius:10px}
.guide-slim{min-height:34px;margin-top:5px;font-size:.74rem}
.guide-action{justify-content:center;border-radius:10px;min-height:46px;width:100%}
.order-line{display:grid;grid-template-columns:minmax(0,1fr) 66px;gap:4px;align-items:stretch}
.guide-side{flex-direction:column;justify-content:center;gap:2px;border-radius:10px;padding:3px 4px;font-size:.58rem;line-height:1.12;
  text-align:center;min-height:44px;justify-self:stretch}
.guide-side svg{width:18px;height:18px}
.lo-guide{display:flex;flex-wrap:wrap;gap:5px;margin-top:5px}
@media (max-width:359px){.asm-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-height:700px){.asm-text h3{font-size:1.05rem}.asm-text p{font-size:.84rem}.asm-foot .asm-btn{min-height:44px}.asm-bar{padding-block:5px 4px}
  .asm-bar .asm-thumb{width:34px;height:34px}.asm-confirm,.asm-said,.asm-hold{padding-block:3px}}
`;
export const wrenchIcon = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg>';
// One entry button: {id} for a known product, {title} for an order line's item title, or {all:true}.
export function guideButton({id, title, all, label, from} = {}) {
  const attr = (all ? 'data-guide="all"' : id ? 'data-guide="' + esc(id) + '"' : 'data-guide-title="' + esc(title) + '"') +
    (from ? ' data-guide-from="' + esc(from) + '"' : '');
  return '<button type="button" class="guide-entry' + (all ? ' guide-all' : '') + '" ' + attr + '>' + wrenchIcon +
    esc(label || (all ? 'How to put products together' : 'How to put this together')) + '</button>';
}

export function mountAssemblyGuide(app, {show3D} = {}) {
  if (!document.getElementById('assemblyGuideCss')) {
    const style = document.createElement('style'); style.id = 'assemblyGuideCss'; style.textContent = CSS; document.head.append(style);
  }
  const layer = document.createElement('section');
  layer.id = 'assemblyGuide'; layer.hidden = true;
  layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-label', 'How to put it together');
  app.append(layer);
  const view = {screen: 'list', kit: null, step: 0, note: '', only: null, from: ''};

  function place() {   // fill the space between the header and the bottom tabs
    const header = app.querySelector('header.header'), tabs = document.getElementById('workflow');
    const top = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const tabTop = tabs && !tabs.hidden ? tabs.getBoundingClientRect().top : innerHeight;
    layer.style.top = top + 'px';
    layer.style.bottom = Math.max(0, innerHeight - tabTop) + 'px';
  }
  const close = '<button type="button" class="asm-btn asm-x" data-ag="close" aria-label="Close">×</button>';
  const tile = k => '<button type="button" class="asm-prod" data-ag="kit:' + k.id + '" aria-label="' + esc(k.name) + '">' + photo(k) +
    '<b>' + esc(k.name) + '</b>' + (dup.has(k.name) && k.sub ? '<small>' + esc(k.sub) + '</small>' : '') + '</button>';
  function list() {
    let body = view.note ? '<p class="asm-note">' + esc(view.note) + '</p>' : '';
    if (view.only) body += '<div class="asm-grid">' + view.only.map(tile).join('') + '</div>' +
      '<button type="button" class="asm-link" data-ag="all">See all products</button>';
    else for (const [g, label, hint] of GROUPS) {
      const ks = KITS.filter(k => groupOf(k) === g);
      if (ks.length) body += '<h3 class="asm-group">' + label + '<small>' + ks.length + ' · ' + hint + '</small></h3><div class="asm-grid">' + ks.map(tile).join('') + '</div>';
    }
    return '<div class="asm-bar"><h2>How to put it together<small>Pick a product</small></h2>' + close + '</div><div class="asm-body">' + body + '</div>';
  }
  function bar(k, sub) {
    return '<div class="asm-bar"><button type="button" class="asm-btn" data-ag="back" aria-label="All products">‹ All</button>' +
      photo(k, 'asm-thumb') + '<h2>' + esc(k.name) + '<small>' + esc(sub) + '</small></h2>' + close + '</div>';
  }
  function flow() {   // framed wall art: one step per screen, clip from the Build 11 video
    const k = view.kit, i = view.step, s = FRAMED[i], n = FRAMED.length;
    const media = MEMBERS
      ? '<img alt="' + esc(s.title) + ', shown in the shop video" draggable="false" src="' + esc(clipURL(s.clip)) + '" onerror="this.remove()">' +
        (keyed(k) ? '' : '<span class="asm-shown">Shown: Graboid</span>') + (s.setInset && !keyed(k) ? setPicture(k.sets[0], 'asm-inset') : '')
      : photo(k, 'asm-photo') + '<span class="asm-shown">Sign in to see the shop video</span>';
    const note = pick(s.note, k);
    let text = '<h3>' + esc(s.title) + '</h3><p>' + esc(pick(s.text, k)) + '</p>';
    if (s.parts) {
      text += partChips(k);
      if (k.kind === 'set') text += '<p>This set: ' + esc(k.of.map(id => byId.get(id)?.name).filter(Boolean).join(' + ')) + '. Build each one.</p>';
      if (k.hold) text += '<div class="asm-hold">⚠ On hold in Gabe\'s Print Index</div>';
      if (k.missing) text += '<div class="asm-confirm">' + esc(k.missing) + '</div>';
      if (!keyed(k)) text += '<div class="asm-said">Gabe: every framed piece goes together like the Graboid. Round frames share round backings, oval frames oval ones.</div>';
      text += '<button type="button" class="asm-link" data-ag="files">Gabe\'s files and sizes ›</button>';
    }
    if (note) text += '<div class="asm-confirm">' + esc(note) + '</div>';
    const left = i === 0
      ? (k.in3d && show3D ? '<button type="button" class="asm-btn" data-ag="3d">See it in 3D</button>' : '<button type="button" class="asm-btn" disabled>‹ Back</button>')
      : '<button type="button" class="asm-btn" data-ag="prev">‹ Back</button>';
    return bar(k, 'Step ' + (i + 1) + ' of ' + n + (view.from ? ' · ' + view.from : '')) +
      '<div class="asm-dots" aria-hidden="true">' + FRAMED.map((_, j) => '<i class="' + (j < i ? 'done' : j === i ? 'now' : '') + '"></i>').join('') + '</div>' +
      '<div class="asm-body"><div class="asm-flow"><div class="asm-media">' + media + '</div><div class="asm-text">' + text + '</div></div></div>' +
      '<div class="asm-foot">' + left + '<button type="button" class="asm-btn primary" data-ag="' + (i < n - 1 ? 'next' : 'close') + '">' +
      (i < n - 1 ? 'Next ›' : 'Done ✓') + '</button></div>';
  }
  function simple() {   // lamps, other pieces, and products with no files: one screen
    const k = view.kit, g = groupOf(k);
    let text;
    if (g === 'nofile') text = '<h3>No print files yet</h3><p>' + esc(k.nofile || 'Gabe hasn\'t shared the files for this one.') +
      '</p><div class="asm-confirm">It\'s on Gabe\'s phone list.</div>' +
      (k.notes?.length ? '<button type="button" class="asm-link" data-ag="files">Notes ›</button>' : '');
    else text = '<h3>Print the parts</h3>' + partChips(k) + (k.missing ? '<div class="asm-confirm">' + esc(k.missing) + '</div>' : '') +
      '<div class="asm-said">Gabe: nothing special to put these together.</div>' +
      '<p>Then pack it on the order\'s Packing screen.</p>' +
      '<button type="button" class="asm-link" data-ag="files">Gabe\'s files and sizes ›</button>';
    return bar(k, view.from || GROUPS.find(([id]) => id === g)[1]) +
      '<div class="asm-body"><div class="asm-flow"><div class="asm-media">' + photo(k, 'asm-photo') + '</div><div class="asm-text">' + text + '</div></div></div>' +
      '<div class="asm-foot"><button type="button" class="asm-btn primary" data-ag="close">Done ✓</button></div>';
  }
  function files() {   // the detail Gabe prints from: file names, sizes, dates, his 15 Dec frame-set notes
    const k = view.kit;
    let body = (k.hold ? '<div class="asm-hold">⚠ ' + esc(k.hold) + '</div>' : '') + (k.caution ? '<p class="asm-note" style="margin-top:6px">' + esc(k.caution) + '</p>' : '') +
      (k.missing ? '<div class="asm-confirm">' + esc(k.missing) + '</div>' : '') +
      (k.parts.length ? '<h3 class="asm-h3">Parts</h3>' + partRows(k) : '<p class="asm-note" style="margin-top:6px">' + esc(k.nofile || 'No print files yet.') + '</p>') +
      (k.notes?.length ? '<h3 class="asm-h3">Notes</h3>' + k.notes.map(n => '<p class="asm-note">' + esc(n) + '</p>').join('') : '');
    for (const s of k.sets) body += '<h3 class="asm-h3">Gabe\'s frame set ' + String(s.n).padStart(2, '0') + ' (15 Dec)</h3>' + setPicture(s) +
      '<div class="asm-set">Frame ' + esc(mm(s.frame)) + ' · backing ' + esc(mm(s.backing)) + (s.panel ? ' · ' + s.panel.toFixed(1) + ' mm panel' : '') +
      (s.note ? '<br>Gabe: “' + esc(s.note) + '”' : '') + '<br>Physical fit: ' + esc(s.fit) + (s.older ? '<br><i>' + esc(s.older) + '</i>' : '') + '</div>';
    return '<div class="asm-bar"><button type="button" class="asm-btn" data-ag="return" aria-label="Back to the steps">‹ Steps</button><h2>' + esc(k.name) +
      '<small>Gabe\'s files and sizes (20 Dec)</small></h2>' + close + '</div><div class="asm-body">' + body + '</div>';
  }
  function paint() {
    place();
    layer.dataset.screen = view.screen;
    layer.innerHTML = view.screen === 'flow' ? flow() : view.screen === 'simple' ? simple() : view.screen === 'files' ? files() : list();
    layer.querySelector('.asm-body')?.scrollTo(0, 0);
  }
  const home = k => groupOf(k) === 'framed' ? 'flow' : 'simple';
  function openKit(id, from = view.from) {
    const k = byId.get(id);
    if (!k) return openAll();
    Object.assign(view, {kit: k, from, step: 0, screen: home(k)});
    show();
  }
  function openAll(note = '', only = null, from = '') { Object.assign(view, {screen: 'list', note, only, from, kit: null}); show(); }
  function openTitle(title, from = '') {
    const found = matchKits(title);
    if (found.length === 1) return openKit(found[0].id, from);
    if (found.length > 1) return openAll('“' + title + '” matches ' + found.length + ' products. Pick the right one.', found, from);
    openAll('No product in Gabe\'s files matched “' + title + '”. Pick it below.');
  }
  function show() { layer.hidden = false; paint(); app.dataset.guide = 'open'; }
  function hide() { layer.hidden = true; delete app.dataset.guide; }

  layer.addEventListener('click', event => {
    const key = event.target.closest('[data-ag]')?.dataset.ag;
    if (!key) return;
    const [verb, arg] = key.split(':');
    if (verb === 'close') hide();
    else if (verb === 'all' || verb === 'back') openAll();
    else if (verb === 'kit') openKit(arg);   // keeps the order line it came from (list of matches)
    else if (verb === 'files') { view.screen = 'files'; paint(); }
    else if (verb === 'return') { view.screen = home(view.kit); paint(); }
    else if (verb === 'next') { view.step = Math.min(view.step + 1, FRAMED.length - 1); paint(); }
    else if (verb === 'prev') { view.step = Math.max(view.step - 1, 0); paint(); }
    else if (verb === '3d') { hide(); show3D?.(view.kit.id); }
  });
  // Entry buttons anywhere in the app (Orders list, order lines, live order rows).
  document.addEventListener('click', event => {
    const entry = event.target.closest('[data-guide],[data-guide-title]');
    if (!entry || layer.contains(entry)) return;
    event.preventDefault();
    const from = entry.dataset.guideFrom || '';
    if (entry.dataset.guide === 'all') openAll();
    else if (entry.dataset.guide) openKit(entry.dataset.guide, from);
    else openTitle(entry.dataset.guideTitle, from);
  });
  // A bottom tab closes the guide (the tab itself still does its own job).
  document.getElementById('workflow')?.addEventListener('click', () => { if (!layer.hidden) hide(); }, true);
  addEventListener('resize', () => { if (!layer.hidden) place(); });
  addEventListener('keydown', event => { if (event.key === 'Escape' && !layer.hidden) hide(); });
  return {open: openKit, openTitle, openAll, close: hide, isOpen: () => !layer.hidden, kits: KITS};
}
