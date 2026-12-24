// shop-summary.mjs — read-only shop status for Ask Gabe, built from the Sweatshop order hub.
//
// STRICTLY READ ONLY. This module makes at most four GET requests:
//   1. GET /list on the shared Orders service (or /api/data for standalone deployments)
//   2. GET /api/printers      (7 Sweatshop printers + any other printers)
//   3. GET /api/label-ledger  (outbound labels bought in the Hub; buyer names/costs/tracking NEVER read)
//   4. GET /api/open-work     (open shop work & replacements; PII scrubbed)
// It NEVER sends a POST/PUT/PATCH/DELETE and NEVER touches label-buy, pack, ship, pin, or product-write routes.
//
// Privacy: keeps customer names (including "Reserved for <name>" and marketplace buyer names),
// addresses, emails, phone numbers, money/prices, and tracking numbers out of what goes to the AI.

import { buildFeedPhotoIndex, resolveItemPhoto } from './product-photos.mjs';

export const HUB_BASE_DEFAULT = 'https://cozy-af-shop-hub.vercel.app';
export const SUMMARY_TTL_MS = 60_000;
export const STALE_OK_MS = 10 * 60_000;
const FAILED_TTL_MS = 15_000;
const TZ = 'America/New_York';

export const SWEATSHOP_PRINTERS = ['Vampire', 'Titan-1', 'Werewolf', 'Titan-2', 'Bones', 'Hawk', 'Godzilla-2'];
const PRINTING_STATES = ['RUNNING', 'PRINTING', 'PREPARE', 'PREPARING'];

let cache = null;
let lastGood = null;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function shortText(s, n) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

