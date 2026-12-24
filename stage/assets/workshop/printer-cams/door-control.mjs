// Live status and Pause / Resume / Stop from Gabe's printer door, inside the twin (21 Dec 2026, Claude remote-control kit).
// Orchestrator 4 relaying Anthony, 21 Dec 2026 (summary): Gabe wants a functional, spatially anchored executable twin where
// he controls the printers remotely from inside the twin. Anthony, 19 Dec 2026: "Only Gabe should be controlling the
// printers from the app right now", so every real action goes through allowControl() (b19/control-gate.mjs), and the door
// itself acts only for Gabe's own logins.
// Gabe's edition only (b19/screens.mjs calls mountDoorTwin when HAS_LIVE_CONTROLS). The practice app stays fully simulated
// (Anthony, 18 Dec 2026: his version simulates everything exactly like the real one). The employee pack swaps this file for
// a stub with no control code (_tools/pack/employee/door-control.employee.mjs).
//
// Live status: while doorLink() is 'live', each twin printer whose door name matches (twinId) gets a report on the bus
// (b19/uns.mjs) built only from what the door's status gives: state, percent, job name (subtask), print error, fault,
// warning and hold, plus physical readings when the gateway supplies them. Missing readings show "--". Once a printer has been live, its screen stays tied to the door: if the
// door stops answering, it says OFFLINE instead of going back to the practice copy (b19/printer-device.mjs stops writing
// its practice report and stops taking commands while the printer's link source is 'live').
//
// Control: the touchscreens send Bambu-style {print:{command:'pause'|'resume'|'stop'}} on topic.command(id). For a live
// printer this file answers them:
//   - only when the Tailscale door's GET /health says control_wired true and lists the action in control_actions; read
//     from link.base at every tap, never from the app's tunnel route (orchestrator 4, 21 Dec 2026: the tunnel reaches the
//     door with no Tailscale login, so login-based answers from it can't be trusted for Gabe's controls); else a short note
//   - a confirm sheet names the printer; Stop says it ends the print; "Test first" sends dry_run=true
//   - exactly one POST /control per tap, to link.base (the Tailscale door, as Send does); the app never repeats it
//   - settings use typed values, only when the door advertises that action for this exact printer
//   - arbitrary G-code and practice commands never leave the twin
import {HAS_LIVE_CONTROLS} from '../b19/edition.mjs';
import {allowControl, simulatedBy, simulatedWords, onGateChange} from '../b19/control-gate.mjs';
import {bus as realBus, topic as realTopic} from '../b19/uns.mjs';
import {doorLink, twinId, stateWords, isHeld, holdShort, scrubText, connState, CONN_WORDS, FINISH_HINT, liveTelemetry, printErrorCode} from './door-link.mjs';

export const ACTIONS = ['pause', 'resume', 'stop'];
// The states each action fits (the door checks the same and answers 409 otherwise).
export const FITS = {pause: ['RUNNING'], resume: ['PAUSE'], stop: ['RUNNING', 'PAUSE', 'PREPARE']};
const HEALTH_MS = 8000, POST_MS = 30000;
const VERB = {pause: 'Pause', resume: 'Resume', stop: 'Stop'};
const PAST = {pause: 'paused', resume: 'resumed', stop: 'stopped'};
const SETTINGS = {
  chamber_light: {label: 'Chamber light', values: ['on', 'off'], unit: ''},
  part_fan: {label: 'Part cooling fan', max: 100, unit: '%'},
  speed_level: {label: 'Print speed', values: ['1', '2', '3', '4'], unit: ''},
  nozzle_temp: {label: 'Nozzle target', max: 300, unit: ' °C'},
  bed_temp: {label: 'Bed target', max: 100, unit: ' °C'},
};
const SPEED_LABELS = ['Silent', 'Standard', 'Sport', 'Ludicrous'];
const allowSetting = (action, value) => {
  const setting = Object.hasOwn(SETTINGS, action) ? SETTINGS[action] : null;
  return Boolean(setting && (setting.values ? setting.values.includes(value)
    : Number.isInteger(value) && value >= 0 && value <= setting.max));
};
const describeSetting = (action, value) => `${SETTINGS[action].label} to ${action === 'speed_level'
  ? SPEED_LABELS[Number(value) - 1] : value + SETTINGS[action].unit}`;
