/**
 * Searches levels with several seeds, one process each, and prints how much
 * work it took. Ticks of the game are the measure, because seconds depend on
 * what else the machine does.
 *
 *   node bench/measure.ts towers,long-course --seeds 5 --ticks 40 (millions)
 */
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Worker } from '../src/lib/play/worker.ts';
import { Search } from '../src/lib/search/search.ts';

const PROCESSES = 5;
const MILLION = 1e6;

interface Outcome {
  readonly level: string;
  readonly seed: number;
  /** Millions of ticks until the first run, and until one within one percent of the last. */
  readonly found: number | null;
  readonly near: number | null;
  readonly best: number | null;
  readonly skips: number;
  readonly tries: number;
  readonly seconds: number;
}

async function searchOne(level: string, seed: number, limit: number): Promise<Outcome> {
  const { default: make } = await import(`../examples/${level}.ts`);
  const problem = make();
  const brain = new Search(problem, { seed });
  const worker = new Worker(problem, brain.setup);
  const steps: { best: number; at: number }[] = [];
  const begin = performance.now();
  while (brain.ticks < limit * MILLION) {
    brain.apply(worker.run(brain.nextJob()));
    const best = brain.best?.ticks;
    if (best !== undefined && best !== steps.at(-1)?.best) steps.push({ best, at: brain.ticks / MILLION });
  }
  const last = steps.at(-1)?.best;
  return {
    level,
    seed,
    found: steps[0]?.at ?? null,
    near: last === undefined ? null : (steps.find(({ best }) => best <= last * 1.01)?.at ?? null),
    best: last === undefined ? null : last / brain.rate,
    skips: brain.skips.length,
    tries: brain.tries,
    seconds: (performance.now() - begin) / 1000,
  };
}

function inProcess(level: string, seed: number, limit: number): Promise<Outcome> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'one', level, String(seed), String(limit)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (part) => (text += part));
    child.on('close', () => {
      try {
        resolve(JSON.parse(text));
      } catch (error) {
        reject(error);
      }
    });
  });
}

const show = (value: number | null, digits = 1): string => (value === null ? '-' : value.toFixed(digits)).padStart(7);

if (process.argv[2] === 'one') {
  const [, , , level = '', seed, limit] = process.argv;
  console.log(JSON.stringify(await searchOne(level, Number(seed), Number(limit))));
} else {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { seeds: { type: 'string', default: '5' }, ticks: { type: 'string', default: '30' } } });
  const levels = (positionals[0] ?? 'towers').split(',');
  const jobs = levels.flatMap((level) => Array.from({ length: Number(values.seeds) }, (_, index) => ({ level, seed: index + 1 })));
  const outcomes: Outcome[] = [];
  await Promise.all(Array.from({ length: PROCESSES }, async () => {
    for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) outcomes.push(await inProcess(job.level, job.seed, Number(values.ticks)));
  }));
  console.log('level          seed   found    near    best   skips   tries/s');
  for (const { level, seed, found, near, best, skips, tries, seconds } of outcomes.toSorted((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level) || a.seed - b.seed)) {
    console.log(`${level.padEnd(14)} ${String(seed).padStart(4)} ${show(found, 2)} ${show(near, 2)} ${show(best, 3)} ${show(skips, 0)}   ${show(tries / seconds, 0)}`);
  }
}
