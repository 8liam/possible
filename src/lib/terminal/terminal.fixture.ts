import { PERSON } from '../person/person.config.ts';
import type { LevelBox } from '../game/game.types.ts';
import type { EdgeView, Path, PlaceView, Report, RunView, Skip, Trail } from '../report/report.types.ts';
import { spotAt } from './camera.ts';
import type { Corner } from './terminal.types.ts';

/** Two made-up games, to test the terminal and to look at it without a search. */
interface Course {
  readonly name: string;
  readonly up: Report['level']['up'];
  readonly isFlat: boolean;
  readonly rate: number;
  /** Name, where it is, and half its size. */
  readonly places: readonly (readonly [name: string, at: Corner, half: Corner])[];
  readonly dangers: readonly LevelBox[];
  readonly walls: readonly LevelBox[];
  readonly route: readonly number[];
  readonly skips: readonly (readonly [from: number, to: number, works: number | null, ...marks: string[]])[];
  readonly jump: number;
  readonly pace: number;
}

const TOWERS: Course = {
  name: 'Towers',
  up: 'y',
  isFlat: true,
  rate: 60,
  places: [
    ['start', [4, 2, 0], [4, 1, 0]],
    ['low step', [16, 5, 0], [3, 0.5, 0]],
    ['ledge', [27, 9, 0], [4, 0.5, 0]],
    ['old bridge', [41, 9, 0], [6, 0.5, 0]],
    ['spring', [55, 3, 0], [2, 1, 0]],
    ['first tower', [66, 16, 0], [3, 1, 0]],
    ['window', [77, 12, 0], [2, 0.5, 0]],
    ['chain', [88, 18, 0], [1.5, 0.5, 0]],
    ['second tower', [101, 22, 0], [4, 1, 0]],
    ['pipe', [114, 13, 0], [3, 1, 0]],
    ['roof', [127, 17, 0], [5, 0.5, 0]],
    ['flag', [144, 8, 0], [5, 1, 0]],
  ],
  dangers: [
    { min: [20, 0], max: [34, 1.5], kind: 'danger' },
    { min: [58, 0], max: [96, 1.5], kind: 'danger' },
    { min: [106, 0], max: [138, 1.5], kind: 'danger' },
  ],
  walls: [
    { min: [0, 0], max: [150, 0.5] },
    { min: [64, 0], max: [68, 15] },
    { min: [98, 0], max: [104, 21] },
    { min: [140, 0], max: [148, 7] },
  ],
  route: [0, 1, 2, 3, 5, 7, 8, 10, 11],
  skips: [[3, 5, 0.82], [5, 7, 0.31], [8, 10, null, 'goes through a wall', 'leaves the map']],
  jump: 5,
  pace: 18,
};

const ISLANDS: Course = {
  name: 'Islands',
  up: 'z',
  isFlat: false,
  rate: 64,
  places: [
    ['dock', [0, 0, 20], [80, 60, 20]],
    ['rock', [240, 90, 60], [40, 40, 10]],
    ['mast', [420, 40, 140], [20, 20, 90]],
    ['deck', [600, 180, 110], [90, 50, 10]],
    ['light', [820, 380, 220], [40, 40, 110]],
    ['cave', [560, 470, 60], [70, 60, 20]],
    ['cliff', [300, 520, 160], [100, 60, 40]],
    ['bell', [60, 430, 200], [50, 50, 10]],
  ],
  dangers: [],
  walls: [{ min: [-4000, -4000, -10], max: [4000, 4000, 0] }],
  route: [0, 1, 3, 4, 6, 7],
  skips: [[1, 3, 0.64], [4, 6, 0.12, 'leaves the map']],
  jump: 60,
  pace: 300,
};

/** A jump from one spot to another, one spot for every tick. */
function arc(from: Corner, to: Corner, course: Course): number[] {
  const height = course.up === 'z' ? 2 : 1;
  const ticks = Math.max(Math.round((Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / course.pace) * course.rate), 2);
  const path: number[] = [];
  for (let tick = 0; tick <= ticks; tick++) {
    const part = tick / ticks;
    const spot = from.map((start, axis) => start + ((to[axis] ?? 0) - start) * part);
    spot[height] = (spot[height] ?? 0) + Math.sin(part * Math.PI) * course.jump;
    path.push(...spot);
  }
  return path;
}

