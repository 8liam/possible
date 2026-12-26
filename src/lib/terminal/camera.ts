import type { Up } from '../game/game.types.ts';
import type { Path, Report } from '../report/report.types.ts';
import { MAP } from './terminal.config.ts';
import type { Bounds, Corner, Side, Size } from './terminal.types.ts';

const AXES = [0, 1, 2] as const;
type AxisAt = (typeof AXES)[number];

/** One direction of the level, and whether it runs right or down on the map. */
interface Axis {
  readonly at: AxisAt;
  readonly sign: 1 | -1;
}

/** Turns a spot of the level into dots of the map. */
export interface Camera {
  readonly across: Axis;
  readonly down: Axis;
  readonly acrossScale: number;
  readonly downScale: number;
  readonly left: number;
  readonly top: number;
  /** How much larger one direction is drawn than the other, 1 when they are equal. */
  readonly taller: number;
}

export function grow(bounds: Bounds | null, spot: Corner): Bounds {
  if (!bounds) return { min: spot, max: spot };
  const [x, y, z] = spot;
  const { min, max } = bounds;
  return {
    min: [Math.min(min[0], x), Math.min(min[1], y), Math.min(min[2], z)],
    max: [Math.max(max[0], x), Math.max(max[1], y), Math.max(max[2], z)],
  };
}

export function spotAt(path: Path, index: number): Corner {
  return [path[index * 3] ?? 0, path[index * 3 + 1] ?? 0, path[index * 3 + 2] ?? 0];
}

export function growByPath(bounds: Bounds | null, path: Path): Bounds | null {
  let all = bounds;
  for (let index = 0; index < path.length / 3; index++) all = grow(all, spotAt(path, index));
  return all;
}

/** With some room around it. */
export function padded(bounds: Bounds, ofAxis: number, ofAll: number): Bounds {
  const spans = AXES.map((axis) => bounds.max[axis] - bounds.min[axis]);
  const longest = Math.max(...spans);
  const room = (axis: AxisAt): number => Math.max((spans[axis] ?? 0) * ofAxis, longest * ofAll);
  const [x, y, z] = [room(0), room(1), room(2)];
  return {
    min: [bounds.min[0] - x, bounds.min[1] - y, bounds.min[2] - z],
    max: [bounds.max[0] + x, bounds.max[1] + y, bounds.max[2] + z],
  };
}

/**
 * What the map shows: where the search has been and has to go, and the level
 * close to that. A floor that goes on for miles would make the rest tiny.
 */
export function levelBounds(report: Report): Bounds {
  let core = grow(null, report.start);
  for (const box of [...report.areas, ...report.places]) core = grow(grow(core, box.min), box.max);
  if (report.best) core = growByPath(core, report.best.path) ?? core;
  const near = padded(core, MAP.marginOfAxis, MAP.marginOfAll);
  const inside = (spot: readonly [number, number, number?]): Corner => {
    const clamp = (axis: AxisAt): number => Math.min(Math.max(spot[axis] ?? 0, near.min[axis]), near.max[axis]);
    return [clamp(0), clamp(1), clamp(2)];
  };
  let all = core;
  for (const box of report.level.boxes) {
    if (box.kind !== 'danger') all = grow(grow(all, inside(box.min)), inside(box.max));
  }
  return all;
}

function axesFor(up: Up, isFlat: boolean, side: Side): readonly [Axis, Axis] {
  if (isFlat) return [{ at: 0, sign: 1 }, { at: 1, sign: up === '-y' ? 1 : -1 }];
  const level: AxisAt = up === 'z' ? 1 : 2;
  if (side === 'above') return [{ at: 0, sign: 1 }, { at: level, sign: up === 'z' ? -1 : 1 }];
  const height: Axis = { at: up === 'z' ? 2 : 1, sign: up === '-y' ? 1 : -1 };
  return [{ at: side === 'side' ? 0 : level, sign: 1 }, height];
}

export interface CameraWish {
  readonly level: Report['level'];
  readonly side: Side;
  readonly bounds: Bounds;
  /** In dots. */
  readonly size: Size;
  /** Comes closer and keeps this spot in sight. */
  readonly follow?: Corner | null;
}

export function pointCamera({ level, side, bounds, size, follow }: CameraWish): Camera {
  let [across, down] = axesFor(level.up, level.isFlat, side);
  const span = (axis: Axis): number => Math.max(bounds.max[axis.at] - bounds.min[axis.at], MAP.smallest);
  if (!level.isFlat && side === 'above' && span(down) > span(across) * MAP.turnFrom) [across, down] = [down, across];

  const fitAcross = (size.width - 1) / span(across);
  const fitDown = (size.height - 1) / span(down);
  const fit = Math.min(fitAcross, fitDown);
  if (follow) {
    const scale = Math.max(fitAcross, fitDown, fit * MAP.zoom);
    return place(across, down, scale, scale, bounds, size, follow);
  }
  const isWasteful = fit / Math.max(fitAcross, fitDown) < MAP.leastUse;
  const most = isWasteful ? fit * MAP.mostStretch : fit;
  return place(across, down, Math.min(fitAcross, most), Math.min(fitDown, most), bounds, size, null);
}

function place(
  across: Axis, down: Axis, acrossScale: number, downScale: number, bounds: Bounds, size: Size, follow: Corner | null,
): Camera {
  const origin = (axis: Axis, scale: number, dots: number): number => {
    const ends = [bounds.min[axis.at] * axis.sign * scale, bounds.max[axis.at] * axis.sign * scale];
    const low = Math.min(...ends);
    const high = Math.max(...ends);
    if (!follow || high - low <= dots - 1) return (dots - 1) / 2 - (low + high) / 2;
    const wanted = (dots - 1) / 2 - follow[axis.at] * axis.sign * scale;
    return Math.min(Math.max(wanted, dots - 1 - high), -low);
  };
  return {
    across,
    down,
    acrossScale,
    downScale,
    left: origin(across, acrossScale, size.width),
    top: origin(down, downScale, size.height),
    taller: downScale / acrossScale,
  };
}

/** The dot of a spot, from a list of numbers and where the spot starts in it. */
export function dotX(camera: Camera, numbers: readonly (number | undefined)[], from = 0): number {
  return (numbers[from + camera.across.at] ?? 0) * camera.across.sign * camera.acrossScale + camera.left;
}

export function dotY(camera: Camera, numbers: readonly (number | undefined)[], from = 0): number {
  return (numbers[from + camera.down.at] ?? 0) * camera.down.sign * camera.downScale + camera.top;
}
