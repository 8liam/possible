import { expect, test } from 'vitest';
import { Canvas } from './canvas.ts';
import { changes, Pane, Screen, toneNumber } from './screen.ts';
import { toneCodes } from './colours.ts';

function painted(canvas: Canvas): Screen {
  const screen = new Screen(canvas.width, canvas.height);
  canvas.paint(new Pane(screen, { x: 0, y: 0, width: canvas.width, height: canvas.height }));
  return screen;
}

test('each dot has its own bit', () => {
  const canvas = new Canvas(1, 1);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) canvas.dot(x, y, 'best');
  expect(painted(canvas).row(0)).toBe('\u28FF');
  const corner = new Canvas(1, 1);
  corner.dot(1, 3, 'best');
  expect(painted(corner).row(0)).toBe('\u2880');
});

test('the more important tone takes the cell, whatever is drawn first', () => {
  const canvas = new Canvas(1, 1);
  canvas.dot(0, 0, 'best');
  canvas.dot(1, 0, 'fill');
  expect(painted(canvas).row(0)).toBe('\u2801');
  expect(canvas.toneAt(0, 0)).toBe(toneNumber('best'));
  canvas.dot(1, 0, 'skipOnBest');
  expect(painted(canvas).row(0)).toBe('\u2808');
});

test('lines are cut at the edge, also when they come from very far', () => {
  const canvas = new Canvas(4, 1);
  canvas.line(-1e9, 0, 1e9, 0, 'best');
  expect(painted(canvas).row(0)).toBe('\u2809'.repeat(4));
  const empty = new Canvas(4, 1);
  empty.line(-10, -10, -5, 40, 'best');
  empty.line(Number.NaN, 0, 3, 3, 'best');
  expect(painted(empty).row(0).trim()).toBe('');
});

test('only changed cells are written', () => {
  const tones = toneCodes('none');
  const before = new Screen(10, 2);
  before.write(0, 0, 'time 12', 'text');
  const after = new Screen(10, 2);
  after.write(0, 0, 'time 13', 'text');
  expect(changes(before, after, tones)).toBe('\u001B[1;7H\u001B[0m3\u001B[0m');
  expect(changes(after, after, tones)).toBe('');
});