function topOf(course: Course, id: number): Corner {
  const [, at, half] = course.places[id] ?? ['', [0, 0, 0], [0, 0, 0]];
  return course.up === 'z' ? [at[0], at[1], at[2] + half[2]] : [at[0], at[1] + half[1], at[2]];
}

function jump(course: Course, from: number, to: number): number[] {
  return arc(topOf(course, from), topOf(course, to), course);
}

function seconds(path: Path, rate: number): number {
  return (path.length / 3 - 1) / rate;
}

const HOLDS = ['right', 'right + jump', 'right', ''] as const;

function runOf(course: Course): RunView {
  const path: number[] = [...topOf(course, course.route[0] ?? 0)];
  const stops = [{ place: course.route[0] ?? 0, tick: 0 }];
  const moves: { ticks: number; held: string }[] = [];
  course.route.slice(1).forEach((to, at) => {
    const piece = jump(course, course.route[at] ?? 0, to).slice(3);
    const ticks = piece.length / 3;
    path.push(...piece);
    stops.push({ place: to, tick: path.length / 3 - 1 });
    const part = Math.floor(ticks / HOLDS.length);
    HOLDS.forEach((held, turn) => moves.push({ held, ticks: turn === 0 ? ticks - part * (HOLDS.length - 1) : part }));
  });
  const ticks = path.length / 3 - 1;
  return { seconds: ticks / course.rate, ticks, path, moves, stops, works: 0.27, inputs: [], isOrganic: false, exact: [] };
}

function isStep(course: Course, from: number, to: number): boolean {
  const at = course.route.indexOf(from);
  return at >= 0 && course.route[at + 1] === to;
}

function placesOf(course: Course): PlaceView[] {
  return course.places.map(([name, [x, y, z], half], id) => ({
    id,
    name,
    at: topOf(course, id),
    min: [x - half[0], y - half[1], z - half[2]],
    max: [x + half[0], y + half[1], z + half[2]],
    seconds: id,
    isOnBest: course.route.includes(id),
  }));
}

function edgesOf(course: Course): EdgeView[] {
  const pairs = course.places.slice(1).map((_, at): readonly [number, number] => [at, at + 1]);
  const skips = course.skips.map(([from, to]): readonly [number, number] => [from, to]);
  return [...pairs, ...skips].map(([from, to], at) => ({
    from,
    to,
    seconds: seconds(jump(course, from, to), course.rate),
    works: null,
    isSkip: at >= pairs.length,
    isOnBest: isStep(course, from, to),
  }));
}

function skipsOf(course: Course): Skip[] {
  const name = (id: number): string => course.places[id]?.[0] ?? '';
  return course.skips.map(([from, to, works, ...marks], at) => {
    const path = jump(course, from, to);
    return {
      from,
      to,
      fromName: name(from),
      toName: name(to),
      leavesOut: course.places.slice(from + 1, to).map(([left]) => left),
      seconds: seconds(path, course.rate),
      saves: 3.4 / (at + 1),
      works,
      exact: 0,
      isOnBest: isStep(course, from, to),
      marks,
      path,
    };
  });
}

