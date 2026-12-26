import type { Random } from '../../utils/random.ts';
import type { Elite, Mechanic } from './job.types.ts';
import { cutPlan, dropPlan, joinPlans } from './plan.ts';
import type { Plan, Planner } from './plan.ts';
import { BREED, GROW } from './play.config.ts';
import type { Grower } from './player.ts';

/** Makes up moves while a try goes on, with what is known to work in the moment. */
export class Improviser implements Grower {
  used: { id: number; first: number; length: number }[] = [];
  /** How often it only holds on to the last move. */
  hold = 0;
  private readonly planner: Planner;
  private readonly random: Random;
  private readonly known = new Map<number, Mechanic[]>();

  constructor(planner: Planner, random: Random, mechanics: readonly Mechanic[]) {
    this.planner = planner;
    this.random = random;
    for (const mechanic of mechanics) {
      const list = this.known.get(mechanic.context);
      if (list === undefined) this.known.set(mechanic.context, [mechanic]);
      else list.push(mechanic);
    }
  }

  begin(hold = 0): this {
    this.used = [];
    this.hold = hold;
    return this;
  }

  grow(plan: number[], context: number): void {
    const { random, planner } = this;
    if (plan.length > 0 && random.chance(this.hold)) {
      const last = plan.slice(-planner.stride);
      last[0] = planner.ticks();
      plan.push(...last);
      return;
    }
    const known = this.known.get(context);
    if (known !== undefined && random.chance(GROW.mechanic)) {
      const { id, plan: moves } = random.pick(known);
      this.used.push({ id, first: plan.length, length: moves.length });
      plan.push(...moves);
    } else if (random.chance(GROW.goOn)) planner.addVaried(plan);
    else planner.addFresh(plan);
  }
}

/** One idea for a try. */
export interface Idea {
  readonly start: number;
  readonly plan: number[];
}

/**
 * Learns from the tries that came closest. New ones change one of them, move
 * it by the difference between two others, or join two.
 */
export class Breeder {
  readonly elites: Elite[];
  private readonly planner: Planner;
  private readonly random: Random;
  private readonly starts: number;

  constructor(planner: Planner, random: Random, starts: number, elites: readonly Elite[]) {
    this.planner = planner;
    this.random = random;
    this.starts = starts;
    this.elites = [...elites].toSorted((a, b) => a.score - b.score);
  }

  next(): Idea {
    const { random, planner, elites } = this;
    const { stride } = planner;
    const roll = random.next();
    if (elites.length === 0 || roll < BREED.fresh) return { start: random.whole(0, this.starts - 1), plan: [] };
    const base = this.pick();
    if (roll < BREED.fresh + BREED.change) return { start: base.start, plan: planner.vary(base.plan) };
    const other = this.pick();
    if (roll < BREED.fresh + BREED.change + BREED.blend) {
      const third = this.pick();
      const blended = other === third ? null : planner.blend(base.plan, other.plan, third.plan);
      return { start: base.start, plan: blended ?? planner.vary(base.plan) };
    }
    return { start: base.start, plan: this.join(base.plan, other.plan, stride) };
  }

  add(elite: Elite): void {
    const { elites } = this;
    const last = elites.at(-1);
    if (elites.length >= BREED.kept && last !== undefined && last.score <= elite.score) return;
    let at = elites.findIndex(({ score }) => score >= elite.score);
    if (at < 0) at = elites.length;
    // The same result again teaches nothing, and copies would push the others out.
    if (elites[at]?.score === elite.score) elites[at] = elite;
    else elites.splice(at, 0, elite);
    if (elites.length > BREED.kept) elites.pop();
  }

  private pick(): Elite {
    const { elites, random } = this;
    const elite = elites[Math.floor(elites.length * random.next() ** BREED.lean)];
    if (elite === undefined) throw new Error('Nothing to learn from.');
    return elite;
  }

  /** The beginning of one and the end of another. */
  private join(a: Plan, b: Plan, stride: number): number[] {
    const { random } = this;
    const [cutA, cutB] = [cutAt(a, stride, random), cutAt(b, stride, random)];
    return this.planner.vary(joinPlans([cutPlan(a, stride, cutA), dropPlan(b, stride, random.chance(1 / 2) ? cutA : cutB)], stride));
  }
}

function cutAt(plan: Plan, stride: number, random: Random): number {
  let ticks = 0;
  for (let at = 0; at < plan.length; at += stride) ticks += plan[at] ?? 0;
  return random.whole(0, ticks);
}
