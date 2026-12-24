// The Shop | Home switch (21 Dec 2026): one at the top of the app, and one at the top of the Printers list.
// Anthony, 21 Dec 2026 (summary, relayed by orchestrator 3): a switch at the top to go between the home print farm and the
// shop; under Printers, a tab that gets you to the home printers. Shown only where home/site.mjs allows the home farm
// (his practice app and Gabe's version, signed in), never in an employee view. Switching opens the same app on the other floor.
import {SITE, IS_HOME, HOME_ALLOWED, switchSite} from './site.mjs';

const ICON = {
  shop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 9.5 5 4.5h14l1.5 5M4.5 9.5V20h15V9.5M3.5 9.5h17M9.5 20v-5.5h5V20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5.5h4V20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
};
const LABEL = {shop: 'Shop', paint: 'Spray area', home: 'Home'};
// The words the shared screens show on the home floor are in home/home-room.mjs (signed-in only, 21 Dec 2026).

function group(where) {
  const sites = where === 'printers' ? ['shop', 'home'] : HOME_ALLOWED ? ['shop', 'paint', 'home'] : ['shop', 'paint'];
  return '<div class="site-switch" data-where="' + where + '" role="group" aria-label="Workshop areas">' +
    sites.map(s => '<button type="button" data-site="' + s + '" aria-pressed="' + (s === SITE) + '"' +
      (s === SITE ? ' aria-current="page"' : '') + '>' + (ICON[s] || '') + '<span>' + LABEL[s] + '</span></button>').join('') + '</div>';
}

// Printers list: the tab row above the printer tiles ('' where the home farm is not offered).
export function siteTabs() { return HOME_ALLOWED ? group('printers') : ''; }

const CSS = `
.site-switch{display:inline-flex;flex:none;align-items:center;gap:1px;padding:2px;border-radius:8px;border:1px solid #476554;background:#203229}
.site-switch button{display:inline-flex;align-items:center;justify-content:center;gap:4px;min-height:36px;min-width:44px;padding:0 8px;
  border:0;border-radius:6px;background:transparent;color:#e1eee2;font:780 .75rem/1 system-ui,sans-serif;cursor:pointer}
.site-switch button svg{width:16px;height:16px;flex:none}
.site-switch button[aria-pressed="true"]{background:#d3e8bb;color:#203221}
.site-switch[data-where="printers"]{display:flex;margin:0 0 8px;border-color:#b9c8b0;background:#e7eee0}
.site-switch[data-where="printers"] button{flex:1;min-height:42px;font-size:.82rem;color:#2c3e2e}
.site-switch[data-where="printers"] button[aria-pressed="true"]{background:#203229;color:#f1f7ec}
html:is([data-site="home"],[data-site="paint"]) #openTvRemote{display:none!important}
.header:has(#titanMode:not([hidden])) .site-switch[data-where="header"]{display:none} /* Printers: the list has its own Shop | Home tab */
@media(orientation:landscape) and (max-height:500px){.site-switch[data-where="printers"]{margin:0 0 5px}.site-switch[data-where="printers"] button{min-height:32px;font-size:.75rem}}
@media(orientation:portrait) and (max-height:700px){.site-switch[data-where="printers"]{margin:0 0 4px;padding:1px}.site-switch[data-where="printers"] button{min-height:32px;font-size:.78rem}} /* 360x640: fit without scrolling */
@media(max-width:440px){.site-switch[data-where="header"] button{min-width:40px;padding:0 6px;gap:3px}.site-switch[data-where="header"] button svg{display:none}}
`;

let mounted = false;
export function mountSiteSwitch() {
  document.documentElement.dataset.site = SITE;
  if (mounted) return;
  mounted = true;
  const style = document.createElement('style'); style.id = 'siteSwitchCss'; style.textContent = CSS; document.head.append(style);
  const controls = document.querySelector('.header .workshop-controls');
  if (controls) controls.insertAdjacentHTML('afterbegin', group('header'));
  // One listener for both switches. The Printers tab lands on the other floor's printer list.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.site-switch [data-site]');
    if (!button) return;
    event.preventDefault(); event.stopPropagation();
    const where = button.closest('.site-switch').dataset.where;
    // Land on the same screen of the other floor (Workshop, Orders, Printers or Cameras).
    const screen = document.getElementById('workshop')?.dataset.screen;
    const same = where === 'printers' ? '#printers' : {orders: '#orders', printers: '#printers', cameras: '#cameras'}[screen] || '';
    switchSite(button.dataset.site, button.dataset.site === 'paint' ? '' : same);
  }, true);
}
export {IS_HOME};
