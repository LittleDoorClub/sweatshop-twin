// SWEATSHOP Build 19: LIVE orders in the Orders tab (built 19 Dec 2026).
// Anthony, 19 Dec 2026 (relayed): "this app should have that information. Like, all you got to do is share the same
// information." Signed in: the shop hub's real open orders, with product photos. Signed out (the public practice link):
// "Sign in to see live orders", with the same sign-in path the SkyView 1 camera uses (/cam/login).
//
// Data: GET /api/orders on the site's own Worker (orders-full.mjs since 21 Dec 2026: Anthony asked for the real orders,
// as they are in Gabe's hub). Each order has number, channel, status, items with photos, ship-by, label, tracking and
// ship-to (plus the total in the owner apps). Only signed-in or PIN pages get it. label-buy.mjs adds the Buy label sheet.
//
// Use: const live = mountLiveOrders(hostElement); live.attach(otherHost) moves the same list into a new host (the
// Orders dock is re-drawn with innerHTML, so mobile.mjs re-attaches after each draw). live.tickets() gives the list in
// the 3D TV board's format, or null when there is no live list. A 'liveorders' event fires on the list when it changes.
//
// Compact layout (21 Dec 2026, Claude orders-labels). Anthony, 21 Dec 2026 (relayed by orchestrator 3, summary, on his
// phone): the Orders screen wasted rows; "We do not ever do 2 separate rows when you can have things in one row."
// "Orders" is one small word with a short status on the same line (waiting for hub key / hub down, using backup /
// the counts); Assemble, Practice pack and Refresh share ONE row; the list fills the rest and scrolls as one list.
// live.tools(nodes) puts the dock's own buttons (Assemble, Practice pack) in that row, before Refresh.
// live.extra(nodes) puts the practice orders under the live ones, in the same scroll.
//
// Picked layout (21 Dec 2026, Claude orders-labels). Anthony picked parts from the six Orders mockups (A-F), his words,
// relayed by orchestrator 4: "E1 (but make search box longer), A1 under that, then C2". Top to bottom:
//   E1  a search box (longer than in the mockup) + Assemble, Practice and Refresh as small icon-over-word buttons;
//   A1  "Orders" + the short status line (unchanged);
//   C2  the list grouped Late / Due today / Coming up. Each order is one compact row: photo with its count, item,
//       "#number · store · city", and on the right Buy label (or a Label bought / TikTok label / No label tag).
//       Tapping a row opens the full card in place (variant, How to put this together, status, ship-to, tracking).
// Search looks only at what this phone already shows (order number, store, items, ship-to, tracking); it filters the
// live rows, the shipped fold-out and the practice orders.

import {orderCard} from './order-cards.mjs'; // photo cards (20 Dec 2026, Claude vgabe-preview)
import {orderExtras, applyRecent, openBuySheet} from './label-buy.mjs'; // real-order details + Buy label sheet (21 Dec 2026, Claude orders-labels)
const SHOP_TZ = 'America/New_York';
const svgNS = 'http://www.w3.org/2000/svg';
let cssLoaded = false;

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}
function boxIcon() {
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svgNS, 'path');
  p.setAttribute('d', 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9');
  s.append(p);
  return s;
}

// Small line icons for the E1 buttons and the search box.
const ICONS = {
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.4 15.4 20 20',
  clear: 'M7 7l10 10M17 7 7 17',
  refresh: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.6h-4.6',
  box: 'm12 3 8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9',
  signin: 'M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M9.5 16.5 14 12 9.5 7.5M14 12H4',
};
function icon(name) {
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'lo-ico');
  const p = document.createElementNS(svgNS, 'path');
  p.setAttribute('d', ICONS[name]);
  s.append(p);
  return s;
}

