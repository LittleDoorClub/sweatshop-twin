// Printer cameras and printer status through the private tunnel "sweatshop-door" (21 Dec 2026, Claude printer-cams-slicing
// session, for orchestrator 3). Anthony, 21 Dec 2026 (his words, relayed by orchestrator 3): "We are going to definitely do
// the labels and cameras without TailScale." So phones read the printer pictures and status from this app's own address.
// Path: this Worker -> Workers VPC binding DOOR (service sweatshop-door-print) -> tunnel sweatshop-door -> the read-only
// gate on Gabe's door computer (127.0.0.1:9077) -> his printer door. The tunnel has no public hostname.
//
// GET and HEAD of four paths, nothing else:
//   /door/print/printers   /door/print/status   /door/print/health   /door/print/cam/<printer name>
// Any other path answers 404 and any other method 405. Nothing here starts, stops or queues a print: sending a print
// stays on Gabe's Tailscale door, as before.
// The JSON answers keep only the fields the app shows (the same lists as printer-cams/door-link.mjs), with local
// addresses, Windows paths and serial-like codes taken out of the hold reason.
// shopOnly (the employee app): printers whose site is "Sweatshop" (after SITE_FIXES) and nothing else, no can_start
// (Anthony, 21 Dec 2026, summary, relayed by orchestrator 3: employees see the printers at the shop, cameras and status).
// The same copy of this file sits in web-deploy/, web-deploy-gabe/ and web-deploy-employee/.

const UPSTREAM = 'http://127.0.0.1:9077/print/';
const ROUTE = /^\/door\/print\/(printers|status|health|cam\/([^/]{1,120}))$/;
const NAME = /^[A-Za-z0-9][A-Za-z0-9 ._()-]{0,39}$/;
const KEEP_PRINTER = ['name', 'family', 'model', 'site'];
const KEEP_STATUS = ['name', 'state', 'percent', 'stale', 'fault', 'warning', 'frame_at', 'held', 'hold_kind', 'hold_reason', 'hold_since', 'can_start'];
// Detailed job and physical settings readings are restricted to controller editions and logins.
const DETAIL_STATUS = ['subtask', 'print_error', 'age_s'];
const TELEMETRY_NUMBERS = ['nozzle_temper', 'nozzle_target_temper', 'bed_temper', 'bed_target_temper',
  'cooling_fan_speed', 'spd_mag', 'layer_num', 'total_layer_num', 'mc_remaining_time'];
