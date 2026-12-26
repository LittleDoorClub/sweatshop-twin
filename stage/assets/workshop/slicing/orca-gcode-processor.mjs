// orca-gcode-processor.mjs
// Reads a G-code file the way OrcaSlicer 2.5.4 does before it draws the Preview tab.
// It is a JavaScript port of the parts of OrcaSlicer that turn G-code into preview data:
//   src/libslic3r/GCode/GCodeProcessor.cpp  (moves, line widths, heights, fan, temperature,
//                                            pressure advance, acceleration, jerk, the time planner,
//                                            the actual-speed split points, seams)
//   src/slic3r/GUI/LibVGCode/LibVGCodeWrapper.cpp  (moves -> preview vertices)
//   src/libvgcode/src/ViewerImpl.cpp, Layers.cpp, ColorRange.cpp, ExtrusionRoles.cpp
//                                           (layers, layer times, color ranges, vertex colors)
// Line numbers in the comments point at those files at tag v2.5.4.
// No DOM in here: the Preview screen (orca-preview.mjs) and the unit tests both use it.

const f = Math.fround;
const EPSILON = 1e-4;                       // libslic3r EPSILON
const MMMIN_TO_MMSEC = f(1 / 60);           // GCodeProcessor.cpp:87
const INCHES_TO_MM = 25.4;
const DEFAULT_TOOLPATH_WIDTH = 0.4;         // GCodeProcessor.cpp:83
const DEFAULT_TOOLPATH_HEIGHT = 0.2;        // GCodeProcessor.cpp:84
const DEFAULT_ACCELERATION = 1500;          // GCodeProcessor.cpp:90
const DEFAULT_RETRACT_ACCELERATION = 1500;  // GCodeProcessor.cpp:91
const DEFAULT_TRAVEL_ACCELERATION = 1250;   // GCodeProcessor.cpp:92
const WIPE_SIZE = f(0.05);                  // GCodeProcessor.cpp:193-194
const QUEUE_SIZE = 64, REFRESH_THRESHOLD = 256; // TimeProcessor::Planner

// libvgcode Types.hpp:120 EMoveType
export const MOVE = { Noop: 0, Retract: 1, Unretract: 2, Seam: 3, ToolChange: 4, ColorChange: 5, PausePrint: 6, CustomGCode: 7, Travel: 8, Wipe: 9, Extrude: 10 };
// libvgcode Types.hpp:141 EGCodeExtrusionRole
export const ROLE = { None: 0, Perimeter: 1, ExternalPerimeter: 2, OverhangPerimeter: 3, InternalInfill: 4, SolidInfill: 5, TopSolidInfill: 6, Ironing: 7, BridgeInfill: 8, GapFill: 9, Skirt: 10, SupportMaterial: 11, SupportMaterialInterface: 12, WipeTower: 13, Custom: 14, BottomSurface: 15, InternalBridgeInfill: 16, Brim: 17, SupportTransition: 18, Mixed: 19 };
// libvgcode Types.hpp:174 EOptionType
export const OPTION = { Travels: 0, Wipes: 1, Retractions: 2, Unretractions: 3, Seams: 4, ToolChanges: 5, ColorChanges: 6, PausePrints: 7, CustomGCodes: 8 };

// ExtrusionEntity.cpp:696-715 role_to_string (the legend labels) and :723-762 string_to_role
const ROLE_NAMES = ['Undefined', 'Inner wall', 'Outer wall', 'Overhang wall', 'Sparse infill', 'Internal solid infill', 'Top surface', 'Ironing', 'Bridge', 'Gap infill', 'Skirt', 'Support', 'Support interface', 'Prime tower', 'Custom', 'Bottom surface', 'Internal Bridge', 'Brim', 'Support transition', 'Multiple'];
export const roleLabel = r => ROLE_NAMES[r] ?? '';
const ROLE_FROM_TAG = new Map(ROLE_NAMES.map((n, i) => [n, i]).filter(([n]) => n !== 'Undefined'));
// GCodeViewer.cpp:398-423 to_string(role), used by the tool position window
const ROLE_SHORT = ['Unknown', 'Inner wall', 'Outer wall', 'Overhang wall', 'Sparse infill', 'Internal solid infill', 'Top surface', 'Ironing', 'Bridge', 'Gap infill', 'Skirt', 'Support', 'Support interface', 'Prime tower', 'Custom', 'Bottom surface', 'Internal bridge', 'Brim', 'Support transition', 'Mixed'];
export const roleShortLabel = r => ROLE_SHORT[r] ?? 'Unknown';
// GCodeViewer.cpp:383-394 to_string(move type)
const MOVE_NAMES = ['Noop', 'Retract', 'Unretract', 'Seam', 'Tool Change', 'Color Change', 'Pause Print', 'Custom G-code', 'Travel', 'Wipe', 'Extrude'];
export const moveLabel = t => MOVE_NAMES[t] ?? 'Unknown';

// libvgcode Types.cpp:13 move_type_to_option
export function moveTypeToOption(t) {
  switch (t) {
    case MOVE.Travel: return OPTION.Travels; case MOVE.Wipe: return OPTION.Wipes;
    case MOVE.Retract: return OPTION.Retractions; case MOVE.Unretract: return OPTION.Unretractions;
    case MOVE.Seam: return OPTION.Seams; case MOVE.ToolChange: return OPTION.ToolChanges;
    case MOVE.ColorChange: return OPTION.ColorChanges; case MOVE.PausePrint: return OPTION.PausePrints;
    case MOVE.CustomGCode: return OPTION.CustomGCodes; default: return -1;
  }
}

const FLAVORS = { marlin: 'marlin', marlin2: 'marlin2', klipper: 'klipper', reprapfirmware: 'rrf' };

// ---------- small math helpers (GCodeProcessor.cpp:206-235) ----------
const sqr = x => x * x;
const estimatedAccelerationDistance = (i, t, a) => a === 0 ? 0 : (sqr(t) - sqr(i)) / (2 * a);
const intersectionDistance = (i, fi, a, d) => a === 0 ? 0 : (2 * a * d - sqr(i) + sqr(fi)) / (4 * a);
const speedFromDistance = (i, d, a) => Math.sqrt(Math.max(0, sqr(i) + 2 * a * d));
const maxAllowableSpeed = (a, v, d) => Math.sqrt(Math.max(0, sqr(v) - 2 * a * d));
const accelerationTimeFromDistance = (i, d, a) => a !== 0 ? (speedFromDistance(i, d, a) - i) / a : 0;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

function calculateTrapezoid(b) { // GCodeProcessor.cpp:341
  let acc = Math.max(0, estimatedAccelerationDistance(b.entry, b.cruise, b.acceleration));
  const dec = Math.max(0, estimatedAccelerationDistance(b.cruise, b.exit, -b.acceleration));
  let cruiseDist = b.distance - acc - dec;
  if (cruiseDist < 0) {
    acc = clamp(intersectionDistance(b.entry, b.exit, b.acceleration, b.distance), 0, b.distance);
    cruiseDist = 0;
    b.cruiseFeedrate = speedFromDistance(b.entry, acc, b.acceleration);
  } else b.cruiseFeedrate = b.cruise;
  b.accelerateUntil = acc;
  b.decelerateAfter = acc + cruiseDist;
}
function blockTime(b) { // GCodeProcessor.hpp:777
  const accT = accelerationTimeFromDistance(b.entry, b.accelerateUntil, b.acceleration);
  const cruiseD = b.decelerateAfter - b.accelerateUntil;
  const cruiseT = b.cruiseFeedrate !== 0 ? cruiseD / b.cruiseFeedrate : 0;
  const decT = accelerationTimeFromDistance(b.cruiseFeedrate, b.distance - b.decelerateAfter, -b.acceleration);
  return accT + cruiseT + decT;
}
function forwardKernel(prev, curr) { // GCodeProcessor.cpp:404
  if (!prev.nominalLength && prev.entry < curr.entry) {
    const v = maxAllowableSpeed(-prev.acceleration, prev.entry, prev.distance);
    if (v < curr.entry) { curr.entry = v; curr.recalculate = true; }
  }
}
function reverseKernel(curr, next) { // GCodeProcessor.cpp:416
  const maxEntry = curr.maxEntrySpeed;
  if (curr.entry !== maxEntry || next.recalculate) {
    const v = curr.nominalLength ? maxEntry : Math.min(maxEntry, maxAllowableSpeed(-curr.acceleration, next.entry, curr.distance));
    if (curr.entry !== v) { curr.entry = v; curr.recalculate = true; }
  }
}
function recalculateTrapezoids(blocks) { // GCodeProcessor.cpp:430
  let curr = null, next = null;
  for (const b of blocks) {
    curr = next; next = b;
    if (curr && (curr.recalculate || next.recalculate)) {
      curr.exit = next.entry; calculateTrapezoid(curr); curr.recalculate = false;
    }
  }
  if (next) { next.exit = next.safeFeedrate; calculateTrapezoid(next); next.recalculate = false; }
}

function parseConfig(lines) {
  const cfg = new Map();
  let inBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i];
    if (!inBlock) { if (s.startsWith('; CONFIG_BLOCK_START')) inBlock = true; continue; }
    if (s.startsWith('; CONFIG_BLOCK_END')) break;
    const m = /^;\s*([A-Za-z0-9_]+)\s*=\s?(.*)$/.exec(s);
    if (m) cfg.set(m[1], m[2].trim());
  }
  return cfg;
}
const numList = v => (v == null || v === '' ? [] : String(v).split(',').map(x => parseFloat(x)).filter(x => Number.isFinite(x)));
const strList = v => (v == null ? [] : String(v).split(/[;,]/).map(s => s.trim().replace(/^"|"$/g, '')));

// One G-code word list, read the way GCodeReader does (GCodeReader.cpp:53-120, 271-344):
// words split on spaces and tabs, a ';' ends the code part, letters are case sensitive.
function readLine(raw) {
  let i = 0; const n = raw.length;
  while (i < n && (raw[i] === ' ' || raw[i] === '\t')) i++;
  if ((raw[i] === 'N' || raw[i] === 'n')) { while (i < n && !' \t;\r'.includes(raw[i])) i++; while (i < n && (raw[i] === ' ' || raw[i] === '\t')) i++; }
  const start = i;
  while (i < n && !' \t;\r'.includes(raw[i])) i++;
  const cmd = raw.slice(start, i);
  const words = [];
  while (i < n && raw[i] !== ';' && raw[i] !== '\r') {
    while (i < n && (raw[i] === ' ' || raw[i] === '\t')) i++;
    if (i >= n || raw[i] === ';' || raw[i] === '\r') break;
    const ws = i;
    while (i < n && !' \t;\r'.includes(raw[i])) i++;
    words.push(raw.slice(ws, i));
  }
  return { cmd, words, raw, start };
}
const NUM_RE = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
// GCodeLine::has_value(char): first word that starts with the letter and parses as a number
function val(L, letter) {
  for (const w of L.words) if (w[0] === letter) { const r = w.slice(1); if (r === '') return 0; if (NUM_RE.test(r)) return parseFloat(r); }
  return undefined;
}
const has = (L, letter) => L.words.some(w => w[0] === letter);
// The axis words X Y Z E F (GCodeReader parse_line_internal keeps the last valid one)
function axisVal(L, letter) {
  let v;
  for (const w of L.words) if (w[0] === letter) { const r = w.slice(1); if (r !== '' && NUM_RE.test(r)) v = parseFloat(r); }
  return v;
}

/**
 * processGcode(text) runs OrcaSlicer's G-code processor over the file text and returns the
 * preview data: final vertices (as typed arrays), layers, statistics and per-type totals.
 */
