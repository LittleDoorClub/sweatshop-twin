// ELEGOO OrangeStorm Giga touchscreen (7 in, landscape, light theme, Klipper host).
// Built from AI_SKILLS/research/2026-12-18_sweatshop-h2d-giga-touchscreen-spec.md, part 2.
// Resolution is not published; 800x480 is assumed. Unverified parts are marked on screen.
import {createKit, icon} from './screen-kit.mjs';
import {reportedJob, noCurrentReading, tempText, layersText, paintUnknownBed} from './screen-readings.mjs';
import {bus, topic} from './uns.mjs';
import {allowControl} from './control-gate.mjs';
import {STAGE_TEXT} from './printer-device.mjs';

const G = {bg1:'#eaf3f8', bg2:'#dcebf3', card:'rgba(255,255,255,.82)', cardHi:'#ffe3cc', orange:'#e8701a', text:'#2b2f33', sub:'#6b7480', line:'#c8d6df', green:'#2e9d57', red:'#d23a2a', blue:'#2f7fc1'};
const W = 800, H = 480;
const hm = sec => `${Math.floor(sec / 3600)}h ${Math.floor(sec % 3600 / 60)}m`;

export function createGigaScreen({printer, jobs}) {
  const id = printer.machine.id;
  const kit = createKit({width:W, height:H, scale:1.5});
  const {ctx} = kit;
  const send = payload => { if (allowControl()) bus.publish(topic.command(id), payload, {retain:false}); }; // only Gabe controls the real printers in Gabe's copy
  const gcode = line => send({print:{command:'gcode_line', param:line + ' \n', sequence_id:String(Date.now())}});
  let r = bus.get(topic.report(id)) ?? {}, dirty = true;
  const history = [];
  let lastSample = 0;
  const ui = {tab:'home', page:null, settingsTab:0, filePage:0, step:1, zStep:.01, ratio:5, dialog:null, level:null, zOffset:1.635,
    fanOn:false, nozzleAdjust:false, speedAdaptive:false, opts:{'Filament Detection':true, 'Key Sound':true, 'Power Loss Recovery':true, 'Speed Adaptive Mode':false, 'Input Shaping':true}};
  bus.subscribe(topic.report(id), m => {
    const before = r.gcode_state;
    r = m.value; dirty = true;
    const now = performance.now();
    if (r.twin_live) history.length = 0;
    else if (now - lastSample > 1000) { lastSample = now; history.push([r.nozzle_temper ?? 0, r.bed_temper ?? 0]); if (history.length > 120) history.shift(); }
    if (noCurrentReading(r)) { ui.dialog = null; ui.page = null; ui.tab = 'home'; ui.level = null; }
    if (before !== r.gcode_state && ['PREPARE', 'RUNNING'].includes(r.gcode_state)) { ui.tab = 'print'; ui.page = null; }
  });
  const busy = () => ['PREPARE', 'RUNNING', 'PAUSE'].includes(r.gcode_state);
  const pictures = new Map();
  const picture = (src, x, y, w, h) => {
    let img = pictures.get(src);
    if (!img) { img = new Image(); img.onload = () => { dirty = true; }; img.src = src; pictures.set(src, img); }
    if (!img.complete || !img.naturalWidth) return false;
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    ctx.drawImage(img, x + (w - img.naturalWidth * s) / 2, y + (h - img.naturalHeight * s) / 2, img.naturalWidth * s, img.naturalHeight * s);
    return true;
  };
  const card = (x, y, w, h, tap, {fill = G.card, stroke = G.line, r:rad = 10} = {}) => {
    const down = tap && kit.isPressed(x, y);
    kit.rr(x, y, w, h, rad, down ? G.cardHi : fill, stroke, 1);
    if (tap) kit.hit(x, y, w, h, tap);
  };
  const btn = (label, x, y, w, h, tap, {primary = false, size = 18, disabled = false} = {}) => {
    card(x, y, w, h, disabled ? null : tap, {fill:primary ? G.orange : G.card, stroke:primary ? G.orange : G.line});
    kit.text(label, x + w / 2, y + h / 2 + 1, {size, align:'center', color:disabled ? '#a8b0b8' : primary ? '#fff' : G.text, weight:primary ? 600 : 400});
  };
  // A missing reading from a real printer stays unknown.
  const liveTag = () => { const t = r.twin_live; return t ? [t.tag, {ok:'#1f9d3a', warn:'#b86a00', bad:'#d23a2a'}[t.banner.tone] ?? G.sub] : null; };
  const shownTemp = value => tempText(r.twin_live ? value : value ?? 0);
  const temps = () => [`${shownTemp(r.nozzle_temper)}°C/${shownTemp(r.nozzle_target_temper)}°C`,
    `${shownTemp(r.bed_temper)}°C/${shownTemp(r.bed_target_temper)}°C`];

  function background() {
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, G.bg1); g.addColorStop(1, G.bg2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function topBar(title, sub) {
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(0, 0, W, 34);
    const [n, b] = temps();
    icon(kit, 'nozzle', 18, 17, .6, G.text); kit.text(n, 30, 17, {size:14, color:G.text});
    icon(kit, 'bed', 150, 17, .6, G.text); kit.text(b, 162, 17, {size:14, color:G.text});
    kit.text(title, W / 2, sub ? 12 : 17, {size:16, align:'center', color:G.text, weight:600});
    if (sub) kit.text(sub, W / 2, 27, {size:11, align:'center', color:G.sub});
    icon(kit, 'wifi', 630, 19, .6, G.text);
    const tag = liveTag();
    if (tag) kit.text(tag[0], 790, 17, {size:14, align:'right', color:tag[1], weight:600, max:150}); else kit.text('IP: 192.168.x.x', 790, 17, {size:14, align:'right', color:G.text});
  }
  function nav() {
    const tabs = [['home', 'Home page', 'home'], ['print', 'Print', 'nozzle'], ['prepare', 'Prepare', 'sliders'], ['settings', 'Settings', 'gear'], ['level', 'Level', 'bed']];
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(0, 426, W, 54);
    tabs.forEach(([key, label, ic], i) => {
      const x = i * 160, on = ui.tab === key;
      if (on) kit.rr(x + 6, 430, 148, 46, 10, G.orange);
      icon(kit, ic, x + 50, 453, .85, on ? '#fff' : G.text);
      kit.text(label, x + 66, 453, {size:15, color:on ? '#fff' : G.text, weight:on ? 600 : 400});
      kit.hit(x, 426, 160, 54, () => { ui.tab = key; ui.page = null; dirty = true; });
    });
  }

  function home() {
    topBar('Home page'); nav();
    card(12, 44, 410, 372, null);
    const gx = 56, gy = 60, gw = 350, gh = 320, labels = [300, 255, 210, 165, 120, 75, 30, -15];
    ctx.strokeStyle = G.line; ctx.lineWidth = 1;
    for (let i = 0; i <= 10; i++) { ctx.beginPath(); ctx.moveTo(gx + i * gw / 10, gy); ctx.lineTo(gx + i * gw / 10, gy + gh); ctx.stroke(); }
    labels.forEach((v, i) => { const y = gy + i * gh / 7; ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); ctx.stroke(); kit.text(String(v), gx - 6, y, {size:11, align:'right', color:G.sub}); });
    const plot = (idx, color) => {
      if (history.length < 2) return;
      ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.beginPath();
      history.forEach((h, i) => { const x = gx + gw * i / 119, y = gy + gh * (300 - h[idx]) / 315; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    };
    plot(0, G.orange); plot(1, G.blue);
    kit.text('nozzle', gx + 8, 400, {size:11, color:G.orange}); kit.text('bed', gx + 60, 400, {size:11, color:G.blue});
    card(434, 44, 354, 372, null);
    kit.text('OrangeStorm Giga', 611, 72, {size:22, align:'center', color:G.orange, weight:600});
    ['D1', 'D2', 'D3', 'D4'].forEach((d, i) => {
      const x = 452 + i * 82; card(x, 96, 72, 56, null, {fill:i === 0 ? '#fff' : 'rgba(255,255,255,.45)'});
      icon(kit, 'nozzle', x + 22, 124, .7, i === 0 ? G.orange : '#a8b0b8'); kit.text(d, x + 46, 124, {size:14, color:i === 0 ? G.text : '#a8b0b8'});
    });
    [1, 2, 3, 4].forEach((z, i) => { const x = 452 + i * 82; card(x, 162, 72, 50, null); icon(kit, 'bed', x + 24, 187, .65, G.text); kit.text(String(z), x + 48, 187, {size:15, color:G.text}); });
    kit.text('Heads 2-4 and zones: not linked yet', 611, 226, {size:13, align:'center', color:G.sub});
    const fanOn = (r.cooling_fan_speed ?? 0) > 0, ledOn = (r.twin_live ? r.lights_report?.[0]?.mode === 'on' : r.lights_report?.[0]?.mode !== 'off');
    kit.text('Fan', 470, 266, {size:16, color:G.text});
    btn(r.twin_live && r.cooling_fan_speed == null ? '--' : fanOn ? 'ON' : 'OFF', 520, 248, 84, 36, () => gcode(fanOn ? 'M107' : 'M106 S255'), {primary:fanOn, size:15});
    kit.text('LED', 630, 266, {size:16, color:G.text});
    btn(r.twin_live && !r.lights_report ? '--' : ledOn ? 'ON' : 'OFF', 680, 248, 84, 36, () => send({system:{command:'ledctrl', led_node:'chamber_light', led_mode:ledOn ? 'off' : 'on'}}), {primary:ledOn, size:15});
    const [n, b] = temps();
    icon(kit, 'nozzle', 478, 340, .8, G.text); kit.text(n, 494, 340, {size:18, color:G.text});
    icon(kit, 'bed', 638, 340, .8, G.text); kit.text(b, 654, 340, {size:18, color:G.text});
    if (busy()) btn('Back to printing', 480, 370, 262, 36, () => { ui.tab = 'print'; dirty = true; }, {primary:true, size:15});
  }

  function fileList() {
    topBar('Print', 'USB drive'); nav();
    const list = jobs(), per = 4, pages = Math.max(1, Math.ceil(list.length / per));
    list.slice(ui.filePage * per, ui.filePage * per + per).forEach((job, i) => {
      const y = 48 + i * 90;
      card(70, y, 660, 80, () => send({print:{command:'project_file', key:job.key, param:job.file, url:`file:///usb/${job.file}`, subtask_name:job.title}}));
      icon(kit, 'nozzle', 104, y + 40, 1.1, G.orange);
      kit.text(job.file, 134, y + 30, {size:17, color:G.text, max:560});
      kit.text(job.seconds ? hm(job.seconds) : 'Time read from file when it opens', 134, y + 56, {size:13, color:G.sub});
    });
    btn('<', 14, 180, 46, 70, ui.filePage > 0 ? () => { ui.filePage--; dirty = true; } : null, {disabled:ui.filePage === 0});
    btn('>', 740, 180, 46, 70, ui.filePage < pages - 1 ? () => { ui.filePage++; dirty = true; } : null, {disabled:ui.filePage >= pages - 1});
  }

  function printing() {
    const job = reportedJob(jobs(), r);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(0, 0, W, 34);
    icon(kit, 'wifi', 18, 19, .6, G.text);
    { const tag = liveTag(); if (tag) kit.text(tag[0], 32, 17, {size:18, color:tag[1], weight:600, max:235}); else kit.text('IP: 192.168.x.x', 32, 17, {size:14, color:G.text}); }
    kit.text('Printing', W / 2, 11, {size:18, align:'center', color:G.text, weight:600});
    kit.text(r.twin_live ? (r.subtask_name || '--') : `sda1/${job?.file ?? ''}`, W / 2, 27, {size:15, align:'center', color:G.sub, max:420});
    kit.rr(758, 4, 26, 26, 13, null, G.text, 1.4); icon(kit, 'gear', 771, 17, .45, G.text);
    card(12, 46, 330, 330, null, {fill:'#fff'});
    if (!(job?.image && picture(job.image, 30, 56, 294, 262))) {
      if (r.twin_live) paintUnknownBed(kit, 30, 56, 294, 262, {size:25});
      else {
        // fallback while the picture loads: orange isometric block
        ctx.fillStyle = '#f6b37d'; ctx.beginPath(); ctx.moveTo(177, 130); ctx.lineTo(267, 175); ctx.lineTo(177, 220); ctx.lineTo(87, 175); ctx.fill();
        ctx.fillStyle = '#e8701a'; ctx.beginPath(); ctx.moveTo(87, 175); ctx.lineTo(177, 220); ctx.lineTo(177, 290); ctx.lineTo(87, 245); ctx.fill();
        ctx.fillStyle = '#c75d12'; ctx.beginPath(); ctx.moveTo(267, 175); ctx.lineTo(177, 220); ctx.lineTo(177, 290); ctx.lineTo(267, 245); ctx.fill();
      }
    }
    const pct = r.mc_percent ?? 0, pos = r.twin_live ? ['--', '--', '--'] : (r.position_mm ?? [0, 0, 0]).map(v => v.toFixed(2));
    kit.rr(24, 330, 306, 10, 5, '#e3e9ee');
    if (pct > 0) kit.rr(24, 330, Math.max(10, 306 * pct / 100), 10, 5, G.orange);
    kit.text(r.twin_live && r.mc_percent == null ? '--%' : `${pct}%`, 24, 358, {size:14, color:G.text});
    kit.text(`X[${pos[0]}] Y[${pos[1]}] Z[${pos[2]}]`, 177, 358, {size:11, align:'center', color:G.text});
    kit.text(r.twin_live && !Number.isFinite(r.mc_remaining_time) ? '—' : hm((r.mc_remaining_time ?? 0) * 60), 330, 358, {size:14, align:'right', color:G.text});
    if (r.gcode_state === 'PREPARE') kit.text(STAGE_TEXT[r.stg_cur] ?? 'Heating', 177, 72, {size:14, align:'center', color:G.orange});
    const rows = [['clock', hm(r.print_elapsed_s ?? 0)], ['gauge', `${r.spd_mag ?? 100}%`], ['layers', `${r.layer_num ?? 0}/${r.total_layer_num ?? 0}`], ['feed', `${Math.round(r.feed_mm_s ?? 0)}mm/s`]];
    if (r.twin_live) {
      rows[0][1] = '—';
      rows[1][1] = Number.isFinite(r.spd_mag) ? r.spd_mag + '%' : '—';
      rows[2][1] = layersText(r) || '—';
      rows[3][1] = '—';
    }
    rows.forEach(([ic, v], i) => {
      const y = 56 + i * 80; card(352, y, 110, 70, null);
      if (ic === 'layers') { kit.stroke(G.text, 1.4); for (const d of [0, 5, 10]) { ctx.beginPath(); ctx.moveTo(364, y + 30 + d); ctx.lineTo(374, y + 25 + d); ctx.lineTo(384, y + 30 + d); ctx.lineTo(374, y + 35 + d); ctx.closePath(); ctx.stroke(); } }
      else if (ic === 'feed') { kit.stroke(G.text, 1.6); ctx.beginPath(); ctx.moveTo(364, y + 35); ctx.lineTo(384, y + 35); ctx.moveTo(378, y + 29); ctx.lineTo(384, y + 35); ctx.lineTo(378, y + 41); ctx.stroke(); }
      else icon(kit, ic, 374, y + 35, .75, G.text);
      kit.text(v, 392, y + 35, {size:20, color:G.text, max:68});
    });
    [0, 1, 2, 3].forEach(i => {
      const y = 56 + i * 80;
      card(472, y, 150, 70, null, {stroke:i === 0 ? G.red : G.line});
      icon(kit, 'nozzle', 492, y + 35, .7, i ? '#a8b0b8' : G.text);
      kit.text(i ? (r.twin_live ? '--' : '0°C/0°C') : temps()[0], 508, y + 35, {size:19, color:i ? '#677480' : G.text, max:110});
      card(632, y, 156, 70, null);
      icon(kit, 'bed', 652, y + 35, .7, G.text);
      kit.text(i && r.twin_live ? '—' : temps()[1], 668, y + 35, {size:19, color:G.text, max:112});
    });
    const live = busy();
    const lightOn = (r.twin_live ? r.lights_report?.[0]?.mode === 'on' : r.lights_report?.[0]?.mode !== 'off');
    card(352, 384, 110, 52, () => send({system:{command:'ledctrl', led_node:'chamber_light', led_mode:lightOn ? 'off' : 'on'}}), {fill:lightOn ? G.cardHi : G.card}); icon(kit, 'bulb', 407, 410, .85, G.text);
    card(472, 384, 150, 52, () => { ui.page = 'settings'; dirty = true; }); icon(kit, 'gear', 547, 410, .9, G.text);
    card(632, 384, 76, 52, live && r.gcode_state !== 'PREPARE' ? () => send({print:{command:r.gcode_state === 'PAUSE' ? 'resume' : 'pause'}}) : null);
    if (r.gcode_state === 'PAUSE') { ctx.fillStyle = G.green; ctx.beginPath(); ctx.moveTo(662, 398); ctx.lineTo(680, 410); ctx.lineTo(662, 422); ctx.fill(); }
    else { ctx.fillStyle = live ? G.text : '#a8b0b8'; ctx.fillRect(661, 398, 5, 24); ctx.fillRect(673, 398, 5, 24); }
    card(712, 384, 76, 52, live ? () => { ui.dialog = 'stop'; dirty = true; } : null); kit.rr(740, 400, 20, 20, 3, live ? G.red : '#a8b0b8');
    if (!live) btn('Done', 12, 384, 330, 52, () => { ui.tab = 'home'; dirty = true; }, {primary:true});
  }

  function printSettings() {
    topBar('Print Settings');
    kit.text(r.twin_live ? 'Z offset -- mm' : `Z offset ${(r.z_offset ?? 0).toFixed(2)} mm`, 120, 70, {size:17, align:'center', color:G.text});
    btn('Z+', 30, 90, 84, 56, () => gcode(`SET_GCODE_OFFSET Z_ADJUST=${ui.zStep} MOVE=1`));
    btn('Z-', 126, 90, 84, 56, () => gcode(`SET_GCODE_OFFSET Z_ADJUST=-${ui.zStep} MOVE=1`));
    [.01, .05].forEach((st, i) => btn(String(st), 30 + i * 96, 158, 84, 44, () => { ui.zStep = st; dirty = true; }, {primary:ui.zStep === st, size:15}));
    kit.text(r.twin_live ? 'Print speed --%' : `Print speed ${r.spd_mag ?? 100}%`, 400, 70, {size:17, align:'center', color:G.text});
    btn('Print speed+', 290, 90, 106, 56, () => gcode(`M220 S${(r.spd_mag ?? 100) + ui.ratio}`), {size:14});
    btn('Print speed-', 404, 90, 106, 56, () => gcode(`M220 S${Math.max(10, (r.spd_mag ?? 100) - ui.ratio)}`), {size:14});
    kit.text(r.twin_live ? 'Extrusion flow --%' : `Extrusion flow ${r.flow_ratio ?? 100}%`, 660, 70, {size:17, align:'center', color:G.text});
    btn('Extrusion flow rate+', 540, 90, 116, 56, () => gcode(`M221 S${(r.flow_ratio ?? 100) + ui.ratio}`), {size:12});
    btn('Extrusion flow rate-', 664, 90, 116, 56, () => gcode(`M221 S${Math.max(50, (r.flow_ratio ?? 100) - ui.ratio)}`), {size:12});
    kit.text('Ratio settings', 290, 230, {size:16, color:G.text});
    [1, 5, 10, 25].forEach((v, i) => btn(`${v}%`, 290 + i * 92, 248, 82, 46, () => { ui.ratio = v; dirty = true; }, {primary:ui.ratio === v, size:15}));
    kit.text('Nozzle adjustment', 30, 336, {size:16, color:G.text}); kit.toggle(200, 327, ui.nozzleAdjust, () => { ui.nozzleAdjust = !ui.nozzleAdjust; dirty = true; });
    kit.text('Speed adaptive', 290, 336, {size:16, color:G.text}); kit.toggle(420, 327, ui.speedAdaptive, () => { ui.speedAdaptive = !ui.speedAdaptive; dirty = true; });
    btn('Back', 620, 396, 160, 56, () => { ui.page = null; dirty = true; });
  }

  function prepare() {
    topBar('Prepare'); nav();
    kit.text('Move axes (layout not yet verified on the real screen)', 400, 52, {size:11, align:'center', color:G.sub});
    const locked = busy();
    const jog = (label, x, y, cmd) => btn(label, x, y, 84, 64, locked ? null : () => gcode(`G91\nG0 ${cmd}${ui.step * (label.includes('-') ? -1 : 1)} F6000\nG90`), {disabled:locked});
    jog('Y+', 120, 70, 'Y'); jog('X-', 30, 142, 'X'); jog('X+', 210, 142, 'X'); jog('Y-', 120, 214, 'Y');
    btn('Home', 120, 142, 84, 64, locked ? null : () => gcode('G28'), {primary:true, size:16, disabled:locked});
    jog('Z+', 320, 70, 'Z'); jog('Z-', 320, 214, 'Z');
    [1, 10, 50].forEach((st, i) => btn(`${st}mm`, 30 + i * 94, 300, 84, 44, () => { ui.step = st; dirty = true; }, {primary:ui.step === st, size:15}));
    btn('Motor-off', 320, 300, 120, 44, locked ? null : () => gcode('M84'), {size:15, disabled:locked});
    card(470, 64, 316, 280, null);
    kit.text('Preheat', 628, 86, {size:17, align:'center', color:G.text, weight:600});
    const heat = (label, y, cur, target, set, max, step) => {
      const canNudge = Number.isFinite(target);
      kit.text(label, 490, y, {size:15, color:G.text}); kit.text(shownTemp(cur) + '°C / ' + shownTemp(target) + '°C', 760, y, {size:15, align:'right', color:G.text});
      btn('-', 490, y + 16, 90, 44, () => set(Math.max(0, target - step)), {size:22, disabled:!canNudge});
      btn('+', 590, y + 16, 90, 44, () => set(Math.min(max, target + step)), {size:22, disabled:!canNudge});
      btn('Off', 690, y + 16, 80, 44, () => set(0), {size:15});
    };
    heat('Nozzle', 124, r.nozzle_temper, r.nozzle_target_temper, v => gcode(`M104 S${v}`), 300, 10);
    heat('Bed', 224, r.bed_temper, r.bed_target_temper, v => gcode(`M140 S${v}`), 100, 5);
    kit.text('Filament load / unload: no official screen found yet', 400, 404, {size:11, align:'center', color:G.sub});
  }

  function settings() {
    topBar('Settings'); nav();
    const tabs = ['Basic Settings', 'Advanced Settings', 'Network', 'Info'];
    tabs.forEach((t, i) => {
      const x = 12 + i * 160, on = ui.settingsTab === i;
      kit.text(t, x + 75, 58, {size:15, align:'center', color:on ? G.orange : G.text, weight:on ? 600 : 400});
      if (on) kit.rr(x + 20, 72, 110, 3, 1.5, G.orange);
      kit.hit(x, 40, 150, 40, () => { ui.settingsTab = i; dirty = true; });
    });
    const tile = (label, i, ic, on) => {
      const x = 22 + (i % 4) * 192, y = 92 + Math.floor(i / 4) * 160;
      card(x, y, 180, 148, () => { if (on !== undefined) { ui.opts[label] = !ui.opts[label]; dirty = true; } });
      icon(kit, ic, x + 90, y + 52, 1.6, G.text);
      kit.text(label, x + 90, y + 108, {size:13, align:'center', color:G.text, max:168});
      if (on !== undefined) kit.text(on ? 'ON' : 'OFF', x + 90, y + 130, {size:12, align:'center', color:on ? G.green : G.sub});
    };
    if (ui.settingsTab === 0) [['Filament Detection', 'spool'], ['Fan', 'fan'], ['Language', 'gear'], ['Brightness', 'bulb'], ['One-click self-check', 'robot'], ['Light Control', 'bulb'], ['Motor-off', 'sliders'], ['Restore Factory Settings', 'warning']]
      .forEach(([l, ic], i) => tile(l, i, ic, l in ui.opts ? ui.opts[l] : undefined));
    else if (ui.settingsTab === 1) [['Key Sound', 'bulb'], ['Power Loss Recovery', 'warning'], ['Speed Adaptive Mode', 'gauge'], ['Input Shaping', 'sliders'], ['Nozzle PID calibration', 'nozzle'], ['Printhead Selection', 'nozzle'], ['Platform measurement', 'bed'], ['Root', 'gear']]
      .forEach(([l, ic], i) => tile(l, i, ic, l in ui.opts ? ui.opts[l] : undefined));
    else if (ui.settingsTab === 2) {
      ['Shop Wi-Fi (sample)', 'Network 2 (sample)', 'Network 3 (sample)'].forEach((n, i) => { card(22, 96 + i * 70, 756, 60, null); icon(kit, 'wifi', 50, 128 + i * 70, .6, G.text); kit.text(n, 76, 126 + i * 70, {size:16, color:G.text}); });
      kit.text('1/3', 400, 330, {size:14, align:'center', color:G.sub});
    } else {
      card(22, 92, 300, 320, null, {fill:'#fff'});
      ctx.strokeStyle = G.text; ctx.lineWidth = 2; ctx.strokeRect(112, 150, 120, 150); ctx.strokeRect(124, 268, 96, 10);
      kit.text('OrangeStorm Giga', 172, 350, {size:18, align:'center', color:G.orange, weight:600}); kit.text('800x800x1000mm', 172, 376, {size:13, align:'center', color:G.sub});
      kit.text('OrangeStorm Giga', 352, 112, {size:18, color:G.orange, weight:600});
      [['Build Volume', '800x800x1000'], ['Firmware Version', 'V2.3.2.2'], ['Screen Version', 'V1.1.3'], ['Manufacturer', 'ELEGOO'], ['Contact', '3dp@elegoo.com']]
        .forEach(([k, v], i) => { kit.text(k, 352, 160 + i * 46, {size:15, color:G.text}); kit.text(v, 776, 160 + i * 46, {size:15, align:'right', color:G.text}); });
      kit.text('Versions from an official example photo; Gabe\u2019s may differ', 564, 400, {size:10, align:'center', color:G.sub});
    }
  }

  function level() {
    topBar('Level'); nav();
    const L = ui.level;
    if (!L) {
      card(150, 90, 500, 220, null);
      kit.text('Auto leveling: 100 points', 400, 140, {size:20, align:'center', color:G.text});
      kit.text('Put the PEI sheet on the platform first.', 400, 180, {size:14, align:'center', color:G.sub});
      btn('Start', 300, 230, 200, 56, busy() ? null : () => { ui.level = {t:0, phase:'home'}; gcode('G28\nM104 S140\nM140 S60'); dirty = true; }, {primary:true, disabled:busy()});
      return;
    }
    if (L.phase === 'home') { kit.text('Returning to home, please wait', 400, 200, {size:20, align:'center', color:G.text}); return; }
    if (L.phase === 'heat') { kit.text(`Heating: nozzle ${Math.round(r.nozzle_temper ?? 0)}/140°C, bed ${Math.round(r.bed_temper ?? 0)}/60°C`, 400, 200, {size:18, align:'center', color:G.text}); return; }
    if (L.phase === 'probe') {
      const done = Math.floor(L.t);
      for (let i = 0; i < 100; i++) {
        const x = 150 + (i % 10) * 50, y = 50 + Math.floor(i / 10) * 37;
        kit.rr(x, y, 46, 32, 5, i < done ? '#fff' : 'rgba(255,255,255,.35)', G.line);
        if (i < done) kit.text(L.values[i].toFixed(2), x + 23, y + 16, {size:12, align:'center', color:G.text});
      }
      return;
    }
    kit.text('Note the distance between the nozzle and the platform (A4 paper thickness)', 400, 60, {size:14, align:'center', color:G.text});
    kit.text('Z-offset', 400, 110, {size:18, align:'center', color:G.text});
    kit.text(`${ui.zOffset.toFixed(3)} mm`, 400, 160, {size:34, align:'center', color:G.orange, weight:600});
    btn('▲', 230, 130, 70, 60, () => { ui.zOffset += ui.zStep; dirty = true; }, {size:22});
    btn('▼', 500, 130, 70, 60, () => { ui.zOffset = Math.max(0, ui.zOffset - ui.zStep); dirty = true; }, {size:22});
    [.01, .1, 1].forEach((st, i) => btn(`${st}mm`, 230 + i * 116, 214, 106, 44, () => { ui.zStep = st; dirty = true; }, {primary:ui.zStep === st, size:15}));
    btn('Confirm', 140, 300, 160, 52, () => { ui.level = null; dirty = true; }, {primary:true});
    btn('back', 320, 300, 160, 52, () => { ui.level = null; dirty = true; });
    btn('save data', 500, 300, 160, 52, () => { ui.level = null; dirty = true; });
  }
  function advanceLevel(dt) {
    const L = ui.level; if (!L) return;
    L.t += dt;
    if (L.phase === 'home' && L.t > 4) { L.phase = 'heat'; L.t = 0; }
    else if (L.phase === 'heat' && (r.nozzle_temper ?? 0) >= 138 && (r.bed_temper ?? 0) >= 58) { L.phase = 'probe'; L.t = 0; L.values = Array.from({length:100}, (_, i) => .2 + .1 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * .37))); }
    else if (L.phase === 'probe') { L.t += dt * 6; if (L.t >= 100) { L.phase = 'zoffset'; gcode('M104 S0\nM140 S0'); } }
    dirty = true;
  }

  function klipperError() {
    background();
    card(12, 12, 380, 456, null, {fill:'#fff'});
    kit.text('IP: 192.168.x.x', 30, 36, {size:14, color:G.text});
    ctx.fillStyle = G.red; ctx.beginPath(); ctx.moveTo(202, 90); ctx.lineTo(262, 190); ctx.lineTo(142, 190); ctx.closePath(); ctx.fill();
    kit.text('!', 202, 160, {size:46, align:'center', color:'#fff', weight:700});
    [0, 1, 2, 3].forEach(i => { kit.text(`${i}`, 40 + i * 88, 240, {size:12, color:G.sub}); kit.text(i ? '0°C/0°C' : temps()[0], 52 + i * 88, 240, {size:12, color:G.text}); });
    kit.text('Klippy', 420, 60, {size:16, color:G.text}); kit.text('shutdown', 520, 60, {size:16, color:G.red});
    kit.text('Printer', 420, 92, {size:16, color:G.text}); kit.text('standby', 520, 92, {size:16, color:G.text});
    card(410, 116, 378, 250, null, {fill:'#fff'});
    kit.text(r.hms?.[0]?.message ?? 'Error', 424, 140, {size:15, color:G.red, max:350});
    const body = 'See the verify_heater section in docs/Config_Reference.md for the parameters that control this check. Once the underlying issue is corrected, use the FIRMWARE_RESTART command to reset the firmware, reload the config, and restart the host software.';
    let line = '', y = 170;
    for (const w of body.split(' ')) { const t = line ? line + ' ' + w : w; if (kit.measure(t, 13) > 350) { kit.text(line, 424, y, {size:13, color:G.text}); line = w; y += 19; } else line = t; }
    kit.text(line, 424, y, {size:13, color:G.text});
    btn('Restart FIRMWARE', 410, 390, 182, 60, () => send({print:{command:'firmware_restart'}}), {primary:true, size:15});
    btn('Restart KLIPPER', 606, 390, 182, 60, () => send({print:{command:'firmware_restart'}}), {size:15});
  }

  function stopDialog() {
    ctx.fillStyle = 'rgba(20,30,40,.35)'; ctx.fillRect(0, 0, W, H);
    kit.hit(0, 0, W, H, () => {});
    card(200, 120, 400, 220, null, {fill:'#fff'});
    kit.text('Stop printing?', 400, 170, {size:22, align:'center', color:G.text, weight:600});
    kit.text('(wording not yet verified on the real screen)', 400, 205, {size:11, align:'center', color:G.sub});
    btn('Cancel', 230, 250, 160, 56, () => { ui.dialog = null; dirty = true; });
    btn('Stop', 410, 250, 160, 56, () => { ui.dialog = null; send({print:{command:'stop'}}); }, {primary:true});
  }

  function render(force = false) {
    if (!dirty && !force) return false;
    dirty = false;
    kit.begin(); background();
    if (noCurrentReading(r)) {
      kit.text(r.twin_live.offline ? 'Printer offline' : 'No recent status', W / 2, 216, {size:32, align:'center', color:G.text});
      kit.text('Waiting for the printer to report', W / 2, 268, {size:20, align:'center', color:G.sub});
    } else if (r.klippy === 'shutdown') klipperError();
    else if (ui.page === 'settings') printSettings();
    else if (ui.tab === 'home') home();
    else if (ui.tab === 'print') (busy() || r.gcode_state === 'FINISH' || r.gcode_state === 'FAILED' && r.subtask_name ? printing : fileList)();
    else if (ui.tab === 'prepare') prepare();
    else if (ui.tab === 'settings') settings();
    else if (ui.tab === 'level') level();
    if (ui.dialog === 'stop') stopDialog();
    kit.end();
    return true;
  }
  return {
    canvas:kit.canvas, render, aspect:W / H,
    tick:dt => advanceLevel(dt),
    tap(u, v) { const ok = kit.tap(u, v); dirty = true; return ok; },
    press(u, v) { kit.press(u, v); dirty = true; },
    release() { kit.release(); dirty = true; },
    markDirty() { dirty = true; },
    state:() => ({page:ui.page ?? ui.tab, dialog:ui.dialog, hits:kit.hitList()}),
    goHome() { ui.tab = 'home'; ui.page = null; ui.dialog = null; dirty = true; },
  };
}
