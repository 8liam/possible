import { Random } from '../../utils/random.js';
import { Route, spotOf } from './areas.js';
import type { Spot } from './areas.js';
import { checkGame } from './check.js';
import { pickInput, varyInput } from './controls.js';
import { CELLS_ON_THE_WAY, CHOOSE, COAST, DEFAULTS, THINK } from './search.config.js';
import type { Controls, Ending, Game, Idea, InputOf, Move, Problem, Result, Run, SearchOptions, Try } from './search.types.js';

/** A moment to go on from, and how it was reached. */
interface Moment<Saved, Input> {
  readonly saved: Saved;
  readonly before: Moment<Saved, Input> | null;
  /** From the moment before to this one. */
  readonly moves: readonly Move<Input>[];
  readonly path: readonly number[];
  readonly ticks: number;
  readonly passed: number;
  readonly left: number;
  /** Tries from here so far. */
  visits: number;
  /** How many of them ended nowhere new. */
  wasted: number;
  /** How many failed, with the one that led here. */
  failed: number;
}

function ticksOf(moves: readonly Move[]): number {
  return moves.reduce((sum, { ticks }) => sum + ticks, 0);
}

/**
 * Looks for a way to the goal. It keeps one moment for every place it has been
 * to, the fastest way there, and goes on from those. Once it got to the goal it
 * makes small changes to the best run and keeps what is faster.
 */
export class Search<Saved, C extends Controls> {
  private readonly game: Game<Saved, C>;
  private readonly route: Route;
  private readonly random: Random;
  private readonly tries: number;
  private readonly tune: number;
  private readonly cell: number;
  private readonly hold: readonly [number, number];
  private readonly longest: number;
  private readonly wholeWay: number;
  private readonly origin: Spot;
  private readonly start: Moment<Saved, InputOf<C>>;
  private readonly moments = new Map<string, Moment<Saved, InputOf<C>>>();
  private readonly keys: string[] = [];
  /** Moves that got somewhere new. */
  private readonly memory: (readonly Move<InputOf<C>>[])[] = [];
  private readonly failures: Record<string, number> = {};
  private nearest: Moment<Saved, InputOf<C>>;
  /** The last few that were the nearest. */
  private readonly nearMisses: Moment<Saved, InputOf<C>>[] = [];
  private best: Run<InputOf<C>> | null = null;
  /** The game at the start of each move of the best run. */
  private stops: { readonly saved: Saved; readonly passed: number; readonly ticks: number }[] = [];
  private count = 0;
  private discoveries: number[] = [];

  constructor({ game, goal, through = [] }: Problem<Saved, C>, options: SearchOptions = {}) {
    const { tries = DEFAULTS.tries, tune = DEFAULTS.tune, seed = DEFAULTS.seed, hold = DEFAULTS.hold, longest = DEFAULTS.longest } = options;
    checkGame(game, seed);
    this.game = game;
    this.route = new Route({ goal, through });
    this.random = new Random(seed);
    this.tries = tries;
    this.tune = tune;
    const toTicks = (seconds: number): number => Math.max(1, Math.round(seconds * game.rate));
    this.hold = [toTicks(hold[0]), toTicks(hold[1])];
    this.longest = toTicks(longest);
    this.origin = spotOf(game.position());
    this.wholeWay = Math.max(Number.EPSILON, this.route.left(0, this.origin));
    this.cell = options.cell ?? this.wholeWay / CELLS_ON_THE_WAY;
    this.start = {
      saved: game.save(), before: null, moves: [], path: [], ticks: 0, passed: 0, left: this.wholeWay, visits: 0, wasted: 0, failed: 0,
    };
    this.nearest = this.start;
    this.keep(this.keyOf(0, this.origin), this.start);
  }

  get result(): Result<InputOf<C>> {
    return {
      found: this.best !== null,
      run: this.best ?? this.runTo(this.nearest),
      tries: this.count,
      closest: this.best === null ? this.nearest.left : 0,
      failures: { ...this.failures },
    };
  }

  /** The straight way from the start through all areas. */
  get way(): number {
    return this.wholeWay;
  }

