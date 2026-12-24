// Cozy Twin opens the signed-in workshop, using its existing Access sign-in. The same
// identity check also protects the cameras, production models, and real print plates.
// Added 19 Dec 2026 by the Wyze session. Anthony, 19 Dec 2026: "Yes, set it up" (live camera in the app,
// behind the same sign-in as Gabe's version, only the 4 allowed emails).
// Two locks: the Cloudflare Access app "SWEATSHOP twin - SkyView 1 live camera" on /cam, and this Worker's own
// check of the Access sign-in token (issuer, app key, email on ALLOWED_EMAILS, signature).
// The picture comes through the Workers VPC binding CAM -> private tunnel "sweatshop-skyview1" -> the camera
// link on Anthony's Mac (127.0.0.1:9074, bridge/cam-link/cam-server.mjs in the Wyze folder). No public hostname.
const protection = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
};
let accessKeys;
const encoder = new TextEncoder();
const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), ch => ch.charCodeAt(0));
const decodeJson = value => JSON.parse(new TextDecoder().decode(decode(value)));

function tokenFrom(request) {
  const header = request.headers.get('Cf-Access-Jwt-Assertion');
  if (header) return header;
  const cookie = (request.headers.get('Cookie') || '').split(/;\s*/).find(c => c.startsWith('CF_Authorization='));
  return cookie ? cookie.slice('CF_Authorization='.length) : null;
}

async function signedInEmail(request, env) {
  const token = tokenFrom(request);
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

// /cam/login?back=/path : after sign-in, go back to the twin and reopen SkyView 1 (#skyview).
// /cam/<file>           : the camera link's read-only files (status, frame.jpeg, stream.m3u8, hls/*, stream.mp4).
export async function camRoute(request, env, url) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('GET only', {status: 405, headers: protection});
  if (!(await signedInEmail(request, env))) {
    return new Response(JSON.stringify({signin: true}), {status: 401, headers: {...protection, 'Content-Type': 'application/json'}});
  }
  if (url.pathname === '/cam/login' || url.pathname === '/cam') {
    const back = url.searchParams.get('back') || '/';
    let safe = '/';
    if (back.startsWith('/')) {
      try {
        const target = new URL(back, url.origin);
        if (target.origin === url.origin && !target.pathname.startsWith('//')) safe = target.pathname + target.search;
      } catch { /* return to the workshop */ }
    }
    const hash = url.searchParams.get('view') === 'shop' ? '' : '#skyview';
    return new Response(null, {status: 302, headers: {...protection, Location: safe + hash}});
  }
  if (!env.CAM) return new Response('Camera link not set up', {status: 503, headers: protection});
  const upstream = new Request('http://127.0.0.1:9074' + url.pathname + url.search, {method: request.method});
  let answer;
  try { answer = await env.CAM.fetch(upstream); }
  catch { return new Response(JSON.stringify({ok: false, streaming: false}), {status: 502, headers: {...protection, 'Content-Type': 'application/json'}}); }
  const headers = new Headers(protection);
  for (const k of ['Content-Type', 'Content-Length']) { const v = answer.headers.get(k); if (v) headers.set(k, v); }
  return new Response(answer.body, {status: answer.status, headers});
}

// Gabe's models and real print plates: signed-in only (20 Dec 2026). Anthony, 20 Dec 2026: "i want me gabe the
// employees to all have those models i mean i do not want them to be publicly available but i want them to be
// available to anyone who signed in". Same sign-in as /cam above (signedInEmail). Signed out: 401, and the page
// never asks for them (it reads /api/me first and shows stand-in shapes and practice plates instead).
// Keep in step with workshop/b19/members-files.mjs and run_worker_first in wrangler.jsonc; the test
// (2026-12-20_claude_sweatshop-real-printer-files/members-gate/tools/test-members-gate.mjs) checks every file.
// static/m/ holds the packed copies (pack.mjs writes members-only files there).
// home/ (21 Dec 2026): Gabe's home print room. Orchestrator 3 relaying Anthony, 21 Dec 2026 (summary): the home room
// is behind the sign-in each person already has in their app, never a second sign-in.
export const MEMBERS_ONLY = /^\/(?:(?:static\/m|real-jobs|jobs|batch-jobs|gabe-jobs|wall-models|white-wall-models|rehearsal\/assets|logos|home)\/|thumbs\/(?!device-|practice-)|corner-shelves\/corner_shelves\.glb$|assets\/graboid-solid-cozy-backing\.glb$|assets\/paint-area\/paint_area\.glb$)/;
// The asset server decodes each part of the address and joins repeated slashes before it looks up a file, so the
// check reads the address the same way. (wrangler.jsonc sends any address with % or // here too.)
export const assetPath = pathname => pathname.split('/')
  .map(part => { try { return decodeURIComponent(part); } catch { return part; } }).join('/').replace(/\/+/g, '/');

