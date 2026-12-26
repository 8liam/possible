import {
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Float32BufferAttribute,
  Mesh,
  ShaderMaterial,
  Vector2,
} from 'three';

const VERTEX = /* glsl */ `
attribute vec3 start;
attribute vec3 end;
attribute vec4 tint;
attribute vec3 times;
uniform vec2 uSize;
uniform float uNow;
varying vec4 vTint;

void main() {
  float age = uNow - times.x;
  float left = 1.0 - age / times.y;
  vec4 a = projectionMatrix * viewMatrix * vec4(start, 1.0);
  vec4 b = projectionMatrix * viewMatrix * vec4(end, 1.0);
  vTint = vec4(tint.rgb, tint.a * min(1.0, left * 1.6));
  // Not there yet, gone, or behind the camera.
  if (age < 0.0 || left <= 0.0 || a.w <= 0.0 || b.w <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  vec2 along = (b.xy / b.w - a.xy / a.w) * uSize;
  float size = length(along);
  along = size > 0.001 ? along / size : vec2(1.0, 0.0);
  vec2 across = vec2(-along.y, along.x);
  vec4 at = position.x > 0.0 ? b : a;
  // Half a width past each end, so that a line without a length is a dot.
  at.xy += (along * position.x + across * position.y) * times.z / uSize * at.w;
  gl_Position = at;
}
`;

const FRAGMENT = /* glsl */ `
varying vec4 vTint;

void main() {
  gl_FragColor = vTint;
}
`;

export type Tint = readonly [number, number, number];

export interface TrailStyle {
  readonly tint: Tint;
  readonly alpha: number;
  readonly width: number;
  /** Seconds until it is gone. */
  readonly life: number;
  /** When the first and the last point appear. */
  readonly from: number;
  readonly until: number;
}

/** Many lines that appear point by point and fade. The oldest make room for new ones. */
export class TrailLines {
  readonly mesh: Mesh;
  private readonly size = { value: new Vector2(1, 1) };
  private readonly now = { value: 0 };
  private readonly most: number;
  private readonly starts: InstancedBufferAttribute;
  private readonly ends: InstancedBufferAttribute;
  private readonly tints: InstancedBufferAttribute;
  private readonly times: InstancedBufferAttribute;
  private next = 0;
  private changedFrom = Infinity;
  private changedTo = 0;

  constructor(most: number) {
    this.most = most;
    const list = (size: number): InstancedBufferAttribute => new InstancedBufferAttribute(new Float32Array(most * size), size);
    this.starts = list(3);
    this.ends = list(3);
    this.tints = list(4);
    this.times = list(3);
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.setAttribute('start', this.starts);
    geometry.setAttribute('end', this.ends);
    geometry.setAttribute('tint', this.tints);
    geometry.setAttribute('times', this.times);
    geometry.instanceCount = most;
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { uSize: this.size, uNow: this.now },
        transparent: true,
        // Seen through ramps, or half of the tries would be hidden.
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  clear(): void {
    this.times.array.fill(0);
    this.changedFrom = 0;
    this.changedTo = this.most;
    this.next = 0;
  }

  /** `points` holds x, y and z for each point. */
  add(points: Float32Array, style: TrailStyle): void {
    const count = points.length / 3;
    const at = (index: number): [number, number, number] => [
      points[index * 3] ?? 0,
      points[index * 3 + 1] ?? 0,
      points[index * 3 + 2] ?? 0,
    ];
    for (let index = 1; index < count; index++) {
      this.segment(at(index - 1), at(index), style, style.from + ((style.until - style.from) * index) / count);
    }
  }

  dot([x, y, z]: readonly [number, number, number], style: TrailStyle): void {
    this.segment([x, y, z], [x, y, z], style, style.until);
  }

  resize(width: number, height: number): void {
    this.size.value.set(width, height);
  }

  /** Call once before each frame. */
  update(now: number): void {
    this.now.value = now;
    if (this.changedTo === 0) return;
    for (const attribute of [this.starts, this.ends, this.tints, this.times]) {
      const { itemSize } = attribute;
      attribute.addUpdateRange(this.changedFrom * itemSize, (this.changedTo - this.changedFrom) * itemSize);
      attribute.needsUpdate = true;
    }
    this.changedFrom = Infinity;
    this.changedTo = 0;
  }

  private segment(start: [number, number, number], end: [number, number, number], { tint, alpha, width, life }: TrailStyle, born: number): void {
    const slot = this.next;
    this.next = (this.next + 1) % this.most;
    this.starts.set(start, slot * 3);
    this.ends.set(end, slot * 3);
    this.tints.set([...tint, alpha], slot * 4);
    this.times.set([born, life, width], slot * 3);
    this.changedFrom = Math.min(this.changedFrom, slot);
    this.changedTo = Math.max(this.changedTo, slot + 1);
  }
}
