import type { Report, Watched } from '../report/report.types.ts';
import { printLines } from './lines.ts';
import { earlyReport, flatReport, inventedTrails, slower, solidReport } from './terminal.fixture.ts';
import { showInTerminal } from './terminal.ts';

/**
 * Shows the terminal with an invented search. Options: 3d, lines, and a number
 * of seconds after which it ends.
 */
const FIRST_RUN_AT = 4;
const TRAILS_AT_ONCE = 5;
const USUAL_SECONDS = 60;

const words = process.argv.slice(2);
const full = words.includes('3d') ? solidReport : flatReport;
const length = Number(words.find((word) => Number(word) > 0) ?? USUAL_SECONDS);
const began = performance.now();
const end = Promise.withResolvers<void>();
let stoppedAt: number | null = null;

const elapsed = (): number => stoppedAt ?? (performance.now() - began) / 1000;

function report(): Report {
  const time = elapsed();
  const history = full.history.map((point) => ({ ...point, elapsed: point.elapsed - 2 })).filter((point) => point.elapsed <= time);
  const now = history.at(-1);
  const early = earlyReport(full);
  const seen: Report = now && full.best
    ? { ...full, history, best: slower(full.best, now.seconds / full.best.seconds, full.rate) } : { ...early, progress: Math.min((time / FIRST_RUN_AT) * 0.9, 0.9) };
  return {
    ...seen,
    skips: seen.skips.slice(0, Math.floor(time / FIRST_RUN_AT)),
    phase: stoppedAt === null ? 'searching' : 'done',
    elapsed: time,
    tries: Math.round(time * full.triesPerSecond),
    ticks: Math.round(time * full.ticksPerSecond),
  };
}

const watched: Watched = {
  report,
  trails: () => inventedTrails(full, TRAILS_AT_ONCE, Math.random),
  ended: end.promise,
  stop: () => {
    stoppedAt ??= elapsed();
    clearTimeout(timer);
    end.resolve();
  },
};
const timer = setTimeout(() => watched.stop(), length * 1000);

if (words.includes('lines')) await printLines(watched, (text) => process.stdout.write(text));
else await showInTerminal(watched, { canStop: true });
