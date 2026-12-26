import type { PersonLimits } from './person.types.ts';

/**
 * What a practised player can do. Each number says where it comes from. The
 * ones marked as an estimate have no published figure that we know of.
 */
export const PERSON: PersonLimits = {
  /**
   * People hold a key for 116 ms on average, with a standard deviation of 24 ms
   * (Dhakal et al. 2018, "Observations on Typing from 136 Million Keystrokes",
   * CHI 2018). This is the average less two and a half of those.
   */
  press: 0.056,
  /** Estimate: about as long as the shortest press. */
  release: 0.056,
  /**
   * Estimate for one finger that taps as fast as it can. Hubel et al. 2013
   * ("Computerized measures of finger tapping", Percept Mot Skills 116) measured
   * it in 1,519 people. The summary has no figure, so check it if it matters.
   */
  pressesPerSecond: 7,
  /**
   * Estimate. Fast typists press the next key before they let go of the last one
   * for 40 to 70 percent of keys (Dhakal et al. 2018), so the gap can be very
   * short. Two opposite keys that are down together do nothing in most games.
   */
  swap: 0.015,
  /**
   * Average time to react to something that is seen, without the delay of the
   * equipment (Woods et al. 2015, "Factors influencing the latency of simple
   * reaction time", Front Hum Neurosci 9:131, 1,469 people).
   * This is on the safe side: sweeps that were learned by heart can follow each
   * other faster. Boudaoud et al. 2022 count them as separate from 80 ms on.
   */
  reaction: 0.213,
  /**
   * Estimate: a hand that moves at 1 m/s, with a mouse that turns the view once
   * in 30 cm. Most people in Boudaoud et al. 2022 ("Mouse Sensitivity Effects in
   * First-Person Targeting Tasks", arXiv 2203.12050) liked that setting best.
   */
  turnSpeed: 1200,
  /** Estimate: that top speed after a tenth of a second, so about 1 g. */
  turnPush: 12_000,
  /** Estimate, from the shape of a sweep: it speeds up and slows down in one curve (Donovan et al. 2022, Front Hum Neurosci 16:979293). */
  smoothing: 0.04,
  /**
   * Hands shake 8 to 12 times a second (Halliday et al. 1999 and others) by 0.05
   * to 0.2 mm. With 30 cm for a turn, 0.05 mm are 0.06 degrees. A hand that lies
   * on a table shakes less than one in the air, so this takes the low end.
   */
  tremor: 0.06,
  tremorFrom: 8,
  tremorTo: 12,
  /**
   * People hit a moving target with a standard deviation of 5 to 6 ms at best
   * (Brenner and Smeets 2015, Journal of Vision 15(3):8). Estimate for a
   * player with a whole run to think of: twice that.
   */
  timing: 0.012,
  /** Estimate: a sweep of 100 degrees lands within 3 degrees two times out of three. */
  aim: 0.03,
};

/** The hand divides by these. */
export const MUST_BE_ABOVE_ZERO = ['pressesPerSecond', 'turnSpeed', 'turnPush', 'smoothing'] as const satisfies readonly (keyof PersonLimits)[];

/** The push follows this many times as fast as the speed does. With 4 a sweep gets to its speed as soon as it can without going past it. */
export const PUSH_IS_QUICKER = 4;
/** Waves that make up the tremor. */
export const WAVES = 3;
/** A limit counts as kept when it is met up to this part of it, which is rounding. */
export const ROUNDING = 1e-6;
/** What a run did when it broke a limit, in words. */
export const NAMES: Readonly<Record<keyof PersonLimits, { readonly did: string; readonly unit: string }>> = {
  press: { did: 'held for', unit: 's' },
  release: { did: 'pressed again after', unit: 's' },
  pressesPerSecond: { did: 'pressed', unit: 'times a second' },
  swap: { did: 'swapped for the opposite one in', unit: 's' },
  reaction: { did: 'changed its mind after', unit: 's' },
  turnSpeed: { did: 'turned the view by', unit: 'degrees a second' },
  turnPush: { did: 'changed the turning speed by', unit: 'degrees a second, each second' },
  smoothing: { did: 'smoothed over', unit: 's' },
  tremor: { did: 'shook by', unit: 'degrees' },
  tremorFrom: { did: 'shook', unit: 'times a second' },
  tremorTo: { did: 'shook', unit: 'times a second' },
  timing: { did: 'was off by', unit: 's' },
  aim: { did: 'was off by', unit: 'of a sweep' },
};
