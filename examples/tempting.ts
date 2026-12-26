import { makePlatformer } from './platformer/platformer.ts';

/** The gap in the middle looks like it can be jumped. It is a little too wide, so the way is down and up again. */
export default () =>
  makePlatformer({
    name: 'Tempting',
    blocks: [
      { name: 'cliff', x: [-4, 14], top: 0, bottom: -1 },
      { name: 'ledge 1', x: [10, 16], top: -5, bottom: -6 },
      { name: 'ledge 2', x: [4, 7], top: -9, bottom: -10 },
      { name: 'cellar', x: [9, 26], top: -12, bottom: -13 },
      { name: 'stair 1', x: [27.5, 29.5], top: -10, bottom: -13 },
      { name: 'stair 2', x: [31.5, 33.5], top: -8, bottom: -13 },
      { name: 'stair 3', x: [27, 29], top: -5.8, bottom: -6.6 },
      { name: 'stair 4', x: [31.5, 33.5], top: -3.6, bottom: -4.4 },
      { name: 'stair 5', x: [35.5, 37], top: -1.8, bottom: -2.6 },
      { name: 'far cliff', x: [21.9, 25.5], top: 0, bottom: -1 },
      { name: 'end', x: [39, 46], top: 0, bottom: -1 },
    ],
    goal: 'end',
  });
