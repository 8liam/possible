import { CUT } from './terminal.config.ts';

const PLAIN = /^[\u0020-\u007E]*$/u;
const UNSEEN = /[\p{M}\p{Cf}]/u;
const CONTROL = /\p{Cc}/gu;
const WIDE =
  /[\p{Emoji_Presentation}\u1100-\u115F\u2E80-\u303E\u3041-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6\u{20000}-\u{3FFFD}]/u;

/** Cells that one character takes. */
export function charWidth(char: string): number {
  if (PLAIN.test(char)) return 1;
  if (UNSEEN.test(char)) return 0;
  return WIDE.test(char) ? 2 : 1;
}

/** Names come from the game: nothing in them may steer the terminal. */
export function clean(text: string): string {
  return PLAIN.test(text) ? text : text.replaceAll(CONTROL, ' ');
}

export function textWidth(text: string): number {
  if (PLAIN.test(text)) return text.length;
  let width = 0;
  for (const char of text) width += charWidth(char);
  return width;
}

function start(text: string, width: number): string {
  let used = 0;
  let kept = '';
  for (const char of text) {
    used += charWidth(char);
    if (used > width) break;
    kept += char;
  }
  return kept;
}

/** At most this wide, with a mark where it was cut. */
export function truncate(text: string, width: number): string {
  if (textWidth(text) <= width) return text;
  if (width <= CUT.length) return start(text, Math.max(width, 0));
  return start(text, width - CUT.length).trimEnd() + CUT;
}

export function padEnd(text: string, width: number): string {
  return text + ' '.repeat(Math.max(width - textWidth(text), 0));
}

export function padStart(text: string, width: number): string {
  return ' '.repeat(Math.max(width - textWidth(text), 0)) + text;
}

export interface Column {
  readonly title: string;
  readonly isNumber?: boolean;
  /** Longer texts are cut. */
  readonly most?: number;
}

/** Rows with aligned columns, the titles first. */
export function table(columns: readonly Column[], rows: readonly (readonly string[])[]): string[] {
  const all = [columns.map((column) => column.title), ...rows].map((row) =>
    columns.map((column, at) => truncate(clean(row[at] ?? ''), column.most ?? Infinity)),
  );
  const widths = columns.map((_, at) => Math.max(...all.map((row) => textWidth(row[at] ?? ''))));
  return all.map((row) =>
    row
      .map((text, at) => (columns[at]?.isNumber ? padStart : padEnd)(text, widths[at] ?? 0))
      .join('  ')
      .trimEnd(),
  );
}
