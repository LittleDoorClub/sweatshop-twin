// The printer door owns physical jobs. This view can remember a bed check on
// this device while older doors do not provide a shared completion record.
import {isFinished} from './door-link.mjs';

const KEY = 'sweatshop.bed-alerts.v1';
const isRunning = row => /^(RUNNING|PRINTING|PREPARE|PREPARING)$/i.test(row.state || '');
const isFresh = row => !row.stale && (row.age_s == null || row.age_s <= 60);

export function updateBedAlerts(previous, rows) {
  const next = {...previous};
  for (const row of rows) {
    if (!isFresh(row)) continue;
    const prior = Object.hasOwn(next, row.name) ? next[row.name] : null;
    if (row.bed_clear_required === false || isRunning(row)) {
      delete next[row.name];
      continue;
    }
    if (!(row.bed_clear_required === true || isFinished(row))) continue;
    const id = row.completion_id || '';
    if (prior && (!id || id === prior.id)) continue;
    Object.defineProperty(next, row.name, {
      enumerable: true, configurable: true, writable: true, value: {id, cleared: false},
    });
  }
  return next;
}

function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; }
  catch { return {}; }
}

const CSS = `
.bed-alerts-button{position:fixed;z-index:54;right:10px;bottom:var(--bed-alerts-bottom,76px);
 min-height:44px;padding:0 14px;border:1px solid #a27632;border-radius:12px;background:#fff0cf;color:#392711;
 box-shadow:0 3px 14px #14241c33;font:700 13px system-ui,sans-serif}
.bed-alerts{width:min(420px,calc(100% - 24px));max-height:min(72vh,580px);box-sizing:border-box;border:1px solid #cad8d0;
 border-radius:16px;background:#fafffb;color:#172d28;padding:14px;font:14px system-ui,sans-serif}
.bed-alerts::backdrop{background:#13252380}.bed-alerts h2{font-size:18px;margin:0}
.bed-alerts header,.bed-alerts li,.bed-alerts footer{display:flex;align-items:center;justify-content:space-between;gap:8px}
.bed-alerts footer{flex-wrap:wrap}.bed-alerts ul{margin:8px 0;padding:0;list-style:none}
.bed-alerts li{padding:6px 0;border-bottom:1px solid #dce8df}
.bed-alerts li strong{flex:1;overflow-wrap:anywhere}.bed-alerts p{color:#43594e;font-size:13px;margin:8px 0}
.bed-alerts button{min-height:44px;min-width:44px;background:#e6f1e9;color:#1b382c;border:1px solid #cadbd1;
 border-radius:10px;padding:0 10px;font:650 13px system-ui,sans-serif}
.bed-alerts [data-open]{background:#205c47;color:white;border-color:#205c47}
@media(max-width:600px){#workshop[data-screen=shop] ~ .bed-alerts-button{bottom:calc(var(--bed-alerts-bottom,76px) + 88px)}}
#printerModes .bed-alerts-button{position:static;grid-column:1/-1;justify-self:end;padding:0 12px;background:#fff0cf;color:#392711}
#orcaToolbar .bed-alerts-button{position:static;margin-inline-start:auto;min-height:26px;padding:0 9px;
  font-size:12px;box-shadow:none;border-radius:7px}
.bed-alerts-button[hidden],#printerModes .bed-alerts-button[hidden]{display:none}
`;

