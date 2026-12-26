import type { Bounds } from '../game/areas.ts';
import type { Spot } from '../game/game.types.ts';
import type { Elite, Target } from '../play/job.types.ts';
import type { Plan } from '../play/plan.ts';
import { SPOTS } from './search.config.ts';

/** A moment to go on from, and how it was reached. */
export interface Moment {
  readonly id: number;
  readonly key: number;
  readonly parent: Moment | null;
  /** From the parent to here. */
  readonly plan: Plan;
  readonly tick: number;
  readonly passed: number;
  /** What was touched last, and when. */
  readonly last: Place;
  readonly lastTick: number;
  /** False in the air. */
  readonly isTouching: boolean;
  readonly at: Spot;
  readonly speed: number;
  /** A guess at the ticks still to go when nothing is known. */
  readonly left: number;
  /** Only for moments that a job went on from. The start always has it. */
  saved: unknown;
  hasSaved: boolean;
  visits: number;
  /** Cleared when it is dropped, or turned out not to repeat itself. */
  isGood: boolean;
}

/** Somewhere a player can touch, with the rules met by then. */
export class Place {
  readonly id: number;
  readonly name: string;
  readonly passed: number;
  readonly min: [number, number, number];
  readonly max: [number, number, number];
  readonly spots: number[] = [];
  readonly moments: Moment[] = [];
  readonly out = new Map<Place, Edge>();
  readonly into = new Map<Place, Edge>();
  /** Fewest ticks from the start to touching it. */
  tick = Infinity;
  /** Ticks to the goal over known edges. Infinity when there is no way yet. */
  rest = Infinity;
  /** The next place on that way. */
  next: Place | null = null;
  /** A guess at the ticks to the goal when nothing is known. */
  left = Infinity;
  /** Jobs that went on from here. */
  visits = 0;
  /** Jobs that looked around from here, wherever the goal is. */
  mapped = 0;
  /** Fastest speed that anyone had here. */
  speed = 0;

  constructor(id: number, name: string, passed: number, box?: Bounds) {
    this.id = id;
    this.name = name;
    this.passed = passed;
    this.min = box === undefined ? [Infinity, Infinity, Infinity] : [...box.min];
    this.max = box === undefined ? [-Infinity, -Infinity, -Infinity] : [...box.max];
  }

  /** Someone touched it here. */
  touch(at: Spot, cell: number): void {
    let isInside = true;
    for (let axis = 0; axis < at.length; axis++) {
      const value = at[axis] ?? 0;
      if (value < (this.min[axis] ?? 0)) this.min[axis] = value;
      else if (value <= (this.max[axis] ?? 0)) continue;
      if (value > (this.max[axis] ?? 0)) this.max[axis] = value;
      isInside = false;
    }
    if (this.spots.length >= SPOTS.most * 3) return;
    for (let spot = 0; spot < this.spots.length; spot += 3) {
      const by = Math.hypot(at[0] - (this.spots[spot] ?? 0), at[1] - (this.spots[spot + 1] ?? 0), at[2] - (this.spots[spot + 2] ?? 0));
      if (by < cell * SPOTS.apart && !(isInside && by > cell)) return;
    }
    this.spots.push(...at);
  }

  get target(): Target {
    const { id, name, passed, min, max, spots } = this;
    return { id, name, passed, box: { min: [...min], max: [...max] }, spots: [...spots] };
  }
}

/** A proven move from touching one place to touching the next. */
export interface Edge {
  readonly from: Place;
  readonly to: Place;
  /** The fastest one seen. */
  ticks: number;
  /** It goes on from this moment, which can be before the first place was touched. */
  start: Moment;
  plan: Plan;
  /** Ticks of that run when the first place was touched. */
  leftAt: number;
  /** Times it was seen. */
  times: number;
  /** Measured for the current plan, or null. */
  works: number | null;
  /** Changes of controls that must come on one exact tick. Only counted when a person plays. */
  exact: number;
  /** Its own path, once it was measured. */
  path: readonly number[];
  isWaiting: boolean;
}

/** What is known about getting from one place to another, whether it ever worked or not. */
export interface Link {
  readonly from: Place;
  readonly to: Place;
  /** Nearest miss. Below zero once it worked, then it is the best score. */
  miss: number;
  elites: { readonly moment: Moment; readonly plan: Plan; readonly score: number }[];
  /** Ticks since it got better, and since the good tries did. */
  stale: number;
  stuck: number;
  /** Ticks spent on it. */
  spent: number;
}

export type LinkElite = Link['elites'][number];
export type { Elite };

/** Fills in the fewest known ticks from every place to the goal. */
export function findRests(places: Iterable<Place>, goals: readonly Place[]): void {
  for (const place of places) {
    place.rest = Infinity;
    place.next = null;
  }
  const open = new Set<Place>();
  for (const goal of goals) {
    goal.rest = 0;
    open.add(goal);
  }
  while (open.size > 0) {
    let nearest: Place | null = null;
    for (const place of open) if (nearest === null || place.rest < nearest.rest) nearest = place;
    if (nearest === null) return;
    open.delete(nearest);
    for (const [from, { ticks }] of nearest.into) {
      if (nearest.rest + ticks >= from.rest) continue;
      from.rest = nearest.rest + ticks;
      from.next = nearest;
      open.add(from);
    }
  }
}

/** The places on the way from one to another that costs least, without one edge. Null when there is none. */
export function findWay(from: Place, to: Place, without: Edge, costOf: (edge: Edge) => number): Place[] | null {
  const costs = new Map<Place, number>([[from, 0]]);
  const before = new Map<Place, Place>();
  const open = new Set<Place>([from]);
  while (open.size > 0) {
    let nearest: Place | null = null;
    let least = Infinity;
    for (const place of open) {
      const cost = costs.get(place) ?? Infinity;
      if (cost >= least) continue;
      least = cost;
      nearest = place;
    }
    if (nearest === null) return null;
    if (nearest === to) {
      const way = [to];
      for (let at = before.get(to); at !== undefined; at = before.get(at)) way.unshift(at);
      return way;
    }
    open.delete(nearest);
    for (const [next, edge] of nearest.out) {
      if (edge === without) continue;
      const cost = least + costOf(edge);
      if (cost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, cost);
      before.set(next, nearest);
      open.add(next);
    }
  }
  return null;
}
