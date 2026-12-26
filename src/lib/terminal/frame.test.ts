import { describe, expect, test } from 'vitest';
import type { Report } from '../report/report.types.ts';
import { levelBounds, pointCamera } from './camera.ts';
import { drawFrame } from './frame.ts';
import { bodyOf, liveLayout, runLayout, skipsLayout } from './layout.ts';
import { LevelCache } from './map.ts';
import { Screen } from './screen.ts';
import { FIRST_STATE, press } from './state.ts';
import { TABS } from './terminal.config.ts';
import { earlyReport, flatReport, inventedTrails, solidReport } from './terminal.fixture.ts';
import type { Rect, Scene, Tab } from './terminal.types.ts';
import { textWidth } from './text.ts';

const SIZES = [[80, 24], [120, 40], [200, 60]] as const;
const LONG = 'a very long name that goes on and on '.repeat(8);
const longNames: Report = {
  ...flatReport,
  name: LONG,
  warnings: [LONG, LONG],
  working: { what: LONG, why: LONG },
  places: flatReport.places.map((place) => ({ ...place, name: LONG + place.name })),
  skips: flatReport.skips.map((skip) => ({ ...skip, fromName: LONG, toName: LONG, marks: [LONG], leavesOut: [LONG] })),
  mechanics: flatReport.mechanics.map((one) => ({ ...one, held: LONG })),
  failures: { [LONG]: 12 },
};
const reports = {
  flat: flatReport, solid: solidReport, early: earlyReport(flatReport), long: longNames,
  bare: { ...earlyReport(flatReport), places: [], edges: [], areas: [], failures: {}, level: { boxes: [], up: 'y', isFlat: true } },
} satisfies Record<string, Report>;

function rowsOf(report: Report, tab: Tab, width: number, height: number): string[] {
  const screen = new Screen(width, height);
  const trails = inventedTrails(flatReport, 5, () => 0.5).map((trail) => ({ trail, age: 0 }));
  const scene: Scene = { report, state: press(FIRST_STATE, tab, report), trails, canStop: true, isStopping: false };
  drawFrame(screen, scene, new LevelCache());
  return Array.from({ length: height }, (_, y) => screen.row(y));
}

function overlap(one: Rect, other: Rect): boolean {
  return one.x < other.x + other.width && other.x < one.x + one.width && one.y < other.y + other.height && other.y < one.y + one.height;
}

function stretchOf(report: Report): number {
  return pointCamera({ level: report.level, side: 'above', bounds: levelBounds(report), size: { width: 160, height: 100 } }).taller;
}

describe.each(SIZES)('at %ix%i', (width, height) => {
  test.each(Object.entries(reports))('no line is wider than the terminal: %s', (_, report) => {
    for (const tab of TABS) for (const row of rowsOf(report, tab, width, height)) expect(textWidth(row)).toBe(width);
  });

  test('parts stay inside and apart', () => {
    const body = bodyOf({ width, height }, true);
    const live = liveLayout(body);
    const run = runLayout(body);
    const skips = skipsLayout(body, 3);
    const groups = [
      [live.map, live.chart, live.numbers, ...(live.skips === live.numbers ? [] : [live.skips])],
      [run.map, run.status, ...(run.stops ? [run.stops] : [])],
      [skips.map, skips.list, skips.details],
    ];
    for (const parts of groups) {
      parts.forEach((part, at) => {
        expect(part.height).toBeGreaterThan(2);
        expect(part.x + part.width).toBeLessThan(width);
        expect(part.y + part.height).toBeLessThan(height);
        for (const other of parts.slice(at + 1)) expect(overlap(part, other)).toBe(false);
      });
    }
  });

  test('says what matters', () => {
    const live = rowsOf(flatReport, 'live', width, height).join('\n');
    for (const text of ['8.10 s', '128,431', '2,664 a second', '0:48', 'old bridge to first tower', '3 skips', 'fell', 'Best time so far']) expect(live).toContain(text);
    expect(rowsOf(earlyReport(flatReport), 'live', width, height).join('\n')).toContain('24% of the way');
    expect(rowsOf(flatReport, 'run', width, height).join('\n')).toContain('tick   0 of 486');
    const skips = rowsOf(flatReport, 'skips', width, height).join('\n');
    for (const text of ['leaves out', 'spring', '82%', '3.40 s']) expect(skips).toContain(text);
    const moves = rowsOf(flatReport, 'moves', width, height).join('\n');
    for (const text of ['in the air', 'distance', 'right + jump']) expect(moves).toContain(text);
  });
});

test('one line when the terminal is too small', () => {
  const rows = rowsOf(flatReport, 'live', 50, 10);
  expect(rows[0]).toContain('Needs 60x16');
  expect(rows.slice(1).join('').trim()).toBe('');
});

test('a level keeps its shape until that wastes the space', () => {
  expect(stretchOf(solidReport)).toBeCloseTo(1);
  expect(stretchOf(flatReport)).toBeGreaterThan(1.5);
});

test('a floor that never ends does not make the level tiny', () => {
  const { min, max } = levelBounds(solidReport);
  expect(max[0] - min[0]).toBeLessThan(2000);
});
