// OrcaSlicer's own menus in the twin (20 Dec 2026, Claude printer-cams-slicing). Orchestrator 3 relaying Anthony, 20 Dec 2026
// (summary): "there should be nothing OrcaSlicer has that is not in this twin"; if OrcaSlicer has File › Export settings, the
// twin needs it. Every name and its order are copied from OrcaSlicer 2.5.4's source, not from memory:
//   src/slic3r/GUI/MainFrame.cpp  init_menubar_as_editor() (File, Edit, View, the ▾ menu, Calibration), generate_help_menu()
//   src/slic3r/GUI/BBLTopbar.cpp  the Windows title bar: [logo] [File] [▾] … [Calibration]
// On Gabe's Windows PC, File is the button right of the Orca logo, the ▾ next to it holds Edit, View, Preferences, Open Speed
// Dial, Preset Bundle, Sync Presets, Plugins and Help, and Calibration is its own button. On the phone all of it sits in one
// list under the Orca logo, in that order. Items the twin can't do yet stay in the list, marked "soon", and say so when tapped.
// OrcaSlicer 2.5.4 has no "Window" menu of its own (macOS adds one with Minimize and Zoom only), so the twin has none either.
import {IS_GABE} from '../b19/edition.mjs';
import {EXPORT_TYPES, presetList, buildExport} from './preset-export.mjs';
import {toggleGcodeWindow} from './orca-preview.mjs';   // kit 3: View > Show G-code Window

