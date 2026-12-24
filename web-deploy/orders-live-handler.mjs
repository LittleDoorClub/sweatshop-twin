// orders-live-handler.mjs — GET /api/orders: the shop's REAL open orders for the SWEATSHOP Orders tab.
// Built 19 Dec 2026 for Build 19. Anthony, 19 Dec 2026 (relayed): "this app should have that information. Like, all
// you got to do is share the same information." Same file in web-deploy/ (public practice twin) and web-deploy-gabe/.
//
// READ ONLY. One GET to the shop hub's /api/data (the same feed Ask Gabe's shop-summary.mjs reads). Never a POST,
// never any other hub route. Cached for 60 seconds in the Worker.
//
// Privacy (relayed from the owner's coordinating session, 19 Dec 2026): no customer names, addresses, emails, phone
// numbers, prices or tracking numbers leave the Worker. Each order sends ONLY: order number, channel (Etsy / Shopify /
// TikTok / Marketplace), item title and variant, quantity, ship-by date, label-on-file (true/false), product photo URL.
// Marketplace order names hold buyer names, so they are never read; those orders are "Marketplace order 1, 2, ...".
// Item titles are scrubbed of the order's own customer name (Etsy "Reserved for <name>" listings).
//
// The host Worker checks sign-in first and passes {authorized}. Signed out -> 403 {signin:true}.

const HUB = 'https://cozy-af-shop-hub.vercel.app';
const TTL_MS = 60_000;
const STALE_OK_MS = 10 * 60_000; // if the hub fails, the last good list may be served for up to 10 minutes, marked stale
const PHOTO_HOSTS = ['cdn.shopify.com', 'i.etsystatic.com'];
// Last resort, by product word (Gabe's own store photos; the same ones sample-orders.mjs uses).
const KNOWN_PHOTOS = [
  [/\bmagnet\b/i, 'https://cdn.shopify.com/s/files/1/0793/0898/0466/files/shopify-2.jpg?v=1796604222'],
  [/\bgraboid\b|\btremor/i, 'https://cdn.shopify.com/s/files/1/0793/0898/0466/files/il_1140xN.7161997113_1yq3.jpg?v=1794873416'],
];
const STOP = new Set(['the', 'a', 'an', 'and', 'for', 'of', 'with', 'in', 'to', 'on', 'only', 'free', 'gift', 'box', 'boxed',
  'little', 'extra', 'replacement', 'owed', 'piece', 'left', 'out', 'original', 'pack', 'default', 'title', 'finish']);

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers});

let cache = null;    // {at, value}  (only the cleaned list is ever cached, never the raw feed)
let inflight = null;
let hubLocked = false; // last hub read answered 401/403: the hub needs its read-only key (SHOP_HUB_READ_KEY)

