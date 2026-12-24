// orders-core.mjs: the shared orders back end for all three SWEATSHOP apps (21 Dec 2026, Claude orders-labels session).
//
// Anthony picked "Hub + backup" (21 Dec 2026, ~12:30 AM, relayed by orchestrator 3):
//   main source = the twin's own login on Gabe's order hub (SHOP_HUB_READ_KEY for orders, SHOP_HUB_BUY_KEY for rates/buy);
//   backup, used only when the hub does not answer = Shopify directly (orders) and Shippo directly (rates and buy).
// Maya's correction (21 Dec 2026, ~12:35 AM, relayed): the twin uses its OWN Shopify custom-app login and its OWN Shippo
// token on the same accounts; it logs every label buy in the hub's record shape and syncs it back as soon as the hub
// answers; the hub wins any conflict. No Etsy direct and no TikTok.
//
// Runs inside one Durable Object (orders-service.mjs), so all three apps share one feed, one label log and one lock
// per order. Reached only through service bindings; the apps check sign-in, PIN and same-site before they forward.
//
// Keys and settings, by name only (Worker secrets or variables; never in a file):
//   SHOP_HUB_READ_KEY, SHOP_HUB_BUY_KEY   the twin's hub login                            SHOP_HUB_BASE  hub address
//     Hub headers (21 Dec 2026): the read key goes as x-hub-twin on every hub call, the buy key as x-hub-twin-buy on
//     rates, buy, label sync and label-ledger reads, and the older Authorization: Bearer stays. Gabe's hub package
//     (api/_gate.js, 21 Dec 2026) checks x-hub-twin against its HUB_TWIN_KEY, on GET /api/data only; x-hub-twin-buy is
//     the header orchestrator 5's Codex prompt adds (HUB_TWIN_BUY_KEY). A route that refuses a key answers 401/403:
//     the label-ledger read then counts as 'locked' (status hubLedger) and the order list carries on without it.
//   SHOP_HUB_KEEPER_PIN  optional keeper PIN for GET /api/label-ledger on production Dallas only
//   SHOPIFY_STORE                         the store's xxxx.myshopify.com address
//   SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET   the twin's own Shopify app (token swapped for a 24-hour one, cached)
//   SHOPIFY_ADMIN_TOKEN                   instead of the two above, if Gabe's store hands out a fixed app token
//   SHIPPO_TOKEN                          the twin's own Shippo token (shippo_test_... = test mode, nothing charged)
//   SHIPPO_FROM                           ship-from: a saved Shippo address ID, or the address as JSON
//   SHIPPO_PARCEL                         default box as JSON {length,width,height,distance_unit,weight,mass_unit}
//   SHOPIFY_WRITEBACK                     'off' = do not post tracking to Shopify after a backup buy (default: on)
//   SHOPIFY_NOTIFY_CUSTOMER               'on' = Shopify emails the customer the tracking (default: off)
//   HUB_SYNC_PATH                         optional: a hub route that takes backup labels as {rows:[row], from:'twin'}.
//                                         Unset (the default): nothing is posted to the hub; see confirmPending
//   SHOPIFY_BASE, SHIPPO_BASE             test copies only (mock stores); unset in real use
// Label safety (Whale, 21 Dec 2026, 12:07 AM email, relayed by orchestrator 4: "keep ONE shared record per parcel
// (store, order ID, label ID, tracking); reprint an existing label instead of buying again; block a Buy if that
// record is missing or conflicts"):
//   one record   log:<store>:<order> in this one Durable Object, in the hub's label-ledger row shape: source, order,
//                transaction (the Shippo label ID), tracking, carrier, plus the label file. It is written and read
//                back before any buy; a backup label reaches the hub through its Shopify tracking (confirmPending).
//   reprint      POST label {order}: the existing label's file from this record, the hub's ledger copy or Shippo.
//                GET only; it never buys, changes or refunds anything.
//   blocks       no buy when the hub shows no label but this record or the hub's ledger has one (unless Shippo shows
//                that label as refunded), when the backup has never had a copy of the hub's labels, or when the
//                record could not be saved.
// This file writes no logs and never returns a key.

import {fullOrders} from './orders-full.mjs';

const HUB_DEFAULT = 'https://cozy-af-shop-hub.vercel.app';
const SHIPPO_DEFAULT = 'https://api.goshippo.com';
const SHOPIFY_VERSION = '2026-10';
const READ_TTL = 30_000;               // one shared copy of the feed for 30 s
const HUB_STALE_OK = 10 * 60_000;      // a hub blip under 10 min shows the last hub copy, not the backup
const LEDGER_TTL = 5 * 60_000;         // re-read the hub's label ledger every 5 min while it answers
const RATES_TTL = 15 * 60_000;         // backup rates must be bought within 15 min
const HOLD_BACKUP = 15 * 60_000;       // an unfinished Shippo buy blocks that order up to 15 min (or until Shippo says)
const HOLD_HUB = 3 * 60_000;           // an unanswered hub buy blocks that order up to 3 min (the hub read decides)
const SYNC_RETRY = 2 * 60_000;
const GRACE = 10 * 60_000;            // while the hub answers, its own data decides 10 min after our record reached it
const KEEP_LOG = 60 * 86_400_000;
const REFUNDED = ['REFUNDED', 'REFUNDPENDING'];   // Shippo label states that mean the label can't be used
const DEFAULT_PARCEL = {length: '8', width: '6', height: '4', distance_unit: 'in', weight: '12', mass_unit: 'oz'};
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const PRINT_TICKET_TTL = 20 * 60_000;
const REF_RE = /^#?[A-Za-z0-9][A-Za-z0-9-]{0,39}$/;

