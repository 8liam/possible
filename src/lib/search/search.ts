import { Random } from '../../utils/random.ts';
import { Route, spotOf, wayToBox } from '../game/areas.ts';
import { checkGame } from '../game/check.ts';
import { Hands } from '../game/controls.ts';
import type { Controls, InputOf, Problem, Spot } from '../game/game.types.ts';
import type { Move } from '../play/move.types.ts';
import type { Arrival, Job, JobResult, Measured, MeasureJob, Mechanic, Scale, Sighting, Start } from '../play/job.types.ts';
import { touchedIn } from '../play/player.ts';
import { asPerson, inputsOf, limitsFor } from '../person/person.ts';
import type { Person } from '../person/person.ts';
import type { PersonLimits } from '../person/person.types.ts';
import { cutPlan, dropPlan, joinPlans } from '../play/plan.ts';
import type { Plan } from '../play/plan.ts';
import { GOAL, START, TUNE } from '../play/play.config.ts';
import type { WorkerSetup } from '../play/worker.ts';
import type { Trail } from '../report/report.types.ts';
import { Place, findRests } from './graph.ts';
import type { Edge, Moment } from './graph.ts';
import { Links } from './links.ts';
import { measureGame } from './measure-game.ts';
import { Mechanics } from './mechanics.ts';
import { CHECKS, DEFAULTS, EXPLORE, FASTER, JOB, KEEP, LINK, MEASURE, MOST_MOMENTS, SHARES, TUNE_PLAN } from './search.config.ts';
import { findSkips } from './skips.ts';
import type { FoundSkip } from './skips.ts';

export type Preference = 'fastest' | 'safest';

export interface SearchOptions {
  readonly seed?: number;
  /** Two spots closer than this are the same. Measured when it is left out. */
  readonly cell?: number;
  /** Shortest and longest time that controls are held, in seconds. */
  readonly hold?: readonly [shortest: number, longest: number];
  /** Longest try, in seconds, from the moment it goes on from. */
  readonly longest?: number;
  /** 'safest' takes a slower run when it works more often. */
  readonly prefer?: Preference;
  /** Only runs that a person could play. Give limits to change what a person can do. */
  readonly organic?: boolean | Partial<PersonLimits>;
}

/** The best run so far. */
export interface BestRun {
  readonly plan: Plan;
  readonly ticks: number;
  readonly path: readonly number[];
  readonly stops: readonly { readonly place: Place; readonly tick: number }[];
  works: number | null;
  /** Ticks at which the controls must change exactly. Only looked for when a person plays, and null until then. */
  exact: readonly number[] | null;
  isWaiting: boolean;
  /** Ticks, with a part of one. */
  readonly time: number;
  /** The same, and some more for how often it is lost when a safe run is wanted. */
  readonly score: number;
}

/** A run put together from a new way to a place and the best run from there on. It has to be mended to work. */
interface Splice {
  readonly place: Place;
  plan: Plan;
  /** Tick where the two meet, and by how many ticks that is sooner. */
  readonly joined: number;
  readonly gain: number;
  score: number | null;
  lostAt: number;
  stale: number;
}

interface Pending {
  readonly moments: readonly Moment[];
  readonly about:
    | { readonly kind: 'explore' }
    /** Runs from a file. */
    | { readonly kind: 'replay'; readonly plans: readonly Plan[] }
    | { readonly kind: 'link'; readonly from: Place; readonly to: Place }
    | { readonly kind: 'tune'; readonly splice: Splice | null; readonly run: BestRun }
    | { readonly kind: 'confirm'; readonly plan: Plan; readonly time: number }
    | { readonly kind: 'works'; readonly run: BestRun }
    | { readonly kind: 'edge'; readonly edge: Edge; readonly plan: Plan; readonly offset: number };
}

type About = Pending['about'];
export interface Improvement {
  readonly tries: number;
  readonly ticks: number;
  /** Ticks of the game that were played until then. */
  readonly ticksPlayed: number;
}
export interface Working {
  readonly what: string;
  readonly why: string;
}

/**
 * Finds the fastest way through a game. It knows moments that it can go on
 * from, the places they touch, and the moves between those. It hands out jobs
 * and learns from the results, always in the same order for the same seed.
 */
