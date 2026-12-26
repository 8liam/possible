/** Seconds over which speed is measured. */
export const SPEED_OVER = 2;
export const MARKS = {
  outside: 'leaves the map',
  inside: 'goes through a wall',
  jump: 'moves without passing the way between',
} as const;
export const WARNINGS = {
  strays: 'Some moments did not repeat themselves when they were played again. save() probably leaves something out.',
  breaks: 'The best run breaks a limit of what a person can do. That is a bug in possible: please report it.',
  noTouching: 'The game does not say what the player touches, so places are spots on a grid.',
} as const;
export const NO_NAME = 'game';
export const RULE = 'stage';
