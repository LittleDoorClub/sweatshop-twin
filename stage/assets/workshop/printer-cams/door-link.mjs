// Gabe's printer door, read only (20 Dec 2026, Claude, printer-cams-slicing session). Orchestrator 3 relaying
// Anthony, 20 Dec 2026 (summary): every printer camera viewable in the app through Gabe's real printer door.
// Only GETs: printers, status, health and cam/<name>. Nothing here starts, stops or queues a print. The alert address
// and other internal fields are dropped on arrival and never shown. Kept since 20 Dec 2026 (~5:40 PM, orchestrator 3
// relaying Gabe's Atlas): a printer's hold (held, hold_kind, hold_reason, hold_since) and the door's can_start, so the
// screens can say "On hold: <reason>" and the Send sheet can hide Start. A hold reason is shown with local addresses,
// Windows paths and serial-like codes taken out.
// Gabe's build and the coming employee build only: the door's address is in b19/printer-door.mjs, a Gabe-only file.
// The public app (Anthony's Cozy Twin opens the public Worker), for signed-in members only: MEMBER_DOOR below. Since
// 21 Dec 2026 (member-tailscale kit) a member's or employee's device reads the door itself when it reaches it over
// Tailscale, else the app's own route; a member's address comes from a file served only to signed-in people
// (b19/member-door.mjs). Chrome's local-network question: link.access and link.allow() below.
//
// link.mode
//   'checking'  first look
//   'live'      the door answers and sends the cross-origin header: real printer list and status
//   'images'    the door answers, but without that header yet: pictures only (an <img> needs no header),
//               printer list from printer-door.mjs, status stays the simulation
//   'waiting'   no answer within 8 s: desktop and Android Chrome hold a public site's requests to a private network
//               (Gabe's Tailscale) until the person taps Allow in Chrome's local-network prompt (seen on this Mac's
//               Chrome 159, 20 Dec 2026: a picture request from a public https page stayed pending). iPhone browsers do not ask.
//   'off'       the door does not answer: Tailscale is off on this device, or the device is not on Gabe's network
// link.via (21 Dec 2026): 'tunnel' when this app's own /door/print route answers (pictures and status come through the
//   app's server and a private tunnel, so no Tailscale is needed, and 'off' then means the door computer isn't answering);
//   otherwise 'tailscale'. link.readBase is where pictures and status are read; link.base (the Tailscale door) stays the
//   address prints are sent to.
import {HAS_PRINTER_DOOR, EDITION} from '../b19/edition.mjs';
import {MEMBERS} from '../b19/members.mjs';
import {fusionOptIn, fusionStatus} from './monitor-fusion-status.mjs';

const KEEP_PRINTER = ['name', 'family', 'model', 'site'];
// subtask (the job's name), print_error and age_s (21 Dec 2026, remote-control kit): the twin's touchscreens show them in
// Gabe's app. Only Gabe's own route sends them (door-route.mjs detail); the employee and public routes leave them out.
// attention (21 Dec 2026, printer-live-view kit): the door's needs-attention flag, said in plain words in a printer's live
// view (printer-live-words.mjs). door-route.mjs does not pass it on, so it shows only where the door is read directly.
const KEEP_STATUS = ['name', 'state', 'percent', 'stale', 'fault', 'warning', 'frame_at', 'held', 'hold_kind', 'hold_reason', 'hold_since', 'can_start', 'subtask', 'print_error', 'age_s', 'attention', 'completion_id', 'bed_clear_required'];
const TELEMETRY_RANGES = {
  nozzle_temper: [-40, 400], nozzle_target_temper: [0, 400], bed_temper: [-40, 160], bed_target_temper: [0, 160],
  cooling_fan_speed: [0, 100], spd_mag: [0, 250], layer_num: [0, 100000], total_layer_num: [0, 100000],
  mc_remaining_time: [0, 100000],
};
// Physical readings only. Missing or out-of-range fields never become simulated values.
export function liveTelemetry(row) {
  const values = {};
  if (!row || row.stale === true || /^STALE$/i.test(row.state ?? '')) return values;
  for (const [key, [min, max]] of Object.entries(TELEMETRY_RANGES)) {
    const value = row[key];
    if (Number.isFinite(value) && value >= min && value <= max) values[key] = value;
  }
  if (typeof row.light_on === 'boolean') values.light_on = row.light_on;
  return values;
}
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
const STATUS_TTL_MS = 75000, MISSING_ROUTE_RETRY_MS = 15000;
const LIVE_MS = 15000, RETRY_MS = 20000, SLOW_MS = 8000, ASK_MS = 60000, CHECK_MS = 5000;   // ASK_MS (21 Dec 2026): time to answer Chrome's local-network question after Allow; CHECK_MS: between the first looks
const slow = () => new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('no answer yet'), {slow: true})), SLOW_MS));

