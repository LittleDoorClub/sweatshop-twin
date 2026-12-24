// SWEATSHOP: real-order details and the "Buy label" confirm sheet for the Orders tab (21 Dec 2026, Claude orders-labels).
// Anthony, 21 Dec 2026 (relayed by orchestrator 3): the orders should be "just as they are in Gabe's Vercel app but within
// this twin", in his app, Gabe's app and the employee app, and label buying should work.
//
// orderExtras(order, list, {base, refresh}) adds under each order card: status, ship-to, tracking (tappable), the total
// (owner apps only) and a "Buy label" button. The button opens a confirm sheet: ship-to, "Label already bought?" (checked
// fresh with the hub), parcel, rates with cost, and only then the real "Buy label · $x.xx" tap.
// Server side: orders-full.mjs (/api/orders, /api/orders/rates, /api/orders/buy).
// v2 (21 Dec 2026, "hub + backup"): the shared orders Worker may answer from the backup (Shopify + Shippo directly while
// the hub is down). feedBanner(list) shows that at the top of the list; the sheet says which way a label would be bought.
// Label safety (21 Dec 2026, Whale's email relayed by orchestrator 4: "reprint an existing label instead of buying
// again"; "block a Buy if that record is missing or conflicts"): an open order that already has a label gets
// "Reprint label" (the existing file from POST /api/orders/label; nothing is bought), and the sheet stops with no
// Buy button when the label records don't match.

document.head.append(Object.assign(document.createElement('link'),
  {rel: 'stylesheet', href: new URL('./label-buy.css', import.meta.url).href}));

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
const STATUS = {open: 'To ship', label: 'Label bought', shipped: 'Shipped', delivered: 'Delivered', canceled: 'Canceled', refunded: 'Refunded'};
const money = a => `$${Number(a).toFixed(2)}`;
const okLink = url => typeof url === 'string' && /^https:\/\//.test(url);
// Labels bought from this phone in the last 2 minutes. The order list can come from a server copy that read the hub a
// few seconds before the buy; this keeps the card showing "Label bought" (and no Buy button) until the hub catches up.
const recent = new Map();
export function applyRecent(order) {
  const r = recent.get(order?.ref);
  if (!r || order.label || Date.now() - r.at > 120_000) return order;
  return {...order, status: order.open ? 'label' : order.status, label: true, buyable: false, tracking: order.tracking || r.tracking};
}
const remember = (order, tracking) => recent.set(order.ref, {tracking: tracking || null, at: Date.now()});

// The banner over the order list when the orders come from the backup or from the last hub copy.
export function feedBanner(list) {
  const text = list?.banner || (list?.stale ? 'The hub is not answering right now; showing its last copy.' : '');
  return text ? [h('p', {class: 'lb-banner', role: 'status', text})] : [];
}

function trackingEl(t) {
  if (!t?.number) return null;
  const text = `${t.company ? `${t.company} ` : ''}${t.number}`;
  return okLink(t.url) ? h('a', {class: 'lb-track', href: t.url, target: '_blank', rel: 'noopener noreferrer', text}) : h('span', {class: 'lb-track', text});
}

