import { Random } from '../../utils/random.ts';
import { spotOf } from './areas.ts';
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
  const hands = new Hands(game.controls);
  const moves: number[][] = [];
  const first: string[] = [];
  for (let tick = 0; tick < ticks && (game.failure?.() ?? null) === null; tick++) {
    const held = tick % HELD === 0 ? hands.list.map((control) => control.pick(random)) : (moves.at(-1) ?? []);
    moves.push(held);
    game.step(hands.read(held, 0));
    first.push(spotOf(game.position()).join());
  }
  game.load(copy);
  for (const [tick, held] of moves.entries()) {
    game.step(hands.read(held, 0));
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
