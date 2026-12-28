import { Hash, hashText } from '../../utils/hash.ts';
import type { Random } from '../../utils/random.ts';
import { distance, spotOf, wayToBox } from '../game/areas.ts';
import type { Route } from '../game/areas.ts';
import { Hands } from '../game/controls.ts';
import type { Controls, Game, Problem, Spot } from '../game/game.types.ts';
import type { Ending, Trail } from '../report/report.types.ts';
import type { Arrival, Guide, JobResult, Lesson, Miss, Scale, Sighting, Start, Target } from './job.types.ts';
import type { Footholds } from './footholds.ts';
import { cutPlan } from './plan.ts';
import type { Plan } from './plan.ts';
import { CONTEXTS, FOOTHOLDS, GAINS, GOAL, KEY, NOT_GOAL, PACES, PLAYER, SKILLS, TRAILS } from './play.config.ts';

/** What the player touches. Only the search itself may say that it is the goal. */
export function touchedIn(game: Pick<Game, 'touching'>): string | null {
  const name = game.touching?.() ?? null;
  return name === GOAL ? NOT_GOAL : name;
}

/** Adds moves to a plan while it is played. */
export interface Grower {
  /** `context` is what the player does now. Adds at least one move. */
  grow(plan: number[], context: number): void;
  /** Known mechanics that it put into this plan, and at which number of it. */
  readonly used: readonly { readonly id: number; readonly first: number; readonly length: number }[];
}

/** A moment inside a plan to play the rest from. */
export interface Mark {
  readonly saved: unknown;
  /** Which number of the plan comes next, and how many ticks were before it. */
  readonly at: number;
  readonly ticks: number;
  readonly passed: number;
  readonly last: string;
  readonly lastPassed: number;
  readonly lastTick: number;
  /** The plan that led here. Up to `at` it says how long each move really took. */
  readonly played: Plan;
}

export interface TryOptions {
  /** Ticks after which the try is over. */
  readonly longest: number;
  readonly best: number;
  readonly topSpeed: number;
  /** Goes on when the plan is over. Without it the try ends there. */
  readonly grower?: Grower;
  /** The try is over when it gets to this one. */
  readonly target?: Target;
  /** Gives up when it has not come closer to the target for this many ticks. */
  readonly patience?: number;
  readonly nudge?: Random;
  readonly guide?: Guide;
  /** Where to begin in the plan. */
  readonly from?: Mark;
  /** Gets the moments after each move that are worth going on from. */
  readonly footholds?: Footholds;
  /** Gets the game at the start of each move between two ticks. */
  readonly marks?: { readonly list: Mark[]; readonly from: number; readonly to: number };
}

export interface Outcome {
  readonly ticks: number;
  readonly failure: string | null;
  readonly isAtGoal: boolean;
  readonly isAtTarget: boolean;
  /** How close it came to the target, and after how many ticks. */
  readonly miss: number;
  readonly missTicks: number;
  readonly speed: number;
  /** Where in the last tick the goal was reached, from 0 to 1. */
  readonly part: number;
  /** Ticks of the guide that it kept up with. */
  readonly along: number;
}

interface Seen extends Omit<Arrival, 'plan'> {
  readonly ticks: number;
}

interface Sight extends Omit<Sighting, 'plan'> {
  readonly held: number;
}

interface Taught {
  readonly context: number;
  readonly gains: readonly [number, number, number];
  readonly first: number;
  readonly ticks: number;
  readonly endedAt: number;
}

interface Kept<T> {
  readonly value: T;
  readonly plan: Plan;
}

const NONE = -1;
/** A try may be this many times as fast as the path it follows. */
const GUIDE_LOOKS = 3;

export function contextOf(kind: number, speed: number, scale: Scale): number {
  const pace = speed < scale.speed * PACES[0] ? 0 : speed < scale.speed * PACES[1] ? 1 : 2;
  return kind * (PACES.length + 1) + pace;
}

/** The number of different contexts. */
export const CONTEXT_COUNT = CONTEXTS.length * (PACES.length + 1);

/**
 * Plays tries in one game and writes down everything they touched, whatever
 * they were meant for.
 */
