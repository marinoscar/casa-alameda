// Runs the simulator away from the main thread, so that a program can go on, show progress and stop it.
import { parentPort, workerData } from 'node:worker_threads';
import { Out } from './out.mjs';
import { simulate } from './simulate.mjs';

const { folder, known, seed, edition, asOf } = workerData;
const out = new Out(folder, known);
simulate({ seed, edition, asOf, out, progress: (month) => parentPort.postMessage(month) });
out.close();
