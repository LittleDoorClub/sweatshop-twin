// Bambu Lab A1 / A2L touchscreen (3.5 in, 320x240 landscape), rebuilt from the official
// screen-operation guides. Research: AI_SKILLS/research/2026-12-18_sweatshop-bambu-a1-a2l-touchscreen-spec.md
// The screen only reads the printer report from the UNS bus and only sends real command payloads.
import {createKit, icon, boat, robotA1, BAMBU_FONT, BAMBU_PALETTE} from './screen-kit.mjs';
import {reportedJob, noCurrentReading, tempText, layersText, paintUnknownBed} from './screen-readings.mjs';
import {bus, topic} from './uns.mjs';
import {allowControl} from './control-gate.mjs';
import {SPEED_LEVELS, STAGE_TEXT} from './printer-device.mjs';
import {reprintFor} from '../printer-cams/door-reprint.mjs';   // A1 Reprint (21 Dec 2026, a1-reprint kit)

const VENDORS = ['Generic', 'Bambu Lab'];
const TYPES = ['PLA', 'PLA Basic', 'PLA Matte', 'PETG', 'PETG HF', 'ABS', 'ASA', 'TPU', 'PLA-CF'];
const SWATCHES = ['000000FF', 'FFFFFFFF', '8E8E8EFF', 'C12E1FFF', 'F2A531FF', 'F4EE2AFF', '00AE42FF', '1F6B4AFF', '0A2989FF', '5E43B7FF', 'C8A15AFF', 'E4BDD0FF'];
const LANGS = ['English', '中文', 'Deutsches', 'Espanol', 'Francais', 'Italiano', '日本语', 'Nederlands', 'Thai', 'Vietnamese', 'Indonesian'];
const hex = c => '#' + String(c ?? '808080FF').slice(0, 6);
const mins = m => `${Math.floor((m ?? 0) / 60)}h${String((m ?? 0) % 60).padStart(2, '0')}m`;

