import { describe, expect, it } from 'vitest';
import { Random } from '../../utils/random.js';
import { Route, wayTo } from './areas.js';
import { checkGame } from './check.js';
import { pickInput, range, varyInput, button, choice } from './controls.js';
import { Search, replay, search } from './search.js';
import type { Game, Problem } from './search.types.js';

const CONTROLS = { x: choice(-1, 0, 1), y: choice(-1, 0, 1) };
type Walker = readonly [number, number];

/** A walker on a flat field, with a wall to walk around and a hole. */
function walk(goalX = 30): Problem<Walker, typeof CONTROLS> {
  let at: Walker = [0, 0];
  const game: Game<Walker, typeof CONTROLS> = {
    rate: 10,
    controls: CONTROLS,
    save: () => at,
    load: (saved) => {
      at = saved;
    },
    step: ({ x, y }) => {
      const next: Walker = [at[0] + x, at[1] + y];
      if (next[0] !== 10 || Math.abs(next[1]) > 6) at = next;
    },
    position: () => at,
    failure: () => (at[0] > 14 && at[0] < 18 && at[1] > 2 ? 'fell into the hole' : null),
  };
  return { game, goal: { at: [goalX, 0], within: 1.5 } };
}

describe('areas', () => {
  it('measures the way to the edge', () => {
    expect(wayTo({ at: [10, 0], within: 2 }, [0, 0, 0])).toBe(8);
    expect(wayTo({ min: [5, 5], max: [1, 1] }, [3, 2, 0])).toBe(0);
    expect(wayTo({ min: [1, 1, 0], max: [5, 5, 0] }, [8, 9, 0])).toBe(5);
  });

  it('counts areas in order, and only when they count', () => {
    let isOnGround = false;
    const route = new Route({ through: [{ at: [5, 0], within: 1, when: () => isOnGround }], goal: { at: [0, 0], within: 1 } });
    expect(route.pass(0, [0, 0, 0])).toBe(0);
    expect(route.pass(0, [5, 0, 0])).toBe(0);
    isOnGround = true;
    expect(route.pass(0, [5, 0, 0])).toBe(1);
    expect(route.isDone(route.pass(1, [0, 0, 0]))).toBe(true);
    expect(route.left(0, [0, 0, 0])).toBe(8);
  });
});

describe('controls', () => {
  it('stays inside what the player can do', () => {
    const random = new Random(1);
    const controls = { stick: range(-2, 3), jump: button() };
    let input = pickInput(controls, random);
    for (let round = 0; round < 500; round++) {
      input = varyInput(controls, input, random);
      expect(input.stick).toBeGreaterThanOrEqual(-2);
      expect(input.stick).toBeLessThanOrEqual(3);
      expect(typeof input.jump).toBe('boolean');
    }
  });

  it('refuses controls that make no sense', () => {
    expect(() => range(1, 1)).toThrow(/low to high/);
    expect(() => choice()).toThrow(/at least one/);
  });
});

describe('checkGame', () => {
  it('leaves the game where it was', () => {
    const { game } = walk();
    checkGame(game);
    expect(game.position()).toEqual([0, 0]);
  });

  it('catches a save that forgets something', () => {
    let [x, speed] = [0, 0];
    const game: Game<number, { push: typeof CONTROLS.x }> = {
      rate: 10,
      controls: { push: CONTROLS.x },
      save: () => x,
      load: (saved) => {
        x = saved;
      },
      step: ({ push }) => {
        speed += push;
        x += speed;
      },
      position: () => [x, 0],
    };
    expect(() => checkGame(game)).toThrow(/does not repeat itself/);
  });
});

describe('search', () => {
  it('finds a way around a wall that works when it is played again', () => {
    const result = search(walk(), { tries: 5000, tune: 2000 });
    expect(result.found).toBe(true);
    expect(result.closest).toBe(0);
    expect(result.run.path).toHaveLength((result.run.ticks + 1) * 3);
    expect(replay(walk(), result.run)).toBe(true);
    // 29 steps are the least there can be.
    expect(result.run.ticks).toBeGreaterThanOrEqual(29);
    expect(result.run.ticks).toBeLessThan(45);
  });

  it('goes through areas in order', () => {
    const problem = { ...walk(), through: [{ at: [4, 12], within: 2 }, { at: [20, -8], within: 2 }] } as const;
    const { found, run } = search(problem, { tries: 20_000, tune: 0 });
    expect(found).toBe(true);
    expect(replay(problem, run)).toBe(true);
  });

  it('says how close it came when it gives up', () => {
    const result = search(walk(5000), { tries: 50, tune: 10 });
    expect(result).toMatchObject({ found: false, tries: 50 });
    expect(result.closest).toBeGreaterThan(0);
    expect(replay(walk(5000), result.run)).toBe(false);
  });

  it('does the same again with the same seed', () => {
    expect(search(walk(), { seed: 7, tune: 200 })).toEqual(search(walk(), { seed: 7, tune: 200 }));
  });

  it('reports every try, and the game is back at the start in the end', () => {
    const problem = walk();
    const attempts = [...new Search(problem, { tries: 5000, tune: 100 }).attempts()];
    expect(attempts.map(({ number }) => number)).toEqual(attempts.map((_, index) => index + 1));
    expect(attempts.filter(({ idea }) => idea === 'tuned')).toHaveLength(100);
    expect(attempts.some(({ failure }) => failure === 'fell into the hole')).toBe(true);
    expect(problem.game.position()).toEqual([0, 0]);
  });
});
