// Simulated Wyze Bulb Cam: same report shape the live adapter fills from the real camera.
// Wording and order follow Wyze's guide and support pages (see research/app-controls-and-behavior.md).
// Times marked EST are estimates: Wyze does not publish them.
import {STATUS, SPECS} from './wyze-bulbcam-data.mjs';

export const TIMING = { // seconds, EST
  boot: 18, pairing: 14, finishing: 8, firmware: 95, resetHold: 10, eventTail: 5,
  freeClip: 12, freeCooldown: 300, sirenMax: 30
};
const SD_BYTES_PER_S = 1.5e6 / 8;  // EST: ~1.5 Mbit/s for 2K (bridge bandwidth figure), loops when full
const NIGHT_ENTER_LUX = 3, NIGHT_EXIT_LUX = 10; // EST thresholds with hysteresis
const BULB_LUX_AT_2M = 800 / (4 * Math.PI * 4); // 800 lm point source, lux at 2 m (~16 lux)

export const MENU = ['SD Card', 'Bulb', 'Take Photo', 'Record', 'Siren', 'Smart Focus', 'Timelapse', 'Album', 'Turn Off', 'Reorder'];

export function createBulbCamDevice({setUp = true, camPlus = true, name = 'SkyView 1', clock = () => Date.now()} = {}) {
  const listeners = new Set();
  const s = {
    name, model: 'WYZEC-BC', firmware: '1.0.12.55 (sample)', mode: 'simulation',
    power: false, phase: 'off', phaseT: 0, setUp, camPlus,
    cameraOn: true, liveViewers: 0, eventRec: 0, cooldown: 0, manualRec: false,
    // Anthony, 21 Dec 2026, on the real shop bulb: "Wyze bulb: on". So the light starts on and stays on (it no longer
    // goes dark once the camera is online); the menu-bar Bulb switch can still turn it off.
    bulb: {manual: true, level: 100, motion: true, offTimer: 60, motionT: 0, ambient: false, ambientLevel: 40, ambientSchedule: 'sunset-sunrise'},
    nightMode: 'auto', irLights: true, night: false, roomLux: 300, sunUp: true,
    detection: {on: true, sensitivity: 50, zone: Array(6 * 8).fill(true), motionScore: 0, lastMotion: null},
    sd: {inserted: true, capacityGB: 128, fs: 'exFAT', used: 0, mode: 'events', loops: 0},
    siren: 0, smartFocus: false, timelapse: false, album: [], events: [], log: [],
    setupHeld: 0, signal: 4, extendMm: 0, pan: 0, tilt: 50
  };
  const log = (msg) => { s.log.unshift({t: clock(), msg}); s.log.length = Math.min(s.log.length, 40); };
  const go = (phase) => { s.phase = phase; s.phaseT = 0; };

  function statusKey() {
    if (!s.power) return 'off';
    switch (s.phase) {
      case 'booting': case 'resetting': return 'solidRed';
      case 'updating': return 'solidPurple';
      case 'ready': return 'flashRed';
      case 'pairing': return 'flashRedBlue';
      case 'finishing': return 'flashBlue';
      case 'online': return (s.cameraOn && (s.liveViewers > 0 || s.eventRec > 0 || s.manualRec)) ? 'solidRed' : 'solidBlue';
      default: return 'off';
    }
  }
  const online = () => s.power && s.phase === 'online';
  const sceneLux = () => s.roomLux + (bulbLevel() / 100) * BULB_LUX_AT_2M;

  function bulbLevel() {
    if (!s.power || s.phase === 'off') return 0;
    if (s.phase !== 'online') return 100; // EST: a smart bulb comes on at power-up until the app takes over
    if (s.bulb.manual !== null) return s.bulb.manual ? s.bulb.level : 0;
    if (s.bulb.motionT > 0) return s.bulb.level;
    if (s.bulb.ambient && !s.sunUp) return s.bulb.ambientLevel;
    return 0;
  }

  function tick(dt) {
    if (!s.power) return emit();
    s.phaseT += dt;
    if (s.phase === 'booting' && s.phaseT >= TIMING.boot) { go(s.setUp ? 'online' : 'ready'); log(s.setUp ? 'Connected to Wi-Fi and Wyze' : 'Ready to connect (Bluetooth setup)'); }
    if (s.phase === 'pairing' && s.phaseT >= TIMING.pairing) { go('finishing'); log('Connected, finishing setup'); }
    if (s.phase === 'finishing' && s.phaseT >= TIMING.finishing) { s.setUp = true; go('online'); log('Setup complete'); }
    if (s.phase === 'updating' && s.phaseT >= TIMING.firmware) { s.firmware = s.firmware.replace(/\d+ \(/, m => (parseInt(m) + 1) + ' ('); log('Firmware updated, restarting'); go('booting'); }
    if (s.phase === 'resetting' && s.phaseT >= 3) { s.setUp = false; log('Factory reset done'); go('booting'); }
    if (s.setupHeld > 0) { s.setupHeld += dt; if (s.setupHeld >= TIMING.resetHold && s.phase !== 'resetting') { go('resetting'); log('SETUP held 10 s: factory reset (status light solid red)'); } }

    // Night vision (Advanced Settings > Night Vision Mode, IR Lights).
    const lux = sceneLux();
    const wasNight = s.night;
    if (s.nightMode === 'on') s.night = true;
    else if (s.nightMode === 'off') s.night = false;
    else s.night = s.night ? lux < NIGHT_EXIT_LUX : lux < NIGHT_ENTER_LUX;
    if (!online()) s.night = false;
    if (wasNight !== s.night) log(s.night ? 'Night vision on: IR-cut filter out (click), black and white' : 'Day mode: IR-cut filter in (click), color');

    // Events: recording while motion continues, plus a short tail. Without Cam Plus: 12 s clips, 5 min cool-down.
    if (s.eventRec > 0) { s.eventRec -= dt; if (s.eventRec <= 0) { s.eventRec = 0; if (!s.camPlus) s.cooldown = TIMING.freeCooldown; log('Event recording ended'); } }
    if (s.cooldown > 0) s.cooldown = Math.max(0, s.cooldown - dt);
    if (s.bulb.motionT > 0) s.bulb.motionT = Math.max(0, s.bulb.motionT - dt);
    if (s.siren > 0) s.siren = Math.max(0, s.siren - dt);

    // microSD: continuous, or only during events. Loops when full.
    if (online() && s.cameraOn && s.sd.inserted && (s.sd.mode === 'continuous' || s.eventRec > 0 || s.manualRec)) {
      s.sd.used += SD_BYTES_PER_S * dt;
      const cap = s.sd.capacityGB * 1e9 * .93;
      if (s.sd.used > cap) { s.sd.used -= cap * .02; s.sd.loops++; }
    }
    return emit();
  }

  function motion(score, region) { // score 0..1 from the simulated (or live) picture
    s.detection.motionScore = score;
    if (!online() || !s.cameraOn || !s.detection.on) return;
    const threshold = .18 * (1 - s.detection.sensitivity / 100) + .01;
    if (score < threshold) return;
    s.detection.lastMotion = {t: clock(), score, region};
    if (s.bulb.motion && (!s.sunUp || s.night)) { if (s.bulb.motionT <= 0) log('Motion: light on (Activate When: Motion)'); s.bulb.motionT = s.bulb.offTimer; }
    if (s.eventRec > 0) { if (s.camPlus) s.eventRec = Math.max(s.eventRec, TIMING.eventTail); return; }
    if (s.cooldown > 0) return;
    s.eventRec = s.camPlus ? TIMING.eventTail + 4 : TIMING.freeClip;
    s.events.unshift({t: clock(), kind: 'Motion', camPlus: s.camPlus, night: s.night, sd: s.sd.inserted});
    s.events.length = Math.min(s.events.length, 30);
    log('Motion event recording (status light solid red)');
  }

  const actions = {
    power(on) { // the wall switch on the fixture
      if (on === s.power) return;
      s.power = on; s.liveViewers = 0; s.eventRec = 0; s.setupHeld = 0;
      if (on) { go('booting'); log('Power on: initializing (solid red)'); } else { go('off'); log('Power off at the switch'); }
    },
    setupDown() { if (s.power) s.setupHeld = .0001; },
    setupUp() { const held = s.setupHeld; s.setupHeld = 0; if (s.power && held > 0 && held < TIMING.resetHold && s.phase === 'ready') log('SETUP pressed: still ready to connect'); },
    appAddDevice() { if (s.phase === 'ready') { go('pairing'); log('Wyze app: Add Device > Cameras > Wyze Bulb Cam (Bluetooth)'); } },
    firmwareUpdate() { if (online()) { go('updating'); log('Firmware update started (solid purple)'); } },
    watchLive(on) { s.liveViewers = Math.max(0, s.liveViewers + (on ? 1 : -1)); },
    menu(item) {
      if (!online()) return;
      switch (item) {
        case 'Bulb': s.bulb.manual = !(bulbLevel() > 0); s.bulb.motionT = 0; log('Bulb ' + (s.bulb.manual ? 'on' : 'off') + ' (menu bar)'); break;
        case 'Take Photo': s.album.unshift({t: clock(), kind: 'Photo'}); log('Photo saved to Album'); break;
        case 'Record': s.manualRec = !s.manualRec; if (!s.manualRec) s.album.unshift({t: clock(), kind: 'Video'}); log(s.manualRec ? 'Recording to phone' : 'Recording saved to Album'); break;
        case 'Siren': s.siren = s.siren > 0 ? 0 : TIMING.sirenMax; log(s.siren ? 'Siren sounding' : 'Siren stopped'); break;
        case 'Smart Focus': s.smartFocus = !s.smartFocus; break;
        case 'Timelapse': s.timelapse = !s.timelapse; log('Timelapse ' + (s.timelapse ? 'started' : 'stopped')); break;
        case 'Turn Off': s.cameraOn = !s.cameraOn; log('Camera ' + (s.cameraOn ? 'turned on' : 'turned off') + ' in app'); break;
      }
    },
    set(path, value) { // e.g. set('bulb.level', 70), set('nightMode','off')
      const keys = path.split('.'); let o = s; while (keys.length > 1) o = o[keys.shift()];
      o[keys[0]] = value;
      if (path === 'bulb.level' && s.bulb.manual === null) s.bulb.manual = true;
      log('Setting ' + path + ' = ' + (Array.isArray(value) ? 'grid' : value));
    },
    sdInsert(on) { if (on && s.power) { log('microSD inserted'); } s.sd.inserted = on; if (!on) log('microSD removed'); },
    sdFormat() { s.sd.used = 0; s.sd.loops = 0; log('microSD formatted (' + s.sd.fs + ')'); },
    environment({roomLux, sunUp}) { if (roomLux !== undefined) s.roomLux = roomLux; if (sunUp !== undefined) s.sunUp = sunUp; },
    mount({extendMm, pan, tilt}) { if (extendMm !== undefined) s.extendMm = extendMm; if (pan !== undefined) s.pan = pan; if (tilt !== undefined) s.tilt = tilt; }
  };

  function report() {
    const key = statusKey();
    return {
      name: s.name, model: s.model, firmware: s.firmware, mode: s.mode, power: s.power, phase: s.phase, setUp: s.setUp,
      status: {key, ...STATUS[key]}, online: online(), cameraOn: s.cameraOn,
      bulb: {...s.bulb, brightness: s.bulb.level, level: bulbLevel(), lumens: Math.round(SPECS.bulb.lumens * bulbLevel() / 100)}, // level = light output now; brightness = app setting
      night: s.night, nightMode: s.nightMode, irOn: s.night && s.irLights && online() && s.cameraOn,
      lux: sceneLux(), recording: s.eventRec > 0 || s.manualRec, eventRec: s.eventRec, cooldown: s.cooldown,
      detection: {...s.detection}, sd: {...s.sd, usedGB: s.sd.used / 1e9}, siren: s.siren > 0,
      smartFocus: s.smartFocus, timelapse: s.timelapse, album: s.album, events: s.events, log: s.log,
      setupHeld: s.setupHeld, camPlus: s.camPlus, liveViewers: s.liveViewers,
      mount: {extendMm: s.extendMm, pan: s.pan, tilt: s.tilt}
    };
  }
  function emit() { const r = report(); for (const f of listeners) f(r); return r; }

  return {tick, motion, report, actions, subscribe(f) { listeners.add(f); return () => listeners.delete(f); }, state: s};
}

export function blinkColor(statusKey, t) {
  const seq = STATUS[statusKey]?.seq ?? STATUS.off.seq;
  const total = seq.reduce((a, [, d]) => a + d, 0);
  let x = t % total;
  for (const [c, d] of seq) { if (x < d) return c; x -= d; }
  return seq[0][0];
}
