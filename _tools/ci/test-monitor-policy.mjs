import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateMonitor } from '../../stage/assets/workshop/printer-cams/monitor-policy.mjs';
const rule = { validated: true, minFrames: 2, minConfidence: 0.9 };
const base = { printerId: 'p1', jobId: 'j1', now: 1000, telemetry: { printerId: 'p1', jobId: 'j1', state: 'printing', at: 1000 }, cameras: { c1: 'p1', c2: 'p1', other: 'p2' }, settings: { maxAgeMs: 100, requiredCameraIds: ['c1', 'c2'], rules: { bed_detachment: rule, spaghetti: rule } } };
const frame = (kind, cameraId = 'c1', frameId = 'f1', at = 999) => ({ printerId: 'p1', jobId: 'j1', cameraId, frameId, at, kind, confidence: 0.95, severity: 'major' });
const run = (samples, overrides = {}) => evaluateMonitor({ ...base, samples, ...overrides });
test('normal and speck with coverage only observe', () => assert.equal(run([frame('normal'), frame('speck', 'c2')]).decision, 'observe'));
test('missing camera coverage is unavailable', () => assert.equal(run([frame('normal')]).reason, 'camera_coverage_incomplete'));
test('foreign camera cannot supply frames', () => assert.equal(run([frame('normal', 'other')]).reason, 'no_current_mapped_frames'));
test('stale telemetry is unavailable', () => assert.equal(run([frame('normal')], { telemetry: { ...base.telemetry, at: 899 } }).reason, 'telemetry_not_current'));
const emergency = [frame('bed_detachment', 'c1', 'f1', 999), frame('bed_detachment', 'c1', 'f2', 998)];
test('validated repeated emergency is shadow advice only', () => assert.deepEqual([run(emergency).decision, run(emergency).action], ['would_pause_for_verifier', null]));
test('duplicate frame IDs do not vote twice', () => assert.equal(run([emergency[0], { ...emergency[0], at: 998 }]).decision, 'verify'));
test('same timestamp does not vote twice', () => assert.equal(run([emergency[0], frame('bed_detachment', 'c1', 'f2', 999)]).decision, 'verify'));
test('one frame per camera is not pooled', () => assert.equal(run([emergency[0], frame('bed_detachment', 'c2', 'f2', 998)]).decision, 'verify'));
test('unvalidated rule stays in verification', () => assert.equal(run(emergency, { settings: { ...base.settings, rules: { bed_detachment: { ...rule, validated: false } } } }).decision, 'verify'));
test('under extrusion calls for diagnosis, not adjustment', () => assert.deepEqual([run([frame('under_extrusion')]).reason, run([frame('under_extrusion')]).action], ['diagnose_extrusion', null]));
test('old job frames are ignored', () => assert.equal(run([{ ...frame('normal'), jobId: 'old' }]).reason, 'no_current_mapped_frames'));
test('stale and future frames are ignored', () => assert.equal(run([frame('normal', 'c1', 'old', 899), frame('normal', 'c2', 'future', 1001)]).reason, 'no_current_mapped_frames'));
test('minor emergency labels do not trigger shadow pause', () => assert.equal(run(emergency.map((s) => ({ ...s, severity: 'minor' }))).decision, 'verify'));
test('spaghetti has its own validated rule', () => assert.equal(run([frame('spaghetti', 'c1', 'f1', 999), frame('spaghetti', 'c1', 'f2', 998)]).reason, 'spaghetti'));

import { createShadowMonitor } from '../../stage/assets/workshop/printer-cams/monitor-shadow.mjs';
const shadowFor = (maxSamples = 200) => createShadowMonitor({ printerId: base.printerId, cameras: base.cameras, settings: base.settings, maxSamples });
const step = (shadow, sample, overrides = {}) => shadow.evaluate({ jobId: base.jobId, now: base.now, telemetry: base.telemetry, sample, ...overrides });
test('shadow accumulates distinct frames and replaces duplicates', () => {
  const shadow = shadowFor();
  assert.deepEqual(step(shadow, emergency[0]), run([emergency[0]]));
  assert.deepEqual(step(shadow, emergency[0]), run([emergency[0]]));
  assert.deepEqual(step(shadow, emergency[1]), run(emergency));
});
test('shadow ignores mismatched and non-current samples', () => {
  const shadow = shadowFor();
  for (const sample of [{...emergency[0], printerId: 'p2'}, {...emergency[0], jobId: 'old'}, {...emergency[0], cameraId: 'other'}, {...emergency[0], at: 1001}, {...emergency[0], at: 1000 - base.settings.maxAgeMs - 1}]) assert.deepEqual(step(shadow, sample), run([]));
});
test('shadow resets across jobs and explicit reset', () => {
  const shadow = shadowFor();
  step(shadow, emergency[0]);
  const t2 = {...base.telemetry, jobId: 'j2'};
  assert.deepEqual(step(shadow, undefined, { jobId: 'j2', telemetry: t2 }), run([], { jobId: 'j2', telemetry: t2 }));
  assert.deepEqual(step(shadow), run([]));
  step(shadow, emergency[0]);
  shadow.reset();
  assert.deepEqual(step(shadow), run([]));
});
test('shadow bounds and prunes its sample window', () => {
  const shadow = shadowFor(2);
  const third = frame('bed_detachment', 'c1', 'f3', 997);
  step(shadow, emergency[0]); step(shadow, emergency[1]);
  assert.deepEqual(step(shadow, third), run([emergency[1], third]));
  const later = 1001 + base.settings.maxAgeMs;
  const telemetry = {...base.telemetry, at: later};
  assert.deepEqual(step(shadow, undefined, { now: later, telemetry }), run([], { now: later, telemetry }));
});
test('shadow rejects invalid capacity', () => assert.throws(() => shadowFor(1), TypeError));