export class Search<C extends Controls> {
  readonly setup: WorkerSetup;
  readonly route: Route;
  readonly hands: Hands<C>;
  readonly controls: C;
  readonly rate: number;
  readonly places: Place[] = [];
  readonly mechanics = new Mechanics();
  readonly failures: Record<string, number> = {};
  readonly history: Improvement[] = [];
  readonly links = new Links();
  readonly root: Moment;
  best: BestRun | null = null;
  skips: readonly FoundSkip[] = [];
  tries = 0;
  ticks = 0;
  /** Moments that did not repeat themselves. */
  strays = 0;
  working: Working = { what: 'getting to know the game', why: 'nothing was tried yet' };
  topSpeed: number;
  private readonly given: Problem<unknown, C>;
  private readonly random: Random;
  private readonly prefer: Preference;
  private readonly longest: number;
  private readonly placeKeys = new Map<string, Place>();
  private readonly archive = new Map<number, Moment>();
  private moments: Moment[] = [];
  private readonly pending = new Map<number, Pending>();
  private readonly urgent: (() => Job)[] = [];
  /** Runs of another search that wait to be played again. */
  private readonly unplayed = new Set<readonly Plan[]>();
  /** Runs to the goal that are being checked. */
  private confirming = 0;
  private splices: Splice[] = [];
  private trails: Trail[] = [];
  private jobs = 0;
  private results = 0;
  private lastMoment = 0;

  constructor(given: Problem<unknown, C>, options: SearchOptions = {}) {
    const { seed = DEFAULTS.seed, longest = DEFAULTS.longest, organic = false, cell } = options;
    const person = organic === false ? null : { seed, limits: limitsFor(given.person, organic === true ? {} : organic) };
    // Nobody is exact, so a run of a person has to work when it is a little off.
    const { prefer = person === null ? 'fastest' : 'safest', hold = [Math.max(DEFAULTS.hold[0], person?.limits.press ?? 0), DEFAULTS.hold[1]] } = options;
    const problem = person === null ? given : asPerson(given, person);
    const { game } = problem;
    checkGame(game, seed, MEASURE.check);
    const scale = measureGame(problem, seed, cell);
    this.given = given;
    this.rate = game.rate;
    this.route = new Route(problem);
    this.hands = new Hands(game);
    this.random = new Random(seed);
    this.prefer = prefer;
    this.longest = this.toTicks(longest);
    this.setup = { scale, hold: [Math.max(1, hold[0] * game.rate), Math.max(1, hold[1] * game.rate)], person };
    this.controls = game.controls;
    this.topSpeed = scale.speed;

    const at = spotOf(game.position());
    const start = this.placeOf(touchedIn(game) ?? START, 0);
    start.touch(at, scale.cell);
    start.tick = 0;
    start.left = this.guess(0, at);
    this.root = {
      id: this.lastMoment, key: 0, parent: null, plan: [], tick: 0, passed: 0, last: start, lastTick: 0, isTouching: true,
      at, speed: 0, left: start.left, saved: game.save(), hasSaved: true, visits: 0, isGood: true,
    };
    this.keep(this.root);
    const goal = this.route.stops.at(-1);
    if (goal !== undefined) {
      const end = new Place(this.places.length, GOAL, this.route.stops.length, goal.bounds);
      this.placeKeys.set(keyOf(GOAL, end.passed), end);
      this.places.push(end);
      end.left = 0;
    }
    this.refresh();
  }

  /** Who plays, or null when any input is allowed. */
  get person(): Person | null {
    return this.setup.person;
  }

  private get scale(): Scale {
    return this.setup.scale;
  }

  /** Ticks of the best run. */
  private get bestTicks(): number {
    return this.best?.ticks ?? Infinity;
  }

  private toTicks(seconds: number): number {
    return Math.max(1, Math.round(seconds * this.rate));
  }

  /** Ticks for the way left at the usual speed. */
  private guess(passed: number, at: Spot): number {
    return (this.route.left(passed, at) / this.scale.speed) * this.rate;
  }

  /** The least ticks that anyone could need from here. */
  private least(passed: number, at: Spot): number {
    return (this.route.shortest(passed, at) / (this.topSpeed * FASTER)) * this.rate;
  }

