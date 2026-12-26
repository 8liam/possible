import { makeLongJump } from './long-jump/long-jump.ts';

const GAP = 230;

/** A gap that takes a run-up and good strafing in the air. */
export default () => makeLongJump(GAP);
