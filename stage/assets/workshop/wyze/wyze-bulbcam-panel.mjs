// Phone panel for the Bulb Cam: live picture + Wyze menu bar, settings, the fixture's physical
// controls, and the parts explorer (outside > inside > board > chip with a spec card).
// Everything is namespaced .wbc-* so it can sit inside Build 19 without clashing.
import {MENU} from './wyze-bulbcam-device.mjs';
import {PARTS, STATUS, IDENTITY} from './wyze-bulbcam-data.mjs';
import {INTERNAL_PARTS} from './wyze-bulbcam-internals.mjs';

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const ICON = {
  'SD Card': 'M7 3h8l4 4v14H7zM10 3v4M13 3v4M16 5v2', Bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z',
  'Take Photo': 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', Record: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  Siren: 'M6 18V12a6 6 0 0 1 12 0v6M4 18h16v3H4zM12 2v2M3 7l1.5 1M21 7l-1.5 1', 'Smart Focus': 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M9 12h6M12 9v6',
  Timelapse: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', Album: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4',
  'Turn Off': 'M12 3v9M6.3 7a8 8 0 1 0 11.4 0', Reorder: 'M5 7h14M5 12h14M5 17h14'
};
const icon = (k, cls = '') => `<svg class="wbc-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k] || ''}"/></svg>`;

