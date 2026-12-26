import type { Area, Point, Problem } from './search.types.js';

/** With the third number filled in. */
export type Spot = readonly [number, number, number];

export function spotOf([x, y, z = 0]: Point): Spot {
  return [x, y, z];
}

export function middleOf(area: Area): Spot {
  if ('at' in area) return spotOf(area.at);
  const [a, b] = [spotOf(area.min), spotOf(area.max)];
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

function outside(value: number, a: number, b: number): number {
  return Math.max(0, Math.min(a, b) - value, value - Math.max(a, b));
}

/** The straight way to the edge of an area. 0 inside. */
export function wayTo(area: Area, [x, y, z]: Spot): number {
  if ('at' in area) {
    const [goalX, goalY, goalZ] = spotOf(area.at);
    return Math.max(0, Math.hypot(x - goalX, y - goalY, z - goalZ) - area.within);
  }
  const [a, b] = [spotOf(area.min), spotOf(area.max)];
  // A flat box in a flat game has no depth, so z is always inside.
  return Math.hypot(outside(x, a[0], b[0]), outside(y, a[1], b[1]), outside(z, a[2], b[2]));
}

/** The areas in order, and how far it is from each of them to the end. */
export class Route {
  readonly areas: readonly Area[];
  private readonly rest: readonly number[];

  constructor({ through = [], goal }: Pick<Problem, 'through' | 'goal'>) {
    this.areas = [...through, goal];
    const rest = this.areas.map(() => 0);
    for (let index = this.areas.length - 2; index >= 0; index--) {
      const [here, next] = [this.areas[index], this.areas[index + 1]];
      if (here !== undefined && next !== undefined) rest[index] = wayTo(next, middleOf(here)) + (rest[index + 1] ?? 0);
    }
    this.rest = rest;
  }

  /** How many areas are behind the player, one tick later. */
  pass(passed: number, spot: Spot): number {
    const area = this.areas[passed];
    if (area === undefined || wayTo(area, spot) > 0) return passed;
    return area.when === undefined || area.when() ? passed + 1 : passed;
  }

  isDone(passed: number): boolean {
    return passed >= this.areas.length;
  }

  /** The way left to the goal, through all areas that are still to come. */
  left(passed: number, spot: Spot): number {
    const area = this.areas[passed];
    return area === undefined ? 0 : wayTo(area, spot) + (this.rest[passed] ?? 0);
  }
}
