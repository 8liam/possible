import type { Ending } from '../report/report.types.ts';
import type { Action, Paint, Side, Tab, Tone } from './terminal.types.ts';

export const TABS = ['live', 'run', 'skips', 'moves'] as const;
export const SIDES = ['above', 'side', 'front'] as const;

/** On the map, a later one covers an earlier one. */
export const TONES = [
  'text', 'dim', 'faint', 'strong', 'accent', 'warning', 'tab', 'good',
  'fill', 'outline', 'danger', 'edge',
  'nothingOld', 'failedOld', 'workedOld',
  'nothingMid', 'failedMid', 'workedMid',
  'nothing', 'failed', 'worked',
  'area', 'ahead', 'skip', 'best', 'skipOnBest', 'place', 'player',
] as const;

export const PAINTS = {
  text: {},
  strong: { isBold: true },
  dim: { rgb: [134, 142, 156], index: 246 },
  faint: { rgb: [92, 99, 112], index: 241 },
  accent: { rgb: [255, 180, 60], index: 215, isBold: true },
  warning: { rgb: [255, 110, 130], index: 204 },
  good: { rgb: [96, 175, 255], index: 75 },
  tab: { rgb: [255, 180, 60], index: 215, isBold: true, isReversed: true },
  fill: { rgb: [62, 68, 80], index: 238 },
  outline: { rgb: [104, 112, 128], index: 242 },
  danger: { rgb: [176, 78, 140], index: 132 },
  edge: { rgb: [78, 92, 104], index: 240 },
  nothingOld: { rgb: [58, 62, 70], index: 237 },
  nothingMid: { rgb: [84, 89, 98], index: 240 },
  nothing: { rgb: [116, 122, 132], index: 243 },
  failedOld: { rgb: [84, 44, 48], index: 52 },
  failedMid: { rgb: [142, 58, 62], index: 95 },
  failed: { rgb: [222, 84, 84], index: 167 },
  workedOld: { rgb: [38, 66, 98], index: 24 },
  workedMid: { rgb: [58, 110, 168], index: 67 },
  worked: { rgb: [96, 175, 255], index: 75 },
  area: { rgb: [96, 190, 140], index: 72 },
  ahead: { rgb: [120, 128, 142], index: 244 },
  skip: { rgb: [255, 180, 60], index: 215 },
  best: { isBold: true },
  skipOnBest: { rgb: [255, 180, 60], index: 215, isBold: true },
  place: { rgb: [170, 178, 192], index: 249 },
  player: { isBold: true, isReversed: true },
} as const satisfies Record<Tone, Paint>;

export const ACTIONS = [
  'quit', 'stop', 'live', 'run', 'skips', 'moves', 'nextTab', 'lastTab', 'side', 'zoom', 'pause', 'restart',
  'back', 'on', 'farBack', 'farOn', 'lastPlace', 'nextPlace', 'faster', 'slower', 'up', 'down',
] as const;

export const ESC = '\u001B';

/** What terminals send for each key. */
export const KEYS: Readonly<Record<string, Action>> = {
  q: 'quit',
  '\u0003': 'quit',
  s: 'stop',
  '1': 'live',
  '2': 'run',
  '3': 'skips',
  '4': 'moves',
  '\t': 'nextTab',
  [`${ESC}[Z`]: 'lastTab',
  v: 'side',
  z: 'zoom',
  ' ': 'pause',
  r: 'restart',
  [`${ESC}[D`]: 'back',
  [`${ESC}OD`]: 'back',
  [`${ESC}[C`]: 'on',
  [`${ESC}OC`]: 'on',
  [`${ESC}[1;2D`]: 'farBack',
  [`${ESC}[1;2C`]: 'farOn',
  '[': 'lastPlace',
  ']': 'nextPlace',
  '+': 'faster',
  '=': 'faster',
  '-': 'slower',
  [`${ESC}[A`]: 'up',
  [`${ESC}OA`]: 'up',
  k: 'up',
  [`${ESC}[B`]: 'down',
  [`${ESC}OB`]: 'down',
  j: 'down',
};

/** One key: an escape sequence, or a single character. */
export const KEY_PATTERN = new RegExp(`${ESC}\\[[0-9;]*[A-Za-z~]|${ESC}O[A-Z]|[^]`, 'gu');

export const CODES = {
  enter: `${ESC}[?1049h${ESC}[?25l${ESC}[?7l${ESC}[2J`,
  leave: `${ESC}[0m${ESC}[?7h${ESC}[?25h${ESC}[?1049l`,
  wipe: `${ESC}[0m${ESC}[2J`,
  beginFrame: `${ESC}[?2026h`,
  endFrame: `${ESC}[?2026l`,
  plain: `${ESC}[0m`,
} as const;

