import * as THREE from 'three';
import { BATHTUB, SHOWER, insideTub } from '../bathroomFixtures';

/** The water of the bathroom (TASK-091): the shower, the bathtub with its foam and what falls into the toilet. */

const material = (color: string, opacity: number): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({
    color,
    transparent: true,
    opacity,
    roughness: 0.15,
    metalness: 0,
    depthWrite: false,
  });

/** From 0 to 1, always the same for each drop. */
const chanceOf = (index: number, salt: number): number => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

const FALL_SECONDS = 0.42;

const PUFFS = 9;

/** A round smudge that fades to nothing at its edge. */
function smudge(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let index = 0; index < size * size; index += 1) {
    const x = ((index % size) + 0.5) / size - 0.5;
    const y = (Math.floor(index / size) + 0.5) / size - 0.5;
    const near = Math.max(0, 1 - Math.hypot(x, y) * 2);
    data[index * 4 + 3] = Math.round(255 * near * near * (3 - 2 * near));
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** The mist over hot water, that rises and spreads. */
export class Mist {
  readonly object = new THREE.Group();
  private readonly map = smudge();
  private readonly puffs: readonly THREE.Sprite[];

  /** `wide` and `deep`: half of the place it rises from; `tall`: how far it gets. */
  constructor(
    private readonly wide: number,
    private readonly deep: number,
    private readonly tall: number,
  ) {
    this.puffs = Array.from({ length: PUFFS }, () => {
      const puff = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.map, transparent: true, depthWrite: false }),
      );
      this.object.add(puff);
      return puff;
    });
  }

  show(clock: number, amount: number): void {
    this.object.visible = amount > 0.02;
    this.puffs.forEach((puff, index) => {
      const age = (clock * 0.11 + index / PUFFS) % 1;
      const drift = Math.sin(clock * 0.4 + index * 2.1) * 0.08;
      puff.position.set(
        (chanceOf(index, 21) * 2 - 1) * this.wide + drift,
        age * this.tall,
        (chanceOf(index, 22) * 2 - 1) * this.deep,
      );
      puff.scale.setScalar(0.3 + age * 0.65);
      puff.material.opacity = 0.2 * amount * Math.sin(Math.PI * age);
    });
  }

  dispose(): void {
    for (const puff of this.puffs) puff.material.dispose();
    this.map.dispose();
  }
}

export interface SprayBody {
  readonly head: THREE.Vector3;
  readonly chest: THREE.Vector3;
}

interface SprayRay {
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
}

const SPRAY_HEIGHT = SHOWER.head.y - SHOWER.tray;
const SPRAY_DRIFT = 0.31;
const HEAD_RADII = [0.1, 0.105, 0.105] as const;
const CHEST_RADII = [0.225, 0.115, 0.145] as const;

function impactOn(
  ray: SprayRay,
  centre: THREE.Vector3,
  radii: readonly [number, number, number],
): number {
  const [width, height, depth] = radii;
  const x = (ray.x - centre.x) / width;
  const y = (SHOWER.head.y - centre.y) / height;
  const z = (ray.z - centre.z) / depth;
  const dx = ray.dx / width;
  const dy = -SPRAY_HEIGHT / height;
  const dz = ray.dz / depth;
  const a = dx * dx + dy * dy + dz * dz;
  const halfB = x * dx + y * dy + z * dz;
  const c = x * x + y * y + z * z - 1;
  const disc = halfB * halfB - a * c;
  if (disc < 0) return SHOWER.tray;
  const time = (-halfB - Math.sqrt(disc)) / a;
  return time >= 0 && time <= 1 ? SHOWER.head.y - SPRAY_HEIGHT * time : SHOWER.tray;
}

/** First surface on the actual drop trajectory, or the tray when the spray misses. */
export function sprayImpact(ray: SprayRay, { head, chest }: SprayBody): number {
  return Math.max(impactOn(ray, head, HEAD_RADII), impactOn(ray, chest, CHEST_RADII));
}

const UP = new THREE.Vector3(0, 1, 0);

