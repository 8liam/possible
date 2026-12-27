import { Random } from '../../utils/random.ts';
import { Route, spotOf } from '../game/areas.ts';
import type { Controls, Problem } from '../game/game.types.ts';
import { Breeder, Improviser } from './breeder.ts';
import { Footholds } from './footholds.ts';
import type { ExploreJob, Job, JobResult, LinkJob, Measured, MeasureJob, ReplayJob, Scale, Start, Tuned, TuneJob } from './job.types.ts';
import { Planner, cutPlan, ticksOf } from './plan.ts';
import type { Plan } from './plan.ts';
import { BREED, FOOTHOLDS, GROW, OFF, REACHED, TUNE } from './play.config.ts';
import { asPerson } from '../person/person.ts';
import type { Person } from '../person/person.ts';
import { Player } from './player.ts';
import type { Mark, Outcome, TryOptions } from './player.ts';

export type Finished = Pick<JobResult, 'elites' | 'tuned' | 'measured'>;
const NOTHING: Finished = { elites: [], tuned: null, measured: null };

/** What one thread needs to know about a search before its first job. */
export interface WorkerSetup {
  readonly scale: Scale;
  /** Shortest and longest time to hold controls, in ticks. */
  readonly hold: readonly [number, number];
  /** Who plays, when it has to be a person. */
  readonly person: Person | null;
}

/**
 * Does jobs in its own copy of the game. A job says all there is to know, so
 * it gives the same result in any thread.
 */
export class Worker<C extends Controls> {
  private readonly player: Player<unknown, C>;
  private readonly rate: number;
  private readonly hold: readonly [number, number];
  /** Ticks that a person is off, about. Null when nobody has to be a person. */
  private readonly timing: number | null;

  constructor(problem: Problem<unknown, C>, { scale, hold, person }: WorkerSetup) {
    const played = person === null ? problem : asPerson(problem, person);
    this.player = new Player(played, new Route(problem), scale, spotOf(problem.game.position()));
    this.timing = person === null ? null : person.limits.timing * problem.game.rate;
    this.rate = problem.game.rate;
    this.hold = hold;
  }

  run(job: Job): JobResult {
    this.player.begin();
    const finished = this.work(job, new Random(job.seed));
    return { number: job.number, ...this.player.finish(), ...finished };
  }

  private work(job: Job, random: Random): Finished {
    const planner = new Planner(this.player.hands, random, this.hold);
    const improviser = new Improviser(planner, random, job.mechanics);
    switch (job.kind) {
      case 'explore':
        return this.explore(job, random, planner, improviser);
      case 'link':
        return this.link(job, random, planner, improviser);
      case 'tune':
        return this.tune(job, random, planner);
      case 'measure':
        return this.measure(job, random);
      case 'replay':
        return this.replay(job);
      default:
        return job satisfies never;
    }
  }

  private explore({ start, ideas, isRoaming, targets, budget, longest, best, topSpeed }: ExploreJob, random: Random, planner: Planner, improviser: Improviser): Finished {
    const { player } = this;
    const saved = player.open(start);
    if (saved === null) return NOTHING;
    const footholds = new Footholds();
    const tired = FOOTHOLDS.tired * this.rate;
    while (player.played < budget) {
      const options = { best, topSpeed, grower: improviser.begin(), footholds };
      const more = Math.round(longest * random.between(0.5, 1));
      const foothold = isRoaming && random.chance(FOOTHOLDS.often) ? footholds.pick(random, tired) : null;
      if (foothold !== null) {
        const { mark, plan } = foothold;
        player.play(start, saved, plan.slice(0, mark.at), { ...options, longest: mark.ticks + more, from: mark }, targets);
        continue;
      }
      const plan = ideas.length > 0 && random.chance(GROW.idea) ? planner.vary(random.pick(ideas)) : [];
      player.play(start, saved, plan, { ...options, longest: more }, targets);
    }
    return NOTHING;
  }

  private link(job: LinkJob, random: Random, planner: Planner, improviser: Improviser): Finished {
    const { player } = this;
    const { target, longest, best, topSpeed, budget } = job;
    const opened = new Map<number, unknown>();
    const breeder = new Breeder(planner, random, job.starts.length, job.elites);
    const patience = Math.round(BREED.patience * this.rate);
    let refused = 0;
    while (player.played < budget && refused < job.starts.length) {
      const { start: index, plan } = breeder.next();
      const start = job.starts[index];
      if (start === undefined) continue;
      let saved = opened.get(index);
      if (saved === undefined) {
        saved = player.open(start);
        opened.set(index, saved);
        if (saved === null) refused++;
      }
      if (saved === null) continue;
      const outcome = player.play(start, saved, plan, { longest, best, topSpeed, target, patience, grower: improviser.begin(plan.length === 0 ? 0 : BREED.hold) });
      if (outcome.missTicks > 0) {
        breeder.add({ start: index, plan: cutPlan(plan, player.stride, outcome.missTicks), score: this.scoreOf(outcome, start.tick) });
      }
    }
    return { ...NOTHING, elites: breeder.elites };
  }

