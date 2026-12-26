export interface Ramp {
  readonly name: string;
  /** Where the ridge is, how high it is, and where it begins and ends on the way along -z. */
  readonly x: number;
  readonly top: number;
  readonly from: number;
  readonly to: number;
  /** 1 when the face falls away toward +x. */
  readonly side: 1 | -1;
}

export const RAMPS = [
  { name: 'ramp 1', x: -60, top: 20, from: -40, to: -1100, side: 1 },
  { name: 'ramp 2', x: 420, top: -180, from: -1450, to: -2400, side: -1 },
  { name: 'ramp 3', x: -80, top: -420, from: -2850, to: -3700, side: 1 },
  { name: 'ramp 4', x: 400, top: -680, from: -4200, to: -5000, side: -1 },
] as const satisfies readonly Ramp[];

export const SURF = {
  rate: 64,
  start: { min: [-200, -32, 0], max: [200, 0, 200] },
  end: { min: [-300, -1200, -6300], max: [500, -1160, -5450] },
  /** The angle of the ramps in degrees, how wide they are, and how far below its foot nobody can be saved. */
  face: { angle: 53, width: 200, thickness: 32, below: 60 },
  /** Most degrees that the view turns in a tick. */
  turn: 6,
  /** The most speed that a strafe key gives in the air. */
  push: 30,
  /** How a rider keeps to a line: seconds to look ahead, speed for each unit off, and the most speed and angle for that. */
  ride: { ahead: 0.07, gain: 2.6, most: 260, angle: 40 },
  nudge: { side: 0.5, turn: 0.2 },
} as const;