export function orderExtras(order, list, {base = new URL('../api/orders', import.meta.url).href, refresh = () => {}} = {}) {
  order = applyRecent(order);
  const box = h('div', {class: 'lb-extra'});
  const who = [order.shipTo?.name, order.shipTo?.place].filter(Boolean).join(' · ');
  box.append(h('div', {class: 'lb-line'},
    h('span', {class: 'lb-status', 'data-s': order.status, text: STATUS[order.status] || order.status}),
    order.total ? h('span', {class: 'lb-total', text: money(order.total)}) : null,
    order.date ? h('span', {class: 'lb-date', text: `Ordered ${order.date.slice(5).replace('-', '/')}`}) : null));
  if (who) box.append(h('div', {class: 'lb-ship'}, h('small', {text: 'Ship to'}), h('span', {text: who})));
  const t = trackingEl(order.tracking);
  if (t) box.append(h('div', {class: 'lb-ship'}, h('small', {text: 'Tracking'}), t));
  if (order.labelActivity?.length) {
    const events = order.labelActivity.map(event => {
      const action = event.action === 'bought' ? 'bought the label' : 'confirmed it printed';
      const time = new Date(event.at).toLocaleString([], {dateStyle: 'short', timeStyle: 'short'});
      return h('li', {text: `${event.actor} ${action} · ${time}`});
    });
    box.append(h('details', {class: 'lb-note'}, h('summary', {text: 'Label activity'}), h('ul', {}, events)));
  }
  if (order.labelNote) box.append(h('p', {class: 'lb-note', text: order.labelNote}));
  if (order.label && !['canceled', 'refunded'].includes(order.status) && list?.labelBuy === 'hub') {
    box.append(h('button', {type: 'button', class: 'lb-reprint', text: 'Reprint label', onclick: () => openReprintSheet(order, {base, refresh})}));
  }
  if (order.buyable && list?.labelBuy && list.labelBuy !== 'off') {
    const btn = h('button', {type: 'button', class: 'lb-buy', text: list.labelBuy === 'hub' ? 'Buy label' : 'Buy label (practice)'});
    btn.addEventListener('click', () => openBuySheet(order, list.labelBuy, {base, refresh}));
    box.append(btn);
  } else if (order.open && !order.label && order.channel === 'TikTok') {
    box.append(h('p', {class: 'lb-note', text: 'TikTok makes the label for this order.'}));
  }
  return box;
}

async function post(url, body) {
  const r = await fetch(url, {method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: {'Content-Type': 'application/json', Accept: 'application/json'}, body: JSON.stringify(body)});
  const json = await r.json().catch(() => null);
  return {status: r.status, json: json || {ok: false, error: `The app answered ${r.status}`}};
}

function labelFile(j, base, refresh, text) {
  const link = h('a', {class: 'lb-open lb-reprint-go', href: j.labelUrl, target: '_blank', rel: 'noopener noreferrer', text});
  if (!j.printTicket) return [link];
  const result = h('small', {role: 'status'});
  const confirm = h('button', {class: 'lb-buy', type: 'button', hidden: true, text: 'Confirm label printed'});
  link.addEventListener('click', () => { confirm.hidden = false; });
  confirm.addEventListener('click', async () => {
    confirm.disabled = true;
    try {
      const {json} = await post(`${base}/printed`, {printTicket: j.printTicket});
      if (!json.ok) throw new Error(json.error || 'Print confirmation could not be saved.');
      confirm.hidden = true;
      result.textContent = 'Print confirmation saved.';
      refresh();
    } catch (error) {
      result.textContent = error.message || 'Print confirmation could not be saved.';
      confirm.disabled = false;
    }
  });
  return [link, confirm, result];
}

// Fills el with a link to the existing label's file (POST /label). Never buys.
async function fillReprint(el, order, base, refresh) {
  el.dataset.s = 'wait';
  el.replaceChildren(h('span', {text: 'Finding the label file…'}));
  let j;
  try { j = (await post(`${base}/label`, {order: order.ref})).json; } catch { j = {ok: false, error: 'The app could not reach the orders service.'}; }
  if (j.ok && okLink(j.labelUrl)) {
    el.dataset.s = 'ok';
    el.replaceChildren(...labelFile(j, base, refresh, 'Open label to print'),
      h('small', {text: `From ${j.from || 'the label record'}.`}));
  } else {
    el.dataset.s = 'err';
    el.replaceChildren(h('span', {text: j.error || 'No label file was found.'}));
  }
}