const NAME_KEY = 'sweatshop-door-name';   // the name typed in the Send sheet (door-send.mjs)
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const timed = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('no answer'), {slow: true})), ms); })]).finally(() => clearTimeout(t)); };
const say = v => typeof v === 'string' ? v : v && typeof v === 'object' ? String(v.message || v.reason || JSON.stringify(v)) : v == null ? '' : String(v);
const clean = v => scrubText(say(v)).slice(0, 160);
const reasonOf = (j, status) => clean(j?.reason || j?.message || j?.error || j?.detail) || `The shop door said no (${status}).`;

export const NOTES = {
  notWired: "The door can't pause or stop yet. Nothing was sent.",
  actionMissing: action => `The door can't ${action} yet. Nothing was sent.`,
  unreachable: "Can't reach the shop door's controls from this phone. Turn on Tailscale, then try again.",
  offline: "The shop door isn't answering, so nothing was sent.",
  other: 'The shop gateway does not support this action. Nothing was sent.',
  missing: 'Waiting for a current reading from this printer. Nothing was sent.',
  startPrint: 'To start a real print, use Send to printer in the slicer. Nothing was sent.',
  practice: "Practice buttons don't reach the real printer. Nothing was sent.",
  notFit: (action, name) => action === 'pause' ? `${name} isn't printing right now, so there's nothing to pause.`
    : action === 'resume' ? `${name} isn't paused, so there's nothing to resume.` : `${name} isn't printing, so there's nothing to stop.`,
};

// ---- Door status row -> the twin's printer report ------------------------------------------------------------------
const isStale = row => !!row && (row.stale === true || /^STALE$/i.test(String(row.state || '')));
// Door state words -> the Bambu report's gcode_state. Unknown and stale readings become 'UNKNOWN' (not a printing state).
export function gcodeState(row) {
  if (!row || isStale(row)) return 'UNKNOWN';
  const s = String(row.state || '').toUpperCase();
  if (s === 'RUNNING' || s === 'PRINTING') return 'RUNNING';
  if (s === 'PAUSE' || s === 'PAUSED') return 'PAUSE';
  if (s === 'PREPARE' || s === 'SLICING') return 'PREPARE';
  if (s === 'FINISH' || s === 'FINISHED' || s === 'COMPLETE') return 'FINISH';
  if (s === 'FAILED' || s === 'ERROR') return 'FAILED';
  if (s === 'IDLE' || s === 'STANDBY' || s === 'READY') return 'IDLE';
  return 'UNKNOWN';
}
const flagText = (v, words) => v === true ? words : typeof v === 'string' && v.trim() && !/^(false|0|none|null)$/i.test(v.trim()) ? clean(v).slice(0, 80) : '';
const timeOf = at => { try { return new Date(at).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}); } catch { return ''; } };

