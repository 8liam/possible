/** Changes when a file from before can not be read any more. */
export const VERSION = 2;
export const FILES = { folder: '.possible', ending: '.json', organic: '.organic' } as const;
/** Seconds between two times that the file is written. */
export const SAVE_EVERY = 15;
/** Seconds over which tries per second are measured, and between two looks at the clock. */
export const SPEED = { over: 3, every: 0.5 } as const;
/** Said when the game breaks on an input that no person gives. */
export const ASKING_FAILED = 'No run for a person yet, and the search without limits failed';
/** Trails that wait for someone to look at them. */
export const MOST_TRAILS = 400;