// Claude Opus review, 20 Dec 2026: more name fields (Marketplace "name" holds the buyer's name, per the live
// /api/orders handler), plus first/last and ship-to names if the hub ever adds them.
function nameWords(o, leg = '') {
  const ship = o?.shipping_address && typeof o.shipping_address === 'object' ? o.shipping_address.name : null;
  const raw = [o?.customer, o?.buyer, o?.buyer_name, o?.shipping_name, o?.recipient, o?.recipient_name, o?.first_name,
    o?.last_name, o?.ship_to, ship, leg === 'marketplace' ? o?.name : null].filter((v) => typeof v === 'string').join(' ');
  return String(raw)
    .split(/[^\p{L}\p{N}'’-]+/u)
    .map((w) => w.replace(/^['’-]+|['’-]+$/g, ''))
    .filter((w) => w.length >= 2);
}

// Words that are product words or colors, never cut as a "name" from shop-wide text (a buyer called Rose or Black
// must not blank out "Rose gold" or "Black frame" on other orders). Claude Opus review, 20 Dec 2026.
const NEVER_NAME = new Set(['black', 'white', 'red', 'gold', 'green', 'rose', 'silver', 'brown', 'gray', 'grey', 'blue',
  'pink', 'wall', 'art', 'frame', 'framed', 'lamp', 'skull', 'set', 'magnet', 'backing', 'spine', 'heart', 'raven',
  'moth', 'hawk', 'bones', 'titan', 'vampire', 'werewolf', 'godzilla', 'graboid', 'medusa', 'jester', 'siren', 'king',
  'queen', 'mini', 'large', 'small', 'the', 'and', 'for', 'with']);

export function scrubPrivacyText(text, words = []) {
  let t = String(text ?? '');
  t = t.replace(/^\s*reserved\s+for\b[^|\-–—:]*[|\-–—:]\s*/i, '');
  // "reserved for <name>" anywhere else, up to the next separator (Claude Opus review, 20 Dec 2026).
  t = t.replace(/\breserved\s+for\s+[^|\-–—:,(;]*/gi, '');
  // Personalization, gift notes and buyer messages: the value never leaves the Worker; the worker reads it in the Hub.
  t = t.replace(/\b(personali[sz]ation|personali[sz]ed(?:\s+(?:name|text))?|custom\s+(?:name|text|message|wording)|gift\s+(?:note|message)|engraving|note\s+to\s+seller|buyer\s+note|message)\s*[:=]\s*[^|;\n]*/gi, '$1: (see the order in the Hub)');
  t = t.replace(/\b\d{1,5}\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\s+(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Ct|Court|Blvd|Way|Pl|Place)\b\.?/g, '');
  t = t.replace(/\b(?:apt|apartment|suite|ste|unit)\.?\s*#?\s*[\w-]+/gi, '');
  t = t.replace(/\bP\.?\s*O\.?\s*Box\s+\d+/gi, '');
  t = t.replace(/\b[A-Z]{2}\s+\d{5}(?:-\d{4})?\b/g, '');
  t = t.replace(/\$\s*\d+(?:,\d{3})*(?:\.\d{2})?/g, '');
  for (const w of words) {
    t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(w)}(?![\\p{L}\\p{N}])`, 'giu'), '');
  }
  t = t
    .replace(/\S+@\S+\.\S+/g, '')
    .replace(/\+?\d[\d\s().-]{8,}\d/g, '')
    .replace(/\b1Z[0-9A-Z]{16}\b/gi, '')
    .replace(/\b9[234]\d{18,22}\b/g, '')
    .replace(/\s+([,.)])/g, '$1')
    .replace(/\(\s*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s|,:–—-]+|[\s|,:–—-]+$/g, '');
  return t;
}

// Every buyer name in the feed (orders, label ledger, open work), for free text that is not tied to one order:
// printer file names, open-work rows and feed notes. Product words and colors are never cut (NEVER_NAME).
function feedNameWords(data, labelLedger, openWork) {
  const out = new Set();
  const add = (words) => { for (const w of words) { const l = w.toLowerCase(); if (l.length >= 3 && !NEVER_NAME.has(l)) out.add(w); } };
  for (const leg of ['etsy', 'shopify', 'marketplace']) {
    for (const o of Array.isArray(data?.[leg]?.orders) ? data[leg].orders : []) add(nameWords(o, leg));
  }
  const ledger = Array.isArray(labelLedger?.rows) ? labelLedger.rows : (Array.isArray(labelLedger) ? labelLedger : []);
  for (const r of ledger) add(nameWords(r));
  const work = Array.isArray(openWork?.rows) ? openWork.rows : (Array.isArray(openWork) ? openWork : []);
  for (const r of work) add(nameWords(r));
  return [...out];
}

function cleanTitle(raw, words) {
  const scrubbed = scrubPrivacyText(raw, words);
  const beforePipe = scrubbed.split('|')[0].trim();
  return shortText(beforePipe || scrubbed, 68) || 'Item';
}

function cleanVariant(raw, words) {
  const v = shortText(scrubPrivacyText(raw, words), 40);
  return /^default title$/i.test(v) ? '' : v;
}

function dayKey(ms) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function isoDayKey(iso) {
  if (!iso) return null;
  const ms = Date.parse(String(iso));
  if (Number.isNaN(ms)) return null;
  return dayKey(ms);
}

function dayLabel(key) {
  if (!key) return 'no date';
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(Date.UTC(y, m - 1, d)));
}

function timeLabel(ms) {
  return `${new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(ms))} ET`;
}

function keySet(obj) {
  const out = new Set();
  if (obj && typeof obj === 'object') for (const k of Object.keys(obj)) out.add(String(k).replace(/^#/, '').trim());
  return out;
}

function isOpen(leg, o) {
  if (!o || typeof o !== 'object') return false;
  if (leg === 'etsy') return !o.history && o.ful === 'UNFULFILLED' && !['CANCELLED', 'REFUNDED'].includes(o.fin);
  if (leg === 'shopify') return !o.history && !o.closed && !o.canceled && o.to_ship === true;
  if (leg === 'marketplace') return !o.history && o.ful === 'UNFULFILLED';
  return false;
}

function labelFor(leg, o, liveLabel, inLedger) {
  if (inLedger) return 'yes';
  if (leg === 'marketplace') return o.tracking_number ? 'yes' : 'no';
  if (liveLabel) return 'yes';
  if (leg === 'shopify') return o.has_label === true ? 'yes' : 'no';
  return o.tracking_number ? 'yes' : 'no';
}

function orderNumber(leg, o, marketIndex) {
  if (leg === 'marketplace') return `Marketplace order ${marketIndex}`;
  const n = String(o.name ?? '').trim();
  if (/^#?\d{1,14}$/.test(n)) return n.startsWith('#') ? n : `#${n}`;
  return null;
}

function friendlyState(state) {
  const s = String(state || 'UNKNOWN').toUpperCase();
  if (s === 'RUNNING' || s === 'PRINTING') return 'printing';
  if (s === 'PREPARE' || s === 'PREPARING') return 'preparing';
  if (s === 'PAUSE' || s === 'PAUSED') return 'paused';
  if (s === 'FINISH' || s === 'FINISHED') return 'finished';
  if (s === 'FAILED' || s === 'ERROR') return 'failed';
  if (s === 'IDLE' || s === 'STANDBY') return 'idle';
  if (s === 'NOT IN FEED') return 'not in feed';
  return 'unknown';
}

function sharedOpenOrders(feed, today) {
  let marketplaceIndex = 0;
  return feed.orders.filter(order => order?.open === true).map(order => {
    const leg = order.channel === 'TikTok' ? 'tiktok'
      : ['etsy', 'shopify', 'marketplace'].includes(order.source) ? order.source : 'shopify';
    const channel = {etsy: 'Etsy', shopify: 'Shopify', tiktok: 'TikTok', marketplace: 'Marketplace'}[leg];
    const who = nameWords({ship_to: order.shipTo?.name}, leg);
    const shipBy = /^\d{4}-\d{2}-\d{2}$/.test(order.shipBy || '') ? order.shipBy : null;
    return {
      leg, channel, num: leg === 'marketplace' ? `Marketplace order ${++marketplaceIndex}` : orderNumber(leg, {name: order.num}),
      items: (Array.isArray(order.items) ? order.items : []).slice(0, 20).map(item => ({
        qty: Math.max(1, Math.min(999, Math.round(Number(item?.qty)) || 1)),
        title: cleanTitle(item?.title, who),
        variant: cleanVariant(item?.variant, who),
        photo: resolveItemPhoto(item, null),
      })),
      shipBy, shipByLabel: dayLabel(shipBy),
      when: shipBy && shipBy < today ? 'late' : shipBy === today ? 'today' : shipBy ? 'later' : 'none',
      label: order.label === true && !String(order.tracking?.number || '').startsWith('SIM-') ? 'yes' : 'no',
      labelSource: 'feed',
    };
  }).filter(order => order.num);
}

export function buildShopSummary({ data, orderFeed = null, printers, labelLedger = null, openWork = null, now = Date.now(), errors = [], stale = false }) {
  const notes = [...errors];
  const ops = data?.operator_state || {};
  const dead = keySet(ops.ORDER_DEAD);
  const shippedOffApp = keySet(ops.SHIPPED_OFF_APP);
  const liveLabels = keySet(ops.ORDER_LIVE_LABEL);
  const today = dayKey(now);

  const ledgerRows = Array.isArray(labelLedger?.rows) ? labelLedger.rows : (Array.isArray(labelLedger) ? labelLedger : null);
  const ledgerOrders = new Set();
  const ledgerTodayOrders = new Set();
  let labelsBoughtToday = 0;
  if (ledgerRows) {
    for (const r of ledgerRows) {
      if (!r || r.dir === 'return' || r.voided === true || r.refunded === true) continue;
      const bare = String(r.order || '').replace(/^#/, '').trim();
      if (bare && /^\d{1,14}$/.test(bare)) ledgerOrders.add(bare);
      if (isoDayKey(r.at) === today) {
        labelsBoughtToday += 1;
        if (bare && /^\d{1,14}$/.test(bare)) ledgerTodayOrders.add(`#${bare}`);
      }
    }
  }

  const allNames = feedNameWords(data, labelLedger, openWork);
  for (const order of orderFeed?.orders ?? []) {
    for (const word of nameWords({ship_to: order?.shipTo?.name})) {
      if (word.length >= 3 && !NEVER_NAME.has(word.toLowerCase())) allNames.push(word);
    }
  }
  const workRows = Array.isArray(openWork?.rows) ? openWork.rows : (Array.isArray(openWork) ? openWork : null);
  const openWorkItems = [];
  if (workRows) {
    for (const r of workRows) {
      if (!r || String(r.state || '').toUpperCase() !== 'OPEN') continue;
      const who = [...nameWords(r), ...allNames];
      const id = shortText(r.id || 'work', 20);
      const title = shortText(scrubPrivacyText(r.title || '', who), 72);
      const detail = shortText(scrubPrivacyText(r.detail || r.purpose || '', who), 96);
      if (!title && !detail) continue;
      openWorkItems.push({ id, title: title || 'Open work item', detail });
    }
  }

  const photoIndex = buildFeedPhotoIndex(data);
  const orders = orderFeed ? sharedOpenOrders(orderFeed, today) : [];
  let marketIndex = 0;
  for (const leg of ['etsy', 'shopify', 'marketplace']) {
    const list = Array.isArray(data?.[leg]?.orders) ? data[leg].orders : [];
    for (const o of list) {
      if (!isOpen(leg, o)) continue;
      const num = orderNumber(leg, o, leg === 'marketplace' ? ++marketIndex : 0);
      if (!num) continue;
      const bare = num.replace(/^#/, '');
      if (leg !== 'marketplace' && (dead.has(bare) || shippedOffApp.has(bare))) continue;
      const who = nameWords(o, leg);
      const channel = leg === 'etsy' ? 'Etsy' : leg === 'marketplace' ? 'Marketplace' : o.tiktok === true ? 'TikTok' : 'Shopify';
      const inLedger = leg !== 'marketplace' && ledgerOrders.has(bare);
      const shipBy = typeof o.ship_by === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.ship_by) ? o.ship_by : null;
      const when = shipBy && shipBy < today ? 'late' : shipBy === today ? 'today' : shipBy ? 'later' : 'none';
      orders.push({
        leg,
        channel,
        num,
        items: (Array.isArray(o.items) ? o.items : []).slice(0, 20).map((it) => ({
          qty: Math.max(1, Math.min(999, Math.round(Number(it?.qty)) || 1)),
          title: cleanTitle(it?.title, who),
          variant: cleanVariant(it?.variant, who),
          photo: resolveItemPhoto(it, photoIndex),
        })),
        shipBy,
        shipByLabel: dayLabel(shipBy),
        when,
        label: labelFor(leg, o, liveLabels.has(bare), inLedger),
        labelSource: inLedger ? 'hub-ledger' : (liveLabels.has(bare) ? 'operator' : 'feed'),
      });
    }
  }
  orders.sort((a, b) => (a.shipBy ?? '9999').localeCompare(b.shipBy ?? '9999') || a.num.localeCompare(b.num, 'en', { numeric: true }));

  const byChannel = { Etsy: 0, Shopify: 0, TikTok: 0, Marketplace: 0 };
  const byDay = {};
  let shipToday = 0;
  let late = 0;
  let labelled = 0;
  for (const o of orders) {
    byChannel[o.channel] = (byChannel[o.channel] || 0) + 1;
    byDay[o.shipBy || 'none'] = (byDay[o.shipBy || 'none'] || 0) + 1;
    if (o.shipBy === today) shipToday += 1;
    if (o.shipBy && o.shipBy < today) late += 1;
    if (o.label === 'yes') labelled += 1;
  }
  const unlabelled = orders.length - labelled;

  const legStatus = [];
  const staleChannels = orderFeed?.staleChannels ?? data?.stale_legs;
  if (Array.isArray(staleChannels) && staleChannels.length) legStatus.push(`${staleChannels.join(', ')} feed stale or incomplete`);
  for (const e of Array.isArray(data?.errors) ? data.errors : []) legStatus.push(shortText(scrubPrivacyText(e, allNames), 90));

  const machines = [...(Array.isArray(printers?.machines) ? printers.machines : []), ...(Array.isArray(printers?.gigas) ? printers.gigas : [])];
  const printerRows = machines.map((m) => ({
    name: shortText(m?.name, 30),
    state: String(m?.state || 'UNKNOWN').toUpperCase(),
    friendly: friendlyState(m?.state),
    progress: typeof m?.progress === 'number' ? m.progress : (m?.progress != null && !Number.isNaN(Number(m.progress)) ? Number(m.progress) : null),
    file: m?.file ? shortText(scrubPrivacyText(String(m.file).split('/').pop(), allNames), 60) || null : null,
    held: m?.held === true,
    connected: m?.connected !== false,
  }));
  const isSweatshop = (p) => SWEATSHOP_PRINTERS.includes(p.name);
  const sweatshopRows = SWEATSHOP_PRINTERS.map(
    (n) => printerRows.find((p) => p.name === n) || { name: n, state: 'NOT IN FEED', friendly: 'not in feed', progress: null, file: null, held: false, connected: false, missing: true }
  );
  const otherRows = printerRows.filter((p) => !isSweatshop(p));
  const printing = printerRows.filter((p) => PRINTING_STATES.includes(p.state));
  const sweatshopPrinting = sweatshopRows.filter((p) => PRINTING_STATES.includes(p.state));
  const otherPrinting = otherRows.filter((p) => PRINTING_STATES.includes(p.state));

  const lines = [];
  lines.push(`LIVE SHOP FEED (read-only from the Sweatshop order hub at ${timeLabel(now)}${stale ? '; cached fallback while hub reconnects' : ''})`);
  if (!orderFeed && !data) {
    lines.push('Orders: live orders are unavailable right now. If asked, say the order feed did not answer. Do not guess an order count or the reason it is unavailable.');
  } else {
    const channelParts = [`Etsy ${byChannel.Etsy}`, `Shopify ${byChannel.Shopify}`, `Marketplace ${byChannel.Marketplace}`];
    if (byChannel.TikTok) channelParts.push(`TikTok ${byChannel.TikTok}`);
    lines.push(`Open orders (not shipped, cancelled, or refunded): ${orders.length} (${channelParts.join(', ')})`);
    const dayParts = Object.keys(byDay).filter((k) => k !== 'none').sort().map((k) => `${dayLabel(k)}: ${byDay[k]}`);
    if (byDay.none) dayParts.push(`no ship-by date: ${byDay.none}`);
    lines.push(`Ship-by dates: ${dayParts.join(' · ') || 'none'}`);
    lines.push(`Ships today (${dayLabel(today)}): ${shipToday}. Late (ship-by before today): ${late}.`);
    if (ledgerRows) {
      lines.push(`Labels on file: ${labelled} of ${orders.length} open orders have a label; ${unlabelled} need a label. Basis: order feed, hub operator list, and hub label ledger (${ledgerRows.length} total ledger rows checked).`);
    } else {
      lines.push(`Labels on file: ${labelled} of ${orders.length} open orders have a label; ${unlabelled} need a label. Basis: ${orderFeed ? 'shared live Orders feed' : 'order feed and hub operator list'}.`);
    }
    lines.push('Open order list (order · channel · items · ship by · label):');
    for (const o of orders) {
      const items = o.items.map((it) => `${it.title}${it.variant ? ` (${it.variant})` : ''}${it.qty > 1 ? ` x${it.qty}` : ''}`).join('; ') || 'items not listed';
      const whenTag = o.shipBy && o.shipBy < today ? 'LATE ' : o.shipBy === today ? 'TODAY ' : '';
      lines.push(`${o.num} · ${o.channel} · ${items} · ${whenTag}ship by ${dayLabel(o.shipBy)} · label ${o.label}`);
    }
    if (ledgerRows) {
      const boughtList = [...ledgerTodayOrders].slice(0, 12).join(', ');
      lines.push(`Shipped today: NOT confirmed (no carrier scan dates in this feed), so always say you cannot confirm carrier pickup/shipment. Hub label ledger does show ${labelsBoughtToday} outbound label(s) bought today${boughtList ? ` (${boughtList})` : ''}.`);
    } else {
      lines.push('Shipped today: NOT in this feed (no ship dates), so say you cannot confirm what shipped today.');
    }
  }
  if (workRows) {
    lines.push(`Open work / replacements owed (${openWorkItems.length} open):`);
    if (!openWorkItems.length) {
      lines.push('none open right now');
    } else {
      for (const w of openWorkItems.slice(0, 15)) {
        lines.push(`${w.id} · ${w.title}${w.detail ? ` · ${w.detail}` : ''}`);
      }
    }
  }
  if (!printers) {
    lines.push('Printers: the printer feed did not answer just now.');
  } else {
    const fmt = (p) => `${p.name} · ${p.friendly}${p.progress != null && p.state !== 'UNKNOWN' && p.state !== 'NOT IN FEED' ? ` ${p.progress}%` : ''}${p.file ? ` · ${p.file}` : ''}`;
    lines.push(`Printing summary: ${sweatshopPrinting.length} of ${SWEATSHOP_PRINTERS.length} Sweatshop printers printing now; ${otherPrinting.length} other printers printing now (${printing.length} total).`);
    lines.push(`Sweatshop printers (${SWEATSHOP_PRINTERS.length}), in exact shop order:`);
    for (const p of sweatshopRows) lines.push(fmt(p));
    lines.push('Other printers (not the 7 Sweatshop wall printers):');
    for (const p of otherRows) lines.push(fmt(p));
    if (!otherRows.length) lines.push('none in the feed');
    const heldRows = printerRows.filter((p) => p.held && p.connected);
    if (heldRows.length) lines.push(`Printers on hold: ${heldRows.map((p) => p.name).join(', ')}`);
  }
  lines.push('Not in this feed: production stages (needs printing, assembly, ready to pack). Say what the feed does show and state that production stages are not in the feed.');
  if (legStatus.length) lines.push(`Feed notes: ${legStatus.join('; ')}.`);
  lines.push('Privacy: customer names, addresses, emails, phone numbers, tracking numbers, and prices are stripped on purpose.');

  return {
    ok: Boolean(orderFeed || data),
    stale,
    readAt: orderFeed?.readAt || new Date(now).toISOString(),
    counts: {
      open: orders.length,
      byChannel,
      shipToday,
      late,
      labelled,
      unlabelled,
      labelsBoughtToday: ledgerRows ? labelsBoughtToday : null,
      openWork: workRows ? openWorkItems.length : null,
      sweatshopPrinting: printers ? sweatshopPrinting.length : null,
      sweatshopTotal: SWEATSHOP_PRINTERS.length,
    },
    orders,
    openWork: openWorkItems,
    sweatshopPrinters: sweatshopRows.map((p) => ({
      name: p.name,
      friendly: p.friendly,
      progress: p.progress,
      file: p.file,
      printing: PRINTING_STATES.includes(p.state),
    })),
    printing: printing.map((p) => ({ name: p.name, progress: p.progress, file: p.file })),
    text: lines.join('\n'),
    notes,
  };
}

export async function getShopSummary(env = {}, { now = Date.now(), fetchImpl = fetch } = {}) {
  const base = String(env.SHOP_HUB_BASE || HUB_BASE_DEFAULT).replace(/\/$/, '');
  if (cache && cache.base === base && now - cache.at < cache.ttl) return cache.value;
  const get = async (path) => {
    const headers = { Accept: 'application/json', ...(env.SHOP_HUB_READ_KEY ? { Authorization: `Bearer ${env.SHOP_HUB_READ_KEY}` } : {}) };
    // redirect 'manual': the read key is never carried to another address by a redirect (Claude Opus review, 20 Dec 2026).
    const res = await fetchImpl(`${base}${path}`, { method: 'GET', headers, redirect: 'manual', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`${path} status ${res.status}`);
    return res.json();
  };
  const readOrders = async () => {
    if (typeof env.ORDERS?.fetch !== 'function') return {data: await get('/api/data')};
    const response = await env.ORDERS.fetch('https://orders.internal/list', {
      method: 'GET',
      headers: {'X-Twin-Edition': 'gabe', 'X-Twin-Money': '0', 'X-Twin-Labels': 'off'},
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error('shared orders service unavailable');
    const orderFeed = await response.json();
    if (orderFeed?.ok !== true || !Array.isArray(orderFeed.orders)) throw new Error('shared orders feed unavailable');
    return {orderFeed};
  };
  const errors = [];
  const [dataRes, printersRes, ledgerRes, workRes] = await Promise.allSettled([
    readOrders(),
    get('/api/printers'),
    get('/api/label-ledger'),
    get('/api/open-work'),
  ]);
  const {data = null, orderFeed = null} = dataRes.status === 'fulfilled' ? dataRes.value : {};
  if (dataRes.status === 'rejected') errors.push('orders feed unavailable');
  const printers = printersRes.status === 'fulfilled' ? printersRes.value : (errors.push(`printer feed: ${printersRes.reason?.message || 'failed'}`), null);
  const labelLedger = ledgerRes.status === 'fulfilled' ? ledgerRes.value : (errors.push(`label ledger: ${ledgerRes.reason?.message || 'failed'}`), null);
  const openWork = workRes.status === 'fulfilled' ? workRes.value : (errors.push(`open work: ${workRes.reason?.message || 'failed'}`), null);

  if (!orderFeed && !data && !printers && lastGood && lastGood.base === base && now - lastGood.at < STALE_OK_MS) {
    const staleVal = { ...lastGood.value, stale: true, notes: errors };
    cache = { at: now, base, ttl: FAILED_TTL_MS, value: staleVal };
    return staleVal;
  }

  const value = buildShopSummary({ data, orderFeed, printers, labelLedger, openWork, now, errors, stale: orderFeed?.stale === true });
  if (value.ok) lastGood = { at: now, base, value };
  cache = { at: now, base, ttl: value.ok ? SUMMARY_TTL_MS : FAILED_TTL_MS, value };
  return value;
}

export function clearShopSummaryCache() {
  cache = null;
  lastGood = null;
}
