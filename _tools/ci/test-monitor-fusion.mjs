import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateFusion} from '../monitor-fusion/evaluate.mjs';

const run = {printerId: 'p1', jobId: 'run-1', startedAt: 1000};
const sources = [
  {id: 'job', channel: 'job', evidenceGroup: 'printer'},
  {id: 'nozzle', channel: 'thermal', evidenceGroup: 'printer', heater: 'nozzle',
    maxGapMs: 2000, deviationC: 10, spikeCPerSec: 5},
  {id: 'bed', channel: 'thermal', evidenceGroup: 'printer', heater: 'bed',
    maxGapMs: 2000, deviationC: 8, spikeCPerSec: 5},
  {id: 'camera', channel: 'vision', evidenceGroup: 'camera'},
  {id: 'motion', channel: 'motion', evidenceGroup: 'camera'},
  {id: 'fault', channel: 'anomaly', evidenceGroup: 'printer'},
].map(source => ({...source, printerId: run.printerId, maxAgeMs: 3000}));

const sample = (sourceId, value, at = 5000, overrides) =>
  ({...run, sourceId, value, at, sampleId: `${sourceId}-${at}`, ...overrides});
const normal = {state: 'normal'};
const tagged = label => ({state: 'anomalous', label});
const nozzle = (actual = 210, target = 210) => ({nozzle_temper: actual, nozzle_target_temper: target});
const bed = (actual = 60, target = 60) => ({bed_temper: actual, bed_target_temper: target});
const baseline = [
  sample('job', {state: 'printing'}),
  sample('nozzle', nozzle(), 4000), sample('nozzle', nozzle()),
  sample('bed', bed(), 4000), sample('bed', bed()),
  sample('camera', normal), sample('motion', normal), sample('fault', normal),
];
function evaluate(samples, overrides) {
  return evaluateFusion({run, now: 5000, coincidenceMs: 500, sources, samples, ...overrides});
}
const without = (...ids) => baseline.filter(s => !ids.includes(s.sourceId));
const status = (result, id) => result.signals.find(signal => signal.sourceId === id).status;
const camera = sample('camera', tagged('spaghetti'), 4800);

test('complete nominal signals yield a shadow observation and no action', () => {
  const result = evaluate(baseline);
  assert.deepEqual([result.mode, result.action, result.coverage, result.decision],
    ['shadow', null, 'complete', 'observe']);
  assert.deepEqual(result.findings, []);
});

test('time-aligned vision and nozzle spike surface linked evidence with raw values and times', () => {
  const result = evaluate([...without('camera', 'nozzle'), camera,
    sample('nozzle', nozzle(), 4000), sample('nozzle', nozzle(228), 4900)]);
  assert.deepEqual([result.decision, result.reason, result.action], ['review', 'coincident_signals', null]);
  assert.deepEqual(result.coincidentPairs, [['nozzle', 'camera']]);
  assert.deepEqual(result.findings.map(f => [f.sourceId, f.at, f.label]), [
    ['nozzle', 4900, 'temperature_deviation'], ['nozzle', 4900, 'temperature_spike'],
    ['camera', 4800, 'spaghetti'],
  ]);
  const thermal = result.signals.find(signal => signal.sourceId === 'nozzle');
  assert.deepEqual([thermal.previousSampleId, thermal.sampleId, thermal.actualC, thermal.rateCPerSec],
    ['nozzle-4000', 'nozzle-4900', 228, 20]);
});

test('camera-derived motion and vision stay separate findings with no second evidence group', () => {
  const result = evaluate([...without('camera', 'motion'), camera, sample('motion', tagged('unexpected_motion'))]);
  assert.equal(result.reason, 'isolated_signals');
  assert.equal(result.findings.length, 2);
  assert.deepEqual(result.coincidentPairs, []);
});

test('motion and provider fault can coincide; a later observation from another source is isolated', () => {
  const result = evaluate([...without('camera', 'motion', 'fault'),
    sample('camera', tagged('bed_detachment'), 3200), sample('motion', tagged('unexpected_motion')),
    sample('fault', tagged('provider_fault'), 4500)]);
  assert.deepEqual(result.coincidentPairs, [['motion', 'fault']]);
  assert.equal(result.findings.length, 3);
});

