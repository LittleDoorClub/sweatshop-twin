import assert from 'node:assert/strict';
import test from 'node:test';
import {createDoorLink} from '../../stage/assets/workshop/printer-cams/door-link.mjs';
import {evaluateIntervention, interventionText} from '../../stage/assets/workshop/printer-cams/monitor-intervention.mjs';
import {statusRow as relayRow} from '../../web-deploy-gabe/door-route.mjs';

const name = 'Synthetic Caveman';
const run = {printerId: 'printer-caveman', jobId: 'run-1', startedAt: 1000};
const alert = {...run, sourceId: 'hms', alertId: 'alert-1', at: 5000, actionRequired: true,
  rawCode: '07FF-8007 143626', rawMessage: 'Extrusion confirmation required'};
const cameraSources = ['printer', 'context'].map(role =>
  ({...run, role, cameraId: role, sourceId: `source-${role}`}));
const frames = cameraSources.map(camera => ({...camera, alertId: alert.alertId, frameId: `frame-${camera.role}`,
  at: 6000, visibility: 'clear', finding: 'no_obstruction_observed'}));
const verifier = {...run, verifierId: 'operator', alertId: alert.alertId, at: 6500,
  verdict: 'suitable_for_manual_review', reviewedFrames: frames.map(({cameraId, frameId, at}) => ({cameraId, frameId, at}))};
const signal = (channel, sourceId) => ({channel, sourceId, status: 'current'});
const snapshot = (intervention, updates) => ({...run, evaluatedAt: 7000,
  signals: [{...signal('job', 'job'), state: 'printing'}, signal('anomaly', 'hms')],
  intervention: {alert, alertMaxAgeMs: 10000, cameraSources, frames, ...intervention}, ...updates});

test('explicit fresh intervention outranks printing progress and preserves the compound alert', () => {
  const result = evaluateIntervention(snapshot({}, {percent: 73}));
  assert.deepEqual([result.status, result.reason, result.action], ['action_required', 'verifier_required', null]);
  assert.deepEqual(result.alert, {printerId: run.printerId, jobId: run.jobId, startedAt: run.startedAt,
    sourceId: 'hms', alertId: 'alert-1', rawCode: alert.rawCode, rawMessage: alert.rawMessage,
    at: 5000, maxAgeMs: 10000, ageMs: 2000, freshness: 'current'});
  assert.match(interventionText(result), /^Action required.*07FF-8007 143626.*Verifier required/);
  const bare = snapshot({alert: undefined});
  assert.equal(evaluateIntervention(bare).status, 'unknown');
});

test('matching the displayed code without action-required provenance never establishes an alarm', () => {
  for (const change of [{actionRequired: undefined}, {jobId: 'previous'}, {printerId: 'other'},
    {sourceId: 'unknown'}, {at: undefined}, {at: 8000}]) {
    const result = evaluateIntervention(snapshot({alert: {...alert, ...change}}), verifier);
    assert.equal(result.status, 'unknown');
    assert.equal(result.reason, 'alert_provenance_unavailable');
  }
});

test('stale alerts preserve raw evidence and cannot advance to manual review', () => {
  for (const input of [snapshot({alert: {...alert, stale: true}}), snapshot({alertMaxAgeMs: 1999})]) {
    const result = evaluateIntervention(input, verifier);
    assert.equal(result.reason, 'alert_stale');
    assert.equal(result.status, 'unknown');
    assert.equal(result.alert.freshness, 'stale');
    assert.equal(result.alert.rawCode, alert.rawCode);
    assert.equal(result.action, null);
  }
});

test('missing, old, mismatched, duplicated or obstructed camera views require verification', () => {
  for (const unusable of [null, {...frames[1], at: 4999}, {...frames[1], stale: true},
    {...frames[1], cameraId: 'other'}, {...frames[1], printerId: 'other'}, {...frames[1], alertId: 'previous'},
    {...frames[1], sourceId: 'other'}, {...frames[1], visibility: 'obstructed'}, {...frames[1], at: undefined},
    {...frames[1], jobId: 'previous'}]) {
    const result = evaluateIntervention(snapshot({frames: [frames[0], unusable]}), verifier);
    assert.equal(result.status, 'action_required');
    assert.equal(result.reason, 'views_unavailable');
    assert.equal(result.views[1].status, 'unknown');
    assert.equal(result.action, null);
  }
  assert.equal(evaluateIntervention(snapshot({frames: [...frames, frames[1]]}), verifier).reason, 'views_unavailable');
  assert.equal(evaluateIntervention(snapshot({frames: [frames[1]], cameraSources: [cameraSources[1]]}), verifier).reason,
    'views_unavailable');
  const lateAlert = snapshot({alertMaxAgeMs: 30000}, {evaluatedAt: 22000});
  assert.equal(evaluateIntervention(lateAlert, verifier).reason, 'views_unavailable');
});

test('manual continuation review requires all exact observations and a fresh verifier attestation', () => {
  const candidate = evaluateIntervention(snapshot(), verifier);
  assert.deepEqual([candidate.status, candidate.reason, candidate.action],
    ['action_required', 'eligible_for_manual_continuation_review', null]);
  for (const bad of [{jobId: 'other'}, {at: 5999}, {at: 8000}, {alertId: 'old'},
    {verdict: 'do_not_continue'}, {reviewedFrames: [{...frames[0], frameId: 'old'}, frames[1]]}]) {
    assert.equal(evaluateIntervention(snapshot(), {...verifier, ...bad}).reason, 'verifier_required');
  }
  const concern = evaluateIntervention(snapshot({frames: [{...frames[0], finding: 'concern'}, frames[1]]}), verifier);
  assert.equal(concern.reason, 'observed_concern');
  assert.equal(concern.action, null);
});

test('existing status can surface synthetic intervention beside 73% while the relay lacks that contract', async () => {
  const sources = [{id: 'job', channel: 'job'}, {id: 'hms', channel: 'anomaly'}]
    .map(source => ({...source, printerId: run.printerId, maxAgeMs: 10000, evidenceGroup: 'printer'}));
  let row = {name, printer_id: run.printerId, state: 'RUNNING', percent: 73,
    monitor_fusion: {version: 1, sources, run, samples: [{...run, sourceId: 'job', at: 7000,
      sampleId: 'job-status', value: {state: 'printing'}}], intervention: {alert, cameraSources, frames}}};
  const link = createDoorLink({monitorFusion: true, doc: null, perms: null, now: () => 7000,
    tunnelOnly: true, load: async () => ({}),
    fetchImpl: async url => Response.json(url.endsWith('/printers')
      ? {printers: [{name, printer_id: run.printerId}]} : {rows: [row]})});
  await link.check();
  assert.equal(link.statusOf(name).percent, 73);
  assert.equal(link.statusOf(name).state, 'RUNNING');
  assert.equal(evaluateIntervention(link.fusionStatusOf(name)).status, 'action_required');
  row = {...row, state: 'PAUSED', monitor_fusion: {...row.monitor_fusion,
    samples: row.monitor_fusion.samples.map(s => ({...s, value: {state: 'paused'}}))}};
  await link.check();
  assert.equal(evaluateIntervention(link.fusionStatusOf(name)).status, 'action_required');
  row = relayRow({...row, attention: true, reported_alerts: [{code: '07FF8007'}, {code: alert.rawCode}]}, {detail: true});
  await link.check();
  assert.deepEqual(row.reported_alerts, [{code: '07FF8007'}]);
  assert.equal(evaluateIntervention(link.fusionStatusOf(name)).status, 'unknown');
});
