import { describe, expect, it } from 'vitest';
import { replay, search } from '../src/index.ts';
import makeLongCourse from './long-course.ts';
import { makeLongJump } from './long-jump/long-jump.ts';
import { makeSurf } from './surf/surf.ts';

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

  it('surfs with the skills of the game, and gives plain controls for it', () => {
    // One seed is luck: it plays out differently on another machine, and about one in eight does
    // not get there in this many tries.
    let run = search(makeSurf(), { tries: 120_000, seed: 1 });
    for (let seed = 2; !run.found && seed <= 4; seed++) {
      run = search(makeSurf(), { tries: 120_000, seed });
    }
    expect(run.found).toBe(true);
    // Whoever plays the run again does not need the skills.
    expect(replay(makeSurf(false), run.moves)).toBe(true);
  });

  it('does not get down the ramps without them in the same number of tries', () => {
    expect(search(makeSurf(false), { tries: 120_000, seed: 2 }).found).toBe(false);
  });
});
