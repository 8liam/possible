import { expect, test } from 'vitest';
import { colourMode, toneCodes } from './colours.ts';
import { clock, percent, runTime, works } from './format.ts';
import { Screen } from './screen.ts';
import { clean, table, textWidth, truncate } from './text.ts';

test('texts are cut to a width in cells', () => {
  expect(truncate('first tower', 11)).toBe('first tower');
  expect(truncate('first tower', 8)).toBe('first..');
  expect(truncate('first tower', 1)).toBe('f');
  expect(textWidth('\u5854 one')).toBe(6);
  expect(textWidth(truncate('\u5854\u5854\u5854\u5854', 5))).toBeLessThanOrEqual(5);
});

test('names cannot steer the terminal', () => {
  expect(clean('a\u001B[2Jb\n')).toBe('a [2Jb ');
});

test('a wide character never hangs over the edge', () => {
  const screen = new Screen(4, 1);
  screen.write(0, 0, 'abc\u5854', 'text');
  expect(screen.row(0)).toBe('abc ');
});

test('times and parts', () => {
  expect(runTime(12.345)).toBe('12.35 s');
  expect(runTime(59.999)).toBe('1:00.00');
  expect(runTime(62.3)).toBe('1:02.30');
  expect(clock(3723)).toBe('1:02:03');
  expect(percent(0.999)).toBe('99%');
  expect(percent(0.001)).toBe('1%');
  expect(works(null)).toBe('not measured');
});

test('columns line up', () => {
  expect(table([{ title: 'a' }, { title: 'n', isNumber: true }], [['long', '1'], ['b', '200']])).toEqual(['a       n', 'long    1', 'b     200']);
});

test('colours follow the terminal', () => {
  expect(colourMode({ NO_COLOR: '1', COLORTERM: 'truecolor' })).toBe('none');
  expect(colourMode({ COLORTERM: 'truecolor' })).toBe('full');
  expect(colourMode({})).toBe('indexed');
  expect(toneCodes('none').join('')).not.toContain('38;');
});
