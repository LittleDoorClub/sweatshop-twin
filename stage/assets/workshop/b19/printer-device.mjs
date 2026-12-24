// Simulated printer ("SIL" side). It accepts the same command payloads a real
// Bambu printer accepts over LAN MQTT and publishes a report shaped like the real
// printer's "print" report. The touchscreen only ever reads that report and only
// ever sends those commands, so Gabe's build can swap this for the shop bridge.
import {bus, topic} from './uns.mjs';
import {HOME_MODELS} from '../home/home-models.mjs'; // HOME FARM (21 Dec 2026)

export const AMBIENT_C = 26;
export const SPEED_LEVELS = {1:{name:'Silent', pct:50}, 2:{name:'Standard', pct:100}, 3:{name:'Sport', pct:124}, 4:{name:'Ludicrous', pct:166}};
// Current-stage ids as used in the printer report (stg_cur).
export const STAGE = {
  printing:0, abl:1, bedPreheat:2, sweep:3, changeFilament:4, m400:5, runoutPause:6, heatHotend:7, caliExtrusion:8,
  scanBed:9, firstLayer:10, plateType:11, homing:13, cleanNozzle:14, checkExtruderTemp:15, userPause:16,
  unloading:22, loading:24, motorNoise:25, idle:255,
};
export const STAGE_TEXT = {
  0:'Printing', 1:'Auto bed leveling', 2:'Heatbed preheating', 3:'Sweeping XY mech mode', 4:'Changing filament',
  5:'M400 pause', 6:'Paused due to filament runout', 7:'Heating hotend', 8:'Calibrating extrusion',
  9:'Scanning bed surface', 10:'Inspecting first layer', 11:'Identifying build plate type', 13:'Toolhead homing',
  14:'Cleaning nozzle tip', 15:'Checking extruder temperature', 16:'Printing was paused by the user',
  22:'Filament unloading', 24:'Filament loading', 25:'Motor noise calibration', 255:'',
};

// Nozzle sizes = Gabe's answers 20 Dec 2026: every A1 0.6, every A2L 0.8, every Godzilla (Orange Giga) 1.0.
const MODEL = {
  A1:  {bed:[256,256,256], nozzleMax:300, bedMax:100, ams:'AMS lite', slots:4, nozzle:0.6},
  A2L: {bed:[330,320,325], nozzleMax:300, bedMax:100, ams:'AMS lite', slots:4, nozzle:0.8},
  Giga:{bed:[800,800,1000], nozzleMax:300, bedMax:110, ams:null, slots:0, nozzle:1.0},
  ...HOME_MODELS.device, // HOME FARM (21 Dec 2026): the two home-only printer models
};

// The shop's real filaments (Anthony, 19 Dec 2026, from the shop's Amazon list): ELEGOO PLA 1.75 mm, Brown, 1 kg and
// Standard PLA 5 kg, Black. A Bambu screen shows third-party spools as Generic PLA plus their color, so `brand` is kept
// for the twin only. The brown swatch is an approximation of ELEGOO's Brown. Which printer loads which spool is not known.
const BLACK_PLA = {tray_type:'PLA', tray_sub_brands:'PLA', brand:'Standard PLA 5 kg, Black', tray_color:'000000FF', remain:-1, k:0.020, nozzle_temp_min:190, nozzle_temp_max:230, bed_temp:55};
const BROWN_PLA = {tray_type:'PLA', tray_sub_brands:'PLA', brand:'ELEGOO PLA 1.75 mm, Brown, 1 kg', tray_color:'6F4A32FF', remain:-1, k:0.020, nozzle_temp_min:190, nozzle_temp_max:230, bed_temp:55};
// Whale reported Vampire feeding PETG from its external spool on 18 Dec 2026; its brand and color are not known (grey here).
const VAMPIRE_PETG = {tray_type:'PETG', tray_sub_brands:'PETG', brand:'PETG (brand and color not known)', tray_color:'808080FF', remain:-1, k:0.040, nozzle_temp_min:230, nozzle_temp_max:260, bed_temp:70};
const EMPTY_TRAY = {tray_type:'', tray_sub_brands:'', tray_color:'00000000', remain:-1};
const SAMPLE_TRAYS = [BROWN_PLA, BLACK_PLA, EMPTY_TRAY, EMPTY_TRAY];

