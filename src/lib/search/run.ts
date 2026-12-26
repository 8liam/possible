import { Route, spotOf } from '../game/areas.ts';
import { Hands } from '../game/controls.ts';
import type { Controls, InputOf, Problem } from '../game/game.types.ts';
import { Worker } from '../play/worker.ts';
import { DEFAULTS } from './search.config.ts';
import { Search } from './search.ts';
import type { SearchOptions } from './search.ts';

/** Controls held for a number of ticks. */
export interface Move<Input = unknown> {
  readonly input: Input;
  readonly ticks: number;
}

export interface Result<Input = unknown> {
  readonly found: boolean;
  readonly moves: readonly Move<Input>[];
  readonly seconds: number;
  /** x, y and z after each tick, one after the other. The first three are the start. */
  readonly path: readonly number[];
  readonly tries: number;
}

/** What a run in numbers means in this game. */
export function movesOf<C extends Controls>(hands: Hands<C>, plan: readonly number[]): Move<InputOf<C>>[] {
  const moves: Move<InputOf<C>>[] = [];
  for (let at = 0; at < plan.length; at += hands.list.length + 1) moves.push({ ticks: plan[at] ?? 0, input: hands.read(plan, at + 1) });
  return moves;
}

/** Searches in this thread until it played so many tries. For tests and small games. */
export function search<Saved, C extends Controls>(problem: Problem<Saved, C>, options: SearchOptions & { readonly tries?: number } = {}): Result<InputOf<C>> {
  const start = problem.game.save();
  const brain = new Search(problem, options);
  const worker = new Worker(problem, brain.setup);
  while (brain.tries < (options.tries ?? DEFAULTS.tries)) brain.apply(worker.run(brain.nextJob()));
  problem.game.load(start);
  return resultOf(brain);
}

export function resultOf<Saved, C extends Controls>({ best, hands, rate, tries }: Search<Saved, C>): Result<InputOf<C>> {
  return {
    found: best !== null,
    moves: best === null ? [] : movesOf(hands, best.plan),
    seconds: best === null ? Infinity : best.ticks / rate,
    path: best?.path ?? [],
    tries,
  };
}

/** Plays a run from where the game is now. True when it gets to the goal by the rules. */
export function replay<Saved, C extends Controls>(problem: Problem<Saved, C>, moves: readonly Move<InputOf<C>>[]): boolean {
  const { game } = problem;
  const route = new Route(problem);
  let passed = 0;
  for (const { input, ticks } of moves) {
    for (let held = 0; held < ticks; held++) {
      game.step(input);
      if ((game.failure?.() ?? null) !== null) return false;
      passed = route.pass(passed, spotOf(game.position()));
      if (route.isDone(passed)) return true;
    }
  }
  return false;
}
