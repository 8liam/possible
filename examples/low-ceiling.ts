import { makePlatformer } from './platformer/platformer.ts';

/**
 * Spikes on the floor and under the ceiling. Only the smallest hop fits, from a
 * tap on jump of one or two ticks. A finger is not that quick, so this level is
 * possible, but not with `--organic`.
 */
export default () =>
  makePlatformer({
    name: 'Low ceiling',
    blocks: [
      { name: 'start', x: [-4, 8], top: 0 },
      { name: 'corridor', x: [8, 16], top: 0 },
      { name: 'end', x: [16, 24], top: 0 },
    ],
    spikes: [
      { x: [11.8, 12.2], top: 0.4, bottom: 0 },
      { x: [8, 16], top: 3.4, bottom: 2.35 },
    ],
    goal: 'end',
  });
