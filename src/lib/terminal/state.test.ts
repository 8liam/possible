import { expect, test } from 'vitest';
import { momentOf } from './playback.ts';
import { advance, FIRST_STATE, press, readKeys, selectedAt } from './state.ts';
import { earlyReport, flatReport, solidReport } from './terminal.fixture.ts';
import type { Action, State } from './terminal.types.ts';

function pressAll(actions: readonly Action[], from: State = FIRST_STATE, report = flatReport): State {
  return actions.reduce((state, action) => press(state, action, report), from);
}

test('many keys in one piece', () => {
  expect(readKeys('2 \u001B[C\u001B[1;2Dx[\u001B[Z\u0003')).toEqual(['run', 'pause', 'on', 'farBack', 'lastPlace', 'lastTab', 'quit']);
});

test('tabs go round', () => {
  expect(pressAll(['nextTab', 'nextTab', 'nextTab', 'nextTab']).tab).toBe('live');
  expect(pressAll(['lastTab']).tab).toBe('moves');
});

test('only games with depth can be turned', () => {
  expect(pressAll(['side']).side).toBeNull();
  expect(pressAll(['side'], FIRST_STATE, solidReport).side).toBe('side');
});

test('the run plays in real time and ends', () => {
  const start = pressAll(['run']);
  expect(advance(start, flatReport, 1).playback.tick).toBe(60);
  expect(advance(pressAll(['faster'], start), flatReport, 1).playback.tick).toBe(120);
  const ended = advance(start, flatReport, 100).playback;
  expect(ended).toMatchObject({ tick: flatReport.best?.ticks, isPlaying: false });
});

test('steps pause the run', () => {
  const state = pressAll(['run', 'farOn', 'on', 'back', 'back']);
  expect(state.playback).toMatchObject({ tick: 9, isPlaying: false });
  const next = pressAll(['nextPlace'], state);
  expect(next.playback.tick).toBe(flatReport.best?.stops[1]?.tick);
  expect(pressAll(['lastPlace', 'lastPlace'], next).playback.tick).toBe(0);
  expect(pressAll(['pause'], next).playback.isPlaying).toBe(true);
});

test('the run starts as soon as there is one', () => {
  const waiting = pressAll(['run'], FIRST_STATE, earlyReport(flatReport));
  expect(waiting.playback.run).toBeNull();
  expect(advance(waiting, flatReport, 0.1).playback.isPlaying).toBe(true);
});

test('a skip stays selected when the list changes', () => {
  const state = pressAll(['skips', 'down']);
  expect(selectedAt(state, flatReport.skips)).toBe(1);
  expect(selectedAt(state, flatReport.skips.toReversed())).toBe(1);
  expect(selectedAt(pressAll(['down', 'down', 'down'], state), flatReport.skips)).toBe(2);
  expect(selectedAt(state, flatReport.skips.slice(1))).toBe(0);
});

test('a moment tells what is held and where', () => {
  const { best } = flatReport;
  if (!best) throw new Error('the fixture has a run');
  expect(momentOf(best, 0, 60)).toMatchObject({ held: 'right', speed: 0, passed: 1 });
  expect(momentOf(best, 1e6, 60)).toMatchObject({ tick: best.ticks, held: null, passed: best.stops.length });
});
