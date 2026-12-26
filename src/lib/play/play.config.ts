/** Changes to a plan. */
export const VARY = {
  /** Smallest and largest part by which numbers change. Each try picks its own. */
  smallest: 0.01,
  largest: 0.6,
  /** Changes for each try, about. */
  changes: 2,
  /** How much of that goes to how long moves are held, and to each control. */
  ticks: 0.7,
  values: 0.4,
  /** How often one move is left out, or a new one put in. */
  drop: 0.1,
  add: 0.15,
  /** How often a number starts over somewhere else. */
  fresh: 0.1,
  /** How often another control changes with the first. */
  others: 0.25,
  /** Part of the difference between two good tries that a third one is moved by. */
  blend: [0.3, 0.9],
} as const;

/** Moves that the game does by itself, in games that have some. */
export const SKILLS = {
  /** How often a new move holds bare controls instead. */
  bare: 0.2,
  /** How often a skill goes on until it is over, and how often one that did that is cut short. */
  whole: 0.6,
  sooner: 0.3,
  /** How often a move is replaced by a new one instead of being changed. */
  other: 0.3,
  /** Skills in a row that can not be done before a try gives up. */
  refused: 24,
} as const;

/** The name of the last place on every run. */
export const GOAL = 'goal';
/** What a place is called when the game gives it that name too. Touching it is not the goal. */
export const NOT_GOAL = 'goal (place)';
/** The name of where a run starts, when the game does not name it. */
export const START = 'start';

/** What moves are looked at for. */
export const GAINS = ['speed', 'height', 'distance'] as const;
/** What the player was doing when a move began. */
export const CONTEXTS = ['in the air', 'on the ground', 'on a slope', 'just landed'] as const;
/** Speeds that tell contexts apart, as parts of the usual speed. */
export const PACES = [0.5, 1.15] as const;

export const PLAYER = {
  /** Seconds between two looks at where the player is. Touching something new is always noticed. */
  look: 0.1,
  /** Seconds after touching something that still count as landing. */
  landing: 0.1,
  /** Moments in the air so many seconds before a try fails are not worth going on from. */
  doomed: 0.35,
  /** Seconds a new place must be survived to count. */
  survive: 0.05,
  /** Vertical speed on a surface, as a part of the usual one, that makes it a slope. */
  slope: 0.06,
  /** Moves that end a try sooner than this many seconds before it fails teach nothing. */
  lesson: 0.25,
} as const;

/** How moments are told apart. All speeds are parts of the usual speed. */
export const KEY = {
  /** Cells in the air are so many times larger. */
  air: 2,
  speed: 0.25,
  /** Above the usual speed, each step is this much faster than the one before. */
  faster: 1.2,
  rising: 0.5,
  headings: 8,
  /** Slower players have no heading. */
  slow: 0.2,
} as const;

export const TRAILS = {
  /** Tries that a job hands on to look at. */
  each: 6,
  /** Seconds between two spots of a trail. */
  every: 1 / 20,
} as const;

/** Where the moves of a try come from while it goes on. */
export const GROW = {
  /** How often it uses something it learned, and how often it only changes the last move. */
  mechanic: 0.35,
  goOn: 0.35,
  /** How often a try begins with moves that worked from the same place before. */
  idea: 0.35,
} as const;

/** Moments that an explore job goes on from, right after it found them. */
export const FOOTHOLDS = {
  /** How often it does that, instead of going back to where the job began. */
  often: 0.75,
  /** So many random ones are compared each time. */
  among: 8,
  /** Seconds that each earlier try from a moment costs it. */
  tired: 0.3,
  /** How much the time to a moment counts against the way left. */
  early: 0.5,
} as const;

/** Learning from near misses. */
export const BREED = {
  /** Good tries that are kept. With few, all of them soon look like the first good one. */
  kept: 60,
  /** How often it makes something new, changes one try, or moves one by the difference between two others. The rest joins two. */
  fresh: 0.12,
  change: 0.35,
  blend: 0.4,
  /** How strongly it leans to the best ones. */
  lean: 2,
  /** How often the end of a try only holds on. */
  hold: 0.6,
  /** Seconds without coming closer after which a try gives up. */
  patience: 1,
  /** Seconds that arriving with the usual speed is worth, and the most that speed can be. */
  speedIsWorth: 0.12,
  mostSpeed: 8,
} as const;
/** Tries that got there score below zero, whatever they did, so they come first. */
export const REACHED = 1e6;

export const TUNE = {
  /** Moves that a change covers, at most. */
  moves: 4,
  /** Seconds that a run may go on after its last move. */
  coast: 0.6,
  /** Cells that a changed run may be away from the best one. */
  within: 6,
  /** Ticks that a run costs when it is lost in all plays that start a little off. */
  priceOfLoss: 600,
} as const;

/** Playing a little off, in games that cannot move the player themselves. */
export const OFF = {
  /** Part of the moves that end one tick too early or too late. */
  moves: 0.1,
  /** Seconds longer that it may take. */
  late: 0.25,
} as const;
