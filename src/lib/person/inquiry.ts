import type { Controls, Problem } from '../game/game.types.ts';
import { DEFAULTS } from '../search/search.config.ts';
import { Search } from '../search/search.ts';
import type { SearchOptions } from '../search/search.ts';
import { describeBreak, findBreaks, overBy } from './breaks.ts';
import { ANY_HAND, INQUIRY, LIFTED, SHAKING } from './inquiry.config.ts';
import { inputsOf } from './person.ts';
import type { Break, PersonLimits } from './person.types.ts';

type Group = readonly (keyof PersonLimits)[];

/**
 * Finds out why a person does not get to the goal. It first looks for any run
 * at all, a few times, and then for runs that break only one of the limits. The
 * first one that is found says which limit stands in the way. When none is, it
 * looks for one that breaks all of them. All of this stops as soon as a person
 * gets there after all.
 */
export class Inquiry<C extends Controls> {
  /** The search to work on now, or null when there is nothing left to find out. */
  current: Search<C> | null;
  private readonly problem: Problem<unknown, C>;
  private readonly options: SearchOptions;
  private readonly person: Search<C>;
  private readonly limits: PersonLimits;
  /** Searches without limits that found a run. */
  private readonly free: Search<C>[] = [];
  /** What is lifted in the current search. Null when there are no limits at all. */
  private lifted: Group | null = null;
  private waiting: Group[] = [];
  private suspects: Group = [];
  /** What the first run without limits did worst. */
  private worst: Break | null = null;
  /** What stands in the way, in words. */
  private reason: string | null = null;
  /** A run turned up that breaks no limit, so nothing can be said against a person. */
  private isDoubtful = false;
  /** With a mouse, a run can break no limit and still need a hand that never shakes. */
  private readonly canShake: boolean;

  constructor(problem: Problem<unknown, C>, options: SearchOptions, person: Search<C>) {
    if (person.person === null) throw new Error('This search has no limits to ask about.');
    this.problem = problem;
    this.person = person;
    this.limits = person.person.limits;
    this.options = { ...options, prefer: 'fastest' };
    this.canShake = Object.values(problem.game.controls).some(({ kind }) => kind.is === 'mouse');
    this.current = this.freeSearch();
  }

  /** Is the current search done? */
  get isStageOver(): boolean {
    const { current, lifted, person } = this;
    return current === null || person.best !== null || current.best !== null || (lifted !== null && current.ticks >= this.enough);
  }

  /** Learns from the current search and begins the next one. */
  advance(): void {
    const { current } = this;
    if (current === null) return;
    this.current = null;
    if (this.person.best !== null) return;
    if (this.lifted === null) this.current = this.afterFree(current);
    else if (current.best === null) this.current = this.nextLifted();
    else this.blame(current, this.lifted);
  }

  /** Null while nobody got to the goal, and when a person did. */
  get verdict(): string | null {
    const { free, person, reason, isDoubtful } = this;
    if (person.best !== null || free.length === 0) return null;
    // As long as the search with limits may just need more time, no input is to blame.
    if (isDoubtful || free.length < INQUIRY.free || person.ticks < this.enough) return `${INQUIRY.unknown}.`;
    return reason === null ? `${INQUIRY.only}.` : `${INQUIRY.only}${reason}.`;
  }

  /** Ticks after which a search that found nothing says something. */
  private get enough(): number {
    return Math.max(INQUIRY.least, INQUIRY.times * Math.max(...this.free.map(({ history }) => history[0]?.ticksPlayed ?? Infinity)));
  }

  private freeSearch(): Search<C> {
    const { seed = DEFAULTS.seed } = this.options;
    return new Search(this.problem, { ...this.options, organic: false, seed: seed + this.free.length });
  }

  private afterFree(search: Search<C>): Search<C> | null {
    // It was stopped before it found anything.
    if (search.best === null) return null;
    this.free.push(search);
    const breaks = this.breaksOf(search);
    if (breaks.length === 0) this.giveBack(search);
    if (this.isDoubtful) return null;
    this.worst = worstOf(breaks) ?? this.worst;
    if (this.free.length < INQUIRY.free) return this.freeSearch();
    const groups = LIFTED.filter((group) => breaks.some(({ limit }) => group.includes(limit)));
    this.waiting = this.canShake ? [...groups, SHAKING] : groups;
    this.suspects = this.waiting.flat();
    if (this.waiting.length > 1) this.waiting.push(this.suspects);
    return this.nextLifted();
  }

  private nextLifted(): Search<C> | null {
    const next = this.waiting.shift();
    if (next === undefined) return null;
    this.lifted = next;
    const lifted = Object.fromEntries(next.map((limit) => [limit, ANY_HAND[limit]]));
    return new Search(this.problem, { ...this.options, organic: { ...this.limits, ...lifted } });
  }

  /** The search got there with these limits lifted, so they are what stands in the way. */
  private blame(search: Search<C>, lifted: Group): void {
    if (lifted === SHAKING) {
      this.reason = `: ${INQUIRY.shakes} ${this.limits.tremor} degrees`;
      return;
    }
    const worst = lifted === this.suspects && this.worst !== null ? this.worst : worstOf(this.breaksOf(search));
    if (worst === null) {
      this.giveBack(search);
      return;
    }
    const input = describeBreak(worst, search.rate);
    this.reason = lifted === this.suspects ? `. ${INQUIRY.several}: ${input}` : `: ${input}`;
  }

  /** A run within all limits is one for the person to try. */
  private giveBack({ best }: Search<C>): void {
    this.isDoubtful = !this.canShake;
    if (best !== null) this.person.recall([best.plan]);
  }

  /** What is wrong with a run on the part of the way where the person is stuck, or anywhere when nothing is wrong there. */
  private breaksOf({ best, controls, hands, rate, person }: Search<C>): Break[] {
    if (best === null) return [];
    const breaks = findBreaks(controls, rate, this.limits, inputsOf(controls, hands, rate, best.plan, person));
    const known = new Set(this.person.places.filter(({ tick }) => tick < Infinity).map(({ name, passed }) => `${passed} ${name}`));
    const last = best.stops.findLastIndex(({ place: { name, passed } }) => known.has(`${passed} ${name}`));
    const [from = 0, to = Infinity] = [best.stops[last]?.tick, best.stops[last + 1]?.tick];
    const there = breaks.filter(({ tick }) => tick >= from && tick < to);
    return there.length > 0 ? there : breaks;
  }
}

function worstOf(breaks: readonly Break[]): Break | null {
  return breaks.reduce<Break | null>((worst, one) => (worst === null || overBy(one) > overBy(worst) ? one : worst), null);
}