export function processGcode(text, opts = {}) {
  const maxVertices = opts.maxVertices ?? 3_000_000;
  const lines = text.split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  for (let i = 0; i < lines.length; i++) if (lines[i].endsWith('\r')) lines[i] = lines[i].slice(0, -1);
  const cfg = parseConfig(lines);
  const flavor = FLAVORS[cfg.get('gcode_flavor')] || (cfg.get('gcode_flavor') || 'marlin');
  const klipper = flavor === 'klipper';
  const pm = cfg.get('printer_model');
  const isBBL = pm == null ? true : pm.replace(/^"|"$/g, '').startsWith('Bambu Lab');
  const TAG = isBBL
    ? { role: ' FEATURE: ', wipeStart: ' WIPE_START', wipeEnd: ' WIPE_END', height: ' LAYER_HEIGHT: ', width: ' LINE_WIDTH: ', layer: ' CHANGE_LAYER', color: ' COLOR_CHANGE', pause: ' PAUSE_PRINTING', custom: ' CUSTOM_GCODE' }
    : { role: 'TYPE:', wipeStart: 'WIPE_START', wipeEnd: 'WIPE_END', height: 'HEIGHT:', width: 'WIDTH:', layer: 'LAYER_CHANGE', color: 'COLOR_CHANGE', pause: 'PAUSE_PRINT', custom: 'CUSTOM_GCODE' };

  // ---- configuration (GCodeProcessor::apply_config, GCodeProcessor.cpp:3158-3300) ----
  const diameters = numList(cfg.get('filament_diameter')); if (!diameters.length) diameters.push(1.75);
  const densities = numList(cfg.get('filament_density')); if (!densities.length) densities.push(1.245);
  const costs = numList(cfg.get('filament_cost'));
  const filamentCount = Math.max(diameters.length, 1);
  const filamentColors = strList(cfg.get('filament_colour')).map(c => c || '#FF8000');
  const extruderOffsets = (cfg.get('extruder_offset') || '0x0').split(',').map(s => { const [x, y] = s.split('x').map(Number); return [x || 0, y || 0]; });
  // A key the file does not carry falls back to OrcaSlicer's own default (PrintConfig.cpp:5399-5560)
  const DEF = { machine_max_speed_x: [500, 200], machine_max_speed_y: [500, 200], machine_max_speed_z: [12, 12], machine_max_speed_e: [120, 120],
    machine_max_acceleration_x: [1000, 1000], machine_max_acceleration_y: [1000, 1000], machine_max_acceleration_z: [500, 200], machine_max_acceleration_e: [5000, 5000],
    machine_max_jerk_x: [10, 10], machine_max_jerk_y: [10, 10], machine_max_jerk_z: [0.2, 0.4], machine_max_jerk_e: [2.5, 2.5], machine_max_junction_deviation: [0.01],
    machine_min_extruding_rate: [0, 0], machine_min_travel_rate: [0, 0], machine_max_acceleration_extruding: [1500, 1250],
    machine_max_acceleration_retracting: [1500, 1250], machine_max_acceleration_travel: [0, 0] };
  const opt = k => cfg.has(k) ? numList(cfg.get(k)) : (DEF[k] || []).slice();
  const limitsFlavor = flavor === 'marlin' || flavor === 'marlin2' || flavor === 'klipper' || flavor === 'rrf';
  const lim = {
    accX: opt('machine_max_acceleration_x'), accY: opt('machine_max_acceleration_y'), accZ: opt('machine_max_acceleration_z'), accE: opt('machine_max_acceleration_e'),
    spdX: opt('machine_max_speed_x'), spdY: opt('machine_max_speed_y'), spdZ: opt('machine_max_speed_z'), spdE: opt('machine_max_speed_e'),
    jerkX: opt('machine_max_jerk_x'), jerkY: opt('machine_max_jerk_y'), jerkZ: opt('machine_max_jerk_z'), jerkE: opt('machine_max_jerk_e'),
    jd: opt('machine_max_junction_deviation'), accExtruding: opt('machine_max_acceleration_extruding'), accRetracting: opt('machine_max_acceleration_retracting'),
    accTravel: opt('machine_max_acceleration_travel'), minExtruding: opt('machine_min_extruding_rate'), minTravel: opt('machine_min_travel_rate'),
  };
  if (flavor === 'marlin' || flavor === 'klipper') lim.accTravel = lim.accExtruding.slice(); // GCodeProcessor.cpp:3255
  if (flavor === 'rrf') { lim.minTravel = lim.minTravel.map(() => 0); lim.minExtruding = lim.minExtruding.map(() => 0); }
  if (!limitsFlavor) { /* other firmware: OrcaSlicer keeps its built-in envelope; the file's values are the closest we have */ }
  const gov = (o, id = 0) => (!o || !o.length) ? 0 : (id < o.length ? f(o[id]) : f(o[0]));
  const setOpt = (o, id, v) => { if (id < o.length) o[id] = v; };
  const setAllSlots = (o, v) => { for (let s = 0; s < o.length; s += 2) setOpt(o, s, v); };
  const separateTravelAccel = flavor === 'marlin2' || flavor === 'rrf' || flavor === 'repetier'; // GCodeWriter.cpp:100
  const machine = {
    maxAcceleration: gov(lim.accExtruding), acceleration: 0, maxRetract: gov(lim.accRetracting), retractAcceleration: 0,
    maxTravel: separateTravelAccel ? gov(lim.accTravel) : 0, travelAcceleration: 0, extrudeFactor: 1,
    minimumCruiseRatio: 0.5, requestedAccelToDecel: -1, junctionFlush: 1, queuePriming: true,
    time: 0, prepareTime: 0, firstLayerTime: 0, blocks: [], addBuf: [],
    curr: newState(), prev: newState(),
  };
  machine.acceleration = machine.maxAcceleration > 0 ? machine.maxAcceleration : DEFAULT_ACCELERATION;
  machine.retractAcceleration = machine.maxRetract > 0 ? machine.maxRetract : DEFAULT_RETRACT_ACCELERATION;
  machine.travelAcceleration = machine.maxTravel > 0 ? machine.maxTravel : DEFAULT_TRAVEL_ACCELERATION;
  const firstLayerHeight = Math.abs(parseFloat(cfg.get('initial_layer_print_height') ?? '0.2')) || 0.2;
  const zOffset = parseFloat(cfg.get('z_offset') ?? '0') || 0;
  const loadTime = parseFloat(cfg.get('machine_load_filament_time') ?? '0') || 0;
  const unloadTime = parseFloat(cfg.get('machine_unload_filament_time') ?? '0') || 0;
  const toolChangeTime = parseFloat(cfg.get('machine_tool_change_time') ?? '0') || 0;
  const detectLayerByTag = cfg.get('spiral_mode') === '1' || cfg.get('has_scarf_joint_seam') === '1';
  const retractLen = numList(cfg.get('retraction_length')), retractSpeed = numList(cfg.get('retraction_speed'));
  const deretractSpeed = numList(cfg.get('deretraction_speed')), restartExtra = numList(cfg.get('retract_restart_extra'));

  // ---- processor state (GCodeProcessor::reset, GCodeProcessor.cpp:3781-3871) ----
  let units = 'mm', relGlobal = false, relE = false;
  let start = [0, 0, 0, 0], end = [0, 0, 0, 0];
  const origin = [0, 0, 0, 0];
  let feedrate = 0, width = 0, height = 0, forcedWidth = 0, forcedHeight = 0, mm3 = 0, fan = 0, pa = 0, travelDist = 0;
  let role = ROLE.None, wiping = false, layerId = 0, g1LineId = 0, lineId = 0, lastLineId = 0;
  let extrudedLastZ = 0, processingStartCustom = false, extruderId = -1, measureG29 = false, g29Added = false;
  let cpColor = 0, cpCounter = 0, lastDefaultColor = 0;
  const extruderTemps = new Array(filamentCount).fill(0);
  const filamentIdOf = new Array(16).fill(-1);
  let smoothArc = null, skipEndDelays = false, extruderUnloaded = true;
  const seams = { active: false, first: null };
  let zCorrector = null; // {moveId} after a color change / pause / custom tag
  const filamentId = () => (extruderId < 0 || filamentIdOf[extruderId] < 0) ? 0 : filamentIdOf[extruderId];
  const extruderColors = filamentColors.map((_, i) => i);

  const moves = [newMove()];            // GCodeProcessor.hpp:1507 the first move is a dummy
  const inserts = new Map();            // moveId -> actual-speed vertices placed in front of it
  let travelMoves = 0, travelDistance = 0;
  const roleVolume = new Map();         // filaments_per_role (volume in mm³ before conversion)
  let roleCache = 0, totalVolume = 0, modelVolume = 0, supportVolume = 0, towerVolume = 0;
  const customGcodes = [];
  let truncated = false, virtualSkipped = 0;
  const toolChangeStats = { load: 0, unload: 0, tool: 0, changes: 0 };

  function newState() { return { feedrate: 0, safe: 0, axis: [0, 0, 0, 0], absAxis: [0, 0, 0, 0], enter: [0, 0, 0], exit: [0, 0, 0], jd: [0, 0, 0, 0] }; }
  function copyState(s) { return { feedrate: s.feedrate, safe: s.safe, axis: s.axis.slice(), absAxis: s.absAxis.slice(), enter: s.enter.slice(), exit: s.exit.slice(), jd: s.jd.slice() }; }
  function newMove() { return { gcodeId: 0, type: MOVE.Noop, role: ROLE.None, extruder: 0, color: 0, x: 0, y: 0, z: 0, dE: 0, feedrate: 0, actual: 0, width: 0, height: 0, mm3: 0, travelDist: 0, fan: 0, temp: 0, pa: 0, accel: 0, jerk: 0, time: 0, layerId: 0, internal: false }; }
  function processRoleCache() { // GCodeProcessor.cpp:2673
    if (roleCache !== 0) { roleVolume.set(role, (roleVolume.get(role) || 0) + roleCache); roleCache = 0; }
  }

  // ---- limits (GCodeProcessor.cpp:7931-8240) ----
  const jdValue = () => gov(lim.jd, 0);
  const getAcc = () => machine.acceleration;
  const axisMaxFeed = a => gov([lim.spdX, lim.spdY, lim.spdZ, lim.spdE][a], 0);
  const axisMaxAcc = a => gov([lim.accX, lim.accY, lim.accZ, lim.accE][a], 0);
  function jerkWithJd(a, acceleration) {
    const jd = jdValue(); if (jd <= 0) return 0;
    const am = axisMaxAcc(a); let eff = acceleration;
    if (eff <= 0) eff = getAcc();
    if (am > 0) eff = eff > 0 ? Math.min(eff, am) : am;
    if (eff <= 0) return 0;
    return Math.sqrt(jd * eff * 2.5);
  }
  function axisMaxJerk(a) {
    if (flavor === 'marlin2' && jdValue() > 0) return jerkWithJd(a, getAcc());
    return gov([lim.jerkX, lim.jerkY, lim.jerkZ, lim.jerkE][a], 0);
  }
  function xyzMaxJerk() {
    if (flavor !== 'marlin2' || jdValue() <= 0) return [gov(lim.jerkX), gov(lim.jerkY), gov(lim.jerkZ)];
    return [jerkWithJd(0, getAcc()), jerkWithJd(1, getAcc()), jerkWithJd(2, getAcc())];
  }
  function junctionDeviation() {
    if (klipper) { const scv = gov(lim.jerkX), acc = machine.acceleration; if (scv <= 0 || acc <= 0) return 0; return sqr(scv) * (Math.SQRT2 - 1) / acc; }
    if (flavor === 'marlin2') return jdValue();
    return 0;
  }
  const setAcc = v => { machine.acceleration = machine.maxAcceleration === 0 ? v : Math.min(v, machine.maxAcceleration); };
  const setRetract = v => { machine.retractAcceleration = machine.maxRetract === 0 ? v : Math.min(v, machine.maxRetract); };
  const setTravel = v => { machine.travelAcceleration = machine.maxTravel === 0 ? v : Math.min(v, machine.maxTravel); };
  const minFeed = v => lim.minExtruding.length ? Math.max(v, gov(lim.minExtruding)) : v;
  const minTravelFeed = v => lim.minTravel.length ? Math.max(v, gov(lim.minTravel)) : v;

  function calcVmaxJunctionDeviation(block, prev, curr, hasPrev) { // GCodeProcessor.cpp:8068
    if (klipper) {
      if (!hasPrev || (curr.enter[0] === 0 && curr.enter[1] === 0 && curr.enter[2] === 0) || (prev.exit[0] === 0 && prev.exit[1] === 0 && prev.exit[2] === 0)) return 0;
      const previous = machine.blocks[machine.blocks.length - 1];
      let limit = Math.min(sqr(block.cruise), sqr(prev.feedrate));
      const erc = Math.abs(curr.axis[3] / curr.feedrate - prev.axis[3] / prev.feedrate);
      if (erc > 0) limit = Math.min(limit, sqr(1 / erc));
      const pn = norm3(prev.axis), cn = norm3(curr.axis);
      const pd = pn ? [prev.axis[0] / pn, prev.axis[1] / pn, prev.axis[2] / pn] : [0, 0, 0];
      const cd = cn ? [curr.axis[0] / cn, curr.axis[1] / cn, curr.axis[2] / cn] : [0, 0, 0];
      const cosine = clamp(-(pd[0] * cd[0] + pd[1] * cd[1] + pd[2] * cd[2]), -1, 1);
      const sinHalf = Math.sqrt(0.5 * (1 - cosine)), cosHalf = Math.sqrt(0.5 * (1 + cosine));
      if (sinHalf < 1 && cosHalf > 0) {
        const radius = sinHalf / (1 - sinHalf), halfTan = 0.5 * sinHalf / cosHalf;
        limit = Math.min(limit, radius * block.junctionDeviation * block.acceleration, radius * previous.junctionDeviation * previous.acceleration,
          halfTan * block.distance * block.acceleration, halfTan * previous.distance * previous.acceleration);
      }
      return Math.sqrt(limit);
    }
    const jd = junctionDeviation();
    if (jd <= 0) return -1;
    if (!hasPrev) return 0;
    let cosTheta = -(prev.jd[0] * curr.jd[0] + prev.jd[1] * curr.jd[1] + prev.jd[2] * curr.jd[2] + prev.jd[3] * curr.jd[3]);
    if (cosTheta > 0.999999) return 0;
    cosTheta = Math.max(cosTheta, -0.999999);
    const sinThetaD2 = Math.sqrt(0.5 * (1 - cosTheta));
    const jv = [0, 1, 2, 3].map(i => curr.jd[i] - prev.jd[i]);
    const jn = Math.hypot(...jv);
    const ju = jn > 0 ? jv.map(x => x / jn) : [0, 0, 0, 0];
    let jAcc = block.acceleration;
    for (let a = 0; a < 4; a++) { if (ju[a] === 0) continue; const am = axisMaxAcc(a); if (am > 0) jAcc = Math.min(jAcc, Math.abs(am / ju[a])); }
    let vSqr = (jAcc * jd * sinThetaD2) / (1 - sinThetaD2);
    if (block.distance < 1 && cosTheta < -0.7071067812) {
      const neg = cosTheta < 0 ? -1 : 1, t = neg * cosTheta;
      const asinx = 0.032843707 + t * (-1.451838349 + t * (29.66153956 + t * (-131.1123477 + t * (262.8130562 + t * (-242.7199627 + t * 84.31466202)))));
      const theta = 0.5 * Math.PI + neg * asinx;
      vSqr = Math.min(vSqr, (block.distance * jAcc) / theta);
    }
    vSqr = Math.min(vSqr, Math.min(sqr(block.cruise), sqr(prev.feedrate)));
    return Math.sqrt(vSqr);
  }
  const norm3 = v => Math.hypot(v[0], v[1], v[2]);

  // ---- time planner (TimeMachine::calculate_time GCodeProcessor.cpp:568, plan_klipper :507) ----
  function planKlipper(lazy) {
    const blocks = machine.blocks;
    machine.junctionFlush = machine.requestedAccelToDecel >= 0 ? 0.25 : 0.15;
    machine.queuePriming = false;
    let flushCount = blocks.length, updateFlush = lazy, nextStart = 0, nextMcr = 0, peak = 0, pending = 0;
    for (let i = blocks.length; i-- > 0;) {
      const b = blocks[i];
      const dv2 = 2 * b.distance * b.acceleration;
      const reach = nextStart + dv2;
      const startV2 = Math.min(sqr(b.maxEntrySpeed), reach);
      const reachMcr = nextMcr + b.mcrDeltaV2;
      const mcrStart = Math.min(b.maxMcrEntrySpeedSqr, reachMcr);
      let cruiseV2 = -1; ++pending;
      if (mcrStart < reachMcr) {
        if (mcrStart + b.mcrDeltaV2 > nextMcr || pending > 1) {
          if (updateFlush && peak > 0) { flushCount = i; updateFlush = false; }
          peak = Math.min(sqr(b.cruise), 0.5 * (mcrStart + reachMcr));
        }
        cruiseV2 = Math.min(0.5 * (startV2 + reach), sqr(b.cruise), peak);
        pending = 0;
      }
      b.entry = startV2; b.exit = nextStart; b.cruiseFeedrate = cruiseV2; b.peakCruiseV2 = peak;
      nextStart = startV2; nextMcr = mcrStart;
    }
    if (updateFlush) return 0;
    let prevCruise = 0;
    for (let i = 0; i < flushCount; i++) {
      const b = blocks[i];
      let cruiseV2 = b.cruiseFeedrate;
      if (cruiseV2 < 0) { cruiseV2 = Math.min(prevCruise, b.entry); prevCruise = cruiseV2; } else prevCruise = b.peakCruiseV2;
      const s2 = Math.min(b.entry, cruiseV2), e2 = Math.min(b.exit, cruiseV2);
      const inv = b.acceleration > 0 ? 0.5 / b.acceleration : 0;
      b.entry = Math.sqrt(s2); b.exit = Math.sqrt(e2); b.cruiseFeedrate = Math.sqrt(cruiseV2);
      b.accelerateUntil = (cruiseV2 - s2) * inv; b.decelerateAfter = b.distance - (cruiseV2 - e2) * inv;
    }
    return flushCount;
  }

  function tmCalculateTime(keep, additional, target, isFinal, out) {
    const blocks = machine.blocks;
    const drainFinal = isFinal && machine.addBuf.length > 0;
    if ((klipper ? blocks.length === 0 : blocks.length < 2) && !drainFinal) {
      if (additional > 0) machine.addBuf.push([target, additional]);
      return;
    }
    let buf = machine.addBuf.slice();
    if (additional > 0) buf.push([target, additional]);
    const merged = [];
    for (const it of buf) { if (merged.length && merged[merged.length - 1][0] === it[0]) merged[merged.length - 1][1] += it[1]; else merged.push([it[0], it[1]]); }
    buf = merged;
    let n;
    if (klipper) { n = planKlipper(keep !== 0); keep = blocks.length - n; }
    else {
      for (let i = blocks.length - 1; i > 0; --i) reverseKernel(blocks[i - 1], blocks[i]);
      for (let i = 0; i + 1 < blocks.length; ++i) forwardKernel(blocks[i], blocks[i + 1]);
      recalculateTrapezoids(blocks);
      n = blocks.length - keep;
    }
    let bi = 0;
    for (let i = 0; i < n; i++) {
      const b = blocks[i];
      let motion;
      if (klipper && b.cruiseFeedrate > 0) {
        const c = b.cruiseFeedrate; motion = b.distance / c;
        if (b.acceleration > 0) motion += (sqr(c - b.entry) + sqr(c - b.exit)) / (2 * b.acceleration * c);
      } else motion = blockTime(b);
      let bt = motion;
      if (bi < buf.length && (buf[bi][0] === MOVE.Noop || buf[bi][0] === b.moveType)) { bt += buf[bi][1]; ++bi; }
      machine.time += bt;
      moves[b.moveId].time = bt;
      if (b.prepareStage) machine.prepareTime += bt;
      if (b.layerId === 1) machine.firstLayerTime += bt;
      const cm = moves[b.moveId];
      if (cm.type !== MOVE.Extrude && cm.type !== MOVE.Travel && cm.type !== MOVE.Wipe) continue;
      const pm = moves[b.moveId - 1];
      const interp = pm.type === cm.type;
      if (!interp && pm.type !== MOVE.Extrude && pm.type !== MOVE.Travel && pm.type !== MOVE.Wipe) pm.actual = b.entry;
      const split = t => {
        const x = (1 - t) * pm.x + t * cm.x, y = (1 - t) * pm.y + t * cm.y, z = (1 - t) * pm.z + t * cm.z;
        if (Math.hypot(x - pm.x, y - pm.y, z - pm.z) > EPSILON && Math.hypot(x - cm.x, y - cm.y, z - cm.z) > EPSILON) {
          const L = (a, c) => (1 - t) * a + t * c;
          out.push({ moveId: b.moveId, pos: [x, y, z], actual: b.cruiseFeedrate,
            dE: interp ? L(pm.dE, cm.dE) : cm.dE, feedrate: cm.feedrate, width: interp ? L(pm.width, cm.width) : cm.width,
            height: interp ? L(pm.height, cm.height) : cm.height, mm3: cm.mm3, fan: cm.fan, temp: interp ? L(pm.temp, cm.temp) : cm.temp });
        }
      };
      if (EPSILON < b.accelerateUntil && b.accelerateUntil < b.distance - EPSILON) split(b.accelerateUntil / b.distance);
      const hasDecel = (b.distance - b.decelerateAfter) > EPSILON;
      if (hasDecel && b.decelerateAfter > b.accelerateUntil + EPSILON) split(b.decelerateAfter / b.distance);
      const cruiseOnly = Math.abs((b.decelerateAfter - b.accelerateUntil) - b.distance) < EPSILON;
      out.push({ moveId: b.moveId, pos: null, actual: (cruiseOnly || !hasDecel) ? b.cruiseFeedrate : b.exit });
    }
    machine.addBuf = [];
    if (bi < buf.length) {
      if (isFinal) { for (let i = bi; i < buf.length; i++) machine.time += buf[i][1]; }
      else machine.addBuf = buf.slice(bi);
    }
    if (keep) {
      blocks.splice(0, n);
      if (!klipper && blocks.length) blocks[0].maxEntrySpeed = blocks[0].entry;
    } else blocks.length = 0;
  }

  // GCodeProcessor::calculate_time (GCodeProcessor.cpp:8296): split points become extra vertices
  function calculateTime(keep, additional = 0, target = MOVE.Noop, isFinal = false) {
    const out = [];
    tmCalculateTime(keep, additional, target, isFinal, out);
    let group = [], lastKept = -1;
    for (const e of out) {
      if (e.pos) { group.push(e); continue; }
      const id = e.moveId;
      if (id < moves.length && (lastKept < 0 || id > lastKept)) {
        moves[id].actual = e.actual;
        if (id + 1 < moves.length && moves[id + 1].type === MOVE.Seam) moves[id + 1].actual = e.actual;
        if (group.length) {
          const bm = moves[id];
          inserts.set(id, group.map(g => ({ ...bm, time: 0, x: g.pos[0], y: g.pos[1], z: g.pos[2], actual: g.actual, dE: g.dE, feedrate: g.feedrate, width: g.width, height: g.height, mm3: g.mm3, fan: g.fan, temp: g.temp, internal: true })));
        }
        lastKept = id;
      }
      group = [];
    }
  }
  const simulateSync = (extra = 0, target = MOVE.Noop) => {
    calculateTime(0, extra, target);
    if (klipper) { machine.junctionFlush = machine.requestedAccelToDecel >= 0 ? 2 : 1; machine.queuePriming = true; }
  };

  // ---- store_move_vertex (GCodeProcessor.cpp:7707) ----
  function storeMove(type) {
    const dx = Math.abs(end[0] - start[0]) > 0, dy = Math.abs(end[1] - start[1]) > 0, dz = Math.abs(end[2] - start[2]) > 0, de = Math.abs(end[3] - start[3]) > 0;
    const moveAcc = type === MOVE.Travel ? machine.travelAcceleration : (type === MOVE.Retract || type === MOVE.Unretract) ? machine.retractAcceleration : machine.acceleration;
    const useJd = flavor === 'marlin2' && jdValue() > 0;
    const J = a => useJd ? jerkWithJd(a, moveAcc) : axisMaxJerk(a);
    const jx = J(0), jy = J(1), jz = J(2), je = J(3);
    const jerk = (de && !dx && !dy && !dz) ? je : (dz && !dx && !dy) ? jz : (dx && dy) ? Math.min(jx, jy) : dx ? jx : dy ? jy : dz ? jz : Math.min(jx, jy);
    lastLineId = (type === MOVE.ColorChange || type === MOVE.PausePrint || type === MOVE.CustomGCode) ? lineId + 1 : (type === MOVE.Seam ? lastLineId : lineId);
    if (type === MOVE.Travel) { travelMoves++; travelDistance = f(travelDistance + travelDist); }
    const fid = filamentId();
    const off = extruderOffsets[fid] || [0, 0];
    const z = processingStartCustom ? firstLayerHeight : end[2] - zOffset;
    moves.push({ gcodeId: lastLineId, type, role, extruder: fid, color: cpColor, x: f(end[0] + off[0]), y: f(end[1] + off[1]), z: f(z),
      dE: f(end[3] - start[3]), feedrate, actual: 0, width, height, mm3, travelDist, fan, temp: extruderTemps[fid] ?? 0, pa,
      accel: f(moveAcc), jerk: f(jerk), time: 0, layerId: Math.max(1, layerId) - 1, internal: false });
    if (moves.length > maxVertices) truncated = true;
  }

  // ---- G1 (GCodeProcessor.cpp:5301) ----
  function processG1(axes, fr, fromArc, remaining) {
    const fid = filamentId();
    const diam = fid < diameters.length ? diameters[fid] : diameters[diameters.length - 1];
    const radius = f(0.5 * diam);
    const area = f(Math.PI * radius * radius);
    ++g1LineId;
    const scale = units === 'in' ? INCHES_TO_MM : 1;
    for (let a = 0; a < 4; a++) {
      if (axes[a] !== undefined) {
        const rel = relGlobal || (a === 3 && relE);
        end[a] = rel ? start[a] + axes[a] * scale : origin[a] + axes[a] * scale;
      } else end[a] = start[a];
    }
    if (fr !== undefined) feedrate = f(fr * MMMIN_TO_MMSEC);
    const d = [end[0] - start[0], end[1] - start[1], end[2] - start[2], end[3] - start[3]];
    let maxAbs = 0; for (const x of d) maxAbs = Math.max(maxAbs, Math.abs(f(x)));
    if (maxAbs === 0) return;
    let type;
    if (wiping) type = MOVE.Wipe;
    else if (d[3] < 0) type = (d[0] !== 0 || d[1] !== 0 || d[2] !== 0) ? MOVE.Travel : MOVE.Retract;
    else if (d[3] > 0) {
      if (d[0] === 0 && d[1] === 0) type = d[2] === 0 ? MOVE.Unretract : MOVE.Travel;
      else type = MOVE.Extrude;
    } else if (d[0] !== 0 || d[1] !== 0 || d[2] !== 0) type = MOVE.Travel;
    else type = MOVE.Noop;
    const dxyz = f(Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]));
    travelDist = dxyz;
    const volume = area * d[3];
    if (type === MOVE.Extrude && volume > 0) {
      if (role === ROLE.SupportMaterial || role === ROLE.SupportMaterialInterface || role === ROLE.SupportTransition) supportVolume += volume;
      else if (role === ROLE.WipeTower) towerVolume += volume; else modelVolume += volume;
      roleCache += volume; totalVolume += volume;
    }
    if (type === MOVE.Extrude) {
      mm3 = f(volume / dxyz);
      if (forcedHeight > 0) height = forcedHeight;
      else if (!fromArc) { if (end[2] > extrudedLastZ + EPSILON) height = f(end[2] - extrudedLastZ); }
      if (height === 0) height = f(DEFAULT_TOOLPATH_HEIGHT);
      if (end[2] === 0) end[2] = height;
      if (!fromArc) extrudedLastZ = end[2];
      if (zCorrector) zCorrectorUpdate(height);
      if (forcedWidth > 0) width = forcedWidth;
      else if (role === ROLE.ExternalPerimeter) width = f(d[3] * f(Math.PI * sqr(1.05 * radius)) / (dxyz * height));
      else if (role === ROLE.BridgeInfill || role === ROLE.InternalBridgeInfill || role === ROLE.None) width = f(diameters[fid] * Math.sqrt(d[3] / dxyz));
      else width = f(d[3] * f(Math.PI * sqr(radius)) / (dxyz * height) + f(1 - 0.25 * Math.PI) * height);
      if (width === 0) width = f(DEFAULT_TOOLPATH_WIDTH);
      width = Math.min(width, Math.max(2, 4 * height));
    }
    const sqXyz = f(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
    const distance = sqXyz > 0 ? Math.sqrt(sqXyz) : Math.abs(d[3]);
    const inv = 1 / distance;
    const extrusionOnly = d[0] === 0 && d[1] === 0 && d[2] === 0 && d[3] !== 0;
    const { curr, prev, blocks } = machine;
    curr.feedrate = d[3] === 0 ? minTravelFeed(feedrate) : minFeed(feedrate);
    curr.enter = [d[0], d[1], d[2]];
    const n = norm3(curr.enter);
    if (!extrusionOnly) curr.enter = curr.enter.map(x => x / n);
    curr.exit = curr.enter.slice();
    if (smoothArc) {
      if (smoothArc.first) curr.enter = smoothArc.startTangent.slice();
      if (smoothArc.last) curr.exit = smoothArc.endTangent.slice();
    }
    const n4 = Math.hypot(d[0], d[1], d[2], d[3]);
    curr.jd = n4 > 0 ? d.map(x => x / n4) : [0, 0, 0, 0];
    const block = { moveType: type, role: (type !== MOVE.Travel || role === ROLE.Custom) ? role : ROLE.None, distance, g1LineId,
      moveId: moves.length, remaining: remaining ?? 0, layerId: Math.max(1, layerId), prepareStage: processingStartCustom,
      acceleration: 0, maxEntrySpeed: 0, safeFeedrate: 0, junctionDeviation: 0, maxMcrEntrySpeedSqr: 0, mcrDeltaV2: 0, peakCruiseV2: 0,
      recalculate: false, nominalLength: false, entry: 0, cruise: 0, exit: 0, accelerateUntil: 0, decelerateAfter: 0, cruiseFeedrate: 0 };
    if (smoothArc) curr.feedrate = Math.min(curr.feedrate, Math.sqrt(getAcc() * smoothArc.radius));
    else if (!klipper && (prev.exit[0] !== 0 || prev.exit[1] !== 0) && (curr.enter[0] !== 0 || curr.enter[1] !== 0)) {
      const v1 = [prev.exit[0], prev.exit[1]], v2 = [curr.enter[0], curr.enter[1]];
      const n1 = Math.hypot(...v1), n2 = Math.hypot(...v2);
      v1[0] /= n1; v1[1] /= n1; v2[0] /= n2; v2[1] /= n2;
      const nd = Math.hypot(v2[0] - v1[0], v2[1] - v1[1]);
      if (nd < 0.5 && nd > 0.00001) {
        const dot = v1[0] * v2[0] + v1[1] * v2[1], cross = v1[0] * v2[1] - v1[1] * v2[0];
        const angle = Math.atan2(cross, dot);
        const sinT2 = Math.sqrt((1 - Math.cos(angle)) * 0.5);
        const r = Math.sqrt(sqr(d[0]) + sqr(d[1])) * 0.5 / sinT2;
        curr.feedrate = Math.min(curr.feedrate, Math.sqrt(getAcc() * r));
      }
    }
    if (klipper && !extrusionOnly) { const mv = axisMaxFeed(0); if (mv > 0) curr.feedrate = Math.min(curr.feedrate, mv); }
    const limitExtruder = !klipper || d[3] < 0 || (d[0] === 0 && d[1] === 0);
    let minFactor = 1;
    for (let a = 0; a < 4; a++) {
      curr.axis[a] = curr.feedrate * d[a] * inv;
      if (a === 3) curr.axis[a] *= machine.extrudeFactor;
      curr.absAxis[a] = Math.abs(curr.axis[a]);
      if (curr.absAxis[a] !== 0 && (a !== 3 || limitExtruder) && (!klipper || a === 2 || a === 3)) {
        const am = axisMaxFeed(a);
        if (am !== 0) minFactor = Math.min(minFactor, am / curr.absAxis[a]);
      }
    }
    curr.feedrate *= minFactor;
    block.cruise = curr.feedrate;
    if (minFactor < 1) for (let a = 0; a < 4; a++) { curr.axis[a] *= minFactor; curr.absAxis[a] *= minFactor; }
    let acceleration;
    if (klipper && extrusionOnly) { acceleration = axisMaxAcc(3); if (acceleration <= 0) acceleration = machine.retractAcceleration; }
    else acceleration = klipper ? machine.acceleration : type === MOVE.Travel ? machine.travelAcceleration : extrusionOnly ? machine.retractAcceleration : machine.acceleration;
    for (let a = 0; a < 4; a++) {
      if ((a === 3 && !limitExtruder) || (klipper && (a === 0 || a === 1))) continue;
      const am = axisMaxAcc(a);
      if (klipper && am <= 0) continue;
      if (acceleration * Math.abs(d[a]) * inv > am) acceleration = am / (Math.abs(d[a]) * inv);
    }
    block.acceleration = acceleration;
    if (klipper) {
      block.junctionDeviation = junctionDeviation();
      const ca = machine.requestedAccelToDecel >= 0 ? Math.min(machine.acceleration, machine.requestedAccelToDecel) : machine.acceleration * (1 - machine.minimumCruiseRatio);
      block.mcrDeltaV2 = 2 * distance * Math.min(acceleration, ca);
    }
    const hasPrev = blocks.length > 0 && prev.feedrate > 0.0001;
    const vjd = calcVmaxJunctionDeviation(block, prev, curr, hasPrev);
    const useJd = vjd >= 0;
    curr.safe = useJd ? 0 : block.cruise;
    if (!useJd) for (let a = 0; a < 4; a++) { const mj = axisMaxJerk(a); if (curr.absAxis[a] > mj) curr.safe = Math.min(curr.safe, mj); }
    block.exit = curr.safe;
    let vmax = useJd ? vjd : curr.safe;
    if (!useJd && hasPrev && smoothArc && !smoothArc.first) vmax = Math.min(prev.feedrate, block.cruise);
    else if (!useJd && hasPrev) {
      const larger = prev.feedrate > block.cruise;
      const sf = larger ? block.cruise / prev.feedrate : prev.feedrate / block.cruise;
      vmax = larger ? block.cruise : prev.feedrate;
      let vf = 1, limited = false;
      // X: the XYZ jerk vector (GCodeProcessor.cpp:5680)
      let exitV = prev.exit.map(x => prev.feedrate * x);
      if (larger) exitV = exitV.map(x => x * sf);
      const entryV = curr.enter.map(x => block.cruise * x);
      let jv = [0, 1, 2].map(i => Math.abs(entryV[i] - exitV[i]));
      const mx = xyzMaxJerk();
      for (let i = 0; i < 3; i++) if (jv[i] > mx[i]) { vf *= mx[i] / jv[i]; jv = jv.map(x => x * vf); limited = true; }
      // E axis
      let vExit = prev.axis[3], vEntry = curr.axis[3];
      if (larger) vExit *= sf;
      if (limited) { vExit *= vf; vEntry *= vf; }
      const jerk = vExit > vEntry ? ((vEntry > 0 || vExit < 0) ? vExit - vEntry : Math.max(vExit, -vEntry))
        : ((vEntry < 0 || vExit > 0) ? vEntry - vExit : Math.max(-vExit, vEntry));
      const ej = axisMaxJerk(3);
      if (jerk > ej) { vf *= ej / jerk; limited = true; }
      if (limited) vmax *= vf;
      const th = vmax * 0.99;
      if (prev.safe > th && curr.safe > th) vmax = curr.safe;
    }
    const vAllow = maxAllowableSpeed(-acceleration, curr.safe, block.distance);
    block.entry = Math.min(vmax, vAllow);
    block.maxEntrySpeed = vmax;
    if (klipper && hasPrev) {
      const pb = blocks[blocks.length - 1];
      block.maxEntrySpeed = Math.min(block.maxEntrySpeed, Math.sqrt(sqr(pb.maxEntrySpeed) + 2 * pb.distance * pb.acceleration));
      block.maxMcrEntrySpeedSqr = Math.min(sqr(block.maxEntrySpeed), pb.maxMcrEntrySpeedSqr + pb.mcrDeltaV2);
    }
    block.nominalLength = block.cruise <= vAllow;
    block.recalculate = true;
    block.safeFeedrate = curr.safe;
    calculateTrapezoid(block);
    machine.prev = copyState(curr);
    blocks.push(block);
    if (klipper && blocks.length > 1) machine.junctionFlush -= distance / curr.feedrate;
    if (klipper ? machine.junctionFlush <= 0 : blocks.length > REFRESH_THRESHOLD) calculateTime(QUEUE_SIZE);

    // seams (GCodeProcessor.cpp:5808)
    const last = moves[moves.length - 1];
    const off = extruderOffsets[fid] || [0, 0];
    if (seams.active) {
      if (type === MOVE.Extrude && role === ROLE.ExternalPerimeter) {
        const np = [last.x - off[0], last.y - off[1], last.z];
        if (!seams.first) seams.first = np;
        else if (detectLayerByTag && np[2] > seams.first[2]) seams.first = np;
      } else if ((type !== MOVE.Extrude || (role !== ROLE.ExternalPerimeter && role !== ROLE.OverhangPerimeter)) && seams.first) {
        const cur = end.slice(0, 3);
        const np = [last.x - off[0], last.y - off[1], last.z];
        const fv = seams.first;
        if (f(sqr(f(np[0] - fv[0])) + sqr(f(np[1] - fv[1])) + sqr(f(np[2] - fv[2]))) < 0.0625) {
          end[0] = f(0.5 * (np[0] + fv[0])); end[1] = f(0.5 * (np[1] + fv[1])); end[2] = f(0.5 * (np[2] + fv[2]) + zOffset);
          storeMove(MOVE.Seam);
          end[0] = cur[0]; end[1] = cur[1]; end[2] = cur[2];
        }
        seams.active = false;
      }
    } else if (type === MOVE.Extrude && role === ROLE.ExternalPerimeter) {
      seams.active = true; seams.first = [last.x - off[0], last.y - off[1], last.z];
    }
    storeMove(type);
  }

  // GCodeProcessorResult::OptionsZCorrector (GCodeProcessor.hpp:1131)
  function zCorrectorUpdate(h) {
    const erased = zCorrector.moveId;
    zCorrector = null;
    const last = moves[moves.length - 1];
    const mv = { ...moves[erased], x: last.x, y: last.y, z: last.z, height: h };
    moves.splice(erased, 1); moves.push(mv);
    for (const b of machine.blocks) if (b.moveId > erased) --b.moveId;
    const shifted = new Map();
    for (const [k, v] of inserts) shifted.set(k > erased ? k - 1 : k, v);
    inserts.clear(); for (const [k, v] of shifted) inserts.set(k, v);
    const cg = customGcodes[customGcodes.length - 1]; if (cg) cg.z = last.z;
  }

  // ---- G2 / G3 (GCodeProcessor.cpp:6175) ----
  function processArc(L, cw) {
    let fit = null;
    if (has(L, 'R')) fit = 'R'; else if (has(L, 'I') || has(L, 'J')) fit = 'IJ';
    if (!fit) return;
    const scale = units === 'in' ? INCHES_TO_MM : 1;
    const endPos = start.slice();
    for (let a = 0; a < 4; a++) {
      const v = axisVal(L, 'XYZE'[a]);
      if (v !== undefined) { const rel = relGlobal || (a === 3 && relE); endPos[a] = rel ? start[a] + v * scale : origin[a] + v * scale; }
    }
    let rc = [0, 0];
    if (fit === 'R') {
      const r = val(L, 'R'); if (r === undefined || r === 0) return;
      const c = arcCenter([start[0], start[1]], [endPos[0], endPos[1]], r, !cw);
      rc = [c[0] - start[0], c[1] - start[1]];
    } else {
      if (has(L, 'I')) { const v = val(L, 'I'); if (v === undefined) return; rc[0] = v; }
      if (has(L, 'J')) { const v = val(L, 'J'); if (v === undefined) return; rc[1] = v; }
    }
    if (units === 'in') rc = rc.map(x => x * INCHES_TO_MM);
    const center = [start[0] + rc[0], start[1] + rc[1], start[2]];
    const relStart = [start[0] - center[0], start[1] - center[1]];
    const relEnd = [endPos[0] - center[0], endPos[1] - center[1]];
    const startR = Math.hypot(relStart[0], relStart[1], start[2] - center[2]);
    const fr = axisVal(L, 'F');
    const feed = fr !== undefined ? fr * MMMIN_TO_MMSEC : undefined;
    const extrusion = axisVal(L, 'E') !== undefined ? endPos[3] - start[3] : undefined;
    let angle;
    if (Math.abs(endPos[0] - start[0]) < EPSILON && Math.abs(endPos[1] - start[1]) < EPSILON) angle = 2 * Math.PI;
    else {
      angle = Math.atan2(relStart[0] * relEnd[1] - relStart[1] * relEnd[0], relStart[0] * relEnd[0] + relStart[1] * relEnd[1]);
      if (angle < 0) angle += 2 * Math.PI;
      if (cw) angle -= 2 * Math.PI;
    }
    const dz = endPos[2] - start[2];
    const travelLength = Math.sqrt(sqr(angle * startR) + sqr(dz));
    if (travelLength < 0.001) return;
    const adjust = (t, p) => {
      const r = t.slice();
      if (relGlobal) for (let a = 0; a < 4; a++) r[a] -= p[a];
      else if (relE) r[3] -= p[3];
      for (let a = 0; a < 4; a++) r[a] /= scale;
      return r;
    };
    if (isBBL && !klipper) {
      const tan = rr => { const v = cw ? [rr[1], -rr[0], 0] : [-rr[1], rr[0], 0]; const nn = Math.hypot(v[0], v[1]); return nn ? [v[0] / nn, v[1] / nn, 0] : [0, 0, 0]; };
      smoothArc = { radius: f(startR), startTangent: tan(relStart), endTangent: tan(relEnd), first: true, last: false };
    }
    const chord = (t, hasZ, fd, rem) => {
      const ax = [t[0], t[1], hasZ ? t[2] : undefined, extrusion !== undefined ? t[3] : undefined];
      if (smoothArc) smoothArc.last = rem === undefined;
      processG1(ax, fd !== undefined ? fd / MMMIN_TO_MMSEC : undefined, true, rem);
      if (smoothArc) smoothArc.first = false;
    };
    let prevT = start.slice();
    if (flavor === 'marlin2') {
      const feedMm = feed !== undefined ? feed : feedrate;
      const radiusMm = Math.hypot(rc[0], rc[1]);
      const seg = clamp(Math.min(Math.sqrt(8 * radiusMm * 0.02), feedMm * (1 / 50)), 0.1, 2);
      const segments = Math.max(Math.floor(radiusMm * Math.abs(angle) / seg + 0.8), 1);
      if (segments > 1) {
        const invS = 1 / segments, th = angle * invS, cT = Math.cos(th), sT = Math.sin(th);
        const zs = dz * invS, es = extrusion !== undefined ? extrusion * invS : 0;
        let recalc = 25; const rv = [-rc[0], -rc[1]];
        const tgt = [0, 0, start[2], start[3]];
        for (let i = 1; i < segments; i++) {
          if (--recalc) { const ny = rv[0] * sT + rv[1] * cT; rv[0] = rv[0] * cT - rv[1] * sT; rv[1] = ny; }
          else { recalc = 25; const Ti = i * th; rv[0] = -rc[0] * Math.cos(Ti) + rc[1] * Math.sin(Ti); rv[1] = -rc[0] * Math.sin(Ti) - rc[1] * Math.cos(Ti); }
          tgt[0] = center[0] + rv[0]; tgt[1] = center[1] + rv[1]; tgt[2] += zs; tgt[3] += es;
          start = end.slice();
          chord(adjust(tgt, prevT), zs !== 0, i === 1 ? feed : undefined, segments - i);
          prevT = tgt.slice();
        }
      }
      start = end.slice();
      chord(adjust(endPos, prevT), dz !== 0, segments === 1 ? feed : undefined, undefined);
    } else {
      const segments = arcSteps(startR, Math.abs(angle), 0.0125);
      const invS = 1 / segments, th = angle * invS, zs = dz * invS, es = extrusion !== undefined ? extrusion * invS : 0;
      const sq = th * th, cT = 1 - 0.5 * sq, sT = th - sq * th / f(6);
      const tgt = [0, 0, start[2], start[3]];
      const cr = [relStart[0], relStart[1]];
      let count = 25;
      for (let i = 1; i < segments; i++) {
        if (count-- === 0) {
          cr[0] = -rc[0] * Math.cos(i * th) + rc[1] * Math.sin(i * th);
          cr[1] = -rc[0] * Math.sin(i * th) - rc[1] * Math.cos(i * th);
          count = 25;
        } else {
          const ra = f(cr[0] * sT + cr[1] * cT);
          cr[0] = cr[0] * cT - cr[1] * sT; cr[1] = ra;
        }
        tgt[0] = center[0] + cr[0]; tgt[1] = center[1] + cr[1]; tgt[2] += zs; tgt[3] += es;
        start = end.slice();
        chord(adjust(tgt, prevT), zs !== 0, i === 1 ? feed : undefined, segments - i);
        prevT = tgt.slice();
      }
      start = end.slice();
      chord(adjust(endPos, prevT), dz !== 0, segments === 1 ? feed : undefined, undefined);
    }
    smoothArc = null;
  }
  function arcSteps(r, angle, dev) { // ArcWelder.hpp:50
    const dd = r - dev;
    if (dd < EPSILON) return (angle < Math.PI || r * (1 + Math.cos(Math.PI - 0.5 * angle)) < dev) ? 1 : 2;
    return Math.ceil(angle / (2 * Math.acos(dd / r)));
  }
  function arcCenter(s, e, r, ccw) { // ArcWelder.hpp arc_center
    const v = [e[0] - s[0], e[1] - s[1]], q2 = v[0] * v[0] + v[1] * v[1];
    const t2 = r * r / q2 - 0.25; const t = t2 > 0 ? Math.sqrt(t2) : 0;
    const k = ((ccw ? 1 : -1) * (r > 0 ? 1 : -1)) * t;
    return [0.5 * (s[0] + e[0]) - k * v[1], 0.5 * (s[1] + e[1]) + k * v[0]];
  }

  function processT(cmd) { // GCodeProcessor.cpp:7308
    const m = /^[Tt](\d+)/.exec(cmd); if (!m) return;
    const eid = parseInt(m[1], 10);
    if (cmd.length <= 1) return;
    if (eid > 254) return;
    if (eid >= filamentCount) return;
    const prevF = extruderId < 0 ? -1 : filamentIdOf[extruderId];
    if (prevF === eid) return;
    // process_filament_change(int) (GCodeProcessor.cpp:7582), one extruder: every filament maps to extruder 0
    let extra = 0;
    if (extruderId === 0) {
      const u = extruderUnloaded ? 0 : unloadTime;
      extra += u; toolChangeStats.unload += u; toolChangeStats.changes += 1;
      extruderUnloaded = false;
      extra += loadTime; toolChangeStats.load += loadTime;
    } else {
      extruderUnloaded = false;
      extra += loadTime; toolChangeStats.load += loadTime;
    }
    processRoleCache();
    extruderId = 0; filamentIdOf[0] = eid; cpColor = extruderColors[eid] ?? eid;
    storeMove(MOVE.ToolChange);
    machine.blocks.push({ moveType: MOVE.ToolChange, role, distance: 0, g1LineId, moveId: moves.length - 1, layerId: Math.max(1, layerId), prepareStage: processingStartCustom,
      acceleration: 0, maxEntrySpeed: 0, safeFeedrate: 0, junctionDeviation: 0, maxMcrEntrySpeedSqr: 0, mcrDeltaV2: 0, peakCruiseV2: 0, recalculate: false, nominalLength: false,
      entry: 0, cruise: 0, exit: 0, accelerateUntil: 0, decelerateAfter: 0, cruiseFeedrate: 0 });
    calculateTrapezoid(machine.blocks[machine.blocks.length - 1]);
    simulateSync(extra, MOVE.ToolChange);
  }

  function processTags(c) { // GCodeProcessor.cpp:4499
    if (c.startsWith(TAG.role)) {
      processRoleCache();
      role = ROLE_FROM_TAG.get(c.slice(TAG.role.length)) ?? ROLE.None;
      if (role === ROLE.ExternalPerimeter) seams.active = true;
      processingStartCustom = role === ROLE.Custom && g1LineId === 0;
      return;
    }
    if (c.startsWith(TAG.wipeStart)) { wiping = true; return; }
    if (c.startsWith(TAG.wipeEnd)) { wiping = false; return; }
    if (c === ' MACHINE_END_GCODE_START') { skipEndDelays = true; return; }
    if (c.startsWith(TAG.height)) { const v = parseFloat(c.slice(TAG.height.length)); if (Number.isFinite(v)) forcedHeight = f(v); return; }
    if (c.startsWith(TAG.width)) { const v = parseFloat(c.slice(TAG.width.length)); if (Number.isFinite(v)) forcedWidth = f(v); return; }
    if (c.startsWith(TAG.color)) {
      ++cpCounter; cpColor = filamentColors.length + cpCounter - 1;
      storeMove(MOVE.ColorChange); customGcodes.push({ type: 'Color change', z: end[2], line: lineId });
      zCorrector = { moveId: moves.length - 1 }; lastDefaultColor++;
      return;
    }
    if (c === TAG.pause) { storeMove(MOVE.PausePrint); customGcodes.push({ type: 'Pause', z: end[2], line: lineId }); zCorrector = { moveId: moves.length - 1 }; return; }
    if (c === TAG.custom) { storeMove(MOVE.CustomGCode); customGcodes.push({ type: 'Custom', z: end[2], line: lineId }); zCorrector = { moveId: moves.length - 1 }; return; }
    if (c === TAG.layer) { ++layerId; }
  }

  // ---- main loop (GCodeProcessor::process_gcode_line, GCodeProcessor.cpp:4252) ----
  for (let li = 0; li < lines.length && !truncated; li++) {
    ++lineId;
    start = end.slice();
    const L = readLine(lines[li]);
    const cmd = L.cmd;
    if (klipper) {
      const u = cmd.toUpperCase();
      if (u === 'SET_VELOCITY_LIMIT') { klipperVelocity(L.raw); continue; }
      if (u === 'SET_PRESSURE_ADVANCE') { const m = /SET_PRESSURE_ADVANCE\s+(?:.*\s+)?ADVANCE\s*=\s*([\d.]+)/.exec(L.raw); if (m) pa = f(Math.max(0, parseFloat(m[1]) || 0)); continue; }
    }
    if (cmd.length > 1) { runCommand(cmd, L); continue; }
    const s = L.raw.replace(/^[ \t]+/, '');
    if (s.length > 2 && s[0] === ';') {
      const content = s.slice(1);
      // ';V...' lines are OrcaSlicer's virtual commands (GCodeProcessor.cpp:4300). Only VG1, VM104 and VM109 do anything
      // there (virtual flushing in multi-color files); they are not read here yet, so such files get times without them.
      if (content[0] === 'V' || content[0] === 'v') { if (/^[Vv](G1|M104|M109)\b/.test(content)) virtualSkipped++; continue; }
      processTags(content);
    }
  }
  function klipperVelocity(raw) {
    const re = /\s(VELOCITY|ACCEL|ACCEL_TO_DECEL|SQUARE_CORNER_VELOCITY|MINIMUM_CRUISE_RATIO)\s*=\s*([+]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?)(?=\s|;|$)/gi;
    const code = raw.split(';')[0]; const ps = []; let m;
    while ((m = re.exec(code))) ps.push([m[1].toUpperCase(), parseFloat(m[2])]);
    const hasRatio = ps.some(([k, v]) => k === 'MINIMUM_CRUISE_RATIO' && v >= 0 && v < 1);
    for (const [k, v] of ps) {
      if (k === 'ACCEL' && v > 0) machine.acceleration = machine.travelAcceleration = v;
      else if (k === 'MINIMUM_CRUISE_RATIO' && v >= 0 && v < 1) { if (machine.queuePriming && machine.requestedAccelToDecel >= 0) machine.junctionFlush -= 1; machine.minimumCruiseRatio = v; machine.requestedAccelToDecel = -1; }
      else if (k === 'ACCEL_TO_DECEL' && v > 0 && !hasRatio) { if (machine.queuePriming && machine.requestedAccelToDecel < 0) machine.junctionFlush += 1; machine.requestedAccelToDecel = v; }
      else if (k === 'SQUARE_CORNER_VELOCITY' && v >= 0) { setOpt(lim.jerkX, 0, v); setOpt(lim.jerkY, 0, v); }
      else if (k === 'VELOCITY' && v > 0) { setOpt(lim.spdX, 0, v); setOpt(lim.spdY, 0, v); }
    }
  }
  function runCommand(cmd, L) {
    if (cmd[0] === 'T' || cmd[0] === 't') { processT(cmd); return; }
    const c = cmd === cmd.toLowerCase() ? cmd.toUpperCase() : cmd;
    switch (c) {
      case 'G0': case 'G1': processG1([axisVal(L, 'X'), axisVal(L, 'Y'), axisVal(L, 'Z'), axisVal(L, 'E')], axisVal(L, 'F'), false); return;
      case 'G2': processArc(L, true); return;
      case 'G3': processArc(L, false); return;
      case 'G4': { const s = val(L, 'S'), p = val(L, 'P'); if (s !== undefined || p !== undefined) simulateSync((s ?? 0) + (s !== undefined ? 0 : (p ?? 0) * 0.001)); return; }
      case 'G10': { if (flavor === 'rrf' && (has(L, 'P') || has(L, 'R') || has(L, 'S') || has(L, 'L') || has(L, 'X') || has(L, 'Y') || has(L, 'Z'))) { const s = val(L, 'S'); if (s !== undefined) { const p = val(L, 'P'); const id = p !== undefined ? p | 0 : filamentId(); if (id >= 0 && id < extruderTemps.length) extruderTemps[id] = Math.max(s, 0); } return; }
        const fr0 = feedrate; --g1LineId; processG1([undefined, undefined, undefined, -(retractLen[extruderId < 0 ? 0 : extruderId] ?? retractLen[0] ?? 0)], (retractSpeed[0] ?? 0) * 60, false); feedrate = fr0; return; }
      case 'G11': { const fr0 = feedrate; --g1LineId; processG1([undefined, undefined, undefined, (retractLen[0] ?? 0) + (restartExtra[0] ?? 0)], (deretractSpeed[0] ?? 0) * 60, false); feedrate = fr0; return; }
      case 'G20': units = 'in'; return;
      case 'G21': units = 'mm'; return;
      case 'G22': storeMove(MOVE.Retract); return;
      case 'G23': storeMove(MOVE.Unretract); return;
      case 'G28': {
        const homed = [false, false, false];
        for (const w of L.words) {
          if (/^[XYZxyz]+$/.test(w)) { for (const ch of w) homed['XYZ'.indexOf(ch.toUpperCase())] = true; }
          else { const a = 'XYZ'.indexOf(w[0].toUpperCase()); if (a >= 0 && w.length > 1 && /[0-9+\-.]/.test(w[1])) homed[a] = true; }
        }
        const found = homed.some(Boolean);
        processG1([homed[0] || !found ? 0 : undefined, homed[1] || !found ? 0 : undefined, homed[2] || !found ? 0 : undefined, undefined], undefined, false);
        return;
      }
      case 'G29': if ((!isBBL || measureG29) && !g29Added) { simulateSync(260); g29Added = true; } return;
      case 'G90': relGlobal = false; return;
      case 'G91': relGlobal = true; return;
      case 'G92': {
        const scale = units === 'in' ? INCHES_TO_MM : 1; let any = false;
        const x = axisVal(L, 'X'), y = axisVal(L, 'Y'), z = axisVal(L, 'Z'), e = axisVal(L, 'E');
        if (x !== undefined) { origin[0] = end[0] - x * scale; any = true; }
        if (y !== undefined) { origin[1] = end[1] - y * scale; any = true; }
        if (z !== undefined) { origin[2] = end[2] - z * scale; any = true; }
        if (e !== undefined) { end[3] = e * scale; any = true; } else simulateSync();
        const unknown = L.words.some(w => /^[A-Z]/.test(w) && !'XYZEFIJP'.includes(w[0]) && NUM_RE.test(w.slice(1)));
        if (!any && !unknown) for (let a = 0; a < 4; a++) origin[a] = end[a];
        return;
      }
      case 'M1': simulateSync(); return;
      case 'M82': relE = false; return;
      case 'M83': relE = true; return;
      case 'M104': { const s = val(L, 'S'); if (s !== undefined) extruderTemps[filamentId()] = f(s); return; }
      case 'M106': { if (!has(L, 'P') || val(L, 'P') === 1) { const s = val(L, 'S'); fan = s !== undefined ? f(f(100 / 255) * f(s)) : 100; } return; }
      case 'M107': fan = 0; return;
      case 'M109': {
        if (klipper) simulateSync();
        const r = val(L, 'R');
        if (r !== undefined) { const t = val(L, 'T'); if (t !== undefined) { if (t < extruderTemps.length) extruderTemps[t | 0] = f(r); } else extruderTemps[filamentId()] = f(r); }
        else { const s = val(L, 'S'); if (s !== undefined) extruderTemps[filamentId()] = f(s); }
        return;
      }
      case 'M132': if (has(L, 'X')) origin[0] = 0; if (has(L, 'Y')) origin[1] = 0; if (has(L, 'Z')) origin[2] = 0; if (has(L, 'E')) origin[3] = 0; return;
      case 'M140': return;
      case 'M190': if (klipper) simulateSync(); return;
      case 'M191': { const s = val(L, 'S'); if (s !== undefined && s > 40) simulateSync(720); return; }
      case 'M201': { const k = (flavor !== 'rrf' && units === 'in') ? INCHES_TO_MM : 1; const x = axisVal(L, 'X'), y = axisVal(L, 'Y'), z = axisVal(L, 'Z'), e = axisVal(L, 'E');
        if (x !== undefined) setAllSlots(lim.accX, x * k); if (y !== undefined) setAllSlots(lim.accY, y * k); if (z !== undefined) setAllSlots(lim.accZ, z * k); if (e !== undefined) setAllSlots(lim.accE, e * k); return; }
      case 'M203': { if (flavor === 'repetier') return; const k = (flavor === 'marlin' || flavor === 'marlin2' || flavor === 'smoothie' || klipper) ? 1 : MMMIN_TO_MMSEC;
        const x = axisVal(L, 'X'), y = axisVal(L, 'Y'), z = axisVal(L, 'Z'), e = axisVal(L, 'E');
        if (x !== undefined) setAllSlots(lim.spdX, x * k); if (y !== undefined) setAllSlots(lim.spdY, y * k); if (z !== undefined) setAllSlots(lim.spdZ, z * k); if (e !== undefined) setAllSlots(lim.spdE, e * k); return; }
      case 'M204': {
        if (klipper) { let v = val(L, 'S'); if (v === undefined) { const p = val(L, 'P'), t = val(L, 'T'); if (p === undefined || t === undefined) return; v = Math.min(p, t); } if (v > 0) machine.acceleration = machine.travelAcceleration = v; return; }
        const s = val(L, 'S');
        if (s !== undefined) { setAcc(s); setTravel(s); const t = val(L, 'T'); if (t !== undefined) setRetract(t); }
        else { const p = val(L, 'P'), r = val(L, 'R'), t = val(L, 'T'); if (p !== undefined) setAcc(p); if (r !== undefined) setRetract(r); if (t !== undefined) setTravel(t); }
        return;
      }
      case 'M205': { const x = axisVal(L, 'X'), y = axisVal(L, 'Y'), z = axisVal(L, 'Z'), e = axisVal(L, 'E');
        if (x !== undefined) { setOpt(lim.jerkX, 0, x); setOpt(lim.jerkY, 0, x); } if (y !== undefined) setOpt(lim.jerkY, 0, y); if (z !== undefined) setOpt(lim.jerkZ, 0, z); if (e !== undefined) setOpt(lim.jerkE, 0, e);
        const s = val(L, 'S'), t = val(L, 'T'), j = val(L, 'J'); if (s !== undefined) setOpt(lim.minExtruding, 0, s); if (t !== undefined) setOpt(lim.minTravel, 0, t); if (j !== undefined) setOpt(lim.jd, 0, j); return; }
      case 'M221': { const s = val(L, 'S'); if (s !== undefined && val(L, 'T') === undefined) machine.extrudeFactor = s * 0.01; return; }
      case 'M400': { const s = val(L, 'S'), p = val(L, 'P'); const hasDelay = s !== undefined || p !== undefined; if (!klipper && !hasDelay) return;
        const t = (s ?? 0) + (s !== undefined ? 0 : (p ?? 0) * 0.001); if (skipEndDelays && hasDelay) return; simulateSync(t); return; }
      case 'M566': { const x = axisVal(L, 'X'), y = axisVal(L, 'Y'), z = axisVal(L, 'Z'), e = axisVal(L, 'E');
        if (x !== undefined) setOpt(lim.jerkX, 0, x * MMMIN_TO_MMSEC); if (y !== undefined) setOpt(lim.jerkY, 0, y * MMMIN_TO_MMSEC); if (z !== undefined) setOpt(lim.jerkZ, 0, z * MMMIN_TO_MMSEC); if (e !== undefined) setOpt(lim.jerkE, 0, e * MMMIN_TO_MMSEC); return; }
      case 'M572': { const s = val(L, 'S'); if (s !== undefined) pa = f(Math.max(0, s)); return; }
      case 'M622': { const j = val(L, 'J'); if (j !== undefined && Math.round(j) === 1) measureG29 = true; return; }
      case 'M623': measureG29 = false; return;
      case 'M702': if (has(L, 'C')) { extruderUnloaded = true; simulateSync(0); } return; // get_filament_unload_time is 0 once unloaded
      case 'M900': { const k = val(L, 'K'); if (k !== undefined) pa = f(Math.max(0, k)); return; }
      case 'SYNC': { const t = val(L, 'T'); if (t !== undefined) simulateSync(t); return; }
      default: return;
    }
  }

  // ---- finalize (GCodeProcessor.cpp:4048) ----
  for (const m of moves) if (m.type === MOVE.Wipe) { m.width = WIPE_SIZE; m.height = WIPE_SIZE; }
  calculateTime(0, 0, MOVE.Noop, true);
  processRoleCache();

  // final move list, with the actual-speed vertices in front of their moves
  const all = [];
  for (let i = 0; i < moves.length; i++) { const ins = inserts.get(i); if (ins) for (const v of ins) all.push(v); all.push(moves[i]); }

  // GCodeViewer.cpp:1712 move type counts, times and distances (internal moves skipped)
  const typeCounts = new Array(11).fill(0), typeTimes = new Array(11).fill(0), typeDistances = new Array(11).fill(0);
  for (const m of all) {
    if (m.internal) continue;
    typeCounts[m.type]++; typeTimes[m.type] += m.time;
    typeDistances[m.type] += (m.type === MOVE.Retract || m.type === MOVE.Unretract) ? Math.abs(m.dE) : m.travelDist;
  }

  const vertices = convertToVertices(all);
  const footer = readFooter(lines);
  const area0 = Math.PI * sqr(0.5 * diameters[0]);
  const filamentsPerRole = new Map();
  for (const [r, v] of roleVolume) filamentsPerRole.set(r, { m: v / area0 * 0.001, g: v * (densities[0] ?? 1.245) * 0.001 });
  return {
    vertices, layers: vertices.layers, lineCount: lines.length, lines,
    time: machine.time, prepareTime: machine.prepareTime, firstLayerTime: machine.firstLayerTime,
    travelDistance, travelMoves, typeCounts, typeTimes, typeDistances, filamentsPerRole,
    volumes: { total: totalVolume, model: modelVolume, support: supportVolume, tower: towerVolume },
    filamentColors, filamentCount, diameters, densities, costs, footer, customGcodes, flavor, isBBL, truncated, virtualSkipped,
    filamentLoadTime: toolChangeStats.load, filamentUnloadTime: toolChangeStats.unload, toolChangeTime: toolChangeStats.tool,
    filamentChanges: toolChangeStats.changes, extruderChanges: 0,
    config: { firstLayerHeight, zOffset, printerModel: pm?.replace(/^"|"$/g, ''),
      nozzleDiameters: numList(cfg.get('nozzle_diameter')) },
  };
}

