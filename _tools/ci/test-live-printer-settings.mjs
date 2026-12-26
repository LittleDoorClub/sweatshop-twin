import assert from 'node:assert/strict';
import test from 'node:test';
import {createBus, topic} from '../../stage/assets/workshop/b19/uns.mjs';
import {createDoorTwin, reportFromRow, settingFromCommand} from '../../stage/assets/workshop/printer-cams/door-control.mjs';
import {createDoorLink, stateKind, statusRow as browserStatus} from '../../stage/assets/workshop/printer-cams/door-link.mjs';
import {reportedJob, layersText} from '../../stage/assets/workshop/b19/screen-readings.mjs';
import {issueLines, pictureAgeWords} from '../../stage/assets/workshop/printer-cams/printer-live-words.mjs';
import {titanDoorObservation} from '../../stage/assets/workshop/titan-status.mjs';
import {orcaWorkspaceRoute, orcaDesktopRoute} from '../../web-deploy-orca-desktop/gateway.mjs';
import {statusRow as workerStatus} from '../../web-deploy-gabe/door-route.mjs';

const name = 'Titan-2', id = 'titan-2';
const row = {name, state:'FINISH', age_s:5, nozzle_temper:27, nozzle_target_temper:0, bed_temper:31,
  bed_target_temper:0, cooling_fan_speed:0, spd_mag:100, light_on:false};
const availability = [{printer:name, actions:['chamber_light', 'nozzle_temp']}];
const gcode = param => ({print:{command:'gcode_line',param}});
const lamp = {system:{command:'ledctrl', led_node:'chamber_light', led_mode:'on'}};

function twin({settings, allow = () => true, report = row, result} = {}) {
  const bus = createBus(), calls = [], dialogs = [], notes = [];
  const link = {mode:'live', base:'https://printer.test', printers:[{name}], statusOf:()=>report};
  const fetchImpl = async (url, options) => {
    calls.push(options);
    if (url.endsWith('health')) return Response.json({
      control_wired:true, control_actions:['pause','resume','stop'],
      ...(settings && {settings_control_version:1, printer_settings:settings})
    });
    const form = Object.fromEntries(options.body);
    if (form.dry_run === 'true') return Response.json({ok:true,dry_run:true,would_do:'set light'});
    return Response.json(result ?? {ok:true,verified:true,printer:form.printer,action:form.action,value:form.value});
  };
  const device = createDoorTwin({ids:new Map([[id,name]]), link, bus, topic, allow, fetchImpl,
    ui:{note:note=>notes.push(note), confirm:dialog=>dialogs.push(dialog)}});
  device.onLink();
  return {device, link, calls, dialogs, notes};
}

test('typed settings accept one exact command and reject multiline and invalid values', () => {
  assert.deepEqual(settingFromCommand(gcode('M104 S250 \n')), {action:'nozzle_temp',value:250});
  assert.deepEqual(settingFromCommand(gcode('M106 P1 S128')), {action:'part_fan',value:50});
  assert.deepEqual(settingFromCommand(lamp), {action:'chamber_light',value:'on'});
  for (const command of ['M104 S301', 'M140 S-3', 'M106 P2 S200', 'M106 S300', 'M104 S25\nG28', 'G28']) {
    assert.equal(settingFromCommand(gcode(command)), null);
  }
});

test('old gateways and capability entries for other printers cannot authorize writes', async () => {
  for (const settings of [undefined, [{printer:'Hawk',actions:['chamber_light']}]]) {
    const {device,calls,dialogs,notes} = twin({settings});
    await device.onCommand(id,lamp);
    assert.equal(dialogs.length,0);
    assert.equal(calls.filter(o=>o.method==='POST').length,0);
    assert.match(notes[0], /Nothing was sent/);
  }
});

test('a confirmed typed setting sends only allowlisted values and gets physical readback', async () => {
  const {device,calls,dialogs} = twin({settings:availability});
  await device.onCommand(id,lamp);
  assert.equal(calls.length,1);
  const [dialog] = dialogs;
  assert.equal((await dialog.run(true)).kind,'dry');
  assert.equal((await dialog.run(false)).kind,'done');
  assert.equal(await dialog.run(false),null);
  assert.deepEqual(Object.fromEntries(calls[2].body),{
    printer:name, action:'chamber_light',value:'on',dry_run:'false',requested_by:'Gabe'
  });
});

test('watch-only, stale state and disconnected confirmation send nothing', async () => {
  const watcher = twin({settings:availability, allow:()=>false});
  await watcher.device.onCommand(id,lamp);
  assert.equal(watcher.calls.length,0);
  const stale = twin({settings:availability, report:{...row, stale:true}});
  await stale.device.onCommand(id,lamp);
  assert.equal(stale.calls.length,0);
  const interrupted = twin({settings:availability});
  await interrupted.device.onCommand(id,lamp);
  interrupted.link.mode = 'off';
  assert.equal((await interrupted.dialogs[0].run(false)).kind,'refused');
  assert.equal(interrupted.calls.length,1);
});

