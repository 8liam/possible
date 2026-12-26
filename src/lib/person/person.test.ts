import { describe, expect, it } from 'vitest';
import makeLowCeiling from '../../../examples/low-ceiling.ts';
import { makeLongJump } from '../../../examples/long-jump/long-jump.ts';
import makeTowers from '../../../examples/towers.ts';
import { replay } from '../game/replay.ts';
import { search } from '../search/run.ts';
import { findBreaks } from './breaks.ts';
import { PERSON } from './person.config.ts';

const OPTIONS = { organic: true, tries: 15_000, seed: 3 } as const;

describe('an organic search', () => {
  it('finds a run within all limits, that the bare game plays the same way', () => {
    const problem = makeTowers();
    const { found, moves, verdict } = search(problem, { organic: true, tries: 60_000 });
    expect(found).toBe(true);
    expect(verdict).toBeNull();
    expect(findBreaks(problem.game.controls, problem.game.rate, PERSON, moves)).toEqual([]);
    expect(replay(problem, moves)).toBe(true);
  });

  it('finds the same run for the same seed, with a mouse too', () => {
    const first = search(makeLongJump(180), OPTIONS);
    const { game } = makeLongJump(180);
    expect(first.found).toBe(true);
    expect(findBreaks(game.controls, game.rate, PERSON, first.moves)).toEqual([]);
    expect(search(makeLongJump(180), OPTIONS)).toEqual(first);
  });

  it('says which input stands in the way of a person', () => {
    const problem = makeLowCeiling();
    expect(search(problem, { tries: 40_000 }).found).toBe(true);
    const { found, verdict } = search(problem, { organic: true, tries: 150_000 });
    expect(found).toBe(false);
    expect(verdict).toMatch(/^Possible, but not for a person: jump held for 0\.0\d+ s at .* s, a person can do 0\.056\.$/u);
    // With quicker fingers it is possible.
    expect(search(problem, { organic: { press: 0.015 }, tries: 150_000 }).found).toBe(true);
  });
});
