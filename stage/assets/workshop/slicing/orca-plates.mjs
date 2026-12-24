// OrcaSlicer's plates in the twin's Prepare and Preview (kit 2C, 21 Dec 2026, Claude side session for orchestrator 3).
// Anthony, 20 Dec 2026 (summary, relayed by orchestrator 3): OrcaSlicer inside the twin must be identical to real OrcaSlicer
// 2.5.4, with every menu, tab, panel and setting; the only allowed difference is small adjustments to fit a phone screen.
// Labels and behavior are OrcaSlicer 2.5.4's own (tag v2.5.4; the kit's README lists every file:line):
//   36 plates at most ............ PartPlate.hpp:60 (MAX_PLATE_COUNT), Plater.cpp:15081-15083 and 24013 (not while slicing)
//   "Add plate" .................. GLCanvas3D.cpp:7679; an empty plate at the end, then shown (Plater.cpp:23641-23657)
//   plate icons .................. PartPlate.cpp:2603-2752: "Remove current plate (if not last one)", "Edit current plate name",
//                                  "Move plate to the front"; a plate with no name reads "Untitled" (PartPlate.cpp:4318)
//   Delete plate ................. PartPlateList::delete_plate, PartPlate.cpp:6775-6898: never the last plate; the plate before
//                                  the removed one is shown (the first plate when the first is removed)
//   Move plate to the front ...... Plater.cpp:23564, PartPlateList::move_plate_to_index, PartPlate.cpp:7149-7210
//   Duplicate Current Plate ...... MainFrame.cpp:3265-3269, PartPlateList::duplicate_plate, PartPlate.cpp:6704-6731: a new plate at
//                                  the end with copies of this plate's objects; plate settings are not copied; the view stays
//   "Edit Plate Name" ............ Plater.cpp:23550-23563, PlateSettingsDialog.cpp:711-722 ("Plate name", up to 250 characters)
//   "Slice plate" / "Slice all" .. MainFrame.cpp:2318-2329, 2463-2494 (the arrow picks which one the button does; Slice all is
//                                  always on, :2547-2559); "Slicing plate %1%: %2%" PartPlate.cpp:5505
//   "Select Plate" in Preview .... GLCanvas3D.cpp:7807-7866, 10575-10735; "Statistics of All Plates", "Total estimation",
//                                  "Total time" GCodeViewer.cpp:3471, 3746-3752 (offered once two or more plates have objects)
//   print and export list ........ MainFrame.cpp:2214-2275 ("Print plate", "Print all", "Send", "Send all", "Export plate sliced
//                                  file", "Export all sliced file", "Export G-code file"; other makers: "Print", "Export G-code file")
//   export file names ............ Plater.cpp:14420-14430 (_<plate name>, or _plate_<n> when there are two or more plates)
// Phone changes (README "Phone changes"): one plate shows at a time, with the plates as numbered buttons beside Slice plate;
// the three extra plate icons sit under the plate type (beside the plate) or on a second row (over it); removing a plate that
// has objects asks first, because the twin has no Undo. Each plate is its own cloud slicer job in today's job format.
import {formatDuration} from './gcode-parse.mjs';

export const MAX_PLATES = 36;
const ROW_H = 36;   // the second icon row when the icons sit over the plate
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const r2 = n => Math.round(n * 100) / 100;
const wait = ms => new Promise(r => setTimeout(r, ms));
const NO_SETTINGS = {name: '', bed: '', seq: '', spiral: '', first: 'auto', other: 'auto', locked: false};

// ---------- plate list math (pure; tests/unit-plates.mjs) ----------
export const freshList = () => ({seq: 0, cur: 0, list: [{uid: '', rec: null}]});
// Where a plate's model file and slice are kept on this device: the first plate uses the printer's own keys (as before plates),
// every added plate its own ("<printer>@p<n>"), so nothing moves when plates are added, moved or removed.
export const plateKey = (id, uid) => (uid ? `${id}@${uid}` : id);
// PartPlateList::delete_plate (PartPlate.cpp:6775-6898): the plate shown after plate `at` is removed, or -1 (last plate).
export function afterDelete(count, cur, at) {
  if (count <= 1 || at < 0 || at >= count || cur < 0 || cur >= count) return -1;
  if (cur === at && at === 0) return 0;
  return cur >= at ? cur - 1 : cur;
}
// PartPlateList::move_plate_to_index (PartPlate.cpp:7149-7210): the others shift along.
export function moveTo(list, from, to) {
  const l = [...list];
  if (from === to || from < 0 || to < 0 || from >= l.length || to >= l.length) return l;
  const [p] = l.splice(from, 1); l.splice(to, 0, p); return l;
}
// Plater::priv::get_export_gcode_filename (Plater.cpp:14420-14430).
export function exportName(base, name, count, index) {
  if (name) return `${base}_${name}`;
  if (count > 1) return `${base}_plate_${index + 1}`;
  return base;
}
// Duplicate Current Plate: the same objects, copies, places, transforms and object settings; the new plate's own settings
// (name, plate type, print sequence, spiral vase, lock) start fresh, and it is not sliced (PartPlate.cpp:6704-6731).
export function duplicateRec(rec) {
  const c = JSON.parse(JSON.stringify(rec || {}));
  if (c.prepare && typeof c.prepare === 'object') c.prepare.plate = {...NO_SETTINGS};
  c.note = null; c.layer = null;
  return c;
}
// Statistics of All Plates: the sliced plates' time and filament, added up (GCodeViewer.cpp:3746-3752 "Total estimation").
export function totals(rows) {
  const done = rows.filter(r => r.sliced);
  return {seconds: done.reduce((a, r) => a + (Number(r.seconds) || 0), 0), grams: r2(done.reduce((a, r) => a + (Number(r.grams) || 0), 0)),
    sliced: done.length, waiting: rows.filter(r => r.objects && !r.sliced).length};
}
function cleanThumb(t) {
  const pair = v => Array.isArray(v) && v.length >= 2 && Number.isFinite(+v[0]) && Number.isFinite(+v[1]);
  if (!t || !pair(t.bed) || !pair(t.size) || !Array.isArray(t.all)) return null;
  return {bed: [+t.bed[0], +t.bed[1]], size: [+t.size[0], +t.size[1]], all: t.all.filter(pair).slice(0, 60).map(c => [+c[0], +c[1]])};
}
export function cleanRec(r) {
  if (!r || typeof r !== 'object') return null;
  return {modelId: typeof r.modelId === 'string' && r.modelId ? r.modelId : null, modelName: String(r.modelName || '').slice(0, 300), layout: !!r.layout,
    rev: Math.max(0, Number(r.rev) || 0), qty: Math.max(1, Math.min(60, Math.round(Number(r.qty) || 1))), layer: Number.isFinite(r.layer) ? r.layer : null,
    note: r.note && typeof r.note.text === 'string' ? {text: r.note.text.slice(0, 1000), err: !!r.note.err} : null,
    prepare: r.prepare && typeof r.prepare === 'object' ? r.prepare : null, transform: r.transform && typeof r.transform === 'object' ? r.transform : null,
    thumb: cleanThumb(r.thumb)};
}
// A saved plate list as kept with the printer's other Prepare choices; null = not a valid list (one plain plate then).
export function cleanList(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.list) || !d.list.length || d.list.length > MAX_PLATES) return null;
  const seen = new Set(), list = [];
  for (const x of d.list) {
    const uid = typeof x?.uid === 'string' && /^(p\d{1,6})?$/.test(x.uid) ? x.uid : null;
    if (uid == null || seen.has(uid)) return null;
    seen.add(uid); list.push({uid, rec: cleanRec(x.rec)});
  }
  const cur = Number.isInteger(d.cur) && d.cur >= 0 && d.cur < list.length ? d.cur : 0;
  list[cur].rec = null;
  const seq = Math.max(Number.isInteger(d.seq) ? d.seq : 0, ...list.map(x => Number(x.uid.slice(1)) || 0));
  return {seq, cur, list};
}

