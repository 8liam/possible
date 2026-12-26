import { afterEach, expect, test, vi } from 'vitest';
import type { Report } from '../report/report.types.ts';
import { printLines, summary } from './lines.ts';
import { earlyReport, flatReport } from './terminal.fixture.ts';

afterEach(() => {
  vi.useRealTimers();
});

test('tells what is new, then sums up', async () => {
  vi.useFakeTimers();
  const early = earlyReport(flatReport);
  let report: Report = { ...early, elapsed: 0 };
  const end = Promise.withResolvers<void>();
  let out = '';
  const over = printLines({ report: () => report, trails: () => [], ended: end.promise, stop: () => end.resolve() }, (text) => {
    out += text;
  });
  await vi.advanceTimersByTimeAsync(1000);
  expect(out).toBe('');
  report = { ...early, elapsed: 5 };
  await vi.advanceTimersByTimeAsync(1000);
  expect(out).toBe('0:05  4,310 tries, 2,664 a second, 24% of the way to the goal\n');
  out = '';
  report = flatReport;
  await vi.advanceTimersByTimeAsync(2000);
  expect(out.split('\n')).toEqual([
    '0:48  best run 8.10 s after 128,431 tries',
    '0:48  new skip: old bridge to first tower, saves 3.40 s',
    '0:48  new skip: first tower to chain, saves 1.70 s',
    '0:48  new skip: second tower to roof, saves 1.13 s',
    '',
  ]);
  out = '';
  end.resolve();
  await over;
  expect(out).toBe(`\n${summary(flatReport)}\n`);
});

test('the summary has all there is to know', () => {
  const text = summary({ ...flatReport, warnings: ['The game does not repeat itself.'] });
  for (const part of ['8.10 s', '3 skips', 'spring', '82%', 'not measured', 'goes through a wall', 'just landed', 'does not repeat']) expect(text).toContain(part);
  expect(summary(earlyReport(flatReport))).toContain('24% of the way');
});