  /** Tries since the last call. */
  takeTrails(): Trail[] {
    const { trails } = this;
    this.trails = [];
    return trails;
  }

  get momentCount(): number {
    return this.moments.length;
  }

  // -- Handing out work -----------------------------------------------------

  nextJob(): Job {
    const urgent = this.urgent.shift();
    if (urgent !== undefined) return urgent();
    const check = this.jobs % CHECKS.every === 0 ? this.checkJob() : null;
    if (check !== null) return check;
    const shares = this.best === null ? SHARES.before : SHARES.after;
    if (this.best !== null) {
      const map = this.mapJob();
      if (map !== null) return map;
    }
    const roll = this.random.next();
    if (roll < shares.tune) return this.tuneJob() ?? this.exploreJob();
    if (roll < shares.tune + shares.link) return this.linkJob() ?? this.exploreJob();
    return this.exploreJob();
  }

  private base(budget: number, longest: number): { number: number; seed: number; budget: number; longest: number; best: number; topSpeed: number; mechanics: readonly Mechanic[] } {
    this.jobs++;
    return {
      number: this.jobs,
      seed: this.random.whole(0, 2 ** 31),
      budget,
      longest,
      best: this.bestTicks,
      topSpeed: this.topSpeed * FASTER,
      mechanics: this.mechanics.list,
    };
  }

  private send(job: Job, moments: readonly Moment[], about: About): Job {
    this.pending.set(job.number, { moments, about });
    return job;
  }

  /** Looks at places that hardly anyone went on from, also when no fast run goes there: a skip is only one next to the way around it. */
  private mapJob(): Job | null {
    const { random } = this;
    const [first, ...others] = this.places.filter(({ moments }) => moments.length > 0);
    const place = others.reduce((a, b) => (b.mapped < a.mapped ? b : a), first ?? this.root.last);
    if (!random.chance(place.mapped < EXPLORE.looks ? EXPLORE.mapping : EXPLORE.mapped)) return null;
    place.mapped++;
    const standing = place.moments.filter(({ isTouching }) => isTouching);
    const moment = random.pick(standing.length > 0 ? standing : place.moments);
    this.working = { what: `looking around from ${place.name}`, why: 'to know the ordinary way too' };
    const job: Job = { ...this.base(JOB.mapTicks, this.longest), best: Infinity, kind: 'explore', isRoaming: false, start: this.startOf(moment), ideas: [], targets: [] };
    return this.send(job, [moment], { kind: 'explore' });
  }

  private visit(moment: Moment): void {
    moment.visits++;
    moment.last.visits++;
  }

  private exploreJob(): Job {
    const moment = this.chooseMoment();
    this.visit(moment);
    const targets = this.links.targetsOf(moment.last).map((place) => place.target);
    this.working = { what: `exploring from ${moment.last.name}`, why: moment.visits === 1 ? 'nobody went on from this moment yet' : 'it looks promising' };
    const job: Job = {
      ...this.base(JOB.ticks, this.longest), kind: 'explore', isRoaming: true, start: this.startOf(moment), ideas: this.ideasFor(moment), targets, mechanics: this.mechanics.list,
    };
    return this.send(job, [moment], { kind: 'explore' });
  }

  /** Moves that worked from the same place, from about the same moment on. */
  private ideasFor({ last, tick, lastTick }: Moment): Plan[] {
    const { stride } = this;
    const since = tick - lastTick;
    return [...last.out.values()]
      .toSorted((a, b) => a.ticks + Math.min(a.to.rest, a.to.left) - b.ticks - Math.min(b.to.rest, b.to.left))
      .slice(0, EXPLORE.ideas)
      .map(({ plan, leftAt, start }) => dropPlan(plan, stride, Math.max(0, leftAt - start.tick) + since))
      .filter((plan) => plan.length > 0);
  }

  private get stride(): number {
    return this.hands.stride;
  }

