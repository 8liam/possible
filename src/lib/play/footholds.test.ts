import { expect, it } from 'vitest';
import { Random } from '../../utils/random.ts';
import { Footholds } from './footholds.ts';

const markAt = (ticks: number) => ({ saved: null, at: 0, ticks, passed: 0, last: 'start', lastPassed: 0, lastTick: 0, played: [] });

it('forgets what a failed try saw just before it failed', () => {
  const footholds = new Footholds();
  footholds.note(1, markAt(10), [], 5);
  footholds.note(2, markAt(50), [], 1);
  footholds.settle(40);
  expect(footholds.wants(1, 10)).toBe(false);
  expect(footholds.wants(1, 9)).toBe(true);
  expect(footholds.wants(2, 50)).toBe(true);
  expect(footholds.pick(new Random(1), 1)?.mark.ticks).toBe(10);
});

it('turns to others when the nearest one leads nowhere', () => {
  const footholds = new Footholds();
  footholds.note(1, markAt(10), [], 0);
  footholds.note(2, markAt(20), [], 3);
  footholds.settle(Infinity);
  const random = new Random(1);
  const picked = Array.from({ length: 10 }, () => {
    const cost = footholds.pick(random, 1)?.cost;
    footholds.settle(Infinity);
    return cost;
  });
  expect(picked.slice(0, 3)).toEqual([0, 0, 0]);
  expect(picked).toContain(3);
});
