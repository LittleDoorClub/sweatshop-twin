// employee-orders.mjs — GET /api/orders for the employee app (21 Dec 2026, Claude orders-labels session).
//
// Practice orders only, for now. Whale, 20 Dec 2026 10:58 PM ET (relayed by orchestrator 3): approval for live orders
// "isn't verified yet"; "Please use fictional orders and mock purchases for now." So this Worker never calls Gabe's shop
// hub. It answers {locked, practice}, and the app shows its made-up practice orders.
//
// Ready for the feed Whale proposed: a read-only feed with order reference, item, variant, quantity, status and
// assembly steps; "Customer details stay in Dallas"; "Gabe's team can configure any approved connection on the server.
// No keys need to change hands." When that feed is approved, its address goes in the Worker variable ASSEMBLY_FEED_URL.
// Only then does this file read it: one GET, and only those six fields pass through to the app.
//
// The host Worker checks the PIN first and passes {authorized}. No PIN -> 403.

const headers = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'};
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers});
const TTL_MS = 60_000;
const text = (v, n) => { const t = String(v ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const pick = (row, names) => { for (const k of names) if (row?.[k] != null && row[k] !== '') return row[k]; return null; };

// One feed row in, only the six fields out. Rows that share an order reference become one order with several items.
export function fromFeed(data) {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.orders) ? data.orders : Array.isArray(data?.rows) ? data.rows : [];
  const byRef = new Map();
  for (const row of rows.slice(0, 500)) {
    const ref = text(pick(row, ['order_ref', 'orderRef', 'ref', 'order']), 30);
    if (!/^[#A-Za-z0-9-]{1,30}$/.test(ref)) continue;                       // a plain reference only, never free text
    const lines = Array.isArray(row.items) ? row.items : [row];
    const order = byRef.get(ref) || {num: ref.startsWith('#') ? ref : `#${ref}`, channel: '', shipBy: null, label: false,
      status: text(pick(row, ['status']), 40), items: []};
    for (const it of lines.slice(0, 20)) {
      const steps = pick(it, ['assembly_steps', 'assemblySteps', 'steps']);
      order.items.push({
        title: text(pick(it, ['item', 'title', 'product']), 80) || 'Item',
        variant: text(pick(it, ['variant']), 50),
        qty: Math.max(1, Math.min(999, Math.round(Number(pick(it, ['qty', 'quantity']))) || 1)),
        photo: null,
        steps: (Array.isArray(steps) ? steps : []).slice(0, 40).map(s => text(s, 200)).filter(Boolean),
      });
    }
    byRef.set(ref, order);
  }
  const orders = [...byRef.values()];
  return {ok: true, readAt: new Date().toISOString(), count: orders.length, staleChannels: [], orders};
}

let cache = null;
export async function ordersRoute(request, env = {}, {authorized = false} = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('GET only', {status: 405, headers: {...headers, Allow: 'GET, HEAD'}});
  if (!authorized) return json({ok: false, signin: true, error: 'PIN required'}, 403);
  if (!env.ASSEMBLY_FEED_URL) return json({ok: false, locked: true, practice: true, error: 'Live orders are not switched on in this app yet'});
  if (!cache || Date.now() - cache.at > TTL_MS) {
    try {
      const res = await fetch(env.ASSEMBLY_FEED_URL, {method: 'GET', redirect: 'manual', headers: {Accept: 'application/json'}});
      if (!res.ok) throw new Error(`feed status ${res.status}`);
      cache = {at: Date.now(), value: fromFeed(await res.json())};
    } catch {
      if (!cache) return json({ok: false, error: 'The order feed did not answer'}, 502);
    }
  }
  return request.method === 'HEAD' ? new Response(null, {status: 200, headers}) : json(cache.value);
}