  /** Promising, or hardly tried. Both count, or it would run into the same wall forever. */
  private chooseMoment(): Moment {
    const { random, moments } = this;
    const isPromising = random.chance(EXPLORE.promising);
    const tired = EXPLORE.tired * this.rate;
    const worn = EXPLORE.worn * this.rate;
    let chosen = this.root;
    let lowest = Infinity;
    for (let count = 0; count < EXPLORE.among; count++) {
      const moment = random.pick(moments);
      const cost = isPromising ? this.costOf(moment) + tired * moment.visits + worn * moment.last.visits : moment.visits + random.next();
      if (cost >= lowest) continue;
      lowest = cost;
      chosen = moment;
    }
    return chosen;
  }

  /** The time of the fastest run through this moment, as far as anyone can say. */
  private costOf({ tick, lastTick, last: { rest }, left }: Moment): number {
    // Before anyone got there it is better to be close than to be early.
    if (this.best === null) return tick * EXPLORE.early + left;
    return tick + (rest === Infinity ? left : Math.max(rest - (tick - lastTick), 0));
  }

  private linkJob(): Job | null {
    const ranked = this.links.pick(this.random);
    if (ranked === null) return null;
    const { from, to, gain } = ranked;
    const link = this.links.get(from, to);
    const moments = this.startsFor(from, to, link.elites.map(({ moment }) => moment));
    if (moments.length === 0) return null;
    const { speed } = this.scale;
    const way = Math.max(...moments.map(({ at }) => wayToBox(to, at)));
    const seconds = `${(gain / this.rate).toFixed(2)} s`;
    const isProven = from.out.has(to);
    this.working = {
      what: `${isProven ? 'a faster way' : 'a way'} from ${from.name} to ${to.name}`,
      why: this.best === null ? `closest miss ${describeMiss(link.miss)}` : `could save ${seconds}${isProven ? '' : `, closest miss ${describeMiss(link.miss)}`}`,
    };
    const job: Job = {
      ...this.base(JOB.ticks, this.toTicks((way / speed) * LINK.slack + LINK.extra)),
      kind: 'link',
      starts: moments.map((moment) => this.startOf(moment)),
      target: to.target,
      elites: link.elites.flatMap(({ moment, plan, score }) => {
        const start = moments.indexOf(moment);
        return start < 0 ? [] : [{ start, plan, score }];
      }),
    };
    return this.send(job, moments, { kind: 'link', from, to });
  }

  /** Moments of a place that are early, fast or close, each time some others. */
  private startsFor(from: Place, to: Place, known: readonly Moment[]): Moment[] {
    const { random, scale } = this;
    const good = from.moments.filter(({ isGood }) => isGood);
    if (good.length === 0) return [];
    const picked = new Set(known.filter(({ isGood }) => isGood).slice(0, LINK.starts / 2));
    const others: Moment[] = [];
    for (let count = 0; count < LINK.among; count++) others.push(random.pick(good));
    const costs = new Map(others.map((moment) => {
      const speed = Math.max(scale.speed, moment.speed);
      return [moment, moment.tick + (wayToBox(to, moment.at) / speed) * this.rate + random.between(0, this.rate / 2)];
    }));
    for (const moment of [...costs.keys()].toSorted((a, b) => (costs.get(a) ?? 0) - (costs.get(b) ?? 0))) {
      if (picked.size >= LINK.starts) break;
      picked.add(moment);
    }
    return [...picked];
  }

  private tuneJob(): Job | null {
    const { best, random } = this;
    if (best === null) return null;
    const budget = Math.max(JOB.ticks, best.ticks * JOB.tuneRuns);
    const within = TUNE.within * this.scale.cell;
    const back = this.toTicks(TUNE_PLAN.back);
    const common = { start: this.startOf(this.root), back };
    if (this.splices.length > 0 && random.chance(TUNE_PLAN.spliced)) {
      const splice = this.pickSplice();
      this.working = {
        what: `mending the run after a new way to ${splice.place.name}`,
        why: `it gets there ${(splice.gain / this.rate).toFixed(2)} s sooner`,
      };
      const guide = { path: best.path, within, after: splice.joined, ahead: splice.gain };
      const job: Job = { ...this.base(budget, 0), kind: 'tune', ...common, plays: 0, plan: splice.plan, from: Math.max(0, splice.joined - back), to: best.ticks, guide, score: splice.score };
      return this.send(job, [this.root], { kind: 'tune', splice, run: best });
    }
    const plays = this.prefer === 'safest' && random.chance(TUNE_PLAN.careful) ? TUNE_PLAN.plays : 0;
    const window = this.toTicks(TUNE_PLAN.window);
    const from = Math.max(0, random.whole(-window, best.ticks - 1));
    this.working = { what: 'small changes to the best run', why: `${(from / this.rate).toFixed(1)} s into it` };
    const guide = { path: best.path, within, after: 0, ahead: 0 };
    const job: Job = { ...this.base(plays > 0 ? budget * 2 : budget, 0), kind: 'tune', ...common, plays, plan: best.plan, from, to: from + window, guide, score: plays > 0 ? best.score : best.time };
    return this.send(job, [this.root], { kind: 'tune', splice: null, run: best });
  }

