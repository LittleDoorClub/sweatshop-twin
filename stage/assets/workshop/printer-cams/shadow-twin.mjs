import a1 from '../slicing/orca-settings/presets/machine/Bambu Lab A1 0.6 nozzle.json' with {type: 'json'};
import a2l from '../slicing/orca-settings/presets/machine/Bambu Lab A2L 0.8 nozzle.json' with {type: 'json'};
import {MOVE, ROLE, processGcode} from '../slicing/orca-gcode-processor.mjs';
import {stlSize} from '../slicing/stl-size.mjs';
import {unpackText} from '../slicing/slice-memory.mjs';

const profiles = new Map([['A1', a1], ['A2L', a2l]]);
const PROGRESS_BASIS = 'executed-gcode-line-v1';
const BED_FRAME = 'printer-bed-mm';
const FRAME_WINDOW_MS = 5000;
const BOUNDS_TOLERANCE_MM = 2;
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_VERTICES = 250000;
const expectedBySlice = new WeakMap();
const id = v => typeof v === 'string' && v.trim().length > 0;
const sha = v => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const time = v => Number.isSafeInteger(v) && v >= 0;
const numericTriple = v => Array.isArray(v) && v.length === 3 && Array.from(v).every(Number.isFinite);
const sameRun = (p, run) => p?.printerId === run.printerId && p.jobId === run.jobId && p.startedAt === run.startedAt;
const samePlacement = (p, placement) => p?.placementId === placement.id && p.bedId === placement.bedId;

export function shadowTwinProfile(model) {
  const preset = profiles.get(model);
  if (!preset) return null;
  const [x, y] = preset.printable_area[2].split('x').map(Number);
  if (preset.printable_area.join(',') !== `0x0,${x}x0,${x}x${y},0x${y}` || preset.printer_structure !== 'i3') return null;
  const axisKeys = ['x', 'y', 'z'];
  return {name: preset.name, printerModel: preset.printer_model, nozzleMm: Number(preset.nozzle_diameter[0]),
    bedMm: [x, y, Number(preset.printable_height)], coordinateFrame: BED_FRAME,
    // Build 19's separate A1/A2L rigs map printhead X, moving bed Y and gantry Z.
    movingBedAxis: 'Y',
    maxSpeedMmS: axisKeys.map(axis => Number(preset[`machine_max_speed_${axis}`][0])),
    maxAccelerationMmS2: axisKeys.map(axis => Number(preset[`machine_max_acceleration_${axis}`][0]))};
}

const unknown = reason => ({status: 'unknown', reason, mode: 'shadow', action: null, cameras: []});

export function twinContext(result, machine, previous) {
  const jobReport = result?.signals?.find(signal => signal.channel === 'job');
  const {twin, evaluatedAt: now} = result ?? {};
  if (jobReport?.status !== 'current' || jobReport.state !== 'printing' || !time(now) || !twin ||
      !id(result.printerId) || !id(result.jobId) || !time(result.startedAt) ||
      !time(jobReport.at) || jobReport.at < result.startedAt || jobReport.at > now ||
      !id(jobReport.sourceId) || !id(jobReport.sampleId)) {
    return unknown('missing_run_provenance');
  }
  const {job, placement, progress} = twin;
  const profile = shadowTwinProfile(machine?.model);
  if (!profile || !id(machine?.id)) return unknown('unsupported_profile');
  if (twin.machineId !== machine.id || job?.profileName !== profile.name || job.nozzleMm !== profile.nozzleMm ||
      typeof job.plateUid !== 'string' || !/^(p\d{1,6})?$/.test(job.plateUid) ||
      !sha(job.gcodeSha256) || (job.modelSha256 != null && !sha(job.modelSha256))) {
    return unknown('unverified_slice_binding');
  }
  const validPlacement = sameRun(placement, result) && id(placement.id) && id(placement.bedId) &&
    placement.coordinateFrame === profile.coordinateFrame && placement.gcodeSha256 === job.gcodeSha256 &&
    numericTriple(placement.bedMm) && profile.bedMm.every((mm, axis) => placement.bedMm[axis] === mm) &&
    placement.sourceId === jobReport.sourceId && time(placement.at) &&
    placement.at >= result.startedAt && placement.at <= jobReport.at;
  if (!validPlacement) return unknown('unverified_placement');
  if (!sameRun(progress, result) || !samePlacement(progress, placement) ||
      progress.gcodeSha256 !== job.gcodeSha256 || progress.sourceId !== jobReport.sourceId ||
      progress.sampleId !== jobReport.sampleId || progress.at !== jobReport.at ||
      progress.basis !== PROGRESS_BASIS || !time(progress.completedThroughLine)) {
    return unknown('unverified_progress');
  }
  if (sameRun(previous, result) && previous.gcodeSha256 === job.gcodeSha256 &&
      (progress.at < previous.at || progress.completedThroughLine < previous.completedThroughLine ||
        (progress.at === previous.at && progress.completedThroughLine !== previous.completedThroughLine))) {
    return unknown('progress_regressed');
  }
  return {status: 'ready', run: result, now, profile, job, placement, progress, cameraSources: twin.cameras, frames: twin.frames};
}

