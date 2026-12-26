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

it('says what is wrong with a file that is no game', async () => {
  const wrong = fileURLToPath(new URL('./session.config.ts', import.meta.url));
  await expect(Session.open(wrong, { workers: 1, file: join(folder, 'none.json') })).rejects.toThrow('must have a default export');
});
