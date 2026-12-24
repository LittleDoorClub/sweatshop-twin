// Gabe's login-only SWEATSHOP (Build 19, Gabe's copy). Every request must carry a valid Cloudflare Access sign-in
// token for one of ALLOWED_EMAILS, checked here as well as by Access itself. Until Access is switched on for this
// address (ACCESS_AUDIENCE empty), everyone gets "sign-in required" and nothing else.
const protection = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Frame-Options': 'DENY',
};
let accessKeys;
const encoder = new TextEncoder();
const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), ch => ch.charCodeAt(0));
const decodeJson = value => JSON.parse(new TextDecoder().decode(decode(value)));

async function signedInEmail(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !env.ACCESS_ISSUER || !env.ACCESS_AUDIENCE || !env.ALLOWED_EMAILS || token.length > 8192) return null;
  try {
    const [headerPart, payloadPart, signature, extra] = token.split('.');
    if (!signature || extra !== undefined) return null;
    const header = decodeJson(headerPart), payload = decodeJson(payloadPart);
    const now = Math.floor(Date.now() / 1000);
    const allowed = env.ALLOWED_EMAILS.toLowerCase().split(',').map(email => email.trim());
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || payload.iss !== env.ACCESS_ISSUER ||
      !(Array.isArray(payload.aud) ? payload.aud.includes(env.ACCESS_AUDIENCE) : payload.aud === env.ACCESS_AUDIENCE) ||
      !Number.isFinite(payload.exp) || payload.exp <= now ||
      (payload.nbf !== undefined && (!Number.isFinite(payload.nbf) || payload.nbf > now)) ||
      payload.type !== 'app' || typeof payload.email !== 'string' || !allowed.includes(payload.email.toLowerCase())) return null;
    if (!accessKeys || accessKeys.issuer !== payload.iss || accessKeys.expires <= now) {
      const response = await fetch(env.ACCESS_ISSUER + '/cdn-cgi/access/certs');
      if (!response.ok) return null;
      accessKeys = {issuer: payload.iss, expires: now + 300, keys: (await response.json()).keys};
    }
    const jwk = accessKeys.keys.find(key => key.kid === header.kid);
    if (!jwk) return null;
    const algorithm = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'};
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    return await crypto.subtle.verify(algorithm, key, decode(signature), encoder.encode(headerPart + '.' + payloadPart)) ? payload.email : null;
  } catch {
    return null;
  }
}

import {askGabeRoute} from './ask-gabe-handler.mjs';
import {buildKnowledgeBlock, findProduct, searchGabsNotes} from './gabe-knowledge.mjs';
import {findReviewModel} from './product-review-library.mjs';
const findShopProduct = query => [findReviewModel(query), findProduct(query)].filter(Boolean).join('\n\n'); // members-only shop facts + product look-up for Virtual Gabe (20 Dec 2026, Claude vgabe-preview)
import {makeBrain} from './gabs-brain.mjs'; // live read-only door into GABS's Brain, off until GABS_BRAIN_URL + GABS_BRAIN_KEY are set (21 Dec 2026, Claude vgabe-preview)
import {ordersRoute} from './orders-full.mjs'; // real orders + labels, all three apps (21 Dec 2026, Claude orders-labels)
import {printRequestsRoute} from './print-requests-route.mjs'; // agent print requests (20 Dec 2026, Claude agent-print-tool)
import {doorRoute} from './door-route.mjs'; // printer cameras + status through the private tunnel (21 Dec 2026, Claude printer-cams-slicing)
import {orcaWorkspaceRoute, orcaDesktopRoute} from '../web-deploy-orca-desktop/gateway.mjs';
import {slicerGabeRoute} from './slicer-gabe-route.mjs'; // Gabe's own cloud slicer + his OrcaSlicer settings (20 Dec 2026, Claude cloud-slicer)

