import { button, choice } from '../../src/index.js';
import type { Game, Problem } from '../../src/index.js';
import type { Box } from '../../src/watch.js';
import { BLOCKS, GOAL, PIT, SPIKES } from './blocks.level.js';

const RATE = 60;
const DT = 1 / RATE;
const RUN = 9;
const PUSH = { ground: 80, air: 40 } as const;
const GRAVITY = 42;
const JUMP = 14.5;
/** Letting go of jump early makes it lower. */
const CUT = 0.45;
const HALF = 0.4;
const TALL = 1.4;

interface Player {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  isOnGround: boolean;
  isHolding: boolean;
}

function isIn({ x, y }: Player, { min, max }: Box): boolean {
  return x + HALF > min[0] && x - HALF < max[0] && y + TALL > min[1] && y < max[1];
}

function approach(value: number, target: number, by: number): number {
  return value < target ? Math.min(target, value + by) : Math.max(target, value - by);
}

/** Run and jump over pits and spikes. The whole game is one small object, so saving it is a copy. */
export function makeBlocks(): Problem<Player, Controls> {
  let player: Player = { x: 0, y: 0, speedX: 0, speedY: 0, isOnGround: true, isHolding: false };
  const game: Game<Player, Controls> = {
    rate: RATE,
    controls: CONTROLS,
    save: () => ({ ...player }),
    load: (saved) => {
      player = { ...saved };
    },
    step: ({ move, jump }) => {
      player.speedX = approach(player.speedX, move * RUN, (player.isOnGround ? PUSH.ground : PUSH.air) * DT);
      if (jump && !player.isHolding && player.isOnGround) player.speedY = JUMP;
      if (!jump && player.isHolding && player.speedY > 0) player.speedY *= CUT;
      player.isHolding = jump;
      player.speedY -= GRAVITY * DT;

      player.x += player.speedX * DT;
      for (const block of BLOCKS) {
        if (!isIn(player, block)) continue;
        player.x = player.speedX > 0 ? block.min[0] - HALF : block.max[0] + HALF;
        player.speedX = 0;
      }
      player.y += player.speedY * DT;
      player.isOnGround = false;
      for (const block of BLOCKS) {
        if (!isIn(player, block)) continue;
        player.isOnGround = player.speedY <= 0;
        player.y = player.isOnGround ? block.max[1] : block.min[1] - TALL;
        player.speedY = 0;
      }
    },
    position: () => [player.x, player.y],
    // The same spot at another speed is another chance.
    details: () => [player.speedX / 4, player.speedY / 8],
    failure: () => {
      if (player.y < PIT) return 'fell into a pit';
      return SPIKES.some((spike) => isIn(player, spike)) ? 'hit a spike' : null;
    },
  };
  return { game, goal: { ...GOAL, when: () => player.isOnGround } };
}

const CONTROLS = { move: choice(-1, 0, 1), jump: button() };
type Controls = typeof CONTROLS;