function readFooter(lines) {
  const out = {};
  for (let i = Math.max(0, lines.length - 400); i < lines.length; i++) {
    const s = lines[i];
    let m;
    if ((m = /^; filament used \[mm\] = (.*)$/.exec(s))) out.lengthMm = numList(m[1]);
    else if ((m = /^; filament used \[g\] = (.*)$/.exec(s))) out.weightG = numList(m[1]);
    else if ((m = /^; filament used \[cm3\] = (.*)$/.exec(s))) out.volumeCm3 = numList(m[1]);
    else if ((m = /^; filament cost = (.*)$/.exec(s))) out.cost = numList(m[1]);
    else if ((m = /^; total filament cost = (.*)$/.exec(s))) out.totalCost = parseFloat(m[1]);
  }
  return out;
}

// ---- LibVGCodeWrapper convert (LibVGCodeWrapper.cpp:220) + ViewerImpl::load (ViewerImpl.cpp:1120) ----
function startsPath(prev, curr, first) {
  const o = moveTypeToOption(curr.type);
  if (o !== -1 && o !== OPTION.Travels && o !== OPTION.Wipes) return false;
  return first || prev.type !== curr.type || prev.role !== curr.role || prev.mm3 !== curr.mm3 || prev.accel !== curr.accel || prev.jerk !== curr.jerk;
}
function convertToVertices(all) {
  let count = 0;
  for (let i = 1; i < all.length; i++) count += startsPath(all[i - 1], all[i], i === 1) ? 2 : 1;
  const F = () => new Float32Array(count);
  const V = { count, x: F(), y: F(), z: F(), height: F(), width: F(), feedrate: F(), actual: F(), mm3: F(), fan: F(), temp: F(), pa: F(), accel: F(), jerk: F(), time: F(), layerDuration: F(),
    role: new Uint8Array(count), type: new Uint8Array(count), extruder: new Uint8Array(count), color: new Uint8Array(count), gcodeId: new Uint32Array(count), layer: new Uint32Array(count) };
  let k = 0, srcLayer = -1, layer = 0;
  const put = (pos, m, actual, time) => {
    V.x[k] = pos.x; V.y[k] = pos.y; V.z[k] = pos.z; V.height[k] = m.height; V.width[k] = m.width; V.feedrate[k] = m.feedrate; V.actual[k] = actual;
    V.mm3[k] = m.mm3; V.fan[k] = m.fan; V.temp[k] = m.temp; V.pa[k] = m.pa; V.accel[k] = m.accel; V.jerk[k] = m.jerk; V.time[k] = time;
    V.role[k] = m.role; V.type[k] = m.type; V.extruder[k] = m.extruder; V.color[k] = m.color; V.gcodeId[k] = m.gcodeId; V.layer[k] = layer; k++;
  };
  for (let i = 1; i < all.length; i++) {
    const c = all[i], p = all[i - 1];
    if (c.layerId !== srcLayer) { if (srcLayer !== -1) ++layer; srcLayer = c.layerId; }
    if (startsPath(p, c, i === 1)) put(p, c, p.actual, 0);
    put(c, c, c.actual, c.time);
  }
  // Layers (Layers.cpp:16): z of the last extrusion that is not Custom, times summed per layer
  const layers = [];
  const roleTimes = new Map();
  let total = 0, travels = 0;
  const options = new Set(), usedExtruders = new Set();
  for (let i = 0; i < count; i++) {
    const L = V.layer[i];
    if (L === layers.length) layers.push({ z: (V.type[i] === MOVE.Extrude && V.role[i] !== ROLE.Custom) ? V.z[i] : 0, first: i, last: i, time: V.time[i] });
    else {
      const it = layers[layers.length - 1];
      if (V.type[i] === MOVE.Extrude && V.role[i] !== ROLE.Custom) it.z = V.z[i];
      it.last = i; it.time += V.time[i];
    }
    total += V.time[i];
    if (V.type[i] === MOVE.Travel) travels += V.time[i];
    const o = moveTypeToOption(V.type[i]); if (o !== -1) options.add(o);
    if (V.type[i] === MOVE.Extrude) { roleTimes.set(V.role[i], (roleTimes.get(V.role[i]) || 0) + V.time[i]); usedExtruders.add(V.extruder[i]); }
  }
  for (let i = 0; i < count; i++) V.layerDuration[i] = layers[V.layer[i]]?.time ?? 0;
  // running time at each layer start (ViewerImpl.cpp:1204) for "time at vertex"
  let run = 0; for (const L of layers) { L.startTime = run; run += L.time; }
  V.layers = layers;
  V.roleTimes = new Map([...roleTimes].sort((a, b) => a[0] - b[0]));
  V.totalTime = total; V.travelsTime = travels;
  V.options = [...options].sort((a, b) => a - b);
  V.usedExtruders = [...usedExtruders].sort((a, b) => a - b);
  return V;
}
export function timeAtVertex(V, id) { // ViewerImpl.cpp:1717
  const L = V.layers[V.layer[id]];
  let t = L ? L.startTime : 0;
  for (let i = L ? L.first : 0; i <= id; i++) t += V.time[i];
  return t;
}

