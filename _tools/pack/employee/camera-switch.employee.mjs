// Employee edition's Cameras screen (21 Dec 2026, Claude orders-labels side session). Replaces printer-cams/camera-switch.mjs
// in the employee pack only. Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3): the employee app has the printer
// cameras, read only through Gabe's printer door. So this screen is the printer tiles and nothing else.
import {doorLink} from './door-link.mjs';
import {mountDoorCams} from './door-cams.mjs';

const CSS = `
#printerCams[hidden]{display:none!important}
#printerCams{grid-area:1/1;position:relative;z-index:22;min-height:0;min-width:0;overflow:auto;background:#090e0e;
  padding:calc(8px + env(safe-area-inset-top,0px)) max(8px,env(safe-area-inset-right)) 10px max(8px,env(safe-area-inset-left))}
#printerCams .pcam{background:transparent;padding:0}
#printerCams .pcam-none{margin:24px 12px;color:#dce7e4;font:600 15px/1.4 system-ui,-apple-system,sans-serif;text-align:center}
`;

export function mountCameraSwitch(app) {
  if (!document.getElementById('cam-switch-css')) { const s = document.createElement('style'); s.id = 'cam-switch-css'; s.textContent = CSS; document.head.append(s); }
  const workflow = document.getElementById('workflow');
  const host = document.createElement('section'); host.id = 'printerCams'; host.hidden = true; host.setAttribute('aria-label', 'Printer cameras');
  app.insertBefore(host, workflow);
  let showing = false, cams = null;
  const apply = () => {
    host.hidden = !showing;
    if (showing && !cams) {
      const door = doorLink();
      if (door) cams = mountDoorCams(host, door);
      else { host.innerHTML = '<p class="pcam-none">Printer cameras are not on this copy.</p>'; cams = {destroy() { host.replaceChildren(); }}; }
    }
    if (!showing && cams) { cams.destroy(); cams = null; }   // nothing keeps asking the door while the tiles are out of sight
  };
  return {show(on) { if (showing === Boolean(on)) return; showing = Boolean(on); apply(); }, get which() { return 'printers'; }};
}