export class Player<Saved, C extends Controls> {
  readonly hands: Hands<C>;
  readonly stride: number;
  readonly scale: Scale;
  readonly route: Route;
  private readonly game: Game<Saved, C>;
  private readonly hash = new Hash();
  private readonly names = new Map<string, number>();
  private readonly look: number;
  private readonly landing: number;
  private readonly origin: Spot;
  private readonly side: 0 | 1 | 2;
  private readonly depth: 0 | 1 | 2;
  /** The path of the last try, from the first tick on. */
  readonly path: number[] = [];

  // What the current job has seen.
  private arrivals = new Map<number, Kept<Seen>>();
  private sightings = new Map<string, Kept<Sight>>();
  private misses = new Map<number, Miss>();
  private lessons = new Map<number, Lesson>();
  private practice = new Map<number, { gain: [number, number, number]; times: number }>();
  private failures: Record<string, number> = {};
  private trails: Trail[] = [];
  private saved: { id: number; saved: unknown }[] = [];
  private strays: number[] = [];
  private tries = 0;
  private ticks = 0;
  private topSpeed = 0;

  constructor({ game }: Problem<Saved, C>, route: Route, scale: Scale, origin: Spot) {
    this.game = game;
    this.route = route;
    this.scale = scale;
    this.origin = origin;
    this.hands = new Hands(game);
    this.stride = this.hands.stride;
    this.look = Math.max(1, Math.round(PLAYER.look * game.rate));
    this.landing = Math.max(1, Math.round(PLAYER.landing * game.rate));
    this.side = scale.upAxis === 0 ? 1 : 0;
    this.depth = scale.upAxis === 2 ? 1 : 2;
  }

  begin(): void {
    this.arrivals = new Map();
    this.sightings = new Map();
    this.misses = new Map();
    this.lessons = new Map();
    this.practice = new Map();
    this.failures = {};
    this.trails = [];
    this.saved = [];
    this.strays = [];
    this.tries = 0;
    this.ticks = 0;
    this.topSpeed = 0;
  }

  get canNudge(): boolean {
    return this.game.nudge !== undefined;
  }

  get played(): number {
    return this.ticks;
  }

  finish(): Omit<JobResult, 'number' | 'elites' | 'tuned' | 'measured'> {
    const { stride } = this;
    return {
      tries: this.tries,
      ticks: this.ticks,
      saved: this.saved,
      strays: this.strays,
      arrivals: [...this.arrivals.values()].map(({ value: { ticks, ...seen }, plan }) => ({ ...seen, plan: cutPlan(plan, stride, ticks) })),
      sightings: [...this.sightings.values()].map(({ value: { held, ...sight }, plan }) => ({ ...sight, plan: cutPlan(plan, stride, held) })),
      misses: [...this.misses.values()],
      lessons: [...this.lessons.values()],
      practice: [...this.practice].map(([id, { gain, times }]) => ({ id, gain, times })),
      topSpeed: this.topSpeed,
      failures: this.failures,
      trails: this.trails,
    };
  }

  /** The game at a moment, as this game wants it. Null when it did not get there again. */
  open(start: Start): Saved | null {
    const { game } = this;
    // It was made by save() of the same game, here or in another thread.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const saved = start.saved as Saved;
    if (start.lead.length === 0) return saved;
    game.load(saved);
    this.hold(start.lead);
    if (distance(spotOf(game.position()), start.at) !== 0) {
      this.strays.push(start.id);
      return null;
    }
    const opened = game.save();
    this.saved.push({ id: start.id, saved: opened });
    return opened;
  }

  /** Plays a plan and looks at nothing. */
  private hold(plan: Plan): void {
    for (let at = 0; at < plan.length; at += this.stride) {
      const next = this.hands.hold(plan, at);
      const held = Math.abs(plan[at] ?? 0);
      for (let tick = 0; tick < held; tick++) {
        const input = next();
        // It went another way than the last time. open() sees that.
        if (input === null) break;
        this.game.step(input);
      }
      this.ticks += held;
    }
  }