// ---------------------------------------------------------------------------------------------
// Color ranges (libvgcode ColorRange.cpp) and the view types (GCodeViewer.cpp:1310 update_by_mode)
// ---------------------------------------------------------------------------------------------
export const RANGE_COLORS = [[11, 44, 122], [19, 89, 133], [28, 136, 145], [4, 214, 15], [170, 242, 0], [252, 249, 3], [245, 206, 10], [227, 136, 32], [209, 104, 48], [194, 82, 60], [148, 38, 22]];
export const ROLE_COLORS = [[230, 179, 179], [255, 230, 77], [255, 125, 56], [31, 31, 255], [176, 48, 41], [150, 84, 204], [240, 64, 64], [255, 140, 105], [77, 128, 186], [255, 255, 255], [0, 135, 110], [0, 255, 0], [0, 128, 0], [179, 227, 171], [94, 209, 148], [102, 92, 199], [77, 128, 186], [0, 59, 110], [0, 64, 0], [128, 128, 128]];
export const OPTION_COLORS = [[56, 72, 155], [255, 255, 0], [205, 34, 214], [73, 173, 207], [230, 230, 230], [193, 190, 99], [218, 148, 139], [82, 240, 131], [226, 210, 67]];
export const DUMMY_COLOR = [64, 64, 64];

