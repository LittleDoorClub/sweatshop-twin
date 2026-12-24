// SWEATSHOP employee app: PIN sign-in and the work log (21 Dec 2026, Claude orders-labels side session; first built
// 20 Dec 2026 as web-deploy-gabe/shop-desk.mjs for the preview). Orchestrator 3 relayed (Anthony, 20 Dec 2026, summary):
// all of the employees get the employee app; they put in a PIN code to record which orders they are printing; no Google
// sign-in. Each employee has their own PIN; Gabe sets the PINs.
//
//   POST /api/pin      {pin}  -> checks the PIN here on the server; right PIN = a signed session cookie (12 hours)
//   POST /api/pin/out          -> signs out (for a shared shop phone)
//   GET  /api/worklog          -> the last 30 days of "who is printing / packing which order" (signed in only)
//   POST /api/worklog {ord, num, what} -> adds one line; who comes from the sign-in, never from the page
//
// Secrets (Worker secrets, never in files): PIN_KEY (random key) and PIN_USERS (JSON [{"n":"Name","h":"<hash>"}], where
// hash = HMAC-SHA256(PIN_KEY, "pin:" + PIN)). The PIN itself is stored nowhere. Set them with _tools/set-employee-pins.py.
// Wrong tries and the work log live in one Durable Object (EmployeeDesk), owned by the employee Worker (wrangler.jsonc: DESK).
import {DurableObject} from 'cloudflare:workers';

