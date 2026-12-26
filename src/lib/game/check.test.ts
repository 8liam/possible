import { describe, expect, it } from 'vitest';
import { checkGame } from './check.ts';
import { button } from './controls.ts';
import type { Game } from './game.types.ts';

const TICKS = 30;

interface Player {
  readonly x: number;
  readonly speed: number;
}

function makeGame(save: (player: Player) => Player = (player) => player): Game<Player> {
  let player: Player = { x: 0, speed: 0 };
  return {
    rate: 60,
    controls: { go: button() },
    save: () => save(player),
    load: (saved) => {
      player = saved;
    },
    step: ({ go }) => {
      const speed = player.speed + (go === true ? 1 : 0);
      player = { x: player.x + speed, speed };
    },
    position: () => [player.x, 0],
  };
}

describe('checkGame', () => {
  it('accepts a game that repeats itself, and puts it back', () => {
    const game = makeGame();
    checkGame(game, 1, TICKS);
    expect(game.position()).toEqual([0, 0]);
  });

  it('says so when save() forgets something', () => {
    expect(() => checkGame(makeGame(({ x }) => ({ x, speed: 1 })), 1, TICKS)).toThrow('does not repeat itself');
  });

  it('says so when a saved game cannot go to another thread', () => {
    expect(() => checkGame(makeGame((player) => ({ ...player, jump: () => 1 })), 1, TICKS)).toThrow('plain data');
  });
});
