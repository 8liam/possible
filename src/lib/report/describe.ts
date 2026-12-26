import { boundsOf } from '../game/areas.ts';
import type { Bounds } from '../game/areas.ts';
import type { Controls, Level, Problem, Spot } from '../game/game.types.ts';
import { GOAL } from '../play/play.config.ts';
import type { Scale } from '../play/job.types.ts';
import type { Place } from '../search/graph.ts';
import { SKIP_MARKS } from '../search/search.config.ts';
import type { BestRun, Search } from '../search/search.ts';
import { findBreaks } from '../person/breaks.ts';
import { inputsOf } from '../person/person.ts';
import type { Move } from '../play/move.types.ts';
import { MARKS, NO_NAME, RULE, WARNINGS } from './describe.config.ts';
import type { EdgeView, MoveView, PlaceView, Report, RunView, Skip } from './report.types.ts';

/** What only the one who runs the search knows. */
export interface Circumstances {
  readonly phase: Report['phase'];
  readonly elapsed: number;
  readonly triesPerSecond: number;
  readonly ticksPerSecond: number;
  readonly workers: number;
  readonly seed: number;
  readonly history: Report['history'];
  readonly verdict: string | null;
  /** Tries and ticks of searches before this one. */
  readonly before: { readonly tries: number; readonly ticks: number };
}

/** Turns what a search knows into something to look at. */
export class Describer<C extends Controls> {
  private readonly problem: Problem<unknown, C>;
  private readonly search: Search<C>;
  private readonly boxes: readonly (Bounds & { readonly isSolid: boolean })[];
  private readonly map: Bounds | null;
  private known: { readonly best: BestRun; readonly inputs: readonly Move[] } | null = null;
  /** Limits that the best run breaks. The hand keeps to all of them, so this is a check on the hand. */
  private breaks = 0;

  constructor(problem: Problem<unknown, C>, search: Search<C>) {
    this.problem = problem;
    this.search = search;
    const { boxes = [] } = problem.level ?? {};
    this.boxes = boxes.map((box) => ({ ...boundsOf(box), isSolid: box.kind !== 'danger' }));
    this.map = mapOf(problem.level, this.boxes, search.setup.scale);
  }

  report({ before, ...circumstances }: Circumstances): Report {
    const { search, problem } = this;
    const { rate, best, root, setup } = search;
    const { up = 'y', boxes = [] } = problem.level ?? {};
    const onBest = new Set(best?.stops.map(({ place }) => place));
    const { at } = root;
    return {
      ...circumstances,
      name: problem.name ?? NO_NAME,
      rate,
      level: { boxes, up, isFlat: setup.scale.isFlat },
      start: at,
      areas: search.route.stops.map(({ bounds: { min, max } }, index, { length }) => ({ name: index === length - 1 ? GOAL : `${RULE} ${index + 1}`, min, max })),
      tries: before.tries + search.tries,
      ticks: before.ticks + search.ticks,
      person: search.person?.limits ?? null,
      working: search.working,
      best: this.run(),
      progress: best === null ? this.progress() : 1,
      places: search.places.filter(({ tick }) => tick < Infinity).map((place) => this.place(place, onBest)),
      edges: this.edges(),
      skips: search.skips.map(({ edge, leavesOut, saves, isOnBest }): Skip => ({
        from: edge.from.id,
        to: edge.to.id,
        fromName: edge.from.name,
        toName: edge.to.name,
        leavesOut: leavesOut.map(({ name }) => name),
        seconds: edge.ticks / rate,
        saves: saves / rate,
        works: edge.works,
        exact: edge.exact,
        isOnBest,
        marks: this.marksOf(edge.path),
        path: edge.path,
      })),
      mechanics: search.mechanics.view((plan) => ({ held: this.movesOf(plan).map(({ held }) => held).join(', then '), ticks: this.movesOf(plan).reduce((sum, { ticks }) => sum + ticks, 0) })),
      failures: { ...search.failures },
      warnings: [
        ...(circumstances.verdict === null ? [] : [circumstances.verdict]),
        ...(this.breaks > 0 ? [WARNINGS.breaks] : []),
        ...(search.strays > 0 ? [WARNINGS.strays] : []),
        ...(problem.game.touching === undefined ? [WARNINGS.noTouching] : []),
      ],
    };
  }