const SESSION_COOKIE = 'ss_pin';
const REVIEW_NAME = 'Beta Reviewer';
const SESSION_SECONDS = 12 * 60 * 60;
// Wrong tries: 5 from one network in 15 minutes locks that network out for 15 minutes (orchestrator 3 relayed: "locks
// for a while after about 5 wrong tries"). Also, 30 wrong tries from all networks together in 15 minutes pauses new PIN
// sign-ins for 15 minutes (people already signed in keep working). Both numbers are here to change.
const NET_LIMIT = 5, ALL_LIMIT = 30, WINDOW_MS = 15 * 60 * 1000, LOCK_MS = 15 * 60 * 1000;
const WORK = {printing: 'Printing', packing: 'Packing'};
const LOG_DAYS = 30;

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const unb64url = s => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
function same(a, b) {
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  if (x.length !== y.length) return false;
  if (crypto.subtle.timingSafeEqual) return crypto.subtle.timingSafeEqual(x, y);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
const keyCache = new Map();
async function hmac(env, text) {
  const raw = String(env.PIN_KEY || '');
  if (raw.length < 32) throw new Error('PIN_KEY missing');
  let key = keyCache.get(raw);
  if (!key) { key = await crypto.subtle.importKey('raw', enc.encode(raw), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']); keyCache.set(raw, key); }
  return crypto.subtle.sign('HMAC', key, enc.encode(text));
}
let usersCache = {raw: null, reviewHash: null, list: []};
function pinUsers(env) {
  const raw = String(env.PIN_USERS || '');
  const reviewHash = String(env.REVIEW_PIN_HASH || '');
  if (usersCache.raw !== raw || usersCache.reviewHash !== reviewHash) {
    let list = [];
    try { list = JSON.parse(raw || '[]').filter(u => u && typeof u.n === 'string' && /^[0-9a-f]{64}$/.test(u.h)); } catch { list = []; }
    if (/^[0-9a-f]{64}$/.test(reviewHash) && !list.some(u => u.h.slice(0, 16) === reviewHash.slice(0, 16))) {
      list.push({n: REVIEW_NAME, h: reviewHash, review: true});
    }
    usersCache = {raw, reviewHash, list};
  }
  return usersCache.list;
}
export const pinReady = env => String(env.PIN_KEY || '').length >= 32 && pinUsers(env).length > 0;

function cookieValue(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(/;\s*/)) if (part.startsWith(name + '=')) return part.slice(name.length + 1);
  return null;
}
// The signed session: {n: name, k: first 16 characters of that person's PIN hash, e: expiry}. Removing a person's PIN
// (PIN_USERS) ends their session at once, because k must still match someone.
export async function pinSession(request, env) {
  const v = cookieValue(request, SESSION_COOKIE);
  if (!v || v.length > 600 || !pinReady(env)) return null;
  const [body, sig, extra] = v.split('.');
  if (!body || !sig || extra !== undefined) return null;
  try {
    if (!same(sig, b64url(await hmac(env, 'session:' + body)))) return null;
    const s = JSON.parse(new TextDecoder().decode(unb64url(body)));
    if (!Number.isFinite(s.e) || s.e <= Date.now() / 1000) return null;
    const user = pinUsers(env).find(u => same(u.h.slice(0, 16), s.k));
    return user && user.n === s.n ? {name: user.n, review: user.review === true} : null;
  } catch { return null; }
}
async function sessionCookie(env, user) {
  const body = b64url(enc.encode(JSON.stringify({n: user.n, k: user.h.slice(0, 16), e: Math.floor(Date.now() / 1000) + SESSION_SECONDS})));
  return `${SESSION_COOKIE}=${body}.${b64url(await hmac(env, 'session:' + body))}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
}

const json = (headers, body, status = 200, extra = {}) => new Response(JSON.stringify(body), {status, headers: {...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra}});
// A POST must come from this site's own pages (the browser sends Origin on every POST it makes).
const fromThisSite = request => { const o = request.headers.get('Origin'); return !o || o === new URL(request.url).origin; };
// One network: the IPv4 address, or the first half (/64) of an IPv6 address.
function networkOf(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!ip.includes(':')) return ip;
  const parts = ip.split('::')[0].split(':');
  return parts.slice(0, 4).join(':') + '::/64';
}
const desk = env => env.DESK ? env.DESK.getByName('employees') : null;

// POST /api/pin and /api/pin/out.
export async function pinRoute(request, env, headers) {
  const path = new URL(request.url).pathname;
  if (request.method !== 'POST') return json(headers, {error: 'POST only'}, 405, {Allow: 'POST'});
  if (!fromThisSite(request)) return json(headers, {error: 'Not from this site'}, 403);
  if (path === '/api/pin/out') return json(headers, {ok: true}, 200, {'Set-Cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`});
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json(headers, {error: 'Send JSON'}, 415);
  const d = desk(env);
  if (!pinReady(env) || !d) return json(headers, {error: 'PIN sign-in is not set up yet. Gabe sets the PINs.', setup: true}, 503);
  const raw = await request.text();
  if (raw.length > 200) return json(headers, {error: 'Too long'}, 413);
  let pin = '';
  try { pin = String(JSON.parse(raw)?.pin ?? ''); } catch {}
  let user = null;
  if (/^\d{4,8}$/.test(pin)) {
    const h = hex(await hmac(env, 'pin:' + pin));
    user = pinUsers(env).find(u => same(u.h, h)) || null;
  }
  // One call per try, so tries sent all at once cannot slip past the count; a locked network is refused even with a
  // right PIN.
  let gate;
  try { gate = await d.pinTry(networkOf(request), Boolean(user)); }
  catch { return json(headers, {error: 'Sign-in is busy. Try again in a moment.'}, 503); }
  if (gate.locked) return json(headers, {locked: true, wait: Math.ceil(gate.wait / 60000)}, 429, {'Retry-After': String(Math.ceil(gate.wait / 1000))});
  if (!user) return json(headers, {wrong: true, left: gate.left}, 401);
  return json(headers, {ok: true, name: user.n}, 200, {'Set-Cookie': await sessionCookie(env, user)});
}