  /** One try each time it is asked. Ends when it gives up, or has tuned enough. */
  *attempts(): Generator<Try<InputOf<C>>, Result<InputOf<C>>> {
    while (this.best === null && this.count < this.tries) yield this.explore();
    for (let tuned = 0; this.best !== null && tuned < this.tune; tuned++) yield this.change(this.best);
    this.game.load(this.start.saved);
    return this.result;
  }

  // -- Looking for a way ----------------------------------------------------

  private explore(): Try<InputOf<C>> {
    const { game, route } = this;
    const { idea, from, plan } = this.think();
    from.visits++;
    game.load(from.saved);

    const path: number[] = [];
    const done: Move<InputOf<C>>[] = [];
    let { passed } = from;
    let ticks = 0;
    let furthest: Moment<Saved, InputOf<C>> | null = null;
    const kept: Moment<Saved, InputOf<C>>[] = [];
    let failure: string | null = null;
    let ending: Ending = 'nothing';
    trying: for (const { input, ticks: length } of plan) {
      for (let held = 1; held <= length; held++) {
        game.step(input);
        ticks++;
        const spot = spotOf(game.position());
        path.push(...spot);
        failure = game.failure?.() ?? null;
        if (failure !== null) break trying;
        passed = route.pass(passed, spot);
        const moment = this.arrive(from, passed, spot, from.ticks + ticks, () => ({
          moves: [...done, { input, ticks: held }],
          path: [...path],
        }));
        if (moment !== null) {
          furthest = moment;
          kept.push(moment);
        }
        if (route.isDone(passed)) {
          ending = 'reached';
          break trying;
        }
      }
      done.push({ input, ticks: length });
    }
    if (ending !== 'reached' && furthest !== null) ending = 'further';
    if (furthest === null) from.wasted++;
    else this.remember(furthest.moves);
    if (failure !== null) {
      this.failures[failure] = (this.failures[failure] ?? 0) + 1;
      from.failed++;
      for (const moment of kept) moment.failed++;
      if (ending === 'nothing') ending = 'failed';
    }
    const isFound = ending === 'reached' && furthest !== null;
    if (isFound && furthest !== null) this.improve(this.runTo(furthest));
    return this.report(idea, ending, failure, from.ticks, this.placeOf(from), path, passed, isFound);
  }

  private think(): { idea: Idea; from: Moment<Saved, InputOf<C>>; plan: Move<InputOf<C>>[] } {
    const { random } = this;
    if (this.nearMisses.length > 0 && random.chance(THINK.nearMiss)) {
      let from = random.pick(this.nearMisses);
      const moves: Move<InputOf<C>>[] = [];
      for (let back = random.whole(1, THINK.stepsBack); back > 0 && from.before !== null; back--) {
        moves.unshift(...from.moves);
        from = from.before;
      }
      return { idea: 'near miss', from, plan: [...this.varyMoves(moves), ...this.makeUp()] };
    }
    const from = this.choose();
    if (this.memory.length === 0 || !random.chance(THINK.repeat)) return { idea: 'made up', from, plan: this.makeUp() };
    return { idea: 'repeated', from, plan: this.varyMoves(random.pick(this.memory)) };
  }

  /** Keeps this moment if it is a new place, or a faster way to one. */
  private arrive(
    before: Moment<Saved, InputOf<C>>,
    passed: number,
    spot: Spot,
    ticks: number,
    how: () => Pick<Moment<Saved, InputOf<C>>, 'moves' | 'path'>,
  ): Moment<Saved, InputOf<C>> | null {
    const key = this.keyOf(passed, spot);
    const known = this.moments.get(key);
    const left = this.route.left(passed, spot);
    const isNearest = left < this.nearest.left;
    const isKept = known === undefined || known.ticks > ticks;
    if (!isKept && !isNearest) return null;
    const moment = { saved: this.game.save(), before, ...how(), ticks, passed, left, visits: 0, wasted: 0, failed: 0 };
    if (isKept) this.keep(key, moment);
    if (isNearest) {
      this.nearest = moment;
      this.nearMisses.push(moment);
      if (this.nearMisses.length > THINK.nearMisses) this.nearMisses.shift();
    }
    if (known === undefined) this.discoveries.push(...spot, ticks / this.game.rate);
    // A faster way to a known place is worth keeping, but it is not a discovery.
    return known === undefined || isNearest || this.route.isDone(passed) ? moment : null;
  }

