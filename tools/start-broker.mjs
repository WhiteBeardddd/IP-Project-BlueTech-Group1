import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const info = ['info', '--format', '{{.ServerVersion}}'];
async function runDocker(args) {
  await exec('docker', args, { windowsHide: true, timeout: args[0] === 'info' ? 5_000 : 150_000 });
}

async function startDesktop() {
  if (process.platform !== 'win32') throw new Error('Start Docker Desktop or your Docker engine, then run pnpm dev again.');
  const executable = join(process.env.ProgramFiles || 'C:\\Program Files', 'Docker', 'Docker', 'Docker Desktop.exe');
  if (!existsSync(executable)) throw new Error('Install Docker Desktop, then run pnpm dev again.');
  const child = spawn(executable, [], { detached: true, stdio: 'ignore', windowsHide: true });
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
  child.unref();
}

export async function startBroker(docker = runDocker, launch = startDesktop) {
  console.log('Checking Docker for local RabbitMQ...');
  try {
    await docker(info);
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Docker CLI is missing. Install Docker Desktop and reopen your terminal.');
    console.log('Starting Docker Desktop. The first startup may take a minute...');
    await launch();
    const deadline = Date.now() + 120_000;
    let ready = false;
    while (Date.now() < deadline) {
      try { await docker(info); ready = true; break; } catch { await delay(1_000); }
    }
    if (!ready) throw new Error('Docker did not become ready. Check Docker Desktop for a startup error, then retry pnpm dev.');
  }
  console.log('Starting RabbitMQ and waiting for it to be healthy...');
  await docker(['compose', 'up', '-d', '--wait', '--wait-timeout', '90', 'rabbitmq']);
  console.log('RabbitMQ is ready. Starting the apps.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startBroker().catch((error) => {
    console.error(error.stderr?.trim() || error.message);
    process.exitCode = 1;
  });
}
