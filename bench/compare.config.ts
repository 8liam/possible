import type { PlayerState } from '../examples/long-jump/player-state.ts';

/** Threads of each side. 0 is the old search, which plays in the thread it is called from. */
export const SIDES = {
  old: { name: '0.1', workers: 0 },
  one: { name: '0.2, 1 worker', workers: 1 },
  four: { name: '0.2, 4 workers', workers: 4 },
} as const;
export type Side = keyof typeof SIDES;

export const DEFAULT_LEVELS = 'blocks,towers,tempting,long-course,long-jump';
/** A run this many times as slow as the last best one is close to it. */
export const NEAR = 1.01;

interface PlatformPlayer {
  readonly speedX: number;
  readonly speedY: number;
}


/** What the old examples gave as details, with the same scales. */
export const OLD_DETAILS: Readonly<Record<string, (saved: unknown) => readonly number[]>> = {
  platformer: (saved) => {
    // The platformer wrote it.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const { speedX, speedY } = saved as PlatformPlayer;
    return [speedX / 4, speedY / 8];
  },
  'long-jump': (saved) => {
    // The jump wrote it.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const [, velocity = [0, 0, 0]] = (saved as PlayerState).vectors;
    return [velocity[0] / 100, velocity[2] / 25];
  },
};
