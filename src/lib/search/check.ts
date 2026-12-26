import { Random } from '../../utils/random.js';
import { spotOf } from './areas.js';
import { pickInput } from './controls.js';
import { CHECK_TICKS } from './search.config.js';
import type { Controls, Game, InputOf } from './search.types.js';

/**
 * Plays the same controls twice from one saved moment. If the player ends up
 * somewhere else, `save` forgets something or the game is random, and no run
 * that the search finds would work again.
 */
export function checkGame<Saved, C extends Controls>(game: Game<Saved, C>, seed = 1): void {
  const start = game.save();
  const random = new Random(seed);
  const inputs: InputOf<C>[] = [];
  const first: string[] = [];
  let input = pickInput(game.controls, random);
  for (let tick = 0; tick < CHECK_TICKS && (game.failure?.() ?? null) === null; tick++) {
    if (tick % 6 === 0) input = pickInput(game.controls, random);
    inputs.push(input);
    game.step(input);
    first.push(spotOf(game.position()).join());
  }
  game.load(start);
  for (const [tick, held] of inputs.entries()) {
    game.step(held);
    const again = spotOf(game.position()).join();
    if (again === first[tick]) continue;
    game.load(start);
    throw new Error(
      `The game does not repeat itself. Tick ${tick + 1} after load() was at ${first[tick]} the first time and at ${again} the second time, with the same controls. Either save() leaves something out, load() does not bring it back, or step() uses the clock or random numbers.`,
    );
  }
  game.load(start);
}
