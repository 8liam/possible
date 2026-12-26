import type { Report } from '../report/report.types.ts';
import { amount, count, runTime } from './format.ts';
import { movesLayout } from './layout.ts';
import { Pane, type Screen } from './screen.ts';
import { TEXT } from './terminal.config.ts';
import type { Rect, Scene } from './terminal.types.ts';
import { table } from './text.ts';

const HELD_WIDTH = 26;

/** What the search learned to do, as a table with its titles. */
export function mechanicRows(report: Report): string[] {
  return table(
    [
      { title: 'where' }, { title: 'hold', most: HELD_WIDTH }, { title: 'ticks', isNumber: true }, { title: 'gains' },
      { title: 'on average', isNumber: true }, { title: 'seen', isNumber: true },
    ],
    report.mechanics.map((one) => [one.where, one.held || TEXT.nothingHeld, count(one.ticks), one.gains, amount(one.gain), count(one.times)]),
  );
}

function moveRows(report: Report): string[] {
  let tick = 0;
  const exact = new Set(report.best?.exact);
  const rows = (report.best?.moves ?? []).map((move) => {
    const start = tick;
    tick += move.ticks;
    const held = move.held || TEXT.nothingHeld;
    return [runTime(start / report.rate), count(move.ticks), exact.has(start) ? `${held} (${TEXT.exactTick})` : held];
  });
  return table([{ title: 'at', isNumber: true }, { title: 'ticks', isNumber: true }, { title: 'hold' }], rows);
}

export function drawMoves(screen: Screen, body: Rect, { report, state }: Scene): void {
  const learned = report.mechanics.length > 0 ? mechanicRows(report) : [TEXT.noMechanics];
  const warnings = report.warnings.length > 1 ? report.warnings : [];
  const extra = warnings.length > 0 ? warnings.length + 1 : 0;
  const [top, bottom] = movesLayout(body, learned.length + 2 + extra);
  const above = new Pane(screen, top);
  above.write(0, 0, 'Learned in this game', 'strong');
  // The row before the last stays empty, whatever had to be left out.
  const room = above.height - 2 - extra;
  learned.slice(0, room).forEach((row, at) => above.write(0, at + 1, row, at === 0 ? 'dim' : 'text'));
  warnings.forEach((warning, at) => above.write(0, Math.min(learned.length, room) + 2 + at, warning, 'warning'));
  drawBestMoves(new Pane(screen, bottom), report, state.scroll);
}

function drawBestMoves(pane: Pane, report: Report, scroll: number): void {
  const { best } = report;
  if (!best) {
    pane.write(0, 0, TEXT.noRun, 'dim');
    return;
  }
  const [titles = '', ...rows] = moveRows(report);
  const list = pane.below(2);
  const first = Math.max(Math.min(scroll, rows.length - list.height), 0);
  const last = Math.min(first + list.height, rows.length);
  pane.line(0, [['Moves of the best run', 'strong'], [`  ${first + 1} to ${last} of ${rows.length}`, 'dim']]);
  pane.write(0, 1, titles, 'dim');
  rows.slice(first, last).forEach((row, at) => list.write(0, at, row));
}