test('a reported success without matching device readback is unconfirmed', async () => {
  const {device,dialogs} = twin({settings:availability,result:{ok:true,action:'chamber_light',printer:name,value:'on'}});
  await device.onCommand(id,lamp);
  assert.equal((await dialogs[0].run(false)).kind,'noanswer');
});

test('owner status retains genuine zero readings and the Titan panel uses them', () => {
  const status = browserStatus(workerStatus({...row, layer_num:'forged', spd_mag:700}, {detail:true}));
  const report = reportFromRow(status);
  assert.equal(report.nozzle_temper,27);
  assert.equal(report.nozzle_target_temper,0);
  assert.equal(report.cooling_fan_speed,0);
  assert.equal(report.lights_report[0].mode,'off');
  assert.equal(report.layer_num,undefined);
  assert.equal(report.spd_mag,undefined);
  assert.equal(reportFromRow({...row,stale:true}).nozzle_temper,undefined);
  assert.equal(workerStatus(row,{detail:true,shopOnly:true}).nozzle_temper,undefined);
  const view = titanDoorObservation({mode:'live',checkedAt:1800000,statusOf:()=>status});
  assert.equal(view.phase,'complete');
  assert.equal(view.observedAt,1795000);
  assert.equal(view.nozzleC,27);
  assert.equal(view.minutesRemaining,null);
});


test('only Gabe can get a configured native workspace address', async () => {
  const request = new Request('https://sweatshop.test/api/orca-workspace');
  const env = {ORCA_WORKSPACE_EMAILS:'owner@example.test', ORCA_WORKSPACE_URL:'https://workstation.test/orca/'};
  assert.equal(orcaWorkspaceRoute(request,env,'crew@example.test').status,403);
  assert.equal(orcaWorkspaceRoute(request,env,null).status,403);
  assert.deepEqual(await orcaWorkspaceRoute(request,env,'owner@example.test').json(),{
    available:true,url:'https://workstation.test/orca/'
  });
  for (const url of [undefined, 'http://workstation.test/', 'https://sweatshop.test/', 'https://a:b@host.test/',
    'https://workstation.test/?session=abc']) {
    assert.deepEqual(await orcaWorkspaceRoute(request,{...env,ORCA_WORKSPACE_URL:url},'owner@example.test').json(),{available:false});
  }
});


test('modeled fleet keeps missing and ambiguous devices out of simulation in Real printers mode', async () => {
  const bus = createBus(), notes = [], posts = [];
  const fleet = new Map([[id,name],['titan-4','Titan-4'],['godzilla-2','Godzilla-2']]);
  const records = new Map([[name,row],['Godzilla-2',{name:'Godzilla-2',state:'RUNNING'}]]);
  const link = {mode:'checking', printers:[{name},{name:'Titan-4'},{name:'Godzilla-2'},{name:'godzilla-2'}],
    statusOf:printer=>records.get(printer)};
  const device = createDoorTwin({ids:fleet, link, bus, topic, fetchImpl:async (...args)=>{posts.push(args);},
    ui:{note:note=>notes.push(note),confirm:()=>assert.fail('no confirmation for an unverified printer')}});
  device.onLink();
  assert.equal(bus.get(topic.link('titan-4')).source,'live');
  link.mode='live';
  device.onLink();
  assert.equal(bus.get(topic.report(id)).gcode_state,'FINISH');
  assert.equal(bus.get(topic.report('titan-4')).twin_live.stale,true);
  assert.equal(bus.get(topic.report('godzilla-2')).twin_live.stale,true);
  for (const printer of ['titan-4','godzilla-2']) await device.onCommand(printer,lamp);
  assert.equal(notes.length,2);
  assert.equal(posts.length,0);
  records.set('Titan-4',{name:'Titan-4',state:'READY',nozzle_temper:38});
  device.onLink();
  assert.equal(bus.get(topic.report('titan-4')).nozzle_temper,38);
  records.set('Titan-4',{name:'Titan-4',state:'READY',nozzle_temper:49});
  device.onLink();
  assert.equal(bus.get(topic.report('titan-4')).nozzle_temper,49);
  records.delete('Titan-4');
  device.onLink();
  assert.equal(bus.get(topic.report('titan-4')).nozzle_temper,undefined);
  assert.equal(bus.get(topic.link('titan-4')).source,'live');
});

