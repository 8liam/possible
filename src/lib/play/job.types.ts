import type { Bounds } from '../game/areas.ts';
import type { Spot } from '../game/game.types.ts';
import type { Trail } from '../report/report.types.ts';
import type { Plan } from './plan.ts';

/** How big and how fast things are in this game. Measured once, before the search. */
export interface Scale {
  /** Speed of a player who does something, not much above what running gives. */
  readonly speed: number;
  /** Two spots closer than this are the same. */
  readonly cell: number;
  /** Which of x, y and z goes up, and 1 or -1 for which way. */
  readonly upAxis: 0 | 1 | 2;
  readonly upSign: 1 | -1;
  readonly isFlat: boolean;
}

/** A moment to go on from. */
export interface Start {
  readonly id: number;
  /** The game at this moment, or some moves before it. */
  readonly saved: unknown;
  /** Those moves. Empty when `saved` is the moment itself. */
  readonly lead: Plan;
  /** Where the player must be after them. */
  readonly at: Spot;
  /** Ticks since the start of the run. */
  readonly tick: number;
  /** Rules that were met. */
  readonly passed: number;
  /** The last place that was touched, and when. */
  readonly last: string;
  readonly lastPassed: number;
  readonly lastTick: number;
}

/** A place to try to get to. */
export interface Target {
  readonly id: number;
  readonly name: string;
  readonly passed: number;
  readonly box: Bounds;
  /** x, y and z of some spots where players touched it. */
  readonly spots: readonly number[];
}

/** A try that is worth changing. */
export interface Elite {
  /** Which of the starts it goes on from. */
  readonly start: number;
  readonly plan: Plan;
  /** Lower is better. Below zero when it got there. */
  readonly score: number;
}

/** Moves that did something for the player. */
export interface Mechanic {
  readonly id: number;
  readonly context: number;
  readonly plan: Plan;
}

interface JobBase {
  readonly number: number;
  readonly seed: number;
  /** Ends after this many ticks of the game. */
  readonly budget: number;
  /** Longest try, in ticks. */
  readonly longest: number;
  /** Ticks of the best run. A try that cannot be faster is over. */
  readonly best: number;
  /** Fastest speed seen, for how soon the goal could be reached. */
  readonly topSpeed: number;
  readonly mechanics: readonly Mechanic[];
}

/** Goes on from a moment to wherever it leads. */
export interface ExploreJob extends JobBase {
  readonly kind: 'explore';
  readonly start: Start;
  /** Moves that worked from the same place before. */
  readonly ideas: readonly Plan[];
  /** Goes on from what it finds on the way, too. Without it all tries begin at the start. */
  readonly isRoaming: boolean;
  /** Notes how close each try came to these, too. */
  readonly targets: readonly Target[];
}

/** Tries to get from a place to another one, and to do it well. */
export interface LinkJob extends JobBase {
  readonly kind: 'link';
  readonly starts: readonly Start[];
  readonly target: Target;
  readonly elites: readonly Elite[];
}

/** A path to stay close to. */
export interface Guide {
  /** x, y and z after each tick. */
  readonly path: readonly number[];
  /** The try is over when it is further away than this. */
  readonly within: number;
  /** Ticks of the try before which it may be anywhere. */
  readonly after: number;
  /** Ticks that the try is ahead of the path. */
  readonly ahead: number;
}

/** Changes a whole run to make it faster, or to make it work at all. */
export interface TuneJob extends JobBase {
  readonly kind: 'tune';
  readonly start: Start;
  readonly plan: Plan;
  /** Ticks into the plan where changes may begin, and end. */
  readonly from: number;
  readonly to: number;
  /** For a run that is lost on the way: ticks before that spot that may be to blame. */
  readonly back: number;
  /** The best run, to see how far along it a try gets. */
  readonly guide: Guide;
  /** What the plan scored before. Null when nobody played it yet. */
  readonly score: number | null;
  /** Plays that start a little off for each change. 0 only looks at speed. */
  readonly plays: number;
}

