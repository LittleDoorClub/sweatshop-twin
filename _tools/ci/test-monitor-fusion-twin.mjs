import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {compareTwin, prepareTwinSlice, shadowTwinProfile, twinContext} from '../../stage/assets/workshop/printer-cams/shadow-twin.mjs';
import {createDoorLink} from '../../stage/assets/workshop/printer-cams/door-link.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const machine = {id: 'test-a2l', model: 'A2L'};
const profile = shadowTwinProfile(machine.model);
const run = {printerId: 'printer-a2l', jobId: 'print-1', startedAt: 1000};
const gcode = [
  'G90', 'M83', '; CHANGE_LAYER', '; FEATURE: Outer wall',
  'G1 X260 Y270 Z0.4 F9000', 'G1 X290 Y270 E1 F1200', 'G1 X290 Y280 E1 F1200',
  '; CHANGE_LAYER', 'G1 Z0.8', 'G1 X300 Y280 E1 F1200',
  '; CONFIG_BLOCK_START', '; printer_model = Bambu Lab A2L', '; nozzle_diameter = 0.8', '; CONFIG_BLOCK_END',
].join('\n');
const stl = 'solid reference\nvertex 0 0 0\nvertex 3 0 0\nvertex 0 4 5\nendsolid';
const job = {plateUid: 'p2', profileName: profile.name, nozzleMm: profile.nozzleMm,
  gcodeSha256: hash(gcode), modelSha256: hash(stl)};
const placement = {...run, id: 'place-1', bedId: 'bed-1', coordinateFrame: 'printer-bed-mm',
  bedMm: profile.bedMm, gcodeSha256: job.gcodeSha256, sourceId: 'job', at: 1200};

function packet(line = 7, at = 8000) {
  const progress = {...run, basis: 'executed-gcode-line-v1', completedThroughLine: line, at, sourceId: 'job',
    sampleId: `job-${at}`, placementId: placement.id, bedId: placement.bedId, gcodeSha256: job.gcodeSha256};
  return {...run, evaluatedAt: at + 100,
    signals: [{channel: 'job', status: 'current', state: 'printing', at, sourceId: 'job', sampleId: progress.sampleId}],
    twin: {machineId: machine.id, job: {...job}, placement: {...placement}, progress,
      cameras: ['overhead', 'front'].map(cameraId => ({cameraId, calibrationId: `cal-${cameraId}`,
        printerId: run.printerId, bedId: placement.bedId})),
      frames: ['overhead', 'front'].map(cameraId => ({...progress, cameraId, calibrationId: `cal-${cameraId}`,
        frameId: `frame-${cameraId}`, coordinateFrame: 'printer-bed-mm', coverage: 'full-bed', visibility: 'clear',
        measurement: 'deposition-centerline-bounds-v1', minMm: [260, 270, 0.4], maxMm: [290, 280, 0.4]}))}};
}
const saved = {live: true, gz: gcode};
const model = {name: 'reference.stl', blob: new Blob([stl])};

test('A2L uses its own Orca bed, nozzle and Y-axis limits, with no A1 scaling', () => {
  assert.equal(profile.name, 'Bambu Lab A2L 0.8 nozzle');
  assert.deepEqual(profile.bedMm, [330, 320, 325]);
  assert.equal(profile.nozzleMm, 0.8);
  assert.equal(profile.movingBedAxis, 'Y');
  assert.deepEqual(profile.maxSpeedMmS, [500, 500, 30]);
  assert.deepEqual(profile.maxAccelerationMmS2, [12000, 8000, 1500]);
  assert.equal(shadowTwinProfile('A1').maxAccelerationMmS2[1], 12000);
  assert.equal(shadowTwinProfile('unknown'), null);
});

test('verified source model accompanies a byte-matched slice; line cursor grows the A2L toolpath', async () => {
  const slice = await prepareTwinSlice(job, profile, saved, model);
  assert.deepEqual(slice.model, {name: 'reference.stl', dimensionsMm: [3, 4, 5]});
  const first = compareTwin(twinContext(packet(), machine), slice);
  const later = compareTwin(twinContext(packet(10, 9000), machine), slice);
  assert.deepEqual([first.mode, first.action, first.status], ['shadow', null, 'expected']);
  assert.equal(first.bounds.maxMm[0], 290);
  assert.equal(later.bounds.maxMm[0], 300);
  assert.ok(first.bounds.maxMm[2] < later.bounds.maxMm[2]);
  assert.ok(later.segments.length > first.segments.length);
  assert.equal(first.segments.at(-1).layer, 0);
  assert.equal(later.segments.at(-1).layer, 1);
  assert.deepEqual(first.cameras.map(camera => camera.status), ['within_tolerance', 'within_tolerance']);
});

test('A1 preset admits its own slice but neither an A2L slice nor toolpath beyond the A1 bed', async () => {
  const a1 = shadowTwinProfile('A1');
  const a1Text = gcode.replace('Bambu Lab A2L', 'Bambu Lab A1').replace('diameter = 0.8', 'diameter = 0.6')
    .replaceAll('X260', 'X60').replaceAll('X290', 'X90').replaceAll('X300', 'X100')
    .replaceAll('Y270', 'Y70').replaceAll('Y280', 'Y80');
  const a1Job = {...job, gcodeSha256: hash(a1Text)};
  assert.ok(await prepareTwinSlice(a1Job, a1, {...saved, gz: a1Text}));
  assert.equal(await prepareTwinSlice(job, a1, saved), null);
  const outOfBed = a1Text.replace('X100', 'X300');
  assert.equal(await prepareTwinSlice({...job, gcodeSha256: hash(outOfBed)}, a1, {...saved, gz: outOfBed}), null);
});

