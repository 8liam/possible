import { describe, expect, it } from 'vitest';
import { Random } from '../../utils/random.ts';
import { Hands, button, choice, range } from './controls.ts';

const hands = new Hands({ move: choice('left', 'none', 'right'), jump: button(), turn: range(-4, 4) });

describe('controls', () => {
  it('turns numbers into what the game wants', () => {
    expect(hands.read([12, 2, 1, -1.5], 1)).toEqual({ move: 'right', jump: true, turn: -1.5 });
  });

  it('only gives what a player can do', () => {
    expect(hands.read([9, -3, 40], 0)).toEqual({ move: 'right', jump: false, turn: 4 });
  });

  it('changes a choice to another one each time', () => {
    const random = new Random(1);
    const move = choice('left', 'none', 'right');
    for (let count = 0; count < 50; count++) expect(move.vary(1, random)).not.toBe(1);
  });

  it('leaves out what is not held when it describes a move', () => {
    expect(hands.describe([2, 0, 1.234], 0)).toBe('move right + turn 1.23');
    expect(hands.describe([1, 0, 0], 0)).toBe('nothing');
  });

  it('refuses a range that goes backwards', () => {
    expect(() => range(4, -4)).toThrow('from low to high');
  });
});
