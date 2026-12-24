// SWEATSHOP Build 19: photo order cards for the Orders tab (20 Dec 2026, Claude vgabe-preview side session).
// Anthony, 20 Dec 2026 (summary, relayed by orchestrator 3): "The orders should show the picture and the number of items in
// the bottom right corner of each picture. Whatever changed, bring it back." The design is the one from the Gemini 4
// Virtual Gabe rebuild (Ask Gabe's order cards): the real store photo on every item, a small white "1" chip for single
// items, a big yellow "×2 / ×3" badge at the bottom right for multiples, 4 photos across for 2-4 products, and a
// "+N / All M" tile that opens the rest for 5 or more.
//
// Input is the cleaned live order from /api/orders (orders-live-handler.mjs): {num, channel, shipBy, label, items:
// [{title, variant, qty, photo}]}. No names, addresses, prices or tracking numbers exist in it, and none are added here.
//
// Also: hubLockedNote(), the friendly card for when Gabe's order hub answers "locked" (it needs its read-only key,
// secret SHOP_HUB_READ_KEY, on this app's Worker).

const svgNS = 'http://www.w3.org/2000/svg';
document.head.append(Object.assign(document.createElement('link'),
  {rel: 'stylesheet', href: new URL('./order-cards.css', import.meta.url).href}));

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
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
const okPhoto = url => typeof url === 'string' && /^https:\/\//.test(url);
const qtyOf = it => Math.max(1, Math.round(Number(it?.qty)) || 1);

// Product photo with its quantity badge in the bottom right corner.
function thumb(item) {
  const qty = qtyOf(item);
  const wrap = h('span', {class: 'oc-thumb'});
  const noPhoto = () => { wrap.querySelector('img')?.remove(); wrap.prepend(boxIcon()); wrap.classList.add('oc-nophoto'); };
  if (okPhoto(item.photo)) {
    const img = h('img', {alt: '', draggable: 'false', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer'});
    img.addEventListener('error', noPhoto, {once: true});
    img.src = item.photo;
    wrap.append(img);
  } else noPhoto();
  wrap.append(h('span', {class: 'oc-qty', 'data-multi': qty > 1 ? '1' : '0', 'aria-label': `Quantity ${qty}`}, qty > 1 ? `×${qty}` : '1'));
  return wrap;
}

const dayName = key => {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric'}).format(new Date(Date.UTC(y, m - 1, d)));
};

// order: cleaned live order; today: 'YYYY-MM-DD' in the shop's time zone; extra: optional element added at the bottom
// (the Orders tab passes its "How to put this together" buttons).
export function orderCard(order, today, extra = null) {
  const items = order.items?.length ? order.items : [{title: 'Items not listed', variant: '', qty: 1, photo: null}];
  const pcs = items.reduce((n, it) => n + qtyOf(it), 0);
  const when = !order.shipBy ? 'none' : order.shipBy < today ? 'late' : order.shipBy === today ? 'today' : 'later';
  const num = order.num;
  const meta = [order.num.startsWith(order.channel) ? '' : order.channel];
  if (items.length > 1) meta.push(`${items.length} products · ${pcs} pcs`);
  if (when === 'later') meta.push(`Ship by ${dayName(order.shipBy)}`);
  if (when === 'late') meta.push(`was due ${dayName(order.shipBy)}`);
  const card = h('article', {class: 'oc-card', 'data-when': when,
    'aria-label': `Order ${num}: ${pcs} item${pcs === 1 ? '' : 's'}${when === 'late' ? ', late' : when === 'today' ? ', ships today' : ''}, ${order.label ? 'label on file' : 'no label yet'}`});
  let expanded = false;
  // "How to put this together" buttons (assembly guide, from orders-live.mjs): one product -> under its title; several
  // products -> a small "How to build" button under each photo (full name stays in aria-label). Any button that does
  // not match an item stays in a row at the bottom.
  const guides = extra ? [...extra.querySelectorAll('[data-guide],[data-guide-title]')] : [];
  const guideFor = items.map(it => {
    const k = guides.findIndex(g => g.dataset.guideTitle === it.title);
    return k < 0 ? null : guides.splice(k, 1)[0];
  });
  if (items.length > 1) for (const g of guideFor) if (g) { g.classList.add('oc-guide-mini'); g.textContent = 'How to build'; }

  function draw() {
    const pills = h('span', {class: 'oc-pills'},
      when === 'late' ? h('span', {class: 'oc-pill red', text: 'Late'}) : when === 'today' ? h('span', {class: 'oc-pill green', text: 'Today'}) : null,
      h('span', {class: `oc-pill ${order.label ? 'green' : 'amber'}`, text: order.label ? 'Label OK' : 'No label'}));
    const head = h('div', {class: 'oc-head'},
      h('span', {class: 'oc-id'}, h('strong', {text: num}), meta.filter(Boolean).length ? h('span', {text: meta.filter(Boolean).join(' · ')}) : null),
      pills);
    const body = [];
    if (items.length === 1) {
      const it = items[0];
      body.push(h('div', {class: 'oc-single'}, thumb(it),
        h('span', {class: 'oc-single-info'}, h('strong', {text: it.title}), it.variant ? h('small', {text: it.variant}) : null,
          guideFor[0] ? h('span', {class: 'oc-guide'}, guideFor[0]) : null)));
    } else {
      const collapse = !expanded && items.length > 4;
      const shown = collapse ? items.slice(0, 3) : items;
      const grid = h('div', {class: 'oc-grid'}, shown.map((it, k) => h('span', {class: 'oc-tile',
        title: `${qtyOf(it)}× ${it.title}${it.variant ? ` (${it.variant})` : ''}`}, thumb(it),
        h('span', {class: 'oc-cap', text: it.variant ? `${it.title} · ${it.variant}` : it.title}), guideFor[k])));
      if (collapse) {
        const next = items[3];
        const more = h('button', {type: 'button', class: 'oc-more', 'aria-label': `Show all ${items.length} products in order ${num}`},
          okPhoto(next?.photo) ? h('img', {src: next.photo, alt: '', referrerpolicy: 'no-referrer'}) : null,
          h('span', {class: 'oc-more-text'}, h('b', {text: `+${items.length - 3}`}), h('small', {text: `All ${items.length}`})));
        more.addEventListener('click', () => { expanded = true; draw(); });
        grid.append(h('span', {class: 'oc-tile'}, more, h('span', {class: 'oc-cap oc-cap-more', text: 'Tap to view'})));
      }
      body.push(grid);
      if (expanded) {
        const less = h('button', {type: 'button', class: 'oc-less', text: `Show less (${items.length} products)`});
        less.addEventListener('click', () => { expanded = false; draw(); });
        body.push(less);
      }
    }
    card.replaceChildren(head, ...body, ...(guides.length ? [h('span', {class: 'oc-guide'}, guides)] : []));
  }
  draw();
  return card;
}

// Gabe's order hub answered "locked" (401/403): it needs its read-only key on this app's Worker.
export function hubLockedNote() {
  return h('div', {class: 'oc-locked', role: 'note'},
    h('strong', {text: 'Live orders: waiting for the hub key'}),
    h('p', {text: 'Gabe\'s order hub now needs a read-only key for this app. Until it\'s added, the orders below are practice samples, not real orders.'}));
}
