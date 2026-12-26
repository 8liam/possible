import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { readSaved } from './saved-file.ts';
import { Session } from './session.ts';

const GAME = fileURLToPath(new URL('../../../examples/towers.ts', import.meta.url));
let folder = '';

beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'possible-'));
});
afterAll(() => rm(folder, { recursive: true }));

it('searches in threads, keeps what it found, and goes on from there', async () => {
  const file = join(folder, 'towers.json');
  const first = await Session.open(GAME, { workers: 2, seconds: 3, file });
  await first.ended;
  const { report } = await readSaved(file);
  expect(report.phase).toBe('done');
  expect(report.best).not.toBeNull();
  expect(report.skips.length).toBeGreaterThan(0);

  const second = await Session.open(GAME, { workers: 1, seconds: 1, file });
  await second.ended;
  const later = second.report();
  expect(later.tries).toBeGreaterThan(report.tries);
  expect(later.best?.seconds).toBeLessThanOrEqual(report.best?.seconds ?? 0);
}, 20_000);

it('keeps what the file has when it is stopped before it played that again', async () => {
  const file = join(folder, 'quick.json');
  const first = await Session.open(GAME, { workers: 1, seconds: 2, file });
  await first.ended;
  const before = await readSaved(file);
  const second = await Session.open(GAME, { workers: 1, file });
  second.stop();
  await second.ended;
  expect(await readSaved(file)).toEqual(before);
  expect(second.report()).toEqual(before.report);
}, 20_000);

it('begins a new history when the old best run does not work with other limits', async () => {
  const file = join(folder, 'limits.json');
  const quick = await Session.open(GAME, { workers: 2, seconds: 3, file, organic: { press: 0.02, release: 0.02, swap: 0 } });
  await quick.ended;
  const slow = await Session.open(GAME, { workers: 2, seconds: 3, file, organic: { press: 0.4, release: 0.4, swap: 0.3, pressesPerSecond: 1 } });
  await slow.ended;
  const { best, history } = slow.report();
  expect(best?.seconds).toBeGreaterThan(quick.report().best?.seconds ?? Infinity);
  expect(history.at(-1)?.seconds).toBe(best?.seconds);
}, 20_000);

it('says what is wrong with a file that is no game', async () => {
  const wrong = fileURLToPath(new URL('./session.config.ts', import.meta.url));
  await expect(Session.open(wrong, { workers: 1, file: join(folder, 'none.json') })).rejects.toThrow('must have a default export');
});