export async function membersRoute(request, env, path) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('GET only', {status: 405, headers: {...protection, Allow: 'GET, HEAD'}});
  if (!(await signedInEmail(request, env))) {
    return new Response(JSON.stringify({signin: true}), {status: 401, headers: {...protection, 'Content-Type': 'application/json'}});
  }
  const asset = await env.ASSETS.fetch(request);
  const headers = new Headers(asset.headers);
  for (const [key, value] of Object.entries(protection)) headers.set(key, value);
  // Hashed packed files never change, so the signed-in browser may keep them (never a shared cache).
  if (asset.status === 200 && path.startsWith('/static/m/')) headers.set('Cache-Control', 'private, max-age=31536000, immutable');
  return new Response(asset.body, {status: asset.status, headers});
}

import {askGabeRoute} from './ask-gabe-handler.mjs';
import {doorRoute} from './door-route.mjs'; // printer cameras + status through the private tunnel (21 Dec 2026)
import {orcaWorkspaceRoute, orcaDesktopRoute} from '../web-deploy-orca-desktop/gateway.mjs';
import {ordersRoute} from './orders-full.mjs'; // real orders + labels, all three apps (21 Dec 2026, Claude orders-labels)

function isControlMember(email, env) {
  return Boolean(email && String(env.SAFETY_EMAILS || '').toLowerCase().split(',').some(value=>value.trim() === email.toLowerCase()));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/orca-workspace') {
      return orcaWorkspaceRoute(request, env, await signedInEmail(request, env), protection);
    }
    if (url.pathname.startsWith('/orca-desktop/')) {
      return orcaDesktopRoute(request, env, await signedInEmail(request, env), protection);
    }
    if (url.pathname === '/cam' || url.pathname.startsWith('/cam/')) return camRoute(request, env, url);
    // Printer cameras and status (21 Dec 2026): signed-in members only, same sign-in as /cam; door-route.mjs.
    if (url.pathname === '/door' || url.pathname.startsWith('/door/')) {
      const email = await signedInEmail(request, env);
      return doorRoute(request, env, url, {allowed:Boolean(email), detail:isControlMember(email, env), protection});
    }
    // Signed in? The page asks once, before it loads any of Gabe's files. Always 200, so signed out logs no error.
    if (url.pathname === '/api/me') {
      if (request.method !== 'GET') return new Response('GET only', {status: 405, headers: {...protection, Allow: 'GET'}});
      const email = await signedInEmail(request, env);
      const canControl = isControlMember(email, env);
      return new Response(JSON.stringify({signedIn: Boolean(email), canControl, safety: canControl}), {status: 200, headers: {...protection, 'Content-Type': 'application/json'}});
    }
    const path = assetPath(url.pathname);
    if (path === '/' || path === '/index.html') {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', {status: 405, headers: protection});
      if (!(await signedInEmail(request, env))) {
        const login = '/cam/login?' + new URLSearchParams({view: 'shop', back: '/' + url.search});
        return new Response(null, {status: 302, headers: {...protection, Location: login}});
      }
      const asset = await env.ASSETS.fetch(request);
      const headers = new Headers(asset.headers);
      for (const [key, value] of Object.entries(protection)) headers.set(key, value);
      return new Response(asset.body, {status: asset.status, headers});
    }
    if (/(^|\/)\.\.?(\/|$)/.test(path)) return new Response('Bad address', {status: 400, headers: protection});
    if (MEMBERS_ONLY.test(path)) return membersRoute(request, env, path);
    // Ask Gabe (19 Dec 2026): the same sign-in token as the live camera, checked here; signed out gets 403.
    if (url.pathname === '/api/ask-gabe' || url.pathname.startsWith('/api/ask-gabe/')) {
      const signedIn = Boolean(await signedInEmail(request, env));
      return (await askGabeRoute(request, env, {authorized: signedIn})) ?? new Response('Not found', {status: 404, headers: protection});
    }
    // Live orders for the Orders tab (19 Dec 2026): same sign-in check as Ask Gabe; signed out gets 403.
    if (url.pathname === '/api/orders' || url.pathname.startsWith('/api/orders/')) {
      const signedIn = Boolean(await signedInEmail(request, env));
      return (await ordersRoute(request, env, {authorized: signedIn, money: true, edition: 'anthony'})) ?? new Response('Not found', {status: 404, headers: protection});
    }
    return env.ASSETS.fetch(request);
  },
};