  /** Lower is better: first how close it came, then how soon and how fast it got there. */
  private scoreOf({ isAtTarget, miss, ticks, speed }: Outcome, tick: number): number {
    if (!isAtTarget) return miss;
    const { scale } = this.player;
    const worth = Math.min(BREED.mostSpeed, speed / scale.speed) * BREED.speedIsWorth * this.rate;
    return tick + ticks - worth - REACHED;
  }

  /**
   * Small changes to a whole run, each one kept when the run is not worse for
   * it. A run that does not get to the goal is better when it gets further.
   */
  private tune(job: TuneJob, random: Random, planner: Planner): Finished {
    const { player } = this;
    const { stride } = player;
    const saved = player.open(job.start);
    if (saved === null) return NOTHING;
    // An empty mark list means that nothing inside the window can change.
    const [first] = this.marksOf(job, saved, job.plan, job.from, job.from + this.rate, []);
    if (first === undefined) return NOTHING;
    let best: Tuned = job.score === null ? this.judge(job, saved, job.plan, first, random, Infinity) : { plan: job.plan, score: job.score, time: Infinity, ticks: null, works: 0, lostAt: job.to };
    let isBetter = job.score === null;
    let marks = this.around(job, saved, best, []);
    while (player.played < job.budget && marks.length > 0) {
      const mark = random.pick(marks);
      const move = mark.at / stride;
      const plan = planner.vary(best.plan, move, Math.min(best.plan.length / stride, move + random.whole(1, TUNE.moves)));
      const tried = this.judge(job, saved, plan, mark, random, best.score);
      // As good as the best is good enough: small steps sideways lead out of dead ends.
      if (tried.score > best.score) continue;
      const isSameSpot = tried.lostAt === best.lostAt || (tried.score < REACHED && best.score < REACHED);
      isBetter ||= tried.score < best.score;
      best = tried;
      marks = this.around(job, saved, best, isSameSpot ? this.marksBefore(marks, mark, tried) : []);
    }
    return { ...NOTHING, tuned: isBetter ? best : null };
  }

  /** The marks where a change may help: the window of the job, or just before the spot where the run is lost. */
  private around(job: TuneJob, saved: unknown, { plan, score, lostAt }: Tuned, before: readonly Mark[]): Mark[] {
    if (score < REACHED) return this.marksOf(job, saved, plan, job.from, job.to, before);
    return this.marksOf(job, saved, plan, Math.max(job.from, lostAt - job.back), lostAt, before);
  }

  /**
   * The marks that a change at one of them leaves as they are. Not all marks of
   * the same tick do: those behind a skill that could not be done come later.
   */
  private marksBefore(marks: readonly Mark[], { at, played }: Mark, { ticks }: Tuned): Mark[] {
    const { stride } = this.player;
    // A run that got to the goal lost the skills that did nothing, so its moves have other numbers now.
    if (ticks !== null) for (let index = 0; index < at; index += stride) if (played[index] === 0) return [];
    return marks.filter((mark) => mark.at <= at);
  }

  /** The game at each move between two ticks. What comes before a change stays. */
  private marksOf({ start }: TuneJob, saved: unknown, plan: Plan, from: number, to: number, before: readonly Mark[]): Mark[] {
    const list = before.slice(0, -1);
    const last = before.at(-1);
    this.player.play(start, saved, [...plan], { longest: to + 1, best: Infinity, topSpeed: 1, marks: { list, from, to }, ...(last === undefined ? {} : { from: last }) });
    return list;
  }

  /** `limit` is the score to beat. It does not play on when that can not happen any more. */
  private judge(job: TuneJob, saved: unknown, plan: Plan, from: Mark, random: Random, limit: number): Tuned {
    const { player } = this;
    const { stride } = player;
    const { start, topSpeed, guide, plays } = job;
    // Holds the last move a little longer, for a run that got shorter.
    const coasting = [...plan];
    const last = coasting.length - stride;
    const coast = Math.round(TUNE.coast * this.rate);
    const longest = ticksOf(coasting, stride) + coast;
    if ((coasting[last] ?? 0) > 0) coasting[last] = (coasting[last] ?? 0) + coast;
    // A tick more than the best may turn out sturdier, but never faster.
    const best = plays > 0 ? Infinity : job.best + 1;
    const { isAtGoal, ticks, part, along } = player.play(start, saved, coasting, { longest, best, topSpeed, guide, from });
    if (!isAtGoal) return { plan, score: 2 * REACHED - along, time: Infinity, ticks: null, works: 0, lostAt: ticks };
    const kept = cutPlan(coasting, stride, ticks);
    const time = start.tick + ticks - 1 + part;
    if (plays === 0) return { plan: kept, score: time, time, ticks: start.tick + ticks, works: 1, lostAt: ticks };
    let works = 0;
    let lost = 0;
    const score = (): number => time + (TUNE.priceOfLoss * lost) / plays;
    for (let count = 0; count < plays && score() <= limit; count++) {
      const again = this.playOff(start, saved, kept, { longest, best, topSpeed, guide }, random);
      if (again.isAtGoal) works++;
      else lost += 1 - Math.min(1, again.along / ticks);
    }
    return { plan: kept, score: score(), time, ticks: start.tick + ticks, works: works / plays, lostAt: ticks };
  }

