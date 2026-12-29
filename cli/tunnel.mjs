// A way to a server that only takes local connections: ssh, with the person's own keys and settings.
import { spawn } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { CasaError } from '../lib/psql.mjs';

const freePort = () => new Promise((done, fail) => { const s = createServer(); s.on('error', fail); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)); }); });
const answers = (port) => new Promise((done) => { const s = connect(port, '127.0.0.1'); s.on('connect', () => { s.destroy(); done(true); }); s.on('error', () => done(false)); });

/** Opens a tunnel and gives { port, closed }. It ends with this program. */
export async function openTunnel({ ssh, host, port = 5432 }) {
  if (!/^[\w.@:%-]+$/.test(ssh) || ssh.startsWith('-')) throw new CasaError('The SSH address looks like user@host, or a name from your SSH settings.', 'SSH');
  const local = await freePort();
  const child = spawn('ssh', ['-N', '-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10', '-o', 'ServerAliveInterval=30', '-L', `127.0.0.1:${local}:${host.includes(':') ? `[${host}]` : host}:${port}`, ssh], { stdio: ['ignore', 'ignore', 'pipe'] });
  let said = '';
  const tunnel = { port: local, closed: false };
  child.stderr.on('data', (d) => { said = (said + d).slice(-2000); });
  child.on('error', (error) => { said = error.code === 'ENOENT' ? 'ssh was not found' : error.message; tunnel.closed = true; });
  child.on('close', () => { tunnel.closed = true; });
  process.on('exit', () => child.kill());
  for (const end = Date.now() + 20000; Date.now() < end && !tunnel.closed; await sleep(100)) if (await answers(local)) { child.unref(); child.stderr.unref(); return tunnel; }
  child.kill();
  throw new CasaError(`The SSH tunnel to ${ssh} did not open: ${said.trim().split('\n').at(-1) || 'no answer'}. It must work without a question: try ssh ${ssh}`, 'SSH');
}