// The report the screens read for a live printer. Only door fields; everything else is left out on purpose.
// opts: {name, offline, lastWords, lastAt, missing}
export function reportFromRow(row, {name = '', offline = false, lastWords = '', lastAt = 0, missing = false} = {}) {
  const stale = !offline && (missing || isStale(row));
  const state = offline || stale ? 'UNKNOWN' : gcodeState(row);
  const r = {gcode_state: state, stg: [], stg_cur: 255, hms: [], print_error: 0};
  if (!offline && !stale) {
    const {light_on: lightOn, ...readings} = liveTelemetry(row);
    Object.assign(r, readings);
    if (lightOn !== undefined) r.lights_report = [{node: 'chamber_light', mode: lightOn ? 'on' : 'off'}];
  }
  const pct = Number(row?.percent);
  if (!offline && !stale && state !== 'UNKNOWN' && Number.isFinite(row?.percent)) r.mc_percent = Math.max(0, Math.min(100, Math.round(pct)));
  const current = !offline && !stale && state !== 'UNKNOWN';
  const job = current && typeof row?.subtask === 'string' ? row.subtask : '';
  if (job) r.subtask_name = clean(job).slice(0, 80);
  const alerts = current && Array.isArray(row?.reported_alerts) ? row.reported_alerts : [];
  const code = current ? printErrorCode(row?.print_error, alerts) : '';
  const codes = [...new Set([...alerts.map(alert => alert.code), code].filter(Boolean))];
  r.print_error = code;
  if (codes.length) r.hms = codes.map(code => ({code, message: 'Printer-reported alert'}));
  const fault = flagText(row?.fault, 'the printer reports a fault'), warning = flagText(row?.warning, 'the printer reports a warning');
  const held = !offline && isHeld(row);
  const words = offline ? 'Offline' : stale ? 'No recent status' : stateWords(row) || 'Status unknown';
  const age = Number(row?.age_s);
  let title, detail = '', banner, tone, tag;
  if (offline) {
    title = 'OFFLINE';
    detail = `The shop door isn't answering.${lastWords ? ` Last real status: ${lastWords}${lastAt ? ` at ${timeOf(lastAt)}` : ''}.` : ''}`;
    banner = 'OFFLINE · no answer from the shop door'; tone = 'bad'; tag = 'OFFLINE';
  } else if (stale) {
    title = 'No recent status';
    detail = missing ? `${name || 'This printer'} hasn’t sent a recent update.` : `The door has no fresh reading from ${name || 'this printer'}${Number.isFinite(age) && age > 0 ? ` (last ${age >= 120 ? Math.round(age / 60) + ' min' : Math.round(age) + ' s'} ago)` : ''}.`;
    banner = 'NO RECENT STATUS'; tone = 'warn'; tag = 'NO STATUS';
  } else {
    title = `LIVE · ${held ? 'On hold' : words}`;
    const parts = [];
    if (state === 'FINISH' && !held && !fault) parts.push(FINISH_HINT);   // Codex's note, 21 Dec 2026 (relayed by orchestrator 4)
    if (job) parts.push(`Job: ${job}`);
    if (held) parts.push(`On hold: ${holdShort(row)}`);
    if (fault && !codes.length) parts.push(`Reported alert: ${fault}`);
    if (warning) parts.push(`Warning: ${warning}`);
    if (codes.length) parts.push(`Reported alert: ${codes.join(', ')}`);
    detail = parts.join(' · ');
    tone = fault || r.print_error || state === 'FAILED' ? 'bad' : held || warning || codes.length ? 'warn' : 'ok';
    banner = held ? `ON HOLD · ${holdShort(row)}` : fault || codes.length ? 'REPORTED ALERT' : `LIVE · ${words}${job ? ' · ' + job : warning ? ' · ' + warning : ''}`;
    tag = held ? 'ON HOLD' : fault || codes.length ? 'REPORTED ALERT' : state === 'FAILED' ? 'LIVE · ERROR' : warning ? 'LIVE · WARNING' : 'LIVE';
  }
  r.twin_live = {source: 'door', offline, stale, held, words, title, detail, tag, banner: {text: banner, tone}, key: [title, detail, banner].join('|')};
  return r;
}

// The twin's existing controls emit simulator commands. Translate only exact, single-action settings.
export function settingFromCommand(payload) {
  const system = payload?.system, print = payload?.print;
  if (system?.command === 'ledctrl' && system.led_node === 'chamber_light' && allowSetting('chamber_light', system.led_mode)) {
    return {action:'chamber_light', value:system.led_mode};
  }
  if (print?.command === 'print_speed' && allowSetting('speed_level', print.param)) return {action:'speed_level', value:print.param};
  if (print?.command !== 'gcode_line' || typeof print.param !== 'string') return null;
  const line = print.param.trim();
  if (line === 'M107') return {action:'part_fan', value:0};
  const match = /^(M104|M140|M106(?: P1)?) S([0-9]{1,3})$/.exec(line);
  if (!match) return null;
  const value = Number(match[2]);
  if (match[1].startsWith('M106')) return value <= 255 ? {action:'part_fan', value:Math.round(value * 100 / 255)} : null;
  const action = match[1] === 'M104' ? 'nozzle_temp' : 'bed_temp';
  return allowSetting(action, value) ? {action, value} : null;
}