  /**
   * One try. `plan` grows when there is a grower, so it must be a new list for
   * each try: what was seen keeps it.
   */
  play(start: Start, saved: Saved, plan: number[], options: TryOptions, targets: readonly Target[] = []): Outcome {
    const { game, route, scale, stride, look, path } = this;
    const { target, grower, longest, best, topSpeed, from, marks, guide, footholds, patience = Infinity } = options;
    const { rate } = game;
    const { upAxis, upSign } = scale;
    // Marks come from save() as well.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    game.load(from === undefined ? saved : (from.saved as Saved));
    if (options.nudge !== undefined) game.nudge?.(options.nudge);
    // A skill that was over sooner on the way here still has its old length in this plan. Ticks
    // that nobody played would make a cut of it end too early.
    if (from !== undefined) for (let index = 0; index < from.at; index += stride) plan[index] = from.played[index] ?? 0;
    // Getting marks only repeats a run that was counted before.
    if (marks === undefined) this.tries++;
    path.length = 0;

    let [x, y, z] = spotOf(game.position());
    let [beforeX, beforeY, beforeZ] = [x, y, z];
    path.push(x, y, z);
    let { passed, last, lastTick } = from ?? start;
    let { lastPassed } = from ?? start;
    let touch = this.touching(0, 0);
    let touchedAt = -Infinity;
    let level = 0;
    let vertical = 0;
    let speed = 0;
    let failure: string | null = null;
    let isAtGoal = false;
    let isAtTarget = false;
    let part = 1;
    let miss = Infinity;
    let missTicks = 0;
    const begun = from?.ticks ?? 0;
    let ticks = begun;
    let along = guide === undefined ? begun : Math.max(begun, guide.after) + guide.ahead;
    let fastest = 0;
    const seen: Seen[] = [];
    const sights: Sight[] = [];
    const taught: Taught[] = [];
    const near = targets.map(() => Infinity);
    const nearTicks = targets.map(() => 0);
    let at = from?.at ?? 0;
    let refused = 0;

    trying: for (;;) {
      if (at >= plan.length) {
        if (grower === undefined || ticks >= longest) break;
        grower.grow(plan, contextOf(this.kindOf(touch, vertical, ticks - touchedAt), speed, scale));
      }
      if (marks !== undefined && ticks >= marks.from && ticks <= marks.to) {
        marks.list.push({ saved: game.save(), at, ticks, passed, last, lastPassed, lastTick, played: plan });
      }
      const next = this.hands.hold(plan, at);
      const planned = plan[at] ?? 1;
      const held = planned < 0 ? Infinity : planned;
      const context = contextOf(this.kindOf(touch, vertical, ticks - touchedAt), speed, scale);
      const [fromX, fromY, fromZ, fromSpeed, fromTicks] = [x, y, z, speed, ticks];
      for (let tick = 0; tick < held; tick++) {
        if (ticks >= longest) break trying;
        const input = next();
        if (input === null) {
          // What comes next goes on from here, so the plan says how long it was this time.
          plan[at] = planned < 0 ? -tick : tick;
          break;
        }
        game.step(input);
        ticks++;
        // When the try ends now, the skill was cut short after so many ticks.
        if (planned < 0) plan[at] = tick + 1;
        beforeX = x;
        beforeY = y;
        beforeZ = z;
        const spot = game.position();
        x = spot[0];
        y = spot[1];
        z = spot[2] ?? 0;
        path.push(x, y, z);
        failure = game.failure?.() ?? null;
        if (failure !== null) break trying;
        const here: Spot = [x, y, z];
        const passedNow = route.pass(passed, here);

        vertical = (upAxis === 1 ? y - beforeY : upAxis === 2 ? z - beforeZ : x - beforeX) * upSign * rate;
        level = vertical === 0 ? level + 1 : 0;
        const touchNow = this.touching(level, vertical);
        const isNew = touchNow !== null && touchNow !== touch;
        if (isNew) touchedAt = ticks;
        touch = touchNow;
        if (isNew || passedNow !== passed || ticks % look === 0) {
          const velocity: Spot = [(x - beforeX) * rate, (y - beforeY) * rate, (z - beforeZ) * rate];
          speed = this.speedNow();
          if (speed > fastest) fastest = speed;
          passed = passedNow;
          if (route.isDone(passed)) {
            isAtGoal = true;
            const left = route.ahead(passed - 1, [beforeX, beforeY, beforeZ]);
            const moved = Math.hypot(x - beforeX, y - beforeY, z - beforeZ);
            part = moved > 0 ? Math.min(1, left / moved) : 1;
          }
          const place = isAtGoal ? GOAL : touch;
          const now = start.tick + ticks;
          if (place !== null && (place !== last || passed !== lastPassed)) {
            sights.push({
              from: last, fromPassed: lastPassed, to: place, toPassed: passed, ticks: now - lastTick, start: start.id, held: ticks, leftAt: lastTick, at: here, times: 1,
            });
            last = place;
            lastTick = now;
            lastPassed = passed;
          }
          seen.push({ key: this.keyOf(passed, place, here, velocity, vertical, speed), start: start.id, ticks, tick: now, passed, place, last, lastPassed, lastTick, at: here, speed });
          if (isAtGoal) {
            at += stride;
            break trying;
          }
          if (target !== undefined && touch === target.name && passed >= target.passed) {
            isAtTarget = true;
            miss = 0;
            missTicks = ticks;
            break trying;
          }
          if (guide !== undefined && ticks > guide.after) {
            along = followed(guide, along, here, look);
            if (along < 0) {
              along = -along;
              break trying;
            }
          }
          if (now + (route.shortest(passed, here) / topSpeed) * rate >= best) break trying;
          for (let index = 0; index < targets.length; index++) {
            const other = targets[index];
            if (other === undefined || wayToBox(other.box, here) >= (near[index] ?? 0)) continue;
            near[index] = missOf(other, here, scale.cell);
            nearTicks[index] = ticks;
          }
        }
        if (target !== undefined && wayToBox(target.box, here) < miss) {
          const by = missOf(target, here, scale.cell);
          if (by < miss) {
            miss = by;
            missTicks = ticks;
          }
        }
        if (ticks - missTicks > patience) break trying;
      }
      if (ticks === fromTicks) {
        refused++;
        if (refused > SKILLS.refused) break;
        at += stride;
        continue;
      }
      refused = 0;
      speed = this.speedNow();
      const rise = (upAxis === 1 ? y - fromY : upAxis === 2 ? z - fromZ : x - fromX) * upSign;
      taught.push({
        context,
        // Distance only counts when it is more than just going on would give.
        gains: [speed - fromSpeed, rise, this.along(x - fromX, y - fromY, z - fromZ) - (fromSpeed * (ticks - fromTicks)) / rate],
        first: at,
        ticks: ticks - fromTicks,
        endedAt: ticks,
      });
      at += stride;
      if (footholds !== undefined) {
        const here: Spot = [x, y, z];
        const key = this.keyOf(passed, touch, here, [(x - beforeX) * rate, (y - beforeY) * rate, (z - beforeZ) * rate], vertical, speed);
        if (footholds.wants(key, ticks)) {
          const cost = ticks * FOOTHOLDS.early + (route.left(passed, here) / scale.speed) * rate;
          footholds.note(key, { saved: game.save(), at, ticks, passed, last, lastPassed, lastTick, played: plan }, plan, cost);
        }
      }
    }

    footholds?.settle(failure === null ? Infinity : ticks - PLAYER.doomed * rate);
    this.ticks += ticks - begun;
    if (fastest > this.topSpeed) this.topSpeed = fastest;
    if (failure !== null) this.failures[failure] = (this.failures[failure] ?? 0) + 1;
    // A nudged try did not start where its moment is, so nothing it saw can be found again.
    if (options.nudge === undefined && marks === undefined) {
      this.keep(seen, sights, plan, failure === null ? Infinity : ticks);
      this.learn(taught, plan, failure === null ? Infinity : ticks);
      if (grower !== undefined) this.practise(grower.used, taught);
      for (const [index, { id }] of targets.entries()) this.noteMiss(id, start.id, near[index] ?? Infinity, plan, nearTicks[index] ?? 0);
      this.show(failure !== null ? 'failed' : isAtTarget || isAtGoal || sights.length > 0 ? 'worked' : 'nothing');
    }
    return { ticks, failure, isAtGoal, isAtTarget, miss, missTicks, speed, part, along };
  }

