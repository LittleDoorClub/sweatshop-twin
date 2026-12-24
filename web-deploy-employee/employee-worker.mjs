// SWEATSHOP employee app (Build 19, employee edition). 21 Dec 2026, Claude orders-labels side session, for orchestrator 3.
// Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3): the employee version of the app has the printer cameras,
// practice prints and the current orders, and nothing else of the shop's private side.
// Anthony, 20 Dec 2026 (summary, relayed): all of the employees get the app and type a PIN code; no Google sign-in.
//
// Every page, file and API here needs a valid PIN session (employee-desk.mjs) except the PIN screen itself and
// POST /api/pin. Routes:
//   POST /api/pin, /api/pin/out   PIN sign-in / sign-out
//   GET  /api/me                  {signedIn, name, canControl: false}; 403 without a PIN session
//   GET  /api/orders              real orders from Gabe's order hub (orders-full.mjs; no money in this app)
//   POST /api/orders/rates, /buy  "label already bought?" check, rates, and the label buy (orders-full.mjs)
//   GET/POST /api/worklog         who is printing / packing which order (PIN name from the session)
//   GET  everything else          the packed app (workshop/); signed out: the PIN screen for pages, 403 for files
// There is no other route: anything else under /api/ answers 404, and only GET and HEAD reach the files.
import {pinRoute, pinSession, pinPage, worklogRoute} from './employee-desk.mjs';
import {doorRoute} from './door-route.mjs'; // printer cameras + status through the private tunnel, shop printers only (21 Dec 2026, Claude printer-cams-slicing)
export {EmployeeDesk} from './employee-desk.mjs';
import {ordersRoute} from './orders-full.mjs'; // real orders + labels, all three apps (21 Dec 2026, Claude orders-labels)

const protection = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
};
const reply = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {status, headers: {...protection, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra}});
const wantsPage = request => request.method === 'GET' &&
  (request.headers.get('Sec-Fetch-Dest') === 'document' || (request.headers.get('Accept') || '').includes('text/html'));

// The beta review account uses the existing Practice pack workflow with sample orders.
function reviewData(request, path) {
  if (path === '/api/orders' && request.method === 'GET') {
    return reply({ok: true, orders: [], count: 0, listed: 0, days: 14, staleChannels: [],
      readAt: new Date().toISOString(), labelBuy: 'off'});
  }
  if (path === '/api/worklog' && request.method === 'GET') {
    return reply({ok: true, me: 'Beta Reviewer', log: []});
  }
  if (path === '/api' || path.startsWith('/api/') || path === '/door' || path.startsWith('/door/')) {
    return reply({error: 'Not found'}, 404);
  }
  return null;
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/api/pin' || path === '/api/pin/out') return pinRoute(request, env, protection);
    const session = await pinSession(request, env);
    const who = session ? String(session.name) : null;
    if (path === '/api/me') {
      if (request.method !== 'GET') return reply({error: 'GET only'}, 405, {Allow: 'GET'});
      return who ? reply({signedIn: true, name: who, canControl: false}) : reply({signedIn: false, signin: true}, 403);
    }
    if (session?.review) {
      const response = reviewData(request, path);
      if (response) return response;
    } else if (path === '/api/orders' || path.startsWith('/api/orders/')) {
      return (await ordersRoute(request, env, {authorized: Boolean(who), money: false, edition: 'employee', actor: who})) ?? reply({error: 'Not found'}, 404);
    }
    if (path === '/api/worklog') return worklogRoute(request, env, protection, who);
    // Printer cameras and status (21 Dec 2026; Anthony, 21 Dec 2026, relayed by orchestrator 3: employees see the printer
    // cameras, the shop's printers only, no print control). PIN session needed; door-route.mjs, shopOnly.
    if (path === '/door' || path.startsWith('/door/')) return doorRoute(request, env, new URL(request.url), {allowed: Boolean(who), shopOnly: true, protection});
    if (path === '/api' || path.startsWith('/api/')) return reply({error: 'Not found'}, 404);
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', {status: 405, headers: {...protection, Allow: 'GET, HEAD'}});
    if (!who) {
      if (wantsPage(request)) return pinPage(protection);
      return new Response('PIN required.', {status: 403, headers: {...protection, 'Content-Type': 'text/plain; charset=utf-8'}});
    }
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    for (const [key, value] of Object.entries(protection)) headers.set(key, value);
    headers.delete('Access-Control-Allow-Origin');
    // Packed files under /static/ and /static/m/ carry a content hash in their name, so the signed-in phone keeps them
    // (same rule as Gabe's Worker). The PIN check above still runs on every request.
    if (asset.status === 200 && /^\/static\/(?:m\/)?[^/]+-[0-9a-f]{16}\.[a-z0-9]+$/.test(path)) headers.set('Cache-Control', 'private, max-age=31536000, immutable');
    return new Response(asset.body, {status: asset.status, headers});
  },
};