  private pickSplice(): Splice {
    const { random, splices } = this;
    const worth = splices.map((splice) => this.worthOf(splice));
    let left = random.next() * worth.reduce((sum, value) => sum + value, 0);
    for (const [index, splice] of splices.entries()) {
      left -= worth[index] ?? 0;
      if (left <= 0) return splice;
    }
    return random.pick(splices);
  }

  /** Ticks to win, less for each job that did not get it further. */
  private worthOf({ gain, stale }: Splice): number {
    return gain / (1 + (4 * stale) / TUNE_PLAN.stale);
  }

  /** Measures how often things work that people are told about. */
  private checkJob(): Job | null {
    const { best } = this;
    if (best !== null && !best.isWaiting && (best.works === null || best.exact === null)) {
      best.isWaiting = true;
      const stops = this.person === null ? [] : best.stops.map(({ place, tick }) => ({ name: place.name, tick }));
      return this.measureRun(best.plan, { kind: 'works', run: best }, CHECKS.plays, Infinity, stops);
    }
    for (const { edge } of this.skips) {
      if (edge.works !== null || edge.isWaiting) continue;
      edge.isWaiting = true;
      return this.measureEdge(edge);
    }
    return null;
  }

  private measureRun(plan: Plan, about: About, plays: number, mostLost = Infinity, stops: MeasureJob['stops'] = []): Job {
    this.working = { what: 'playing the best run again', why: plays === 0 ? 'to be sure that it works' : 'to see how often it works' };
    const job: Job = { ...this.base(0, 0), kind: 'measure', start: this.startOf(this.root), plan, place: GOAL, plays, mostLost, stops };
    return this.send(job, [this.root], about);
  }

  private measureEdge(edge: Edge): Job {
    const { stride } = this;
    let { start, plan } = edge;
    while (start.tick > edge.leftAt && start.parent !== null) {
      plan = joinPlans([start.plan, plan], stride);
      start = start.parent;
    }
    this.working = { what: `playing ${edge.from.name} to ${edge.to.name} again`, why: 'to see how often it works' };
    const job: Job = { ...this.base(0, 0), kind: 'measure', start: this.startOf(start), plan, place: edge.to.name, plays: CHECKS.plays, mostLost: Infinity, stops: this.person === null ? [] : [{ name: edge.to.name, tick: edge.leftAt - start.tick + edge.ticks }] };
    return this.send(job, [start], { kind: 'edge', edge, plan: edge.plan, offset: edge.leftAt - start.tick });
  }

  private startOf(moment: Moment): Start {
    const plans: Plan[] = [];
    let from = moment;
    while (!from.hasSaved && from.parent !== null) {
      plans.unshift(from.plan);
      from = from.parent;
    }
    const { id, at, tick, passed, last, lastTick } = moment;
    return { id, saved: from.saved, lead: joinPlans(plans, this.stride), at, tick, passed, last: last.name, lastPassed: last.passed, lastTick };
  }

  /** All moves from the start of the run to a moment. */
  planTo(moment: Moment): Plan {
    const plans: Plan[] = [];
    for (let at: Moment | null = moment; at !== null; at = at.parent) plans.unshift(at.plan);
    return joinPlans(plans, this.stride);
  }

  /** What the game gets when a plan is played from the start. */
  inputsOf(plan: Plan): readonly Move<InputOf<C>>[] {
    return inputsOf(this.given, this.root.saved, plan, this.person);
  }

