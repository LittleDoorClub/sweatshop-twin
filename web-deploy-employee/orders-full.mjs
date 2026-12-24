// orders-full.mjs — real orders and shipping labels for all three apps (21 Dec 2026, Claude orders-labels session).
//
// Anthony, 21 Dec 2026 (relayed by orchestrator 3): "This is not about practice orders. This is about actual orders ...
// this is supposed to have the orders just as they are in Gabe's Vercel app but within this twin. (So that means it
// should work in my app Gabe is app and the employee is app.)" He also wants label buying to work.
//
// Routes (the host Worker checks sign-in or the PIN first and passes {authorized}; signed out -> 403):
//   GET  /api/orders          every open order + the last few weeks of the rest, from Gabe's order hub (GET /api/data)
//   POST /api/orders/rates    {order} -> "label already bought?" check + rates (hub POST /api/shippo-rates)
//   POST /api/orders/buy      {order, rateId, confirm: 'BUY'} -> buys the label (hub POST /api/shippo-buy)
//   POST /api/orders/label    {order} -> the existing label's file, to reprint instead of buying again (never buys;
//                             shared orders service only; label safety, 21 Dec 2026)
//
// Keys, by name only (set as Worker secrets; never in a file):
//   SHOP_HUB_READ_KEY   read key the hub accepts for its order data (sent as "x-hub-twin", plus the older "Authorization: Bearer ...")
//   SHOP_HUB_BUY_KEY    buy key the hub accepts for its rates and buy routes (sent as "x-hub-twin-buy" on those routes)
// Variables:
//   LABEL_BUY           'hub' = real labels through the hub (needs both keys); 'off' = no Buy button; anything else,
//                       or unset = simulated labels (rates and tracking are made up; nothing is bought, nothing sent).
//   SHOP_HUB_BASE       the hub's address (default Gabe's hub); a test copy of the hub can go here for testing.
//   HUB_WORKER_ID       optional worker_id sent with a buy (the hub's own field); default 'twin'.
//
// Double-buy guards: the buy reads the hub fresh (no cache) and stops if the order already has a label or tracking;
// one buy per order at a time in this Worker; the hub's own "label_already_bought" answer is passed on as such.
// Privacy: names and ship-to places reach only signed-in or PIN pages; this file writes no logs.
//
// Since 21 Dec 2026 (v2, "hub + backup", Anthony's pick relayed by orchestrator 3): when the Worker has the service
// binding ORDERS (the shared orders Worker sweatshop-orders), every /api/orders call is handed to it after the sign-in,
// PIN and same-site checks here. That Worker holds the keys, one shared order feed for all three apps, the label log
// and the backup (Shopify + Shippo directly when the hub does not answer). Without the binding this file talks to the
// hub itself, as above. Variable LABEL_BUY on each app still decides real ('hub'), practice (unset) or no buying ('off').

const HUB_DEFAULT = 'https://cozy-af-shop-hub.vercel.app';
const LEGS = ['shopify', 'etsy', 'tiktok', 'marketplace'];
const PHOTO_HOSTS = ['cdn.shopify.com', 'i.etsystatic.com'];
const READ_TTL_MS = 30_000;
const STALE_OK_MS = 10 * 60_000;
const DAYS_DEFAULT = 21;
const MAX_ORDERS = 400;

