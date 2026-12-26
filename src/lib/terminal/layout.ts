import { LAYOUT } from './terminal.config.ts';
import type { Rect, Size } from './terminal.types.ts';

export function isTooSmall({ width, height }: Size): boolean {
  return width < LAYOUT.leastWidth || height < LAYOUT.leastHeight;
}

function between(value: number, { least, most }: { readonly least: number; readonly most: number }): number {
  return Math.min(Math.max(Math.round(value), least), most);
}

/** Between the title and the keys. */
export function bodyOf({ width, height }: Size, hasWarning: boolean): Rect {
  const space = height >= LAYOUT.tallFrom ? 1 : 0;
  const y = 1 + space;
  return { x: 1, y, width: width - 2, height: height - y - space - 1 - (hasWarning ? 1 : 0) };
}

export function isWide(body: Rect): boolean {
  return body.width + 2 >= LAYOUT.wideFrom;
}

/** The map on the left and a column beside it, or null when that does not fit. */
function columns(body: Rect): readonly [Rect, Rect] | null {
  if (!isWide(body)) return null;
  const side = between(body.width * LAYOUT.sidebar.share, LAYOUT.sidebar);
  const left = body.width - side - LAYOUT.gap;
  return [{ ...body, width: left }, { ...body, x: body.x + left + LAYOUT.gap, width: side }];
}

function rows(rect: Rect, bottom: number): readonly [Rect, Rect] {
  const top = rect.height - bottom;
  return [{ ...rect, height: top }, { ...rect, y: rect.y + top, height: bottom }];
}

export interface LiveLayout {
  readonly map: Rect;
  readonly chart: Rect;
  readonly numbers: Rect;
  readonly skips: Rect;
}

export function liveLayout(body: Rect): LiveLayout {
  const wide = columns(body);
  if (wide) {
    const [left, numbers] = wide;
    const [map, chart] = rows(left, between(body.height * LAYOUT.chart.share, LAYOUT.chart));
    const below = { ...chart, y: chart.y + 1, height: chart.height - 1 };
    // The skips follow right below the numbers, wherever those end.
    return { map, chart: below, numbers, skips: numbers };
  }
  const [map, bottom] = rows(body, between(body.height * LAYOUT.bottom.share, LAYOUT.bottom));
  const width = Math.floor(bottom.width * LAYOUT.numbersShare);
  const right = { ...bottom, x: bottom.x + width + LAYOUT.gap, width: bottom.width - width - LAYOUT.gap };
  const [chart, skips] = rows(right, Math.floor(bottom.height / 2));
  return { map, chart, numbers: { ...bottom, width }, skips };
}

export interface RunLayout {
  readonly map: Rect;
  readonly status: Rect;
  /** Places and times. Only when there is room. */
  readonly stops: Rect | null;
}

export function runLayout(body: Rect): RunLayout {
  const wide = columns(body);
  const [map, status] = rows(wide ? wide[0] : body, LAYOUT.runRows);
  return { map, status, stops: wide ? wide[1] : null };
}

export interface SkipsLayout {
  readonly map: Rect;
  readonly list: Rect;
  readonly details: Rect;
}

export function skipsLayout(body: Rect, skips: number): SkipsLayout {
  const wide = columns(body);
  if (wide) {
    const [map, side] = wide;
    // A title above the skips and an empty row below them.
    const [list, details] = rows(side, Math.max(LAYOUT.detailRows, side.height - skips - 2));
    return { map, list, details };
  }
  const [map, bottom] = rows(body, Math.max(between(body.height * LAYOUT.bottom.share, LAYOUT.bottom), LAYOUT.detailRows));
  const width = Math.floor((bottom.width - LAYOUT.gap) / 2);
  return {
    map,
    list: { ...bottom, width },
    details: { ...bottom, x: bottom.x + width + LAYOUT.gap, width: bottom.width - width - LAYOUT.gap },
  };
}

/** What was learned, and below it the moves of the best run. */
export function movesLayout(body: Rect, learned: number): readonly [Rect, Rect] {
  const top = Math.min(learned, Math.floor(body.height / 2));
  return rows(body, body.height - top);
}
