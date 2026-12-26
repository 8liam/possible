import type { Report, RunView, Trail } from '../report/report.types.ts';
import type { ACTIONS, SIDES, TABS, TONES } from './terminal.config.ts';

export type Tab = (typeof TABS)[number];
/** Where the map is seen from. */
export type Side = (typeof SIDES)[number];
/** What a cell is for. The colour follows from it. */
export type Tone = (typeof TONES)[number];
export type Action = (typeof ACTIONS)[number];
export type ColourMode = 'none' | 'indexed' | 'full';

export interface Paint {
  /** Red, green and blue. Without it the terminal's own text colour is used. */
  readonly rgb?: readonly [number, number, number];
  /** The nearest of the 256 colours. */
  readonly index?: number;
  readonly isBold?: boolean;
  readonly isReversed?: boolean;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

export type Segment = readonly [text: string, tone: Tone];
export type Corner = readonly [number, number, number];

export interface Bounds {
  readonly min: Corner;
  readonly max: Corner;
}

export interface Playback {
  /** The run on screen. It stays the same when a faster one is found meanwhile. */
  readonly run: RunView | null;
  /** May lie between two ticks while it plays. */
  readonly tick: number;
  readonly isPlaying: boolean;
  /** Which of the speeds in the config. */
  readonly speed: number;
  readonly isZoomed: boolean;
}

export interface State {
  readonly tab: Tab;
  /** Null until the user picks one. */
  readonly side: Side | null;
  readonly playback: Playback;
  /** The places of the skip that is selected, as they may change order. */
  readonly selected: { readonly from: number; readonly to: number } | null;
  readonly isWholeLevel: boolean;
  readonly scroll: number;
}

export interface AgedTrail {
  readonly trail: Trail;
  /** Seconds since it came in. */
  readonly age: number;
}

/** All that one picture needs. */
export interface Scene {
  readonly report: Report;
  readonly state: State;
  readonly trails: readonly AgedTrail[];
  readonly canStop: boolean;
  readonly isStopping: boolean;
}

export interface TerminalOptions {
  /** The search still runs and can be told to stop, with s or by leaving. */
  readonly canStop?: boolean;
  readonly onQuit?: () => void;
}
