import type { PersonLimits } from './person.types.ts';

export const INQUIRY = {
  /** Searches without limits, each with another seed. One of them may have been lucky. */
  free: 3,
  /** "Not for a person" takes a search with limits that played so many times what the slowest of those needed for its first run, and at least this many ticks. */
  times: 20,
  least: 2_000_000,
  only: 'Possible, but not for a person',
  unknown: 'Possible, but no run was found yet that a person could play',
  shakes: 'a hand shakes by',
  several: 'It takes more than one thing that no person can do. One of them',
} as const;

/** This one is in every tick, so no single input breaks it. */
export const SHAKING = ['tremor'] as const satisfies readonly (keyof PersonLimits)[];
/** Limits that are lifted together, to see which ones stand in the way. Those of the mouse all shape the same sweep. */
export const LIFTED: readonly (readonly (keyof PersonLimits)[])[] = [
  ['press'], ['release'], ['pressesPerSecond'], ['swap'], ['turnSpeed', 'turnPush', 'smoothing', 'reaction'],
];

/** A hand that does whatever it is asked. */
export const ANY_HAND: PersonLimits = {
  press: 0, release: 0, pressesPerSecond: 1e9, swap: 0, reaction: 0, turnSpeed: 1e9, turnPush: 1e12, smoothing: 1e-9,
  tremor: 0, tremorFrom: 0, tremorTo: 0, timing: 0, aim: 0,
};
