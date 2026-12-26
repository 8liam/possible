import { availableParallelism } from 'node:os';
import { Worker as Thread } from 'node:worker_threads';
import type { Job, JobResult } from '../play/job.types.ts';
import { JOB } from '../search/search.config.ts';
import type { Search } from '../search/search.ts';
import type { Controls } from '../game/game.types.ts';
import { MOST, SPARE } from './crew.config.ts';
import type { ThreadData } from './thread.ts';

/** This file is thread.ts from the sources and thread.js when it was built. */
const THREAD = new URL(import.meta.url.endsWith('.ts') ? './thread.ts' : './thread.js', import.meta.url);

export function usualWorkers(): number {
  return Math.max(1, Math.min(MOST, availableParallelism() - SPARE));
}

/**
 * Threads that each play their own copy of the game. Results are learned from
 * in the order of the jobs, and each one makes room for one new job, so a seed
 * gives the same search however fast the threads are.
 */
export class Crew<C extends Controls> {
  /** Resolves when it was stopped, and fails when a thread did. */
  readonly ended: Promise<void>;
  private readonly search: Search<C>;
  private readonly threads: { readonly thread: Thread; waiting: number }[];
  private readonly results = new Map<number, JobResult>();
  private next = 1;
  private isOver = false;
  private readonly isDone: () => boolean;
  private readonly end: (error?: Error) => void;

  /** `isOver` is asked after each result. Without it, someone has to stop the crew. */
  constructor(search: Search<C>, file: string, workers: number, isOver = (): boolean => false) {
    this.search = search;
    this.isDone = isOver;
    const { promise, resolve, reject } = Promise.withResolvers<void>();
    this.ended = promise;
    this.end = (error) => {
      if (this.isOver) return;
      this.isOver = true;
      for (const { thread } of this.threads) void thread.terminate();
      if (error === undefined) resolve();
      else reject(error);
    };
    const workerData: ThreadData = { file, setup: search.setup };
    this.threads = Array.from({ length: workers }, () => {
      const thread = new Thread(THREAD, { workerData });
      const member = { thread, waiting: 0 };
      thread.on('message', (result: JobResult) => {
        member.waiting--;
        this.take(result);
      });
      thread.on('error', (error) => this.end(error instanceof Error ? error : new Error(String(error))));
      return member;
    });
    for (let count = 0; count < workers * JOB.ahead; count++) this.give(search.nextJob());
  }

  stop(): void {
    this.end();
  }

  private give(job: Job): void {
    const idle = this.threads.reduce((a, b) => (b.waiting < a.waiting ? b : a));
    idle.waiting++;
    // A thread has no origin: that rule is about windows.
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    idle.thread.postMessage(job);
  }

  private take(result: JobResult): void {
    this.results.set(result.number, result);
    for (let ready = this.results.get(this.next); ready !== undefined && !this.isOver; ready = this.results.get(this.next)) {
      this.results.delete(this.next);
      this.next++;
      try {
        this.search.apply(ready);
        if (this.isDone()) this.end();
        else this.give(this.search.nextJob());
      } catch (error) {
        this.end(error instanceof Error ? error : new Error(String(error)));
      }
    }
  }
}
