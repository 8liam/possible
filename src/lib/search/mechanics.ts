import type { Lesson, Mechanic, Practice } from '../play/job.types.ts';
import { CONTEXTS, GAINS, PACES } from '../play/play.config.ts';
import type { Plan } from '../play/plan.ts';
import type { MechanicView } from '../report/report.types.ts';
import { MECHANICS } from './search.config.ts';

export interface Learned extends Mechanic {
  /** Index into GAINS. */
  readonly gains: number;
  /** What it gained when it was first seen. */
  readonly first: number;
  /** Added up over the times it was used again. */
  total: number;
  times: number;
}

function worthOf({ first, total, times }: Learned): number {
  return times >= MECHANICS.sure ? total / times : first * MECHANICS.doubt;
}

/** Moves that gained speed, height or distance, for each thing a player can be doing. */
export class Mechanics {
  /** Ready to send. */
  list: readonly Mechanic[] = [];
  private readonly known = new Map<number, Learned[]>();
  private count = 0;

  learn(lessons: readonly Lesson[], practice: readonly Practice[]): void {
    const byId = new Map([...this.known.values()].flat().map((learned) => [learned.id, learned]));
    for (const { id, gain, times } of practice) {
      const learned = byId.get(id);
      if (learned === undefined) continue;
      learned.total += gain[learned.gains] ?? 0;
      learned.times += times;
    }
    for (const { context, gains, gain, plan } of lessons) this.add(context, gains, gain, plan);
    this.list = [...this.known.values()].flat().map(({ id, context, plan }) => ({ id, context, plan }));
  }

  /** All of them, to keep in a file. */
  dump(): Learned[] {
    return [...this.known.values()].flat();
  }

  restore(learned: readonly Learned[]): void {
    for (const one of learned) {
      const key = one.context * GAINS.length + one.gains;
      const list = this.known.get(key);
      if (list === undefined) this.known.set(key, [{ ...one }]);
      else list.push({ ...one });
      this.count = Math.max(this.count, one.id + 1);
    }
    this.learn([], []);
  }

  /** The ones that proved themselves, best first for each gain. */
  view(describe: (plan: Plan) => { held: string; ticks: number }): MechanicView[] {
    const views: MechanicView[] = [];
    for (const kind of CONTEXTS.keys()) {
      for (const gains of GAINS.keys()) {
        const best = [...this.known.values()]
          .flat()
          .filter((learned) => learned.gains === gains && Math.floor(learned.context / (PACES.length + 1)) === kind && learned.times >= MECHANICS.told)
          .toSorted((a, b) => worthOf(b) - worthOf(a))[0];
        if (best === undefined || worthOf(best) <= 0) continue;
        views.push({ where: CONTEXTS[kind] ?? '', gains: GAINS[gains] ?? '', ...describe(best.plan), gain: worthOf(best), times: best.times });
      }
    }
    return views;
  }

  private add(context: number, gains: number, gain: number, plan: Plan): void {
    const key = context * GAINS.length + gains;
    const list = this.known.get(key) ?? [];
    this.known.set(key, list);
    const learned = { id: this.count, context, gains, first: gain, total: 0, times: 0, plan };
    if (list.length >= MECHANICS.kept) {
      const worst = list.reduce((a, b) => (worthOf(b) < worthOf(a) ? b : a));
      if (worthOf(worst) >= worthOf(learned)) return;
      list.splice(list.indexOf(worst), 1);
    }
    this.count++;
    list.push(learned);
  }
}
