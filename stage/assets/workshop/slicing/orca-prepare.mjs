// OrcaSlicer's plate tools in the twin's Prepare (kit 2A, 20 Dec 2026, printer-cams-slicing for orchestrator 3).
// Anthony, 20 Dec 2026 (summary, relayed): the twin's OrcaSlicer is to be identical to OrcaSlicer 2.5.4, with small
// changes only so it fits a phone. Every label below is OrcaSlicer 2.5.4's own (tag v2.5.4, file:line in kit2-spec/SPEC.md):
//   plate type picker ............ Plater.cpp:3108-3112, PrintConfig.cpp:1463-1481 (curr_bed_type, 6 plates)
//   per-plate icons .............. PartPlate.cpp:2607-2740 (a column right of the plate's top-right corner, PartPlate.cpp:1772-1790)
//   "Plate Settings" ............. PlateSettingsDialog.cpp:392-560, PartPlate.cpp:575-593 (spiral vase asks first)
//   object list + its menu ....... GUI_ObjectList.cpp:448-496, GUI_Factories.cpp:1761-1811 / 2138-2153, plate menu :1974-2101
//   "Clone" ...................... CloneDialog.cpp:30-140; "Set number of instances…" Plater.cpp:19422-19451
//   Move ......................... GLGizmoMove.cpp, GizmoObjectManipulation.cpp ("Position", ±9999.99, "Drop", "Done");
//                                  arrow keys = 10 mm steps (Shortcuts.cpp); Shift snaps to 1 mm (GLGizmoMove.hpp:26)
//   "Arrange options" ............ GLCanvas3D.cpp:6789-6919; calibration region {18,0}-{240,15} PartPlate.cpp:7896
// Phone changes: the plate icons sit in a row over the plate when the screen is tall, or beside the plate (as in OrcaSlicer)
// when it is short, whichever keeps the plate drawing largest; the object menu is a two-column grid; dragging always snaps
// to 1 mm (a phone has no Shift key). Copies are the plate's instances: they go to the cloud slicer as copies + centers.
import {loadCatalog} from './orca-settings.mjs';

// curr_bed_type: config value, label shown (PrintConfig.cpp:1469-1480)
export const BED_TYPES = [['Cool Plate', 'Smooth Cool Plate'], ['Engineering Plate', 'Engineering Plate'], ['High Temp Plate', 'Smooth High Temp Plate'],
  ['Textured PEI Plate', 'Textured PEI Plate'], ['Textured Cool Plate', 'Textured Cool Plate'], ['Supertack Plate', 'Cool Plate (SuperTack)']];
const bedLabel = v => BED_TYPES.find(b => b[0] === v)?.[1] || v || '';
const SEQ = [['', 'Same as Global Print Sequence'], ['by layer', 'By Layer'], ['by object', 'By Object']];   // PlateSettingsDialog.cpp:445-447, 656-666
const SPIRAL = [['', 'Same as Global'], ['1', 'Enable'], ['0', 'Disable']];                                // :456-458
const FIL_SEQ = [['auto', 'Auto'], ['custom', 'Customize']];                                              // :467-468, :213-214
// Turning spiral vase on for a plate also sets these on its objects (PartPlate.cpp set_vase_mode_related_object_config).
const VASE = {wall_loops: '1', top_shell_layers: '0', sparse_infill_density: '0%', enable_support: '0', enforce_support_layers: '0',
  detect_thin_wall: '0', timelapse_type: '0', overhang_reverse: '0'};
const SPIRAL_ASK = 'Spiral mode only works when wall loops is 1, support is disabled, clumping detection by probing is disabled, top shell layers is 0, sparse infill density is 0 and timelapse type is traditional.';
const SPIRAL_I3 = ' But machines with I3 structure will not generate timelapse videos.';
const SPIRAL_YESNO = 'Change these settings automatically?\nYes - Change these settings and enable spiral/vase mode automatically\nNo  - Cancel enabling spiral mode';
export const CALI_REGION = [18, 0, 240, 15];   // "new extrusion & hand-eye calibration region" (PartPlate.cpp:7896)
const GAP = 5;          // the twin's auto spacing (orca-slice.mjs arrange)
const MAX_QTY = 60;     // the twin's copies per plate (orca-slice.mjs)
const POS_MAX = 9999.99;   // GizmoObjectManipulation.cpp:45
const SLICER_NEXT = 'The cloud slicer uses a change here after its next update.';   // same note as kit 1 (orca-settings.mjs)
const OUTSIDE = 'An object is laid over the plate boundaries.';   // GLCanvas3D.cpp:12526 (EWarning::ObjectOutside)
const OVERLAP = 'Two planned copies touch or overlap.';             // the cloud slicer's own check (slice_job.py plan_layout)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const round2 = n => Math.round(n * 100) / 100;
const fmt = n => (Math.round(n * 100) / 100).toFixed(2);

// ---------- layout math (pure; tests/unit-prepare.mjs) ----------
const boxOf = ([cx, cy], [w, d]) => [cx - w / 2, cy - d / 2, cx + w / 2, cy + d / 2];
const touches = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];   // the slicer's test: shared edges are fine
// Grid like orca-slice.mjs arrange(), centered in an area [x0, y0, x1, y1].
function gridIn(area, [w, d], qty, gap) {
  const aw = area[2] - area[0], ad = area[3] - area[1];
  if (!(w > 0 && d > 0) || w > aw || d > ad) return {max: 0, fits: false, centers: []};
  const cols = Math.floor((aw + gap) / (w + gap)), rows = Math.floor((ad + gap) / (d + gap));
  const max = cols * rows, n = Math.max(1, Math.min(qty, max));
  let useCols = Math.min(cols, Math.max(1, Math.round(Math.sqrt(n * (d + gap) / (w + gap)))));
  if (Math.ceil(n / useCols) > rows) useCols = Math.ceil(n / rows);
  const useRows = Math.ceil(n / useCols);
  const x0 = area[0] + (aw - (useCols * w + (useCols - 1) * gap)) / 2 + w / 2, y0 = area[1] + (ad - (useRows * d + (useRows - 1) * gap)) / 2 + d / 2;
  const centers = [];
  for (let i = 0; i < n; i++) centers.push([x0 + (i % useCols) * (w + gap), y0 + Math.floor(i / useCols) * (d + gap)]);
  return {max, fits: qty <= max, centers};
}
// The twin's Arrange: spacing 0 = auto (the twin's 5 mm); avoid = a region copies stay out of (calibration region).
export function arrangeGrid(bed, size, qty, gap = GAP, avoid = null) {
  const r = gridIn([0, 0, bed[0], bed[1]], size, qty, gap);
  if (!avoid || !r.centers.some(c => touches(boxOf(c, size), avoid))) return r;
  return gridIn([0, Math.min(bed[1], avoid[3] + gap), bed[0], bed[1]], size, qty, gap);   // behind the region
}
// What the cloud slicer checks before it uses the twin's layout (slice_job.py plan_layout): every copy inside the printable
// rectangle (0.01 mm slack) and no two copies overlapping. Returns {outside: [i], overlap: [i]} for the copies given.
export function checkLayout(bed, size, centers) {
  const outside = [], overlap = new Set(), boxes = centers.map((c, i) => boxOf(c, typeof size === 'function' ? size(i) : size));   // size(i): per copy (kit 2B)
  boxes.forEach((b, i) => {
    if (b[0] < -0.01 || b[1] < -0.01 || b[2] > bed[0] + 0.01 || b[3] > bed[1] + 0.01) outside.push(i);
    for (let j = 0; j < i; j++) if (touches(b, boxes[j])) { overlap.add(i); overlap.add(j); }
  });
  return {outside, overlap: [...overlap]};
}
// A free spot for one more copy: inside the plate, `gap` clear of the others, nearest to `near` (OrcaSlicer: "find an empty
// cell to put the copied object", Plater.cpp). Centers land on whole millimeters. Null when the plate is full.
export function freeSpot(bed, [w, d], taken, gap = GAP, near = null, avoid = null, sizes = null) {   // sizes: each taken copy's [w, d] (kit 2B)
  if (w > bed[0] || d > bed[1]) return null;
  const x0 = Math.ceil(w / 2), x1 = Math.floor(bed[0] - w / 2), y0 = Math.ceil(d / 2), y1 = Math.floor(bed[1] - d / 2);
  if (x0 > x1 || y0 > y1) return null;
  const nx = Math.min(x1, Math.max(x0, Math.round(near ? near[0] : bed[0] / 2))), ny = Math.min(y1, Math.max(y0, Math.round(near ? near[1] : bed[1] / 2)));
  const grown = taken.map((c, j) => boxOf(c, [(sizes?.[j]?.[0] ?? w) + 2 * gap, (sizes?.[j]?.[1] ?? d) + 2 * gap]));
  const ok = (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const me = [x - w / 2, y - d / 2, x + w / 2, y + d / 2];
    return !(avoid && touches(me, avoid)) && !grown.some(g => touches(me, g));
  };
  // Square rings around `near`, 1 mm apart; stop once no ring can hold a closer spot than the best found.
  let best = null, bd = Infinity;
  const R = Math.max(nx - x0, x1 - nx, ny - y0, y1 - ny);
  for (let r = 0; r <= R && r * r < bd; r++) {
    for (let i = -r; i <= r; i++) for (const [x, y] of r ? [[nx + i, ny - r], [nx + i, ny + r], [nx - r, ny + i], [nx + r, ny + i]] : [[nx, ny]]) {
      const dd = (x - nx) ** 2 + (y - ny) ** 2;
      if (dd < bd && ok(x, y)) { best = [x, y]; bd = dd; }
    }
  }
  return best;
}

const ICON = {
  plate: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2" y="5" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 8h1M8 8h1M11 8h1M14 8h1M6.5 10.5h1M9.5 10.5h1M12.5 10.5h1M5 13h1M8 13h1M11 13h1M14 13h1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>',
  arrange: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="2.5" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="11.5" y="2.5" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="2.5" y="11.5" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="11.5" y="11.5" width="6" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  caret: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  plateSet: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h8M15 5h2M3 10h3M10 10h7M3 15h9M16 15h1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="13" cy="5" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="8" cy="10" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="14" cy="15" r="2" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  list: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5h10M7 10h10M7 15h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="3.5" cy="5" r="1.3" fill="currentColor"/><circle cx="3.5" cy="10" r="1.3" fill="currentColor"/><circle cx="3.5" cy="15" r="1.3" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6.5 9V6.5a3.5 3.5 0 017 0V9" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  unlock: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="9" width="12" height="8.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6.5 9V6.5a3.5 3.5 0 016.6-1.6" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
  more: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4.5" cy="10" r="1.7" fill="currentColor"/><circle cx="10" cy="10" r="1.7" fill="currentColor"/><circle cx="15.5" cy="10" r="1.7" fill="currentColor"/></svg>',
  print: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M6.5 10.2l2.4 2.4 4.6-4.8" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  noprint: '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5.2 14.8l9.6-9.6" stroke="currentColor" stroke-width="1.7"/></svg>',
};

