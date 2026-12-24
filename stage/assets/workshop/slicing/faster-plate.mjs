// "Faster plate" for Gabe's copy of the Slice screen (20 Dec 2026, cloud-slicer side session; orchestrator 3: fold the
// all-products slicing test's best plates in as a one-tap "Faster plate: N pieces" option next to quantity, note "test print
// once before switching", Gabe's own file's quantity stays the default; the practice copy shows no Gabe presets).
// No shop data lives in this file. Gabe's copy loads /gabe-data/faster-plates.json from his signed-in site; the public
// practice site has no such file and never asks for it.
import {IS_GABE} from '../b19/edition.mjs';

let data = null, loading = null;
export function loadFasterPlates(f = (u, o) => fetch(u, o)) {
  if (!IS_GABE) return Promise.resolve(null);
  const url = typeof document === 'undefined' ? '/gabe-data/faster-plates.json' : new URL('gabe-data/faster-plates.json', document.baseURI).href;
  loading ??= f(url, {credentials: 'same-origin', headers: {Accept: 'application/json'}})
    .then(r => (r.ok ? r.json() : null)).catch(() => null).then(d => (data = d && typeof d.models === 'object' ? d : null));
  return loading;
}

// The faster plate for an uploaded file on a printer type ('a1-06', 'a2l-08', 'giga-10'), or null.
// Matches Gabe's own file names first, then the name before the first dot (e.g. "Beetle - Main body.A1.0.6N.PLA.gcode.3mf"
// and "Beetle - Main body.stl" are the same part).
export function fasterFor(fileName, typeKey, d = data) {
  if (!d || !fileName || !typeKey) return null;
  const name = String(fileName).toLowerCase();
  const id = d.byFile?.[name] || d.byStem?.[name.split('.')[0].trim()];
  const m = id && d.models?.[id], p = m?.printers?.[typeKey];
  return p ? {id, title: m.title, note: d.note || 'Test print once before switching.', ...p} : null;
}
