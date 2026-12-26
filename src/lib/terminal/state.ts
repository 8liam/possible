import type { Report, Skip } from '../report/report.types.ts';
import { isAtEnd, play, startOf, stepBy, stepToPlace } from './playback.ts';
import { FAR_TICKS, KEYS, KEY_PATTERN, NORMAL_SPEED, SIDES, SPEEDS, TABS } from './terminal.config.ts';
import { sideOf } from './map.ts';
import type { Action, Playback, State, Tab } from './terminal.types.ts';

export const FIRST_STATE: State = {
  tab: 'live',
  side: null,
  playback: { run: null, tick: 0, isPlaying: false, speed: NORMAL_SPEED, isZoomed: false },
  selected: null,
  isWholeLevel: false,
  scroll: 0,
};

/** The actions in what the terminal sent. One piece may hold many keys. */
export function readKeys(input: string): Action[] {
  return (input.match(KEY_PATTERN) ?? []).flatMap((key) => KEYS[key] ?? []);
}

/** The place of the selected skip in the list. */
export function selectedAt(state: State, skips: readonly Skip[]): number {
  const { selected } = state;
  if (!selected) return 0;
  return Math.max(skips.findIndex((skip) => skip.from === selected.from && skip.to === selected.to), 0);
}

/** A round list, so that the last one is followed by the first. */
function turn<T>(list: readonly T[], now: T, by: number): T {
  return list[(list.indexOf(now) + by + list.length) % list.length] ?? now;
}

function open(state: State, tab: Tab, report: Report): State {
  const needsRun = tab === 'run' && !state.playback.run;
  return { ...state, tab, playback: needsRun ? startOf(state.playback, report.best) : state.playback };
}

function pause(playback: Playback, report: Report): Playback {
  if (!playback.run || isAtEnd(playback)) return startOf(playback, report.best);
  return { ...playback, isPlaying: !playback.isPlaying };
}

function pressInRun(playback: Playback, action: Action, report: Report): Playback {
  switch (action) {
    case 'pause': return pause(playback, report);
    case 'restart': return startOf(playback, report.best);
    case 'back': return stepBy(playback, -1);
    case 'on': return stepBy(playback, 1);
    case 'farBack': return stepBy(playback, -FAR_TICKS);
    case 'farOn': return stepBy(playback, FAR_TICKS);
    case 'lastPlace': return stepToPlace(playback, -1);
    case 'nextPlace': return stepToPlace(playback, 1);
    case 'faster': return { ...playback, speed: Math.min(playback.speed + 1, SPEEDS.length - 1) };
    case 'slower': return { ...playback, speed: Math.max(playback.speed - 1, 0) };
    case 'zoom': return { ...playback, isZoomed: !playback.isZoomed };
    default: return playback;
  }
}

function select(state: State, by: number, report: Report): State {
  const at = Math.min(Math.max(selectedAt(state, report.skips) + by, 0), report.skips.length - 1);
  const skip = report.skips[at];
  return skip ? { ...state, selected: { from: skip.from, to: skip.to } } : state;
}

function scroll(state: State, by: number, report: Report): State {
  const last = Math.max((report.best?.moves.length ?? 0) - 1, 0);
  return { ...state, scroll: Math.min(Math.max(state.scroll + by, 0), last) };
}

function pressInTab(state: State, action: Action, report: Report): State {
  const by = action === 'up' ? -1 : 1;
  const isUpOrDown = action === 'up' || action === 'down';
  switch (state.tab) {
    case 'live': return state;
    case 'run': return { ...state, playback: pressInRun(state.playback, action, report) };
    case 'skips':
      if (action === 'zoom') return { ...state, isWholeLevel: !state.isWholeLevel };
      return isUpOrDown ? select(state, by, report) : state;
    default: return isUpOrDown ? scroll(state, by, report) : state;
  }
}

/** What a key does to what is on screen. Leaving and stopping are not handled here. */
export function press(state: State, action: Action, report: Report): State {
  switch (action) {
    case 'live':
    case 'run':
    case 'skips':
    case 'moves': return open(state, action, report);
    case 'nextTab': return open(state, turn(TABS, state.tab, 1), report);
    case 'lastTab': return open(state, turn(TABS, state.tab, -1), report);
    case 'side': return report.level.isFlat ? state : { ...state, side: turn(SIDES, sideOf(report, state.side), 1) };
    default: return pressInTab(state, action, report);
  }
}

/** Time goes on. */
export function advance(state: State, report: Report, seconds: number): State {
  if (state.tab !== 'run') return state;
  const playback = state.playback.run ? play(state.playback, seconds, report.rate) : startOf(state.playback, report.best);
  return playback === state.playback ? state : { ...state, playback };
}