test('STL, saved preview mismatches and simulated slices do not substitute for the executed file', async () => {
  assert.equal(await prepareTwinSlice(job, profile, {live: true, gz: stl}, model), null);
  assert.equal(await prepareTwinSlice(job, profile, {...saved, live: false}, model), null);
  assert.equal(await prepareTwinSlice(job, profile, {...saved, gz: gcode + '\n'}, model), null);
  const matched = await prepareTwinSlice(job, profile, saved, {...model, blob: new Blob(['different'])});
  assert.equal(matched.model, null);
  const changed = packet();
  changed.twin.job.gcodeSha256 = hash('different');
  changed.twin.placement.gcodeSha256 = changed.twin.progress.gcodeSha256 = changed.twin.job.gcodeSha256;
  assert.equal(compareTwin(twinContext(changed, machine), matched).reason, 'exact_slice_unavailable');
});

test('percentage and reported layer do not establish completed toolpath lines', () => {
  const bare = packet();
  bare.twin.progress = {...bare.twin.progress, basis: 'orca-device', percent: 99, layer_num: 1, total_layer_num: 2};
  assert.equal(twinContext(bare, machine).reason, 'unverified_progress');
  const missingTime = packet();
  delete missingTime.twin.progress.at;
  assert.equal(twinContext(missingTime, machine).reason, 'unverified_progress');
  const older = packet(7, 7000);
  const previous = packet(10, 8000).twin.progress;
  assert.equal(twinContext(older, machine, previous).reason, 'progress_regressed');
  assert.equal(twinContext(packet(10, 9000), machine, previous).status, 'ready');
});

test('requires an exact twin machine, print run, plate placement and matching job source', () => {
  const changes = [
    [p => { p.twin.machineId = 'different'; }, 'unverified_slice_binding'],
    [p => { p.twin.job.nozzleMm = 0.6; }, 'unverified_slice_binding'],
    [p => { p.twin.placement.jobId = 'previous'; }, 'unverified_placement'],
    [p => { p.twin.placement.bedMm = [256, 256, 256]; }, 'unverified_placement'],
    [p => { p.twin.placement.at = undefined; }, 'unverified_placement'],
    [p => { p.twin.progress.sourceId = 'other'; }, 'unverified_progress'],
    [p => { p.twin.progress.bedId = 'other'; }, 'unverified_progress'],
    [p => { p.signals[0].status = 'stale'; }, 'missing_run_provenance'],
  ];
  for (const [change, reason] of changes) {
    const p = packet();
    change(p);
    assert.equal(twinContext(p, machine).reason, reason);
  }
});

test('multi-camera differences stay distinct and unavailable cameras never vote normal', async () => {
  const slice = await prepareTwinSlice(job, profile, saved);
  const p = packet();
  p.twin.frames[1].maxMm = [295, 280, 0.4];
  const mixed = compareTwin(twinContext(p, machine), slice);
  assert.deepEqual(mixed.cameras.map(c => [c.cameraId, c.status]), [['overhead', 'within_tolerance'], ['front', 'difference']]);
  for (const invalid of [{at: 0}, {at: 8200}, {at: 2900}, {calibrationId: 'other'}, {frameId: ''},
    {placementId: 'other'}, {bedId: 'other'}, {jobId: 'previous'}, {printerId: 'other'}, {completedThroughLine: 6},
    {coverage: 'partial'}, {visibility: 'obstructed'}, {stale: true}]) {
    const current = packet();
    Object.assign(current.twin.frames[1], invalid);
    const compared = compareTwin(twinContext(current, machine), slice);
    assert.deepEqual(compared.cameras.map(c => c.status), ['within_tolerance', 'unknown']);
  }
  const repeated = packet();
  repeated.twin.frames.push({...repeated.twin.frames[1]});
  assert.equal(compareTwin(twinContext(repeated, machine), slice).cameras[1].status, 'unknown');
});

test('paired status reads deliver bounded twin data only when opted in and the job source is current', async () => {
  const p = packet();
  const name = 'A2L test printer';
  const jobSource = {id: 'job', printerId: run.printerId, channel: 'job', evidenceGroup: 'printer', maxAgeMs: 1000};
  const cameraSource = {id: 'cam', printerId: run.printerId, channel: 'vision', evidenceGroup: 'camera', maxAgeMs: 1000};
  const samples = [{...run, sourceId: 'job', at: 8000, sampleId: 'job-8000', value: {state: 'printing'}}];
  const row = {name, printer_id: run.printerId, state: 'PRINTING', monitor_fusion: {
    version: 1, run, sources: [jobSource, cameraSource], samples, twin: p.twin,
  }};
  let now = 8100;
  let requests = 0;
  for (const monitorTwin of [false, true]) {
    const link = createDoorLink({monitorFusion: true, monitorTwin, doc: null, perms: null,
      now: () => now, tunnelOnly: true, load: async () => ({}),
      fetchImpl: async url => {
        requests++;
        return Response.json(url.endsWith('/printers') ? {printers: [{name, printer_id: run.printerId}]} : {rows: [row]});
      }});
    await link.check();
    const admitted = twinContext(link.fusionStatusOf(name), machine);
    assert.equal(admitted.status, monitorTwin ? 'ready' : 'unknown');
    if (monitorTwin) {
      now = 9100;
      assert.equal(twinContext(link.fusionStatusOf(name), machine).reason, 'missing_run_provenance');
    }
  }
  assert.equal(requests, 4);
});
