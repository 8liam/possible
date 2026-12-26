/**
 * The search of version 0.1 against this one, on the same levels and the same
 * machine, each for the same number of seconds.
 *
 *   git worktree add ../possible-0.1 dbe01cd
 *   (cd ../possible-0.1 && npm install)
 *   node bench/compare.ts ../possible-0.1/dist/index.js --seconds 15 --seeds 5
 *
 * What it costs when only runs count that a person can play:
 *
 *   node bench/compare.ts --sides four,organic
 */
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Crew } from '../src/lib/crew/crew.ts';
import { loadGame } from '../src/lib/crew/load-game.ts';
import type { Control, Problem } from '../src/lib/game/game.types.ts';
import { Search } from '../src/lib/search/search.ts';
import type { Random } from '../src/utils/random.ts';
import { ALL_SIDES, DEFAULT_LEVELS, DEFAULT_SIDES, NEAR, OLD_DETAILS, SIDES } from './compare.config.ts';
import type { Side } from './compare.config.ts';

interface Step {
  readonly seconds: number;
  readonly tries: number;
  /** Seconds that the best run takes. */
  readonly best: number;
}

interface Outcome {
  readonly steps: readonly Step[];
  readonly tries: number;
}

interface Task {
  readonly level: string;
  readonly side: Side;
  readonly seed: number;
}

/** What this script needs of the old library. */
interface Old {
  readonly Search: new (problem: unknown, options: unknown) => {
    attempts(): Iterator<{ readonly number: number; readonly best: { readonly seconds: number } | null }>;
  };
}

const levelFile = (level: string): string => fileURLToPath(new URL(`../examples/${level}.ts`, import.meta.url));

/** The old controls gave and took values, the new ones numbers. */
function asOldControl(control: Control): unknown {
  return {
    pick: (random: Random) => control.pick(random),
    vary: (value: number, random: Random) => control.vary(value, random),
  };
}

function asOldProblem({ game, ...rest }: Problem, level: string): unknown {
  const controls = Object.entries(game.controls);
  return {
    ...rest,
    game: {
      rate: game.rate,
      controls: Object.fromEntries(controls.map(([name, control]) => [name, asOldControl(control)])),
      save: () => game.save(),
      load: (saved: unknown) => game.load(saved),
      step: (input: Record<string, number>) => game.step(Object.fromEntries(controls.map(([name, control]) => [name, control.read(input[name] ?? 0)]))),
      position: () => game.position(),
      failure: () => game.failure?.() ?? null,
      // The old examples told it the speed. The new search measures that itself.
      details: () => (OLD_DETAILS[level] ?? OLD_DETAILS['platformer'])?.(game.save()) ?? [],
    },
  };
}

async function playOld(file: string, { level, seed }: Task, seconds: number): Promise<Outcome> {
  // It is the library that was given on the command line.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const { Search: OldSearch } = (await import(pathToFileURL(resolve(file)).href)) as Old;
  const problem = asOldProblem(await loadGame(levelFile(level)), level);
  const begin = performance.now();
  const attempts = new OldSearch(problem, { seed, tries: Infinity, tune: Infinity }).attempts();
  const steps: Step[] = [];
  let tries = 0;
  for (;;) {
    const next = attempts.next();
    const at = (performance.now() - begin) / 1000;
    if (next.done === true || at > seconds) return { steps, tries };
    tries = next.value.number;
    if (next.value.best !== null) steps.push({ seconds: at, tries, best: next.value.best.seconds });
  }
}

async function playNew({ level, seed, side }: Task, seconds: number): Promise<Outcome> {
  const file = levelFile(level);
  const { workers, isOrganic } = SIDES[side];
  const problem = await loadGame(file);
  const begin = performance.now();
  const search = new Search(problem, { seed, organic: isOrganic });
  const crew = new Crew(search, file, workers);
  const steps: Step[] = [];
  const look = setInterval(() => {
    const ticks = search.best?.ticks;
    if (ticks === undefined || ticks / search.rate === steps.at(-1)?.best) return;
    steps.push({ seconds: (performance.now() - begin) / 1000, tries: search.history.at(-1)?.tries ?? search.tries, best: ticks / search.rate });
  }, 5);
  setTimeout(() => crew.stop(), seconds * 1000);
  await crew.ended;
  clearInterval(look);
  return { steps, tries: search.tries };
}