const S = {soon: true};
// [label, {a: action, d: OrcaSlicer's own tooltip, soon}] · '-' = separator · [label, [...]] = submenu
export const MENUS = [
  ['Orca Cloud Login', {a: 'orcaLogin', d: 'Open OrcaSlicer and sign in to Orca Cloud'}],
  ['File', [
    ['New Project', {a: 'new', d: 'Start a new project'}],
    ['Open Project…', {a: 'open', d: 'Open a project file'}],
    ['Recent files', {a: 'recent'}],
    ['Save Project', {...S, d: 'Save current project to file'}],
    ['Save Project as…', {...S, d: 'Save current project as'}],
    '-',
    ['Publish 3MF…', S],
    '-',
    ['Import', [
      ['Import 3MF/STL/STEP/SVG/OBJ/AMF…', {a: 'import', d: 'Load a model'}],
      ['Import ZIP Archive…', {...S, d: 'Load models contained within a ZIP archive'}],
      ['Import Configs…', {a: 'importConfigs', d: 'Load configs'}],
    ]],
    ['Export', [
      ['Export all objects as one STL…', S],
      ['Export all objects as STLs…', S],
      ['Export all objects as one DRC…', S],
      ['Export all objects as DRCs…', S],
      ['Export Generic 3MF…', S],
      ['Export plate sliced file…', {a: 'exportSliced', d: 'Export current sliced file'}],
      ['Export all plate sliced file…', {a: 'exportSliced', d: 'Export all plate sliced file'}],   // kit 2C: every sliced plate (orca-plates.mjs)
      ['Export G-code…', {a: 'exportGcode', d: 'Export current plate as G-code'}],
      ['Export toolpaths as OBJ…', {...S, d: 'Export toolpaths as OBJ'}],
      ['Export Preset Bundle…', {a: 'exportPresets', d: 'Export current configuration to files'}],
    ]],
    '-',
    ['Quit', {a: 'quit'}],
  ]],
  ['Edit', [
    ['Undo', S], ['Redo', S],
    '-',
    ['Cut', {...S, d: 'Cut selection to clipboard'}], ['Copy', {...S, d: 'Copy selection to clipboard'}], ['Paste', {...S, d: 'Paste clipboard'}],
    ['Delete Selected', {...S, d: 'Deletes the current selection'}], ['Delete All', {...S, d: 'Deletes all objects'}],
    '-',
    ['Clone Selected', {a: 'clone', d: 'Clone copies of selections'}],
    '-',
    ['Duplicate Current Plate', {a: 'dupPlate', d: 'Duplicate the current plate'}],   // kit 2C (MainFrame.cpp:3265-3269)
    '-',
    ['Select All', {...S, d: 'Selects all objects'}], ['Deselect All', {...S, d: 'Deselects all objects'}],
  ]],
  ['View', [
    ['Default View', S], ['Top', S], ['Bottom', S], ['Front', S], ['Rear', S], ['Left', S], ['Right', S],
    '-',
    ['Use Perspective View', S], ['Use Orthogonal View', S], ['Auto Perspective', S],
    '-',
    ['Show G-code Window', {a: 'gcodeWin', d: 'Show G-code window in Preview scene.'}], ['Show 3D Navigator', {...S, d: 'Show 3D navigator in Prepare and Preview scene.'}],
    ['Show Gridlines', {...S, d: 'Show Gridlines on plate'}], ['Show IDEX/IQEX Toolhead', S], ['Reset Window Layout', {...S, d: 'Reset to default window layout'}],
    '-',
    ['Show 3Dconnexion Settings', {...S, d: 'Show/Hide 3Dconnexion devices settings dialog'}],
    '-',
    ['Show Labels', S], ['Show all collision volumes', S], ['Show Overhang', {...S, d: 'Show object overhang highlight in 3D scene.'}],
    ['Show Selected Outline (beta)', {...S, d: 'Show outline around selected object in 3D scene.'}],
  ]],
  ['Preferences', S],
  '-',
  ['Open Speed Dial', S],
  '-',
  ['Preset Bundle', {a: 'presetBundle'}],
  ['Sync Presets', {a: 'syncPresets', d: 'Pull and apply the latest presets from OrcaCloud'}],
  '-',
  ['Plugins', S],
  '-',
  ['Help', [
    ['Setup Wizard', S],
    '-',
    ['Show Configuration Folder', S], ['Migrate Filament Presets', S],
    '-',
    ['Troubleshoot Center', S], ['Open Network Test', S], ['Benchmark 3D Scene', S],
    '-',
    ['Show Tip of the Day', S], ['Check for Updates', S],
    ['About OrcaSlicer', {a: 'about'}],
  ]],
  ['Calibration', [
    ['Temperature', {...S, d: 'Temperature Calibration'}], ['Max flowrate', S], ['Pressure advance', S], ['Flow ratio', {...S, d: 'Flow Rate Calibration'}],
    ['Retraction', S], ['Cornering', {...S, d: 'Cornering calibration'}],
    ['Input Shaping', [['Input Shaping Frequency', S], ['Input Shaping Damping/zeta factor', S]]],
    ['VFA', S],
    ['Calibration Guide', {a: 'guide'}],
  ]],
];
// Where each top-level item sits on Gabe's Windows PC (BBLTopbar.cpp), said under the list.
const PC_PLACE = {File: 'the File button, top-left', Calibration: 'the Calibration button in the top bar'};
const GUIDE_URL = 'https://www.orcaslicer.com/wiki/calibration_guide';   // the URL MainFrame.cpp opens for "Calibration Guide"

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const CSS = `
#orcaToolbar .orca-menu-btn{appearance:none;flex:none;display:flex;align-items:center;gap:2px;margin:0 2px 0 0;padding:0 6px;border:0;background:transparent;color:#fff;cursor:pointer;font:inherit;-webkit-tap-highlight-color:transparent}
#orcaToolbar .orca-menu-btn img{width:20px;height:20px;border-radius:50%;background:#fff}
#orcaToolbar .orca-menu-btn i{font-style:normal;font-size:10px;opacity:.85}
#orcaToolbar .orca-menu-btn[aria-expanded=true]{background:var(--orca-teal,#009688)}
#orcaToolbar .orca-menu-btn:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.orca-menu{position:fixed;z-index:60;left:6px;width:min(330px,calc(100vw - 12px));display:flex;flex-direction:column;background:#fff;color:#303a3c;border:1px solid #cecece;border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.28);font:14px/1.25 system-ui,sans-serif;overflow:hidden}
.orca-menu[hidden]{display:none}
.orca-menu header{display:flex;align-items:center;gap:6px;min-height:40px;padding:0 6px 0 10px;border-bottom:1px solid #e4e4e4;background:#f6f6f6;font-weight:600}
.orca-menu header img{width:18px;height:18px}
.orca-menu header span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.orca-menu header button{appearance:none;border:0;background:transparent;color:#009688;font:600 14px system-ui,sans-serif;min-height:36px;padding:0 8px;cursor:pointer}
.orca-menu .om-list{overflow:auto;overscroll-behavior:contain}
.orca-menu .om-item{appearance:none;display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:0 12px;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer;touch-action:manipulation}
.orca-menu .om-item:active,.orca-menu .om-item:focus-visible{background:#e0f2f1;outline:none}
.orca-menu .om-item>span{flex:1;min-width:0}
.orca-menu .om-item small{flex:none;font-size:10px;line-height:1;padding:3px 6px;border-radius:9px;background:#eee;color:#6b6b6b}
.orca-menu .om-item b{flex:none;font-weight:400;color:#888}
.orca-menu .om-item.soon{color:#8a9294}
.orca-menu .om-item.gabe small{background:#e0f2f1;color:#00695c}
.orca-menu hr{margin:3px 0;border:0;border-top:1px solid #ececec}
.orca-menu .om-say{min-height:0;padding:0 12px;font-size:12.5px;color:#4b5b5d;border-top:1px solid #ececec;background:#fafafa}
.orca-menu .om-say:not(:empty){padding:8px 12px}
.orca-menu .om-say.err{color:#b3261e}
.orca-menu .om-say a,.orca-menu .om-say button{color:#009688;font:600 12.5px system-ui,sans-serif}
.orca-menu .om-say button{appearance:none;border:1px solid #009688;border-radius:6px;background:#fff;padding:5px 10px;margin:6px 6px 0 0;cursor:pointer}
.orca-menu .om-pc{padding:6px 12px 8px;font-size:11.5px;color:#6b6b6b;border-top:1px solid #ececec}
.orca-menu .om-sheet{padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.orca-menu .om-sheet fieldset{border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:2px}
.orca-menu .om-sheet legend{font-weight:600;margin-bottom:4px}
.orca-menu .om-sheet label{display:flex;align-items:center;gap:8px;min-height:36px;font-size:13.5px}
.orca-menu .om-sheet label small{color:#6b6b6b;font-size:11.5px}
.orca-menu .om-sheet label.soon{color:#8a9294}
.orca-menu .om-sheet input{appearance:none;-webkit-appearance:none;flex:none;width:20px;height:20px;margin:0;border:2px solid #8a9294;border-radius:50%;background:#fff;cursor:pointer}
.orca-menu .om-sheet input[type=checkbox]{border-radius:4px}
.orca-menu .om-sheet input:checked{border-color:#009688;background:#009688;box-shadow:inset 0 0 0 3px #fff}
.orca-menu .om-sheet input[type=checkbox]:checked{box-shadow:none;background:#009688 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8.5l3 3 7-7' fill='none' stroke='%23fff' stroke-width='2.2'/%3E%3C/svg%3E") center/14px no-repeat}
.orca-menu .om-sheet input:disabled{border-color:#d0d4d5;background:#f2f2f2;cursor:default}
.orca-menu .om-sheet input:focus-visible{outline:2px solid #009688;outline-offset:2px}
.orca-menu .om-row{display:flex;gap:8px;justify-content:flex-end;padding-top:4px}
.orca-menu .om-row button{appearance:none;min-height:38px;padding:0 16px;border-radius:6px;border:1px solid #cecece;background:#fff;color:#303a3c;font:600 14px system-ui,sans-serif;cursor:pointer}
.orca-menu .om-row button.main{background:#009688;border-color:#009688;color:#fff}
.orca-menu .om-row button:disabled{opacity:.5}
.gset [data-upload].om-point{outline:3px solid #ffcc00;outline-offset:2px}
`;

