import type { ControlKind, Controls } from '../game/game.types.ts';
import type { Move } from '../play/move.types.ts';
import { ticksFor } from './hand.ts';
import { NAMES, ROUNDING } from './person.config.ts';
import type { Break, PersonLimits } from './person.types.ts';

type Limited = 'press' | 'release' | 'pressesPerSecond' | 'swap' | 'turnSpeed' | 'turnPush';

/** How many times over a limit it is. For times and gaps, shorter is worse. */
export function overBy({ limit, did, can }: Break): number {
  // A swap in no time at all is common, and the easiest one to do in another way.
  if (limit === 'swap') return 1;
  return limit === 'press' || limit === 'release' ? can / did : did / can;
}

/** Finds everything in a run that no person can do. It only looks at what the game got. */
export function findBreaks(controls: Controls, rate: number, limits: PersonLimits, moves: readonly Move<Readonly<Record<string, unknown>>>[]): Break[] {
  const breaks: Break[] = [];
  for (const [name, { kind }] of Object.entries(controls)) if (kind.is === 'keys') breaks.push(...keyBreaks(name, kind, rate, limits, moves));
  breaks.push(...mouseBreaks(controls, rate, limits, moves));
  return breaks.toSorted((a, b) => a.tick - b.tick);
}

function keyBreaks(control: string, { rest }: Extract<ControlKind, { is: 'keys' }>, rate: number, limits: PersonLimits, moves: readonly Move<Readonly<Record<string, unknown>>>[]): Break[] {
  const breaks: Break[] = [];
  const pressed = new Map<unknown, number>();
  let now: unknown = rest;
  let last: unknown = rest;
  const released = new Map<unknown, number>();
  let since = -Infinity;
  let tick = 0;
  const say = (limit: Limited, did: number): void => void breaks.push({ tick, limit, control, did, can: limits[limit] });
  for (const { input, ticks } of moves) {
    const next = input[control];
    if (next !== now) {
      // What a run without a rest begins with was held before.
      const isFirst = tick === 0 && rest === undefined;
      const lasted = tick - since;
      if (!isFirst && now !== rest && lasted < ticksFor(limits.press, rate)) say('press', lasted / rate);
      if (!isFirst && next !== rest) {
        const before = pressed.get(next);
        if (now !== rest && rest !== undefined && limits.swap > 0) say('swap', 0);
        else if (rest !== undefined && next !== last && lasted < ticksFor(limits.swap, rate)) say('swap', lasted / rate);
        const up = tick - (released.get(next) ?? -Infinity);
        if (rest !== undefined && up < ticksFor(limits.release, rate)) say('release', up / rate);
        if (before !== undefined && tick - before < ticksFor(1 / limits.pressesPerSecond, rate)) say('pressesPerSecond', rate / (tick - before));
        pressed.set(next, tick);
      }
      if (now !== rest) {
        last = now;
        released.set(now, tick);
      }
      now = next;
      since = isFirst ? -Infinity : tick;
    }
    tick += ticks;
  }
  return breaks;
}

function mouseBreaks(controls: Controls, rate: number, limits: PersonLimits, moves: readonly Move<Readonly<Record<string, unknown>>>[]): Break[] {
  const axes = Object.entries(controls).flatMap(([name, { kind }]) => (kind.is === 'mouse' ? [{ name, ...kind }] : []));
  if (axes.length === 0) return [];
  const control = axes.map(({ name }) => name).join(' and ');
  const breaks: Break[] = [];
  // The tremor and whole counts come on top of what the hand does.
  const shaking = 2 * Math.PI * limits.tremorTo * limits.tremor;
  const counting = Math.max(...axes.map(({ count = 0, degrees }) => count * degrees * rate));
  const spare = (shaking + counting) * Math.sqrt(axes.length);
  let speed = axes.map(() => 0);
  let tick = 0;
  for (const { input, ticks } of moves) {
    const next = axes.map(({ name, degrees }) => Number(input[name]) * degrees * rate);
    const fast = Math.hypot(...next);
    const push = Math.hypot(...next.map((value, axis) => value - (speed[axis] ?? 0))) * rate;
    if (fast > (limits.turnSpeed + spare) * (1 + ROUNDING)) breaks.push({ tick, limit: 'turnSpeed', control, did: fast, can: limits.turnSpeed });
    if (push > (limits.turnPush + 2 * spare * rate) * (1 + ROUNDING)) breaks.push({ tick, limit: 'turnPush', control, did: push, can: limits.turnPush });
    speed = next;
    tick += ticks;
  }
  return breaks;
}

/** One of them, in words: what the run did, and what a person can do. */
export function describeBreak({ limit, control, did, can, tick }: Break, rate: number): string {
  const { did: verb, unit } = NAMES[limit];
  const digits = limit === 'turnSpeed' || limit === 'turnPush' ? 0 : limit === 'pressesPerSecond' ? 1 : 3;
  const show = (value: number): string => value.toLocaleString('en', { maximumFractionDigits: digits });
  return `${control} ${verb} ${show(did)} ${unit} at ${(tick / rate).toFixed(2)} s (limit ${show(can)})`;
}