/** Short drops spray outwards, then bounce where they meet the body or the tray. */
export class ShowerWater {
  readonly object = new THREE.Group();
  private readonly drops: THREE.InstancedMesh;
  private readonly splashes: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly seeds: readonly (SprayRay & { offset: number })[];

  constructor(count: number, halfZ: number) {
    const sourceZ = -halfZ + SHOWER.head.z;
    this.seeds = Array.from({ length: count }, (_, index) => {
      const angle = chanceOf(index, 1) * Math.PI * 2;
      const radius = Math.sqrt(chanceOf(index, 2)) * 0.092;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      return { x, z: sourceZ + z, dx: x, dz: z + SPRAY_DRIFT, offset: chanceOf(index, 3) };
    });
    const water = material('#eaf7ff', 0.62);
    this.drops = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.0017, 0.0026, 1, 5, 1, true),
      water,
      count,
    );
    this.splashes = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.006, 6, 4),
      water,
      Math.ceil(count / 2),
    );
    for (const mesh of [this.drops, this.splashes]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.object.add(mesh);
    }
  }

  show(clock: number, amount: number, body: SprayBody): void {
    this.object.visible = amount > 0.01;
    if (!this.object.visible) return;
    const { matrix, turn, at, size, direction, drops, splashes, seeds } = this;
    drops.count = Math.ceil(seeds.length * amount);
    let splashed = 0;
    for (let index = 0; index < drops.count; index += 1) {
      const ray = seeds[index]!;
      const { x, z, dx, dz, offset } = ray;
      const age = (clock / FALL_SECONDS + offset) % 1;
      const hit = sprayImpact(ray, body);
      const fall = (SHOWER.head.y - hit) * (0.32 * age + 0.68 * age * age);
      const spread = fall / SPRAY_HEIGHT;
      const y = SHOWER.head.y - fall;
      const length = Math.min(0.035 + offset * 0.085, 2 * (y - hit));
      at.set(x + dx * spread, y, z + dz * spread);
      turn.setFromUnitVectors(UP, direction.set(-dx, SPRAY_HEIGHT, -dz).normalize());
      size.set(1, length, 1);
      drops.setMatrixAt(index, matrix.compose(at, turn, size));
      if (index % 2 !== 0) continue;
      const bounce = (clock * 3.2 + offset) % 1;
      const distance = (SHOWER.head.y - hit) / SPRAY_HEIGHT;
      const scatter = 1.35 * bounce;
      size.setScalar(amount * (1 - bounce));
      at.set(
        x + dx * (distance + scatter),
        hit + Math.sin(bounce * Math.PI) * 0.055,
        z + dz * distance + (dz - SPRAY_DRIFT) * scatter,
      );
      splashes.setMatrixAt(splashed++, matrix.compose(at, turn, size));
    }
    splashes.count = splashed;
    this.drops.instanceMatrix.needsUpdate = true;
    this.splashes.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    (this.drops.material as THREE.Material).dispose();
    for (const mesh of [this.drops, this.splashes]) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
  }
}

interface Footprint {
  readonly halfX: number;
  readonly halfZ: number;
}

