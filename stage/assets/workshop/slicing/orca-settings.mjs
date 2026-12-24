// OrcaSlicer's Process, Filament and Printer settings in the twin (20 Dec 2026, printer-cams-slicing for orchestrator 3).
// Anthony, 20 Dec 2026 (summary, relayed): OrcaSlicer inside the twin is to be identical to the real one, with small changes
// only so a screen fits a phone. Every page, option group and option below comes from OrcaSlicer 2.5.4's own source
// (orca-settings/schema.json, made by tools/gen_settings.py from Tab.cpp and PrintConfig.cpp): labels, tooltips, units,
// choices, limits and the Simple / Advanced / Expert switch. Values come from the preset the cloud slicer uses: OrcaSlicer's
// stock presets with Gabe's shop rules on top (orca-settings/presets/), or Gabe's own presets in his app
// (GET settings/export on his slicer). Changes are sent with the slice as overrides.
// Phone changes: one option group open at a time (a long group scrolls inside itself); the page row scrolls sideways.
import {IS_GABE} from '../b19/edition.mjs';

const DATA = new URL('./orca-settings/', import.meta.url);
export const KINDS = {process: 'Process', filament: 'Filament', printer: 'Printer'};
const PRESET_KIND = {process: 'process', filament: 'filament', printer: 'machine'};
const MODES = [['simple', 'Simple'], ['advanced', 'Advanced'], ['expert', 'Expert']];
const RANK = {simple: 0, advanced: 1, expert: 2, develop: 9};
// What the cloud slicer applies today (cloud-slicer container/slice_job.py ALLOWED_OVERRIDES, 20 Dec 2026). A slicer whose
// /printers answer says overrides:"all" applies every option.
const SLICER_TODAY = new Set(['layer_height', 'sparse_infill_density', 'sparse_infill_pattern', 'wall_loops', 'top_shell_layers',
  'bottom_shell_layers', 'enable_support', 'support_type', 'brim_type', 'brim_width', 'nozzle_temperature',
  'nozzle_temperature_initial_layer', 'hot_plate_temp', 'hot_plate_temp_initial_layer', 'textured_plate_temp',
  'textured_plate_temp_initial_layer', 'curr_bed_type', 'seam_position', 'ironing_type', 'enable_arc_fitting', 'support_style',
  'initial_layer_print_height']);
const PRINTER_TODAY = new Set();   // the slicer applies no printer changes until it says overrides:"all"
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const getJSON = u => fetch(u, {credentials: 'same-origin'}).then(r => { if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), {status: r.status}); return r.json(); });
const ICON = {
  search: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l5 5" stroke="currentColor" stroke-width="2"/></svg>',
  save: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 3h11l3 3v11H3z M6 3v5h7V3 M6 12h8v5H6z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  revert: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 4L3 8l4 4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 8h9a5 5 0 010 10H8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  gear: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 6.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3M4 4l2.1 2.1M13.9 13.9L16 16M4 16l2.1-2.1M13.9 6.1L16 4" stroke="currentColor" stroke-width="1.8"/></svg>',
};

let schemaP = null, catalogP = null;
const presetFiles = new Map();
export const loadSchema = () => schemaP ||= getJSON(new URL('schema.json', DATA)).catch(e => { schemaP = null; throw e; });
export const loadCatalog = () => catalogP ||= getJSON(new URL('presets/catalog.json', DATA)).catch(e => { catalogP = null; throw e; });
function stockPreset(kind, name) {
  const k = kind + '/' + name;
  if (!presetFiles.has(k)) presetFiles.set(k, getJSON(new URL(`presets/${kind}/${encodeURIComponent(name.replace(/\//g, '_'))}.json`, DATA))
    .catch(e => { presetFiles.delete(k); throw e; }));
  return presetFiles.get(k);
}
const first = v => Array.isArray(v) ? v[0] : v;
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Settings OrcaSlicer 2.5.4 shows as one whole list, not one value per extruder or filament (OptionsGroup.cpp get_config_value, Field.cpp):
// printable_area is its "Set …" button and Bed Shape window (Tab.cpp:5540, TabPrinter::create_bed_shape_widget, BedShapeDialog.cpp);
// bed_exclude_area is "XxY,XxY,..."; post_process and small_area_infill_flow_compensation_model are "serialized" (each value then ";");
// compatible_printers / compatible_prints are lists of names, which the cloud slicer keeps as the preset has them.
const WHOLE = {printable_area: 'bed', bed_exclude_area: 'points', post_process: 'serialized', small_area_infill_flow_compensation_model: 'serialized',
  compatible_printers: 'names', compatible_prints: 'names'};
const asList = v => Array.isArray(v) ? v : (v == null || v === '' ? [] : [String(v)]);
const POINT = /^\s*(-?\d+(?:\.\d+)?)\s*x\s*(-?\d+(?:\.\d+)?)\s*$/i;
const num = n => String(Math.round(n * 1000) / 1000 || 0);   // 256 -> "256", 0.5 -> "0.5", -0 -> "0"
const pts = v => asList(v).flatMap(t => String(t).split(',')).map(t => t.match(POINT)).filter(Boolean).map(m => [Number(m[1]), Number(m[2])]);
export function wholeText(kind, v) {
  const l = asList(v);
  if (kind === 'points') return l.join(',');
  if (kind === 'serialized') return l.length && l[0] !== '' ? l.map(x => x + ';').join('') : '';
  if (kind === 'names') return l.filter(Boolean).join('; ') || 'All';
  return pts(l).map(([x, y]) => `${num(x)}x${num(y)}`).join(', ');   // the bed: OrcaSlicer's "XxY, XxY, ..." (Field.cpp get_thumbnails_string)
}
export function checkWhole(kind, raw) {
  const txt = String(raw ?? '');
  if (kind === 'points') {
    const parts = txt.split(',').map(t => t.trim()).filter(Boolean);
    return parts.every(t => POINT.test(t)) ? [parts.map(t => { const m = t.match(POINT); return `${num(+m[1])}x${num(+m[2])}`; })]
      : [null, 'Invalid format. Expected vector format: "XxY, XxY, ..."'];   // Field.cpp:805
  }
  if (kind === 'serialized') { const parts = txt.split(';'); if (parts.length > 1 && parts.at(-1) === '') parts.pop(); return [parts]; }
  return [null, 'Kept as the preset has it.'];
}
// The bed as OrcaSlicer's Bed Shape window reads it: Rectangular (Size, Origin), Circular (Diameter) or Custom (BedShapeDialog.cpp BedShape).
export function bedShape(v) {
  const p = pts(v); if (!p.length) return {type: 'none', p};
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  const box = {size: [maxX - minX, maxY - minY], origin: [-minX, -minY]};
  if (p.length === 4 && p.every(([x, y]) => (x === minX || x === maxX) && (y === minY || y === maxY))) return {type: 'rect', p, ...box};
  const r = Math.hypot(...p[0]);
  if (p.length >= 8 && r > 0 && p.every(q => Math.abs(Math.hypot(...q) - r) < 0.01 * r)) return {type: 'circle', p, diameter: 2 * r, ...box};
  return {type: 'custom', p, ...box};
}
// BedShapePanel::update_shape (BedShapeDialog.cpp:508-566): a rectangle from size and origin; a circle as 72 points around (0,0).
export function bedPoints(type, a) {
  if (type === 'rect') { const [x, y] = a.size, [dx, dy] = a.origin; return [[-dx, -dy], [x - dx, -dy], [x - dx, y - dy], [-dx, y - dy]].map(([u, w]) => `${num(u)}x${num(w)}`); }
  const r = a.diameter / 2, out = [];
  for (let i = 1; i <= 72; i++) { const t = i * 2 * Math.PI / 72; out.push(`${num(r * Math.cos(t))}x${num(r * Math.sin(t))}`); }
  return out;
}