const dayKey = date => {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone: SHOP_TZ, year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(date);
  const get = t => parts.find(p => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
};
const dayName = key => {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}).format(new Date(Date.UTC(y, m - 1, d)));
};
const addDays = (key, n) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
function shipInfo(shipBy, today) {
  if (!shipBy) return {text: 'No ship-by date', when: 'none'};
  if (shipBy < today) return {text: `LATE · was due ${dayName(shipBy)}`, when: 'late'};
  if (shipBy === today) return {text: 'Ships TODAY', when: 'today'};
  if (shipBy === addDays(today, 1)) return {text: `Ship by tomorrow · ${dayName(shipBy)}`, when: 'soon'};
  return {text: `Ship by ${dayName(shipBy)}`, when: 'later'};
}

function photo(item, small = false) {
  const wrap = h('span', {class: 'lo-photo' + (small ? ' lo-photo-sm' : '')});
  const fallback = () => { wrap.replaceChildren(boxIcon()); wrap.classList.add('lo-nophoto'); };
  if (!item.photo || !/^https:\/\//.test(item.photo)) { fallback(); return wrap; }
  const img = h('img', {alt: '', draggable: 'false', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer'});
  img.addEventListener('error', fallback, {once: true});
  img.src = item.photo;
  wrap.append(img);
  return wrap;
}

function orderRow(order, today) {
  const ship = shipInfo(order.shipBy, today);
  const [first, ...rest] = order.items.length ? order.items : [{title: 'Items not listed', variant: '', qty: 1, photo: null}];
  const qty = order.items.reduce((n, it) => n + (it.qty || 1), 0) || 1;
  const label = h('span', {class: 'lo-chip lo-label', 'data-on': order.label ? '1' : '0'},
    order.label ? 'Label on file' : 'No label yet');
  const row = h('article', {class: 'lo-order', 'data-when': ship.when,
    'aria-label': `Order ${order.num}: ${qty} item${qty === 1 ? '' : 's'}, ${ship.text}, ${order.label ? 'label on file' : 'no label yet'}`},
    photo(first),
    h('div', {class: 'lo-main'},
      h('strong', {class: 'lo-title', text: first.title}),
      first.variant ? h('span', {class: 'lo-variant', text: first.variant}) : null,
      rest.length ? h('ul', {class: 'lo-more'}, rest.map(it => h('li', {}, photo(it, true),
        h('span', {text: `${it.qty}× ${it.title}${it.variant ? ` · ${it.variant}` : ''}`})))) : null,
      h('span', {class: 'lo-meta', text: order.num.startsWith(order.channel) ? order.num : `${order.num} · ${order.channel}`}),
      h('span', {class: 'lo-chips'}, h('span', {class: 'lo-chip lo-ship', 'data-when': ship.when, text: ship.text}), label),
      // 20 Dec 2026 (Claude assembly-preview): "How to put this together" for each item on the order line; the assembly
      // guide (assembly-guide/guide.mjs) opens the matching product's parts and steps from the data-guide-title attribute.
      h('span', {class: 'lo-guide'}, (order.items.length ? order.items : []).map(it => h('button', {type: 'button',
        class: 'guide-entry', 'data-guide-title': it.title, 'data-guide-from': `${order.num}${it.variant ? ` · ${it.variant}` : ''} · ×${it.qty || 1}`,
        'aria-label': `How to put this together: ${it.title}`}, order.items.length > 1 ? `How to put together: ${it.title}` : 'How to put this together')))),
    h('span', {class: 'lo-qty', 'aria-hidden': 'true'}, h('span', {text: 'Qty'}), h('strong', {text: `×${qty}`})));
  return row;
}

// C2 groups: Late, Due today, Coming up (tomorrow, later and no date).
const GROUPS = [['late', 'Late'], ['today', 'Due today'], ['coming', 'Coming up']];
const groupOf = (order, today) => order.shipBy && order.shipBy < today ? 'late' : order.shipBy === today ? 'today' : 'coming';
const CLOSED = {shipped: 'Shipped', delivered: 'Delivered', canceled: 'Canceled', refunded: 'Refunded'};
const shortDay = key => {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}).format(new Date(Date.UTC(y, m - 1, d)));
};
const cityOf = order => (order.shipTo?.place || '').replace(/\s+\d{5}(-\d{4})?$/, '').trim();
// Everything search may match, from what this phone already shows (nothing extra is fetched).
const searchText = order => [order.num, order.channel, order.status, order.shipTo?.name, order.shipTo?.place, order.tracking?.number,
  ...(order.items || []).flatMap(it => [it.title, it.variant])].filter(Boolean).join(' ').toLowerCase();

function rowThumb(item, pcs) {
  const wrap = h('span', {class: 'lo-thumb'}, photo(item));
  wrap.append(h('span', {class: 'lo-qty', 'data-multi': pcs > 1 ? '1' : '0', 'aria-hidden': 'true'}, pcs > 1 ? `×${pcs}` : '1'));
  return wrap;
}

export function mountLiveOrders(hostElement, {
  endpoint = new URL('../api/orders', import.meta.url).href,
  camBase = new URL('../cam/', import.meta.url).href.replace(/\/$/, ''),
  refreshMs = 60_000,
} = {}) {
  if (!cssLoaded) {
    cssLoaded = true;
    document.head.append(h('link', {rel: 'stylesheet', href: new URL('./orders-live.css', import.meta.url).href}));
  }
  const root = h('section', {class: 'lo', 'aria-label': 'Live orders', 'data-state': 'loading'});
  // Line 1: "Orders" + a short status. Line 2: the one button row. Then one scroll: notes, live list, practice list.
  const line = h('span', {class: 'lo-sub', role: 'status', 'aria-live': 'polite', text: 'Loading…'});
  const title = h('div', {class: 'lo-head'}, h('strong', {text: 'Orders'}), line);
  const refreshBtn = h('button', {type: 'button', class: 'lo-refresh', 'aria-label': 'Refresh live orders', text: 'Refresh',
    onclick: () => load(true)});
  const signIn = h('a', {class: 'lo-signin', href: '#', text: 'Sign in'});
  signIn.hidden = true;
  // A whole-page visit, as the camera does (Cloudflare's sign-in page cannot sit inside a frame).
  signIn.addEventListener('click', e => { e.preventDefault(); location.assign(signInHref()); });
  refreshBtn.replaceChildren(icon('refresh'), h('span', {text: 'Refresh'}));
  signIn.replaceChildren(icon('signin'), h('span', {text: 'Sign in'}));
  // E1: the search box, then the buttons. The box takes all the room the buttons leave (Anthony: "make search box longer").
  const query = h('input', {type: 'search', class: 'lo-q', placeholder: 'Search orders', enterkeyhint: 'search',
    autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Search orders by number, item, name or city'});
  const clearBtn = h('button', {type: 'button', class: 'lo-qclear', 'aria-label': 'Clear search', hidden: true}, icon('clear'));
  const search = h('label', {class: 'lo-search'}, icon('search'), query, clearBtn);
  const toolSlot = h('span', {class: 'lo-toolslot'});
  const tools = h('div', {class: 'lo-tools', role: 'group', 'aria-label': 'Order tools'}, search, toolSlot, refreshBtn, signIn);
  const status = h('div', {class: 'lo-status'});
  const list = h('div', {class: 'lo-list', 'aria-label': 'Open orders by when they ship'});
  const noMatch = h('p', {class: 'lo-empty lo-nomatch', hidden: true});
  const extraSlot = h('div', {class: 'lo-extra'});
  const scroll = h('div', {class: 'lo-scroll'}, status, list, noMatch, extraSlot);
  root.append(tools, title, scroll);
  const opened = new Set(); // rows opened by a tap stay open when the list refreshes

  let state = 'loading', data = null, timer = 0, busy = false, lastLoad = 0;
  const setState = next => { state = next; root.dataset.state = next; signIn.hidden = next !== 'signin'; };
  const notify = () => root.dispatchEvent(new CustomEvent('liveorders', {bubbles: true, detail: {state, count: data?.count ?? null}}));
  // The status line: short words, a tone for its color, and the whole text as a tooltip when the phone cuts it off.
  const setLine = (parts, tone = '') => { line.replaceChildren(...parts); line.dataset.tone = tone; line.title = line.textContent; };
  const count = (n, words, flag) => h('span', {class: 'lo-n', 'data-flag': flag || null}, h('b', {text: String(n)}), ` ${words}`);

  function signInHref() {
    return `${camBase}/login?back=${encodeURIComponent(location.pathname + location.search)}`;
  }
  function showSignIn() {
    setState('signin'); data = null; list.replaceChildren(); status.replaceChildren();
    setLine(['Sign in for live orders'], 'quiet');
    notify();
  }
  function showMessage(kind, text) {
    setState(kind); status.replaceChildren();
    setLine([text], kind === 'none' ? 'quiet' : 'warn');
    notify();
  }
  function showList(json) {
    data = json; setState('live');
    const today = dayKey(new Date());
    const all = Array.isArray(json.orders) ? json.orders : [];
    // Real orders (orders-full.mjs) carry `open`: open ones are the list; shipped and closed ones go in a fold-out.
    const orders = all.filter(o => o.open !== false), done = all.filter(o => o.open === false);
    const shipToday = orders.filter(o => o.shipBy === today).length;
    const late = orders.filter(o => o.shipBy && o.shipBy < today).length;
    const labels = orders.filter(o => o.label).length;
    const read = json.readAt ? new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit'}).format(new Date(json.readAt)) : '';
    refreshBtn.title = read ? `Live from Gabe's shop · updated ${read}` : 'Live from Gabe\'s shop';
    // The orders service's own banner ("Hub is down, using backup (Shopify only)") or the hub's last copy goes first.
    const lead = json.banner || (json.stale ? 'Hub not answering · last copy' : '');
    setLine([...(lead ? [h('b', {class: 'lo-lead', text: lead}), ' · '] : []),
      count(orders.length, 'open'), ' · ', count(shipToday, 'today', shipToday ? 'hot' : ''), ' · ',
      count(late, 'late', late ? 'bad' : ''), ' · ', count(`${labels}/${orders.length}`, 'labels')], lead ? 'warn' : '');
    status.replaceChildren(...(json.staleChannels?.includes('tiktok') ? [h('p', {class: 'lo-note', text: 'TikTok orders may be behind (the TikTok feed is stale).'})] : []));
    const refreshSoon = () => setTimeout(() => load(true), 1500);
    // The full card (as before the picked layout), shown under a row when it is tapped open.
    const card = o => {
      const c = orderCard(o, today, orderRow(o, today).querySelector('.lo-guide'));
      if (o.status) c.append(orderExtras(o, json, {base: endpoint, refresh: refreshSoon}));
      return c;
    };
    // C2: one compact row per order; Buy label on the row, everything else one tap away.
    const row = raw => {
      const o = applyRecent(raw); // a label bought from this phone shows at once, before the hub list catches up
      const items = o.items?.length ? o.items : [{title: 'Items not listed', variant: '', qty: 1, photo: null}];
      const pcs = items.reduce((n, it) => n + (it.qty || 1), 0) || 1;
      const group = groupOf(o, today), key = String(o.ref ?? o.num);
      const where = [o.num.startsWith(o.channel) ? '' : o.channel, cityOf(o)].filter(Boolean);
      const line = [o.num, ...where].join(' · ');
      const detailId = `lo-d-${key.replace(/[^\w-]/g, '')}`;
      const main = h('button', {type: 'button', class: 'lo-rmain', 'aria-expanded': 'false', 'aria-controls': detailId},
        rowThumb(items[0], pcs),
        h('span', {class: 'lo-rtext'},
          h('strong', {class: 'lo-rtitle'}, items[0].title, items.length > 1 ? h('small', {text: ` +${items.length - 1} more`}) : null),
          h('span', {class: 'lo-rline'}, group === 'coming' && o.open !== false && o.shipBy ? h('b', {text: `${shortDay(o.shipBy)} · `}) : null, line)));
      let side;
      if (o.open !== false && o.buyable && json.labelBuy && json.labelBuy !== 'off') {
        side = h('button', {type: 'button', class: 'lo-buy', 'aria-label': `Buy shipping label for order ${o.num}`,
          text: json.labelBuy === 'hub' ? 'Buy label' : 'Practice label', onclick: () => openBuySheet(o, json.labelBuy, {base: endpoint, refresh: refreshSoon})});
      } else if (o.open === false) side = h('span', {class: 'lo-pill', 'data-k': 'closed', text: CLOSED[o.status] || 'Closed'});
      else if (o.label) side = h('span', {class: 'lo-pill', 'data-k': 'bought', text: 'Label bought'});
      else if (o.channel === 'TikTok') side = h('span', {class: 'lo-pill', 'data-k': 'tiktok', text: 'TikTok label'});
      else side = h('span', {class: 'lo-pill', 'data-k': 'none', text: 'No label'});
      const detail = h('div', {class: 'lo-detail', id: detailId, hidden: true});
      const el = h('article', {class: 'lo-row', 'data-when': group, 'data-key': key, 'data-q': searchText(o),
        'aria-label': `Order ${o.num}: ${pcs} item${pcs === 1 ? '' : 's'}, ${shipInfo(o.shipBy, today).text}, ${o.label ? 'label on file' : 'no label yet'}`},
        main, side, detail);
      const setOpen = open => {
        main.setAttribute('aria-expanded', String(open)); detail.hidden = !open; el.toggleAttribute('data-open', open);
        if (open && !detail.firstChild) detail.append(card(o));
        if (open) opened.add(key); else opened.delete(key);
      };
      main.addEventListener('click', () => setOpen(detail.hidden));
      if (opened.has(key)) setOpen(true);
      return el;
    };
    const groups = GROUPS.map(([id, words]) => {
      const rows = orders.filter(o => groupOf(o, today) === id).map(row);
      if (!rows.length) return null;
      return h('section', {class: 'lo-group', 'data-group': id, 'aria-label': words},
        h('h3', {class: 'lo-gh'}, h('span', {text: words}), h('span', {class: 'lo-gn', 'data-total': rows.length, text: String(rows.length)})), rows);
    }).filter(Boolean);
    list.replaceChildren(...(orders.length ? groups : [h('p', {class: 'lo-empty', text: 'No open orders right now.'})]),
      ...(done.length ? [h('details', {class: 'lo-shipped'},
        h('summary', {text: `Shipped and closed · last ${json.days || 21} days (${done.length})`}), h('div', {class: 'lo-group'}, done.map(row)))] : []));
    filter();
    notify();
  }

  // Search: every word must appear. Rows, groups, the shipped fold-out and the practice orders all follow it.
  function filter() {
    const words = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    clearBtn.hidden = !query.value;
    const hit = text => words.every(w => text.includes(w));
    let shown = 0;
    for (const r of list.querySelectorAll('.lo-row')) { const ok = hit(r.dataset.q || ''); r.hidden = !ok; if (ok) shown++; }
    for (const g of list.querySelectorAll('section.lo-group')) {
      const rows = g.querySelectorAll('.lo-row'), n = [...rows].filter(r => !r.hidden).length, gn = g.querySelector('.lo-gn');
      g.hidden = !n;
      if (gn) gn.textContent = words.length ? `${n} of ${gn.dataset.total}` : gn.dataset.total;
    }
    const fold = list.querySelector('.lo-shipped');
    if (fold) { const n = [...fold.querySelectorAll('.lo-row')].filter(r => !r.hidden).length; fold.hidden = Boolean(words.length) && !n; if (words.length && n) fold.open = true; }
    for (const p of extraSlot.querySelectorAll('.order-line')) { const ok = hit(p.textContent.toLowerCase()); p.hidden = !ok; if (ok) shown++; }
    noMatch.hidden = !words.length || shown > 0;
    noMatch.textContent = `No orders match “${query.value.trim()}”.`;
  }
  query.addEventListener('input', filter);
  query.addEventListener('keydown', e => { if (e.key === 'Enter') query.blur(); if (e.key === 'Escape') { query.value = ''; filter(); } });
  clearBtn.addEventListener('click', e => { e.preventDefault(); query.value = ''; filter(); query.focus(); });

  async function load(force = false) {
    if (busy || (!force && Date.now() - lastLoad < 15_000 && state === 'live')) return;
    busy = true; refreshBtn.disabled = true;
    if (state !== 'live') { setState('loading'); setLine(['Loading…'], 'quiet'); }
    try {
      let r;
      try { r = await fetch(endpoint, {credentials: 'same-origin', redirect: 'manual', cache: 'no-store', headers: {Accept: 'application/json'}}); }
      catch { showSignIn(); return; }                                          // network failure: same as signed out
      if (r.type === 'opaqueredirect' || [301, 302, 303, 307, 308, 401, 403].includes(r.status)) { showSignIn(); return; }
      const isJson = (r.headers.get('content-type') || '').includes('json');
      if (r.status === 404 || !isJson) { showMessage('none', 'Not on this copy of the app'); return; }
      const json = await r.json().catch(() => null);
      if (!r.ok || !json?.ok) {
        if (data) { showList({...data, stale: true}); return; }
        // No key on this app yet (orders-full.mjs answers `locked`). The practice orders below stay open in the meantime.
        if (json?.locked) { setState('error'); root.dataset.locked = ''; list.replaceChildren(); status.replaceChildren(); setLine(['Waiting for hub key'], 'warn'); notify(); return; }
        showMessage('error', 'Reconnecting… tap Refresh'); return;
      }
      delete root.dataset.locked;
      lastLoad = Date.now();
      showList(json);
    } finally { busy = false; refreshBtn.disabled = false; }
  }

  // Refresh every minute while the list is on screen and the page is visible.
  timer = setInterval(() => { if (root.isConnected && !document.hidden && ['live', 'error'].includes(state)) load(true); }, refreshMs);
  const onVisible = () => { if (!document.hidden && root.isConnected && state === 'live' && Date.now() - lastLoad > refreshMs) load(true); };
  document.addEventListener('visibilitychange', onVisible);

  const api = {
    el: root,
    attach(host) { if (host && root.parentNode !== host) host.append(root); return api; },
    // The dock is re-drawn on each render, so its buttons and practice list come in fresh each time and replace the last ones.
    tools(nodes) {
      // E1 buttons: icon over one short word. Practice pack shows "Practice" (its full name stays as its label).
      for (const b of nodes || []) {
        if (b.dataset?.action === 'practiceOrders' && !b.querySelector('svg')) {
          b.setAttribute('aria-label', 'Practice pack'); b.replaceChildren(icon('box'), h('span', {text: 'Practice'}));
        }
      }
      toolSlot.replaceChildren(...(nodes || [])); return api;
    },
    extra(nodes) { extraSlot.replaceChildren(...(nodes || [])); filter(); return api; },
    refresh: () => load(true),
    state: () => state,
    data: () => data,
    // The 3D TV board's ticket format ({id, title, quantity, status}), or null when no live list is showing.
    tickets() {
      if (state !== 'live' || !data) return null;
      const today = dayKey(new Date());
      return data.orders.filter(o => o.open !== false).map(o => ({id: o.num.replace(/^#/, '').replace(/^Marketplace order /, 'MKT-'), title: o.items[0]?.title || 'Order',
        quantity: o.items.reduce((n, it) => n + (it.qty || 1), 0) || 1, status: shipInfo(o.shipBy, today).text}));
    },
    destroy() { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); root.remove(); },
  };
  if (hostElement) hostElement.append(root);
  load(true);
  return api;
}
