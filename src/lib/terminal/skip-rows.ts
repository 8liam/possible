import type { Skip } from '../report/report.types.ts';
import { runTime, works } from './format.ts';
import type { Pane } from './screen.ts';
import { GLYPHS, TEXT } from './terminal.config.ts';
import { padStart, textWidth } from './text.ts';

/** One line for each skip: seconds saved, how often it works, from and to. */
export function drawSkips(pane: Pane, skips: readonly Skip[], selected: number | null): void {
  const saves = Math.max(...skips.map((skip) => textWidth(runTime(skip.saves))), 0);
  const parts = skips.map((skip) => (skip.works === null ? '-' : works(skip.works)));
  const share = Math.max(...parts.map(textWidth), 0);
  // Keeps the selected one in sight.
  const first = Math.max(Math.min((selected ?? 0) - Math.floor(pane.height / 2), skips.length - pane.height), 0);
  skips.slice(first, first + pane.height).forEach((skip, row) => {
    const isSelected = first + row === selected;
    pane.line(row, [
      [selected === null ? '' : isSelected ? `${GLYPHS.chosen} ` : '  ', 'accent'],
      [padStart(runTime(skip.saves), saves), 'skip'],
      [`  ${padStart(parts[first + row] ?? '', share)}  `, 'dim'],
      [skip.marks.length > 0 ? `${GLYPHS.marked} ` : '', 'warning'],
      [`${skip.fromName} to ${skip.toName}`, isSelected ? 'strong' : 'text'],
    ]);
  });
}

export function noSkips(isDone: boolean): string {
  return isDone ? TEXT.noSkipsAtAll : TEXT.noSkips;
}
