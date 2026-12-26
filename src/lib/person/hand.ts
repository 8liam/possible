import type { Random } from '../../utils/random.ts';
import { Random as Seeded } from '../../utils/random.ts';
import type { ControlKind, Controls, InputOf } from '../game/game.types.ts';
import { PUSH_IS_QUICKER, ROUNDING, WAVES } from './person.config.ts';
import type { PersonLimits } from './person.types.ts';

/** One finger, or all fingers of one choice. Times are ticks. */
interface Finger {
  readonly now: unknown;
  /** When that began. */
  readonly since: number;
  /** The last key that was down, for the time it takes to swap. */
  readonly last: unknown;
  /** When each key was pressed and let go of last. */
  readonly pressed: Readonly<Record<string, number>>;
  readonly released: Readonly<Record<string, number>>;
}

/** What a hand carries from one tick to the next. Plain data: it is saved with the game. */
export interface HandState {
  readonly tick: number;
  readonly fingers: readonly (Finger | null)[];
  /** Degrees a second that the hand goes for, on each axis, and since when. */
  readonly wish: readonly number[];
  readonly since: number;
  /** Degrees a second right now, and how fast that changes. */
  readonly speed: readonly number[];
  readonly push: readonly number[];
  /** Units that were too few for a whole count. */
  readonly rest: readonly number[];
  /** Makes the tremor. */
  readonly seed: number;
  /** Sweeps are this many times as large as they were meant to be. */
  readonly gain: number;
}

interface Axis {
  readonly name: string;
  readonly at: number;
  readonly degrees: number;
  readonly most: number;
  readonly count: number | undefined;
}

interface Key {
  readonly name: string;
  readonly at: number;
  readonly rest: unknown;
}

/** The fewest ticks that are not shorter than a time. */
export function ticksFor(seconds: number, rate: number): number {
  return Math.ceil(seconds * rate * (1 - ROUNDING));
}

/**
 * Stands between what the search wants and what the game gets. Whatever is
 * asked for, only what a person can do comes out: keys wait, and the mouse
 * speeds up and slows down.
 */
export class Hand<C extends Controls> {
  private readonly limits: PersonLimits;
  private readonly rate: number;
  private readonly names: readonly string[];
  private readonly keys: readonly Key[];
  private readonly axes: readonly Axis[];
  private readonly ticks: { readonly press: number; readonly release: number; readonly between: number; readonly swap: number; readonly reaction: number };
  private waves: { readonly seed: number; readonly list: readonly (readonly { readonly turns: number; readonly phase: number }[])[] } | null = null;

  constructor(controls: C, rate: number, limits: PersonLimits) {
    this.limits = limits;
    this.rate = rate;
    this.names = Object.keys(controls);
    const kinds: readonly ControlKind[] = Object.values(controls).map(({ kind }) => kind);
    this.keys = kinds.flatMap((kind, at) => (kind.is === 'keys' ? [{ name: this.names[at] ?? '', at, rest: kind.rest }] : []));
    this.axes = kinds.flatMap((kind, at) => (kind.is === 'mouse' ? [{ name: this.names[at] ?? '', at, degrees: kind.degrees, most: kind.most, count: kind.count }] : []));
    this.ticks = {
      press: ticksFor(limits.press, rate),
      release: ticksFor(limits.release, rate),
      between: ticksFor(1 / limits.pressesPerSecond, rate),
      swap: ticksFor(limits.swap, rate),
      reaction: ticksFor(limits.reaction, rate),
    };
  }

  /** A hand that has rested for long. */
  rested(seed: number): HandState {
    const still = this.axes.map(() => 0);
    return {
      tick: 0, seed, gain: 1, wish: still, since: -Infinity, speed: still, push: still, rest: still,
      fingers: this.keys.map(({ rest }) => (rest === undefined ? null : { now: rest, since: -Infinity, last: rest, pressed: {}, released: {} })),
    };
  }

  /** The same hand on another day: it shakes in another way, and its sweeps are a little too large or too small. */
  off(state: HandState, random: Random): HandState {
    return { ...state, seed: random.whole(0, 2 ** 31), gain: Math.max(0, 1 + random.normal(this.limits.aim)) };
  }

