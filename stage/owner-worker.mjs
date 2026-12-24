import routes from './routes.json';

const protection = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob:; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};
let accessKeys;
const encoder = new TextEncoder();
const decode = value => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), ch => ch.charCodeAt(0));
const decodeJson = value => JSON.parse(new TextDecoder().decode(decode(value)));

async function accessAuthorized(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || !env.ACCESS_ISSUER || !env.ACCESS_AUDIENCE || !env.REVIEWER_EMAILS || token.length > 8192) return false;
  try {
    const [headerPart, payloadPart, signature, extra] = token.split('.');
    if (!signature || extra !== undefined) return false;
    const header = decodeJson(headerPart);
    const payload = decodeJson(payloadPart);
    const now = Math.floor(Date.now() / 1000);
    const reviewers = env.REVIEWER_EMAILS.toLowerCase().split(',').map(email => email.trim());
    if (header.alg !== 'RS256' || typeof header.kid !== 'string' || payload.iss !== env.ACCESS_ISSUER ||
      !(Array.isArray(payload.aud) ? payload.aud.includes(env.ACCESS_AUDIENCE) : payload.aud === env.ACCESS_AUDIENCE) ||
      !Number.isFinite(payload.exp) || payload.exp <= now ||
      (payload.nbf !== undefined && (!Number.isFinite(payload.nbf) || payload.nbf > now)) ||
      payload.type !== 'app' || typeof payload.email !== 'string' ||
      !reviewers.includes(payload.email.toLowerCase())) return false;

    if (!accessKeys || accessKeys.issuer !== payload.iss || accessKeys.expires <= now) {
      const response = await fetch(env.ACCESS_ISSUER + '/cdn-cgi/access/certs');
      if (!response.ok) return false;
      const {keys} = await response.json();
      accessKeys = {issuer: payload.iss, expires: now + 300, keys};
    }
    const jwk = accessKeys.keys.find(key => key.kid === header.kid);
    if (!jwk) return false;
    const algorithm = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'};
    const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify']);
    return await crypto.subtle.verify(algorithm, key, decode(signature), encoder.encode(headerPart + '.' + payloadPart));
  } catch {
    return false;
  }
}

function message(text, status, additional = {}) {
  return new Response(text, {status, headers: {...protection, ...additional}});
}

function videoRange(value, length) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const first = Number(match[1]);
  const last = Number(match[2]);
  if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last)) return null;
  const start = match[1] ? first : Math.max(0, length - last);
  const end = match[1] && match[2] ? Math.min(last, length - 1) : length - 1;
  return start <= end && end < length ? {start, end} : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname !== env.REVIEW_HOST) return message('Not found', 404);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return message('Method not allowed', 405, {Allow: 'GET, HEAD'});
    }
    if (!(await accessAuthorized(request, env))) {
      return message('This private review requires access.', 403);
    }
    const entry = {'/':'/review/','/device/':'/workshop/#cameras','/live/':'/workshop/#live'};
    if (Object.hasOwn(entry,url.pathname) && !url.search) {
      return message(null, 302, {Location: entry[url.pathname]});
    }
    const route = Object.hasOwn(routes, url.pathname) && routes[url.pathname];
    if (!route || url.searchParams.has('capture')) return message('Not found', 404);
    const assetRequest = new Request(new URL(route.asset, url), {method: request.method});
    const asset = await env.ASSETS.fetch(assetRequest);
    if (!asset.ok) return message('Asset unavailable', 502);
    const headers = new Headers(asset.headers);
    for (const [key, value] of Object.entries(protection)) headers.set(key, value);
    headers.delete('Access-Control-Allow-Origin');
    if (url.pathname==='/source/build-18-source.zip') {
      headers.set('Content-Disposition','attachment; filename="build-18-source.zip"');
    }
    if (route.asset.endsWith('.mjs')) headers.set('Content-Type', 'text/javascript; charset=utf-8');
    if (!route.asset.endsWith('.mp4')) return new Response(asset.body, {headers});

    headers.set('Content-Type', 'video/mp4');
    headers.set('Accept-Ranges', 'bytes');
    const range = request.headers.get('Range');
    const ifRange = request.headers.get('If-Range');
    const etag = headers.get('ETag');
    if (!range || !/^bytes=/i.test(range) || request.method === 'HEAD' ||
      (ifRange && (ifRange !== etag || !etag?.startsWith('"')))) {
      return new Response(asset.body, {headers});
    }
    const slice = videoRange(range, route.bytes);
    if (!slice) return message(null, 416, {'Content-Range': 'bytes */' + route.bytes});
    const {start, end} = slice;
    const bytes = await asset.arrayBuffer();
    headers.delete('Content-Encoding');
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + bytes.byteLength);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(bytes.slice(start, end + 1), {status: 206, headers});
  },
};
