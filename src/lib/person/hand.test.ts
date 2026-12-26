import { describe, expect, it } from 'vitest';
import { Random } from '../../utils/random.ts';
import { button, choice, mouse, range } from '../game/controls.ts';
import type { InputOf } from '../game/game.types.ts';
import { findBreaks } from './breaks.ts';
import { Hand } from './hand.ts';
import { PERSON } from './person.config.ts';
import { limitsFor } from './person.ts';
import type { PersonLimits } from './person.types.ts';

const RATE = 100;
const COUNT = 0.05;
const CONTROLS = {
  move: choice('left', 'none', 'right'), jump: button(), throttle: range(0, 1),
  yaw: mouse({ most: 45, degrees: 1, count: COUNT }), pitch: mouse({ most: 45, degrees: 1, count: COUNT }),
};
type Input = InputOf<typeof CONTROLS>;
const STILL: Input = { move: 'none', jump: false, throttle: 0, yaw: 0, pitch: 0 };
const STEADY = { tremor: 0 } as const;

/** What the game gets when a hand is asked for these, tick by tick. */
function give(asks: readonly Input[], limits: Partial<PersonLimits> = {}, seed = 1): Input[] {
  const hand = new Hand(CONTROLS, RATE, limitsFor(limits));
  let state = hand.rested(seed);
  return asks.map((asked) => {
    const moved = hand.move(state, asked);
    state = moved.state;
    return moved.input;
  });
}

const hold = (ticks: number, input: Partial<Input>): Input[] => Array.from({ length: ticks }, () => ({ ...STILL, ...input }));
const ticksOf = (inputs: readonly Input[], is: (input: Input) => boolean): number[] => inputs.flatMap((input, tick) => (is(input) ? [tick] : []));
const breaksOf = (inputs: readonly Input[], limits = PERSON): ReturnType<typeof findBreaks> => findBreaks(CONTROLS, RATE, limits, inputs.map((input) => ({ ticks: 1, input })));

/** Asks for something else at every moment, as no person would. */
function wild(seed: number, ticks: number): Input[] {
  const random = new Random(seed);
  return Array.from({ length: ticks }, () => ({
    move: random.pick(['left', 'none', 'right'] as const), jump: random.chance(0.5), throttle: random.next(), yaw: random.between(-45, 45), pitch: random.between(-45, 45),
  }));
}

