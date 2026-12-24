// Sign-in hint for the public practice twin (20 Dec 2026, Claude speed-looks; orchestrator 3 relayed Anthony, 20 Dec 2026
// (summary): the frames on the page looked completely wrong; showing the products properly is very important).
// Signed out, the members lock (b19/members.mjs, b19/members-files.mjs) shows plain stand-in boxes in place of Gabe's
// products, and nothing on screen said that signing in brings the real ones back. This adds:
//   1. one small chip at the top of the 3D view: "Sign in to see Gabe's real products" -> /cam/login?back=<this page>
//      (the existing sign-in; the Worker sends the visitor back to the twin afterwards);
//   2. a bottom card with the same line when a stand-in box is tapped (mobile-assets.mjs marks stand-in models).
// Only when signed out on the practice edition. Gabe's edition is always signed in, so it never shows there.
import {MEMBERS} from './members.mjs';
import {IS_GABE} from './edition.mjs';

const SHOW = !IS_GABE && !MEMBERS && !!globalThis.document;
const RETURN_KEY = 'sweatshop-signin-return';
const LINE = 'Sign in to see Gabe’s real products';
const LOCK = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/></svg>';

// /cam/login sends the visitor back with #skyview (the live camera's own return). Back from this hint, open the shop.
try {
  if (globalThis.sessionStorage?.getItem(RETURN_KEY)) {
    sessionStorage.removeItem(RETURN_KEY);
    if (location.hash === '#skyview') history.replaceState(history.state, '', location.pathname + location.search);
  }
} catch {}

export const signinURL = () => '/cam/login?back=' + encodeURIComponent(location.pathname + location.search);
const remember = () => { try { sessionStorage.setItem(RETURN_KEY, '1'); } catch {} };

const STYLE = `
#signinHint{position:absolute;top:10px;left:10px;z-index:2;display:flex;align-items:center;gap:6px;min-height:34px;max-width:calc(100% - 20px);
  box-sizing:border-box;padding:5px 12px 5px 9px;border-radius:999px;background:#fff;color:#18372c;border:1px solid #64806a;
  box-shadow:0 2px 8px #0b191f2e;font:750 .74rem/1.15 system-ui,sans-serif;text-decoration:none;white-space:nowrap}
#signinHint svg{width:17px;height:17px;flex:none;color:#096759}
#viewport:has(#shopGuide:not([hidden])) #signinHint{top:42px}
body:has(#workshop:not([data-screen=shop]),#b19ScreenX:not([hidden]),#tvRemote[open],.paint-card:not([hidden]),#cornerShelfCard:not([hidden]),#standinCard:not([hidden])) #signinHint{display:none}
#standinCard{position:absolute;left:50%;bottom:78px;transform:translateX(-50%);z-index:3;width:min(360px,calc(100% - 20px));box-sizing:border-box;padding:12px 14px 14px}
#standinCard p{margin:8px 0 12px;color:#30483f}
#standinCard a{display:flex;align-items:center;justify-content:center;gap:7px;min-height:44px;border-radius:12px;background:#096759;color:#fff;
  font-weight:750;text-decoration:none}
#standinCard a svg{width:18px;height:18px}
#viewport:has(#standinCard:not([hidden])) #selectionDone{display:none}
.signin-line{display:flex;align-items:center;gap:7px;margin:4px 0 12px;padding:9px 11px;min-height:44px;box-sizing:border-box;border-radius:12px;
  background:#e7f2ee;color:#0b5a4e;font:750 13px/1.2 system-ui,sans-serif;text-decoration:none}
.paint-card .signin-line{margin:4px 12px 12px}
.signin-line svg{width:17px;height:17px;flex:none}
body:has(#workshop:not([data-screen=shop]),#tvRemote[open]) #standinCard{display:none}`;

let card = null;
export function mountSigninHint() {
  if (!SHOW) return;
  const viewport = document.getElementById('viewport');
  if (!viewport || document.getElementById('signinHint')) return;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.append(style);
  const chip = document.createElement('a');
  chip.id = 'signinHint';
  chip.href = signinURL();
  chip.innerHTML = LOCK + '<span>' + LINE + '</span>';
  chip.addEventListener('click', () => { chip.href = signinURL(); remember(); });
  const guide = document.getElementById('shopGuide');
  guide ? guide.after(chip) : viewport.prepend(chip);
  card = document.createElement('section');
  card.id = 'standinCard';
  card.className = 'workshop-info';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  viewport.append(card);
  card.addEventListener('click', event => {
    if (event.target.closest('button')) hideStandinCard();
    else if (event.target.closest('a')) { event.target.closest('a').href = signinURL(); remember(); }
  });
  // The paint area and the corner shelves answer their own taps with their own cards; signed out they are stand-ins too
  // (b19/members-files.mjs), so those cards get the same line at the bottom.
  // Only when the item that card is about is a box: in the paint area just Gabe's three prints are boxes (the spray cans
  // and the rest are the real photo-made models); the corner shelves are all boxes when signed out.
  const addLine = () => {
    for (const other of viewport.querySelectorAll('.paint-card:not([hidden]), #cornerShelfCard:not([hidden])')) {
      const old = other.querySelector('.signin-line');
      if (!isBox(look?.objects)) { old?.remove(); continue; }
      if (!other.firstElementChild || old) continue;
      const line = document.createElement('a');
      line.className = 'signin-line'; line.href = signinURL(); line.innerHTML = LOCK + '<span>' + LINE + '</span>';
      line.addEventListener('click', () => { line.href = signinURL(); remember(); });
      other.append(line);
    }
  };
  new MutationObserver(addLine).observe(viewport, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden']});
  // Any new touch on the 3D view closes the card; a tap on another stand-in box opens it again (pick comes after).
  document.getElementById('scene')?.addEventListener('pointerdown', hideStandinCard);
  addEventListener('keydown', event => { if (event.key === 'Escape') hideStandinCard(); });
}

let look = null;
const isBox = objects => [objects].flat().some(o => { let box = false; o?.traverse?.(n => { if (n.userData?.standin) box = true; }); return box; });
// The shop (shop.mjs) once it exists: its selection look says which item the paint area or corner shelf card is about.
export function connectSigninHint(shop) { look = shop?.selectionLook ?? null; }

export function hideStandinCard() { if (card) { card.hidden = true; card.innerHTML = ''; } }

// Called with the tapped shop asset. Shows the card only when that asset is a stand-in box.
export function standinTapped(asset) {
  if (!SHOW || !card) return false;
  if (!isBox(asset?.owner)) { hideStandinCard(); return false; }
  card.innerHTML = '<header><div><small>Stand-in box</small><h3>One of Gabe’s products</h3></div>'
    + '<button class="paint-x" type="button" aria-label="Close">×</button></header>'
    + '<p>This plain box stands where Gabe’s product sits. The real shapes are for signed-in people.</p>'
    + '<a href="' + signinURL() + '">' + LOCK + '<span>' + LINE + '</span></a>';
  card.hidden = false;
  return true;
}