// "Reprint label" on an order that already has one: shows the existing file; there is no Buy button here.
export function openReprintSheet(order, {base, refresh = () => {}}) {
  const dlg = h('dialog', {class: 'lb-sheet', 'aria-label': `Reprint label for order ${order.num}`});
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  const box = h('div', {class: 'lb-reprint-box', role: 'status', 'aria-live': 'polite'});
  const t = trackingEl(order.tracking);
  dlg.append(...[
    h('div', {class: 'lb-head'}, h('strong', {text: `Reprint label · ${order.num}`}), h('span', {class: 'lb-mode', 'data-real': '0', text: 'Nothing new is bought'})),
    h('div', {class: 'lb-ship'}, h('small', {text: 'Ship to'}),
      h('span', {text: [order.shipTo?.name, order.shipTo?.place].filter(Boolean).join(' · ') || 'Not shown'})),
    t ? h('div', {class: 'lb-ship'}, h('small', {text: 'Tracking'}), t) : null,
    box, h('div', {class: 'lb-actions'}, h('button', {type: 'button', class: 'lb-cancel', text: 'Close', onclick: close}))].filter(Boolean));
  document.body.append(dlg);
  dlg.showModal();
  fillReprint(box, order, base, refresh);
}

export function openBuySheet(order, mode, {base, refresh}) {
  const real = mode === 'hub';
  const dlg = h('dialog', {class: 'lb-sheet', 'aria-label': `Buy shipping label for order ${order.num}`});
  const close = () => { dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', e => { e.preventDefault(); if (!dlg.dataset.busy) close(); });
  const check = h('div', {class: 'lb-check', 'data-s': 'wait'}, h('strong', {text: 'Label already bought?'}), h('span', {text: 'Checking with Gabe\'s order hub…'}));
  const parcel = h('p', {class: 'lb-parcel'});
  const rates = h('div', {class: 'lb-rates', role: 'radiogroup', 'aria-label': 'Shipping rates'});
  const result = h('div', {class: 'lb-result', role: 'status', 'aria-live': 'polite'});
  const reprint = h('div', {class: 'lb-reprint-box', role: 'status', 'aria-live': 'polite'});
  const cancel = h('button', {type: 'button', class: 'lb-cancel', text: 'Cancel', onclick: () => { if (!dlg.dataset.busy) close(); }});
  const buy = h('button', {type: 'button', class: 'lb-go', disabled: true, text: 'Buy label'});
  const pcs = order.items.reduce((n, it) => n + (it.qty || 1), 0);
  dlg.append(
    h('div', {class: 'lb-head'}, h('strong', {text: `Buy label · ${order.num}`}),
      h('span', {class: 'lb-mode', 'data-real': real ? '1' : '0', text: real ? 'Real purchase on Gabe\'s Shippo' : 'Practice: nothing is bought'})),
    h('div', {class: 'lb-ship'}, h('small', {text: 'Ship to'}),
      h('span', {text: [order.shipTo?.name, order.shipTo?.place].filter(Boolean).join(' · ') || 'Not shown'})),
    h('div', {class: 'lb-ship'}, h('small', {text: 'In the box'}), h('span', {text: `${pcs} piece${pcs === 1 ? '' : 's'} · ${order.items.map(it => it.title).slice(0, 3).join(', ')}${order.items.length > 3 ? '…' : ''}`})),
    check, reprint, parcel, rates, result, h('div', {class: 'lb-actions'}, cancel, buy));
  document.body.append(dlg);
  dlg.showModal();

  let picked = null;
  const setCost = () => { buy.disabled = !picked; buy.textContent = picked ? `${real ? 'Buy label' : 'Practice buy'} · ${money(picked.amount)}` : 'Buy label'; };
  (async () => {
    const {json} = await post(`${base}/rates`, {order: order.ref});
    if (json.alreadyBought) {
      remember(order, json.tracking);
      check.dataset.s = 'yes';
      check.replaceChildren(h('strong', {text: 'Label already bought: yes'}),
        h('span', {}, 'This order already has a label', json.tracking?.number ? ': ' : '.', trackingEl(json.tracking)));
      if (json.note) check.append(h('span', {class: 'lb-warn', text: json.note}));
      buy.hidden = true; cancel.textContent = 'Close'; refresh();
      if (real) fillReprint(reprint, order, base, refresh);
      return;
    }
    if (json.conflict) {
      check.dataset.s = 'err';
      check.replaceChildren(h('strong', {text: 'Stopped: the label records don\'t match'}), h('span', {text: json.error || 'Check Gabe\'s hub before buying.'}));
      buy.hidden = true; cancel.textContent = 'Close';
      if (real) fillReprint(reprint, order, base, refresh);
      return;
    }
    if (!json.ok) {
      check.dataset.s = 'err';
      check.replaceChildren(h('strong', {text: 'Can\'t check right now'}), h('span', {text: json.error || 'Try again in a minute.'}));
      buy.hidden = true; cancel.textContent = 'Close';
      return;
    }
    check.dataset.s = 'no';
    check.replaceChildren(h('strong', {text: 'Label already bought: no'}), h('span', {text: `Checked with ${json.checkedWith || 'the hub'} just now.`}));
    if (real && json.via === 'backup') {
      const badge = dlg.querySelector('.lb-mode');
      badge.textContent = json.test ? 'Shippo TEST: nothing is charged' : 'Real purchase: backup, Gabe\'s Shippo directly (hub is down)';
      if (json.test) badge.dataset.real = '0';
    }
    parcel.textContent = json.parcel ? `Parcel: ${json.parcel}` : '';
    const list = Array.isArray(json.rates) ? json.rates : [];
    if (!list.length) { result.textContent = 'No rates came back. Try again, or buy it in Gabe\'s hub.'; return; }
    list.forEach((r, k) => {
      const input = h('input', {type: 'radio', name: `lb-rate-${order.ref}`, value: r.id, checked: k === 0});
      input.addEventListener('change', () => { picked = r; setCost(); });
      rates.append(h('label', {class: 'lb-rate'}, input,
        h('span', {class: 'lb-rate-name', text: `${r.carrier} ${r.service}`}),
        h('span', {class: 'lb-rate-days', text: r.days ? `${r.days} day${r.days === 1 ? '' : 's'}` : ''}),
        h('strong', {class: 'lb-rate-cost', text: money(r.amount)})));
    });
    picked = list[0]; setCost();
  })().catch(() => { check.dataset.s = 'err'; check.lastChild.textContent = 'The app could not reach the hub.'; buy.hidden = true; cancel.textContent = 'Close'; });

  buy.addEventListener('click', async () => {
    if (!picked || dlg.dataset.busy) return;
    dlg.dataset.busy = '1'; buy.disabled = true; cancel.disabled = true;
    rates.querySelectorAll('input').forEach(i => { i.disabled = true; });
    buy.textContent = real ? 'Buying…' : 'Practice buying…';
    let res;
    try { res = await post(`${base}/buy`, {order: order.ref, rateId: picked.id, confirm: 'BUY'}); }
    catch { res = {json: {ok: false, unknown: true, error: 'No answer. Check Gabe\'s hub before trying again.'}}; }
    delete dlg.dataset.busy; cancel.disabled = false; cancel.textContent = 'Close'; buy.hidden = true;
    const j = res.json;
    if (j.ok) {
      remember(order, j.tracking);
      result.dataset.s = 'ok';
      result.replaceChildren(h('strong', {text: j.simulated ? 'Practice label made: nothing was bought' : 'Label bought'}),
        h('span', {}, trackingEl(j.tracking)),
        ...(okLink(j.labelUrl) ? labelFile(j, base, refresh, 'Open label to print') : []));
    } else if (j.alreadyBought) {
      remember(order, j.tracking);
      result.dataset.s = 'warn';
      result.replaceChildren(h('strong', {text: 'Not bought: this order already has a label'}), h('span', {}, trackingEl(j.tracking)));
      if (real) fillReprint(reprint, order, base, refresh);
    } else if (j.conflict) {
      result.dataset.s = 'warn';
      result.replaceChildren(h('strong', {text: 'Not bought: the label records don\'t match'}), h('span', {text: j.error || 'Check Gabe\'s hub.'}));
      if (real) fillReprint(reprint, order, base, refresh);
    } else {
      result.dataset.s = 'err';
      result.replaceChildren(h('strong', {text: j.unknown ? 'Unknown: check before trying again' : 'Not bought'}), h('span', {text: j.error || 'Try again.'}));
    }
    refresh();
  });
}