describe('keys', () => {
  it('stay down for the shortest press', () => {
    expect(ticksOf(give([...hold(1, { jump: true }), ...hold(30, {})]), ({ jump }) => jump)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('are let go of before they are pressed again', () => {
    const jumps = give([...hold(10, { jump: true }), ...hold(1, {}), ...hold(20, { jump: true })], { pressesPerSecond: 100 });
    expect(ticksOf(jumps, ({ jump }) => !jump)).toEqual([10, 11, 12, 13, 14, 15]);
  });

  it('are not pressed more often than a finger can', () => {
    const jumps = give(Array.from({ length: RATE }, (_, tick) => ({ ...STILL, jump: tick % 2 === 0 })));
    const presses = jumps.filter(({ jump }, tick) => jump && jumps[tick - 1]?.jump !== true).length;
    expect(presses).toBeGreaterThan(1);
    expect(presses).toBeLessThanOrEqual(PERSON.pressesPerSecond);
  });

  it('have a gap when they swap for the opposite one', () => {
    const moves = give([...hold(10, { move: 'left' }), ...hold(10, { move: 'right' })]).map(({ move }) => move);
    expect(moves.slice(9, 13)).toEqual(['left', 'none', 'none', 'right']);
  });
});

describe('a key that is not the last one', () => {
  it('still has to rest before it is pressed again', () => {
    const limits = { release: 0.3, pressesPerSecond: 100 };
    const moves = give([...hold(10, { move: 'left' }), ...hold(8, { move: 'right' }), ...hold(40, { move: 'left' })], limits);
    const left = ticksOf(moves, ({ move }) => move === 'left');
    expect((left[10] ?? 0) - (left[9] ?? 0)).toBe(31);
    expect(breaksOf(moves, limitsFor(limits))).toEqual([]);
    const quick = [...hold(10, { move: 'left' }), ...hold(2, {}), ...hold(8, { move: 'right' }), ...hold(2, {}), ...hold(9, { move: 'left' })];
    expect(breaksOf(quick, limitsFor(limits)).map(({ limit }) => limit)).toEqual(['release']);
  });

  it('may be anything at the start when there is no rest', () => {
    const controls = { weapon: choice('sword', 'bow') };
    const moves = [{ ticks: 1, input: { weapon: 'sword' } }, { ticks: 50, input: { weapon: 'bow' } }];
    expect(findBreaks(controls, RATE, PERSON, moves)).toEqual([]);
  });
});

describe('the mouse', () => {
  it('speeds up and slows down', () => {
    const turns = give([...hold(40, { yaw: 5 }), ...hold(40, {})], STEADY).map(({ yaw }) => yaw);
    expect(turns[0]).toBeLessThan(1);
    expect(turns[39]).toBeCloseTo(5, 1);
    expect(turns[41]).toBeGreaterThan(2);
    expect(turns[79]).toBeCloseTo(0, 1);
  });

  it('can not go faster than a hand, in any direction', () => {
    const last = give(hold(60, { yaw: 45, pitch: 45 }), STEADY).at(-1);
    expect(Math.hypot(last?.yaw ?? 0, last?.pitch ?? 0) * RATE).toBeCloseTo(PERSON.turnSpeed, -1);
  });

  it('goes on for a while before it can change its mind', () => {
    const turns = give([...hold(5, { yaw: 5 }), ...hold(40, { yaw: -5 })], STEADY).map(({ yaw }) => yaw);
    expect(turns.findIndex((yaw, tick) => yaw < (turns[tick - 1] ?? 0) - 2 * COUNT)).toBe(Math.ceil(PERSON.reaction * RATE));
  });

  it('gives whole counts, and only when the game says how big they are', () => {
    for (const { yaw } of give(wild(1, 100))) expect(yaw / COUNT).toBeCloseTo(Math.round(yaw / COUNT), 6);
  });

  it('gives whole counts at its top speed too', () => {
    const controls = { yaw: mouse({ most: 10, degrees: 0.1, count: 3 }) };
    const hand = new Hand(controls, RATE, PERSON);
    let state = hand.rested(1);
    for (let tick = 0; tick < 50; tick++) {
      const moved = hand.move(state, { yaw: 10 });
      state = moved.state;
      expect(moved.input.yaw % 3).toBe(0);
    }
  });

  it('trembles the same way for the same seed', () => {
    const asks = hold(50, { yaw: 1 });
    expect(give(asks, {}, 1)).toEqual(give(asks, {}, 1));
    expect(give(asks, {}, 1)).not.toEqual(give(asks, {}, 2));
    // It shakes around the sweep and does not carry it away.
    const [shaken, steady] = [give(asks), give(asks, STEADY)].map((inputs) => inputs.reduce((sum, { yaw }) => sum + yaw, 0));
    expect(Math.abs((shaken ?? 0) - (steady ?? 0))).toBeLessThan(2 * PERSON.tremor + COUNT);
  });

  it('leaves a control that is no mouse alone', () => {
    const asks = wild(2, 50);
    expect(give(asks).map(({ throttle }) => throttle)).toEqual(asks.map(({ throttle }) => throttle));
  });
});

describe('limits', () => {
  it('hold on every tick, whatever is asked for', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const asks = wild(seed, 500);
      expect(breaksOf(give(asks, {}, seed))).toEqual([]);
      expect(new Set(breaksOf(asks).map(({ limit }) => limit))).toEqual(new Set(['press', 'release', 'pressesPerSecond', 'swap', 'turnSpeed', 'turnPush']));
    }
  });

  it('can be changed one by one, and say when that makes no sense', () => {
    expect(limitsFor({ press: 0.1, swap: 0.1 }, { press: 0.2 })).toEqual({ ...PERSON, press: 0.2, swap: 0.1 });
    expect(() => limitsFor({ press: -1 })).toThrow('"press"');
    expect(() => limitsFor({ turnSpeed: 0 })).toThrow('above 0');
    // A file from a user can have any name in it.
    expect(() => limitsFor(Object.fromEntries([['pres', 1]]))).toThrow('no limit called "pres"');
  });
});