// OrcaSlicer's object right-click menu for FFF printers, in order (GUI_Factories.cpp:1761-1811, 2138-2153). a = what the twin
// does; soon = listed as OrcaSlicer has it, not in the twin yet. [label, [...]] = a submenu.
const S = {soon: true};
const ADD_SUB = [['Load...', S], ['Cube', S], ['Cylinder', S], ['Sphere', S], ['Cone', S], ['Disc', S], ['Torus', S], ['Text', S], ['SVG', S]];
export const OBJECT_MENU = [
  ['Clone', {a: 'clone', k: 'Ctrl+K'}],
  ['Instances', [
    ['Add instance', {a: 'add', k: '+', d: 'Add one more instance of the selected object'}],
    ['Remove instance', {a: 'remove', k: '-', d: 'Remove one instance of the selected object'}],
    ['Set number of instances…', {a: 'setNum', d: 'Change the number of instances of the selected object'}],
    ['Fill bed with instances…', {a: 'fill', d: 'Fill the remaining area of bed with instances of the selected object'}],
    ['Set as Individual Objects', S],
  ]],
  ['Center', {a: 'center'}],
  ['Drop', {a: 'drop', d: 'Move the selection along Z so that its lowest point touches the bed.'}],
  // Kit 2B (orca-transform.mjs): GUI_Factories.cpp:1367-1392 ("Mirror:" is a disabled heading; separators at 1384, 1386), 1204-1209, 1296-1352
  // (each unit item shows only when it can be used).
  ['Transform', [['Mirror:', {head: true}], ['Along X Axis', {a: 'mirrorX', d: 'Mirror along the X axis'}], ['Along Y Axis', {a: 'mirrorY', d: 'Mirror along the Y axis'}],
    ['Along Z Axis', {a: 'mirrorZ', d: 'Mirror along the Z axis'}], ['', {sep: true}], ['Scale to build volume', {a: 'fitVolume', d: 'Scale an object to fit the build volume'}], ['', {sep: true}],
    ['Convert from Inches', {a: 'fromInch', d: 'Convert from Inches'}], ['Restore to Inch', {a: 'toInch', d: 'Restore to Inch'}],
    ['Convert from Meters', {a: 'fromMeter', d: 'Convert from Meters'}], ['Restore to Meter', {a: 'toMeter', d: 'Restore to Meter'}]]],
  ['Align/Distribute', [['Distribute left-right (X)', S], ['Distribute front-back (Y)', S], ['Distribute top-bottom (Z)', S],
    ['Align left (-X)', S], ['Align left-right center (X)', S], ['Align right (+X)', S], ['Align front (-Y)', S], ['Align front-back center (Y)', S],
    ['Align back (+Y)', S], ['Align bottom (-Z)', S], ['Align top-bottom center (Z)', S], ['Align top (+Z)', S]]],
  ['Modify', [['Split: To Objects', S], ['Split: To Parts', S], ['Mesh boolean', S], ['Simplify Model', S], ['Subdivision mesh (Lost color)', S], ['Fix Model', S]]],
  ['Delete', {a: 'delete', d: 'Delete the selected object'}],
  ['Add Part', ADD_SUB], ['Add Negative Part', ADD_SUB], ['Add Modifier', ADD_SUB], ['Add Support Blocker', ADD_SUB],
  ['Add Support Enforcer', ADD_SUB], ['Add Precise Seam', ADD_SUB], ['Height Range Modifier', {a: 'ranges'}],
  ['Change Filament', [['Default', S], ['Filament 1', S]]],
  ['Flush Options', [["Flush into objects' infill", S], ['Flush into this object', S], ["Flush into objects' support", S]]],
  ['Printable', {a: 'printable', k: 'V', check: true}],
  ['Auto Drop', {a: 'autodrop', check: true, d: 'Automatically drops the selected object to the build plate.'}],
  ['Edit Process Settings', {a: 'editProc'}], ['Copy Process Settings', {a: 'copyProc'}], ['Paste Process Settings', {a: 'pasteProc'}], ['Edit in Parameter Table', S],
  ['More', [['Reload from disk', S], ['Replace 3D file…', S], ['Replace all with 3D files…', S], ['Export as one STL…', S], ['Export as one DRC…', S]]],
];
const HANDY = ['Orca Cube', 'OrcaSliced Combo', 'Orca Badge', 'Orca Tolerance Test', '3DBenchy', 'Cali Cat', 'Autodesk FDM Test', 'Voron Cube', 'Stanford Bunny', 'Orca String Hell'];
// The plate's right-click menu (GUI_Factories.cpp:1974-2101, plate items :2347-2353).
export const PLATE_MENU = [
  ['Select All', {a: 'selectAll', d: 'Select all objects on the current plate'}],
  ['Select All Plates', {a: 'selectAllPlates', d: 'Select all objects on all plates'}],   // kit 2C: on with 2 or more plates (:1988-1993)
  ['', {sep: true}],   // kit 2C: OrcaSlicer's separators (GUI_Factories.cpp:1995, 2006, 2048, 2069, 2074, 2086, 2097; Delete Plate :2786)
  ['Delete All', {a: 'deleteAll', d: 'Delete all objects on the current plate'}],
  ['', {sep: true}],
  ['Arrange', {a: 'arrange', d: 'Arrange current plate'}],
  ['Auto Rotate', {a: 'orient', d: 'Auto rotate current plate'}],   // kit 2B: plater()->orient() (GUI_Factories.cpp:2022-2027)
  ['Order By', [['Name', S], ['Filament', S], ['Height', S], ['Size', S], ['', {sep: true}], ['All Plates', S]]],
  ['Modify', [['Fix All', S], ['Fix All Plates', S]]],
  ['', {sep: true}],
  ['Edit Plate Name', {a: 'plateName'}],
  ['Lock', {a: 'lock'}],
  ['', {sep: true}],
  ['Delete Plate', {a: 'deletePlate', d: 'Remove the selected plate'}],   // kit 2C: on with 2 or more plates (Plater::can_delete_plate)
  ['', {sep: true}],
  ['Add Primitive', ADD_SUB.slice(1)],
  ['Add Handy models', HANDY.map(n => [n, S])],
  ['Add Models', S],
  ['', {sep: true}],
  ['Reload All', {...S, d: 'Reload all from disk'}],
  ['', {sep: true}],
  ['Replace all with 3D files…', S],
];

