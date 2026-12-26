import type { Move } from '../play/move.types.ts';
import { Route, spotOf } from './areas.ts';
import type { Controls, InputOf, Problem } from './game.types.ts';

/** Plays a run from where the game is now. True when it gets to the goal by the rules. */
export function replay<C extends Controls>(problem: Problem<unknown, C>, moves: readonly Move<InputOf<C>>[]): boolean {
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
