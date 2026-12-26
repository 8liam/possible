import type { Area, Box, Point, Problem, Spot } from './game.types.ts';

export function spotOf([x, y, z = 0]: Point): Spot {
  return [x, y, z];
}

export function distance(a: Spot, b: Spot): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function outside(value: number, a: number, b: number): number {
  return Math.max(0, a - value, value - b);
}

/** A box with its corners in order. */
export interface Bounds {
  readonly min: Spot;
  readonly max: Spot;
}

export function boundsOf(area: Area | Box): Bounds {
  if ('at' in area) {
    const [x, y, z] = spotOf(area.at);
    const { within } = area;
    return { min: [x - within, y - within, z - within], max: [x + within, y + within, z + within] };
  }
  const [a, b] = [spotOf(area.min), spotOf(area.max)];
  return {
    min: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])],
    max: [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])],
  };
}

export function middleOf({ min, max }: Bounds): Spot {
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
}

/** The straight way to a box. 0 inside. */
export function wayToBox({ min, max }: Bounds, [x, y, z]: Spot): number {
  return Math.hypot(outside(x, min[0], max[0]), outside(y, min[1], max[1]), outside(z, min[2], max[2]));
}

/** The straight way between the edges of two boxes. 0 when they touch. */
export function wayBetween(a: Bounds, b: Bounds): number {
  return Math.hypot(
    Math.max(0, a.min[0] - b.max[0], b.min[0] - a.max[0]),
    Math.max(0, a.min[1] - b.max[1], b.min[1] - a.max[1]),
    Math.max(0, a.min[2] - b.max[2], b.min[2] - a.max[2]),
  );
}

interface Stop {
  readonly area: Area;
  readonly bounds: Bounds;
  readonly round: { readonly at: Spot; readonly within: number } | null;
}

function wayTo({ round, bounds }: Stop, spot: Spot): number {
  return round === null ? wayToBox(bounds, spot) : Math.max(0, distance(round.at, spot) - round.within);
}

/** The areas that a run must go through, the goal last, and how far it is from each of them to the end. */
export class Route {
  readonly stops: readonly Stop[];
  private readonly rest: readonly number[];
  private readonly trail: readonly { readonly at: Spot; readonly rest: number }[];

  constructor({ through = [], goal, hints = [] }: Pick<Problem, 'through' | 'goal' | 'hints'>) {
    this.stops = [...through, goal].map((area) => ({
      area,
      bounds: boundsOf(area),
      round: 'at' in area ? { at: spotOf(area.at), within: area.within } : null,
    }));
    const rest = this.stops.map(() => 0);
    for (let index = this.stops.length - 2; index >= 0; index--) {
      const [here, next] = [this.stops[index], this.stops[index + 1]];
      if (here !== undefined && next !== undefined) rest[index] = wayTo(next, middleOf(here.bounds)) + (rest[index + 1] ?? 0);
    }
    this.rest = rest;
    this.trail = this.layTrail(hints.map(spotOf));
  }

  /** From each hint on, along the other hints, to the goal. */
  private layTrail(hints: readonly Spot[]): { at: Spot; rest: number }[] {
    const goal = this.stops.at(-1);
    const trail: { at: Spot; rest: number }[] = [];
    let next: { at: Spot; rest: number } | null = null;
    for (const at of hints.toReversed()) {
      const rest: number = next !== null ? next.rest + distance(at, next.at) : goal === undefined ? 0 : wayTo(goal, at);
      next = { at, rest };
      trail.unshift(next);
    }
    return trail;
  }

  /** How many areas are behind the player, one tick later. */
  pass(passed: number, spot: Spot): number {
    const stop = this.stops[passed];
    if (stop === undefined || wayTo(stop, spot) > 0) return passed;
    return stop.area.when === undefined || stop.area.when() ? passed + 1 : passed;
  }

  isDone(passed: number): boolean {
    return passed >= this.stops.length;
  }

  /** The straight way to the next area that has to be passed. */
  ahead(passed: number, spot: Spot): number {
    const stop = this.stops[passed];
    return stop === undefined ? 0 : wayTo(stop, spot);
  }

  /** The least way there can be: straight through all areas that are still to come. */
  shortest(passed: number, spot: Spot): number {
    return this.ahead(passed, spot) + (this.rest[passed] ?? 0);
  }

  /** A guess at the way left. It follows the hints, when there are any. */
  left(passed: number, spot: Spot): number {
    const straight = this.shortest(passed, spot);
    if (this.trail.length === 0) return straight;
    let along = Infinity;
    for (const { at, rest } of this.trail) along = Math.min(along, distance(spot, at) + rest);
    // At the end of the trail the straight way is the way.
    const last = this.trail.at(-1);
    return last !== undefined && straight <= last.rest ? straight : Math.max(straight, along);
  }
}
