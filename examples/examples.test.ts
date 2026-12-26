import { describe, expect, it } from 'vitest';
import { replay, search } from '../src/index.ts';
import makeLongCourse from './long-course.ts';
import { makeLongJump } from './long-jump/long-jump.ts';

describe('examples', () => {
  it('gets to the end of the long course', () => {
    const { found, moves } = search(makeLongCourse(), { tries: 250_000 });
    expect(found).toBe(true);
    expect(replay(makeLongCourse(), moves)).toBe(true);
  });

  it.each([180, 210])('jumps over %i units', (gap) => {
    const { found, moves } = search(makeLongJump(gap), { tries: 30_000 });
    expect(found).toBe(true);
    expect(replay(makeLongJump(gap), moves)).toBe(true);
  });

  it('does not jump over 300 units', () => {
    expect(search(makeLongJump(300), { tries: 10_000 }).found).toBe(false);
  });
});
