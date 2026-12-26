export const DEFAULTS = {
  seed: 1,
  /** Shortest and longest time that controls are held, in seconds. */
  hold: [0.03, 0.7],
  /** Longest try, in seconds, from the moment it goes on from. */
  longest: 2.5,
  tries: 200_000,
} as const;

/** Measures how big and fast things are, before the search. */
export const MEASURE = {
  tries: 120,
  seconds: 1.5,
  /** Part of all speeds that are below the usual one. */
  usual: 0.95,
  /** Seconds at the usual speed that make one cell. */
  cell: 0.25,
  /** Ticks to compare when it checks that a game repeats itself. */
  check: 120,
} as const;

export const JOB = {
  /** Ticks of the game for each job. Enough that talking about it costs little. */
  ticks: 16_000,
  /** The same for a job that looks around. Many small ones begin at many different moments. */
  mapTicks: 4000,
  /** The same for a tune job, times the length of the run: it plays all of that each time. */
  tuneRuns: 24,
  /** Results between two looks at what is worth trying. */
  refresh: 16,
  /** Jobs that each worker has waiting. */
  ahead: 2,
} as const;

/** Parts of the work that go to each kind of job, before and after a run was found. */
export const SHARES = {
  before: { explore: 0.7, link: 0.3, tune: 0 },
  after: { explore: 0.15, link: 0.25, tune: 0.6 },
} as const;

export const EXPLORE = {
  /** How often it goes on from a promising moment instead of one that was hardly tried. */
  promising: 0.6,
  /** So many random moments are compared each time. */
  among: 24,
  /** Seconds that each earlier job from a moment costs it, and one from the same place. */
  tired: 0.5,
  worn: 0.03,
  /** How much the time to a moment counts against the way left, while no run got to the goal. */
  early: 0.3,
  /** Once a run was found, places that are not well known yet get this many jobs to look around, this often. */
  looks: 24,
  mapping: 0.35,
  /** The same when all of them are known. */
  mapped: 0.05,
  /** Moves that worked before to begin with. */
  ideas: 6,
  /** Places whose nearest miss is noted on the way. */
  targets: 6,
} as const;

export const LINK = {
  /** Moments of a place that one job goes on from. */
  starts: 8,
  /** Random moments to pick those from. */
  among: 40,
  /** Ticks without coming closer after which it forgets the good tries of a pair and starts over: they all look the same by then. */
  restart: 300_000,
  /** Places compared with all others at each look. */
  places: 220,
  /** Pairs to choose the next job from. */
  shortlist: 48,
  /** Cells by which a miss makes a pair about a third as likely. */
  near: 3,
  /** Part of the way between two places that counts as a miss before anyone tried. */
  untried: 0.5,
  /** Ticks without coming closer that make a pair half as good. */
  stale: 60_000,
  /** A miss has to shrink by this part to count as closer. */
  closer: 0.03,
  /** How likely it is that a proven move can be done better, and by how much. */
  proven: 0.3,
  better: 0.06,
  /** Seconds that the least move takes. */
  least: 0.1,
  /** Seconds that the goal counts as being away while no run got there. */
  goal: 10,
  /** Rules that may be met on the way of one move. */
  passes: 1,
  /** Times the straight time that a try may take, and seconds on top. */
  slack: 3,
  extra: 1.2,
} as const;

export const TUNE_PLAN = {
  /** Seconds of the run that one job may change. */
  window: 3,
  /** How often it works on a run that was put together from a faster way to a place. */
  spliced: 0.6,
  /** Of those it keeps this many. */
  splices: 12,
  /** Seconds before the spot where such a run is lost that may be to blame. */
  back: 1.2,
  /** Ticks without getting further after which one is dropped. */
  stale: 400_000,
  /** Plays that start a little off, for each change, when a safe run is wanted. */
  plays: 12,
  /** How often it uses them. The other jobs only look for speed, and what they find is checked after. */
  careful: 0.4,
} as const;

export const CHECKS = {
  /** Plays to measure how often a move works. */
  plays: 40,
  /** Jobs between two of them. */
  every: 12,
} as const;

/** Spots that are remembered of each place. */
export const SPOTS = { most: 32, apart: 0.8 } as const;
/** Above this many moments the worst are dropped. */
export const MOST_MOMENTS = 60_000;
/** The best run may be beaten by a player who is so many times faster than the fastest seen. */
export const FASTER = 1.25;

export const MECHANICS = {
  /** Kept for each context and gain. */
  kept: 4,
  /** Times it was used before its average counts. */
  sure: 5,
  /** Until then the first gain counts this much. */
  doubt: 0.5,
  /** Times it was used before people are told. */
  told: 20,
} as const;

export const SKIPS = {
  /** Most that are listed, and moves that are looked at. */
  most: 40,
  looked: 200,
  /** A run with the move may be this many times as slow as the best one. */
  slower: 1.15,
  /** Places so many cells from the goal are part of it. */
  end: 0.5,
} as const;

export const SKIP_MARKS = {
  /** Cells outside the map that a run may be. */
  outside: 1,
  /** Units, as part of a cell, that a spot must be inside a wall. */
  inside: 0.25,
  /** Times the fastest speed that a player may move in one tick. */
  jump: 3,
} as const;

/** What goes into the file. */
export const KEEP = {
  /** Moments of each place. */
  moments: 4,
  /** Runs that one job plays again. */
  each: 40,
} as const;