const ICON = {
  add: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 7.2v5.6M7.2 10h5.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  del: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.8 10.5h6.4L14 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8.6 9v5M11.4 9v5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  front: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 3.5h12" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M10 16.5V7M6.2 10.6L10 6.8l3.8 3.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  edit: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 16l.7-3.3 8.6-8.6a1.6 1.6 0 012.3 0l.3.3a1.6 1.6 0 010 2.3L7.3 15.3z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M12 5.4l2.6 2.6" stroke="currentColor" stroke-width="1.4"/></svg>',
  caret: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  all: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="2.5" width="6.5" height="6.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="11" y="2.5" width="6.5" height="6.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="2.5" y="11" width="6.5" height="6.5" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 14.5h5M14.5 12v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
};
// OrcaSlicer's print and export choices (MainFrame.cpp:2214-2275). Bambu Lab printers on Bambu's network get the first list;
// other makers' printers the second. a = what the twin does; soon = listed as OrcaSlicer has it, not in the twin yet.
const PRINT_BBL = [['Print plate', 'printPlate'], ['Print all', null], ['Send', null], ['Send all', null],
  ['Export plate sliced file', 'exportPlate'], ['Export all sliced file', 'exportAll'], ['Export G-code file', 'exportGcode']];
const PRINT_OTHER = [['Print', 'printPlate'], ['Export G-code file', 'exportGcode']];