  /** How known mechanics did that were used on purpose. */
  private practise(used: Grower['used'], taught: readonly Taught[]): void {
    for (const { id, first, length } of used) {
      const gain: [number, number, number] = [0, 0, 0];
      let ticks = 0;
      for (const one of taught) {
        if (one.first < first || one.first >= first + length) continue;
        for (let index = 0; index < gain.length; index++) gain[index] = (gain[index] ?? 0) + (one.gains[index] ?? 0);
        ticks += one.ticks;
      }
      if (ticks === 0) continue;
      const known = this.practice.get(id) ?? { gain: [0, 0, 0], times: 0 };
      for (let index = 0; index < gain.length; index++) known.gain[index] = (known.gain[index] ?? 0) + this.gainOf(index, gain[index] ?? 0, ticks);
      known.times++;
      this.practice.set(id, known);
    }
  }

  /** Distance is only good when it is quick. */
  private gainOf(index: number, gain: number, ticks: number): number {
    return GAINS[index] === 'distance' ? (gain / ticks) * this.game.rate : gain;
  }

  private touching(level: number, vertical: number): string | null {
    const { game } = this;
    if (game.touching !== undefined) return touchedIn(game);
    // Neither rising nor falling for a moment: standing on something.
    if (level < 2 || vertical !== 0) return null;
    const { cell } = this.scale;
    const [x, y, z] = spotOf(game.position());
    const [ox, oy, oz] = this.origin;
    const cells = [Math.round((x - ox) / cell), Math.round((y - oy) / cell)];
    if (!this.scale.isFlat) cells.push(Math.round((z - oz) / cell));
    return cells.join(' ');
  }