// ---- Door calls: the Tailscale door at link.base (GET /health per tap, one POST /control per tap) ---------------------
export async function readControlHealth(link, f = (u, o) => fetch(u, o), ms = HEALTH_MS) {
  if (!link?.base) return {reach: false};
  try {
    const r = await timed(f(`${link.base}/health`, {mode: 'cors', credentials: 'omit', cache: 'no-store', headers: {Accept: 'application/json'}}), ms);
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || typeof j !== 'object') return {reach: true, wired: false, actions: []};
    const actions = Array.isArray(j.control_actions) ? [...new Set(j.control_actions.map(a => String(a).toLowerCase()).filter(a => ACTIONS.includes(a)))] : [];
    const health = {reach: true, wired: j.control_wired === true, actions};
    if (j.settings_control_version === 1 && Array.isArray(j.printer_settings)) {
      health.settings = new Map(j.printer_settings.filter(p => typeof p?.printer === 'string' && Array.isArray(p.actions))
        .map(p => [p.printer, new Set(p.actions.filter(action => Object.hasOwn(SETTINGS, action)))]));
    }
    return health;
  } catch { return {reach: false}; }
}
// Whether the door can take this action right now: {ok} or {ok:false, note}.
export function controlGate(health, action) {
  if (!ACTIONS.includes(action)) return {ok: false, note: NOTES.other};
  if (!health?.reach) return {ok: false, note: NOTES.unreachable};
  if (!health.wired) return {ok: false, note: NOTES.notWired};
  if (!health.actions?.includes(action)) return {ok: false, note: NOTES.actionMissing(action)};
  return {ok: true};
}
// One POST per call; the caller makes exactly one call per tap. Nothing here repeats a POST.
// -> {kind:'dry', wouldDo} | {kind:'done', printer, action, state, wasTest} | {kind:'refused', status, reason} | {kind:'error', reason} | {kind:'noanswer'}
export async function postControl(link, {printer, action, value, dryRun, requestedBy}, f = (u, o) => fetch(u, o), ms = POST_MS) {
  // The one gate (b19/control-gate.mjs): Anthony's safety switch on, or the app in Simulation: nothing is sent.
  const sim = simulatedBy();
  if (sim) return {kind: 'simulated', by: sim};
  if (!link?.base) return {kind: 'error', reason: "This phone doesn't know where the shop door is."};
  const setting = allowSetting(action, value);
  if (!ACTIONS.includes(action) && !setting) return {kind: 'error', reason: 'This action is not supported by the printer controls.'};
  const form = new FormData();
  form.append('printer', String(printer));
  form.append('action', action);
  if (setting) form.append('value', String(value));
  form.append('dry_run', dryRun === false ? 'false' : 'true');   // anything but an explicit false is a test
  form.append('requested_by', String(requestedBy || 'Gabe').slice(0, 60));
  let r;
  try { r = await timed(f(`${link.base}/control`, {method: 'POST', mode: 'cors', credentials: 'omit', cache: 'no-store', body: form}), ms); }
  catch { return {kind: 'noanswer'}; }
  const j = await r.json().catch(() => null);
  if (r.status === 409 || r.status === 403) return {kind: 'refused', status: r.status, reason: reasonOf(j, r.status)};
  if (!r.ok || j?.ok !== true) return {kind: 'error', reason: reasonOf(j, r.status)};
  if (j.dry_run === true) return {kind: 'dry', wouldDo: clean(j.would_do)};
  if (setting && (j.printer !== printer || j.action !== action || String(j.value) !== String(value) || j.verified !== true)) {
    return {kind: 'noanswer'};
  }
  return {kind: 'done', printer: clean(j.printer) || String(printer), action: clean(j.action) || action, state: clean(j.state), wasTest: dryRun !== false};
}

