import { describe, expect, it } from 'vitest';
import { Random } from '../../utils/random.ts';
import { Hands, button, choice, range, skill } from '../game/controls.ts';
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
  const planner = new Planner(new Hands({ controls: { jump: button(), turn: range(-1, 1) } }), random, [2, 40]);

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

describe('plans with skills', () => {
  const hands = new Hands({ controls: { jump: button() }, skills: { wait: skill({}, () => null), go: skill({ to: range(0, 9), side: choice('left', 'right') }, () => ({ jump: true })) } });
  const { stride } = hands;
  /** Bare controls, a skill that went on until it was over, and one for a set time. */
  const plan = [10, 1, 0, 0, 0, -20, 0, 2, 4.5, 1, 5, 0, 2, 4.5, 0];

  it('count the ticks of a skill that ended by itself', () => {
    expect(ticksOf(plan, stride)).toBe(35);
  });

  it('are the same after a cut and a join, and only the end of a skill waits for it to be over', () => {
    for (let at = 0; at <= 35; at++) expect(joinPlans([cutPlan(plan, stride, at), dropPlan(plan, stride, at)], stride)).toEqual(plan);
    expect(cutPlan(plan, stride, 15).at(-stride)).toBe(5);
    expect(dropPlan(plan, stride, 15)[0]).toBe(-15);
  });

  it('leave out a skill that could not be done', () => {
    expect(cutPlan([0, 0, 1, 0, 0, ...plan], stride, 35)).toEqual(plan);
  });

  it('only change what the skill of a move can be told', () => {
    const planner = new Planner(hands, new Random(1), [2, 40]);
    for (let count = 0; count < 500; count++) {
      const varied = planner.vary(plan);
      planner.addVaried(varied);
      for (let at = 0; at < varied.length; at += stride) {
        const which = hands.skillOf(varied, at);
        expect(varied[at]).not.toBe(0);
        if (which !== 0) expect(varied[at + 1]).toBe(0);
        if (which !== 2) expect(varied.slice(at + 3, at + 5)).toEqual([0, 0]);
      }
    }
  });
});
