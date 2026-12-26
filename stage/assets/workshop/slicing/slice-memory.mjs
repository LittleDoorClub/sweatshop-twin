// On-device memory for OrcaSlicer Prepare / Preview (20 Dec 2026, Claude, printer-cams-slicing).
// Anthony, 20 Dec 2026 (relayed by the SWEATSHOP orchestrator, summary): if Gabe is slicing something and leaves the app,
// his progress is saved, so everything is right there when he comes back.
// IndexedDB "sweatshop-orca-slice", one store. Keys, per edition (practice / gabe) and per printer:
//   `${edition}:${printerId}`         screen, model, revision, quantity, material, plate layout, preview layer, last refusal,
//                                     and a cloud slice still running (its job id)
//   `${edition}:${printerId}:result`  the last slice: G-code (gzipped when the browser can), estimates, notes, export link
//   `${edition}:${printerId}:file`    an uploaded model file
//   `${edition}:__last`               which printer was open, and whether OrcaSlicer was on screen
// It stays on this device. Following Gabe across devices needs a signed-in server copy (a follow-up).
const DB = 'sweatshop-orca-slice', STORE = 'sessions';
let dbp = null;
function open() {
  if (!dbp) {
    dbp = new Promise((ok, no) => {
      if (!globalThis.indexedDB) return no(new Error('no IndexedDB'));
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
      r.onblocked = () => no(new Error('IndexedDB blocked'));
    });
    dbp.catch(() => { dbp = null; });
  }
  return dbp;
}
function run(mode, fn) {
  return open().then(db => new Promise((ok, no) => {
    const t = db.transaction(STORE, mode), req = fn(t.objectStore(STORE));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  }));
}

export const sliceMemory = {
  // Everything saved for one edition: Map of key (without the edition prefix) → value.
  all(edition) {
    return open().then(db => new Promise((ok, no) => {
      const out = new Map(), t = db.transaction(STORE, 'readonly');
      const req = t.objectStore(STORE).openCursor(IDBKeyRange.bound(edition + ':', edition + ':\uffff'));
      req.onsuccess = () => { const c = req.result; if (!c) return; out.set(String(c.key).slice(edition.length + 1), c.value); c.continue(); };
      t.oncomplete = () => ok(out);
      t.onerror = t.onabort = () => no(t.error);
    })).catch(() => new Map());
  },
  get: (edition, key) => run('readonly', s => s.get(`${edition}:${key}`)),
  put: (edition, key, value) => run('readwrite', s => s.put(value, `${edition}:${key}`)),
  del: (edition, key) => run('readwrite', s => s.delete(`${edition}:${key}`)),
};

// G-code is mostly repeated text, so it is stored gzipped (about a tenth of the size) where the browser can.
export async function packText(text) {
  if (typeof CompressionStream === 'undefined') return text;
  try { return await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); } catch { return text; }
}
export async function unpackText(v) {
  if (typeof v === 'string') return v;
  return new Response(v.stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
