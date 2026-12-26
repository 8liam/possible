import type { PlaceView, Report, Skip } from '../report/report.types.ts';
import { grow, growByPath, padded } from './camera.ts';
import { runTime, worksExactly } from './format.ts';
import { skipsLayout } from './layout.ts';
import { LevelMap, type LevelCache } from './map.ts';
import { Pane, type Screen } from './screen.ts';
import { drawSkips, noSkips } from './skip-rows.ts';
import { selectedAt } from './state.ts';
import { GLYPHS, MAP } from './terminal.config.ts';
import type { Bounds, Rect, Scene, Segment } from './terminal.types.ts';

const LEGEND: readonly Segment[] = [['skip', 'skip'], [`${GLYPHS.leftOut} left out`, 'warning'], ['ordinary way', 'ahead']];
const LABEL_WIDTH = 13;

export function drawSkipsView(screen: Screen, body: Rect, { report, state }: Scene, cache: LevelCache): void {
  const layout = skipsLayout(body, report.skips.length);
  const at = selectedAt(state, report.skips);
  const skip = report.skips[at];
  const list = new Pane(screen, layout.list);
  if (!skip) {
    new LevelMap(new Pane(screen, layout.map), report, { side: state.side, cache }).finish([]);
    list.write(0, 0, noSkips(report.phase === 'done'), 'dim');
    return;
  }
  drawSkip(new Pane(screen, layout.map), report, skip, { side: state.side, isWhole: state.isWholeLevel, cache });
  list.write(0, 0, `Skip ${at + 1} of ${report.skips.length}: saves, works, where`, 'dim');
  drawSkips(list.below(1), report.skips, at);
  drawDetails(new Pane(screen, layout.details), skip);
}

interface SkipWish {
  readonly side: Scene['state']['side'];
  readonly isWhole: boolean;
  readonly cache: LevelCache;
}

function drawSkip(pane: Pane, report: Report, skip: Skip, { side, isWhole, cache }: SkipWish): void {
  const byId = (id: number): PlaceView | undefined => report.places.find((place) => place.id === id);
  const from = byId(skip.from);
  const to = byId(skip.to);
  const leftOut = skip.leavesOut.flatMap((name) => report.places.find((place) => place.name === name) ?? []);
  const way = [from, ...leftOut, to].filter((place) => place !== undefined);
  const near = isWhole ? null : boundsOf(skip, way);
  const map = new LevelMap(pane, report, { side, cache, ...(near ? { bounds: near } : {}) });
  way.forEach((place, at) => {
    const next = way[at + 1];
    if (next) map.line(place.at, next.at, 'ahead');
  });
  map.path(skip.path, 'skip');
  for (const place of leftOut) map.mark(place.at, GLYPHS.leftOut, 'warning', place.name);
  if (from) map.mark(from.at, GLYPHS.passed, 'skipOnBest', from.name, 'text');
  if (to) map.mark(to.at, GLYPHS.passed, 'skipOnBest', to.name, 'text');
  map.finish(LEGEND);
}

function boundsOf(skip: Skip, way: readonly PlaceView[]): Bounds | null {
  let bounds = growByPath(null, skip.path);
  for (const place of way) bounds = grow(grow(bounds, place.min), place.max);
  return bounds && padded(bounds, MAP.marginOfAxis, MAP.marginOfAll);
}

function drawDetails(pane: Pane, skip: Skip): void {
  const rows: (readonly [string, Segment])[] = [
    ['from', [skip.fromName, 'text']],
    ['to', [skip.toName, 'text']],
    ['leaves out', [skip.leavesOut.join(', '), 'text']],
    ['takes', [runTime(skip.seconds), 'text']],
    ['saves', [runTime(skip.saves), 'accent']],
    ['works', [worksExactly(skip.works, skip.exact), skip.works === null ? 'dim' : 'text']],
    ['best run', [skip.isOnBest ? 'uses it' : 'does not use it', 'text']],
  ];
  skip.marks.forEach((mark, at) => rows.push([at === 0 ? 'maybe a bug' : '', [mark, 'warning']]));
  rows.forEach(([label, segment], row) => {
    pane.write(0, row, label, 'dim');
    pane.line(row, [segment], LABEL_WIDTH);
  });
}