const baseHeaders = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
const reply = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: baseHeaders});
const clean = (v, n) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const bare = ref => String(ref ?? '').trim().replace(/^#/, '');
const keyOf = o => `${o.source}:${o.ref}`;
const labelId = d => { const v = clean(d?.transaction_id ?? d?.transaction ?? d?.object_id ?? '', 64); return /^[A-Za-z0-9]{8,64}$/.test(v) ? v : ''; };
const money2 = v => (Number.isFinite(Number(v)) ? Number(v).toFixed(2) : null);
function httpsBase(raw, fallback) {
  try {
    const u = new URL(String(raw || fallback));
    return u.protocol === 'https:' && !u.username && !u.password ? `${u.origin}${u.pathname.replace(/\/+$/, '')}` : fallback;
  } catch { return fallback; }
}
function safeUrl(raw) {
  try { const u = new URL(String(raw)); return u.protocol === 'https:' && !u.username && !u.password ? u.href : null; } catch { return null; }
}
function parseJson(raw, fallback) { try { const v = JSON.parse(String(raw)); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; } }
// A word-bounded match of the order number, for finding the hub's own Shippo labels by their metadata. A wrong match
// only blocks a buy (the safe side).
const mentions = (text, ref) => new RegExp(`(^|[^A-Za-z0-9])#?${ref.replace(/[^A-Za-z0-9-]/g, '')}([^A-Za-z0-9]|$)`).test(String(text ?? ''));

class Fail extends Error { constructor(code, status) { super(code); this.code = code; this.status = status; } }

export class OrdersCore {
  constructor({env = {}, storage, fetchFn = (...a) => fetch(...a), now = () => Date.now()}) {
    Object.assign(this, {env, storage, fetchFn, now});
    this.mem = {hub: null, hubTry: 0, backup: null, ledgerAt: 0, inflightHub: null, inflightBackup: null};
    this.locks = new Map();    // order key -> time a buy started (one Durable Object, so this is the only copy)
    this.shopifyToken = null;
    this.hubWorkers = parseJson(env.HUB_WORKER_IDS, {});
    this.lastHubOk = 0; this.lastHubError = '';
  }

  // ---- what is set up -----------------------------------------------------------------------------------------------
  get hubBase() { return httpsBase(this.env.SHOP_HUB_BASE, HUB_DEFAULT); }
  get hubRead() { return Boolean(this.env.SHOP_HUB_READ_KEY); }
  get hubBuy() { return Boolean(this.env.SHOP_HUB_READ_KEY && this.env.SHOP_HUB_BUY_KEY); }
  get hubKeeperPin() {
    return this.hubBase === HUB_DEFAULT ? String(this.env.SHOP_HUB_KEEPER_PIN || '').trim() : '';
  }
  get syncPath() { const p = String(this.env.HUB_SYNC_PATH || ''); return /^\/[A-Za-z0-9/_-]{1,80}$/.test(p) ? p : ''; }
  get shopifyReady() {
    const e = this.env;
    return /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(String(e.SHOPIFY_STORE || '')) &&
      Boolean(e.SHOPIFY_ADMIN_TOKEN || (e.SHOPIFY_CLIENT_ID && e.SHOPIFY_CLIENT_SECRET));
  }
  get shippoReady() { return Boolean(this.env.SHIPPO_TOKEN && this.env.SHIPPO_FROM); }
  get shippoRead() { return Boolean(this.env.SHIPPO_TOKEN); }   // enough to look a label up (reprint, refund check)
  get shippoTest() { return String(this.env.SHIPPO_TOKEN || '').startsWith('shippo_test_'); }
  get backupBuy() { return this.shopifyReady && this.shippoReady; }
  get shopifyBase() { return httpsBase(this.env.SHOPIFY_BASE, `https://${String(this.env.SHOPIFY_STORE || '').toLowerCase()}`); }
  get shippoBase() { return httpsBase(this.env.SHIPPO_BASE, SHIPPO_DEFAULT); }
  get parcel() { return {...DEFAULT_PARCEL, ...parseJson(this.env.SHIPPO_PARCEL, {})}; }
  parcelLine() {
    const p = this.parcel, set = Boolean(this.env.SHIPPO_PARCEL);
    return `${p.length} × ${p.width} × ${p.height} ${p.distance_unit} · ${p.weight} ${p.mass_unit}${set ? '' : ' (default box)'}`;
  }

  // ---- the hub ------------------------------------------------------------------------------------------------------
  async hub(path, {method = 'GET', body = null, key = this.env.SHOP_HUB_READ_KEY, buy = false, timeout} = {}) {
    const readKey = this.env.SHOP_HUB_READ_KEY, buyKey = this.env.SHOP_HUB_BUY_KEY;
    const twin = {...(readKey ? {'x-hub-twin': readKey} : {}), ...(buyKey && (buy || key === buyKey) ? {'x-hub-twin-buy': buyKey} : {})};
    const ledgerPin = method === 'GET' && path === '/api/label-ledger' ? this.hubKeeperPin : '';
    const res = await this.fetchFn(`${this.hubBase}${path}`, {
      method, redirect: 'manual', signal: AbortSignal.timeout(timeout ?? (method === 'GET' ? 12_000 : 25_000)),
      headers: {Accept: 'application/json', Authorization: `Bearer ${key}`, ...twin,
        ...(ledgerPin ? {'x-hub-pin': ledgerPin} : {}), ...(body ? {'Content-Type': 'application/json'} : {})},
      body: body ? JSON.stringify(body) : undefined,
    });
    if ([401, 403].includes(res.status)) return {locked: true, status: res.status};
    return {status: res.status, data: await res.json().catch(() => null)};
  }
  // Throws 'hub_down' when the hub does not answer (or answers with a server error).
  async readHub({fresh = false, timeout} = {}) {
    const m = this.mem;
    if (!fresh && m.hub && !m.hubDirty && this.now() - m.hub.at < READ_TTL) return m.hub;
    if (!fresh && m.inflightHub) return m.inflightHub;
    const p = (async () => {
      let r;
      try { r = await this.hub('/api/data', {timeout}); } catch { this.lastHubError = 'no answer'; throw new Fail('hub_down', 502); }
      if (r.locked) return {locked: true};
      if (r.status !== 200 || !r.data || typeof r.data !== 'object') { this.lastHubError = `answered ${r.status}`; throw new Fail('hub_down', 502); }
      m.hub = {at: this.now(), data: r.data}; m.hubDirty = false;
      this.lastHubOk = m.hub.at; this.lastHubError = '';
      await this.learnFromHub(r.data);
      return m.hub;
    })();
    if (!fresh) m.inflightHub = p.finally(() => { m.inflightHub = null; });
    return p;
  }
  // Remembers every label the hub knows about, so the backup can refuse a second label while the hub is down.
  async learnFromHub(data) {
    const known = (await this.storage.get('known')) || {};
    let changed = Object.keys(known).length > 3000;
    if (changed) for (const k of Object.keys(known)) delete known[k];
    const seen = {};
    for (const o of fullOrders(data, {days: 400, now: this.now()}).orders) {
      if (!o.label) continue;
      const k = keyOf(o), t = o.tracking || {};
      if (t.number) seen[k] = t.number;
      if (!known[k] || known[k].number !== (t.number || '')) { known[k] = {number: t.number || '', company: t.company || '', url: t.url || null, from: 'hub'}; changed = true; }
    }
    if (this.now() - this.mem.ledgerAt > LEDGER_TTL) {
      this.mem.ledgerAt = this.now();
      try {
        const r = await this.hub('/api/label-ledger', {timeout: 8_000, buy: true});
        this.mem.ledgerState = r.locked ? 'locked' : r.status === 200 && Array.isArray(r.data?.rows) ? 'read' : `answered ${r.status}`;
        for (const row of Array.isArray(r.data?.rows) ? r.data.rows : []) {
          if (row?.dir && row.dir !== 'out') continue;
          const ref = bare(row?.order), src = String(row?.source || '').toLowerCase();
          if (!REF_RE.test(ref) || !['shopify', 'etsy', 'marketplace', 'tiktok'].includes(src) || !row.tracking) continue;
          const k = `${src}:${ref}`;
          if (!known[k]) { known[k] = {number: clean(row.tracking, 60), company: clean(row.carrier, 40), url: null, from: 'hub ledger', transaction: labelId(row)}; changed = true; }
          else if (!known[k].transaction && labelId(row) && clean(row.tracking, 60) === known[k].number) { known[k].transaction = labelId(row); changed = true; }
        }
      } catch { this.mem.ledgerState = 'no answer'; /* the ledger is extra; the order data above is enough */ }
    }
    if (changed) await this.storage.put('known', known);
    // When the twin last had a full copy of the hub's labels. Without one, the backup does not buy (see check).
    if (this.now() - (this.mem.knownAt || 0) > LEDGER_TTL) { this.mem.knownAt = this.now(); await this.storage.put('knownAt', this.now()); }
    await this.confirmPending(seen);
    if (this.syncPath && this.hubBuy && (await this.pending()).length) await this.wakeSoon(1_000);
  }

  // ---- Shopify (backup) ---------------------------------------------------------------------------------------------
  async shopifyAuth(force = false) {
    if (this.env.SHOPIFY_ADMIN_TOKEN) return this.env.SHOPIFY_ADMIN_TOKEN;
    if (!force) {
      if (!this.shopifyToken) this.shopifyToken = (await this.storage.get('shopifyToken')) || null;
      if (this.shopifyToken && this.shopifyToken.exp - this.now() > 5 * 60_000) return this.shopifyToken.token;
    }
    // Client credentials grant: the twin's own Dev Dashboard app, for a store in Gabe's own organization (24-hour token).
    const res = await this.fetchFn(`${this.shopifyBase}/admin/oauth/access_token`, {
      method: 'POST', signal: AbortSignal.timeout(10_000),
      headers: {'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json'},
      body: new URLSearchParams({grant_type: 'client_credentials', client_id: this.env.SHOPIFY_CLIENT_ID, client_secret: this.env.SHOPIFY_CLIENT_SECRET}),
    });
    const d = await res.json().catch(() => null);
    if (!res.ok || !d?.access_token) throw new Fail('shopify_login', 502);
    this.shopifyToken = {token: d.access_token, exp: this.now() + Math.max(60, Number(d.expires_in) || 3600) * 1000};
    await this.storage.put('shopifyToken', this.shopifyToken);
    return d.access_token;
  }
  async shopify(query, variables, retry = true) {
    const token = await this.shopifyAuth();
    const res = await this.fetchFn(`${this.shopifyBase}/admin/api/${SHOPIFY_VERSION}/graphql.json`, {
      method: 'POST', signal: AbortSignal.timeout(15_000),
      headers: {'Content-Type': 'application/json', Accept: 'application/json', 'X-Shopify-Access-Token': token},
      body: JSON.stringify({query, variables}),
    });
    if (res.status === 401 && retry && !this.env.SHOPIFY_ADMIN_TOKEN) { await this.shopifyAuth(true); return this.shopify(query, variables, false); }
    const d = await res.json().catch(() => null);
    if (!res.ok || !d || d.errors) throw new Fail('shopify_down', 502);
    return d.data;
  }
  async readShopify({fresh = false} = {}) {
    const m = this.mem;
    if (!fresh && m.backup && !m.backupDirty && this.now() - m.backup.at < READ_TTL) return m.backup;
    if (!fresh && m.inflightBackup) return m.inflightBackup;
    const p = (async () => {
      const since = new Date(this.now() - 21 * 86_400_000).toISOString().slice(0, 10);
      const nodes = [];
      let after = null;
      for (let page = 0; page < 3; page++) {
        const d = await this.shopify(Q_ORDERS, {q: `fulfillment_status:unshipped OR created_at:>='${since}'`, after});
        nodes.push(...(d?.orders?.nodes || []));
        if (!d?.orders?.pageInfo?.hasNextPage) break;
        after = d.orders.pageInfo.endCursor;
      }
      m.backup = {at: this.now(), data: {shopify: {orders: nodes.map(shopifyToHub)}}}; m.backupDirty = false;
      return m.backup;
    })();
    if (!fresh) m.inflightBackup = p.finally(() => { m.inflightBackup = null; });
    return p;
  }
  async shopifyOrder(ref) {
    const d = await this.shopify(Q_ORDER, {q: `name:${ref}`});
    return (d?.orders?.nodes || []).find(n => bare(n.name) === ref) || null;
  }

  // ---- Shippo (backup) ----------------------------------------------------------------------------------------------
  async shippo(path, {method = 'GET', body = null, timeout = 20_000} = {}) {
    const res = await this.fetchFn(`${this.shippoBase}${path}`, {
      method, signal: AbortSignal.timeout(timeout),
      headers: {Authorization: `ShippoToken ${this.env.SHIPPO_TOKEN}`, Accept: 'application/json', ...(body ? {'Content-Type': 'application/json'} : {})},
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await res.json().catch(() => null);
    if (res.status >= 500 || !d) throw new Fail('shippo_down', 502);
    return {status: res.status, data: d};
  }
  // The hub's own labels show up in Shippo too (same account). Finds a good label whose metadata names this order.
  async shippoLabelFor(o) {
    const since = new Date(this.now() - 45 * 86_400_000).toISOString().slice(0, 19);
    for (let page = 1; page <= 3; page++) {
      const r = await this.shippo(`/transactions/?results=100&page=${page}&object_created_gte=${since}`, {timeout: 12_000});
      const rows = Array.isArray(r.data?.results) ? r.data.results : [];
      const hit = rows.find(t => ['SUCCESS', 'QUEUED', 'WAITING'].includes(t?.status) && mentions(t.metadata, o.ref));
      if (hit) return {number: clean(hit.tracking_number, 60), company: clean(hit.rate?.provider, 40), url: safeUrl(hit.tracking_url_provider), transaction: clean(hit.object_id, 64)};
      if (!r.data?.next) break;
    }
    return null;
  }

  // ---- the label log (hub record shape) -----------------------------------------------------------------------------
  async entry(k) { return (await this.storage.get(`log:${k}`)) || null; }
  async putEntry(k, e) {
    const {state, actor, test, boughtAt} = e.twin;
    if (state === 'bought' && actor && !test) {
      await this.storage.put({
        [`log:${k}`]: e,
        [`label-credit:${e.id}`]: {key: k, actor, action: 'bought', tracking: e.tracking || null, at: boughtAt || e.twin.startedAt},
      });
    } else {
      await this.storage.put(`log:${k}`, e);
    }
  }

  async printTicket(o, actor, tracking) {
    if (!actor) return undefined;
    const id = crypto.randomUUID();
    await this.storage.put(`label-credit:${id}`, {
      key: keyOf(o), actor, tracking: tracking?.number || null, issuedAt: this.now(),
    });
    return id;
  }

  async confirmPrinted(body, {actor, labels}) {
    if (!actor || labels !== 'real') return reply({ok: false, error: 'Sign in to Cozy Crew to record a printed label'}, 403);
    const id = String(body?.printTicket || '');
    if (!/^[a-f0-9-]{36}$/.test(id)) return reply({ok: false, error: 'Open the label file in Cozy Crew first'}, 400);
    const key = `label-credit:${id}`;
    const confirmed = await this.storage.transaction(async txn => {
      const event = await txn.get(key);
      if (!event || event.actor !== actor) return false;
      if (event.action === 'printed') return true;
      if (this.now() - event.issuedAt > PRINT_TICKET_TTL) return false;
      await txn.put(key, {...event, action: 'printed', at: this.now()});
      return true;
    });
    return confirmed ? reply({ok: true}) : reply({ok: false, error: 'Open the label again to record the print'}, 409);
  }
  // Writes the parcel record and reads it back. false = it did not stick, and the caller does not buy.
  async saveRecord(k, e) {
    try { await this.putEntry(k, e); return (await this.entry(k))?.id === e.id; } catch { return false; }
  }
  // The hub's own label record (GET /api/label-ledger), read fresh: this order's outgoing labels with tracking.
  // null = it could not be read; the hub's own buy route still checks its ledger before it buys.
  async ledgerFor(o) {
    let r;
    try { r = await this.hub('/api/label-ledger', {timeout: 8_000, buy: true}); } catch { return null; }
    if (r.locked || r.status !== 200 || !Array.isArray(r.data?.rows)) return null;
    return r.data.rows.filter(row => row && (!row.dir || row.dir === 'out') && bare(row.order) === o.ref && row.tracking &&
      (!row.source || String(row.source).toLowerCase() === o.source))
      .map(row => ({company: clean(row.carrier, 40), number: clean(row.tracking, 60), url: null, transaction: labelId(row)}));
  }
  // Shippo's word on one label (GET only): true = refunded or being refunded, false = not, null = can't tell.
  async refunded(transaction) {
    if (!this.shippoRead || !transaction) return null;
    try {
      const r = await this.shippo(`/transactions/${encodeURIComponent(transaction)}`, {timeout: 10_000});
      return r.status === 200 && r.data?.status ? REFUNDED.includes(r.data.status) : null;
    } catch { return null; }
  }
  // Does our record stop a new label? Unfinished buys always do. With the hub answering, a finished one does until the hub
  // has had it for 10 min; after that the hub's own data decides (Maya, 21 Dec 2026, relayed: the hub wins any conflict).
  // With the hub down, every record does.
  blocks(e, hubMode) {
    if (!e?.twin || e.twin.state === 'refunded') return false;
    if (e.twin.state !== 'bought' || !hubMode || !e.twin.synced) return true;
    return this.now() - (e.twin.syncedAt || e.twin.startedAt || 0) < GRACE;
  }
  async prune() {
    if (this.now() - (this.mem.prunedAt || 0) < 6 * 3600_000) return;
    this.mem.prunedAt = this.now();
    for (const [k, e] of await this.storage.list({prefix: 'log:'})) {
      if (((e?.twin?.state === 'bought' && e.twin.synced) || e?.twin?.state === 'refunded') && this.now() - (e.twin.startedAt || 0) > KEEP_LOG) await this.storage.delete(k);
    }
    for (const [k, event] of await this.storage.list({prefix: 'label-credit:'})) {
      if (!event.action && this.now() - event.issuedAt > PRINT_TICKET_TTL + 3600_000) await this.storage.delete(k);
    }
    for (const [k, v] of await this.storage.list({prefix: 'rates:'})) if (this.now() - (v?.at || 0) > RATES_TTL) await this.storage.delete(k);
    for (const [k, v] of await this.storage.list({prefix: 'sim:'})) if (this.now() - (v?.at || 0) > 30 * 86_400_000) await this.storage.delete(k);
  }
  async pending() {
    const all = await this.storage.list({prefix: 'log:'});
    return [...all.entries()].filter(([, e]) => e?.twin?.state === 'bought' && !e.twin.synced).map(([k, e]) => [k.slice(4), e]);
  }
  record(o, extra) {
    return {
      id: `twin-${crypto.randomUUID()}`, at: new Date(this.now()).toISOString(), order: o.num, source: o.source, dir: 'out',
      carrier: '', tracking: '', transaction: '', label_cost: null,
      items: o.items.map(it => `${it.title}${it.variant ? ` (${it.variant})` : ''} x${it.qty}`).join('; ').slice(0, 400),
      relabel: false, settled: false, settled_at: '', settled_by: '', buyer_id: '', buyer_name: '', linked_to: null,
      total_paid: null, tax: null, platform_fees: null, earned: null, net_profit: null, paid_real: null,
      ...extra,
    };
  }
  async wakeSoon(ms) {
    const at = this.now() + ms, cur = await this.storage.getAlarm();
    if (!cur || cur > at) await this.storage.setAlarm(at);
  }
  // Backup labels and Gabe's hub. Maya, 21 Dec 2026 (relayed by orchestrator 5): "there is no sync job. The data
  // endpoint assembles fresh on every read. Shopify legs are pulled live ... If the twin wants Hub data it reads the
  // data endpoint". The hub's label-ledger POST is a keeper-PIN desk repair (api/label-ledger.js), and the twin holds
  // no PIN. So a backup label reaches the hub through Shopify: writeBack posts its tracking to the Shopify order, the
  // hub's /api/data pulls that order live, and the hub's own label check (labelGate in api/_shippo_parcel.js) sees a
  // fulfillment with tracking. confirmPending counts a backup label as reached when /api/data shows that order with
  // the same tracking, or with the hub's own different tracking (the hub wins). It only reads; nothing is sent to the
  // hub. Until then the twin's record keeps blocking a second label for that order.
  async confirmPending(seen) {
    let n = 0;
    for (const [k, e] of await this.pending()) {
      const num = seen[k], before = e.twin.syncError || '';
      if (num) { Object.assign(e.twin, {synced: true, syncedAt: this.now(), syncError: '', syncVia: 'hub data', ...(num !== e.tracking ? {hubWins: true} : {})}); n++; }
      else e.twin.syncError = e.twin.writeback === 'done' ? 'waiting for the hub to show the Shopify tracking'
        : `the hub can't see this label yet (Shopify tracking: ${e.twin.writeback || 'not posted'})`;
      if (num || e.twin.syncError !== before) await this.putEntry(k, e);
    }
    return n;
  }
  // With no HUB_SYNC_PATH: one fresh GET of /api/data (learnFromHub runs confirmPending), again in 2 min while a
  // label whose tracking reached Shopify is still waiting. With HUB_SYNC_PATH: posts each waiting label to that route
  // (2xx = synced; 409 = the hub already has its own record, the hub wins).
  async syncPending() {
    if (!this.syncPath) {
      if (this.hubRead && (await this.pending()).length) { try { await this.readHub({fresh: true}); } catch { /* hub down: next time */ } }
      const p = await this.pending();
      if (this.hubRead && p.some(([, e]) => e.twin.writeback === 'done')) await this.wakeSoon(SYNC_RETRY);
      return {sent: 0, left: p.length, via: 'hub data'};
    }
    if (!this.hubBuy) return {sent: 0, left: (await this.pending()).length};
    let sent = 0;
    const path = this.syncPath;
    for (const [k, e] of await this.pending()) {
      const {twin, ...rest} = e, row = {...rest, label_url: twin.labelUrl || null, made_by: 'twin-backup'};
      let r;
      try { r = await this.hub(path, {method: 'POST', key: this.env.SHOP_HUB_BUY_KEY, body: {rows: [row], from: 'twin'}, timeout: 12_000}); }
      catch { twin.syncError = 'hub did not answer'; await this.putEntry(k, e); break; }
      if (r.locked) twin.syncError = 'hub refused the buy key';
      else if (r.status >= 200 && r.status < 300 && r.data?.ok !== false) { twin.synced = true; twin.syncedAt = this.now(); twin.syncError = ''; sent++; }
      else if (r.status === 409) { twin.synced = true; twin.hubWins = true; twin.syncedAt = this.now(); twin.syncError = ''; sent++; }
      else twin.syncError = r.status === 404 || r.status === 405 ? 'the hub has no sync route yet' : `hub answered ${r.status}`;
      twin.syncTries = (twin.syncTries || 0) + 1;
      await this.putEntry(k, e);
    }
    const left = (await this.pending()).length;
    if (left) await this.wakeSoon(SYNC_RETRY);
    if (sent) this.mem.hubDirty = true;
    return {sent, left};
  }
  async onAlarm() { await this.syncPending(); await this.prune(); }

  // A buy that never finished. Returns 'bought' (with tracking), 'clear' (nothing was bought) or 'hold'.
  async settleUnfinished(k, e, o) {
    const age = this.now() - (e.twin.startedAt || 0);
    if (e.twin.via === 'hub') {
      if (o?.label) { await this.storage.delete(`log:${k}`); return {state: 'bought', tracking: o.tracking}; }
      if (age > HOLD_HUB) { await this.storage.delete(`log:${k}`); return {state: 'clear'}; }
      return {state: 'hold', until: (e.twin.startedAt || 0) + HOLD_HUB};
    }
    if (!this.shippoReady) return {state: 'hold', until: (e.twin.startedAt || 0) + HOLD_BACKUP};
    let t = null;
    try {
      if (e.transaction) {
        const r = await this.shippo(`/transactions/${encodeURIComponent(e.transaction)}`, {timeout: 10_000});
        if (r.data?.status === 'SUCCESS') t = r.data;
        else if (r.data?.status === 'ERROR') { await this.storage.delete(`log:${k}`); return {state: 'clear'}; }
      } else {
        const hit = await this.shippoLabelFor({ref: k.split(':')[1]});
        if (hit) t = {tracking_number: hit.number, tracking_url_provider: hit.url, object_id: hit.transaction, rate: {provider: hit.company}};
      }
    } catch { return {state: 'hold', until: (e.twin.startedAt || 0) + HOLD_BACKUP}; }
    if (t) {
      Object.assign(e, {tracking: clean(t.tracking_number, 60), transaction: clean(t.object_id, 64), carrier: e.carrier || clean(t.rate?.provider, 40)});
      Object.assign(e.twin, {state: 'bought', synced: false, trackingUrl: safeUrl(t.tracking_url_provider), labelUrl: safeUrl(t.label_url)});
      await this.putEntry(k, e);
      // Like a normal backup buy, the tracking goes on the Shopify order: that is how the hub sees this label.
      const [source, ref] = k.split(':');
      e.twin.writeback = await this.writeBack({source, ref}, e);
      await this.putEntry(k, e);
      await this.wakeSoon(1_000);
      return {state: 'bought', tracking: {company: e.carrier, number: e.tracking, url: e.twin.trackingUrl}};
    }
    if (age > HOLD_BACKUP) { await this.storage.delete(`log:${k}`); return {state: 'clear'}; }
    return {state: 'hold', until: (e.twin.startedAt || 0) + HOLD_BACKUP};
  }

  // ---- the feed -----------------------------------------------------------------------------------------------------
  // Where orders come from right now: {data, feed: 'hub'|'hub-stale'|'backup', at, banner?} or {locked}/{error}.
  async source({fresh = false} = {}) {
    if (this.hubRead) {
      try {
        const r = await this.readHub({fresh});
        if (r.locked) return {locked: true, error: 'The order hub did not accept this app\'s key'};
        return {data: r.data, at: r.at, feed: 'hub'};
      } catch {
        const m = this.mem.hub;
        if (!fresh && m && this.now() - m.at < HUB_STALE_OK) return {data: m.data, at: m.at, feed: 'hub-stale'};
        if (!this.shopifyReady) return {error: 'The order hub did not answer', status: 502};
        try {
          const b = await this.readShopify({fresh});
          return {data: b.data, at: b.at, feed: 'backup', banner: 'Hub is down, using backup (Shopify only)'};
        } catch { return {error: 'Neither the order hub nor Shopify answered', status: 502}; }
      }
    }
    if (this.shopifyReady) {
      try {
        const b = await this.readShopify({fresh});
        return {data: b.data, at: b.at, feed: 'backup', banner: 'Hub not connected yet, using backup (Shopify only)'};
      } catch { return {error: 'Shopify did not answer', status: 502}; }
    }
    return {locked: true, error: 'The order hub key is not set on this app yet'};
  }
  // Adds what the hub cannot know yet: labels bought by the twin and not synced, unfinished buys, and (when the hub is
  // down) every label the hub told us about before. Practice labels show only in the app that made them.
  async overlay(orders, feed, edition, labels) {
    const [all, sims, credits] = await Promise.all([
      this.storage.list({prefix: 'log:'}),
      labels === 'practice' ? this.storage.list({prefix: `sim:${edition}:`}) : new Map(),
      labels === 'real' ? this.storage.list({prefix: 'label-credit:'}) : new Map(),
    ]);
    const hubMode = feed === 'hub';
    const activity = new Map();
    const visible = new Set(orders.map(keyOf));
    for (const {key, action, actor, at} of credits.values()) {
      if (!action || !visible.has(key)) continue;
      if (!activity.has(key)) activity.set(key, []);
      activity.get(key).push({action, actor, at});
    }
    for (const rows of activity.values()) rows.sort((a, b) => b.at - a.at);
    const known = hubMode ? {} : ((await this.storage.get('known')) || {});
    return orders.map(order => {
      const k = keyOf(order);
      const o = activity.has(k) ? {...order, labelActivity: activity.get(k)} : order;
      const e = all.get(`log:${k}`) || null, sim = sims.get(`sim:${edition}:${k}`)?.tracking;
      const live = this.blocks(e, hubMode), unfinished = live && e.twin.state !== 'bought';
      // Our record has a label the hub does not show (past the 10-minute window): shown as a label with a warning, so
      // nobody buys a second one from the list. The sheet and the buy check stop it too (Whale, 21 Dec 2026, relayed).
      if (hubMode && !o.label && o.open && e?.twin?.state === 'bought' && !live) {
        return {...o, label: true, buyable: false, status: 'label',
          tracking: e.tracking ? {company: e.carrier, number: e.tracking, url: e.twin.trackingUrl || null} : null,
          labelNote: 'The hub does not show this label, but the twin\'s label record has it. Check the hub before buying another.'};
      }
      if (o.label && o.tracking?.number && e?.twin?.state === 'bought' && e.tracking && e.tracking !== o.tracking.number) {
        return {...o, labelNote: `Two labels are on record for this order (${o.tracking.number} and ${e.tracking}). Check Shippo: one may need a refund.`};
      }
      if (!live && !known[k] && !sim) return o;
      if (o.label && !unfinished) return o;
      const t = live && !unfinished ? {company: e.carrier, number: e.tracking, url: e.twin.trackingUrl || null}
        : known[k] ? {company: known[k].company, number: known[k].number, url: known[k].url} : sim || null;
      const out = {...o, label: true, buyable: false, status: o.open ? 'label' : o.status, tracking: o.tracking || (t?.number ? t : null)};
      if (unfinished) out.labelNote = 'A label buy did not finish. Check Shippo before buying again.';
      return out;
    });
  }
  async list({days, money, edition, labels}) {
    await this.prune();
    const s = await this.source();
    if (s.locked) return reply({ok: false, locked: true, error: s.error});
    if (s.error) return reply({ok: false, error: s.error}, s.status || 502);
    const list = fullOrders(s.data, {days, money: true, now: this.now()});
    let orders = await this.overlay(list.orders, s.feed, edition, labels);
    if (!money) orders = orders.map(({total, ...o}) => o);
    return reply({...list, orders, count: orders.filter(o => o.open).length, readAt: new Date(s.at).toISOString(),
      feed: s.feed, stale: s.feed === 'hub-stale', banner: s.banner || null,
      labelBuy: labels === 'real' ? 'hub' : labels === 'practice' ? 'simulate' : 'off'});
  }

  // ---- "label already bought?" --------------------------------------------------------------------------------------
  // Looks up the order fresh and runs every guard. Returns {o, via: 'hub'|'backup', bought?, hold?, error?}.
  async check(ref, {forBuy = false} = {}) {
    let via = 'hub', o = null, sh = null;
    if (this.hubRead) {
      try {
        const r = await this.readHub({fresh: true, timeout: forBuy ? 8_000 : 12_000});
        if (r.locked) return {error: 'The order hub did not accept this app\'s key', status: 503, locked: true};
        o = fullOrders(r.data, {days: 400, money: true, now: this.now()}).orders.find(x => x.ref === ref) || null;
        if (!o) return {error: 'That order is not in the hub', status: 404};
      } catch { via = 'backup'; }
    } else via = 'backup';
    if (via === 'backup') {
      if (!this.shopifyReady) return {error: 'The order hub did not answer', status: 502};
      try { sh = await this.shopifyOrder(ref); } catch { return {error: 'Neither the order hub nor Shopify answered', status: 502}; }
      if (!sh) {
        const kind = /^FB-/i.test(ref) ? 'Marketplace' : /^\d{7,}$/.test(ref) ? 'Etsy' : null;
        return {error: kind ? `The hub is down. The backup only has Shopify orders; this is a ${kind} order.` : 'That order is not in Shopify', status: 409};
      }
      o = fullOrders({shopify: {orders: [shopifyToHub(sh)]}}, {days: 400, money: true, now: this.now()}).orders[0] || null;
      if (!o) return {error: 'That order is not open', status: 409};
    }
    const k = keyOf(o), e = await this.entry(k);
    const onRecord = x => ({company: x.carrier, number: x.tracking, url: x.twin?.trackingUrl || null});
    if (o.label) {
      const other = e?.twin?.state === 'bought' && e.tracking && o.tracking?.number && e.tracking !== o.tracking.number ? e.tracking : '';
      return {o, via, bought: o.tracking || {},
        ...(other ? {note: `Two labels are on record for this order (${o.tracking.number} and ${other}). Check Shippo: one may need a refund.`} : {})};
    }
    if (e && e.twin.state !== 'refunded') {
      if (e.twin.state === 'bought') {
        if (this.blocks(e, via === 'hub')) return {o, via, bought: onRecord(e)};
        // Past the 10-minute window the hub decides what it shows, but a label in our record that the hub does not show
        // is a conflict: no buy, unless Shippo shows that label as refunded (Whale, 21 Dec 2026, relayed).
        const gone = await this.refunded(e.transaction);
        if (gone) { e.twin.state = 'refunded'; e.twin.refundSeenAt = this.now(); await this.putEntry(k, e); }
        else return {o, via, onRecord: onRecord(e),
          conflict: `The twin's label record has a label for this order${e.tracking ? ` (${e.tracking})` : ''} that the hub does not show. Check the hub or Shippo before buying another`};
      } else {
        const s = await this.settleUnfinished(k, e, via === 'hub' ? o : null);
        if (s.state === 'bought') return {o, via, bought: s.tracking || {}};
        if (s.state === 'hold') return {o, via, hold: true, until: s.until};
      }
    }
    if (via === 'hub') {
      const rows = await this.ledgerFor(o);
      if (!rows) return {o, via, error: 'The hub label ledger could not be checked', status: 503};
      for (const row of rows) {
        if (await this.refunded(row.transaction)) continue;
        return {o, via, onRecord: {company: row.company, number: row.number, url: null},
          conflict: `The hub's label ledger has a label for this order (${row.number}) but the order shows none. Check the hub before buying another`};
      }
    }
    if (via === 'backup') {
      const knownAll = await this.storage.get('known');
      if (!knownAll && !(await this.storage.get('knownAt'))) {
        return {o, via, status: 503, error: 'The twin has no copy of the hub\'s label record yet (the hub has not answered since this was set up), so a backup label could be a second one. Buy it in the hub'};
      }
      const known = (knownAll || {})[k];
      if (known) return {o, via, bought: {company: known.company, number: known.number, url: known.url}};
      if (!this.shippoReady) return {o, via, error: 'The hub is down and the backup Shippo token is not set', status: 503};
      let hit;
      try { hit = await this.shippoLabelFor(o); } catch { return {o, via, error: 'The hub is down and Shippo did not answer, so the label check could not finish', status: 502}; }
      if (hit) return {o, via, bought: hit};
    }
    if (!o.buyable) return {o, via, error: o.channel === 'TikTok' ? 'TikTok makes the label for this order' : 'This order is not open', status: 409};
    return {o, via, sh};
  }

  // ---- rates and buy ------------------------------------------------------------------------------------------------
  async rates(body, {edition, labels}) {
    if (labels === 'off') return reply({ok: false, error: 'Label buying is off in this app'}, 403);
    const ref = bare(body?.order);
    if (!REF_RE.test(ref)) return reply({ok: false, error: 'Which order?'}, 400);
    if (labels === 'practice') return this.practiceRates(ref, edition);
    if (!this.hubBuy && !this.backupBuy) return reply({ok: false, locked: true, error: 'The label keys are not set on this app yet'}, 503);
    const c = await this.check(ref);
    if (c.error) return reply({ok: false, locked: c.locked || undefined, error: c.error}, c.status);
    const base = {order: c.o.num, shipTo: c.o.shipTo, pieces: c.o.items.reduce((n, it) => n + it.qty, 0), via: c.via, test: c.via === 'backup' && this.shippoTest,
      checkedWith: c.via === 'hub' ? 'the hub' : 'Shopify, Shippo and the twin\'s label log'};
    if (c.bought) return reply({ok: false, alreadyBought: true, tracking: c.bought, note: c.note || undefined, ...base});
    if (c.conflict) return reply({ok: false, conflict: true, error: `${c.conflict}.`, onRecord: c.onRecord, ...base}, 409);
    if (c.hold) return reply({ok: false, hold: true, error: `A label buy for this order did not finish. Check ${c.via === 'hub' ? 'the hub' : 'Shippo'}; it can be tried again after ${new Date(c.until).toISOString().slice(11, 16)} UTC.`, ...base}, 409);
    if (c.via === 'hub') {
      if (!this.hubBuy) return reply({ok: false, locked: true, error: 'The hub buy key is not set on this app yet'}, 503);
      let r;
      try { r = await this.hub('/api/shippo-rates', {method: 'POST', key: this.env.SHOP_HUB_BUY_KEY, body: {source: c.o.source, order: c.o.num, dir: 'out'}}); }
      catch { return reply({ok: false, error: 'The order hub did not answer'}, 502); }
      if (r.locked) return reply({ok: false, locked: true, error: 'The order hub did not accept this app\'s buy key'}, 503);
      const d = r.data || {};
      if (!d.ok || !Array.isArray(d.rates)) return reply({ok: false, error: clean(d.error, 160) || 'No rates came back'}, 502);
      const rates = d.rates.map(x => ({id: clean(x?.rate_id ?? x?.id, 80), carrier: clean(x?.carrier ?? x?.provider, 30),
        service: clean(x?.service ?? x?.servicelevel?.name, 60), amount: money2(x?.amount), days: Number.isFinite(Number(x?.estimated_days)) ? Number(x.estimated_days) : null}))
        .filter(x => ID_RE.test(x.id) && x.amount).sort((a, b) => Number(a.amount) - Number(b.amount)).slice(0, 12);
      return reply({ok: true, mode: 'hub', alreadyBought: false, ...base, parcel: clean(d.parcel_line, 140), rates});
    }
    if (!this.shippoReady) return reply({ok: false, error: 'The hub is down and the backup Shippo token is not set'}, 503);
    const a = c.sh?.shippingAddress;
    if (!a?.address1 || !a.city || !a.zip) return reply({ok: false, error: 'Shopify has no full ship-to address for this order', ...base}, 409);
    const from = String(this.env.SHIPPO_FROM).trim().startsWith('{') ? parseJson(this.env.SHIPPO_FROM, null) : String(this.env.SHIPPO_FROM).trim();
    if (!from) return reply({ok: false, error: 'The ship-from address is not set up'}, 503);
    let r;
    try {
      r = await this.shippo('/shipments/', {method: 'POST', body: {
        address_from: from,
        address_to: {name: a.name || '', street1: a.address1, street2: a.address2 || '', city: a.city, state: a.provinceCode || '', zip: a.zip, country: a.countryCodeV2 || 'US', phone: a.phone || ''},
        parcels: [this.parcel], async: false, metadata: `twin order ${c.o.source} ${c.o.num}`}});
    } catch { return reply({ok: false, error: 'Shippo did not answer', ...base}, 502); }
    const rates = (Array.isArray(r.data?.rates) ? r.data.rates : []).map(x => ({id: clean(x?.object_id, 80), carrier: clean(x?.provider, 30),
      service: clean(x?.servicelevel?.name, 60), amount: money2(x?.amount), days: Number.isFinite(Number(x?.estimated_days)) ? Number(x.estimated_days) : null}))
      .filter(x => ID_RE.test(x.id) && x.amount).sort((x, y) => Number(x.amount) - Number(y.amount)).slice(0, 12);
    if (!rates.length) return reply({ok: false, error: clean(r.data?.messages?.[0]?.text, 160) || 'Shippo sent no rates for this address', ...base}, 502);
    // Kept in storage, so the buy still finds them if this Durable Object restarts while the sheet is open.
    await this.storage.put(`rates:${keyOf(c.o)}`, {at: this.now(), rates});
    return reply({ok: true, mode: 'hub', alreadyBought: false, ...base, parcel: this.parcelLine(), rates});
  }

  async buy(body, {edition, labels, actor}) {
    if (labels === 'off') return reply({ok: false, error: 'Label buying is off in this app'}, 403);
    const ref = bare(body?.order), rateId = String(body?.rateId ?? '');
    if (!REF_RE.test(ref) || !ID_RE.test(rateId) || body?.confirm !== 'BUY') return reply({ok: false, error: 'Missing order, rate or confirmation'}, 400);
    if (labels === 'practice') return this.practiceBuy(ref, rateId, edition);
    if (!this.hubBuy && !this.backupBuy) return reply({ok: false, locked: true, error: 'The label keys are not set on this app yet'}, 503);
    const lockKey = ref;
    const started = this.locks.get(lockKey);
    if (started && this.now() - started < 120_000) return reply({ok: false, busy: true, error: 'A label for this order is already being bought'}, 409);
    this.locks.set(lockKey, this.now());
    try {
      const c = await this.check(ref, {forBuy: true});
      if (c.error) return reply({ok: false, locked: c.locked || undefined, error: `${c.error}. Nothing was bought.`}, c.status);
      if (c.bought) return reply({ok: false, alreadyBought: true, tracking: c.bought, note: c.note || undefined, order: c.o.num}, 409);
      if (c.conflict) return reply({ok: false, conflict: true, error: `${c.conflict}. Nothing was bought.`, onRecord: c.onRecord, order: c.o.num}, 409);
      if (c.hold) return reply({ok: false, hold: true, error: 'A label buy for this order did not finish. Nothing new was bought.', order: c.o.num}, 409);
      const k = keyOf(c.o), saved = await this.storage.get(`rates:${k}`);
      const backupRate = saved && this.now() - saved.at < RATES_TTL ? saved.rates.find(x => x.id === rateId) || null : null;
      if (c.via === 'hub' && backupRate) return reply({ok: false, refresh: true, error: 'The hub is answering again. Close this and open the order again to buy through the hub. Nothing was bought.'}, 409);
      if (c.via === 'backup' && !backupRate) return reply({ok: false, refresh: true, error: 'These rates are no longer current. Close this and open the order again. Nothing was bought.'}, 409);
      return await (c.via === 'hub' ? this.buyHub(c.o, k, rateId, edition, actor) : this.buyBackup(c.o, k, backupRate, actor));
    } finally { this.locks.delete(lockKey); }
  }

  async buyHub(o, k, rateId, edition, actor) {
    if (!this.hubBuy) return reply({ok: false, locked: true, error: 'The hub buy key is not set on this app yet'}, 503);
    // The parcel record goes in first and is read back; if it did not stick, nothing is bought.
    if (!(await this.saveRecord(k, this.record(o, {twin: {state: 'buying', via: 'hub', edition, actor, startedAt: this.now(), synced: true}})))) {
      return reply({ok: false, error: 'The parcel record could not be saved, so nothing was bought. Try again in a minute.'}, 503);
    }
    const rosterKey = edition === 'employee' && actor ? `crew:${actor}` : edition;
    const mapped = Object.hasOwn(this.hubWorkers, rosterKey) ? this.hubWorkers[rosterKey] : '';
    const workerId = typeof mapped === 'string' && ID_RE.test(mapped) ? mapped : `twin-${edition}`;
    let r;
    try {
      r = await this.hub('/api/shippo-buy', {method: 'POST', key: this.env.SHOP_HUB_BUY_KEY,
        body: {rate_id: rateId, order: o.num, source: o.source, dir: 'out', fresh: false, worker_id: workerId}});
    } catch {
      return reply({ok: false, unknown: true, error: 'The hub did not answer. Check the hub before trying again: the label may or may not be bought.'}, 502);
    }
    this.mem.hubDirty = true;
    const d = r.data || {};
    if (r.locked || ['label_already_bought', 'worker_required'].includes(d.error)) await this.storage.delete(`log:${k}`);
    if (d.error === 'worker_required') return reply({ok: false, error: 'Dallas requires a matching worker in its shipping roster.'}, 409);
    if (!r.locked && d.error !== 'label_already_bought' && !(d.ok && d.label_url)) {
      return reply({ok: false, unknown: true, error: 'The hub did not confirm the label. Check the hub before trying again.'}, 502);
    }
    if (r.locked) return reply({ok: false, locked: true, error: 'The order hub did not accept this app\'s buy key'}, 503);
    if (d.error === 'label_already_bought') {
      return reply({ok: false, alreadyBought: true, order: o.num, tracking: {company: clean(d.carrier, 40), number: clean(d.tracking_number, 60), url: null}, labelUrl: safeUrl(d.label_url)}, 409);
    }
    const tracking = {company: clean(d.carrier, 40), number: clean(d.tracking_number, 60), url: null};
    // The hub made this label and has its own record. Ours blocks a second buy for 10 minutes, then stays as the twin's
    // copy (label ID, tracking, label file) for reprints and the conflict check.
    await this.putEntry(k, this.record(o, {carrier: tracking.company, tracking: tracking.number, transaction: labelId(d),
      twin: {state: 'bought', via: 'hub', edition, actor, startedAt: this.now(), synced: true, labelUrl: safeUrl(d.label_url)}}));
    const labelUrl = safeUrl(d.label_url);
    return reply({ok: true, via: 'hub', order: o.num, tracking, labelUrl,
      printTicket: labelUrl ? await this.printTicket(o, actor, tracking) : undefined});
  }

  async buyBackup(o, k, rate, actor) {
    // Written before the buy, so a buy that never answers still blocks a second one.
    const e = this.record(o, {carrier: rate.carrier, label_cost: Number(rate.amount),
      twin: {state: 'buying', via: 'backup', actor, startedAt: this.now(), synced: false, test: this.shippoTest, rateId: rate.id}});
    if (!(await this.saveRecord(k, e))) return reply({ok: false, error: 'The parcel record could not be saved, so nothing was bought. Try again in a minute.'}, 503);
    let r;
    try {
      r = await this.shippo('/transactions/', {method: 'POST', timeout: 30_000,
        body: {rate: rate.id, label_file_type: 'PDF_4x6', async: false, metadata: `twin order ${o.source} ${o.num}`}});
    } catch {
      e.twin.state = 'unfinished'; await this.putEntry(k, e);
      return reply({ok: false, unknown: true, error: 'Shippo did not answer. Check Shippo before trying again: the label may or may not be bought.'}, 502);
    }
    let t = r.data || {};
    for (let i = 0; i < 3 && ['QUEUED', 'WAITING'].includes(t.status) && t.object_id; i++) {
      await new Promise(res => setTimeout(res, 1_500));
      try { t = (await this.shippo(`/transactions/${encodeURIComponent(t.object_id)}`, {timeout: 8_000})).data || t; } catch { break; }
    }
    if (t.status !== 'SUCCESS') {
      if (t.status === 'ERROR' || r.status >= 400) {
        await this.storage.delete(`log:${k}`);
        return reply({ok: false, error: clean(t.messages?.[0]?.text, 160) || 'Shippo did not make the label. Nothing was bought.'}, 502);
      }
      Object.assign(e, {transaction: clean(t.object_id, 64)}); e.twin.state = 'unfinished'; await this.putEntry(k, e);
      return reply({ok: false, unknown: true, error: 'Shippo is still making the label. Check Shippo before trying again.'}, 502);
    }
    Object.assign(e, {tracking: clean(t.tracking_number, 60), transaction: clean(t.object_id, 64)});
    Object.assign(e.twin, {state: 'bought', trackingUrl: safeUrl(t.tracking_url_provider), labelUrl: safeUrl(t.label_url), boughtAt: this.now()});
    await this.putEntry(k, e);
    await this.storage.delete(`rates:${k}`);
    e.twin.writeback = await this.writeBack(o, e);
    await this.putEntry(k, e);
    await this.wakeSoon(1_000);
    this.mem.backupDirty = true;
    const tracking = {company: e.carrier, number: e.tracking, url: e.twin.trackingUrl};
    return reply({ok: true, via: 'backup', test: e.twin.test, order: o.num, tracking, labelUrl: e.twin.labelUrl,
      printTicket: e.twin.labelUrl && !e.twin.test ? await this.printTicket(o, actor, tracking) : undefined,
      writeback: e.twin.writeback, hubSync: 'waiting for the hub'});
  }

  // Posts the tracking to the Shopify order (fulfillment with tracking), so the store and its customer page match.
  async writeBack(o, e) {
    if (String(this.env.SHOPIFY_WRITEBACK || '').toLowerCase() === 'off' || o.source !== 'shopify') return 'off';
    try {
      const sh = await this.shopifyOrder(o.ref);
      const ids = (sh?.fulfillmentOrders?.nodes || []).filter(f => ['OPEN', 'IN_PROGRESS'].includes(f.status)).map(f => ({fulfillmentOrderId: f.id}));
      if (!ids.length) return 'nothing open to fulfill';
      const d = await this.shopify(M_FULFILL, {f: {lineItemsByFulfillmentOrder: ids, notifyCustomer: String(this.env.SHOPIFY_NOTIFY_CUSTOMER || '').toLowerCase() === 'on',
        trackingInfo: {company: e.carrier, number: e.tracking, ...(e.twin.trackingUrl ? {url: e.twin.trackingUrl} : {})}}});
      const errs = d?.fulfillmentCreate?.userErrors || [];
      return errs.length ? `failed: ${clean(errs[0].message, 80)}` : 'done';
    } catch { return 'failed: Shopify did not answer'; }
  }

  // ---- reprint: the label that already exists (never buys) ---------------------------------------------------------
  // Resolve the existing label from the hub, its ledger, Shippo, or a previously saved label file.
  // The optional print ticket records a later confirmation. The lookup does not buy or refund anything.
  async reprint(body, {labels, actor}) {
    if (labels === 'off') return reply({ok: false, error: 'Labels are off in this app'}, 403);
    const ref = bare(body?.order);
    if (!REF_RE.test(ref)) return reply({ok: false, error: 'Which order?'}, 400);
    if (labels === 'practice') return reply({ok: false, practice: true, error: 'Practice labels have no file to print.'}, 409);
    const s = await this.source();
    if (s.locked || s.error) return reply({ok: false, locked: s.locked || undefined, error: s.error}, s.locked ? 503 : 502);
    const o = fullOrders(s.data, {days: 400, now: this.now()}).orders.find(x => x.ref === ref);
    if (!o) return reply({ok: false, error: 'That order is not in the list'}, 404);
    const k = keyOf(o), e = await this.entry(k), mine = e?.twin?.state === 'bought' && !e.twin.test ? e : null;
    const known = ((await this.storage.get('known')) || {})[k] || null;
    // When two labels exist, the one the hub (or Shopify) shows on the order is the one to print.
    const want = o.tracking?.number || '', fits = x => (want ? x === want : true);
    let tracking = o.tracking || (mine?.tracking ? {company: mine.carrier, number: mine.tracking, url: mine.twin.trackingUrl || null} : null)
      || (known?.number ? {company: known.company, number: known.number, url: known.url || null} : null);
    let id = mine && fits(mine.tracking) ? mine.transaction || '' : '';
    if (!id && known?.transaction && fits(known.number)) id = known.transaction;
    if (!id && !(mine && fits(mine.tracking)) && this.hubRead) {
      const row = ((await this.ledgerFor(o)) || []).find(x => fits(x.number));
      if (row) { tracking = tracking || {company: row.company, number: row.number, url: null}; id = row.transaction || ''; }
    }
    let file = null, from = '';
    if (this.shippoRead) {
      try {
        if (!id) {
          const hit = await this.shippoLabelFor(o);
          if (hit && fits(hit.number)) { id = hit.transaction; tracking = tracking || {company: hit.company, number: hit.number, url: hit.url}; }
        }
        if (id) {
          const r = await this.shippo(`/transactions/${encodeURIComponent(id)}`, {timeout: 10_000});
          if (REFUNDED.includes(r.data?.status)) return reply({ok: false, refunded: true, order: o.num, tracking, error: 'Shippo shows that label as refunded, so it can\'t be used. Check the hub.'}, 409);
          if (r.data?.status === 'SUCCESS') { file = safeUrl(r.data.label_url); if (file) from = 'Shippo'; }
        }
      } catch { /* Shippo did not answer: the saved file below is next */ }
    }
    if (!file && this.hubBuy && tracking?.number) {
      try {
        const r = await this.hub('/api/shippo-label', {method: 'POST', key: this.env.SHOP_HUB_BUY_KEY,
          body: {order: o.num, tracking: tracking.number}});
        const data = r.data;
        if (REFUNDED.includes(data?.status)) return reply({ok: false, refunded: true, error: 'This label has been refunded. Check the hub.'}, 409);
        if (data?.ok && data.status === 'SUCCESS' && data.tracking_number === tracking.number) {
          file = safeUrl(data.label_url);
          if (file) from = 'the shop hub';
        }
      } catch { /* The recorded label below is still available for labels bought here. */ }
    }
    if (!file && mine && fits(mine.tracking) && mine.twin.labelUrl) { file = mine.twin.labelUrl; from = 'the twin\'s label record'; }
    if (!file) {
      return reply({ok: false, order: o.num, tracking, error: tracking?.number || o.label
        ? `This order has a label${tracking?.number ? ` (${tracking.number})` : ''}, but this app can't find its file. Reprint it from Gabe's hub.` : 'No label is on record for this order.'}, 404);
    }
    return reply({ok: true, order: o.num, tracking, labelUrl: file, from, printTicket: await this.printTicket(o, actor, tracking)});
  }

  // ---- practice labels (Anthony's app; nothing real is called) ------------------------------------------------------
  async practiceRates(ref, edition) {
    const s = await this.source();
    if (s.locked || s.error) return reply({ok: false, locked: s.locked || undefined, error: s.error}, s.locked ? 503 : 502);
    const o = fullOrders(s.data, {days: 400, money: true, now: this.now()}).orders.find(x => x.ref === ref);
    if (!o) return reply({ok: false, error: 'That order is not in the list'}, 404);
    const sim = (await this.storage.get(`sim:${edition}:${keyOf(o)}`))?.tracking;
    if (o.label || sim) return reply({ok: false, alreadyBought: true, tracking: o.tracking || sim, order: o.num});
    if (!o.buyable) return reply({ok: false, error: o.channel === 'TikTok' ? 'TikTok makes the label for this order' : 'This order is not open'}, 409);
    const tag = ref.replace(/[^A-Za-z0-9]/g, '').slice(-8);
    return reply({ok: true, mode: 'simulate', order: o.num, alreadyBought: false, shipTo: o.shipTo, pieces: o.items.reduce((n, it) => n + it.qty, 0),
      checkedWith: 'the order list', parcel: 'Practice parcel (nothing is bought)', rates: [
        {id: `sim_ga_${tag}`, carrier: 'USPS', service: 'Ground Advantage', amount: '4.68', days: 3},
        {id: `sim_pm_${tag}`, carrier: 'USPS', service: 'Priority Mail', amount: '8.95', days: 2}]});
  }
  async practiceBuy(ref, rateId, edition) {
    if (!rateId.startsWith('sim_')) return reply({ok: false, error: 'Unknown rate'}, 400);
    const s = await this.source();
    if (s.locked || s.error) return reply({ok: false, error: s.error}, s.locked ? 503 : 502);
    const o = fullOrders(s.data, {days: 400, money: true, now: this.now()}).orders.find(x => x.ref === ref);
    if (!o) return reply({ok: false, error: 'That order is not in the list'}, 404);
    const sk = `sim:${edition}:${keyOf(o)}`, had = (await this.storage.get(sk))?.tracking;
    if (o.label || had) return reply({ok: false, alreadyBought: true, tracking: o.tracking || had, order: o.num}, 409);
    const t = {company: 'USPS', number: `SIM-${ref.replace(/[^A-Za-z0-9]/g, '').slice(-6).padStart(6, '0')}`, url: null};
    await this.storage.put(sk, {at: this.now(), tracking: t}); // practice labels: only this app sees them, never real
    return reply({ok: true, simulated: true, order: o.num, tracking: t, labelUrl: null});
  }

  // ---- status (owner apps): what is connected, names and yes/no only ------------------------------------------------
  async status() {
    const p = await this.pending();
    return reply({ok: true, keys: {hubRead: this.hubRead, hubBuy: this.hubBuy, hubLedgerPin: Boolean(this.hubKeeperPin), shopify: this.shopifyReady, shippo: this.shippoReady,
      shippoTestMode: this.shippoTest, parcelSet: Boolean(this.env.SHIPPO_PARCEL)},
    hub: {lastAnswer: this.lastHubOk ? new Date(this.lastHubOk).toISOString() : null, lastError: this.lastHubError || null},
    hubLabelCopyAt: (await this.storage.get('knownAt')) ? new Date(await this.storage.get('knownAt')).toISOString() : null,
    hubLedger: this.mem.ledgerState || null,
    backupLabelsWaitingForHub: p.length, syncError: p.find(([, e]) => e.twin.syncError)?.[1].twin.syncError || null,
    backupLabelsReachHubBy: this.syncPath ? 'hub route (HUB_SYNC_PATH)' : 'Shopify tracking, read back from /api/data',
    writeBack: String(this.env.SHOPIFY_WRITEBACK || '').toLowerCase() === 'off' ? 'off' : 'on'});
  }

  // ---- entry --------------------------------------------------------------------------------------------------------
  async handle(request) {
    const url = new URL(request.url), route = url.pathname.replace(/^\/+|\/+$/g, '');
    const edition = ['anthony', 'gabe', 'employee'].includes(request.headers.get('X-Twin-Edition')) ? request.headers.get('X-Twin-Edition') : 'employee';
    const money = request.headers.get('X-Twin-Money') === '1' && edition !== 'employee';
    let actor = '';
    if (edition === 'employee') {
      try { actor = clean(decodeURIComponent(request.headers.get('X-Twin-Actor') || ''), 80); } catch { /* absent actor */ }
    }
    const labels = ['real', 'practice', 'off'].includes(request.headers.get('X-Twin-Labels')) ? request.headers.get('X-Twin-Labels') : 'off';
    try {
      if (route === 'list' && request.method === 'GET') {
        const days = Math.max(1, Math.min(400, Number(url.searchParams.get('days')) || 21));
        return await this.list({days, money, edition, labels});
      }
      if (route === 'status' && request.method === 'GET' && money) return await this.status();
      if (['rates', 'buy', 'label', 'printed'].includes(route) && request.method === 'POST') {
        const text = await request.text();
        const body = text.length <= 4000 ? parseJson(text, null) : null;
        if (!body) return reply({ok: false, error: 'Bad request'}, 400);
        if (route === 'label') return await this.reprint(body, {labels, actor});
        if (route === 'printed') return await this.confirmPrinted(body, {labels, actor});
        return route === 'rates' ? await this.rates(body, {edition, labels}) : await this.buy(body, {edition, labels, actor});
      }
      return reply({ok: false, error: 'Not found'}, 404);
    } catch (err) {
      return reply({ok: false, error: err instanceof Fail ? ({hub_down: 'The order hub did not answer', shopify_login: 'Shopify did not accept the twin\'s app login',
        shopify_down: 'Shopify did not answer', shippo_down: 'Shippo did not answer'}[err.code] || 'Something went wrong') : 'Something went wrong'}, err.status || 500);
    }
  }
}

// ---- Shopify order -> the hub's order shape (so the same list code draws both) ---------------------------------------
const Q_FIELDS = `id name createdAt cancelledAt closed sourceName tags displayFinancialStatus displayFulfillmentStatus
  totalPriceSet { shopMoney { amount } }
  shippingAddress { name address1 address2 city provinceCode zip countryCodeV2 phone }
  lineItems(first: 30) { nodes { title variantTitle quantity image { url } } }
  fulfillments(first: 5) { status trackingInfo(first: 3) { company number url } }`;
const Q_ORDERS = `query TwinOrders($q: String!, $after: String) {
  orders(first: 100, after: $after, query: $q, sortKey: CREATED_AT, reverse: true) {
    pageInfo { hasNextPage endCursor } nodes { ${Q_FIELDS} } } }`;
const Q_ORDER = `query TwinOrder($q: String!) {
  orders(first: 5, query: $q) { nodes { ${Q_FIELDS} fulfillmentOrders(first: 10) { nodes { id status } } } } }`;
const M_FULFILL = `mutation TwinFulfill($f: FulfillmentInput!) {
  fulfillmentCreate(fulfillment: $f) { fulfillment { id status } userErrors { field message } } }`;

export function shopifyToHub(n) {
  const ful = String(n?.displayFulfillmentStatus || '').toUpperCase(), a = n?.shippingAddress || {};
  const t = (n?.fulfillments || []).flatMap(f => f?.trackingInfo || []).find(x => x?.number) || null;
  const canceled = Boolean(n?.cancelledAt);
  return {
    name: String(n?.name || ''), date: String(n?.createdAt || '').slice(0, 10), customer: a.name || '',
    addr: [a.city, [a.provinceCode, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', '),
    items: (n?.lineItems?.nodes || []).map(li => ({title: li?.title || '', variant: li?.variantTitle || '', qty: li?.quantity || 1, img: li?.image?.url || null})),
    fin: String(n?.displayFinancialStatus || '').toUpperCase(), ful, closed: Boolean(n?.closed), canceled,
    to_ship: !canceled && !n?.closed && ['UNFULFILLED', 'PARTIALLY_FULFILLED', 'IN_PROGRESS', 'OPEN', 'SCHEDULED', 'ON_HOLD', 'PENDING_FULFILLMENT'].includes(ful),
    tracking_company: t?.company || '', tracking_number: t?.number || '', tracking_url: t?.url || null, has_label: Boolean(t),
    total: n?.totalPriceSet?.shopMoney?.amount ?? null,
    tiktok: /tiktok/i.test(String(n?.sourceName || '')) || (n?.tags || []).some(x => /tiktok/i.test(String(x))),
  };
}