// The Color Scheme list, in OrcaSlicer's order (GCodeViewer.cpp:1317-1334, names :141-180)
export const VIEW_TYPES = [
  { id: 'Summary', label: 'Summary' }, { id: 'FeatureType', label: 'Line Type' }, { id: 'ColorPrint', label: 'Filament' },
  { id: 'Speed', label: 'Speed' }, { id: 'ActualSpeed', label: 'Actual Speed' }, { id: 'Acceleration', label: 'Acceleration' },
  { id: 'Jerk', label: 'Jerk' }, { id: 'Height', label: 'Layer Height' }, { id: 'Width', label: 'Line Width' },
  { id: 'VolumetricFlowRate', label: 'Flow' }, { id: 'ActualVolumetricFlowRate', label: 'Actual Flow' },
  { id: 'LayerTimeLinear', label: 'Layer Time' }, { id: 'LayerTimeLogarithmic', label: 'Layer Time (log)' },
  { id: 'FanSpeed', label: 'Fan Speed' }, { id: 'Temperature', label: 'Temperature' }, { id: 'PressureAdvance', label: 'Pressure Advance' },
];
// The legend options in OrcaSlicer's order (GCodeViewer.cpp:1345-1353) and their default visibility
// (libvgcode Settings.hpp: only Seams start visible)
export const OPTION_ITEMS = [
  { option: OPTION.Travels, move: MOVE.Travel, label: 'Travel' }, { option: OPTION.Retractions, move: MOVE.Retract, label: 'Retract' },
  { option: OPTION.Unretractions, move: MOVE.Unretract, label: 'Unretract' }, { option: OPTION.Wipes, move: MOVE.Wipe, label: 'Wipe' },
  { option: OPTION.Seams, move: MOVE.Seam, label: 'Seams' },
];
export function defaultVisibility() {
  return { roles: new Array(20).fill(true), options: [false, false, false, false, true, false, false, false, false] };
}

