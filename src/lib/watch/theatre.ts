import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, Color, DirectionalLight, DynamicDrawUsage, EdgesGeometry, Group,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera, Points, PointsMaterial, Scene,
  SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Material, Object3D } from 'three';
import { spotOf } from '../search/areas.js';
import type { Area, Try } from '../search/search.types.js';
import { TrailLines } from './trail-lines.js';
import type { Tint } from './trail-lines.js';
import { CAMERA, COLORS, LAYERS, LINES, POINTS, SCENE } from './watch.config.js';
import type { Box, Layer, Up, WatchOptions } from './watch.types.js';

export type Path = readonly number[];

/** From the game's coordinates to ones where y is up. */
function turn(up: Up, x: number, y: number, z: number): [number, number, number] {
  if (up === 'z') return [x, z, -y];
  return up === '-y' ? [x, -y, z] : [x, y, z];
}

/** Dots that are added one by one and stay. */
class Dots {
  readonly points: Points;
  private readonly spots = new BufferAttribute(new Float32Array(POINTS.most * 3), 3).setUsage(DynamicDrawUsage);
  private readonly tints = new BufferAttribute(new Float32Array(POINTS.most * 3), 3).setUsage(DynamicDrawUsage);
  private count = 0;

  constructor() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', this.spots);
    geometry.setAttribute('color', this.tints);
    geometry.setDrawRange(0, 0);
    const material = new PointsMaterial({ size: POINTS.size, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.75, depthTest: false });
    this.points = new Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
  }

  /** Once it is full, new ones take the place of random old ones. */
  add(spot: readonly [number, number, number], tint: Tint): void {
    const slot = this.count < POINTS.most ? this.count++ : Math.floor(Math.random() * POINTS.most);
    this.spots.setXYZ(slot, ...spot);
    this.tints.setXYZ(slot, ...tint);
    this.spots.needsUpdate = true;
    this.tints.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.count);
  }
}

function mixTint(from: Tint, to: Tint, part: number): Tint {
  const at = Math.min(1, Math.max(0, part));
  return [from[0] + (to[0] - from[0]) * at, from[1] + (to[1] - from[1]) * at, from[2] + (to[2] - from[2]) * at];
}

/** Everything on screen that is not HTML. */
export class Theatre {
  readonly canvas = document.createElement('canvas');
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(CAMERA.fov);
  private readonly orbit: OrbitControls;
  private readonly host: HTMLElement;
  private readonly up: Up;
  private readonly isFlat: boolean;
  /** The straight way from the start to the goal. Everything else is measured by it. */
  private readonly way: number;
  private readonly half: number;
  private readonly tries = new TrailLines(LINES.most);
  private readonly best = new TrailLines(LINES.most);
  private readonly places = new Dots();
  private readonly ends = new Dots();
  private readonly body = new Group();
  private readonly layers = new Map<Layer, boolean>(LAYERS.map(({ id, isOn }) => [id, isOn]));
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly target = new Vector3();
  private isFree = false;
  private slowest = 1;

  constructor(host: HTMLElement, way: number, isFlat: boolean, start: readonly [number, number, number], areas: readonly Area[], options: WatchOptions) {
    const { boxes = [], up = 'y', player = [way * SCENE.playerWidth, way * SCENE.playerHeight] } = options;
    this.host = host;
    this.way = way;
    this.up = up;
    this.isFlat = isFlat;
    this.half = player[1] / 2;
    this.canvas.className = 'possible-view';
    host.append(this.canvas);
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.scene.background = new Color(SCENE.background);
    const sun = new DirectionalLight('#ffffff', 1.6);
    sun.position.set(0.5, 1, 0.8);
    this.scene.add(sun, new AmbientLight('#ffffff', 1.7));
    for (const box of boxes) this.addBox(box);
    for (const [index, area] of areas.entries()) this.addArea(area, index === areas.length - 1);
    this.addBody(player);
    this.scene.add(this.best.mesh, this.tries.mesh, this.places.points, this.ends.points);
    this.showLayers();

    this.from.set(...turn(up, ...start));
    const goal = areas.at(-1);
    if (goal !== undefined) this.to.set(...turn(up, ...('at' in goal ? spotOf(goal.at) : spotOf(goal.min))));
    this.camera.near = way / 200;
    this.camera.far = way * 20;
    this.orbit = new OrbitControls(this.camera, this.canvas);
    this.orbit.addEventListener('start', () => {
      this.isFree = true;
    });
    this.canvas.addEventListener('dblclick', () => {
      this.isFree = false;
    });
    this.target.copy(this.middle());
    this.camera.position.copy(this.eye());
    this.resize();
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    // Moves the middle of the picture to the part that the board leaves free.
    const [aside, down] = width > CAMERA.wideFrom ? [CAMERA.board / 2, 0] : [0, (height * CAMERA.boardBelow) / 2];
    this.camera.setViewOffset(width, height, -aside, down, width, height);
    for (const lines of [this.tries, this.best]) lines.resize(width, height);
  }

