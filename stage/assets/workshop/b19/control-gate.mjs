// Who may control the REAL printers in Gabe's copy.
// Anthony, 19 Dec 2026 (relayed by the coordinating session): "Only Gabe should be controlling the printers from the
// app right now ... i do not know how to use the 3D printers i do not want that responsibility but i want gabe to be
// able to control them."
// Orchestrator 4 relaying Anthony, 21 Dec 2026, his words: "Yeah, but I want to have a safety setting in my menu so that
// it is simulated by default, but that if I turn that off, then I can actually print". For his login only, that replaces
// the 19 Dec words above (safety switch, below).
//
// Gabe's copy (edition 'gabe'): the server (web-deploy-gabe/gabe-worker.mjs, /api/me) reads the signed-in Access
// identity and says whether it is one of the control emails (CONTROL_EMAILS: Gabe's, and since 21 Dec 2026 Anthony's).
// Anyone else signed in watches only: status and cameras, no printer control buttons. Until the server answers,
// everyone watches only. The server also refuses /api/printer/* for anyone else, so this page check is not the only lock.
// A thin yellow "REAL printers" bar sits at the top of Gabe's copy while the printer mode is Real printers.
// Practice copy (public link): nothing changes, every control works as before, no bar.
import {HAS_LIVE_CONTROLS} from './edition.mjs';

let can = !HAS_LIVE_CONTROLS;
const local = /^(127\.0\.0\.1|localhost)$/.test(globalThis.location?.hostname ?? '');
const params = new URLSearchParams(globalThis.location?.search ?? '');

export const canControl = () => can;

// ---- Anthony's safety switch (21 Dec 2026, Claude safety-switch kit) --------------------------------------------------
// The server says who gets the switch: /api/me answers safety:true for the Worker's SAFETY_EMAILS (Anthony's login).
// Gabe's logins get no safety flag and no switch. This file holds no email.
// Switch ON (the default): every real printer action from this login is simulated, with no request to the printer door
// at all (simulatedBy() below; door-send.mjs postJob and door-control.mjs postControl also stop there).
// Switch OFF: this login acts as Gabe's does: Test first, then a real Start, one POST per tap, never retried.
// SAFETY_REMEMBER, two versions for Anthony to pick (orchestrator 4, 21 Dec 2026):
//   false: the switch is ON again every time the app opens (orchestrator 4's reading of "by default");
//   true:  this device remembers OFF until he turns it back on.
export const SAFETY_REMEMBER = false;
const SAFETY_KEY = 'sweatshop-safety-off';
// Local preview only (this Mac): ?safetyRemember=1 or 0 tries the other version without editing the constant.
const remember = local && params.has('safetyRemember') ? params.get('safetyRemember') === '1' : SAFETY_REMEMBER;
let safetyUser = false, safetyOn = true;
const store = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
const listeners = new Set();
const changed = () => { for (const fn of listeners) { try { fn(); } catch (error) { console.error(error); } } };
// Called after the server's answer, a switch change or a printer mode change.
export const onGateChange = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const hasSafety = () => safetyUser;
export const safetyIsOn = () => safetyUser && safetyOn;
export const safetyRemembers = () => remember;
export function setSafety(on) {
  if (!safetyUser) return false;
  safetyOn = Boolean(on);
  try { if (remember && !safetyOn) store()?.setItem(SAFETY_KEY, '1'); else store()?.removeItem(SAFETY_KEY); } catch { /* private mode */ }
  applyChrome(); changed();
  return true;
}

// ---- Printer mode: the Printers screen's selector, Simulation | Real printers (21 Dec 2026) -----------------------------
// Codex on Gabe's computer, 21 Dec 2026 (relayed by orchestrator 4): the printer page showed "REAL PRINTERS" and "Real: done"
// while the selector said "Simulation". Now the selector, the yellow bar and the Real badges all read this one value.
// Gabe's copy opens in Real printers (what it showed before); Simulation = practice prints, nothing reaches a printer.
let mode = HAS_LIVE_CONTROLS ? 'real' : 'sim';
export const printerMode = () => mode;
export function setPrinterMode(next) {
  if (!HAS_LIVE_CONTROLS || !['sim', 'real'].includes(next) || next === mode) return false;
  mode = next; applyChrome(); changed();
  return true;
}

