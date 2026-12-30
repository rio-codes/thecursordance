import { execFileSync, spawn } from 'node:child_process';

// Ensure compiled shared package exists before starting server & client.
execFileSync('npm', ['run', 'build', '--workspace=shared'], { stdio: 'inherit' });

const processes = [
  spawn('npm', ['run', 'dev', '--workspace=server'], {
    stdio: 'inherit',
    env: process.env,
  }),
  spawn('npm', ['run', 'dev', '--workspace=client'], {
    stdio: 'inherit',
    env: process.env,
  }),
];

let shuttingDown = false;
function shutdown(signal = 'SIGTERM') {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const proc of processes) {
    if (!proc.killed) {
      proc.kill(signal);
    }
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const proc of processes) {
  proc.on('exit', (code) => {
    if (!shuttingDown && code && code !== 0) {
      shutdown('SIGTERM');
      process.exit(code);
    }
  });
}