/** The water of a bathtub that is filled and emptied, with foam, and what comes out of the tap. */
export class BathWater {
  readonly object = new THREE.Group();
  private readonly surface: THREE.Mesh;
  private readonly foam: THREE.InstancedMesh;
  private readonly spout: THREE.Mesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly materials = [material('#a9d8e6', 0.86), material('#e3f4fb', 0.6)] as const;
  private readonly suds = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55 });

  constructor(
    private readonly shape: Footprint,
    private readonly bubbles: number,
  ) {
    const disc = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
    squareOff(disc);
    this.surface = new THREE.Mesh(disc, this.materials[0]);
    this.foam = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), this.suds, bubbles);
    this.foam.frustumCulled = false;
    this.foam.receiveShadow = true;
    this.spout = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.007, 1, 10, 1, true),
      this.materials[1],
    );
    this.object.add(this.surface, this.foam, this.spout);
  }

  /** `level` and `foam` from 0 to 1. */
  show(clock: number, level: number, foam: number, isRunning: boolean): void {
    const y = BATHTUB.floor + 0.01 + (BATHTUB.full - BATHTUB.floor - 0.01) * level;
    const { halfX, halfZ } = insideTub(y, this.shape);
    this.surface.visible = level > 0.01;
    this.surface.position.y = y + Math.sin(clock * 1.7) * 0.002;
    this.surface.scale.set(halfX, 1, halfZ);
    this.showFoam(clock, y, foam);
    const from = BATHTUB.tap.y - 0.03;
    this.spout.visible = isRunning;
    this.spout.scale.y = from - y;
    this.spout.position.set(BATHTUB.tap.x, (from + y) / 2, BATHTUB.tap.z - 0.145);
  }

  private showFoam(clock: number, y: number, amount: number): void {
    this.foam.visible = amount > 0.01;
    if (!this.foam.visible) return;
    const { halfX, halfZ } = insideTub(y, this.shape);
    for (let index = 0; index < this.bubbles; index += 1) {
      const angle = chanceOf(index, 11) * Math.PI * 2;
      const radius = Math.sqrt(chanceOf(index, 12)) * 0.93;
      const drift = Math.sin(clock * 0.5 + index) * 0.012;
      const size = (0.016 + chanceOf(index, 13) * 0.034) * amount;
      this.matrix.makeScale(size * 1.25, size * 0.85, size * 1.25);
      this.matrix.setPosition(
        Math.cos(angle) * radius * halfX + drift,
        y + size * 0.25,
        Math.sin(angle) * radius * halfZ,
      );
      this.foam.setMatrixAt(index, this.matrix);
    }
    this.foam.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.surface, this.foam, this.spout]) mesh.geometry.dispose();
    this.foam.dispose();
    for (const each of [...this.materials, this.suds]) each.dispose();
  }
}

/** A disc as rounded as the bathtub. */
function squareOff(disc: THREE.BufferGeometry): void {
  const position = disc.getAttribute('position');
  for (let index = 0; index < position.count; index += 1) {
    const [x, z] = [position.getX(index), position.getZ(index)];
    const angle = Math.atan2(z, x);
    const bend = (value: number) => Math.sign(value) * Math.abs(value) ** (2 / 3.4);
    const radius = Math.hypot(x, z);
    position.setX(index, bend(Math.cos(angle)) * radius);
    position.setZ(index, bend(Math.sin(angle)) * radius);
  }
}

const STREAM_SEGMENTS = 24;

/** Overlapping tapered segments of a gravity arc from the body to the bowl. */
export class Stream {
  readonly object: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly next = new THREE.Vector3();
  private readonly direction = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();

  constructor() {
    this.object = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 6, 1, true),
      material('#e0cb77', 0.74),
      STREAM_SEGMENTS,
    );
    this.object.frustumCulled = false;
    this.object.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  show(clock: number, amount: number, from: THREE.Vector3, to: THREE.Vector3): void {
    this.object.visible = amount > 0.02;
    if (!this.object.visible) return;
    const { at, next, direction, turn, size, matrix } = this;
    const sample = (age: number, out: THREE.Vector3) => {
      out.lerpVectors(from, to, age);
      out.y = THREE.MathUtils.lerp(from.y, to.y, age * age);
      out.x += Math.sin(clock * 10 - age * 7) * age * (1 - age) * 0.009;
    };
    sample(0, at);
    for (let index = 0; index < STREAM_SEGMENTS; index += 1) {
      const share = (index + 1) / STREAM_SEGMENTS;
      sample(share, next);
      direction.subVectors(next, at);
      const length = direction.length();
      turn.setFromUnitVectors(UP, direction.divideScalar(Math.max(length, 1e-6)));
      const radius = (0.005 - share * 0.002) * Math.sqrt(amount);
      size.set(radius, length * 1.05, radius);
      at.lerp(next, 0.5);
      this.object.setMatrixAt(index, matrix.compose(at, turn, size));
      at.copy(next);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as THREE.Material).dispose();
    this.object.dispose();
  }
}