  /** What the game gets when this is asked for, and the hand after it. */
  move(state: HandState, asked: InputOf<C>): { readonly input: InputOf<C>; readonly state: HandState } {
    const input: Record<string, unknown> = { ...asked };
    const fingers = this.keys.map((key, index) => {
      const finger = this.press(key, state.fingers[index] ?? null, asked[key.name], state.tick);
      input[key.name] = finger.now;
      return finger;
    });
    const swept = this.axes.length === 0 ? state : this.sweep(state, asked, input);
    // Each value is one that the control of the same name gave.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return { input: input as InputOf<C>, state: { ...swept, fingers, tick: state.tick + 1 } };
  }

  private press({ rest }: Key, finger: Finger | null, wish: unknown, tick: number): Finger {
    // The first tick of something without a rest, like a weapon in hand.
    if (finger === null) return { now: wish, since: -Infinity, last: wish, pressed: {}, released: {} };
    const { now, since, last, pressed } = finger;
    if (wish === now) return finger;
    const { ticks } = this;
    const isDown = now !== rest;
    if (isDown && tick - since < ticks.press) return finger;
    const released = isDown ? { ...finger.released, [String(now)]: tick } : finger.released;
    if (rest !== undefined && isDown && (wish === rest || ticks.swap > 0)) return { now: rest, since: tick, last: now, pressed, released };
    const key = String(wish);
    if (rest !== undefined && ((wish !== last && tick - since < ticks.swap) || tick - (released[key] ?? -Infinity) < ticks.release)) return finger;
    if (tick - (pressed[key] ?? -Infinity) < ticks.between) return finger;
    return { now: wish, since: tick, last: now, pressed: { ...pressed, [key]: tick }, released };
  }

  private sweep(state: HandState, asked: InputOf<C>, input: Record<string, unknown>): HandState {
    const { axes, limits, rate } = this;
    let { wish, since } = state;
    const asks = axes.map(({ name, degrees }) => Number(asked[name]) * degrees * rate);
    if (state.tick - since >= this.ticks.reaction && asks.some((ask, axis) => ask !== wish[axis])) {
      wish = asks;
      since = state.tick;
    }
    // The hand goes for a speed that it can reach, in the direction that was asked for.
    const goal = shorten(wish.map((value) => value * state.gain), limits.turnSpeed);
    const { speed, push } = state;
    const time = limits.smoothing * rate;
    const quick = 1 - Math.exp(-1 / time);
    const quickPush = 1 - Math.exp(-PUSH_IS_QUICKER / time);
    const wanted = goal.map((value, axis) => (value - (speed[axis] ?? 0)) * quick * rate);
    const pushed = shorten(wanted.map((value, axis) => (push[axis] ?? 0) + (value - (push[axis] ?? 0)) * quickPush), limits.turnPush);
    const now = shorten(speed.map((value, axis) => value + (pushed[axis] ?? 0) / rate), limits.turnSpeed);
    const rest = axes.map(({ name, degrees, most, count }, axis) => {
      const shaken = (now[axis] ?? 0) / rate + this.shake(state.seed, axis, state.tick + 1) - this.shake(state.seed, axis, state.tick);
      const units = shaken / degrees + (state.rest[axis] ?? 0);
      const whole = count === undefined ? units : Math.round(units / count) * count;
      const furthest = count === undefined ? most : Math.floor(most / count + ROUNDING) * count;
      const given = Math.min(furthest, Math.max(-furthest, whole));
      input[name] = given;
      return count === undefined ? 0 : units - whole;
    });
    return { ...state, wish, since, speed: now, push: pushed, rest };
  }

  /** Where the tremor has the view at a tick, in degrees. */
  private shake(seed: number, axis: number, tick: number): number {
    if (this.waves?.seed !== seed) this.waves = { seed, list: this.makeWaves(seed) };
    let sum = 0;
    for (const { turns, phase } of this.waves.list[axis] ?? []) sum += Math.sin(2 * Math.PI * turns * tick + phase);
    return (sum / WAVES) * this.limits.tremor;
  }

  private makeWaves(seed: number): { turns: number; phase: number }[][] {
    const random = new Seeded(seed);
    const { tremorFrom, tremorTo } = this.limits;
    return this.axes.map(() => Array.from({ length: WAVES }, () => ({ turns: random.between(tremorFrom, tremorTo) / this.rate, phase: random.between(0, 2 * Math.PI) })));
  }
}

/** The same direction, but not longer than this. */
function shorten(vector: readonly number[], most: number): readonly number[] {
  const length = Math.hypot(...vector);
  return length <= most ? vector : vector.map((value) => (value / length) * most);
}