  private keep(key: string, moment: Moment<Saved, InputOf<C>>): void {
    if (!this.moments.has(key)) this.keys.push(key);
    this.moments.set(key, moment);
  }

  private keyOf(passed: number, spot: Spot): string {
    const details = this.game.details?.() ?? [];
    return [passed, ...spot.map((value, axis) => Math.floor((value - (this.origin[axis] ?? 0)) / this.cell + 0.5)), ...details.map(Math.round)].join();
  }

  /** Near the goal, or hardly tried. Both count, or it would run into the same wall forever. */
  private choose(): Moment<Saved, InputOf<C>> {
    const { random } = this;
    const { near, among } = CHOOSE;
    const isNear = random.chance(near);
    let chosen = this.start;
    let lowest = Infinity;
    for (let pick = 0; pick < among; pick++) {
      const moment = this.moments.get(random.pick(this.keys));
      if (moment === undefined) continue;
      const score = isNear ? this.costOf(moment) : moment.visits + random.next();
      if (score >= lowest) continue;
      lowest = score;
      chosen = moment;
    }
    // The nearest of all would hardly ever be among a few random ones.
    return isNear && this.costOf(this.nearest) < lowest ? this.nearest : chosen;
  }

  /** Lower for moments that are near the goal, fresh, and not on the way down into a pit. */
  private costOf({ left, wasted, failed, visits }: Moment<Saved, InputOf<C>>): number {
    return left / this.wholeWay + CHOOSE.tired * wasted + (CHOOSE.doomed * failed) / (visits + 1);
  }

  private makeUp(): Move<InputOf<C>>[] {
    const { random, game, longest, hold } = this;
    const length = random.between(longest * THINK.shortest, longest);
    const moves: Move<InputOf<C>>[] = [];
    let input = pickInput(game.controls, random);
    for (let ticks = 0; ticks < length;) {
      const move = { input, ticks: random.whole(...hold) };
      moves.push(move);
      ticks += move.ticks;
      input = random.chance(THINK.goOn) ? varyInput(game.controls, input, random) : pickInput(game.controls, random);
    }
    return moves;
  }

  private remember(moves: readonly Move<InputOf<C>>[]): void {
    if (this.memory.length < THINK.memory) this.memory.push(moves);
    else this.memory[this.random.whole(0, THINK.memory - 1)] = moves;
  }

  // -- Making a run faster --------------------------------------------------

  private change(best: Run<InputOf<C>>): Try<InputOf<C>> {
    const { game, random, route } = this;
    const index = random.whole(0, best.moves.length - 1);
    const stop = this.stops[index];
    if (stop === undefined) throw new Error('A run without a start.');
    const next = index + random.whole(1, 3);
    const moves = [...this.varyMoves(best.moves.slice(index, next)), ...best.moves.slice(next)];
    const last = moves.at(-1);
    // Holding on for a moment after the last move, for a run that got shorter.
    if (last !== undefined) moves.push({ input: last.input, ticks: Math.round(COAST * game.rate) });
    game.load(stop.saved);

    const path: number[] = [];
    const done: Move<InputOf<C>>[] = [];
    let { passed, ticks } = stop;
    let failure: string | null = null;
    let isFaster = false;
    trying: for (const { input, ticks: length } of moves) {
      for (let held = 1; held <= length; held++) {
        // As fast as the best is good enough: small steps sideways lead out of dead ends.
        if (ticks >= best.ticks) break trying;
        game.step(input);
        ticks++;
        const spot = spotOf(game.position());
        path.push(...spot);
        failure = game.failure?.() ?? null;
        if (failure !== null) break trying;
        passed = route.pass(passed, spot);
        if (!route.isDone(passed)) continue;
        done.push({ input, ticks: held });
        isFaster = ticks < best.ticks;
        this.improve({
          moves: [...best.moves.slice(0, index), ...done],
          ticks,
          seconds: ticks / game.rate,
          path: [...best.path.slice(0, (stop.ticks + 1) * 3), ...path],
        });
        break trying;
      }
      done.push({ input, ticks: length });
    }
    if (failure !== null) this.failures[failure] = (this.failures[failure] ?? 0) + 1;
    const ending = isFaster ? 'reached' : failure === null ? 'nothing' : 'failed';
    const at = best.path.slice(stop.ticks * 3, (stop.ticks + 1) * 3);
    return this.report('tuned', ending, failure, stop.ticks, at, path, passed, isFaster);
  }