  /** Runs worth keeping in a file: the best one, the fastest way over each move, and to each place. */
  keepsakes(): Plan[] {
    const plans = new Map<string, Plan>();
    const add = (plan: Plan): void => {
      plans.set(plan.join(), plan);
    };
    if (this.best !== null) add(this.best.plan);
    for (const place of this.places) {
      for (const { start, plan } of place.out.values()) add(joinPlans([this.planTo(start), plan], this.stride));
      for (const moment of place.moments.toSorted((a, b) => a.tick - b.tick).slice(0, KEEP.moments)) add(this.planTo(moment));
    }
    return [...plans.values()];
  }

  /** Goes on from what another search kept. The runs are played again, so nothing is taken for granted. */
  recall(plans: readonly Plan[]): void {
    for (let at = 0; at < plans.length; at += KEEP.each) {
      const some = plans.slice(at, at + KEEP.each);
      this.unplayed.add(some);
      this.urgent.push(() => {
        this.working = { what: 'playing what it knew again', why: 'the game may have changed' };
        return this.send({ ...this.base(0, 0), kind: 'replay', start: this.startOf(this.root), plans: some }, [this.root], { kind: 'replay', plans: some });
      });
    }
  }

  /** Is it still finding out whether the runs that it was given work? */
  get isRecalling(): boolean {
    return this.unplayed.size > 0 || (this.best === null && this.confirming > 0);
  }

  /** The place with this name, when a run touched it before. */
  find(name: string, passed: number): Place | undefined {
    return this.placeKeys.get(keyOf(name, passed));
  }

  // -- Learning from results ------------------------------------------------

  apply(result: JobResult): void {
    const pending = this.pending.get(result.number);
    if (pending === undefined) throw new Error(`Nobody asked for job ${result.number}.`);
    this.pending.delete(result.number);
    const { about, moments } = pending;
    const byId = new Map(moments.map((moment) => [moment.id, moment]));

    this.tries += result.tries;
    this.ticks += result.ticks;
    this.topSpeed = Math.max(this.topSpeed, result.topSpeed);
    for (const [why, times] of Object.entries(result.failures)) this.failures[why] = (this.failures[why] ?? 0) + times;
    this.trails.push(...result.trails);
    for (const { id, saved } of result.saved) {
      const moment = byId.get(id);
      if (moment === undefined || moment.hasSaved) continue;
      moment.saved = saved;
      moment.hasSaved = true;
    }
    for (const id of result.strays) {
      const moment = byId.get(id);
      if (moment !== undefined) this.drop(moment);
      this.strays++;
    }
    // A run that is being confirmed gets to the goal again. That is no news.
    const isNews = about.kind !== 'confirm' && about.kind !== 'works';
    for (const sighting of result.sightings) this.see(sighting, byId, isNews);
    for (const arrival of result.arrivals) this.arrive(arrival, byId);
    for (const { target, start, miss, plan } of result.misses) {
      const [moment, to] = [byId.get(start), this.places[target]];
      if (moment !== undefined && to !== undefined && moment.last !== to) this.links.learn(this.links.get(moment.last, to), [{ moment, plan, score: miss }], null);
    }
    this.mechanics.learn(result.lessons, result.practice);
    this.finish(about, result, moments);
    this.results++;
    if (this.results % JOB.refresh === 0) this.refresh();
  }

