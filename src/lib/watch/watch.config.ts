import type { Ending, Idea } from '../search/search.types.js';
import type { Layer, Pace } from './watch.types.js';

/** How many tries are made each frame, and which of them are shown. */
export const PACES = {
  one: { title: 'Single', most: 40, milliseconds: 12, wait: 0 },
  slow: { title: 'Slow', most: 2, milliseconds: 8, wait: 0.07 },
  fast: { title: 'Fast', most: 2000, milliseconds: 10, wait: 0 },
  best: { title: 'Best run', most: 0, milliseconds: 0, wait: 0 },
} as const satisfies Readonly<Record<Pace, unknown>>;

/** Tries drawn in one frame. More than this is only a blur. */
export const MOST_DRAWN = 24;

export const TEXT = {
  looking: 'Looking for a way',
  tuning: 'Possible. Now making it faster',
  done: 'Possible',
  notFound: 'Not found',
  notFoundNote: 'This run came closest. That is no proof that it cannot be done: more tries or a point to go through may help.',
  closest: 'Closest to the goal',
  seconds: 'Best run',
  oneNote: '1 in 40 shown',
  save: 'Save data',
  help: 'Drag to look around, double-click to follow again.',
} as const;

export const IDEAS: Readonly<Record<Idea, string>> = {
  'made up': 'New idea',
  repeated: 'Old trick',
  'near miss': 'Near miss, changed',
  tuned: 'Best run, changed',
};
export const ENDINGS: Readonly<Record<Ending, string>> = {
  reached: 'got there',
  further: 'found a new place',
  nothing: 'nothing new',
  failed: 'failed',
};
export const NOT_FASTER = 'not faster';
export const THEN = 'new place, then';

export const COLORS = {
  failed: [0.83, 0.16, 0.13],
  nothing: [0.45, 0.5, 0.58],
  further: [0.08, 0.34, 0.81],
  best: [0.05, 0.1, 0.18],
  /** Places are light where the player gets early, and dark where it takes long. */
  early: [0.55, 0.75, 0.98],
  late: [0.04, 0.2, 0.5],
} as const satisfies Readonly<Record<string, readonly [number, number, number]>>;

/** The legend, which also switches the layers. */
export const LAYERS: readonly { readonly id: Layer; readonly title: string; readonly color: keyof typeof COLORS; readonly isOn: boolean }[] = [
  { id: 'failed', title: 'Failed', color: 'failed', isOn: true },
  { id: 'further', title: 'New ground', color: 'further', isOn: true },
  { id: 'best', title: 'Best run', color: 'best', isOn: true },
  { id: 'places', title: 'All places reached', color: 'early', isOn: false },
  { id: 'ends', title: 'All failures', color: 'failed', isOn: false },
];

export const LINES = {
  most: 40_000,
  width: 2,
  bestWidth: 5,
  dot: 8,
  /** Seconds that a try takes to appear, and then to fade. */
  grow: 0.4,
  life: 2.4,
  alpha: { failed: 0.5, further: 0.75, nothing: 0.25, best: 0.85 },
} as const;

export const POINTS = { most: 60_000, size: 5 } as const;

export const SCENE = {
  background: '#e6e8eb',
  box: '#f7f7f7',
  edge: '#8b919a',
  goal: '#1f9d61',
  through: '#e0a100',
  player: '#12407f',
  /** Parts of the way from the start to the goal. */
  playerWidth: 0.012,
  playerHeight: 0.024,
} as const;

export const CAMERA = {
  fov: 55,
  /** Part of the way to where it should be that is left after a second. */
  ease: 0.25,
  easeChase: 0.05,
  /** Distances are parts of the way from the start to the goal. */
  nearest: 0.35,
  farthest: 1.4,
  chase: 0.8,
  chaseFlat: 0.55,
  up: 0.5,
  back: 0.85,
  aside: 0.35,
  /** Pixels that the board covers on the left. On screens narrower than `wideFrom` it covers a part at the bottom. */
  board: 368,
  boardBelow: 0.48,
  wideFrom: 760,
} as const;

/** Seconds that the end of a single try stays on screen. */
export const HOLD = 0.6;
export const FEED_LENGTH = 5;
export const FEED_EVERY = 0.15;
export const CHART = { width: 320, height: 64, pad: 4, most: 400 } as const;