function reportOf(course: Course): Report {
  const best = runOf(course);
  const places = placesOf(course);
  const goal = places.at(-1);
  const boxes = course.places.map(([, at, half]): LevelBox => ({
    min: [at[0] - half[0], at[1] - half[1], at[2] - half[2]],
    max: [at[0] + half[0], at[1] + half[1], at[2] + half[2]],
  }));
  return {
    name: course.name,
    rate: course.rate,
    level: { boxes: [...course.walls, ...boxes, ...course.dangers], up: course.up, isFlat: course.isFlat },
    start: topOf(course, 0),
    areas: goal ? [{ name: 'goal', min: goal.at, max: [goal.max[0], goal.max[1] + course.jump, goal.max[2] + course.jump] }] : [],
    phase: 'searching',
    elapsed: 48.2,
    tries: 128_431,
    ticks: 9_412_880,
    triesPerSecond: 2664,
    ticksPerSecond: 195_300,
    workers: 8,
    seed: 7,
    person: null,
    verdict: null,
    working: { what: `${course.places[3]?.[0]} to ${course.places[5]?.[0]}`, why: 'few tries went there so far' },
    best,
    progress: 1,
    history: [
      { elapsed: 6.1, tries: 14_010, seconds: best.seconds * 1.9 },
      { elapsed: 9.4, tries: 22_876, seconds: best.seconds * 1.52 },
      { elapsed: 17.8, tries: 45_020, seconds: best.seconds * 1.3 },
      { elapsed: 31, tries: 80_115, seconds: best.seconds * 1.04 },
      { elapsed: 40.5, tries: 105_300, seconds: best.seconds },
    ],
    places,
    edges: edgesOf(course),
    skips: skipsOf(course),
    mechanics: [
      { where: 'on the ground', gains: 'speed', held: 'right', ticks: 12, gain: 7.25, times: 18_211 },
      { where: 'in the air', gains: 'distance', held: 'right + jump', ticks: 31, gain: 11.8, times: 4022 },
      { where: 'just landed', gains: 'height', held: 'jump', ticks: 2, gain: 5.04, times: 913 },
    ],
    failures: { fell: 61_204, 'hit a spike': 22_987, 'ran out of time': 1410 },
    warnings: [],
  };
}

export const flatReport: Report = reportOf(TOWERS);
export const solidReport: Report = reportOf(ISLANDS);

/** The same search, when only runs count that a person can play. */
export function organicReport(report: Report): Report {
  const { best } = report;
  const [, second] = best?.moves ?? [];
  const exact = best && second ? [best.moves[0]?.ticks ?? 0] : [];
  return { ...report, person: PERSON, best: best && { ...best, isOrganic: true, exact }, skips: report.skips.map((skip, at) => ({ ...skip, exact: at })) };
}

/** The same search before it found anything. */
export function earlyReport(report: Report): Report {
  const places = report.places.slice(0, 3);
  return {
    ...report,
    elapsed: 2.4,
    tries: 4310,
    ticks: 391_200,
    best: null,
    progress: 0.24,
    history: [],
    places,
    edges: report.edges.slice(0, 2),
    skips: [],
    mechanics: [],
    failures: { fell: 3021 },
  };
}

/** The same way, but it takes longer. */
export function slower(run: RunView, times: number, rate: number): RunView {
  const ticks = Math.round(run.ticks * times);
  const path = Array.from({ length: ticks + 1 }, (_, tick) => {
    const at = (tick / ticks) * run.ticks;
    const from = spotAt(run.path, Math.floor(at));
    const to = spotAt(run.path, Math.ceil(at));
    return from.map((start, axis) => start + ((to[axis] ?? 0) - start) * (at % 1));
  }).flat();
  return {
    ...run,
    ticks,
    path,
    seconds: ticks / rate,
    moves: run.moves.map((move) => ({ ...move, ticks: Math.round(move.ticks * times) })),
    stops: run.stops.map((stop) => ({ ...stop, tick: Math.round(stop.tick * times) })),
  };
}

/** Tries that nobody made: jumps that start on some place and miss the next one. */
export function inventedTrails(report: Report, amount: number, random: () => number): Trail[] {
  return Array.from({ length: amount }, (): Trail => {
    const edge = report.edges[Math.floor(random() * report.edges.length)];
    const from = report.places.find((place) => place.id === edge?.from);
    const to = report.places.find((place) => place.id === edge?.to);
    if (!from || !to) return { ending: 'nothing', path: [...report.start] };
    const course = report.level.isFlat ? TOWERS : ISLANDS;
    const lift = course.jump;
    const off = (value: number): number => value + (random() - 0.5) * lift * 2;
    const end: Corner = [off(to.at[0]), off(to.at[1]), report.level.isFlat ? 0 : off(to.at[2])];
    const path = arc(from.at, end, { ...course, jump: lift * (0.3 + random()) });
    const chance = random();
    if (chance < 0.15) return { ending: 'worked', path };
    if (chance < 0.4) return { ending: 'nothing', path };
    const [x, y, z] = spotAt(path, path.length / 3 - 1);
    const floor: Corner = report.level.up === 'z' ? [x + lift, y, 0] : [x + lift / 2, 1, z];
    return { ending: 'failed', path: [...path, ...arc([x, y, z], floor, { ...course, jump: 0 })] };
  });
}
