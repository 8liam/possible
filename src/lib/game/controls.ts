import type { Random } from '../../utils/random.ts';
import type { Control, Controls, InputOf } from './game.types.ts';

/** Part of a range that a small change covers. */
const NUDGE = 0.12;
/** How often a change to a range starts over somewhere else. */
const FRESH = 0.15;
/** How often a range that goes through zero is left at zero: hands off the stick. */
const REST = 0.25;

function oneOf<T>(values: readonly T[]): Control<T> {
  const [first] = values;
  if (first === undefined) throw new Error('A choice needs at least one value.');
  const last = values.length - 1;
  const fit = (value: number): number => Math.min(last, Math.max(0, Math.round(value)));
  const pick = (random: Random): number => random.whole(0, last);
  return {
    pick,
    // Always another one, or most changes would change nothing.
    vary: (value, random) => (last === 0 ? 0 : (fit(value) + random.whole(1, last)) % values.length),
    fit,
    isSmooth: false,
    read: (value) => values[fit(value)] ?? first,
  };
}

/** One of a few values, like a direction or a weapon. */
export function choice<const T extends string | number | boolean>(...values: readonly T[]): Control<T> {
  return oneOf(values);
}

/** Held or not. */
export function button(): Control<boolean> {
  return oneOf([false, true]);
}

/** Any number between two others, like a stick, a pedal or a mouse. */
export function range(min: number, max: number): Control<number> {
  if (!(min < max)) throw new Error(`A range goes from low to high, not from ${min} to ${max}.`);
  const fit = (value: number): number => Math.min(max, Math.max(min, value));
  const pick = (random: Random): number => (min < 0 && max > 0 && random.chance(REST) ? 0 : random.between(min, max));
  return {
    pick,
    vary: (value, random) => (random.chance(FRESH) ? pick(random) : fit(value + random.normal((max - min) * NUDGE))),
    fit,
    isSmooth: true,
    read: fit,
  };
}

/** Turns the numbers of one move into what the game wants. */
export class Hands<C extends Controls> {
  readonly names: readonly string[];
  readonly list: readonly Control[];

  constructor(controls: C) {
    this.names = Object.keys(controls);
    this.list = Object.values(controls);
    if (this.list.length === 0) throw new Error('A game needs at least one control.');
  }

  /** The numbers of the controls start at `at`. */
  read(plan: readonly number[], at: number): InputOf<C> {
    const input: Record<string, unknown> = {};
    for (let index = 0; index < this.list.length; index++) {
      input[this.names[index] ?? ''] = this.list[index]?.read(plan[at + index] ?? 0);
    }
    // Each value comes from the control of the same name, which TypeScript cannot follow through a loop.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return input as InputOf<C>;
  }

  /** What is held, for people. Controls at rest are left out. */
  describe(plan: readonly number[], at: number): string {
    const words: string[] = [];
    for (const [index, control] of this.list.entries()) {
      const value = control.read(plan[at + index] ?? 0);
      const name = this.names[index] ?? '';
      if (value === false || value === 0 || value === 'none') continue;
      if (value === true) words.push(name);
      else words.push(`${name} ${typeof value === 'number' ? Number(value.toFixed(2)) : String(value)}`);
    }
    return words.length === 0 ? 'nothing' : words.join(' + ');
  }
}
