import { describe, expect, it } from 'vitest';
import { replay, search } from '../src/index.js';
import { makeBlocks } from './blocks/blocks.js';
import { JUMP_SEED, JUMP_TRIES } from './examples.config.js';
import { makeLongJump } from './long-jump/long-jump.js';

describe('examples', () => {
  it('gets over the pits and spikes', () => {
    const { found, run } = search(makeBlocks());
    expect(found).toBe(true);
    expect(replay(makeBlocks(), run)).toBe(true);
  });

  it.each([180, 210, 230])('jumps over %i units', (gap) => {
    const { found, run } = search(makeLongJump(gap), { tries: JUMP_TRIES, seed: JUMP_SEED });
    expect(found).toBe(true);
    expect(replay(makeLongJump(gap), run)).toBe(true);
  });

  it('does not jump over 300 units', () => {
    expect(search(makeLongJump(300), { tries: 5000, seed: JUMP_SEED }).found).toBe(false);
  });
});
