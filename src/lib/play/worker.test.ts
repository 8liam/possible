import { describe, expect, it } from 'vitest';
import { makeSurf } from '../../../examples/surf/surf.ts';
import { choice, skill } from '../game/controls.ts';
import type { Problem } from '../game/game.types.ts';
import { Search } from '../search/search.ts';
import type { Job, TuneJob } from './job.types.ts';
import { ticksOf } from './plan.ts';
import type { Plan } from './plan.ts';
import { Worker } from './worker.ts';

const GOAL_AT = 60;

/** A straight line. The dash is only possible on every other stretch of it, so it is often over at once. */
function makeLine() {
  let x = 0;
  const controls = { move: choice(0, 1) };
  const dash = skill({ by: choice(1, 2) }, ({ by }): { move: 0 | 1 } | null => (Math.floor(x / 10) % 2 === 0 ? { move: by === 1 ? 1 : 0 } : null));
  return {
    name: 'line',
    game: { rate: 60, controls, skills: { dash }, save: () => x, load: (saved: number) => void (x = saved), step: ({ move }: { move: 0 | 1 }) => void (x += move), position: () => [x, 0] as const },
    goal: { min: [GOAL_AT, -1], max: [GOAL_AT + 5, 1] },
  } satisfies Problem<number, typeof controls>;
}

/** Asks for 16 ticks of a dash at 10, where it can not be done. */
const REFUSED: Plan = [10, 1, 0, 0, 16, 0, 1, 0, 5, 1, 0, 0, 45, 1, 0, 0];
/** Changes begin here, so the refused dash is behind them. */
const AFTER_REFUSED = 12;

describe('Worker', () => {
  it('hands on plans that lead to where they say, also behind a skill that could not be done', () => {
    const problem = makeLine();
    const search = new Search(problem, { cell: 1 });
    const worker = new Worker(problem, search.setup);
    const { hands } = search;
    const { id, at, tick, passed, last, lastTick, saved } = search.root;
    const start = { id, saved, lead: [], at, tick, passed, last: last.name, lastPassed: last.passed, lastTick };
    const path = Array.from({ length: GOAL_AT + 1 }, (_, x) => [x, 0, 0]).flat();
    let seen = 0;
    for (let seed = 1; seed <= 50; seed++) {
      const job: TuneJob = {
        number: seed, seed, kind: 'tune', start, plan: REFUSED, budget: 2000, longest: 0, best: Infinity, topSpeed: 1000, mechanics: [],
        from: AFTER_REFUSED, to: GOAL_AT, back: 30, plays: 0, score: null, guide: { path, within: Infinity, after: 0, ahead: 0 },
      };
      for (const arrival of worker.run(job).arrivals) {
        seen++;
        expect(ticksOf(arrival.plan, hands.stride)).toBe(arrival.tick);
        problem.game.load(0);
        for (let move = 0; move < arrival.plan.length; move += hands.stride) {
          const next = hands.hold(arrival.plan, move);
          for (let held = Math.abs(arrival.plan[move] ?? 0); held > 0; held--) {
            const input = next();
            if (input === null) break;
            problem.game.step(input);
          }
        }
        expect(problem.game.position()[0]).toBe(arrival.at[0]);
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it.each([1, 2])('gets back to every moment in a game with skills, with seed %i', (seed) => {
    const problem = makeSurf();
    const search = new Search(problem, { seed });
    const worker = new Worker(problem, search.setup);
    for (let jobs = 0; jobs < 400; jobs++) {
      const job: Job = search.nextJob();
      search.apply(worker.run(job));
    }
    expect(search.best).not.toBeNull();
    expect(search.strays).toBe(0);
  });
});
