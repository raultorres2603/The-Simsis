import * as THREE from 'three';
import { createColliders, type ClothColliders } from './clothColliders';
import { createClothModel } from './clothModel';
import type { Fabric } from './fabrics';
import { spendOnSheets } from './sheetClock';
import { XpbdCloth, type ClothPose } from './xpbdSolver';

interface SheetOptions {
  /** Metres. */
  readonly width: number;
  readonly length: number;
  readonly columns: number;
  readonly rows: number;
  readonly fabric: Fabric;
  readonly stepSeconds: number;
  /** What it falls on. None by default. */
  readonly colliders?: ClothColliders;
}

/**
 * TASK-096: a rectangle of cloth that hangs from the points somebody holds, and falls when they are
 * released. Its places are in the world: the geometry belongs in a mesh without a transform.
 */
export class ClothSheet {
  readonly geometry = new THREE.BufferGeometry();
  readonly colliders: ClothColliders;
  private readonly solver: XpbdCloth;
  private readonly pose: ClothPose;
  private readonly places: THREE.BufferAttribute;
  private readonly normals: THREE.BufferAttribute;

  constructor(private readonly options: SheetOptions) {
    const { width, length, columns, rows, fabric, stepSeconds } = options;
    const count = columns * rows;
    const flat = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i += 1) {
      const u = (i % columns) / (columns - 1);
      const v = Math.floor(i / columns) / (rows - 1);
      flat.set([u * width, 0, v * length], i * 3);
      uvs.set([u, 1 - v], i * 2);
    }
    this.colliders = options.colliders ?? createColliders(0, 0);
    const free = () => new Float32Array(count).fill(Infinity);
    this.solver = new XpbdCloth(
      createClothModel({
        columns,
        rows,
        isRing: false,
        places: flat,
        reach: free(),
        backstop: free(),
        margin: new Float32Array(count).fill(0.01),
        fabric,
      }),
      { stepSeconds, drag: fabric.drag, friction: fabric.friction },
      this.colliders.capsules.length / 8,
    );
    this.pose = {
      targets: new Float32Array(count * 3),
      normals: new Float32Array(count * 3),
      colliders: this.colliders,
    };
    this.places = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.normals = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    this.geometry.setAttribute('position', this.places.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('normal', this.normals.setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    this.geometry.setIndex(cellsOf(columns, rows));
  }

  /**
   * Where the sheet would be if nothing pulled: it starts there, and the air around it moves with
   * it. `place` writes the point at `u` across and `v` down, both from 0 to 1.
   */
  lay(place: (u: number, v: number, out: THREE.Vector3) => void): void {
    const { columns, rows } = this.options;
    const { targets } = this.pose;
    for (let i = 0; i < columns * rows; i += 1) {
      place((i % columns) / (columns - 1), Math.floor(i / columns) / (rows - 1), point);
      point.toArray(targets, i * 3);
    }
  }

  hold(column: number, row: number, { x, y, z }: THREE.Vector3): void {
    this.solver.hold(row * this.options.columns + column, x, y, z);
  }

  release(column: number, row: number): void {
    this.solver.release(row * this.options.columns + column);
  }

  /** The next update starts at rest where `lay` said. */
  reset(): void {
    this.solver.reset();
  }

  update(delta: number): void {
    const started = performance.now();
    this.solver.advance(delta, this.pose);
    this.solver.draw(this.pose, this.places.array as Float32Array);
    this.places.needsUpdate = true;
    this.writeNormals();
    spendOnSheets(performance.now() - started);
  }

  dispose(): void {
    this.geometry.dispose();
  }

  private writeNormals(): void {
    const { columns, rows } = this.options;
    const { places, normals } = this;
    for (let i = 0; i < columns * rows; i += 1) {
      const column = i % columns;
      const row = Math.floor(i / columns);
      across.fromBufferAttribute(places, column + 1 < columns ? i + 1 : i);
      across.sub(point.fromBufferAttribute(places, column > 0 ? i - 1 : i));
      down.fromBufferAttribute(places, row + 1 < rows ? i + columns : i);
      down.sub(point.fromBufferAttribute(places, row > 0 ? i - columns : i));
      down.cross(across).normalize();
      normals.setXYZ(i, down.x, down.y, down.z);
    }
    normals.needsUpdate = true;
  }
}

const point = new THREE.Vector3();
const across = new THREE.Vector3();
const down = new THREE.Vector3();

/** Two triangles for each cell of a grid. */
function cellsOf(columns: number, rows: number): number[] {
  const index: number[] = [];
  for (let row = 0; row + 1 < rows; row += 1) {
    for (let column = 0; column + 1 < columns; column += 1) {
      const a = row * columns + column;
      const c = a + columns;
      index.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  return index;
}
