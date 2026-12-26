import { Crew } from '../crew/crew.ts';
import { loadGame } from '../crew/load-game.ts';
import type { Controls, Problem } from '../game/game.types.ts';
import { Describer } from '../report/describe.ts';
import type { Report, Trail, Watched } from '../report/report.types.ts';
import { Inquiry } from '../person/inquiry.ts';
import { DEFAULTS } from '../search/search.config.ts';
import { Search } from '../search/search.ts';
import type { SearchOptions } from '../search/search.ts';
import { findSaved, writeSaved } from './saved-file.ts';
import type { SavedFile } from './saved-file.ts';
import { ASKING_FAILED, MOST_TRAILS, SAVE_EVERY, SPEED } from './session.config.ts';

export interface SessionOptions extends SearchOptions {
  readonly workers: number;
  /** Ends after so many seconds. Without it, someone has to stop it. */
  readonly seconds?: number;
  /** Where everything is kept. */
  readonly file: string;
  /** Does not go on from what the file has. */
  readonly isFresh?: boolean;
}

interface Moment {
  readonly at: number;
  readonly tries: number;
  readonly ticks: number;
}

const now = (): number => performance.now() / 1000;

/** One search in several threads, and the file that keeps what it finds. */
export class Session implements Watched {
  readonly ended: Promise<void>;
  private readonly search: Search<Controls>;
  private readonly describer: Describer<Controls>;
  private readonly crew: Crew<Controls>;
  private readonly options: SessionOptions;
  private readonly game: string;
  /** Why a person does not get there. Null when anyone may play. */
  private readonly inquiry: Inquiry<Controls> | null;
  private asking: Crew<Controls> | null = null;
  private readonly before: Report | null;
  private readonly begun = now();
  private history: { elapsed: number; tries: number; seconds: number }[];
  private moments: Moment[] = [];
  private waiting: Trail[] = [];
  private elapsed = 0;
  private isDone = false;
  /** Did it play everything from the file again? Until then the file knows more than the search. */
  private isCaughtUp: boolean;
  private saving: Promise<void> = Promise.resolve();
  /** Why the search for what stands in the way broke off. */
  private askingFailed: string | null = null;

  private constructor(problem: Problem, game: string, options: SessionOptions, saved: SavedFile | null) {
    this.options = options;
    this.game = game;
    this.search = new Search(problem, options);
    this.before = saved?.report ?? null;
    this.isCaughtUp = saved === null;
    this.history = [...(this.before?.history ?? [])];
    if (saved !== null) {
      this.search.mechanics.restore(saved.mechanics);
      this.search.recall(saved.plans);
    }
    this.describer = new Describer(problem, this.search);
    this.inquiry = this.search.person === null ? null : new Inquiry(problem, options, this.search);
    this.crew = new Crew(this.search, game, options.workers);
    this.ended = this.run();
  }

  static async open(game: string, options: SessionOptions): Promise<Session> {
    const problem = await loadGame(game);
    const saved = options.isFresh === true ? null : await findSaved(options.file);
    return new Session(problem, game, options, saved);
  }

  stop(): void {
    this.crew.stop();
    this.asking?.stop();
  }

  /** One more thread looks for what stands in the way of a person, until one gets there. */
  private async ask(inquiry: Inquiry<Controls>): Promise<void> {
    for (let { current } = inquiry; current !== null && !this.isDone; { current } = inquiry) {
      this.asking = new Crew(current, this.game, 1, () => inquiry.isStageOver);
      await this.asking.ended;
      if (inquiry.isStageOver) inquiry.advance();
    }
  }

  trails(): readonly Trail[] {
    this.collect();
    const trails = this.waiting;
    this.waiting = [];
    return trails;
  }

  report(): Report {
    this.look();
    const { before, options, search } = this;
    if (this.isDone && !this.isCaughtUp && before !== null) return before;
    const [first, last] = [this.moments[0], this.moments.at(-1)];
    const over = first === undefined || last === undefined ? 0 : last.at - first.at;
    const speed = (key: 'tries' | 'ticks'): number => (over > 0 ? ((last?.[key] ?? 0) - (first?.[key] ?? 0)) / over : 0);
    return this.describer.report({
      phase: this.isDone ? 'done' : 'searching',
      elapsed: (before?.elapsed ?? 0) + this.elapsed,
      triesPerSecond: this.isDone ? search.tries / this.elapsed : speed('tries'),
      ticksPerSecond: this.isDone ? search.ticks / this.elapsed : speed('ticks'),
      workers: options.workers,
      seed: options.seed ?? DEFAULTS.seed,
      history: this.history,
      verdict: this.verdict,
      before: { tries: before?.tries ?? 0, ticks: before?.ticks ?? 0 },
    });
  }

  private async run(): Promise<void> {
    const looking = setInterval(() => this.look(), SPEED.every * 1000);
    // When the file can not be written, the last save says so.
    const saving = setInterval(() => void this.save().catch(() => {}), SAVE_EVERY * 1000);
    const { seconds } = this.options;
    const ending = seconds === undefined ? undefined : setTimeout(() => this.stop(), seconds * 1000);
    // It gives inputs that no person can, so a game may fail here and nowhere else.
    const asked = this.inquiry === null ? null : this.ask(this.inquiry).catch((error: unknown) => {
      this.askingFailed = error instanceof Error ? error.message : String(error);
    });
    try {
      await this.crew.ended;
    } finally {
      clearInterval(looking);
      clearInterval(saving);
      clearTimeout(ending);
      this.look();
      this.isDone = true;
      this.asking?.stop();
      await asked;
      await this.save();
    }
  }

  private get verdict(): string | null {
    if (this.askingFailed !== null && this.search.best === null) return `${ASKING_FAILED}: ${this.askingFailed}`;
    return this.inquiry?.verdict ?? null;
  }

  /** One after the other, because they all write the same file. */
  private save(): Promise<void> {
    const write = async (): Promise<void> => {
      this.look();
      if (!this.isCaughtUp) return;
      await writeSaved(this.options.file, { report: this.report(), plans: this.search.keepsakes(), mechanics: this.search.mechanics.dump() });
    };
    this.saving = this.saving.then(write, write);
    return this.saving;
  }

  /** Looks at the clock and writes down what got better since the last time. */
  private look(): void {
    if (this.isDone) return;
    const { search, before } = this;
    const at = now();
    this.elapsed = at - this.begun;
    this.collect();
    this.moments.push({ at, tries: search.tries, ticks: search.ticks });
    while ((this.moments[0]?.at ?? at) < at - SPEED.over) this.moments.shift();
    if (!this.isCaughtUp && search.isRecalling) return;
    const seconds = search.best === null ? Infinity : search.best.ticks / search.rate;
    // The old best run does not work any more: the game or the limits changed.
    if (!this.isCaughtUp && seconds > (this.history.at(-1)?.seconds ?? Infinity)) this.history = [];
    this.isCaughtUp = true;
    if (seconds >= (this.history.at(-1)?.seconds ?? Infinity)) return;
    this.history.push({ elapsed: (before?.elapsed ?? 0) + this.elapsed, tries: (before?.tries ?? 0) + search.tries, seconds });
  }

  private collect(): void {
    this.waiting.push(...this.search.takeTrails());
    if (this.waiting.length > MOST_TRAILS) this.waiting = this.waiting.slice(-MOST_TRAILS);
  }
}
