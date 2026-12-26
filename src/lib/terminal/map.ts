import type { Box } from '../game/game.types.ts';
import type { Path, Report } from '../report/report.types.ts';
import { dotX, dotY, levelBounds, pointCamera, type Camera } from './camera.ts';
import { Canvas } from './canvas.ts';
import { toneNumber, type Pane } from './screen.ts';
import { DOTS_ACROSS, DOTS_DOWN, MAP, TEXT, TRAILS, UNDER_LABELS } from './terminal.config.ts';
import type { Bounds, Corner, Segment, Side, Tone } from './terminal.types.ts';
import { clean, textWidth, truncate } from './text.ts';

interface Mark {
  readonly at: Corner;
  readonly glyph: string;
  readonly tone: Tone;
  readonly label: string | null;
  readonly labelTone: Tone;
}

const NO_TONES: ReadonlySet<number> = new Set();
const COVERED: ReadonlySet<number> = new Set(UNDER_LABELS.map(toneNumber));

/** Keeps the drawing of the level itself, which only changes when the camera does. */
export class LevelCache {
  #key = '';
  #canvas: Canvas | null = null;

  get(key: string, draw: () => Canvas): Canvas {
    if (key !== this.#key || !this.#canvas) {
      this.#canvas = draw();
      this.#key = key;
    }
    return this.#canvas.copy();
  }
}

export interface MapWish {
  readonly side: Side | null;
  readonly cache: LevelCache;
  readonly bounds?: Bounds;
  readonly follow?: Corner | null;
}

/** Flat games have one side to look at. Others are seen from above at first. */
export function sideOf(report: Report, wanted: Side | null): Side {
  return report.level.isFlat ? 'side' : (wanted ?? 'above');
}

/** Draws on a map: first lines, then marks, then `finish`. */
export class LevelMap {
  readonly #pane: Pane;
  readonly #caption: Pane;
  readonly #report: Report;
  readonly #side: Side;
  readonly #camera: Camera;
  readonly #canvas: Canvas;
  readonly #marks: Mark[] = [];
  readonly #trails: { readonly path: Path; readonly tone: Tone }[] = [];