  setLayer(layer: Layer, isOn: boolean): void {
    this.layers.set(layer, isOn);
    this.showLayers();
  }

  clearTries(): void {
    this.tries.clear();
  }

  /** Adds to the maps of places and failures, whether the try itself is drawn or not. */
  note({ discoveries, failure, path }: Try): void {
    for (let index = 0; index < discoveries.length; index += 4) {
      const [x = 0, y = 0, z = 0, seconds = 0] = discoveries.slice(index, index + 4);
      this.slowest = Math.max(this.slowest, seconds);
      this.places.add(this.spot(x, y, z), mixTint(COLORS.early, COLORS.late, seconds / this.slowest));
    }
    if (failure !== null) this.ends.add(this.end(path), COLORS.failed);
  }

  /** `grow` is how long the line takes to appear. */
  draw({ path, ending, failure }: Try, now: number, grow: number): void {
    const kind = failure !== null && ending !== 'reached' ? 'failed' : ending === 'reached' ? 'further' : ending;
    const isShown = kind === 'nothing' ? this.layers.get('further') : this.layers.get(kind);
    this.from.lerp(new Vector3(...this.at(path, 0)), 0.05);
    this.to.lerp(new Vector3(...this.end(path)), 0.05);
    if (isShown !== true) return;
    const style = { tint: COLORS[kind], alpha: LINES.alpha[kind], width: LINES.width, life: LINES.life, from: now, until: now + grow };
    this.tries.add(this.convert(path), style);
    if (failure !== null) this.tries.dot(this.end(path), { ...style, alpha: 1, width: LINES.dot });
  }

  drawBest(path: Path): void {
    this.best.clear();
    this.best.add(this.convert(path), { tint: COLORS.best, alpha: LINES.alpha.best, width: LINES.bestWidth, life: 1e9, from: 0, until: 0 });
  }

  /** Looks at the part of the level where the tries are. */
  frame(now: number, elapsed: number): void {
    this.body.visible = false;
    this.look(this.eye(), this.middle(), CAMERA.ease ** elapsed);
    this.render(now);
  }

  /** Follows one player. `tick` may be between two points. */
  follow(path: Path, tick: number, now: number, elapsed: number): void {
    const whole = Math.floor(tick);
    const at = new Vector3(...this.at(path, whole)).lerp(new Vector3(...this.at(path, whole + 1)), tick - whole);
    this.body.visible = true;
    this.body.position.copy(at);
    const heading = new Vector3(...this.at(path, whole + 10)).sub(new Vector3(...this.at(path, whole - 10))).setY(0);
    if (heading.lengthSq() < (this.way * 0.002) ** 2) heading.copy(this.to).sub(this.from).setY(0);
    heading.normalize();
    const away = this.way * CAMERA.chase;
    const eye = this.isFlat
      ? new Vector3(0, 0.12, 1).multiplyScalar(this.way * CAMERA.chaseFlat).add(at)
      : at.clone().addScaledVector(heading, -away * CAMERA.back).add(new Vector3(0, away * CAMERA.up, 0));
    const target = this.isFlat ? at : at.clone().addScaledVector(heading, away * 0.4);
    this.look(eye, target, CAMERA.easeChase ** elapsed);
    this.render(now);
  }

