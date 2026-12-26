import { DEFAULT_SETTINGS, GRAVITY, PlayerController, World, brushFromAABB, brushFromOrientedBox, vec3 } from '@unsurf/cs-movement';
import { button, choice, mouse, range, skill } from '../../src/index.ts';
import type { Game, LevelBox, Problem } from '../../src/index.ts';
import { loadPlayer, savePlayer } from '../long-jump/player-state.ts';
import type { PlayerState } from '../long-jump/player-state.ts';
import { RAMPS, SURF } from './surf.config.ts';
import type { Ramp } from './surf.config.ts';

const { rate, start, end, face, turn: most, push, ride } = SURF;
const DEGREES = 180 / Math.PI;
const STEEPNESS = Math.tan(face.angle / DEGREES);

const CONTROLS = { forward: button(), strafe: choice('left', 'none', 'right'), jump: button(), turn: mouse({ most, degrees: 1 }) };
type Controls = typeof CONTROLS;

interface Keys {
  readonly forward: boolean;
  readonly left: boolean;
  readonly right: boolean;
  readonly jump: boolean;
}

/** What the next tick needs. */
interface Saved {
  readonly player: PlayerState;
  readonly keys: Keys;
  /** One tick earlier, on a ramp. */
  readonly before: { readonly player: PlayerState; readonly keys: Keys } | null;
}

const clamp = (value: number, limit: number): number => Math.max(-limit, Math.min(limit, value));
/** The view that looks along a direction, in degrees. 0 is -z and 90 is -x. */
const yawOf = (x: number, z: number): number => Math.atan2(-x, -z) * DEGREES;
const wrap = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** A slab under the face of a ramp. Its ridge runs along z, and the face falls away to one side. */
function slabOf({ x, top, from, to, side }: Ramp): ReturnType<typeof brushFromOrientedBox> {
  const [cos, sin] = [Math.cos(face.angle / DEGREES), Math.sin(face.angle / DEGREES)];
  const down = vec3(side * cos, -sin, 0);
  const out = vec3(side * sin, cos, 0);
  const [half, thick] = [face.width / cos / 2, face.thickness / 2];
  const middle = vec3(x + down.x * half - out.x * thick, top + down.y * half - out.y * thick, (from + to) / 2);
  return brushFromOrientedBox(middle, vec3(half, thick, (from - to) / 2), down, out, vec3(0, 0, 1));
}

/** Slopes too steep to stand on, which the player rides by pushing into them. `hasSkills` is off to see how the search does without. */
export function makeSurf(hasSkills = true): Problem<Saved, Controls> {
  const world = new World();
  world.solids.push(...[start, end].map(({ min, max }) => brushFromAABB(vec3(...min), vec3(...max))), ...RAMPS.map(slabOf));
  const settings = structuredClone(DEFAULT_SETTINGS);
  settings.airAccelerate = 150;
  const player = new PlayerController(world, settings, vec3(0, 1, 120));
  for (let tick = 0; tick < rate / 4; tick++) player.tick(1 / rate);
  const { origin, velocity, input } = player;
  const keysNow = (): Keys => ({ forward: input.forward, left: input.left, right: input.right, jump: input.jump });
  let before: Saved['before'] = null;

  /** The ramp next to the player, or the next one on the way. */
  const rampAt = (): Ramp | undefined => RAMPS.find(({ to }) => origin.z > to);
  const isRiding = (): boolean => player.surfing;
  const turnTo = (yaw: number): number => clamp(wrap(yaw - player.yaw), most);

  const skills = {
    /** Holds into the face and keeps a distance from the ridge. The angle of the view decides how hard that pushes. */
    ride: skill({ width: range(0, face.width) }, ({ width }) => {
      const ramp = rampAt();
      if (ramp === undefined || !isRiding()) return null;
      const off = (origin.x + velocity.x * ride.ahead - ramp.x) * ramp.side - width;
      const speed = Math.max(1, Math.hypot(velocity.x, velocity.z));
      const need = push - (GRAVITY * STEEPNESS) / rate - clamp(off * ride.gain, ride.most);
      const angle = clamp(Math.asin(clamp(need / speed, 1)) * DEGREES, ride.angle);
      return { forward: false, strafe: ramp.side > 0 ? 'left' : 'right', jump: false, turn: turnTo(-ramp.side * angle) } as const;
    }),
    /** Bends a flight toward a spot on a ramp or on the ground at the end, with the key and the view going the same way. */
    steer: skill({ to: choice(...RAMPS.keys(), RAMPS.length), along: range(0, 1), aside: range(0, 1), loose: range(0, 12) }, ({ to, along, aside, loose }) => {
      if (player.onGround) return null;
      const ramp = RAMPS[to];
      const x = ramp === undefined ? end.min[0] + aside * (end.max[0] - end.min[0]) : ramp.x + ramp.side * aside * face.width;
      const z = ramp === undefined ? end.max[2] + along * (end.min[2] - end.max[2]) : ramp.from + along * (ramp.to - ramp.from);
      const heading = yawOf(velocity.x, velocity.z);
      const off = wrap(yawOf(x - origin.x, z - origin.z) - heading);
      // Within these degrees it goes on to the side that it turns to already.
      const isLeft = Math.abs(off) > loose ? off > 0 : input.left;
      return { forward: false, strafe: isLeft ? 'left' : 'right', jump: false, turn: turnTo(heading) } as const;
    }),
  };

  const game: Game<Saved, Controls> = {
    rate,
    controls: CONTROLS,
    ...(hasSkills ? { skills } : {}),
    save: () => ({ player: savePlayer(player), keys: keysNow(), before: player.surfing ? before : null }),
    load: (saved) => {
      ({ before } = saved);
      // The player remembers the ramp it is on, and nobody can read that from outside. This makes it forget
      // the one of the try before, and plays the last tick again to touch the right one.
      player.respawn();
      if (before !== null) {
        loadPlayer(player, before.player);
        Object.assign(input, before.keys);
        player.tick(1 / rate);
      }
      loadPlayer(player, saved.player);
      Object.assign(input, saved.keys);
    },
    step: ({ forward, strafe, jump, turn }) => {
      input.forward = forward;
      input.left = strafe === 'left';
      input.right = strafe === 'right';
      input.jump = jump;
      player.yaw += turn;
      before = { player: savePlayer(player), keys: keysNow() };
      player.tick(1 / rate);
    },
    position: () => [origin.x, origin.y, origin.z],
    touching: () => {
      const ramp = rampAt();
      // The upper edge of a ramp is flat enough to stand on.
      if (player.onGround) return ramp === undefined ? 'end' : origin.z < RAMPS[0].from ? `edge of ${ramp.name}` : 'start';
      return isRiding() && ramp !== undefined ? ramp.name : null;
    },
    failure: () => (origin.y < (rampAt()?.top ?? end.max[1]) - face.width * STEEPNESS - face.below ? 'fell' : null),
    nudge: (random) => {
      origin.x += random.normal(SURF.nudge.side);
      player.yaw += random.normal(SURF.nudge.turn);
    },
  };
  const boxes: LevelBox[] = [start, end, ...RAMPS.map(({ x, top, from, to, side }): LevelBox => {
    const foot = x + side * face.width;
    return { min: [Math.min(x, foot), top - face.width * STEEPNESS, to], max: [Math.max(x, foot), top, from] };
  })];
  return {
    name: 'Surf',
    game,
    goal: { min: [end.min[0], end.max[1], end.min[2]], max: [end.max[0], end.max[1] + 8, end.max[2]], when: () => player.onGround },
    level: { boxes },
  };
}