// ---- The one gate every real printer action goes through -------------------------------------------------------------
// '' = a real action may go to the shop door now; 'safety' = Anthony's switch is on; 'mode' = the selector says Simulation.
export function simulatedBy() {
  if (HAS_LIVE_CONTROLS && mode === 'sim') return 'mode';
  if (safetyUser && safetyOn) return 'safety';
  return '';
}
export const SIM_WORDS = {safety: 'Simulated: Safety is on (menu)', mode: 'Simulated: the app is in Simulation'};
export const simulatedWords = (by = simulatedBy()) => SIM_WORDS[by] || '';
// May this login send a real action to the door right now? (A control login, Real printers, and no safety switch on.)
export const realAllowed = () => HAS_LIVE_CONTROLS && can && simulatedBy() === '';
// The plain line the Printers screen shows when its controls are simulated ('' when they are real).
export function modeNoteHtml() {
  if (!HAS_LIVE_CONTROLS) return '';
  if (mode === 'sim') return '<p class="mode-note" role="note">Simulation: practice prints only. Nothing reaches the real printers.</p>';
  if (safetyUser && safetyOn) return '<p class="mode-note" data-safety="on" role="note">Safety is on: your printer taps are simulated. Turn it off in Menu on the Workshop tab.</p>';
  return '';
}

async function whoAmI() {
  if (!HAS_LIVE_CONTROLS) return {can: true};
  // Local preview only: ?edition=gabe&control=gabe previews Gabe's view, control=safety a control login with the safety
  // switch, ?edition=gabe alone previews watch-only, and control=api asks /api/me as the live site does.
  const asked = params.get('control');
  if (local && asked !== 'api') return {can: asked === 'gabe' || asked === 'safety', safety: asked === 'safety'};
  try {
    const reply = await fetch('/api/me', {credentials:'same-origin', cache:'no-store', redirect:'manual', headers:{Accept:'application/json'}});
    if (!reply.ok) return {can: false};
    const me = await reply.json();
    return {can: me?.canControl === true, safety: me?.safety === true};
  } catch { return {can: false}; }
}

