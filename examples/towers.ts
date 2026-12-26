import { makePlatformer } from './platformer/platformer.ts';

/**
 * The tower is too high to jump on from the floor, so the way goes back over
 * three crates and a bridge. A clean jump from the first crate gets there too.
 */
export default () =>
  makePlatformer({
    name: 'Towers',
    blocks: [
      { name: 'floor', x: [-4, 24], top: 0, bottom: -2 },
      { name: 'crate 1', x: [14, 16], top: 2.2, bottom: 0 },
      { name: 'crate 2', x: [8, 10], top: 4.4, bottom: 3.6 },
      { name: 'crate 3', x: [2, 4], top: 6.6, bottom: 5.8 },
      { name: 'bridge', x: [8, 18], top: 8.6, bottom: 8 },
      { name: 'tower 1', x: [20.2, 24], top: 4.5, bottom: 0 },
      { name: 'step 1', x: [28, 30], top: 2, bottom: -2 },
      { name: 'step 2', x: [31.5, 33], top: -2, bottom: -4 },
      { name: 'step 3', x: [35.5, 37], top: -0.4, bottom: -4 },
      { name: 'tower 2', x: [40, 44], top: 1.6, bottom: -4 },
      { name: 'end', x: [48, 56], top: 0, bottom: -2 },
    ],
    goal: 'end',
  });