  /** The same moves with some of their numbers changed, one left out, or one put in. */
  private varyMoves(moves: readonly Move<InputOf<C>>[]): Move<InputOf<C>>[] {
    const { random, game, hold } = this;
    const [shortest, longest] = hold;
    const size = random.between(0.02, 0.5);
    const varied = moves.map(({ input, ticks }) => ({
      input: random.chance(0.35) ? varyInput(game.controls, input, random) : input,
      ticks: random.chance(0.5)
        ? Math.min(Math.max(longest, ticks), Math.max(Math.min(shortest, ticks), Math.round(ticks + random.normal(Math.max(1, ticks * size)))))
        : ticks,
    }));
    if (varied.length > 1 && random.chance(0.15)) varied.splice(random.whole(0, varied.length - 1), 1);
    if (random.chance(0.2)) {
      varied.splice(random.whole(0, varied.length), 0, { input: pickInput(game.controls, random), ticks: random.whole(...hold) });
    }
    return varied;
  }

  /** Takes a run as the best one, and saves the game at each of its moves to change it from there. */
  private improve(run: Run<InputOf<C>>): void {
    const { game, route } = this;
    this.best = run;
    this.stops = [];
    let ticks = 0;
    let passed = 0;
    game.load(this.start.saved);
    for (const { input, ticks: length } of run.moves) {
      this.stops.push({ saved: game.save(), passed, ticks });
      for (let held = 0; held < length; held++) {
        game.step(input);
        passed = route.pass(passed, spotOf(game.position()));
      }
      ticks += length;
    }
  }

  // -- What happened --------------------------------------------------------

  private runTo(moment: Moment<Saved, InputOf<C>>): Run<InputOf<C>> {
    const parts: Moment<Saved, InputOf<C>>[] = [];
    for (let at: Moment<Saved, InputOf<C>> | null = moment; at !== null; at = at.before) parts.unshift(at);
    const moves = parts.flatMap((part) => part.moves);
    const ticks = ticksOf(moves);
    return { moves, ticks, seconds: ticks / this.game.rate, path: [...this.origin, ...parts.flatMap(({ path }) => path)] };
  }

  private placeOf({ path }: Moment<Saved, InputOf<C>>): readonly number[] {
    return path.length === 0 ? this.origin : path.slice(-3);
  }

  private report(
    idea: Idea, ending: Ending, failure: string | null, ticks: number,
    at: readonly number[], path: readonly number[], passed: number, isBest: boolean,
  ): Try<InputOf<C>> {
    this.count++;
    const { discoveries } = this;
    this.discoveries = [];
    return {
      number: this.count,
      idea,
      ending,
      failure,
      from: ticks / this.game.rate,
      path: [...at, ...path],
      passed,
      closest: this.best === null ? this.nearest.left : 0,
      places: this.moments.size,
      discoveries,
      best: isBest ? this.best : null,
    };
  }
}

/** Searches until it is done and says what it found. */
export function search<Saved, C extends Controls>(problem: Problem<Saved, C>, options?: SearchOptions): Result<InputOf<C>> {
  const attempts = new Search(problem, options).attempts();
  for (;;) {
    const step = attempts.next();
    if (step.done === true) return step.value;
  }
}

/** Plays a run from where the game is now. True when it gets to the goal. */
export function replay<Saved, C extends Controls>({ game, goal, through = [] }: Problem<Saved, C>, { moves }: Pick<Run<InputOf<C>>, 'moves'>): boolean {
  const route = new Route({ goal, through });
  let passed = 0;
  for (const { input, ticks } of moves) {
    for (let held = 0; held < ticks; held++) {
      game.step(input);
      if ((game.failure?.() ?? null) !== null) return false;
      passed = route.pass(passed, spotOf(game.position()));
      if (route.isDone(passed)) return true;
    }
  }
  return false;
}