const WATCH_TEXT = 'Watch only: this sign-in cannot control printers';
let toastTimer = 0;
function showWatchNote() {
  let toast = document.getElementById('watchOnlyToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'watchOnlyToast'; toast.setAttribute('role', 'status'); toast.textContent = WATCH_TEXT;
    document.body.append(toast);
  }
  toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

// Call before any action that would move or change a printer. Returns false (and shows the note) when watching only.
export function allowControl() {
  if (can) return true;
  showWatchNote();
  return false;
}

// The note shown in place of the printer control buttons.
export const watchNoteHtml = () => can ? '' : '<p class="watch-only-note" role="note">' + WATCH_TEXT + '</p>';

// ---- "Safety: simulate prints" in the app's Menu (the camera row's Menu on the Workshop tab, mobile.mjs) ----------------
// Only for a login the server marks safety:true. A tap flips it; the Menu stays open so the new state shows.
const SHIELD = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" style="width:18px;height:18px;flex:none">'
  + '<path d="M12 3l7 3v6c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.6"/></svg>';
export function safetyMenuItem(doc = globalThis.document) {
  if (!safetyUser || !doc) return null;
  let item = doc.getElementById('menuSafety');
  if (item) return item;
  item = doc.createElement('button');
  item.type = 'button'; item.id = 'menuSafety'; item.className = 'rig-menu-item';
  item.setAttribute('role', 'menuitemcheckbox'); item.dataset.menuKeep = ''; item.dataset.rigOwned = '';
  item.innerHTML = SHIELD + '<span class="ms-text"><b>Safety: simulate prints</b><small></small></span><span class="ms-pill"></span>';
  const draw = () => {
    const on = safetyIsOn();
    item.setAttribute('aria-checked', String(on)); item.dataset.on = String(on);
    item.querySelector('small').textContent = on ? 'On: nothing reaches a real printer' : 'Off: your taps print for real';
    item.querySelector('.ms-pill').textContent = on ? 'ON' : 'OFF';
  };
  item.addEventListener('click', () => setSafety(!safetyIsOn()));
  onGateChange(draw); draw();
  return item;
}

function mountGabeChrome() {
  const css = document.createElement('style');
  css.textContent = `
#realPrintersBar{position:fixed;left:0;right:0;top:0;z-index:60;height:calc(14px + env(safe-area-inset-top,0px));
  padding-top:env(safe-area-inset-top,0px);box-sizing:border-box;background:repeating-linear-gradient(135deg,#f5c518 0 10px,#e0b00c 10px 20px);
  color:#1b1b1b;font:800 10px/14px -apple-system,system-ui,sans-serif;letter-spacing:.12em;text-transform:uppercase;text-align:center;pointer-events:none}
#realPrintersBar[hidden]{display:none}
html[data-control]:not([data-printer-mode=sim]) #workshop .header{height:auto;min-height:53px;padding-top:calc(14px + 6px)}
html[data-control]:not([data-printer-mode=sim]) #b19ShopLink{top:calc(60px + 20px)}
@media (max-width:600px){html[data-control]:not([data-printer-mode=sim]) #b19ShopLink{top:122px}html[data-control]:not([data-printer-mode=sim]) #b19ShopLinkNote{top:156px}}
/* Simulation | Real printers | Titan-2 live status fits a phone: the brand words step aside while it shows, text 12 px. */
@media (max-width:600px){html[data-control] #workshop .header:has(#titanMode:not([hidden])) .identity>div{display:none}
  html[data-control] #workshop.mobile-flow .header #titanMode button{padding:0 6px;font-size:12px}}
html[data-control=watch] button.warp[data-warp],
html[data-control=watch] button.fault[data-fault],
html[data-control=watch] .print-actions,
html[data-control=watch] [data-action="startAll"],
html[data-control=watch] [data-action^="print:"],
html[data-control=watch] [data-action^="cancelPrint"],
html[data-control=watch] [data-action^="orca"]:not([data-action^="orcaCamera"]){display:none!important}
.watch-only-note,.mode-note{margin:8px 0;padding:10px 12px;border-radius:12px;border:1px solid #6b5a12;background:#2b2610;color:#f5e6a8;
  font:600 14px/1.35 -apple-system,system-ui,sans-serif}
.mode-note{margin:4px 0 6px;padding:8px 12px;font-size:13px}
#workshop[data-fleet] .mode-note{background:#fff8e1;border-color:#e9cf7a;color:#5c4500}
#watchOnlyToast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:70;
  max-width:min(92vw,420px);padding:10px 14px;border-radius:999px;background:#2b2610;border:1px solid #6b5a12;color:#f5e6a8;
  font:600 14px/1.3 -apple-system,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4)}
#menuSafety{min-height:52px;gap:10px}
#menuSafety .ms-text{display:flex;flex-direction:column;align-items:flex-start;min-width:0;flex:1;line-height:1.2}
#menuSafety .ms-text b{font-size:14px;white-space:nowrap}
#menuSafety .ms-text small{font-size:12px;font-weight:500;opacity:.9;white-space:nowrap}
#menuSafety .ms-pill{flex:none;min-width:40px;padding:3px 8px;border-radius:99px;font:800 12px/1.2 -apple-system,system-ui,sans-serif;text-align:center;background:#31cf50;color:#06210d}
#menuSafety[data-on=false]{background:#3a1d16;color:#ffd9cf;box-shadow:inset 0 0 0 1px #d2563f}
#menuSafety[data-on=false] .ms-pill{background:#d2563f;color:#fff}`;
  document.head.append(css);
  const bar = document.createElement('div');
  bar.id = 'realPrintersBar'; bar.setAttribute('role', 'note'); bar.textContent = 'REAL printers';
  document.body.prepend(bar);
  applyChrome();
}

// The bar and the page's mode marks follow the printer mode and the safety switch.
function applyChrome() {
  if (!HAS_LIVE_CONTROLS || !globalThis.document) return;
  const html = document.documentElement;
  html.dataset.printerMode = mode;
  if (safetyUser) html.dataset.safety = safetyOn ? 'on' : 'off'; else delete html.dataset.safety;
  const bar = document.getElementById('realPrintersBar');
  if (!bar) return;
  bar.hidden = mode === 'sim';
  bar.textContent = safetyUser && safetyOn ? 'Simulation · Safety on' : 'Real printers';
}

function apply() { document.documentElement.dataset.control = can ? 'gabe' : 'watch'; applyChrome(); }

if (HAS_LIVE_CONTROLS && globalThis.document) {
  document.documentElement.dataset.control = 'watch';
  document.documentElement.dataset.printerMode = mode;
  if (document.body) mountGabeChrome(); else addEventListener('DOMContentLoaded', mountGabeChrome, {once:true});
}

export const controlReady = whoAmI().then(result => {
  can = result?.can === true;
  safetyUser = HAS_LIVE_CONTROLS && can && result?.safety === true;   // only a control login gets the switch
  // SAFETY_REMEMBER false: ON at every open. true: OFF only if this device kept it.
  if (safetyUser) safetyOn = !(remember && store()?.getItem(SAFETY_KEY) === '1');
  if (!remember) { try { store()?.removeItem(SAFETY_KEY); } catch { /* private mode */ } }
  if (HAS_LIVE_CONTROLS && globalThis.document) apply();
  changed();
  return can;
});
