import { watch } from '../src/watch.js';
import type { Watching } from '../src/watch.js';
import '../src/lib/watch/watch.css';
import { BLOCKS, SPIKES } from './blocks/blocks.level.js';
import { makeBlocks } from './blocks/blocks.js';
import { COLORS, GAPS, JUMP_SEED, JUMP_TRIES, PLAYER } from './examples.config.js';
import './examples.css';
import { longJumpBoxes, makeLongJump } from './long-jump/long-jump.js';

interface Example {
  readonly id: string;
  readonly title: string;
  readonly start: (host: HTMLElement) => Watching;
}

const EXAMPLES: readonly Example[] = [
  {
    id: 'blocks',
    title: 'Pits and spikes',
    start: (host) =>
      watch(host, makeBlocks(), {
        title: 'Pits and spikes',
        boxes: [...BLOCKS, ...SPIKES.map((spike) => ({ ...spike, color: COLORS.spike }))],
        player: PLAYER.blocks,
      }),
  },
  ...GAPS.map((gap) => ({
    id: `jump-${gap}`,
    title: `${gap} unit jump`,
    start: (host: HTMLElement) =>
      watch(host, makeLongJump(gap), {
        title: `Counter-Strike jump over ${gap} units`,
        boxes: longJumpBoxes(gap),
        player: PLAYER.jump,
        search: { tries: JUMP_TRIES, seed: JUMP_SEED },
      }),
  })),
];

const nav = document.querySelector('nav');
const host = document.querySelector('main');
let watching: Watching | null = null;

/** The address says which example it is, so that it can be linked to. */
function show(): void {
  if (nav === null || host === null) return;
  const example = EXAMPLES.find(({ id }) => id === location.hash.slice(1)) ?? EXAMPLES[0];
  watching?.stop();
  watching = example?.start(host) ?? null;
  nav.replaceChildren(
    ...EXAMPLES.map(({ id, title }) => {
      const link = document.createElement('a');
      link.href = `#${id}`;
      link.textContent = title;
      if (id === example?.id) link.ariaCurrent = 'page';
      return link;
    }),
  );
  nav.querySelector('[aria-current]')?.scrollIntoView({ inline: 'center' });
}

window.addEventListener('hashchange', show);
show();
