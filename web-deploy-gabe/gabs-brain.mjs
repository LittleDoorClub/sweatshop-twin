// gabs-brain.mjs: Gabe's Worker only. A live, read-only connector from Ask Gabe to GABS's Cloud Brain (Gabe's AI clone),
// built to Maya's door spec (21 Dec 2026 ~2 AM, relayed by orchestrator 3; Claude side session vgabe-preview).
// Maya, 21 Dec 2026 (relayed): "give the twin a live door into the Brain with its own scoped grant ... so it reads what
// GABS knows as it changes." Anthony, 21 Dec 2026 (summary, relayed; Gabe approves): merge GABS's knowledge into Ask Gabe.
//
// The door: POST <GABS_BRAIN_URL> (default: the gabs_cloud_brain_rpc_v1 Supabase RPC), headers apikey + Authorization:
// Bearer <anon key>, body {p_operation, p_request, p_credential_sha256}. p_credential_sha256 is the SHA256 hex of the
// seat token, computed on Anthony's Mac; the seat token itself never reaches this Worker.
// Only the read-only operations load_gabs and read_context are ever sent (ALLOWED_OPS below); write_checkpoint and
// read_checkpoint are never called (orchestrator 3, 21 Dec 2026: "Use read-only ops only (load_gabs, read_context).
// Never call write_checkpoint.").
//
// read_context reads reference notes by id or key (no text search), so this connector keeps a copy of the granted
// notes: it reads them all (paging by offset_chars), cleans every line, keeps them in memory (and in the KV namespace
// bound as GABS_BRAIN_CACHE, if Gabe's Worker has one; the trial-meter KV is shared with the public Worker, so it is not used), and
// re-reads them after GABS_BRAIN_TTL_S (default 600 s) in the background. Each question then picks the best-matching
// passages from that copy. The employee app has no Ask Gabe and never loads this file (Maya: employees must not see money
// or personal material).
//
// Off until both secrets are set on sweatshop-gabe-b19 (never on the public or employee Worker):
//   GABS_BRAIN_ANON_KEY     secret: Supabase's public anon key for the door
//   GABS_BRAIN_SEAT_SHA256  secret: 64 hex characters, the seat token's SHA256 (set-brain-secrets.sh computes it)
// Optional vars: GABS_BRAIN_URL, GABS_BRAIN_REFS (comma ids; default the grant's 14), GABS_BRAIN_REF_KEYS (comma keys;
// default whatever load_gabs lists), GABS_BRAIN_TTL_S, GABS_BRAIN_TIMEOUT_MS (per call, default 4000),
// GABS_BRAIN_SYNC_MS (longest a question waits for a first read, default 7000).

export const DEFAULT_URL = 'https://veqpmdsiqcjjpxgcubrp.supabase.co/rest/v1/rpc/gabs_cloud_brain_rpc_v1';
// The grant's reference ids (Maya's spec, 21 Dec 2026: seat "zanni", expires 21 Mar 2027).
export const DEFAULT_REFS = [15436, 15714, 18079, 18083, 19600, 19851, 39763, 10331, 10323, 49670, 293713, 76638, 77614, 254342];
const ALLOWED_OPS = new Set(['load_gabs', 'read_context']);
const REQUEST_CAP = 65_536;        // bytes, the door's request cap
const SLICE_MAX = 16_000;          // characters, the door's largest slice
const PAGE_LIMIT = 99;             // read_context's largest limit
const MAX_PAGES_PER_REF = 12;
const MAX_CHARS_PER_REF = 400_000;
const MAX_CHARS_TOTAL = 1_500_000;
const MAX_INSTRUCTIONS = 8000;
const CHUNK = 1600;
const ASK_BUDGET = 7000, ASK_MAX = 8;
const KV_KEY = 'gabs_brain_corpus_v1';
const CONCURRENCY = 6;

