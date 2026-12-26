import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import type { Plan } from '../play/plan.ts';
import type { Report } from '../report/report.types.ts';
import type { Learned } from '../search/mechanics.ts';
import { FILES, VERSION } from './session.config.ts';

/** What stays when a search ends: all there is to see, and what the next one needs to go on. */
export interface SavedFile {
  readonly version: number;
  readonly report: Report;
  readonly plans: readonly Plan[];
  readonly mechanics: readonly Learned[];
}

export function fileFor(game: string, isOrganic: boolean): string {
  return join(FILES.folder, basename(game, extname(game)) + (isOrganic ? FILES.organic : '') + FILES.ending);
}

function isSavedFile(value: unknown): value is SavedFile {
  return (
    typeof value === 'object' && value !== null && 'version' in value && value.version === VERSION &&
    'report' in value && typeof value.report === 'object' && value.report !== null &&
    'plans' in value && Array.isArray(value.plans) && 'mechanics' in value && Array.isArray(value.mechanics)
  );
}

export async function readSaved(file: string): Promise<SavedFile> {
  const saved: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (isSavedFile(saved)) return saved;
  throw new Error(`${file} was not written by this version of possible.`);
}

/** The same, but null when there is no file yet. */
export async function findSaved(file: string): Promise<SavedFile | null> {
  try {
    return await readSaved(file);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
}

/** Half a file is worse than an old one, so the new one takes its place in one go. */
export async function writeSaved(file: string, saved: Omit<SavedFile, 'version'>): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const fresh = `${file}.new`;
  await writeFile(fresh, JSON.stringify({ version: VERSION, ...saved } satisfies SavedFile));
  await rename(fresh, file);
}