// opts (from orca-slice.mjs): {host (#orcaSlice), prepareUi, getPrinter(), getType(), getModel(), getQty(), busy(), capture() (the
//   plate on screen as a record), load(rec, key) (show another plate), changed() (save), refresh() (orca-slice update()),
//   thumb() (the plate on screen's drawing), resultOf(key) (a kept slice), currentResult(), dropKeys(keys), copyFile(from, to),
//   gcode() (the plate on screen's G-code text), isGabe}
export function createPlates(opts) {
  const per = new Map();   // printer id -> {seq, cur, list: [{uid, rec}]}; the plate on screen has rec null (it lives in Prepare)
  let sliceMode = 'plate';   // the Slice button starts on Slice plate (MainFrame.cpp:2318)
  let ui = null, grp = null, dlg = null, pop = null, prevPop = null, stats = null, sig = '', toastT = 0;
  const pid = () => opts.getPrinter()?.id || '';
  function P(id = pid()) { if (!per.has(id)) per.set(id, freshList()); return per.get(id); }
  const key = (id = pid()) => { const p = per.get(id); return p ? plateKey(id, p.list[p.cur].uid) : id; };
  const count = (id = pid()) => per.get(id)?.list.length || 1;
  const index = (id = pid()) => per.get(id)?.cur || 0;
  const number = () => index() + 1;
  const keys = (id = pid()) => (per.get(id)?.list || [{uid: ''}]).map(x => plateKey(id, x.uid));
  // What plate i holds, for its button, the object list and the Preview strip.
  function info(i, id = pid()) {
    const p = P(id), k = plateKey(id, p.list[i]?.uid || '');
    if (i === p.cur) {
      const m = opts.getModel(), st = opts.prepareUi.state(id);
      return {name: st.plate?.name || '', objName: m ? (st.objName || m.name || '') : '', qty: m ? (m.layout ? 1 : opts.getQty()) : 0, thumb: opts.thumb?.() || null, key: k};
    }
    const r = p.list[i]?.rec || {}, pr = r.prepare || {};
    return {name: pr.plate?.name || '', objName: r.modelId ? (pr.objName || r.modelName || '') : '', qty: r.modelId ? (r.layout ? 1 : r.qty || 1) : 0, thumb: r.thumb || null, key: k};
  }
  const title = (i, inf = info(i)) => `Plate ${i + 1}${inf.name ? ` (${inf.name})` : ''}`;
  const resultFor = i => (i === index() ? opts.currentResult() : null) || opts.resultOf(info(i).key) || null;

  // ---------- changing plates ----------
  function busyNote() { if (!opts.busy()) return false; say('A slice is running. Wait for it to finish first.'); return true; }
  function select(i, force = false) {
    const id = pid(), p = P(id);
    if (!id || i === p.cur || !(i >= 0 && i < p.list.length)) return false;
    if (!force && busyNote()) return false;
    p.list[p.cur].rec = cleanRec(opts.capture());
    p.cur = i;
    const rec = p.list[i].rec; p.list[i].rec = null;
    opts.load(rec, key(id));
    paint();
    return true;
  }
  // Add plate (Plater.cpp:23641-23657): an empty plate at the end, then shown.
  function add() {
    const id = pid(), p = P(id);
    if (!id || busyNote()) return -1;
    if (p.list.length >= MAX_PLATES) { say(`OrcaSlicer has up to ${MAX_PLATES} plates.`); return -1; }
    p.list[p.cur].rec = cleanRec(opts.capture());
    p.list.push({uid: 'p' + (++p.seq), rec: null}); p.cur = p.list.length - 1;
    opts.load(null, key(id));
    paint();
    return p.cur;
  }
  // Duplicate Current Plate (PartPlate.cpp:6704-6731): returns the new plate's number, or a sentence saying why not.
  function duplicate() {
    const id = pid(), p = P(id);
    if (!id) return 'Open a printer first.';
    if (opts.busy()) return 'A slice is running. Wait for it to finish first.';
    if (p.list.length >= MAX_PLATES) return `OrcaSlicer has up to ${MAX_PLATES} plates.`;
    const uid = 'p' + (++p.seq), now = cleanRec(opts.capture());
    if (now.modelId === 'file') opts.copyFile(key(id), plateKey(id, uid));
    p.list.push({uid, rec: cleanRec(duplicateRec(now))});
    paint(true); opts.changed();
    say(`Plate ${p.list.length} is a copy of this plate's objects.`);
    return p.list.length;
  }
  // Remove current plate (if not last one) / Delete Plate (PartPlate.cpp:6775-6898).
  function remove(confirmed = false) {
    const id = pid(), p = P(id);
    if (!id) return false;
    if (p.list.length <= 1) { say('Remove current plate (if not last one): this is the only plate, so it stays.'); return false; }
    if (busyNote()) return false;
    if (!confirmed && opts.getModel()) {   // the twin has no Undo, so a plate with objects asks first
      ask(`Remove Plate ${p.cur + 1} and its objects? The twin has no Undo, so this asks first.`, 'Delete Plate', () => remove(true));
      return false;
    }
    const at = p.cur, next = afterDelete(p.list.length, p.cur, at), dead = p.list[at];
    p.list.splice(at, 1); p.cur = next;
    const rec = p.list[next].rec; p.list[next].rec = null;
    opts.dropKeys([plateKey(id, dead.uid)]);
    opts.load(rec, key(id));
    paint(true);
    say(`Plate ${at + 1} removed.`);
    return true;
  }
  // Move plate to the front (Plater.cpp:23564): this plate becomes Plate 1 and stays on screen.
  function moveFront() {
    const p = P();
    if (p.cur === 0) { say('This is already Plate 1.'); return false; }
    if (busyNote()) return false;
    p.list = moveTo(p.list, p.cur, 0); p.cur = 0;
    paint(true); opts.refresh();
    say('Moved to the front: this is Plate 1 now.');
    return true;
  }
  function rename(v) { opts.prepareUi.state().plate.name = String(v ?? '').trim().slice(0, 250); opts.refresh(); paint(true); }

  // ---------- kept with the printer's other Prepare choices (orca-slice.mjs snapshot) ----------
  function saved(id) {
    const p = per.get(id); if (!p || (p.list.length === 1 && !p.list[0].uid)) return null;
    return {v: 1, seq: p.seq, cur: p.cur, list: p.list.map(x => ({uid: x.uid, rec: x.rec}))};
  }
  function restore(id, d) { const l = cleanList(d); if (l) per.set(id, l); else per.delete(id); sig = ''; }
  // Start over: one plate again. Returns the added plates' keys, so their files and slices go too.
  function reset(id) { const k = keys(id).filter(x => x !== id); per.delete(id); sig = ''; return k; }
  function hide() { closePop(); closePrev(); closeStats(); closeDialog(); }

  // ---------- on screen ----------
  function say(msg) {
    const t = opts.host.querySelector('.opr-toast');
    if (!t || !msg) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function mount() {
    if (ui?.go?.isConnected) return true;
    if (typeof document === 'undefined') return false;
    const go = opts.host.querySelector('.os-pane[data-pane=prepare] .os-go'), slice = go?.querySelector('.os-slice');
    if (!slice) return false;
    const plates = document.createElement('div'); plates.className = 'opl-plates';
    plates.innerHTML = `<div class="opl-strip" role="tablist" aria-label="Plates"></div><button type="button" class="opl-add" data-opl="add" title="Add plate" aria-label="Add plate">${ICON.add}</button>`;
    const split = document.createElement('span'); split.className = 'opl-split';
    const dd = document.createElement('button'); dd.type = 'button'; dd.className = 'os-btn opl-sdd'; dd.dataset.opl = 'sliceMenu';
    dd.setAttribute('aria-haspopup', 'menu'); dd.setAttribute('aria-expanded', 'false'); dd.title = 'Slice all or Slice plate'; dd.setAttribute('aria-label', 'Slice all or Slice plate'); dd.innerHTML = ICON.caret;
    go.insertBefore(plates, slice); go.insertBefore(split, slice); split.append(dd, slice);
    const txt = [...slice.childNodes].find(n => n.nodeType === 3 && /Slice plate/.test(n.textContent));
    const label = document.createElement('span'); label.className = 'opl-slabel'; label.textContent = 'Slice plate';
    if (txt) txt.replaceWith(label); else slice.append(label);
    go.classList.add('opl-go');
    go.addEventListener('click', e => {
      const b = e.target.closest('[data-opl],[data-plate],[data-smode]'); if (!b || !go.contains(b)) return;
      e.stopPropagation();
      if (b.dataset.plate != null) return void select(Number(b.dataset.plate));
      if (b.dataset.smode) { sliceMode = b.dataset.smode; closePop(); paint(true); opts.refresh(); return; }
      if (b.dataset.opl === 'add') return void add();
      if (b.dataset.opl === 'sliceMenu') return pop && !pop.hidden ? closePop() : openSliceMenu();
    });
    document.addEventListener('pointerdown', e => {
      if (pop && !pop.hidden && !pop.contains(e.target) && !e.target.closest?.('[data-opl=sliceMenu]')) closePop();
      if (prevPop && !prevPop.hidden && !prevPop.contains(e.target) && !e.target.closest?.('[data-opl=printMenu]')) closePrev();
    }, true);
    ui = {go, strip: plates.querySelector('.opl-strip'), addBtn: plates.querySelector('.opl-add'), dd, slice, label};
    return true;
  }
  // The plate buttons, Add plate, the Slice button's words and the plate icons. Cheap when nothing changed.
  function paint(force = false) {
    if (!mount()) return;
    const id = pid(), p = P(id), busy = opts.busy();
    const s = JSON.stringify([id, p.cur, p.list.map((x, i) => [x.uid, info(i, id).name, info(i, id).qty > 0]), busy, sliceMode]);
    ui.label.textContent = sliceMode === 'all' ? 'Slice all' : 'Slice plate';
    ui.addBtn.disabled = busy || p.list.length >= MAX_PLATES;
    ui.addBtn.title = p.list.length >= MAX_PLATES ? `Add plate: OrcaSlicer has up to ${MAX_PLATES} plates` : 'Add plate';
    ui.dd.disabled = busy;
    paintGroup();
    if (!force && s === sig) return;
    sig = s;
    ui.strip.innerHTML = p.list.map((_, i) => {
      const inf = info(i, id), on = i === p.cur;
      return `<button type="button" role="tab" class="opl-tab${inf.qty ? '' : ' empty'}" data-plate="${i}" aria-selected="${on}" title="${esc(title(i, inf))}${inf.qty ? '' : ': empty'}" aria-label="${esc(title(i, inf))}${inf.qty ? '' : ', empty'}"${busy && !on ? ' disabled' : ''}>${i + 1}</button>`;
    }).join('');
    const cur = ui.strip.children[p.cur];
    if (cur) { const l = cur.offsetLeft, r = l + cur.offsetWidth; if (l < ui.strip.scrollLeft) ui.strip.scrollLeft = l - 4; else if (r > ui.strip.scrollLeft + ui.strip.clientWidth) ui.strip.scrollLeft = r - ui.strip.clientWidth + 4; }
  }
  function openSliceMenu() {
    if (!pop) {
      pop = document.createElement('div'); pop.className = 'opl-pop opl-spop'; pop.setAttribute('role', 'menu'); pop.setAttribute('aria-label', 'Slice');
      ui.go.append(pop);
    }
    // MainFrame.cpp:2463-2494: "Slice all" first, then "Slice plate"
    pop.innerHTML = [['all', 'Slice all'], ['plate', 'Slice plate']].map(([m, l]) =>
      `<button type="button" role="menuitemradio" class="opl-pi2" data-smode="${m}" aria-checked="${sliceMode === m}"><i aria-hidden="true">${sliceMode === m ? '✓' : ''}</i>${l}</button>`).join('');
    pop.hidden = false; ui.dd.setAttribute('aria-expanded', 'true');
  }
  function closePop() { if (pop) pop.hidden = true; ui?.dd?.setAttribute('aria-expanded', 'false'); }

  // The plate icons OrcaSlicer has beside the plate that the twin's plate bar did not have yet: the plate's name with its edit
  // icon, Move plate to the front, Remove current plate. Beside the plate: under the plate type; over the plate: a second row.
  function ensureGroup(box) {
    if (grp?.isConnected && grp.parentElement === box) return;
    grp = document.createElement('div'); grp.className = 'opl-grp'; grp.setAttribute('role', 'toolbar'); grp.setAttribute('aria-label', 'Plate');
    grp.innerHTML = `<button type="button" class="opl-name" data-opl="name" title="Edit current plate name" aria-label="Edit current plate name">${ICON.edit}<span></span></button>
      <button type="button" class="opl-ic" data-opl="front" title="Move plate to the front" aria-label="Move plate to the front">${ICON.front}</button>
      <button type="button" class="opl-ic" data-opl="del" title="Remove current plate (if not last one)" aria-label="Remove current plate (if not last one)">${ICON.del}</button>`;
    box.append(grp);
    grp.addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('button[data-opl]'); if (!b) return;
      if (b.dataset.opl === 'name') return openName();
      if (b.dataset.opl === 'front') return void moveFront();
      if (b.dataset.opl === 'del') return void remove();
    });
  }
  function paintGroup() {
    if (!grp?.isConnected) return;
    const p = P(), nm = opts.prepareUi.state().plate?.name || '';
    grp.querySelector('.opl-name span').textContent = nm || 'Untitled';   // PartPlate.cpp:4318
    grp.querySelector('.opl-name').title = `Edit current plate name (Plate ${p.cur + 1}: ${nm || 'Untitled'})`;
    grp.querySelector('[data-opl=front]').disabled = p.cur === 0;
    grp.querySelector('[data-opl=del]').disabled = p.list.length <= 1;
  }
  // Called right after orca-prepare.mjs place(): g = the plate drawing's {w, h, left, top}; mode = 'row' | 'side'.
  function place(box, g, mode) {
    ensureGroup(box); paintGroup();
    box.querySelector('.opr-tools')?.setAttribute('aria-label', `Plate ${index() + 1}`);
    const chip = box.querySelector('.opr-bed'), bar = box.querySelector('.opr-bar');
    grp.hidden = !bar || bar.hidden;
    if (grp.hidden) return;
    grp.dataset.mode = mode;
    const name = grp.querySelector('.opl-name');
    name.classList.remove('opl-icononly');
    // Row mode: a row of their own under the tools, or left of the plate when the drawing leaves room (orca-prepare.mjs decides;
    // then the name shows on tap if the three do not fit beside the drawing)
    if (mode === 'row') {
      const beside = box.dataset.oplIcons === 'beside';
      grp.style.cssText = `left:8px;top:${beside ? Math.max(g.top, 30) : 28 + 36}px;width:auto`;
      if (beside && grp.offsetWidth > g.left - 12) name.classList.add('opl-icononly');
      return;
    }
    const cw = Math.max(44, Math.min(g.left - 8, 72)), left = Math.max(4, g.left - cw - 4);
    const t0 = Math.max(g.top, 30), top = chip && !chip.hidden ? chip.offsetTop + chip.offsetHeight + 6 : t0;
    grp.style.cssText = `left:${left}px;top:${top}px;width:${cw}px`;
    if (top + grp.offsetHeight > g.top + g.h + 2) name.classList.add('opl-icononly');   // short of room: the name shows on tap
  }

  // ---------- Edit Plate Name (Plater.cpp:23550-23563, PlateSettingsDialog.cpp:711-722) ----------
  function pane() { return opts.host.querySelector('.os-pane[data-pane=prepare]') || opts.host; }
  function closeDialog() { dlg?.remove(); dlg = null; }
  function dialog(html, onClick) {
    closeDialog();
    dlg = document.createElement('div'); dlg.className = 'opr-dlg opl-dlg'; dlg.setAttribute('role', 'dialog');
    dlg.innerHTML = `<div class="opr-card">${html}</div>`;
    dlg.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (b) onClick(b, dlg); });
    dlg.addEventListener('input', e => e.stopPropagation()); dlg.addEventListener('change', e => e.stopPropagation());
    dlg.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); if (e.key === 'Enter' && e.target.matches('input')) dlg.querySelector('[data-dok]')?.click(); });
    pane().append(dlg);
    return dlg;
  }
  function openName() {
    const nm = opts.prepareUi.state().plate?.name || '';
    const d = dialog(`<h3>Edit Plate Name</h3><label class="opr-drow opl-nrow"><span>Plate name</span><input data-pname maxlength="250" value="${esc(nm)}" autocomplete="off"></label>
      <div class="opr-dbtns"><button type="button" class="opr-btn" data-dok>OK</button><button type="button" class="opr-btn ghost" data-dno>Cancel</button></div>`,
    (b, el) => {
      if (b.dataset.dno != null) return closeDialog();
      if (b.dataset.dok != null) { const v = el.querySelector('[data-pname]').value; closeDialog(); rename(v); }
    });
    const inp = d.querySelector('input'); inp.focus(); inp.select?.();
  }
  function ask(text, yes, fn) {
    dialog(`<p class="opr-ask">${esc(text)}</p><div class="opr-dbtns"><button type="button" class="opr-btn" data-dok>${esc(yes)}</button><button type="button" class="opr-btn ghost" data-dno>Cancel</button></div>`,
      b => { closeDialog(); if (b.dataset.dok != null) fn(); });
  }

  // ---------- Preview: Select Plate, Statistics of All Plates, the print and export list ----------
  const thumbSvg = t => {
    if (!t) return '';
    const [bw, bh] = t.bed, [w, d] = t.size, sw = r2(Math.max(bw, bh) / 50);
    return `<svg viewBox="0 0 ${bw} ${bh}" aria-hidden="true" preserveAspectRatio="xMidYMid meet"><rect width="${bw}" height="${bh}" fill="#e9ecec"/>${t.all.map(([x, y]) =>
      `<rect x="${r2(x - w / 2)}" y="${r2(bh - y - d / 2)}" width="${r2(w)}" height="${r2(d)}" fill="#00968855" stroke="#009688" stroke-width="${sw}"/>`).join('')}</svg>`;
  };
  function paintPreview() {
    const pane2 = opts.host.querySelector('.os-previewpane'); if (!pane2) return;
    const id = pid(), p = P(id), n = p.list.length, cur = opts.currentResult();
    let sel = pane2.querySelector('.opl-sel');
    if (!sel) {
      sel = document.createElement('div'); sel.className = 'opl-sel'; sel.setAttribute('role', 'toolbar'); sel.setAttribute('aria-label', 'Select Plate');
      pane2.append(sel);
      sel.addEventListener('click', e => {
        const b = e.target.closest('[data-pi]'); if (!b) return; e.stopPropagation();
        if (b.dataset.pi === 'all') return stats && !stats.hidden ? closeStats() : openStats();
        closeStats(); select(Number(b.dataset.pi));
      });
    }
    const full = p.list.map((_, i) => info(i, id)), nonEmpty = full.filter(x => x.qty).length;
    sel.hidden = !id || n <= 1;
    if (!sel.hidden) {
      sel.innerHTML = full.map((inf, i) => {
        const r = resultFor(i), on = i === p.cur;
        return `<button type="button" class="opl-pi${on ? ' on' : ''}${inf.qty ? '' : ' empty'}" data-pi="${i}" aria-pressed="${on}" title="${esc(title(i, inf))}: ${r ? 'sliced' : inf.qty ? 'not sliced yet' : 'empty'}" aria-label="${esc(title(i, inf))}, ${r ? 'sliced' : inf.qty ? 'not sliced yet' : 'empty'}">${thumbSvg(inf.thumb)}<b>${i + 1}</b>${r ? '<i aria-hidden="true">✓</i>' : ''}</button>`;
      }).join('') + (nonEmpty >= 2 ? `<button type="button" class="opl-pi opl-allp${stats && !stats.hidden ? ' on' : ''}" data-pi="all" title="Statistics of All Plates" aria-label="Statistics of All Plates">${ICON.all}</button>` : '');
    }
    // Beside the preview, not over it: the layer view (or the "not sliced" note) moves over to make room for the strip.
    pane2.classList.toggle('opl-many', !sel.hidden);
    if (!sel.hidden) {
      const area = pane2.querySelector('.os-prevhost:not([hidden]) .slc-prev-stage') || pane2.querySelector('.os-empty:not([hidden])');
      if (area) { const pr = pane2.getBoundingClientRect(), ar = area.getBoundingClientRect(); sel.style.top = Math.round(ar.top - pr.top + 2) + 'px'; sel.style.maxHeight = Math.max(52, Math.round(ar.height - 4)) + 'px'; }
    }
    const empty = pane2.querySelector('.os-empty');
    if (empty && !cur) empty.textContent = n > 1 ? `Plate ${p.cur + 1} is not sliced yet. Slice it in Prepare, or pick Slice all there.` : 'Nothing sliced yet. Pick a model in Prepare and tap Slice plate.';
    // The print and export list (OrcaSlicer's arrow on its Print button), next to Export once a plate is sliced.
    const go = pane2.querySelector('.os-prevgo');
    if (go && cur && !go.querySelector('[data-opl=printMenu]')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'os-btn ghost opl-pdd'; b.dataset.opl = 'printMenu';
      b.setAttribute('aria-haspopup', 'menu'); b.title = 'Print and export choices'; b.setAttribute('aria-label', 'Print and export choices'); b.innerHTML = ICON.caret;
      const exp = go.querySelector('a.os-btn'); exp ? exp.after(b) : go.prepend(b);
      b.addEventListener('click', e => { e.stopPropagation(); prevPop && !prevPop.hidden ? closePrev() : openPrev(); });
    }
    if (stats && !stats.hidden) openStats();
  }
  function openStats() {
    const pane2 = opts.host.querySelector('.os-previewpane'); if (!pane2) return;
    if (!stats) { stats = document.createElement('div'); stats.className = 'opl-stats'; stats.setAttribute('role', 'dialog'); stats.setAttribute('aria-label', 'Statistics of All Plates'); pane2.append(stats);
      stats.addEventListener('click', e => { if (e.target.closest('[data-sclose]')) { e.stopPropagation(); closeStats(); } }); }
    const id = pid(), rows = P(id).list.map((_, i) => {
      const inf = info(i, id), r = resultFor(i), m = r?.meta || {};
      return {i, inf, sliced: !!r, objects: inf.qty > 0, seconds: m.seconds, grams: m.grams};
    });
    const t = totals(rows);
    stats.innerHTML = `<div class="opl-sh"><b>Statistics of All Plates</b><button type="button" class="os-close" data-sclose>Done</button></div>
      <table><thead><tr><th>Plate</th><th>Time</th><th>Filament</th></tr></thead><tbody>${rows.filter(r => r.objects).map(r =>
        `<tr><td>${esc(title(r.i, r.inf))}</td><td>${r.sliced ? (r.seconds ? formatDuration(r.seconds) : '—') : 'not sliced'}</td><td>${r.sliced && r.grams ? r2(r.grams) + ' g' : '—'}</td></tr>`).join('')}</tbody></table>
      <h4>Total estimation</h4><p>Total time: <b>${t.seconds ? formatDuration(t.seconds) : '—'}</b> · Filament: <b>${t.grams ? t.grams + ' g' : '—'}</b></p>
      ${t.waiting ? `<p class="opl-wait">${t.waiting} plate${t.waiting > 1 ? 's are' : ' is'} not sliced yet. Slice all in Prepare to count ${t.waiting > 1 ? 'them' : 'it'} too.</p>` : ''}`;
    stats.hidden = false;
    opts.host.querySelector('.opl-allp')?.classList.add('on');
  }
  function closeStats() { if (stats) stats.hidden = true; opts.host.querySelector('.opl-allp')?.classList.remove('on'); }
  function openPrev() {
    const go = opts.host.querySelector('.os-previewpane .os-prevgo'); if (!go) return;
    if (!prevPop) {
      prevPop = document.createElement('div'); prevPop.className = 'opl-pop opl-ppop'; prevPop.setAttribute('role', 'menu'); prevPop.setAttribute('aria-label', 'Print and export');
      prevPop.addEventListener('click', e => { const b = e.target.closest('[data-pa]'); if (!b) return; e.stopPropagation(); void printAction(b.dataset.pa, b.dataset.l); });
    }
    go.append(prevPop);
    const list = /bambu/i.test(opts.getType()?.label || '') ? PRINT_BBL : PRINT_OTHER;
    prevPop.innerHTML = list.map(([l, a]) => `<button type="button" role="menuitem" class="opl-pi2${a ? '' : ' soon'}" data-pa="${a || 'soon'}" data-l="${esc(l)}"><span>${esc(l)}</span>${a ? '' : '<small>soon</small>'}</button>`).join('') + '<div class="opl-psay" role="status"></div>';
    prevPop.hidden = false;
  }
  function closePrev() { if (prevPop) prevPop.hidden = true; }
  const prevSay = html => { const s = prevPop?.querySelector('.opl-psay'); if (s) s.innerHTML = html; };
  function download(name, blobOrUrl) {
    const a = document.createElement('a');
    a.href = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    a.download = name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const base = r => String(r?.name || 'plate').replace(/\.(gcode\.)?(3mf|stl|obj)$/i, '').replace(/\.[^.]+$/, '');
  const fileName = b => exportName(b, opts.prepareUi.state().plate?.name || '', count(), index());
  async function printAction(a, label) {
    const r = opts.currentResult();
    if (a === 'soon') return prevSay(`<b>${esc(label)}</b> is coming soon in the twin. It is listed here because OrcaSlicer has it.`);
    if (a === 'printPlate') {
      if (!opts.isGabe) return prevSay('Sending to a real printer is only in Gabe\'s app.');
      opts.host.querySelector('.os-prevgo [data-send]')?.classList.add('opl-flash');
      return prevSay(`${esc(label)} is the <b>7 Send to printer</b> button.`);
    }
    if (a === 'exportAll') return prevSay(await exportAll());
    if (!r) return prevSay('Slice this plate first.');
    if (a === 'exportPlate') {
      if (!r.download) return prevSay(r.live ? 'The print file has expired. Slice again to export it.' : 'Simulation: no print file is made, so there is nothing to export.');
      const nm = fileName(base(r)) + '.gcode.3mf'; download(nm, r.download); return prevSay(`Exporting <b>${esc(nm)}</b>.`);
    }
    if (a === 'exportGcode') {
      if (!r.live) return prevSay('Simulation: no real G-code is made, so there is nothing to export.');
      const text = await opts.gcode(); if (!text) return prevSay('The G-code is no longer saved in the app. Slice again to export it.');
      const nm = fileName(base(r)) + '.gcode'; download(nm, new Blob([text], {type: 'text/plain'})); return prevSay(`Exporting <b>${esc(nm)}</b>.`);
    }
  }
  // Export all sliced file: OrcaSlicer writes one file holding every plate; the twin's cloud slicer makes one file per plate, so
  // each sliced plate's file downloads with OrcaSlicer's plate name in it. Returns what happened, as HTML.
  async function exportAll() {
    const id = pid(), p = P(id), out = [], waiting = [];
    p.list.forEach((x, i) => {
      const inf = info(i, id), r = resultFor(i);
      if (!inf.qty && !r) return;
      if (r?.download) out.push({name: exportName(base(r), inf.name, p.list.length, i) + '.gcode.3mf', url: r.download});
      else waiting.push(i + 1);
    });
    if (!out.length) return waiting.length ? 'Export all sliced file needs sliced plates. Pick Slice all in Prepare, then try again.' : 'There is nothing on the plates to export.';
    for (const [j, f] of out.entries()) { if (j) await wait(600); download(f.name, f.url); }
    const names = out.map(f => `<b>${esc(f.name)}</b>`).join(', ');
    if (p.list.length === 1) return `Exporting ${names}. The twin has one plate, so this is the same file.`;
    return `Exporting ${out.length} file${out.length > 1 ? 's' : ''}: ${names}. OrcaSlicer puts every plate in one file; the twin's cloud slicer makes one file per plate.${waiting.length ? ` Not sliced yet: Plate ${waiting.join(', ')}.` : ''}`;
  }

  // ---------- the object list (orca-prepare.mjs Objects sheet): the other plates' rows, in plate order ----------
  function rows() {
    const id = pid(), p = P(id);
    if (p.list.length <= 1) return null;
    const row = i => {
      const inf = info(i, id);
      return `<div class="opr-li opr-plate opl-oth" data-row="plate-${i}"><button type="button" class="opr-nm" data-goplate="${i}" title="Show this plate">${esc(title(i, inf))}</button><span class="opl-cnt">${inf.qty ? '' : 'empty'}</span></div>` +
        (inf.qty ? `<div class="opr-li opr-obj opl-oth"><button type="button" class="opr-nm" data-goplate="${i}">${esc(inf.objName)}${inf.qty > 1 ? ` · ${inf.qty} instances` : ''}</button></div>` : '');
    };
    let before = '', after = '';
    p.list.forEach((_, i) => { if (i < p.cur) before += row(i); else if (i > p.cur) after += row(i); });
    return {before, after};
  }

  // The plate's number in the corner of the drawing, beside the plate icons as OrcaSlicer draws it (PartPlate.cpp:1708-1730, 2749-2751).
  function drawNumber(c, dpr) {
    const t = String(index() + 1), f = 13 * dpr, pad = 4 * dpr;
    c.save(); c.font = `700 ${f}px system-ui,sans-serif`; c.textBaseline = 'middle'; c.textAlign = 'center';
    const w = Math.max(f + 2 * pad, c.measureText(t).width + 2 * pad), h = f + 2 * pad, x = c.canvas.width - w - 3 * dpr, y = 3 * dpr;
    c.globalAlpha = .85; c.fillStyle = '#ffffff'; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, 4 * dpr); else c.rect(x, y, w, h); c.fill();
    c.globalAlpha = 1; c.strokeStyle = '#9aa3a5'; c.lineWidth = dpr; c.stroke(); c.fillStyle = '#4b5b5d'; c.fillText(t, x + w / 2, y + h / 2 + .5 * dpr);
    c.restore(); c.canvas.dataset.plate = t;
  }
  const anyObjects = (id = pid()) => P(id).list.some((_, i) => info(i, id).qty > 0);

  return {key, keys, count, index, number, select, add, duplicate, remove, moveFront, rename, saved, restore, reset, hide, paint, place, paintPreview,
    exportAll, fileName, rows, openName, info, drawNumber, anyObjects, get rowH() { return ROW_H; }, sliceMode: () => sliceMode,
    setSliceMode(m) { sliceMode = m === 'all' ? 'all' : 'plate'; paint(true); }};
}