// ---------- cleaning (the GABS importer's rules, plus money lines) ----------
const INLINE = [
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
  /\b(?:https?:\/\/|www\.)\S+/gi,
  /\b(?:gmail|mail\.google)\S*/gi,
  /\S*\.ts\.net\S*|\btail[0-9a-f]{5,}\b|\btailnet\b/gi,
  /\b(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}\b/g,
  /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g,
  /\b\d{2,6}\s+(?:[NSEW]\.?\s+)?[A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+)*\s+(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place|Hwy|Highway|Pkwy|Parkway|Cir|Circle|Ter|Terrace)\b\.?/g,
  /\b1[A-Za-z0-9_-]{25,}\b/g,
  /\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{28,}\b/g,
  /\b\d{8,}\b/g,
];
const DROP_LINE = [
  /access code|lan code|pass ?code|password|passwd|api.?key|\btoken|secret key|client secret|\bserial|\bssid\b|wi-?fi (?:name|password|network)|seat token|anon key|credential/i,
  /(?:\$|USD\s?)\s?\d|\b(?:price|prices|priced|profit|revenue|income|payroll|salary|salaries|wages?|bank|loan|invoice|payment|refund|tax(?:es)?|credit card|debit card|venmo|paypal|zelle)\b/i,
  /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/,
  /\border\s?(?:#|no\.?|number)|\bship(?:ping)? to\b|\bbuyer\b|customer'?s?\s+(?:name|address|email|phone|message)/i,
  // Anthony, 16 Dec 2026: "we are not handling advertisement or marketing at all for any of Gabe's stuff"; "We are not dealing with sales at all".
  /\b(?:marketing|advertis\w*|ad spend|ads? campaign|(?:facebook|meta|tiktok|google|instagram|etsy) ads|promo(?:tion|tional)?s?\b|discount code|coupon|sales (?:plan|funnel|target|goal|strategy)|conversion rate|customer acquisition|influencer)\b/i,
];
const BAD = [/\b\d{1,3}(?:\.\d{1,3}){3}\b/, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, /https?:\/\//i, /\bts\.net\b|tailnet|tail[0-9a-f]{5}/i,
  /\b\d{8,}\b/, /serial/i, /access code|lan code|password|api.?key|token/i, /\$\s?\d/, /\b1[A-Za-z0-9_-]{25,}\b/, /gmail|mail\.google/i];

export function cleanBrainText(text) {
  let removed = 0, dropped = 0;
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n').map((line) => {
    if (DROP_LINE.some((re) => re.test(line))) { dropped++; return null; }
    let out = line;
    for (const re of INLINE) out = out.replace(re, () => { removed++; return '[removed]'; });
    if (BAD.some((re) => re.test(out))) { dropped++; return null; }
    if (out !== line) {
      const n = (out.match(/\[removed\]/g) || []).length;
      const rest = out.replace(/\[removed\]/g, ' ').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean).length;
      if (n >= 2 || rest < 5) { dropped++; return null; }
    }
    return out;
  }).filter((l) => l !== null);
  return { text: lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), removed, dropped };
}

