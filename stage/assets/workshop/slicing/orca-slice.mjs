// OrcaSlicer "Prepare" and "Preview" inside the twin's OrcaSlicer page (20 Dec 2026, Claude, printer-cams-slicing).
// Anthony, 20 Dec 2026 (relayed): slicing belongs under Printers → pick a printer → OrcaSlicer, not in a bottom tab,
// and it should look like the OrcaSlicer Device page. The Device page itself is not changed.
// Anthony, 20 Dec 2026: "just adjust the screen so that it all fits on one screen ... that is supposed to be my standard
// designs". So Prepare and Preview each fill exactly the space between the top bars and the bottom tabs, with no page
// scroll, and the Slice / Send button always shows above the tabs.
// Steps follow Whale's suggested order (20 Dec 2026, pending Gabe's confirmation): 1 model and revision, 2 printer,
// nozzle and material, 3 quantity and plate fit, 4 plate layout, 5 slice, 6 layers, warnings and estimates,
// 7 stop at file review. Sending to a printer stays separate and behind allowControl() (Gabe's own emails only).
// Engines (same pipeline in both copies): the cloud OrcaSlicer when /api/slicer/v1 answers; in Gabe's copy also the shop
// computer's helper; otherwise a labelled simulation. If the engine can't be reached mid-slice, that slice is simulated with
// a note; if OrcaSlicer refuses (for example "Filaments are not compatible with the plate type"), its own words show in red.
// Progress is saved on this device per edition and printer (slice-memory.mjs): Anthony, 20 Dec 2026 (relayed, summary): if
// Gabe is slicing something and leaves the app, his progress is saved, so everything is right there when he comes back.
import {IS_GABE, EDITION} from '../b19/edition.mjs';
import {allowControl} from '../b19/control-gate.mjs';
import {machines} from '../machines.mjs';
import {HOME_MODELS} from '../home/home-models.mjs'; // HOME FARM (21 Dec 2026)
import {parseGcode, formatDuration} from './gcode-parse.mjs';
import {mountOrcaPreview, PREVIEW_CSS} from './orca-preview.mjs';   // OrcaSlicer's Preview: Color Scheme, legend, layer and move sliders, G-code window (kit 3)
import {makeSampleGcode} from './sample-gcode.mjs';
import {sliceMemory, packText, unpackText} from './slice-memory.mjs';
import {openDoorSend, jobBar} from '../printer-cams/door-send.mjs';
import {mountOrcaMenu} from './orca-menu.mjs';   // OrcaSlicer's File, Edit, View, Preferences, Help, Calibration (20 Dec 2026)
import {createSettings, SETTINGS_CSS, GEAR_ICON} from './orca-settings.mjs';   // OrcaSlicer's Process, Filament, Printer settings (20 Dec 2026)
import {createPrepare, PREPARE_CSS} from './orca-prepare.mjs';   // OrcaSlicer's plate tools: plate type, Arrange, Plate Settings, objects, Move (20 Dec 2026)
import {createTransform, TRANSFORM_CSS} from './orca-transform.mjs';   // OrcaSlicer's transform tools: Rotate, Scale, Lay on Face, Transform menu, object settings (kit 2B)
import {createPlates, PLATES_CSS} from './orca-plates.mjs';   // OrcaSlicer's plates: Add plate, plate icons, Duplicate, Slice all, Select Plate (kit 2C)
import {openGabeSettings} from './gabe-settings-card.mjs';   // Gabe's copy only (button below)
import {loadFasterPlates, fasterFor} from './faster-plate.mjs';   // Gabe's copy only: Faster plate next to quantity

// Printer types the twin can slice for. The Giga needs an Elegoo profile first.
const TYPES = {
  A1: {key: 'a1-06', label: 'Bambu Lab A1', short: 'A1', nozzle: 0.6, layer: 0.3, bed: [256, 256], maxZ: 256},
  A2L: {key: 'a2l-08', label: 'Bambu Lab A2L', short: 'A2L', nozzle: 0.8, layer: 0.4, bed: [330, 320], maxZ: 325},
};
const SAMPLES = [
  {id: 'coaster', name: 'Practice coaster', short: 'Coaster', revs: ['Rev A'], size: [60, 40, 3]},
  {id: 'block', name: 'Practice block', short: 'Block', revs: ['Rev A', 'Rev B (taller)'], size: [40, 30, 6], tall: 12},
];
const MATERIALS = [{key: 'house-pla', label: 'House PLA', density: 1.24}, {key: 'pla-basic', label: 'Bambu PLA Basic', density: 1.24}, {key: 'petg-hf', label: 'Bambu PETG HF', density: 1.27}];
const GAP = 5;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const wait = ms => new Promise(r => setTimeout(r, ms));

// Lay copies out in a grid, centred on the bed, like OrcaSlicer's Arrange.
export function arrange(bed, [w, d], qty, gap = GAP) {
  if (!(w > 0 && d > 0) || w > bed[0] || d > bed[1]) return {max: 0, fits: false, centers: []};
  const cols = Math.floor((bed[0] + gap) / (w + gap)), rows = Math.floor((bed[1] + gap) / (d + gap));
  const max = cols * rows, n = Math.max(1, Math.min(qty, max));
  let useCols = Math.min(cols, Math.max(1, Math.round(Math.sqrt(n * (d + gap) / (w + gap)))));
  if (Math.ceil(n / useCols) > rows) useCols = Math.ceil(n / rows);
  const useRows = Math.ceil(n / useCols);
  const x0 = (bed[0] - (useCols * w + (useCols - 1) * gap)) / 2 + w / 2, y0 = (bed[1] - (useRows * d + (useRows - 1) * gap)) / 2 + d / 2;
  const centers = [];
  for (let i = 0; i < n; i++) centers.push([x0 + (i % useCols) * (w + gap), y0 + Math.floor(i / useCols) * (d + gap)]);
  return {max, fits: qty <= max, centers};
}

// Size of an STL (binary or text) in mm: [x, y, z]. Null when it can't be read.
export function stlSize(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const add = (x, y, z) => { const v = [x, y, z]; for (let k = 0; k < 3; k++) { if (v[k] < mn[k]) mn[k] = v[k]; if (v[k] > mx[k]) mx[k] = v[k]; } };
  if (u8.length >= 84) {
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === u8.length) {
      for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let v = 0; v < 3; v++) add(dv.getFloat32(o + v * 12, true), dv.getFloat32(o + v * 12 + 4, true), dv.getFloat32(o + v * 12 + 8, true)); }
      return mx[0] > mn[0] ? mx.map((m, k) => m - mn[k]) : null;
    }
  }
  const text = new TextDecoder().decode(u8.subarray(0, Math.min(u8.length, 60e6)));
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) add(+m[1], +m[2], +m[3]);
  return mx[0] > mn[0] ? mx.map((m, k) => m - mn[k]) : null;
}

