import { CODES, ESC, TONES } from './terminal.config.ts';
import type { Rect, Segment, Tone } from './terminal.types.ts';
import { charWidth, clean, truncate } from './text.ts';

const SPACE = 32;
/** The second half of a wide character. */
const REST = 0;

const toneNumbers = new Map<Tone, number>(TONES.map((tone, at) => [tone, at]));
export function toneNumber(tone: Tone): number {
  return toneNumbers.get(tone) ?? 0;
}

/** A grid of characters with a tone each. Nothing can be written outside of it. */
export class Screen {
  readonly width: number;
  readonly height: number;
  readonly chars: Uint32Array;
  readonly tones: Uint8Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.chars = new Uint32Array(width * height).fill(SPACE);
    this.tones = new Uint8Array(width * height);
  }

  clear(): void {
    this.chars.fill(SPACE);
    this.tones.fill(0);
  }

  /** One character that is one cell wide. */
  set(x: number, y: number, char: number, tone: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.chars[y * this.width + x] = char;
    this.tones[y * this.width + x] = tone;
  }

  /** Returns the column after the text. */
  write(x: number, y: number, text: string, tone: Tone): number {
    const number = toneNumber(tone);
    let at = x;
    for (const char of clean(text)) {
      const width = charWidth(char);
      if (width === 0) continue;
      if (at + width > this.width) break;
      this.set(at, y, char.codePointAt(0) ?? SPACE, number);
      if (width === 2) this.set(at + 1, y, REST, number);
      at += width;
    }
    return at;
  }

  row(y: number): string {
    let text = '';
    for (const char of this.chars.subarray(y * this.width, (y + 1) * this.width)) {
      if (char !== REST) text += String.fromCodePoint(char);
    }
    return text;
  }
}

/** The codes that turn one picture into the next. Without an earlier one, everything is written. */
export function changes(before: Screen | null, after: Screen, tones: readonly string[]): string {
  let out = '';
  let tone = -1;
  for (let y = 0; y < after.height; y++) {
    let cursor = -1;
    for (let x = 0; x < after.width; x++) {
      const at = y * after.width + x;
      const char = after.chars[at] ?? SPACE;
      const next = after.tones[at] ?? 0;
      if (before && before.chars[at] === char && before.tones[at] === next) continue;
      if (char === REST) continue;
      if (cursor !== x) out += `${ESC}[${y + 1};${x + 1}H`;
      if (tone !== next) out += tones[next] ?? '';
      out += String.fromCodePoint(char);
      tone = next;
      cursor = after.chars[at + 1] === REST && x + 1 < after.width ? x + 2 : x + 1;
    }
  }
  return out === '' ? out : out + CODES.plain;
}

/** A part of the screen with its own corner. Texts are cut at its right side. */
export class Pane {
  readonly screen: Screen;
  readonly rect: Rect;

  constructor(screen: Screen, rect: Rect) {
    this.screen = screen;
    this.rect = rect;
  }

  get width(): number {
    return this.rect.width;
  }

  get height(): number {
    return this.rect.height;
  }

  /** The same pane without its first rows. */
  below(rows: number): Pane {
    const { x, y, width, height } = this.rect;
    return new Pane(this.screen, { x, y: y + rows, width, height: Math.max(height - rows, 0) });
  }

  /** The same pane without its first columns. */
  right(columns: number): Pane {
    const { x, width } = this.rect;
    return new Pane(this.screen, { ...this.rect, x: x + columns, width: Math.max(width - columns, 0) });
  }

  /** Only the first rows. */
  top(rows: number): Pane {
    return new Pane(this.screen, { ...this.rect, height: Math.min(rows, this.rect.height) });
  }

  set(x: number, y: number, char: number, tone: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.screen.set(this.rect.x + x, this.rect.y + y, char, tone);
  }

  write(x: number, y: number, text: string, tone: Tone = 'text'): number {
    if (y < 0 || y >= this.height || x < 0) return x;
    return this.screen.write(this.rect.x + x, this.rect.y + y, truncate(clean(text), this.width - x), tone) - this.rect.x;
  }

  /** Texts one after the other, each in its tone. */
  line(y: number, segments: readonly Segment[], x = 0): number {
    let at = x;
    for (const [text, tone] of segments) at = this.write(at, y, text, tone);
    return at;
  }
}
