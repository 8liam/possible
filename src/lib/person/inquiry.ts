import type { Controls, Problem } from '../game/game.types.ts';
import { Search } from '../search/search.ts';
import type { SearchOptions } from '../search/search.ts';
import { describeBreak, findBreaks, overBy } from './breaks.ts';
import { ANY_HAND, INQUIRY, LIFTED } from './inquiry.config.ts';
import { inputsOf } from './person.ts';
import type { Break, PersonLimits } from './person.types.ts';

/**
 * Finds out why a person does not get to the goal. It first looks for any run
 * at all, and then for runs that break only one of the limits. The first one
 * that is found says which limit stands in the way. All of this stops as soon
 * as a person gets there after all.
 */
export class Inquiry<C extends Controls> {
  /** The search to work on now, or null when there is nothing left to find out. */
  current: Search<C> | null;
  private readonly problem: Problem<unknown, C>;
  private readonly options: SearchOptions;
  private readonly person: Search<C>;
  private readonly limits: PersonLimits;
  private readonly free: Search<C>;
  private waiting: (readonly (keyof PersonLimits)[])[] = [];
  private guilty: Break | null = null;
  private isProven = false;

  constructor(problem: Problem<unknown, C>, options: SearchOptions, person: Search<C>) {
    if (person.person === null) throw new Error('This search has no limits to ask about.');
    this.problem = problem;
    this.person = person;
    this.limits = person.person.limits;
    this.options = { ...options, prefer: 'fastest' };
    this.free = new Search(problem, { ...this.options, organic: false });
    this.current = this.free;
  }

  /** Is the current search done? */
  get isStageOver(): boolean {
    const { current, free, person } = this;
    return current === null || person.best !== null || current.best !== null || (current !== free && current.ticks >= this.enough);
  }

  /** Learns from the current search and begins the next one. */
  advance(): void {
    const { current, free, person } = this;
    if (current === null) return;
    if (person.best !== null) {
      this.current = null;
      return;
    }
    if (current.best !== null) {
      const breaks = this.breaksOf(current);
      this.guilty = breaks.reduce<Break | null>((worst, one) => (worst === null || overBy(one) > overBy(worst) ? one : worst), null);
      if (current === free) this.waiting = LIFTED.filter((group) => breaks.some(({ limit }) => group.includes(limit)));
      else {
        this.isProven = true;
        this.waiting = [];
      }
    }
    const next = this.waiting.shift();
    if (next === undefined) {
      this.current = null;
      return;
    }
    const lifted = Object.fromEntries(next.map((limit) => [limit, ANY_HAND[limit]]));
    this.current = new Search(this.problem, { ...this.options, organic: { ...this.limits, ...lifted } });
  }

  /** Null while nobody got to the goal, and when a person did. */
  get verdict(): string | null {
    const { free, person, guilty } = this;
    if (person.best !== null || free.best === null) return null;
    const claim = person.ticks >= this.enough ? INQUIRY.only : INQUIRY.unknown;
    // As long as the search with limits may just need more time, no input is to blame.
    if (guilty === null || claim === INQUIRY.unknown) return `${claim}.`;
    const input = describeBreak(guilty, free.rate);
    if (this.isProven) return `${claim}: ${input}.`;
    return this.current === null ? `${claim}. ${INQUIRY.several}: ${input}.` : `${claim}.`;
  }

  /** Ticks after which a search that found nothing says something. */
  private get enough(): number {
    return Math.max(INQUIRY.least, INQUIRY.times * (this.free.history[0]?.ticksPlayed ?? Infinity));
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