// ---- The twin side: live reports, the command router, the confirm sheet's actions ------------------------------------
// ids: Map twin id -> machine name. ui: {note(text), confirm(ctl)}. Everything else can be swapped for tests.
export function createDoorTwin({ids, link, bus = realBus, topic = realTopic, fetchImpl = (u, o) => fetch(u, o), allow = () => true,
  ui = {note() {}, confirm() {}}, requestedBy = () => 'Gabe', now = () => Date.now(), postMs = POST_MS, healthMs = HEALTH_MS} = {}) {
  const bound = new Map();   // twin id -> unambiguous current gateway name
  const last = new Map();    // twin id -> {words, at} of the last real reading
  const rows = new Map();    // twin id -> the last status row the door sent
  let health = null, chipDraw = null;

  function publish(id, report, connected) {
    bus.publish(topic.link(id), {source: 'live', connected, via: link.via || 'door'}, {source: 'live'});   // first, so the practice copy stops writing
    bus.publish(topic.report(id), report, {source: 'live'});
  }
  // Simulation (the Printers screen's selector, b19/control-gate.mjs): the twin's printers go back to their practice copies
  // and nothing here acts for a real printer; Real printers ties them to the door again at the next look.
  let released = false;
  function release() {
    if (released) return;
    released = true;
    bound.clear();
    for (const id of ids.keys()) bus.publish(topic.link(id), {source: 'sim', connected: true});
  }
  function onLink(l = link) {
    if (simulatedBy() === 'mode') { release(); chipDraw?.(); return; }
    released = false;
    const gatewayNames = new Map();
    const reporting = l.mode === 'live';
    if (reporting) {
      for (const {name} of l.printers || []) {
        const id = twinId(name);
        gatewayNames.set(id, gatewayNames.has(id) ? null : name);
      }
    }
    bound.clear();
    for (const [id, expectedName] of ids) {
      const name = gatewayNames.get(id);
      const row = name ? l.statusOf(name) : null;
      if (row) rows.set(id, row);
      else rows.delete(id);
      if (name && row && gcodeState(row) !== 'UNKNOWN') {
        bound.set(id, name);
        const report = reportFromRow(row, {name});
        last.set(id, {words: report.twin_live.words, at: now()});
        publish(id, report, true);
      } else {
        const waiting = reporting || l.mode === 'checking' || l.mode === 'images';
        publish(id, reportFromRow(row, {name: expectedName, offline: !waiting, missing: !row,
          lastWords: last.get(id)?.words, lastAt: last.get(id)?.at}), false);
      }
    }
    chipDraw?.();
  }
  async function refreshHealth() { health = await readControlHealth(link, fetchImpl, healthMs); chipDraw?.(); return health; }
  const isLive = id => ids.has(id) && !released;
  const connected = id => {
    const name = bound.get(id);
    return !!name && gcodeState(link.statusOf(name)) !== 'UNKNOWN' && bus.get(topic.link(id))?.connected === true;
  };

  async function onCommand(id, payload) {
    if (!isLive(id)) return;   // the explicit Simulation mode owns its practice commands
    if (!bound.has(id)) {
      if (allow()) ui.note(link.mode === 'live' ? NOTES.missing : NOTES.offline);
      return;
    }
    const p = payload?.print ?? payload?.system ?? {};
    const action = String(p.command || '');
    const sim = simulatedBy();
    const setting = settingFromCommand(payload);
    if (setting) {
      if (!allow()) return;
      if (sim) { ui.note(`${simulatedWords(sim)}. Nothing was sent.`); return; }
      const name = bound.get(id);
      const status = bus.get(topic.report(id));
      if (link.mode !== 'live' || !connected(id) || status?.gcode_state === 'UNKNOWN') { ui.note(NOTES.offline); return; }
      const capabilities = await refreshHealth();
      if (!capabilities.reach) { ui.note(NOTES.unreachable); return; }
      if (!capabilities.wired || !capabilities.settings?.get(name)?.has(setting.action)) {
        ui.note(`${name} does not offer ${SETTINGS[setting.action].label.toLowerCase()} control through the shop gateway. Nothing was sent.`);
        return;
      }
      if (released || simulatedBy() || !connected(id)) return;
      ui.confirm(confirmFor(id, name, setting.action, '', setting.value));
      return;
    }
    if (!ACTIONS.includes(action)) {
      const note = action === 'project_file' ? NOTES.startPrint : ['set_warp', 'inject_fault'].includes(action) ? NOTES.practice : NOTES.other;
      ui.note(sim ? `${simulatedWords(sim)}. ${note}` : note);
      return;
    }
    if (!allow()) return;
    const name = bound.get(id);
    if (sim) {
      // Anthony's safety switch on: the same sheet, simulated; no request to the door at all (not even its /health).
      const state = bus.get(topic.report(id))?.gcode_state;
      if (!FITS[action].includes(state)) { ui.note(NOTES.notFit(action, name)); return; }
      ui.confirm(confirmFor(id, name, action, sim));
      return;
    }
    if (link.mode !== 'live' || !connected(id)) { ui.note(NOTES.offline); return; }
    const state = bus.get(topic.report(id))?.gcode_state;
    if (!FITS[action].includes(state)) { ui.note(NOTES.notFit(action, name)); return; }
    const gate = controlGate(await refreshHealth(), action);   // the Tailscale door's own /health, read at every tap
    if (!gate.ok) { ui.note(gate.note); return; }
    if (released || simulatedBy() || bound.get(id) !== name || !connected(id)) return;
    ui.confirm(confirmFor(id, name, action));
  }
  function confirmFor(id, name, action, sim = '', value) {
    const setting = Object.hasOwn(SETTINGS, action);
    const change = setting ? describeSetting(action, value) : '';
    let busy = false, done = false;
    const ctl = {
      id, printer: name, action, sim,
      title: setting ? `${name}: ${change}?` : `${VERB[action]} ${name}?`,
      body: setting ? `Apply this change to the real ${name} in the shop.` : sim ? `${simulatedWords(sim)}. This runs on the twin only: the real ${name} in the shop isn't touched.` : action === 'pause' ? `The real ${name} in the shop pauses its print. You can resume it from here.`
        : action === 'resume' ? `The real ${name} in the shop carries on with its print.`
        : `This ends the print on the real ${name}. A stopped print can't be resumed.`,
      goLabel: setting ? 'Apply' : (action === 'stop' ? 'Stop the print' : VERB[action]) + (sim ? ' (simulated)' : ''),
      get busy() { return busy; }, get done() { return done; },
      // One tap = one call = at most one POST. dryRun true for "Test first", false only for the confirm button.
      async run(dryRun) {
        if (busy || done) return null;
        if (!allow()) return null;
        const now2 = simulatedBy();   // the gate, read at the tap
        if (now2) { if (dryRun === false) done = true; return {kind: 'simulated', by: now2}; }
        busy = true;
        let res;
        try {
          if (released || link.mode !== 'live' || bound.get(id) !== name || !connected(id)) {
            return {kind:'refused', reason:link.mode === 'live' ? NOTES.missing : NOTES.offline};
          }
          const state = bus.get(topic.report(id))?.gcode_state;
          if (setting ? state === 'UNKNOWN' : !FITS[action].includes(state)) {
            return {kind:'refused', reason:setting ? NOTES.missing : NOTES.notFit(action, name)};
          }
          res = await postControl(link, {printer: name, action, value, dryRun: dryRun === false ? false : true, requestedBy: requestedBy()}, fetchImpl, postMs);
        }
        finally { busy = false; }
        if (dryRun === false && (res.kind === 'done' || res.kind === 'noanswer')) done = true;
        if (res.kind === 'done') {
          // The door's own answer says the printer's state after the command: show it now, then read the full status
          // again (twice, in case a regular read was already running and skipped the first).
          if (res.state && link.mode === 'live' && connected(id)) {
            publish(id, reportFromRow({...rows.get(id), state: res.state}, {name}), true);
          }
          try { link.check?.(); setTimeout(() => { try { link.check?.(); } catch { /* the next look shows it */ } }, 2500); } catch { /* the next look shows it */ }
        }
        return res;
      },
      words(res, dryRun) {
        if (setting && res?.kind === 'done') return res.wasTest
          ? {tone:'bad', text:'The shop door treated the test as real. Check the printer.'}
          : {tone:'good', text:`${name} confirmed the change. ${change}.`};
        if (setting && res?.kind === 'simulated') return {tone:'good', text:`${simulatedWords(res.by)}. Nothing was sent.`};
        if (setting && res?.kind === 'noanswer') return {tone:'bad', text:`No confirmed change from ${name}. Check the device before trying again.`};
        return answerWords(res, {name, action, dryRun});
      },
    };
    return ctl;
  }
  for (const id of ids.keys()) bus.subscribe(topic.command(id), m => { void onCommand(id, m.value); }, {replay: false});
  // The selector moved between Simulation and Real printers: let go of the printers, or tie them to the door again.
  onGateChange(() => { try { onLink(link); } catch (error) { console.error(error); } });

  // The pill reads the same steadied state as the camera tiles (door-link.mjs connState and CONN_WORDS; 21 Dec 2026,
  // orchestrator 4 relaying Anthony: the pill kept flipping between connected and not connected).
  function chipWords() {
    const c = connState(link), w = CONN_WORDS[c];
    if (c === 'connected' && link.mode === 'images') return {state: 'live', text: w.pill + ' (pictures only)',
      detail: "Camera pictures are available. Live controls need current printer status."};
    if (c === 'connecting') return {state: 'trying', text: w.pill, detail: 'Checking the shop door.'};
    if (c === 'permission') return {state: 'trying', text: w.pill, detail: link.asking ? "Choose Allow in Chrome's box near the address bar."
      : "Chrome will ask to let this app reach devices on your local network (Gabe's printers). Tap this button, then choose Allow in Chrome's box."};
    if (c === 'blocked') return {state: 'off', text: w.pill,
      detail: 'To fix it: tap the icon left of the web address, then Site settings, then Local network access: Allow. Then reload this page.'};
    if (c === 'offline') return {state: 'off', text: w.pill,
      detail: "The app isn't getting status from the shop door right now and keeps trying. Real printers show Offline until the connection returns. Nothing here reaches a real printer until it connects."};
    if (link.mode === 'live') {
      if (!link.printers.some(({name}) => gcodeState(link.statusOf(name)) !== 'UNKNOWN')) {
        return {state:'trying', text:'Waiting for printer readings', detail:'The shop connection is up. The printers have no current readings.'};
      }
      const c = !health ? 'checked when you tap one' : !health.reach ? "this phone can't reach the door's controls (Tailscale)" : health.wired ? `ready (${health.actions.join(', ') || 'none listed'})` : "the door can't pause or stop yet";
      return {state: 'live', text: "Gabe's shop · connected",
        detail: `Live status from the shop door. Pause, Resume and Stop: ${c}. The screen shows dashes wherever the shop door has no reading.`};
    }
    if (link.mode === 'checking') return {state: 'trying', text: "Gabe's shop · connecting…", detail: 'Checking the shop door.'};
    return {state: 'off', text: "Gabe's shop · not connected",
      detail: "The app isn't getting status from the shop door right now. Real printers show Offline until the connection returns. Nothing here reaches a real printer until it connects."};
  }
  return {
    onLink, onCommand, isLive, refreshHealth, chipWords, link, bound,
    health: () => health,
    // The chip's note asks the door's /health only when Gabe opens it (and every control tap asks again), so the app
    // makes no request to the Tailscale door on its own.
    watchChip(set, chip) { chipDraw = () => { const w = chipWords(); set(w.state, w.text, w.detail); }; chipDraw(); chip?.addEventListener?.('click', () => { if (connState(link) === 'permission') void link.allow?.(); else if (link.mode === 'live') void refreshHealth(); }); },   // allow() inside the tap: Chrome's question comes from it
    state: () => ({mode: link.mode, bound: Object.fromEntries(bound), health}),
  };
}