export function createBulbCamPanel({host, device, model, getVideo, onLevel, onSelectPart, onClose, mode = 'simulation'}) {
  const el = document.createElement('section'); el.className = 'wbc'; el.dataset.mode = mode;
  el.innerHTML = `
  <header class="wbc-head">
    <div class="wbc-title"><b>${esc(IDENTITY.gabeName)}</b><small>Wyze Bulb Cam · ${mode === 'live' ? 'LIVE camera' : 'simulation'}</small></div>
    <span class="wbc-chip" id="wbcStatus"><i></i><span></span></span>
    ${onClose ? '<button class="wbc-x" data-k="close" aria-label="Close camera">×</button>' : ''}
  </header>
  <div class="wbc-tabs" role="tablist">
    <button role="tab" data-tab="live" aria-selected="true">Camera</button>
    <button role="tab" data-tab="settings" aria-selected="false">Settings</button>
    <button role="tab" data-tab="room" aria-selected="false">In the room</button>
    <button role="tab" data-tab="parts" aria-selected="false">Parts</button>
  </div>
  <div class="wbc-body">
    <div class="wbc-pane" data-pane="live">
      <div class="wbc-video"><canvas id="wbcCanvas"></canvas><div class="wbc-veil" id="wbcVeil"></div>
        <span class="wbc-badge" id="wbcBadge">2K</span><span class="wbc-rec" id="wbcRec">● REC</span><span class="wbc-night" id="wbcNight">IR</span></div>
      <div class="wbc-menu" id="wbcMenu">${MENU.map(m => `<button data-menu="${m}">${icon(m)}<span>${m}</span></button>`).join('')}</div>
      <p class="wbc-meaning" id="wbcMeaning"></p>
      <ol class="wbc-log" id="wbcLog"></ol>
    </div>
    <div class="wbc-pane" data-pane="settings" hidden>
      <h4>Bulb Settings</h4>
      <label class="wbc-row">Brightness Level <input type="range" id="wbcLevel" min="1" max="100" value="100"><output id="wbcLevelOut"></output></label>
      <label class="wbc-row">Activate When: Motion <input type="checkbox" id="wbcMotionLight" checked></label>
      <label class="wbc-row">Lights Off Timer <select id="wbcOffTimer"><option value="15">15 s</option><option value="30">30 s</option><option value="60" selected>1 min</option><option value="180">3 min</option><option value="300">5 min</option></select></label>
      <label class="wbc-row">Ambient Light (sunset to sunrise) <input type="checkbox" id="wbcAmbient"></label>
      <label class="wbc-row">Ambient Brightness Level <input type="range" id="wbcAmbientLevel" min="1" max="100" value="40"><output id="wbcAmbientOut"></output></label>
      <h4>Detection Settings</h4>
      <label class="wbc-row">Motion Detection <input type="checkbox" id="wbcDetect" checked></label>
      <label class="wbc-row">Motion Detection Sensitivity <input type="range" id="wbcSens" min="1" max="100" value="50"><output id="wbcSensOut"></output></label>
      <div class="wbc-row wbc-zone-row">Detection Zone <div class="wbc-zone" id="wbcZone">${Array.from({length: 48}, (_, i) => `<button data-cell="${i}" aria-pressed="true"></button>`).join('')}</div></div>
      <h4>Advanced Settings</h4>
      <label class="wbc-row">Night Vision Mode <select id="wbcNightMode"><option value="auto">Auto</option><option value="on">On</option><option value="off">Off</option></select></label>
      <label class="wbc-row">Night Vision IR Lights <input type="checkbox" id="wbcIr" checked></label>
      <h4>microSD Card</h4>
      <label class="wbc-row">Record to card <select id="wbcSdMode"><option value="events">Events only</option><option value="continuous">Continuous</option></select></label>
      <div class="wbc-row"><span id="wbcSdInfo"></span><button class="wbc-btn" data-k="format">Format</button></div>
      <h4>Device Info</h4>
      <div class="wbc-row"><span>Model</span><b>WYZEC-BC</b></div>
      <div class="wbc-row"><span>Firmware</span><b id="wbcFw"></b><button class="wbc-btn" data-k="firmware">Update</button></div>
      <div class="wbc-row"><span>Plan</span><b id="wbcPlan"></b></div>
      <p class="wbc-note">Names follow Wyze's help pages. Timer choices, thresholds and timings marked "est." in the code are estimates.</p>
    </div>
    <div class="wbc-pane" data-pane="room" hidden>
      <div class="wbc-row"><span>Wall switch (powers the fixture)</span><button class="wbc-switch" id="wbcPower" aria-pressed="false"><i></i></button></div>
      <div class="wbc-row"><span>SETUP button (under the head). Hold 10 s = factory reset</span><button class="wbc-btn wbc-hold" id="wbcSetup">Press / hold</button></div>
      <div class="wbc-row"><span>Wyze app: Add Device (Bluetooth)</span><button class="wbc-btn" data-k="pair">Add</button></div>
      <div class="wbc-row"><span>microSD card</span><button class="wbc-switch" id="wbcSd" aria-pressed="true"><i></i></button></div>
      <label class="wbc-row">Pull down (telescopic rod) <input type="range" id="wbcExtend" min="0" max="30" value="0"><output id="wbcExtendOut"></output></label>
      <label class="wbc-row">Swivel (pan) <input type="range" id="wbcPan" min="-180" max="180" value="0"><output id="wbcPanOut"></output></label>
      <label class="wbc-row">Tilt <input type="range" id="wbcTilt" min="0" max="90" value="50"><output id="wbcTiltOut"></output></label>
      <label class="wbc-row">Room light <input type="range" id="wbcRoom" min="0" max="500" value="300"><output id="wbcRoomOut"></output></label>
      <label class="wbc-row">Sun is up <input type="checkbox" id="wbcSun" checked></label>
      <label class="wbc-row">Show what it sees (view cone) <input type="checkbox" id="wbcCone" checked></label>
    </div>
    <div class="wbc-pane" data-pane="parts" hidden>
      <div class="wbc-levels" role="group" aria-label="Detail level">${['outside', 'inside', 'board', 'chip'].map((l, i) => `<button data-level="${l}" aria-pressed="${i === 0}">${['Outside', 'Inside', 'Boards', 'Chips'][i]}</button>`).join('')}</div>
      <div class="wbc-parts"><ul class="wbc-tree" id="wbcTree"></ul><article class="wbc-card" id="wbcCard"></article></div>
    </div>
  </div>`;
  host.appendChild(el);
  const $ = id => el.querySelector('#' + id);
  const all = [...PARTS, ...INTERNAL_PARTS];
  let level = 'outside', selected = 'bulbcam', lastLogKey = '';

  // Tabs.
  el.querySelector('.wbc-tabs').addEventListener('click', e => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    el.querySelectorAll('[data-tab]').forEach(t => t.setAttribute('aria-selected', String(t === b)));
    el.querySelectorAll('[data-pane]').forEach(p => { p.hidden = p.dataset.pane !== b.dataset.tab; });
    device.actions.watchLive(false); if (b.dataset.tab === 'live') device.actions.watchLive(true);
    el.dispatchEvent(new CustomEvent('wbc-tab', {detail: b.dataset.tab}));
  });
  device.actions.watchLive(true);
  $('wbcMenu').addEventListener('click', e => { const b = e.target.closest('[data-menu]'); if (b) device.actions.menu(b.dataset.menu); });
  el.addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'format') device.actions.sdFormat();
    if (k === 'firmware') device.actions.firmwareUpdate();
    if (k === 'pair') device.actions.appAddDevice();
    if (k === 'close') onClose?.();
  });
  const bind = (id, path, cast = Number, out) => $(id).addEventListener('input', e => {
    const v = e.target.type === 'checkbox' ? e.target.checked : cast(e.target.value);
    device.actions.set(path, v); if (out) $(out).textContent = v + (out.includes('Level') || out.includes('Ambient') ? '%' : '');
  });
  bind('wbcLevel', 'bulb.level', Number, 'wbcLevelOut'); bind('wbcMotionLight', 'bulb.motion'); bind('wbcOffTimer', 'bulb.offTimer');
  bind('wbcAmbient', 'bulb.ambient'); bind('wbcAmbientLevel', 'bulb.ambientLevel', Number, 'wbcAmbientOut');
  bind('wbcDetect', 'detection.on'); bind('wbcSens', 'detection.sensitivity', Number, 'wbcSensOut');
  bind('wbcNightMode', 'nightMode', String); bind('wbcIr', 'irLights'); bind('wbcSdMode', 'sd.mode', String);
  $('wbcZone').addEventListener('click', e => {
    const c = e.target.closest('[data-cell]'); if (!c) return;
    const zone = device.state.detection.zone.slice(); zone[+c.dataset.cell] = !zone[+c.dataset.cell];
    c.setAttribute('aria-pressed', String(zone[+c.dataset.cell])); device.actions.set('detection.zone', zone);
  });
  const sw = (id, fn) => $(id).addEventListener('click', e => { const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); fn(on); });
  sw('wbcPower', on => device.actions.power(on)); sw('wbcSd', on => device.actions.sdInsert(on));
  const hold = $('wbcSetup');
  hold.addEventListener('pointerdown', () => device.actions.setupDown());
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) hold.addEventListener(ev, () => device.actions.setupUp());
  const mount = (id, key, out, unit) => $(id).addEventListener('input', e => {
    const v = Number(e.target.value); $(out).textContent = v + unit; device.actions.mount({[key]: v});
    if (key === 'extendMm') model.setExtension(v); if (key === 'pan') model.setPan(v); if (key === 'tilt') model.setTilt(v);
  });
  mount('wbcExtend', 'extendMm', 'wbcExtendOut', ' mm'); mount('wbcPan', 'pan', 'wbcPanOut', '°'); mount('wbcTilt', 'tilt', 'wbcTiltOut', '°');
  const m0 = device.state; // start the sliders where the camera actually is
  [['wbcExtend', m0.extendMm, ' mm'], ['wbcPan', m0.pan, '°'], ['wbcTilt', m0.tilt, '°'], ['wbcRoom', m0.roomLux, ' lux']].forEach(([id, v, u]) => { $(id).value = v; $(id + 'Out').textContent = v + u; });
  $('wbcSensOut').textContent = m0.detection.sensitivity; $('wbcAmbientOut').textContent = m0.bulb.ambientLevel + '%';
  $('wbcRoom').addEventListener('input', e => { $('wbcRoomOut').textContent = e.target.value + ' lux'; device.actions.environment({roomLux: Number(e.target.value)}); el.dispatchEvent(new CustomEvent('wbc-room', {detail: Number(e.target.value)})); });
  $('wbcSun').addEventListener('change', e => device.actions.environment({sunUp: e.target.checked}));
  $('wbcCone').addEventListener('change', e => el.dispatchEvent(new CustomEvent('wbc-cone', {detail: e.target.checked})));

  // Parts explorer.
  function renderTree() {
    const order = {outside: 0, inside: 1, board: 2, chip: 3};
    const shown = all.filter(p => order[p.level] <= order[level]);
    const kids = id => shown.filter(p => p.parent === id);
    const li = p => `<li><button data-part="${p.id}" aria-current="${p.id === selected}" class="wbc-l-${p.level}">${esc(p.name)}</button>${kids(p.id).length ? `<ul>${kids(p.id).map(li).join('')}</ul>` : ''}</li>`;
    $('wbcTree').innerHTML = shown.filter(p => !p.parent).map(li).join('');
  }
  function renderCard() {
    const p = all.find(x => x.id === selected) || all[0];
    const basis = {measured: 'Measured from FCC photos', label: 'Read off the unit\'s label', guide: 'Wyze quick start guide', official: 'Wyze help pages', read: 'Markings read in the FCC photos', inferred: 'Inferred (not read)', fcc: 'FCC filing'}[p.basis] || p.basis;
    $('wbcCard').innerHTML = `<h3>${esc(p.name)}</h3><p class="wbc-basis wbc-b-${esc(p.basis)}">${esc(basis)}</p><ul>${(p.spec || []).map(s => `<li>${esc(s)}</li>`).join('')}</ul>
      ${p.photo ? `<a class="wbc-photo" href="${esc(p.photo)}" target="_blank" rel="noopener"><img alt="FCC photo of ${esc(p.name)}" src="${esc(p.photo)}"></a>` : ''}`;
  }
  function select(id, from3d = false) { selected = id; renderTree(); renderCard(); if (!from3d) onSelectPart?.(id); }
  $('wbcTree').addEventListener('click', e => { const b = e.target.closest('[data-part]'); if (b) select(b.dataset.part); });
  el.querySelector('.wbc-levels').addEventListener('click', e => {
    const b = e.target.closest('[data-level]'); if (!b) return; level = b.dataset.level;
    el.querySelectorAll('[data-level]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    onLevel?.(level); renderTree();
  });
  renderTree(); renderCard();

  function update(r) {
    const st = $('wbcStatus');
    st.querySelector('i').style.background = r.statusColor || '#000';
    st.querySelector('span').textContent = r.status.label;
    $('wbcMeaning').textContent = 'Status light: ' + r.status.label + ' — ' + r.status.meaning;
    const veil = $('wbcVeil');
    veil.textContent = !r.power ? 'No power (the wall switch is off)' : r.phase === 'booting' ? 'Starting up…' : r.phase === 'updating' ? 'Updating firmware…' : !r.setUp ? 'Not set up: use Add Device' : !r.cameraOn ? 'Camera is turned off' : r.phase !== 'online' ? 'Connecting…' : '';
    veil.hidden = !veil.textContent;
    $('wbcRec').hidden = !r.recording; $('wbcNight').hidden = !r.irOn;
    $('wbcBadge').textContent = r.mode === 'live' ? 'LIVE · 2K' : '2K · sim';
    el.querySelector('[data-menu="Bulb"]').classList.toggle('on', r.bulb.level > 0);
    el.querySelector('[data-menu="Siren"]').classList.toggle('on', r.siren);
    el.querySelector('[data-menu="Smart Focus"]').classList.toggle('on', r.smartFocus);
    el.querySelector('[data-menu="Timelapse"]').classList.toggle('on', r.timelapse);
    el.querySelector('[data-menu="Record"]').classList.toggle('on', r.recording);
    el.querySelector('[data-menu="Turn Off"]').classList.toggle('on', !r.cameraOn);
    $('wbcLevelOut').textContent = r.bulb.level ? r.bulb.lumens + ' lm' : 'off';
    $('wbcSdInfo').textContent = r.sd.inserted ? `${r.sd.capacityGB} GB ${r.sd.fs}: ${r.sd.usedGB.toFixed(2)} GB used${r.sd.loops ? ', looping' : ''}` : 'No card';
    $('wbcFw').textContent = r.firmware; $('wbcPlan').textContent = r.camPlus ? 'Cam Plus' : 'Free (12 s clips)';
    const key = r.log[0] ? r.log[0].t + r.log[0].msg : '';
    if (key !== lastLogKey) { lastLogKey = key; $('wbcLog').innerHTML = r.log.slice(0, 6).map(l => `<li><time>${new Date(l.t).toLocaleTimeString()}</time> ${esc(l.msg)}</li>`).join(''); }
  }

  return {el, update, select, canvas: $('wbcCanvas'), videoHost: el.querySelector('.wbc-video'), level: () => level};
}

export {icon as menuIcon};
