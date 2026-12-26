import { readFile } from 'node:fs/promises';
import type { PersonLimits } from '../lib/person/person.types.ts';

function isLimits(value: unknown): value is Partial<PersonLimits> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every((limit) => typeof limit === 'number');
}

/** What one person can do, from a JSON file. The search itself says so when a name or a number makes no sense. */
export async function readLimits(file: string): Promise<Partial<PersonLimits>> {
  const limits: unknown = JSON.parse(await readFile(file, 'utf8'));
  if (isLimits(limits)) return limits;
  throw new Error(`${file} must have an object with a number for each limit, like { "press": 0.05 }.`);
}