// Where a printer really is when the door's own data says otherwise (Gabe, 20 Dec 2026, Cozy/2026-12-20_GABE-ANSWERS.md,
// relayed by orchestrator 3: Titan-4 is in the shop). Same as SITE_FIXES in b19/printer-door.mjs.
const SITE_FIXES = {'Titan-4': 'Sweatshop'};
const MAX_JSON = 1_000_000, MAX_PICTURE = 8_000_000, LIST_MS = 60_000;

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined && o[k] !== null).map(k => [k, o[k]]));
const fixSite = p => SITE_FIXES[p.name] ? {...p, site: SITE_FIXES[p.name]} : p;
const atShop = p => /^sweatshop$/i.test(String(p?.site || ''));
export function scrubText(text) {
  return String(text ?? '')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, 'a local address')
    .replace(/\b[0-9a-f]{2}(?::[0-9a-f]{2}){5}\b/gi, 'a device address')
    .replace(/\b[A-Za-z]:\\[^\s'"]*/g, m => 'a file on the shop computer' + (m.match(/[.,;:)]+$/)?.[0] || ''))
    .replace(/\b(?=[0-9A-Z]*\d)(?=[0-9A-Z]*[A-Z])[0-9A-Z]{14,16}\b/g, '[serial]')
    .replace(/\s+/g, ' ').trim().slice(0, 700);
}
const cleanText = v => typeof v === 'string' ? scrubText(v).slice(0, 80) : v;
export function printerRow(p) {
  const o = fixSite(pick(p, KEEP_PRINTER));
  for (const k of ['family', 'model', 'site']) if (o[k] !== undefined) o[k] = cleanText(o[k]);
  return o;
}
export function statusRow(r, {shopOnly = false, detail = false} = {}) {
  const o = pick(r, detail && !shopOnly ? [...KEEP_STATUS, ...DETAIL_STATUS] : KEEP_STATUS);
  if (r.age_s !== undefined && (!Number.isFinite(r.age_s) || r.age_s < 0 || r.age_s >= 75)) o.stale = true;
  if (typeof o.print_error === 'string' && !/^(?:[0-9]{1,10}|[0-9a-f]{8}|0x[0-9a-f]{1,8})$/i.test(o.print_error)) delete o.print_error;
  else if (o.print_error !== undefined && typeof o.print_error !== 'string' && !Number.isFinite(o.print_error)) delete o.print_error;
  if (!Number.isFinite(o.age_s)) delete o.age_s;
  if (o.hold_reason !== undefined) o.hold_reason = scrubText(o.hold_reason);
  for (const k of ['state', 'hold_kind', 'warning', 'fault', 'subtask']) if (typeof o[k] === 'string') o[k] = cleanText(o[k]);
  if (detail && !shopOnly && o.stale !== true && !/^STALE$/i.test(o.state ?? '')) {
    const alerts = Array.isArray(r.reported_alerts) ? r.reported_alerts.slice(0, 16) : [];
    o.reported_alerts = alerts.filter(alert => typeof alert?.code === 'string' && /^[0-9a-f]{8}$/i.test(alert.code))
      .map(alert => ({code: alert.code.toUpperCase()}));
    for (const key of TELEMETRY_NUMBERS) if (Number.isFinite(r[key])) o[key] = r[key];
    if (typeof r.light_on === 'boolean') o.light_on = r.light_on;
  }
  if (shopOnly) delete o.can_start;
  return o;
}

// The door's printer list, kept for a minute (the employee app's camera check needs the shop's names).
let listCache = null;
async function doorJson(env, what) {
  const answer = await env.DOOR.fetch(new Request(UPSTREAM + what, {method: 'GET', headers: {Accept: 'application/json'}}));
  if (!answer.ok) throw Object.assign(new Error('door ' + answer.status), {status: answer.status});
  const text = await answer.text();
  if (text.length > MAX_JSON) throw new Error('door answer too big');
  return JSON.parse(text);
}
async function printerList(env) {
  if (listCache && Date.now() - listCache.at < LIST_MS) return listCache.list;
  const j = await doorJson(env, 'printers');
  const list = (Array.isArray(j?.printers) ? j.printers : []).map(printerRow).filter(p => typeof p.name === 'string' && NAME.test(p.name));
  listCache = {at: Date.now(), list};
  return list;
}
export function resetDoorCache() { listCache = null; }

export async function doorRoute(request, env, url, {allowed = false, shopOnly = false, detail = false, protection = {}} = {}) {
  const head = request.method === 'HEAD';
  const json = (body, status = 200, extra = {}) => new Response(head ? null : JSON.stringify(body),
    {status, headers: {...protection, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra}});
  if (!['GET', 'HEAD'].includes(request.method)) return json({error: 'GET only'}, 405, {Allow: 'GET, HEAD'});
  const m = ROUTE.exec(url.pathname);
  if (!m) return json({error: 'Not found'}, 404);
  if (!allowed) return json({signin: true}, 401);
  if (!env.DOOR) return json({ok: false, door: 'not set up'}, 503);
  const what = m[1].startsWith('cam/') ? 'cam' : m[1];
  try {
    if (what === 'health') {
      const answer = await env.DOOR.fetch(new Request(UPSTREAM + 'health', {method: 'GET'}));
      return json({ok: answer.ok}, answer.ok ? 200 : 502);
    }
    if (what === 'printers') {
      const list = await printerList(env);
      return json({printers: shopOnly ? list.filter(atShop) : list});
    }
    if (what === 'status') {
      const [j, list] = await Promise.all([doorJson(env, 'status'), shopOnly ? printerList(env) : null]);
      const shop = list ? new Set(list.filter(atShop).map(p => p.name)) : null;
      const rows = (Array.isArray(j?.rows) ? j.rows : []).filter(r => typeof r?.name === 'string' && NAME.test(r.name) && (!shop || shop.has(r.name)))
        .map(r => statusRow(r, {shopOnly, detail}));
      const out = {rows};
      if (!shopOnly && typeof j?.can_start === 'boolean') out.can_start = j.can_start;
      return json(out);
    }
    // cam/<printer name>: a picture.
    let name;
    try { name = decodeURIComponent(m[2]); } catch { return json({error: 'Not found'}, 404); }
    if (!NAME.test(name)) return json({error: 'Not found'}, 404);
    if (shopOnly && !(await printerList(env)).some(p => p.name === name && atShop(p))) return json({error: 'Not found'}, 404);
    const answer = await env.DOOR.fetch(new Request(UPSTREAM + 'cam/' + encodeURIComponent(name), {method: head ? 'HEAD' : 'GET', headers: {Accept: 'image/*'}}));
    if (!answer.ok) return json({ok: false, camera: 'unavailable'}, answer.status === 404 ? 404 : 502);
    const type = answer.headers.get('Content-Type') || '';
    const size = Number(answer.headers.get('Content-Length') || 0);
    if (!/^image\/(jpeg|png|webp)\b/i.test(type) || size > MAX_PICTURE) return json({ok: false, camera: 'unavailable'}, 502);
    const headers = new Headers({...protection, 'Content-Type': type, 'Cache-Control': 'no-store'});
    if (size) headers.set('Content-Length', String(size));
    return new Response(head ? null : answer.body, {status: 200, headers});
  } catch {
    // The tunnel or the door computer isn't answering (or sent something unreadable).
    return json({ok: false, door: 'offline'}, 502);
  }
}
