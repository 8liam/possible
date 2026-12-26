import type { Random } from '../../utils/random.js';

/** x, y and z. Leave z out in a flat game. */
export type Point = readonly [x: number, y: number, z?: number];

/** Something the player can press or push. */
export interface Control<T> {
  pick(random: Random): T;
  /** Something close to this value. */
  vary(value: T, random: Random): T;
}

// Method syntax above makes a Control<boolean> fit here.
export type Controls = Readonly<Record<string, Control<unknown>>>;
export type InputOf<C extends Controls> = { readonly [K in keyof C]: C[K] extends Control<infer T> ? T : never };

/**
 * Your game, seen from outside. The search saves a moment, tries something,
 * and goes back to that moment, thousands of times.
 */
export interface Game<Saved = unknown, C extends Controls = Controls> {
  /** Ticks in a second. */
  readonly rate: number;
  readonly controls: C;
  /** Everything that matters for what happens next. It must not change when the game goes on. */
  save(): Saved;
  load(saved: Saved): void;
  /** One tick with these controls held. */
  step(input: InputOf<C>): void;
  position(): Point;
  /** Ends a try. A word or two for why, like 'fell' or 'hit a spike'. */
  failure?(): string | null;
  /**
   * What tells two moments in the same place apart, like speed or keys held.
   * Scale the numbers so that a difference of 1 matters.
   */
  details?(): readonly number[];
}

/** A round area, or a box between two corners. */
export type Area = (
  | { readonly at: Point; readonly within: number }
  | { readonly min: Point; readonly max: Point }
) & {
  /** Being there only counts while this is true, like standing on the ground. */
  readonly when?: () => boolean;
};

export interface Problem<Saved = unknown, C extends Controls = Controls> {
  /** Standing where the run starts. */
  readonly game: Game<Saved, C>;
  readonly goal: Area;
  /** Places to go through first, in this order. They make a long way much easier to find. */
  readonly through?: readonly Area[];
}

export interface SearchOptions {
  /** Gives up after this many. */
  readonly tries?: number;
  /** Tries to spend on making a found run faster. */
  readonly tune?: number;
  readonly seed?: number;
  /** Two moments closer than this are the same place. By default a 40th of the way. */
  readonly cell?: number;
  /** Shortest and longest time that controls are held, in seconds. */
  readonly hold?: readonly [shortest: number, longest: number];
  /** Longest try, in seconds. */
  readonly longest?: number;
}

/** Controls held for a number of ticks. */
export interface Move<Input = unknown> {
  readonly input: Input;
  readonly ticks: number;
}

/** A way from the start to somewhere. */
export interface Run<Input = unknown> {
  readonly moves: readonly Move<Input>[];
  readonly ticks: number;
  readonly seconds: number;
  /** x, y and z after each tick, one after the other. The first three are the start. */
  readonly path: readonly number[];
}

/**
 * made up: new. repeated: something that got further elsewhere, with changes.
 * near miss: the closest run so far, with changes. tuned: a run that got to the goal, with changes.
 */
export type Idea = 'made up' | 'repeated' | 'near miss' | 'tuned';
/** reached: got to the goal. further: somewhere new, or there sooner. nothing: somewhere it had been. */
export type Ending = 'reached' | 'further' | 'nothing' | 'failed';

export interface Try<Input = unknown> {
  readonly number: number;
  readonly idea: Idea;
  readonly ending: Ending;
  /** What `failure` said. */
  readonly failure: string | null;
  /** Seconds into the run at which the try began. */
  readonly from: number;
  /** x, y and z after each tick of this try, from where it began. */
  readonly path: readonly number[];
  /** Areas passed, the goal included. */
  readonly passed: number;
  /** Shortest way left to the goal that any try has got to. */
  readonly closest: number;
  /** Different places it can go on from. */
  readonly places: number;
  /** x, y, z and seconds into the run, for each new place that this try found. */
  readonly discoveries: readonly number[];
  /** Set when this try made the best run. */
  readonly best: Run<Input> | null;
}

export interface Result<Input = unknown> {
  readonly found: boolean;
  /** The fastest one to the goal. Without one, the one that got closest. */
  readonly run: Run<Input>;
  readonly tries: number;
  /** The way that was left at the closest point. 0 when it was found. */
  readonly closest: number;
  /** How often tries failed, for each reason. */
  readonly failures: Readonly<Record<string, number>>;
}
