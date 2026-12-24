// "Shop | Printers" switch on the twin's Cameras screen (20 Dec 2026, Claude, printer-cams-slicing session).
// Shop = the two Wyze cameras, as before. Printers = a tile for each printer's own camera (printer-cams.mjs).
// Anthony, 19 Dec 2026 (summary): everyone can use the cameras; only Gabe's app controls the real printers.
// The printer tiles load only when someone picks Printers, so nothing polls in the background.
import {mountPrinterCams} from './printer-cams.mjs';
// Gabe's build: the Printers tiles come from Gabe's printer door instead (door-cams.mjs, 20 Dec 2026).
import {doorLink} from './door-link.mjs';
import {mountDoorCams} from './door-cams.mjs';

const CSS = `
#camSwitch{grid-area:1/1;align-self:start;justify-self:start;z-index:24;display:flex;gap:2px;padding:3px;border-radius:12px;background:#08191bd9;
  margin:calc(8px + env(safe-area-inset-top,0px)) 0 0 max(8px,env(safe-area-inset-left));box-shadow:0 2px 10px #0007}
#camSwitch[hidden],#printerCams[hidden]{display:none!important}
/* One shop camera open: the switch stays, centered under that camera's own top row (21 Dec 2026, Codex on Gabe's
   computer relayed by orchestrator 4: the Shop | Printers tabs went away while a single shop camera was open). */
#workshop[data-camera-full]:not([data-cams=printers]) #camSwitch{justify-self:center;margin:calc(58px + env(safe-area-inset-top,0px)) 0 0}
#camSwitch button{appearance:none;border:0;border-radius:9px;min-height:36px;min-width:72px;padding:0 12px;background:transparent;color:#dce7e4;font:700 13px system-ui,-apple-system,sans-serif}
#camSwitch button[aria-pressed=true]{background:#d1e7be;color:#233622}
#printerCams{grid-area:1/1;position:relative;z-index:22;min-height:0;min-width:0;overflow:auto;background:#090e0e;
  padding:calc(58px + env(safe-area-inset-top,0px)) max(8px,env(safe-area-inset-right)) 10px max(8px,env(safe-area-inset-left))}
#printerCams .pcam{background:transparent;padding:0}
`;

export function mountCameraSwitch(app) {
  if (!document.getElementById('cam-switch-css')) { const s = document.createElement('style'); s.id = 'cam-switch-css'; s.textContent = CSS; document.head.append(s); }
  const workflow = document.getElementById('workflow');
  const host = document.createElement('section'); host.id = 'printerCams'; host.hidden = true; host.setAttribute('aria-label', 'Printer cameras');
  const pill = document.createElement('div'); pill.id = 'camSwitch'; pill.hidden = true; pill.setAttribute('role', 'group'); pill.setAttribute('aria-label', 'Which cameras');
  pill.innerHTML = '<button type="button" data-cams="shop" aria-pressed="true">Shop</button><button type="button" data-cams="printers" aria-pressed="false">Printers</button>';
  app.insertBefore(host, workflow); app.insertBefore(pill, workflow);
  let showing = false, which = 'shop', cams = null;
  const apply = () => {
    pill.hidden = !showing;
    app.dataset.cams = showing ? which : '';
    host.hidden = !showing || which !== 'printers';
    for (const b of pill.children) b.setAttribute('aria-pressed', String(b.dataset.cams === which));
    if (!host.hidden && !cams) { const door = doorLink(); cams = door ? mountDoorCams(host, door) : mountPrinterCams(host); }
    if (host.hidden && cams) { cams.destroy(); cams = null; }   // nothing keeps asking the shop link while the tiles are out of sight
  };
  pill.addEventListener('click', e => { const b = e.target.closest('[data-cams]'); if (!b) return; which = b.dataset.cams; apply(); });
  return {show(on) { if (showing === Boolean(on)) return; showing = Boolean(on); if (!showing) which = 'shop'; apply(); }, get which() { return which; }};
}