  /** Plays a plan a little off: the player is, or else the timing. */
  private playOff(start: Start, saved: unknown, plan: Plan, options: TryOptions, random: Random): Outcome {
    const off = [...plan];
    const { stride } = this.player;
    if (this.timing !== null) {
      // Each change of controls comes too early or too late, and the next one is meant for its own time again.
      for (let at = stride; at < off.length; at += stride) {
        const [before, after] = [off[at - stride] ?? 1, off[at] ?? 1];
        // A skill ends when it is over, whatever the clock says.
        if (before < 1 || after < 1) continue;
        const by = Math.min(after - 1, Math.max(1 - before, Math.round(random.normal(this.timing))));
        off[at - stride] = before + by;
        off[at] = after - by;
      }
    } else if (!this.player.canNudge) {
      const sure = random.whole(0, off.length / stride - 1) * stride;
      for (let at = 0; at < off.length; at += stride) {
        if ((off[at] ?? 1) > 0 && (at === sure || random.chance(OFF.moves))) off[at] = Math.max(1, (off[at] ?? 1) + (random.chance(1 / 2) ? 1 : -1));
      }
    }
    const last = off.length - stride;
    if ((off[last] ?? 0) > 0) off[last] = (off[last] ?? 0) + Math.round(OFF.late * this.rate);
    return this.player.play(start, saved, off, { ...options, nudge: random });
  }

  /** The changes of controls that can not come one tick earlier, and not one later either. */
  private exactTicks(start: Start, saved: unknown, plan: Plan, stops: MeasureJob['stops'], topSpeed: number): number[] {
    if (stops.length === 0) return [];
    const { player } = this;
    const { stride } = player;
    const marks: Mark[] = [];
    player.play(start, saved, [...plan], { longest: ticksOf(plan, stride), best: Infinity, topSpeed, marks: { list: marks, from: 0, to: Infinity } });
    const late = Math.round(OFF.late * this.rate);
    const exact: number[] = [];
    for (const [index, mark] of marks.entries()) {
      const next = marks[index + 1];
      const stop = next === undefined ? undefined : stops.find(({ tick }) => tick > next.ticks);
      if (next === undefined || stop === undefined) continue;
      const [first, second] = [plan[mark.at] ?? 1, plan[next.at] ?? 1];
      if (first < 1 || second < 1) continue;
      const works = [-1, 1].some((by) => {
        if (first + by < 1 || second - by < 1) return false;
        const off = [...plan];
        off[mark.at] = first + by;
        off[next.at] = second - by;
        const target = { id: -1, name: stop.name, passed: 0, box: FAR, spots: [] };
        return hasArrived(player.play(start, saved, off, { longest: stop.tick + late, best: Infinity, topSpeed, target, from: mark }));
      });
      if (!works) exact.push(next.ticks);
    }
    return exact;
  }

  private replay({ start, plans, topSpeed }: ReplayJob): Finished {
    const saved = this.player.open(start);
    if (saved === null) return NOTHING;
    for (const plan of plans) this.player.play(start, saved, [...plan], { longest: ticksOf(plan, this.player.stride), best: Infinity, topSpeed });
    return NOTHING;
  }

  private measure({ start, plan, place, plays, mostLost, stops, topSpeed }: MeasureJob, random: Random): Finished {
    const { player } = this;
    const saved = player.open(start);
    if (saved === null) return { ...NOTHING, measured: { isTrue: false, works: 0, exact: [], path: [] } };
    const target = { id: -1, name: place, passed: 0, box: FAR, spots: [] };
    const longest = ticksOf(plan, player.stride);
    const options = { best: Infinity, topSpeed, target };
    const isTrue = hasArrived(player.play(start, saved, [...plan], { ...options, longest }));
    const path = [...player.path];
    // Being off may take a moment longer.
    const patient = { ...options, longest: longest + Math.round(OFF.late * this.rate) };
    let works = 0;
    if (isTrue) {
      for (let count = 0; count < plays && count - works <= mostLost; count++) if (hasArrived(this.playOff(start, saved, plan, patient, random))) works++;
    }
    const measured: Measured = { isTrue, works: plays === 0 ? Number(isTrue) : works / plays, exact: isTrue ? this.exactTicks(start, saved, plan, stops, topSpeed) : [], path };
    return { ...NOTHING, measured };
  }
}

function hasArrived({ isAtGoal, isAtTarget }: Outcome): boolean {
  return isAtGoal || isAtTarget;
}

/** A target that is found by its name only. */
const FAR = { min: [Infinity, Infinity, Infinity], max: [Infinity, Infinity, Infinity] } as const;
