import type { Random } from '../../utils/random.ts';
import type { Control, Controls, Game, InputOf, MouseUnits, Skill } from './game.types.ts';

/** Part of a range that a small change covers. */
const NUDGE = 0.12;
/** How often a change to a range starts over somewhere else. */
const FRESH = 0.15;
/** How often a range that goes through zero is left at zero: hands off the stick. */
const REST = 0.25;

/** Values that mean that no key is down. */
const RESTING: readonly unknown[] = [false, 0, 'none', null];

function oneOf<T>(values: readonly T[]): Control<T> {
  const [first] = values;
  if (first === undefined) throw new Error('A choice needs at least one value.');
  const last = values.length - 1;
  const fit = (value: number): number => Math.min(last, Math.max(0, Math.round(value)));
  const pick = (random: Random): number => random.whole(0, last);
  return {
    kind: { is: 'keys', rest: values.find((value) => RESTING.includes(value)) },
    pick,
    // Always another one, or most changes would change nothing.
    vary: (value, random) => (last === 0 ? 0 : (fit(value) + random.whole(1, last)) % values.length),
    fit,
    isSmooth: false,
    read: (value) => values[fit(value)] ?? first,
  };
}

/** One of a few values, like a direction or a weapon. Each one is a key, and false, 0 or 'none' is no key at all. */
export function choice<const T extends string | number | boolean>(...values: readonly T[]): Control<T> {
  return oneOf(values);
}

/** Held or not. */
export function button(): Control<boolean> {
  return oneOf([false, true]);
}

/** Any number between two others, like a stick or a pedal. */
export function range(min: number, max: number): Control<number> {
  if (!(min < max)) throw new Error(`A range goes from low to high, not from ${min} to ${max}.`);
  const fit = (value: number): number => Math.min(max, Math.max(min, value));
  const pick = (random: Random): number => (min < 0 && max > 0 && random.chance(REST) ? 0 : random.between(min, max));
  return {
    kind: { is: 'stick' },
    pick,
    vary: (value, random) => (random.chance(FRESH) ? pick(random) : fit(value + random.normal((max - min) * NUDGE))),
    fit,
    isSmooth: true,
    read: fit,
  };
}

/** A mouse that turns the view: how many units it moves in a tick, to one side or the other. */
export function mouse(units: MouseUnits): Control<number> {
  if (!(units.most > 0 && units.degrees > 0) || (units.count !== undefined && !(units.count > 0))) throw new Error('The numbers of a mouse must be above 0.');
  return { ...range(-units.most, units.most), kind: { is: 'mouse', ...units } };
}

/** Something that the game can do by itself, once it is told how. */
export function skill<const How extends Controls, Input>(how: How, play: (how: InputOf<How>) => Input | null): Skill<Input> {
  // The search only ever hands it numbers that these controls read.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return { how, play: (given) => play(given as InputOf<How>) };
}

/** Which skill a move uses, by number. Zero is none. */
const WHICH: Control<number> = {
  kind: { is: 'stick' },
  pick: () => 0,
  vary: (value) => value,
  fit: (value) => value,
  isSmooth: false,
  read: (value) => value,
};

interface NamedSkill<Input> {
  readonly name: string;
  readonly skill: Skill<Input>;
  /** Where its own numbers begin among all of them. */
  readonly first: number;
  readonly names: readonly string[];
}

/**
 * Turns the numbers of one move into what the game wants. In a game with
 * skills, a move also has the number of the skill and what each of them needs.
 */
export class Hands<C extends Controls = Controls> {
  readonly list: readonly Control[];
  /** Numbers that each move takes, with its ticks. */
  readonly stride: number;
  readonly skills: readonly NamedSkill<InputOf<C>>[];
  /** Which of the numbers says what skill it is. -1 without skills. */
  readonly skillAt: number;
  /** The skill that each number is for. Zero for the bare controls. */
  readonly owners: readonly number[];
  private readonly names: readonly string[];

  constructor({ controls, skills = {} }: Pick<Game<unknown, C>, 'controls' | 'skills'>) {
    this.names = Object.keys(controls);
    const bare = Object.values(controls);
    if (bare.length === 0) throw new Error('A game needs at least one control.');
    const entries = Object.entries(skills);
    this.skillAt = entries.length === 0 ? -1 : bare.length;
    const list: Control[] = entries.length === 0 ? bare : [...bare, WHICH];
    const owners: number[] = list.map((_, index) => (index === this.skillAt ? -1 : 0));
    this.skills = entries.map(([name, own], index) => {
      const first = list.length;
      const needs = Object.values(own.how);
      list.push(...needs);
      owners.push(...needs.map(() => index + 1));
      return { name, skill: own, first, names: Object.keys(own.how) };
    });
    this.list = list;
    this.owners = owners;
    this.stride = list.length + 1;
  }

  /** The number of the skill in the move at `at`. */
  skillOf(plan: readonly number[], at: number): number {
    return this.skillAt < 0 ? 0 : (plan[at + 1 + this.skillAt] ?? 0);
  }

  /** How many numbers a skill can be told. */
  countOf(which: number): number {
    return this.owners.reduce((count, owner) => (owner === which ? count + 1 : count), 0);
  }

  /** What to hold on each tick of the move at `at`. Null when it is over. */
  hold(plan: readonly number[], at: number): () => InputOf<C> | null {
    const own = this.skills[this.skillOf(plan, at) - 1];
    if (own === undefined) {
      const input = this.read(plan, at + 1);
      return () => input;
    }
    const how = this.numbersOf(own.names, plan, at + 1 + own.first, own.first);
    return () => own.skill.play(how);
  }

  /** The numbers of the controls start at `at`. */
  read(plan: readonly number[], at: number): InputOf<C> {
    // Each value comes from the control of the same name, which TypeScript cannot follow through a loop.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return this.numbersOf(this.names, plan, at, 0) as InputOf<C>;
  }

  /** What is held, for people. Controls at rest are left out. */
  describe(plan: readonly number[], at: number): string {
    const own = this.skills[this.skillOf(plan, at) - 1];
    if (own !== undefined) {
      const how = Object.entries(this.numbersOf(own.names, plan, at + 1 + own.first, own.first)).map(([name, value]) => `${name} ${show(value)}`);
      return how.length === 0 ? own.name : `${own.name} (${how.join(', ')})`;
    }
    const words: string[] = [];
    for (const [name, value] of Object.entries(this.read(plan, at + 1))) {
      if (RESTING.includes(value)) continue;
      words.push(value === true ? name : `${name} ${show(value)}`);
    }
    return words.length === 0 ? 'nothing' : words.join(' + ');
  }

  private numbersOf(names: readonly string[], plan: readonly number[], at: number, first: number): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    // Runs for each move of each try, and entries() is slow.
    for (let index = 0; index < names.length; index++) values[names[index] ?? ''] = this.list[first + index]?.read(plan[at + index] ?? 0);
    return values;
  }
}

function show(value: unknown): string {
  return typeof value === 'number' ? String(Number(value.toFixed(2))) : String(value);
}
