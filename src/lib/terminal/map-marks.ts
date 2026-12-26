import type { PlaceView, Report } from '../report/report.types.ts';
import type { LevelMap } from './map.ts';
import { GLYPHS, TEXT } from './terminal.config.ts';
import type { Corner } from './terminal.types.ts';

function hasPlace(report: Report, name: string): boolean {
  return report.places.some((place) => place.name.toLowerCase() === name);
}

export function markStart(map: LevelMap, report: Report): void {
  if (!hasPlace(report, TEXT.start)) map.mark(report.start, GLYPHS.passed, 'area', TEXT.start);
}

/** The goal is the last of the areas. It is drawn as a box, this adds its name. */
export function markGoal(map: LevelMap, report: Report): void {
  const goal = report.areas.at(-1);
  if (!goal || hasPlace(report, TEXT.goal)) return;
  const { min, max } = goal;
  const middle: Corner = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  map.mark(middle, GLYPHS.passed, 'area', TEXT.goal);
}

export function markPlaces(map: LevelMap, places: readonly PlaceView[], hasLabels: boolean): void {
  for (const place of places) {
    map.mark(place.at, place.isOnBest ? GLYPHS.passed : GLYPHS.place, 'place', hasLabels ? place.name : null);
  }
}