export const TIMING = {
  framesPerSecond: 12,
  /** Making a report costs the search time, so it is asked for less often than pictures are drawn. */
  secondsBetweenReports: 0.25,
  /** A longer pause than this between two pictures does not make the run jump ahead. */
  longestFrame: 0.5,
} as const;

export const TRAILS = {
  most: 48,
  /** Lines drawn for one trail at most. */
  mostLines: 160,
  freshSeconds: 0.6,
  midSeconds: 1.4,
  goneSeconds: 2.6,
  tones: {
    nothing: ['nothing', 'nothingMid', 'nothingOld'],
    failed: ['failed', 'failedMid', 'failedOld'],
    worked: ['worked', 'workedMid', 'workedOld'],
  } satisfies Record<Ending, readonly [Tone, Tone, Tone]>,
} as const;

export const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 4, 8] as const;
export const NORMAL_SPEED = 3;
export const FAR_TICKS = 10;

export const LAYOUT = {
  leastWidth: 60,
  leastHeight: 16,
  usualWidth: 80,
  usualHeight: 24,
  /** From here on the numbers stand beside the map. */
  wideFrom: 110,
  /** From here on there are empty rows around the picture. */
  tallFrom: 30,
  gap: 2,
  sidebar: { share: 0.34, least: 40, most: 60 },
  chart: { share: 0.22, least: 8, most: 13 },
  bottom: { share: 0.45, least: 6, most: 18 },
  runRows: 5,
  detailRows: 8,
  /** The part of a narrow bottom that the numbers take. */
  numbersShare: 0.54,
  labelWidth: 8,
  mostFailures: 5,
} as const;

export const MAP = {
  /** Below this used part of the space, the map is stretched. */
  leastUse: 0.45,
  mostStretch: 3,
  /** A stretch that is too small to talk about. */
  stretchToTell: 1.05,
  /** How far around the start, the goal and the places the level is shown. */
  marginOfAxis: 0.25,
  marginOfAll: 0.05,
  /** How much longer than wide a level seen from above must be to turn it. */
  turnFrom: 1.5,
  zoom: 3,
  smallest: 1e-6,
  mostEdges: 300,
  mostLabels: 24,
  labelWidth: 18,
} as const;

export const GLYPHS = {
  place: '\u25CB',
  passed: '\u25CF',
  leftOut: '\u00D7',
  player: '\u25C6',
  chosen: '>',
  marked: '!',
  barOn: '\u2501',
  barOff: '\u2500',
} as const;

/** Labels may cover these when there is no empty room. */
export const UNDER_LABELS = ['fill', 'outline', 'danger', 'edge'] as const satisfies readonly Tone[];

export const CUT = '..';
export const BRAILLE = 0x28_00;
/** The bit of each dot, by row and then column. */
export const DOTS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80] as const;
export const DOTS_ACROSS = 2;
export const DOTS_DOWN = 4;

export const TEXT = {
  app: 'possible',
  tabs: { live: 'Live', run: 'Run', skips: 'Skips', moves: 'Moves' } satisfies Record<Tab, string>,
  sides: { above: 'from above', side: 'from the side', front: 'from the front' } satisfies Record<Side, string>,
  start: 'start',
  goal: 'goal',
  notMeasured: 'not measured',
  noRun: 'No run reached the goal yet.',
  noSkips: 'No skips found yet.',
  noSkipsAtAll: 'No skips found.',
  noMechanics: 'Nothing learned yet.',
  failures: 'Why tries fail',
  nothingHeld: 'nothing',
  organic: 'organic',
  exactTick: 'exact tick',
  withinLimits: 'a person can play it',
  brokenLimits: 'breaks a limit of a person',
  onlyOrganic: 'only runs a person can play',
  newerRun: 'A faster run was found. Press r to play it.',
} as const;

/** Shown at the bottom, most needed first. */
export const HELP = {
  live: [],
  run: [['space', 'pause'], ['arrows', 'step'], ['[ ]', 'place'], ['z', 'zoom'], ['+ -', 'speed'], ['r', 'restart'], ['shift', 'by 10']],
  skips: [['up down', 'select'], ['z', 'whole level']],
  moves: [['up down', 'scroll']],
} as const satisfies Record<Tab, readonly (readonly [string, string])[]>;

export const LINES = {
  pollMs: 500,
  secondsBetween: 5,
  /** New skips told one by one at the same moment. */
  mostSkips: 3,
} as const;