function inProcess(old: string | undefined, task: Task, seconds: number): Promise<Outcome> {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...(old === undefined ? [] : [old]), '--task', JSON.stringify(task), '--seconds', String(seconds)], { stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((done, fail) => {
    let text = '';
    child.stdout.on('data', (part: Buffer) => (text += part.toString()));
    child.on('close', (code) => {
      // It is this script that wrote it.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      if (code === 0) done(JSON.parse(text) as Outcome);
      else fail(new Error(`${task.level} ${task.side} ended with ${code}.`));
    });
  });
}

function middle(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? Infinity;
}

const show = (value: number, digits: number): string => (Number.isFinite(value) ? value.toLocaleString('en', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : 'none');

function rowOf(level: string, side: Side, outcomes: readonly Outcome[]): string {
  const first = outcomes.map(({ steps }) => steps[0]);
  const bests = outcomes.map(({ steps }) => steps.at(-1)?.best ?? Infinity);
  const near = outcomes.map(({ steps }) => steps.find(({ best }) => best <= (steps.at(-1)?.best ?? 0) * NEAR)?.seconds ?? Infinity);
  const cells = [
    level, SIDES[side].name, `${first.filter((step) => step !== undefined).length} of ${outcomes.length}`,
    show(middle(first.map((step) => step?.tries ?? Infinity)), 0), show(middle(first.map((step) => step?.seconds ?? Infinity)), 2),
    show(middle(near), 1), show(middle(bests), 2), show(Math.max(...bests), 2), show(middle(outcomes.map(({ tries }) => tries)), 0),
  ];
  return `| ${cells.join(' | ')} |`;
}

async function compare(old: string | undefined, levels: readonly string[], seeds: number, seconds: number, sides: readonly Side[]): Promise<void> {
  const tasks = Array.from({ length: seeds }, (_, index) => index + 1).flatMap((seed) => levels.flatMap((level) => sides.map((side): Task => ({ level, side, seed }))));
  const done = new Map<Task, Outcome>();
  const play = async (task: Task): Promise<void> => void done.set(task, await inProcess(old, task, seconds));
  // Those with one thread run side by side and the crew alone, so that all of them meet the same machine.
  for (const seed of new Set(tasks.map((task) => task.seed))) {
    for (const level of levels) {
      const now = tasks.filter((task) => task.seed === seed && task.level === level);
      await Promise.all(now.filter(({ side }) => SIDES[side].workers <= 1).map(play));
      for (const task of now.filter(({ side }) => SIDES[side].workers > 1)) await play(task);
    }
  }
  process.stdout.write('| Level | Search | Found | Tries to first run | Seconds to first run | Seconds to within 1% of its best | Best time | Worst seed | Tries |\n|---|---|---|---|---|---|---|---|---|\n');
  for (const level of levels) {
    for (const side of sides) {
      const outcomes = [...done].flatMap(([task, outcome]) => (task.level === level && task.side === side ? [outcome] : []));
      process.stdout.write(`${rowOf(level, side, outcomes)}\n`);
    }
  }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    seconds: { type: 'string', default: '15' }, seeds: { type: 'string', default: '5' }, task: { type: 'string' },
    levels: { type: 'string', default: DEFAULT_LEVELS }, sides: { type: 'string', default: DEFAULT_SIDES },
  },
});
const [old] = positionals;
const seconds = Number(values.seconds);
if (values.task === undefined) {
  const wanted = values.sides.split(',');
  await compare(old, values.levels.split(','), Number(values.seeds), seconds, ALL_SIDES.filter((side) => wanted.includes(side)));
} else {
  // It is this script that wrote it.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const task = JSON.parse(values.task) as Task;
  if (task.side === 'old' && old === undefined) throw new Error('Say where the old library is.');
  const outcome = task.side === 'old' && old !== undefined ? await playOld(old, task, seconds) : await playNew(task, seconds);
  // The old search leaves nothing open, and the threads are gone.
  process.stdout.write(JSON.stringify(outcome));
}
