import { button, choice } from '../../src/index.ts';
import type { Game, Level, LevelBox, Problem } from '../../src/index.ts';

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
/** How far under the lowest block a player is lost. */
const PIT = 5;
const NUDGE = { x: 0.02, speed: 0.05 } as const;

export interface Block {
  readonly name: string;
  /** Left and right end. */
  readonly x: readonly [number, number];
  readonly top: number;
  readonly bottom?: number;
}

export interface PlatformLevel {
  readonly name: string;
  readonly blocks: readonly Block[];
  readonly spikes?: readonly Pick<Block, 'x' | 'top' | 'bottom'>[];
  /** The block to stand on in the end. */
  readonly goal: string;
  readonly start?: readonly [x: number, y: number];
}

interface Player {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  /** The block underfoot, or -1 in the air. */
  ground: number;
  isHolding: boolean;
}

type Box = LevelBox & { readonly min: readonly [number, number]; readonly max: readonly [number, number] };

function boxOf({ x, top, bottom = top - 1 }: Pick<Block, 'x' | 'top' | 'bottom'>, kind: 'solid' | 'danger'): Box {
  return { min: [x[0], bottom], max: [x[1], top], kind };
}

function isIn({ x, y }: Player, { min, max }: Box): boolean {
  return x + HALF > min[0] && x - HALF < max[0] && y + TALL > min[1] && y < max[1];
}

function approach(value: number, target: number, by: number): number {
  return value < target ? Math.min(target, value + by) : Math.max(target, value - by);
}

const CONTROLS = { move: choice('left', 'none', 'right'), jump: button() };
type Controls = typeof CONTROLS;
const WAY = { left: -1, none: 0, right: 1 } as const;

/** Run and jump. The whole game is one small object, so saving it is a copy. */
export function makePlatformer({ name, blocks, spikes = [], goal, start = [0, 0] }: PlatformLevel): Problem<Player, Controls> {
  const solids = blocks.map((block) => boxOf(block, 'solid'));
  const dangers = spikes.map((spike) => boxOf(spike, 'danger'));
  const pit = Math.min(...solids.map(({ min }) => min[1])) - PIT;
  const goalAt = blocks.findIndex((block) => block.name === goal);
  const end = solids[goalAt];
  if (end === undefined) throw new Error(`No block is called ${goal}.`);
  let player: Player = { x: start[0], y: start[1], speedX: 0, speedY: 0, ground: 0, isHolding: false };

  const game: Game<Player, Controls> = {
    rate: RATE,
    controls: CONTROLS,
    save: () => ({ ...player }),
    load: (saved) => {
      player = { ...saved };
    },
    step: ({ move, jump }) => {
      const isOnGround = player.ground >= 0;
      player.speedX = approach(player.speedX, WAY[move] * RUN, (isOnGround ? PUSH.ground : PUSH.air) * DT);
      if (jump && !player.isHolding && isOnGround) player.speedY = JUMP;
      if (!jump && player.isHolding && player.speedY > 0) player.speedY *= CUT;
      player.isHolding = jump;
      player.speedY -= GRAVITY * DT;

      player.x += player.speedX * DT;
      for (const box of solids) {
        if (!isIn(player, box)) continue;
        player.x = player.speedX > 0 ? box.min[0] - HALF : box.max[0] + HALF;
        player.speedX = 0;
      }
      player.y += player.speedY * DT;
      player.ground = -1;
      for (let index = 0; index < solids.length; index++) {
        const box = solids[index];
        if (box === undefined || !isIn(player, box)) continue;
        if (player.speedY <= 0) player.ground = index;
        player.y = player.speedY <= 0 ? box.max[1] : box.min[1] - TALL;
        player.speedY = 0;
      }
    },
    position: () => [player.x, player.y],
    touching: () => blocks[player.ground]?.name ?? null,
    failure: () => {
      if (player.y < pit) return 'fell into a pit';
      return dangers.some((spike) => isIn(player, spike)) ? 'hit a spike' : null;
    },
    nudge: (random) => {
      player.x += random.normal(NUDGE.x);
      player.speedX += random.normal(NUDGE.speed);
    },
  };
  const level: Level = { boxes: [...solids, ...dangers] };
  return {
    name,
    game,
    goal: { min: [end.min[0], end.max[1]], max: [end.max[0], end.max[1] + TALL], when: () => player.ground === goalAt },
    level,
  };
}