  dispose(): void {
    this.orbit.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  // -- The level ------------------------------------------------------------

  private solid(min: readonly number[], max: readonly number[], material: Material, edge: string): Object3D {
    const a = new Vector3(...turn(this.up, min[0] ?? 0, min[1] ?? 0, min[2] ?? 0));
    const b = new Vector3(...turn(this.up, max[0] ?? 0, max[1] ?? 0, max[2] ?? 0));
    const size = b.clone().sub(a);
    const geometry = new BoxGeometry(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z));
    const box = new Mesh(geometry, material);
    box.position.copy(a.add(b).multiplyScalar(0.5));
    box.add(new LineSegments(new EdgesGeometry(geometry), new LineBasicMaterial({ color: edge })));
    return box;
  }

  private addBox({ min, max, color }: Box): void {
    this.scene.add(this.solid(min, max, new MeshLambertMaterial({ color: color ?? SCENE.box }), SCENE.edge));
  }

  private addArea(area: Area, isGoal: boolean): void {
    const color = isGoal ? SCENE.goal : SCENE.through;
    const material = new MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false });
    if ('at' in area) {
      const ball = new Mesh(new SphereGeometry(area.within, 24, 16), material);
      ball.position.set(...turn(this.up, ...spotOf(area.at)));
      this.scene.add(ball);
      return;
    }
    // Grown a little, so that it never lies in the same plane as the floor.
    const by = this.way * 0.001;
    const [min, max] = [spotOf(area.min), spotOf(area.max)];
    this.scene.add(this.solid(min.map((value) => value - by), max.map((value) => value + by), material, color));
  }

  private addBody([width, height]: readonly [number, number]): void {
    this.body.add(new Mesh(new BoxGeometry(width, height, width), new MeshLambertMaterial({ color: SCENE.player })));
    this.body.visible = false;
    this.scene.add(this.body);
  }

  private showLayers(): void {
    this.best.mesh.visible = this.layers.get('best') ?? true;
    this.places.points.visible = this.layers.get('places') ?? false;
    this.ends.points.visible = this.layers.get('ends') ?? false;
  }

  // -- Coordinates ----------------------------------------------------------

  /** From the feet to the middle of the player, with y up. */
  private spot(x: number, y: number, z: number): [number, number, number] {
    const [viewX, viewY, viewZ] = turn(this.up, x, y, z);
    return [viewX, viewY + this.half, viewZ];
  }

  private at(path: Path, tick: number): [number, number, number] {
    const index = Math.max(0, Math.min(path.length / 3 - 1, tick)) * 3;
    return this.spot(path[index] ?? 0, path[index + 1] ?? 0, path[index + 2] ?? 0);
  }

  private end(path: Path): [number, number, number] {
    return this.at(path, path.length / 3 - 1);
  }

  private convert(path: Path): Float32Array {
    const points = new Float32Array(path.length);
    for (let tick = 0; tick < path.length / 3; tick++) points.set(this.at(path, tick), tick * 3);
    return points;
  }

  // -- The camera -----------------------------------------------------------

  private middle(): Vector3 {
    return this.from.clone().lerp(this.to, 0.5);
  }

  private eye(): Vector3 {
    const along = this.to.clone().sub(this.from).setY(0);
    const away = Math.min(CAMERA.farthest, Math.max(CAMERA.nearest, along.length() / this.way)) * this.way;
    if (this.isFlat) return new Vector3(0, away * 0.15, away * 1.2).add(this.middle());
    along.normalize();
    return this.from
      .clone()
      .addScaledVector(along, -away * CAMERA.back)
      .add(new Vector3(-along.z * away * CAMERA.aside, away * CAMERA.up, along.x * away * CAMERA.aside));
  }

  private look(eye: Vector3, target: Vector3, left: number): void {
    if (this.isFree) {
      this.orbit.update();
      return;
    }
    this.camera.position.lerp(eye, 1 - left);
    this.target.lerp(target, 1 - left);
    this.camera.lookAt(this.target);
    this.orbit.target.copy(this.target);
  }

  private render(now: number): void {
    this.tries.update(now);
    this.best.update(now);
    this.renderer.render(this.scene, this.camera);
  }
}