export function createBambuScreen({printer, jobs}) {
  const id = printer.machine.id, model = printer.machine.model, a2l = model === 'A2L';
  const kit = createKit({width:320, height:240, scale:4, font:BAMBU_FONT, palette:BAMBU_PALETTE});
  const {ctx, C} = kit;
  // A1 keeps the hours ("-0h50m"); the A2L drops them under an hour ("-23m") (research 2026-12-19).
  const left = m => a2l && (m ?? 0) < 60 ? `${m ?? 0}m` : mins(m);
  const send = payload => { if (allowControl()) bus.publish(topic.command(id), payload, {retain:false}); }; // only Gabe controls the real printers in Gabe's copy
  const gcode = line => send({print:{command:'gcode_line', param:line + ' \n', sequence_id:String(Date.now())}});
  let r = bus.get(topic.report(id)) ?? {};
  let dirty = true;
  let alertKey = '';
  const ui = {page:'home', stack:[], filamentTab:0, slot:0, fileIndex:0, filePage:0, settingsPage:0, dialog:null,
    timelapse:false, bedLeveling:true, flowCali:true, advanced:{abl:'Auto', flow:'Auto'}, menuWhilePrinting:false,
    edit:null, temp:null, fanOn:true, opts:{Sounds:true, 'Filament Tangle Detection':true, 'Auto-Recovery from Step Loss':true,
      'Nozzle Clumping Detection':true, 'Build Plate Position Detection':true, 'Air Printing Detection':true, 'Heatbed Insulation':false},
    amsOpts:{'Read on Startup':true, 'Read on Insertion':true, 'AMS Filament Backup':true, 'Air Printing Detection':true},
    camOpts:{Video:true, 'Timelapes Fade on Mode':false}, lanOnly:false, language:'English', screenOff:'15 min', maintMode:false,
    nozzle:a2l ? 'Stainless steel 0.8mm' : 'Stainless steel 0.4mm', calib:{noise:true, vib:true, abl:true, abl80:false}};
  const thumbs = new Map();
  // A1 Reprint (printer-cams/door-reprint.mjs, 21 Dec 2026): what this printer's Reprint button offers right now, or null.
  const reprint = model === 'A1' ? reprintFor({id, name:printer.machine.name, jobs, redraw:() => { dirty = true; }}) : null;
  const offer = () => reprint?.offer() ?? null;
  bus.subscribe(topic.report(id), m => {
    const before = r.gcode_state;
    r = m.value; dirty = true;
    const newAlert = (r.hms ?? []).map(alert => alert.code).join(',');
    if (alertKey !== newAlert) { alertKey = newAlert; ui.dismissedHms = false; }
    if (newAlert && !ui.dialog && !ui.dismissedHms &&
        (!r.twin_live || r.twin_live.banner.tone === 'bad')) ui.dialog = {kind:'hms'};
    if (noCurrentReading(r)) { ui.dialog = null; ui.temp = null; ui.page = 'home'; ui.stack = []; }
    if (before !== r.gcode_state && ['PREPARE', 'RUNNING'].includes(r.gcode_state)) { ui.page = 'home'; ui.stack = []; ui.menuWhilePrinting = false; }
  });

  const go = page => { ui.stack.push(ui.page); ui.page = page; dirty = true; };
  const back = () => { ui.page = ui.stack.pop() ?? 'home'; dirty = true; };
  const busy = () => ['PREPARE', 'RUNNING', 'PAUSE'].includes(r.gcode_state);
  // A missing reading from a real printer stays unknown.
  const shown = (v, fallback) => tempText(r.twin_live ? v : v ?? fallback);
  const trays = () => r.ams?.ams?.[0]?.tray ?? [];
  const active = () => busy() || r.gcode_state === 'FINISH';

  // ------------------------------------------------------------------ pages
  function statusBar() {
    const nozzle = shown(r.nozzle_temper, 0), bed = shown(r.bed_temper, 0);
    if (r.twin_live) { const t = r.twin_live, c = {ok:'#31cf50', warn:'#f2a531', bad:'#fb5a22'}[t.banner.tone] ?? '#9aa0a3'; kit.rr(6, 7, 10, 10, 5, c); kit.text(t.tag, 21, 12, {size:11, weight:600, color:c, max:118}); }
    let x = 312;
    icon(kit, 'wifi', x - 6, 12, .55); x -= 20;
    icon(kit, 'camera', x - 6, 13, .7); x -= 16;
    if (a2l) { kit.text('AMS', x - 2, 12, {size:12, align:'right'}); x -= 40; }
    kit.text(`${bed}°C`, x, 12, {size:12, align:'right'}); x -= kit.measure(`${bed}°C`, 12) + 14;
    icon(kit, 'bed', x, 12, .55); x -= 14;
    kit.text(`${nozzle}°C`, x, 12, {size:12, align:'right'}); x -= kit.measure(`${nozzle}°C`, 12) + 14;
    icon(kit, 'nozzle', x, 12, .55);
  }

  function home() {
    if (active() && !ui.menuWhilePrinting) return printing();
    statusBar();
    const recent = reportedJob(jobs(), r);
    if (active()) {
      // While a print runs, the Print Files tile becomes a light progress card; tapping it returns to the printing
      // page. Pause/play and stop sit to its right (forum picture of an A1 mini home screen, Dec 2024).
      kit.tile(8, 28, 200, 128, () => { ui.menuWhilePrinting = false; dirty = true; }, {fill:'#eceeed', r:8});
      const pct = r.twin_live && r.mc_percent == null ? '--' : String(Math.max(0, Math.min(100, r.mc_percent ?? 0)));
      kit.text(pct, 20, 78, {size:38, weight:600, color:C.greenText});
      kit.text('%', 24 + kit.measure(pct, 38, 600), 88, {size:14, weight:600, color:C.greenText});
      if (r.twin_live) { if (r.subtask_name) kit.text(r.subtask_name, 20, 122, {size:11, weight:500, color:'#2b2f2d', max:92}); }
      else if ((r.mc_remaining_time ?? 0) > 0) kit.text(`-${left(r.mc_remaining_time)}`, 20, 122, {size:14, weight:500, color:'#2b2f2d'});
      if (!thumb(recent, 116, 40, 84, 104, !!r.twin_live)) paintUnknownBed(kit, 116, 40, 84, 104, {size:10});
      const st = r.gcode_state, canToggle = st === 'RUNNING' || st === 'PAUSE', live = canToggle || st === 'PREPARE';
      const again = st === 'FINISH' ? offer() : null;   // A1 Reprint: after a finished print it takes the place of pause and stop
      if (again) reprintTile(216, 28, 96, 128, again);
      else {
        kit.tile(216, 28, 96, 60, canToggle ? () => send({print:{command:st === 'PAUSE' ? 'resume' : 'pause', sequence_id:String(Date.now())}}) : null, {disabled:!canToggle});
        if (st === 'PAUSE') { ctx.fillStyle = '#31cf50'; ctx.beginPath(); ctx.moveTo(257, 48); ctx.lineTo(272, 58); ctx.lineTo(257, 68); ctx.closePath(); ctx.fill(); }
        else { ctx.fillStyle = canToggle ? '#f2a531' : C.dim; ctx.beginPath(); ctx.roundRect(255, 49, 4, 18, 1.2); ctx.roundRect(265, 49, 4, 18, 1.2); ctx.fill(); }
        kit.tile(216, 96, 96, 60, live ? () => { ui.dialog = {kind:'stop'}; dirty = true; } : null, {disabled:!live});
        kit.rr(257, 119, 14, 14, 1.2, live ? '#fb5a22' : C.dim);
      }
    } else {
      // A1 Reprint: with an offer, Print Files narrows and the Reprint tile sits on its right.
      const again = offer(), w = again ? 200 : 304, cx = 8 + w / 2;
      kit.tile(8, 28, w, 128, () => go('files'));
      if (!thumb(recent, cx - 60, 34, 120, 92, true)) {
        if (r.twin_live) liveReadings(cx, w);
        else boat(kit, cx, 82, 1.35);
      }
      kit.text('Print Files', cx, 138, {size:13, align:'center'});
      if (again) reprintTile(216, 28, 96, 128, again);
    }
    const tiles = [['Filament', 'spool', () => go('filament')], ['Control', 'sliders', () => go('control')],
      ['Setting', 'gear', () => go('settings')], ['Assistant', 'robot', () => go('assistant')]];
    tiles.forEach(([label, ic, tap], i) => {
      const x = 8 + i * 77;
      kit.tile(x, 164, 71, 68, tap);
      icon(kit, ic, x + 35.5, 188, 1);
      kit.text(label, x + 35.5, 218, {size:12, align:'center'});
    });
  }

  function liveReadings(center, width) {
    const data = [
      ['Nozzle', r.nozzle_temper, r.nozzle_target_temper],
      ['Bed', r.bed_temper, r.bed_target_temper],
    ];
    data.forEach(([name, current, target], i) => {
      const x = center + (i === 0 ? -.23 : .23) * width;
      kit.text(name, x, 60, {size:12, align:'center', color:C.sub});
      kit.text(tempText(current) + ' / ' + tempText(target) + '°C', x, 87,
        {size:16, align:'center', max:width * .43});
    });
    kit.text('Job preview unavailable', center, 110, {size:11, align:'center', color:C.sub});
  }

  function thumb(job, x, y, w, h, imageOnly = false) {
    if (job?.image) {
      let img = thumbs.get(job.image);
      if (!img) { img = new Image(); img.onload = () => { dirty = true; }; img.src = job.image; thumbs.set(job.image, img); }
      if (img.complete && img.naturalWidth) {
        const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
        // Black slicer thumbnails need a contrasting plate against the dark Bambu menu.
        if(job.key?.endsWith('-batch'))kit.rr(x, y, w, h, 8, '#e0e5e3');
        ctx.drawImage(img, x + (w - img.naturalWidth * s) / 2, y + (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
        return true;
      }
    }
    if (imageOnly) return false;
    // neutral plate outline
    kit.stroke('#d9d9d4', 1.2); const cx = x + w / 2, cy = y + h / 2, s = Math.min(w, h) * .28;
    ctx.beginPath(); ctx.moveTo(cx - s, cy); ctx.lineTo(cx, cy - s * .55); ctx.lineTo(cx + s, cy); ctx.lineTo(cx, cy + s * .55); ctx.closePath();
    ctx.moveTo(cx - s, cy); ctx.lineTo(cx - s, cy + s * .5); ctx.lineTo(cx, cy + s * 1.05); ctx.lineTo(cx + s, cy + s * .5); ctx.lineTo(cx + s, cy); ctx.moveTo(cx, cy + s * .55); ctx.lineTo(cx, cy + s * 1.05); ctx.stroke();
  }

  function files() {
    const list = jobs(), page = ui.filePage, pages = Math.max(1, Math.ceil(list.length / 4));
    list.slice(page * 4, page * 4 + 4).forEach((job, i) => {
      const x = 14 + (i % 2) * 124, y = 8 + Math.floor(i / 2) * 116;
      kit.tile(x, y, 116, 88, () => { ui.fileIndex = page * 4 + i; go('preview'); }, {fill:'#1e1f1f'});
      thumb(job, x + 6, y + 4, 104, 80);
      kit.text(job.file, x + 58, y + 100, {size:10, align:'center', max:118});
    });
    kit.back(24, 24, back, {circle:true});
    kit.tile(272, 14, 40, 64, page > 0 ? () => { ui.filePage--; dirty = true; } : null, {disabled:page === 0});
    icon(kit, 'up', 292, 46, .9, page > 0 ? C.text : C.dim);
    kit.text(`${page + 1}/${pages}`, 292, 120, {size:12, align:'center'});
    kit.tile(272, 162, 40, 64, page < pages - 1 ? () => { ui.filePage++; dirty = true; } : null, {disabled:page >= pages - 1});
    icon(kit, 'down', 292, 194, .9, page < pages - 1 ? C.text : C.dim);
  }

  function startPrint() {
    const job = jobs()[ui.fileIndex];
    send({print:{command:'project_file', key:job.key, param:'Metadata/plate_1.gcode', url:`file:///sdcard/${job.file}`,
      subtask_name:job.title, timelapse:ui.timelapse, bed_leveling:a2l ? ui.advanced.abl !== 'Off' : ui.bedLeveling,
      flow_cali:a2l ? ui.advanced.flow !== 'Off' : ui.flowCali, use_ams:Boolean(r.ams), sequence_id:String(Date.now())}});
  }

  function preview() {
    const job = jobs()[ui.fileIndex];
    kit.header({onBack:back, title:job.file, pill:a2l ? 'Next' : 'Print', onPill:() => {
      if (a2l) go('mapping'); else { ui.stack = []; ui.page = 'home'; startPrint(); }
    }});
    icon(kit, 'clock', 196, 56, .7);
    kit.text(job.seconds ? mins(Math.round(job.seconds / 60)) : '--', 206, 56, {size:12});
    icon(kit, 'spool', 262, 56, .55);
    kit.text(job.grams ? `${Math.round(job.grams)}g` : '--', 272, 56, {size:12});
    thumb(job, 8, 64, 150, 150);
    const opt = (label, y, on, tap) => {
      kit.tile(168, y, 144, 40, tap, {fill:on ? '#1e1f1f' : C.tile, stroke:on ? '#d7d7d7' : null});
      kit.text(label, 240, y + 20, {size:12, align:'center', color:on ? C.greenText : C.text, max:136});
    };
    opt('Timelapse', 76, ui.timelapse, () => { ui.timelapse = !ui.timelapse; dirty = true; });
    if (a2l) {
      kit.tile(168, 124, 144, 40, () => go('advanced'));
      kit.text('Advanced Settings  >', 240, 144, {size:12, align:'center'});
    } else {
      opt('Bed leveling', 124, ui.bedLeveling, () => { ui.bedLeveling = !ui.bedLeveling; dirty = true; });
      opt('Dynamic Flow Calibration', 172, ui.flowCali, () => { ui.flowCali = !ui.flowCali; dirty = true; });
    }
  }

  function advanced() {
    kit.header({onBack:back, title:'Settings'});
    [['Auto Heatbed Leveling', 'abl', 58], ['Dynamic Flow Calibration', 'flow', 140]].forEach(([label, key, y]) => {
      kit.text(label, 14, y, {size:13});
      ['Auto', 'On', 'Off'].forEach((choice, i) => {
        const sel = ui.advanced[key] === choice, x = 14 + i * 100;
        kit.tile(x, y + 16, 92, 36, () => { ui.advanced[key] = choice; dirty = true; }, {fill:sel ? '#1e1f1f' : C.tile, stroke:sel ? '#d7d7d7' : null});
        kit.text(choice, x + 46, y + 34, {size:12, align:'center', color:sel ? C.greenText : C.text});
      });
    });
  }

  function mapping() { // A2L: confirm filament mapping, then Print
    const job = jobs()[ui.fileIndex];
    kit.header({onBack:back, title:job.title, pill:'Print', onPill:() => { ui.stack = []; ui.page = 'home'; startPrint(); }});
    kit.text('Use AMS', 14, 58, {size:13});
    kit.toggle(270, 49, Boolean(r.ams), () => {});
    const t = trays()[Number(r.ams?.tray_now ?? 0)] ?? r.vt_tray;
    kit.rr(14, 84, 140, 60, 6, C.tile);
    kit.rr(24, 96, 36, 36, 18, hex(t?.tray_color), '#888');
    kit.text(t?.tray_type ?? 'PLA', 70, 108, {size:13});
    kit.text(`A${Number(r.ams?.tray_now ?? 0) + 1}`, 70, 126, {size:11, color:C.sub});
    kit.text('→', 170, 114, {size:18, color:C.sub});
    kit.rr(190, 84, 120, 60, 6, C.tile);
    kit.text('Filament 1', 250, 104, {size:12, align:'center'});
    kit.text(t?.tray_type ?? 'PLA', 250, 124, {size:11, align:'center', color:C.sub});
  }

  function spoolGfx(x, y, tray, num, numLeft, selected, isNow) {
    const empty = !tray || !tray.tray_type;
    const fill = empty ? '#0e0e0e' : hex(tray.tray_color);
    kit.rr(x, y, 50, 72, 10, '#d9d9d9');
    kit.rr(x + 5, y + 6, 40, 60, 8, fill, selected ? C.green : null, 2);
    const light = parseInt(String(tray?.tray_color ?? '000000').slice(0, 6), 16);
    const dark = ((light >> 16) * .3 + ((light >> 8) & 255) * .59 + (light & 255) * .11) < 140;
    kit.text(empty ? '/' : tray.tray_type, x + 25, y + 36, {size:empty ? 16 : 11, align:'center', color:empty || dark ? '#fff' : '#222'});
    const nx = numLeft ? x - 14 : x + 64;
    kit.rr(nx - 8, y + 28, 16, 16, 8, isNow ? C.green : '#3f4141');
    kit.text(String(num), nx, y + 36.5, {size:10, align:'center'});
    kit.hit(x - 8, y - 2, 70, 78, () => { ui.slot = num - 1; dirty = true; });
  }

  function filament() {
    if (!r.ams) ui.filamentTab = 1;
    kit.header({onBack:back, tabs:a2l ? ['AMS Lite', 'Ext'] : ['AMS', 'Ext'], active:ui.filamentTab, onTab:i => { ui.filamentTab = r.ams ? i : 1; dirty = true; }});
    const now = r.ams ? Number(r.ams.tray_now ?? 255) : r.vt_tray?.loaded ? 254 : 255;
    const loading = [22, 24].includes(r.stg_cur);
    if (ui.filamentTab === 0 && r.ams) {
      kit.rr(98, 60, 12, 168, 4, '#8b8d8d');
      const t = trays();
      const layout = [[0, 40, 56, true], [3, 118, 56, false], [1, 40, 148, true], [2, 118, 148, false]];
      for (const [slot, x, y, left] of layout) spoolGfx(x, y, t[slot], slot + 1, left, ui.slot === slot, now === slot);
      icon(kit, 'extruder', 196, 150, .9);
      if (now !== 255) kit.rr(193, 136, 6, 6, 3, C.green);
    } else {
      const t = r.vt_tray;
      kit.rr(90, 70, 70, 110, 14, '#d9d9d9'); kit.rr(98, 80, 54, 90, 10, hex(t?.tray_color));
      kit.text(t?.tray_type ?? (r.twin_live ? '--' : 'PLA'), 125, 125, {size:13, align:'center'});
      icon(kit, 'extruder', 40, 200, .9);
    }
    const ext = ui.filamentTab === 1, target = ext ? 254 : ui.slot;
    const canLoad = !busy() && !loading && (ext || Boolean(trays()[ui.slot]?.tray_type)) && now !== target;
    const canUnload = !busy() && !loading && now !== 255;
    const btn = (label, y, ok, tap) => { kit.tile(218, y, 94, 42, ok ? tap : null, {disabled:!ok}); kit.text(label, 265, y + 21, {size:13, align:'center', color:ok ? C.text : C.dim}); };
    btn('Load', 56, canLoad, () => { send({print:{command:'ams_change_filament', target, curr_temp:220, tar_temp:220}}); ui.dialog = {kind:'filament'}; });
    btn('Unload', 106, canUnload, () => { send({print:{command:'unload_filament'}}); ui.dialog = {kind:'filament'}; });
    btn('Edit', 156, !busy(), () => { const t = ext ? r.vt_tray : trays()[ui.slot] ?? {}; ui.edit = {tray:ext ? 254 : ui.slot, vendor:0, type:Math.max(0, TYPES.indexOf(t.tray_sub_brands ?? t.tray_type)), color:t.tray_color ?? 'FFFFFFFF', k:t.k ?? .02}; go('edit'); });
  }

  function edit() {
    const e = ui.edit;
    kit.header({onBack:back, title:a2l ? 'Edit' : 'Edit slot', pill:'OK', onPill:() => {
      const type = TYPES[e.type];
      send({print:{command:'ams_filament_setting', ams_id:0, tray_id:e.tray, tray_type:type.split(' ')[0], tray_sub_brands:type, tray_color:e.color, k:e.k}});
      back();
    }});
    kit.text('Filament', 14, 58, {size:12, color:C.sub});
    const drop = (label, x, w, tap) => { kit.tile(x, 70, w, 34, tap); kit.text(label, x + 10, 87, {size:12, max:w - 26}); ctx.fillStyle = C.text; ctx.beginPath(); ctx.moveTo(x + w - 14, 83); ctx.lineTo(x + w - 8, 87); ctx.lineTo(x + w - 14, 91); ctx.fill(); };
    drop(VENDORS[e.vendor], 14, 130, () => { e.vendor = (e.vendor + 1) % VENDORS.length; dirty = true; });
    drop(TYPES[e.type], 152, 156, () => { e.type = (e.type + 1) % TYPES.length; dirty = true; });
    if (a2l) kit.text('SN: sample', 14, 116, {size:10, color:C.dim});
    kit.text('Color', 14, 134, {size:12, color:C.sub});
    kit.tile(14, 146, 60, 34, () => { e.color = SWATCHES[(SWATCHES.indexOf(e.color) + 1) % SWATCHES.length]; dirty = true; });
    kit.rr(22, 153, 30, 20, 4, hex(e.color), '#999');
    kit.text('Dynamic pressure control', 100, 134, {size:12, color:C.sub});
    drop('Default', 100, 130, () => {});
    kit.text(`K ${e.k.toFixed(3)}  N 1.000`, 100, 194, {size:10, color:C.dim});
  }

  function control() {
    kit.header({onBack:back, tabs:['Control', 'XYZ'], active:0, onTab:i => { if (i) { ui.page = 'xyz'; dirty = true; } }});
    const tempTile = (label, ic, x, cur, target, tap) => {
      kit.tile(x, 48, 104, 90, tap);
      icon(kit, ic, x + 18, 72, .8);
      kit.text(label, x + 36, 72, {size:13});
      const now = String(shown(cur, 0)), goal = shown(target, 0);
      kit.text(now, x + 10, 112, {size:22});
      kit.text(`/${goal}°C`, x + 12 + kit.measure(now, 22), 116, {size:10, color:C.sub});
    };
    tempTile('Nozzle', 'nozzle', 8, r.nozzle_temper, r.nozzle_target_temper, () => { ui.temp = {which:'nozzle', value:r.nozzle_target_temper ?? 0, max:a2l ? 300 : 300}; go('dial'); });
    tempTile('Bed', 'bed', 118, r.bed_temper, r.bed_target_temper, () => { ui.temp = {which:'bed', value:r.bed_target_temper ?? 0, max:a2l ? 80 : 100}; go('dial'); });
    const small = (x, ic, label, tap, on) => { kit.tile(x, 146, 66, 86, tap, {fill:on ? '#3a3c3c' : C.tile}); icon(kit, ic, x + 33, 176, .9); if (label) kit.text(label, x + 33, 212, {size:14, align:'center'}); };
    small(8, 'gauge', `${shown(r.spd_mag, 100)}%`, () => go('speed'));
    small(80, 'fan', `${shown(r.cooling_fan_speed, 0)}%`, () => go('fan'));
    const lightOn = r.twin_live ? r.lights_report?.[0]?.mode === 'on' : r.lights_report?.[0]?.mode !== 'off';
    small(152, 'bulb', '', () => send({system:{command:'ledctrl', led_node:'chamber_light', led_mode:lightOn ? 'off' : 'on', led_on_time:500, led_off_time:500, loop_times:0, interval_time:0}}), lightOn);
    kit.rr(232, 48, 80, 184, 8, null, C.line);
    const extrude = dir => () => gcode(`M83\nG1 E${dir * 10} F300`);
    const coldOk = (r.nozzle_temper ?? 0) >= 170;
    kit.tile(244, 54, 56, 56, coldOk ? extrude(1) : null, {r:28, disabled:!coldOk}); icon(kit, 'up', 272, 82, .9, coldOk ? C.text : C.dim);
    kit.rr(266, 126, 12, 16, 3, null, C.text); if (r.ams?.tray_now !== '255') kit.rr(269, 129, 6, 6, 3, C.green);
    kit.text('Extruder', 272, 154, {size:12, align:'center'});
    kit.tile(244, 168, 56, 56, coldOk ? extrude(-1) : null, {r:28, disabled:!coldOk}); icon(kit, 'down', 272, 196, .9, coldOk ? C.text : C.dim);
  }

  function dial() {
    const t = ui.temp, bed = t.which === 'bed';
    kit.header({onBack:back, title:bed ? 'Bed' : 'Nozzle', pill:'OK', onPill:() => { gcode(bed ? `M140 S${t.value}` : `M104 S${t.value}`); back(); }});
    kit.text(`${t.value}°C`, 160, 92, {size:40, align:'center'});
    const steps = bed ? [5, 10] : [5, 30];
    const btn = (delta, x, y) => {
      kit.tile(x, y, 136, 44, () => { t.value = Math.max(0, Math.min(t.max, t.value + delta)); dirty = true; });
      kit.text(`${delta > 0 ? '+' : '-'}${Math.abs(delta)}`, x + 68, y + 22, {size:18, align:'center'});
    };
    btn(steps[0], 18, 130); btn(steps[1], 166, 130); btn(-steps[0], 18, 184); btn(-steps[1], 166, 184);
  }

  function speed() {
    kit.header({onBack:back, title:'Speed'});
    Object.entries(SPEED_LEVELS).forEach(([lvl, {name, pct}], i) => {
      const sel = !r.twin_live && Number(lvl) === (r.spd_lvl ?? 2), y = 48 + i * 47;
      kit.tile(8, y, 304, 40, () => send({print:{command:'print_speed', param:String(lvl)}}), {fill:sel ? '#1e1f1f' : C.tile, stroke:sel ? '#d7d7d7' : null});
      kit.text(`${name} ${pct}%`, 160, y + 20, {size:14, align:'center', color:sel ? C.greenText : C.text});
    });
  }

  function fan() {
    kit.header({onBack:back, title:'Fan'});
    const v = r.cooling_fan_speed ?? 0;
    const num = r.twin_live ? '--' : String(v), nw = kit.measure(num, 40);
    kit.text(num, 160 - 8, 106, {size:40, align:'center'}); kit.text('%', 160 - 8 + nw / 2 + 4, 116, {size:12, color:C.sub});
    const set = value => gcode(`M106 P1 S${Math.round(Math.max(0, Math.min(100, value)) * 2.55)}`);
    kit.tile(8, 179, 95, 54, () => set(v - 10)); kit.text('-', 55.5, 205, {size:28, align:'center'});
    kit.tile(111, 179, 95, 54, () => set(v + 10)); kit.text('+', 158.5, 205, {size:26, align:'center'});
    kit.tile(214, 179, 95, 54, () => set(v > 0 ? 0 : 100));
    kit.toggle(244, 197, v > 0, () => set(v > 0 ? 0 : 100));
  }

  function xyz() {
    kit.header({onBack:() => { ui.page = 'control'; back(); }, tabs:['Control', 'XYZ'], active:1, onTab:i => { if (!i) { ui.page = 'control'; dirty = true; } }});
    kit.rr(8, 48, 206, 184, 6, null, C.line);
    const cx = 111, cy = 140, R = 84, rIn = 32;
    const locked = busy();
    const wedge = (a, label, lx, ly, cmd) => {
      ctx.beginPath(); ctx.arc(cx, cy, R, a - .7, a + .7); ctx.arc(cx, cy, rIn + 6, a + .66, a - .66, true); ctx.closePath();
      ctx.fillStyle = kit.isPressed(lx - 30, ly - 30) ? C.tileHi : '#3a3c3c'; ctx.fill();
      kit.text(label, lx, ly, {size:13, align:'center', color:locked ? C.dim : C.text});
      if (!locked) kit.hit(lx - 30, ly - 30, 60, 60, () => gcode(`G91\nG0 ${cmd} F3000\nG90`));
    };
    wedge(-Math.PI / 2, 'Y', cx, cy - 60, 'Y10'); wedge(Math.PI / 2, '-Y', cx, cy + 60, 'Y-10');
    wedge(0, 'X', cx + 60, cy, 'X10'); wedge(Math.PI, '-X', cx - 60, cy, 'X-10');
    kit.rr(cx - rIn, cy - rIn, rIn * 2, rIn * 2, rIn, '#2a2b2b');
    icon(kit, 'home', cx, cy, 1.3, locked ? C.dim : C.green);
    if (!locked) kit.hit(cx - rIn, cy - rIn, rIn * 2, rIn * 2, () => gcode('G28'));
    kit.rr(222, 48, 90, 184, 6, null, C.line);
    kit.tile(239, 60, 56, 56, locked ? null : () => gcode('G91\nG0 Z10 F600\nG90'), {r:28, disabled:locked}); icon(kit, 'arrowUp', 267, 88, .8, locked ? C.dim : C.text);
    kit.text('Z', 267, 140, {size:13, align:'center'});
    kit.tile(239, 164, 56, 56, locked ? null : () => gcode('G91\nG0 Z-10 F600\nG90'), {r:28, disabled:locked}); icon(kit, 'arrowDown', 267, 192, .8, locked ? C.dim : C.text);
    if (!r.home_flag && !locked) kit.text('Tap home first', 111, 224, {size:10, align:'center', color:C.sub});
  }

  const SETTINGS = [
    [['Account', 'account', 'Log In'], ['WLAN', 'wlan', 'Shop Wi-Fi (sample)'], ['Device', 'device', 'sample'], ['SD Card', 'sd', '3.1/29.5 GB']],
    [['Maintenance', 'maintenance', ''], ['Print Options', 'printOptions', ''], ['AMS options', 'amsOptions', ''], ['Camera Options', 'cameraOptions', '']],
    [['Firmware', 'firmware', a2l ? '01.01.06.00' : '01.09.00.00'], ['Language', 'language', '@lang'], ['Screen Off Time', 'screenOff', '@off'], ['LAN Only Mode', 'lan', '@lan']],
    a2l ? [['Factory Reset', 'factory', ''], ['Regulatory Certification', 'regulatory', '']] : [['Terms of Use', 'terms', ''], ['Factory Reset', 'factory', '']],
  ];
  // Settings-style lists: plain text rows with a thin light line under each, value and ">" at the right
  // (Bambu A1 screen guide pictures, research 2026-12-19).
  function listPage(title, rows, {page, pages, onPage} = {}) {
    kit.header({onBack:back, title});
    rows.forEach((row, i) => {
      const y = 46 + i * 47, w = pages ? 252 : 304;
      if (kit.isPressed(8, y)) kit.rr(8, y, w, 41, 4, C.tileHi);
      kit.hit(8, y, w, 41, row.tap);
      kit.stroke('#6f716f', .8); ctx.beginPath(); ctx.moveTo(12, y + 43.5); ctx.lineTo(8 + w - 4, y + 43.5); ctx.stroke();
      kit.text(row.label, 16, y + 20.5, {size:13, max:150});
      if (row.toggle !== undefined) kit.toggle((pages ? 260 : 312) - 46, y + 11, row.toggle, row.tap);
      else if (row.value !== undefined) kit.text(row.value + (row.tap ? '  >' : ''), (pages ? 252 : 304) - 2, y + 20.5, {size:12, align:'right', color:C.sub, max:120});
      else kit.text('>', (pages ? 252 : 304) - 8, y + 20.5, {size:13, align:'right', color:C.sub});
    });
    if (pages) {
      kit.tile(268, 46, 44, 60, page > 0 ? () => onPage(-1) : null, {disabled:page === 0}); icon(kit, 'up', 290, 76, .8, page > 0 ? C.text : C.dim);
      kit.text(`${page + 1}/${pages}`, 290, 140, {size:12, align:'center'});
      kit.tile(268, 172, 44, 60, page < pages - 1 ? () => onPage(1) : null, {disabled:page >= pages - 1}); icon(kit, 'down', 290, 202, .8, page < pages - 1 ? C.text : C.dim);
    }
  }
  function settings() {
    const p = ui.settingsPage;
    const live = {'@lang':ui.language, '@off':ui.screenOff.replace('min', 'Minutes'), '@lan':ui.lanOnly ? 'On' : 'Off'};
    listPage('Settings', SETTINGS[p].map(([label, page, value]) => ({label, value:(live[value] ?? value) || undefined,
      tap:() => go(page)})), {page:p, pages:4, onPage:d => { ui.settingsPage += d; dirty = true; }});
  }
  // Toggle lists show 4 rows a page with the same up/down arrows as Settings.
  const toggles = (title, obj, keys) => {
    const pages = Math.ceil(keys.length / 4), page = Math.min(ui.togglePage?.[title] ?? 0, pages - 1);
    const turn = d => { ui.togglePage = {...ui.togglePage, [title]:page + d}; dirty = true; };
    listPage(title, keys.slice(page * 4, page * 4 + 4).map(k => ({label:k, toggle:obj[k], tap:() => { obj[k] = !obj[k]; dirty = true; }})), pages > 1 ? {page, pages, onPage:turn} : {});
  };
  function info(title, lines, extra) {
    kit.header({onBack:back, title});
    lines.forEach(([k, v], i) => { kit.text(k, 16, 62 + i * 30, {size:13, color:C.sub}); kit.text(v, 304, 62 + i * 30, {size:13, align:'right', max:180}); });
    extra?.();
  }

  const pages = {
    device:() => info('Device', [['Model', `Bambu Lab ${model}`], ['Printer SN', 'sample (not shown)'], ['AMS SN', r.ams ? 'sample (not shown)' : '-'], ['Camera', 'Online'], ['Printing Time', 'sample']]),
    sd:() => info('SD Card', [['Storage', '3.3/29.58GB']], () => { kit.rr(16, 100, 288, 8, 4, '#3a3c3c'); kit.rr(16, 100, 32, 8, 4, C.green); kit.pill('Format', 30, 180, 120, 34, () => { ui.dialog = {kind:'format'}; dirty = true; }, {fill:C.tile, color:C.text}); kit.pill('Eject', 170, 180, 120, 34, () => {}, {fill:C.tile, color:C.text}); }),
    maintenance:() => listPage('Maintenance', [{label:'Calibration', tap:() => go('calibration')}, {label:'Nozzle', value:ui.nozzle.replace('Stainless steel ', 'Stainless'), tap:() => go('nozzleType')},
      ...(a2l ? [{label:'Nozzle Cold Pull Maintenance', tap:() => go('coldPull')}] : []), {label:'Maintenance Mode', tap:() => go('maintMode')}]),
    nozzleType:() => listPage('Nozzle', ['Stainless steel 0.2mm', 'Stainless steel 0.4mm', 'Hardened steel 0.4mm', 'Hardened steel 0.6mm'].map(n => ({label:n, value:ui.nozzle === n ? '✓' : '', tap:() => { ui.nozzle = n; dirty = true; }}))),
    maintMode:() => { kit.header({onBack:back, title:'Maintenance Mode'}); kit.toggle(270, 56, ui.maintMode, () => { ui.maintMode = !ui.maintMode; dirty = true; }); kit.text('It will enable heating even when the hot end is not installed', 16, 110, {size:11, color:C.sub, max:290}); },
    coldPull:() => { kit.header({onBack:back, title:'Pull Maint...', pill:'Next', onPill:back}); kit.text('Use >30cm light PLA/PETG to clean nozzle', 16, 80, {size:12, max:290}); kit.text('residue and prevent clogging.', 16, 100, {size:12}); kit.text('1. Insert a filament.', 16, 130, {size:12}); },
    calibration:calibration,
    printOptions:() => toggles('Print Options', ui.opts, a2l ? Object.keys(ui.opts) : Object.keys(ui.opts).filter(k => !['Air Printing Detection', 'Heatbed Insulation'].includes(k))),
    amsOptions:() => toggles('AMS Options', ui.amsOpts, ['Read on Startup', 'Read on Insertion', 'Air Printing Detection', 'AMS Filament Backup']),
    cameraOptions:() => toggles('Camera Options', ui.camOpts, Object.keys(ui.camOpts)),
    firmware:() => info('Firmware', [], () => { kit.rr(8, 48, 304, 74, 8, C.tile); kit.text(`OTA:${a2l ? '01.01.06.00' : '01.09.00.00'}`, 20, 72, {size:14}); kit.text('Latest', 20, 100, {size:12, color:C.greenText}); kit.tile(8, 130, 304, 40, () => {}); kit.text('Release Notes', 20, 150, {size:13}); kit.text('>', 300, 150, {size:13, align:'right', color:C.sub}); kit.tile(8, 178, 304, 40, () => {}); kit.text('Update Offline', 20, 198, {size:13}); kit.text('>', 300, 198, {size:13, align:'right', color:C.sub}); }),
    language:() => { kit.header({onBack:back, title:'Select Language'}); LANGS.slice(0, 8).forEach((l, i) => { const x = 8 + (i % 2) * 130, y = 46 + Math.floor(i / 2) * 47, sel = ui.language === l; kit.tile(x, y, 124, 41, () => { ui.language = l; dirty = true; }, {fill:sel ? '#3a3f3b' : C.tile, stroke:sel ? '#ffffff' : null}); kit.text(l, x + 62, y + 20.5, {size:13, align:'center'}); }); kit.text('1/2', 290, 140, {size:12, align:'center', color:C.sub}); },
    screenOff:() => { kit.header({onBack:back, title:'Screen Off Time'}); kit.text('Screen will sleep after:', 16, 66, {size:13, color:C.sub}); ['5 min', '10 min', '15 min'].forEach((v, i) => { const x = 8 + i * 104, sel = ui.screenOff === v; kit.tile(x, 100, 96, 44, () => { ui.screenOff = v; dirty = true; }, {fill:sel ? '#3a3f3b' : C.tile, stroke:sel ? '#ffffff' : null}); kit.text(v, x + 48, 122, {size:13, align:'center'}); }); },
    lan:() => { kit.header({onBack:back, title:'LAN Only'}); kit.text('LAN Only Mode', 16, 64, {size:13}); kit.toggle(270, 55, ui.lanOnly, () => { ui.lanOnly = !ui.lanOnly; dirty = true; }); wrap('Enabling "LAN Only mode" will logout your account and disconnect from the Bambu Lab server.', 16, 178, 290, 10); kit.text('Access Code', 16, 110, {size:13, color:C.sub}); kit.text('•••••••• (sample)', 304, 110, {size:13, align:'right'}); kit.text('IP', 16, 150, {size:13, color:C.sub}); kit.text('sample', 304, 150, {size:13, align:'right'}); },
    account:() => { kit.header({onBack:back, title:'Account'}); kit.rr(105, 56, 110, 110, 8, '#2a2b2b', '#6c6f6f'); kit.text('QR code', 160, 104, {size:12, align:'center', color:C.sub}); kit.text('shows here', 160, 120, {size:12, align:'center', color:C.sub}); kit.text('The real printer shows its login QR code here for the Bambu Handy app.', 160, 190, {size:10, align:'center', color:C.sub, max:300}); },
    wlan:() => { listPage('Network', [{label:'WLAN', value:'Shop Wi-Fi (sample)', tap:() => {}}, {label:'IP', value:'sample'}, {label:'MAC', value:'sample'}]); kit.toggle(270, 11, true, () => {}); },
    terms:() => info('Terms of Use', [['Terms of Use', 'bambulab.com']]),
    regulatory:() => info('Regulatory Certification', [['Model', `Bambu Lab ${model}`]]),
    factory:() => { ui.page = ui.stack.pop() ?? 'settings'; ui.dialog = {kind:'factory'}; (renderers[ui.page] ?? home)(); },
  };

  function calibration() {
    kit.header({onBack:back, title:'Calibration', pill:'Start', onPill:() => {
      const option = (ui.calib.abl ? 2 : 0) | (ui.calib.vib ? 4 : 0) | (ui.calib.noise ? 8 : 0);
      send({print:{command:'calibration', option}}); back();
    }});
    kit.text('Calibration for better printing quality', 16, 56, {size:12, color:C.sub});
    const items = a2l ? [['noise', 'Motor Noise Cancellation (15min)'], ['vib', 'Vibration Compensation (6min)'], ['abl', 'Auto Heatbed Leveling (20min)'], ['abl80', '80°C Heatbed Leveling (33min)']]
      : [['noise', 'Motor Noise Cancellation', 'about 7 minutes'], ['vib', 'Vibration Compensation', 'about 5 minutes'], ['abl', 'Auto Bed Leveling', 'about 15 minutes']];
    items.forEach(([key, label, about], i) => {
      const y = 74 + i * (about ? 44 : 38), on = ui.calib[key];
      if (about) kit.text(about, 44, y + 31, {size:10, color:C.greenText});
      kit.rr(16, y + 6, 18, 18, 3, on ? C.green : null, on ? null : C.sub);
      if (on) { kit.stroke('#fff', 2); ctx.beginPath(); ctx.moveTo(20, y + 15); ctx.lineTo(24, y + 19); ctx.lineTo(30, y + 11); ctx.stroke(); }
      kit.text(label, 44, y + 15, {size:12, max:260});
      kit.hit(8, y, 304, 32, () => { ui.calib[key] = !on; dirty = true; });
    });
    if (busy()) kit.text('Calibration cannot be started during a print.', 160, 226, {size:10, align:'center', color:C.orange});
  }

  function assistant() {
    kit.header({onBack:back, title:'Assistant'});
    if (!r.hms?.length) { robotA1(kit, 160, 108, 2, false); kit.text('No Assistant Message', 160, 172, {size:13, align:'center'}); return; }
    r.hms.forEach((h, i) => { const y = 50 + i * 60; kit.tile(8, y, 304, 54, () => { ui.dialog = {kind:'hms'}; dirty = true; }); icon(kit, 'warning', 26, y + 27, 1, C.orange); kit.text(h.message, 44, y + 27, {size:11, max:260}); });
  }

  // Print picture on the printing page: the real A1 draws the plate's parts flat light grey (not in filament
  // color), cropped to the parts, no plate (photo of a real A1, 19 Dec 2026).
  const greyThumbs = new Map();
  function greyOf(img) {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    let d; try { d = g.getImageData(0, 0, c.width, c.height); } catch { return {img, sx:0, sy:0, sw:c.width, sh:c.height}; }
    const p = d.data; let lo = 255, hi = 0, x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 24) continue;
      const L = .3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2]; lo = Math.min(lo, L); hi = Math.max(hi, L);
      const x = (i / 4) % c.width, y = Math.floor(i / 4 / c.width); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const span = Math.max(1, hi - lo);
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 24) { p[i + 3] = 0; continue; }
      const L = .3 * p[i] + .59 * p[i + 1] + .11 * p[i + 2], v = 112 + (L - lo) / span * 96;
      p[i] = v * .97; p[i + 1] = v; p[i + 2] = v * 1.02;
    }
    g.putImageData(d, 0, 0);
    return x1 < x0 ? {img:c, sx:0, sy:0, sw:c.width, sh:c.height} : {img:c, sx:x0, sy:y0, sw:x1 - x0 + 1, sh:y1 - y0 + 1};
  }
  function greyThumb(job, x, y, w, h) {
    const src = job?.image;
    let g = src && greyThumbs.get(src);
    if (!g && src) {
      let img = thumbs.get(src);
      if (!img) { img = new Image(); img.onload = () => { dirty = true; }; img.src = src; thumbs.set(src, img); }
      if (img.complete && img.naturalWidth) { g = greyOf(img); greyThumbs.set(src, g); }
    }
    if (!g) return thumb(job, x, y, w, h, !!r.twin_live);
    const s = Math.min(w / g.sw, h / g.sh), dw = g.sw * s, dh = g.sh * s;
    ctx.drawImage(g.img, g.sx, g.sy, g.sw, g.sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return true;
  }
  const fit = (str, size, max) => { let s = size; while (s > 10 && kit.measure(str, s, 500) > max) s -= .5; return s; };
  // Status line under the progress bar. "Pause" (green) is from the 19 Dec 2026 photo; the others follow the same
  // pattern from the printer's gcode_state and are not yet checked against a real screen.
  const STATUS = {PAUSE:'Pause', FINISH:'Finish', FAILED:'Failed', IDLE:'Idle'};

  // Printing page, measured from a straightened photo of a real A1 paused at 32 % (19 Dec 2026,
  // reference/a1-printing-screen-real-paused-32pct_2026-12-19.jpg): print picture with a round white back button,
  // "32 %" left and "-2h19m" right over a thin green bar, green status word under it, a column of four tiles
  // (assistant robot, lamp, play/pause, stop) and one tall panel with nozzle, bed, speed and fan.
  const P = {tile:'#262b28', lampOn:'#56616c', sep:'#d9dddd', track:'#e9eded', bar:'#37cf52', status:'#5fd96c', play:'#31cf50', stop:'#fb5a22'};
  function printing() {
    const job = reportedJob(jobs(), r);
    const state = r.gcode_state, preparing = state === 'PREPARE', live = ['RUNNING', 'PAUSE', 'PREPARE'].includes(state);
    const pct = Math.max(0, Math.min(100, r.mc_percent ?? 0)), hms = Boolean(r.hms?.length);
    if (!greyThumb(job, 12, 22, 164, 128) && r.twin_live) paintUnknownBed(kit, 12, 22, 164, 128);
    // round white back button (opens the menu while the print keeps going)
    kit.rr(17.5, 9, 42, 42, 21, kit.isPressed(13, 5) ? '#d5d9d9' : '#f6f8f8');
    kit.stroke('#3b3e3f', 1.5); ctx.beginPath(); ctx.moveTo(42.5, 22.5); ctx.lineTo(34, 31); ctx.lineTo(42.5, 39.5); ctx.stroke();
    kit.hit(13, 5, 51, 51, () => { ui.menuWhilePrinting = true; dirty = true; }, 'back');
    // percent, time left, bar, status word
    kit.text(r.twin_live && r.mc_percent == null ? '-- %' : `${pct} %`, 7, 179, {size:17, weight:500});
    if ((r.mc_remaining_time ?? 0) > 0) kit.text(`-${left(r.mc_remaining_time)}`, 176, 179, {size:17, weight:500, align:'right'});
    kit.rr(7, 186.5, 169, 4.6, 2.3, P.track);
    if (pct > 0) kit.rr(7, 186.5, Math.max(4.6, 169 * pct / 100), 4.6, 2.3, P.bar);
    // Under the bar: white layer count while printing ("3/50"), gray stage text after a circled "?" while getting
    // ready, green "Pause" when paused (research 2026-12-19_sweatshop-a1-screen-firmware-check.md + the photo).
    if (preparing) {
      const stage = STAGE_TEXT[r.stg_cur] || 'Preparing';
      kit.stroke('#a3a3a3', 1.3); ctx.beginPath(); ctx.arc(12, 214, 6, 0, Math.PI * 2); ctx.stroke();
      kit.text('?', 12, 214.5, {size:9, weight:600, align:'center', color:'#a3a3a3'});
      kit.text(stage, 22, 214, {size:fit(stage, 15, 156), weight:500, color:'#a3a3a3'});
    } else if (r.twin_live && ['RUNNING', 'PAUSE'].includes(state)) {
      const layers = layersText(r), label = state === 'PAUSE' ? 'Pause' : r.subtask_name || 'Printing';
      if (layers) kit.text(layers, 173, 214, {size:14, align:'right', color:'#f4f6f6'});
      kit.text(label, 5, 214, {size:15, weight:500, color:state === 'PAUSE' ? P.status : '#f4f6f6', max:layers ? 106 : 172});
    } else if (state === 'RUNNING') kit.text(layersText(r), 5, 214, {size:17, weight:500, color:'#f4f6f6'});
    else {
      // A1 Reprint on a finished or failed print: the button sits on the status line, right of the status word (the real
      // A1's "Printing Complete" page has Reprint; this layout is not yet checked against a real screen). The employee
      // app shows a plain step there instead.
      const status = STATUS[state] ?? '', again = ['FINISH', 'FAILED'].includes(state) ? offer() : null;
      if (again?.kind === 'step') stepText(again.label, 5, 200, 171);
      else kit.text(status, 5, 214, {size:fit(status, 17, again ? 58 : 172), weight:500, color:P.status});
      if (again && again.kind !== 'step') reprintPill(68, 197, 108, 34, again);
    }
    // tile column
    const col = (y, onTap, opts = {}) => kit.tile(184, y, 58, 51, onTap, {r:5, fill:P.tile, ...opts});
    col(8, () => go('assistant')); robotA1(kit, 213, 33, 1, hms);
    const lightOn = r.twin_live ? r.lights_report?.[0]?.mode === 'on' : r.lights_report?.[0]?.mode !== 'off';
    col(63, () => send({system:{command:'ledctrl', led_node:'chamber_light', led_mode:lightOn ? 'off' : 'on', led_on_time:500, led_off_time:500, loop_times:0, interval_time:0}}), {fill:lightOn ? P.lampOn : P.tile});
    icon(kit, 'a1Bulb', 214.5, 87, 1, '#f4f6f6');
    const canToggle = state === 'RUNNING' || state === 'PAUSE';
    col(118, canToggle ? () => send({print:{command:state === 'PAUSE' ? 'resume' : 'pause', sequence_id:String(Date.now())}}) : null, {disabled:!canToggle});
    if (state === 'PAUSE') { ctx.fillStyle = P.play; ctx.beginPath(); ctx.moveTo(210.5, 134.5); ctx.lineTo(226.5, 143.5); ctx.lineTo(210.5, 152.5); ctx.closePath(); ctx.fill(); }
    else { ctx.fillStyle = canToggle ? '#f2a531' : C.dim; ctx.beginPath(); ctx.roundRect(207.5, 135, 4.2, 17, 1.2); ctx.roundRect(219.3, 135, 4.2, 17, 1.2); ctx.fill(); }
    col(173, live ? () => { ui.dialog = {kind:'stop'}; dirty = true; } : null, {disabled:!live});
    kit.rr(206, 191.5, 14, 14, 1.2, live ? P.stop : C.dim);
    // one tall panel: nozzle, bed, speed, fan
    kit.rr(250, 8, 66, 216, 5, P.tile);
    const rows = [[8, 62, 'a1Nozzle', r.twin_live ? shown(r.nozzle_temper, 0) + '/' + shown(r.nozzle_target_temper, 0) + '°C' : `${shown(r.nozzle_temper, 0)}°C`, () => { ui.temp = {which:'nozzle', value:r.nozzle_target_temper ?? 0, max:300}; go('dial'); }],
      [62, 117, 'a1Bed', r.twin_live ? shown(r.bed_temper, 0) + '/' + shown(r.bed_target_temper, 0) + '°C' : `${shown(r.bed_temper, 0)}°C`, () => { ui.temp = {which:'bed', value:r.bed_target_temper ?? 0, max:a2l ? 80 : 100}; go('dial'); }],
      [117, 170, 'a1Gauge', `${shown(r.spd_mag, 100)} %`, () => go('speed')],
      [170, 224, 'a1Fan', `${shown(r.cooling_fan_speed, 0)} %`, () => go('fan')]];
    rows.forEach(([y0, y1, ic, label, tap], i) => {
      if (kit.isPressed(250, y0)) kit.rr(250, y0, 66, y1 - y0, 5, C.tileHi);
      icon(kit, ic, 283, y0 + 16, 1, '#f4f6f6');
      kit.text(label, 283, y0 + 36, {size:fit(label, 16, 60), weight:500, align:'center'});
      if (i < 3) { kit.stroke(P.sep, 1.3); ctx.beginPath(); ctx.moveTo(259, y1); ctx.lineTo(307, y1); ctx.stroke(); }
      kit.hit(250, y0, 66, y1 - y0, tap);
    });
  }

  // ---- A1 Reprint (21 Dec 2026, Claude a1-reprint kit). A tap opens the Reprint sheet (printer-cams/door-reprint.mjs).
  // The tap itself sends nothing, so it doesn't go through allowControl: watch-only people get the sheet with a test
  // button. kind 'help' (no file on this device, the door can't reprint yet) is grey; kind 'step' (employee app) is
  // plain text with nothing to tap.
  function reprintIcon(cx, cy, s, color) {
    kit.stroke(color, 1.8 * s); ctx.beginPath(); ctx.arc(cx, cy, 7 * s, Math.PI * .1, Math.PI * 1.75); ctx.stroke();
    const a = Math.PI * 1.75, x = cx + Math.cos(a) * 7 * s, y = cy + Math.sin(a) * 7 * s;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + 4.5 * s, y + 1.5 * s); ctx.lineTo(x - 1.5 * s, y - 3.5 * s); ctx.lineTo(x - 1 * s, y + 4 * s); ctx.closePath(); ctx.fill();
  }
  function stepText(text, x, y, w, align = 'left') {
    const lines = []; let line = '';
    for (const word of String(text).split(' ')) { const t = line ? line + ' ' + word : word; if (line && kit.measure(t, 13, 500) > w) { lines.push(line); line = word; } else line = t; }
    if (line) lines.push(line);
    lines.forEach((l, i) => kit.text(l, align === 'center' ? x + w / 2 : x, y + i * 14, {size:13, weight:500, align, color:'#f5e6a8'}));
  }
  function reprintTile(x, y, w, h, o) {
    if (o.kind === 'step') { kit.rr(x, y, w, h, 6, null, C.line); stepText(o.label, x + 6, y + 24, w - 12, 'center'); return; }
    const help = o.kind === 'help';
    kit.tile(x, y, w, h, () => { void reprint?.tap(); }, {fill:help ? C.tile : C.green, key:'reprint'});
    reprintIcon(x + w / 2, y + 38, 1.6, '#ffffff');
    kit.text('Reprint', x + w / 2, y + 76, {size:15, weight:600, align:'center'});
    if (help) { kit.text('needs the', x + w / 2, y + 96, {size:13, align:'center', color:C.sub}); kit.text("door's help", x + w / 2, y + 112, {size:13, align:'center', color:C.sub}); }
    else kit.text(o.job, x + w / 2, y + 104, {size:13, align:'center', color:'#e8f8ec', max:w - 10});
  }
  function reprintPill(x, y, w, h, o) {
    const help = o.kind === 'help';
    kit.rr(x, y, w, h, h / 2, kit.isPressed(x, y) ? C.tileHi : help ? C.tile : C.green);
    kit.hit(x, y, w, h, () => { void reprint?.tap(); }, 'reprint');
    if (help) { kit.text('Reprint needs', x + w / 2, y + 10, {size:13, align:'center', weight:500}); kit.text("the door's help", x + w / 2, y + 25, {size:13, align:'center', weight:500}); }
    else { reprintIcon(x + 22, y + h / 2, 1, '#ffffff'); kit.text('Reprint', x + 36, y + h / 2 + .5, {size:15, weight:600}); }
  }

  function dialogs() {
    const d = ui.dialog; if (!d) return;
    if (d.kind === 'filament' && ![22, 24].includes(r.stg_cur) && (r.nozzle_target_temper ?? 0) === 0) { ui.dialog = null; return; }
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, 0, 320, 240);
    kit.hit(0, 0, 320, 240, () => {}, 'modal');
    kit.rr(26, 46, 268, 152, 12, '#3b3d3d');
    if (d.kind === 'hms') {
      const h = r.hms?.[0]; if (!h) { ui.dialog = null; return; }
      icon(kit, 'warning', 46, 70, .9, C.orange);
      kit.text(r.twin_live ? 'Reported alert' : 'Warning', 58, 70, {size:13, weight:500}); kit.text(String(h.code.toString(16)).toUpperCase().padStart(8, '0'), r.twin_live ? 155 : 116, 71, {size:10, color:C.sub});
      wrap(h.message, 40, 98, 240, 12);
      kit.pill('Close', 120, 158, 76, 28, () => { ui.dialog = null; ui.dismissedHms = true; dirty = true; }, {fill:'#3b3d3d', color:'#fff'});
      kit.rr(120, 158, 76, 28, 14, null, '#fff', 1.2);
      if (!r.twin_live) kit.pill('Retry', 206, 158, 76, 28, () => { ui.dialog = null; send({print:{command:'clean_print_error'}}); send({print:{command:'resume'}}); });
    } else if (d.kind === 'stop') {
      icon(kit, 'warning', 46, 74, .9, C.orange);
      wrap('Are you sure you want to stop printing?', 62, 74, 220, 13);
      kit.text('(dialog text not yet verified on the real screen)', 160, 120, {size:9, align:'center', color:C.dim});
      kit.pill('Cancel', 48, 152, 104, 32, () => { ui.dialog = null; dirty = true; }, {fill:C.tile, color:'#fff'});
      kit.pill('Stop', 168, 152, 104, 32, () => { ui.dialog = null; send({print:{command:'stop'}}); }, {fill:C.red, color:'#fff'});
    } else if (d.kind === 'factory' || d.kind === 'format') {
      wrap(d.kind === 'factory' ? 'Restore to factory settings? This may take few minutes. Do you want to continue?'
        : 'Data cannot be recovered after formatting the SD card. Are you sure you want to format?', 44, 76, 232, 13);
      kit.pill('Cancel', 48, 152, 104, 32, () => { ui.dialog = null; dirty = true; }, {fill:'#3b3d3d', color:'#fff'});
      kit.rr(48, 152, 104, 32, 16, null, '#fff', 1.2);
      kit.pill(d.kind === 'factory' ? 'Restore' : 'Format', 168, 152, 104, 32, () => { ui.dialog = null; dirty = true; });
      kit.text('Practice copy: nothing is erased.', 160, 208, {size:9, align:'center', color:C.sub});
    } else if (d.kind === 'filament') {
      const loading = r.stg_cur === 24 || (r.stg_cur !== 22 && r.ams?.tray_tar !== '255');
      kit.text(STAGE_TEXT[r.stg_cur] || (loading ? 'Filament loading' : 'Filament unloading'), 160, 84, {size:14, align:'center', weight:500});
      icon(kit, 'nozzle', 120, 128, .9);
      kit.text(`${shown(r.nozzle_temper, 0)} / ${shown(r.nozzle_target_temper, 0)}°C`, 136, 128, {size:14});
      kit.rr(60, 160, 200, 8, 4, '#2a2b2b');
      const f = Math.min(1, (r.nozzle_temper ?? 0) / Math.max(1, r.nozzle_target_temper ?? 1));
      kit.rr(60, 160, 200 * f, 8, 4, C.green);
    }
  }
  function wrap(text, x, y, w, size) {
    const words = String(text).split(' '); let line = '', yy = y;
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (kit.measure(test, size) > w && line) { kit.text(line, x, yy, {size}); line = word; yy += size + 4; } else line = test;
    }
    if (line) kit.text(line, x, yy, {size});
  }

  const renderers = {home, files, preview, advanced, mapping, filament, edit, control, dial, speed, fan, xyz, settings, assistant, ...pages};
  function render(force = false) {
    if (!dirty && !force) return false;
    dirty = false;
    kit.begin();
    if (noCurrentReading(r)) {
      kit.text(r.twin_live.offline ? 'Printer offline' : 'No recent status', 160, 101, {size:20, align:'center'});
      kit.text('Waiting for the printer to report', 160, 132, {size:13, align:'center', color:C.sub});
    } else {
      (renderers[ui.page] ?? home)();
      dialogs();
    }
    kit.end();
    return true;
  }
  return {
    canvas:kit.canvas, render, aspect:320 / 240,
    tap(u, v) { const ok = kit.tap(u, v); dirty = true; return ok; },
    press(u, v) { kit.press(u, v); dirty = true; },
    release() { kit.release(); dirty = true; },
    markDirty() { dirty = true; },
    state:() => ({page:ui.page, dialog:ui.dialog?.kind ?? null, hits:kit.hitList(), reprint:offer()?.kind ?? null}),
    goHome() { ui.page = 'home'; ui.stack = []; ui.dialog = null; dirty = true; },
  };
}
