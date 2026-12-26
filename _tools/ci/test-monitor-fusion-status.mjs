import assert from 'node:assert/strict';
import test from 'node:test';
import {createDoorLink} from '../../stage/assets/workshop/printer-cams/door-link.mjs';
import {fusionOptIn, fusionStatusText} from '../../stage/assets/workshop/printer-cams/monitor-fusion-status.mjs';
import {statusRow as relayRow} from '../../web-deploy-gabe/door-route.mjs';

const name = 'Test printer';
const run = {printerId: 'device-1', jobId: 'run-1', startedAt: 1000};
const inventory = [{name, printer_id: run.printerId}];
const source = (id, channel, evidenceGroup, options) =>
  ({id, channel, evidenceGroup, printerId: run.printerId, maxAgeMs: 3000, ...options});
const sample = (sourceId, at, value) => ({...run, sourceId, at, sampleId: `${sourceId}-${at}`, value});
const envelope = {
  version: 1,
  run,
  sources: [source('job', 'job', 'device'), source('nozzle', 'thermal', 'device', {
    heater: 'nozzle', maxGapMs: 2000, deviationC: 10, spikeCPerSec: 5,
  }), source('camera', 'vision', 'camera-1')],
  samples: [
    sample('job', 5000, {state: 'printing'}),
    sample('nozzle', 4000, {nozzle_temper: 210, nozzle_target_temper: 210}),
    sample('nozzle', 4900, {nozzle_temper: 230, nozzle_target_temper: 210}),
    sample('camera', 4950, {state: 'anomalous', label: 'synthetic_defect'}),
  ],
};
const legacy = {name, state: 'RUNNING', subtask: 'Repeated title', age_s: 0, frame_at: 5,
  completion_id: 'prior-completion', nozzle_temper: 230, nozzle_target_temper: 210};
const row = {...legacy, printer_id: run.printerId, monitor_fusion: envelope};

function setup({enabled = true, throughRelay = false} = {}) {
  let clock = 5000, reports = [row], printers = inventory, status = 200;
  const requests = [];
  const link = createDoorLink({
    load: async () => ({DOOR_BASE: 'https://printer.test'}),
    doc: null, perms: null, tunnelOnly: throughRelay, tailscaleFirst: !throughRelay,
    monitorFusion: enabled, now: () => clock,
    fetchImpl: async (url, options) => {
      requests.push([url, options.method ?? 'GET']);
      if (url.endsWith('/printers')) return Response.json({printers});
      if (status === 302) return new Response('<html>Sign in</html>', {
        status, headers: {'Content-Type': 'text/html', Location: '/sign-in'},
      });
      return Response.json({rows: reports}, {status});
    },
  });
  return {
    link, requests,
    async check(next) {
      reports = next?.reports ?? reports;
      printers = next?.printers ?? printers;
      status = next?.status ?? status;
      await link.check();
      return link.fusionStatusOf?.(name);
    },
    setNow: time => { clock = time; },
  };
}

test('opt-in requires an unambiguous Gabe edition query flag', () => {
  assert.equal(fusionOptIn('gabe', '?monitorFusion=1'), true);
  for (const edition of ['practice', 'employee']) assert.equal(fusionOptIn(edition, '?monitorFusion=1'), false);
  for (const search of ['', '?monitorFusion=0', '?monitorFusion=1&monitorFusion=0']) {
    assert.equal(fusionOptIn('gabe', search), false);
  }
});

test('paired direct reads feed the opted-in evaluator without extra requests or new public row fields', async () => {
  const enabled = setup();
  assert.equal(enabled.link.fusionStatusOf(name).reason, 'status_unavailable');
  const result = await enabled.check();
  assert.deepEqual([result.mode, result.action, result.reason], ['shadow', null, 'coincident_signals']);
  assert.deepEqual(result.coincidentPairs, [['nozzle', 'camera']]);
  assert.equal(result.signals.find(signal => signal.channel === 'vision').at, 4950);
  assert.match(fusionStatusText(result), /Detector unvalidated.*Coincident signals for review/);
  assert.equal(Object.hasOwn(enabled.link.statusOf(name), 'monitor_fusion'), false);
  assert.equal(Object.hasOwn(enabled.link.printers[0], 'printer_id'), false);

  const disabled = setup({enabled: false});
  assert.equal(await disabled.check(), undefined);
  assert.deepEqual(enabled.requests, disabled.requests);
  assert.deepEqual(enabled.requests, [
    ['https://printer.test/printers', 'GET'], ['https://printer.test/status', 'GET'],
  ]);
});

test('legacy fields and the current relay cannot supply fusion provenance', async () => {
  const direct = setup();
  const result = await direct.check({reports: [legacy]});
  assert.equal(result.reason, 'missing_provenance');
  assert.match(fusionStatusText(result), /Detector unvalidated.*Unavailable/);
  const relay = setup({throughRelay: true});
  assert.equal((await relay.check({reports: [relayRow(row, {detail: true})], printers: [{name}]})).reason,
    'missing_provenance');
});

test('requires exact and unique inventory identity, explicit source times, and matching active run', async () => {
  const app = setup();
  assert.equal((await app.check({printers: [{name: name.toLowerCase(), printer_id: run.printerId}]})).reason,
    'printer_mapping_unavailable');
  assert.equal((await app.check({printers: [...inventory, {name: 'Other', printer_id: run.printerId}]})).reason,
    'printer_mapping_unavailable');
  for (const sampleChange of [{at: undefined}, {at: 5001}, {jobId: 'previous-run'}, {printerId: 'device-2'}]) {
    const bad = {...envelope.samples.at(-1), ...sampleChange};
    const invalid = {...envelope, samples: [...envelope.samples.slice(0, -1), bad]};
    const result = await app.check({printers: inventory, reports: [{...row, monitor_fusion: invalid}]});
    assert.equal(result.reason, 'invalid_provenance');
    assert.deepEqual(result.findings, []);
  }
  const missingRun = {...envelope, run: {...run, startedAt: undefined}};
  assert.equal((await app.check({reports: [{...row, monitor_fusion: missingRun}]})).reason, 'invalid_provenance');
  assert.equal((await app.check({reports: [{...row, state: 'PAUSED'}]})).reason, 'no_current_printing_run');
});

test('stale or absent sources cannot produce a nominal result, even while door status is fresh', async () => {
  const app = setup();
  const incomplete = {...envelope, samples: envelope.samples.slice(0, 2)};
  const result = await app.check({reports: [{...row, monitor_fusion: incomplete}]});
  assert.equal(result.reason, 'incomplete_coverage');
  assert.equal(result.signals.find(signal => signal.channel === 'vision').status, 'missing');

  await app.check({reports: [row]});
  app.setNow(8100);
  assert.equal(app.link.statusOf(name).stale, undefined);
  const expired = app.link.fusionStatusOf(name);
  assert.equal(expired.reason, 'no_current_printing_run');
  assert.equal(expired.signals.find(signal => signal.channel === 'job').status, 'stale');
  assert.deepEqual(expired.findings, []);
});

test('auth redirect clears prior fusion evidence without following or replacing the gate', async () => {
  const app = setup({throughRelay: true});
  assert.equal((await app.check()).decision, 'review');
  const result = await app.check({status: 302});
  assert.equal(result.reason, 'status_unavailable');
  assert.deepEqual(result.findings, []);
  assert.deepEqual(app.requests, [
    ['/door/print/printers', 'GET'], ['/door/print/status', 'GET'],
    ['/door/print/printers', 'GET'], ['/door/print/status', 'GET'],
  ]);
});
