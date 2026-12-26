/** What a hand can do. Times are in seconds, angles in degrees of the view. */
export interface PersonLimits {
  /** Shortest time that a key stays down. */
  readonly press: number;
  /** Shortest time between letting go of a key and pressing it again. */
  readonly release: number;
  /** Most presses of one key in a second. */
  readonly pressesPerSecond: number;
  /** Time between letting go of a key and pressing the opposite one. */
  readonly swap: number;
  /** Time that a sweep of the mouse goes on before the hand can change it. */
  readonly reaction: number;
  /** Top speed of the view, in degrees a second. */
  readonly turnSpeed: number;
  /** How fast that speed can change, in degrees a second, a second. */
  readonly turnPush: number;
  /** Time in which the hand gets most of the way to a new speed. */
  readonly smoothing: number;
  /** Size of the tremor in degrees, and how often it goes back and forth in a second. */
  readonly tremor: number;
  readonly tremorFrom: number;
  readonly tremorTo: number;
  /** How far off the times of a person are, as a standard deviation. */
  readonly timing: number;
  /** How far off the size of a sweep is, as a part of it. */
  readonly aim: number;
}

/** An input that no person can give. */
export interface Break {
  readonly tick: number;
  /** Which limit it broke. */
  readonly limit: keyof PersonLimits;
  /** The name of the control. */
  readonly control: string;
  /** What it did and what a person can do, in the unit of the limit. */
  readonly did: number;
  readonly can: number;
}