test('missing and stale inputs remain distinct and incomplete alongside a finding', () => {
  const result = evaluate([...without('camera', 'motion', 'fault'), camera, sample('motion', normal, 1999)]);
  assert.deepEqual([status(result, 'motion'), status(result, 'fault')], ['stale', 'missing']);
  assert.deepEqual([result.coverage, result.decision, result.reason], ['incomplete', 'review', 'isolated_signals']);
  assert.equal(evaluate(without('motion')).reason, 'incomplete_coverage');
});

test('an explicit unavailable, stale or malformed newer observation supersedes older normal data', () => {
  const earlier = sample('camera', normal, 4800);
  for (const [next, expected] of [
    [sample('camera', null), 'unavailable'],
    [sample('camera', normal, 5000, {stale: true}), 'stale'],
    [sample('camera', {state: 'anomalous'}), 'invalid_value'],
  ]) {
    assert.equal(status(evaluate([...without('camera'), earlier, next]), 'camera'), expected);
  }
});

test('requires a current active job even when vision reports an anomaly', () => {
  for (const job of [[], [sample('job', {state: 'paused'})], [sample('job', {state: 'printing'}, 1999)]]) {
    const result = evaluate([...without('job', 'camera'), camera, ...job]);
    assert.equal(result.reason, 'no_current_printing_run');
    assert.deepEqual(result.findings, []);
  }
});

test('rejects foreign printer, run, pre-run, unmapped, future, and missing-time samples', () => {
  const result = evaluate([...without('camera'), {...camera, printerId: 'p2'},
    {...camera, jobId: 'old'}, {...camera, startedAt: 999}, {...camera, at: 999},
    {...camera, sourceId: 'unknown'}, {...camera, at: 5001}, {...camera, at: undefined}]);
  assert.deepEqual(result.rejected, {unmapped: 1, wrongRun: 4, invalid: 1, future: 1});
  assert.equal(status(result, 'camera'), 'missing');
  assert.deepEqual(result.findings, []);
});

test('rejects ambiguous configuration and mixed-printer source bindings', () => {
  assert.equal(evaluate(baseline, {sources: [...sources, sources[1]]}).reason, 'invalid_context');
  assert.equal(evaluate(baseline, {sources: [...sources.slice(0, -1),
    {...sources.at(-1), printerId: 'p2'}]}).reason, 'invalid_context');
});

test('thermal replay is order-independent, exact duplicates add no history, and conflicting IDs or times fail closed', () => {
  const prior = sample('nozzle', nozzle(), 4000);
  const latest = sample('nozzle', nozzle(), 5000);
  const rest = without('nozzle');
  assert.deepEqual(evaluate([...baseline].reverse()), evaluate(baseline));
  assert.equal(status(evaluate([...rest, latest, latest]), 'nozzle'), 'insufficient_history');
  assert.equal(status(evaluate([...rest, prior, latest, {...latest, sampleId: 'another'}]), 'nozzle'),
    'conflicting_samples');
  assert.equal(status(evaluate([...rest, prior, {...latest, sampleId: prior.sampleId}]), 'nozzle'),
    'conflicting_samples');
});

test('thermal readings need recent history and a stable setpoint; missing fields never become zero', () => {
  const rest = without('bed');
  const cases = [
    [sample('bed', bed(), 2500), sample('bed', bed()), 'insufficient_history'],
    [sample('bed', bed(), 4000), sample('bed', bed(65, 70)), 'setpoint_unstable'],
    [sample('bed', bed(), 4000), sample('bed', {bed_temper: 60}), 'invalid_value'],
    [sample('bed', bed(), 4000), sample('bed', bed(165)), 'invalid_value'],
  ];
  for (const [first, latest, expected] of cases) {
    const result = evaluate([...rest, first, latest]);
    assert.equal(status(result, 'bed'), expected);
    assert.deepEqual(result.findings, []);
  }
});

test('bed fluctuation is evaluated against its own stable target', () => {
  const result = evaluate([...without('bed'), sample('bed', bed(), 4000), sample('bed', bed(50))]);
  assert.deepEqual(result.findings.map(finding => [finding.sourceId, finding.label]), [
    ['bed', 'temperature_deviation'], ['bed', 'temperature_spike'],
  ]);
});
