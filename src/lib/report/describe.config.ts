/** Seconds over which speed is measured. */
export const SPEED_OVER = 2;
export const MARKS = {
  outside: 'leaves the map',
  inside: 'goes through a wall',
  jump: 'moves without passing the way between',
} as const;
export const WARNINGS = {
  strays: 'Some moments did not repeat themselves when they were played again. save() probably leaves something out.',
  noTouching: 'The game does not say what the player touches, so places are spots on a grid.',
} as const;
export const NO_NAME = 'game';
export const RULE = 'stage';
