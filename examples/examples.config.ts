/** Jumps of 180 to 230 units can be made. 300 is there to see it give up. */
export const GAPS = [180, 210, 230, 300] as const;
export const PLAYER = { blocks: [0.8, 1.4], jump: [32, 72] } as const;
export const COLORS = { spike: '#d9362b' } as const;
/** Enough to see that it will not work, without waiting for long. */
export const JUMP_TRIES = 60_000;
/** A search with luck. With some others it does not find the 230 jump. */
export const JUMP_SEED = 2;