const approach = (value, target, tauUp, tauDown, maxRate, dt) => {
  const tau = target > value ? tauUp : tauDown;
  let next = value + (target - value) * (1 - Math.exp(-dt / tau));
  const step = next - value;
  if (Math.abs(step) > maxRate * dt) next = value + Math.sign(step) * maxRate * dt;
  return next;
};
const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createPrinterDevice(printer, {appRun, appToggle, appCancel, rig} = {}) {
  const id = printer.machine.id;
  const model = printer.machine.model;
  const spec = MODEL[model];
  const hasLane = Boolean(appRun);
  const slots = printer.machine.ams ? spec.slots : 0; // A1s without an AMS lite feed from the external spool
  const s = {
    gcode_state:'IDLE', stg:[], stg_cur:STAGE.idle, mc_percent:0, mc_remaining_time:0, layer_num:0, total_layer_num:0,
    nozzle_temper:AMBIENT_C, nozzle_target_temper:0, bed_temper:AMBIENT_C, bed_target_temper:0,
    cooling_fan_speed:0, big_fan1_speed:0, big_fan2_speed:0, spd_lvl:2, spd_mag:100,
    lights_report:[{node:'chamber_light', mode:'on'}], home_flag:0, print_error:0, hms:[],
    subtask_name:'', gcode_file:'', nozzle_diameter:String(spec.nozzle), sdcard:true, wifi_signal:'-48dBm',
    ams: slots ? {ams:[{id:'0', tray:SAMPLE_TRAYS.slice(0, slots).map((t, i) => ({id:String(i), ...t}))}], tray_now:'0', tray_tar:'255'} : null,
    vt_tray:{id:'254', ...(id === 'vampire' ? VAMPIRE_PETG : BLACK_PLA), loaded:!slots},
    position_mm:[spec.bed[0] / 2, spec.bed[1] - 10, 10], warp:60, sample:true, klippy:model === 'Giga' ? 'ready' : undefined,
    z_offset:0, flow_ratio:100,
  };
  let job = null;            // {key, label, seconds, source:'lane'|'driver', clock}
  let prep = null;           // {steps:[{stage, until}], index, elapsed}
  let filamentOp = null;     // {kind:'load'|'unload', step, elapsed, target}
  let jog = null;            // {from, to, t, dur}
  let reportTimer = 0;

  // Gabe's copy: once the shop relay has sent this printer's real status (live-adapter.mjs marks its link 'live'),
  // the practice copy stops writing over it, so the screen shows only the real printer.
  function publish() { if (bus.get(topic.link(id))?.source === 'live') return; bus.publish(topic.report(id), structuredClone(s)); }
  function fail(code, attr, message) {
    s.hms = [{attr, code, message}];
    s.print_error = code;
    publish();
  }

  // ---------- commands (same payload shapes as the real printer) ----------
  function command(payload) {
    // A printer that is live through Gabe's printer door (printer-cams/door-control.mjs, 21 Dec 2026) takes its commands
    // there; the practice copy ignores them while the screen shows the real printer.
    if (bus.get(topic.link(id))?.source === 'live') return;
    const p = payload.print ?? payload.system ?? {};
    switch (p.command) {
      case 'pause': return pause();
      case 'resume': return resume();
      case 'stop': return stop();
      case 'print_speed': s.spd_lvl = clampNum(Number(p.param) || 2, 1, 4); s.spd_mag = SPEED_LEVELS[s.spd_lvl].pct; break;
      case 'ledctrl': s.lights_report = [{node:p.led_node ?? 'chamber_light', mode:p.led_mode === 'off' ? 'off' : 'on'}]; rig?.light(p.led_mode !== 'off'); break;
      case 'gcode_line': gcode(String(p.param ?? '')); break;
      case 'project_file': startJob(p); break;
      case 'calibration': calibrate(Number(p.option) || 0); break;
      case 'ams_change_filament': changeFilament(Number(p.target)); break;
      case 'unload_filament': changeFilament(255); break;
      case 'ams_filament_setting': editTray(p); break;
      case 'clean_print_error': s.hms = []; s.print_error = 0; if (s.gcode_state === 'FAILED') s.gcode_state = 'IDLE'; break;
      case 'inject_fault': injectFault(p.cause); break;
      case 'firmware_restart': restartFirmware(); break;
      case 'set_warp': s.warp = clampNum(Number(p.param) || 1, 1, 600); break;
      default: return publish();
    }
    publish();
  }

  function gcode(text) {
    for (const raw of text.split('\n')) {
      const line = raw.split(';')[0].trim().toUpperCase();
      if (!line) continue;
      const word = k => { const m = new RegExp(k + '(-?[\\d.]+)').exec(line); return m ? Number(m[1]) : undefined; };
      const code = line.split(/\s+/)[0];
      if (code === 'M104' || code === 'M109') s.nozzle_target_temper = clampNum(word('S') ?? 0, 0, spec.nozzleMax);
      else if (code === 'M140' || code === 'M190') s.bed_target_temper = clampNum(word('S') ?? 0, 0, spec.bedMax);
      else if (code === 'M106') {
        const fan = word('P') ?? 1, value = Math.round(clampNum(word('S') ?? 255, 0, 255) / 255 * 100);
        if (fan === 1) s.cooling_fan_speed = value; else if (fan === 2) s.big_fan1_speed = value; else s.big_fan2_speed = value;
      } else if (code === 'M107') s.cooling_fan_speed = 0;
      else if (code === 'M220') s.spd_mag = clampNum(word('S') ?? 100, 10, 300);
      else if (code === 'M221') s.flow_ratio = clampNum(word('S') ?? 100, 50, 200);
      else if (code === 'M84') s.home_flag = 0;
      else if (code === 'SET_GCODE_OFFSET') { const m = /Z_ADJUST=(-?[\d.]+)/.exec(line); if (m) s.z_offset = Math.round((s.z_offset + Number(m[1])) * 1000) / 1000; }
      else if (code === 'G28') { startJog([spec.bed[0] / 2, spec.bed[1] / 2, 10].map((v, i) => i === 2 ? 10 : v)); s.home_flag = 1; }
      else if (code === 'G0' || code === 'G1') {
        if (!s.home_flag) continue; // the real printer homes before jogging
        const next = [...(jog?.to ?? s.position_mm)];
        ['X', 'Y', 'Z'].forEach((axis, i) => { const v = word(axis); if (v !== undefined) next[i] = clampNum(next[i] + v, 0, spec.bed[i]); });
        startJog(next);
        const e = word('E'); if (e) rig?.extrude?.(e);
      }
    }
  }
  function startJog(to) { jog = {from:[...s.position_mm], to, t:0, dur:Math.max(.25, Math.hypot(...to.map((v, i) => v - s.position_mm[i])) / 120)}; }

  function jobsList() { return printer.jobs?.() ?? []; }
  function startJob(p) {
    if (s.gcode_state === 'RUNNING' || s.gcode_state === 'PREPARE' || s.gcode_state === 'PAUSE') return;
    const choice = jobsList().find(j => j.key === p.key) ?? jobsList()[0];
    if (!choice) return;
    s.hms = []; s.print_error = 0; s.print_elapsed_s = 0; s.feed_mm_s = 0;
    s.subtask_name = choice.title; s.gcode_file = choice.file;
    s.total_layer_num = choice.layers ?? 0; s.layer_num = 0; s.mc_percent = 0;
    s.mc_remaining_time = Math.round((choice.seconds ?? 3600) / 60);
    const tray = s.ams?.ams[0].tray[Number(s.ams.tray_now)] ?? s.vt_tray;
    const nozzle = Math.round(((tray.nozzle_temp_min ?? 200) + (tray.nozzle_temp_max ?? 230)) / 2 / 5) * 5;
    const bed = tray.bed_temp ?? 55;
    job = {...choice, source:hasLane && choice.lane ? 'lane' : 'driver', clock:0, started:false, nozzle, bed};
    s.gcode_state = 'PREPARE';
    prep = {index:0, elapsed:0, steps:model === 'Giga' ? [
      // Giga (Klipper): heats nozzle and bed, homes X/Y/Z, then prints (ELEGOO manual p.15).
      {stage:STAGE.bedPreheat, until:() => s.bed_temper >= bed - 2 && s.nozzle_temper >= nozzle - 2, enter:() => { s.bed_target_temper = bed; s.nozzle_target_temper = nozzle; }},
      {stage:STAGE.homing, seconds:25, enter:() => { s.home_flag = 1; startJog([spec.bed[0] / 2, spec.bed[1] / 2, 10]); }},
    ] : [
      {stage:STAGE.homing, seconds:12, enter:() => { s.home_flag = 1; startJog([spec.bed[0] / 2, spec.bed[1] / 2, 10]); }},
      {stage:STAGE.bedPreheat, until:() => s.bed_temper >= bed - 2, enter:() => { s.bed_target_temper = bed; s.nozzle_target_temper = 140; }},
      {stage:STAGE.cleanNozzle, seconds:28},
      ...(p.bed_leveling === false ? [] : [{stage:STAGE.abl, seconds:75}]),
      {stage:STAGE.heatHotend, until:() => s.nozzle_temper >= nozzle - 2, enter:() => { s.nozzle_target_temper = nozzle; }},
      ...(p.flow_cali === false ? [] : [{stage:STAGE.caliExtrusion, seconds:20}]),
    ]};
    prep.steps[0].enter?.();
    s.stg = prep.steps.map(step => step.stage); // the report lists the planned stages, like the real printer
    s.stg_cur = prep.steps[0].stage;
  }
  function calibrate(option) {
    if (s.gcode_state !== 'IDLE' && s.gcode_state !== 'FINISH' && s.gcode_state !== 'FAILED') return;
    s.gcode_state = 'PREPARE'; s.subtask_name = 'Calibration'; job = null;
    prep = {index:0, elapsed:0, calibration:true, steps:[
      {stage:STAGE.homing, seconds:12, enter:() => { s.home_flag = 1; startJog([spec.bed[0] / 2, spec.bed[1] / 2, 10]); }},
      ...(option & 8 ? [{stage:STAGE.motorNoise, seconds:15 * 60}] : []),
      ...(option & 4 ? [{stage:STAGE.sweep, seconds:6 * 60}] : []),
      ...(option & 2 ? [{stage:STAGE.abl, seconds:20 * 60, enter:() => { s.bed_target_temper = 60; }}] : []),
    ]};
    prep.steps[0].enter(); s.stg = prep.steps.map(step => step.stage); s.stg_cur = prep.steps[0].stage;
  }
  function beginPrinting() {
    if (prep?.calibration) { prep = null; s.gcode_state = 'IDLE'; s.stg_cur = STAGE.idle; s.subtask_name = ''; s.bed_target_temper = 0; return; }
    prep = null; s.gcode_state = 'RUNNING'; s.stg_cur = STAGE.printing; s.cooling_fan_speed = 100;
    if (job.source === 'lane') appToggle?.(id, job.key);
    else printer.driver.prepare(job.key).then(() => { job.started = true; }).catch(() => fail(0x0500_0001, 0x0500_0100, 'The print file could not be read.'));
    if (job.source === 'lane') job.started = true;
  }
  function pause() {
    if (s.gcode_state !== 'RUNNING') return;
    s.gcode_state = 'PAUSE'; s.stg_cur = STAGE.userPause;
    if (job?.source === 'lane') appToggle?.(id);
  }
  function resume() {
    if (s.gcode_state !== 'PAUSE') return;
    s.gcode_state = 'RUNNING'; s.stg_cur = STAGE.printing; s.hms = []; s.print_error = 0;
    if (job?.source === 'lane') appToggle?.(id);
  }
  function stop() {
    if (!['RUNNING', 'PAUSE', 'PREPARE'].includes(s.gcode_state)) return;
    if (job?.source === 'lane') appCancel?.(id); else printer.driver.stop();
    job = null; prep = null;
    s.gcode_state = 'FAILED'; s.stg_cur = STAGE.idle; s.mc_remaining_time = 0;
    s.nozzle_target_temper = 0; s.bed_target_temper = 0; s.cooling_fan_speed = 0;
  }
  function finish() {
    s.gcode_state = 'FINISH'; s.stg_cur = STAGE.idle; s.mc_percent = 100; s.mc_remaining_time = 0;
    s.layer_num = s.total_layer_num; s.nozzle_target_temper = 0; s.bed_target_temper = 0; s.cooling_fan_speed = 0;
    job = null;
  }
  function changeFilament(target) {
    if (['RUNNING', 'PREPARE'].includes(s.gcode_state)) return;
    const tray = target === 255 ? null : s.ams?.ams[0].tray[target] ?? s.vt_tray;
    const temp = tray ? tray.nozzle_temp_max ?? 230 : Math.max(220, s.nozzle_target_temper);
    filamentOp = {kind:target === 255 ? 'unload' : 'load', target, elapsed:0, step:0, temp};
    s.nozzle_target_temper = temp; s.stg_cur = target === 255 ? STAGE.unloading : STAGE.loading;
    s.ams && (s.ams.tray_tar = String(target));
  }
  function editTray(p) {
    const tray = p.tray_id === 254 || p.tray_id === '254' ? s.vt_tray : s.ams?.ams[0].tray[Number(p.tray_id)];
    if (!tray) return;
    for (const key of ['tray_type', 'tray_color', 'nozzle_temp_min', 'nozzle_temp_max', 'tray_sub_brands']) if (p[key] !== undefined) tray[key] = p[key];
    if (p.k !== undefined) tray.k = p.k;
  }
  // Training faults. Only messages read from official sources are used:
  // runout = the A1 on-screen dialog photo; feed = Bambu HMS wiki 1202-8006; heater = the Giga Klipper error photo.
  function injectFault(cause) {
    const halt = () => { s.gcode_state = 'PAUSE'; if (job?.source === 'lane') appToggle?.(id); };
    if (cause === 'runout' && s.gcode_state === 'RUNNING' && slots) {
      halt(); s.stg_cur = STAGE.runoutPause;
      fail(0x12008011, 0x12008011, 'AMS filament has run out. Please insert a new filament into the AMS and click the retry button.');
    } else if (cause === 'feed' && slots && (s.gcode_state === 'RUNNING' || filamentOp)) {
      if (s.gcode_state === 'RUNNING') { halt(); s.stg_cur = STAGE.changeFilament; }
      filamentOp = null;
      fail(0x12028006, 0x12028006, 'Failed to feed the filament into the toolhead. Please check whether the filament is stuck. After troubleshooting, click the "Retry" button.');
    } else if (cause === 'heater' && model === 'Giga') {
      if (job && job.source !== 'lane') printer.driver.stop();
      job = null; prep = null;
      s.gcode_state = 'FAILED'; s.klippy = 'shutdown'; s.nozzle_target_temper = 0; s.bed_target_temper = 0;
      fail(0x0300_0001, 0x0300_0001, 'Heater extruder not heating at expected rate');
    }
  }
  function restartFirmware() { s.klippy = 'ready'; s.hms = []; s.print_error = 0; s.gcode_state = 'IDLE'; s.home_flag = 0; }

  // ---------- physics tick ----------
  function tick(dt) {
    if (!dt) return;
    const warpDt = dt * s.warp; // the speed buttons apply to everything: heating, loading, printing
    const heatDt = Math.min(warpDt, 2);
    s.nozzle_temper = approach(s.nozzle_temper, s.nozzle_target_temper || AMBIENT_C, 7, 40, 4.5, heatDt);
    s.bed_temper = approach(s.bed_temper, s.bed_target_temper || AMBIENT_C, 45, 280, 1.1, heatDt);
    if (jog) {
      jog.t = Math.min(1, jog.t + dt / jog.dur);
      const u = jog.t * jog.t * (3 - 2 * jog.t);
      s.position_mm = jog.from.map((v, i) => v + (jog.to[i] - v) * u);
      if (!job?.started) rig?.pose(s.position_mm);
      if (jog.t >= 1) jog = null;
    }
    if (prep) {
      const step = prep.steps[prep.index];
      prep.elapsed += warpDt;
      const done = step.until ? step.until() : prep.elapsed >= step.seconds;
      if (done) {
        prep.index++; prep.elapsed = 0;
        if (prep.index >= prep.steps.length) beginPrinting();
        else { prep.steps[prep.index].enter?.(); s.stg_cur = prep.steps[prep.index].stage; }
      }
    }
    if (filamentOp) {
      filamentOp.elapsed += Math.min(warpDt, 3);
      if (s.nozzle_temper >= filamentOp.temp - 3 && filamentOp.elapsed > 6) {
        rig?.spool?.(filamentOp.target, filamentOp.kind === 'load' ? 1 : -1, dt);
        if (filamentOp.elapsed > 26) {
          if (s.ams) s.ams.tray_now = String(filamentOp.kind === 'load' ? filamentOp.target : 255);
          if (s.ams) s.ams.tray_tar = '255';
          else s.vt_tray.loaded = filamentOp.kind === 'load';
          filamentOp = null; s.stg_cur = STAGE.idle; s.nozzle_target_temper = 0;
        }
      }
    }
    if (hasLane) {
      const run = appRun(id), busyState = ['PREPARE', 'RUNNING', 'PAUSE'].includes(s.gcode_state);
      if (run && !busyState && ['loading', 'printing', 'paused'].includes(run.phase)) {
        const lane = jobsList().find(j => j.key === run.key) ?? jobsList()[0];
        job = {...lane, source:'lane', clock:0, started:true};
        s.subtask_name = lane?.title ?? ''; s.gcode_file = lane?.file ?? ''; s.hms = []; s.print_error = 0;
        s.gcode_state = run.phase === 'paused' ? 'PAUSE' : 'RUNNING'; s.stg_cur = run.phase === 'paused' ? STAGE.userPause : STAGE.printing;
        const tray = s.ams?.ams[0].tray[Number(s.ams.tray_now)] ?? s.vt_tray;
        s.nozzle_target_temper = Math.round(((tray.nozzle_temp_min ?? 200) + (tray.nozzle_temp_max ?? 230)) / 10) * 5;
        s.bed_target_temper = tray.bed_temp ?? 55; s.cooling_fan_speed = 100;
      } else if (job?.source === 'lane' && run) {
        if (run.phase === 'paused' && s.gcode_state === 'RUNNING') { s.gcode_state = 'PAUSE'; s.stg_cur = STAGE.userPause; }
        else if (run.phase === 'printing' && s.gcode_state === 'PAUSE' && !s.hms.length) { s.gcode_state = 'RUNNING'; s.stg_cur = STAGE.printing; }
        else if (run.phase === 'cancelled' && busyState && s.gcode_state !== 'PREPARE') {
          job = null; s.gcode_state = 'FAILED'; s.stg_cur = STAGE.idle; s.nozzle_target_temper = 0; s.bed_target_temper = 0; s.cooling_fan_speed = 0;
        }
      }
    }
    if (s.gcode_state === 'RUNNING') s.print_elapsed_s = (s.print_elapsed_s ?? 0) + dt * s.warp;
    if (job && s.gcode_state === 'RUNNING' && job.started) {
      const before = [...s.position_mm];
      if (job.source === 'lane') {
        const run = appRun(id);
        if (run?.phase === 'error') fail(0x0500_0001, 0x0500_0100, 'The print file could not be read.');
        else if (run?.phase === 'complete' || run?.progress >= 1) finish();
        else if (run) {
          if(run.position)s.position_mm=[...run.position];
          s.mc_percent = Math.floor((run.progress ?? 0) * 100);
          s.layer_num = run.layer ?? s.layer_num; s.total_layer_num = run.totalLayers ?? s.total_layer_num;
          s.mc_remaining_time = Math.max(0, Math.round((1 - (run.progress ?? 0)) * (job.seconds ?? 3600) / 60));
        }
      } else {
        job.clock += dt * s.warp * (s.spd_mag / 100);
        const r = printer.driver.at(job.clock, {feedTime:true});
        if (r.done) finish();
        else {
          s.mc_percent = Math.floor((r.progress ?? 0) * 100);
          s.layer_num = r.layer ?? 0; s.total_layer_num = r.totalLayers ?? 0;
          const total = r.telemetry?.feedTotalSeconds ?? job.seconds ?? 3600;
          s.mc_remaining_time = Math.max(0, Math.round((total - (r.telemetry?.feedElapsedSeconds ?? 0)) / 60 / (s.spd_mag / 100)));
          if (r.telemetry?.commandedMm) s.position_mm = r.telemetry.commandedMm;
        }
      }
      const step = Math.hypot(...s.position_mm.map((v, i) => v - before[i])) / Math.max(1e-3, dt * s.warp * (s.spd_mag / 100));
      s.feed_mm_s = (s.feed_mm_s ?? 0) * .9 + Math.min(500, step) * .1;
    }
    rig?.heat?.(s.nozzle_temper, s.bed_temper);
    reportTimer += dt;
    if (reportTimer > .25) { reportTimer = 0; publish(); }
  }

  bus.subscribe(topic.command(id), message => command(message.value), {replay:false});
  bus.publish(topic.link(id), {source:'sim', connected:true});
  publish();
  // Local practice axes only. The live adapter does not expose this method.
  function jogPractice(axis,delta){
    if(['RUNNING','PAUSE','PREPARE'].includes(s.gcode_state))return;
    if(axis==='home'){startJog([spec.bed[0]/2,spec.bed[1]/2,10]);s.home_flag=1;return;}
    if(axis==='e'){rig?.extrude?.(delta);return;}
    const i=['x','y','z'].indexOf(axis);
    if(i<0||!Number.isFinite(delta))return;
    const to=[...(jog?.to??s.position_mm)];
    to[i]=clampNum(to[i]+delta,0,spec.bed[i]);startJog(to);
  }
  return {id, model, spec, tick, state:s, command, jogPractice};
}