export function answerWords(res, {name, action, dryRun}) {
  if (!res) return {tone: '', text: ''};
  if (res.kind === 'simulated') return {tone: 'good', text: dryRun ? `✓ ${simulatedWords(res.by)}. The test would ask the door to ${action} ${name}. Nothing was sent.`
    : `✓ ${simulatedWords(res.by)}. The real ${name} was not ${PAST[action]}: nothing was sent to the shop door.`};
  if (res.kind === 'refused' && res.status === 403) return {tone: 'bad', text: `The shop door refused: ${res.reason}`};
  if (res.kind === 'dry') return {tone: 'good', text: `✓ Test passed: the door would ${res.wouldDo || `${action} ${name}`}. Nothing was changed.`};
  if (res.kind === 'done') {
    const now = res.state ? ` Now: ${res.state.toLowerCase()}.` : '';
    return {tone: res.wasTest ? 'bad' : 'good', text: (res.wasTest ? 'The shop door treated this as a real action, not a test. ' : '') + `✓ The shop door says ${res.printer || name} ${PAST[action]}.${now}`};
  }
  if (res.kind === 'refused') return {tone: 'bad', text: `${dryRun ? 'Test' : 'Not done'}: ${res.reason}`};
  if (res.kind === 'noanswer') return {tone: 'bad', text: dryRun ? 'No answer from the shop door. Check that Tailscale is on, then test again.'
    : `No answer from the shop door, so the app can't tell whether ${name} ${PAST[action]}. Look at its camera before you try again.`};
  return {tone: 'bad', text: res.reason || 'Something went wrong.'};
}

