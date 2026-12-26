import type { Random } from '../../utils/random.ts';
import { FOOTHOLDS } from './play.config.ts';
import type { Plan } from './plan.ts';
import type { Mark } from './player.ts';

export interface Foothold {
  readonly mark: Mark;
  /** The first `mark.at` numbers of it lead here. */
  readonly plan: Plan;
  /** Lower is better. */
  readonly cost: number;
  /** Tries from here that found nothing new. */
  wasted: number;
}

/**
 * Moments that a job found on the way and goes on from right away. Without
 * them it would play thousands of ticks from one and the same moment before
 * anyone learns from it.
 */
export class Footholds {
  private readonly known = new Map<number, Foothold>();
  private list: Foothold[] = [];
  private nearest: Foothold | null = null;
  private tried: Foothold | null = null;
  private fresh: { readonly key: number; readonly foothold: Foothold }[] = [];

  /** Is this moment new, or sooner than the one we have? */
  wants(key: number, ticks: number): boolean {
    const known = this.known.get(key);
    return known === undefined || known.mark.ticks > ticks;
  }

  /** Only counts once the try that found it is over: it may be falling already. */
  note(key: number, mark: Mark, plan: Plan, cost: number): void {
    this.fresh.push({ key, foothold: { mark, plan, cost, wasted: 0 } });
  }

  /** Keeps what was noted up to so many ticks. */
  settle(until: number): void {
    let isNew = false;
    for (const { key, foothold } of this.fresh) {
      if (foothold.mark.ticks > until || !this.wants(key, foothold.mark.ticks)) continue;
      const known = this.known.get(key);
      this.known.set(key, foothold);
      isNew = true;
      if (foothold.cost < (this.nearest?.cost ?? Infinity)) this.nearest = foothold;
      if (known === undefined) this.list.push(foothold);
      else this.list[this.list.indexOf(known)] = foothold;
    }
    this.fresh = [];
    if (this.tried !== null && !isNew) this.tried.wasted++;
    this.tried = null;
  }

  /** A good one that still leads to something. `tired` is what each try for nothing costs. */
  pick(random: Random, tired: number): Foothold | null {
    // The nearest of all would hardly ever be among a few random ones.
    let best = this.nearest;
    if (best === null) return null;
    for (let count = 0; count < FOOTHOLDS.among; count++) {
      const other = random.pick(this.list);
      if (other.cost + tired * other.wasted < best.cost + tired * best.wasted) best = other;
    }
    this.tried = best;
    return best;
  }
}
