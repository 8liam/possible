import { describe, expect, it } from 'vitest';
import { Random } from '../../utils/random.ts';
import { button, range } from '../game/controls.ts';
import { Planner, cutPlan, dropPlan, joinPlans, ticksOf } from './plan.ts';

const STRIDE = 3;
const PLAN = [10, 1, 0.5, 20, 0, -0.5, 5, 1, 1];

describe('plans', () => {
  it('are the same after a cut and a join, wherever the cut is', () => {
    for (let at = 0; at <= ticksOf(PLAN, STRIDE); at++) {
      expect(joinPlans([cutPlan(PLAN, STRIDE, at), dropPlan(PLAN, STRIDE, at)], STRIDE)).toEqual(PLAN);
    }
  });
});

describe('Planner', () => {
  const random = new Random(1);
  const planner = new Planner([button(), range(-1, 1)], random, [2, 40]);

  it('keeps to what a player can do', () => {
    for (let count = 0; count < 500; count++) {
      const plan = planner.vary(PLAN);
      expect(plan.length % STRIDE).toBe(0);
      for (let at = 0; at < plan.length; at += STRIDE) {
        expect(plan[at]).toBeGreaterThanOrEqual(1);
        expect([0, 1]).toContain(plan[at + 1]);
        expect(Math.abs(plan[at + 2] ?? NaN)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('leaves the moves before the first one alone', () => {
    for (let count = 0; count < 100; count++) expect(planner.vary(PLAN, 1).slice(0, STRIDE)).toEqual(PLAN.slice(0, STRIDE));
  });

  it('moves a plan by the difference of two others', () => {
    const blended = planner.blend([10, 1, 0], [30, 1, 0.5], [10, 1, 0]);
    expect(blended?.[0]).toBeGreaterThan(10);
    expect(blended?.[2]).toBeGreaterThan(0);
    expect(planner.blend(PLAN, PLAN, [1, 0, 0])).toBeNull();
  });
});
