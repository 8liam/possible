import type { Report } from '../report/report.types.ts';
import { Canvas } from './canvas.ts';
import { clock, runTime } from './format.ts';
import type { Pane } from './screen.ts';
import { TEXT } from './terminal.config.ts';
import { padStart, textWidth } from './text.ts';

const TITLE = 'Best time so far';

/** A line that goes down in steps, each time the best run got faster. */
export function drawChart(pane: Pane, report: Report): void {
  pane.write(0, 0, TITLE, 'dim');
  const [first] = report.history;
  const last = report.history.at(-1);
  if (!first || !last) {
    pane.write(0, 1, TEXT.noRun, 'faint');
    return;
  }
  const times = report.history.map((point) => point.seconds);
  const slowest = Math.max(...times);
  const fastest = Math.min(...times);
  const labels = Math.max(textWidth(runTime(slowest)), textWidth(runTime(fastest)));
  const height = pane.height - 2;
  const canvas = new Canvas(Math.max(pane.width - labels - 1, 1), Math.max(height, 1));
  const span = Math.max(report.elapsed, last.elapsed, Number.EPSILON);
  const x = (elapsed: number): number => Math.round((elapsed / span) * (canvas.across - 1));
  const y = (seconds: number): number => {
    if (slowest === fastest) return Math.floor(canvas.down / 2);
    return Math.round(((slowest - seconds) / (slowest - fastest)) * (canvas.down - 1));
  };
  report.history.forEach((point, at) => {
    const end = report.history[at + 1];
    canvas.line(x(point.elapsed), y(point.seconds), x(end?.elapsed ?? span), y(point.seconds), 'best');
    if (end) canvas.line(x(end.elapsed), y(point.seconds), x(end.elapsed), y(end.seconds), 'best');
  });
  const graph = pane.below(1).top(canvas.height);
  canvas.paint(graph.right(labels + 1));
  const bottom = canvas.height - 1;
  if (slowest !== fastest && bottom > 0) graph.write(0, 0, padStart(runTime(slowest), labels), 'dim');
  graph.write(0, slowest === fastest ? Math.floor(canvas.height / 2) : bottom, padStart(runTime(fastest), labels), 'text');
  const now = clock(span);
  pane.write(labels + 1, pane.height - 1, clock(0), 'faint');
  pane.write(pane.width - textWidth(now), pane.height - 1, now, 'faint');
}