// opts: {host (#orcaSlice), settingsUi, getPrinter(), getType(), getModel(), getQty(), getBackend(), setQty(n), deleteModel(),
//        refresh() (orca-slice update()), redraw()}
export function createPrepare(opts) {
  const per = new Map();   // printer id -> plate state (kept with Prepare's snapshot)
  const machine = new Map();   // twin type key -> {lidar, i3, multiBed} from the printer preset (kit 1's settings data)
  let ar = loadArrange(), doctrineBed = 'Textured PEI Plate';
  loadCatalog().then(c => { if (c?.doctrine?.bedType) { doctrineBed = c.doctrine.bedType; paintBar(); } }).catch(() => {});
  let box = null, canvas = null, bar = null, chip = null, tools = null, warn = null, mover = null, toastEl = null, sheet = null, dlg = null;
  let last = null;   // the last plan this module made: {all, size, bed, ...}
  let drag = null, raf = 0, mode = 'row', reserved = 0;

  const printerId = () => opts.getPrinter()?.id || '';
  function state(id = printerId()) {
    if (!per.has(id)) per.set(id, fresh());
    return per.get(id);
  }
  function fresh() {
    return {key: null, manual: null, printable: [], sel: null, objName: '', bed: null, deleted: false,
      plate: {name: '', bed: '', seq: '', spiral: '', first: 'auto', other: 'auto', locked: false}};
  }
  function loadArrange() {
    const d = {spacing: 0, rotate: false, multi: true, avoid: true, alignY: false};
    try { return {...d, ...JSON.parse(localStorage.getItem('orcaArrange') || '{}')}; } catch { return d; }
  }
  function saveArrange() { try { localStorage.setItem('orcaArrange', JSON.stringify(ar)); } catch { /* private mode */ } }
  const type = () => opts.getType();
  const xf = () => opts.xf?.() || null;   // kit 2B: OrcaSlicer's transform tools (orca-transform.mjs)
  const pl = () => opts.pl?.() || null;   // kit 2C: OrcaSlicer's plates (orca-plates.mjs)
  const isBambu = () => /bambu/i.test(opts.getPrinter()?.manufacturer || '') || /^Bambu/i.test(type()?.label || '');
  const info = () => machine.get(type()?.key) || {lidar: false, i3: false, multiBed: false};
  // The printer preset says whether it has a first-layer scan (lidar), an i3 frame and several plate types (kit 1's data).
  function loadMachine() {
    const t = type(); if (!t || machine.has(t.key) || !opts.settingsUi?.resolve) return;
    machine.set(t.key, {lidar: false, i3: false, multiBed: false, loading: true});
    opts.settingsUi.resolve('printer').then(r => {
      const b = r?.base || {}, on = v => ['1', 'true', true].includes(Array.isArray(v) ? v[0] : v);
      machine.set(t.key, {lidar: on(b.scan_first_layer), i3: (Array.isArray(b.printer_structure) ? b.printer_structure[0] : b.printer_structure) === 'i3', multiBed: on(b.support_multi_bed_types)});
      paintBar(); if (sheet?.dataset.kind === 'arrange') renderSheet();
    }).catch(() => machine.set(t.key, {lidar: false, i3: false, multiBed: false}));
  }
  const showsBed = () => isBambu() || info().multiBed;   // Plater.cpp:3908, PlateSettingsDialog.cpp:434-436
  const avoidRegion = () => (isBambu() && info().lidar && ar.avoid ? CALI_REGION : null);
  const globalSeq = () => opts.settingsUi?.state?.()?.ov?.process?.print_sequence || 'by layer';
  // ArrangeJob.cpp:1083-1085: a plate whose print sequence differs from the global one arranges with auto spacing.
  const gap = () => { const s = state(); return ar.spacing > 0 && !(s.plate.seq && s.plate.seq !== globalSeq()) ? ar.spacing : GAP; };
  const globalBed = (s = state()) => s.bed || doctrineBed;
  const plateBed = (s = state()) => s.plate.bed || globalBed(s);
  const plateChanged = (s = state()) => !!(s.plate.bed || s.plate.seq || s.plate.spiral || s.plate.first !== 'auto' || s.plate.other !== 'auto');
  const modelKey = (m, size) => m ? `${m.id}:${m.id === 'file' ? m.name : ''}:${size ? size[0] + 'x' + size[1] : '?'}` : null;

  // ---------- the plan (called from orca-slice.mjs update()) ----------
  function plan({type: t, size, qty, model}) {
    loadMachine();
    const s = state(), key = modelKey(model, size);
    if (model) s.deleted = false;
    if (s.key !== key) { s.key = key; s.manual = null; s.printable = []; s.sel = null; }
    const bed = t.bed, wd = [size[0], size[1]], g = gap(), avoid = avoidRegion();
    // Kit 2B: each copy's own footprint once turned or scaled (orca-transform.mjs); the twin's grid uses the largest.
    const fp = i => xf()?.copySize(i, wd) || wd, sizes = [...Array(qty).keys()].map(fp);
    const gw = sizes.reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1])], [0, 0]);
    const auto = arrangeGrid(bed, gw, qty, g, avoid);
    let all, fits = auto.fits, max = auto.max;
    if (s.manual) {
      if (s.manual.length > qty) s.manual.length = qty;
      while (s.manual.length < qty) {   // new copies go to free spots; the copies placed by hand stay where they are
        const spot = freeSpot(bed, fp(s.manual.length), s.manual, g, s.manual.at(-1) || null, avoid, s.manual.map((_, j) => fp(j)));
        if (!spot) break;
        s.manual.push(spot);
      }
      all = s.manual.map(c => [...c]);
      fits = all.length >= qty;
      max = Math.max(all.length, auto.max);
    } else all = auto.centers;
    s.printable.length = Math.min(s.printable.length, qty);
    const printable = all.map((_, i) => s.printable[i] !== false);
    const pc = all.filter((_, i) => printable[i]), idx = all.map((_, i) => i).filter(i => printable[i]);
    const chk = checkLayout(bed, j => sizes[idx[j]] || gw, pc);
    const bad = new Set([...chk.outside, ...chk.overlap].map(j => idx[j]));
    let msg = '', short = '', mmsg = '';
    if (s.manual && all.length < qty) { msg = 'There is no free spot for another copy. Tap Arrange to lay the plate out again.'; short = 'No free spot: tap Arrange'; }
    else if (all.length && !pc.length) { msg = 'Nothing to slice: every copy is set to not printable.'; short = 'Nothing printable'; }
    else if (chk.outside.length) { msg = OUTSIDE; short = 'Laid over the plate edge'; }
    else if (chk.overlap.length) { msg = OVERLAP + ' Move one, or tap Arrange.'; short = 'Copies overlap'; mmsg = 'Copies touch or overlap: move one, or tap Arrange.'; }
    if (s.sel != null && s.sel !== 'all' && s.sel >= all.length && !(s.sel < qty && xf()?.keeps())) s.sel = null;   // kit 2B: kept for Rotate / Scale
    last = {mine: true, bed, size: gw, sizes, wd, all, printable, bad, manual: !!s.manual};
    return {mine: true, max, fits: fits && !msg, centers: pc, count: pc.length, all, msg, mmsg: mmsg || msg, short, manual: !!s.manual};
  }

  // ---------- the plate drawing (called from orca-slice.mjs drawPlate()) ----------
  // Where the plate goes in the plate box: OrcaSlicer's spot (today's size) with the plate icons in a row on top when the box
  // has height to spare, or beside the plate (OrcaSlicer's own place for them) when it has width to spare.
  function place(boxEl, bed) {
    ensure(boxEl);
    // While Move is open its panel covers the foot of the plate box: the plate drawing shrinks to stay above it.
    // A red note about the copies sits at the foot of the plate box too: the plate and its icons stay above it.
    // While a copy is being dragged the plate keeps its size, so it does not change under the finger.
    if (!drag?.moved) {
      const bb = boxEl.getBoundingClientRect().bottom, p = opts.getPlan?.();
      if (p?.mine && p.msg) showWarn(p); else hideWarn();   // with Move open the note is in its panel
      const cover = mover && !mover.hidden ? Math.max(0, bb - mover.getBoundingClientRect().top) : 0;
      lift();
      const note = warn.hidden ? 0 : Math.max(0, bb - warn.getBoundingClientRect().top + 4);
      reserved = Math.round(Math.max(cover, note));
    }
    const W = boxEl.clientWidth, H = boxEl.clientHeight - reserved;
    const fit = (bw, bh) => { const k = Math.min(Math.max(80, bw) / bed[0], Math.max(40, bh) / bed[1]); return [Math.round(bed[0] * k), Math.round(bed[1] * k)]; };
    const [w0, h0] = fit(W - 20, H - 30);
    const on = !!type();
    bar.hidden = !on;
    if (!on) return {w: w0, h: h0, left: Math.round((W - w0) / 2), top: Math.round(24 + (H - 30 - h0) / 2)};
    // Row: the tools over the plate. Side: the plate type left of the plate (68 px) and the icon column right of it (54 px);
    // the plate stays centered when there is room and moves over a little when there is not.
    // The layout that leaves the bigger plate drawing wins.
    // Kit 2C: the plate's own icons (name, front, remove) sit left of the plate when the drawing leaves 112 px there; else
    // they get a row of their own, which costs the drawing 36 px (too much when a Move or Rotate panel is open on a small phone)
    const PIC = pl()?.rowH || 0, picRow = PIC > 0 && (W - fit(W - 20, H - 30 - 40)[0]) / 2 < 112;
    boxEl.dataset.oplIcons = picRow ? 'row' : 'beside';
    const ROW = 40 + (picRow ? PIC : 0), SL = 68, SR = 54, nTools = 6, colH = n => n * 34 - 4;   // kit 2B: + Auto orient
    const [w1, h1] = fit(W - 20, H - 30 - ROW), [w2, h2] = fit(Math.min(W - 20, W - SL - SR), H - 30);
    mode = h2 > h1 + 2 && colH(nTools - 1) <= h2 - 8 ? 'side' : 'row';
    boxEl.dataset.opr = mode;
    let w, h, left, top;
    if (mode === 'row') { [w, h] = [w1, h1]; left = Math.round((W - w) / 2); top = Math.round(24 + ROW + (Math.max(40, H - 30 - ROW) - h) / 2); }
    else { [w, h] = [w2, h2]; left = Math.round(Math.max(SL, Math.min((W - w) / 2, W - SR - w))); top = Math.round(24 + (Math.max(40, H - 30) - h) / 2); }
    const gutter = left;
    // Positions: row = across the top; side = plate type left of the plate, the icon column right of it (PartPlate.cpp:1772-1790).
    const lockEl = tools.querySelector('[data-opr=lock]');
    if (mode === 'row') {
      chip.style.cssText = 'left:8px;top:28px'; tools.style.cssText = 'right:8px;top:28px';
      lockEl.hidden = false;
      const room = () => W - 16 - tools.offsetWidth - 8;
      if (!chip.hidden && room() < 112) lockEl.hidden = true;   // the Lock icon shows when the plate type still has room
      chip.style.maxWidth = Math.max(60, room()) + 'px';
    } else {
      const t0 = Math.max(top, 30);
      lockEl.hidden = colH(nTools) > top + h - t0;
      chip.style.cssText = `left:${Math.max(4, left - Math.min(gutter - 8, 72) - 4)}px;top:${t0}px;width:${Math.min(gutter - 8, 72)}px`;
      tools.style.cssText = `left:${left + w + 6}px;top:${t0}px`;
    }
    return {w, h, left, top};
  }
  function geom() {
    if (!canvas || !last?.mine) return null;
    const s = canvas.clientWidth / last.bed[0];
    return {s, H: canvas.clientHeight};
  }
  function draw(c, {bed, s, dpr, size, plan: p}) {
    paintBar();
    if (!p?.mine || !last?.mine || !size) { hideWarn(); delete c.canvas.dataset.copies; return false; }
    const st = state(), H = c.canvas.height, avoid = avoidRegion();
    if (avoid) {   // the calibration region copies stay out of
      c.fillStyle = '#f5a62322'; c.fillRect(avoid[0] * s, H - avoid[3] * s, (avoid[2] - avoid[0]) * s, (avoid[3] - avoid[1]) * s);
    }
    const many = last.all.length > 1;
    last.all.forEach(([cx, cy], i) => {
      const [w, d] = last.sizes?.[i] || last.size;   // kit 2B: each copy's own footprint
      const x = (cx - w / 2) * s, y = H - (cy + d / 2) * s, ww = w * s, hh = d * s;
      const sel = st.sel === 'all' || st.sel === i, off = !last.printable[i], bad = last.bad.has(i) || (!p.fits && !p.msg);
      c.setLineDash(off ? [4 * dpr, 3 * dpr] : []);
      c.fillStyle = bad ? '#b4232a30' : off ? '#9aa3a52a' : sel ? '#f5a62340' : '#00968838';
      c.strokeStyle = bad ? '#b4232a' : off ? '#8a9294' : sel ? '#e08600' : '#009688';
      c.lineWidth = (sel ? 3 : 2) * dpr;
      c.beginPath(); c.roundRect ? c.roundRect(x, y, ww, hh, 4 * dpr) : c.rect(x, y, ww, hh); c.fill(); c.stroke();
      xf()?.drawCopy(c, i, {s, H, dpr, cx, cy, sel, bad, off});   // kit 2B: a turned copy's outline
      if (many && Math.min(ww, hh) >= 16 * dpr) {
        c.setLineDash([]); c.fillStyle = bad ? '#8f1c22' : off ? '#5f6b6c' : sel ? '#8a4b00' : '#00695c';
        c.font = `600 ${12 * dpr}px system-ui,sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(String(i + 1), x + ww / 2, y + hh / 2);
      }
    });
    c.setLineDash([]);
    // What the drawing shows, for screen readers (and the browser tests): each copy's center in mm.
    c.canvas.dataset.copies = JSON.stringify(last.all.map(([x, y]) => [round2(x), round2(y)]));
    c.canvas.dataset.sizes = JSON.stringify(last.sizes || []);   // kit 2B: each copy's footprint in mm (turned or scaled)
    c.canvas.setAttribute('aria-label', `Plate ${pl()?.number() || 1}: ${last.all.length} ${last.all.length === 1 ? 'copy' : 'copies'}${last.manual ? ', placed by hand' : ''}${p.msg ? '. ' + p.msg : ''}`);
    if (p.msg) showWarn(p); else hideWarn();
    if (mover && !mover.hidden) fillMover();
    return true;
  }

  // ---------- the plate bar ----------
  function ensure(boxEl) {
    if (bar && box === boxEl && bar.isConnected) return;
    box = boxEl; canvas = box.querySelector('canvas');
    bar = document.createElement('div'); bar.className = 'opr-bar';
    bar.innerHTML = `<label class="opr-bed" title="Plate types supported by the printer">${ICON.plate}<span class="opr-bedname"></span>${ICON.caret}
        <select data-opr-bed aria-label="Plate type">${BED_TYPES.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>
      <div class="opr-tools" role="toolbar" aria-label="Plate 1">
        <button type="button" data-opr="orient" title="Auto orient objects on current plate" aria-label="Auto orient objects on current plate" aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6" y="7" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 9A7 7 0 0 1 15.6 4.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M16.4 1.6l-.6 3.4-3.3-.8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
        <span class="opr-split"><button type="button" data-opr="arrange" title="Arrange objects on current plate" aria-label="Arrange objects on current plate">${ICON.arrange}</button><button type="button" data-opr="arrangeOpts" class="opr-dd" title="Arrange options" aria-label="Arrange options">${ICON.caret}</button></span>
        <button type="button" data-opr="lock" title="Lock current plate" aria-label="Lock current plate" aria-pressed="false">${ICON.unlock}</button>
        <button type="button" data-opr="plate" title="Customize current plate" aria-label="Customize current plate">${ICON.plateSet}</button>
        <button type="button" data-opr="objects" class="opr-objs" title="Objects" aria-label="Objects">${ICON.list}<b>0</b></button>
      </div>`;
    chip = bar.querySelector('.opr-bed'); tools = bar.querySelector('.opr-tools');
    // The two groups are placed on their own (row or side); the wrapper only holds them.
    chip.classList.add('opr-abs'); tools.classList.add('opr-abs');
    box.append(bar);
    warn = document.createElement('div'); warn.className = 'opr-warn'; warn.setAttribute('role', 'alert'); warn.hidden = true; box.append(warn);
    toastEl = document.createElement('div'); toastEl.className = 'opr-toast'; toastEl.setAttribute('role', 'status'); toastEl.hidden = true; box.append(toastEl);
    bar.addEventListener('click', e => { e.stopPropagation(); onBar(e); });
    bar.querySelector('[data-opr-bed]').addEventListener('change', e => {
      e.stopPropagation(); const s = state(); s.bed = e.target.value === doctrineBed && !s.bed ? null : e.target.value; s.bedSet = true;
      paintBar(); changed();
    });
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    mover = document.createElement('div'); mover.className = 'opr-move'; mover.hidden = true; mover.setAttribute('role', 'dialog'); mover.setAttribute('aria-label', 'Move');
    mover.innerHTML = `<div class="opr-mnote" role="alert" hidden></div><div class="opr-mrow"><b>Move</b><span class="opr-pos">Position</span>
        <label><i>X</i><input data-mv="x" inputmode="decimal" autocomplete="off" aria-label="Position X in mm"></label>
        <label><i>Y</i><input data-mv="y" inputmode="decimal" autocomplete="off" aria-label="Position Y in mm"></label><i class="opr-mm">mm</i></div>
      <div class="opr-mrow">
        <button type="button" data-nudge="-10,0" aria-label="Move selection 10mm in negative X direction" title="Move selection 10mm in negative X direction">◀</button>
        <button type="button" data-nudge="10,0" aria-label="Move selection 10mm in positive X direction" title="Move selection 10mm in positive X direction">▶</button>
        <button type="button" data-nudge="0,10" aria-label="Move selection 10mm in positive Y direction" title="Move selection 10mm in positive Y direction">▲</button>
        <button type="button" data-nudge="0,-10" aria-label="Move selection 10mm in negative Y direction" title="Move selection 10mm in negative Y direction">▼</button>
        <span class="opr-what"></span>
        <button type="button" class="opr-mbtn" data-mdrop title="Move the selection along Z so that its lowest point touches the bed.">Drop</button>
        <button type="button" class="opr-mbtn opr-go" data-mdone>Done</button></div>`;
    pane().append(mover);
    mover.addEventListener('click', e => { e.stopPropagation(); onMover(e); });
    xf()?.mount(mover, {done: () => { state().sel = null; hideMover(); opts.redraw(); }, relayout: () => { lift(); opts.redraw(); }, toast: m => toast(m), sel: () => selectedIdx()});
    mover.addEventListener('change', e => { e.stopPropagation(); onMoverInput(e); });
    mover.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-mv]')) e.target.blur(); });
  }
  const pane = () => box?.closest('.os-pane') || opts.host;
  function paintBar() {
    if (!bar) return;
    const s = state(), t = type(), q = opts.getModel() ? opts.getQty() : 0, layout = !!opts.getModel()?.layout;
    const sel = bar.querySelector('[data-opr-bed]');
    sel.value = globalBed(s); bar.querySelector('.opr-bedname').textContent = bedLabel(globalBed(s));
    chip.hidden = !showsBed(); chip.title = `Plate type: ${bedLabel(globalBed(s))}`;
    bar.querySelector('.opr-objs b').textContent = layout ? 1 : q;
    bar.querySelector('[data-opr=objects]').setAttribute('aria-label', `Objects: ${opts.getModel() ? 1 : 0} object${layout || q === 1 ? '' : `, ${q} instances`}`);
    const lk = bar.querySelector('[data-opr=lock]');
    lk.setAttribute('aria-pressed', String(s.plate.locked)); lk.innerHTML = s.plate.locked ? ICON.lock : ICON.unlock;
    lk.title = s.plate.locked ? 'Unlock current plate' : 'Lock current plate'; lk.setAttribute('aria-label', lk.title);
    bar.querySelector('[data-opr=plate]').classList.toggle('changed', plateChanged(s));
    bar.querySelector('[data-opr=arrange]').disabled = !t || !opts.getModel();
    xf()?.paintOrient(bar.querySelector('[data-opr=orient]'));
  }
  function onBar(e) {
    const b = e.target.closest('button[data-opr]'); if (!b) return;
    const k = b.dataset.opr;
    if (k === 'orient') return void xf()?.orient(toast);   // kit 2B (orca-transform.mjs)
    if (k === 'arrange') return doArrange();
    if (k === 'arrangeOpts') return openSheet('arrange');
    if (k === 'lock') { const s = state(); s.plate.locked = !s.plate.locked; paintBar(); toast(s.plate.locked ? 'Plate locked: Arrange leaves it as it is.' : 'Plate unlocked.'); return changed(); }
    if (k === 'plate') return openSheet('plate');
    if (k === 'objects') return openSheet('objects');
  }
  function changed() { opts.refresh(); }
  function toast(msg) {
    if (!toastEl) return; toastEl.textContent = msg; toastEl.hidden = !msg;
    clearTimeout(toast.t); if (msg) toast.t = setTimeout(() => { toastEl.hidden = true; }, 3200);
  }
  // The red note about copies: over the foot of the plate, or on the Move panel's first line while Move is open.
  function showWarn(p) {
    const inMove = !!mover && !mover.hidden, mn = mover?.querySelector('.opr-mnote');
    if (warn) { warn.textContent = p.msg; warn.hidden = inMove; }
    if (mn) { mn.textContent = p.mmsg || p.msg; mn.title = p.msg; mn.hidden = !inMove; }
  }
  function hideWarn() { if (warn) warn.hidden = true; const mn = mover?.querySelector('.opr-mnote'); if (mn) mn.hidden = true; }

  // ---------- doing things ----------
  const busyModel = () => {
    const m = opts.getModel();
    if (!m) { toast('Pick a model first.'); return true; }
    if (m.layout) { toast('A 3MF project keeps the layout saved in it.'); return true; }
    if (!last?.mine) { toast('The model\'s size is unknown, so the slicer arranges it.'); return true; }
    return false;
  };
  function doArrange() {
    if (busyModel()) return;
    const s = state();
    if (s.plate.locked) { toast('This plate is locked: Arrange leaves it as it is.'); return; }
    s.manual = null; changed();
    toast(ar.rotate ? 'Arranged. The cloud OrcaSlicer arranges this plate again when it slices and may turn copies (Auto rotate is on).' : 'Arranged.');
  }
  // Copies by hand: the current spots become the plate's own (they stay put through quantity changes and restarts).
  function materialize() { const s = state(); if (!s.manual) s.manual = (last?.all || []).map(c => [...c]); return s.manual; }
  function setQty(n) {
    n = Math.round(n);
    if (n > MAX_QTY) { toast(`The twin puts up to ${MAX_QTY} copies on one plate.`); n = MAX_QTY; }
    if (n < 1) return deleteModel();
    opts.setQty(n);
  }
  function deleteModel() {
    const s = state(); s.manual = null; s.printable = []; s.sel = null; s.objName = ''; s.deleted = true;
    hideMover(); opts.deleteModel();
  }
  function selectedIdx() { const s = state(); return s.sel === 'all' || s.sel == null ? null : s.sel; }
  function center(which) {
    if (busyModel()) return;
    const m = materialize(), bed = last.bed;
    const idx = which == null ? m.map((_, i) => i) : [which];
    const sz = i => last.sizes?.[i] || last.size;
    const xs = idx.flatMap(i => [m[i][0] - sz(i)[0] / 2, m[i][0] + sz(i)[0] / 2]), ys = idx.flatMap(i => [m[i][1] - sz(i)[1] / 2, m[i][1] + sz(i)[1] / 2]);
    const dx = bed[0] / 2 - (Math.min(...xs) + Math.max(...xs)) / 2, dy = bed[1] / 2 - (Math.min(...ys) + Math.max(...ys)) / 2;
    for (const i of idx) m[i] = [round2(m[i][0] + dx), round2(m[i][1] + dy)];
    changed();
  }
  function fill() {
    if (busyModel()) return;
    const s = state();
    if (!s.manual) { const t = type(), mx = arrangeGrid(t.bed, last.size, MAX_QTY * 10, gap(), avoidRegion()).max; return setQty(Math.max(1, mx)); }
    let n = s.manual.length;
    const fp = j => xf()?.copySize(j, last.wd) || last.wd;
    for (; n < MAX_QTY; n++) { const spot = freeSpot(last.bed, fp(n), s.manual, gap(), s.manual.at(-1), avoidRegion(), s.manual.map((_, j) => fp(j))); if (!spot) break; s.manual.push(spot); }
    if (n === s.manual.length && n === opts.getQty()) { toast('The plate is full.'); return; }
    setQty(n);
  }
  function removeCopy(i) {
    const s = state(), q = opts.getQty();
    if (q <= 1) return deleteModel();
    const m = materialize(); m.splice(i, 1); s.printable.splice(i, 1); xf()?.removed(i);
    s.sel = null; hideMover(); opts.setQty(q - 1);
  }
  function togglePrintable(which) {
    const s = state(), n = last?.all?.length || opts.getQty();
    const idx = which == null ? [...Array(n).keys()] : [which];
    const on = idx.every(i => s.printable[i] !== false);
    for (const i of idx) s.printable[i] = !on;
    changed();
  }

  // ---------- Move: select, drag (1 mm steps), Position X / Y, 10 mm nudges ----------
  function hit(px, py) {
    const g = geom(); if (!g) return -1;
    const x = px / g.s, y = (g.H - py) / g.s, tol = 6 / g.s;
    for (let i = last.all.length - 1; i >= 0; i--) {
      const [cx, cy] = last.all[i], [w, d] = last.sizes?.[i] || last.size;
      if (Math.abs(x - cx) <= w / 2 + tol && Math.abs(y - cy) <= d / 2 + tol) return i;
    }
    return -1;
  }
  function onDown(e) {
    if (!last?.mine || !opts.getModel() || opts.getModel().layout) return;
    const r = canvas.getBoundingClientRect(), i = hit(e.clientX - r.left, e.clientY - r.top);
    const s = state();
    if (i < 0) { if (s.sel != null) { s.sel = null; hideMover(); opts.redraw(); } return; }
    s.sel = i; fillMover(); opts.redraw();
    drag = {i, id: e.pointerId, x: e.clientX, y: e.clientY, c0: [...last.all[i]], moved: false};
    try { canvas.setPointerCapture(e.pointerId); } catch { /* old browsers */ }
    e.preventDefault();
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const g = geom(); if (!g) return;
    const dxp = e.clientX - drag.x, dyp = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dxp, dyp) < 4) return;
    drag.moved = true;
    const bed = last.bed;
    const nx = Math.min(bed[0], Math.max(0, Math.round(drag.c0[0] + dxp / g.s))), ny = Math.min(bed[1], Math.max(0, Math.round(drag.c0[1] - dyp / g.s)));
    const m = materialize(); m[drag.i] = [nx, ny];
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => changed());
    e.preventDefault();
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved; drag = null;
    if (moved) { cancelAnimationFrame(raf); changed(); }
    showMover();
  }
  function showMover() { if (!mover || !mover.hidden) { fillMover(); return; } mover.hidden = false; fillMover(); lift(); opts.redraw(); }
  function hideMover() { if (mover && !mover.hidden) { mover.hidden = true; xf()?.closed(); lift(); opts.redraw(); } }
  // The Move panel covers the Slice row and the foot of the plate box: notes about the plate move up above it.
  function lift() {
    if (!box) return;
    const over = mover && !mover.hidden ? Math.max(0, box.getBoundingClientRect().bottom - mover.getBoundingClientRect().top) : 0;
    box.style.setProperty('--opr-lift', Math.round(over) + 'px');
  }
  function fillMover() {
    const i = selectedIdx(), c = i == null ? null : last?.all?.[i];
    if (!c) { if (i != null && xf()?.keeps()) { mover.querySelector('.opr-what').textContent = ''; xf().fill(i); return; } if (!mover.hidden) hideMover(); return; }
    for (const inp of mover.querySelectorAll('[data-mv]')) if (document.activeElement !== inp) inp.value = fmt(c[inp.dataset.mv === 'x' ? 0 : 1]);
    mover.querySelector('.opr-what').textContent = last.all.length > 1 ? `Instance ${i + 1}` : '';
    xf()?.fill(i);
  }
  function moveTo(i, x, y) {
    const bed = last.bed, m = materialize();
    m[i] = [round2(Math.min(bed[0], Math.max(0, x))), round2(Math.min(bed[1], Math.max(0, y)))];
    changed();
  }
  function onMover(e) {
    const b = e.target.closest('button'); if (!b) return;
    const i = selectedIdx();
    if (b.dataset.mdone != null) { state().sel = null; hideMover(); opts.redraw(); return; }
    if (b.dataset.mdrop != null) { toast('Already on the bed: models in the twin always sit on the plate.'); return; }
    if (b.dataset.nudge && i != null && last?.all?.[i]) { const [dx, dy] = b.dataset.nudge.split(',').map(Number); moveTo(i, last.all[i][0] + dx, last.all[i][1] + dy); }
  }
  function onMoverInput(e) {
    const inp = e.target.closest('[data-mv]'), i = selectedIdx(); if (!inp || i == null || !last?.all?.[i]) return;
    const v = Number(String(inp.value).replace(',', '.'));
    if (!Number.isFinite(v)) { fillMover(); return; }
    const n = Math.max(-POS_MAX, Math.min(POS_MAX, v)), c = last.all[i];
    moveTo(i, inp.dataset.mv === 'x' ? n : c[0], inp.dataset.mv === 'y' ? n : c[1]);
  }

  // ---------- sheets: Objects, Plate Settings, Arrange options ----------
  let view = {kind: null, menu: null, sub: null, target: null, rename: null};
  function openSheet(kind, target = null) {
    if (!bar) return;
    hideMover();
    if (!sheet) {
      sheet = document.createElement('div'); sheet.className = 'opr'; sheet.setAttribute('role', 'dialog');
      // The sheet sits inside Prepare (#orcaSlice), whose own click and input handlers stay out of it.
      sheet.addEventListener('click', e => { e.stopPropagation(); onSheet(e); });
      sheet.addEventListener('input', e => { e.stopPropagation(); onSheetInput(e); });
      sheet.addEventListener('change', e => { e.stopPropagation(); onSheetChange(e); });
      sheet.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); if (e.key === 'Enter' && e.target.matches('[data-rename]')) e.target.blur(); });
      sheet.addEventListener('focusout', e => { if (e.target.matches?.('[data-rename]')) commitRename(e.target); });
      let lastH = 0;
      new ResizeObserver(() => { const h = sheet.clientHeight; if (h && h !== lastH) { lastH = h; fitSheet(); } }).observe(sheet);
    }
    pane().append(sheet); sheet.hidden = false;
    view = {kind, menu: null, sub: null, target, rename: null, draft: kind === 'plate' ? {...state().plate} : null};
    renderSheet();
    sheet.querySelector('[data-close]')?.focus();
  }
  function closeSheet() { if (sheet) { sheet.hidden = true; sheet.innerHTML = ''; } closeDialog(); view.kind = null; if (selectedIdx() != null) showMover(); }
  function renderSheet() {
    if (!sheet || sheet.hidden) return;
    sheet.dataset.kind = view.kind;
    if (view.kind === 'objects') sheet.innerHTML = view.menu ? menuHtml() : objectsHtml();
    else if (view.kind === 'plate') sheet.innerHTML = plateHtml();
    else if (view.kind === 'arrange') sheet.innerHTML = arrangeHtml();
    fitSheet();
  }
  // Anthony, 20 Dec 2026 (summary, relayed): a screen that is a little too big gets tighter rows and smaller type so it fits
  // with no scrolling; it scrolls only when there really is no room. Same levels as kit 1's settings sheet (no text under 12 px,
  // inputs keep 16 px text so iPhone does not zoom).
  function fitSheet() {
    const body = sheet?.querySelector('.opr-body');
    if (!body || sheet.hidden) return;
    delete sheet.dataset.scroll;
    for (const level of [0, 1, 2, 3]) {
      if (level) sheet.dataset.fit = level; else delete sheet.dataset.fit;
      if (body.scrollHeight <= body.clientHeight + 1) return;
    }
    delete sheet.dataset.fit; sheet.dataset.scroll = '';   // too long for any level: normal size, the list scrolls inside itself
  }
  const top = (title, back = '') => `<div class="opr-top">${back ? `<button type="button" class="opr-x" data-back>‹ ${esc(back)}</button>` : '<button type="button" class="opr-x" data-close aria-label="Close">‹ Done</button>'}<b>${esc(title)}</b><span class="opr-sp"></span></div>`;
  function objName() { const m = opts.getModel(), s = state(); return s.objName || m?.name || ''; }
  function plateTitle(s = state()) { return `Plate ${pl()?.number() || 1}${s.plate.name ? ` (${s.plate.name})` : ''}`; }
  function objectsHtml() {
    const s = state(), m = opts.getModel(), n = m ? (m.layout ? 1 : opts.getQty()) : 0;
    const pr = i => s.printable[i] !== false, allOn = [...Array(n).keys()].every(pr);
    const mat = opts.getMaterialLabel?.() || '';
    const rename = (key, val, max) => view.rename === key ? `<input class="opr-name-in" data-rename="${key}" value="${esc(val)}" maxlength="${max}" aria-label="Name" autocomplete="off">` : '';
    const others = pl()?.rows() || null;   // kit 2C: the other plates' rows, in plate order
    let rows = (others?.before || '') + `<div class="opr-li opr-plate${s.sel === 'all' ? ' on' : ''}" data-row="plate">${rename('plate', s.plate.name, 250) || `<button type="button" class="opr-nm" data-ren="plate" title="Tap to rename">${esc(plateTitle(s))}</button>`}
      <span class="opr-c"></span><span class="opr-c"></span><button type="button" class="opr-dots" data-menu="plate" aria-label="Plate menu">${ICON.more}</button></div>`;
    if (m) {
      rows += `<div class="opr-li opr-obj${s.sel === 'all' ? ' on' : ''}" data-row="obj">${rename('obj', objName(), 250) || `<button type="button" class="opr-nm" data-ren="obj" data-sel="all" title="Tap to rename">${esc(objName())}</button>`}
        <button type="button" class="opr-c opr-pr${allOn ? '' : ' off'}" data-print="all" aria-pressed="${allOn}" title="Click the icon to toggle printable properties of the object" aria-label="Printable">${allOn ? ICON.print : ICON.noprint}</button>
        <span class="opr-c opr-fil" title="Filament 1${mat ? ': ' + esc(mat) : ''}">1</span>
        <button type="button" class="opr-dots" data-menu="obj" aria-label="Object menu">${ICON.more}</button></div>`;
      if (n > 1) {
        rows += '<div class="opr-li opr-grp"><span class="opr-nm2">Instances</span></div>';
        for (let i = 0; i < n; i++) rows += `<div class="opr-li opr-inst${s.sel === i ? ' on' : ''}" data-row="${i}"><button type="button" class="opr-nm" data-sel="${i}">Instance ${i + 1}</button>
          <button type="button" class="opr-c opr-pr${pr(i) ? '' : ' off'}" data-print="${i}" aria-pressed="${pr(i)}" aria-label="Printable, instance ${i + 1}">${pr(i) ? ICON.print : ICON.noprint}</button>
          <span class="opr-c"></span><button type="button" class="opr-dots" data-menu="${i}" aria-label="Instance ${i + 1} menu">${ICON.more}</button></div>`;
      }
    } else rows += '<div class="opr-empty">No objects on this plate. Pick a model in step 1.</div>';
    if (others) rows += others.after;
    return `${top('Objects')}<div class="opr-head"><span>Name</span><span class="opr-c"></span><span class="opr-c">Fila.</span><span class="opr-dots-sp"></span></div>
      <div class="opr-body">${rows}</div><div class="opr-say" role="status"></div>`;
  }
  // The menu for a row, in OrcaSlicer's order; a submenu opens in place.
  function menuHtml() {
    const t = view.menu, list0 = t === 'plate' ? PLATE_MENU : OBJECT_MENU;
    let list = list0, title = t === 'plate' ? plateTitle() : t === 'obj' ? objName() : `Instance ${Number(t) + 1}`;
    if (view.sub) { const it = list0.find(x => x[0] === view.sub); list = it?.[1] || []; title = view.sub; }
    const s = state(), on = it => {
      if (it.a === 'printable') return t === 'obj' ? [...Array(opts.getQty()).keys()].every(i => s.printable[i] !== false) : s.printable[Number(t)] !== false;
      if (it.a === 'autodrop') return true;
      return false;
    };
    const items = list.filter(([, o]) => Array.isArray(o) || !xf()?.hides(o.a)).map(([label, o]) => {   // kit 2B: unit items show when usable
      if (o.head) return `<span class="opr-mh">${esc(label)}</span>`;   // OrcaSlicer's "Mirror:" heading
      if (o.sep) return '<span class="opr-msep" role="separator"></span>';   // its menu separators
      const sub = Array.isArray(o), soon = !sub && o.soon, lab = label === 'Lock' && s.plate.locked ? 'Unlock' : label;
      const dim = (o.a === 'drop') || (o.a === 'remove' && opts.getQty() <= 1) || (/^(deletePlate|selectAllPlates)$/.test(o.a) && !(pl()?.count() > 1)) || !!xf()?.dims(o.a);
      return `<button type="button" class="opr-mi${soon ? ' soon' : ''}${dim ? ' dim' : ''}" data-l="${esc(label)}"${o.d ? ` title="${esc(o.d)}"` : ''}>
        ${o.check ? `<i class="opr-ck" aria-hidden="true">${on(o) ? '✓' : ''}</i>` : ''}<span>${esc(lab)}</span>${o.k ? `<kbd>${esc(o.k)}</kbd>` : ''}${soon ? '<small>soon</small>' : ''}${sub ? '<b aria-hidden="true">›</b>' : ''}</button>`;
    }).join('');
    return `${top(title, view.sub || 'Objects')}<div class="opr-body"><div class="opr-menu">${items}</div></div><div class="opr-say" role="status"></div>`;
  }
  function plateHtml() {
    const d = view.draft, back = opts.getBackend?.(), all = !!back?.appliesAll, bedOn = showsBed();
    const sel = (key, list, v, extra = '') => `<select data-pf="${key}" ${extra}>${list.map(([x, l]) => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
    return `<div class="opr-top"><span class="opr-sp"></span><b>Plate Settings</b><span class="opr-sp"></span></div>
      <div class="opr-body">
        <div class="opr-row"><label for="opr-pn">Plate name</label><span class="opr-ctl"><input id="opr-pn" data-pf="name" value="${esc(d.name)}" maxlength="250" autocomplete="off"></span></div>
        <div class="opr-row"><label>Bed type</label><span class="opr-ctl">${sel('bed', [['', 'Same as Global Plate Type'], ...BED_TYPES], d.bed, bedOn ? '' : 'disabled')}</span></div>
        <div class="opr-row"><label>Print sequence${all ? '' : `<small>${SLICER_NEXT}</small>`}</label><span class="opr-ctl">${sel('seq', SEQ, d.seq)}</span></div>
        <div class="opr-row"><label>Spiral vase${all ? '' : `<small>${SLICER_NEXT}</small>`}</label><span class="opr-ctl">${sel('spiral', SPIRAL, d.spiral)}</span></div>
        <div class="opr-row"><label>First layer filament sequence</label><span class="opr-ctl">${sel('first', FIL_SEQ, d.first)}</span></div>
        <div class="opr-row"><label>Other layer filament sequence</label><span class="opr-ctl">${sel('other', FIL_SEQ, d.other)}</span></div>
        <p class="opr-note" data-fil-note>Customize is coming soon: the twin has one filament per plate, so there is no filament order to set.</p>
      </div>
      <div class="opr-say" role="status"></div>
      <div class="opr-foot"><button type="button" class="opr-btn" data-ok>OK</button><button type="button" class="opr-btn ghost" data-close>Cancel</button></div>`;
  }
  function arrangeHtml() {
    const inf = info(), lidar = isBambu() && inf.lidar, all = !!opts.getBackend?.()?.appliesAll;
    const cb = (k, label, on, note = '', off = false) => `<label class="opr-cb${off ? ' off' : ''}"><input type="checkbox" data-ao="${k}" ${on ? 'checked' : ''} ${off ? 'disabled' : ''}><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span></label>`;
    return `${top('Arrange options')}
      <div class="opr-body">
        <div class="opr-row opr-spacing"><label for="opr-sp">Spacing</label><input type="range" min="0" max="100" step="0.5" value="${Math.min(100, ar.spacing)}" data-ao="spacingR" aria-label="Spacing slider">
          <input id="opr-sp" class="opr-num" data-ao="spacing" inputmode="decimal" value="${fmt(ar.spacing)}" autocomplete="off"></div>
        <p class="opr-note">0 means auto spacing. (The twin's auto spacing is ${GAP} mm.)</p>
        ${cb('rotate', 'Auto rotate for arrangement', ar.rotate, 'On: the cloud OrcaSlicer arranges the plate itself when it slices and may turn copies. The drawing shows them unturned.')}
        ${cb('multi', 'Allow multiple materials on same plate', ar.multi, 'The twin has one material per plate, so this changes nothing yet.')}
        ${lidar ? cb('avoid', 'Avoid extrusion calibration region', ar.avoid, 'Copies stay out of the strip at the front of the plate the printer uses for its calibration lines.') : ''}
        ${cb('alignY', 'Align to Y axis', ar.alignY && !ar.rotate, xf()?.ready() ? 'On: the cloud OrcaSlicer arranges the plate when it slices, long sides along Y. The drawing shows the copies as they are now.' : SLICER_NEXT, ar.rotate)}
      </div>
      <div class="opr-say" role="status"></div>
      <div class="opr-foot"><button type="button" class="opr-btn" data-arr>Arrange</button><button type="button" class="opr-btn ghost" data-areset>Reset</button></div>`;
  }
  function say(msg) { const el = sheet?.querySelector('.opr-say'); if (el) { el.textContent = msg || ''; fitSheet(); } }
  function onSheet(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.close != null) return closeSheet();
    if (b.dataset.back != null) { if (view.sub) view.sub = null; else view.menu = null; return renderSheet(); }
    if (view.kind === 'objects') return onObjects(b);
    if (view.kind === 'plate' && b.dataset.ok != null) return plateOk();
    if (view.kind === 'arrange') {
      if (b.dataset.arr != null) { closeSheet(); return doArrange(); }
      if (b.dataset.areset != null) {   // GLCanvas3D.cpp:6892-6901: defaults; Align to Y axis on for i3 printers
        ar = {spacing: 0, rotate: false, multi: true, avoid: true, alignY: info().i3}; saveArrange(); renderSheet(); changed(); return;
      }
    }
  }
  function onSheetInput(e) {
    const k = e.target.dataset.ao;
    if (k === 'spacingR') { ar.spacing = Number(e.target.value) || 0; const n = sheet.querySelector('[data-ao=spacing]'); if (n) n.value = fmt(ar.spacing); saveArrange(); }
  }
  function onSheetChange(e) {
    const t = e.target, k = t.dataset.ao;
    if (view.kind === 'plate' && t.dataset.pf) { view.draft[t.dataset.pf] = t.value; if (/^(first|other)$/.test(t.dataset.pf) && t.value === 'custom') { view.draft[t.dataset.pf] = 'auto'; t.value = 'auto'; const n = sheet.querySelector('[data-fil-note]'); n?.classList.remove('flash'); void n?.offsetWidth; n?.classList.add('flash'); } return; }
    if (!k) return;
    if (k === 'spacing') { const v = Number(String(t.value).replace(',', '.')); ar.spacing = Number.isFinite(v) ? Math.max(0, round2(v)) : 0; t.value = fmt(ar.spacing); const r = sheet.querySelector('[data-ao=spacingR]'); if (r) r.value = Math.min(100, ar.spacing); }
    else if (k === 'spacingR') { /* input event already saved it */ }
    else { ar[k] = t.checked; if (k === 'alignY') ar.alignYSet = true; if (k === 'rotate' && ar.rotate) ar.alignY = false; if (k === 'alignY' && t.checked && !xf()?.ready()) say(SLICER_NEXT); }
    saveArrange();
    if (k === 'rotate') renderSheet();
    if (k === 'spacing' || k === 'spacingR' || k === 'avoid') changed();
    else changed();
  }
  function plateOk() {
    const d = view.draft, s = state(), was = s.plate.spiral;
    for (const el of sheet.querySelectorAll('[data-pf]')) if (!/^(first|other)$/.test(el.dataset.pf)) d[el.dataset.pf] = el.value;
    const apply = (spiralOk) => {
      s.plate = {...s.plate, ...d, name: String(d.name || '').trim().slice(0, 250), spiral: d.spiral === '1' && !spiralOk ? was : d.spiral};
      closeSheet(); paintBar(); changed();
    };
    if (d.spiral === '1' && was !== '1') {   // PartPlate.cpp:575-593: OrcaSlicer asks first
      const i3 = info().i3;
      return ask(SPIRAL_ASK + (i3 ? SPIRAL_I3 : '') + '\n\n' + SPIRAL_YESNO, [['Yes', () => apply(true)], ['No', () => apply(false)]]);
    }
    apply(true);
  }
  function onObjects(b) {
    if (b.dataset.goplate != null) { pl()?.select(Number(b.dataset.goplate)); return openSheet('objects'); }   // kit 2C: another plate's row shows that plate
    const s = state();
    if (b.dataset.ren) { view.rename = b.dataset.ren; renderSheet(); const i = sheet.querySelector('[data-rename]'); i?.focus(); i?.select?.(); if (b.dataset.sel) s.sel = 'all'; return; }
    if (b.dataset.sel != null) { s.sel = b.dataset.sel === 'all' ? 'all' : Number(b.dataset.sel); opts.redraw(); return renderSheet(); }
    if (b.dataset.print != null) { togglePrintable(b.dataset.print === 'all' ? null : Number(b.dataset.print)); return renderSheet(); }
    if (b.dataset.menu != null) { view.menu = b.dataset.menu; view.sub = null; if (/^\d+$/.test(view.menu)) s.sel = Number(view.menu); else if (view.menu === 'obj') s.sel = 'all'; return renderSheet(); }
    if (b.dataset.l != null) return menuAction(b.dataset.l);
  }
  function commitRename(inp) {
    if (!inp.isConnected || view.rename == null) return;
    const s = state(), v = inp.value.trim();
    if (view.rename === 'plate') s.plate.name = v.slice(0, 250); else s.objName = v === (opts.getModel()?.name || '') ? '' : v;
    view.rename = null; renderSheet(); changed();
  }
  function menuAction(label) {
    const t = view.menu, list0 = t === 'plate' ? PLATE_MENU : OBJECT_MENU;
    const it = (view.sub ? list0.find(x => x[0] === view.sub)?.[1] || [] : list0).find(x => x[0] === label);
    if (!it) return;
    const [, o] = it;
    if (Array.isArray(o)) { view.sub = label; return renderSheet(); }
    if (o.soon) return say(`${label} is coming soon in the twin. It is listed here because OrcaSlicer has it.`);
    const inst = /^\d+$/.test(t) ? Number(t) : null, m = opts.getModel();
    const needs = () => { if (!m) { say('Pick a model first.'); return true; } if (m.layout && !['delete', 'deleteAll', 'plateName', 'lock', 'selectAll', 'printable', 'autodrop', 'drop'].includes(o.a)) { say('A 3MF project keeps the layout saved in it: clone, instances and moving are for STL models.'); return true; } return false; };
    switch (o.a) {
      case 'clone': if (needs()) return; return cloneDialog();
      case 'add': if (needs()) return; setQty(opts.getQty() + 1); return afterAct(`Added: ${opts.getQty()} instances.`);
      case 'remove': if (needs()) return; if (opts.getQty() <= 1) return say('Remove instance needs 2 or more instances.'); setQty(opts.getQty() - 1); return afterAct(`Removed: ${opts.getQty()} left.`);
      case 'setNum': if (needs()) return; return numberDialog();
      case 'fill': if (needs()) return; fill(); return afterAct(`${opts.getQty()} instances on the plate.`);
      case 'center': if (needs()) return; center(inst); return afterAct(inst == null ? 'Centered on the plate.' : `Instance ${inst + 1} centered.`);
      case 'drop': return say('Already on the bed: models in the twin always sit on the plate, so Drop has nothing to do.');
      case 'autodrop': return say('Models in the twin always sit on the plate (Auto Drop is always on).');
      case 'delete': if (!m) return say('Nothing to delete.'); if (inst != null && !m.layout) { removeCopy(inst); view.menu = null; return renderSheet(); } deleteModel(); view.menu = null; return renderSheet();
      case 'deleteAll': if (!m) return say('Nothing to delete.'); deleteModel(); view.menu = null; return renderSheet();
      case 'printable': if (!m) return say('Pick a model first.'); togglePrintable(inst); return renderSheet();
      case 'selectAll': if (!m) return say('Nothing on the plate.'); s().sel = 'all'; opts.redraw(); view.menu = null; return renderSheet();
      case 'arrange': closeSheet(); return doArrange();
      case 'plateName': view.menu = null; view.rename = 'plate'; renderSheet(); sheet.querySelector('[data-rename]')?.focus(); return;
      case 'lock': { const st = state(); st.plate.locked = !st.plate.locked; paintBar(); changed(); return renderSheet(); }
      case 'deletePlate': if (!(pl()?.count() > 1)) return say('Remove current plate (if not last one): this is the only plate, so it stays.'); closeSheet(); pl().remove(); return;   // kit 2C
      case 'selectAllPlates': if (!(pl()?.count() > 1)) return say('Select All Plates needs 2 or more plates.'); if (!m) return say('Nothing on this plate.'); s().sel = 'all'; opts.redraw(); view.menu = null; renderSheet();
        return say('Selected every object on this plate. The twin shows one plate at a time, so only one plate\'s objects can be selected together.');
      default: return xf()?.menu(o.a, inst, {say, render: renderSheet, close: closeSheet});   // kit 2B (orca-transform.mjs)
    }
  }
  const s = () => state();
  function afterAct(msg) { renderSheet(); say(msg); }
  // ---------- small dialogs: Clone, Set number of instances, spiral vase question ----------
  function closeDialog() { dlg?.remove(); dlg = null; }
  function dialog(html, onClick) {
    closeDialog();
    dlg = document.createElement('div'); dlg.className = 'opr-dlg'; dlg.setAttribute('role', 'dialog');
    dlg.innerHTML = `<div class="opr-card">${html}</div>`;
    dlg.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('button'); if (b) onClick(b, dlg); });
    dlg.addEventListener('input', e => e.stopPropagation());
    dlg.addEventListener('change', e => e.stopPropagation());
    dlg.addEventListener('keydown', e => { if (e.key === 'Escape') closeDialog(); if (e.key === 'Enter' && e.target.matches('input[type=number],input[inputmode]')) dlg.querySelector('[data-dok]')?.click(); });
    pane().append(dlg);
    dlg.querySelector('input')?.focus();
    return dlg;
  }
  function ask(text, buttons) {
    dialog(`<p class="opr-ask">${esc(text).replace(/\n/g, '<br>')}</p><div class="opr-dbtns">${buttons.map(([l], i) => `<button type="button" class="opr-btn${i ? ' ghost' : ''}" data-i="${i}">${esc(l)}</button>`).join('')}</div>`,
      b => { const fn = buttons[Number(b.dataset.i)]?.[1]; closeDialog(); fn?.(); });
  }
  function cloneDialog() {   // CloneDialog.cpp:30-140
    let autoArr = true; try { autoArr = localStorage.getItem('orcaAutoArrange') !== 'false'; } catch { /* private mode */ }
    dialog(`<h3>Clone</h3>
      <label class="opr-drow"><span>Number of copies:</span><input type="number" data-n min="1" max="1000" value="1" inputmode="numeric"></label>
      <label class="opr-drow opr-dcb"><span>Auto arrange plate after cloning:</span><input type="checkbox" data-auto ${autoArr ? 'checked' : ''}></label>
      <div class="opr-dbtns"><button type="button" class="opr-btn ghost" data-fill title="Fill bed with instances">Fill</button><button type="button" class="opr-btn" data-dok>OK</button><button type="button" class="opr-btn ghost" data-dno>Cancel</button></div>`,
    (b, d) => {
      if (b.dataset.dno != null) return closeDialog();
      if (b.dataset.fill != null) { closeDialog(); fill(); return afterAct(`${opts.getQty()} instances on the plate.`); }
      if (b.dataset.dok != null) {
        const n = Math.max(1, Math.min(1000, Math.round(Number(d.querySelector('[data-n]').value) || 1))), auto = d.querySelector('[data-auto]').checked;
        try { localStorage.setItem('orcaAutoArrange', String(auto)); } catch { /* private mode */ }
        closeDialog();
        if (auto && !state().plate.locked) state().manual = null;
        setQty(opts.getQty() + n);
        afterAct(`Cloned: ${opts.getQty()} instances${auto ? ', arranged' : ''}.`);
      }
    });
  }
  function numberDialog() {   // Plater.cpp:19422-19451
    dialog(`<h3>Copies of the selected object</h3>
      <label class="opr-drow"><span>Number of copies:</span><input type="number" data-n min="0" max="1000" value="${opts.getQty()}" inputmode="numeric"></label>
      <div class="opr-dbtns"><button type="button" class="opr-btn" data-dok>OK</button><button type="button" class="opr-btn ghost" data-dno>Cancel</button></div>`,
    (b, d) => {
      if (b.dataset.dno != null) return closeDialog();
      if (b.dataset.dok != null) {
        const n = Math.max(0, Math.min(1000, Math.round(Number(d.querySelector('[data-n]').value))));
        closeDialog();
        if (!Number.isFinite(n)) return;
        setQty(n);
        afterAct(opts.getModel() ? `${opts.getQty()} instances.` : 'The object was removed (0 copies).');
      }
    });
  }

  // ---------- the job ----------
  // Kit 1's fields (overrides, process, filament, variant) plus the plate's: bedType, print_sequence / spiral_mode (the plate's own
  // value wins for this plate, as in OrcaSlicer), centers / allowRotations from Arrange options.
  function jobFields(id, base = {}) {
    const st = per.get(id) || fresh(), out = {...base}, ov = {...(base.overrides || {})};
    if (st.plate.seq) ov.print_sequence = st.plate.seq;
    if (st.plate.spiral) {
      ov.spiral_mode = st.plate.spiral;
      // The object settings spiral vase needs go along only once the slicer applies spiral_mode too; on their own they
      // would make a one-wall, open-top print that is not a vase.
      if (st.plate.spiral === '1' && opts.getBackend?.()?.appliesAll) Object.assign(ov, VASE);
    }
    if (Object.keys(ov).length) out.overrides = ov;
    const m = opts.getModel(), is3mf = !!m?.layout || /\.3mf$/i.test(m?.name || '');
    if (showsBed() && (!is3mf || st.plate.bed || st.bedSet)) out.bedType = st.plate.bed || globalBed(st);   // a 3MF keeps its own plate unless one is picked
    if (ar.rotate) {
      out.allowRotations = true;
      if (!st.manual) out.centers = [];   // OrcaSlicer arranges with rotation (slice_job.py: --arrange 1 --allow-rotations)
    }
    return out;
  }
  // ---------- kept with the printer's other Prepare choices (orca-slice.mjs snapshot) ----------
  function saved(id) {
    const st = per.get(id); if (!st) return null;
    return {v: 1, key: st.key, manual: st.manual, printable: st.printable, objName: st.objName, bed: st.bed, bedSet: !!st.bedSet, plate: {...st.plate},
      deleted: id === printerId() ? !opts.getModel() : !!st.deleted};
  }
  function restore(id, data) {
    if (!data || typeof data !== 'object') { per.delete(id); return; }
    const st = fresh();
    st.key = typeof data.key === 'string' ? data.key : null;
    st.manual = Array.isArray(data.manual) ? data.manual.filter(c => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite)).map(c => [...c]) : null;
    st.printable = Array.isArray(data.printable) ? data.printable.map(v => v !== false) : [];
    st.objName = String(data.objName || ''); st.bed = BED_TYPES.some(b => b[0] === data.bed) ? data.bed : null; st.bedSet = !!data.bedSet;
    const p = data.plate || {};
    st.plate = {name: String(p.name || '').slice(0, 250), bed: BED_TYPES.some(b => b[0] === p.bed) ? p.bed : '', seq: SEQ.some(x => x[0] === p.seq) ? p.seq : '',
      spiral: SPIRAL.some(x => x[0] === p.spiral) ? p.spiral : '', first: p.first === 'custom' ? 'custom' : 'auto', other: p.other === 'custom' ? 'custom' : 'auto', locked: !!p.locked};
    st.deleted = !!data.deleted;
    per.set(id, st);
    if (st.deleted && opts.getModel()) opts.deleteModel();
  }
  function reset(id) { per.delete(id); hide(); }
  function hide() { closeSheet(); hideMover(); toast(''); }
  return {plan, place, draw, jobFields, saved, restore, reset, hide, state, openSheet, get arrangeOptions() { return {...ar}; }, get mode() { return mode; }};
}

export const PREPARE_CSS = `
#orcaSlice .opr-bar{position:absolute;inset:0;pointer-events:none;z-index:2}
#orcaSlice .opr-bar[hidden]{display:none}
#orcaSlice .opr-abs{position:absolute;pointer-events:auto}
#orcaSlice .opr-bed{display:flex;align-items:center;gap:4px;height:32px;padding:0 6px 0 7px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;font:600 12px/1.15 system-ui,sans-serif;min-width:0;box-sizing:border-box;cursor:pointer}
#orcaSlice .opr-bed svg{flex:none;width:18px;height:18px;color:#00796b}
#orcaSlice .opr-bed svg:last-of-type{width:11px;height:11px;color:#6b6b6b}
#orcaSlice .opr-bedname{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opr-bed select{position:absolute;inset:0;width:100%;height:100%;opacity:0;font-size:16px;cursor:pointer;border:0}
#orcaSlice .opr-tools{display:flex;align-items:center;gap:4px}
#orcaSlice .opr-tools button{flex:none;display:grid;place-items:center;width:32px;height:32px;padding:0;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;cursor:pointer;position:relative}
#orcaSlice .opr-tools button svg{width:19px;height:19px}
#orcaSlice .opr-tools button:disabled{color:#b8c0c1}
#orcaSlice .opr-tools button[hidden]{display:none}
#orcaSlice .opr-split{display:flex}
#orcaSlice .opr-split button:first-child{border-radius:6px 0 0 6px}
#orcaSlice .opr-split .opr-dd{width:20px;border-left:0;border-radius:0 6px 6px 0}
#orcaSlice .opr-split .opr-dd svg{width:11px;height:11px}
#orcaSlice .opr-tools [aria-pressed=true]{background:#fff4e0;border-color:#e08600;color:#8a4b00}
#orcaSlice .opr-tools .changed::after{content:"";position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:50%;background:#f5a623}
#orcaSlice .opr-objs{width:auto!important;min-width:44px;display:flex!important;gap:3px;padding:0 6px!important;font:700 13px system-ui}
#orcaSlice [data-opr=side] .opr-tools{flex-direction:column;align-items:stretch;width:44px}
#orcaSlice [data-opr=side] .opr-tools button{width:44px}
#orcaSlice [data-opr=side] .opr-split{flex-direction:column}
#orcaSlice [data-opr=side] .opr-split button:first-child{border-radius:6px 6px 0 0}
#orcaSlice [data-opr=side] .opr-split .opr-dd{width:44px;height:20px;border-left:1px solid #c9d1d2;border-top:0;border-radius:0 0 6px 6px}
#orcaSlice [data-opr=side] .opr-objs{width:44px!important;min-width:0;padding:0 3px!important;justify-content:center}
#orcaSlice [data-opr=side] .opr-bed{flex-direction:column;align-items:center;height:auto;padding:4px 3px;gap:1px;text-align:center}
#orcaSlice [data-opr=side] .opr-bedname{white-space:normal;overflow:visible;line-height:1.15;word-break:break-word}
#orcaSlice .opr-warn{position:absolute;left:10px;right:10px;bottom:calc(6px + var(--opr-lift,0px));z-index:2;pointer-events:none;padding:5px 8px;border-radius:6px;background:#fff2f2;border:1px solid #f1c4c6;color:#b4232a;font:600 12px/1.3 system-ui,sans-serif}
#orcaSlice .opr-warn[hidden],#orcaSlice .opr-toast[hidden]{display:none}
#orcaSlice .os-status:not(:empty) ~ .opr-warn{bottom:calc(44px + var(--opr-lift,0px))}
#orcaSlice .opr-toast{position:absolute;left:14px;right:14px;bottom:calc(8px + var(--opr-lift,0px));z-index:3;pointer-events:none;padding:7px 10px;border-radius:8px;background:#263238e8;color:#fff;font:600 12.5px/1.3 system-ui,sans-serif;text-align:center}
#orcaSlice .opr-move{position:absolute;left:0;right:0;bottom:0;z-index:30;display:flex;flex-direction:column;gap:6px;padding:7px 8px 8px;background:#fff;border-top:1px solid #d6dede;box-shadow:0 -4px 14px #0002;font:13px system-ui,sans-serif;color:#303a3c}
#orcaSlice .opr-move[hidden]{display:none}
#orcaSlice .opr-mnote{color:#b4232a;font:600 12px/1.25 system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opr-mnote[hidden]{display:none}
#orcaSlice .opr-mrow{display:flex;align-items:center;gap:6px;min-width:0}
#orcaSlice .opr-mrow b{font-size:14px}
#orcaSlice .opr-pos{color:#5f6b6c;font-size:12px}
#orcaSlice .opr-mrow label{display:flex;align-items:center;gap:3px}
#orcaSlice .opr-mrow i{font-style:normal;font-size:12px;color:#5f6b6c}
#orcaSlice .opr-mrow input{width:76px;height:34px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 5px;text-align:right;font-variant-numeric:tabular-nums;background:#fff;color:inherit}
#orcaSlice .opr-mrow [data-nudge]{flex:none;width:34px;height:36px;border:1px solid #c9d1d2;border-radius:6px;background:#fff;color:#303a3c;font-size:13px;cursor:pointer}
#orcaSlice .opr-what{flex:1;min-width:0;font-size:12px;line-height:1.1;color:#5f6b6c;text-align:center;overflow:hidden}
#orcaSlice .opr-mbtn{flex:none;height:36px;padding:0 10px;border:1px solid #009688;border-radius:8px;background:#fff;color:#009688;font:600 14px system-ui;cursor:pointer}
#orcaSlice .opr-mbtn.opr-go{background:#009688;color:#fff}
#orcaSlice .opr{position:absolute;inset:0;z-index:41;display:flex;flex-direction:column;background:#fff;color:#303a3c;font:14px/1.35 system-ui,-apple-system,sans-serif}
#orcaSlice .opr[hidden]{display:none}
#orcaSlice .opr-top{display:flex;align-items:center;gap:6px;padding:4px 8px;border-bottom:1px solid #e3e7e7;flex:none;min-height:44px}
#orcaSlice .opr-top b{flex:2;text-align:center;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opr-top .opr-x,#orcaSlice .opr-top .opr-sp{flex:1;min-width:0}
#orcaSlice .opr-x{height:40px;padding:0 6px;border:0;background:none;color:#009688;font:700 15px system-ui;cursor:pointer;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opr-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:2px 0 6px}
#orcaSlice .opr-row{display:flex;align-items:center;gap:8px;min-height:46px;padding:3px 10px;border-bottom:1px solid #f0f2f2}
#orcaSlice .opr-row label{flex:1;min-width:0;font-size:14px}
#orcaSlice .opr-row label small{display:block;font-size:12px;color:#8a6d00;line-height:1.25}
#orcaSlice .opr-ctl{flex:none;width:54%;max-width:240px;display:flex;justify-content:flex-end}
#orcaSlice .opr-ctl select,#orcaSlice .opr-ctl input{width:100%;min-width:0;height:38px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 6px;background:#fff;color:inherit}
#orcaSlice .opr-ctl select:disabled{color:#8a9294;background:#f4f6f6}
#orcaSlice .opr-note{margin:6px 10px;font-size:12.5px;color:#5c4400;background:#fff8e1;border-radius:6px;padding:6px 9px;border:1px solid transparent}
#orcaSlice .opr-note.flash{border-color:#e08600;animation:opr-flash 1.2s ease-out}
@keyframes opr-flash{from{background:#ffe2a8}to{background:#fff8e1}}
#orcaSlice .opr-say{flex:none;margin:0 10px;font-size:12.5px;color:#4b5b5d}#orcaSlice .opr-say:empty{display:none}#orcaSlice .opr-say:not(:empty){padding:6px 0}
#orcaSlice .opr-foot{display:flex;gap:8px;padding:8px 10px;border-top:1px solid #e3e7e7;flex:none}
#orcaSlice .opr-btn{flex:1;height:42px;padding:0 14px;border:0;border-radius:8px;background:#009688;color:#fff;font:600 15px system-ui;cursor:pointer}
#orcaSlice .opr-btn.ghost{background:#fff;color:#009688;border:1px solid #009688}
#orcaSlice .opr-head{display:flex;align-items:center;gap:6px;padding:4px 10px;font:700 12px system-ui;color:#5f6b6c;border-bottom:1px solid #e3e7e7;flex:none}
#orcaSlice .opr-head span:first-child{flex:1}
#orcaSlice .opr-c{flex:none;width:36px;text-align:center}
#orcaSlice .opr-dots-sp{flex:none;width:36px}
#orcaSlice .opr-li{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 10px;border-bottom:1px solid #f0f2f2}
#orcaSlice .opr-li.on{background:#fff4e0}
#orcaSlice .opr-plate{background:#f4f7f7;font-weight:700}
#orcaSlice .opr-inst{padding-left:26px}
#orcaSlice .opr-grp{min-height:28px;color:#5f6b6c;font-size:12px;padding-left:18px}
#orcaSlice .opr-nm{flex:1;min-width:0;height:40px;border:0;background:none;color:inherit;font:inherit;text-align:left;padding:0;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .opr-obj .opr-nm{font-weight:600}
#orcaSlice .opr-name-in{flex:1;min-width:0;height:36px;font-size:16px;border:1px solid #009688;border-radius:6px;padding:0 7px}
#orcaSlice .opr-pr,#orcaSlice .opr-pr[aria-pressed]{height:36px;border:0;background:none;color:#009688;display:grid;place-items:center;cursor:pointer}
#orcaSlice .opr-pr svg{width:21px;height:21px}#orcaSlice .opr-pr.off{color:#8a9294}
#orcaSlice .opr-fil{display:inline-grid;place-items:center;height:22px;width:22px!important;margin:0 7px;border-radius:5px;background:#e8f5f3;border:1px solid #9fd3cc;font:700 12px system-ui;color:#00695c}
#orcaSlice .opr-dots{flex:none;width:36px;height:36px;border:0;background:none;color:#5f6b6c;display:grid;place-items:center;cursor:pointer}
#orcaSlice .opr-dots svg{width:20px;height:20px}
#orcaSlice .opr-empty{padding:16px 12px;color:#5f6b6c}
#orcaSlice .opr-menu{display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:6px 8px}
#orcaSlice .opr-mi{display:flex;align-items:center;gap:4px;min-height:40px;padding:2px 8px;border:1px solid #e3e7e7;border-radius:7px;background:#fff;color:#303a3c;font:600 13px/1.2 system-ui;text-align:left;cursor:pointer;min-width:0}
#orcaSlice .opr-mi span{flex:1;min-width:0}
#orcaSlice .opr-mi kbd{font:12px system-ui;color:#8a9294}
#orcaSlice .opr-mi small{flex:none;font-size:12px;line-height:1;padding:2px 5px;border-radius:8px;background:#eef1f1;color:#6b6b6b;font-weight:500}
#orcaSlice .opr-mi b{flex:none;color:#8a9294}
#orcaSlice .opr-mi.soon{color:#8a9294;font-weight:500}
#orcaSlice .opr-mi.dim{color:#8a9294}
#orcaSlice .opr-ck{flex:none;width:14px;font-style:normal;color:#009688}
#orcaSlice .opr-cb{display:flex;align-items:flex-start;gap:10px;padding:9px 10px;border-bottom:1px solid #f0f2f2;font-size:14px;cursor:pointer}
#orcaSlice .opr-cb input{flex:none;width:22px;height:22px;margin:0;accent-color:#009688}
#orcaSlice .opr-cb small{display:block;font-size:12px;color:#5f6b6c;line-height:1.3;margin-top:2px}
#orcaSlice .opr-cb.off{color:#8a9294}
#orcaSlice .opr-spacing input[type=range]{flex:1;min-width:0;accent-color:#009688}
#orcaSlice .opr-spacing label{flex:none}
#orcaSlice .opr-num{flex:none;width:72px;height:36px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 6px;text-align:right}
#orcaSlice .opr-dlg{position:absolute;inset:0;z-index:50;display:grid;place-items:center;background:#0006;padding:12px}
#orcaSlice .opr-card{width:min(340px,100%);max-height:100%;overflow:auto;background:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 10px 30px #0004;color:#303a3c;font:14px/1.35 system-ui,sans-serif}
#orcaSlice .opr-card h3{margin:0 0 8px;font-size:16px}
#orcaSlice .opr-drow{display:flex;align-items:center;gap:10px;min-height:44px}
#orcaSlice .opr-drow span{flex:1}
#orcaSlice .opr-drow input[type=number]{width:96px;height:38px;font-size:16px;border:1px solid #c9d1d2;border-radius:6px;padding:0 8px}
#orcaSlice .opr-drow input[type=checkbox]{width:22px;height:22px;accent-color:#009688}
#orcaSlice .opr-dbtns{display:flex;gap:8px;margin-top:10px}
#orcaSlice .opr-ask{margin:0 0 4px;font-size:13.5px}
/* fit levels (fitSheet): tighter rows, then tighter chrome, then 12-13 px labels */
#orcaSlice .opr[data-fit] .opr-row,#orcaSlice .opr[data-fit] .opr-li{min-height:38px}
#orcaSlice .opr[data-fit] .opr-mi{min-height:34px}
#orcaSlice .opr[data-fit] .opr-cb{padding:6px 10px}
#orcaSlice .opr[data-fit="2"] .opr-row,#orcaSlice .opr[data-fit="3"] .opr-row,#orcaSlice .opr[data-fit="2"] .opr-li,#orcaSlice .opr[data-fit="3"] .opr-li{min-height:34px}
#orcaSlice .opr[data-fit="2"] .opr-mi,#orcaSlice .opr[data-fit="3"] .opr-mi{min-height:31px;font-size:12.5px}
#orcaSlice .opr[data-fit="2"] .opr-top,#orcaSlice .opr[data-fit="3"] .opr-top{min-height:38px;padding:2px 8px}
#orcaSlice .opr[data-fit="2"] .opr-x,#orcaSlice .opr[data-fit="3"] .opr-x{height:34px}
#orcaSlice .opr[data-fit="2"] .opr-ctl select,#orcaSlice .opr[data-fit="2"] .opr-ctl input,#orcaSlice .opr[data-fit="3"] .opr-ctl select,#orcaSlice .opr[data-fit="3"] .opr-ctl input{height:32px}
#orcaSlice .opr[data-fit="2"] .opr-btn,#orcaSlice .opr[data-fit="3"] .opr-btn{height:36px}
#orcaSlice .opr[data-fit="2"] .opr-note,#orcaSlice .opr[data-fit="3"] .opr-note{margin:4px 10px;padding:4px 8px;font-size:12px}
#orcaSlice .opr[data-fit="3"] .opr-row,#orcaSlice .opr[data-fit="3"] .opr-li{min-height:30px}
#orcaSlice .opr[data-fit="3"] .opr-row label,#orcaSlice .opr[data-fit="3"] .opr-cb{font-size:13px}
#orcaSlice .opr[data-fit="3"] .opr-mi{min-height:29px;font-size:12px;gap:3px;padding:1px 6px}
#orcaSlice .opr[data-fit="3"] .opr-menu{gap:4px}
#orcaSlice .opr button:focus-visible,#orcaSlice .opr input:focus-visible,#orcaSlice .opr select:focus-visible,#orcaSlice .opr-bar button:focus-visible,#orcaSlice .opr-move button:focus-visible{outline:2px solid #009688;outline-offset:1px}
`;
