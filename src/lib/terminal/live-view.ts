import type { Ending, Report, RunView } from '../report/report.types.ts';
import { drawChart } from './chart.ts';
import { clock, count, percent, plural, runTime, shortCount } from './format.ts';
import { liveLayout } from './layout.ts';
import { LevelMap, type LevelCache } from './map.ts';
import { markGoal, markPlaces, markStart } from './map-marks.ts';
import { Pane, type Screen } from './screen.ts';
import { drawSkips, noSkips } from './skip-rows.ts';
import { GLYPHS, LAYOUT, MAP, TEXT, TRAILS } from './terminal.config.ts';
import type { Rect, Scene, Segment, Tone } from './terminal.types.ts';

const LEGEND: readonly Segment[] = [['best', 'best'], ['skip', 'skip'], ['worked', 'worked'], ['failed', 'failed']];

export function drawLive(screen: Screen, body: Rect, scene: Scene, cache: LevelCache): void {
  const { report } = scene;
  const layout = liveLayout(body);
  drawLevel(new Pane(screen, layout.map), scene, cache);
  drawChart(new Pane(screen, layout.chart), report);
  const numbers = new Pane(screen, layout.numbers);
  const isColumn = layout.skips === layout.numbers;
  const used = drawNumbers(numbers, scene);
  if (!isColumn) {
    drawTopSkips(new Pane(screen, layout.skips), report);
    drawFailuresInLine(numbers.below(used), report);
    return;
  }
  const failures = Math.min(Object.keys(report.failures).length, LAYOUT.mostFailures);
  const rest = numbers.below(used + 1);
  const room = rest.height - (failures > 0 ? failures + 2 : 0);
  const skipRows = Math.min(Math.max(report.skips.length, 1) + 1, room);
  drawTopSkips(rest.top(skipRows), report);
  drawFailures(rest.below(skipRows + 1), report, failures);
}

function drawLevel(pane: Pane, { report, state, trails }: Scene, cache: LevelCache): void {
  const map = new LevelMap(pane, report, { side: state.side, cache });
  const places = new Map(report.places.map((place) => [place.id, place]));
  for (const edge of report.edges.slice(0, MAP.mostEdges)) {
    const from = places.get(edge.from);
    const to = places.get(edge.to);
    if (from && to && !edge.isSkip) map.line(from.at, to.at, 'edge');
  }
  for (const { trail, age } of trails) map.trail(trail.path, trailTone(trail.ending, age));
  for (const skip of report.skips) if (!skip.isOnBest) map.path(skip.path, 'skip');
  if (report.best) map.path(report.best.path, 'best');
  for (const skip of report.skips) if (skip.isOnBest) map.path(skip.path, 'skipOnBest');
  markStart(map, report);
  markGoal(map, report);
  markPlaces(map, report.places.filter((place) => place.isOnBest), true);
  markPlaces(map, report.places.filter((place) => !place.isOnBest), report.places.length <= MAP.mostLabels);
  map.finish(LEGEND);
}

function trailTone(ending: Ending, age: number): Tone {
  const [fresh, mid, old] = TRAILS.tones[ending];
  if (age < TRAILS.freshSeconds) return fresh;
  return age < TRAILS.midSeconds ? mid : old;
}

/** Returns the rows it took. */
function drawNumbers(pane: Pane, { report }: Scene): number {
  const x = LAYOUT.labelWidth;
  const rows: (readonly [string, readonly Segment[]])[] = [
    ['best', bestSegments(report, pane.width - x)],
    ['tries', rate(count(report.tries), report.triesPerSecond)],
    ['ticks', rate(shortCount(report.ticks), report.ticksPerSecond)],
    ['time', [[clock(report.elapsed), 'text'], [`  ${plural(report.workers, 'worker')}, seed ${report.seed}`, 'dim']]],
  ];
  if (report.person !== null) rows.splice(1, 0, ['organic', organicSegments(report.best)]);
  if (report.phase === 'searching') {
    rows.push(['now', [[report.working.what, 'text']]], ['why', [[report.working.why, 'dim']]]);
  }
  rows.forEach(([label, segments], row) => {
    pane.write(0, row, label, 'dim');
    pane.line(row, segments, x);
  });
  return rows.length;
}

function rate(total: string, perSecond: number): readonly Segment[] {
  return [[total, 'text'], [`  ${shortCount(perSecond)} a second`, 'dim']];
}

function bestSegments({ best, progress }: Report, width: number): readonly Segment[] {
  if (best) {
    const parts: Segment[] = [[runTime(best.seconds), 'strong']];
    if (best.works !== null) parts.push([`  works ${percent(best.works)} of the time`, 'dim']);
    return parts;
  }
  const words = ` ${percent(progress)} of the way`;
  return [...bar(progress, width - words.length), [words, 'text']];
}

function organicSegments(best: RunView | null): readonly Segment[] {
  if (best === null) return [[TEXT.onlyOrganic, 'dim']];
  if (!best.isOrganic) return [[TEXT.brokenLimits, 'warning']];
  return [[TEXT.withinLimits, 'good'], [best.exact.length === 0 ? '' : `, ${plural(best.exact.length, TEXT.exactTick)}`, 'warning']];
}

export function bar(part: number, width: number): readonly Segment[] {
  const on = Math.min(Math.max(Math.round(part * width), 0), Math.max(width, 0));
  return [[GLYPHS.barOn.repeat(on), 'accent'], [GLYPHS.barOff.repeat(Math.max(width - on, 0)), 'faint']];
}

function drawTopSkips(pane: Pane, report: Report): void {
  const { skips } = report;
  if (skips.length === 0) {
    pane.write(0, 0, noSkips(report.phase === 'done'), 'dim');
    return;
  }
  pane.write(0, 0, `${plural(skips.length, 'skip')}, by time saved`, 'dim');
  drawSkips(pane.below(1), skips, null);
}

function failuresOf(report: Report): (readonly [string, number])[] {
  return Object.entries(report.failures).toSorted(([, one], [, other]) => other - one);
}

function drawFailuresInLine(pane: Pane, report: Report): void {
  const failures = failuresOf(report);
  if (failures.length === 0) return;
  pane.write(0, 0, 'fails', 'dim');
  pane.write(LAYOUT.labelWidth, 0, failures.map(([why, times]) => `${why} ${shortCount(times)}`).join(', '), 'dim');
}

function drawFailures(pane: Pane, report: Report, rows: number): void {
  const failures = failuresOf(report);
  if (failures.length === 0) return;
  const x = LAYOUT.labelWidth;
  const most = failures[0]?.[1] ?? 1;
  pane.write(0, 0, TEXT.failures, 'dim');
  failures.slice(0, rows).forEach(([why, times], row) => {
    const end = pane.write(0, row + 1, shortCount(times).padStart(x), 'text');
    pane.line(row + 1, [[`  ${why}  `, 'dim'], [GLYPHS.barOff.repeat(Math.round((times / most) * x)), 'failed']], end);
  });
}