test('legacy commands are rechecked when the operator confirms', async () => {
  const connected = twin({report:{...row,state:'RUNNING'}});
  await connected.device.onCommand(id,{print:{command:'pause'}});
  assert.equal(connected.dialogs.length,1);
  connected.link.mode='off';
  connected.device.onLink();
  assert.equal((await connected.dialogs[0].run(false)).kind,'refused');
  assert.equal(connected.calls.length,1);
});

test('printer readings expire independently, even when camera images keep arriving', async () => {
  let clock = 100000, status = 200, reports = [row, {...row, name:'Hawk', age_s:72}];
  const link = createDoorLink({
    tunnelOnly:true, steady:{now:() => clock}, now:() => clock,
    fetchImpl:async url => {
      if (url.endsWith('/printers')) return Response.json({printers:[{name}, {name:'Hawk'}]});
      return Response.json({rows:reports}, {status});
    },
  });
  await link.check();
  assert.equal(link.statusOf(name).nozzle_target_temper, 0);
  assert.equal(link.statusOf('Hawk').nozzle_temper, 27);
  clock += 3000;
  link.seen();
  assert.equal(link.statusOf('Hawk').stale, true);
  assert.equal(link.statusOf('Hawk').nozzle_temper, undefined);
  assert.equal(link.statusOf(name).nozzle_temper, 27);
  const successfulRead = link.checkedAt;
  status = 503;
  await link.check();
  link.seen();
  assert.equal(link.statusOf(name), null);
  assert.equal(link.checkedAt, successfulRead);
  status = 200;
  reports = [row, {...row, name:' Hawk '}, {...row, name:'Hawk'}];
  await link.check();
  assert.equal(link.statusOf(name).nozzle_temper, 27);
  assert.equal(link.statusOf('Hawk'), null);
  clock += 70000;
  assert.equal(link.statusOf(name).stale, true);
});

