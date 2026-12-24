// Words for a printer's live view (21 Dec 2026, Claude printer-live-view kit). Pure functions: no page, no network.
// printer-live.mjs draws the view from viewModel() below and from nothing else, so only the fields named in SHOWN_FIELDS
// can ever reach the screen. Gabe, relayed by Maya and forwarded by Anthony, 21 Dec 2026 (about 10:45 AM): "put a button
// on each printer in the digital twin so clicking the printer opens what it is printing, its live camera frame off the
// door route".
import {stateWords, isHeld, holdShort, holdFull, scrubText, isFinished, FINISH_HINT, printErrorCode} from './door-link.mjs';

// The door status fields this view reads (orchestrator 5, 21 Dec 2026, from the door's GET /print/status rows). Anything
// else in a row (for example alert_destination or offline_recovery) is never read here.
export const SHOWN_FIELDS = ['name', 'model', 'state', 'percent', 'subtask', 'print_error', 'fault', 'warning', 'attention',
  'held', 'hold_kind', 'hold_reason', 'frame_at', 'age_s', 'stale', 'reported_alerts'];
const take = row => Object.fromEntries(SHOWN_FIELDS.filter(k => row?.[k] !== undefined && row[k] !== null).map(k => [k, row[k]]));
const clean = (v, n = 160) => scrubText(v).slice(0, n);
const S = v => String(v ?? '').toUpperCase();