class ColorRange {
  constructor(log = false) { this.log = log; this.reset(); }
  reset() { this.min = f(3.4028234663852886e38); this.max = f(-3.4028234663852886e38); this.count = 0; }
  update(v) { if (v !== this.min && v !== this.max) ++this.count; this.min = Math.min(this.min, v); this.max = Math.max(this.max, v); }
  step() {
    if (this.log) return this.min !== 0 ? f(f(Math.log(this.max / this.min)) / 10) : 0;
    return f(f(this.max - this.min) / 10);
  }
  values() {
    if (this.count === 1) return [this.min];
    if (this.count === 2) return [this.min, this.max];
    const s = this.step(), out = [];
    for (let i = 0; i < 11; i++) out.push(this.log ? f(Math.exp(f(Math.log(this.min)) + f(i * s))) : f(this.min + f(i * s)));
    return out;
  }
  colorAt(v) {
    let t = 0; v = clamp(v, this.min, this.max);
    const s = this.step();
    if (s > 0) { if (this.log) { if (this.min !== 0) t = f(Math.log(v / this.min)) / s; } else t = (v - this.min) / s; }
    const lo = clamp(Math.trunc(t), 0, 10), hi = clamp(lo + 1, 0, 10);
    return lerpColor(RANGE_COLORS[lo], RANGE_COLORS[hi], t - lo);
  }
}
export function lerpColor(a, b, t) { // libvgcode Types.cpp:30-41
  t = clamp(t, 0, 1);
  return [0, 1, 2].map(i => Math.trunc((1 - t) * a[i] + t * b[i]) & 255);
}
// ViewerImpl.cpp:59 round_to_bin
export function roundToBin(value) {
  const scale = [100, 1000, 10000, 100000, 1000000];
  const inv = [f(0.01), f(0.001), f(0.0001), f(0.00001), f(0.000001)];
  const th = [f(0.095), f(0.0095), f(0.00095), f(0.000095), f(0.0000095)];
  value = f(value);
  let i = 0; for (; value < th[i] && i < 4; ++i);
  const a = f(value * scale[i]);
  const r = a === 0.49999999999999994 ? 0 : Math.floor(a + 0.5);
  return f(f(r) * inv[i]);
}

