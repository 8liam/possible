import type { LevelBox, Up } from '../game/game.types.ts';
import type { PersonLimits } from '../person/person.types.ts';
import type { Move } from '../play/move.types.ts';

/** x, y and z of many spots, one after the other. */
export type Path = readonly number[];

export interface PlaceView {
  readonly id: number;
  readonly name: string;
  /** x, y, z of the middle of where players touched it, and the box around that. */
  readonly at: readonly [number, number, number];
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  /** Fewest seconds from the start to here. */
  readonly seconds: number;
  readonly isOnBest: boolean;
}

/** A proven move from one place to another, with nothing touched in between. */
export interface EdgeView {
  readonly from: number;
  readonly to: number;
  /** From touching the first to touching the second. */
  readonly seconds: number;
  /** Part of slightly different plays that still get there. Null when it was not measured. */
  readonly works: number | null;
  readonly isSkip: boolean;
  readonly isOnBest: boolean;
}

/** A move that leaves places out. */
export interface Skip {
  readonly from: number;
  readonly to: number;
  readonly fromName: string;
  readonly toName: string;
  /** Names of the places on the ordinary way. */
  readonly leavesOut: readonly string[];
  readonly seconds: number;
  /** Seconds less than the fastest way without it. */
  readonly saves: number;
  readonly works: number | null;
  /** Changes of controls that only work on one exact tick. Only counted for a person. */
  readonly exact: number;
  readonly isOnBest: boolean;
  /** Why it looks like a bug in the level, like 'leaves the map'. */
  readonly marks: readonly string[];
  readonly path: Path;
}

/** Controls held for some ticks, in words for people. */
export interface MoveView {
  readonly ticks: number;
  readonly held: string;
}

export interface RunView {
  readonly seconds: number;
  readonly ticks: number;
  /** One spot for the start and one after every tick. */
  readonly path: Path;
  /** With a person: what their hand is asked to do. What it really does is in `inputs`. */
  readonly moves: readonly MoveView[];
  /** Places it touches, and the tick at which it does. */
  readonly stops: readonly { readonly place: number; readonly tick: number }[];
  readonly works: number | null;
  /** What the game gets, to play the run again. With a person, that is what comes out of their hand. */
  readonly inputs: readonly Move[];
  /** Is it within every limit of a person? Checked on `inputs`. False when any input was allowed. */
  readonly isOrganic: boolean;
  /** Ticks at which the controls must change exactly, or the run is lost before the next place. Only looked for when a person plays. */
  readonly exact: readonly number[];
}

/** failed: it died. worked: it got from one place to another. nothing: neither. */
export type Ending = 'failed' | 'worked' | 'nothing';

export interface Trail {
  readonly ending: Ending;
  readonly path: Path;
}

/** Something the search learned to do in this game. */
export interface MechanicView {
  /** 'on the ground', 'in the air', 'on a slope' or 'just landed'. */
  readonly where: string;
  /** 'speed', 'height' or 'distance'. */
  readonly gains: string;
  readonly held: string;
  readonly ticks: number;
  /** Average gain, in units of the game (per second for speed). */
  readonly gain: number;
  readonly times: number;
}

/** Everything there is to see at one moment of a search, or of one that was saved. */
export interface Report {
  readonly name: string;
  /** Ticks in a second of the game. */
  readonly rate: number;
  readonly level: { readonly boxes: readonly LevelBox[]; readonly up: Up; readonly isFlat: boolean };
  readonly start: readonly [number, number, number];
  /** The rules in order, the goal last, as boxes to draw. */
  readonly areas: readonly { readonly name: string; readonly min: readonly [number, number, number]; readonly max: readonly [number, number, number] }[];
  /** 'searching' until it ran out of time or was stopped. */
  readonly phase: 'searching' | 'done';
  readonly elapsed: number;
  readonly tries: number;
  readonly ticks: number;
  /** Over the last seconds. */
  readonly triesPerSecond: number;
  readonly ticksPerSecond: number;
  readonly workers: number;
  readonly seed: number;
  /** What a person can do, when only such runs count. Null when any input is allowed. */
  readonly person: PersonLimits | null;
  /** With a person: that the goal can be reached, but not by them, and the input that stands in the way. */
  readonly verdict: string | null;
  /** What it works on now, and why. */
  readonly working: { readonly what: string; readonly why: string };
  readonly best: RunView | null;
  /** Part of the way to the goal that was covered, 1 when it was reached. */
  readonly progress: number;
  /** Each time the best run got faster. */
  readonly history: readonly { readonly elapsed: number; readonly tries: number; readonly seconds: number }[];
  readonly places: readonly PlaceView[];
  readonly edges: readonly EdgeView[];
  /** Most seconds saved first. */
  readonly skips: readonly Skip[];
  readonly mechanics: readonly MechanicView[];
  readonly failures: Readonly<Record<string, number>>;
  /** Things the user should know, like a game that does not repeat itself. */
  readonly warnings: readonly string[];
}

/** What the terminal watches while a search runs. A saved report has the same shape and no trails. */
export interface Watched {
  report(): Report;
  /** Tries since the last call, some of them left out when there are many. */
  trails(): readonly Trail[];
  /** Resolves when the search ends. */
  readonly ended: Promise<void>;
  stop(): void;
}
