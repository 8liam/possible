import type { Controls, Game, InputOf, Problem } from '../game/game.types.ts';
import { Hands } from '../game/controls.ts';
import type { Move } from '../play/move.types.ts';
import type { Plan } from '../play/plan.ts';
import { Hand } from './hand.ts';
import type { HandState } from './hand.ts';
import { MUST_BE_ABOVE_ZERO, PERSON } from './person.config.ts';
import type { PersonLimits } from './person.types.ts';

/** Who plays: what they can do, and the seed of their tremor. Plain data. */
export interface Person {
  readonly limits: PersonLimits;
  readonly seed: number;
}

interface Held<Saved> {
  readonly game: Saved;
  readonly hand: HandState;
}

/** The usual limits, with those of the game and then those of the user on top. */
export function limitsFor(game: Partial<PersonLimits> = {}, own: Partial<PersonLimits> = {}): PersonLimits {
  const limits = { ...PERSON, ...game, ...own };
  for (const [name, value] of Object.entries(limits)) {
    if (!(name in PERSON)) throw new Error(`There is no limit called "${name}". There are ${Object.keys(PERSON).join(', ')}.`);
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new Error(`The limit "${name}" must be a number that is not below 0, and it is ${String(value)}.`);
  }
  const zero = MUST_BE_ABOVE_ZERO.find((name) => limits[name] === 0);
  if (zero !== undefined) throw new Error(`The limit "${zero}" must be above 0.`);
  return limits;
}

/**
 * The same game, played by a hand. It takes any input and gives the game only
 * what a person can do, tick by tick, so everything that a search finds in it
 * is within the limits. The hand is part of what is saved. `note` hears what the
 * game really gets.
 */
export function asPerson<Saved, C extends Controls>(problem: Problem<Saved, C>, { limits, seed }: Person, note?: (input: InputOf<C>) => void): Problem<Held<Saved>, C> {
  const { game } = problem;
  const hand = new Hand(game.controls, game.rate, limits);
  let state = hand.rested(seed);
  const held: Game<Held<Saved>, C> = {
    rate: game.rate,
    controls: game.controls,
    // They look at the game itself, and what they ask for goes through the hand like everything else.
    ...(game.skills === undefined ? {} : { skills: game.skills }),
    save: () => ({ game: game.save(), hand: state }),
    load: (saved) => {
      game.load(saved.game);
      state = saved.hand;
    },
    step: (asked) => {
      const moved = hand.move(state, asked);
      state = moved.state;
      note?.(moved.input);
      game.step(moved.input);
    },
    position: () => game.position(),
    failure: () => game.failure?.() ?? null,
    // It is the hand that is not exact, not the place where the player stands.
    nudge: (random) => {
      state = hand.off(state, random);
    },
    ...(game.touching === undefined ? {} : { touching: () => game.touching?.() ?? null }),
    ...(game.details === undefined ? {} : { details: () => game.details?.() ?? [] }),
  };
  return { ...problem, game: held };
}

/**
 * What the game gets when a plan is played from `start`, tick by tick. With a
 * person, that is what comes out of their hand.
 */
export function inputsOf<C extends Controls>(problem: Problem<unknown, C>, start: unknown, plan: Plan, person: Person | null): Move<InputOf<C>>[] {
  const { game } = problem;
  const names = Object.keys(game.controls);
  const moves: Move<InputOf<C>>[] = [];
  const note = (input: InputOf<C>): void => {
    const last = moves.at(-1);
    if (last !== undefined && names.every((name) => last.input[name] === input[name])) moves[moves.length - 1] = { input: last.input, ticks: last.ticks + 1 };
    else moves.push({ input, ticks: 1 });
  };
  const played: Game<unknown, C> = person === null ? game : asPerson(problem, person, note).game;
  const before = game.save();
  played.load(start);
  const hands = new Hands(game);
  for (let at = 0; at < plan.length; at += hands.stride) {
    const next = hands.hold(plan, at);
    for (let tick = 0; tick < Math.abs(plan[at] ?? 0); tick++) {
      const input = next();
      if (input === null) break;
      if (person === null) note(input);
      played.step(input);
    }
  }
  game.load(before);
  return moves;
}