// Door names to the twin's printer ids: 'Titan-1' -> 'titan-1'.
export const twinId = name => String(name).trim().toLowerCase().replace(/\s+/g, '-');

// Anthony's own app, Cozy Twin, opens the public Worker. There a signed-in member (b19/members.mjs, the members'
// sign-in list) sees the printer cameras and status, read only, with no print control (orchestrator 3 relaying
// Anthony, 21 Dec 2026: "Like, all of this, we want into the Twin apps"). Since 21 Dec 2026 (member-tailscale kit;
// orchestrator 4, ~3:30 AM, relaying Maya, Gabe's AI: the app should read the door directly) a member's device that
// reaches Gabe's door over Tailscale reads pictures and status there, and the Worker's /door/print route is the
// fallback. The door's address is only in b19/member-door.mjs, which the pack writes to static/m/ (served to signed-in
// people only), so the public bundle still has no address. Signed out, nothing changes: the public site never shows
// printer cameras (Anthony, 20 Dec 2026, relayed: printer cameras "never on the public practice site") and never asks
// for that file. Local preview: add ?door=tunnel (and ?members=0 for the signed-out view). If the public Worker ever
// gets its own domain, add it here as in b19/members.mjs.
const pageHost = globalThis.location?.hostname ?? '';
const publicWorker = /(^|\.)workers\.dev$/.test(pageHost);
const localTry = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(pageHost) && new URLSearchParams(globalThis.location?.search || '').get('door') === 'tunnel';
export const MEMBER_DOOR = EDITION === 'practice' && MEMBERS === true && (publicWorker || localTry);
// The public build has no printer list of its own, so the last list the route gave is kept on this device (names,
// models and sites only). With the door computer off, the cameras screen then shows the same offline tiles as
// Gabe's app (Anthony, 18 Dec 2026: "I do not ever want my version to be a whole different user interface than
// Gabe's version").
const LIST_KEY = 'sweatshop.memberDoorPrinters';
function savedList() { try { const v = JSON.parse(localStorage.getItem(LIST_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function keepList(link) {
  link.subscribe(l => { if (l.mode === 'live' && l.printers.length) { try { localStorage.setItem(LIST_KEY, JSON.stringify(l.printers)); } catch { /* private mode */ } } });
  return link;
}

// The members' door file (b19/member-door.mjs; packed: static/m/member-door-<hash>.mjs, signed-in only): the door's
// address and printer list. The list kept on this device comes first; the file's list fills in on a first visit.
// If the file can't be read (signed out since the page opened), the app's route alone, as before this kit.
const memberDoor = () => import('../b19/member-door.mjs').then(
  m => { const seen = savedList(); return {DOOR_BASE: m.DOOR_BASE, SITE_FIXES: m.SITE_FIXES, DOOR_PRINTERS: seen.length ? seen : m.DOOR_PRINTERS}; },
  () => ({DOOR_PRINTERS: savedList()}));

// Chrome's local-network permission list, in Chromium browsers (desktop and Android Chrome, Edge): see createDoorLink.
const chromiumPerms = () => globalThis.navigator?.userAgentData?.brands?.some?.(b => /Chromium/i.test(b.brand)) ? globalThis.navigator.permissions : null;

let shared = null;
export function doorLink() {
  if (MEMBER_DOOR) return shared ||= keepList(createDoorLink({load: memberDoor, tailscaleFirst: true, steady: true}));
  if (!HAS_PRINTER_DOOR) return null;
  // The employee app (21 Dec 2026, member-tailscale kit; orchestrator 4 relaying Anthony: "members/employee apps read
  // status and cams straight from the door over Tailscale when it's reachable", which replaces orchestrator 3's earlier
  // route-only setting): the door first, its own route as a quiet fallback. The address is the employee's own
  // b19/printer-door.mjs (shop printers only), which the employee Worker serves with a PIN session only. Reads only:
  // its Send stays off (door-send.mjs is Gabe's app only).
  // steady (21 Dec 2026): every app's screens hold their last answer through one failed look (createSteady below).
  const search = globalThis.location?.search;
  const monitorFusion = fusionOptIn(EDITION, search);
  const twinFlags = new URLSearchParams(search).getAll('monitorTwin');
  return shared ||= createDoorLink({tailscaleFirst: EDITION === 'employee', steady: true,
    monitorFusion, monitorTwin: twinFlags.length === 1 && twinFlags[0] === '1'});
}

// tailscaleFirst (21 Dec 2026, signed-in members of the public app, and the employee app): the door at link.base is read
// first, and the app's route only when the door didn't answer in full. Without it (Gabe's app): the route first, then
// the door, as before. perms: the browser's permission list, for Chrome's local-network question; Chromium browsers only
// (navigator.userAgentData): WebKit answers 'prompt' for a permission it doesn't have, and iPhone browsers don't ask.
// steady (true, or {now} in tests): one failed look doesn't change what the screens show (createSteady below).
export function createDoorLink({load = () => import('../b19/printer-door.mjs'), fetchImpl = (u, o) => fetch(u, o), doc = globalThis.document, tunnelOnly = false, tailscaleFirst = false, perms = chromiumPerms(), steady = false, now = () => Date.now(), monitorFusion = false, monitorTwin = false} = {}) {
  const subs = new Set(), needs = new Set();
  let fixes = {};   // printer name -> real site (SITE_FIXES in printer-door.mjs), for the fallback and the live list alike
  const fixSite = p => fixes[p.name] ? {...p, site: fixes[p.name]} : p;
  let timer = 0, expiryTimer = 0, busy = false, last = '', corsMissingAt = 0;
  const deadlines = new Map();
  const fusionInputs = monitorFusion ? new WeakMap() : null;
  const TUNNEL = '/door/print';   // this app's own route to the door (21 Dec 2026): see tunnelRead below
  let tunnelNoneAt = 0, tunnelSeen = false;
  const CORS_RETRY_MS = 300000;   // while the door has no cross-origin header, ask for it again every 5 minutes
  const link = {
    mode: 'checking', base: '', readBase: tunnelOnly ? TUNNEL : '', via: tunnelOnly ? 'tunnel' : 'tailscale', printers: [], status: new Map(), canStart: null, checkedAt: 0,
    camUrl: name => `${link.readBase || link.base}/cam/${encodeURIComponent(name)}?t=${Date.now()}`,
    // fn(link) runs now and after every check whose answer changed.
    subscribe(fn) { subs.add(fn); fn(link); return () => subs.delete(fn); },
    // Polling runs only while something on screen needs the door: need('cameras', true) / need('cameras', false).
    need(who, on) {
      const had = needs.size > 0;
      if (on) needs.add(who); else needs.delete(who);
      if (!had && needs.size) { expireStatus(); check(); }
      if (!needs.size) { clearTimeout(timer); timer = 0; }
    },
    check: () => check(),
    statusOf(name) {
      expireStatus();
      return link.status.get(name) || null;
    },
    // Chrome's local-network question (21 Dec 2026, lnaState below): access 'prompt' | 'denied' | 'granted' | '' (no such
    // question in this browser); asking while Chrome's box is up after a tap; allow() is the Allow button (call it inside
    // the tap, so Chrome's question comes from the person's own tap).
    access: '', asking: false,
    allow: () => allow(),
    // Camera reachability never refreshes a printer report.
    seen: () => {},
  };
  if (fusionInputs) {
    link.monitorTwin = monitorTwin;
    link.fusionStatusOf = name => {
      const row = link.mode === 'live' ? link.statusOf(name) : null;
      const input = fusionInputs.get(row);
      const result = fusionStatus(input?.raw, input?.inventory, now(), twinId);
      const job = result.signals.find(signal => signal.channel === 'job');
      if (job?.status !== 'current' || !['printing', 'paused'].includes(job.state)) return result;
      const data = input.raw.monitor_fusion;
      const alertSource = data.sources.find(source => source.channel === 'anomaly' &&
        source.id === data.intervention?.alert?.sourceId);
      if (alertSource) result.intervention = {...data.intervention, alertMaxAgeMs: alertSource.maxAgeMs};
      if (monitorTwin) result.twin = data.twin;
      return result;
    };
  }
  const health = createSteady(typeof steady === 'object' ? steady : {});
  const ready = Promise.resolve().then(load).then(m => {
    link.base = tunnelOnly ? '' : String(m.DOOR_BASE || '').replace(/\/+$/, '');   // tunnelOnly: no Tailscale address kept
    fixes = m.SITE_FIXES && typeof m.SITE_FIXES === 'object' ? m.SITE_FIXES : {};
    link.printers = (m.DOOR_PRINTERS || []).map(p => pick(p, KEEP_PRINTER)).filter(p => p.name).map(fixSite);
  }).catch(() => { link.base = ''; });
  link.ready = ready;   // resolves once the door's address is known (door-send.mjs waits on it)

  async function getJson(path) {
    const r = await doorFetch(path, {mode: 'cors', credentials: 'omit', cache: 'no-store', headers: {Accept: 'application/json'}});
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.json();
  }
  const validState = /^(RUNNING|PRINTING|PAUSE|PAUSED|PREPARE|SLICING|FINISH|FINISHED|COMPLETE|FAILED|ERROR|IDLE|STANDBY|READY)$/i;
  const staleRow = (row, age = row.age_s) => ({name: row.name, stale: true, state: 'STALE',
    ...(Number.isFinite(age) ? {age_s: age} : {}),
    ...pick(row, ['held', 'hold_kind', 'hold_reason', 'hold_since'])});

  function scheduleExpiry() {
    clearTimeout(expiryTimer);
    const first = Math.min(...deadlines.values());
    if (Number.isFinite(first)) {
      expiryTimer = setTimeout(expireStatus, Math.max(0, first - now()));
      expiryTimer.unref?.();
    }
  }

  function expireStatus() {
    let changed = false;
    for (const [name, until] of deadlines) {
      if (until > now()) continue;
      deadlines.delete(name);
      link.status.set(name, staleRow(link.status.get(name), 75 + Math.floor((now() - until) / 1000)));
      changed = true;
    }
    if (changed) {
      link.canStart = null;
      last = '';
      scheduleExpiry();
      notify();
    }
  }

  function clearStatus() {
    clearTimeout(expiryTimer);
    deadlines.clear();
    link.status = new Map();
    link.canStart = null;
  }

  function applyLists(p, s, startedAt) {
    if (!Array.isArray(p?.printers) || !Array.isArray(s?.rows)) return false;
    const list = p.printers.map(x => pick(x, KEEP_PRINTER)).filter(x => typeof x.name === 'string' && x.name.trim()).map(fixSite);
    if (list.length) link.printers = list;
    clearStatus();
    const seenNames = new Set();
    for (const raw of s.rows) {
      if (typeof raw?.name !== 'string' || !raw.name.trim()) continue;
      const row = statusRow(raw), name = row.name, key = twinId(name);
      if (seenNames.has(key)) {
        for (const existing of link.status.keys()) {
          if (twinId(existing) === key) { link.status.delete(existing); deadlines.delete(existing); }
        }
        continue;
      }
      seenNames.add(key);
      const age = raw.age_s;
      const usableAge = age === undefined || (Number.isFinite(age) && age >= 0);
      const until = startedAt + STATUS_TTL_MS - (age ?? 0) * 1000;
      if (raw.stale === true || !validState.test(row.state ?? '') || !usableAge || until <= now()) {
        link.status.set(name, staleRow(row));
      } else {
        link.status.set(name, row);
        deadlines.set(name, until);
        // Keep optional provenance out of the ordinary status row and its consumers.
        fusionInputs?.set(row, {raw, inventory: p.printers});
      }
    }
    link.canStart = deadlines.size && typeof s.can_start === 'boolean' ? s.can_start : null;
    link.checkedAt = startedAt;
    scheduleExpiry();
    return true;
  }
  // The app's own route (21 Dec 2026; Anthony, 21 Dec 2026, relayed by orchestrator 3: "We are going to definitely do the
  // labels and cameras without TailScale"): this site's server reads the door through a private tunnel, so a phone needs
  // no Tailscale for pictures and status. 'none' = this site has no such route (a dev server, an older build): asked
  // again in 15 seconds. 'down' = the route is there but the door computer isn't answering. Prints still go to link.base.
  async function tunnelRead() {
    if (tunnelNoneAt && Date.now() - tunnelNoneAt < MISSING_ROUTE_RETRY_MS) return {state: 'none'};
    const opt = {mode: 'same-origin', credentials: 'same-origin', cache: 'no-store', headers: {Accept: 'application/json'}};
    let rs;
    try { rs = await Promise.race([Promise.all(['printers', 'status'].map(w => fetchImpl(`${TUNNEL}/${w}`, opt))), slow()]); }
    catch { return {state: tunnelSeen ? 'down' : 'none'}; }
    const type = r => String(r?.headers?.get?.('Content-Type') || '');
    if (rs.some(r => r.status === 404 || /html/i.test(type(r)))) { tunnelNoneAt = Date.now(); tunnelSeen = false; return {state: 'none'}; }
    tunnelSeen = true;
    if (!rs.every(r => r.ok && /json/i.test(type(r)))) return {state: 'down'};
    try { const [p, s] = await Promise.all(rs.map(r => r.json())); return {state: 'ok', p, s}; }
    catch { return {state: 'down'}; }
  }
  // A request to the door (Tailscale) that gives up after ms (8 s by default) instead of waiting: Chrome holds a request
  // to a local-network address until the person answers its local-network question.
  function doorFetch(path, opt, ms = SLOW_MS) {
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    let t = 0;
    const late = new Promise((_, no) => { t = setTimeout(() => { ac?.abort(); no(Object.assign(new Error('no answer yet'), {slow: true})); }, ms); });
    return Promise.race([fetchImpl(`${link.base}/${path}`, ac ? {...opt, signal: ac.signal} : opt), late]).finally(() => clearTimeout(t));
  }
  // Chrome's Local Network Access (Chrome 142 and later; https://developer.chrome.com/blog/local-network-access): a public
  // https page asking a local-network address (the door's Tailscale name resolves to one) waits until the person answers
  // Chrome's "Look for and connect to any device on your local network" question. Pictures (<img>) wait the same way.
  // Seen in Anthony's Chrome 159 (coordinator, 21 Dec 2026, 4:35 AM): every request from the public app to the door stayed
  // pending, with the permission at 'prompt'. So while it is 'prompt' (or 'denied') the app doesn't ask the door by
  // itself; the camera screen shows an Allow button whose tap (link.allow) sends the first request.
  let perm = null, permAsked = false, tapped = false;
  async function lnaState() {
    if (!permAsked && perms?.query) {
      permAsked = true;
      for (const name of ['local-network-access', 'local-network']) {
        try { perm = await perms.query({name}); break; } catch { /* no such permission in this browser */ }
      }
      try { perm?.addEventListener?.('change', () => { link.access = String(perm.state || ''); last = ''; if (needs.size) check(); }); } catch { /* older browser */ }
    }
    return perm ? String(perm.state || '') : '';
  }
  const permIssue = () => link.access === 'prompt' || link.access === 'denied';   // what the browser itself says, nothing else
  const mustAsk = () => !tapped && permIssue();
  // The Allow button: one GET of the door's /health, started inside the tap (no-cors: it is only there for Chrome's question);
  // up to a minute for the person to answer. Then a new look.
  async function allow() {
    if (!link.base || link.asking) return false;
    const asked = doorFetch('health', {mode: 'no-cors', credentials: 'omit', cache: 'no-store'}, ASK_MS);
    link.asking = true; notify();
    let ok = false;
    try { await asked; ok = true; tapped = true; } catch { /* not allowed, or no answer */ }
    link.asking = false;
    link.access = await lnaState();
    while (busy) await new Promise(r => setTimeout(r, 100));
    last = ''; await check();
    return ok;
  }
  function notify() { for (const fn of subs) { try { fn(link); } catch (e) { console.error(e); } } }
  // The door itself at link.base (Tailscale), GETs only: {mode: 'live', p, s}, or {mode: 'images' | 'waiting' | 'off'} as in
  // link.mode above. It changes nothing on the link, so pictures and status stay where they are while it looks.
  async function doorRead() {
    if (mustAsk()) return {mode: 'waiting', ask: true};   // Chrome has to ask the person first: the Allow button does
    try {
      if (corsMissingAt && Date.now() - corsMissingAt < CORS_RETRY_MS) throw new Error('no cross-origin header yet');
      const [p, s] = await Promise.all([getJson('printers'), getJson('status')]);
      corsMissingAt = 0;
      return {mode: 'live', p, s};
    } catch (e) {
      // A slow answer is the network unless Chrome's question is open or was answered no (orchestrator 4, 21 Dec 2026: Gabe's
      // Chrome, permission saved as Allow, briefly showed "waiting for permission"): only 'prompt' or 'denied' says permission.
      if (e?.slow) return {mode: permIssue() ? 'waiting' : 'off'};
      // Reachable at all? A no-cors request succeeds (with an unreadable answer) whenever the door answers.
      try {
        await doorFetch('health', {mode: 'no-cors', credentials: 'omit', cache: 'no-store'});
        if (e instanceof TypeError) corsMissingAt = Date.now();   // the browser refused the JSON: no cross-origin header (an HTTP error retries sooner)
        return {mode: 'images'};
      }
      catch (e2) { return {mode: e2?.slow && permIssue() ? 'waiting' : 'off'}; }
    }
  }
  // Reads from the door from now on: its lists when live, else no status (pictures may still come from it).
  function useDoor(d, startedAt) {
    link.readBase = link.base;
    return d.mode === 'live' && !applyLists(d.p, d.s, startedAt) ? 'off' : d.mode;
  }
  // Connection indicator only, steadied (21 Dec 2026; orchestrator 4 relaying Anthony: the "connected / not connected" pill kept
  // flipping). While health is held, keep the camera route and show pictures only. Clear status on the first failed poll.
  // Before the first good look, failed looks show 'checking' (connecting…) until STEADY_MISSES
  // of them, unless Chrome's local-network question is the known reason ('waiting' then shows at once). A look that
  // wasn't sent because of that question (ask) isn't a failed look; the last good answer then holds for 60 s only.
  function steadyMode(mode, before, ask) {
    if (mode === 'live' || mode === 'images') { health.ok(); return mode; }
    if (!ask) health.miss();
    if (before && health.holding(ask)) { Object.assign(link, before); return 'images'; }
    if (!health.okAt && !ask && health.misses < STEADY_MISSES) return 'checking';
    return mode;
  }
  async function check() {
    if (busy) return; busy = true; clearTimeout(timer); timer = 0;
    try {
      await ready;
      if (link.base) link.access = await lnaState();
      const before = steady && (link.mode === 'live' || link.mode === 'images') ? {mode: link.mode, via: link.via, readBase: link.readBase} : null;
      const startedAt = now();
      let mode = 'off', t = {state: 'skipped'}, d = null;
      if (tailscaleFirst && link.base) d = await doorRead();   // members and employees: the door first
      if (d?.mode === 'live') mode = useDoor(d, startedAt);
      else {
        t = await tunnelRead();   // the app's own route: a quiet fallback for them, the first look for Gabe's app
        if (t.state === 'ok') { link.readBase = TUNNEL; mode = applyLists(t.p, t.s, startedAt) ? 'live' : 'off'; }
        else if (link.base) { d ||= await doorRead(); mode = useDoor(d, startedAt); }   // members/employees: the door's answer above; Gabe's app: the door second, as before
        else if (tailscaleFirst) link.readBase = TUNNEL;   // members without the door file: the route only
      }
      link.via = tunnelOnly || (tailscaleFirst && !link.base) || t.state === 'ok' || (t.state === 'down' && mode !== 'live' && mode !== 'images') ? 'tunnel' : 'tailscale';
      if (mode !== 'live') clearStatus();
      if (steady) mode = steadyMode(mode, before, !!d?.ask);
      link.mode = mode;
      const sig = mode + link.via + link.access + link.canStart + JSON.stringify([...link.status.values()]) + link.printers.map(p => p.name + p.site).join();
      if (sig !== last) { last = sig; notify(); }
    } catch {
      clearStatus();
      link.mode = 'off';
      last = '';
      notify();
    } finally {
      busy = false;
      if (needs.size) timer = setTimeout(check, link.mode === 'live' ? LIVE_MS : link.mode === 'checking' ? CHECK_MS : RETRY_MS);   // CHECK_MS: the first looks (steady)
    }
  }
  // Coming back to the app: look again right away.
  doc?.addEventListener?.('visibilitychange', () => { if (!doc.hidden) { expireStatus(); if (needs.size) check(); } });
  return link;
}

// ---- The connection as every screen shows it (21 Dec 2026, member-tailscale kit) --------------------------------------
// Orchestrator 4 relaying Anthony, 21 Dec 2026 (summary): the "connected / not connected" pill kept flipping, which is
// very annoying; make it stable and truthful. A steadied link (doorLink() above) holds its connection indicator while a door probe worked in the last 60 s, or fewer than 3 looks in a row have failed since the last good one. The
// pill (door-control.mjs, Gabe's app) and the camera tiles (door-cams.mjs, every app) both read connState(link) and
// CONN_WORDS, so they say the same thing.
export const STEADY_OK_MS = 60000, STEADY_MISSES = 3;
export function createSteady({now = () => Date.now(), okMs = STEADY_OK_MS, misses: most = STEADY_MISSES} = {}) {
  let okAt = 0, misses = 0;
  return {
    ok() { okAt = now(); misses = 0; },
    miss() { misses += 1; },
    // the last good answer still counts: it came in the last okMs, or (unless timeOnly) fewer than `most` looks have
    // failed since it
    holding: (timeOnly = false) => okAt > 0 && (now() - okAt <= okMs || (!timeOnly && misses < most)),
    get okAt() { return okAt; }, get misses() { return misses; },
  };
}
// 'connected' | 'connecting' | 'permission' (Chrome's local-network question isn't answered yet) | 'blocked' (Chrome was
// told no) | 'offline' (no answer from the door or the route).
export function connState(link) {
  const m = link?.mode;
  if (m === 'live' || m === 'images') return 'connected';
  // Permission words only when the browser itself says 'prompt' or 'denied' (orchestrator 4, 21 Dec 2026).
  if (m === 'waiting') return link.access === 'denied' ? (link.asking ? 'permission' : 'blocked') : link.access === 'prompt' ? 'permission' : 'connecting';
  if (m === 'off') return 'offline';
  return 'connecting';
}
// pill: Gabe's shop chip (HTML; .long is hidden on a phone). head: the camera list's status line. chip and tile: a camera tile.
export const CONN_WORDS = {
  connected: {pill: "Gabe's shop · connected", head: '', chip: 'Live', tile: ''},
  connecting: {pill: "Gabe's shop · connecting…", head: 'connecting…', chip: 'Connecting…', tile: 'Connecting…'},
  permission: {pill: "Waiting for Chrome's permission: tap Allow", head: 'waiting for permission', chip: 'Waiting', tile: 'Waiting for permission'},
  blocked: {pill: "Chrome blocked Gabe's shop<span class=\"long\">: tap for how to allow it</span>", head: 'blocked by Chrome', chip: 'Blocked', tile: 'Blocked by Chrome'},
  offline: {pill: "Gabe's shop · not connected, retrying…", head: 'offline, retrying…', chip: 'Offline', tile: 'Offline, retrying…'},
};

// Numeric Bambu codes are integers; an explicit hexadecimal report keeps that spelling.
export function printErrorCode(value, reported = []) {
  if (typeof value === 'string' && reported.some(alert => alert.code === value.toUpperCase())) return value.toUpperCase();
  const numeric = typeof value === 'number' ? value
    : typeof value === 'string' && /^[0-9]{1,10}$/.test(value) ? Number(value)
    : typeof value === 'string' && /^(?:0x[0-9a-f]{1,8}|[0-9a-f]{8})$/i.test(value) ? Number.parseInt(value, 16) : 0;
  return Number.isInteger(numeric) && numeric > 0 && numeric <= 0xffffffff
    ? numeric.toString(16).toUpperCase().padStart(8, '0') : '';
}

// A status row as kept: the fields above, with the hold reason cleaned.
export function statusRow(r) {
  const o = {...pick(r, KEEP_STATUS), ...liveTelemetry(r)};
  if (o.hold_reason !== undefined) o.hold_reason = scrubText(o.hold_reason);
  const alerts = Array.isArray(r?.reported_alerts) ? r.reported_alerts.slice(0, 16) : [];
  const codes = [...new Set(alerts.map(alert => alert?.code).filter(code => typeof code === 'string' && /^[0-9a-f]{8}$/i.test(code)).map(code => code.toUpperCase()))];
  if (codes.length) o.reported_alerts = codes.map(code => ({code}));
  if (o.subtask !== undefined) o.subtask = scrubText(o.subtask).slice(0, 80);
  return o;
}
// Takes out local network addresses, Windows paths and serial-like codes before anything is shown.
export function scrubText(text) {
  return String(text ?? '')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, 'a local address')
    .replace(/\b[0-9a-f]{2}(?::[0-9a-f]{2}){5}\b/gi, 'a device address')
    .replace(/\b[A-Za-z]:\\[^\s'"]*/g, m => 'a file on the shop computer' + (m.match(/[.,;:)]+$/)?.[0] || ''))
    .replace(/\b(?=[0-9A-Z]*\d)(?=[0-9A-Z]*[A-Z])[0-9A-Z]{14,16}\b/g, '[serial]')
    .replace(/\s+/g, ' ').trim();
}
// On hold: the door says no jobs go to this printer until a person clears it.
export const isHeld = row => !!row && (row.held === true || (row.held !== false && (!!row.hold_reason || row.hold_kind === 'no_sends')));
// The hold reason's first phrase, short enough for a tile ("Filament path blocked at the purge").
export function holdShort(row) {
  const t = scrubText(row?.hold_reason);
  if (!t) return 'a person needs to check it';
  let s = t.split(/: | \(|\. |; | - | = |, /)[0].trim().replace(/[.:;,]+$/, '');
  if (s.length > 56) s = s.slice(0, 55).replace(/\s+\S*$/, '') + '…';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
// The whole reason (cleaned), for "Why it's on hold".
export function holdFull(row) {
  const t = scrubText(row?.hold_reason);
  return t.length > 700 ? t.slice(0, 699).replace(/\s+\S*$/, '') + '…' : t;
}
// Plain words for a door status row (live mode only).
export function stateWords(row) {
  if (!row) return '';
  if (isHeld(row)) return `On hold: ${holdShort(row)}`;
  if (row.stale) return 'No recent status';
  const s = String(row.state || '').toUpperCase(), pct = Number.isFinite(row.percent) ? ` ${Math.round(row.percent)}%` : '';
  if (s === 'RUNNING' || s === 'PRINTING') return 'Printing' + pct;
  if (s === 'PAUSE' || s === 'PAUSED') return (row.fault ? 'Paused by an error' : 'Paused') + pct;   // the door marks a pause caused by a fault
  if (s === 'FINISH' || s === 'FINISHED' || s === 'COMPLETE') return 'Finished';
  if (s === 'FAILED' || s === 'ERROR' || row.fault) return 'Stopped with an error';
  if (s === 'IDLE' || s === 'STANDBY' || s === 'READY') return 'Idle';
  if (s === 'PREPARE' || s === 'SLICING') return 'Getting ready';
  return 'Status unknown';
}
// The same, short enough for a tile's chip or the Printers screen's one-line status.
export function stateShort(row) {
  if (!row) return '';
  if (isHeld(row)) return 'On hold';
  if (row.stale) return 'No status';
  const w = stateWords(row);
  return w === 'Stopped with an error' ? 'Error' : w === 'Status unknown' ? 'Unknown' : w.startsWith('Paused by an error') ? 'Paused: error' : w;
}
export function stateKind(row) {
  if (isHeld(row)) return 'held';
  if (!row || row.stale) return 'unknown';
  const s = String(row.state || '').toUpperCase();
  if (s === 'RUNNING' || s === 'PRINTING' || s === 'PREPARE') return 'busy';
  if (s === 'FAILED' || s === 'ERROR' || row.fault) return 'bad';
  if (s === 'PAUSE' || s === 'PAUSED') return 'paused';
  if (s === 'FINISH' || s === 'FINISHED' || s === 'COMPLETE') return 'done';
  if (s === 'IDLE' || s === 'STANDBY' || s === 'READY') return 'idle';
  return 'unknown';
}
export const MODEL_NAMES = {A1: 'Bambu A1', A2L: 'Bambu A2L', GIGA: 'Elegoo Giga', H2D: 'Bambu H2D', X1C: 'Bambu X1C', P1S: 'Bambu P1S'};
export const modelName = p => MODEL_NAMES[String(p?.family || '').toUpperCase()] || p?.model || p?.family || 'Printer';
export const siteWords = site => !site || /^sweatshop$/i.test(site) ? 'In the shop' : /^home$/i.test(site) ? "At Gabe's house" : `At ${site}`;
export const inShop = p => /^sweatshop$/i.test(p?.site || '');
// A printer that finished (door state FINISH) says this where its state shows: the touchscreen's label, the camera tile
// and the camera view (Codex on Gabe's computer, 21 Dec 2026, relayed by orchestrator 4). Text only.
export const FINISH_HINT = 'Finished: clear the bed before the next print';
export const isFinished = row => !!row && !row.stale && /^(FINISH|FINISHED|COMPLETE)$/i.test(String(row.state || ''));