// ---------- reading the door's answers (the exact JSON shape isn't known yet, so several are accepted) ----------
const TEXT_KEYS = ['slice', 'text', 'content', 'body', 'note', 'chunk', 'context', 'value'];
const pick = (o, keys) => { for (const k of keys) { const v = o?.[k]; if (v !== undefined && v !== null && v !== '') return v; } return undefined; };
function unwrap(payload) {
  if (typeof payload === 'string') { try { return JSON.parse(payload); } catch { return payload; } }
  return payload;
}
// Every object in the answer that carries note text becomes a slice.
export function slicesFrom(payload) {
  const out = [];
  const seen = new Set();
  (function walk(v, depth) {
    if (depth > 6 || v === null || v === undefined) return;
    if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
    if (typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    const text = pick(v, TEXT_KEYS);
    if (typeof text === 'string' && text.trim()) {
      out.push({
        ref: String(pick(v, ['reference_id', 'ref_id', 'ref_key', 'key', 'id']) ?? ''),
        title: String(pick(v, ['title', 'name', 'heading', 'ref_key', 'label']) ?? ''),
        offset: Number(pick(v, ['offset_chars', 'offset', 'start']) ?? NaN),
        date: String(pick(v, ['updated_at', 'updatedAt', 'date', 'modified', 'created_at']) ?? '').slice(0, 25),
        text: text.slice(0, SLICE_MAX),
      });
      return;
    }
    for (const [k, x] of Object.entries(v)) if (typeof x === 'object') walk(x, depth + 1);
  })(unwrap(payload), 0);
  return out;
}
// Where the next page starts, if the answer says there is more.
function nextOffset(payload, offset, got) {
  const p = unwrap(payload);
  const meta = Array.isArray(p) ? p[p.length - 1] : p;
  const n = Number(pick(meta, ['next_offset_chars', 'next_offset', 'nextOffset']) ?? pick(meta?.data, ['next_offset_chars', 'next_offset']) ?? NaN);
  if (Number.isFinite(n) && n > offset) return n;
  const more = pick(meta, ['has_more', 'more', 'truncated']) ?? pick(meta?.data, ['has_more', 'more', 'truncated']);
  const total = Number(pick(meta, ['total_chars', 'length_chars']) ?? pick(meta?.data, ['total_chars']) ?? NaN);
  if (more === false) return null;
  if (Number.isFinite(total)) return offset + got < total ? offset + got : null;
  if (more === true) return offset + got;
  return got >= SLICE_MAX ? offset + got : null; // a full-size slice probably means more follows
}
// What load_gabs says about Gabe's AI (instructions) and which keys the grant has.
function gabsFrom(payload) {
  const p = unwrap(payload);
  const keys = new Set();
  let instructions = '';
  (function walk(v, depth, name) {
    if (depth > 6 || v === null || v === undefined) return;
    if (Array.isArray(v)) {
      if (/key/i.test(name || '')) v.forEach((x) => { if (typeof x === 'string') keys.add(x); else if (x?.ref_key || x?.key) keys.add(String(x.ref_key || x.key)); });
      v.forEach((x) => walk(x, depth + 1, name));
      return;
    }
    if (typeof v === 'string') {
      if (!instructions && /instruction|persona|system|prompt|boot|identity|profile|gabs/i.test(name || '') && v.length > 40) instructions = v;
      return;
    }
    if (typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, depth + 1, k);
  })(p, 0, '');
  return { instructions: instructions.slice(0, MAX_INSTRUCTIONS * 2), keys: [...keys].slice(0, 32) };
}

// ---------- finding the best passages for a question ----------
const STOP = new Set('the and for with that this from what when where which how does can you are was were has have had not but all any its into out our your about than then them they there their will would should could just also only very more most some such each one two yes'.split(' '));
const tok = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/(?<=[a-z]{3})s$/, ''));
function indexCorpus(corpus) {
  const chunks = [];
  for (const n of corpus.notes) {
    for (let i = 0; i < n.text.length; i += CHUNK) {
      let end = Math.min(n.text.length, i + CHUNK);
      const cut = n.text.lastIndexOf('\n', end); if (end < n.text.length && cut > i + CHUNK / 2) end = cut;
      chunks.push({ ref: n.ref, title: n.title, date: n.date, text: n.text.slice(i, end).trim() });
      i = end - CHUNK;
    }
  }
  const sets = chunks.map((c) => new Set(tok(`${c.title} ${c.title} ${c.text}`)));
  const df = new Map();
  for (const s of sets) for (const w of s) df.set(w, (df.get(w) || 0) + 1);
  const n = sets.length || 1;
  return { chunks, sets, idf: (w) => Math.log(1 + n / (df.get(w) || n)) };
}
export function searchCorpus(index, query, budget = ASK_BUDGET, max = ASK_MAX) {
  const words = [...new Set(tok(query))];
  if (!words.length || !index?.chunks.length) return [];
  const ranked = index.sets.map((s, i) => ({ i, s: words.reduce((n, w) => n + (s.has(w) ? index.idf(w) : 0), 0) })).filter((r) => r.s > 0).sort((a, b) => b.s - a.s);
  const top = ranked.length ? ranked[0].s : 0;
  const out = []; let used = 0;
  for (const r of ranked) {
    if (out.length >= max || r.s < top * 0.35) break;
    const c = index.chunks[r.i];
    if (used + c.text.length > budget) continue;
    out.push(c); used += c.text.length;
  }
  return out;
}
export function formatNotes(notes) {
  return notes.map((n) => `${n.title || `Reference ${n.ref}`}${n.date ? ` [${n.date}]` : ''}\n${n.text}`).join('\n\n');
}

// ---------- the connector ----------
const state = { corpus: null, index: null, syncing: null, lastError: '', lastSyncMs: 0, fails: 0, offUntil: 0 };

