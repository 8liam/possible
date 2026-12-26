import type { Random } from '../../utils/random.ts';
import type { Hands } from '../game/controls.ts';
import type { Control } from '../game/game.types.ts';
import { SKILLS, VARY } from './play.config.ts';

/**
 * Moves, one after the other: the ticks to hold it, then a number for each
 * control. One flat list is quick to copy, to send and to do sums with.
 * Ticks below zero are a skill that goes on until it is over by itself. The
 * number says how long that took the last time.
 */
export type Plan = readonly number[];

export function ticksOf(plan: Plan, stride: number): number {
  let ticks = 0;
  for (let at = 0; at < plan.length; at += stride) ticks += Math.abs(plan[at] ?? 0);
  return ticks;
}

/** The first ticks of a plan. */
export function cutPlan(plan: Plan, stride: number, ticks: number): number[] {
  const cut: number[] = [];
  let left = ticks;
  for (let at = 0; at < plan.length && left > 0; at += stride) {
    const held = plan[at] ?? 0;
    // A skill that could not be done here did nothing.
    if (held === 0) continue;
    const length = Math.abs(held);
    cut.push(length > left ? left : held);
    for (let index = 1; index < stride; index++) cut.push(plan[at + index] ?? 0);
    left -= length;
  }
  return cut;
}

/** What comes after the first ticks of a plan. */
export function dropPlan(plan: Plan, stride: number, ticks: number): number[] {
  const rest: number[] = [];
  let left = ticks;
  for (let at = 0; at < plan.length; at += stride) {
    const held = plan[at] ?? 0;
    const length = Math.abs(held);
    if (left >= length) {
      left -= length;
      continue;
    }
    rest.push((length - left) * Math.sign(held));
    left = 0;
    for (let index = 1; index < stride; index++) rest.push(plan[at + index] ?? 0);
  }
  return rest;
}

/** Puts plans behind each other. Where the same controls go on, it stays one move. */
export function joinPlans(plans: readonly Plan[], stride: number): number[] {
  const joined: number[] = [];
  for (const plan of plans) {
    for (let at = 0; at < plan.length; at += stride) {
      const last = joined.length - stride;
      // One that ended by itself can not go on.
      let isSame = last >= 0 && (joined[last] ?? 0) > 0;
      for (let index = 1; isSame && index < stride; index++) isSame = joined[last + index] === plan[at + index];
      const held = plan[at] ?? 0;
      if (isSame) joined[last] = held < 0 ? held - (joined[last] ?? 0) : held + (joined[last] ?? 0);
      else for (let index = 0; index < stride; index++) joined.push(plan[at + index] ?? 0);
    }
  }
  return joined;
}

/** Changes plans. All of its ways to do that keep to what the player can do. */
export class Planner {
  readonly stride: number;
  private readonly hands: Hands;
  private readonly random: Random;
  private readonly shortest: number;
  private readonly longest: number;

  constructor(hands: Hands, random: Random, hold: readonly [number, number]) {
    this.hands = hands;
    this.random = random;
    this.stride = hands.stride;
    [this.shortest, this.longest] = hold;
  }

  /** Short holds are as likely as long ones. */
  ticks(): number {
    return Math.max(1, Math.round(this.shortest * (this.longest / this.shortest) ** this.random.next()));
  }

  /** One new move at the end. */
  addFresh(plan: number[]): void {
    const { random, hands } = this;
    const { skills } = hands;
    const skill = skills.length === 0 || random.chance(SKILLS.bare) ? 0 : random.whole(1, skills.length);
    const ticks = this.ticks();
    plan.push(skill > 0 && random.chance(SKILLS.whole) ? -ticks : ticks);
    for (const [index, control] of hands.list.entries()) {
      if (index === hands.skillAt) plan.push(skill);
      else plan.push(hands.owners[index] === skill ? control.pick(random) : 0);
    }
  }

