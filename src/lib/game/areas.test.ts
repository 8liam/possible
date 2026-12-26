import { describe, expect, it } from 'vitest';
import { Route, wayBetween, wayToBox } from './areas.ts';

describe('Route', () => {
  const route = new Route({ through: [{ at: [10, 0], within: 1 }], goal: { min: [0, 5], max: [2, 6] } });

  it('takes the rules in order', () => {
    // The goal does not count before the rule was met.
    expect(route.pass(0, [1, 5, 0])).toBe(0);
    const passed = route.pass(0, [10, 0.5, 0]);
    expect(passed).toBe(1);
    expect(route.isDone(route.pass(passed, [1, 5, 0]))).toBe(true);
  });

  it('only counts an area while its condition is true', () => {
    let isOnGround = false;
    const picky = new Route({ goal: { at: [0, 0], within: 1, when: () => isOnGround } });
    expect(picky.pass(0, [0, 0, 0])).toBe(0);
    isOnGround = true;
    expect(picky.pass(0, [0, 0, 0])).toBe(1);
  });

  it('measures the way left over the rules', () => {
    expect(route.shortest(0, [5, 0, 0])).toBeGreaterThan(route.shortest(1, [5, 0, 0]));
  });

  it('follows the hints, but not past the point where straight is shorter', () => {
    const hinted = new Route({ goal: { at: [20, 0], within: 0 }, hints: [[0, 10], [20, 10]] });
    expect(hinted.left(0, [0, 0, 0])).toBeCloseTo(Math.hypot(20, 10) + 10);
    expect(hinted.left(0, [19, 0, 0])).toBeCloseTo(1);
  });
});

describe('boxes', () => {
  it('measures the way to and between them', () => {
    const box = { min: [0, 0, 0], max: [2, 2, 0] } as const;
    expect(wayToBox(box, [1, 1, 0])).toBe(0);
    expect(wayToBox(box, [5, 6, 0])).toBe(5);
    expect(wayBetween(box, { min: [5, 6, 0], max: [9, 9, 0] })).toBe(5);
  });
});
