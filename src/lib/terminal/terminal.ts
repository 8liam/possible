import type { Report, Watched } from '../report/report.types.ts';
import { colourMode, toneCodes } from './colours.ts';
import { drawFrame } from './frame.ts';
import { LevelCache } from './map.ts';
import { changes, Screen } from './screen.ts';
import { advance, FIRST_STATE, press, readKeys } from './state.ts';
import { CODES, LAYOUT, TIMING, TRAILS } from './terminal.config.ts';
import type { AgedTrail, State, TerminalOptions } from './terminal.types.ts';
import { openTerminal } from './tty.ts';

interface ArrivedTrail {
  readonly trail: AgedTrail['trail'];
  readonly arrived: number;
}

const now = (): number => performance.now() / 1000;

/** Everything on screen, from the first picture to the last. */
class Show {
  readonly #watched: Watched;
  readonly #canStop: boolean;
  readonly #tones = toneCodes(colourMode(process.env));
  readonly #cache = new LevelCache();
  #report: Report;
  #reported = now();
  #state: State = FIRST_STATE;
  #trails: ArrivedTrail[] = [];
  #shown: Screen | null = null;
  #spare: Screen | null = null;
  #drawn = now();
  #isStale = true;
  #isStopping = false;

  constructor(watched: Watched, canStop: boolean) {
    this.#watched = watched;
    this.#canStop = canStop;
    this.#report = watched.report();
  }

  press(input: string): 'quit' | null {
    for (const action of readKeys(input)) {
      if (action === 'quit') return action;
      if (action === 'stop') this.stop();
      else this.#state = press(this.#state, action, this.#report);
      this.#isStale = true;
    }
    return null;
  }

  stop(): void {
    if (!this.#canStop || this.#isStopping || this.#report.phase === 'done') return;
    this.#isStopping = true;
    this.#watched.stop();
  }

  /** The size changed: everything has to be written again. */
  resize(): void {
    this.#shown = null;
    this.#spare = null;
    this.#isStale = true;
  }

  /** The search ended: one last look at what it found. */
  finish(): void {
    this.#report = this.#watched.report();
    this.#isStale = true;
  }

  /** What to write for the next picture, or nothing when it is the same. */
  next(): string {
    const time = now();
    this.#look(time);
    const seconds = Math.min(time - this.#drawn, TIMING.longestFrame);
    this.#drawn = time;
    const state = advance(this.#state, this.#report, seconds);
    const isStill = state === this.#state && this.#trails.length === 0 && !this.#isStale;
    this.#state = state;
    if (isStill) return '';
    this.#isStale = false;
    return this.#draw(time);
  }

  #look(time: number): void {
    const hadTrails = this.#trails.length > 0;
    this.#trails = this.#trails.filter((one) => time - one.arrived < TRAILS.goneSeconds);
    if (hadTrails && this.#trails.length === 0) this.#isStale = true;
    if (this.#report.phase === 'done' || time - this.#reported < TIMING.secondsBetweenReports) return;
    this.#reported = time;
    this.#report = this.#watched.report();
    const arrived = this.#watched.trails().map((trail) => ({ trail, arrived: time }));
    this.#trails = [...this.#trails, ...arrived].slice(-TRAILS.most);
    this.#isStale = true;
  }

  #draw(time: number): string {
    const width = process.stdout.columns || LAYOUT.usualWidth;
    const height = process.stdout.rows || LAYOUT.usualHeight;
    const before = this.#shown;
    const screen = this.#spare ?? new Screen(width, height);
    drawFrame(
      screen,
      {
        report: this.#report,
        state: this.#state,
        trails: this.#trails.map(({ trail, arrived }) => ({ trail, age: time - arrived })),
        canStop: this.#canStop,
        isStopping: this.#isStopping,
      },
      this.#cache,
    );
    const codes = changes(before, screen, this.#tones);
    this.#shown = screen;
    this.#spare = before;
    if (codes === '' && before) return '';
    return CODES.beginFrame + (before ? '' : CODES.wipe) + codes + CODES.endFrame;
  }
}

/**
 * Takes over the terminal until the user leaves with q or ctrl+c. It goes on
 * when the search has ended. Leaving stops a search that can be stopped.
 */
export async function showInTerminal(watched: Watched, options: TerminalOptions = {}): Promise<void> {
  const show = new Show(watched, options.canStop ?? false);
  const left = Promise.withResolvers<void>();
  const attempt = (work: () => void): void => {
    try {
      work();
    } catch (error) {
      left.reject(error);
    }
  };
  const terminal = openTerminal({
    onInput: (input) => {
      attempt(() => {
        if (show.press(input) === 'quit') left.resolve();
      });
    },
    onResize: () => {
      show.resize();
    },
  });
  const timer = setInterval(() => {
    // A slow terminal gets fewer pictures, not a longer and longer queue of them.
    if (!process.stdout.writableNeedDrain) attempt(() => terminal.write(show.next()));
  }, 1000 / TIMING.framesPerSecond);
  watched.ended.then(() => attempt(() => show.finish()), left.reject);
  try {
    await left.promise;
  } finally {
    clearInterval(timer);
    terminal.close();
  }
  show.stop();
  options.onQuit?.();
}