  private kindOf(touch: string | null, vertical: number, since: number): number {
    if (touch === null) return 0;
    if (since < this.landing) return 3;
    return Math.abs(vertical) > this.scale.speed * PLAYER.slope ? 2 : 1;
  }

  /**
   * Speed over the ground: how fast a player falls is not a skill. It is the
   * lower one of the last two ticks, because a wall that pushes a player out
   * moves them, but gives them no speed.
   */
  private speedNow(): number {
    const { path } = this;
    const last = path.length - 3;
    const moved = (at: number): number =>
      at < 3 ? Infinity : this.along((path[at] ?? 0) - (path[at - 3] ?? 0), (path[at + 1] ?? 0) - (path[at - 2] ?? 0), (path[at + 2] ?? 0) - (path[at - 1] ?? 0));
    const least = Math.min(moved(last), moved(last - 3));
    return least === Infinity ? 0 : least * this.game.rate;
  }

  private along(x: number, y: number, z: number): number {
    const { upAxis } = this.scale;
    return upAxis === 1 ? Math.hypot(x, z) : upAxis === 2 ? Math.hypot(x, y) : Math.hypot(y, z);
  }

  private keyOf(passed: number, place: string | null, at: Spot, velocity: Spot, vertical: number, speed: number): number {
    const { hash, scale, origin, side, depth } = this;
    const cell = place === null ? scale.cell * KEY.air : scale.cell;
    hash.start().add(passed);
    for (let axis = 0; axis < at.length; axis++) hash.add(Math.floor(((at[axis] ?? 0) - (origin[axis] ?? 0)) / cell + 0.5));
    const pace = speed / scale.speed;
    hash.add(pace < 1 ? Math.floor(pace / KEY.speed) : Math.ceil(1 / KEY.speed) + Math.floor(Math.log(pace) / Math.log(KEY.faster)));
    const turn = Math.atan2(velocity[depth], velocity[side]) / (2 * Math.PI);
    hash.add(pace < KEY.slow ? NONE : Math.round((turn + 1) * KEY.headings) % KEY.headings);
    if (place === null) hash.add(Math.round(vertical / (scale.speed * KEY.rising)));
    else hash.add(this.idOf(place));
    const details = this.game.details?.();
    if (details !== undefined) for (const detail of details) hash.add(Math.round(detail));
    return hash.value;
  }

  private idOf(name: string): number {
    const known = this.names.get(name);
    if (known !== undefined) return known;
    const id = hashText(name);
    this.names.set(name, id);
    return id;
  }

