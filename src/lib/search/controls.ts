import type { Random } from '../../utils/random.js';
import type { Control, Controls, InputOf } from './search.types.js';

/** Part of a range that a small change covers. */
const NUDGE = 0.12;
/** How often a change to a range starts over somewhere else. */
const FRESH = 0.2;
/** How often a range is left at zero, when it goes through zero: hands off the stick. */
const REST = 0.25;

/** One of a few values, like a direction or a weapon. */
export function choice<const T extends string | number | boolean>(...values: readonly T[]): Control<T> {
  if (values.length === 0) throw new Error('A choice needs at least one value.');
  return {
    pick: (random) => random.pick(values),
    vary: (_, random) => random.pick(values),
  };
}

/** Held or not. */
export function button(): Control<boolean> {
  return choice(false, true);
}

/** Any number between two others, like a stick, a pedal or a mouse. */
export function range(min: number, max: number): Control<number> {
  if (!(min < max)) throw new Error(`A range goes from low to high, not from ${min} to ${max}.`);
  const pick = (random: Random): number => (min < 0 && max > 0 && random.chance(REST) ? 0 : random.between(min, max));
  return {
    pick,
    vary: (value, random) =>
      random.chance(FRESH) ? pick(random) : Math.min(max, Math.max(min, value + random.normal((max - min) * NUDGE))),
  };
}

function build<C extends Controls>(controls: C, valueOf: (name: string, control: Control<unknown>) => unknown): InputOf<C> {
  const entries = Object.entries(controls).map(([name, control]) => [name, valueOf(name, control)]);
  // Each value comes from the control of the same name, which TypeScript cannot follow through entries.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(entries) as InputOf<C>;
}

export function pickInput<C extends Controls>(controls: C, random: Random): InputOf<C> {
  return build(controls, (_, control) => control.pick(random));
}

/** The same input with some of its controls changed, and always at least one. */
export function varyInput<C extends Controls>(controls: C, input: InputOf<C>, random: Random): InputOf<C> {
  const values: Readonly<Record<string, unknown>> = input;
  const sure = random.pick(Object.keys(controls));
  return build(controls, (name, control) => (name === sure || random.chance(0.25) ? control.vary(values[name], random) : values[name]));
}
