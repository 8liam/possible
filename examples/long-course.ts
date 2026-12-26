import { makePlatformer } from './platformer/platformer.ts';
import type { Block, PlatformLevel } from './platformer/platformer.ts';

/** Moves a part of the course to where the part before it ends. */
function at(x: number, y: number, part: string, blocks: readonly Block[]): Block[] {
  return blocks.map((block) => ({
    name: `${part} ${block.name}`,
    x: [block.x[0] + x, block.x[1] + x],
    top: block.top + y,
    bottom: (block.bottom ?? block.top - 1) + y,
  }));
}

/** Stairs that go back over themselves. From the second one a full jump gets to the deck. */
const STAIRS: readonly Block[] = [
  { name: 'floor', x: [0, 14], top: 0 },
  { name: 'crate', x: [10, 12], top: 2, bottom: 0 },
  { name: 'shelf 1', x: [5, 7], top: 4 },
  { name: 'shelf 2', x: [0, 2], top: 6 },
  { name: 'shelf 3', x: [5, 9], top: 8, bottom: 7.4 },
  { name: 'deck', x: [16.2, 22], top: 4.2 },
];

/** A dip with stones in it. Who runs fast enough leaves out every second one. */
const STONES: readonly Block[] = [
  { name: 'stone 1', x: [3, 4.5], top: -1 },
  { name: 'stone 2', x: [6.5, 7.5], top: -3 },
  { name: 'stone 3', x: [9.6, 11], top: -1.6 },
  { name: 'stone 4', x: [13, 14], top: -3.4 },
  { name: 'stone 5', x: [16.2, 17.6], top: -1.2 },
  { name: 'bank', x: [21, 27], top: 0 },
];

/** Down into a shaft and up on the other side. The gap above is too wide by a little. */
const SHAFT: readonly Block[] = [
  { name: 'brink', x: [3, 10], top: 0 },
  { name: 'ledge', x: [8, 12.5], top: -5 },
  { name: 'bottom', x: [5, 21], top: -9 },
  { name: 'step 1', x: [18, 20], top: -7, bottom: -9 },
  { name: 'step 2', x: [13.6, 15.4], top: -4.8 },
  { name: 'step 3', x: [18.6, 20.4], top: -2.6 },
  { name: 'far brink', x: [23, 30], top: -0.8 },
];

const SPIKES: PlatformLevel['spikes'] = [
  { x: [54.5, 55.5], top: 4.9, bottom: 4.2 },
  { x: [122, 123], top: 4.1, bottom: 3.4 },
];

/** Six parts in a row, with a few skips and two gaps that only look like one. */
export default () => {
  const blocks = [
    { name: 'start', x: [-4, 4], top: 0 } as const,
    ...at(4, 0, 'A', STAIRS),
    ...at(26, 4.2, 'B', STONES),
    ...at(53, 4.2, 'C', SHAFT),
    ...at(83, 3.4, 'D', STAIRS),
    ...at(105, 7.6, 'E', SHAFT),
    ...at(135, 6.8, 'F', STONES),
    { name: 'end', x: [166, 174], top: 6 } as const,
  ];
  return makePlatformer({ name: 'Long course', blocks, spikes: SPIKES, goal: 'end' });
};
