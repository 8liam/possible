import { parentPort, workerData } from 'node:worker_threads';
import type { Job } from '../play/job.types.ts';
import { Worker } from '../play/worker.ts';
import type { WorkerSetup } from '../play/worker.ts';
import { loadGame } from './load-game.ts';

/** What a thread gets when it starts. */
export interface ThreadData {
  readonly file: string;
  readonly setup: WorkerSetup;
}

// Only crew.ts starts this file.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion
const { file, setup } = workerData as ThreadData;
const worker = new Worker(await loadGame(file), setup);
// A thread has no origin: that rule is about windows.
// oxlint-disable-next-line unicorn/require-post-message-target-origin
parentPort?.on('message', (job: Job) => parentPort?.postMessage(worker.run(job)));