  private finish(about: About, result: JobResult, moments: readonly Moment[]): void {
    const { measured, tuned } = result;
    switch (about.kind) {
      case 'explore':
        return;
      case 'replay':
        this.unplayed.delete(about.plans);
        return;
      case 'link': {
        const elites = result.elites.flatMap(({ start, plan, score }) => {
          const moment = moments[start];
          return moment === undefined ? [] : [{ moment, plan, score }];
        });
        this.links.learn(this.links.get(about.from, about.to), elites, result.ticks);
        return;
      }
      case 'tune': {
        const { splice } = about;
        if (splice !== null) {
          splice.stale = tuned === null ? splice.stale + result.ticks : 0;
          if (tuned !== null) Object.assign(splice, { plan: tuned.plan, score: tuned.score, lostAt: tuned.lostAt });
          // It got to the goal, or it is hopeless: either way this one is done.
          if ((tuned !== null && tuned.ticks !== null) || splice.stale > TUNE_PLAN.stale) this.splices = this.splices.filter((other) => other !== splice);
        }
        if (tuned !== null && tuned.ticks !== null && tuned.score < (this.best?.score ?? Infinity)) this.confirm(tuned.plan, tuned.time);
        return;
      }
      case 'confirm':
        this.confirming--;
        if (measured !== null) this.crown(about.plan, about.time, measured, result.sightings);
        return;
      case 'works':
        if (measured !== null) Object.assign(about.run, { works: measured.works, exact: measured.exact });
        return;
      case 'edge': {
        const { edge, plan, offset } = about;
        edge.isWaiting = false;
        if (measured === null || edge.plan !== plan) return;
        edge.works = measured.works;
        // What came before the move is not part of it.
        edge.exact = measured.exact.filter((tick) => tick >= offset).length;
        edge.path = measured.path.slice(offset * 3);
        return;
      }
    }
  }

  private see({ from, fromPassed, to, toPassed, ticks, start, plan, leftAt, at, times }: Sighting, byId: ReadonlyMap<number, Moment>, isNews: boolean): void {
    const moment = byId.get(start);
    if (moment === undefined) return;
    const a = this.placeOf(from, fromPassed);
    const b = this.placeOf(to, toPassed);
    const tick = leftAt + ticks;
    b.tick = Math.min(b.tick, tick);
    if (to !== GOAL) {
      b.touch(at, this.scale.cell);
      b.left = Math.min(b.left, this.guess(toPassed, at));
    } else if (isNews && tick < this.bestTicks) this.confirm(joinPlans([this.planTo(moment), plan], this.stride), tick);
    const known = a.out.get(b);
    if (known === undefined) {
      const edge: Edge = { from: a, to: b, ticks, start: moment, plan, leftAt, times, works: null, exact: 0, path: [], isWaiting: false };
      a.out.set(b, edge);
      b.into.set(a, edge);
      return;
    }
    known.times += times;
    if (known.ticks <= ticks) return;
    Object.assign(known, { ticks, start: moment, plan, leftAt, works: null });
  }

  private arrive({ key, start, plan, tick, passed, place, last, lastPassed, lastTick, at, speed }: Arrival, byId: ReadonlyMap<number, Moment>): void {
    const parent = byId.get(start);
    if (parent === undefined || this.route.isDone(passed)) return;
    const known = this.archive.get(key);
    if (known !== undefined && known.tick <= tick) return;
    const from = this.placeOf(last, lastPassed);
    this.lastMoment++;
    const moment: Moment = {
      id: this.lastMoment, key, parent, plan, tick, passed, last: from, lastTick, isTouching: place !== null,
      at, speed, left: this.guess(passed, at), saved: null, hasSaved: false, visits: 0, isGood: true,
    };
    if (known !== undefined) this.drop(known);
    this.keep(moment);
    from.speed = Math.max(from.speed, speed);
    if (place === null) return;
    from.touch(at, this.scale.cell);
    this.splice(moment);
  }

  /** A sooner way to a place on the best run may make all of it faster. */
  private splice(moment: Moment): void {
    const { best } = this;
    const stop = best?.stops.find(({ place }) => place === moment.last);
    if (best === null || stop === undefined || moment.tick !== moment.lastTick || moment.tick >= stop.tick) return;
    const gain = stop.tick - moment.tick;
    const same = this.splices.find(({ place }) => place === moment.last);
    if (same !== undefined && same.gain >= gain) return;
    const plan = joinPlans([this.planTo(moment), dropPlan(best.plan, this.stride, stop.tick)], this.stride);
    this.splices = this.splices.filter((other) => other !== same);
    this.splices.push({ place: moment.last, plan, joined: moment.tick, gain, score: null, lostAt: moment.tick, stale: 0 });
    if (this.splices.length <= TUNE_PLAN.splices) return;
    const worst = this.splices.reduce((a, b) => (this.worthOf(b) < this.worthOf(a) ? b : a));
    this.splices = this.splices.filter((other) => other !== worst);
  }