// api (from orca-slice.mjs): {toolbar, ws, setWorkspace, result, printer, newProject, loadFile, clone, recent, openRecent,
//   gcode, act, slicerBase}
export function mountOrcaMenu(app, api) {
  const toolbar = api.toolbar || document.getElementById('orcaToolbar');
  if (!toolbar || toolbar.querySelector('.orca-menu-btn')) return null;
  if (!document.getElementById('orca-menu-css')) { const s = document.createElement('style'); s.id = 'orca-menu-css'; s.textContent = CSS; document.head.append(s); }
  const logo = new URL('../orca-assets/OrcaSlicer.svg', import.meta.url).href;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'orca-menu-btn'; btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', 'OrcaSlicer menu: File, Edit, View, Preferences, Help, Calibration'); btn.title = 'File, Edit, View, Preferences, Help';
  btn.innerHTML = `<img alt="" src="${logo}"><i aria-hidden="true">▾</i>`;
  toolbar.prepend(btn);
  const panel = document.createElement('div');
  panel.className = 'orca-menu'; panel.hidden = true; panel.setAttribute('role', 'menu'); panel.setAttribute('aria-label', 'OrcaSlicer menu');
  document.body.append(panel);
  const picker = document.createElement('input');
  picker.type = 'file'; picker.hidden = true; document.body.append(picker);
  let path = [], say = '', sayErr = false, exportState = null;

  const node = () => path.reduce((items, name) => items.find(x => Array.isArray(x) && x[0] === name)[1], MENUS);
  function place() {
    const r = toolbar.getBoundingClientRect();
    panel.style.top = Math.round(r.bottom + 2) + 'px';
    panel.style.maxHeight = `calc(100dvh - ${Math.round(r.bottom + 10)}px)`;
  }
  function render() {
    const items = node(), title = path.length ? path.join(' › ') : 'OrcaSlicer';
    const rows = exportState ? exportSheet() : items.map(x => {
      if (x === '-') return '<hr>';
      const [label, v] = x, sub = Array.isArray(v), soon = !sub && v.soon;
      const gabe = !sub && !soon && IS_GABE && ['importConfigs', 'exportPresets', 'presetBundle', 'syncPresets'].includes(v.a);
      return `<button type="button" role="menuitem" class="om-item${soon ? ' soon' : ''}${gabe ? ' gabe' : ''}" data-l="${esc(label)}"${sub ? ' aria-haspopup="menu"' : ''}>
        <span>${esc(label)}</span>${soon ? '<small>soon</small>' : gabe ? '<small>yours</small>' : ''}${sub ? '<b aria-hidden="true">›</b>' : ''}</button>`;
    }).join('');
    const where = !path.length ? 'On the shop PC: File is the button next to the Orca logo; Edit to Help are under its ▾; Calibration is its own button.'
      : PC_PLACE[path[0]] ? `On the shop PC: ${PC_PLACE[path[0]]}${path.length > 1 ? ' › ' + path.slice(1).join(' › ') : ''}.` : `On the shop PC: ▾ › ${path.join(' › ')}.`;
    panel.innerHTML = `<header>${path.length || exportState ? '<button type="button" data-back aria-label="Back">‹ Back</button>' : `<img alt="" src="${logo}">`}<span>${esc(exportState ? 'Export Preset Bundle' : title)}</span><button type="button" data-close>Close</button></header>
      <div class="om-list">${rows}</div><div class="om-say${sayErr ? ' err' : ''}" role="status" aria-live="polite">${say}</div>${exportState ? '' : `<div class="om-pc">${esc(where)}</div>`}`;
    place();
  }
  const tell = (html, err = false) => { say = html; sayErr = err; render(); };
  function open() { path = []; say = ''; exportState = null; panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); render(); panel.querySelector('.om-item')?.focus({preventScroll: true}); }
  function close() { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); exportState = null; }
  btn.addEventListener('click', () => panel.hidden ? open() : close());
  document.addEventListener('pointerdown', e => { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) close(); }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { close(); btn.focus(); } });
  addEventListener('resize', () => { if (!panel.hidden) place(); });
  new MutationObserver(() => { if (!app.classList.contains('orca-device') && !panel.hidden) close(); }).observe(app, {attributes: true, attributeFilter: ['class']});

  panel.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return close();
    if (e.target.closest('[data-back]')) { if (exportState) exportState = null; else path.pop(); say = ''; return render(); }
    const recent = e.target.closest('[data-recent]');
    if (recent) { if (api.openRecent(recent.dataset.recent)) close(); else tell('That file is no longer saved in the app. Open it again from File › Import.', true); return; }
    if (e.target.closest('[data-goto-prepare]')) { api.setWorkspace('prepare'); return close(); }
    if (e.target.closest('[data-do-new]')) { if (api.newProject()) close(); else tell('A slice is running. Wait for it to finish first.', true); return; }
    if (e.target.closest('[data-ex-go]')) return runExport();
    const it = e.target.closest('.om-item'); if (!it) return;
    const entry = node().find(x => Array.isArray(x) && x[0] === it.dataset.l); if (!entry) return;
    const [label, v] = entry;
    if (Array.isArray(v)) { path.push(label); say = ''; return render(); }
    if (v.soon) return tell(`<b>${esc(label)}</b> is coming soon in the twin.${v.d ? ` OrcaSlicer: “${esc(v.d)}”.` : ''}`);
    run(v.a, label);
  });
  panel.addEventListener('change', e => { if (exportState && e.target.matches('input')) readSheet(); });

  function download(name, blobOrUrl) {
    const a = document.createElement('a');
    a.href = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
    a.download = name; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove();
    if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const needSlice = what => tell(`${esc(what)} needs a sliced plate. <button type="button" data-goto-prepare>Go to Prepare</button>`);
  // Kit 2C: + _<plate name>, or _plate_<n> with 2 or more plates (Plater.cpp:14420-14430)
  const baseName = r => (api.plateName || (b => b))(String(r.name || 'plate').replace(/\.(gcode\.)?(3mf|stl|obj)$/i, '').replace(/\.[^.]+$/, ''));

  async function run(a, label) {
    if (a === 'orcaLogin') {
      if (!api.openOrcaLogin) return tell('Orca Cloud login is available to authorized accounts in Cozy Twin and LIVE Printers.');
      close();
      return api.openOrcaLogin();
    }
    const r = api.result;
    if (a === 'new') return tell(`Start a new project? This clears the plate and the last slice for ${esc(api.printer?.name || 'this printer')}.<br><button type="button" data-do-new>New Project</button>`);
    if (a === 'open' || a === 'import') {
      picker.accept = a === 'open' ? '.3mf' : '.stl,.3mf,.obj';
      picker.onchange = () => { const f = picker.files[0]; picker.value = ''; if (f) { api.loadFile(f); close(); } };
      picker.click();
      return tell(a === 'open' ? 'Pick a .3mf project.' : 'Pick a model. The twin reads STL, 3MF and OBJ; STEP, SVG and AMF are coming soon.');
    }
    if (a === 'recent') {
      const list = api.recent();
      return tell(list.length ? 'Recent files: ' + list.map(f => `<button type="button" data-recent="${esc(f.id)}">${esc(f.name)}${f.printer ? ' · ' + esc(f.printer) : ''}</button>`).join('')
        : 'No recent files yet. Files you open in Prepare show here.');
    }
    if (a === 'clone') { const n = api.clone(); if (n === -1) return tell('This project keeps its own saved plate. Clone works on single models for now.'); return n ? tell(`Clone Selected: the plate now has ${n} copies. <button type="button" data-goto-prepare>Show the plate</button>`) : tell('Pick a model in Prepare first.', true); }
    if (a === 'gcodeWin') { const on = toggleGcodeWindow(); return tell(`Show G-code Window: ${on ? 'on. The G-code window shows' : 'off. The G-code window is hidden'} in Preview (the G-code button in the legend does the same).`); }   // kit 3
    if (a === 'dupPlate') { const n = api.duplicatePlate?.(); return typeof n === 'number' ? tell(`Duplicate Current Plate: Plate ${n} is a copy of this plate's objects. <button type="button" data-goto-prepare>Show the plate</button>`) : tell(esc(n || 'Open a printer first.'), true); }
    if (a === 'exportSliced') {
      if (label.startsWith('Export all') && api.plates?.() > 1) return tell(await api.exportAll());   // kit 2C: one file per sliced plate
      if (!r) return needSlice(label.replace('…', ''));
      if (!r.download) return tell(r.live ? 'The print file has expired. Slice again to export it.' : 'Simulation: no print file is made, so there is nothing to export.', true);
      download(baseName(r) + '.gcode.3mf', r.download); return tell(`Exporting <b>${esc(baseName(r))}.gcode.3mf</b>.${label.startsWith('Export all') ? ' The twin has one plate, so this is the same file.' : ''}`);
    }
    if (a === 'exportGcode') {
      if (!r) return needSlice('Export G-code');
      if (!r.live) return tell('Simulation: no real G-code is made, so there is nothing to export.', true);
      const text = await api.gcode();
      if (!text) return tell('The G-code is no longer saved in the app. Slice again to export it.', true);
      download(baseName(r) + '.gcode', new Blob([text], {type: 'text/plain'}));
      return tell(`Exporting <b>${esc(baseName(r))}.gcode</b> (${Math.max(1, Math.round(text.length / 1024))} KB).`);
    }
    if (a === 'quit') { close(); return api.act('leaveDevice'); }
    if (a === 'about') { close(); location.href = new URL('../orca-source.html', import.meta.url).href; return; }
    if (a === 'guide') { close(); window.open(GUIDE_URL, '_blank', 'noopener'); return; }
    if (a === 'importConfigs' || a === 'presetBundle' || a === 'syncPresets') {
      if (!IS_GABE) return tell(a === 'syncPresets' ? 'Sync Presets pulls presets from an OrcaCloud account. That is only in Gabe\'s app; the practice app uses OrcaSlicer\'s stock presets with the shop rules.'
        : 'The practice app uses OrcaSlicer\'s stock presets with the shop rules. Importing and managing your own presets is in Gabe\'s app.');
      let mod;
      try { mod = await import('./gabe-settings-card.mjs'); } catch { return tell('Your settings screen is not in this version of the app yet.', true); }
      close(); await mod.openGabeSettings();
      if (a === 'importConfigs') pointAtUpload();
      return;
    }
    if (a === 'exportPresets') return openExport();
  }
  // Import Configs: open "Your OrcaSlicer settings" and point at its "Upload a preset bundle" button (the file picker needs his tap).
  function pointAtUpload() {
    const find = () => document.querySelector('.gset [data-upload]');
    const mark = b => { b.classList.add('om-point'); b.scrollIntoView?.({block: 'center'}); b.focus({preventScroll: true}); b.addEventListener('click', () => b.classList.remove('om-point'), {once: true}); };
    const b = find(); if (b) return mark(b);
    const mo = new MutationObserver(() => { const x = find(); if (x) { mo.disconnect(); mark(x); } });
    mo.observe(document.body, {childList: true, subtree: true}); setTimeout(() => mo.disconnect(), 15000);
  }

  // ---- File › Export › Export Preset Bundle (real dialog: pick a type, tick presets, export) ----
  async function openExport() {
    if (!IS_GABE) return tell('Export Preset Bundle saves presets you made yourself. The practice app uses OrcaSlicer\'s stock presets with the shop rules, so there is nothing of yours to export. In Gabe\'s app it downloads his own settings.');
    exportState = {loading: true, type: 'preset_bundle', picks: []}; say = ''; render();
    try {
      const res = await fetch((api.slicerBase || '/api/slicer/v1') + '/settings/export', {credentials: 'same-origin', headers: {Accept: 'application/json'}});
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(res.status === 404 && j.error === 'no_pack' ? 'No settings are saved yet. Upload a preset bundle under Preset Bundle first.'
        : res.status === 404 ? 'Downloading your settings is not switched on yet on your slicer. Your settings are still used for every slice (see Preset Bundle).'
        : j.message || `Your settings could not be downloaded (${res.status}).`);
      exportState = {data: j, type: 'preset_bundle', picks: []};
      defaultPicks();
    } catch (e) { exportState = null; return tell(esc(e.message || e), true); }
    render();
  }
  function choices() {
    const {data, type} = exportState;
    if (type === 'preset_bundle') return Object.entries(data.types || {}).filter(([, e]) => e.machine?.file && data.files?.[e.machine.file])
      .map(([t, e]) => ({value: t, name: e.machine.name, sub: e.label || t}));
    const kind = {printer_preset: 'printer', filament_preset: 'filament', process_preset: 'process'}[type];
    return kind ? presetList(data, kind).map(p => ({value: p.name, name: p.name, sub: p.types.map(t => data.types[t]?.label || t).join(' · ')})) : [];
  }
  function defaultPicks() { const c = choices(); exportState.picks = exportState.type === 'preset_bundle' ? (c[0] ? [c[0].value] : []) : c.map(x => x.value); }
  function exportSheet() {
    if (exportState.loading) return '<div class="om-sheet"><p>Getting your settings…</p></div>';
    const {type, picks, data} = exportState, one = EXPORT_TYPES.find(t => t.key === type)?.one, c = choices();
    const types = EXPORT_TYPES.map(t => `<label class="${t.soon ? 'soon' : ''}"><input type="radio" name="om-type" value="${t.key}"${t.key === type ? ' checked' : ''}${t.soon ? ' disabled' : ''}>${esc(t.label)}${t.soon ? ' <small>soon</small>' : ''}</label>`).join('');
    const list = c.length ? c.map(x => `<label><input type="${one ? 'radio' : 'checkbox'}" name="om-pick" value="${esc(x.value)}"${picks.includes(x.value) ? ' checked' : ''}><span>${esc(x.name)}<br><small>${esc(x.sub)}</small></span></label>`).join('') : '<p>No presets of this kind in your settings.</p>';
    return `<div class="om-sheet"><fieldset><legend>Export type</legend>${types}</fieldset>
      <fieldset><legend>${one ? 'Printer preset' : 'Presets'}</legend>${list}</fieldset>
      <p><small>Your settings version ${esc(data.version || '')}. The file opens in OrcaSlicer: File › Import › Import Configs.</small></p>
      <div class="om-row"><button type="button" data-back>Cancel</button><button type="button" class="main" data-ex-go${picks.length ? '' : ' disabled'}>Export</button></div></div>`;
  }
  function readSheet() {
    const t = panel.querySelector('input[name=om-type]:checked')?.value || exportState.type;
    if (t !== exportState.type) { exportState.type = t; defaultPicks(); return render(); }
    exportState.picks = [...panel.querySelectorAll('input[name=om-pick]:checked')].map(i => i.value);
    const go = panel.querySelector('[data-ex-go]'); if (go) go.disabled = !exportState.picks.length;
  }
  function runExport() {
    try {
      const {name, bytes} = buildExport(exportState.data, exportState.type, exportState.picks);
      download(name, new Blob([bytes], {type: 'application/zip'}));
      exportState = null; tell(`Exported <b>${esc(name)}</b>.`);
    } catch (e) { tell(esc(e.message || e), true); }
  }
  return {open, close, element: panel, button: btn};
}
