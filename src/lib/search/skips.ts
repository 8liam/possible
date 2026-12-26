import { wayBetween } from '../game/areas.ts';
import { findWay } from './graph.ts';
import type { Edge, Place } from './graph.ts';
import { SKIPS } from './search.config.ts';

/** A move that leaves places out. */
export interface FoundSkip {
  readonly edge: Edge;
  /** Places on the ordinary way, up to where the two meet again. */
  readonly leavesOut: readonly Place[];
  /** Ticks less to the goal than on the fastest way without it. */
  readonly saves: number;
  readonly isOnBest: boolean;
}

/** Many short moves cost less than a long one, which gives the way that a level leads people. */
const ordinary = ({ ticks }: Edge): number => ticks * ticks;
const fastest = ({ ticks }: Edge): number => ticks;

function timeOf(way: readonly Place[]): number {
  let ticks = 0;
  for (const [index, place] of way.entries()) {
    const next = way[index + 1];
    if (next !== undefined) ticks += place.out.get(next)?.ticks ?? 0;
  }
  return ticks;
}

/** The known way from a place to the goal. */
function restOf(place: Place): Set<Place> {
  const way = new Set<Place>();
  for (let at: Place | null = place; at !== null && !way.has(at); at = at.next) way.add(at);
  return way;
}

/**
 * Moves that save time against every known way without them, when the ordinary
 * one of those touches places that this one does not. A move that no good run
 * would use is left out.
 */
export function findSkips(places: readonly Place[], best: readonly Place[], bestTicks: number, cell: number): FoundSkip[] {
  const goal = best.at(-1);
  if (goal === undefined) return [];
  // What the goal is on is no place to skip: touching it and being there is one thing.
  const isEnd = (place: Place): boolean => place === goal || wayBetween(place, goal) < cell * SKIPS.end;
  const edges = places
    .flatMap((place) => [...place.out.values()])
    .filter(({ from, to, ticks }) => !isEnd(from) && from.tick + ticks + to.rest <= bestTicks * SKIPS.slower)
    .toSorted((a, b) => totalOf(a) - totalOf(b))
    .slice(0, SKIPS.looked);
  const skips: FoundSkip[] = [];
  for (const edge of edges) {
    const { from, to, ticks } = edge;
    const other = findWay(from, goal, edge, fastest);
    if (other === null) continue;
    const saves = timeOf(other) - ticks - to.rest;
    const rest = restOf(to);
    const leavesOut: Place[] = [];
    for (const place of (findWay(from, goal, edge, ordinary) ?? []).slice(1)) {
      if (rest.has(place)) break;
      if (!isEnd(place)) leavesOut.push(place);
    }
    if (saves <= 0 || leavesOut.length === 0) continue;
    const at = best.indexOf(from);
    skips.push({ edge, leavesOut, saves, isOnBest: at >= 0 && best[at + 1] === to });
  }
  return skips.toSorted((a, b) => b.saves - a.saves).slice(0, SKIPS.most);
}

function totalOf({ from, to, ticks }: Edge): number {
  return from.tick + ticks + to.rest;
}