// GET and POST /api/worklog. `who` is the signed-in PIN name, or null when signed out.
export async function worklogRoute(request, env, headers, who) {
  if (!who) return json(headers, {signin: true}, 403);
  const d = desk(env);
  if (!d) return json(headers, {error: 'The work log is not set up on this copy'}, 503);
  if (request.method === 'GET') {
    try { return json(headers, {ok: true, me: who, log: await d.logRecent(Date.now() - LOG_DAYS * 86400000)}); }
    catch { return json(headers, {error: 'The work log did not answer'}, 503); }
  }
  if (request.method !== 'POST') return json(headers, {error: 'GET or POST'}, 405, {Allow: 'GET, POST'});
  if (!fromThisSite(request)) return json(headers, {error: 'Not from this site'}, 403);
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return json(headers, {error: 'Send JSON'}, 415);
  const raw = await request.text();
  if (raw.length > 500) return json(headers, {error: 'Too long'}, 413);
  let b = {};
  try { b = JSON.parse(raw) || {}; } catch {}
  const ord = String(b.ord ?? ''), num = String(b.num ?? ''), what = String(b.what ?? '');
  if (!/^[A-Za-z0-9:_#./-]{1,80}$/.test(ord) || num.length > 40 || !WORK[what]) return json(headers, {error: 'Bad entry'}, 400);
  try {
    const r = await d.logAdd({ord, num, who: String(who).slice(0, 60), what});
    return r.ok ? json(headers, {ok: true, entry: r.entry}) : json(headers, {error: r.error}, 429);
  } catch { return json(headers, {error: 'The work log did not answer'}, 503); }
}

// Wrong tries and the work log, in one place (strongly consistent: every call is handled one at a time).
export class EmployeeDesk extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS tries(net TEXT PRIMARY KEY, fails INTEGER NOT NULL, since INTEGER NOT NULL, until INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS worklog(id INTEGER PRIMARY KEY AUTOINCREMENT, ord TEXT NOT NULL, num TEXT NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS worklog_at ON worklog(at);`);
  }
  // No awaits inside: the read, count and write happen as one step.
  pinTry(net, matched) {
    const now = Date.now();
    this.sql.exec('DELETE FROM tries WHERE until < ? AND since < ?', now, now - WINDOW_MS);
    const row = k => this.sql.exec('SELECT fails, since, until FROM tries WHERE net = ?', k).toArray()[0];
    const all = row('*'), mine = row(net);
    const until = Math.max(all?.until || 0, mine?.until || 0);
    if (until > now) return {locked: true, wait: until - now};
    if (matched) { this.sql.exec('DELETE FROM tries WHERE net = ?', net); return {ok: true}; }
    const bump = (k, r, limit) => {
      const fresh = !r || now - r.since > WINDOW_MS;
      const fails = fresh ? 1 : r.fails + 1;
      const lock = fails >= limit;
      this.sql.exec('INSERT INTO tries(net, fails, since, until) VALUES (?, ?, ?, ?) ON CONFLICT(net) DO UPDATE SET fails = excluded.fails, since = excluded.since, until = excluded.until',
        k, lock ? 0 : fails, lock ? now : (fresh ? now : r.since), lock ? now + LOCK_MS : 0);
      return {fails, lock};
    };
    const n = bump(net, mine, NET_LIMIT), a = bump('*', all, ALL_LIMIT);
    if (n.lock || a.lock) return {locked: true, wait: LOCK_MS};
    return {left: NET_LIMIT - n.fails};
  }
  logAdd({ord, num, who, what}) {
    const now = Date.now();
    const recent = this.sql.exec('SELECT COUNT(*) AS c FROM worklog WHERE who = ? AND at > ?', who, now - 3600000).one().c;
    if (recent >= 120) return {ok: false, error: 'Too many entries this hour'};
    const id = this.sql.exec('INSERT INTO worklog(ord, num, who, what, at) VALUES (?, ?, ?, ?, ?) RETURNING id', ord, num, who, what, now).one().id;
    return {ok: true, entry: {id, ord, num, who, what, at: now}};
  }
  logRecent(since) {
    return this.sql.exec('SELECT id, ord, num, who, what, at FROM worklog WHERE at > ? ORDER BY at DESC LIMIT 1000', since).toArray();
  }
}

// The PIN screen (employee app, signed out). One screen, no scrolling at 360x640; works with taps or a keyboard.
export function pinPage(headers) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#18221c"><meta name="robots" content="noindex,nofollow">
<title>SWEATSHOP · Enter your PIN</title>
<style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#18221c;color:#eef4ee;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,2.6vh,22px);
  padding:max(16px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
.id{display:flex;align-items:center;gap:10px}
.brand{width:38px;height:38px;display:grid;place-items:center;border-radius:10px;background:#c9dfbc;color:#223427;font-size:1.25rem;font-weight:850}
.id strong{display:block;font-size:1.15rem;letter-spacing:.02em}.id small{display:block;font-size:.8rem;color:#a9bcae;letter-spacing:.08em}
h1{margin:0;font-size:1.05rem;font-weight:700;color:#dbe7dc}
.dots{display:flex;gap:12px;min-height:18px;align-items:center}
.dots i{width:14px;height:14px;border-radius:50%;border:2px solid #9fb4a5;display:block}
.dots i.on{background:#d1e7be;border-color:#d1e7be}
.msg{min-height:2.6em;margin:0;text-align:center;font-size:.86rem;line-height:1.3;color:#f2d38a;max-width:300px}
.pad{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;width:min(300px,100%)}
.pad button{appearance:none;border:0;border-radius:16px;height:clamp(52px,8.6vh,66px);background:#263429;color:#f2f7f2;font-family:inherit;font-size:1.5rem;font-weight:650;line-height:1;touch-action:manipulation}
.pad button:active{background:#35493a}
.pad .go{background:#d1e7be;color:#1d3120;font-size:1.05rem;font-weight:800}
.pad .del{font-size:1.05rem;color:#cfdcd2}
.pad button:disabled{opacity:.45}
.note{margin:0;font-size:.8rem;color:#8fa596;text-align:center;max-width:300px}
</style></head><body>
<div class="id"><span class="brand">S</span><div><strong>SWEATSHOP</strong><small>SHOP TEAM</small></div></div>
<h1 id="t">Enter your PIN</h1>
<div class="dots" id="dots" aria-hidden="true"></div>
<p class="msg" id="msg" role="status" aria-live="polite"></p>
<div class="pad" id="pad" role="group" aria-label="PIN keypad">
<button type="button" data-k="1">1</button><button type="button" data-k="2">2</button><button type="button" data-k="3">3</button>
<button type="button" data-k="4">4</button><button type="button" data-k="5">5</button><button type="button" data-k="6">6</button>
<button type="button" data-k="7">7</button><button type="button" data-k="8">8</button><button type="button" data-k="9">9</button>
<button type="button" class="del" data-k="del" aria-label="Delete">⌫</button><button type="button" data-k="0">0</button><button type="button" class="go" data-k="go">Enter</button>
</div>
<p class="note">Your PIN shows the shop who printed and packed each order. Gabe sets the PINs.</p>
<script>
(()=>{let pin='',busy=false;const dots=document.getElementById('dots'),msg=document.getElementById('msg'),pad=document.getElementById('pad');
const draw=()=>{dots.replaceChildren(...Array.from({length:Math.max(4,pin.length)},(_, i)=>{const d=document.createElement('i');if(i<pin.length)d.className='on';return d;}));};
const say=t=>{msg.textContent=t;};
const lock=on=>{for(const b of pad.querySelectorAll('button'))b.disabled=on;};
async function go(){if(busy)return;if(pin.length<4){say('PINs are 4 to 8 numbers.');return;}busy=true;lock(true);say('Checking…');
 try{const r=await fetch('/api/pin',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({pin})});
  const j=await r.json().catch(()=>({}));pin='';draw();
  if(r.ok&&j.ok){msg.style.color='#d1e7be';say('Hi '+j.name+'!');const p=location.pathname;
   // same address, new cookie: reload (a change of the # part alone would not load the app)
   history.replaceState(null,'',p.startsWith('/api')?'/#orders':p+location.search+(location.hash||'#orders'));location.reload();return;}
  if(j.locked){say('Too many wrong tries. Try again in '+j.wait+' minute'+(j.wait===1?'':'s')+'.');setTimeout(()=>{lock(false);busy=false;say('');},Math.min(j.wait,15)*60000);return;}
  if(j.wrong)say('Wrong PIN.'+(j.left>0?' '+j.left+' tr'+(j.left===1?'y':'ies')+' left before a 15-minute wait.':''));
  else say(j.error||'Something went wrong. Try again.');
 }catch{say('No connection. Try again.');}
 busy=false;lock(false);}
function key(k){if(busy)return;if(k==='del')pin=pin.slice(0,-1);else if(k==='go'){go();return;}else if(pin.length<8)pin+=k;say('');draw();}
pad.addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(b)key(b.dataset.k);});
addEventListener('keydown',e=>{if(/^[0-9]$/.test(e.key))key(e.key);else if(e.key==='Backspace')key('del');else if(e.key==='Enter')key('go');});
draw();})();
</script></body></html>`;
  return new Response(html, {status: 200, headers: {...headers, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
