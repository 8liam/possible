import type { Controls, InputOf, Problem } from '../game/game.types.ts';
import { Inquiry } from '../person/inquiry.ts';
import { inputsOf } from '../person/person.ts';
import type { Move } from '../play/move.types.ts';
import { Worker } from '../play/worker.ts';
import { DEFAULTS } from './search.config.ts';
import { Search } from './search.ts';
import type { SearchOptions } from './search.ts';

export interface Result<Input = unknown> {
  readonly found: boolean;
  /** What the game gets, to play the run again with `replay`. */
  readonly moves: readonly Move<Input>[];
  readonly seconds: number;
  /** x, y and z after each tick, one after the other. The first three are the start. */
  readonly path: readonly number[];
  readonly tries: number;
  /** With `organic`: why only a run that no person could play was found, or null. */
  readonly verdict: string | null;
}

/** Searches in this thread until it played so many tries. For tests and small games. */
export function search<C extends Controls>(problem: Problem<unknown, C>, options: SearchOptions & { readonly tries?: number } = {}): Result<InputOf<C>> {
  const { tries = DEFAULTS.tries, ...rest } = options;
  const start = problem.game.save();
  const work = (brain: Search<C>, isOver: () => boolean): void => {
    const worker = new Worker(problem, brain.setup);
    while (!isOver()) brain.apply(worker.run(brain.nextJob()));
    problem.game.load(start);
  };
  const brain = new Search(problem, rest);
  work(brain, () => brain.tries >= tries);
  const result = resultOf(brain);
  if (brain.person === null || result.found) return result;
  const inquiry = new Inquiry(problem, rest, brain);
  for (let { current } = inquiry; current !== null; { current } = inquiry) {
    const asked = current;
    work(asked, () => inquiry.isStageOver || asked.tries >= tries);
    inquiry.advance();
  }
  // It may have found a run that breaks no limit after all.
  work(brain, () => !brain.isRecalling);
  return { ...resultOf(brain), verdict: inquiry.verdict };
}

export function resultOf<C extends Controls>({ best, controls, hands, rate, tries, person }: Search<C>): Result<InputOf<C>> {
  return {
    found: best !== null,
    moves: best === null ? [] : inputsOf(controls, hands, rate, best.plan, person),
    seconds: best === null ? Infinity : best.ticks / rate,
    path: best?.path ?? [],
    tries,
    verdict: null,
  };
}
