import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Problem } from '../game/game.types.ts';

function isProblem(value: unknown): value is Problem {
  return typeof value === 'object' && value !== null && 'game' in value && 'goal' in value;
}

/** Gets the game from a file that exports it, or a function that makes it. */
export async function loadGame(file: string): Promise<Problem> {
  const module: unknown = await import(pathToFileURL(resolve(file)).href);
  const exported = typeof module === 'object' && module !== null && 'default' in module ? module.default : undefined;
  const made: unknown = typeof exported === 'function' ? await exported() : exported;
  if (isProblem(made)) return made;
  throw new Error(`${file} must have a default export with a "game" and a "goal", or a function that returns one.`);
}