  private run(): RunView | null {
    const { best, rate } = this.search;
    if (best === null) return null;
    const { ticks, path, plan, stops, works, exact } = best;
    return {
      seconds: ticks / rate, ticks, path, moves: this.movesOf(plan), stops: stops.map(({ place, tick }) => ({ place: place.id, tick })), works,
      inputs: this.inputsOf(best), isOrganic: this.search.person !== null && this.breaks === 0, exact: exact ?? [],
    };
  }

  /** They only change with the best run, and working them out takes a while. */
  private inputsOf(best: BestRun): readonly Move[] {
    const { controls, hands, rate, person } = this.search;
    if (this.known?.best === best) return this.known.inputs;
    const inputs = inputsOf(controls, hands, rate, best.plan, person);
    this.known = { best, inputs };
    this.breaks = person === null ? 0 : findBreaks(controls, rate, person.limits, inputs).length;
    return inputs;
  }

  private movesOf(plan: readonly number[]): MoveView[] {
    const { hands } = this.search;
    const moves: MoveView[] = [];
    for (let at = 0; at < plan.length; at += hands.list.length + 1) moves.push({ ticks: plan[at] ?? 0, held: hands.describe(plan, at + 1) });
    return moves;
  }

  private progress(): number {
    const { root, places } = this.search;
    const nearest = Math.min(...places.filter(({ tick }) => tick < Infinity).map(({ left }) => left));
    return root.left > 0 ? Math.max(0, 1 - nearest / root.left) : 0;
  }

  private place(place: Place, onBest: ReadonlySet<Place>): PlaceView {
    const { id, name, min, max, tick } = place;
    const at: Spot = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    return { id, name, at, min: [...min], max: [...max], seconds: tick / this.search.rate, isOnBest: onBest.has(place) };
  }

  private edges(): EdgeView[] {
    const { places, skips, best, rate } = this.search;
    const isSkip = new Set(skips.map(({ edge }) => edge));
    const next = new Map(best?.stops.map(({ place }, index) => [place, best.stops[index + 1]?.place]));
    return places.flatMap((place) =>
      [...place.out.values()].map((edge) => ({
        from: place.id, to: edge.to.id, seconds: edge.ticks / rate, works: edge.works, isSkip: isSkip.has(edge), isOnBest: next.get(place) === edge.to,
      })),
    );
  }

  /** What makes a move look like a bug in the level. */
  private marksOf(path: readonly number[]): string[] {
    const { map, boxes, search } = this;
    const { cell } = search.setup.scale;
    const { isFlat } = search.setup.scale;
    const inside = cell * SKIP_MARKS.inside;
    const furthest = (search.topSpeed / search.rate) * SKIP_MARKS.jump + cell;
    const marks = new Set<string>();
    for (let at = 0; at < path.length; at += 3) {
      const spot: Spot = [path[at] ?? 0, path[at + 1] ?? 0, path[at + 2] ?? 0];
      if (map !== null && !isWithin(spot, map, 0, isFlat)) marks.add(MARKS.outside);
      if (boxes.some((box) => box.isSolid && isWithin(spot, box, inside, isFlat))) marks.add(MARKS.inside);
      if (at === 0) continue;
      const moved = Math.hypot(spot[0] - (path[at - 3] ?? 0), spot[1] - (path[at - 2] ?? 0), spot[2] - (path[at - 1] ?? 0));
      if (moved > furthest) marks.add(MARKS.jump);
    }
    return [...marks];
  }
}

/** The box around the level, open to the top and the bottom unless the game says where the map ends. */
function mapOf(level: Level | undefined, boxes: readonly Bounds[], { cell, upAxis }: Scale): Bounds | null {
  if (level?.bounds !== undefined) return boundsOf(level.bounds);
  if (boxes.length === 0) return null;
  const edge = cell * SKIP_MARKS.outside;
  const ends = (axis: 0 | 1 | 2): [number, number] =>
    axis === upAxis ? [-Infinity, Infinity] : [Math.min(...boxes.map(({ min }) => min[axis])) - edge, Math.max(...boxes.map(({ max }) => max[axis])) + edge];
  const [x, y, z] = [ends(0), ends(1), ends(2)];
  return { min: [x[0], y[0], z[0]], max: [x[1], y[1], z[1]] };
}

/** `by` is how deep it must be. A flat level has no depth to be in. */
function isWithin(spot: Spot, { min, max }: Bounds, by: number, isFlat: boolean): boolean {
  const isIn = (axis: 0 | 1 | 2): boolean => spot[axis] >= min[axis] + by && spot[axis] <= max[axis] - by;
  return isIn(0) && isIn(1) && (isFlat || isIn(2));
}
