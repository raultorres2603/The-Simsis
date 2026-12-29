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

/** Threads of water from the head of the shower to the tray, where they splash. In the frame of the piece. */
export class ShowerWater {
  readonly object = new THREE.Group();
  private readonly drops: THREE.InstancedMesh;
  private readonly splashes: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor(
    private readonly count: number,
    halfZ: number,
  ) {
    const water = material('#eaf7ff', 0.62);
    this.drops = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.0028, 0.0044, 0.2, 5, 1, true),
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
      this.object.add(mesh);
    }
    this.object.position.z = -halfZ + SHOWER.head.z;
  }

  show(clock: number, amount: number): void {
    this.object.visible = amount > 0.01;
    if (!this.object.visible) return;
    const { matrix, turn, at, size } = this;
    const height = SHOWER.head.y - SHOWER.tray;
    for (let index = 0; index < this.count; index += 1) {
      const angle = chanceOf(index, 1) * Math.PI * 2;
      const radius = Math.sqrt(chanceOf(index, 2)) * 0.085;
      const age = (clock / FALL_SECONDS + chanceOf(index, 3)) % 1;
      const spread = 1 + age * 1.9;
      at.set(
        Math.cos(angle) * radius * spread,
        SHOWER.head.y - age * height,
        Math.sin(angle) * radius * spread,
      );
      size.setScalar(index / this.count < amount ? 1 : 0);
      this.drops.setMatrixAt(index, matrix.compose(at, turn, size));
    }
    for (let index = 0; index < this.splashes.count; index += 1) {
      const age = (clock * 2.6 + chanceOf(index, 4)) % 1;
      const angle = chanceOf(index, 5) * Math.PI * 2;
      const radius = 0.06 + chanceOf(index, 6) * 0.17 + age * 0.06;
      at.set(
        Math.cos(angle) * radius,
        SHOWER.tray + 0.01 + Math.sin(age * Math.PI) * 0.05,
        Math.sin(angle) * radius,
      );
      size.setScalar(amount * (1 - age * 0.6));
      this.splashes.setMatrixAt(index, matrix.compose(at, turn, size));
    }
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

const STREAM_DROPS = 26;

/** What falls from somebody who stands to the bowl, in drops along a curve. In the world. */
export class Stream {
  readonly object: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();

  constructor() {
    this.object = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.0055, 7, 5),
      material('#f0dc6e', 0.8),
      STREAM_DROPS,
    );
    this.object.frustumCulled = false;
  }

  show(clock: number, amount: number, from: THREE.Vector3, to: THREE.Vector3): void {
    this.object.visible = amount > 0.02;
    if (!this.object.visible) return;
    for (let index = 0; index < STREAM_DROPS; index += 1) {
      const age = (clock * 2.4 + index / STREAM_DROPS) % 1;
      this.at.lerpVectors(from, to, age);
      // Level at first, and then down.
      this.at.y = from.y + (to.y - from.y) * age * age;
      const size = index / STREAM_DROPS < amount ? 1 : 0;
      this.matrix.makeScale(size, size * 2.2, size);
      this.matrix.setPosition(this.at);
      this.object.setMatrixAt(index, this.matrix);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as THREE.Material).dispose();
    this.object.dispose();
  }
}
