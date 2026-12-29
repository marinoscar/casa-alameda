// The newest version of this tool. What the installer put in place, the installer updates.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KIT_VERSION } from '../lib/api.mjs';
import { CasaError, run } from '../lib/psql.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = 'https://raw.githubusercontent.com/marinoscar/casa-alameda/main';
export const thisVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
/** Did install.sh put this copy here? */
export const installed = () => existsSync(join(root, '.installed'));
/** curl, because the installer needs it too and it knows the proxy of this computer. */
const get = (path, signal) => run('curl', ['-fsSL', '--max-time', '10', `${source}/${path}`], { signal }).catch((error) => { if (error.code === 'ABORTED') throw error; throw new CasaError(`GitHub did not answer: ${error.message}`, 'OFFLINE'); });
export const isNewer = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
/** { version, newer, otherHistory } of what is on GitHub */
export async function newest({ signal } = {}) {
  const [about, simulator] = await Promise.all([get('package.json', signal), get('lib/simulate.mjs', signal)]);
  const { version } = JSON.parse(about);
  return { version, newer: isNewer(version, thisVersion), otherHistory: Number(simulator.match(/KIT_VERSION = (\d+)/)?.[1]) !== KIT_VERSION };
}
export async function installNewest({ signal } = {}) {
  const [, bin] = readFileSync(join(root, '.installed'), 'utf8').split('\n');
  const script = await get('install.sh', signal);
  await run('env', [`CASA_HOME=${dirname(root)}`, ...(bin ? [`INSTALL_BIN_DIR=${bin}`] : []), 'INSTALL_REF=main', 'bash'], { input: script, signal });
}
/** Runs a command with the version that is in place now, not with this one. Gives its exit code. */
export const runInstalled = (args) => spawnSync(process.execPath, [join(root, 'casa-alameda.mjs'), ...args], { stdio: 'inherit' }).status ?? 1;
