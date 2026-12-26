import type { SearchOptions } from '../search/search.types.js';

/** A solid block of the level, only to look at. */
export interface Box {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  /** Any CSS colour. */
  readonly color?: string;
}

/** Which way is up in the game's coordinates. '-y' is what most flat games use: y grows downward. */
export type Up = 'y' | 'z' | '-y';

export interface WatchOptions {
  readonly title?: string;
  /** The level, to see what the player runs into. */
  readonly boxes?: readonly Box[];
  readonly up?: Up;
  /** Width and height of the player. */
  readonly player?: readonly [width: number, height: number];
  readonly search?: SearchOptions;
  readonly pace?: Pace;
}

export type Pace = 'one' | 'slow' | 'fast' | 'best';
export type Layer = 'failed' | 'further' | 'best' | 'places' | 'ends';

export interface Watching {
  /** Stops the search and takes everything off the page. */
  stop(): void;
}
