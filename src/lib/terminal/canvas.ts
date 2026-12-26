import { BRAILLE, DOTS, DOTS_ACROSS, DOTS_DOWN } from './terminal.config.ts';
import { toneNumber, type Pane } from './screen.ts';
import type { Tone } from './terminal.types.ts';

/**
 * Draws with the 2 by 4 dots of braille characters. A cell has one colour, so
 * the tone that comes last in the list takes the whole cell.
 */
export class Canvas {
  readonly width: number;
  readonly height: number;
  readonly across: number;
  readonly down: number;
  readonly #dots: Uint8Array;
  readonly #tones: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.across = width * DOTS_ACROSS;
    this.down = height * DOTS_DOWN;
    this.#dots = new Uint8Array(width * height);
    this.#tones = new Uint8Array(width * height);
  }

  copy(): Canvas {
    const copy = new Canvas(this.width, this.height);
    copy.#dots.set(this.#dots);
    copy.#tones.set(this.#tones);
    return copy;
  }

  dot(x: number, y: number, tone: Tone): void {
    this.#dot(x, y, toneNumber(tone));
  }

  #dot(x: number, y: number, tone: number): void {
    if (x < 0 || y < 0 || x >= this.across || y >= this.down) return;
    const cell = Math.floor(y / DOTS_DOWN) * this.width + Math.floor(x / DOTS_ACROSS);
    const top = this.#tones[cell] ?? 0;
    const old = this.#dots[cell] ?? 0;
    if (old !== 0 && tone < top) return;
    const bit = DOTS[(y % DOTS_DOWN) * DOTS_ACROSS + (x % DOTS_ACROSS)] ?? 0;
    this.#dots[cell] = tone === top ? old | bit : bit;
    this.#tones[cell] = tone;
  }

  /** The ends may lie outside, however far. */
  line(x0: number, y0: number, x1: number, y1: number, tone: Tone): void {
    const cut = clip(x0, y0, x1, y1, this.across - 1, this.down - 1);
    if (!cut) return;
    const number = toneNumber(tone);
    const [left, top, right, bottom] = cut;
    const steps = Math.max(Math.ceil(Math.abs(right - left)), Math.ceil(Math.abs(bottom - top)), 1);
    for (let step = 0; step <= steps; step++) {
      const part = step / steps;
      this.#dot(Math.round(left + (right - left) * part), Math.round(top + (bottom - top) * part), number);
    }
  }

  outline(x0: number, y0: number, x1: number, y1: number, tone: Tone): void {
    this.line(x0, y0, x1, y0, tone);
    this.line(x0, y1, x1, y1, tone);
    this.line(x0, y0, x0, y1, tone);
    this.line(x1, y0, x1, y1, tone);
  }

  /** A few dots all over. */
  fill(x0: number, y0: number, x1: number, y1: number, tone: Tone): void {
    const number = toneNumber(tone);
    const right = Math.min(x1, this.across - 1);
    const bottom = Math.min(y1, this.down - 1);
    for (let y = Math.max(Math.ceil(y0), 0); y <= bottom; y++) {
      if (y % 2 !== 0) continue;
      for (let x = Math.max(Math.ceil(x0), 0); x <= right; x++) {
        if (x % DOTS_DOWN === y % DOTS_DOWN) this.#dot(x, y, number);
      }
    }
  }

  /** The tone of a cell, or null when nothing is drawn there. */
  toneAt(x: number, y: number): number | null {
    const cell = y * this.width + x;
    return this.#dots[cell] ? (this.#tones[cell] ?? null) : null;
  }

  paint(pane: Pane): void {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const cell = y * this.width + x;
        const dots = this.#dots[cell] ?? 0;
        if (dots !== 0) pane.set(x, y, BRAILLE + dots, this.#tones[cell] ?? 0);
      }
    }
  }
}

/** The part of a line inside 0 to right and 0 to bottom (Liang and Barsky). */
function clip(
  x0: number, y0: number, x1: number, y1: number, right: number, bottom: number,
): readonly [number, number, number, number] | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (!Number.isFinite(x0 + y0 + dx + dy)) return null;
  let from = 0;
  let to = 1;
  const sides = [[-dx, x0], [dx, right - x0], [-dy, y0], [dy, bottom - y0]] as const;
  for (const [towards, room] of sides) {
    if (towards === 0) {
      if (room < 0) return null;
    } else if (towards < 0) from = Math.max(from, room / towards);
    else to = Math.min(to, room / towards);
  }
  return from > to ? null : [x0 + dx * from, y0 + dy * from, x0 + dx * to, y0 + dy * to];
}