// opts: {slicerBase, getPrinter() -> {id, name}, getTypeKey() -> twin key ('a1-06'), getMaterial() -> material key,
//        slicerAppliesAll() -> bool, onChange(), host: element the sheet opens in}
export function createSettings(opts) {
  const per = new Map();   // printer id -> {process, filament, variant, ov: {process:{}, filament:{}, printer:{}}}
  let packP = null, packWhy = '';
  let sheet = null, view = {kind: 'process', page: 0, open: null, search: ''};
  let mode = (() => { try { return localStorage.getItem('orcaSettingsMode') || 'advanced'; } catch { return 'advanced'; } })();

  const state = (id = opts.getPrinter()?.id) => {
    if (!per.has(id)) per.set(id, {process: null, filament: null, variant: null, ov: {process: {}, filament: {}, printer: {}}});
    return per.get(id);
  };
  function loadPack() {
    if (!IS_GABE) return Promise.resolve(null);
    return packP ||= getJSON(`${opts.slicerBase}/settings/export`).catch(e => {
      packWhy = e.status === 404 ? 'route' : e.status === 401 || e.status === 403 ? 'signin' : 'down';
      if (e.status !== 404) packP = null;
      return null;
    });
  }
  async function typeInfo() {
    const cat = await loadCatalog();
    const twin = opts.getTypeKey();
    const key = Object.keys(cat.types || {}).find(k => cat.types[k].twinKey === twin || k === twin) || null;
    return {cat, key, t: key ? cat.types[key] : null, c: key ? cat.catalog[key] : null};
  }
  function doctrine(cat, variant) {
    const d = cat.doctrine; if (!d) return {};
    const v = d.variants?.[variant] ? variant : d.default;
    return {...(d.variants?.[v] || {}), ...(d.supports || {})};
  }
  // The preset the slice uses for one tab, its choices, and its values (base = before this screen's changes).
  async function resolve(kind, s = state()) {
    const {cat, key, t, c} = await typeInfo();
    if (!t) return {error: 'This printer has no OrcaSlicer presets in the twin yet.'};
    const pack = await loadPack(), pt = pack?.types?.[key];
    const out = {kind, typeKey: key, source: 'stock', choices: [], name: '', base: {}};
    if (pt) {
      out.source = 'yours';
      const fromPack = async ref => {
        const j = ref && pack.files?.[ref.file]; if (!j) return null;
        return j.inherits ? {...(await stockPreset(PRESET_KIND[kind], j.inherits).catch(() => ({}))), ...j} : j;
      };
      if (kind === 'printer') { out.name = pt.machine.name; out.choices = [[pt.machine.name, pt.machine.name]]; out.base = await fromPack(pt.machine) || {}; return out; }
      if (kind === 'process') {
        const v = s.variant && pt.processes[s.variant] ? s.variant : (pt.defaultProcess && pt.processes[pt.defaultProcess] ? pt.defaultProcess : Object.keys(pt.processes)[0]);
        out.choices = Object.entries(pt.processes).map(([k, p]) => [k, p.name]); out.value = v; out.name = pt.processes[v]?.name || v;
        out.base = await fromPack(pt.processes[v]) || {}; return out;
      }
      const mat = opts.getMaterial();
      const house = !mat || mat === 'house-pla';
      // Gabe's own filament: House PLA -> his default; another material his pack maps to one of his presets
      // (cloud slicer "materialFilaments", 21 Dec 2026: Bambu PETG HF -> gabs_a1_06_filament / gabs_giga_petg) -> that one
      const fk = house ? pt.defaultFilament : pt.materialFilaments?.[mat];
      if (fk && pt.filaments?.[fk]) {
        const f = pt.filaments[fk];
        out.name = f.name; out.choices = [[f.name, f.name]]; out.base = await fromPack(f) || {};
        out.note = house ? 'Your own filament (House PLA).' : 'Your own filament for this material.'; return out;
      }
      out.source = 'stock';   // other materials keep OrcaSlicer's stock filament, also in Gabe's app
    }
    if (kind === 'printer') { out.name = t.machine; out.choices = [[t.machine, t.machine]]; out.base = await stockPreset('machine', t.machine); return out; }
    if (kind === 'process') {
      out.name = s.process && c.processes.includes(s.process) ? s.process : c.defaults.process;
      out.choices = c.processes.map(n => [n, n]); out.value = out.name;
      out.base = {...await stockPreset('process', out.name), ...doctrine(cat, s.variant)};
      out.note = 'OrcaSlicer\'s stock preset with the shop rules on top (5% infill, 2 walls, 3 top / 3 bottom, supports off, tree when on).';
      return out;
    }
    const mat = (t.materials || []).find(m => m.key === opts.getMaterial());
    out.name = s.filament && c.filaments.includes(s.filament) ? s.filament : (mat?.filament || c.defaults.filament);
    out.choices = c.filaments.map(n => [n, n]); out.value = out.name;
    out.base = await stockPreset('filament', out.name);
    return out;
  }
  // Kit 2B (orca-transform.mjs): OrcaSlicer's Global / Objects switch on the Process page (ParamsPanel.cpp:286-288).
  // Objects shows a "Frequent" page first, then only the object's own keys (Tab.cpp:3795-3822, 4337).
  let scoped = null;
  async function objectOf(sc) {
    if (view.kind !== 'process' || view.scope !== 'object') return null;
    const o = await opts.objectScope?.();
    if (!o) { view.scope = 'global'; return null; }
    scoped ||= [{title: 'Frequent', groups: [{title: '', keys: o.frequent.map(f => f[0]).filter(k => sc.defs[k]), wiki: Object.fromEntries(o.frequent)}]},
      ...sc.tabs.process.map(pg => ({...pg, groups: pg.groups.map(g => ({...g, keys: g.keys.filter(k => o.keys.has(k))})).filter(g => g.keys.length)})).filter(pg => pg.groups.length)];
    return {...o, pages: scoped};
  }
  const scopeHtml = () => (opts.objectScope && view.kind === 'process' ? `<span class="ost-scope" role="radiogroup" aria-label="Global or object settings">${
    [['global', 'Global'], ['object', 'Objects']].map(([v, l]) => `<button type="button" role="radio" aria-checked="${(view.scope || 'global') === v}" data-scope="${v}">${l}</button>`).join('')}</span>` : '');
  const applies = (kind, k) => view.obj ? view.obj.applies(k) : opts.slicerAppliesAll?.() || (kind === 'printer' ? PRINTER_TODAY : SLICER_TODAY).has(k);

  // ---------- the job ----------
  function jobFields(id) {
    const s = per.get(id); if (!s) return {};
    const overrides = {};
    for (const kind of Object.keys(KINDS)) for (const [k, v] of Object.entries(s.ov[kind])) overrides[k] = v;
    const f = {};
    if (Object.keys(overrides).length) f.overrides = overrides;
    if (s.variant) f.variant = s.variant;
    if (s.process) f.process = s.process;
    if (s.filament) f.filament = s.filament;
    return f;
  }
  function changedCount(id) { const s = per.get(id); return s ? Object.values(s.ov).reduce((n, o) => n + Object.keys(o).length, 0) : 0; }

  // ---------- the screen ----------
  async function open(kind = 'process', jump = null, scope = 'global') {
    view = {kind, page: 0, open: null, search: '', scope: scope === 'object' && kind === 'process' && opts.objectScope ? 'object' : 'global'};
    if (!sheet) {
      sheet = document.createElement('div'); sheet.className = 'ost'; sheet.setAttribute('role', 'dialog');
      // The sheet sits inside Prepare (#orcaSlice), whose own click and input handlers stay out of it.
      sheet.addEventListener('click', e => { e.stopPropagation(); void onClick(e); });
      sheet.addEventListener('input', e => { e.stopPropagation(); onSearch(e); });
      sheet.addEventListener('change', onInput);
      sheet.addEventListener('change', onPreset);
      sheet.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      let lastH = 0;
      new ResizeObserver(() => { const h = sheet.clientHeight; if (h && h !== lastH) { lastH = h; fitBody(); } }).observe(sheet);
    }
    (opts.host || document.body).append(sheet);
    sheet.hidden = false; sheet.setAttribute('aria-label', `${KINDS[kind]} settings`);
    sheet.innerHTML = '<div class="ost-wait">Loading OrcaSlicer\'s settings…</div>';
    await render(jump);
    sheet.querySelector('.ost-done')?.focus();
  }
  function close() { if (sheet) { sheet.hidden = true; sheet.innerHTML = ''; } opts.onChange?.(); }
  async function render(jump = null) {
    let sc, r;
    try { [sc, r] = await Promise.all([loadSchema(), resolve(view.kind)]); }
    catch { sheet.innerHTML = '<div class="ost-wait">The settings list could not be loaded. <button type="button" class="ost-btn ost-done" data-done>Close</button></div>'; return; }
    if (r.error) { sheet.innerHTML = `<div class="ost-wait">${esc(r.error)} <button type="button" class="ost-btn ost-done" data-done>Close</button></div>`; return; }
    // An option the preset leaves out has OrcaSlicer's built-in default (PrintConfig.cpp), as in OrcaSlicer itself.
    r.base = {...defaultsOf(sc, view.kind), ...r.base};
    // Kit 2B: in Objects (Global / Objects) the pages edit the object's own settings, over the global ones.
    const s = state(), obj = view.obj = await objectOf(sc), ov = obj ? obj.ov : s.ov[view.kind], pages = obj ? obj.pages : sc.tabs[view.kind];
    if (obj) r = {...r, base: {...r.base, ...s.ov.process}, choices: [[obj.name, obj.name]], value: obj.name, note: obj.note};
    if (jump) { const p = pages.findIndex(pg => pg.groups.some(g => g.keys.includes(jump))); if (p >= 0) { view.page = p; view.open = pages[p].groups.findIndex(g => g.keys.includes(jump)); } }
    const page = pages[Math.min(view.page, pages.length - 1)];
    const visible = k => RANK[sc.defs[k].mode] <= RANK[mode];
    const groups = page.groups.map((g, i) => ({...g, i, keys: g.keys.filter(visible)})).filter(g => g.keys.length);
    if (view.open == null || !groups.some(g => g.i === view.open)) view.open = groups[0]?.i ?? null;
    const nChanged = Object.keys(ov).length;
    const packNote = IS_GABE && r.source === 'stock' && view.kind !== 'filament' ? (packWhy === 'route'
      ? 'Showing OrcaSlicer\'s stock values. Your own settings are still used for every slice; showing them here needs one update on your slicer.'
      : 'Showing OrcaSlicer\'s stock values: your own settings could not be read just now.') : (r.note || '');
    sheet.innerHTML = `
      <div class="ost-top">
        <button type="button" class="ost-done" data-done aria-label="Close settings">‹ Done</button>
        <b class="ost-kind">${KINDS[view.kind]}</b>
        <select class="ost-preset" data-preset aria-label="${KINDS[view.kind]} preset"${r.choices.length < 2 ? ' disabled' : ''}>${r.choices.map(([v, l]) =>
          `<option value="${esc(v)}"${v === (r.value ?? r.name) ? ' selected' : ''}>${esc(l)}${nChanged && v === (r.value ?? r.name) ? ' (modified)' : ''}</option>`).join('')}</select>
        <button type="button" class="ost-ico" data-save aria-label="Save preset" title="Save preset">${ICON.save}</button>
        <button type="button" class="ost-ico" data-find aria-label="Search settings" title="Search">${ICON.search}</button>
      </div>
      <div class="ost-bar">${scopeHtml()}
        <span class="ost-modes" role="radiogroup" aria-label="Settings visibility">${MODES.map(([m, l]) => `<button type="button" role="radio" aria-checked="${m === mode}" data-mode="${m}">${l}</button>`).join('')}</span>
        <span class="ost-src ${r.source}">${r.source === 'yours' ? 'Yours' : 'Stock'}</span>
      </div>
      ${packNote ? `<button type="button" class="ost-note" data-note aria-expanded="false">${esc(packNote)}</button>` : ''}
      <div class="ost-pages" role="tablist">${pages.map((pg, i) => `<button type="button" role="tab" aria-selected="${i === view.page}" data-page="${i}">${esc(pg.title)}${
        pg.groups.some(g => g.keys.some(k => k in ov)) ? '<i class="ost-dot" aria-label="changed"></i>' : ''}</button>`).join('')}</div>
      <div class="ost-say" role="status"></div>
      ${groups.some(g => g.title) ? `<div class="ost-groups" role="tablist" aria-label="Option groups">${groups.map(g => {
        const mods = g.keys.filter(k => k in ov).length;
        return `<button type="button" class="ost-gh" role="tab" aria-selected="${g.i === view.open}" data-group="${g.i}">${esc(g.title)}${mods ? '<i class="ost-dot" aria-label="changed"></i>' : ''}</button>`;
      }).join('')}</div>` : ''}
      <div class="ost-body">${groups.length ? groupHtml(sc, r, groups.find(g => g.i === view.open), ov)
        : `<div class="ost-empty">Nothing on this page in ${esc(MODES.find(m => m[0] === mode)[1])} view. <button type="button" class="ost-btn" data-mode="expert">Show Expert</button></div>`}</div>
      <div class="ost-foot"${nChanged ? '' : ' hidden'}><span>${nChanged ? `${nChanged} changed` : 'No changes'}${nChanged && Object.keys(ov).some(k => !applies(view.kind, k)) ? ' · some wait for a slicer update' : ''}</span>
        ${nChanged ? '<button type="button" class="ost-btn ghost" data-reset>Reset all</button>' : ''}</div>`;
    sheet._r = r;
    fitBody();
    if (jump) sheet.querySelector(`[data-k="${CSS.escape(jump)}"]`)?.scrollIntoView({block: 'center'});
  }
  // Anthony, 20 Dec 2026 (summary, relayed by orchestrator 3): a group that is a little too big gets tighter rows and
  // smaller type so it fits with no scrolling; only a group that can't fit even then scrolls (at the normal size).
  // Levels 1-3 tighten rows, padding and type; nothing goes under 12 px, and inputs keep 16 px text (no zoom on iPhone).
  function fitBody() {
    const body = sheet?.querySelector('.ost-body');
    if (!body || sheet.hidden || !body.querySelector('.ost-row')) { if (sheet) delete sheet.dataset.fit; return; }
    for (const level of [0, 1, 2, 3]) {
      if (level) sheet.dataset.fit = level; else delete sheet.dataset.fit;
      if (body.scrollHeight <= body.clientHeight + 1) return;
    }
    delete sheet.dataset.fit;   // too long for any level: normal size, the group scrolls inside itself
  }
  const defaults = {};
  function defaultsOf(sc, kind) {
    if (!defaults[kind]) {
      defaults[kind] = {};
      for (const pg of sc.tabs[kind]) for (const g of pg.groups) for (const k of g.keys) if (sc.defs[k].default !== undefined) defaults[kind][k] = sc.defs[k].default;
    }
    return defaults[kind];
  }
  function groupHtml(sc, r, g, ov) {
    let lastLine = null, rows = '';
    for (const k of g.keys) {
      const ln = g.line?.[k];
      if (ln && ln !== lastLine) rows += `<div class="ost-line">${esc(ln)}</div>`;
      lastLine = ln || null;
      rows += rowHtml(sc.defs[k], k, r, ov, g.wiki?.[k], !!ln);
    }
    return `<h3 class="ost-gt">${esc(g.title)}</h3>${rows}`;
  }
  function valueOf(k, r, ov) { return k in ov ? ov[k] : WHOLE[k] ? r.base[k] : first(r.base[k]); }
  function rowHtml(d, k, r, ov, wiki, inLine) {
    const v = valueOf(k, r, ov), id = 'ost-' + k, mod = k in ov, off = d.readonly;
    const label = d.label || d.full_label || k;
    const unit = d.sidetext && !/^%$/.test(d.sidetext) ? `<i>${esc(d.sidetext)}</i>` : (d.type.startsWith('coPercent') ? '<i>%</i>' : '');
    let ctl;
    const missing = v === undefined, whole = WHOLE[k];
    if (whole === 'bed') {
      const b = bedShape(v), size = b.type === 'circle' ? `Diameter ${num(b.diameter)}` : b.type === 'none' ? '—' : `${num(b.size[0])}x${num(b.size[1])}`;
      ctl = `<span class="ost-bed"><span><b>${esc(size)}</b>${b.type === 'none' ? '' : ' <i>mm</i>'}</span>${b.origin && b.type !== 'circle' ? `<small>Origin ${num(b.origin[0])}x${num(b.origin[1])}</small>` : ''}</span>`
        + `<button type="button" class="ost-btn ghost ost-set" data-bed="${k}" ${off ? 'disabled' : ''}>Set …</button>`;
    } else if (whole === 'serialized') {
      ctl = `<textarea id="${id}" data-in="${k}" rows="5" spellcheck="false" ${off ? 'readonly' : ''}>${esc(wholeText(whole, v))}</textarea>`;
    } else if (whole) {
      ctl = `<input id="${id}" ${whole === 'names' ? 'readonly' : `data-in="${k}"`} value="${esc(wholeText(whole, v))}" autocomplete="off" ${off ? 'readonly' : ''}>`;
    } else if (d.type.startsWith('coBool')) {
      const on = v === '1' || v === 'true' || v === true;
      ctl = `<input type="checkbox" role="switch" id="${id}" data-in="${k}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}>`;
    } else if (d.enum && !d.open) {
      const have = d.enum.some(([x]) => x === v);
      ctl = `<select id="${id}" data-in="${k}" ${off ? 'disabled' : ''}>${have || missing ? '' : `<option value="${esc(v)}" selected>${esc(v)}</option>`}${d.enum.map(([x, l]) => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    } else if (d.multiline) {
      ctl = `<textarea id="${id}" data-in="${k}" rows="5" spellcheck="false" ${off ? 'readonly' : ''}>${esc(v ?? '')}</textarea>`;
    } else if (d.color) {
      ctl = `<input type="color" id="${id}" data-in="${k}" value="${esc(/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#000000')}" ${off ? 'disabled' : ''}>`;
    } else {
      const num = /^co(Int|Float|Percent)s?$/.test(d.type);
      const shown = d.type.startsWith('coPercent') ? String(v ?? '').replace(/%$/, '') : (v ?? '');
      ctl = `<input id="${id}" data-in="${k}" value="${esc(missing ? '' : (shown === 'nil' ? '' : shown))}" ${num ? 'inputmode="decimal"' : ''} autocomplete="off" ${off ? 'readonly' : ''}${d.open && d.enum ? ` list="${id}-l"` : ''} placeholder="${missing ? '—' : (shown === 'nil' ? 'not set' : '')}">${d.open && d.enum ? `<datalist id="${id}-l">${d.enum.map(([x, l]) => `<option value="${esc(x)}">${esc(l)}</option>`).join('')}</datalist>` : ''}${unit}`;
    }
    const wait = mod && !applies(r.kind, k);
    return `<div class="ost-row${mod ? ' mod' : ''}${d.multiline ? ' wide' : ''}${inLine ? ' sub' : ''}" data-k="${k}">
      <label for="${id}">${esc(label)}${wait ? '<small>waits for a slicer update</small>' : ''}</label>
      <span class="ost-ctl">${ctl}</span>
      ${mod ? `<button type="button" class="ost-rv" data-rv="${k}" aria-label="Back to the preset value" title="Back to the preset value">${ICON.revert}</button>` : ''}
      <button type="button" class="ost-q" data-help="${k}" data-w="${esc(wiki || '')}" aria-label="About ${esc(label)}">?</button>
    </div>`;
  }
  // Checks a typed value against OrcaSlicer's own limits; returns [value to store] or [null, why].
  function check(d, raw, base) {
    let v = String(raw).trim();
    if (d.type.startsWith('coBool')) return [raw ? (/^(true|false)$/.test(String(first(base))) ? 'true' : '1') : (/^(true|false)$/.test(String(first(base))) ? 'false' : '0')];
    if (/^co(Int|Float)s?$/.test(d.type) || d.type.startsWith('coPercent')) {
      v = v.replace(',', '.').replace(/%$/, '');
      if (!/^-?\d*\.?\d+(e-?\d+)?$/.test(v)) return [null, 'Type a number.'];
      const n = Number(v);
      if (/^coInts?$/.test(d.type) && !Number.isInteger(n)) return [null, 'Type a whole number.'];
      if (d.min != null && n < d.min) return [null, `The lowest OrcaSlicer allows is ${d.min}.`];
      if (d.max != null && n > d.max) return [null, `The highest OrcaSlicer allows is ${d.max}.`];
      return [d.type.startsWith('coPercent') ? v + '%' : v];
    }
    if (d.type.startsWith('coFloatOrPercent') || d.type.startsWith('coFloatsOrPercents')) {
      v = v.replace(',', '.');
      if (!/^-?\d*\.?\d+%?$/.test(v)) return [null, 'Type a number in mm, or a percent like 90%.'];
      return [v];
    }
    return [raw];
  }
  function say(msg) { const el = sheet?.querySelector('.ost-say'); if (el) { el.textContent = msg; el.hidden = !msg; } }
  // OrcaSlicer's Bed Shape window (BedShapeDialog.cpp, BedShape.hpp:108), opened by the Printable area row's "Set …" button.
  async function openBed(k) {
    const r = sheet._r, ov = state().ov[view.kind], cur = bedShape(valueOf(k, r, ov));
    sheet.querySelector('.ost-bsd')?.remove();
    const t = cur.type === 'none' ? 'rect' : cur.type, size = cur.size || [200, 200], origin = cur.origin || [0, 0], dia = cur.diameter || 200;
    const pair = (a, b, x, y) => `<span><input data-bs="${a}" inputmode="decimal" value="${num(x)}"> x <input data-bs="${b}" inputmode="decimal" value="${num(y)}"> <i>mm</i></span>`;
    const dlg = document.createElement('div'); dlg.className = 'ost-bsd'; dlg.dataset.k = k; dlg.dataset.was = cur.type;
    dlg.innerHTML = `<div class="ost-bsd-in" role="dialog" aria-label="Bed Shape"><h3>Bed Shape</h3>
      <label class="ost-bsd-row">Shape <select data-bs="type">${[['rect', 'Rectangular'], ['circle', 'Circular'], ['custom', 'Custom']].map(([v, l]) => `<option value="${v}"${v === t ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <div data-bp="rect"><label class="ost-bsd-row">Size ${pair('sx', 'sy', size[0], size[1])}</label><small>Size in X and Y of the rectangular plate.</small>
        <label class="ost-bsd-row">Origin ${pair('ox', 'oy', origin[0], origin[1])}</label><small>Distance of the 0,0 G-code coordinate from the front left corner of the rectangle.</small></div>
      <div data-bp="circle"><label class="ost-bsd-row">Diameter <span><input data-bs="dia" inputmode="decimal" value="${num(dia)}"> <i>mm</i></span></label><small>Diameter of the print bed. It is assumed that origin (0,0) is located in the center.</small></div>
      <div data-bp="custom"><p class="ost-bsd-pts">${cur.type === 'custom' ? esc(wholeText('bed', cur.p.map(([x, y]) => `${x}x${y}`))) : 'Load shape from STL... reads a flat outline from an STL file.'}</p>
        <button type="button" class="ost-btn ghost" disabled>Load shape from STL...</button> <small>coming soon</small></div>
      <p class="ost-bsd-more"><b>Texture</b> and <b>Model</b> (Load..., Remove): coming soon.</p>
      <p class="ost-bsd-say" hidden></p>
      <div class="ost-bsd-btns"><button type="button" class="ost-btn" data-bs-ok>OK</button><button type="button" class="ost-btn ghost" data-bs-cancel>Cancel</button></div></div>`;
    sheet.append(dlg); showBedPart(dlg);
  }
  function showBedPart(dlg) { const t = dlg.querySelector('[data-bs=type]').value; for (const p of dlg.querySelectorAll('[data-bp]')) p.hidden = p.dataset.bp !== t; }
  async function bedOk(dlg) {
    const k = dlg.dataset.k, r = sheet._r, ov = state().ov[view.kind], t = dlg.querySelector('[data-bs=type]').value;
    const n = f => Number(String(dlg.querySelector(`[data-bs=${f}]`).value).replace(',', '.'));
    const bad = msg => { const p = dlg.querySelector('.ost-bsd-say'); p.textContent = msg; p.hidden = false; };
    let v = null;
    if (t === 'rect') {
      const sx = n('sx'), sy = n('sy'), ox = n('ox'), oy = n('oy');
      if (![sx, sy, ox, oy].every(Number.isFinite)) return bad('Type numbers in mm.');
      if (sx <= 0 || sy <= 0 || sx > 214700 || sy > 214700) return bad('Size: from 0 to 214700 mm, and not 0.');   // BedShapeDialog.cpp:74-75, :530
      if (Math.abs(ox) > 107350 || Math.abs(oy) > 107350) return bad('Origin: from -107350 to 107350 mm.');        // :85-86
      v = bedPoints('rect', {size: [sx, sy], origin: [ox, oy]});
    } else if (t === 'circle') {
      const dd = n('dia'); if (!(dd > 0)) return bad('Diameter: type a size above 0 mm.');   // :549 (0 leaves the shape as it was)
      v = bedPoints('circle', {diameter: dd});
    } else if (dlg.dataset.was !== 'custom') return bad('Custom shapes come from Load shape from STL..., which is coming soon.');
    dlg.remove();
    if (v) { if (same(v, checkWhole('points', wholeText('points', r.base[k]))[0])) delete ov[k]; else ov[k] = v; }
    await render(); opts.onChange?.();
    say(!v || applies(view.kind, k) || !(k in ov) ? '' : `Printable area is saved for this printer. The cloud slicer uses it after its next update.`);
  }
  async function onInput(e) {
    if (e.target.dataset?.bs === 'type') return showBedPart(e.target.closest('.ost-bsd'));
    const k = e.target.dataset.in; if (!k) return;
    const sc = await loadSchema(), d = sc.defs[k], r = sheet._r, ov = view.obj ? view.obj.ov : state().ov[view.kind];
    const raw = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    const w = WHOLE[k], [v, why] = w ? checkWhole(w, raw) : check(d, raw, r.base[k]);
    if (v == null) { say(`${d.label || k}: ${why}`); e.target.value = w ? wholeText(w, valueOf(k, r, ov)) : first(valueOf(k, r, ov)) ?? ''; return; }
    if (same(v, w ? checkWhole(w, wholeText(w, r.base[k]))[0] : first(r.base[k]))) delete ov[k]; else ov[k] = v;
    const y = sheet.querySelector('.ost-body')?.scrollTop;
    await render(); const b = sheet.querySelector('.ost-body'); if (b && y != null) b.scrollTop = y;
    say(applies(view.kind, k) || !(k in ov) ? '' : `${d.label || k} is saved for this ${view.obj ? 'object' : 'printer'}. The cloud slicer uses it after its next update.`);
    opts.onChange?.();
  }
  function onSearch(e) {
    if (!e.target.matches('[data-search]')) return;
    view.search = e.target.value; void showSearch(false);
  }
  async function showSearch(fresh = true) {
    const sc = await loadSchema(), q = view.search.trim().toLowerCase(), pages = view.obj ? view.obj.pages : sc.tabs[view.kind];
    const hits = [];
    if (q) for (const pg of pages) for (const g of pg.groups) for (const k of g.keys) {
      const d = sc.defs[k]; if (d.mode === 'develop') continue;
      if ((d.label || '').toLowerCase().includes(q) || k.includes(q.replace(/ /g, '_')) || (d.tooltip || '').toLowerCase().includes(q)) hits.push([pg.title, g.title, k, d.label || k]);
    }
    const list = q ? (hits.length ? hits.slice(0, 60).map(([p, g, k, l]) => `<button type="button" class="ost-hit" data-jump="${k}"><b>${esc(l)}</b><small>${esc(p)} › ${esc(g)}</small></button>`).join('')
      : '<div class="ost-empty">No setting matches.</div>') : '<div class="ost-empty">Type part of a setting\'s name.</div>';
    if (fresh) {
      sheet.querySelector('.ost-body').innerHTML = `<div class="ost-find"><input type="search" data-search placeholder="Search ${KINDS[view.kind].toLowerCase()} settings" value="${esc(view.search)}" aria-label="Search settings"></div><div class="ost-hits">${list}</div>`;
      sheet.querySelector('[data-search]').focus();
    } else sheet.querySelector('.ost-hits').innerHTML = list;
  }
  async function onClick(e) {
    const b = e.target.closest('button, a'); if (!b) return;
    const s = state(), ov = view.obj ? view.obj.ov : s.ov[view.kind], r = sheet._r;
    if (b.dataset.done != null) return close();
    if (b.dataset.note != null) { b.setAttribute('aria-expanded', String(b.getAttribute('aria-expanded') !== 'true')); return; }   // shrunk to one line: tap shows it all
    if (b.dataset.mode) { mode = b.dataset.mode; try { localStorage.setItem('orcaSettingsMode', mode); } catch { /* private mode */ } return render(); }
    if (b.dataset.scope) {   // kit 2B: Global / Objects
      if (b.dataset.scope === 'object' && !(await opts.objectScope?.())) return say('Pick a model first: object settings belong to an object on the plate.');
      view.scope = b.dataset.scope; view.page = 0; view.open = null; view.search = ''; return render();
    }
    if (b.dataset.page) { view.page = Number(b.dataset.page); view.open = null; return render(); }
    if (b.dataset.group) { view.open = Number(b.dataset.group); await render(); sheet.querySelector('.ost-gh[aria-selected=true]')?.scrollIntoView({inline: 'center', block: 'nearest'}); return; }
    if (b.dataset.bed) return openBed(b.dataset.bed);
    if (b.dataset.bsOk != null) return bedOk(b.closest('.ost-bsd'));
    if (b.dataset.bsCancel != null) { b.closest('.ost-bsd')?.remove(); return; }
    if (b.dataset.rv) { delete ov[b.dataset.rv]; await render(); opts.onChange?.(); return; }
    if (b.dataset.reset != null) { if (view.obj) { for (const k of Object.keys(view.obj.ov)) delete view.obj.ov[k]; } else s.ov[view.kind] = {}; await render(); opts.onChange?.(); return; }
    if (b.dataset.find != null) { view.search = ''; return showSearch(); }
    if (b.dataset.jump) { const k = b.dataset.jump; view.search = ''; return render(k); }
    if (b.dataset.save != null) return say('Save preset is coming soon in the twin. Your changes stay on this printer and go with every slice.');
    if (b.dataset.help) {
      const sc = await loadSchema(), k = b.dataset.help, d = sc.defs[k], w = b.dataset.w;
      const row = b.closest('.ost-row'), old = row.nextElementSibling?.classList.contains('ost-tip') ? row.nextElementSibling : null;
      if (old) { old.remove(); return; }
      const tip = document.createElement('div'); tip.className = 'ost-tip';
      const base = WHOLE[k] ? wholeText(WHOLE[k], r.base[k]) : first(r.base[k]);
      tip.innerHTML = `<p>${esc(d.tooltip || 'OrcaSlicer gives no description for this setting.')}</p>
        <p class="ost-meta">${esc(k)}${base != null && !d.multiline ? ` · preset value ${esc(base)}${d.sidetext ? ' ' + esc(d.sidetext) : ''}` : ''}${d.min != null ? ` · from ${d.min}` : ''}${d.max != null ? ` to ${d.max}` : ''}</p>
        ${applies(view.kind, k) ? '' : '<p class="ost-meta">The cloud slicer uses a change here after its next update.</p>'}
        ${w ? `<a href="${esc((sc.wiki || 'https://www.orcaslicer.com/wiki/') + w)}" target="_blank" rel="noopener">OrcaSlicer wiki ›</a>` : ''}`;
      row.after(tip); return;
    }
  }
  function onPreset(e) {
      if (!e.target.matches('[data-preset]')) return;
      const s = state(), v = e.target.value, n = Object.keys(s.ov[view.kind]).length;
      const apply = keep => {
        if (view.kind === 'process') { if (sheet._r.source === 'yours') s.variant = v; else s.process = v; }
        if (view.kind === 'filament') s.filament = v;
        if (!keep) s.ov[view.kind] = {};
        render(); opts.onChange?.();
      };
      if (!n) return apply(true);
      // OrcaSlicer asks the same when you switch presets with unsaved changes (UnsavedChangesDialog: Transfer / Discard).
      say('');
      const ask = document.createElement('div'); ask.className = 'ost-ask';
      ask.innerHTML = `<p>You changed ${n} setting${n > 1 ? 's' : ''} in this preset. Keep them on the new preset?</p>
        <button type="button" class="ost-btn" data-keep>Transfer</button><button type="button" class="ost-btn ghost" data-drop>Discard</button>`;
      sheet.querySelector('.ost-note, .ost-pages')?.before(ask);
      ask.addEventListener('click', ev => { if (ev.target.closest('[data-keep]')) { ask.remove(); apply(true); } else if (ev.target.closest('[data-drop]')) { ask.remove(); apply(false); } });
  }
  // Kept with the printer's other Prepare choices (orca-slice.mjs snapshot), so changes survive closing the app.
  function saved(id) { const s = per.get(id); return s && (changedCount(id) || s.process || s.filament || s.variant) ? JSON.parse(JSON.stringify(s)) : null; }
  function restore(id, data) {
    if (!data || typeof data !== 'object') { per.delete(id); return; }
    const ov = data.ov || {};
    per.set(id, {process: data.process || null, filament: data.filament || null, variant: data.variant || null,
      ov: {process: {...ov.process}, filament: {...ov.filament}, printer: {...ov.printer}}});
  }
  function hide() { if (sheet) { sheet.hidden = true; sheet.innerHTML = ''; } }
  function counts(id) { const s = per.get(id); return Object.fromEntries(Object.keys(KINDS).map(k => [k, s ? Object.keys(s.ov[k]).length : 0])); }
  return {open, close, hide, jobFields, changedCount, counts, saved, restore, state, resolve, get isOpen() { return !!sheet && !sheet.hidden; }};
}

export const GEAR_ICON = ICON.gear;
export const SETTINGS_CSS = `
#orcaSlice{position:relative}
#orcaSlice .os-setrow{display:flex;align-items:center;gap:6px;min-height:40px}
#orcaSlice .os-setrow .os-proc{flex:1;min-width:0;height:36px;font-size:14px}
#orcaSlice .os-gear{flex:none;display:inline-flex;align-items:center;gap:4px;height:36px;min-width:40px;padding:0 9px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;font:600 13px system-ui}
#orcaSlice .os-gear svg{width:17px;height:17px}
#orcaSlice .os-gear[data-changed]::after{content:attr(data-changed);min-width:16px;height:16px;border-radius:8px;background:#f5a623;color:#fff;font:700 12px/16px system-ui;text-align:center;padding:0 3px}
.ost{position:absolute;inset:0;z-index:40;display:flex;flex-direction:column;background:#fff;color:#303a3c;font:14px/1.35 system-ui,-apple-system,sans-serif}
.ost[hidden]{display:none}
.ost-wait{margin:auto;padding:20px;text-align:center;color:#5f6b6c}
.ost-top{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid #e3e7e7;flex:none}
.ost-done{flex:none;height:40px;padding:0 10px;border:0;background:none;color:#009688;font:700 15px system-ui;cursor:pointer}
.ost-kind{flex:none;font-size:15px}
.ost-preset{flex:1;min-width:0;height:38px;font-size:14px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:inherit;padding:0 6px}
.ost-ico{flex:none;width:40px;height:40px;border:0;background:none;color:#303a3c;border-radius:6px;cursor:pointer;display:grid;place-items:center}
.ost-ico svg{width:20px;height:20px}
.ost-bar{display:flex;align-items:center;gap:8px;padding:6px 8px;flex:none}
.ost-modes{display:flex;border:1px solid #c9d1d2;border-radius:8px;overflow:hidden}
.ost-modes button{height:34px;padding:0 12px;border:0;background:#fff;color:#303a3c;font:600 13px system-ui;cursor:pointer}
.ost-modes button[aria-checked=true]{background:#009688;color:#fff}
.ost-src{margin-left:auto;font:700 12px system-ui;padding:3px 8px;border-radius:9px;background:#eef1f1;color:#5f6b6c}
.ost-src.yours{background:#dff3ee;color:#00695c}
.ost-note{display:block;width:calc(100% - 16px);text-align:left;border:0;font-family:inherit;line-height:1.35;cursor:pointer}
.ost-foot[hidden]{display:none}
.ost-note,.ost-ask{margin:0 8px 6px;padding:7px 9px;border-radius:6px;background:#fff8e1;color:#5c4400;font-size:12.5px;flex:none}
.ost-ask{background:#e8f5f3;color:#1d3d39}.ost-ask p{margin:0 0 6px}.ost-ask .ost-btn{margin-right:6px}
.ost-pages{display:flex;gap:2px;overflow-x:auto;scrollbar-width:none;padding:0 6px;border-bottom:1px solid #e3e7e7;flex:none}
.ost-pages::-webkit-scrollbar{display:none}
.ost-pages button{flex:none;height:40px;padding:0 11px;border:0;border-bottom:3px solid transparent;background:none;color:#5f6b6c;font:600 14px system-ui;cursor:pointer;position:relative}
.ost-pages button[aria-selected=true]{color:#009688;border-bottom-color:#009688}
.ost-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#f5a623;margin-left:5px;vertical-align:2px}
.ost-say{margin:4px 8px 0;font-size:12.5px;color:#a3261b;flex:none}.ost-say:empty{display:none}
.ost-bed{display:inline-flex;flex-direction:column;line-height:1.15;margin-right:6px;vertical-align:middle;white-space:nowrap}.ost-bed b{font-weight:600}.ost-bed i{font-style:normal;font-size:12px;color:#66706f}.ost-bed small{font-size:12px;color:#66706f}
.ost-btn.ost-set{height:32px;padding:0 10px;vertical-align:middle;white-space:nowrap}
.ost .ost-row .ost-ctl:has(> .ost-bed),.ost[data-fit] .ost-row .ost-ctl:has(> .ost-bed){width:auto}
.ost-bsd{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(20,30,30,.35)}
.ost-bsd-in{width:min(92%,380px);max-height:96%;overflow:auto;background:#fff;border-radius:10px;padding:12px 14px;box-shadow:0 6px 24px rgba(0,0,0,.25)}
.ost-bsd h3{margin:0 0 8px;font-size:16px}.ost-bsd-row{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:8px 0 2px;font-weight:600}
.ost-bsd-row span{display:inline-flex;align-items:center;gap:4px;font-weight:400}.ost-bsd input{width:72px;height:34px;font-size:16px;padding:0 6px;border:1px solid #c9d2d1;border-radius:6px}
.ost-bsd select{height:34px;font-size:16px;border:1px solid #c9d2d1;border-radius:6px;background:#fff}
.ost-bsd small,.ost-bsd-more,.ost-bsd-pts{display:block;font-size:12px;color:#66706f;margin:2px 0 4px}.ost-bsd-pts{word-break:break-all}
.ost-bsd-say{color:#a3261b;font-size:12.5px;margin:6px 0 0}.ost-bsd-btns{display:flex;gap:8px;margin-top:10px}.ost-bsd-btns .ost-btn{flex:1}
.ost .ost-bsd .ost-btn{background:#009688;color:#fff}.ost .ost-bsd .ost-btn.ghost{background:#fff;color:#009688;border:1px solid #009688}.ost .ost-bsd .ost-btn:disabled{opacity:.55}
.ost-groups{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:7px 8px;flex:none;border-bottom:1px solid #eef1f1}
.ost-groups::-webkit-scrollbar{display:none}
.ost-gh{flex:none;height:34px;padding:0 12px;border:1px solid #c9d1d2;border-radius:17px;background:#fff;color:#303a3c;font:600 13px system-ui;white-space:nowrap;cursor:pointer}
.ost-gh[aria-selected=true]{background:#e0f2f1;border-color:#009688;color:#00695c}
.ost-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 0 8px}
.ost-gt{margin:6px 10px 2px;font:700 13px system-ui;color:#5f6b6c}
.ost-line{padding:8px 10px 0;font:700 12px system-ui;color:#5f6b6c}
.ost-row{display:flex;align-items:center;gap:6px;min-height:44px;padding:2px 6px 2px 10px}
.ost-row.sub label{padding-left:8px}
.ost-row label{flex:1;min-width:0;font-size:14px}
.ost-row label small{display:block;font-size:12px;color:#8a6d00}
.ost-row.mod label{color:#c77700;font-weight:600}
.ost-ctl{flex:none;display:flex;align-items:center;gap:4px;width:46%;max-width:210px;justify-content:flex-end}
.ost-ctl input:not([type=checkbox]):not([type=color]),.ost-ctl select{width:100%;min-width:0;height:36px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 7px;background:#fff;color:inherit}
.ost-ctl i{font-style:normal;font-size:12px;color:#5f6b6c;flex:none}
.ost-ctl input[type=checkbox]{appearance:none;-webkit-appearance:none;width:44px;height:26px;border-radius:13px;background:#c9d1d2;position:relative;cursor:pointer;margin:0}
.ost-ctl input[type=checkbox]::after{content:"";position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:left .15s}
.ost-ctl input[type=checkbox]:checked{background:#009688}.ost-ctl input[type=checkbox]:checked::after{left:21px}
.ost-ctl input[type=color]{width:44px;height:34px;border:1px solid #c9d1d2;border-radius:6px;padding:2px;background:#fff}
.ost-ctl:has(> input[type=checkbox]){width:auto}
.ost-row.wide{flex-wrap:wrap}.ost-row.wide .ost-ctl{order:5;width:100%;max-width:none}
.ost-row.wide textarea{width:100%;min-height:110px;font:12.5px/1.35 ui-monospace,Menlo,monospace;border:1px solid #c9d1d2;border-radius:6px;padding:6px}
.ost-rv,.ost-q{flex:none;width:30px;height:36px;border:0;background:none;color:#8a9294;cursor:pointer;display:grid;place-items:center;font:700 14px system-ui}
.ost-rv{color:#c77700}.ost-rv svg{width:17px;height:17px}
.ost-tip{margin:0 10px 8px;padding:8px 10px;border-radius:6px;background:#f2f6f6;font-size:13px}
.ost-tip p{margin:0 0 5px}.ost-tip .ost-meta{color:#5f6b6c;font-size:12px}.ost-tip a{color:#00796b;font-weight:600}
.ost-foot{display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid #e3e7e7;font-size:13px;color:#5f6b6c;flex:none;min-height:46px}
.ost-foot span{flex:1}
.ost-btn{height:38px;padding:0 14px;border:0;border-radius:6px;background:#009688;color:#fff;font:600 14px system-ui;cursor:pointer}
.ost-btn.ghost{background:#fff;color:#009688;border:1px solid #009688}
.ost-empty{padding:16px 12px;color:#5f6b6c}
.ost-find{padding:4px 8px}.ost-find input{width:100%;height:40px;font-size:16px;border:1px solid #c9d1d2;border-radius:8px;padding:0 10px}
.ost-hits{overflow-y:auto;flex:1;min-height:0}
.ost-hit{display:block;width:100%;text-align:left;min-height:46px;padding:6px 12px;border:0;border-bottom:1px solid #eef1f1;background:#fff;color:inherit;cursor:pointer}
.ost-hit b{display:block;font-size:14px}.ost-hit small{color:#5f6b6c}
/* fit levels (fitBody): tighter rows first, then tighter chrome, then 12-13 px labels */
.ost[data-fit] .ost-gt{display:none}
.ost[data-fit] .ost-row{min-height:38px;padding-top:1px;padding-bottom:1px}
.ost[data-fit] .ost-ctl input:not([type=checkbox]):not([type=color]),.ost[data-fit] .ost-ctl select{height:32px}
.ost[data-fit] .ost-rv,.ost[data-fit] .ost-q{height:32px}
.ost[data-fit] .ost-line{padding-top:5px}
.ost[data-fit="2"] .ost-row,.ost[data-fit="3"] .ost-row{min-height:34px}
.ost[data-fit="2"] .ost-row label,.ost[data-fit="3"] .ost-row label{font-size:13px;line-height:1.2}
.ost[data-fit="2"] .ost-ctl input:not([type=checkbox]):not([type=color]),.ost[data-fit="2"] .ost-ctl select,
.ost[data-fit="3"] .ost-ctl input:not([type=checkbox]):not([type=color]),.ost[data-fit="3"] .ost-ctl select{height:30px}
.ost[data-fit="2"] .ost-ctl input[type=checkbox],.ost[data-fit="3"] .ost-ctl input[type=checkbox]{transform:scale(.85)}
.ost[data-fit="2"] .ost-top,.ost[data-fit="3"] .ost-top{padding:3px 6px}
.ost[data-fit="2"] .ost-done,.ost[data-fit="2"] .ost-ico,.ost[data-fit="3"] .ost-done,.ost[data-fit="3"] .ost-ico{height:34px}
.ost[data-fit="2"] .ost-preset,.ost[data-fit="3"] .ost-preset{height:34px}
.ost[data-fit="2"] .ost-bar,.ost[data-fit="3"] .ost-bar{padding:3px 8px}
.ost[data-fit="2"] .ost-modes button,.ost[data-fit="3"] .ost-modes button{height:30px}
.ost[data-fit="2"] .ost-pages button,.ost[data-fit="3"] .ost-pages button{height:34px}
.ost[data-fit="2"] .ost-groups,.ost[data-fit="3"] .ost-groups{padding:4px 8px}
.ost[data-fit="2"] .ost-gh,.ost[data-fit="3"] .ost-gh{height:30px}
.ost[data-fit="2"] .ost-note,.ost[data-fit="3"] .ost-note{padding:4px 8px;font-size:12px;margin-bottom:4px}
.ost[data-fit="3"] .ost-note[aria-expanded=false]{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ost[data-fit="2"] .ost-foot,.ost[data-fit="3"] .ost-foot{min-height:38px;padding:3px 10px}
.ost[data-fit="2"] .ost-btn,.ost[data-fit="3"] .ost-btn{height:32px}
.ost[data-fit="3"] .ost-row{min-height:30px;gap:4px}
.ost[data-fit="3"] .ost-row label{font-size:12px}
.ost[data-fit="3"] .ost-ctl input:not([type=checkbox]):not([type=color]),.ost[data-fit="3"] .ost-ctl select{height:28px}
.ost[data-fit="3"] .ost-rv,.ost[data-fit="3"] .ost-q{height:28px;width:26px}
.ost[data-fit="3"] .ost-line{padding-top:3px}
.ost[data-fit="3"] .ost-ctl:not(:has(> input[type=checkbox])){width:40%}
.ost[data-fit="3"] .ost-row label{line-height:1.15}
.ost button:focus-visible,.ost input:focus-visible,.ost select:focus-visible,.ost textarea:focus-visible{outline:2px solid #009688;outline-offset:1px}
`;
