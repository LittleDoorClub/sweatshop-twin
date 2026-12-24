import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {registerHooks} from 'node:module';
import test from 'node:test';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'cloudflare:workers') {
      return {url: 'data:text/javascript,export class DurableObject {}', shortCircuit: true};
    }
    return next(specifier, context);
  },
});
const {default: worker} = await import('../../web-deploy-employee/employee-worker.mjs');

test('beta reviewers can open the employee app without reaching live shop services', async () => {
  const PIN_KEY = 'test-key-for-this-fixture-only-on-local-node';
  const hash = pin => createHmac('sha256', PIN_KEY).update('pin:' + pin).digest('hex');
  const demoPin = '56781234';
  const employeePin = '12485679';
  const calls = [];
  const env = {
    PIN_KEY, REVIEW_PIN_HASH: hash(demoPin),
    PIN_USERS: JSON.stringify([{n: 'Staff tester', h: hash(employeePin)}]),
    DESK: {getByName: () => ({
      pinTry(_network, matched) { return matched ? {ok: true} : {left: 4}; },
      logRecent() { calls.push('worklog'); return []; },
    })},
    ORDERS: {fetch() { calls.push('orders'); return Response.json({orders: []}); }},
    DOOR: {fetch() { calls.push('printers'); return Response.json({ok: true}); }},
    ASSETS: {fetch() { return new Response('Crew interface'); }},
  };
  const request = (path, options) => new Request(new URL(path, 'https://crew.example.test'), options);
  const signIn = pin => worker.fetch(request('/api/pin', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({pin}),
  }), env);
  const login = await signIn(demoPin);
  assert.equal(login.status, 200);
  const headers = {cookie: login.headers.get('Set-Cookie').split(';')[0]};
  const fetchAsReviewer = (path, method = 'GET') => worker.fetch(request(path, {headers, method}), env);

  assert.equal(await (await fetchAsReviewer('/')).text(), 'Crew interface');
  assert.deepEqual(await (await fetchAsReviewer('/api/me')).json(),
    {signedIn: true, name: 'Beta Reviewer', canControl: false});
  const sampleOrders = await (await fetchAsReviewer('/api/orders')).json();
  assert.deepEqual(sampleOrders.orders, []);
  assert.equal(sampleOrders.labelBuy, 'off');
  assert.deepEqual((await (await fetchAsReviewer('/api/worklog')).json()).log, []);
  for (const [path, method] of [
    ['/api/orders/buy', 'POST'], ['/api/orders/printed', 'POST'], ['/api/worklog', 'POST'],
    ['/api/orca-workspace', 'GET'], ['/door/print/printers', 'GET'],
  ]) assert.equal((await fetchAsReviewer(path, method)).status, 404, path);
  assert.deepEqual(calls, []);

  const staffLogin = await signIn(employeePin);
  const staffHeaders = {cookie: staffLogin.headers.get('Set-Cookie').split(';')[0]};
  assert.equal((await worker.fetch(request('/api/orders', {headers: staffHeaders}), env)).status, 200);
  assert.deepEqual(calls, ['orders']);
  assert.equal((await worker.fetch(request('/api/me', {headers}), {...env, REVIEW_PIN_HASH: ''})).status, 403);
});