export function mountBedAlerts(link, workflow, openPrinter, printerModes) {
  if (!link) return;
  let records = load();
  let known = new Set();
  let audio;
  let visible = [];
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const button = document.createElement('button');
  button.className = 'bed-alerts-button';
  button.type = 'button';
  button.hidden = true;
  button.setAttribute('aria-haspopup', 'dialog');
  const dialog = document.createElement('dialog');
  dialog.className = 'bed-alerts';
  dialog.setAttribute('aria-labelledby', 'bed-alerts-title');
  dialog.innerHTML = '<header><h2 id="bed-alerts-title">Beds to clear</h2><button type="button" data-close>Close</button></header><p>Remove the finished print and check the bed in person.</p><ul></ul><footer><button type="button" data-sound>Turn on sound</button></footer><p data-message aria-live="polite"></p>';
  const list = dialog.querySelector('ul');
  const message = dialog.querySelector('[data-message]');
  document.body.append(button, dialog);
  const workshop = workflow.closest('#workshop');
  if (workshop && printerModes) {
    const desktop = matchMedia('(min-width:951px)');
    const orcaToolbar = workshop.querySelector('#orcaToolbar');
    const placeAlert = () => {
      const inDesktopOrca = desktop.matches && workshop.classList.contains('orca-device') && orcaToolbar;
      const host = inDesktopOrca ? orcaToolbar : workshop.dataset.device ? printerModes : document.body;
      if (button.parentNode !== host) host.append(button);
    };
    new MutationObserver(placeAlert).observe(workshop, {attributes: true, attributeFilter: ['data-device','class']});
    desktop.addEventListener('change', placeAlert);
    placeAlert();
  }

  let positionFrame = 0;
  function position() {
    if (positionFrame) return;
    positionFrame = requestAnimationFrame(() => {
      positionFrame = 0;
      const {top} = workflow.getBoundingClientRect();
      const bottom = Math.max(12, innerHeight - top + 8) + 'px';
      if (button.style.getPropertyValue('--bed-alerts-bottom') !== bottom) button.style.setProperty('--bed-alerts-bottom', bottom);
    });
  }
  new ResizeObserver(position).observe(workflow);
  window.addEventListener('resize', position);
  position();
  function chime() {
    if (audio?.state !== 'running') return;
    const now = audio.currentTime;
    const volume = audio.createGain();
    volume.gain.setValueAtTime(.08, now);
    volume.gain.exponentialRampToValueAtTime(.001, now + .55);
    const tone = audio.createOscillator();
    tone.frequency.setValueAtTime(660, now);
    tone.frequency.setValueAtTime(880, now + .15);
    tone.connect(volume).connect(audio.destination);
    tone.start();
    tone.stop(now + .55);
  }
  function paint() {
    const old = new Set(visible);
    visible = Object.keys(records).filter(name => known.has(name) && !records[name].cleared);
    button.hidden = !visible.length;
    button.textContent = visible.length === 1 ? '1 bed to clear' : visible.length + ' beds to clear';
    if (visible.some(name => !old.has(name))) chime();
    if (!dialog.open) return;
    const focus = document.activeElement;
    list.replaceChildren(...visible.map(name => {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      title.textContent = name;
      const view = document.createElement('button');
      view.type = 'button';
      view.dataset.open = name;
      view.textContent = 'View';
      view.addEventListener('click', () => { dialog.close(); openPrinter(name); });
      const confirm = document.createElement('button');
      confirm.type = 'button';
      confirm.dataset.clear = name;
      confirm.textContent = 'Bed clear';
      confirm.setAttribute('aria-label', 'Confirm ' + name + ' bed is clear');
      confirm.addEventListener('click', () => {
        if (!window.confirm('Is the ' + name + ' bed physically clear?')) return;
        records = {...records, [name]: {...records[name], cleared: true}};
        save();
        message.textContent = 'Cleared on this device. Start the next job in LIVE Printers.';
        paint();
        dialog.querySelector('[data-close]').focus();
      });
      item.append(title, view, confirm);
      return item;
    }));
    if (focus?.dataset.open || focus?.dataset.clear) {
      [...list.querySelectorAll('button')].find(item => (item.dataset.open && item.dataset.open === focus.dataset.open)
        || (item.dataset.clear && item.dataset.clear === focus.dataset.clear))?.focus();
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(records)); } catch { /* The open app still keeps the alert. */ }
  }
  button.addEventListener('click', () => { message.textContent = ''; dialog.showModal(); paint(); });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') event.stopPropagation(); });
  dialog.querySelector('[data-sound]').addEventListener('click', async event => {
    const control = event.currentTarget;
    try {
      audio ??= new AudioContext();
      await audio.resume();
      chime();
      control.textContent = 'Sound on';
    } catch { message.textContent = 'Sound is unavailable on this device.'; }
  });
  window.addEventListener('storage', event => {
    if (event.key === KEY) { records = load(); paint(); }
  });
  link.subscribe(current => {
    if (current.printers.length) known = new Set(current.printers.map(printer => printer.name));
    if (current.mode === 'live') {
      const next = updateBedAlerts(records, current.status.values());
      if (JSON.stringify(next) === JSON.stringify(records)) return paint();
      records = next;
      save();
    }
    paint();
  });
  function poll() { link.need('bed-alerts', !document.hidden); }
  document.addEventListener('visibilitychange', poll);
  poll();
}