test('direct printer reads use the relay only when the direct response is incomplete', async () => {
  const base = 'https://printer.test/print';
  const direct = [`${base}/printers`, `${base}/status`];
  const relay = ['/door/print/printers', '/door/print/status'];
  const calls = [];
  let directStatus = {rows: [row]};
  let relayStatus = {rows: [{...row, nozzle_temper: 40}]};
  const link = createDoorLink({
    load: async () => ({DOOR_BASE: base}), tailscaleFirst: true, perms: null,
    fetchImpl: async url => {
      calls.push(url);
      if (url.endsWith('/printers')) return Response.json({printers: [{name}]});
      return Response.json(url === direct[1] ? directStatus : relayStatus);
    },
  });

  await link.check();
  assert.deepEqual(calls.splice(0), direct);
  assert.equal(link.mode, 'live');
  assert.equal(link.via, 'tailscale');
  assert.equal(link.statusOf(name).nozzle_temper, 27);

  directStatus = {error: 'status temporarily unavailable', can_start: true};
  await link.check();
  assert.deepEqual(calls.splice(0), [...direct, ...relay]);
  assert.equal(link.mode, 'live');
  assert.equal(link.via, 'tunnel');
  assert.equal(link.statusOf(name).nozzle_temper, 40);
  assert.match(link.camUrl(name), /^\/door\/print\/cam\//);
  assert.equal(link.base, base);

  relayStatus = {rows: null, can_start: true};
  await link.check();
  assert.deepEqual(calls.splice(0), [...direct, ...relay]);
  assert.equal(link.mode, 'images');
  assert.equal(link.statusOf(name), null);
  assert.equal(link.canStart, null);
  assert.ok(link.camUrl(name).startsWith(`${base}/cam/`));

  directStatus = {rows: []};
  await link.check();
  assert.deepEqual(calls, direct);
  assert.equal(link.mode, 'live');
  assert.equal(link.via, 'tailscale');
  assert.equal(link.statusOf(name), null);
});

test('the relay-first edition still uses the direct door when the relay list is incomplete', async () => {
  const base = 'https://printer.test/print';
  const calls = [];
  const link = createDoorLink({
    load: async () => ({DOOR_BASE: base}), perms: null,
    fetchImpl: async url => {
      calls.push(url);
      if (url.endsWith('/status')) return Response.json({rows: [row]});
      return Response.json({printers: url.startsWith(base) ? [{name}] : null});
    },
  });

  await link.check();
  assert.deepEqual(calls, ['/door/print/printers', '/door/print/status', `${base}/printers`, `${base}/status`]);
  assert.equal(link.mode, 'live');
  assert.equal(link.via, 'tailscale');
  assert.equal(link.statusOf(name).nozzle_temper, 27);
});

test('only unambiguous live jobs show a thumbnail, and reported zero is meaningful', () => {
  const plate = {title:'Graboid', image:'exact.png'};
  const live = {subtask_name:'Graboid', twin_live:{}};
  assert.equal(reportedJob([plate], live), plate);
  assert.equal(reportedJob([plate, {...plate}], live), null);
  assert.equal(reportedJob([plate], {...live, subtask_name:''}), null);
  assert.equal(reportedJob([plate], {subtask_name:''}), plate);
  assert.equal(layersText({layer_num:0,total_layer_num:40}), '0/40');
  assert.equal(layersText({layer_num:40}), '');
  assert.equal(pictureAgeWords(101, 100000).state, 'stale');
});

test('reported alerts retain exact codes and disappear when the telemetry expires', () => {
  const sample = {...row, state:'PAUSE', print_error:0x0300800B, fault:true,
    reported_alerts:[{code:'0300800b', label:'private address'}, {code:'invalid'}]};
  const throughGate = browserStatus(workerStatus(sample, {detail:true}));
  assert.deepEqual(throughGate.reported_alerts, [{code:'0300800B'}]);
  assert.equal(reportFromRow(throughGate).hms[0].code, '0300800B');
  assert.deepEqual(issueLines(throughGate).map(issue => issue.text), ['Reported alert: 0300800B']);
  const stale = browserStatus(workerStatus({...sample, age_s:75}, {detail:true}));
  assert.equal(stale.stale, true);
  assert.equal(stale.nozzle_temper, undefined);
  assert.deepEqual(reportFromRow(stale).hms, []);
  assert.deepEqual(issueLines(stale), []);
});

test('a fresh paused print has a paused badge while stale and faulted rows keep their own states', () => {
  assert.equal(stateKind({state:'PAUSE', percent:12}), 'paused');
  assert.equal(stateKind({state:'PAUSED', percent:31}), 'paused');
  assert.equal(stateKind({state:'PAUSE', fault:true}), 'bad');
  assert.equal(stateKind({state:'PAUSE', stale:true}), 'unknown');
});

test('hosted Orca chooses the private desktop from the authenticated identity', async () => {
  const base = 'https://sweatshop.test';
  const calls = [];
  const record = workspace => ({fetch(request) {
    calls.push({workspace, request});
    return new Response(workspace);
  }});
  const env = {
    ORCA_WORKSPACE_EMAILS:'owner@example.test,personal@example.test',
    ORCA_PERSONAL_EMAIL:'personal@example.test',
    ORCA_DESKTOP:record('gabe'),
    ORCA_PERSONAL_DESKTOP:record('anthony'),
    ORCA_WORKSPACE_URL:'https://previous.example.test/',
  };
  assert.equal(orcaWorkspaceRoute(new Request(base + '/api/orca-workspace'), env, 'staff@example.test').status, 403);
  assert.deepEqual(await orcaWorkspaceRoute(new Request(base + '/api/orca-workspace'), env, 'owner@example.test').json(),
    {available:true, url:base + '/orca-desktop/'});
  const save = origin => new Request(base + '/orca-desktop/checkpoint', {method:'POST', headers:{Origin:origin}});
  assert.equal(orcaDesktopRoute(save(base),env,null).status,404);
  assert.equal(orcaDesktopRoute(save('https://foreign.test'),env,'owner@example.test').status,403);
  const upgrade = new Request(base + '/orca-desktop/socket', {headers:{Upgrade:'websocket',Origin:'https://foreign.test'}});
  assert.equal(orcaDesktopRoute(upgrade,env,'owner@example.test').status,403);
  await orcaDesktopRoute(save(base),env,'owner@example.test');
  await orcaDesktopRoute(new Request(base + '/orca-desktop/', {headers:{Cookie:'private', 'Cf-Access-Jwt-Assertion':'private'}}),env,'owner@example.test');
  const claimedGabe = new Request(base + '/orca-desktop/?workspace=gabe', {
    headers:{'X-Orca-Workspace':'gabe', 'Cf-Access-Jwt-Assertion':'private'},
  });
  assert.equal(await (await orcaDesktopRoute(claimedGabe,env,'personal@example.test')).text(),'anthony');
  assert.equal(orcaDesktopRoute(claimedGabe,env,'staff@example.test').status,404);
  assert.deepEqual(await orcaWorkspaceRoute(new Request(base + '/api/orca-workspace'), env, 'personal@example.test').json(),
    {available:true, url:base + '/orca-desktop/'});
  const missingPersonal = {...env, ORCA_PERSONAL_DESKTOP:null};
  assert.equal(orcaWorkspaceRoute(new Request(base + '/api/orca-workspace'), missingPersonal, 'personal@example.test').status,403);
  assert.deepEqual(calls.map(({workspace, request})=>[workspace, request.method]), [['gabe','POST'],['gabe','GET'],['anthony','GET']]);
  assert.equal(calls[1].request.headers.has('Cookie'),false);
  assert.equal(calls[1].request.headers.has('Cf-Access-Jwt-Assertion'),false);
  assert.equal(calls[2].request.headers.has('X-Orca-Workspace'),false);
});