export const PLATES_CSS = `
#orcaSlice .opl-go{position:relative}
#orcaSlice .opl-plates{flex:0 1 auto;min-width:68px;display:flex;align-items:center;gap:4px}
#orcaSlice .opl-strip{display:flex;gap:4px;min-width:0;overflow-x:auto;scrollbar-width:none;padding:2px 0}
#orcaSlice .opl-strip::-webkit-scrollbar{display:none}
#orcaSlice .opl-tab{flex:none;min-width:32px;height:32px;padding:0 5px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;font:700 14px/1 system-ui,sans-serif;cursor:pointer}
#orcaSlice .opl-tab[aria-selected=true]{background:#009688;border-color:#009688;color:#fff}
#orcaSlice .opl-tab.empty{border-style:dashed;color:#6b7778}
#orcaSlice .opl-tab.empty[aria-selected=true]{color:#fff}
#orcaSlice .opl-tab:disabled{opacity:.5}
#orcaSlice .opl-add{flex:none;display:grid;place-items:center;width:32px;height:32px;padding:0;border:1px solid #009688;border-radius:6px;background:#fff;color:#009688;cursor:pointer}
#orcaSlice .opl-add svg{width:20px;height:20px}
#orcaSlice .opl-add:disabled{border-color:#c9d1d2;color:#b8c0c1}
#orcaSlice .opl-split{flex:1 0 150px;min-width:0;display:flex;align-items:stretch}
#orcaSlice .opl-split .os-slice{border-radius:0 16px 16px 0;min-width:0}
#orcaSlice .opl-sdd{flex:none!important;width:34px;padding:0;border-radius:16px 0 0 16px;border-right:1px solid #ffffff66}
#orcaSlice .opl-sdd svg{width:12px;height:12px}
#orcaSlice .opl-slabel{white-space:nowrap}
#orcaSlice .opl-pop{position:absolute;right:10px;bottom:calc(100% + 4px);z-index:45;min-width:170px;display:flex;flex-direction:column;padding:4px;background:#fff;border:1px solid #c9d1d2;border-radius:10px;box-shadow:0 6px 20px #0003}
#orcaSlice .opl-pop[hidden]{display:none}
#orcaSlice .opl-pi2{display:flex;align-items:center;gap:6px;min-height:40px;padding:0 10px;border:0;border-radius:7px;background:none;color:#303a3c;font:600 14px system-ui,sans-serif;text-align:left;cursor:pointer}
#orcaSlice .opl-pi2 i{flex:none;width:14px;font-style:normal;color:#009688}
#orcaSlice .opl-pi2 span{flex:1}
#orcaSlice .opl-pi2.soon{color:#8a9294;font-weight:500}
#orcaSlice .opl-pi2 small{font-size:12px;padding:2px 6px;border-radius:8px;background:#eef1f1;color:#6b6b6b}
#orcaSlice .opl-psay{font-size:12.5px;line-height:1.3;color:#4b5b5d;padding:0 8px;max-width:260px}
#orcaSlice .opl-psay:not(:empty){padding:6px 8px 4px;border-top:1px solid #eef1f1}
#orcaSlice .opl-grp{position:absolute;z-index:2;display:flex;gap:4px;pointer-events:auto}
#orcaSlice .opl-grp[hidden]{display:none}
#orcaSlice .opl-grp[data-mode=side]{flex-wrap:wrap}
#orcaSlice .opl-grp button{flex:none;display:grid;place-items:center;height:32px;min-width:32px;padding:0;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;cursor:pointer}
#orcaSlice .opl-grp button svg{width:18px;height:18px}
#orcaSlice .opl-grp button:disabled{color:#b8c0c1}
#orcaSlice .opl-grp .opl-name{display:flex;align-items:center;gap:4px;max-width:170px;padding:0 7px;font:600 12px/1.15 system-ui,sans-serif}
#orcaSlice .opl-grp .opl-name svg{flex:none;width:16px;height:16px;color:#00796b}
#orcaSlice .opl-grp .opl-name span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opl-grp[data-mode=side] .opl-name{flex:1 0 100%;max-width:none;flex-direction:column;justify-content:center;height:auto;min-height:40px;padding:3px 3px;gap:1px}
#orcaSlice .opl-grp[data-mode=side] .opl-name span{max-width:100%}
#orcaSlice .opl-grp[data-mode=side] .opl-ic{flex:1 1 0}
#orcaSlice .opl-grp .opl-name.opl-icononly{min-height:32px}
#orcaSlice .opl-grp .opl-name.opl-icononly span{display:none}
#orcaSlice .opl-dlg .opl-nrow{flex-wrap:wrap}
#orcaSlice .opl-dlg .opl-nrow input{flex:1 1 180px;min-width:0;height:38px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 8px}
#orcaSlice .opl-sel{position:absolute;left:4px;top:6px;z-index:2;display:flex;flex-direction:column;gap:4px;max-height:calc(100% - 110px);overflow-y:auto;padding:2px;border-radius:9px;background:#fff;scrollbar-width:none}
#orcaSlice .opl-sel::-webkit-scrollbar{display:none}
#orcaSlice .opl-many .slc-prev-stage{margin-left:44px}
#orcaSlice .opl-many .os-empty{padding-left:62px}
#orcaSlice .opl-sel[hidden]{display:none}
#orcaSlice .opl-pi{position:relative;flex:none;width:44px;height:44px;padding:2px;border:2px solid transparent;border-radius:6px;background:#fff;cursor:pointer;color:#303a3c}
#orcaSlice .opl-pi svg{display:block;width:100%;height:100%}
#orcaSlice .opl-pi.on{border-color:#009688}
#orcaSlice .opl-pi.empty{opacity:.6}
#orcaSlice .opl-pi b{position:absolute;left:2px;top:1px;min-width:14px;padding:0 2px;border-radius:4px;background:#ffffffd9;font:700 12px/14px system-ui,sans-serif;text-align:center}
#orcaSlice .opl-pi i{position:absolute;right:2px;bottom:1px;font:700 12px/1 system-ui,sans-serif;font-style:normal;color:#0b7d55}
#orcaSlice .opl-allp{display:grid;place-items:center;color:#00796b}
#orcaSlice .opl-allp svg{width:24px;height:24px}
#orcaSlice .opl-stats{position:absolute;left:56px;right:8px;top:8px;z-index:3;max-height:calc(100% - 100px);overflow:auto;background:#fff;border:1px solid #c9d1d2;border-radius:10px;box-shadow:0 6px 24px #0003;padding:8px 10px;font:13px/1.35 system-ui,sans-serif;color:#303a3c}
#orcaSlice .opl-stats[hidden]{display:none}
#orcaSlice .opl-sh{display:flex;align-items:center;gap:8px;margin-bottom:4px}
#orcaSlice .opl-sh b{flex:1;font-size:14px}
#orcaSlice .opl-stats .os-close{appearance:none;border:0;background:#eef2f2;border-radius:14px;min-width:44px;min-height:32px;font:600 13px system-ui}
#orcaSlice .opl-stats table{width:100%;border-collapse:collapse;font-size:12.5px}
#orcaSlice .opl-stats th{text-align:left;font-weight:600;color:#5f6b6c;border-bottom:1px solid #e3e7e7;padding:3px 4px}
#orcaSlice .opl-stats td{padding:4px;border-bottom:1px solid #f0f2f2}
#orcaSlice .opl-stats h4{margin:8px 0 2px;font-size:12px;color:#5f6b6c;text-transform:uppercase;letter-spacing:.04em}
#orcaSlice .opl-stats p{margin:2px 0}
#orcaSlice .opl-wait{font-size:12.5px;color:#7a5b00}
#orcaSlice .opl-pdd{flex:none!important;width:40px;padding:0!important}
#orcaSlice .opl-pdd svg{width:12px;height:12px}
#orcaSlice .os-prevgo{position:relative}
#orcaSlice .opl-ppop{right:auto;left:10px}
#orcaSlice .opl-flash{animation:opl-flash 1.4s ease-out 2}
@keyframes opl-flash{50%{box-shadow:0 0 0 4px #f5a623}}
#orcaSlice .opl-oth{background:#fafbfb;color:#5f6b6c}
#orcaSlice .opl-oth.opr-plate{font-weight:600}
#orcaSlice .opl-oth.opr-obj{padding-left:22px}
#orcaSlice .opl-cnt{flex:none;font-size:12px;color:#8a9294}
#orcaSlice .opl-grp button:focus-visible,#orcaSlice .opl-go button:focus-visible,#orcaSlice .opl-sel button:focus-visible{outline:2px solid #009688;outline-offset:1px}
`;