async function digest(bytes) {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function prepareTwinSlice(job, profile, savedSlice, savedModel) {
  if (!savedSlice?.live || !savedSlice.gz ||
      (typeof savedSlice.gz === 'string' ? savedSlice.gz.length : savedSlice.gz.size) > MAX_BYTES) return null;
  const text = await unpackText(savedSlice.gz);
  if (text.length > MAX_BYTES) return null;
  const bytes = new TextEncoder().encode(text);
  if (bytes.length > MAX_BYTES || await digest(bytes) !== job.gcodeSha256) return null;
  const parsed = processGcode(text, {maxVertices: MAX_VERTICES});
  if (parsed.truncated || parsed.virtualSkipped || parsed.vertices.count > MAX_VERTICES ||
      parsed.config.printerModel !== profile.printerModel || parsed.config.zOffset !== 0 ||
      parsed.config.nozzleDiameters.length !== 1 || parsed.config.nozzleDiameters[0] !== profile.nozzleMm) return null;

  const v = parsed.vertices;
  const segments = [];
  for (let i = 1; i < v.count; i++) {
    if (v.type[i - 1] !== MOVE.Extrude || v.type[i] !== MOVE.Extrude || v.role[i] === ROLE.Custom) continue;
    const a = [v.x[i - 1], v.y[i - 1], v.z[i - 1]], b = [v.x[i], v.y[i], v.z[i]];
    if (a.every((mm, axis) => mm === b[axis])) continue;
    const line = v.gcodeId[i];
    if (line < 1 || line > parsed.lineCount || line < (segments.at(-1)?.line ?? 0) ||
        [a, b].some(point => point.some((mm, axis) => !Number.isFinite(mm) || mm < 0 || mm > profile.bedMm[axis]))) {
      return null;
    }
    segments.push({a, b, line, layer: v.layer[i]});
  }
  if (!segments.length) return null;

  let model = null;
  const blob = savedModel?.blob;
  if (job.modelSha256 && blob?.size > 0 && blob.size <= MAX_BYTES) {
    const modelBytes = await blob.arrayBuffer();
    if (await digest(modelBytes) === job.modelSha256) {
      const dimensions = /\.stl$/i.test(savedModel.name) ? stlSize(modelBytes) : null;
      model = {name: savedModel.name, dimensionsMm: numericTriple(dimensions) ? dimensions : null};
    }
  }
  return {segments, lineCount: parsed.lineCount, model, gcodeSha256: job.gcodeSha256, profileName: profile.name};
}

function cameraResults(context, bounds) {
  const {run, now, progress, placement, job, cameraSources, frames} = context;
  if (!Array.isArray(cameraSources) || !cameraSources.length || cameraSources.length > 8 ||
      cameraSources.some(camera => !id(camera?.cameraId)) ||
      new Set(cameraSources.map(camera => camera.cameraId)).size !== cameraSources.length ||
      !Array.isArray(frames) || frames.length > 8) return [];
  return cameraSources.map(camera => {
    const {cameraId, calibrationId} = camera;
    const unknownCamera = {cameraId, status: 'unknown'};
    if (!bounds || camera.printerId !== run.printerId || camera.bedId !== placement.bedId || !id(calibrationId)) {
      return unknownCamera;
    }
    const matches = frames.filter(frame => frame?.cameraId === cameraId);
    const f = matches[0];
    if (matches.length !== 1 || !sameRun(f, run) || !samePlacement(f, placement) ||
        f.gcodeSha256 !== job.gcodeSha256 || f.calibrationId !== calibrationId ||
        !id(f.frameId) || !time(f.at) || f.at < run.startedAt || f.at > now || now - f.at > FRAME_WINDOW_MS ||
        Math.abs(f.at - progress.at) > FRAME_WINDOW_MS || f.completedThroughLine !== progress.completedThroughLine ||
        f.stale === true || f.visibility !== 'clear' || f.coverage !== 'full-bed' || f.coordinateFrame !== BED_FRAME || f.measurement !== 'deposition-centerline-bounds-v1' ||
        !numericTriple(f.minMm) || !numericTriple(f.maxMm) ||
        f.minMm.some((mm, axis) => mm < 0 || mm > f.maxMm[axis] || f.maxMm[axis] > context.profile.bedMm[axis])) {
      return unknownCamera;
    }
    const maxDeltaMm = Math.max(...f.minMm.map((mm, axis) => Math.abs(mm - bounds.minMm[axis])),
      ...f.maxMm.map((mm, axis) => Math.abs(mm - bounds.maxMm[axis])));
    return {cameraId, frameId: f.frameId, at: f.at, status: maxDeltaMm <= BOUNDS_TOLERANCE_MM ? 'within_tolerance' : 'difference',
      maxDeltaMm, minMm: f.minMm, maxMm: f.maxMm};
  });
}

export function compareTwin(context, slice) {
  if (context.status !== 'ready') return context;
  if (!slice || slice.gcodeSha256 !== context.job.gcodeSha256 || slice.profileName !== context.profile.name) {
    return unknown('exact_slice_unavailable');
  }
  const line = context.progress.completedThroughLine;
  if (line > slice.lineCount) return unknown('unverified_progress');

  let expected = expectedBySlice.get(slice);
  if (expected?.line !== line) {
    expected = depositionAtLine(slice, line);
    expectedBySlice.set(slice, expected);
  }
  const {bounds, segments} = expected;
  return {status: 'expected', mode: 'shadow', action: null, bedMm: context.placement.bedMm,
    completedThroughLine: line, bounds, segments, model: slice.model, cameras: cameraResults(context, bounds)};
}

function depositionAtLine(slice, line) {
  const segments = [];
  const minMm = [Infinity, Infinity, Infinity], maxMm = [-Infinity, -Infinity, -Infinity];
  for (const segment of slice.segments) {
    if (segment.line > line) break;
    segments.push(segment);
    for (const point of [segment.a, segment.b]) {
      for (let axis = 0; axis < 3; axis++) {
        minMm[axis] = Math.min(minMm[axis], point[axis]);
        maxMm[axis] = Math.max(maxMm[axis], point[axis]);
      }
    }
  }
  return {line, bounds: segments.length ? {minMm, maxMm} : null, segments};
}