// ViewerImpl::update_color_ranges (ViewerImpl.cpp:2121)
export function computeRanges(V, vis) {
  const R = { Height: new ColorRange(), Width: new ColorRange(), Speed: new ColorRange(), ActualSpeed: new ColorRange(), FanSpeed: new ColorRange(), Temperature: new ColorRange(),
    PressureAdvance: new ColorRange(), Acceleration: new ColorRange(), Jerk: new ColorRange(), VolumetricFlowRate: new ColorRange(), ActualVolumetricFlowRate: new ColorRange(),
    LayerTimeLinear: new ColorRange(false), LayerTimeLogarithmic: new ColorRange(true) };
  const customVisible = vis.roles[ROLE.Custom];
  for (let i = 0; i < V.count; i++) {
    const t = V.type[i];
    const ext = t === MOVE.Extrude;
    if (ext) {
      R.Height.update(roundToBin(V.height[i]));
      if (V.role[i] !== ROLE.Custom || customVisible) {
        R.Width.update(roundToBin(V.width[i]));
        R.VolumetricFlowRate.update(roundToBin(f(V.feedrate[i] * V.mm3[i])));
        R.ActualVolumetricFlowRate.update(roundToBin(f(V.actual[i] * V.mm3[i])));
      }
      R.FanSpeed.update(roundToBin(V.fan[i]));
      R.Temperature.update(roundToBin(V.temp[i]));
      if (V.pa[i] >= 0) R.PressureAdvance.update(V.pa[i]);
    }
    if ((t === MOVE.Travel && vis.options[OPTION.Travels]) || (t === MOVE.Wipe && vis.options[OPTION.Wipes]) || ext) {
      R.Speed.update(V.feedrate[i]); R.ActualSpeed.update(V.actual[i]); R.Acceleration.update(V.accel[i]); R.Jerk.update(V.jerk[i]);
    }
  }
  for (const L of V.layers) { R.LayerTimeLinear.update(f(L.time)); R.LayerTimeLogarithmic.update(f(L.time)); }
  return R;
}