// ---- Browser: note, confirm sheet, wiring ---------------------------------------------------------------------------
const CSS = `
#b19ScreenBar .live{max-width:calc(100vw - 24px);color:#fff;font:600 12.5px/1.3 system-ui,-apple-system,sans-serif;text-shadow:0 1px 3px #000;padding-left:4px}
#b19ScreenBar .live[data-tone=bad]{color:#ffb4a8}#b19ScreenBar .live[data-tone=warn]{color:#ffd48a}
#b19DoorNote{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 136px);transform:translateX(-50%);z-index:75;width:max-content;max-width:min(92vw,420px);
  box-sizing:border-box;padding:10px 14px;border-radius:14px;background:#141617;border:1px solid #6b5a12;color:#f5e6a8;font:600 14px/1.35 system-ui,-apple-system,sans-serif;
  box-shadow:0 6px 20px rgba(0,0,0,.45);text-align:center}
#b19DoorNote[hidden],#b19DoorSheet[hidden]{display:none}
#b19DoorSheet{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;background:rgba(0,0,0,.55)}
#b19DoorSheet .dc-card{width:min(100%,380px);max-height:100%;overflow:auto;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:14px;border-radius:18px;
  background:#141617;border:1px solid #3a3f42;color:#e8ecec;font:14px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#b19DoorSheet .dc-t{font-size:18px;font-weight:800;color:#fff}
#b19DoorSheet .dc-b,#b19DoorSheet .dc-a{margin:0}
#b19DoorSheet .dc-a:empty{display:none}
#b19DoorSheet .dc-a{padding:8px 10px;border-radius:10px;background:#1f2426}
#b19DoorSheet .dc-a[data-tone=good]{color:#9ff0b4}#b19DoorSheet .dc-a[data-tone=bad]{color:#ffb4a8}
#b19DoorSheet .dc-row{display:flex;gap:8px}
#b19DoorSheet button{flex:1 1 0;appearance:none;min-height:46px;border-radius:14px;border:1px solid #4a4f52;background:#22272a;color:#fff;font:700 15px system-ui,-apple-system,sans-serif;padding:0 10px}
#b19DoorSheet button:disabled{opacity:.45}
#b19DoorSheet .dc-go{border:0;background:#f2a531;color:#1a1300}
#b19DoorSheet [data-action=resume] .dc-go{background:#31cf50;color:#06210d}
#b19DoorSheet [data-action=stop] .dc-go{background:#d23a2a;color:#fff}
#b19DoorSheet .dc-test{background:transparent;border-color:#f2a531;color:#f5d08a}`;

