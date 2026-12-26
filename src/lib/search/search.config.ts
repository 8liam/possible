export const DEFAULTS = {
  tries: 50_000,
  tune: 4000,
  seed: 1,
  hold: [0.05, 0.6],
  longest: 1.5,
} as const;

/** The way from the start to the goal is cut into this many cells. */
export const CELLS_ON_THE_WAY = 40;

export const CHOOSE = {
  /** How often it goes on from a moment near the goal instead of one that was hardly tried. */
  near: 0.6,
  /** So many random moments are compared each time. */
  among: 12,
  /** What each earlier try from a moment costs it, as a part of the whole way. */
  tired: 0.04,
  /** What it costs when all tries from a moment failed. Most of those are players who are falling already. */
  doomed: 0.5,
} as const;

export const THINK = {
  /** How often it changes the last part of the run that got closest, and how many steps back that part begins at most. */
  nearMiss: 0.3,
  stepsBack: 5,
  nearMisses: 8,
  /** How often it repeats something that got further before. */
  repeat: 0.45,
  /** How many of those it remembers. */
  memory: 200,
  /** How often the next controls are a change to the last ones, and not all new. */
  goOn: 0.6,
  /** Part of the longest try that the shortest one takes. */
  shortest: 0.25,
} as const;

/** Seconds that a tuned run may go on after its last move. */
export const COAST = 0.5;
/** Ticks to compare when a game is checked. */
export const CHECK_TICKS = 90;