const VALUE_OF = {
  Height: (V, i) => V.height[i], Width: (V, i) => V.width[i], Speed: (V, i) => V.feedrate[i], ActualSpeed: (V, i) => V.actual[i],
  FanSpeed: (V, i) => V.fan[i], Temperature: (V, i) => V.temp[i], PressureAdvance: (V, i) => V.pa[i], Acceleration: (V, i) => V.accel[i], Jerk: (V, i) => V.jerk[i],
  VolumetricFlowRate: (V, i) => f(V.feedrate[i] * V.mm3[i]), ActualVolumetricFlowRate: (V, i) => f(V.actual[i] * V.mm3[i]),
  LayerTimeLinear: (V, i) => V.layerDuration[i], LayerTimeLogarithmic: (V, i) => V.layerDuration[i],
};
export const hexToRgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim()); if (!m) return [255, 128, 0]; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

// ViewerImpl::get_vertex_color (ViewerImpl.cpp:1735)
export function vertexColor(V, i, view, ranges, toolColors, cpLayers = null) {
  const t = V.type[i];
  if (t === MOVE.Noop) return DUMMY_COLOR;
  const isOption = t === MOVE.Retract || t === MOVE.Unretract || t === MOVE.Seam || t === MOVE.ToolChange || t === MOVE.ColorChange || t === MOVE.PausePrint || t === MOVE.CustomGCode;
  const speedLike = view === 'Speed' || view === 'ActualSpeed' || view === 'Acceleration' || view === 'Jerk';
  if ((t === MOVE.Wipe && !speedLike) || isOption) return OPTION_COLORS[moveTypeToOption(t)];
  switch (view) {
    case 'FeatureType': return t === MOVE.Travel ? OPTION_COLORS[OPTION.Travels] : ROLE_COLORS[V.role[i]];
    case 'Speed': case 'ActualSpeed': case 'Acceleration': case 'Jerk': return ranges[view].colorAt(VALUE_OF[view](V, i));
    case 'Tool': return toolColors[V.extruder[i]] || DUMMY_COLOR;
    // ViewerImpl.cpp:1811-1818: color print colors by color id; a layer holding a color change or pause is grey
    case 'Summary': case 'ColorPrint': return cpLayers?.has(V.layer[i]) ? DUMMY_COLOR : (toolColors.length ? toolColors[V.color[i] % toolColors.length] : DUMMY_COLOR);
    default:
      if (t === MOVE.Travel) return OPTION_COLORS[OPTION.Travels];
      return ranges[view] ? ranges[view].colorAt(VALUE_OF[view](V, i)) : DUMMY_COLOR;
  }
}

// ---------------------------------------------------------------------------------------------
// Text formatting used by the legend (GCodeViewer.cpp render_legend helpers)
// ---------------------------------------------------------------------------------------------
export function timeDhms(secs) { // get_time_dhms (libslic3r/Utils.hpp:624), float math and truncation
  let t = f(secs);
  const days = Math.trunc(f(t / 86400)); t = f(t - f(days * 86400));
  const hours = Math.trunc(f(t / 3600)); t = f(t - f(hours * 3600));
  const minutes = Math.trunc(f(t / 60)); t = f(t - f(minutes * 60));
  if (days > 0) return `${days}d ${hours}h ${minutes}m ${Math.trunc(t)}s`;
  if (hours > 0) return `${hours}h ${minutes}m ${Math.trunc(t)}s`;
  if (minutes > 0) return `${minutes}m ${Math.trunc(t)}s`;
  if (t > 1) return `${Math.trunc(t)}s`;
  return `${t.toFixed(6)}s`;
}
export function shortTimeOf(str) { // short_time (libslic3r/Utils.hpp:578)
  let days = 0, hours = 0, minutes = 0, seconds = 0, fs = 0, m;
  if (str.includes('d')) { m = /(-?\d+)d (-?\d+)h (-?\d+)m (-?\d+)s/.exec(str); if (m) [days, hours, minutes, seconds] = m.slice(1).map(Number); }
  else if (str.includes('h')) { m = /(-?\d+)h (-?\d+)m (-?\d+)s/.exec(str); if (m) [hours, minutes, seconds] = m.slice(1).map(Number); }
  else if (str.includes('m')) { m = /(-?\d+)m (-?\d+)s/.exec(str); if (m) [minutes, seconds] = m.slice(1).map(Number); }
  else if (str.includes('s')) { fs = parseFloat(str); seconds = Math.trunc(fs); }
  if (days + hours > 0 && seconds >= 30) { if (++minutes === 60) { minutes = 0; if (++hours === 24) { hours = 0; ++days; } } }
  if (days > 0) return `${days}d${hours}h${minutes}m`;
  if (hours > 0) return `${hours}h${minutes}m`;
  if (minutes > 0) return `${minutes}m${seconds}s`;
  if (seconds >= 1) return `${seconds}s`;
  if (fs > 0 && fs < 1) return '<1s';
  return '0s';
}
export const shortTime = t => shortTimeOf(timeDhms(t));
export function formatPercent(p) { p = f(p); return p === 0 ? '0' : (p > 0.001 ? (p * 100).toFixed(1) : '<0.1'); }
export function formatDistance(mm) { return Math.abs(mm) < 1000 ? `${mm.toFixed(0)}mm` : `${(mm / 1000).toFixed(2)}m`; } // GCodeViewer.cpp:4357
export function formatCount(n) { // GCodeViewer.cpp:4093 format_compact_count
  n = Math.trunc(n);
  if (n < 1000) return String(n);
  const suf = ['', 'K', 'M', 'B', 'T', 'P', 'E'];
  let i = 0, div = 1;
  while (i + 1 < suf.length && Math.floor(n / div) >= 1000) { div *= 1000; ++i; }
  const whole = Math.floor(n / div), tenths = Math.floor((n % div) * 10 / div);
  return String(whole) + (tenths !== 0 ? '.' + tenths : '') + suf[i];
}
export function formatWeight(g) { // GCodeViewer.cpp:228 format_compact_weight
  const a = Math.abs(g); let v = a, u = 'g';
  if (v >= 1e6) { v /= 1e6; u = 't'; } else if (v >= 1000) { v /= 1000; u = 'kg'; }
  return `${g < 0 ? '-' : ''}${v.toFixed(2)}${u}`;
}