  private keep(seen: readonly Seen[], sights: readonly Sight[], plan: Plan, failedAt: number): void {
    const { rate } = this.game;
    const doomed = failedAt - PLAYER.doomed * rate;
    const survived = failedAt - PLAYER.survive * rate;
    for (const value of seen) {
      if (value.ticks > (value.place === null ? doomed : survived)) continue;
      const known = this.arrivals.get(value.key);
      if (known !== undefined && known.value.tick <= value.tick) continue;
      this.arrivals.set(value.key, { value, plan });
    }
    for (const value of sights) {
      if (value.held > survived) continue;
      const key = `${value.fromPassed} ${value.from}>${value.toPassed} ${value.to}`;
      const known = this.sightings.get(key);
      if (known === undefined || known.value.ticks > value.ticks) {
        this.sightings.set(key, { value: { ...value, times: (known?.value.times ?? 0) + 1 }, plan });
      } else known.value.times++;
    }
  }

  private noteMiss(target: number, start: number, miss: number, plan: Plan, ticks: number): void {
    const known = this.misses.get(target);
    if (miss === Infinity || ticks === 0 || (known !== undefined && known.miss <= miss)) return;
    this.misses.set(target, { target, start, miss, plan: cutPlan(plan, this.stride, ticks) });
  }

  /** Keeps the moves that gained most, alone and with the one after them. */
  private learn(taught: readonly Taught[], plan: Plan, failedAt: number): void {
    const { rate } = this.game;
    const limit = failedAt - PLAYER.lesson * rate;
    for (const [index, one] of taught.entries()) {
      if (one.endedAt > limit) break;
      this.teach(one.context, one.gains, one.ticks, plan, one.first, 1);
      const next = taught[index + 1];
      if (next === undefined || next.endedAt > limit) continue;
      const both = [one.gains[0] + next.gains[0], one.gains[1] + next.gains[1], one.gains[2] + next.gains[2]] as const;
      this.teach(one.context, both, one.ticks + next.ticks, plan, one.first, 2);
    }
  }

  private teach(context: number, gains: readonly [number, number, number], ticks: number, plan: Plan, first: number, moves: number): void {
    for (let index = 0; index < gains.length; index++) {
      const gain = this.gainOf(index, gains[index] ?? 0, ticks);
      if (gain <= 0) continue;
      const key = context * GAINS.length + index;
      if ((this.lessons.get(key)?.gain ?? 0) >= gain) continue;
      this.lessons.set(key, { context, gains: index, gain, plan: plan.slice(first, first + moves * this.stride) });
    }
  }

  /** Hands on a few tries to look at: the first ones, and those that worked. */
  private show(ending: Ending): void {
    const isRoom = this.trails.length < TRAILS.each;
    if (!isRoom && ending !== 'worked') return;
    const every = Math.max(1, Math.round(TRAILS.every * this.game.rate)) * 3;
    const path: number[] = [];
    for (let at = 0; at < this.path.length; at += every) path.push(this.path[at] ?? 0, this.path[at + 1] ?? 0, this.path[at + 2] ?? 0);
    path.push(...this.path.slice(-3));
    if (isRoom) this.trails.push({ ending, path });
    else this.trails[this.tries % TRAILS.each] = { ending, path };
  }
}

/** How far a spot is from where players touched a place. */
function missOf({ box, spots }: Target, here: Spot, cell: number): number {
  let nearest = Infinity;
  for (let at = 0; at < spots.length; at += 3) {
    nearest = Math.min(nearest, Math.hypot(here[0] - (spots[at] ?? 0), here[1] - (spots[at + 1] ?? 0), here[2] - (spots[at + 2] ?? 0)));
  }
  const way = wayToBox(box, here);
  // Only some spots are known, so being between two of them is no miss.
  return nearest === Infinity ? way : Math.max(way, nearest - cell);
}

/** How far along a path a spot is, a little after where it was before. Below zero when it left the path. */
function followed({ path, within }: Guide, along: number, [x, y, z]: Spot, look: number): number {
  let nearest = Infinity;
  let found = along;
  const last = Math.min(path.length / 3 - 1, along + look * GUIDE_LOOKS);
  for (let tick = along; tick <= last; tick++) {
    const at = tick * 3;
    const by = Math.hypot(x - (path[at] ?? 0), y - (path[at + 1] ?? 0), z - (path[at + 2] ?? 0));
    if (by >= nearest) continue;
    nearest = by;
    found = tick;
  }
  return nearest > within ? -found : found;
}