const clean = (s, n) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Words of this order's customer name, so they can be cut out of item titles ("Reserved for <name> - ...").
function nameWords(o) {
  return String(o?.customer ?? '').split(/[^\p{L}\p{N}'’-]+/u).map(w => w.replace(/^['’-]+|['’-]+$/g, '')).filter(w => w.length >= 2);
}
function scrub(text, words) {
  let t = String(text ?? '');
  t = t.replace(/^\s*reserved\s+for\b[^|\-–—:]*[|\-–—:]\s*/i, '');            // "Reserved for Jane Doe - " prefix
  for (const w of words) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`, 'giu'), '');
  t = t.replace(/\S+@\S+\.\S+/g, '')                                            // any email
    .replace(/\+?\d[\d\s().-]{8,}\d/g, '')                                      // any phone-like number run
    .replace(/\s+([,.)])/g, '$1').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/^[\s|,:–—-]+|[\s|,:–—-]+$/g, '');
  return t;
}
// Etsy titles are long search titles ("Graboid Wall Art | Tremors Monster Wall Decor, ..."): show the part before "|".
const shortTitle = t => clean(String(t).split('|')[0], 70);
const norm = t => String(t ?? '').split('|')[0].toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = t => new Set(norm(t).split(' ').filter(w => w.length > 2 && !STOP.has(w)));

function photoUrl(raw) {
  if (typeof raw !== 'string') return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' || !PHOTO_HOSTS.includes(u.hostname) || u.username || u.password) return null;
    if (u.hostname === 'cdn.shopify.com') u.searchParams.set('width', '240'); // small copy from Shopify's own image CDN
    return u.href;
  } catch { return null; }
}

// Photo index from every item in the feed that carries a store photo (open and past orders alike).
function buildPhotoIndex(data) {
  const byId = new Map(), byTitleVariant = new Map(), byTitle = new Map(), all = [];
  for (const leg of ['shopify', 'etsy', 'marketplace']) {                        // Shopify first: Gabe's own store photos
    for (const o of Array.isArray(data?.[leg]?.orders) ? data[leg].orders : []) {
      for (const it of Array.isArray(o?.items) ? o.items : []) {
        const url = photoUrl(it?.img);
        if (!url) continue;
        const t = norm(it.title), v = norm(it.variant);
        for (const id of [it.lid && `l${it.lid}`, it.pid && `p${it.pid}`]) if (id && !byId.has(id)) byId.set(id, url);
        if (t && !byTitleVariant.has(`${t}|${v}`)) byTitleVariant.set(`${t}|${v}`, url);
        if (t && !byTitle.has(t)) { byTitle.set(t, url); all.push({w: words(it.title), url}); }
      }
    }
  }
  return {byId, byTitleVariant, byTitle, all};
}
function findPhoto(it, index) {
  const own = photoUrl(it?.img);
  if (own) return own;
  for (const id of [it?.lid && `l${it.lid}`, it?.pid && `p${it.pid}`]) if (id && index.byId.has(id)) return index.byId.get(id);
  const t = norm(it?.title), v = norm(it?.variant);
  if (index.byTitleVariant.has(`${t}|${v}`)) return index.byTitleVariant.get(`${t}|${v}`);
  if (index.byTitle.has(t)) return index.byTitle.get(t);
  const mine = words(it?.title);
  let best = null, bestScore = 0;
  for (const cand of index.all) {
    let shared = 0;
    for (const w of mine) if (cand.w.has(w)) shared += 1;
    const score = shared / Math.max(1, mine.size, cand.w.size); // most words must match, so a part never borrows its lamp's photo
    if (shared >= 2 && score > bestScore) { best = cand.url; bestScore = score; }
  }
  if (best && bestScore >= 0.6) return best;
  const known = KNOWN_PHOTOS.find(([re]) => re.test(String(it?.title ?? '')));
  return known ? photoUrl(known[1]) : null;
}

const keySet = obj => new Set(obj && typeof obj === 'object' ? Object.keys(obj).map(k => String(k).replace(/^#/, '').trim()) : []);
// Open = not shipped, cancelled or refunded, by each channel's own flags (same rules as Ask Gabe's shop-summary.mjs).
function isOpen(leg, o) {
  if (!o || typeof o !== 'object') return false;
  if (leg === 'etsy') return !o.history && o.ful === 'UNFULFILLED' && !['CANCELLED', 'REFUNDED'].includes(o.fin);
  if (leg === 'shopify') return !o.history && !o.closed && !o.canceled && o.to_ship === true;
  if (leg === 'marketplace') return !o.history && o.ful === 'UNFULFILLED';
  return false;
}

// The whole privacy filter: raw hub feed in, only the allowed fields out.
export function cleanOrders(data, now = Date.now()) {
  const ops = data?.operator_state || {};
  const dead = keySet(ops.ORDER_DEAD), shippedOffApp = keySet(ops.SHIPPED_OFF_APP), liveLabels = keySet(ops.ORDER_LIVE_LABEL);
  const index = buildPhotoIndex(data);
  const orders = [];
  let marketIndex = 0;
  for (const leg of ['etsy', 'shopify', 'marketplace']) {
    for (const o of Array.isArray(data?.[leg]?.orders) ? data[leg].orders : []) {
      if (!isOpen(leg, o)) continue;
      let num;
      if (leg === 'marketplace') num = `Marketplace order ${++marketIndex}`;   // the name field holds buyer names: never read
      else {
        const n = String(o.name ?? '').trim();
        if (!/^#?\d{1,14}$/.test(n)) continue;                                   // only plain order numbers leave the Worker
        num = n.startsWith('#') ? n : `#${n}`;
        if (dead.has(num.slice(1)) || shippedOffApp.has(num.slice(1))) continue;
      }
      const who = nameWords(o);
      const items = (Array.isArray(o.items) ? o.items : []).slice(0, 8).map(it => {
        const variant = clean(scrub(it?.variant, who), 50);
        return {
          title: shortTitle(scrub(it?.title, who)) || 'Item',
          variant: /^default title$/i.test(variant) ? '' : variant,
          qty: Math.max(1, Math.min(999, Math.round(Number(it?.qty)) || 1)),
          photo: findPhoto(it, index),
        };
      });
      // Label on file: the hub's live-label list, Shopify's label flag, or a tracking number being present (the number
      // itself is never sent).
      const label = leg === 'marketplace' ? Boolean(o.tracking_number)
        : liveLabels.has(num.slice(1)) || (leg === 'shopify' ? o.has_label === true : Boolean(o.tracking_number));
      orders.push({
        num,
        channel: leg === 'etsy' ? 'Etsy' : leg === 'marketplace' ? 'Marketplace' : o.tiktok === true ? 'TikTok' : 'Shopify',
        shipBy: typeof o.ship_by === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.ship_by) ? o.ship_by : null,
        label,
        items,
      });
    }
  }
  // Soonest ship-by first; orders with no date go last.
  orders.sort((a, b) => (a.shipBy ?? '9999').localeCompare(b.shipBy ?? '9999') || a.num.localeCompare(b.num, 'en', {numeric: true}));
  const staleChannels = (Array.isArray(data?.stale_legs) ? data.stale_legs : [])
    .map(s => String(s).toLowerCase()).filter(s => ['etsy', 'shopify', 'tiktok', 'marketplace', 'farah'].includes(s));
  return {ok: true, readAt: new Date(now).toISOString(), count: orders.length, staleChannels, orders};
}

