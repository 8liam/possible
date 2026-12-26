import { Random } from '../../utils/random.ts';
import { spotOf } from '../game/areas.ts';
import { Hands } from '../game/controls.ts';
import type { Controls, Problem, Up } from '../game/game.types.ts';
import type { Scale } from '../play/job.types.ts';
import { Planner } from '../play/plan.ts';
import { DEFAULTS, MEASURE } from './search.config.ts';

const UPS = { y: [1, 1], '-y': [1, -1], z: [2, 1] } as const satisfies Record<Up, readonly [axis: 0 | 1 | 2, sign: 1 | -1]>;

/** Plays at random for a moment, to see how fast things go here. */
export function measureGame<Saved, C extends Controls>({ game, level }: Problem<Saved, C>, seed: number, cell?: number): Scale {
  const { rate } = game;
  const [upAxis, upSign] = UPS[level?.up ?? 'y'];
  const random = new Random(seed);
  const hands = new Hands(game);
  const planner = new Planner(hands, random, [1, DEFAULTS.hold[1] * rate]);
  const { stride } = hands;
  const start = game.save();
  const speeds: number[] = [];
  let isFlat = true;
  for (let count = 0; count < MEASURE.tries; count++) {
    game.load(start);
    let before = spotOf(game.position());
    const [, , depth] = before;
    const plan: number[] = [];
    trying: for (let ticks = 0; ticks < MEASURE.seconds * rate;) {
      planner.addVaried(plan);
      const at = plan.length - stride;
      const next = hands.hold(plan, at);
      for (let held = Math.abs(plan[at] ?? 1); held > 0; held--) {
        game.step(next() ?? hands.read(plan, at + 1));
        ticks++;
        if ((game.failure?.() ?? null) !== null) break trying;
        const here = spotOf(game.position());
        if (here[2] !== depth) isFlat = false;
        const moved = here.map((value, axis) => (axis === upAxis ? 0 : value - (before[axis] ?? 0)));
        speeds.push(Math.hypot(...moved) * rate);
        before = here;
      }
    }
  }
  game.load(start);
  speeds.sort((a, b) => a - b);
  const speed = speeds[Math.floor(speeds.length * MEASURE.usual)] ?? 0;
  if (speed === 0) throw new Error('The player does not move, whatever the controls. Does step() use its input, and position() the player that step() moves?');
  return { speed, cell: cell ?? speed * MEASURE.cell, upAxis, upSign, isFlat };
}
