import type { Random } from '../../utils/random.ts';
import { wayBetween } from '../game/areas.ts';
import type { Scale } from '../play/job.types.ts';
import type { Link, LinkElite, Place } from './graph.ts';
import { BREED } from '../play/play.config.ts';
import { EXPLORE, LINK } from './search.config.ts';

export interface RankedLink {
  readonly from: Place;
  readonly to: Place;
  /** Ticks that the whole run could save, at most. */
  readonly gain: number;
  readonly score: number;
}

/** What the scores are measured with. */
export interface Outlook {
  readonly scale: Scale;
  readonly rate: number;
  /** Ticks of the best run, or Infinity. */
  readonly best: number;
}

/**
 * All pairs of places, whether anyone got from one to the other or not. It
 * knows how much time each would save and how close the nearest try came, and
 * puts the work where the product is best.
 */
export class Links {
  private readonly known = new Map<Place, Map<Place, Link>>();
  private ranked: RankedLink[] = [];
  private readonly ahead = new Map<Place, Place[]>();

  get(from: Place, to: Place): Link {
    let row = this.known.get(from);
    if (row === undefined) this.known.set(from, (row = new Map()));
    let link = row.get(to);
    if (link === undefined) row.set(to, (link = { from, to, miss: Infinity, elites: [], stale: 0, stuck: 0, spent: 0 }));
    return link;
  }

  all(): Link[] {
    return [...this.known.values()].flatMap((row) => [...row.values()]);
  }

  /** The places that a link from here would pay for most. */
  targetsOf(from: Place): readonly Place[] {
    return this.ahead.get(from) ?? [];
  }

  /** Adds what a job found out. `spent` is null for a try that was meant for something else. */
  learn(link: Link, elites: readonly LinkElite[], spent: number | null): void {
    const before = link.elites[0]?.score ?? Infinity;
    const seen = new Set<number>();
    link.elites = [...link.elites, ...elites]
      .toSorted((a, b) => a.score - b.score)
      .filter(({ score }) => !seen.has(score) && seen.add(score))
      .slice(0, BREED.kept);
    const now = link.elites[0]?.score ?? Infinity;
    link.stale = isCloser(now, link.miss) ? 0 : link.stale + (spent ?? 0);
    link.stuck = isCloser(now, before) ? 0 : link.stuck + (spent ?? 0);
    link.miss = Math.min(link.miss, now);
    link.spent += spent ?? 0;
    if (now < 0 || link.stuck < LINK.restart) return;
    link.elites = [];
    link.stuck = 0;
  }

  rank(places: readonly Place[], { scale, rate, best }: Outlook): void {
    this.ahead.clear();
    const all: RankedLink[] = [];
    const least = LINK.least * rate;
    const goalIn = LINK.goal * rate;
    const near = LINK.near * scale.cell;
    const from = places.filter(({ tick }) => tick < Infinity).toSorted((a, b) => costOf(a) - costOf(b)).slice(0, LINK.places);
    const to = places.toSorted((a, b) => costOf(a) - costOf(b)).slice(0, LINK.places);
    for (const a of from) {
      const speed = Math.max(scale.speed, a.speed);
      const row = this.known.get(a);
      const mine: RankedLink[] = [];
      for (const b of to) {
        if (a === b || b.passed < a.passed || b.passed > a.passed + LINK.passes || a.rest === 0) continue;
        const edge = a.out.get(b);
        const way = wayBetween(a, b);
        const takes = edge === undefined ? Math.max(least, (way / speed) * rate) : edge.ticks * (1 - LINK.better);
        const arrives = a.tick + takes;
        // Nobody was at the goal yet, so there is no time to compare with.
        const sooner = b.tick === Infinity ? goalIn : b.tick - arrives;
        const gain = Math.min(sooner, best - arrives - Math.min(b.rest, b.left));
        if (gain <= 0) continue;
        const link = row?.get(b);
        const tired = 1 + (link?.stale ?? 0) / LINK.stale;
        const miss = Math.min(Math.max(0, link?.miss ?? Infinity), way * LINK.untried + scale.cell);
        const chance = edge === undefined ? Math.exp(-miss / near) : LINK.proven;
        mine.push({ from: a, to: b, gain, score: (gain * chance) / tired });
      }
      mine.sort((x, y) => y.score - x.score);
      this.ahead.set(a, mine.slice(0, EXPLORE.targets).map((link) => link.to));
      all.push(...mine.slice(0, LINK.shortlist));
    }
    this.ranked = all.toSorted((x, y) => y.score - x.score).slice(0, LINK.shortlist);
  }

  /** Better ones more often. Null when there is nothing to gain. */
  pick(random: Random): RankedLink | null {
    let left = random.next() * this.ranked.reduce((sum, { score }) => sum + score, 0);
    for (const link of this.ranked) {
      left -= link.score;
      if (left <= 0) return link;
    }
    return null;
  }
}

/** The time of the fastest run through a place, as far as anyone can say. */
export function costOf({ tick, rest, left }: Place): number {
  return (tick === Infinity ? 0 : tick) + (rest === Infinity ? left : rest);
}

/** Once a move works every tick counts. Until then it has to be clearly closer. */
function isCloser(now: number, before: number): boolean {
  return now < 0 ? now < before : now < before * (1 - LINK.closer);
}