  constructor(pane: Pane, report: Report, wish: MapWish) {
    this.#caption = pane.top(1);
    this.#pane = pane.below(1);
    this.#report = report;
    this.#side = sideOf(report, wish.side);
    const { width, height } = this.#pane;
    this.#camera = pointCamera({
      level: report.level,
      side: this.#side,
      bounds: wish.bounds ?? levelBounds(report),
      size: { width: width * DOTS_ACROSS, height: height * DOTS_DOWN },
      follow: wish.follow ?? null,
    });
    // The boxes of a level stay the same during a search, their number tells levels apart.
    const key = JSON.stringify([width, height, this.#camera, report.level.boxes.length]);
    this.#canvas = wish.cache.get(key, () => this.#drawLevel(new Canvas(width, height)));
  }

  #drawLevel(canvas: Canvas): Canvas {
    for (const box of this.#report.level.boxes) {
      const isDanger = box.kind === 'danger';
      const [x0, y0, x1, y1] = this.#corners(box);
      if (this.#report.level.isFlat) canvas.fill(x0, y0, x1, y1, isDanger ? 'danger' : 'fill');
      canvas.outline(x0, y0, x1, y1, isDanger ? 'danger' : 'outline');
    }
    for (const area of this.#report.areas) canvas.outline(...this.#corners(area), 'area');
    return canvas;
  }

  #corners(box: Box): readonly [number, number, number, number] {
    const xs = [dotX(this.#camera, box.min), dotX(this.#camera, box.max)];
    const ys = [dotY(this.#camera, box.min), dotY(this.#camera, box.max)];
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  /** From one spot of a path to another. */
  path(path: Path, tone: Tone, from = 0, to = path.length / 3 - 1): void {
    this.#draw(this.#canvas, path, tone, from, to, Infinity);
  }

  /** Something that is gone soon. Labels do not move out of its way, or they would jump about. */
  trail(path: Path, tone: Tone): void {
    this.#trails.push({ path, tone });
  }

  /** In at most so many lines. */
  #draw(canvas: Canvas, path: Path, tone: Tone, from: number, to: number, most: number): void {
    const camera = this.#camera;
    const step = Math.max(Math.ceil((to - from) / most), 1);
    let x = dotX(camera, path, from * 3);
    let y = dotY(camera, path, from * 3);
    for (let at = from; at < to; ) {
      at = Math.min(at + step, to);
      const nextX = dotX(camera, path, at * 3);
      const nextY = dotY(camera, path, at * 3);
      canvas.line(x, y, nextX, nextY, tone);
      x = nextX;
      y = nextY;
    }
  }

  line(from: Corner, to: Corner, tone: Tone): void {
    this.path([...from, ...to], tone);
  }

  /** Later marks cover earlier ones. Labels of earlier ones come first. */
  mark(at: Corner, glyph: string, tone: Tone, label: string | null = null, labelTone: Tone = 'dim'): void {
    this.#marks.push({ at, glyph, tone, label, labelTone });
  }

  finish(legend: readonly Segment[]): void {
    const canvas = this.#canvas.copy();
    for (const { path, tone } of this.#trails) this.#draw(canvas, path, tone, 0, path.length / 3 - 1, TRAILS.mostLines);
    canvas.paint(this.#pane);
    const taken = new Set<number>();
    const cells = this.#marks.map((mark) => ({ ...mark, ...this.#cell(mark.at) }));
    // The player moves, and labels should not move with it.
    for (const { x, y, tone } of cells) if (tone !== 'player') taken.add(y * this.#pane.width + x);
    for (const { x, y, label, labelTone } of cells) if (label) this.#label(x, y, label, labelTone, taken);
    for (const { x, y, glyph, tone } of cells) this.#pane.write(x, y, glyph, tone);
    this.#writeCaption(legend);
  }

  #cell(at: Corner): { readonly x: number; readonly y: number } {
    return {
      x: Math.floor(Math.round(dotX(this.#camera, at)) / DOTS_ACROSS),
      y: Math.floor(Math.round(dotY(this.#camera, at)) / DOTS_DOWN),
    };
  }

  /** Beside, above or below its mark, where it hides nothing. Left out when there is no room. */
  #label(x: number, y: number, label: string, tone: Tone, taken: Set<number>): void {
    const text = truncate(clean(label), MAP.labelWidth);
    const width = textWidth(text);
    const middle = x - Math.floor(width / 2);
    const right = x + 2;
    const before = x - 1 - width;
    const spots = [
      [right, y], [before, y], [middle, y - 1], [middle, y + 1],
      [right, y + 1], [before, y + 1], [right, y - 1], [before, y - 1], [middle, y + 2], [middle, y - 2],
    ] as const;
    const find = (covers: ReadonlySet<number>): (typeof spots)[number] | undefined =>
      spots.find(([left, row]) => this.#isFree(left, row, width, taken, covers));
    const spot = find(NO_TONES) ?? find(COVERED);
    if (!spot) return;
    const [left, row] = spot;
    this.#pane.write(left, row, text, tone);
    for (let at = left; at < left + width; at++) taken.add(row * this.#pane.width + at);
  }

  #isFree(x: number, y: number, width: number, taken: ReadonlySet<number>, covers: ReadonlySet<number>): boolean {
    if (x < 0 || y < 0 || x + width > this.#pane.width || y >= this.#pane.height) return false;
    for (let at = x; at < x + width; at++) {
      const tone = this.#canvas.toneAt(at, y);
      if (taken.has(y * this.#pane.width + at)) return false;
      if (tone !== null && !covers.has(tone)) return false;
    }
    return true;
  }

  #writeCaption(legend: readonly Segment[]): void {
    const { taller } = this.#camera;
    const stretch = Math.max(taller, 1 / taller);
    const scale = stretch < MAP.stretchToTell ? '' : `, drawn ${stretch.toFixed(1)}x too ${taller > 1 ? 'tall' : 'wide'}`;
    const end = this.#caption.write(0, 0, `${TEXT.sides[this.#side]}${scale}`, 'dim');
    const words = legend.flatMap(([text, tone], at): Segment[] => [[at === 0 ? '' : '  ', 'dim'], [text, tone]]);
    const width = words.reduce((sum, [text]) => sum + textWidth(text), 0);
    if (end + 2 + width <= this.#caption.width) this.#caption.line(0, words, this.#caption.width - width);
  }
}