  /** The last move again with some of its controls changed. */
  addVaried(plan: number[]): void {
    const { random, hands, stride } = this;
    const from = plan.length - stride;
    if (from < 0 || (hands.skills.length > 0 && random.chance(SKILLS.other))) {
      this.addFresh(plan);
      return;
    }
    const skill = hands.skillOf(plan, from);
    const count = hands.countOf(skill);
    const sure = random.whole(1, Math.max(1, count));
    const ticks = this.ticks();
    plan.push((plan[from] ?? 0) < 0 ? -ticks : ticks);
    let seen = 0;
    for (const [index, control] of hands.list.entries()) {
      const value = plan[from + 1 + index] ?? 0;
      if (hands.owners[index] !== skill) {
        plan.push(value);
        continue;
      }
      seen++;
      plan.push(seen === sure || random.chance(VARY.others) ? control.vary(value, random) : value);
    }
  }

  /** The moves from `first` up to `last` with small or large changes, and the others as they are. */
  vary(plan: Plan, first = 0, last = plan.length / this.stride): number[] {
    const { random, stride, hands } = this;
    const size = VARY.smallest * (VARY.largest / VARY.smallest) ** random.next();
    const count = Math.max(1, last - first);
    // About two changes, whatever the length.
    const often = Math.min(1, VARY.changes / count);
    const varied: number[] = [];
    let dropped = -1;
    if (count > 1 && random.chance(VARY.drop)) dropped = random.whole(first, last - 1);
    const added = random.chance(VARY.add) ? random.whole(first, last) : -1;
    for (let move = 0; move * stride < plan.length; move++) {
      if (move === added) this.addFresh(varied);
      if (move === dropped) continue;
      const at = move * stride;
      const isInside = move >= first && move < last;
      if (isInside && hands.skills.length > 0 && random.chance(often * SKILLS.other)) {
        this.addFresh(varied);
        continue;
      }
      const skill = hands.skillOf(plan, at);
      if (isInside && random.chance(often * VARY.ticks)) varied.push(this.stretch(plan[at] ?? 1, size));
      else varied.push(plan[at] ?? 1);
      for (const [index, control] of hands.list.entries()) {
        const value = plan[at + 1 + index] ?? 0;
        varied.push(isInside && hands.owners[index] === skill && random.chance(often * VARY.values) ? this.push(control, value, size) : value);
      }
    }
    if (added * stride >= plan.length) this.addFresh(varied);
    return varied;
  }

  /** The first plan, moved by the difference between two others. Null when their moves do not match. */
  blend(base: Plan, a: Plan, b: Plan): number[] | null {
    if (base.length !== a.length || base.length !== b.length) return null;
    const { stride, random, hands } = this;
    const by = random.between(...VARY.blend);
    const blended: number[] = [];
    for (let at = 0; at < base.length; at += stride) {
      const skill = hands.skillOf(base, at);
      if (hands.skillOf(a, at) !== skill || hands.skillOf(b, at) !== skill) return null;
      const [held = 1, heldA = 1, heldB = 1] = [base[at], a[at], b[at]];
      const ticks = Math.abs(held) + by * (Math.abs(heldA) - Math.abs(heldB));
      const whole = Math.max(1, Math.round(ticks + random.between(-0.5, 0.5)));
      blended.push(held < 0 ? -whole : whole);
      for (const [index, control] of hands.list.entries()) {
        const spot = at + 1 + index;
        const [value = 0, one = 0, two = 0] = [base[spot], a[spot], b[spot]];
        if (hands.owners[index] !== skill) blended.push(value);
        else if (control.isSmooth) blended.push(control.fit(value + by * (one - two)));
        else blended.push(one !== two && random.chance(by) ? one : value);
      }
    }
    return blended;
  }

  private stretch(held: number, size: number): number {
    const { random } = this;
    const ticks = Math.abs(held);
    // It ends when it is over, so its length says nothing. Now and then it ends sooner.
    if (held < 0 && !random.chance(SKILLS.sooner)) return held;
    const by = random.normal(Math.max(1, ticks * size));
    // A change of nothing is a try for nothing.
    const whole = Math.round(by);
    return Math.max(1, ticks + (whole === 0 ? (by < 0 ? -1 : 1) : whole));
  }

  private push(control: Control, value: number, size: number): number {
    const { random } = this;
    if (!control.isSmooth || random.chance(VARY.fresh)) return control.vary(value, random);
    return control.fit(value + (control.pick(random) - control.pick(random)) * size);
  }
}
