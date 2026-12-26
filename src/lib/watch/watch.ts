import { spotOf } from '../search/areas.js';
import { Search } from '../search/search.js';
import type { Controls, InputOf, Problem, Result, Run, Try } from '../search/search.types.js';
import { Theatre } from './theatre.js';
import type { Path } from './theatre.js';
import { WatchBoard } from './watch-board.js';
import { FEED_EVERY, HOLD, LINES, MOST_DRAWN, PACES } from './watch.config.js';
import type { Pace, WatchOptions, Watching } from './watch.types.js';

const POINT = 3;

/** One player on screen, in real time. */
interface Playing {
  readonly path: Path;
  readonly from: number;
}

/** Searches a bit in every frame and shows what happens. */
class Watch<Saved, C extends Controls> implements Watching {
  private readonly rate: number;
  private readonly search: Search<Saved, C>;
  private readonly attempts: Generator<Try<InputOf<C>>, Result<InputOf<C>>>;
  private readonly theatre: Theatre;
  private readonly board: WatchBoard;
  private readonly resizes: ResizeObserver;
  private readonly places: number[] = [];
  private readonly ends: { readonly at: readonly number[]; readonly failure: string }[] = [];
  private result: Result<InputOf<C>> | null = null;
  private best: Run<InputOf<C>> | null = null;
  private pace: Pace;
  private playing: Playing | null = null;
  private nextAt = 0;
  private sayAt = 0;
  private last = 0;
  private request = 0;

  constructor(host: HTMLElement, problem: Problem<Saved, C>, options: WatchOptions) {
    const { game, goal, through = [] } = problem;
    const { title = 'possible', pace = 'slow' } = options;
    const start = game.position();
    this.rate = game.rate;
    this.pace = pace;
    this.search = new Search(problem, options.search);
    this.attempts = this.search.attempts();
    this.theatre = new Theatre(host, this.search.way, start.length === 2, spotOf(start), [...through, goal], options);
    this.board = new WatchBoard(title, pace, {
      onPace: (next) => this.setPace(next),
      onLayer: (layer, isOn) => this.theatre.setLayer(layer, isOn),
      onSave: () => this.save(),
    });
    host.append(this.board.root);
    this.resizes = new ResizeObserver(() => this.theatre.resize());
    this.resizes.observe(host);
    this.request = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.request);
    this.resizes.disconnect();
    this.theatre.dispose();
    this.board.root.remove();
  }

  private setPace(pace: Pace): void {
    this.pace = pace;
    this.playing = null;
    this.theatre.clearTries();
  }

  private readonly frame = (time: number): void => {
    this.request = requestAnimationFrame(this.frame);
    const now = time / 1000;
    const elapsed = Math.min(0.1, now - this.last);
    this.last = now;
    if (this.playing === null) this.goOn(now);
    if (this.playing === null) this.theatre.frame(now, elapsed);
    else this.play(this.playing, now, elapsed);
  };

  private goOn(now: number): void {
    if (this.pace === 'best' || this.result !== null) {
      this.playing = { path: (this.best ?? this.search.result.run).path, from: now };
      return;
    }
    if (now < this.nextAt) return;
    const { most, milliseconds, wait } = PACES[this.pace];
    this.nextAt = now + wait;
    const until = performance.now() + milliseconds;
    const tries: Try<InputOf<C>>[] = [];
    while (tries.length < most && performance.now() < until) {
      const step = this.attempts.next();
      if (step.done === true) {
        this.finish(step.value);
        break;
      }
      tries.push(step.value);
      this.take(step.value);
    }
    const last = tries.at(-1);
    if (last === undefined) return;
    this.board.show(last, this.search.result.failures, this.pace === 'one');
    if (this.best !== null) this.board.tuned(last.number, this.best.seconds);
    if (this.pace === 'one') this.showOne(last, now);
    // Spread over the batch, so that not only its end is seen.
    else for (const report of tries.filter((_, index) => index % Math.ceil(tries.length / MOST_DRAWN) === 0)) this.theatre.draw(report, now, LINES.grow);
    if (now < this.sayAt && this.pace !== 'one') return;
    this.board.say(last);
    this.sayAt = now + FEED_EVERY;
  }

  private take(report: Try<InputOf<C>>): void {
    this.theatre.note(report);
    this.places.push(...report.discoveries);
    if (report.failure !== null) this.ends.push({ at: report.path.slice(-POINT), failure: report.failure });
    if (report.best === null) return;
    this.best = report.best;
    this.board.found(report);
    this.theatre.drawBest(report.best.path);
  }

  private finish(result: Result<InputOf<C>>): void {
    this.result = result;
    this.theatre.drawBest(result.run.path);
    this.theatre.clearTries();
    this.board.finish(result);
    this.board.showPace('best');
  }

  private showOne(report: Try<InputOf<C>>, now: number): void {
    this.theatre.clearTries();
    this.theatre.draw(report, now, report.path.length / POINT / this.rate);
    this.playing = { path: report.path, from: now };
  }

  private play({ path, from }: Playing, now: number, elapsed: number): void {
    const seconds = path.length / POINT / this.rate;
    const age = Math.max(0, now - from);
    this.theatre.follow(path, Math.min(age, seconds) * this.rate, now, elapsed);
    if (age > seconds + HOLD) this.playing = null;
  }

  /** Everything that was learnt, as a file. */
  private save(): void {
    const { found, run, tries, closest, failures } = this.search.result;
    const places = Array.from({ length: this.places.length / 4 }, (_, index) => this.places.slice(index * 4, index * 4 + 4));
    const data = { found, tries, closest, failures, rate: this.rate, run, progress: this.board.chart.history, places, ends: this.ends };
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    link.download = 'possible.json';
    link.click();
    URL.revokeObjectURL(link.href);
  }
}

/** Runs the search inside `host` and draws it live. `host` needs a size and `position: relative`. */
export function watch<Saved, C extends Controls>(host: HTMLElement, problem: Problem<Saved, C>, options: WatchOptions = {}): Watching {
  return new Watch(host, problem, options);
}