/** Plays moves again as they are, and then a little off. */
export interface MeasureJob extends JobBase {
  readonly kind: 'measure';
  readonly start: Start;
  readonly plan: Plan;
  /** The place it must end at. */
  readonly place: string;
  /** Stops when more plays than this were lost. */
  readonly mostLost: number;
  /** Where the run touches something new, in ticks of the plan. With these, it looks for moves that only work on one exact tick. */
  readonly stops: readonly { readonly name: string; readonly tick: number }[];
  readonly plays: number;
}

/** Plays runs that were saved in a file, to know again what they touched. */
export interface ReplayJob extends JobBase {
  readonly kind: 'replay';
  readonly start: Start;
  readonly plans: readonly Plan[];
}

export type Job = ExploreJob | LinkJob | TuneJob | MeasureJob | ReplayJob;

/** Being somewhere, and how. */
export interface Arrival {
  readonly key: number;
  readonly start: number;
  readonly plan: Plan;
  readonly tick: number;
  readonly passed: number;
  /** What the player touched, or null in the air. */
  readonly place: string | null;
  readonly last: string;
  readonly lastPassed: number;
  readonly lastTick: number;
  readonly at: Spot;
  readonly speed: number;
}

/** One place touched right after another. */
export interface Sighting {
  readonly from: string;
  readonly fromPassed: number;
  readonly to: string;
  readonly toPassed: number;
  /** From touching the first to touching the second. */
  readonly ticks: number;
  readonly start: number;
  /** From the start to touching the second. */
  readonly plan: Plan;
  /** Ticks of the run when it touched the first. */
  readonly leftAt: number;
  readonly at: Spot;
  times: number;
}

export interface Miss {
  readonly target: number;
  readonly start: number;
  readonly miss: number;
  readonly plan: Plan;
}

/** What a move did, to learn from. */
export interface Lesson {
  readonly context: number;
  /** Index into GAINS. */
  readonly gains: number;
  readonly gain: number;
  readonly plan: Plan;
}

/** How a known mechanic did when it was used again. */
export interface Practice {
  readonly id: number;
  /** One number for each of GAINS, added up. */
  readonly gain: readonly [number, number, number];
  readonly times: number;
}

export interface JobResult {
  readonly number: number;
  readonly tries: number;
  readonly ticks: number;
  /** The game at the moments that this job had to play up to. */
  readonly saved: readonly { readonly id: number; readonly saved: unknown }[];
  /** Moments that were somewhere else when they were played again. */
  readonly strays: readonly number[];
  readonly arrivals: readonly Arrival[];
  readonly sightings: readonly Sighting[];
  readonly misses: readonly Miss[];
  readonly elites: readonly Elite[];
  readonly lessons: readonly Lesson[];
  readonly practice: readonly Practice[];
  readonly topSpeed: number;
  readonly failures: Readonly<Record<string, number>>;
  readonly trails: readonly Trail[];
  /** Tune jobs: the best plan and what it scored. */
  readonly tuned: Tuned | null;
  /** Measure jobs. */
  readonly measured: Measured | null;
}

export interface Tuned {
  readonly plan: Plan;
  readonly score: number;
  /** Ticks to the goal, with a part of one. */
  readonly time: number;
  /** Null when it does not get to the goal. */
  readonly ticks: number | null;
  /** Part of the plays that got to the goal. */
  readonly works: number;
  /** Ticks into the plan at which the try was over. */
  readonly lostAt: number;
}

export interface Measured {
  /** False when it did not even work the way it was found. */
  readonly isTrue: boolean;
  readonly works: number;
  /** Ticks at which the controls must change exactly: one earlier or later and the next stop is missed. */
  readonly exact: readonly number[];
  /** Played as it was found. */
  readonly path: readonly number[];
}
