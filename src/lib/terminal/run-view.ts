import type { Report, RunView } from '../report/report.types.ts';
import { runTime } from './format.ts';
import { runLayout } from './layout.ts';
import { bar } from './live-view.ts';
import { LevelMap, type LevelCache } from './map.ts';
import { markGoal, markStart } from './map-marks.ts';
import { isAtEnd, momentOf, type Moment } from './playback.ts';
import { Pane, type Screen } from './screen.ts';
import { GLYPHS, LAYOUT, SPEEDS, TEXT } from './terminal.config.ts';
import type { Playback, Rect, Scene, Segment } from './terminal.types.ts';
import { padStart, textWidth } from './text.ts';

const LEGEND: readonly Segment[] = [['done', 'best'], ['to come', 'ahead'], ['player', 'player']];

export function drawRun(screen: Screen, body: Rect, scene: Scene, cache: LevelCache): void {
  const { report, state } = scene;
  const { playback } = state;
  const { run } = playback;
  const layout = runLayout(body);
  const now = run ? momentOf(run, playback.tick, report.rate) : null;
  const map = new LevelMap(new Pane(screen, layout.map), report, {
    side: state.side,
    cache,
    follow: playback.isZoomed ? (now?.at ?? null) : null,
  });
  const status = new Pane(screen, layout.status);
  if (!run || !now) {
    map.finish([]);
    status.write(0, 1, TEXT.noRun, 'dim');
    return;
  }
  map.path(run.path, 'ahead', now.tick);
  map.path(run.path, 'best', 0, now.tick);
  markStart(map, report);
  markGoal(map, report);
  const names = namesOf(report);
  const places = new Map(report.places.map((place) => [place.id, place]));
  run.stops.forEach((stop, at) => {
    const place = places.get(stop.place);
    if (place) map.mark(place.at, at < now.passed ? GLYPHS.passed : GLYPHS.place, 'place', place.name);
  });
  map.mark(now.at, GLYPHS.player, 'player');
  map.finish(LEGEND);
  drawStatus(status, playback, run, now, report, names);
  if (layout.stops) drawStops(new Pane(screen, layout.stops), run, now, report.rate, names);
}

function namesOf(report: Report): ReadonlyMap<number, string> {
  return new Map(report.places.map((place) => [place.id, place.name]));
}

function drawStatus(
  pane: Pane, playback: Playback, run: RunView, now: Moment, report: Report, names: ReadonlyMap<number, string>,
): void {
  const { rate, best } = report;
  const speed = SPEEDS[playback.speed] ?? 1;
  const mode = playback.isPlaying ? 'plays' : isAtEnd(playback) ? 'ended' : 'paused';
  const total = runTime(run.seconds);
  pane.line(0, bar(now.tick / Math.max(run.ticks, 1), pane.width));
  pane.line(1, [
    [padStart(runTime(now.tick / rate), textWidth(total)), 'strong'],
    [` of ${total}   `, 'dim'],
    [`tick ${padStart(String(now.tick), String(run.ticks).length)} of ${run.ticks}   `, 'dim'],
    [mode, playback.isPlaying ? 'text' : 'accent'],
    [` at ${speed}x`, 'dim'],
  ]);
  const last = run.stops[now.passed - 1];
  const next = run.stops[now.passed];
  const name = (stop: RunView['stops'][number]): string => names.get(stop.place) ?? '';
  const place: Segment[] = [[last ? name(last) : TEXT.start, 'text']];
  if (next) place.push([`   next ${name(next)} in ${runTime((next.tick - now.tick) / rate)}`, 'dim']);
  const rows: (readonly [string, readonly Segment[]])[] = [
    ['held', [[now.held === null ? '-' : now.held || TEXT.nothingHeld, 'text']]],
    ['speed', [[now.speed.toFixed(1), 'text'], [' units a second', 'dim']]],
    ['place', place],
  ];
  rows.forEach(([label, segments], row) => {
    pane.write(0, row + 2, label, 'dim');
    pane.line(row + 2, segments, LAYOUT.labelWidth);
  });
  if (best && best.seconds < run.seconds) {
    pane.write(pane.width - textWidth(TEXT.newerRun), 2, TEXT.newerRun, 'accent');
  }
}

/** The places of the run with their times, the last one touched stands out. */
function drawStops(pane: Pane, run: RunView, now: Moment, rate: number, names: ReadonlyMap<number, string>): void {
  pane.write(0, 0, 'Places on the way', 'dim');
  const list = pane.below(1);
  const width = textWidth(runTime(run.seconds));
  const first = Math.max(Math.min(now.passed - Math.ceil(list.height / 2), run.stops.length - list.height), 0);
  run.stops.slice(first, first + list.height).forEach((stop, row) => {
    const at = first + row;
    const isLast = at === now.passed - 1;
    const isPassed = at < now.passed;
    list.line(row, [
      [isLast ? `${GLYPHS.chosen} ` : '  ', 'accent'],
      [padStart(runTime(stop.tick / rate), width), isPassed ? 'text' : 'faint'],
      [`  ${names.get(stop.place) ?? ''}`, isLast ? 'strong' : isPassed ? 'text' : 'dim'],
    ]);
  });
}
