import { DEFAULT_SETTINGS, PlayerController, World, brushFromAABB, vec3 } from '@unsurf/cs-movement';
import { button, choice, mouse } from '../../src/index.ts';
import type { Game, LevelBox, Problem } from '../../src/index.ts';
import { loadPlayer, savePlayer } from './player-state.ts';
import type { PlayerState } from './player-state.ts';

const RATE = 64;
const RUN_UP = 320;
const HALF_WIDTH = 96;
const LANDING = 192;
const PIT = -72;
const NUDGE = { side: 0.5, turn: 0.2 } as const;

const CONTROLS = { forward: button(), strafe: choice('left', 'none', 'right'), turn: mouse({ most: 4, degrees: 1, count: 0.044 }), jump: button() };
type Controls = typeof CONTROLS;

/** One Counter-Strike jump over a gap, with the keys and the mouse a player has. */
export function makeLongJump(gap: number): Problem<PlayerState, Controls> {
  const boxes = [
    { min: [-HALF_WIDTH, -32, 0], max: [HALF_WIDTH, 0, RUN_UP] },
    { min: [-HALF_WIDTH, -32, -gap - LANDING], max: [HALF_WIDTH, 0, -gap] },
  ] as const satisfies readonly LevelBox[];
  const world = new World();
  world.solids.push(...boxes.map(({ min, max }) => brushFromAABB(vec3(...min), vec3(...max))));
  const settings = structuredClone(DEFAULT_SETTINGS);
  settings.airAccelerate = 100;
  const player = new PlayerController(world, settings, vec3(0, 1, RUN_UP - 32));
  for (let tick = 0; tick < RATE / 4; tick++) player.tick(1 / RATE);

  const game: Game<PlayerState, Controls> = {
    rate: RATE,
    controls: CONTROLS,
    save: () => savePlayer(player),
    load: (saved) => loadPlayer(player, saved),
    step: ({ forward, strafe, turn, jump }) => {
      player.input.forward = forward;
      player.input.left = strafe === 'left';
      player.input.right = strafe === 'right';
      player.input.jump = jump;
      player.yaw += turn;
      player.tick(1 / RATE);
    },
    position: () => [player.origin.x, player.origin.y, player.origin.z],
    touching: () => (player.onGround ? (player.origin.z > -gap / 2 ? 'run-up' : 'landing') : null),
    failure: () => (player.origin.y < PIT ? 'fell' : null),
    nudge: (random) => {
      player.origin.x += random.normal(NUDGE.side);
      player.yaw += random.normal(NUDGE.turn);
    },
  };
  return {
    name: `Long jump of ${gap} units`,
    game,
    goal: { min: [-HALF_WIDTH, 0, -gap - LANDING], max: [HALF_WIDTH, 8, -gap + 16], when: () => player.onGround },
    level: { boxes },
  };
}