export default {
  async fetch(request, env, ctx) {
    // Ask Gabe (19 Dec 2026, Virtual Gabe side session): /api/ask-gabe* only after the same sign-in check as the rest
    // of the site; the route itself answers 403 when authorized is false.
    const apiPath = new URL(request.url).pathname;
    if (apiPath === '/api/ask-gabe' || apiPath.startsWith('/api/ask-gabe/')) {
      const signedIn = Boolean(await signedInEmail(request, env));
      return (await askGabeRoute(request, env, {authorized: signedIn, knowledge: query => [buildKnowledgeBlock(query), findReviewModel(query)].filter(Boolean).join('\n\n'), findProduct: findShopProduct, searchNotes: searchGabsNotes, brain: makeBrain(env, {waitUntil: ctx?.waitUntil?.bind(ctx)})})) ?? new Response('Not found', {status: 404, headers: protection});
    }
    // Live orders for the Orders tab (19 Dec 2026): same sign-in check as Ask Gabe; signed out gets 403.
    if (apiPath === '/api/orders' || apiPath.startsWith('/api/orders/')) {
      const signedIn = Boolean(await signedInEmail(request, env));
      return (await ordersRoute(request, env, {authorized: signedIn, money: true, edition: 'gabe'})) ?? new Response('Not found', {status: 404, headers: protection});
    }
    // Printer control (Anthony, 19 Dec 2026, relayed: "Only Gabe should be controlling the printers from the app right
    // now"). /api/me tells the page whether this sign-in may control; /api/printer/* is where real control goes, and it
    // refuses everyone but the control emails (CONTROL_EMAILS: Gabe's, and since 21 Dec 2026 Anthony's) here on the server. The shop bridge is not set up yet,
    // so for Gabe it answers 503 "not connected" for now.
    // Slice upload (20 Dec 2026, Claude; Anthony, 20 Dec 2026, relayed: "yes add the cameras and slice tab to both apps").
    // A signed-in person sends one model file to the shop computer's slice helper. It only makes a print file.
    if (apiPath === '/api/slice/jobs') return sliceUpload(request, env);
    // Gabe's own cloud slicer (20 Dec 2026, cloud-slicer side session; orchestrator 3 relaying Anthony: Gabe's app slices with his
    // own OrcaSlicer settings, never reachable from the public practice site). Signed in only; see slicer-gabe-route.mjs.
    if (apiPath === '/api/orca-workspace') {
      return orcaWorkspaceRoute(request, env, await signedInEmail(request, env), protection);
    }
    if (apiPath.startsWith('/orca-desktop/')) {
      return orcaDesktopRoute(request, env, await signedInEmail(request, env), protection);
    }
    if (apiPath === '/api/slicer/v1' || apiPath.startsWith('/api/slicer/v1/')) return slicerGabeRoute(request, env, {email: await signedInEmail(request, env), protection});
    if (apiPath === '/api/me' || apiPath === '/api/printer' || apiPath.startsWith('/api/printer/')) {
      const email = await signedInEmail(request, env);
      if (!email) return new Response(JSON.stringify({signin: true}), {status: 403, headers: {...protection, 'Content-Type': 'application/json'}});
      const control = String(env.CONTROL_EMAILS || '').toLowerCase().split(',').map(e => e.trim()).filter(Boolean);
      const canControl = control.includes(email.toLowerCase());
      // Anthony's safety switch (orchestrator 4 relaying Anthony, 21 Dec 2026: "I want to have a safety setting in my menu so
      // that it is simulated by default, but that if I turn that off, then I can actually print"). SAFETY_EMAILS (wrangler.jsonc)
      // names his login; the page shows the switch only when this says safety:true. Gabe's logins get no safety field.
      const safetyList = String(env.SAFETY_EMAILS || '').toLowerCase().split(',').map(e => e.trim()).filter(Boolean);
      const safety = canControl && safetyList.includes(email.toLowerCase());
      const reply = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {...protection, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
      if (apiPath === '/api/me') return request.method === 'GET' ? reply(safety ? {email, canControl, safety: true} : {email, canControl}) : reply({error: 'GET only'}, 405);
      if (!canControl) return reply({watchOnly: true, error: 'Watch only: Gabe controls the real printers'}, 403);
      return reply({connected: false, error: 'The shop bridge is not set up yet, so nothing reaches a real printer.'}, 503);
    }
    // Agent print requests (20 Dec 2026, Claude agent-print-tool; Anthony, 20 Dec 2026: "yes build the print a graboid frame thing").
    // Lists what agents prepared and records a person's taps. It never prints: Start goes from the phone to the printer door.
    if (apiPath === '/api/print-requests' || apiPath.startsWith('/api/print-requests/')) return printRequestsRoute(request, env, {email: await signedInEmail(request, env)});
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', {status: 405, headers: {...protection, Allow: 'GET, HEAD'}});
    // App-link files (19 Dec 2026): Anthony, 19 Dec 2026, said yes to letting /.well-known/ open without sign-in so the
    // Android and iPhone apps can verify this site. Only these exact files; they hold an app ID and a certificate
    // fingerprint, no secrets. Everything else stays sign-in only.
    const path = new URL(request.url).pathname;
    if (path === '/.well-known/assetlinks.json' || path === '/.well-known/apple-app-site-association') {
      const file = await env.ASSETS.fetch(request);
      if (!file.ok) return new Response('Not found', {status: 404, headers: protection});
      return new Response(file.body, {status: 200, headers: {...protection, 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300'}});
    }
    if (!(await signedInEmail(request, env))) {
      return new Response('Sign-in required. This is a private page for Gabe\'s shop.', {status: 403, headers: {...protection, 'Content-Type': 'text/plain; charset=utf-8'}});
    }
    // SkyView 1 LIVE picture (19 Dec 2026, Wyze session; Anthony: "Yes, set it up"). Same /cam/ as the public
    // practice twin, so both versions behave the same. Signed in already (checked above).
    if (path === '/cam' || path.startsWith('/cam/')) return camRoute(request, env, new URL(request.url));
    // Printer cameras and status without Tailscale (21 Dec 2026; Anthony, 21 Dec 2026, relayed: "We are going to definitely
    // do the labels and cameras without TailScale"). Signed in already (checked above). GET/HEAD of four paths; door-route.mjs.
    if (path === '/door' || path.startsWith('/door/')) return doorRoute(request, env, new URL(request.url), {allowed: true, detail: true, protection});
    const asset = await env.ASSETS.fetch(request);
    const headers = new Headers(asset.headers);
    for (const [key, value] of Object.entries(protection)) headers.set(key, value);
    headers.delete('Access-Control-Allow-Origin');
    // Speed (20 Dec 2026, Claude speed-looks; orchestrator 3 relayed Anthony: faster and better-looking). Packed files under
    // /static/ and /static/m/ carry a content hash in their name, so the signed-in browser keeps them instead of downloading
    // them again on every open (same rule as public-worker.mjs uses for /static/m/). The sign-in check above still runs on
    // every request. HTML, /, the APIs, /cam, the APK and every unhashed file stay no-store.
    if (asset.status === 200 && /^\/static\/(?:m\/)?[^/]+-[0-9a-f]{16}\.[a-z0-9]+$/.test(path)) headers.set('Cache-Control', 'private, max-age=31536000, immutable');
    if (path === '/app/SWEATSHOP.apk' && asset.ok) { headers.set('Content-Type', 'application/vnd.android.package-archive'); headers.set('Content-Disposition', 'attachment; filename="SWEATSHOP.apk"'); headers.set('Cache-Control', 'no-store'); }
    return new Response(asset.body, {status: asset.status, headers});
  },
};

// POST /api/slice/jobs -> the slice helper on the shop computer (through the same private tunnel as the cameras).
// Needed because this Worker answers 405 to POST before the /cam/ route, and camRoute passes no request body.
// Signed-out: 403. Over 100 MB: 413. Only printer, profile and name are passed on. Never reaches a printer.
async function sliceUpload(request, env) {
  const reply = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {...protection, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
  if (request.method !== 'POST') return reply({error: 'POST only'}, 405);
  if (!(await signedInEmail(request, env))) return reply({signin: true}, 403);
  if (!env.CAM) return reply({error: 'Shop link not set up'}, 503);
  const len = Number(request.headers.get('Content-Length') || 0);
  if (!len) return reply({error: 'Send the file with a Content-Length'}, 411);
  if (len > 100 * 1024 * 1024) return reply({error: 'File too big (100 MB limit)'}, 413);
  const url = new URL(request.url), keep = new URLSearchParams();
  for (const k of ['printer', 'profile', 'name']) { const v = url.searchParams.get(k); if (v && v.length < 100) keep.set(k, v); }
  let answer;
  try {
    answer = await env.CAM.fetch(new Request('http://127.0.0.1:9074/cam/slice/jobs?' + keep, {method: 'POST', body: request.body, headers: {'Content-Type': 'application/octet-stream', 'Content-Length': String(len)}}));
  } catch { return reply({error: 'The shop computer is not reachable'}, 502); }
  return new Response(answer.body, {status: answer.status, headers: {...protection, 'Content-Type': 'application/json', 'Cache-Control': 'no-store'}});
}

// /cam/login?back=/path -> back to the twin, reopening SkyView 1. /cam/<file> -> the camera link on Anthony's Mac
// through the Workers VPC binding CAM (private tunnel "sweatshop-skyview1"; no public hostname).
async function camRoute(request, env, url) {
  if (url.pathname === '/cam/login' || url.pathname === '/cam') {
    const back = url.searchParams.get('back') || '/';
    const safe = /^\/(?!\/)[^\s#]*$/.test(back) ? back : '/';
    return new Response(null, {status: 302, headers: {...protection, Location: safe + '#skyview'}});
  }
  if (!env.CAM) return new Response('Camera link not set up', {status: 503, headers: protection});
  let answer;
  try { answer = await env.CAM.fetch(new Request('http://127.0.0.1:9074' + url.pathname + url.search, {method: request.method})); }
  catch { return new Response(JSON.stringify({ok: false, streaming: false}), {status: 502, headers: {...protection, 'Content-Type': 'application/json'}}); }
  const headers = new Headers(protection);
  for (const k of ['Content-Type', 'Content-Length']) { const v = answer.headers.get(k); if (v) headers.set(k, v); }
  return new Response(answer.body, {status: answer.status, headers});
}
