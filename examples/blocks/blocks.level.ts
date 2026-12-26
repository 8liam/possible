import type { Box } from '../../src/watch.js';

/** Floors and walls. Anything between them is a pit. */
export const BLOCKS: readonly Box[] = [
  { min: [-6, -2, -2], max: [12, 0, 2] },
  { min: [15, -2, -2], max: [21, 0, 2] },
  { min: [21, -2, -2], max: [23, 2.2, 2] },
  { min: [27, -2, -2], max: [29, 3.6, 2] },
  { min: [33, -2, -2], max: [35, 5, 2] },
  { min: [40, -2, -2], max: [52, 0, 2] },
  { min: [46, 2.2, -2], max: [48, 9, 2] },
  { min: [57.5, -2, -2], max: [59, 1, 2] },
  { min: [64.2, -2, -2], max: [66, 2.5, 2] },
  { min: [71, -2, -2], max: [80, 0, 2] },
];
export const SPIKES: readonly Box[] = [
  { min: [17, 0, -1], max: [18, 0.7, 1] },
  { min: [43.5, 0, -1], max: [45, 0.7, 1] },
  { min: [49, 0, -1], max: [50, 0.7, 1] },
];
export const GOAL = { min: [76, 0, -2], max: [79, 4, 2] } as const;
export const PIT = -6;
