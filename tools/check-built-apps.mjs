import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';

// Dedicated ports and explicit dummy settings keep this check away from a local demo database.
const env = {
  ...process.env,
  NODE_ENV: 'production',
  SUPABASE_URL: 'http://127.0.0.1:9',
  SUPABASE_SERVICE_ROLE_KEY: 'ci-only-placeholder-not-a-real-key',
  SYSTEM_A_JWT_SECRET: 'ci-system-a-secret-at-least-32-characters',
  SYSTEM_B_JWT_SECRET: 'ci-system-b-secret-at-least-32-characters',
  HRMS_INTEGRATION_API_KEY: 'ci-only-integration-key',
  JOB_BOARD_API_URL: 'http://127.0.0.1:4010',
  HRMS_API_URL: 'http://127.0.0.1:5010',
  RABBITMQ_URL: process.env.RABBITMQ_URL ?? 'amqp://bluetech:bluetech-local@127.0.0.1:5673',
  WEBHOOK_SWEEP_INTERVAL_MS: '0',
  GEMINI_API_KEY: '',
  BREVO_API_KEY: '',
  MAIL_FROM_EMAIL: '',
  NEXT_TELEMETRY_DISABLED: '1',
};
const children = [];
function start(name, cwd, args, port) {
  const child = spawn(process.execPath, args, {
    cwd: resolve(cwd), env: { ...env, PORT: String(port) }, windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const entry = { name, child, output: '', error: null };
  child.on('error', error => { entry.error = error; });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { entry.output = (entry.output + data).slice(-8_000); });
  children.push(entry);
}
function requireAt(app, module) {
  return createRequire(resolve(app, 'package.json')).resolve(module);
}
async function ready(url) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    for (const entry of children) {
      if (entry.error || entry.child.exitCode !== null || entry.child.signalCode !== null) throw new Error(`${entry.name} stopped: ${entry.error?.message ?? entry.output}`);
    }
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_500) });
      if (response.ok) return;
    } catch { /* Wait for server startup. */ }
    await delay(500);
  }
  throw new Error(`Server did not become ready: ${url}`);
}
async function brokerCheck() {
  const require = createRequire(resolve('apps/system-b/backend/package.json'));
  const { connect } = require('amqplib');
  const connection = await connect(env.RABBITMQ_URL, { timeout: 5_000 });
  let channel;
  try {
    channel = await connection.createConfirmChannel();
    const { queue } = await channel.assertQueue('', { exclusive: true, autoDelete: true });
    let timer;
    try {
      const received = new Promise((resolveMessage, reject) => {
        timer = setTimeout(() => reject(new Error('RabbitMQ message delivery timed out')), 5_000);
        channel.consume(queue, message => {
          if (!message) return;
          channel.ack(message);
          resolveMessage(message.content.toString());
        }, { noAck: false }).catch(reject);
      });
      channel.sendToQueue(queue, Buffer.from('bluetech-ci-smoke'), { persistent: true });
      const [message] = await Promise.all([received, channel.waitForConfirms()]);
      assert.equal(message, 'bluetech-ci-smoke');
    } finally { clearTimeout(timer); }
    console.log('RabbitMQ publish, confirm, consume and acknowledgment passed (isolated queue).');
  } finally {
    if (channel) await channel.close();
    await connection.close();
  }
}

try {
  start('BlueTech API', 'apps/system-a/backend', ['dist/main.js'], 4010);
  start('CubeTech API', 'apps/system-b/backend', ['dist/main.js'], 5010);
  for (const [system, port] of [['a', 3010], ['b', 3011]]) {
    const cwd = `apps/system-${system}/frontend`;
    start(`System ${system} frontend`, cwd, [requireAt(cwd, 'next/dist/bin/next'), 'start', '-p', String(port), '-H', '127.0.0.1'], port);
  }
  await Promise.all([
    ready(`${env.JOB_BOARD_API_URL}/health`), ready(`${env.HRMS_API_URL}/health`),
    ready('http://127.0.0.1:3010/login'), ready('http://127.0.0.1:3011/login'),
  ]);
  const { stdout } = await promisify(execFile)(process.execPath, ['tools/check-api-docs.mjs'], { env, timeout: 60_000, windowsHide: true });
  console.log(stdout.trim());
  for (const url of ['http://127.0.0.1:3010/jobs', 'http://127.0.0.1:3011/login']) {
    const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    assert.equal(response.status, 200, url);
    assert.match(await response.text(), /<!doctype html>/i);
  }
  await brokerCheck();
  console.log('All four compiled apps passed startup, page, Swagger and authentication smoke checks.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await Promise.all(children.map(({ child }) => new Promise(resolveExit => {
    if (child.exitCode !== null || child.signalCode !== null || !child.pid) return resolveExit();
    const timer = setTimeout(() => child.kill('SIGKILL'), 8_000);
    timer.unref();
    child.once('exit', () => { clearTimeout(timer); resolveExit(); });
    child.kill();
  })));
}