function asciiBlock([w, d, h]) {
  const v = [[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0], [0, 0, h], [w, 0, h], [w, d, h], [0, d, h]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return 'solid block\n' + f.map(t => `facet normal 0 0 0\n outer loop\n${t.map(i => `  vertex ${v[i].join(' ')}\n`).join('')} endloop\nendfacet\n`).join('') + 'endsolid block\n';
}

// Slicing backends. The screen only calls backend.slice(job, progress) and gets back the G-code text plus numbers, so
// the engine can change without touching the screen. Practice and Gabe's copy go through the same pipeline.
//   simulation : a made-up stand-in print of the same size (practice; Gabe's copy until a real slicer answers)
//   shop       : the slice helper on the shop computer (shop-kit/slice-helper.mjs, via /cam/slice and /api/slice/jobs)
//   cloud      : the cloud OrcaSlicer API (submit → status → result URLs) plugs in through mountOrcaSlice(app, {backend})
//                once its contract is final, returning the same {text, stats, download, warnings, live} shape.
// job = {type, size, centers, qty, material, file, modelId}; progress(text) updates the status line.
export function simulationBackend() {
  return {id: 'simulation', label: 'Simulation', live: false, async slice(job, progress) {
    progress('Slicing (simulation)…');
    await wait(350);
    const {type, centers} = job, size = job.simSize || job.size;   // kit 2B: a turned or scaled copy's size
    const layers = Math.max(2, Math.min(60, Math.round(size[2] / type.layer)));
    const text = makeSampleGcode({bed: type.bed, size: [size[0], size[1]], layers, layerHeight: type.layer, nozzle: type.nozzle,
      centers: centers.length ? centers : [[type.bed[0] / 2, type.bed[1] / 2]], withConfigBlock: false});
    return {text, stats: {}, download: null, live: false, warnings: ['Simulation: a stand-in shape of the same size was sliced, so time and material are estimates.']};
  }};
}
// The cloud slicer could not be reached at all (network, server down, daily or monthly cap): the screen then falls back to
// the simulation for that slice. OrcaSlicer's own refusals are normal errors, so their words reach the phone.
export class EngineUnavailable extends Error {}
const FALLBACK_CODES = new Set(['engine_unavailable', 'rate_limited', 'daily_cap_reached', 'monthly_cap_reached', 'unauthorized']);
const timed = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
// The live cloud slicer (cloud-slicer session, 20 Dec 2026; deploy approved by Anthony, 20 Dec 2026, relayed: "for the cloud
// slicer, yes, let us definitely add that"). Any page may call it (CORS, no cookies).
// Gabe's copy slices on his own private slicer with his own OrcaSlicer settings, through his signed-in site
// (cloud-slicer side session, 20 Dec 2026; web-deploy-gabe/slicer-gabe-route.mjs). The practice copy keeps the public slicer.
export const CLOUD_SLICER = IS_GABE ? '/api/slicer/v1' : 'https://sweatshop-slicer.littledoorclub.workers.dev/api/slicer/v1';
// The API counts plates per device: a random id this phone keeps (no secret, nothing personal).
export function twinDeviceId() {
  const key = 'sweatshop-twin-device';
  try {
    let id = localStorage.getItem(key);
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(id || '')) { id = (crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')); localStorage.setItem(key, id); }
    return id;
  } catch { return 'twin-' + Math.random().toString(36).slice(2).padEnd(16, '0'); }
}
// OrcaSlicer's command line sometimes reports a warning as its internal key (e.g. the_actual_nozzle_hrc_smaller_than_the_required_nozzle_hrc):
// keep its words, just readable.
const readable = w => /^[a-z0-9]+(_[a-z0-9]+)+$/.test(w) ? 'OrcaSlicer: ' + (t => t[0].toUpperCase() + t.slice(1))(w.replace(/_/g, ' ').replace(/\bhrc\b/g, 'HRC')) + '.' : w;
// Kit 2C: the cloud slicer's lists of what OrcaSlicer did not apply (transformsIgnored, objectSettingsIgnored) as one short
// line with the slice notes. Its own "... not used: ..." lines say the same thing, so they give way to it.
const TX_NAMES = {transforms: 'Rotate, scale or mirror', layFace: 'Lay on face', autoOrient: 'Auto orient', alignToY: 'Align to Y axis',
  heightRanges: 'Height range modifier', objectSettings: 'Object settings'};
const NOT_USED = /^(Rotate, scale or mirror|Lay on face|Auto orient|Align to Y axis|Height range modifier|Object settings) not used: /;
function notAppliedNote(res) {
  const ti = Array.isArray(res.transformsIgnored) ? res.transformsIgnored : [], oi = Array.isArray(res.objectSettingsIgnored) ? res.objectSettingsIgnored : [];
  const parts = ti.map(i => `${TX_NAMES[i?.field] || String(i?.field || 'A tool')}${i?.reason ? ` (${String(i.reason).replace(/\.$/, '')})` : ''}`);
  const keys = oi.map(i => String(i?.key || '')).filter(Boolean);
  if (keys.length) parts.push(`object settings ${keys.slice(0, 6).join(', ')}${keys.length > 6 ? ` and ${keys.length - 6} more` : ''}`);
  return parts.length ? `OrcaSlicer did not apply: ${parts.join('; ')}.` : null;
}
const engineName = v => { const t = String(v || '').trim(); return !t ? '' : /^\d/.test(t) ? 'OrcaSlicer ' + t : t; };

// Cloud OrcaSlicer (contract api/slicer-api-v1.json 1.3, from the cloud-slicer session, 20 Dec 2026): the newest stable
// OrcaSlicer in a Cloudflare Container. It makes files only; nothing reaches a printer. Every result says which OrcaSlicer
// version sliced it (Anthony, 20 Dec 2026, relayed: Gabe always uses the newest OrcaSlicer, so the screen shows it).
// Resolves only when the catalog answers; throws otherwise, so the caller keeps the simulation.
export async function cloudBackend({base = CLOUD_SLICER, f = (u, o) => fetch(u, {credentials: 'same-origin', ...o}), timeoutMs = 25000} = {}) {
  const device = twinDeviceId();
  const api = (u, o = {}) => f(u, {...o, headers: {'X-Twin-Device': device, ...(o.headers || {})}});
  const r = await timed(api(base + '/printers', {headers: {Accept: 'application/json'}}), timeoutMs);   // first call after a deploy: ~18 s
  if (!r.ok) throw new Error('cloud catalog ' + r.status);
  const cat = await r.json();
  if (!Array.isArray(cat?.printers) || !cat.printers.length) throw new Error('cloud catalog is empty');
  const full = cat.printers.find(p => Array.isArray(p.profiles) && p.profiles.length && p.profiles.every(x => x && typeof x === 'object'))?.profiles || [];
  const printers = cat.printers.map(p => ({...p, profiles: Array.isArray(p.profiles) && p.profiles.every(x => x && typeof x === 'object') ? p.profiles : full}));
  const engine = engineName(cat.engine) || 'OrcaSlicer';
  // Waits for a job the cloud already has. Also used to pick up a slice that was still running when the app was closed.
  async function poll(jobId, progress) {
    const t0 = Date.now(); let misses = 0;
    for (;;) {
      await wait(1000);
      let jr = null, j;
      try { jr = await api(`${base}/jobs/${jobId}`); if (jr.ok) j = await jr.json(); } catch { /* network blip */ }
      if (jr?.status === 404) throw new Error('The cloud slicer no longer has this slice. Tap Slice plate again.');
      if (!j) { if (++misses > 5) throw new EngineUnavailable('The cloud slicer stopped answering.'); continue; }
      misses = 0;
      if (j.status === 'failed' || j.status === 'cancelled') {
        if (FALLBACK_CODES.has(j.error?.error)) throw new EngineUnavailable(j.error?.message || 'The cloud slicer is not available.');
        throw new Error(j.error?.message || 'The slicer could not make a print file.');   // OrcaSlicer's own words
      }
      if (j.status === 'done') {
        if (typeof DecompressionStream === 'undefined') throw new Error('This phone\'s browser is too old to show the layers. Update it, or open the app on another device.');
        const gz = await api(base + j.files['plate_1.gcode.gz'].url);
        if (!gz.ok) throw new EngineUnavailable(`The cloud slicer's file did not download (${gz.status}).`);
        const text = await new Response(gz.body.pipeThrough(new DecompressionStream('gzip'))).text();
        const res = j.result || {}, heads = Number(res.heads || res.stats?.heads) || 1;
        const notApplied = notAppliedNote(res);   // kit 2C
        const warnings = [res.fitMessage, res.layout?.why, ...(res.warnings || []), ...(res.notes || []).filter(n => !(notApplied && NOT_USED.test(String(n)))), notApplied]
          .filter(Boolean).map(w => readable(String(w)));
        if (heads > 1) warnings.push(`${heads} print heads work side by side: ${res.printedCopies ?? '?'} parts come off this plate${res.stats?.gramsPerHead ? `, ${res.stats.gramsPerHead} g per head` : ''}.`);
        return {text, stats: res.stats || {}, placements: res.placements, live: true, heads, printedCopies: Number.isFinite(res.printedCopies) ? res.printedCopies : null,
          engine: engineName(res.engineVersion || res.engine) || engine,
          download: j.files['plate.gcode.3mf'] ? base + j.files['plate.gcode.3mf'].url : null, warnings: [...new Set(warnings)]};
      }
      progress(`${j.stage || 'Slicing'}… ${Math.round(j.elapsedS || (Date.now() - t0) / 1000)} s`);
      if (Date.now() - t0 > 15 * 60 * 1000) throw new Error('This is taking too long. Try again in a minute.');
    }
  }
  return {id: 'cloud', label: `Cloud ${engine}`, live: true, printers, appliesAll: cat.overrides === 'all', transforms: cat.transforms === true, maxUpload: 60 * 1024 * 1024, resume: poll, async slice(job, progress) {
    progress('Sending the model to the cloud slicer…');
    const file = job.file || new File([asciiBlock(job.size)], `${job.modelId}.stl`, {type: 'model/stl'});
    const form = new FormData();
    form.append('job', JSON.stringify({printerType: job.type.key, printer: job.printerName || undefined, material: job.material, arcFitting: true,
      models: [{file: file.name, copies: job.qty}], centers: job.centers, mode: IS_GABE ? 'live' : 'practice', clientRequestId: job.requestId || undefined, ...(job.settings || {})}));
    form.append(file.name, file);
    let sub;
    try { sub = await api(base + '/jobs', {method: 'POST', body: form}); } catch { throw new EngineUnavailable('The cloud slicer could not be reached.'); }
    const s = await sub.json().catch(() => ({}));
    if (!sub.ok) {
      if (sub.status >= 500 || sub.status === 404 || FALLBACK_CODES.has(s.error)) throw new EngineUnavailable(s.message || `The cloud slicer is not available (${sub.status}).`);
      throw new Error(s.message || `The cloud slicer said no (${sub.status}).`);
    }
    job.onJob?.(s.jobId);   // remembered, so a slice still running when the app closes is picked up later
    return poll(s.jobId, progress);
  }};
}

export function shopBackend({f, apiBase, uploadUrl, printers}) {
  return {id: 'shop', label: 'LIVE shop slicer', live: true, printers, async slice(job, progress) {
    progress('Sending the model to the shop computer…');
    const body = job.file || new Blob([asciiBlock(job.size)], {type: 'model/stl'});
    const name = job.file ? job.file.name : job.modelId + '.stl';
    const up = await f(`${uploadUrl}?${new URLSearchParams({printer: job.type.key, profile: job.material, name})}`, {method: 'POST', body, headers: {'Content-Type': 'application/octet-stream'}});
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || !uj.id) throw new Error(uj.signin ? 'Sign in first, then try again.' : uj.error || `The shop computer said no (${up.status}).`);
    const t0 = Date.now();
    let stats = {}, warnings = [];
    for (;;) {
      await wait(1000);
      const j = await (await f(`${apiBase}/jobs/${uj.id}`)).json();
      if (j.state === 'failed') throw new Error(j.error || 'The slicer could not make a print file.');
      if (j.state === 'done') { stats = j.stats || {}; warnings = (j.log || []).filter(l => /warn/i.test(l)).slice(0, 5); break; }
      progress(j.state === 'queued' ? 'Waiting for the slicer…' : `Slicing… ${Math.round((Date.now() - t0) / 1000)} s`);
      if (Date.now() - t0 > 16 * 60 * 1000) throw new Error('This is taking too long. Check the shop computer.');
    }
    const text = await (await f(`${apiBase}/jobs/${uj.id}/gcode`)).text();
    if (job.qty > 1) warnings.push('The shop slicer makes one copy for now. Quantity comes next.');
    return {text, stats, download: `${apiBase}/jobs/${uj.id}/result.gcode.3mf`, live: true, warnings};
  }};
}

const CSS = `
#orcaSlice{display:none;background:var(--orca-bg,#eee);color:var(--orca-text,#303a3c);font:13px system-ui,sans-serif}
#workshop.orca-device:is([data-orca-ws=prepare],[data-orca-ws=preview]) #orcaSlice{display:flex;flex-direction:column;flex:1 1 0;min-height:0;overflow:hidden}
#workshop.orca-device:is([data-orca-ws=prepare],[data-orca-ws=preview]) :is(#orcaRail,#orcaCameraHeader,#orcaCameraStrip,#orcaRig,#dock){display:none!important}
#workshop.orca-device:is([data-orca-ws=prepare],[data-orca-ws=preview]) #viewport{position:absolute!important;left:0;top:0;visibility:hidden;pointer-events:none;z-index:-1}
#workshop.orca-device:is([data-orca-ws=prepare],[data-orca-ws=preview]){overflow:hidden}
#workshop.orca-device[data-orca-ws] #orcaTab{background:transparent}
#workshop.orca-device[data-orca-ws=prepare] #orcaToolbar [data-orca-ws=prepare],#workshop.orca-device[data-orca-ws=preview] #orcaToolbar [data-orca-ws=preview]{background:var(--orca-teal,#009688)}
#orcaToolbar [data-orca-ws]{cursor:pointer;-webkit-tap-highlight-color:transparent}
@media(min-width:951px){#orcaSlice{grid-area:3/1/8/-1}}
#orcaSlice [hidden]{display:none!important}
#orcaSlice .os-pane{display:none;flex:1 1 0;min-height:0;flex-direction:column}
#orcaSlice[data-pane=prepare] .os-pane[data-pane=prepare],#orcaSlice[data-pane=preview] .os-pane[data-pane=preview]{display:flex}
#orcaSlice .os-row{flex:none;display:flex;align-items:center;gap:8px;padding:5px 10px;background:var(--orca-white,#fff);border-bottom:1px solid #e4ebeb;min-width:0}
#orcaSlice .os-n{flex:none;width:18px;height:18px;border-radius:50%;background:var(--orca-teal,#009688);color:#fff;font:700 11px/18px system-ui,sans-serif;text-align:center}
#orcaSlice .os-models{display:flex;gap:5px;flex:1;min-width:0}
#orcaSlice .os-model{flex:1 1 0;min-width:0;appearance:none;border:1px solid var(--orca-border,#cecece);background:#fff;border-radius:6px;min-height:40px;padding:2px 4px;font:600 12px/1.15 system-ui,sans-serif;color:var(--orca-text,#303a3c);text-align:center;overflow:hidden}
#orcaSlice .os-model small{display:block;font-weight:400;color:var(--orca-muted,#6b6b6b);font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .os-model[aria-checked=true]{border-color:var(--orca-teal,#009688);background:#ddf0ee;box-shadow:inset 0 0 0 1px var(--orca-teal,#009688)}
#orcaSlice select{min-height:36px;border:1px solid var(--orca-border,#cecece);border-radius:6px;background:#fff;color:var(--orca-text,#303a3c);font:13px system-ui,sans-serif;padding:0 4px;min-width:0}
#orcaSlice .os-rev{flex:none;width:74px}
#orcaSlice .os-printer{display:flex;align-items:center;gap:6px;flex:1;min-width:0;white-space:nowrap;overflow:hidden}
#orcaSlice .os-printer img{width:24px;height:24px;object-fit:contain;flex:none}
#orcaSlice .os-printer b{font-size:14px}#orcaSlice .os-printer span{color:var(--orca-muted,#6b6b6b);font-size:12px;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .os-mat{flex:none;width:42%;max-width:180px}
#orcaSlice .os-gset{flex:none;appearance:none;height:36px;width:62px;padding:0 4px;border:1px solid var(--orca-border,#cecece);border-radius:6px;background:#fff;color:var(--orca-teal,#009688);font:600 11px/1.15 system-ui,sans-serif;white-space:normal}
#orcaSlice .os-faster{flex:1 1 auto;min-width:0;max-width:240px;appearance:none;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;min-height:36px;padding:2px 8px;border:1px solid var(--orca-teal,#009688);border-radius:6px;background:#e9f6f4;color:#00695c;font:600 12px/1.2 system-ui,sans-serif;text-align:left}
#orcaSlice .os-faster small{font-weight:400;font-size:11px;color:#4b5b5d;white-space:normal}#orcaSlice .os-row.os-has-faster{flex-wrap:wrap;row-gap:2px}#orcaSlice .os-has-faster .os-fit{flex:1 0 100%}#orcaSlice .os-faster.on{background:#fff;color:var(--orca-text,#303a3c);border-color:var(--orca-border,#cecece)}
#orcaSlice .os-qty{display:flex;align-items:center;gap:4px;flex:none}
#orcaSlice .os-qty button{appearance:none;width:40px;height:36px;border:1px solid var(--orca-border,#cecece);background:#fff;border-radius:6px;font:600 18px system-ui;color:var(--orca-text,#303a3c)}
#orcaSlice .os-qty output{min-width:28px;text-align:center;font:700 16px system-ui;font-variant-numeric:tabular-nums}
#orcaSlice .os-fit{font-size:12px;margin-left:auto;text-align:right;min-width:0}
#orcaSlice .os-fit.ok{color:#0b7d55}#orcaSlice .os-fit.bad{color:#b4232a;font-weight:600}
#orcaSlice .os-platebox{flex:1 1 0;min-height:56px;position:relative;background:var(--orca-white,#fff);overflow:hidden}
#orcaSlice .os-plate{position:absolute;border-radius:4px;background:#e9ecec}
#orcaSlice .os-corner{position:absolute;left:10px;top:6px;display:flex;align-items:center;gap:6px;font-size:11px;color:var(--orca-muted,#6b6b6b);z-index:1}
#orcaSlice .os-mode{font-size:11px;font-weight:600;border-radius:10px;padding:2px 8px;background:#fff3cd;color:#7a5b00}
#orcaSlice .os-mode.live{background:#d7f3e5;color:#0b5d3f}
#orcaSlice .os-go{flex:none;display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--orca-white,#fff);border-top:1px solid #e4ebeb}
#orcaSlice .os-btn{flex:1;appearance:none;border:0;border-radius:16px;min-height:44px;background:var(--orca-teal,#009688);color:#fff;font:700 15px system-ui,sans-serif;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none}
#orcaSlice .os-btn.ghost{flex:none;background:#fff;color:var(--orca-teal,#009688);border:1px solid var(--orca-teal,#009688);padding:0 12px}
#orcaSlice .os-btn:disabled{background:#9fcfca}
#orcaSlice .os-btn .os-n{background:#fff;color:var(--orca-teal,#009688)}
#orcaSlice .os-status{position:absolute;left:10px;right:10px;bottom:6px;font-size:12px;color:var(--orca-muted,#6b6b6b);text-align:center;background:#ffffffd9;border-radius:6px;z-index:1}
#orcaSlice .os-status:empty{display:none}
#orcaSlice .os-reset{position:absolute;right:8px;top:3px;z-index:2;appearance:none;border:1px solid var(--orca-border,#cecece);background:#fff;color:var(--orca-muted,#6b6b6b);border-radius:12px;min-height:24px;padding:0 10px;font:600 11px system-ui,sans-serif}
#orcaSlice .os-reset::after{content:"";position:absolute;inset:-8px -6px}
#orcaSlice .os-reset.armed{border-color:#b4232a;color:#b4232a;background:#fff2f2}
#orcaSlice .os-status.err{color:#b4232a;font-weight:600;background:#fff2f2;border:1px solid #f1c4c6;padding:5px 8px;text-align:left;line-height:1.3}
#orcaSlice .os-prevhost{flex:1 1 0;min-height:0;background:var(--orca-white,#fff);padding:4px 10px 2px;display:flex;flex-direction:column}
#orcaSlice .slc-prev{flex:1 1 0;min-height:0;display:flex;flex-direction:column;gap:3px}
#orcaSlice .slc-prev-stage{flex:1 1 0;min-height:60px;position:relative;overflow:hidden;border-radius:4px}
#orcaSlice .slc-prev-bar{flex:none;display:flex;align-items:center;gap:8px}
#orcaSlice .slc-play{appearance:none;width:40px;height:32px;border:1px solid var(--orca-border,#cecece);background:#fff;color:var(--orca-text,#303a3c);border-radius:6px;font-size:13px}
#orcaSlice .slc-range{flex:1;min-width:0;height:32px;accent-color:var(--orca-teal,#009688)}
#orcaSlice .slc-layer-label{font-size:11px;min-width:96px;text-align:right;color:var(--orca-muted,#6b6b6b);font-variant-numeric:tabular-nums}
#orcaSlice .slc-legend{flex:none;display:flex;flex-wrap:wrap;gap:1px 9px;font-size:10px;color:var(--orca-muted,#6b6b6b)}
#orcaSlice .slc-legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:3px;vertical-align:-1px}
#orcaSlice .os-est{flex:none;display:flex;flex-wrap:wrap;align-items:center;gap:2px 12px;padding:5px 10px;background:var(--orca-white,#fff);border-top:1px solid #e4ebeb;font-size:12px;color:var(--orca-muted,#6b6b6b)}
#orcaSlice .os-est b{color:var(--orca-text,#303a3c);font-variant-numeric:tabular-nums}
#orcaSlice .os-eng{margin-left:auto;font-size:11px;font-weight:600;border-radius:10px;padding:1px 7px;background:#d7f3e5;color:#0b5d3f;white-space:nowrap}
#orcaSlice .os-notes{flex:none;appearance:none;display:flex;align-items:center;gap:6px;width:100%;min-height:34px;padding:0 10px;border:0;border-top:1px solid #e4ebeb;background:#fffaf0;color:#6a5100;font:12px system-ui,sans-serif;text-align:left}
#orcaSlice .os-notes span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#orcaSlice .os-pop{position:absolute;left:8px;right:8px;bottom:8px;max-height:70%;overflow:auto;background:#fff;border:1px solid var(--orca-border,#cecece);border-radius:10px;box-shadow:0 6px 24px #0003;padding:10px 12px;font-size:13px;z-index:3}
#orcaSlice .os-pop[hidden]{display:none}
#orcaSlice .os-pop h4{margin:4px 0;font-size:12px;color:var(--orca-muted,#6b6b6b);text-transform:uppercase;letter-spacing:.04em}
#orcaSlice .os-pop ul{margin:0 0 6px;padding-left:18px}
#orcaSlice .os-pop textarea{width:100%;font:13px system-ui;border:1px solid var(--orca-border,#cecece);border-radius:6px;padding:6px}
#orcaSlice .os-pop .os-close{float:right;appearance:none;border:0;background:#eef2f2;border-radius:14px;min-width:44px;min-height:32px;font:600 13px system-ui}
#orcaSlice .os-previewpane{position:relative}
#orcaSlice .os-empty{flex:1;display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;background:#fff;color:var(--orca-muted,#6b6b6b)}
#orcaSlice .os-small{font-size:11px;color:var(--orca-muted,#6b6b6b);flex:1;min-width:0}
`;

export function mountOrcaSlice(app, {apiBase = new URL('../cam/slice', import.meta.url).href, uploadUrl = '/api/slice/jobs', cloudBase = CLOUD_SLICER, fetchImpl = null, backend: injected = null, memory = sliceMemory, openOrcaLogin} = {}) {
  // On this Mac's dev server only, ?slicer=<address> points the screen at a test slicer (tests/serve-cloud-mock.mjs).
  if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) cloudBase = new URLSearchParams(location.search).get('slicer') || cloudBase;
  const toolbar = document.getElementById('orcaToolbar');
  if (!toolbar || document.getElementById('orcaSlice')) return null;
  if (!document.getElementById('orca-slice-css')) { const s = document.createElement('style'); s.id = 'orca-slice-css'; s.textContent = CSS + SETTINGS_CSS + PREPARE_CSS + TRANSFORM_CSS + PLATES_CSS + PREVIEW_CSS; document.head.append(s); }
  const f = fetchImpl || ((u, o) => fetch(u, {credentials: 'same-origin', ...o}));
  // The existing "Prepare" and "Preview" labels become working tabs; "Device" goes back to the unchanged Device page.
  for (const span of toolbar.querySelectorAll('.orca-workspace')) {
    const ws = {Prepare: 'prepare', Preview: 'preview'}[span.textContent.trim()];
    if (!ws) continue;
    span.dataset.orcaWs = ws; span.setAttribute('role', 'button'); span.tabIndex = 0;
  }
  const deviceTab = document.getElementById('orcaTab'); deviceTab.dataset.orcaWs = 'device'; deviceTab.setAttribute('role', 'button'); deviceTab.tabIndex = 0;

  const root = document.createElement('section');
  // OrcaSlicer's settings pages for the printer open in Prepare (orca-settings.mjs); changes go with each slice.
  let xfUi = null;   // kit 2B: OrcaSlicer's transform tools (orca-transform.mjs), made right after the plate tools
  let platesUi = null;   // kit 2C: OrcaSlicer's plates (orca-plates.mjs), made right after the transform tools
  const settingsUi = createSettings({slicerBase: cloudBase, host: root, getPrinter: () => printer, getTypeKey: () => type?.key,
    getMaterial: () => root.querySelector('[data-f=material]')?.value, slicerAppliesAll: () => !!backend?.appliesAll,
    objectScope: () => xfUi?.objectScope(), onChange: () => { refreshGears(); remember(); }});
  function refreshGears() {
    const c = printer ? settingsUi.counts(printer.id) : {};
    for (const b of root.querySelectorAll('[data-ost]')) { if (c[b.dataset.ost]) b.dataset.changed = c[b.dataset.ost]; else delete b.dataset.changed; }
  }
  root.addEventListener('click', e => { const g = e.target.closest('[data-ost]'); if (g && type) void settingsUi.open(g.dataset.ost); });
  // OrcaSlicer's plate tools over the plate drawing (orca-prepare.mjs): plate type, Arrange and its options, Lock, Plate Settings,
  // the object list and Move. Copies moved by hand keep their spots; the plate's choices go with each slice.
  const prepareUi = createPrepare({host: root, settingsUi, getPrinter: () => printer, getType: () => type, getModel: () => model, getQty: () => qty,
    getBackend: () => backend, getPlan: () => plan, getMaterialLabel: () => root.querySelector('[data-f=material]')?.selectedOptions[0]?.textContent || '',
    setQty: n => { qty = Math.max(1, Math.min(60, n)); update(); }, deleteModel: () => removeModel(), refresh: () => update(), redraw: () => drawPlate(modelSize()), xf: () => xfUi, pl: () => platesUi});
  // OrcaSlicer's transform tools (orca-transform.mjs): Move / Rotate / Scale / Lay on Face on a tapped copy, the Transform submenu,
  // Auto orient, the object's own process settings and height ranges. They go with each slice once the slicer says it applies them.
  xfUi = createTransform({host: root, prepareUi, settingsUi, getPrinter: () => printer, getType: () => type, getModel: () => model, getQty: () => qty,
    getSize: () => modelSize(), getPlan: () => plan, getBackend: () => backend, refresh: () => update()});
  // OrcaSlicer's plates (orca-plates.mjs): Add plate, the plate's name, Move plate to the front, Remove current plate, Duplicate
  // Current Plate, Slice all, Select Plate and Statistics of All Plates in Preview. The plate on screen is Prepare's model, copies
  // and choices, as before; the other plates wait in orca-plates.mjs. Each plate keeps its own model file and slice (PK below).
  platesUi = createPlates({host: root, prepareUi, getPrinter: () => printer, getType: () => type, getModel: () => model, getQty: () => qty, busy: () => busy,
    capture: () => capturePlate(), load: (rec, key) => loadPlate(rec, key), changed: () => remember(), refresh: () => update(), thumb: () => plateThumb(),
    resultOf: key => results.get(key) || null, currentResult: () => result, dropKeys: keys => dropPlates(keys), copyFile: (from, to) => copyPlateFile(from, to),
    gcode: () => plateGcode(), isGabe: IS_GABE});
  root.id = 'orcaSlice'; root.dataset.pane = 'prepare'; root.setAttribute('aria-label', 'OrcaSlicer Prepare and Preview');
  root.innerHTML = `
  <div class="os-pane" data-pane="prepare">
    <div class="os-row"><span class="os-n" title="Model">1</span>
      <div class="os-models" role="radiogroup" aria-label="Model">
        ${SAMPLES.map(m => `<button type="button" class="os-model" role="radio" data-model="${m.id}" aria-checked="false" title="${esc(m.name)}">${esc(m.short)}<small>${m.size[0]}×${m.size[1]}×${m.size[2]}</small></button>`).join('')}
        <button type="button" class="os-model" role="radio" data-model="file" aria-checked="false">File…<small class="os-filename">.stl .3mf</small></button>
      </div>
      <select class="os-rev" data-f="rev" aria-label="Revision"></select>
      <input type="file" accept=".stl,.3mf,.obj" hidden>
    </div>
    <div class="os-row"><span class="os-n" title="Printer, nozzle, material">2</span>
      <div class="os-printer"><img alt="" hidden><b class="os-pname">—</b><span class="os-ptype"></span></div>
      <select class="os-mat" data-f="material" aria-label="Material"></select>
      ${IS_GABE ? '<button type="button" class="os-gset" data-gset title="Your own OrcaSlicer settings">Your settings</button>' : ''}
    </div>
    <div class="os-row os-setrow" aria-label="OrcaSlicer settings">${[['printer', 'Printer'], ['filament', 'Filament'], ['process', 'Process']].map(([k, l]) =>
      `<button type="button" class="os-gear" data-ost="${k}" aria-label="${l} settings">${GEAR_ICON}${l}</button>`).join('')}</div>
    <div class="os-row"><span class="os-n" title="Quantity and plate fit">3</span>
      <div class="os-qty"><button type="button" data-q="-1" aria-label="One fewer">−</button><output aria-live="polite">1</output><button type="button" data-q="1" aria-label="One more">+</button></div>
      ${IS_GABE ? '<button type="button" class="os-faster" data-faster hidden></button>' : ''}
      <span class="os-fit"></span>
    </div>
    <div class="os-platebox" aria-label="Plate layout"><div class="os-corner"><span class="os-n" title="Plate layout">4</span><span class="os-bed"></span><span class="os-mode">checking…</span></div>
      <button type="button" class="os-reset" title="Clear this printer's model, settings and slice">Start over</button>
      <canvas class="os-plate"></canvas><div class="os-status" role="status"></div></div>
    <div class="os-go"><button type="button" class="os-btn os-slice" disabled><span class="os-n">5</span>Slice plate</button></div>
  </div>
  <div class="os-pane os-previewpane" data-pane="preview">
    <div class="os-empty">Nothing sliced yet. Pick a model in Prepare and tap Slice plate.</div>
    <div class="os-prevhost" hidden></div>
    <div class="os-est" hidden></div>
    <button type="button" class="os-notes" hidden aria-expanded="false"><b>ⓘ</b><span></span><b>›</b></button>
    <div class="os-go os-prevgo"></div>
    <div class="os-pop" role="dialog" aria-label="Warnings and file review" hidden></div>
  </div>`;
  toolbar.after(root);
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const fileIn = $('input[type=file]'), canvas = $('.os-plate'), box = $('.os-platebox'), pop = $('.os-pop');
  let backend = injected || simulationBackend(), printer = null, type = null, model = null, qty = 1, plan = null, result = null, preview = null, busy = false;
  let ws = 'device', layer = null, note = null;   // this printer's screen, preview layer, and last refusal

  // ---- Saved progress, per edition and printer (slice-memory.mjs) ----
  const states = new Map(), results = new Map(), files = new Map(), gen = new Map(), dirty = new Set();
  const texts = new Map();   // the last slice's G-code per printer, for File › Export › Export G-code
  let last = null, restoring = false, applied = Promise.resolve(), timer = 0, touched = false, reopening = false;
  const loaded = memory.all(EDITION).then(all => {
    for (const [k, v] of all) {
      if (k === '__last') last = v;
      else if (k.endsWith(':result')) results.set(k.slice(0, -7), v);
      else if (k.endsWith(':file')) files.set(k.slice(0, -5), v);
      else if (v && typeof v === 'object') states.set(k, v);
    }
  });
  const put = (key, value) => memory.put(EDITION, key, value).catch(() => {});
  function snapshot() {
    return {v: 1, ws, modelId: model?.id || null, rev: Number($('[data-f=rev]').value) || 0, qty, material: $('[data-f=material]').value,
      centers: plan?.centers || [], layer, note, pending: states.get(printer.id)?.pending || null, savedAt: Date.now(), settings: settingsUi.saved(printer.id), prepare: prepareUi.saved(printer.id), transform: xfUi?.saved(printer.id) ?? null, plates: platesUi?.saved(printer.id) ?? null};
  }
  function remember() {
    if (restoring || !printer) return;
    states.set(printer.id, snapshot()); dirty.add(printer.id);
    clearTimeout(timer); timer = setTimeout(flush, 250);
  }
  function flush() {
    clearTimeout(timer);
    for (const id of dirty) if (states.has(id)) put(id, states.get(id));
    dirty.clear();
  }
  function patchState(id, patch) { const st = {...(states.get(id) || {ws: 'prepare'}), ...patch}; states.set(id, st); put(id, st); }
  const setPending = (id, pending) => patchState(id, {pending});
  function saveLast(v) { last = {...v, at: Date.now()}; put('__last', last); }
  function dropResult(id) {
    gen.set(id, (gen.get(id) || 0) + 1);
    results.delete(id);
    texts.delete(id);
    allDone?.delete(id);
    memory.del(EDITION, id + ':result').catch(() => {});
  }

  function invalidateCurrentPlate() {
    if (restoring || !printer) return;
    const id = printer.id, key = PK(id);
    dropResult(key);
    if (states.get(id)?.pending?.ctx?.key === key) setPending(id, null);
    result = null;
    layer = null;
    root.querySelector('.ds-sheet')?.remove();
    showResult();
  }
  async function keepResult(id, r, text) {
    const g = gen.get(id) || 0, {parsed, ...rest} = r, rec = {...rest, gz: await packText(text)};
    if ((gen.get(id) || 0) !== g) return;
    results.set(id, rec);
    try { await memory.put(EDITION, id + ':result', rec); }
    catch { if (typeof rec.gz !== 'string') { rec.gz = text; put(id + ':result', rec); } }
  }
  async function decodeResult(rec) {
    const {gz, ...rest} = rec, text = await unpackText(gz);
    const r = {...rest, warnings: [...(rest.warnings || [])], parsed: parseGcode(text)};
    Object.defineProperty(r, 'gcode', {value: text});   // kit 3: the Preview reads the file itself (not enumerable, so never saved twice)
    return r;
  }
  // A restored cloud slice: if the cloud no longer has the file, say so instead of showing a dead Export button.
  async function checkExport(id, r) {
    if (!r.download) return;
    try { const h = await f(r.download, {method: 'HEAD'}); if (h.status !== 404 && h.status !== 410) return; } catch { return; }
    r.download = null; r.warnings.push('The cloud print file has expired. Slice again to export it.');
    const rec = results.get(id); if (rec) { rec.download = null; rec.warnings = r.warnings; put(id + ':result', rec); }
    if (result === r && root.dataset.pane === 'preview') showResult();
  }
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pointerdown', () => { touched = true; }, {capture: true, once: true});

  // Engine choice: the cloud OrcaSlicer (both copies) → the shop computer's helper (Gabe's copy) → the simulation.
  let engineKnown = !!injected;
  const detect = (async () => {
    if (!injected && EDITION !== 'employee') {
      try { backend = await cloudBackend({base: cloudBase, f}); } catch { /* cloud slicer not reachable */ }
    }
    if (!injected && backend.id === 'simulation' && IS_GABE) {
      try { const r = await f(`${apiBase}/status`, {headers: {Accept: 'application/json'}}); const j = r.ok ? await r.json() : null;
        if (j?.ok && j.slicerFound && j.printers?.length) backend = shopBackend({f, apiBase, uploadUrl, printers: j.printers}); } catch { /* no shop slicer yet */ }
    }
    const m = $('.os-mode'); m.textContent = backend.label; m.classList.toggle('live', !!backend.live); engineKnown = true;
    if (printer) { refreshPrinter(); update(); }   // material list and bed sizes for the chosen engine
  })();

  // The engine's own catalog wins when it has one (bed sizes, names). The Giga only slices on the cloud engine.
  const CATALOG_KEY = {A1: 'a1-06', A2L: 'a2l-08', Giga: 'giga-10', ...HOME_MODELS.catalog}; // HOME FARM: + home-only models
  const GIGA = {key: 'giga-10', label: 'ELEGOO OrangeStorm Giga', short: 'Giga', nozzle: 1.0, layer: 0.5, bed: [800, 800], maxZ: 1000};
  function typeFor(model) {
    const entry = backend.printers?.find(p => p.key === CATALOG_KEY[model]);
    // HOME FARM (21 Dec 2026): the home-only models slice like the Giga, only on an engine whose catalog has them (the cloud slicer).
    const base = TYPES[model] || (entry ? (model === 'Giga' ? GIGA : HOME_MODELS.slice[model]) ?? null : null);
    if (!base) return null;
    if (!entry || !Array.isArray(entry.bed)) return base;
    return {...base, label: String(entry.label || base.label).replace(/,.*$/, ''), bed: [entry.bed[0], entry.bed[1]], maxZ: entry.bed[2] || base.maxZ};
  }
  function currentPrinter() {
    const name = document.getElementById('machineName')?.firstChild?.textContent?.trim() || '';
    return machines.find(m => m.name === name) || null;
  }
  function setMaterial(key) { const sel = $('[data-f=material]'); if ([...sel.options].some(o => o.value === key && !o.disabled)) sel.value = key; }
  function refreshPrinter() {
    const p = printer;
    type = p ? typeFor(p.model) : null;
    const mark = document.querySelector('#orcaPrinterMark img'), img = $('.os-printer img');
    if (mark) { img.src = mark.src; img.hidden = false; } else img.hidden = true;
    $('.os-pname').textContent = p ? p.name : '—';
    $('.os-ptype').textContent = type ? `${type.short} · ${type.nozzle} mm` : (p ? `${p.model} · no profile yet` : '');
    $('.os-bed').textContent = type ? `${type.bed[0]} × ${type.bed[1]} mm` : '';
    const sel = $('[data-f=material]'), keep = sel.value;
    const mats = backend.printers && type ? (backend.printers.find(t => t.key === type.key)?.profiles || []).map(p => ({key: p.key, label: p.label + (p.ready === false ? ' (needs presets)' : ''), ready: p.ready !== false})) : MATERIALS.map(m => ({...m, ready: true}));
    sel.innerHTML = mats.map(m => `<option value="${esc(m.key)}" ${m.ready ? '' : 'disabled'}>${esc(m.label)}</option>`).join('');
    setMaterial(keep);
  }
  let importSequence = 0;
  // Switching printers saves the one being left and brings back the one being opened.
  function syncPrinter() {
    const p = currentPrinter();
    if (p?.id === printer?.id) return applied;
    flush();
    root.querySelector('.ds-sheet')?.remove();   // another printer: close its send sheet
    settingsUi.hide(); prepareUi.hide(); xfUi.hide(); platesUi.hide();
    importSequence++; printer = p; result = null; refreshPrinter();
    applied = p ? applySession(p) : Promise.resolve();
    if (!p) update();
    showResult();
    return applied;
  }
  async function applySession(p) {
    await loaded;
    if (printer?.id !== p.id) return;
    platesUi.restore(p.id, states.get(p.id)?.plates);   // kit 2C: this printer's plates; the one on screen is in st, as before
    const st = states.get(p.id), pk = PK(p.id), saved = files.get(pk), res = results.get(pk);
    restoring = true;
    try {
      ws = app.dataset.orcaWs || st?.ws || 'device'; layer = st?.layer ?? null;
      if (st) {
        if (st.modelId === 'file' && saved?.blob) useFile(new File([saved.blob], saved.name), saved.size, saved.layout);
        else if (SAMPLES.some(s => s.id === st.modelId)) { pickModel(st.modelId); const rev = $('[data-f=rev]'); if (rev.options[st.rev]) rev.value = String(st.rev); }
        qty = Math.max(1, Math.min(60, Number(st.qty) || 1));
        setMaterial(st.material);
      }
      settingsUi.restore(p.id, st?.settings);
      prepareUi.restore(p.id, st?.prepare);
      xfUi.restore(p.id, st?.transform);
      note = st?.note || null; status(note?.text || '', !!note?.err);
      update();
    } finally { restoring = false; }
    if (res && !result) {
      try {
        const r = await decodeResult(res);
        if (printer?.id === p.id && PK(p.id) === pk && results.get(pk) === res && !result) { result = r; if (root.dataset.pane === 'preview') showResult(); void checkExport(pk, r); }
      } catch { /* unreadable: slice again */ }
    }
    if (st?.pending && !busy) void resumePending(p, st.pending);
  }
  function pickModel(id) {
    if (id === 'file') { if (!printer || !prepareUi.state(printer.id).plate.locked) fileIn.click(); return; }
    if (!restoring && model?.id !== id) { invalidateCurrentPlate(); qty = 1; }
    const s = SAMPLES.find(m => m.id === id); model = {id, name: s.name, revs: s.revs, size: s.size, sample: s};
    for (const b of $$('.os-model')) b.setAttribute('aria-checked', String(b.dataset.model === id));
    $('.os-filename').textContent = '.stl .3mf';
    $('[data-f=rev]').innerHTML = s.revs.map((r, i) => `<option value="${i}">${esc(r.replace(' (taller)', ''))}</option>`).join('');
    if (!restoring && printer && files.has(PK(printer.id))) { files.delete(PK(printer.id)); memory.del(EDITION, PK(printer.id) + ':file').catch(() => {}); }
    update();
  }
  function useFile(file, size, layout) {
    model = {id: 'file', name: file.name, revs: ['As uploaded'], size, file, layout};
    $('.os-filename').textContent = file.name.length > 12 ? file.name.slice(0, 10) + '…' : file.name;
    for (const b of $$('.os-model')) b.setAttribute('aria-checked', String(b.dataset.model === 'file'));
    $('[data-f=rev]').innerHTML = '<option>As is</option>';
    if (layout) qty = 1;
    else if (IS_GABE) { const f = type && fasterFor(file.name, type.key); if (f?.hisQty) qty = f.hisQty; }   // his own file's quantity stays the default
  }
  fileIn.addEventListener('change', () => {
    const file = fileIn.files[0];
    fileIn.value = '';
    void loadPicked(file);
  });
  // A model or project from Prepare's File… button, or from the Orca menu (File › Open Project, Import, Recent files).
  async function loadPicked(file) {
    if (!file || !printer || prepareUi.state(printer.id).plate.locked) return;
    const request = ++importSequence, id = printer.id, key = PK(id), previous = model;
    const cap = backend.maxUpload || 100 * 1024 * 1024;
    if (file.size > cap) { status('That file is over ' + Math.round(cap / 1048576) + ' MB.', true); return; }
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['stl','3mf','obj'].includes(ext)) { status('Choose an STL, 3MF or OBJ model.', true); return; }
    try {
      const size = ext === 'stl' ? stlSize(await file.arrayBuffer()) : null;
      if (request !== importSequence || printer?.id !== id || PK(id) !== key || model !== previous ||
          prepareUi.state(printer.id).plate.locked || !app.classList.contains('orca-device')) return;
      invalidateCurrentPlate();
      qty = 1;
      useFile(file, size, ext === '3mf');
      const rec = {name:file.name, size, layout:ext === '3mf', blob:file};
      files.set(key, rec);
      put(key + ':file', rec);
      update();
    } catch {
      if (request === importSequence && printer?.id === id && PK(id) === key) status('That model could not be opened.', true);
    }
  }
  root.addEventListener('click', e => {
    const m = e.target.closest('[data-model]'); if (m) return pickModel(m.dataset.model);
    if (IS_GABE && e.target.closest('[data-gset]')) return openGabeSettings();
    if (IS_GABE && e.target.closest('[data-faster]')) return toggleFaster();
    const q = e.target.closest('[data-q]'); if (q) { qty = Math.max(1, Math.min(60, qty + Number(q.dataset.q))); update(); }
  });
  root.addEventListener('input', e => { if (e.target.matches?.('.slc-range')) { layer = Number(e.target.value); remember(); } });
  $('[data-f=rev]').addEventListener('change', update);
  $('[data-f=material]').addEventListener('change', remember);
  const status = (t, err = false) => {
    const el = $('.os-status'); el.textContent = t || ''; el.classList.toggle('err', !!(err && t));
    if (err || !t) { note = t ? {text: t, err: true} : null; remember(); }   // a refusal stays with the printer until the next slice
  };

  // "Start over": two taps, so a stray tap can't wipe a plate.
  const reset = $('.os-reset'); let armed = 0;
  function disarm() { clearTimeout(armed); armed = 0; reset.textContent = 'Start over'; reset.classList.remove('armed'); }
  reset.addEventListener('click', () => {
    if (busy) return;
    if (!armed) { armed = setTimeout(disarm, 3000); reset.textContent = 'Tap to clear'; reset.classList.add('armed'); return; }
    disarm(); startOver();
  });
  // Object list › Delete (OrcaSlicer's Delete): the model leaves the plate; Slice waits for a new one.
  function removeModel() {
    invalidateCurrentPlate();
    model = null; qty = 1;
    for (const b of $$('.os-model')) b.setAttribute('aria-checked', 'false');
    $('.os-filename').textContent = '.stl .3mf'; $('[data-f=rev]').innerHTML = '';
    if (printer && files.has(PK(printer.id))) { files.delete(PK(printer.id)); memory.del(EDITION, PK(printer.id) + ':file').catch(() => {}); }
    update();
  }
  function startOver() {
    const id = printer?.id;
    prepareUi.reset(id); xfUi.reset(id); const gone = platesUi.reset(id);   // kit 2C: one plate again; the added plates' files and slices go too
    restoring = true;
    try {
      qty = 1; layer = null; status(''); pickModel('coaster');
      const sel = $('[data-f=material]'), first = [...sel.options].find(o => !o.disabled); if (first) sel.value = first.value;
    } finally { restoring = false; }
    note = null; result = null; showResult();
    if (id) {
      dropResult(id); states.delete(id); files.delete(id); dirty.delete(id); dropPlates(gone);
      for (const k of [id, id + ':file']) memory.del(EDITION, k).catch(() => {});
    }
    update();
  }

  // ---- Kit 2C: plates (orca-plates.mjs) ----
  // PK(id): where the plate on screen keeps its model file and slice on this device. The first plate uses the printer's own keys,
  // so a one-plate project is kept exactly as before; added plates use "<printer>@p<n>".
  function PK(id) { return platesUi ? platesUi.key(id) : id; }
  let allDone = null;   // while Slice all runs: each plate's finished slice, to show at once when its plate comes back
  function plateThumb() {
    const size = modelSize(), all = plan?.all || plan?.centers;
    if (!type || !model || model.layout || !size || !all?.length) return null;
    return {bed: type.bed, size: [size[0], size[1]], all};
  }
  // The plate on screen as a record (when another plate is shown), and showing a plate from its record.
  function capturePlate() {
    const id = printer?.id;
    return {modelId: model?.id || null, modelName: model?.name || '', layout: !!model?.layout, rev: Number($('[data-f=rev]').value) || 0, qty, layer, note,
      prepare: id ? prepareUi.saved(id) : null, transform: id ? xfUi.saved(id) : null, thumb: plateThumb()};
  }
  function loadPlate(rec, key) {
    const id = printer?.id; if (!id) return;
    importSequence++;
    const g = prepareUi.state(id), bed = g.bed, bedSet = g.bedSet;   // the plate type chip is the project's (curr_bed_type), not the plate's
    prepareUi.hide(); xfUi.hide();
    restoring = true;
    try {
      const saved = files.get(key);
      if (rec?.modelId === 'file' && saved?.blob) useFile(new File([saved.blob], saved.name), saved.size, saved.layout);
      else if (rec?.modelId && SAMPLES.some(s => s.id === rec.modelId)) { pickModel(rec.modelId); const rv = $('[data-f=rev]'); if (rv.options[rec.rev]) rv.value = String(rec.rev); }
      else { model = null; for (const b of $$('.os-model')) b.setAttribute('aria-checked', 'false'); $('.os-filename').textContent = '.stl .3mf'; $('[data-f=rev]').innerHTML = ''; }
      qty = Math.max(1, Math.min(60, Number(rec?.qty) || 1));
      prepareUi.restore(id, rec?.prepare || null);
      xfUi.restore(id, rec?.transform || null);
      const s2 = prepareUi.state(id); s2.bed = bed; s2.bedSet = bedSet;
      layer = rec?.layer ?? null; note = rec?.note || null; status(note?.text || '', !!note?.err);
      result = allDone?.get(key) || null;
      update();
    } finally { restoring = false; }
    remember();
    if (root.dataset.pane === 'preview') showResult();
    const res = !result && results.get(key);
    if (res) decodeResult(res).then(r => { if (printer?.id === id && PK(id) === key && results.get(key) === res && !result) { result = r; if (root.dataset.pane === 'preview') showResult(); void checkExport(key, r); } }).catch(() => {});
  }
  function dropPlates(keys) { for (const k of keys) { dropResult(k); files.delete(k); texts.delete(k); memory.del(EDITION, k + ':file').catch(() => {}); } }
  function copyPlateFile(from, to) { const rec = files.get(from); if (!rec) return; const c = {...rec}; files.set(to, c); put(to + ':file', c); }
  async function plateGcode() {
    const id = printer && PK(printer.id);
    if (texts.has(id)) return texts.get(id);
    const rec = results.get(id);
    if (!rec?.gz) return null;
    const text = await unpackText(rec.gz);
    return results.get(id) === rec ? text : null;
  }

  function modelSize() {
    if (!model?.size) return null;
    const [w, d, h] = model.size;
    return model.sample?.tall && $('[data-f=rev]').value === '1' ? [w, d, model.sample.tall] : [w, d, h];
  }
  // Gabe's copy: the faster plate the all-products slicing test found for this file and printer (faster-plate.mjs).
  // His own file's plate stays the default; one tap switches to the faster plate, one tap goes back.
  function showFaster() {
    const b = $('[data-faster]'); if (!b) return;
    const f = model?.id === 'file' && type ? fasterFor(model.name, type.key) : null;
    b.closest('.os-row')?.classList.toggle('os-has-faster', !!f);
    if (!f) { b.hidden = true; return; }
    const on = model.faster ?? (!model.layout && qty === f.qty);
    b.hidden = false; b.classList.toggle('on', on);
    b.innerHTML = on ? `<b>Back to your file${f.hisQty ? `: ${f.hisQty} piece${f.hisQty === 1 ? '' : 's'}` : ''}</b><small>Faster plate on: ${f.qty} pieces</small>`
      : `<b>Faster plate: ${f.qty} pieces</b><small>${esc(String(f.note).replace(/\.$/, '').toLowerCase())}</small>`;
    b.title = `${f.qty} pieces, about ${Math.round(f.minPerPiece)} min each${f.hisMinPerPiece ? ` (your file: ${Math.round(f.hisMinPerPiece)} min each)` : ''}${f.pattern && f.pattern !== 'gyroid' ? `; found with ${f.infill} ${f.pattern} fill` : ''}. ${f.note}`;
  }
  function toggleFaster() {
    const f = model?.id === 'file' && type ? fasterFor(model.name, type.key) : null; if (!f) return;
    const on = model.faster ?? (!model.layout && qty === f.qty), is3mf = /\.3mf$/i.test(model.name);
    model.faster = !on;
    if (model.faster) { model.layout = false; qty = f.qty; } else { model.layout = is3mf; qty = is3mf ? 1 : (f.hisQty || 1); }
    const rec = printer && files.get(PK(printer.id));
    if (rec) { rec.layout = model.layout; put(PK(printer.id) + ':file', rec); }
    update();
  }
  if (IS_GABE) loadFasterPlates().then(() => { if (model) update(); });
  function update() {
    $('output').textContent = qty;
    showFaster();
    refreshGears();
    const size = modelSize(), fit = $('.os-fit');
    plan = null;
    if (!type) { fit.textContent = printer ? 'No slicing profile for this printer yet' : ''; fit.className = 'os-fit bad'; }
    else if (!model) { fit.textContent = 'Pick a model first'; fit.className = 'os-fit'; }
    else if (model.layout) { fit.textContent = 'Saved layout, as designed'; fit.className = 'os-fit ok'; plan = {fits: true, centers: [], layout: true}; }
    else if (!size) { fit.textContent = 'Size unknown; the slicer arranges it'; fit.className = 'os-fit'; plan = {fits: true, centers: []}; }
    else {
      plan = prepareUi.plan({type, size, qty, model});   // the twin's arrange() with Arrange options, or the copies placed by hand
      const tall = xfUi.height(size) > type.maxZ;   // kit 2B: the height once turned or scaled
      fit.textContent = plan.max === 0 ? 'Too big for this plate' : tall ? 'Too tall for this printer' : plan.short ? plan.short : plan.fits ? `${qty} fit · room for ${plan.max}` : `Too many: ${plan.max} fit`;
      fit.className = 'os-fit ' + (plan.fits && !tall ? 'ok' : 'bad');
      if (tall) plan.fits = false;
    }
    drawPlate(size);
    $('.os-slice').disabled = busy || (platesUi.sliceMode() === 'all' ? !platesUi.anyObjects() : !plan?.fits);   // kit 2C: Slice all is on while any plate has objects
    platesUi.paint();
    remember();
  }
  // The plate drawing fills whatever room is left between step 3 and the Slice button.
  function drawPlate(size) {
    const bed = type?.bed || [256, 256], dpr = Math.min(2, devicePixelRatio || 1);
    const g = prepareUi.place(box, bed), w = g.w, h = g.h;   // the plate, with room for OrcaSlicer's plate icons (orca-prepare.mjs)
    platesUi.place(box, g, prepareUi.mode);   // kit 2C: the plate's name, Move plate to the front, Remove current plate
    canvas.width = w * dpr; canvas.height = h * dpr; canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.style.left = g.left + 'px'; canvas.style.top = g.top + 'px';
    const c = canvas.getContext('2d'), s = canvas.width / bed[0];
    c.fillStyle = '#e9ecec'; c.fillRect(0, 0, canvas.width, canvas.height);
    c.strokeStyle = '#d6dbdb'; c.lineWidth = 1;
    for (let x = 0; x <= bed[0]; x += 10) { c.globalAlpha = x % 50 ? .5 : 1; c.beginPath(); c.moveTo(x * s, 0); c.lineTo(x * s, canvas.height); c.stroke(); }
    for (let y = 0; y <= bed[1]; y += 10) { c.globalAlpha = y % 50 ? .5 : 1; c.beginPath(); c.moveTo(0, canvas.height - y * s); c.lineTo(canvas.width, canvas.height - y * s); c.stroke(); }
    c.globalAlpha = 1;
    platesUi.drawNumber(c, dpr);   // kit 2C: the plate's number (PartPlate.cpp:2749-2751)
    if (prepareUi.draw(c, {bed, s, dpr, size, plan})) return;   // numbered copies, selection, problems (orca-prepare.mjs)
    if (!size || !plan?.centers?.length) return;
    for (const [cx, cy] of plan.centers) {
      const x = (cx - size[0] / 2) * s, y = canvas.height - (cy + size[1] / 2) * s, ww = size[0] * s, hh = size[1] * s;
      c.fillStyle = plan.fits ? '#00968838' : '#b4232a30'; c.strokeStyle = plan.fits ? '#009688' : '#b4232a'; c.lineWidth = 2 * dpr;
      c.beginPath(); c.roundRect ? c.roundRect(x, y, ww, hh, 4 * dpr) : c.rect(x, y, ww, hh); c.fill(); c.stroke();
    }
  }
  let boxW = 0, boxH = 0, raf = 0;
  new ResizeObserver(entries => {
    const r = entries[0]?.contentRect; const w = Math.round(r?.width || 0), h = Math.round(r?.height || 0);
    if (!w || (w === boxW && h === boxH)) return;
    boxW = w; boxH = h; cancelAnimationFrame(raf); raf = requestAnimationFrame(() => drawPlate(modelSize()));
  }).observe(box);

  async function slice(all = null) {   // all: set while Slice all runs (kit 2C)
    if ((busy && !all) || !plan?.fits || !type || !model) return false;
    if (!engineKnown) {   // the cloud can take ~18 s to answer its first call; wait for it rather than slice in simulation
      busy = true; update(); $('.os-status').textContent = 'Connecting to the slicer…';
      await detect; busy = false; update();
      if (!plan?.fits || !type || !model) return;
    }
    const p = printer, size = modelSize() || [40, 30, 6], mat = $('[data-f=material]').value;
    const ctx = {printerId: p.id, key: PK(p.id), all: !!all, bed: type.bed, name: model.name, rev: $('[data-f=rev]').selectedOptions[0]?.textContent || '', qty: model.layout ? 1 : (plan.count ?? qty),
      material: mat, materialLabel: $('[data-f=material]').selectedOptions[0]?.textContent || '', size, centers: plan.centers || []};
    busy = true; result = null; dropResult(ctx.key); status(''); update();
    const generation = gen.get(ctx.key);
    let ok = true;
    const pre = platesUi.count() > 1 ? `Slicing plate ${platesUi.number()}: ` : '';   // kit 2C: PartPlate.cpp:5505
    const here = t => { if (printer?.id === p.id) $('.os-status').textContent = t ? pre + t : ''; };
    try {
      const job = {settings: xfUi.jobFields(p.id, prepareUi.jobFields(p.id, settingsUi.jobFields(p.id))), simSize: xfUi.simSize(size), type, size, centers: ctx.centers, qty: ctx.qty, material: mat, file: model.file || null, modelId: model.id, printerName: p.name, requestId: `${p.id}-${Date.now().toString(36)}`,
        onJob: jobId => { if (gen.get(ctx.key) === generation) setPending(p.id, {jobId, at:Date.now(), ctx}); }};
      let out;
      try { out = await backend.slice(job, here); }
      catch (err) {
        if (!(err instanceof EngineUnavailable)) throw err;   // OrcaSlicer refused: show its own words
        out = await simulationBackend().slice(job, here);     // the engine could not be reached: keep going in simulation
        out.warnings = [`${err.message} This is a simulation instead.`, ...out.warnings];
      }
      if (gen.get(ctx.key) !== generation) return false;
      await finish(out, ctx);
    } catch (err) { if (gen.get(ctx.key) === generation) refused(p.id, '⚠ ' + String(err.message || err)); ok = false; }
    finally { if (gen.get(ctx.key) === generation) setPending(p.id, null); if (!all) busy = false; update(); }
    return ok;
  }
  $('.os-slice').addEventListener('click', () => platesUi.sliceMode() === 'all' ? sliceAll() : slice());   // kit 2C: Slice plate or Slice all
  // Slice all (MainFrame.cpp:2463-2494, 2547-2559): every plate with objects, one after another, each its own slicer job in today's
  // job format; then Preview shows the plate that was on screen. Plates that cannot be sliced are listed under the plate.
  async function sliceAll() {
    if (busy || !type || !printer) return;
    if (!engineKnown) { busy = true; update(); $('.os-status').textContent = 'Connecting to the slicer…'; await detect; busy = false; update(); }
    const p = printer, start = platesUi.index(), n = platesUi.count(), skipped = [];
    let done = 0;
    busy = true; allDone = new Map(); update();
    try {
      for (let i = 0; i < n && printer?.id === p.id; i++) {
        if (i !== platesUi.index()) platesUi.select(i, true);
        if (!model) continue;   // an empty plate: nothing to slice
        if (!plan?.fits) { skipped.push(`Plate ${i + 1}: ${$('.os-fit').textContent}`); continue; }
        if (await slice({n})) done++;
        else skipped.push(`Plate ${i + 1}: ${String(note?.text || 'not sliced').replace(/^⚠\s*/, '')}`);
      }
      if (printer?.id === p.id && platesUi.index() !== start) platesUi.select(start, true);
    } finally { busy = false; allDone = null; }
    if (printer?.id !== p.id) return;
    update();
    if (skipped.length) status('⚠ Slice all: ' + skipped.join(' · '), true);
    if (done) { if (app.classList.contains('orca-device')) setWorkspace('preview'); else { ws = 'preview'; remember(); } }
  }
  function refused(id, text) { if (printer?.id === id) status(text, true); else patchState(id, {note: {text, err: true}}); }
  async function finish(out, ctx) {
    const {text, download = null, stats = {}} = out, warnings = [...(out.warnings || [])];
    const parsed = parseGcode(text);
    if (!parsed.layers.length) throw new Error('The print file has no layers to show.');
    const density = MATERIALS.find(m => m.key === ctx.material)?.density || 1.24;
    const meta = {...parsed.meta, ...stats};
    if (!out.live && meta.grams) meta.grams = Math.round(meta.grams * density / 1.24 * 100) / 100;
    if (ctx.centers.length > 1 && ctx.size[0] * ctx.size[1] * ctx.qty > ctx.bed[0] * ctx.bed[1] * .7) warnings.push('The plate is very full. Check the spacing before printing.');
    // printedCopies = copies on the plate × print heads (Gabe's Giga runs 2 heads); grams are for all heads.
    const r = {parsed, meta, warnings, download, live: !!out.live, name: ctx.name, rev: ctx.rev, qty: out.printedCopies ?? ctx.qty, material: ctx.materialLabel,
      engine: out.engine || null, slicedAt: Date.now()};
    Object.defineProperty(r, 'gcode', {value: text});   // kit 3: the Preview reads the file itself (not enumerable, so never saved twice)
    const k = ctx.key || ctx.printerId, kept = keepResult(k, r, text);   // kit 2C: kept per plate
    texts.set(k, text);
    if (ctx.all) { allDone?.set(k, r); await kept; }
    if (printer?.id !== ctx.printerId) { patchState(ctx.printerId, {ws: 'preview', layer: null, note: null}); return; }
    if (PK(printer.id) !== k) return;   // another plate is on screen: this slice shows when its plate does
    result = r; layer = null; status('');
    if (ctx.all) { remember(); return; }   // Slice all opens Preview once every plate is done
    if (app.classList.contains('orca-device')) setWorkspace('preview'); else { ws = 'preview'; remember(); }
  }
  // A cloud slice that was still running when the app closed: wait for it, then show it as if nothing happened.
  async function resumePending(p, pend) {
    await detect;
    if (printer?.id !== p.id || busy) return;
    if (!backend.resume || !pend?.jobId || !pend.ctx) { setPending(p.id, null); status('⚠ The slice you started did not finish. Tap Slice plate again.', true); return; }
    busy = true; update(); $('.os-status').textContent = 'Picking up the slice you started…';
    const key = pend.ctx.key || p.id, generation = gen.get(key);
    const here = t => { if (printer?.id === p.id && gen.get(key) === generation) $('.os-status').textContent = t || ''; };
    try {
      const out = await backend.resume(pend.jobId, here);
      if (gen.get(key) === generation) await finish(out, {...pend.ctx, all: false});
    }
    catch (err) { refused(p.id, '⚠ ' + (err instanceof EngineUnavailable ? 'The slice you started could not be picked up. Tap Slice plate again.' : String(err.message || err))); }
    finally { setPending(p.id, null); busy = false; update(); }
  }

  function openPop(html) { pop.innerHTML = '<button type="button" class="os-close">Done</button>' + html; pop.hidden = false; $('.os-notes').setAttribute('aria-expanded', 'true'); pop.querySelector('.os-close').addEventListener('click', closePop); }
  function closePop() { pop.hidden = true; $('.os-notes').setAttribute('aria-expanded', 'false'); }
  function notesHtml() {
    const w = result.warnings.length ? `<ul>${result.warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>No warnings.</p>';
    const fileLine = result.download ? 'The print file is ready to export.' : result.live ? 'Slice again to make a new print file.' : 'Simulation: no file is made.';
    return `<h4>Warnings</h4>${w}<h4>7 · File review</h4><p>${esc(result.name)}${result.rev ? ' · ' + esc(result.rev) : ''} × ${result.qty} on ${esc(printer?.name || '')} (${esc(type?.label || '')}, ${type?.nozzle} mm, ${esc(result.material)}). ${result.engine ? 'Sliced by ' + esc(result.engine) + '. ' : ''}${fileLine}</p>`;
  }
  function showResult() {
    preview?.destroy(); preview = null; closePop();
    const has = !!result;
    $('.os-empty').hidden = has; $('.os-prevhost').hidden = !has; $('.os-est').hidden = !has; $('.os-notes').hidden = !has;
    const go = $('.os-prevgo');
    // Gabe's copy: sending goes through his printer door (printer-cams/door-send.mjs) once the door takes jobs; until then the
    // sheet shows the old "copy this to Maya" request. A file sliced elsewhere can be sent from here too.
    const sendSheet = (msg = '') => openDoorSend({host: root, printer, type, result, meta: result?.meta || {}, mayaText: msg});
    if (IS_GABE && printer) jobBar($('.os-previewpane'), printer.name, () => sendSheet());
    if (!has) {
      go.innerHTML = '<button type="button" class="os-btn" data-goto="prepare">Go to Prepare</button>' + (IS_GABE ? '<button type="button" class="os-btn ghost" data-sendfile>Send a sliced file</button>' : '');
      go.querySelector('[data-goto]').addEventListener('click', () => setWorkspace('prepare'));
      go.querySelector('[data-sendfile]')?.addEventListener('click', () => { if (allowControl()) sendSheet(); });
      platesUi.paintPreview();   // kit 2C: Select Plate (2 or more plates)
      return;
    }
    const {parsed, meta} = result;
    // Kit 3: OrcaSlicer's Preview (orca-preview.mjs). The top layer thumb is remembered per printer, as the old slider was.
    preview = mountOrcaPreview($('.os-prevhost'), result, {bed: type?.bed || [256, 256], title: result.name, startLayer: layer, onLayer: n => { layer = n; remember(); }});
    $('.os-est').innerHTML = `<span><span class="os-n">6</span></span><span>⏱ <b>${meta.seconds ? formatDuration(meta.seconds) : '—'}</b></span><span><b>${meta.grams ? meta.grams + ' g' : '—'}</b></span><span><b>${parsed.layers.length}</b> layers</span><span>× <b>${result.qty}</b></span><span>${esc(result.material.replace(/\s*\(.*\)$/, ''))}</span>${result.engine ? `<span class="os-eng" title="OrcaSlicer version that made this file">${esc(result.engine)}</span>` : ''}`;
    $('.os-notes span').textContent = `${result.warnings.length ? result.warnings.length + (result.warnings.length > 1 ? ' notes' : ' note') : 'No warnings'} · ${result.download ? 'file ready' : result.live ? 'no file to export' : 'no file (simulation)'} · tap for details`;
    go.innerHTML = (result.download ? `<a class="os-btn ghost" href="${esc(result.download)}">Export</a>` : '') +
      (IS_GABE ? '<button type="button" class="os-btn" data-send><span class="os-n">7</span>Send to printer</button>'
        : '<button type="button" class="os-btn ghost" data-goto="prepare">Edit</button><span class="os-small">Sending to a real printer is only in Gabe\'s app.</span>');
    if (result.download) go.querySelector('a').download = platesUi.fileName(result.name.replace(/\.[^.]+$/, '')) + '.gcode.3mf';   // kit 2C: Plater.cpp:14420-14430
    go.querySelector('[data-goto]')?.addEventListener('click', () => setWorkspace('prepare'));
    go.querySelector('[data-send]')?.addEventListener('click', () => {
      if (!allowControl()) return;   // Gabe's own emails only (Anthony, 19 Dec 2026, relayed)
      const msg = `@Maya please print ${result.name} x${result.qty} on ${printer.name} (${type.label}, ${result.material}${meta.seconds ? ', about ' + formatDuration(meta.seconds) : ''}). Sliced in the SWEATSHOP app${result.live ? '' : ' (simulation)'}.`;
      closePop(); sendSheet(msg);
    });
    platesUi.paintPreview();   // kit 2C: Select Plate, Statistics of All Plates, the print and export list
  }
  $('.os-notes').addEventListener('click', () => { if (!result) return; pop.hidden ? openPop(notesHtml()) : closePop(); });

  function setWorkspace(next) {
    if (next === 'device') { delete app.dataset.orcaWs; ws = 'device'; remember(); return; }
    syncPrinter();
    if (next !== ws) root.querySelector('.ds-sheet')?.remove();   // another screen: close the send sheet
    ws = next; app.dataset.orcaWs = next; root.dataset.pane = next;
    if (next === 'preview') showResult();
    app.scrollTo?.({top: 0}); scrollTo?.({top: 0});
    if (next === 'prepare') requestAnimationFrame(() => drawPlate(modelSize()));
    remember();
  }
  toolbar.addEventListener('click', e => { const t = e.target.closest('[data-orca-ws]'); if (t) setWorkspace(t.dataset.orcaWs); });
  toolbar.addEventListener('keydown', e => { const t = e.target.closest('[data-orca-ws]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setWorkspace(t.dataset.orcaWs); } });

  // Coming back: opening a printer's OrcaSlicer lands on the screen it was left on (Prepare, Preview or Device).
  async function entered() {
    syncPrinter(); await applied;
    if (!app.classList.contains('orca-device') || !printer) return;
    saveLast({printerId: printer.id, inOrca: true});
    if (!app.dataset.orcaWs && (ws === 'prepare' || ws === 'preview')) setWorkspace(ws);
  }
  function left(screen) { if (printer) saveLast({printerId: printer.id, inOrca: false, leftTo: screen || null}); flush(); }
  // Leaving OrcaSlicer for another bottom tab, then tapping Printers, goes straight back to it (like a phone app's tab
  // remembering its place). The X, or the Printers tab tapped from inside, still goes to the list of printers.
  const OTHER_TABS = ['shop', 'orders', 'cameras'];
  function backToPrinters() {
    if (app.dataset.screen !== 'printers' || !app.hasAttribute('data-fleet') || 'demo' in app.dataset) return;
    if (!last || last.inOrca || !OTHER_TABS.includes(last.leftTo) || !last.printerId) return;
    const id = last.printerId; saveLast({printerId: id, inOrca: false, leftTo: null});
    void reopen(id, false);
  }
  function act(action) { const b = document.createElement('button'); b.type = 'button'; b.hidden = true; b.dataset.action = action; app.append(b); b.click(); b.remove(); }
  async function reopen(id, atLaunch) {
    if (reopening || !machines.some(m => m.id === id)) return;
    reopening = true;
    try {
      for (let i = 0; i < 900 && app.dataset.modelReady !== 'true'; i++) await wait(100);   // printers need the shop model
      if (app.dataset.modelReady !== 'true' || 'demo' in app.dataset || app.classList.contains('orca-device')) return;
      if (atLaunch && touched) return;   // they started doing something else while the app loaded
      act('printer:' + id); act('device:twin-slicer');
    } finally { reopening = false; }
  }
  let wasOrca = app.classList.contains('orca-device');
  new MutationObserver(() => {
    const orca = app.classList.contains('orca-device');
    if (!orca && app.dataset.orcaWs) delete app.dataset.orcaWs;
    if (orca !== wasOrca) { wasOrca = orca; if (orca) void entered(); else left(app.dataset.screen); }
    if (app.dataset.orcaWs) syncPrinter();
    backToPrinters();
  }).observe(app, {attributes: true, attributeFilter: ['class', 'data-screen', 'data-fleet']});
  const nameEl = document.getElementById('machineName');
  if (nameEl) new MutationObserver(() => { if (app.dataset.orcaWs) syncPrinter(); }).observe(nameEl, {childList: true, characterData: true, subtree: true});
  pickModel('coaster');   // open with a model on the plate, so Slice is one tap away
  // Reload, or the phone app closed and reopened: if OrcaSlicer was on screen, open it again where it was.
  void loaded.then(() => {
    if (last?.inOrca && last.printerId && ['', '#printers'].includes(location.hash)) void reopen(last.printerId, true);
    else backToPrinters();
  });
  // OrcaSlicer's own menus under the Orca logo, left of the tabs (orca-menu.mjs). Orchestrator 3 relaying Anthony, 20 Dec 2026
  // (summary): nothing OrcaSlicer has should be missing from the twin. What the menu can do on this screen:
  mountOrcaMenu(app, {
    toolbar, slicerBase: cloudBase, setWorkspace, act, openOrcaLogin,
    get result() { return result; }, get printer() { return printer; },
    newProject() { if (busy) return false; startOver(); setWorkspace('prepare'); return true; },
    loadFile(file) { setWorkspace('prepare'); void loadPicked(file); },
    clone() { if (!model || busy) return 0; if (model.layout) return -1; qty = Math.min(60, qty + 1); update(); return qty; },
    recent: () => [...files.entries()].filter(([, rec]) => rec?.blob).map(([id, rec]) => ({id, name: rec.name, printer: machines.find(m => m.id === id.split('@')[0])?.name || ''})),
    openRecent(id) { const rec = files.get(id); if (!rec?.blob) return false; setWorkspace('prepare'); void loadPicked(new File([rec.blob], rec.name)); return true; },
    gcode: plateGcode,
    // kit 2C: Edit › Duplicate Current Plate, File › Export › Export all plate sliced file, plate names in file names
    duplicatePlate: () => platesUi.duplicate(), plates: () => platesUi.count(), exportAll: () => platesUi.exportAll(), plateName: b => platesUi.fileName(b),
  });
  return {setWorkspace, ready: detect, restored: loaded, flush, get result() { return result; }, get backend() { return backend.id; }, element: root};
}
