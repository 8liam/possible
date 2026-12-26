import { Random } from '../../utils/random.ts';
import { spotOf } from './areas.ts';
import { Planner } from '../play/plan.ts';
import { Hands } from './controls.ts';
import type { Controls, Game } from './game.types.ts';

/** Ticks that controls are held while a game is checked. */
const HELD = 6;

/**
 * Plays the same controls twice from one saved moment, the second time from a
 * copy like the one that other threads get. If the player ends up somewhere
 * else, `save` forgets something or the game is random, and no run that the
 * search finds would work again.
 */
export function checkGame<Saved, C extends Controls>(game: Game<Saved, C>, seed: number, ticks: number): void {
  const start = game.save();
  const copy = copyOf(start);
  const random = new Random(seed);
  const hands = new Hands(game);
  const planner = new Planner(hands, random, [1, 1]);
  const moves: number[][] = [];
  const first: string[] = [];
  const step = (held: readonly number[]): void => {
    // Where a skill can not be done, the bare controls are at rest.
    game.step(hands.hold(held, 0)() ?? hands.read(held, 1));
  };
  for (let tick = 0; tick < ticks && (game.failure?.() ?? null) === null; tick++) {
    const isNew = tick % HELD === 0 || moves.length === 0;
    const held: number[] = isNew ? [] : (moves.at(-1) ?? []);
    if (isNew) planner.addFresh(held);
    moves.push(held);
    step(held);
    first.push(spotOf(game.position()).join());
  }
  game.load(copy);
  for (const [tick, held] of moves.entries()) {
    step(held);
    const again = spotOf(game.position()).join();
    if (again === first[tick]) continue;
    game.load(start);
    throw new Error(
      `The game does not repeat itself. Tick ${tick + 1} after load() was at ${first[tick]} the first time and at ${again} the second time, with the same controls. Either save() leaves something out, load() does not bring it back, or step() uses the clock or random numbers.`,
    );
  }
  game.load(start);
}

function copyOf<T>(saved: T): T {
  try {
    return structuredClone(saved);
  } catch (error) {
    throw new Error(`save() must return plain data, because it is sent to other threads. ${String(error)}`, { cause: error });
  }
}
