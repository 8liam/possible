import type { PlayerController } from '@unsurf/cs-movement';

/** What a player carries from one tick to the next. The other fields are scratch, or only there to look at. */
const VECTORS = [
  'origin', 'velocity', 'groundNormal', 'ladderNormal', 'waterJumpVel', 'landingVelocity', 'prevPos', 'currPos',
] as const satisfies readonly (keyof PlayerController)[];
const FIELDS = [
  'yaw', 'pitch', 'onGround', 'surfaceFriction', 'ducked', 'ducking', 'duckFlag', 'duckHeld', 'duckFrac', 'duckSpeed',
  'rawDuckPrev', 'lastDuckTime', 'fullDuckX', 'fullDuckZ', 'maxSpeed', 'time', 'onLadder', 'waterLevel', 'waterJumpTime',
  'surfing', 'surfedSinceGrounded', 'landPunch', 'stamina', 'oldJump', 'ladderJumpAllowedAt', 'hasWalkMovedSinceLastJump',
  'fallVelocity', 'groundTicksSinceLanding', 'hasJumpedBefore', 'stuckTicks', 'blockedTicks',
] as const satisfies readonly (keyof PlayerController)[];

export interface PlayerState {
  readonly vectors: readonly (readonly [number, number, number])[];
  readonly fields: readonly unknown[];
}

export function savePlayer(player: PlayerController): PlayerState {
  return {
    vectors: VECTORS.map((name) => [player[name].x, player[name].y, player[name].z]),
    fields: FIELDS.map((name) => player[name]),
  };
}

export function loadPlayer(player: PlayerController, { vectors, fields }: PlayerState): void {
  for (const [index, name] of VECTORS.entries()) {
    const [x, y, z] = vectors[index] ?? [0, 0, 0];
    Object.assign(player[name], { x, y, z });
  }
  for (const [index, name] of FIELDS.entries()) Reflect.set(player, name, fields[index]);
}
