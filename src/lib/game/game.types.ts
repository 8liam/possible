import type { Random } from '../../utils/random.ts';
import type { PersonLimits } from '../person/person.types.ts';

/** x, y and z. Leave z out in a flat game. */
export type Point = readonly [x: number, y: number, z?: number];

/** With the third number filled in. */
export type Spot = readonly [x: number, y: number, z: number];

/** How a mouse moves the view. */
export interface MouseUnits {
  /** Most units that it may move in one tick. */
  readonly most: number;
  /** Degrees that one unit turns the view. */
  readonly degrees: number;
  /** Units for one count of the mouse. It can only move by whole counts. */
  readonly count?: number;
}

export type ControlKind<T = unknown> =
  /** `rest` is what it is when nothing is held down. Undefined when there is no such value, like for a weapon. */
  | { readonly is: 'keys'; readonly rest: T | undefined }
  | { readonly is: 'stick' }
  | ({ readonly is: 'mouse' } & MouseUnits);

/**
 * Something the player can press or push. The search only sees numbers: `read`
 * turns one into what the game wants.
 */
export interface Control<T = unknown> {
  /** What the player has in hand. Only `--organic` makes a difference between them. */
  readonly kind: ControlKind<T>;
  pick(random: Random): number;
  /** Something close to this number. */
  vary(value: number, random: Random): number;
  /** The nearest number that the player can really do. */
  fit(value: number): number;
  /** True when a number between two others makes sense, like for a stick. */
  readonly isSmooth: boolean;
  read(value: number): T;
}

export type Controls = Readonly<Record<string, Control>>;
export type InputOf<C extends Controls> = { readonly [K in keyof C]: C[K] extends Control<infer T> ? T : never };

/**
 * Something that takes more than holding keys, like riding a slope or turning
 * toward a ledge. The search says how to do it, and the skill picks the
 * controls for each tick.
 */
export interface Skill<Input = unknown, How extends Controls = Controls> {
  /** What the search may choose, like a side or a distance. */
  readonly how: How;
  /**
   * The controls for the next tick, or null when it is over or can not be done
   * now. It may only depend on `how` and on the game at this moment: a skill is
   * cut in two and put together again, and must do the same then.
   */
  play(how: InputOf<How>): Input | null;
}

/**
 * Your game, seen from outside. The search saves a moment, tries something,
 * and goes back to that moment, many thousands of times.
 */
export interface Game<Saved = unknown, C extends Controls = Controls> {
  /** Ticks in a second. */
  readonly rate: number;
  readonly controls: C;
  /** Made with `skill`. The search uses them next to the bare controls. */
  readonly skills?: Readonly<Record<string, Skill<InputOf<C>>>>;
  /**
   * Everything that matters for what happens next, as plain data: it is sent to
   * other threads. It must not change when the game goes on.
   */
  save(): Saved;
  load(saved: Saved): void;
  /** One tick with these controls held. */
  step(input: InputOf<C>): void;
  position(): Point;
  /** Ends a try. A word or two for why, like 'fell' or 'hit a spike'. */
  failure?(): string | null;
  /**
   * The name of what the player stands on or holds on to, or null in the air.
   * Each name is a place on the map of what is possible. Without this, places
   * are spots where the player neither rises nor falls.
   */
  touching?(): string | null;
  /**
   * What tells two moments in the same place at the same speed apart, like a
   * key that was picked up. A difference of 1 matters.
   */
  details?(): readonly number[];
  /** Puts the player a little off, to see how sturdy a move is. `random.normal(size)` is a good way. */
  nudge?(random: Random): void;
}

/** Two corners. */
export interface Box {
  readonly min: Point;
  readonly max: Point;
}

/** A round area, or a box between two corners. */
export type Area = ({ readonly at: Point; readonly within: number } | Box) & {
  /** Being there only counts while this is true, like standing on the ground. */
  readonly when?: () => boolean;
};

export interface LevelBox extends Box {
  /** 'danger' is drawn in another colour. */
  readonly kind?: 'solid' | 'danger';
}

/** Only for drawing, and to notice runs that leave the map or go through a wall. */
export interface Level {
  readonly boxes?: readonly LevelBox[];
  /** The map. A run that leaves it is marked. */
  readonly bounds?: Box;
  /** Where up is. */
  readonly up?: Up;
}
export type Up = 'y' | '-y' | 'z';

export interface Problem<Saved = unknown, C extends Controls = Controls> {
  readonly name?: string;
  /** Standing where the run starts. */
  readonly game: Game<Saved, C>;
  readonly goal: Area;
  /** Rules: areas that every run must go through, in this order. */
  readonly through?: readonly Area[];
  /** Hints: a way that leads to the goal. No run has to follow it. */
  readonly hints?: readonly Point[];
  readonly level?: Level;
  /** What a person can do in this game, where that is not what is usual. For `--organic`. */
  readonly person?: Partial<PersonLimits>;
}
