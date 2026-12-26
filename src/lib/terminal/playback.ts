import type { RunView } from '../report/report.types.ts';
import { spotAt } from './camera.ts';
import { SPEEDS } from './terminal.config.ts';
import type { Corner, Playback } from './terminal.types.ts';

export interface Moment {
  readonly tick: number;
  readonly at: Corner;
  /** Units of the game per second. */
  readonly speed: number;
  readonly held: string | null;
  /** How many of the stops were touched. */
  readonly passed: number;
}

/** What a run looks like at one tick. */
export function momentOf(run: RunView, tick: number, rate: number): Moment {
  const last = Math.max(run.path.length / 3 - 1, 0);
  const whole = Math.min(Math.max(Math.floor(tick), 0), last);
  const at = spotAt(run.path, whole);
  const before = spotAt(run.path, Math.max(whole - 1, 0));
  return {
    tick: whole,
    at,
    speed: Math.hypot(at[0] - before[0], at[1] - before[1], at[2] - before[2]) * rate,
    held: heldAt(run, whole),
    passed: run.stops.filter((stop) => stop.tick <= whole).length,
  };
}

function heldAt(run: RunView, tick: number): string | null {
  let end = 0;
  for (const move of run.moves) {
    end += move.ticks;
    if (tick < end) return move.held;
  }
  return null;
}

export function startOf(playback: Playback, run: RunView | null): Playback {
  return { ...playback, run, tick: 0, isPlaying: run !== null };
}

export function stepBy(playback: Playback, ticks: number): Playback {
  return goTo(playback, Math.floor(playback.tick) + ticks);
}

function goTo(playback: Playback, tick: number): Playback {
  const end = playback.run?.ticks ?? 0;
  return { ...playback, tick: Math.min(Math.max(tick, 0), end), isPlaying: false };
}

/** To the stop before or after this moment, or to the start or the end. */
export function stepToPlace(playback: Playback, way: 1 | -1): Playback {
  const now = Math.floor(playback.tick);
  const ticks = [0, ...(playback.run?.stops.map((stop) => stop.tick) ?? []), playback.run?.ticks ?? 0];
  const next = way === 1 ? ticks.find((tick) => tick > now) : ticks.findLast((tick) => tick < now);
  return goTo(playback, next ?? now);
}

export function play(playback: Playback, seconds: number, rate: number): Playback {
  if (!playback.isPlaying || !playback.run) return playback;
  const tick = playback.tick + seconds * rate * (SPEEDS[playback.speed] ?? 1);
  const end = playback.run.ticks;
  return tick >= end ? { ...playback, tick: end, isPlaying: false } : { ...playback, tick };
}

export function isAtEnd(playback: Playback): boolean {
  return playback.run !== null && playback.tick >= playback.run.ticks;
}