function config(env) {
  const anon = typeof env?.GABS_BRAIN_ANON_KEY === 'string' ? env.GABS_BRAIN_ANON_KEY.trim() : '';
  const seat = typeof env?.GABS_BRAIN_SEAT_SHA256 === 'string' ? env.GABS_BRAIN_SEAT_SHA256.trim().toLowerCase() : '';
  if (!anon || !/^[0-9a-f]{64}$/.test(seat)) return null;
  let u;
  try { u = new URL((typeof env.GABS_BRAIN_URL === 'string' && env.GABS_BRAIN_URL.trim()) || DEFAULT_URL); } catch { return null; }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
  const list = (v) => (typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : null);
  return {
    url: u.toString(), anon, seat,
    refs: (list(env.GABS_BRAIN_REFS) || DEFAULT_REFS.map(String)).slice(0, 64),
    refKeys: list(env.GABS_BRAIN_REF_KEYS),
    ttlMs: Math.max(60, Number(env.GABS_BRAIN_TTL_S) || 600) * 1000,
    timeoutMs: Math.min(15_000, Math.max(500, Number(env.GABS_BRAIN_TIMEOUT_MS) || 4000)),
    syncMs: Math.min(25_000, Math.max(1000, Number(env.GABS_BRAIN_SYNC_MS) || 7000)),
  };
}

