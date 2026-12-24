import {createKit, icon, BAMBU_FONT, BAMBU_PALETTE} from './screen-kit.mjs';
import {bus, topic} from './uns.mjs';
import {allowControl} from './control-gate.mjs';
import {reportedJob, noCurrentReading, tempText, layersText, paintUnknownBed} from './screen-readings.mjs';

// Shared wide layout for the H2D and X1 Carbon. The controls and telemetry
// shown below are the parts of the panel that the Twin can report or simulate.
const W = 640, H = 360;
const stateLabels = {RUNNING:'Printing', PAUSE:'Paused', PREPARE:'Preparing', FINISH:'Finished', FAILED:'Print failed', IDLE:'Idle'};

export function createEnclosedScreen({printer, jobs}) {
  const {id, model} = printer.machine;
  const dual = model === 'H2D';
  const kit = createKit({width:W, height:H, scale:2, font:BAMBU_FONT, palette:BAMBU_PALETTE});
  const {C, ctx} = kit;
  let page = 'Home', dirty = true, confirming = false;
  let report = bus.get(topic.report(id)) ?? {};
  const pictures = new Map();

  bus.subscribe(topic.report(id), message => {
    report = message.value;
    if (noCurrentReading(report)) { page = 'Home'; confirming = false; }
    dirty = true;
  });

  function send(command, extra = {}) {
    if (!noCurrentReading(report) && allowControl()) bus.publish(topic.command(id), {print:{command, ...extra}}, {retain:false});
  }

  function preview(job) {
    if (job?.image) {
      if (!pictures.has(job.image)) {
        const img = new Image();
        img.onload = () => { dirty = true; };
        img.src = job.image;
        pictures.set(job.image, img);
      }
      const img = pictures.get(job.image);
      if (img.complete && img.naturalWidth) {
        const scale = Math.min(245 / img.naturalWidth, 183 / img.naturalHeight);
        const width = img.naturalWidth * scale, height = img.naturalHeight * scale;
        kit.rr(108, 62, 257, 195, 9, '#eaf0ed');
        ctx.drawImage(img, 236 - width / 2, 159 - height / 2, width, height);
        return;
      }
    }
    paintUnknownBed(kit, 108, 62, 257, 195, {size:20});
  }

  function readings() {
    const rows = dual ? [
      ['Nozzle reading', 'nozzle', report.nozzle_temper, report.nozzle_target_temper],
      ['Second nozzle', 'nozzle'],
      ['Bed', 'bed', report.bed_temper, report.bed_target_temper],
      ['Chamber', 'bed'],
    ] : [
      ['Nozzle', 'nozzle', report.nozzle_temper, report.nozzle_target_temper],
      ['Bed', 'bed', report.bed_temper, report.bed_target_temper],
    ];
    for (const [i, [label, glyph, current, target]] of rows.entries()) {
      const y = 62 + i * 53;
      kit.rr(380, y, 244, 45, 7, C.tile);
      icon(kit, glyph, 401, y + 22, .8, C.sub);
      kit.text(label, 417, y + 22, {size:14});
      kit.text(tempText(current) + ' / ' + tempText(target) + '°C', 612, y + 22, {size:16, align:'right'});
    }
  }

  function navigation() {
    const entries = [['Home','robot'], ['Controls','sliders'], [dual ? 'Filament' : 'Files', dual ? 'spool' : 'bed'], ['Settings','gear'], ['Alerts','warning']];
    for (const [i, [label, glyph]] of entries.entries()) {
      const y = 54 + i * 58;
      kit.tile(8,y,85,52, () => { page = label; dirty = true; }, {fill:page === label ? C.tileHi : C.tile, key:label});
      icon(kit, glyph, 50, y + 17, .8, label === 'Alerts' && report.hms?.length ? C.orange : C.text);
      kit.text(label, 50, y + 39, {size:12, align:'center'});
    }
  }

  function progress() {
    const pct = report.mc_percent, layers = layersText(report);
    const state = report.gcode_state;
    kit.text(Number.isFinite(pct) ? pct + '%' : '—', 108, 281, {size:22, weight:600});
    kit.text(layers, 366, 283, {size:14, align:'right', color:C.sub});
    kit.rr(108, 300, 257, 7, 3.5, C.line);
    if (pct > 0) kit.rr(108, 300, 257 * Math.min(pct, 100) / 100, 7, 3.5, C.green);
    kit.text(report.subtask_name || stateLabels[state] || 'Waiting', 108, 328, {size:15, max:255});
    const held = report.twin_live?.held;
    if (!held && ['RUNNING','PAUSE'].includes(state)) {
      const paused = state === 'PAUSE';
      kit.pill(paused ? 'Resume' : 'Pause', 380, 295, 116, 44, () => send(paused ? 'resume' : 'pause'), {size:15});
    }
    if (['RUNNING','PAUSE','PREPARE'].includes(state)) {
      kit.pill('Stop', 504, 295, 120, 44, () => { confirming = true; dirty = true; }, {size:15});
    }
  }

  function render(force = false) {
    if (!dirty && !force) return false;
    dirty = false;
    kit.begin();
    kit.text(dual ? 'Bambu Lab H2D' : 'Bambu Lab X1 Carbon', 18, 25, {size:21, weight:600});
    if (noCurrentReading(report)) {
      kit.text(report.twin_live.offline ? 'Printer offline' : 'No recent status', 320, 168, {size:30, align:'center'});
      kit.text('Waiting for the printer to report', 320, 209, {size:17, align:'center', color:C.sub});
    } else {
      const live = report.twin_live;
      kit.text(live?.tag || 'Practice', 622, 25, {size:16, align:'right', color:live?.banner.tone === 'bad' ? C.orange : C.sub});
      navigation();
      if (page === 'Home' || page === 'Controls') { preview(reportedJob(jobs(), report)); readings(); progress(); }
      if (page === 'Alerts') {
        kit.text('Printer alerts', 109, 76, {size:23, weight:600});
        const lines = (report.hms ?? []).map(alert => String(alert.code) + ' · ' + (alert.message || 'Reported alert'));
        if (!lines.length) lines.push(live?.detail || 'No alerts reported');
        lines.slice(0, 6).forEach((line, i) => kit.text(line, 109, 115 + i * 32, {size:15, color:C.sub, max:507}));
      }
      if (page === 'Files') {
        kit.text('Print files', 109, 76, {size:23, weight:600});
        const list = report.twin_live ? [reportedJob(jobs(), report)].filter(Boolean) : jobs();
        if (!list.length) kit.text('No matching job file', 109, 118, {size:16, color:C.sub});
        list.slice(0, 4).forEach((job, i) => kit.text(job.title, 109, 118 + i * 40, {size:16, max:505}));
      }
      if (page === 'Filament') {
        kit.text('Filament', 109, 76, {size:23, weight:600});
        const trays = report.ams?.ams?.flatMap(unit => unit.tray ?? []) ?? [];
        if (!trays.length) kit.text('No filament readings', 109, 118, {size:16, color:C.sub});
        trays.slice(0, 4).forEach((tray, i) => kit.text((i + 1) + ' · ' + (tray.tray_type || 'Empty'), 109, 118 + i * 40, {size:16}));
      }
      if (page === 'Settings') {
        kit.text('Printer settings', 109, 76, {size:23, weight:600});
        kit.text('Open Controls to view temperatures and print state.', 109, 118, {size:16, color:C.sub});
      }
      if (confirming) {
        kit.rr(0, 0, W, H, 0, '#0009');
        kit.hit(0, 0, W, H, () => {});
        kit.rr(140, 95, 360, 170, 13, C.tile);
        kit.text('Stop this print?', 320, 144, {size:24, align:'center'});
        kit.pill('Cancel', 167, 195, 144, 44, () => { confirming = false; dirty = true; }, {size:16});
        kit.pill('Stop', 329, 195, 144, 44, () => { confirming = false; dirty = true; send('stop'); }, {size:16});
      }
    }
    kit.end();
    return true;
  }

  return {
    canvas:kit.canvas, aspect:W / H, render,
    tap(u, v) { const ok = kit.tap(u, v); dirty = true; return ok; },
    press(u, v) { kit.press(u, v); dirty = true; },
    release() { kit.release(); dirty = true; },
    markDirty() { dirty = true; },
    state:() => ({page, dialog:confirming ? 'stop' : null, hits:kit.hitList()}),
    goHome() { page = 'Home'; confirming = false; dirty = true; },
  };
}
