import { makePlatformer } from './platformer/platformer.ts';

/** Pits, spikes and one low roof. The way is a straight line, but every jump is close. */
export default () =>
  makePlatformer({
    name: 'Blocks',
    blocks: [
      { name: 'start', x: [-6, 12], top: 0, bottom: -2 },
      { name: 'floor', x: [15, 21], top: 0, bottom: -2 },
      { name: 'pillar 1', x: [21, 23], top: 2.2, bottom: -2 },
      { name: 'pillar 2', x: [27, 29], top: 3.6, bottom: -2 },
      { name: 'pillar 3', x: [33, 35], top: 5, bottom: -2 },
      { name: 'tunnel', x: [40, 52], top: 0, bottom: -2 },
      { name: 'roof', x: [46, 48], top: 9, bottom: 2.2 },
      { name: 'stone 1', x: [57.5, 59], top: 1, bottom: -2 },
      { name: 'stone 2', x: [64.2, 66], top: 2.5, bottom: -2 },
      { name: 'end', x: [71, 80], top: 0, bottom: -2 },
    ],
    spikes: [
      { x: [17, 18], top: 0.7, bottom: 0 },
      { x: [43.5, 45], top: 0.7, bottom: 0 },
      { x: [49, 50], top: 0.7, bottom: 0 },
    ],
    goal: 'end',
  });