function domUi(doc = document) {
  if (!doc.getElementById('b19DoorCss')) { const s = doc.createElement('style'); s.id = 'b19DoorCss'; s.textContent = CSS; doc.head.append(s); }
  let toast = null, timer = 0, sheet = null;
  function note(text) {
    if (!toast) { toast = doc.createElement('div'); toast.id = 'b19DoorNote'; toast.setAttribute('role', 'status'); doc.body.append(toast); }
    toast.textContent = text; toast.hidden = false;
    clearTimeout(timer); timer = setTimeout(() => { toast.hidden = true; }, 4200);
  }
  function confirm(ctl) {
    sheet?.remove();
    sheet = doc.createElement('div'); sheet.id = 'b19DoorSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', ctl.title);
    sheet.innerHTML = `<div class="dc-card" data-action="${esc(ctl.action)}" data-sim="${esc(ctl.sim || '')}"><b class="dc-t">${esc(ctl.title)}</b><p class="dc-b">${esc(ctl.body)}</p>
      <p class="dc-a" role="status" aria-live="polite"></p>
      <div class="dc-row"><button type="button" class="dc-go">${esc(ctl.goLabel)}</button></div>
      <div class="dc-row"><button type="button" class="dc-test">Test first</button><button type="button" class="dc-x">Cancel</button></div></div>`;
    doc.body.append(sheet);
    const $ = s => sheet.querySelector(s), go = $('.dc-go'), test = $('.dc-test'), x = $('.dc-x'), out = $('.dc-a');
    const sync = () => { go.disabled = test.disabled = ctl.busy || ctl.done; go.hidden = test.hidden = ctl.done; x.textContent = ctl.done ? 'Close' : 'Cancel'; };
    const tap = async dryRun => {
      if (ctl.busy || ctl.done) return;
      out.removeAttribute('data-tone'); out.textContent = ctl.sim ? 'Simulating…' : dryRun ? 'Testing with the shop door (nothing changes)…' : `Asking the shop door to ${ctl.action} ${ctl.printer}…`;
      const run = ctl.run(dryRun); sync();
      const res = await run;
      if (!res) { out.textContent = ''; sync(); return; }
      const w = ctl.words(res, dryRun); out.dataset.tone = w.tone; out.textContent = w.text; sync();
    };
    go.addEventListener('click', () => void tap(false));
    test.addEventListener('click', () => void tap(true));
    x.addEventListener('click', () => { sheet.remove(); sheet = null; });
    sheet.addEventListener('click', e => { if (e.target === sheet && !ctl.busy) { sheet.remove(); sheet = null; } });
    sync();
  }
  return {note, confirm};
}

// Gabe's edition: start the live reports and the router for the twin's printers (ids: Map twin id -> machine name).
let mounted = null;
export function mountDoorTwin({ids} = {}) {
  if (!HAS_LIVE_CONTROLS || !globalThis.document || !ids?.size) return null;
  if (mounted) return mounted;
  const link = doorLink(); if (!link) return null;
  const savedName = () => { try { return localStorage.getItem(NAME_KEY) || 'Gabe'; } catch { return 'Gabe'; } };
  const twin = createDoorTwin({ids, link, allow: allowControl, ui: domUi(), requestedBy: savedName});
  link.subscribe(twin.onLink);
  link.need('twin', true);
  globalThis.__b19DoorTwin = twin;   // for tests and the console
  return (mounted = twin);
}
