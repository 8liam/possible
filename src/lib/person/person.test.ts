import { describe, expect, it } from 'vitest';
import makeLowCeiling from '../../../examples/low-ceiling.ts';
import { makeLongJump } from '../../../examples/long-jump/long-jump.ts';
import makeTowers from '../../../examples/towers.ts';
import { button, mouse, skill } from '../game/controls.ts';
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

  it('puts the skills of a game through the hand as well', () => {
    let state = { x: 0, isDown: false };
    const make = (hasSkill: boolean) => ({
      game: {
        rate: 100,
        controls: { step: button() },
        // Only a new press moves the player, and this one asks for it on every other tick.
        ...(hasSkill ? { skills: { hurry: skill({}, () => ({ step: !state.isDown })) } } : {}),
        save: () => ({ ...state }),
        load: (saved: typeof state) => {
          state = { ...saved };
        },
        step: ({ step }: { readonly step: boolean }) => {
          state = { x: state.x + (step && !state.isDown ? 0.1 : 0), isDown: step };
        },
        position: () => [state.x, 0] as const,
        touching: () => 'floor',
      },
      goal: { min: [2, -1], max: [9, 1] } as const,
    });
    const problem = make(true);
    const { found, moves } = search(problem, { organic: true, tries: 3000 });
    expect(found).toBe(true);
    expect(findBreaks(problem.game.controls, problem.game.rate, PERSON, moves)).toEqual([]);
    state = { x: 0, isDown: false };
    expect(replay(make(false), moves)).toBe(true);
  });

  it('says so when it is the tremor of a hand that stands in the way', () => {
    // Whoever turns the view after the first step has lost.
    let state = { x: 0, isLost: false };
    const game = {
      rate: 100,
      controls: { go: button(), yaw: mouse({ most: 5, degrees: 1 }) },
      save: () => ({ ...state }),
      load: (saved: typeof state) => {
        state = { ...saved };
      },
      step: ({ go, yaw }: { readonly go: boolean; readonly yaw: number }) => {
        state = { x: state.x + (go ? 0.05 : 0), isLost: state.isLost || (yaw !== 0 && state.x > 0.5) };
      },
      position: () => [state.x, 0] as const,
      touching: () => 'floor',
      failure: () => (state.isLost ? 'moved the view' : null),
    };
    const { found, verdict } = search({ game, goal: { min: [3, -1], max: [9, 1] } }, { organic: true, tries: 100_000 });
    expect(found).toBe(false);
    expect(verdict).toBe('Possible, but not for a person: a hand shakes by 0.06 degrees.');
  });

  it('says which input stands in the way of a person', () => {
    const problem = makeLowCeiling();
    expect(search(problem, { tries: 40_000 }).found).toBe(true);
    const { found, verdict } = search(problem, { organic: true, tries: 150_000 });
    expect(found).toBe(false);
    expect(verdict).toMatch(/^Possible, but not for a person: jump held 0\.0\d+ s at .* s \(limit 0\.056\)\.$/u);
    // With quicker fingers it is possible.
    expect(search(problem, { organic: { press: 0.015 }, tries: 150_000 }).found).toBe(true);
  });
});