  /** Nothing is the best run before it was played from the very start. */
  private confirm(plan: Plan, time: number): void {
    this.confirming++;
    this.urgent.push(() => {
      const plays = this.prefer === 'safest' ? CHECKS.plays : 0;
      const spare = (this.best?.score ?? Infinity) - time;
      return this.measureRun(plan, { kind: 'confirm', plan, time }, plays, (spare / TUNE.priceOfLoss) * plays);
    });
  }

  private crown(plan: Plan, time: number, { isTrue, path, works }: Measured, sightings: readonly Sighting[]): void {
    if (!isTrue) {
      this.strays++;
      return;
    }
    const ticks = path.length / 3 - 1;
    const score = this.prefer === 'safest' ? time + TUNE.priceOfLoss * (1 - works) : time;
    if (score >= (this.best?.score ?? Infinity)) return;
    const before = this.best?.ticks;
    const stops = sightings
      .map(({ to, toPassed, leftAt, ticks: takes }) => ({ place: this.placeOf(to, toPassed), tick: leftAt + takes }))
      .toSorted((a, b) => a.tick - b.tick);
    this.best = { plan: cutPlan(plan, this.stride, ticks), ticks, path, stops: [{ place: this.root.last, tick: 0 }, ...stops], works: this.prefer === 'safest' ? works : null, exact: this.person === null ? [] : null, isWaiting: false, time, score };
    if (ticks !== before) this.history.push({ tries: this.tries, ticks, ticksPlayed: this.ticks });
    this.splices = this.splices.flatMap((splice) => {
      // The rest of the old best run is still in it, so only a win over the new one counts.
      const stop = this.best?.stops.find(({ place }) => place === splice.place);
      const gain = (stop?.tick ?? 0) - splice.joined;
      return gain > 0 && stop !== undefined ? [{ ...splice, gain, score: null, plan: joinPlans([cutPlan(splice.plan, this.stride, splice.joined), dropPlan(plan, this.stride, stop.tick)], this.stride) }] : [];
    });
    this.refresh();
  }

  // -- Moments and places ---------------------------------------------------

  private placeOf(name: string, passed: number): Place {
    const key = keyOf(name, passed);
    const known = this.placeKeys.get(key);
    if (known !== undefined) return known;
    const place = new Place(this.places.length, name, passed);
    this.placeKeys.set(key, place);
    this.places.push(place);
    return place;
  }

  private keep(moment: Moment): void {
    this.archive.set(moment.key, moment);
    if (this.canWin(moment)) this.moments.push(moment);
    moment.last.moments.push(moment);
  }

  private canWin({ tick, passed, at }: Moment): boolean {
    return tick + this.least(passed, at) < this.bestTicks;
  }

  private drop(moment: Moment): void {
    if (moment === this.root) return;
    moment.isGood = false;
    if (this.archive.get(moment.key) === moment) this.archive.delete(moment.key);
  }

  /** Looks at everything again: ways to the goal, what is worth trying, and what can not win any more. */
  private refresh(): void {
    const goals = this.places.filter(({ name }) => name === GOAL);
    findRests(this.places, goals);
    const { best, bestTicks } = this;
    this.moments = this.moments.filter((moment) => moment.isGood && this.canWin(moment));
    if (this.archive.size > MOST_MOMENTS) {
      const all = [...this.archive.values()].toSorted((a, b) => this.costOf(a) - this.costOf(b));
      for (const moment of all.slice(MOST_MOMENTS / 2)) this.drop(moment);
      this.moments = this.moments.filter(({ isGood }) => isGood);
    }
    for (const place of this.places) {
      if (place.moments.some(({ isGood }) => !isGood)) place.moments.splice(0, Infinity, ...place.moments.filter(({ isGood }) => isGood));
    }
    this.links.rank(this.places, { scale: this.scale, rate: this.rate, best: bestTicks });
    this.skips = findSkips(this.places, best?.stops.map(({ place }) => place) ?? [], bestTicks, this.scale.cell);
  }
}

function keyOf(name: string, passed: number): string {
  return `${passed} ${name}`;
}

function describeMiss(miss: number): string {
  return miss === Infinity ? 'unknown' : Math.max(0, miss).toFixed(1);
}
