import assert from 'node:assert/strict';
import { test } from 'node:test';
import { startBroker } from './start-broker.mjs';

test('reuses a running Docker engine and waits for the broker health check', async () => {
  const calls = [];
  await startBroker(async (args) => calls.push(args), () => assert.fail('Desktop should already be running'));
  assert.equal(calls[0][0], 'info');
  assert.deepEqual(calls[1], ['compose', 'up', '-d', '--wait', '--wait-timeout', '90', 'rabbitmq']);
});

test('launches Docker Desktop before starting RabbitMQ when the engine is off', async () => {
  let probes = 0;
  const order = [];
  await startBroker(async (args) => {
    if (args[0] === 'info') { if (++probes === 1) throw new Error('Engine offline'); }
    else order.push('broker');
  }, async () => order.push('desktop'));
  assert.deepEqual(order, ['desktop', 'broker']);
  assert.equal(probes, 2);
});

test('explains a missing Docker installation and does not start the apps', async () => {
  await assert.rejects(startBroker(async () => { throw Object.assign(new Error('Missing CLI'), { code: 'ENOENT' }); }, () => assert.fail('Do not launch a missing installation')), /Install Docker Desktop/);
});

test('fails startup if RabbitMQ cannot become healthy', async () => {
  await assert.rejects(startBroker(async (args) => { if (args[0] === 'compose') throw new Error('Health check failed'); }), /Health check failed/);
});

test('reports Desktop startup errors instead of proceeding without the broker', async () => {
  await assert.rejects(startBroker(async () => { throw new Error('Engine offline'); }, async () => { throw new Error('Desktop startup failed'); }), /Desktop startup failed/);
});