// The hub's read-only key (19 Dec 2026: Maya said the hub's order data gets a gate tonight and the twin gets a read-only
// key). Read from the Worker secret SHOP_HUB_READ_KEY by name; sent as a Bearer token only when it is set.
export function hubHeaders(env = {}) {
  const h = {Accept: 'application/json'};
  if (env.SHOP_HUB_READ_KEY) h.Authorization = `Bearer ${env.SHOP_HUB_READ_KEY}`;
  return h;
}

async function readHub(fetchImpl, env) {
  hubLocked = false;
  // redirect 'manual': the read key is never carried to another address by a redirect (20 Dec 2026, as in shop-summary.mjs).
  const res = await fetchImpl(`${HUB}/api/data`, {method: 'GET', headers: hubHeaders(env), redirect: 'manual', signal: AbortSignal.timeout(9000)});
  hubLocked = res.status === 401 || res.status === 403;
  if (!res.ok) throw new Error(`hub status ${res.status}`);
  return res.json();
}

export async function getLiveOrders({now = Date.now(), fetchImpl = fetch, env = {}} = {}) {
  if (cache && now - cache.at < TTL_MS) return cache.value;
  if (!inflight) {
    inflight = (async () => {
      try {
        const value = cleanOrders(await readHub(fetchImpl, env), now);
        cache = {at: now, value};
        return value;
      } catch {
        if (cache && now - cache.at < STALE_OK_MS) return {...cache.value, stale: true};
        return null;
      } finally { inflight = null; }
    })();
  }
  return inflight;
}

export function clearOrdersCache() { cache = null; inflight = null; }

// Route. Returns null for any path that is not /api/orders (the host Worker then answers 404).
export async function ordersRoute(request, env, {authorized = false, fetchImpl, now} = {}) {
  const path = new URL(request.url).pathname;
  if (path !== '/api/orders' && path !== '/api/orders/') return null;
  if (!authorized) return json({signin: true, error: 'Sign in to see live orders'}, 403);
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('GET only', {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
  const value = await getLiveOrders({now, fetchImpl, env});
  // locked: the hub answered 401/403 (it needs its read-only key on this Worker), so the page says that instead of
  // "reconnecting". 200, not 503: a known, steady state, so the phone's console shows no failed request every minute.
  if (!value && hubLocked) return json({ok: false, locked: true, error: 'The shop hub needs its read-only key'});
  if (!value) return json({ok: false, reconnecting: true, error: 'Live orders reconnecting'}, 503);
  return request.method === 'HEAD' ? new Response(null, {status: 200, headers}) : json(value);
}