// "1 h 20 min", "22 min", "under 1 min" (the same form as the Send sheet's times).
export function duration(seconds) {
  const s = Math.round(Number(seconds) || 0);
  if (s <= 0) return '';
  if (s < 60) return 'under 1 min';
  const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

// The job's name as the door sends it (subtask), with the file extension dropped: "Vampire_plate_3.gcode.3mf" ->
// "Vampire_plate_3". Cleaned of local addresses, Windows paths and serial-like codes first.
export function jobName(subtask) {
  return clean(subtask, 120).replace(/\.(gcode\.3mf|3mf|gcode|bgcode|stl)$/i, '').trim();
}
const norm = s => String(s ?? '').toLowerCase().replace(/\.(gcode\.3mf|3mf|gcode)$/, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();

// ---- Picture age ------------------------------------------------------------------------------------------------------
// The door keeps a picture for 75 s (its x-frame-expires window; orchestrator 5 relaying the door's source, 21 Dec 2026).
// frameAt: when the door took the picture, in seconds (the x-frame-at header, else the status row's frame_at). A picture
// with no time, or older than 75 s, reads as stale.
export const PICTURE_FRESH_S = 75;
export function pictureAgeWords(frameAt, nowMs = Date.now(), expiresAt = null) {
  const at = Number(frameAt);
  if (!Number.isFinite(at) || at <= 0 || !Number.isFinite(nowMs) || at > nowMs / 1000) return {state: 'stale', seconds: null, text: 'Picture time unknown (may be old)'};
  const s = Math.max(0, Math.round(nowMs / 1000 - at));
  const late = Number.isFinite(Number(expiresAt)) && Number(expiresAt) > 0 && nowMs / 1000 > Number(expiresAt);
  if (s <= PICTURE_FRESH_S && !late) return {state: 'fresh', seconds: s, text: `Picture: ${s} s old`};
  const words = s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
  return {state: 'stale', seconds: s, text: `Picture: ${words} old (stale)`};
}

// ---- State in plain words -----------------------------------------------------------------------------------------------
// The door's states: RUNNING, FINISH, FAILED, PAUSE, STANDBY, STALE (and IDLE / PREPARE from the printers themselves).
export function stateKind(row) {
  if (!row) return 'unknown';
  if (isHeld(row)) return 'held';
  if (row.stale === true || S(row.state) === 'STALE') return 'unknown';
  const s = S(row.state);
  if (s === 'FAILED' || s === 'ERROR') return 'bad';
  if (s === 'RUNNING' || s === 'PRINTING' || s === 'PREPARE' || s === 'SLICING') return 'busy';
  if (s === 'PAUSE' || s === 'PAUSED') return row.fault ? 'bad' : 'paused';
  if (s === 'FINISH' || s === 'FINISHED' || s === 'COMPLETE') return 'done';
  if (s === 'IDLE' || s === 'STANDBY' || s === 'READY') return 'idle';
  return row.fault ? 'bad' : 'unknown';
}
// "Printing", "Paused", "Finished", "Stopped with an error", "Idle", "On hold", "No recent status" (door-link.mjs
// stateWords, with the percent left to the progress bar).
export function stateLabel(row) {
  if (!row) return 'No status';
  if (isHeld(row)) return 'On hold';
  if (row.stale === true || S(row.state) === 'STALE') return 'No recent status';
  return stateWords({...row, percent: undefined}) || 'Status unknown';
}

// ---- Errors, holds and warnings in plain words ---------------------------------------------------------------------------
// A flag can be true, a word ("filament runout"), a list of words, or an object with a message. "false", "0" and "none"
// count as no flag.
function flagText(v) {
  if (v === true) return true;
  if (v == null || v === false || v === 0) return '';
  if (Array.isArray(v)) return v.map(flagText).filter(x => typeof x === 'string' && x).join('; ') || (v.length ? true : '');
  if (typeof v === 'object') return clean(v.message || v.reason || v.text || v.code || '', 120) || true;
  const t = String(v).trim();
  if (!t || /^(false|0|none|null|ok|no)$/i.test(t)) return '';
  return clean(t, 120);
}
// [{tone: 'bad' | 'warn', text, more?}] in the order a person should read them.
export function issueLines(row) {
  if (!row) return [];
  const out = [];
  if (isHeld(row)) {
    const full = holdFull(row), short = holdShort(row);
    out.push({tone: 'warn', kind: 'hold', text: `On hold: ${short}`, ...(full && full !== short ? {more: full} : {})});
  }
  if (row.stale || S(row.state) === 'STALE') return out;
  const fault = flagText(row.fault), alerts = row.reported_alerts || [];
  const codes = [...new Set([...alerts.map(alert => alert.code), printErrorCode(row.print_error, alerts)].filter(Boolean))];
  for (const code of codes) out.push({tone: fault ? 'bad' : 'warn', kind: 'alert', text: `Reported alert: ${code}`});
  if (fault && !codes.length) out.push({tone: 'bad', kind: 'fault', text: fault === true ? 'The printer reports a fault' : `Reported alert: ${fault}`});
  else if (/^(FAILED|ERROR)$/.test(S(row.state)) && !fault && !codes.length) out.push({tone: 'bad', kind: 'error', text: 'The print stopped with an error'});
  const warning = flagText(row.warning);
  if (warning) out.push({tone: 'warn', kind: 'warning', text: warning === true ? 'The printer reports a warning' : `Warning: ${warning}`});
  const attention = flagText(row.attention);
  if (attention) out.push({tone: 'warn', kind: 'attention', text: attention === true ? 'Needs attention' : `Needs attention: ${attention}`});
  return out;
}

// ---- Time left ----------------------------------------------------------------------------------------------------------
// The door sends no time left. Two ways to know it:
//  1. this device sent the job (door-send.mjs keeps it under JOBS_KEY with the slicer's time, slice_s): time left =
//     slicer time x what is left of the percent;
//  2. otherwise, how fast the percent rises while the view is open (createTimeLeft), shown as "(estimated)".
export const JOBS_KEY = 'sweatshop-door-jobs';   // the same key as door-send.mjs (the unit test checks they match)
const sameName = (a, b) => String(a ?? '').trim().toLowerCase().replace(/\s+/g, '-') === String(b ?? '').trim().toLowerCase().replace(/\s+/g, '-');
export function sentJobFor(name, row, {jobs = null, store = globalThis.localStorage, nowMs = Date.now()} = {}) {
  let list = jobs;
  if (!list) { try { list = JSON.parse(store?.getItem?.(JOBS_KEY) || '[]'); } catch { list = []; } }
  if (!Array.isArray(list)) return null;
  const j = list.find(x => x && sameName(x.printer, name));
  if (!j || !(Number(j.slice_s) > 0) || ['failed', 'rejected'].includes(j.status)) return null;
  if (nowMs - Number(j.at || 0) > (Number(j.slice_s) * 3 + 3600) * 1000) return null;   // an old job, not this print
  const a = norm(row?.subtask), b = norm(j.file);
  if (a && b && !(a === b || a.includes(b) || b.includes(a))) return null;               // the printer runs another job
  return {slice_s: Number(j.slice_s), file: j.file || '', at: Number(j.at || 0)};
}
// Readings of the percent while the view is open: add(percent, atMs). Needs at least two readings and a rising percent.
// The rate runs from the first time the percent was seen to change (when there are two changes; a first reading can
// come at any point within a percent) to the last change.
export function createTimeLeft() {
  let readings = [];
  return {
    add(percent, atMs, job = '') {
      const p = Number(percent);
      if (!Number.isFinite(p) || !Number.isFinite(atMs)) return;
      const last = readings[readings.length - 1];
      if (last && (p < last.p || job !== last.job)) readings = [];   // a new job, or the printer started over
      if (last && readings.length && p === last.p) return;           // the same percent again: no new information
      readings.push({p, t: atMs, job});
      if (readings.length > 60) readings = readings.slice(-60);
    },
    reset() { readings = []; },
    get count() { return readings.length; },
    // {seconds} or null
    estimate(nowMs = Date.now()) {
      if (readings.length < 2) return null;
      const first = readings[0], last = readings[readings.length - 1];
      if (!(last.p > first.p) || last.p >= 100) return null;
      const from = readings.length >= 3 ? readings[1] : first;
      const rate = (last.p - from.p) / (last.t - from.t);           // percent per ms
      if (!(rate > 0)) return null;
      const left = (100 - last.p) / rate - Math.max(0, nowMs - last.t);
      return {seconds: Math.max(60, Math.round(left / 1000))};
    },
  };
}
// The line under the progress bar, while the printer prints. kind: 'slice' (this device sent it), 'estimated', 'sim'
// (the simulated printer's own time), 'none' ("Time left not reported").
export function timeLeftWords({row, sent = null, estimate = null, simMinutes = null} = {}) {
  const pct = Number(row?.percent);
  if (simMinutes != null && Number.isFinite(Number(simMinutes))) {
    const d = duration(Number(simMinutes) * 60);
    return {kind: 'sim', text: d ? `About ${d} left (simulation)` : 'Almost done (simulation)'};
  }
  if (sent && Number.isFinite(pct)) {
    const d = duration(sent.slice_s * Math.max(0, 100 - pct) / 100);
    return {kind: 'slice', text: d ? `About ${d} left (slicer time)` : 'Almost done (slicer time)'};
  }
  if (estimate?.seconds) return {kind: 'estimated', text: `About ${duration(estimate.seconds)} left (estimated)`};
  return {kind: 'none', text: 'Time left not reported'};
}

// ---- What the view shows -------------------------------------------------------------------------------------------------
// printer: {name, model?, site?} from the door's printer list or the twin; row: the door's status row (or null).
// Returns only these keys: name, model, place, state, kind, job, percent, time, issues, hint, frameAt, ageS.
export function viewModel(printer, row, {sent = null, estimate = null, modelWords = '', placeWords = ''} = {}) {
  const r = row ? take(row) : null;
  const kind = stateKind(r);
  const pct = Number(r?.percent);
  const printing = !!r && kind === 'busy' && S(r.state) !== 'PREPARE' && S(r.state) !== 'SLICING';
  const shownPct = r && Number.isFinite(r.percent) && (printing || kind === 'paused' || kind === 'held' || kind === 'bad') ? Math.max(0, Math.min(100, Math.round(pct))) : kind === 'done' ? 100 : null;
  return {
    name: clean(printer?.name || r?.name || 'Printer', 40),
    model: clean(modelWords || printer?.model || r?.model || '', 40),
    place: clean(placeWords, 40),
    state: stateLabel(r),
    kind,
    job: r?.subtask ? jobName(r.subtask) : '',
    percent: shownPct,
    time: printing ? timeLeftWords({row: r, sent, estimate}) : null,
    issues: issueLines(r),
    hint: r && !isHeld(r) && isFinished(r) ? FINISH_HINT : '',
    frameAt: Number.isFinite(Number(r?.frame_at)) ? Number(r.frame_at) : null,
    ageS: Number.isFinite(Number(r?.age_s)) ? Number(r.age_s) : null,
  };
}

// The simulated printer's own report (b19/printer-device.mjs: gcode_state, mc_percent, mc_remaining_time, subtask_name,
// print_error, hms) as the same view. Labeled simulation by printer-live.mjs.
export function simViewModel(machine, report) {
  const st = S(report?.gcode_state || 'IDLE');
  const row = {name: machine?.name, state: st, percent: Number(report?.mc_percent) || 0};
  const kind = stateKind(row);
  const msg = Array.isArray(report?.hms) && report.hms[0]?.message ? clean(report.hms[0].message, 140) : '';
  const issues = [];
  if (msg) issues.push({tone: 'bad', kind: 'error', text: `Simulation: ${msg}`});
  else if (st === 'FAILED') issues.push({tone: 'bad', kind: 'error', text: 'Simulation: the print stopped'});
  const printing = st === 'RUNNING';
  return {
    name: clean(machine?.name || 'Printer', 40),
    model: clean(machine?.modelWords || machine?.model || '', 40),
    place: '',
    state: stateLabel(row),
    kind,
    job: report?.subtask_name ? jobName(report.subtask_name) : '',
    percent: printing || kind === 'paused' ? Math.max(0, Math.min(100, Math.round(row.percent))) : kind === 'done' ? 100 : null,
    time: printing ? timeLeftWords({row, simMinutes: Number(report?.mc_remaining_time) || 0}) : null,
    issues,
    hint: st === 'FINISH' ? FINISH_HINT : '',
    frameAt: null,
    ageS: null,
  };
}