// Error text from the door, kept short; addresses, links, long numbers and key-like strings become [removed].
function safeMsg(m) { let out = String(m).slice(0, 120); for (const re of INLINE) out = out.replace(re, '[removed]'); return out.replace(/[^\w .,:;'()\[\]-]/g, '').slice(0, 80); }

async function rpc(cfg, doFetch, operation, request) {
  if (!ALLOWED_OPS.has(operation)) throw new Error(`operation ${operation} is not allowed`);
  const body = JSON.stringify({ p_operation: operation, p_request: request, p_credential_sha256: cfg.seat });
  if (new TextEncoder().encode(body).length > REQUEST_CAP) throw new Error('request too big');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), cfg.timeoutMs);
  try {
    const res = await doFetch(cfg.url, {
      method: 'POST', redirect: 'manual', signal: ctl.signal,
      headers: { apikey: cfg.anon, Authorization: `Bearer ${cfg.anon}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body,
    });
    const raw = (await res.text()).slice(0, 2_000_000);
    if (!res.ok) {
      let msg = ''; try { const j = JSON.parse(raw); msg = String(j?.message || j?.error || j?.hint || '').slice(0, 80); } catch { /* not JSON */ }
      throw new Error(`Brain ${operation} answered ${res.status}${msg ? `: ${safeMsg(msg)}` : ''}`);
    }
    let payload = raw; try { payload = JSON.parse(raw); } catch { /* text */ }
    if (payload && typeof payload === 'object' && !Array.isArray(payload) && payload.ok === false) {
      throw new Error(`Brain ${operation} refused: ${safeMsg(payload.error || payload.message || 'no reason')}`);
    }
    return payload;
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error(`Brain ${operation}: no answer in ${cfg.timeoutMs} ms`);
    throw e;
  } finally { clearTimeout(timer); }
}

async function readRef(cfg, doFetch, ref) {
  const isId = /^\d+$/.test(ref);
  const parts = []; let offset = 0; let total = 0; let title = ''; let date = '';
  for (let page = 0; page < MAX_PAGES_PER_REF; page++) {
    const payload = await rpc(cfg, doFetch, 'read_context', { ...(isId ? { reference_id: Number(ref) } : { ref_key: ref }), offset_chars: offset, limit: PAGE_LIMIT });
    const slices = slicesFrom(payload);
    if (!slices.length) break;
    const got = slices.reduce((n, s) => n + s.text.length, 0);
    for (const s of slices) { parts.push(s.text); title ||= s.title; date ||= s.date; }
    total += got;
    const next = nextOffset(payload, offset, got);
    if (next === null || total >= MAX_CHARS_PER_REF) break;
    offset = next;
  }
  return { ref, title, date, raw: parts.join('\n') };
}

async function sync(cfg, doFetch, kv) {
  const t0 = Date.now();
  let removed = 0, dropped = 0;
  const loaded = gabsFrom(await rpc(cfg, doFetch, 'load_gabs', {}));
  const ins = cleanBrainText(loaded.instructions); removed += ins.removed; dropped += ins.dropped;
  const refs = [...new Set([...cfg.refs, ...(cfg.refKeys || loaded.keys)])];
  const notes = []; const errors = []; let total = 0;
  for (let i = 0; i < refs.length; i += CONCURRENCY) {
    const batch = await Promise.all(refs.slice(i, i + CONCURRENCY).map((r) => readRef(cfg, doFetch, r).catch((e) => { errors.push(String(e.message || e)); return null; })));
    for (const n of batch) {
      if (!n?.raw) continue;
      const c = cleanBrainText(n.raw); removed += c.removed; dropped += c.dropped;
      if (!c.text || total + c.text.length > MAX_CHARS_TOTAL) continue;
      notes.push({ ref: n.ref, title: cleanBrainText(n.title).text.slice(0, 160), date: n.date.replace(/[^0-9T:\-]/g, ''), text: c.text });
      total += c.text.length;
    }
  }
  if (!notes.length && errors.length) throw new Error(errors[0]);
  const corpus = { at: Date.now(), instructions: ins.text.slice(0, MAX_INSTRUCTIONS), notes, refsAsked: refs.length, refsRead: notes.length, errors: errors.length, removed, dropped, ms: Date.now() - t0 };
  if (kv?.put) { try { await kv.put(KV_KEY, JSON.stringify(corpus)); } catch { /* memory copy still works */ } }
  return corpus;
}

// Returns null when the Brain isn't set up (Ask Gabe then works exactly as before), else
// brain(question, {history}) → { ok, notes, text, ms, error }. waitUntil (from the Worker's ctx) lets a re-read finish
// after the answer is sent.
export function makeBrain(env, { fetchImpl, waitUntil } = {}) {
  const cfg = config(env);
  if (!cfg) return null;
  const doFetch = fetchImpl || ((...a) => fetch(...a));
  const kv = env.GABS_BRAIN_CACHE || null; // Gabe's Worker only; never the shared trial-meter KV
  const install = (corpus) => { state.corpus = corpus; state.index = indexCorpus(corpus); };
  const refresh = () => {
    if (state.syncing) return state.syncing;
    if (Date.now() < state.offUntil) return Promise.resolve(null);
    state.syncing = sync(cfg, doFetch, kv)
      .then((c) => { install(c); Object.assign(state, { fails: 0, lastError: '', lastSyncMs: c.ms }); return c; })
      .catch((e) => { state.fails++; state.lastError = String(e?.message || e).slice(0, 160); if (state.fails >= 3) state.offUntil = Date.now() + 120_000; return null; })
      .finally(() => { state.syncing = null; });
    return state.syncing;
  };
  const ensure = async () => {
    if (!state.corpus && kv?.get) {
      try { const stored = await kv.get(KV_KEY); if (stored) install(JSON.parse(stored)); } catch { /* read fresh instead */ }
    }
    const age = state.corpus ? Date.now() - state.corpus.at : Infinity;
    if (state.corpus && age < cfg.ttlMs) return;
    // The read keeps going after the answer is sent (waitUntil), so a slow first read still fills the copy.
    const p = refresh(); if (waitUntil) waitUntil(p);
    if (state.corpus) return; // answer from the copy we have; the re-read runs behind it
    await Promise.race([p, new Promise((r) => setTimeout(r, cfg.syncMs))]);
  };
  const brain = async (question, { history = [] } = {}) => {
    const t0 = Date.now();
    await ensure();
    if (!state.index) return { ok: false, notes: [], text: '', ms: Date.now() - t0, error: state.lastError || 'Brain not read yet' };
    const q = [String(question || ''), ...history.slice(-1).map((t) => String(t?.q || ''))].join(' ');
    const hits = searchCorpus(state.index, q);
    const head = state.corpus.instructions ? `How GABS describes its own job (background only; keep answering as Virtual Gabe):\n${state.corpus.instructions.slice(0, 1500)}\n\nGABS's notes that match (copy read ${new Date(state.corpus.at).toISOString().slice(11, 16)} UTC):\n` : '';
    return { ok: true, notes: hits, text: hits.length ? head + formatNotes(hits) : '', ms: Date.now() - t0 };
  };
  brain.info = () => ({
    configured: true, door: 'gabs_cloud_brain_rpc_v1', operations: [...ALLOWED_OPS],
    copiedAt: state.corpus ? new Date(state.corpus.at).toISOString() : null,
    refsRead: state.corpus?.refsRead ?? null, refsAsked: state.corpus?.refsAsked ?? null,
    passages: state.index?.chunks.length ?? null, lastReadMs: state.lastSyncMs || null,
    lastError: state.lastError || null, resting: Date.now() < state.offUntil,
  });
  return brain;
}

// Test hook: forget the copy and errors (tests only).
export function _resetBrainForTests() { Object.assign(state, { corpus: null, index: null, syncing: null, lastError: '', lastSyncMs: 0, fails: 0, offUntil: 0 }); }
// Test hook: make the kept copy look older (tests only).
export function _ageCorpusForTests(ms) { if (state.corpus) state.corpus.at -= ms; }