const baseHeaders = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: baseHeaders});
const clean = (v, n) => {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const REF_RE = /^#?[A-Za-z0-9][A-Za-z0-9-]{0,39}$/;
const bare = ref => String(ref ?? '').trim().replace(/^#/, '');
const keySet = obj => new Set(obj && typeof obj === 'object' ? Object.keys(obj).map(k => bare(k)) : []);
const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function hubBase(env = {}) {
  try {
    const u = new URL(String(env.SHOP_HUB_BASE || HUB_DEFAULT));
    return u.protocol === 'https:' && !u.username && !u.password ? u.origin : HUB_DEFAULT;
  } catch { return HUB_DEFAULT; }
}
export function buyMode(env = {}) {
  const want = String(env.LABEL_BUY || '').trim().toLowerCase();
  if (want === 'off') return 'off';
  if (want === 'hub' && env.SHOP_HUB_READ_KEY && env.SHOP_HUB_BUY_KEY) return 'hub';
  return 'simulate';
}
function safeUrl(raw, hosts = null) {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || u.username || u.password) return null;
    if (hosts && !hosts.includes(u.hostname)) return null;
    return u.href;
  } catch { return null; }
}
const photoUrl = raw => {
  const url = safeUrl(raw, PHOTO_HOSTS);
  if (!url) return null;
  const u = new URL(url);
  if (u.hostname === 'cdn.shopify.com') u.searchParams.set('width', '240');
  return u.href;
};
const normTitle = t => String(t ?? '').split('|')[0].toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Which hub "source" an order belongs to (same rule as the hub's own page: FB- = Marketplace, long digits = Etsy).
function sourceOf(leg, ref) {
  if (leg === 'marketplace' || /^FB-/i.test(ref)) return 'marketplace';
  if (leg === 'etsy' || /^\d{7,}$/.test(ref)) return 'etsy';
  if (leg === 'tiktok') return 'tiktok';
  return 'shopify';
}
function isOpen(leg, o) {
  if (o.history) return false;
  if (leg === 'shopify') return !o.closed && !o.canceled && o.to_ship === true;
  if (leg === 'etsy') return o.ful === 'UNFULFILLED' && !['CANCELLED', 'REFUNDED'].includes(o.fin);
  return o.ful === 'UNFULFILLED' && !['CANCELLED', 'REFUNDED', 'VOIDED'].includes(o.fin);
}

// The hub's /api/data in, the app's order list out. opts.money adds the order total (owner apps only).
export function fullOrders(data, {now = Date.now(), days = DAYS_DEFAULT, money = false} = {}) {
  const ops = data?.operator_state || {};
  const dead = keySet(ops.ORDER_DEAD), offApp = keySet(ops.SHIPPED_OFF_APP), liveLabels = keySet(ops.ORDER_LIVE_LABEL);
  const since = new Date(now - days * 86_400_000).toISOString().slice(0, 10);
  const photos = new Map();
  for (const leg of LEGS) for (const o of Array.isArray(data?.[leg]?.orders) ? data[leg].orders : [])
    for (const it of Array.isArray(o?.items) ? o.items : []) {
      const url = photoUrl(it?.img), t = normTitle(it?.title);
      if (url && t && !photos.has(t)) photos.set(t, url);
    }
  const seen = new Set(), out = [];
  for (const leg of LEGS) {
    for (const o of Array.isArray(data?.[leg]?.orders) ? data[leg].orders : []) {
      if (!o || typeof o !== 'object') continue;
      const name = String(o.name ?? '').trim();
      if (!REF_RE.test(name)) continue;
      const ref = bare(name);
      if (seen.has(`${leg}:${ref}`)) continue;
      seen.add(`${leg}:${ref}`);
      const source = sourceOf(leg, ref);
      const fin = String(o.fin ?? '').toUpperCase(), ful = String(o.ful ?? '').toUpperCase(), st = String(o.status ?? '');
      const refunded = fin === 'REFUNDED' || /fully refunded/i.test(st);
      const canceled = dead.has(ref) || o.canceled === true || refunded || ['CANCELLED', 'VOIDED'].includes(fin) ||
        ['CANCELED', 'CANCELLED'].includes(ful) || /^cancel/i.test(st);
      const trackingNumber = clean(o.tracking_number, 60);
      const tracking = trackingNumber ? {company: clean(o.tracking_company, 40), number: trackingNumber, url: safeUrl(o.tracking_url)} : null;
      const label = Boolean(tracking) || o.has_label === true || liveLabels.has(ref);
      const open = !canceled && !offApp.has(ref) && isOpen(leg, o);
      const date = isDay(o.date) ? o.date : null;
      if (!open && (!date || date < since)) continue;
      const tiktok = leg === 'tiktok' || o.tiktok === true;
      const status = canceled ? (refunded ? 'refunded' : 'canceled') : open ? (label ? 'label' : 'open')
        : o.move === 'delivered' ? 'delivered' : 'shipped';
      const items = (Array.isArray(o.items) ? o.items : []).slice(0, 30).map(it => {
        const variant = clean(it?.variant, 60);
        return {
          title: clean(String(it?.title ?? '').split('|')[0], 80) || 'Item',
          variant: /^default title$/i.test(variant) ? '' : variant,
          qty: Math.max(1, Math.min(999, Math.round(Number(it?.qty)) || 1)),
          photo: photoUrl(it?.img) || photos.get(normTitle(it?.title)) || null,
        };
      });
      const order = {
        num: source === 'marketplace' ? ref : `#${ref}`,
        ref,
        source,
        channel: source === 'etsy' ? 'Etsy' : source === 'marketplace' ? 'Marketplace' : tiktok ? 'TikTok' : 'Shopify',
        date,
        shipBy: open && isDay(o.ship_by) ? o.ship_by : null,
        open,
        status,
        label,
        tracking,
        shipTo: {name: clean(o.customer, 60), place: clean(o.addr, 140)},
        // TikTok makes its own labels; the hub never buys Shippo labels for those orders.
        buyable: open && !label && !tiktok,
        items,
      };
      if (money && o.total != null && Number.isFinite(Number(o.total))) order.total = Number(o.total).toFixed(2);
      out.push(order);
    }
  }
  out.sort((a, b) => (a.open !== b.open ? (a.open ? -1 : 1)
    : a.open ? (a.shipBy ?? '9999').localeCompare(b.shipBy ?? '9999') || a.num.localeCompare(b.num, 'en', {numeric: true})
      : (b.date ?? '').localeCompare(a.date ?? '')));
  const orders = out.slice(0, MAX_ORDERS);
  const staleChannels = (Array.isArray(data?.stale_legs) ? data.stale_legs : []).map(s => String(s).toLowerCase())
    .filter(s => LEGS.includes(s) || s === 'farah');
  return {ok: true, readAt: new Date(now).toISOString(), count: orders.filter(o => o.open).length, listed: orders.length,
    days, staleChannels, orders};
}

// --- talking to the hub -------------------------------------------------------------------------------------------
let cache = null;          // {at, data}
let inflightRead = null;
const buying = new Map();  // order ref -> time a buy started in this Worker
const simBought = new Map();

async function hubFetch(env, path, {method = 'GET', body = null, key = env.SHOP_HUB_READ_KEY} = {}) {
  const res = await fetch(`${hubBase(env)}${path}`, {
    method, redirect: 'manual', signal: AbortSignal.timeout(method === 'GET' ? 12_000 : 25_000),
    headers: {Accept: 'application/json', Authorization: `Bearer ${key}`,
      ...(env.SHOP_HUB_READ_KEY ? {'x-hub-twin': env.SHOP_HUB_READ_KEY} : {}),
      ...(env.SHOP_HUB_BUY_KEY && key === env.SHOP_HUB_BUY_KEY ? {'x-hub-twin-buy': env.SHOP_HUB_BUY_KEY} : {}),
      ...(body ? {'Content-Type': 'application/json'} : {})},
    body: body ? JSON.stringify(body) : undefined,
  });
  if ([401, 403].includes(res.status)) return {locked: true};
  const data = await res.json().catch(() => null);
  return {status: res.status, data};
}
async function readHub(env, {fresh = false} = {}) {
  if (!fresh && cache && Date.now() - cache.at < READ_TTL_MS) return {data: cache.data, at: cache.at};
  if (!fresh && inflightRead) return inflightRead;
  const p = (async () => {
    const r = await hubFetch(env, '/api/data');
    if (r.locked) return {locked: true};
    if (r.status !== 200 || !r.data || typeof r.data !== 'object') throw new Error('hub_unavailable');
    cache = {at: Date.now(), data: r.data};
    return {data: r.data, at: cache.at};
  })();
  if (!fresh) inflightRead = p.finally(() => { inflightRead = null; });
  return p;
}
async function readBody(request) {
  if (!(request.headers.get('content-type') || '').includes('application/json')) return null;
  const text = await request.text();
  if (text.length > 4000) return null;
  try { const b = JSON.parse(text); return b && typeof b === 'object' ? b : null; } catch { return null; }
}
const sameOrigin = request => {
  const origin = request.headers.get('Origin');
  return Boolean(origin) && origin === new URL(request.url).origin;
};
function findOrder(data, ref) {
  const list = fullOrders(data, {days: 400});
  return list.orders.find(o => o.ref === ref) || null;
}
const simRates = ref => {
  const tag = ref.replace(/[^A-Za-z0-9]/g, '').slice(-8);
  return [
    {id: `sim_ga_${tag}`, carrier: 'USPS', service: 'Ground Advantage', amount: '4.68', days: 3},
    {id: `sim_pm_${tag}`, carrier: 'USPS', service: 'Priority Mail', amount: '8.95', days: 2},
  ];
};

async function listRoute(request, env, opts) {
  if (!env.SHOP_HUB_READ_KEY) return json({ok: false, locked: true, error: 'The order hub key is not set on this app yet'});
  const days = Math.max(1, Math.min(400, Number(new URL(request.url).searchParams.get('days')) || DAYS_DEFAULT));
  try {
    const r = await readHub(env);
    if (r.locked) return json({ok: false, locked: true, error: 'The order hub did not accept this app\'s key'});
    return json({...fullOrders(r.data, {days, money: opts.money}), labelBuy: opts.canBuy ? buyMode(env) : 'off'});
  } catch {
    if (cache && Date.now() - cache.at < STALE_OK_MS) {
      return json({...fullOrders(cache.data, {days, money: opts.money, now: cache.at}), stale: true, labelBuy: opts.canBuy ? buyMode(env) : 'off'});
    }
    return json({ok: false, error: 'The order hub did not answer'}, 502);
  }
}

async function ratesRoute(request, env, opts) {
  const mode = opts.canBuy ? buyMode(env) : 'off';
  if (mode === 'off') return json({ok: false, error: 'Label buying is off in this app'}, 403);
  if (!sameOrigin(request)) return json({ok: false, error: 'Bad origin'}, 403);
  const body = await readBody(request);
  const ref = bare(body?.order);
  if (!REF_RE.test(ref)) return json({ok: false, error: 'Which order?'}, 400);
  if (!env.SHOP_HUB_READ_KEY) return json({ok: false, locked: true, error: 'The order hub key is not set on this app yet'}, 503);
  let fresh;
  try { fresh = await readHub(env, {fresh: true}); } catch { return json({ok: false, error: 'The order hub did not answer'}, 502); }
  if (fresh.locked) return json({ok: false, locked: true, error: 'The order hub did not accept this app\'s key'}, 503);
  const o = findOrder(fresh.data, ref);
  if (!o) return json({ok: false, error: 'That order is not in the hub'}, 404);
  const sim = mode === 'simulate' ? simBought.get(ref) : null;
  if (o.label || sim) return json({ok: false, alreadyBought: true, tracking: o.tracking || sim, order: o.num});
  if (!o.buyable) return json({ok: false, error: o.channel === 'TikTok' ? 'TikTok makes the label for this order' : 'This order is not open'}, 409);
  const base = {ok: true, mode, order: o.num, alreadyBought: false, shipTo: o.shipTo, pieces: o.items.reduce((n, it) => n + it.qty, 0)};
  if (mode === 'simulate') return json({...base, parcel: 'Simulated parcel (nothing is bought)', rates: simRates(ref)});
  let r;
  try { r = await hubFetch(env, '/api/shippo-rates', {method: 'POST', key: env.SHOP_HUB_BUY_KEY, body: {source: o.source, order: o.num, dir: 'out'}}); }
  catch { return json({ok: false, error: 'The order hub did not answer'}, 502); }
  if (r.locked) return json({ok: false, locked: true, error: 'The order hub did not accept this app\'s buy key'}, 503);
  const d = r.data || {};
  if (!d.ok || !Array.isArray(d.rates)) return json({ok: false, error: clean(d.error, 160) || 'No rates came back'}, 502);
  const rates = d.rates.map(x => ({
    id: clean(x?.rate_id ?? x?.id, 80), carrier: clean(x?.carrier ?? x?.provider, 30), service: clean(x?.service ?? x?.servicelevel?.name, 60),
    amount: Number.isFinite(Number(x?.amount)) ? Number(x.amount).toFixed(2) : null, days: Number.isFinite(Number(x?.estimated_days)) ? Number(x.estimated_days) : null,
  })).filter(x => /^[A-Za-z0-9_-]{1,80}$/.test(x.id) && x.amount).sort((a, b) => Number(a.amount) - Number(b.amount)).slice(0, 12);
  return json({...base, parcel: clean(d.parcel_line, 140), rates, paidRateId: clean(d.paid_rate_id, 80) || null});
}

async function buyRoute(request, env, opts) {
  const mode = opts.canBuy ? buyMode(env) : 'off';
  if (mode === 'off') return json({ok: false, error: 'Label buying is off in this app'}, 403);
  if (!sameOrigin(request)) return json({ok: false, error: 'Bad origin'}, 403);
  const body = await readBody(request);
  const ref = bare(body?.order), rateId = String(body?.rateId ?? '');
  if (!REF_RE.test(ref) || !/^[A-Za-z0-9_-]{1,80}$/.test(rateId) || body?.confirm !== 'BUY') {
    return json({ok: false, error: 'Missing order, rate or confirmation'}, 400);
  }
  if (!env.SHOP_HUB_READ_KEY) return json({ok: false, locked: true, error: 'The order hub key is not set on this app yet'}, 503);
  const started = buying.get(ref);
  if (started && Date.now() - started < 60_000) return json({ok: false, busy: true, error: 'A label for this order is already being bought'}, 409);
  buying.set(ref, Date.now());
  try {
    let fresh;
    try { fresh = await readHub(env, {fresh: true}); } catch { return json({ok: false, error: 'The order hub did not answer, so nothing was bought'}, 502); }
    if (fresh.locked) return json({ok: false, locked: true, error: 'The order hub did not accept this app\'s key'}, 503);
    const o = findOrder(fresh.data, ref);
    if (!o) return json({ok: false, error: 'That order is not in the hub'}, 404);
    if (o.label) return json({ok: false, alreadyBought: true, tracking: o.tracking, order: o.num}, 409);
    if (!o.buyable) return json({ok: false, error: 'This order is not open'}, 409);
    if (mode === 'simulate') {
      if (simBought.has(ref)) return json({ok: false, alreadyBought: true, tracking: simBought.get(ref), order: o.num}, 409);
      if (!rateId.startsWith('sim_')) return json({ok: false, error: 'Unknown rate'}, 400);
      const t = {company: 'USPS', number: `SIM-${ref.replace(/[^A-Za-z0-9]/g, '').slice(-6).padStart(6, '0')}`, url: null};
      simBought.set(ref, t);
      return json({ok: true, simulated: true, order: o.num, tracking: t, labelUrl: null});
    }
    let r;
    try {
      r = await hubFetch(env, '/api/shippo-buy', {method: 'POST', key: env.SHOP_HUB_BUY_KEY,
        body: {rate_id: rateId, order: o.num, source: o.source, dir: 'out', fresh: false, worker_id: clean(env.HUB_WORKER_ID, 40) || 'twin'}});
    } catch { return json({ok: false, unknown: true, error: 'The hub did not answer. Check the hub before trying again: the label may or may not be bought.'}, 502); }
    cache = null;
    if (r.locked) return json({ok: false, locked: true, error: 'The order hub did not accept this app\'s buy key'}, 503);
    const d = r.data || {};
    if (d.error === 'label_already_bought') {
      return json({ok: false, alreadyBought: true, order: o.num,
        tracking: {company: clean(d.carrier, 40), number: clean(d.tracking_number, 60), url: null}, labelUrl: safeUrl(d.label_url)}, 409);
    }
    if (!d.ok || !d.label_url) return json({ok: false, error: clean(d.error, 160) || 'The hub did not buy a label'}, 502);
    return json({ok: true, order: o.num, tracking: {company: clean(d.carrier, 40), number: clean(d.tracking_number, 60), url: null},
      labelUrl: safeUrl(d.label_url)});
  } finally { buying.delete(ref); }
}

// What the app asks the shared orders Worker for: 'real' labels, 'practice' labels, or 'off'.
export function labelMode(env = {}) {
  const want = String(env.LABEL_BUY || '').trim().toLowerCase();
  return want === 'off' ? 'off' : want === 'hub' || want === 'real' ? 'real' : 'practice';
}
const EDITIONS = ['anthony', 'gabe', 'employee'];

// Forward only the checked edition and server-verified Crew identity to the private Orders service.
async function forward(request, env, route, {money, canBuy, edition, actor}) {
  const u = new URL(request.url);
  const q = route === 'list' ? `?days=${encodeURIComponent(u.searchParams.get('days') || '')}` : '';
  let body;
  if (request.method === 'POST') {
    const b = await readBody(request);
    if (!b) return json({ok: false, error: 'Bad request'}, 400);
    body = JSON.stringify(b);
  }
  try {
    const res = await env.ORDERS.fetch(`https://orders.internal/${route}${q}`, {
      method: request.method === 'HEAD' ? 'GET' : request.method, body,
      headers: {'Content-Type': 'application/json', 'X-Twin-Edition': EDITIONS.includes(edition) ? edition : 'employee',
        'X-Twin-Actor': edition === 'employee' && actor ? encodeURIComponent(actor) : '',
        'X-Twin-Money': money ? '1' : '0', 'X-Twin-Labels': canBuy ? labelMode(env) : 'off'},
    });
    const text = await res.text();
    return new Response(request.method === 'HEAD' ? null : text, {status: res.status, headers: baseHeaders});
  } catch {
    return json({ok: false, error: 'The orders service did not answer'}, 502);
  }
}

// Returns null for paths this edition does not own.
export async function ordersRoute(request, env = {}, {authorized = false, money = false, canBuy = true, edition = 'employee', actor = ''} = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  const route = path === '/api/orders' ? 'list' : path === '/api/orders/rates' ? 'rates' : path === '/api/orders/buy' ? 'buy'
    : path === '/api/orders/label' ? 'label' : path === '/api/orders/printed' && edition === 'employee' ? 'printed' : path === '/api/orders/status' && money ? 'status' : null;
  if (!route) return null;
  const want = route === 'list' || route === 'status' ? ['GET', 'HEAD'] : ['POST'];
  if (!want.includes(request.method)) return new Response(`${want[0]} only`, {status: 405, headers: {...baseHeaders, Allow: want.join(', ')}});
  if (!authorized) return json({ok: false, signin: true, error: 'Sign-in required'}, 403);
  if (want[0] === 'POST' && !sameOrigin(request)) return json({ok: false, error: 'Bad origin'}, 403);
  if (env.ORDERS && typeof env.ORDERS.fetch === 'function') return forward(request, env, route, {money, canBuy, edition, actor});
  if (['status', 'label', 'printed'].includes(route)) return json({ok: false, error: 'This app is not linked to the shared orders service'}, 404);
  const opts = {money, canBuy};
  if (route === 'list') return listRoute(request, env, opts);
  if (route === 'rates') return ratesRoute(request, env, opts);
  return buyRoute(request, env, opts);
}
